import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { createCombatEntity } from '../core/combatStatus.js';

// ============================================================================
// EVRENSEL TALİM KUKLALARI (F4 Aç/Kapa · F5 Önüne Çağır/Sıfırla)
// Her iki haritada çalışır; tüm 9 durum efekti, devriye ve Duvar Çarpması uyumlu.
// ============================================================================

export function createTestDummiesSystem({
  scene,
  mapManager,
  combatHud,
  fxPools,
  dealEntityDamage
}) {
  let active = true;
  const targets = [];
  const testSphereGeo = new THREE.SphereGeometry(1.0, 18, 14);
  const testRingGeo = new THREE.TorusGeometry(1.25, 0.06, 8, 24);
  testRingGeo.rotateX(Math.PI / 2);

  function init() {
    const sp = mapManager.getSpawnPoint();
    const specs = [
      { id: 'dummy_1', label: 'Hedef 1 (Sabit)', ox: -28, oy: -4, oz: -82, radius: 3.8, color: 0x38bdf8, patrol: false },
      { id: 'dummy_2', label: 'Hedef 2 (Sabit)', ox: 26, oy: 4, oz: -115, radius: 4.0, color: 0xf59e0b, patrol: false },
      { id: 'dummy_3', label: 'Hedef 3 (Yüksek)', ox: -8, oy: 24, oz: -98, radius: 4.2, color: 0xa855f7, patrol: false },
      { id: 'dummy_4', label: 'Hedef 4 (Hareketli)', ox: 0, oy: 8, oz: -135, radius: 4.2, color: 0xec4899, patrol: true }
    ];

    specs.forEach((s) => {
      const mat = new THREE.MeshStandardMaterial({
        color: s.color,
        emissive: new THREE.Color(s.color),
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.35
      });
      const mesh = new THREE.Mesh(testSphereGeo, mat);
      mesh.scale.setScalar(s.radius);
      const px = sp.x + s.ox;
      const py = Math.max(12, sp.y + s.oy);
      const pz = sp.z + s.oz;
      mesh.position.set(px, py, pz);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.45
      });
      const ring = new THREE.Mesh(testRingGeo, ringMat);
      mesh.add(ring);
      scene.add(mesh);

      const posVec = new THREE.Vector3(px, py, pz);
      const plate = combatHud.createTargetHpPlateEl(s.label);

      const targetObj = {
        id: s.id,
        label: s.label,
        mesh,
        mat,
        plate,
        baseColor: s.color,
        radius: s.radius,
        offset: new THREE.Vector3(s.ox, s.oy, s.oz),
        pos: posVec,
        homePos: posVec.clone(),
        patrol: s.patrol,
        patrolAngle: 0.0,
        lockDir: new THREE.Vector3(1, 0, 0),
        lastMoveVel: new THREE.Vector3(),
        trapEntryVel: new THREE.Vector3(),
        trapCaptured: false,
        shockSparkTimer: 0.0,
        externalVelocity: new THREE.Vector3(),
        flashTimer: 0.0,
        splashCooldown: 0.0,
        wallSlamCooldown: 0.0,
        entity: null
      };

      targetObj.entity = createCombatEntity({
        id: s.id,
        name: s.label,
        maxHp: COMBAT_CONFIG.hp.dummyMaxHp,
        radius: s.radius,
        pos: posVec,
        isPlayer: false,
        onDamage: ({ finalDamage, mult, element, tag, isDot }) => {
          targetObj.flashTimer = isDot ? 0.14 : 0.32;
          combatHud.spawnDamagePopup(targetObj.pos, finalDamage, mult, element, tag, isDot);
        },
        onDeath: () => {
          fxPools.spawnSurfaceParticles(targetObj.pos, 18, targetObj.baseColor, 1.35, 16.0);
          targetObj.mesh.visible = false;
          if (targetObj.plate) {
            targetObj.plate._vis = false;
            targetObj.plate.root.style.display = 'none';
          }
        },
        onRespawn: () => {
          targetObj.externalVelocity.set(0, 0, 0);
          targetObj.pos.copy(targetObj.homePos);
          targetObj.mesh.position.copy(targetObj.homePos);
          targetObj.mesh.visible = active;
        }
      });

      targets.push(targetObj);
    });
  }

  init();

  function positionRelativeTo(anchorPos, yaw = Math.PI) {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const distFwd = Math.abs(t.offset.z);
      const distSide = t.offset.x;
      const nx = anchorPos.x + fwdX * distFwd + rightX * distSide;
      const nz = anchorPos.z + fwdZ * distFwd + rightZ * distSide;
      const groundY = mapManager.getLandingSupportHeight(nx, anchorPos.y + t.offset.y + 8, nz);
      const ny = Math.max(groundY + t.radius + 5.0, anchorPos.y + t.offset.y);

      t.homePos.set(nx, ny, nz);
      t.pos.copy(t.homePos);
      t.externalVelocity.set(0, 0, 0);
      t.entity.resetFull();
      t.mesh.position.copy(t.homePos);
      t.mesh.visible = active;
    }
  }

  function syncForActiveMap() {
    const sp = mapManager.getSpawnPoint();
    positionRelativeTo(new THREE.Vector3(sp.x, sp.y, sp.z), sp.yaw !== undefined ? sp.yaw : Math.PI);
  }

  function toggle() {
    active = !active;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      t.mesh.visible = active && t.entity.alive;
      if (!active && t.plate) {
        t.plate._vis = false;
        t.plate.root.style.display = 'none';
      }
    }
    return active;
  }

  function summonInFront(anchorPos, yaw) {
    active = true;
    positionRelativeTo(anchorPos, yaw);
  }

  function update(dt, elapsed, camera) {
    if (!active) return;
    const bounds = mapManager.getBounds();
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      t.entity.update(dt);
      if (!t.entity.alive) continue;

      if (t.splashCooldown > 0) t.splashCooldown = Math.max(0, t.splashCooldown - dt);
      if (t.wallSlamCooldown > 0) t.wallSlamCooldown = Math.max(0, t.wallSlamCooldown - dt);

      const targetLocked = t.entity.isControlLocked();
      const targetWaterTrapped = typeof t.entity.isWaterTrapped === 'function' && t.entity.isWaterTrapped();
      const targetShocked = (t.entity.statuses && t.entity.statuses.shockTimer > 0);
      if (targetShocked) {
        t.shockSparkTimer += dt;
        if (t.shockSparkTimer >= 0.12) {
          t.shockSparkTimer = 0.0;
          fxPools.spawnSurfaceParticles(t.pos, 2, 0xfacc15, 0.7, 4.0);
        }
      }

      if (targetWaterTrapped) {
        // Su Kabarcığı hapsi: aniden durmaz; 1.7 sn içinde kademeli olarak hızını 0'a indirir!
        if (!t.trapCaptured) {
          t.trapCaptured = true;
          t.trapEntryVel.copy(t.lastMoveVel).add(t.externalVelocity);
          t.externalVelocity.set(0, 0, 0);
        }
        const trapScale = t.entity.getWaterTrapSpeedScale();
        t.pos.addScaledVector(t.trapEntryVel, trapScale * dt);
      } else {
        if (t.trapCaptured) {
          t.trapCaptured = false;
          t.trapEntryVel.set(0, 0, 0);
        }
        if (t.patrol) {
          if (targetLocked) {
            t.pos.addScaledVector(t.lockDir, 18.0 * dt);
            t.lastMoveVel.copy(t.lockDir).multiplyScalar(18.0);
          } else {
            const moveMul = t.entity.getMoveSpeedMultiplier();
            t.patrolAngle += dt * 0.85 * moveMul;
            const targetX = t.homePos.x + Math.cos(t.patrolAngle) * 24.0;
            const targetZ = t.homePos.z + Math.sin(t.patrolAngle) * 18.0;
            if (t.externalVelocity.length() < 2.0) {
              const prevX = t.pos.x;
              const prevZ = t.pos.z;
              t.pos.x = THREE.MathUtils.lerp(t.pos.x, targetX, dt * 3.5 * moveMul);
              t.pos.z = THREE.MathUtils.lerp(t.pos.z, targetZ, dt * 3.5 * moveMul);
              const dx = t.pos.x - prevX;
              const dz = t.pos.z - prevZ;
              if (dt > 0.0001) t.lastMoveVel.set(dx / dt, 0, dz / dt);
              const dLen = Math.hypot(dx, dz);
              if (dLen > 0.001) t.lockDir.set(dx / dLen, 0, dz / dLen);
            }
          }
        } else {
          t.lastMoveVel.set(0, 0, 0);
        }
      }

      t.pos.addScaledVector(t.externalVelocity, dt);
      t.externalVelocity.multiplyScalar(Math.exp(-1.55 * dt));

      const extSpd = t.externalVelocity.length();
      if (extSpd >= COMBAT_CONFIG.multipliers.wallSlamSpeedThreshold && t.wallSlamCooldown <= 0) {
        const wallHit = mapManager.checkAttackSurfaceHit(t.pos.x, t.pos.y, t.pos.z, t.radius + 0.8);
        if (wallHit && wallHit.hit && wallHit.type !== 'water') {
          t.wallSlamCooldown = 0.9;
          t.externalVelocity.multiplyScalar(-0.35);
          dealEntityDamage(t, {
            amount: COMBAT_CONFIG.multipliers.wallSlamDamage,
            element: 'wind',
            tag: 'DUVAR!'
          });
        }
      }

      if (!t.patrol && extSpd < 1.2) {
        t.pos.lerp(t.homePos, dt * 0.45);
      }

      const supportY = mapManager.getLandingSupportHeight(t.pos.x, t.pos.y + t.radius, t.pos.z);
      const floorY = Math.max(t.radius, supportY + t.radius);
      if (t.pos.y < floorY) {
        t.pos.y = floorY;
        if (supportY <= 0.1 && extSpd > 3.0 && t.splashCooldown <= 0) {
          fxPools.spawnWaterSteam(new THREE.Vector3(t.pos.x, 0.3, t.pos.z), 1.3, 5, 0xf0f9ff, false);
          t.splashCooldown = 0.35;
        }
        if (t.externalVelocity.y < 0) t.externalVelocity.y *= -0.35;
      }

      t.pos.x = THREE.MathUtils.clamp(t.pos.x, bounds.minX + 10, bounds.maxX - 10);
      t.pos.z = THREE.MathUtils.clamp(t.pos.z, bounds.minZ + 10, bounds.maxZ - 10);
      t.pos.y = Math.min(bounds.maxY - 5, t.pos.y);

      const bob = extSpd < 1.5 ? Math.sin(elapsed * 2.1 + i * 1.3) * 0.45 : 0.0;
      t.mesh.position.set(t.pos.x, t.pos.y + bob, t.pos.z);
      t.mesh.rotation.y += dt * (0.6 + extSpd * 0.12) * t.entity.getTurnSpeedMultiplier();

      if (t.flashTimer > 0) {
        t.flashTimer = Math.max(0, t.flashTimer - dt);
        t.mat.emissive.setHex(0xffffff);
        t.mat.emissiveIntensity = 0.4 + t.flashTimer * 2.2;
      } else {
        const glow = t.entity.getDominantVisualGlow(elapsed);
        if (glow) {
          t.mat.emissive.setHex(glow.hex);
          t.mat.emissiveIntensity = glow.intensity;
        } else {
          t.mat.emissive.setHex(t.baseColor);
          t.mat.emissiveIntensity = 0.35;
        }
      }

      combatHud.updateWorldHpPlate(
        t.plate,
        t.pos,
        t.radius + 2.8,
        t.entity.hp,
        t.entity.maxHp,
        t.entity.getActiveMeters(),
        t.entity.getActiveStatusBadges(),
        camera,
        480
      );
    }
  }

  return {
    getActiveTargets: () => (active ? targets : []),
    isActive: () => active,
    syncForActiveMap,
    toggle,
    summonInFront,
    update
  };
}
