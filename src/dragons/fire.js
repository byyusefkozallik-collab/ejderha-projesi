import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import {
  audio,
  playFireballLaunch,
  playFireballExplosion
} from '../core/audio.js';

export const fireDragonDef = {
  id: 'fire',
  name: 'Alev Ejderhası',
  subtitle: 'Lav Topu & Alev Nefesi',
  theme: {
    scalePalette: {
      bg: '#4e0c12',
      scaleCenter: '#aa1e28',
      scaleMid: '#620e15',
      scaleEdge: '#d4a342',
      roughBg: '#999999',
      roughScale: '#505050'
    },
    metalColor: 0xdca540,
    hornColor: 0x261714,
    eyeColor: 0xffb300,
    gapBaseColor: 0x450a0a,
    hasChestCore: false,
    hasWingCrystals: false,
    wingBase: 0x6d1219,
    wingSubsurface: 0xff6b22,
    wingGlowBoost: 0.0,
    wingVeinIntensity: 0.0,
    wingOpacity: 0.88,
    glowColorLow: 0xff4500,
    glowColorHigh: 0xffd166,
    nightGlowIntensity: 0.14,
    trailColor: 0xffe4c4,
    mouthCoreColor: 0xfff0a8,
    mouthAuraColor: 0xff5a00,
    mouthLightColor: 0xff7216,
    previewKeyColor: 0xffe4cc,
    previewRimColor: 0xff6b22,
    previewGapEmissive: 0xff5500,
    previewGapIntensity: 0.85,
    hudAccent: '#ff8c2b',
    hudGlow: 'rgba(255, 115, 25, 0.38)',
    hudBarGradient: 'linear-gradient(90deg, #ff5500, #ffb703, #fff3b0)',
    slot1: {
      icon: '🔥',
      name: 'Ateş Topu',
      title: 'Basılı tut: 1x-3x şarjlı lav topu (1x:%25 · 2x:%50 · 3x:%75 Yanma Barı)'
    },
    slot2: {
      icon: '🐉',
      name: 'Alev Nefesi',
      title: 'Basılı tut: 60m geniş alev konisi (aynı Yanma Barı\'nı doldurur)'
    }
  },

  createController(ctx) {
    const {
      scene,
      mapManager,
      dragonSys,
      emitWorldImpact,
      spawnSurfaceParticles,
      spawnWaterSteam,
      spawnInwardSpark,
      getMouthWorldPosition,
      getDragonAimDirection,
      queryEntityHitSphere,
      queryEntityHitRay,
      queryEntitiesInRadius,
      dealEntityDamage
    } = ctx;
    let flameDamageTimer = 0.0;
    const { mouthChargeCore, mouthLight, visualState } = dragonSys;

    const state = {
      isCharging: false,
      chargeTime: 0.0,
      maxChargeTime: COMBAT_CONFIG.dragons.fire.fireballMaxChargeTime,
      fireballCooldown: 0.0,
      isBreathing: false,
      sparkTimer: 0.0
    };

    const flameMarkTracker = { active: false, lastX: 0, lastZ: 0, lastIdx: -1, isLaser: false };
    const fireballs = [];
    const explosions = [];

    // 60m Alev Püskürtme Konisi Havuzu
    const FLAME_POOL = 72;
    const flameInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.65, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      FLAME_POOL
    );
    flameInst.frustumCulled = false;
    scene.add(flameInst);

    const flameParticles = [];
    const flameDummy = new THREE.Object3D();
    const flameColorTmp = new THREE.Color();
    for (let i = 0; i < FLAME_POOL; i++) {
      flameDummy.scale.set(0, 0, 0);
      flameDummy.updateMatrix();
      flameInst.setMatrixAt(i, flameDummy.matrix);
      flameInst.setColorAt(i, flameColorTmp.setHex(0xff7700));
      flameParticles.push({
        active: false,
        life: 0,
        maxLife: 0.62,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        startScale: 0.55
      });
    }
    let flameWriteIdx = 0;
    const flameBreathLight = new THREE.PointLight(0xff6b1a, 0, 85, 1.4);
    scene.add(flameBreathLight);

    function spawnFlameBlob(origin, dir) {
      const idx = flameWriteIdx;
      flameWriteIdx = (flameWriteIdx + 1) % FLAME_POOL;
      const fp = flameParticles[idx];
      fp.active = true;
      fp.maxLife = 0.62;
      fp.life = fp.maxLife;
      fp.pos.copy(origin);
      const spread = 8.5;
      fp.vel.set(
        dir.x * 96 + (Math.random() - 0.5) * spread,
        dir.y * 96 + (Math.random() - 0.5) * spread,
        dir.z * 96 + (Math.random() - 0.5) * spread
      );
      fp.startScale = 0.55 + Math.random() * 0.35;
    }

    function spawnFireballExplosion(origin, scale, hitType) {
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(2.0 * scale, 14, 12), coreMat);
      coreMesh.position.copy(origin);
      scene.add(coreMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff5a00,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.1 * scale, 2.4 * scale, 24), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(origin.x, origin.y + 0.35, origin.z);
      scene.add(ringMesh);

      const lightPeak = Math.min(88, 36 * scale);
      const light = new THREE.PointLight(0xff6b00, lightPeak, Math.min(180, 75 * scale), 1.5);
      light.position.set(origin.x, origin.y + 3.5, origin.z);
      scene.add(light);

      explosions.push({ coreMesh, coreMat, ringMesh, ringMat, light, lightPeak, life: 1.0, scale });
      spawnSurfaceParticles(origin, Math.min(36, Math.round(12 * scale)), 0xff8c1a, Math.min(2.6, scale * 1.1));

      const onFlat = hitType === 'bridge' || hitType === 'stone';
      emitWorldImpact({
        pos: { x: origin.x, y: origin.y, z: origin.z },
        radius: 4.6 * scale,
        element: 'fire',
        intensity: scale,
        kind: 'burst',
        hitType,
        onFlatSurface: onFlat
      });

      if (hitType === 'water') {
        spawnWaterSteam(origin, scale * 1.35, 14, 0xe2e8f0, true);
      }
    }

    function launchChargedFireball() {
      const cfg = COMBAT_CONFIG.dragons.fire;
      const ratio = THREE.MathUtils.clamp(state.chargeTime / state.maxChargeTime, 0, 1);
      const sizeScale = THREE.MathUtils.lerp(cfg.fireballScaleMin, cfg.fireballScaleMax, ratio);

      const spawnPos = getMouthWorldPosition(new THREE.Vector3());
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const launchSpeed = 112 + ratio * 38;
      const vel = aimDir.clone().multiplyScalar(launchSpeed);
      vel.y += 6.5;

      const fbGroup = new THREE.Group();
      fbGroup.position.copy(spawnPos).addScaledVector(aimDir, 2.2 + (sizeScale - 1.0) * 0.65);

      const coreMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.78 * sizeScale, 14, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
      );
      fbGroup.add(coreMesh);

      const outerMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.14 * sizeScale, 14, 12),
        new THREE.MeshBasicMaterial({
          color: 0xff5a00,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      fbGroup.add(outerMesh);

      const fbLight = new THREE.PointLight(0xff6b00, Math.min(54, 18 * sizeScale), Math.min(110, 48 * sizeScale), 1.5);
      fbGroup.add(fbLight);
      scene.add(fbGroup);

      fireballs.push({
        group: fbGroup,
        pos: fbGroup.position.clone(),
        vel,
        scale: sizeScale,
        age: 0,
        trailTimer: 0
      });

      state.isCharging = false;
      state.chargeTime = 0;
      state.fireballCooldown = 1.0;
      visualState.spitAnimTimer = 0.28;
      playFireballLaunch(sizeScale);
    }

    function stopFireAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.chargeHumGain) audio.chargeHumGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.chargeBellowGain) audio.chargeBellowGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.flameGain) audio.flameGain.gain.setTargetAtTime(0, t, 0.05);
    }

    function onSelect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      flameMarkTracker.active = false;
    }

    function onDeselect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      flameMarkTracker.active = false;
      flameBreathLight.intensity = 0;
      stopFireAudio();
    }

    function onAbilityChange() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      flameMarkTracker.active = false;
      stopFireAudio();
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        if (state.fireballCooldown <= 0 && !state.isCharging) {
          state.isCharging = true;
          state.chargeTime = 0;
        }
      } else {
        state.isBreathing = true;
      }
    }

    function onFireRelease(activeAbility) {
      if (activeAbility === 1 && state.isCharging) {
        launchChargedFireball();
      }
      state.isBreathing = false;
      flameMarkTracker.active = false;
    }

    function onPause() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      flameMarkTracker.active = false;
      stopFireAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const tmpFlameProbe = new THREE.Vector3();

    function update(dt, elapsed, keys, activeAbility) {
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      if (state.fireballCooldown > 0) {
        state.fireballCooldown = Math.max(0, state.fireballCooldown - dt);
        if (state.fireballCooldown === 0 && keys.KeyF && activeAbility === 1 && !state.isCharging) {
          state.isCharging = true;
          state.chargeTime = 0;
        }
      }

      let showChargeBar = false;
      let chargeRatio = 0;
      let isMaxed = false;

      // 1) Şarj fazı
      if (state.isCharging) {
        state.chargeTime = Math.min(state.maxChargeTime, state.chargeTime + dt);
        chargeRatio = state.chargeTime / state.maxChargeTime;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;

        mouthChargeCore.visible = true;
        const coreScale = (0.42 + chargeRatio * 1.65) * (1.0 + Math.sin(elapsed * 26) * 0.09);
        mouthChargeCore.scale.setScalar(coreScale);
        mouthLight.intensity = 10 + chargeRatio * 36;

        visualState.bodyGlowIntensity = 0.25 + chargeRatio * 0.85;
        visualState.jawOpenTarget = 0.28 + chargeRatio * 0.36;

        state.sparkTimer += dt;
        if (state.sparkTimer > 0.032) {
          state.sparkTimer = 0;
          const spCount = 1 + Math.floor(chargeRatio * 2);
          for (let s = 0; s < spCount; s++) {
            spawnInwardSpark(tmpMouthPos, 0xffc44d, 3.0, 2.5 + chargeRatio * 2.2);
          }
        }

        if (audio.started && !audio.muted && audio.ctx) {
          const t = audio.ctx.currentTime;
          audio.chargeOsc1.frequency.setTargetAtTime(68 + chargeRatio * 58, t, 0.05);
          audio.chargeOsc2.frequency.setTargetAtTime(136 + chargeRatio * 116, t, 0.05);
          audio.chargeHumFilter.frequency.setTargetAtTime(260 + chargeRatio * 520, t, 0.05);
          audio.chargeHumGain.gain.setTargetAtTime(0.03 + chargeRatio * 0.055, t, 0.06);
          audio.chargeBellowFilter.frequency.setTargetAtTime(200 + chargeRatio * 340, t, 0.05);
          audio.chargeBellowGain.gain.setTargetAtTime(0.025 + chargeRatio * 0.045, t, 0.06);
        }
      } else {
        if (audio.started && audio.ctx) {
          const t = audio.ctx.currentTime;
          if (audio.chargeHumGain) audio.chargeHumGain.gain.setTargetAtTime(0, t, 0.06);
          if (audio.chargeBellowGain) audio.chargeBellowGain.gain.setTargetAtTime(0, t, 0.06);
        }
      }

      // 2) Alev Püskürtme (Yetenek 2)
      const activelyBreathing = state.isBreathing && activeAbility === 2 && keys.KeyF;
      if (activelyBreathing) {
        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.65 + Math.sin(elapsed * 32) * 0.14);
        mouthLight.intensity = 18;
        visualState.bodyGlowIntensity = 0.72;
        visualState.jawOpenTarget = 0.58;

        for (let b = 0; b < 3; b++) spawnFlameBlob(tmpMouthPos, tmpAimDir);
        flameBreathLight.position.copy(tmpMouthPos).addScaledVector(tmpAimDir, 18);
        flameBreathLight.intensity = 28 + Math.sin(elapsed * 36) * 6;

        if (audio.started && !audio.muted && audio.ctx) {
          const t = audio.ctx.currentTime;
          audio.flameFilter.frequency.setTargetAtTime(420 + Math.sin(elapsed * 14) * 90, t, 0.06);
          audio.flameGain.gain.setTargetAtTime(0.11, t, 0.05);
        }

        // 62m menzil içinde zemin temasını tara -> mesafe kontrollü geniş yanık şeridi
        let flameSurfaceHit = null;
        for (let d = 3.0; d <= 62.0; d += 2.2) {
          tmpFlameProbe.copy(tmpMouthPos).addScaledVector(tmpAimDir, d);
          const h = mapManager.checkAttackSurfaceHit(tmpFlameProbe.x, tmpFlameProbe.y, tmpFlameProbe.z, 1.15);
          if (h.hit) {
            flameSurfaceHit = { x: tmpFlameProbe.x, y: h.y, z: tmpFlameProbe.z, type: h.type };
            break;
          }
        }

        if (flameSurfaceHit && flameSurfaceHit.type !== 'water') {
          const onFlat = flameSurfaceHit.type === 'bridge' || flameSurfaceHit.type === 'stone';
          emitWorldImpact({
            pos: { x: flameSurfaceHit.x, y: flameSurfaceHit.y, z: flameSurfaceHit.z },
            radius: 4.4,
            element: 'fire',
            intensity: 0.75,
            kind: 'continuous',
            hitType: flameSurfaceHit.type,
            onFlatSurface: onFlat,
            tracker: flameMarkTracker
          });
        } else {
          flameMarkTracker.active = false;
        }
      } else {
        flameMarkTracker.active = false;
        flameBreathLight.intensity = THREE.MathUtils.lerp(flameBreathLight.intensity, 0, dt * 14);
        if (audio.started && audio.ctx && audio.flameGain) {
          audio.flameGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
        }
        if (!state.isCharging) {
          mouthChargeCore.visible = false;
          mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, dt * 12);
          visualState.bodyGlowIntensity = 0.0;
          visualState.jawOpenTarget = 0.0;
        }
      }

      // 3) Ateş Topu Balistiği + Hedef Çarpışma & Büyüklük Çarpanlı Hasar
      for (let i = fireballs.length - 1; i >= 0; i--) {
        const fb = fireballs[i];
        fb.age += dt;
        fb.trailTimer += dt;
        let hitTriggered = false;

        const subSteps = 4;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          fb.vel.y -= 26.0 * sDt;
          fb.pos.addScaledVector(fb.vel, sDt);
          const directTarget = queryEntityHitSphere
            ? queryEntityHitSphere(fb.pos.x, fb.pos.y, fb.pos.z, 1.3 * fb.scale)
            : null;
          const hit = directTarget
            ? { hit: true, y: fb.pos.y, type: 'target' }
            : mapManager.checkAttackSurfaceHit(fb.pos.x, fb.pos.y, fb.pos.z, 1.1 * fb.scale);
          if (hit.hit) {
            const impactPos = new THREE.Vector3(fb.pos.x, hit.y, fb.pos.z);
            spawnFireballExplosion(impactPos, fb.scale, hit.type);
            playFireballExplosion(fb.scale);
            if (queryEntitiesInRadius && dealEntityDamage) {
              const cfg = COMBAT_CONFIG.dragons.fire;
              const sizeMult = THREE.MathUtils.clamp(fb.scale, cfg.fireballScaleMin, cfg.fireballScaleMax);
              const damageMult = sizeMult * (1.0 + (sizeMult - 1.0) * cfg.fireballOverchargeBonus);
              const isMaxTier = sizeMult >= 2.85;
              const blastR = 6.5 * sizeMult;
              const burnFillBase = sizeMult * cfg.fireballBurnFillPerScale; // 1x=%25, 2x=%50, 3x=%75
              const hits = queryEntitiesInRadius(impactPos, blastR);
              hits.forEach(({ target, dist }) => {
                const falloff = target === directTarget ? 1.0 : Math.max(0.45, 1.0 - dist / (blastR + target.radius));
                dealEntityDamage(target, {
                  amount: cfg.fireballBaseDamage * falloff,
                  element: 'fire',
                  extraMult: damageMult,
                  tag: isMaxTier ? 'DEV ALEV 3x!' : ''
                });
                if (target.entity && target.entity.alive) {
                  // Alev Topu büyüklüğüyle orantılı Yanma Barı doldurur (1x:%25, 2x:%50, 3x:%75)
                  target.entity.addBurnMeter(burnFillBase * falloff);
                }
              });
            }
            hitTriggered = true;
            break;
          }
        }

        if (hitTriggered || fb.age > 8.0) {
          scene.remove(fb.group);
          fireballs.splice(i, 1);
          continue;
        }

        fb.group.position.copy(fb.pos);
        if (fb.trailTimer > 0.03) {
          fb.trailTimer = 0;
          spawnSurfaceParticles(fb.pos, 1, Math.random() > 0.4 ? 0xff6b00 : 0xffbe3b, 0.35 * fb.scale);
        }
      }

      // 4) Alev Konisi Parçacıkları + Sürekli Alev Hedef Hasarı & Ortak Yanma Barı
      if (activelyBreathing && queryEntityHitRay && dealEntityDamage) {
        flameDamageTimer += dt;
        if (flameDamageTimer >= 0.25) {
          const step = flameDamageTimer;
          flameDamageTimer = 0.0;
          const beamHit = queryEntityHitRay(tmpMouthPos, tmpAimDir, 56.0, 4.2);
          if (beamHit && beamHit.target) {
            const cfg = COMBAT_CONFIG.dragons.fire;
            dealEntityDamage(beamHit.target, {
              amount: cfg.flameStreamDps * step,
              element: 'fire'
            });
            if (beamHit.target.entity && beamHit.target.entity.alive) {
              beamHit.target.entity.addBurnMeter(cfg.flameBurnFillPerSec * step);
            }
          }
        }
      } else {
        flameDamageTimer = 0.0;
      }

      let flameDirty = false;
      for (let i = 0; i < FLAME_POOL; i++) {
        const fp = flameParticles[i];
        if (!fp.active) continue;
        flameDirty = true;
        fp.life -= dt;
        if (fp.life <= 0) {
          fp.active = false;
          flameDummy.scale.set(0, 0, 0);
          flameDummy.updateMatrix();
          flameInst.setMatrixAt(i, flameDummy.matrix);
        } else {
          const ageRatio = 1.0 - fp.life / fp.maxLife;
          fp.pos.addScaledVector(fp.vel, dt);
          const hit = mapManager.checkAttackSurfaceHit(fp.pos.x, fp.pos.y, fp.pos.z, 0.7);
          if (hit.hit) {
            fp.pos.y = hit.y + 0.35;
            fp.vel.y = 1.5;
            fp.vel.x *= 0.85;
            fp.vel.z *= 0.85;
            if (hit.type === 'water' && Math.random() < 0.14) {
              spawnWaterSteam(fp.pos, 0.7, 1, 0xe2e8f0, true);
            }
          }
          const sc = fp.startScale + ageRatio * 3.1;
          flameDummy.position.copy(fp.pos);
          flameDummy.scale.setScalar(sc);
          flameDummy.updateMatrix();
          flameInst.setMatrixAt(i, flameDummy.matrix);

          if (ageRatio < 0.35) flameColorTmp.setHex(0xfff099);
          else if (ageRatio < 0.7) flameColorTmp.setHex(0xff6b00);
          else flameColorTmp.setHex(0xdc2626);
          flameInst.setColorAt(i, flameColorTmp);
        }
      }
      if (flameDirty) {
        flameInst.instanceMatrix.needsUpdate = true;
        if (flameInst.instanceColor) flameInst.instanceColor.needsUpdate = true;
      }

      // 5) Patlama Efektleri
      for (let i = explosions.length - 1; i >= 0; i--) {
        const ex = explosions[i];
        ex.life -= dt * 2.1;
        if (ex.life <= 0) {
          scene.remove(ex.coreMesh, ex.ringMesh, ex.light);
          explosions.splice(i, 1);
        } else {
          const g = 1.0 + (1.0 - ex.life) * 3.4;
          ex.coreMesh.scale.setScalar(g);
          ex.coreMat.opacity = ex.life * 0.95;
          ex.ringMesh.scale.set(g * 1.4, g * 1.4, 1);
          ex.ringMat.opacity = ex.life * 0.85;
          ex.light.intensity = ex.life * (ex.lightPeak || 45 * ex.scale);
        }
      }

      const fireCfg = COMBAT_CONFIG.dragons.fire;
      const currentMult = THREE.MathUtils.lerp(fireCfg.fireballScaleMin, fireCfg.fireballScaleMax, chargeRatio);
      return {
        showChargeBar,
        isMaxed,
        chargeLabel: isMaxed ? 'MAKS GÜÇ (3.0x)' : (currentMult >= 2.0 ? 'BÜYÜK LAV TOPU' : 'LAV ŞARJI'),
        chargeValueText: `${currentMult.toFixed(1)}x`,
        chargeRatio,
        thresholdMark: 0.5,
        slot1CooldownRatio: state.fireballCooldown / 1.0
      };
    }

    return {
      onSelect,
      onDeselect,
      onAbilityChange,
      onFirePress,
      onFireRelease,
      onPause,
      update
    };
  }
};