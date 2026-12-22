import * as THREE from 'three';
import { initAudio, playSteamSound, silenceAllAudio } from '../core/audio.js';
import { emitEvent, emitWorldImpact, WORLD_EVENTS } from '../core/events.js';

const MAX_TARGET_EXT_SPEED = 30.0;

export function createCombatCore(scene, mapManager, envSys, dragonSys, dragonRegistry) {
  const { dragonRoot, mouthAnchor, mouthChargeCore, mouthLight, aimState } = dragonSys;

  // HUD Referansları
  const slot1El = document.getElementById('slot-1');
  const slot2El = document.getElementById('slot-2');
  const slot1IconEl = slot1El.querySelector('.ability-icon');
  const slot1NameEl = slot1El.querySelector('.ability-name');
  const slot2IconEl = slot2El.querySelector('.ability-icon');
  const slot2NameEl = slot2El.querySelector('.ability-name');
  const slot1CdBar = document.getElementById('slot-1-cd-bar');
  const slot1CdFill = document.getElementById('slot-1-cd-fill');

  const chargeBarEl = document.getElementById('dragon-charge-bar');
  const chargeLabelEl = document.getElementById('charge-label');
  const chargeMultEl = document.getElementById('charge-mult');
  const chargeFillEl = document.getElementById('charge-fill');
  const chargeThresholdEl = document.getElementById('charge-threshold');

  let activeAbility = 1;
  let activeDragonDef = null;
  let activeController = null;
  const controllerCache = new Map();

  // --- ORTAK EFEKT HAVUZLARI (Parçacık, Su Buharı / Köpük, Şarj Kıvılcımları) ---
  const surfaceParticles = [];
  const steamPuffs = [];
  const chargeSparks = [];
  let steamAudioTimer = 0;

  const surfPartGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const steamGeo = new THREE.SphereGeometry(0.95, 8, 8);
  const sparkGeo = new THREE.SphereGeometry(0.14, 5, 5);

  function spawnSurfaceParticles(origin, count, colorHex, speedScale = 1.0, gravity = 24.0) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(surfPartGeo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar((0.6 + Math.random() * 0.9) * speedScale);
      scene.add(mesh);
      surfaceParticles.push({
        mesh,
        mat,
        gravity,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 22 * speedScale,
          (4 + Math.random() * 14) * speedScale,
          (Math.random() - 0.5) * 22 * speedScale
        ),
        life: 1.0
      });
    }
  }

  function spawnWaterSteam(origin, scale = 1.0, count = 6, colorHex = 0xe2e8f0, withSound = false) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(steamGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 3.5 * scale,
        Math.max(0.4, origin.y) + Math.random() * 1.2,
        origin.z + (Math.random() - 0.5) * 3.5 * scale
      );
      mesh.scale.setScalar((0.8 + Math.random() * 0.8) * scale);
      scene.add(mesh);
      steamPuffs.push({
        mesh,
        mat,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 5.2 + Math.random() * 4.5, (Math.random() - 0.5) * 4.5),
        life: 1.0
      });
    }
    if (withSound && steamAudioTimer <= 0) {
      playSteamSound(scale);
      steamAudioTimer = 0.28;
    }
  }

  function spawnInwardSpark(targetPos, colorHex, distMin = 3.0, distSpread = 3.2) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.5) * Math.PI;
    const dist = distMin + Math.random() * distSpread;
    mesh.position.set(
      targetPos.x + Math.cos(theta) * Math.cos(phi) * dist,
      targetPos.y + Math.sin(phi) * dist,
      targetPos.z + Math.sin(theta) * Math.cos(phi) * dist
    );
    scene.add(mesh);
    chargeSparks.push({ mesh, mat, life: 1.0 });
  }

  // --- GEÇİCİ TEK OYUNCULU TEST KÜRELERİ (Sadece Boğaz Haritasında Aktif) ---
  let testTargetsActive = true;
  const windTestTargets = [];
  const testSphereGeo = new THREE.SphereGeometry(1.0, 18, 14);
  const testRingGeo = new THREE.TorusGeometry(1.25, 0.06, 8, 24);
  testRingGeo.rotateX(Math.PI / 2);

  function initWindTestTargets() {
    const sp = mapManager.getSpawnPoint();
    const specs = [
      { id: 'test_low', x: sp.x - 28, y: 14, z: sp.z - 85, radius: 3.4, color: 0x38bdf8 },
      { id: 'test_bridge', x: sp.x + 24, y: 43, z: sp.z - 125, radius: 3.8, color: 0xf59e0b },
      { id: 'test_mid', x: sp.x - 10, y: 78, z: sp.z - 105, radius: 4.2, color: 0xa855f7 },
      { id: 'test_high', x: sp.x + 32, y: 115, z: sp.z - 155, radius: 4.5, color: 0xec4899 }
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
      mesh.position.set(s.x, s.y, s.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.45
      });
      const ring = new THREE.Mesh(testRingGeo, ringMat);
      mesh.add(ring);
      scene.add(mesh);

      windTestTargets.push({
        id: s.id,
        mesh,
        mat,
        baseColor: s.color,
        radius: s.radius,
        pos: new THREE.Vector3(s.x, s.y, s.z),
        homePos: new THREE.Vector3(s.x, s.y, s.z),
        externalVelocity: new THREE.Vector3(),
        flashTimer: 0.0,
        splashCooldown: 0.0
      });
    });
  }
  initWindTestTargets();

  function syncForActiveMap() {
    const isBosphorus = mapManager.getActiveMapId() === 'bosphorus';
    testTargetsActive = isBosphorus;
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      t.mesh.visible = isBosphorus;
      t.externalVelocity.set(0, 0, 0);
      t.pos.copy(t.homePos);
      t.mesh.position.copy(t.homePos);
    }
  }

  function checkWindTestTargetHit(x, y, z, projRadius = 1.4) {
    if (!testTargetsActive) return false;
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      const dx = x - t.pos.x;
      const dy = y - t.pos.y;
      const dz = z - t.pos.z;
      const hitR = t.radius + projRadius;
      if (dx * dx + dy * dy + dz * dz <= hitR * hitR) {
        return true;
      }
    }
    return false;
  }

  // 3 kademeli mesafe zayıflaması (0-30m / 30-60m / 60-90m yumuşak lerp geçişi)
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

  // Radyal basınç dalgası (Hava Okları 1x / 2x / 4x itme)
  function applyWindRadialForce(origin, radius, maxImpulse) {
    if (testTargetsActive) {
      for (let i = 0; i < windTestTargets.length; i++) {
        const t = windTestTargets[i];
        tmpPushVec.subVectors(t.pos, origin);
        const dist = tmpPushVec.length();
        const effRange = radius + t.radius;
        if (dist <= effRange) {
          if (dist < 0.001) tmpPushVec.set(0, 1, 0);
          else tmpPushVec.divideScalar(dist);
          const falloff = 1.0 - THREE.MathUtils.clamp(dist / effRange, 0, 1) * 0.65;
          t.externalVelocity.addScaledVector(tmpPushVec, maxImpulse * falloff);
          if (t.externalVelocity.length() > MAX_TARGET_EXT_SPEED) {
            t.externalVelocity.setLength(MAX_TARGET_EXT_SPEED);
          }
          t.flashTimer = 0.38;
        }
      }
    }

    controllerCache.forEach((ctrl) => {
      if (ctrl && typeof ctrl.onWindRadialForce === 'function') {
        ctrl.onWindRadialForce(origin, radius, maxImpulse);
      }
    });
  }

  // İlerleyen silindirik dalga çarpışma testi ve tek-vuruşlu itme
  function applyWindCylinderForce(origin, dir, frontDist, length, cylRadius, baseImpulse, hitTargetsSet, maxRange) {
    const backDist = frontDist - length;

    if (testTargetsActive) {
      for (let i = 0; i < windTestTargets.length; i++) {
        const t = windTestTargets[i];
        if (hitTargetsSet && hitTargetsSet.has(t.id)) continue;

        tmpWVec.subVectors(t.pos, origin);
        const dParallel = tmpWVec.dot(dir);
        if (dParallel < backDist || dParallel > frontDist) continue;

        tmpPerpVec.copy(tmpWVec).addScaledVector(dir, -dParallel);
        const dPerp = tmpPerpVec.length();
        if (dPerp <= cylRadius + t.radius) {
          const kDist = getCylinderDistanceFactor(dParallel, maxRange);
          if (kDist > 0.001) {
            t.externalVelocity.addScaledVector(dir, baseImpulse * kDist);
            if (t.externalVelocity.length() > MAX_TARGET_EXT_SPEED) {
              t.externalVelocity.setLength(MAX_TARGET_EXT_SPEED);
            }
            t.flashTimer = 0.55;
          }
          if (hitTargetsSet) hitTargetsSet.add(t.id);
        }
      }
    }

    controllerCache.forEach((ctrl) => {
      if (ctrl && typeof ctrl.onWindCylinderForce === 'function') {
        ctrl.onWindCylinderForce(origin, dir, frontDist, length, cylRadius, baseImpulse, maxRange);
      }
    });
  }

  function updateWindTestTargets(dt, elapsed) {
    if (!testTargetsActive) return;
    const bounds = mapManager.getBounds();
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      if (t.splashCooldown > 0) t.splashCooldown = Math.max(0, t.splashCooldown - dt);

      t.pos.addScaledVector(t.externalVelocity, dt);
      t.externalVelocity.multiplyScalar(Math.exp(-1.55 * dt));

      const extSpd = t.externalVelocity.length();
      if (extSpd < 1.2) {
        t.pos.lerp(t.homePos, dt * 0.45);
      }

      const supportY = mapManager.getLandingSupportHeight(t.pos.x, t.pos.y + t.radius, t.pos.z);
      const floorY = Math.max(t.radius, supportY + t.radius);
      if (t.pos.y < floorY) {
        t.pos.y = floorY;
        if (supportY <= 0.1 && extSpd > 3.0 && t.splashCooldown <= 0) {
          spawnWaterSteam(new THREE.Vector3(t.pos.x, 0.3, t.pos.z), 1.3, 5, 0xf0f9ff, false);
          t.splashCooldown = 0.35;
        }
        if (t.externalVelocity.y < 0) t.externalVelocity.y *= -0.35;
      }

      t.pos.x = THREE.MathUtils.clamp(t.pos.x, bounds.minX + 10, bounds.maxX - 10);
      t.pos.z = THREE.MathUtils.clamp(t.pos.z, bounds.minZ + 10, bounds.maxZ - 10);
      t.pos.y = Math.min(bounds.maxY - 5, t.pos.y);

      const bob = extSpd < 1.5 ? Math.sin(elapsed * 2.1 + i * 1.3) * 0.45 : 0.0;
      t.mesh.position.set(t.pos.x, t.pos.y + bob, t.pos.z);
      t.mesh.rotation.y += dt * (0.6 + extSpd * 0.12);

      if (t.flashTimer > 0) {
        t.flashTimer = Math.max(0, t.flashTimer - dt);
        t.mat.emissive.setHex(0xffffff);
        t.mat.emissiveIntensity = 0.4 + t.flashTimer * 2.2;
      } else {
        t.mat.emissive.setHex(t.baseColor);
        t.mat.emissiveIntensity = 0.35;
      }
    }
  }

  function getMouthWorldPosition(outVec) {
    dragonRoot.updateMatrixWorld(true);
    return mouthAnchor.getWorldPosition(outVec);
  }

  const tmpAimMouth = new THREE.Vector3();
  const tmpAimBodyFwd = new THREE.Vector3();
  const tmpAimClampedEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  function getDragonAimDirection(outVec) {
    dragonRoot.updateMatrixWorld(true);
    tmpAimBodyFwd.set(0, 0, 1).applyQuaternion(dragonRoot.quaternion).normalize();

    if (aimState && aimState.active) {
      // Kafa/boyun sınırları içindeki güncel hedef yönü (kamera sınır dışına çıksa bile 0'a dönmez, son sınır açısında kalır)
      const clampedYaw = aimState.targetYaw || 0.0;
      const clampedPitch = aimState.targetPitch || 0.0;
      tmpAimClampedEuler.set(-clampedPitch, clampedYaw, 0, 'YXZ');
      const clampedDir = outVec.set(0, 0, 1).applyEuler(tmpAimClampedEuler).applyQuaternion(dragonRoot.quaternion).normalize();

      if (aimState.hasTargetPoint) {
        mouthAnchor.getWorldPosition(tmpAimMouth);
        const toTargetX = aimState.targetWorldPoint.x - tmpAimMouth.x;
        const toTargetY = aimState.targetWorldPoint.y - tmpAimMouth.y;
        const toTargetZ = aimState.targetWorldPoint.z - tmpAimMouth.z;
        const lenSq = toTargetX * toTargetX + toTargetY * toTargetY + toTargetZ * toTargetZ;
        if (lenSq > 9.0) {
          const invLen = 1.0 / Math.sqrt(lenSq);
          const tx = toTargetX * invLen;
          const ty = toTargetY * invLen;
          const tz = toTargetZ * invLen;
          // Hedef nokta, kafanın dönebildiği sınır yönüne yakınsa doğrudan nişangaha at; sınır dışındaysa kafanın kaldığı son açıda at
          const dotClamped = tx * clampedDir.x + ty * clampedDir.y + tz * clampedDir.z;
          if (dotClamped > 0.92) {
            return outVec.set(tx, ty, tz);
          }
        }
      }

      return clampedDir;
    }

    return outVec.copy(tmpAimBodyFwd);
  }

  const sharedContext = {
    scene,
    mapManager,
    envSys,
    dragonSys,
    emitWorldImpact,
    spawnSurfaceParticles,
    spawnWaterSteam,
    spawnInwardSpark,
    getMouthWorldPosition,
    getDragonAimDirection,
    checkWindTestTargetHit,
    applyWindRadialForce,
    applyWindCylinderForce,
    getActiveAbility: () => activeAbility
  };

  function getOrCreateController(dragonDef) {
    if (controllerCache.has(dragonDef.id)) {
      return controllerCache.get(dragonDef.id);
    }
    const ctrl = dragonDef.createController(sharedContext);
    controllerCache.set(dragonDef.id, ctrl);
    return ctrl;
  }

  function applyHudTheme(dragonDef) {
    const t = dragonDef.theme;
    const accent = t.hudAccent || '#ff8c2b';
    const glow = t.hudGlow || 'rgba(255, 115, 25, 0.35)';
    const barGrad = t.hudBarGradient || 'linear-gradient(90deg, #ff7b00, #ffd166)';

    [slot1El, slot2El, chargeBarEl].forEach((el) => {
      if (!el) return;
      el.style.setProperty('--dragon-accent', accent);
      el.style.setProperty('--dragon-glow', glow);
      el.style.setProperty('--dragon-bar-grad', barGrad);
      el.dataset.dragon = dragonDef.id;
    });

    slot1IconEl.textContent = t.slot1.icon;
    slot1NameEl.textContent = t.slot1.name;
    slot1El.title = t.slot1.title;

    slot2IconEl.textContent = t.slot2.icon;
    slot2NameEl.textContent = t.slot2.name;
    slot2El.title = t.slot2.title;
  }

  function updateHudFromState(hud) {
    if (hud && hud.slot1CooldownRatio > 0) {
      slot1CdBar.classList.add('visible');
      slot1CdFill.style.width = `${THREE.MathUtils.clamp((1 - hud.slot1CooldownRatio) * 100, 0, 100)}%`;
    } else {
      slot1CdBar.classList.remove('visible');
    }

    if (hud && hud.slot1DynamicName) {
      slot1NameEl.textContent = hud.slot1DynamicName;
    } else if (activeDragonDef) {
      slot1NameEl.textContent = activeDragonDef.theme.slot1.name;
    }

    if (hud && hud.showChargeBar) {
      chargeBarEl.classList.add('visible');
      chargeBarEl.classList.toggle('maxed', !!hud.isMaxed);
      chargeBarEl.classList.toggle('armed-blink', !!hud.isArmedBlink);
      chargeLabelEl.textContent = hud.chargeLabel || '';
      chargeMultEl.textContent = hud.chargeValueText || '';
      chargeFillEl.style.width = `${THREE.MathUtils.clamp((hud.chargeRatio || 0) * 100, 0, 100)}%`;

      if (hud.barColorOverride) {
        chargeFillEl.style.background = hud.barColorOverride;
      } else {
        chargeFillEl.style.background = '';
      }

      if (chargeThresholdEl) {
        if (hud.thresholdMark !== undefined && hud.thresholdMark !== null) {
          chargeThresholdEl.style.display = 'block';
          chargeThresholdEl.style.left = `${hud.thresholdMark * 100}%`;
          chargeThresholdEl.classList.toggle('passed', (hud.chargeRatio || 0) >= hud.thresholdMark);
        } else {
          chargeThresholdEl.style.display = 'none';
          chargeThresholdEl.classList.remove('passed');
        }
      }
    } else {
      chargeBarEl.classList.remove('visible', 'maxed', 'armed-blink');
      if (chargeThresholdEl) {
        chargeThresholdEl.style.display = 'none';
        chargeThresholdEl.classList.remove('passed');
      }
    }
  }

  function selectDragon(dragonId) {
    const nextDef = dragonRegistry.getById(dragonId);
    if (!nextDef) return;

    if (activeController && activeController.onDeselect) {
      activeController.onDeselect();
    }

    silenceAllAudio();
    dragonSys.applyTheme(nextDef.id, nextDef.theme);
    applyHudTheme(nextDef);

    activeDragonDef = nextDef;
    activeController = getOrCreateController(nextDef);
    if (activeController && activeController.onSelect) {
      activeController.onSelect();
    }

    mouthChargeCore.visible = false;
    mouthLight.intensity = 0;
    updateHudFromState(null);

    document.querySelectorAll('.dragon-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.dragonId === nextDef.id);
    });

    emitEvent(WORLD_EVENTS.DRAGON_CHANGED, { id: nextDef.id, name: nextDef.name });
  }

  function selectAbility(slotNum) {
    if (activeAbility === slotNum) return;
    if (activeController && activeController.canSwitchAbility && !activeController.canSwitchAbility(slotNum)) {
      return;
    }

    const prevSlot = activeAbility;
    activeAbility = slotNum;
    slot1El.classList.toggle('active', slotNum === 1);
    slot2El.classList.toggle('active', slotNum === 2);

    if (activeController && activeController.onAbilityChange) {
      activeController.onAbilityChange(slotNum, prevSlot);
    }
  }

  function handleFirePress() {
    initAudio();
    if (activeController && activeController.onFirePress) {
      activeController.onFirePress(activeAbility);
    }
  }

  function handleFireRelease() {
    if (activeController && activeController.onFireRelease) {
      activeController.onFireRelease(activeAbility);
    }
  }

  function cancelActiveAttacksOnPause() {
    if (activeController && activeController.onPause) {
      activeController.onPause();
    }
    chargeBarEl.classList.remove('visible', 'maxed', 'armed-blink');
  }

  const tmpMouthPos = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();

  function updateCombat(dt, elapsed, keys, camera) {
    const safeDt = Math.min(dt, 0.05);
    if (steamAudioTimer > 0) steamAudioTimer = Math.max(0, steamAudioTimer - safeDt);

    getMouthWorldPosition(tmpMouthPos);
    updateWindTestTargets(safeDt, elapsed);

    let hudState = null;
    if (activeController && activeController.update) {
      hudState = activeController.update(safeDt, elapsed, keys, activeAbility);
    }

    updateHudFromState(hudState);

    for (let i = chargeSparks.length - 1; i >= 0; i--) {
      const sp = chargeSparks[i];
      sp.life -= safeDt * 3.4;
      if (sp.life <= 0) {
        scene.remove(sp.mesh);
        sp.mat.dispose();
        chargeSparks.splice(i, 1);
      } else {
        sp.mesh.position.lerp(tmpMouthPos, safeDt * 11);
        sp.mesh.scale.setScalar(sp.life);
      }
    }

    for (let i = surfaceParticles.length - 1; i >= 0; i--) {
      const sp = surfaceParticles[i];
      sp.life -= safeDt * 1.8;
      if (sp.life <= 0) {
        scene.remove(sp.mesh);
        sp.mat.dispose();
        surfaceParticles.splice(i, 1);
      } else {
        sp.vel.y -= sp.gravity * safeDt;
        sp.mesh.position.addScaledVector(sp.vel, safeDt);
        sp.mat.opacity = sp.life;
      }
    }

    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const st = steamPuffs[i];
      st.life -= safeDt * 0.85;
      if (st.life <= 0) {
        scene.remove(st.mesh);
        st.mat.dispose();
        steamPuffs.splice(i, 1);
      } else {
        st.mesh.position.addScaledVector(st.vel, safeDt);
        st.mesh.scale.addScalar(safeDt * 1.6);
        st.mat.opacity = st.life * 0.52;
      }
    }

    if (hudState && hudState.showChargeBar) {
      tmpProj.copy(dragonRoot.position);
      tmpProj.y += 2.2;
      tmpProj.project(camera);
      if (tmpProj.z < 1.0) {
        const sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth + 86;
        const sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight - 18;
        chargeBarEl.style.left = `${THREE.MathUtils.clamp(sx, 86, window.innerWidth - 86)}px`;
        chargeBarEl.style.top = `${THREE.MathUtils.clamp(sy, 54, window.innerHeight - 54)}px`;
      }
    }
  }

  return {
    slot1El,
    slot2El,
    getActiveAbility: () => activeAbility,
    getActiveDragonId: () => (activeDragonDef ? activeDragonDef.id : null),
    selectDragon,
    selectAbility,
    syncForActiveMap,
    handleFirePress,
    handleFireRelease,
    cancelActiveAttacksOnPause,
    updateCombat
  };
}
