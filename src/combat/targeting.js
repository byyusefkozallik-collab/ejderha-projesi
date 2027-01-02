import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';

// ============================================================================
// GENİŞLETİLEBİLİR HEDEF SORGULAMA VE İTME SİSTEMİ (Targeting Engine)
// Uzak oyuncular, talim kuklaları ve gelecekteki AI botlar/boss'lar aynı
// registerTargetProvider(fn) sözleşmesiyle tüm 20 yetenekle otomatik çalışır!
// ============================================================================

export const MAX_TARGET_EXT_SPEED = 30.0;

export function createTargetingSystem({ controllerCache = null } = {}) {
  const targetProviders = [];

  function registerTargetProvider(getListFn) {
    if (typeof getListFn !== 'function') return () => {};
    targetProviders.push(getListFn);
    return () => {
      const idx = targetProviders.indexOf(getListFn);
      if (idx >= 0) targetProviders.splice(idx, 1);
    };
  }

  function forEachAliveTarget(visitor) {
    for (let p = 0; p < targetProviders.length; p++) {
      const list = targetProviders[p]();
      if (!list) continue;
      for (const t of list) {
        if (!t || !t.entity || !t.entity.alive) continue;
        if (visitor(t) === true) return;
      }
    }
  }

  function getEffectiveTargetRadius(t) {
    if (t && t.entity && typeof t.entity.isWaterShieldActive === 'function' && t.entity.isWaterShieldActive()) {
      return Math.max(t.radius || 3.4, (COMBAT_CONFIG.dragons.water && COMBAT_CONFIG.dragons.water.shieldRadius) || 15.5);
    }
    return t.radius;
  }

  function queryEntityHitSphere(x, y, z, projRadius = 1.4) {
    let hit = null;
    forEachAliveTarget((t) => {
      const dx = x - t.pos.x;
      const dy = y - t.pos.y;
      const dz = z - t.pos.z;
      const hitR = getEffectiveTargetRadius(t) + projRadius;
      if (dx * dx + dy * dy + dz * dz <= hitR * hitR) {
        hit = t;
        return true;
      }
      return false;
    });
    return hit;
  }

  function queryEntityHitRay(origin, dir, maxDist = 150.0, beamRadius = 1.6) {
    let best = null;
    let bestDist = maxDist;
    forEachAliveTarget((t) => {
      const ox = t.pos.x - origin.x;
      const oy = t.pos.y - origin.y;
      const oz = t.pos.z - origin.z;
      const proj = ox * dir.x + oy * dir.y + oz * dir.z;
      if (proj < 0 || proj > bestDist) return false;
      const px = origin.x + dir.x * proj;
      const py = origin.y + dir.y * proj;
      const pz = origin.z + dir.z * proj;
      const dPerp = Math.hypot(t.pos.x - px, t.pos.y - py, t.pos.z - pz);
      if (dPerp <= getEffectiveTargetRadius(t) + beamRadius) {
        bestDist = proj;
        best = { target: t, dist: proj, point: new THREE.Vector3(px, py, pz) };
      }
      return false;
    });
    return best;
  }

  function queryEntitiesInRadius(center, radius) {
    const out = [];
    forEachAliveTarget((t) => {
      const dist = t.pos.distanceTo(center);
      if (dist <= radius + t.radius) {
        out.push({ target: t, dist });
      }
      return false;
    });
    return out;
  }

  function dealEntityDamage(target, payload) {
    if (!target || !target.entity || !target.entity.alive) {
      return { finalDamage: 0, mult: 1.0, killed: false };
    }
    return target.entity.applyDamage(payload);
  }

  function checkWindTestTargetHit(x, y, z, projRadius = 1.4) {
    return queryEntityHitSphere(x, y, z, projRadius) !== null;
  }

  function getCylinderDistanceFactor(dist, maxRange) {
    const r1 = maxRange / 3;
    const r2 = (maxRange * 2) / 3;
    if (dist <= 0) return 1.0;
    if (dist < r1) return THREE.MathUtils.lerp(1.0, 0.7, dist / r1);
    if (dist < r2) return THREE.MathUtils.lerp(0.7, 0.35, (dist - r1) / r1);
    if (dist < maxRange) return THREE.MathUtils.lerp(0.35, 0.0, (dist - r2) / r1);
    return 0.0;
  }

  const tmpPushVec = new THREE.Vector3();
  const tmpWVec = new THREE.Vector3();
  const tmpPerpVec = new THREE.Vector3();

  function applyWindRadialForce(origin, radius, maxImpulse) {
    forEachAliveTarget((t) => {
      if (t.entity && typeof t.entity.isWaterShieldActive === 'function' && t.entity.isWaterShieldActive()) {
        return false;
      }
      tmpPushVec.subVectors(t.pos, origin);
      const dist = tmpPushVec.length();
      const effRange = radius + t.radius;
      if (dist <= effRange) {
        if (dist < 0.001) tmpPushVec.set(0, 1, 0);
        else tmpPushVec.divideScalar(dist);
        const falloff = 1.0 - THREE.MathUtils.clamp(dist / effRange, 0, 1) * 0.65;
        if (t.externalVelocity) {
          t.externalVelocity.addScaledVector(tmpPushVec, maxImpulse * falloff);
          if (!t.isRemotePlayer && t.externalVelocity.length() > MAX_TARGET_EXT_SPEED) {
            t.externalVelocity.setLength(MAX_TARGET_EXT_SPEED);
          }
        }
        if (t.isRemotePlayer && t.avatar) t.avatar.triggerHitFlash();
        else if (typeof t.flashTimer === 'number') t.flashTimer = 0.38;
      }
      return false;
    });

    if (controllerCache) {
      controllerCache.forEach((ctrl) => {
        if (ctrl && typeof ctrl.onWindRadialForce === 'function') {
          ctrl.onWindRadialForce(origin, radius, maxImpulse);
        }
      });
    }
  }

  function applyWindCylinderForce(origin, dir, frontDist, length, cylRadius, baseImpulse, hitTargetsSet, maxRange, waveDamage = 0) {
    const backDist = frontDist - length;

    forEachAliveTarget((t) => {
      if (hitTargetsSet && hitTargetsSet.has(t.id)) return false;
      if (t.entity && typeof t.entity.isWaterShieldActive === 'function' && t.entity.isWaterShieldActive()) {
        if (hitTargetsSet) hitTargetsSet.add(t.id);
        return false;
      }

      tmpWVec.subVectors(t.pos, origin);
      const dParallel = tmpWVec.dot(dir);
      if (dParallel < backDist || dParallel > frontDist) return false;

      tmpPerpVec.copy(tmpWVec).addScaledVector(dir, -dParallel);
      const dPerp = tmpPerpVec.length();
      if (dPerp <= cylRadius + t.radius) {
        const kDist = getCylinderDistanceFactor(dParallel, maxRange);
        if (kDist > 0.001) {
          if (t.externalVelocity) {
            t.externalVelocity.addScaledVector(dir, baseImpulse * kDist);
            if (!t.isRemotePlayer && t.externalVelocity.length() > MAX_TARGET_EXT_SPEED) {
              t.externalVelocity.setLength(MAX_TARGET_EXT_SPEED);
            }
          }
          if (t.isRemotePlayer && t.avatar) t.avatar.triggerHitFlash();
          else if (typeof t.flashTimer === 'number') t.flashTimer = 0.55;
          if (waveDamage > 0) {
            dealEntityDamage(t, {
              amount: waveDamage * (0.45 + 0.55 * kDist),
              element: 'wind',
              tag: 'DALGA!'
            });
          }
        }
        if (hitTargetsSet) hitTargetsSet.add(t.id);
      }
      return false;
    });

    if (controllerCache) {
      controllerCache.forEach((ctrl) => {
        if (ctrl && typeof ctrl.onWindCylinderForce === 'function') {
          ctrl.onWindCylinderForce(origin, dir, frontDist, length, cylRadius, baseImpulse, maxRange);
        }
      });
    }
  }

  return {
    registerTargetProvider,
    queryEntityHitSphere,
    queryEntityHitRay,
    queryEntitiesInRadius,
    dealEntityDamage,
    checkWindTestTargetHit,
    applyWindRadialForce,
    applyWindCylinderForce
  };
}
