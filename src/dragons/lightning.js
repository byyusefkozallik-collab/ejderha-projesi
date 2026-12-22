import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import {
  audio,
  playTeslaCrackle,
  playLightningSpearLaunch,
  playThunderStrike
} from '../core/audio.js';

export const lightningDragonDef = {
  id: 'lightning',
  name: 'Yıldırım Ejderhası',
  subtitle: 'Şimşek Mızrağı & Mor Yıldırım',
  theme: {
    scalePalette: {
      bg: '#141526',
      scaleCenter: '#333b66',
      scaleMid: '#1d223f',
      scaleEdge: '#7c5cbf',
      roughBg: '#828282',
      roughScale: '#383838'
    },
    metalColor: 0x94a3b8,
    hornColor: 0x1a152e,
    eyeColor: 0x38f2ff,
    gapBaseColor: 0x1e1136,
    hasChestCore: false,
    hasWingCrystals: false,
    wingBase: 0x1f1942,
    wingSubsurface: 0xa855f7,
    wingGlowBoost: 0.14,
    wingVeinIntensity: 0.25,
    wingOpacity: 0.88,
    glowColorLow: 0x7e22ce,
    glowColorHigh: 0x38f2ff,
    nightGlowIntensity: 0.22,
    trailColor: 0xc084fc,
    mouthCoreColor: 0xf0fbff,
    mouthAuraColor: 0xa855f7,
    mouthLightColor: 0xc084fc,
    previewKeyColor: 0xdbeafe,
    previewRimColor: 0xa855f7,
    previewGapEmissive: 0x9333ea,
    previewGapIntensity: 1.0,
    hudAccent: '#c084fc',
    hudGlow: 'rgba(168, 85, 247, 0.42)',
    hudBarGradient: 'linear-gradient(90deg, #7e22ce, #c084fc, #38f2ff)',
    slot1: {
      icon: '⚡',
      name: 'Yıldırım Mızrağı',
      title: '100/200/300% şarj (1x/2x/3x): Ardışık 1-3 atış (her biri %30 bar; 3x tümü isabet ederse anında Çarpılma!)'
    },
    slot2: {
      icon: '🌩️',
      name: 'Mor Yıldırım',
      title: '2 sn tam şarj: 3 sn 120m ışın (Yüklü\'ye x1.40 + 1.5sn Çarpılma kontrol kilidi · 10sn hedef bekleme)'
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
      dealEntityDamage
    } = ctx;
    let laserDamageTimer = 0.0;
    const { mouthChargeCore, mouthLight, visualState } = dragonSys;

    const state = {
      isCharging: false,
      chargeTime: 0.0,
      maxChargeTime: 2.0,         // Yetenek 2 lazer şarj süresi
      lastTierBeep: 0,
      spearCooldown: 0.0,
      spearCooldownTotal: 1.1,
      burstRemaining: 0,          // 2x / 3x ardışık atış kuyruğu
      burstTimer: 0.0,
      activeVolleyId: 0,
      activeVolleyTotal: 0,
      nextVolleyId: 1,
      beamRemaining: 0.0,
      beamDuration: 3.0,
      sparkTimer: 0.0,
      crackleTimer: 0.0
    };

    const beamMarkTracker = { active: false, lastX: 0, lastZ: 0, lastIdx: -1, isLaser: true };
    const lightningSpears = [];
    const lightningStrikes = [];
    const volleyHitTrackers = new Map(); // Yalnızca aynı 3x (300%) atışından gelen 3 isabeti takip eder!

    // --- 120m Mor Yıldırım Işını Grubu ---
    const lightningBeamGroup = new THREE.Group();
    lightningBeamGroup.visible = false;
    scene.add(lightningBeamGroup);

    const beamCoreGeo = new THREE.CylinderGeometry(0.24, 0.38, 1, 10);
    beamCoreGeo.translate(0, 0.5, 0);
    const beamCoreMesh = new THREE.Mesh(
      beamCoreGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf8edff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    lightningBeamGroup.add(beamCoreMesh);

    const beamGlowGeo = new THREE.CylinderGeometry(0.68, 1.25, 1, 10);
    beamGlowGeo.translate(0, 0.5, 0);
    const beamGlowMesh = new THREE.Mesh(
      beamGlowGeo,
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    lightningBeamGroup.add(beamGlowMesh);

    const beamOuterGeo = new THREE.CylinderGeometry(1.15, 2.25, 1, 8);
    beamOuterGeo.translate(0, 0.5, 0);
    const beamOuterMesh = new THREE.Mesh(
      beamOuterGeo,
      new THREE.MeshBasicMaterial({
        color: 0x6366f1,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    lightningBeamGroup.add(beamOuterMesh);

    const BEAM_ARC_SEGMENTS = 30;
    const beamArcLines = [];
    const beamArcColors = [0xffffff, 0xe879f9, 0x38f2ff, 0xa855f7];
    for (let a = 0; a < beamArcColors.length; a++) {
      const pts = new Float32Array((BEAM_ARC_SEGMENTS + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: beamArcColors[a],
        transparent: true,
        opacity: a === 0 ? 0.96 : 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      beamArcLines.push({ line, geo, pts });
    }

    const beamImpactOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    beamImpactOrb.visible = false;
    scene.add(beamImpactOrb);

    const beamImpactLight = new THREE.PointLight(0xc084fc, 0, 95, 1.4);
    scene.add(beamImpactLight);

    // Elektrik Kıvılcım Havuzu
    const BEAM_SPARK_POOL = 140;
    const beamSparkInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      BEAM_SPARK_POOL
    );
    beamSparkInst.frustumCulled = false;
    scene.add(beamSparkInst);

    const beamSparks = [];
    const beamSparkDummy = new THREE.Object3D();
    const beamSparkColorTmp = new THREE.Color();
    for (let i = 0; i < BEAM_SPARK_POOL; i++) {
      beamSparkDummy.scale.set(0, 0, 0);
      beamSparkDummy.updateMatrix();
      beamSparkInst.setMatrixAt(i, beamSparkDummy.matrix);
      beamSparkInst.setColorAt(i, beamSparkColorTmp.setHex(0xc084fc));
      beamSparks.push({ active: false, life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
    }
    let beamSparkWriteIdx = 0;

    function spawnBeamSpark(pos, vel, colorHex) {
      const idx = beamSparkWriteIdx;
      beamSparkWriteIdx = (beamSparkWriteIdx + 1) % BEAM_SPARK_POOL;
      const sp = beamSparks[idx];
      sp.active = true;
      sp.life = 0.28 + Math.random() * 0.24;
      sp.pos.copy(pos);
      sp.vel.copy(vel);
      beamSparkInst.setColorAt(idx, beamSparkColorTmp.setHex(colorHex));
      if (beamSparkInst.instanceColor) beamSparkInst.instanceColor.needsUpdate = true;
    }

    function spawnLightningStrike(origin, hitType) {
      const strikeGroup = new THREE.Group();
      const strikeHeight = 155;

      const colMat = new THREE.MeshBasicMaterial({
        color: 0xe6fbff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.35, strikeHeight, 8), colMat);
      colMesh.position.set(origin.x, origin.y + strikeHeight * 0.5, origin.z);
      strikeGroup.add(colMesh);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const haloMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, strikeHeight, 8), haloMat);
      haloMesh.position.set(origin.x, origin.y + strikeHeight * 0.5, origin.z);
      strikeGroup.add(haloMesh);

      const boltMats = [];
      for (let b = 0; b < 3; b++) {
        const segs = 18;
        const pts = [];
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const jitter = s === 0 || s === segs ? 0 : 3.2 + b * 2.1;
          pts.push(
            new THREE.Vector3(
              origin.x + (Math.random() - 0.5) * 2 * jitter,
              origin.y + t * strikeHeight,
              origin.z + (Math.random() - 0.5) * 2 * jitter
            )
          );
        }
        const bMat = new THREE.LineBasicMaterial({
          color: b === 0 ? 0xffffff : b === 1 ? 0x38f2ff : 0xc084fc,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        boltMats.push(bMat);
        strikeGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), bMat));
      }

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.4, 3.1, 26), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(origin.x, origin.y + 0.5, origin.z);
      strikeGroup.add(ringMesh);

      const strikeLight = new THREE.PointLight(0xc084fc, 68, 120, 1.4);
      strikeLight.position.set(origin.x, origin.y + 8, origin.z);
      strikeGroup.add(strikeLight);

      scene.add(strikeGroup);
      lightningStrikes.push({
        group: strikeGroup,
        colMat,
        haloMat,
        boltMats,
        ringMesh,
        ringMat,
        light: strikeLight,
        life: 1.0
      });

      spawnSurfaceParticles(origin, 16, 0x38f2ff, 1.8);
      spawnSurfaceParticles(origin, 14, 0xc084fc, 1.5);

      const onFlat = hitType === 'bridge' || hitType === 'stone';
      emitWorldImpact({
        pos: { x: origin.x, y: origin.y, z: origin.z },
        radius: 5.2,
        element: 'lightning',
        intensity: 1.35,
        kind: 'burst',
        hitType,
        onFlatSurface: onFlat
      });

      if (hitType === 'water') {
        spawnWaterSteam(origin, 1.45, 16, 0xe2e8f0, true);
      }
    }

    function launchLightningSpear(volleyId = 0, volleyTotal = 1) {
      const spawnPos = getMouthWorldPosition(new THREE.Vector3());
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const vel = aimDir.clone().multiplyScalar(235);

      const spearGroup = new THREE.Group();
      spearGroup.position.copy(spawnPos).addScaledVector(aimDir, 4.5);

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xeefcff });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 9.4, 8), coreMat);
      shaft.rotation.x = Math.PI / 2;
      spearGroup.add(shaft);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.7, 6), coreMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 5.6;
      spearGroup.add(tip);

      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 2.1, 6), coreMat);
      tailCone.rotation.x = -Math.PI / 2;
      tailCone.position.z = -5.4;
      spearGroup.add(tailCone);

      const sheathMat = new THREE.MeshBasicMaterial({
        color: volleyTotal === 3 ? 0xfacc15 : 0xa855f7,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.16, 11.4, 8), sheathMat);
      sheath.rotation.x = Math.PI / 2;
      spearGroup.add(sheath);

      const rings = [];
      [-2.4, 0.8, 3.4].forEach((zOff, rIdx) => {
        const segs = 14;
        const pts = [];
        const baseR = 0.82 + (rIdx === 1 ? 0.34 : 0.12);
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const r = baseR + (i % 2 === 0 ? 0.36 : -0.24);
          pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, i % 2 === 0 ? 0.22 : -0.22));
        }
        const ringLine = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: rIdx % 2 === 0 ? 0x38f2ff : 0xd8b4fe,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        ringLine.position.z = zOff;
        spearGroup.add(ringLine);
        rings.push(ringLine);
      });

      const spearLight = new THREE.PointLight(0xa855f7, 26, 58, 1.5);
      spearGroup.add(spearLight);

      spearGroup.lookAt(spearGroup.position.clone().add(aimDir));
      scene.add(spearGroup);

      lightningSpears.push({
        group: spearGroup,
        rings,
        pos: spearGroup.position.clone(),
        vel,
        volleyId,
        volleyTotal,
        age: 0,
        trailTimer: 0
      });

      visualState.spitAnimTimer = 0.24;
      playLightningSpearLaunch();
    }

    function hideBeamVisuals() {
      lightningBeamGroup.visible = false;
      beamImpactOrb.visible = false;
      beamImpactLight.intensity = 0;
      for (let i = 0; i < beamArcLines.length; i++) beamArcLines[i].line.visible = false;
    }

    function stopLightningAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.teslaGain) audio.teslaGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.lightningBeamGain) audio.lightningBeamGain.gain.setTargetAtTime(0, t, 0.05);
    }

    function onSelect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      state.beamRemaining = 0;
      beamMarkTracker.active = false;
      hideBeamVisuals();
    }

    function onDeselect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      state.beamRemaining = 0;
      beamMarkTracker.active = false;
      hideBeamVisuals();
      stopLightningAudio();
    }

    function onAbilityChange() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      state.beamRemaining = 0;
      beamMarkTracker.active = false;
      hideBeamVisuals();
      stopLightningAudio();
    }

    function onFirePress(activeAbility) {
      if (state.beamRemaining > 0 || state.isCharging || state.burstRemaining > 0) return;
      if (activeAbility === 1 && state.spearCooldown > 0) return;
      state.isCharging = true;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
    }

    function onFireRelease(activeAbility) {
      if (!state.isCharging) return;
      const cfg = COMBAT_CONFIG.dragons.lightning;
      if (activeAbility === 1) {
        const pct = (state.chargeTime / cfg.spearTierChargeTime) * 100.0;
        const tiers = Math.min(3, Math.floor((pct + 0.5) / 100.0));
        state.isCharging = false;
        state.chargeTime = 0;
        state.lastTierBeep = 0;

        if (tiers >= 1) {
          const volleyId = state.nextVolleyId++;
          if (tiers === 3) {
            volleyHitTrackers.set(volleyId, { hitsByTarget: new Map(), age: 0.0 });
          }
          launchLightningSpear(volleyId, tiers);
          if (tiers > 1) {
            state.burstRemaining = tiers - 1;
            state.burstTimer = cfg.spearBurstInterval;
            state.activeVolleyId = volleyId;
            state.activeVolleyTotal = tiers;
          } else {
            state.spearCooldownTotal = 1.0;
            state.spearCooldown = state.spearCooldownTotal;
          }
        }
      } else {
        const isFullyCharged = state.chargeTime >= state.maxChargeTime - 0.015;
        state.isCharging = false;
        state.chargeTime = 0;
        if (isFullyCharged) {
          state.beamRemaining = state.beamDuration;
          beamMarkTracker.active = false;
          playLightningSpearLaunch();
        }
      }
    }

    function onPause() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      beamMarkTracker.active = false;
      stopLightningAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const tmpRightVec = new THREE.Vector3();
    const tmpUpVec = new THREE.Vector3();
    const tmpBeamStart = new THREE.Vector3();
    const tmpBeamEnd = new THREE.Vector3();
    const tmpBeamStep = new THREE.Vector3();
    const tmpBeamUp = new THREE.Vector3(0, 1, 0);

    function update(dt, elapsed, keys, activeAbility) {
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      const lCfg = COMBAT_CONFIG.dragons.lightning;

      // Eski 3x atış takipçilerini temizle
      volleyHitTrackers.forEach((tr, vid) => {
        tr.age += dt;
        if (tr.age > 8.0) volleyHitTrackers.delete(vid);
      });

      // 2x / 3x Ardışık atış kuyruğu (ard arda 0.16 sn arayla çıkar)
      if (state.burstRemaining > 0) {
        state.burstTimer -= dt;
        if (state.burstTimer <= 0) {
          launchLightningSpear(state.activeVolleyId, state.activeVolleyTotal);
          state.burstRemaining--;
          if (state.burstRemaining > 0) {
            state.burstTimer = lCfg.spearBurstInterval;
          } else {
            state.spearCooldownTotal = 0.85 + state.activeVolleyTotal * 0.25;
            state.spearCooldown = state.spearCooldownTotal;
          }
        }
      }

      if (state.spearCooldown > 0) {
        state.spearCooldown = Math.max(0, state.spearCooldown - dt);
        if (
          state.spearCooldown === 0 &&
          keys.KeyF &&
          activeAbility === 1 &&
          !state.isCharging &&
          state.burstRemaining === 0 &&
          state.beamRemaining <= 0
        ) {
          state.isCharging = true;
          state.chargeTime = 0;
          state.lastTierBeep = 0;
        }
      }

      let showChargeBar = false;
      let chargeRatio = 0;
      let isMaxed = false;
      let chargeLabel = '';
      let chargeValueText = '';
      let thresholdMark = null;

      // 1) Şarj fazı (Yetenek 1: 100/200/300% -> 1/2/3 top | Yetenek 2: 2 sn %100 Lazer)
      if (state.isCharging) {
        if (activeAbility === 1) {
          const maxSpearTime = lCfg.spearTierChargeTime * 3.0;
          state.chargeTime = Math.min(maxSpearTime, state.chargeTime + dt);
          chargeRatio = state.chargeTime / maxSpearTime;
          const pct = (state.chargeTime / lCfg.spearTierChargeTime) * 100.0;
          const readyTiers = Math.min(3, Math.floor((pct + 0.5) / 100.0));
          if (readyTiers > state.lastTierBeep) {
            state.lastTierBeep = readyTiers;
            playTeslaCrackle(0.065 + readyTiers * 0.02);
          }
          isMaxed = readyTiers === 3;
          showChargeBar = true;
          thresholdMark = readyTiers < 1 ? 1 / 3 : (readyTiers < 2 ? 2 / 3 : null);
          chargeLabel =
            readyTiers === 3
              ? '3x MAKS (3 ATIŞ · ÇARPILMA!)'
              : readyTiers === 2
              ? '2x HAZIR (2 ATIŞ)'
              : readyTiers === 1
              ? '1x HAZIR (1 ATIŞ)'
              : 'MIZRAK ŞARJI';
          chargeValueText = readyTiers > 0 ? `${Math.round(pct)}% (${readyTiers}x)` : `${Math.round(pct)}%`;
        } else {
          state.chargeTime = Math.min(state.maxChargeTime, state.chargeTime + dt);
          chargeRatio = state.chargeTime / state.maxChargeTime;
          isMaxed = chargeRatio >= 0.995;
          showChargeBar = true;
          chargeLabel = isMaxed ? 'HAZIR (BIRAK)' : 'YILDIRIM ŞARJI';
          chargeValueText = `${Math.round(chargeRatio * 100)}%`;
        }

        mouthChargeCore.visible = true;
        const coreScale = (0.45 + chargeRatio * 1.18) * (1.0 + Math.sin(elapsed * 38) * 0.09);
        mouthChargeCore.scale.setScalar(coreScale);
        mouthLight.intensity = 10 + chargeRatio * 30;
        visualState.bodyGlowIntensity = 0.3 + chargeRatio * 0.85;
        visualState.jawOpenTarget = 0.28 + chargeRatio * 0.34;

        state.sparkTimer += dt;
        if (state.sparkTimer > 0.032) {
          state.sparkTimer = 0;
          const spCount = 1 + Math.floor(chargeRatio * 2);
          for (let s = 0; s < spCount; s++) {
            spawnInwardSpark(tmpMouthPos, Math.random() > 0.45 ? 0x38f2ff : 0xc084fc, 3.0, 2.5 + chargeRatio * 2.2);
          }
        }

        state.crackleTimer += dt;
        if (state.crackleTimer > 0.14 - chargeRatio * 0.08) {
          state.crackleTimer = 0;
          playTeslaCrackle(0.025 + chargeRatio * 0.035);
        }

        if (audio.started && !audio.muted && audio.ctx) {
          const t = audio.ctx.currentTime;
          audio.teslaOsc1.frequency.setTargetAtTime(110 + chargeRatio * 110, t, 0.05);
          audio.teslaOsc2.frequency.setTargetAtTime(165 + chargeRatio * 165, t, 0.05);
          audio.teslaFilter.frequency.setTargetAtTime(620 + chargeRatio * 980, t, 0.05);
          audio.teslaGain.gain.setTargetAtTime(0.03 + chargeRatio * 0.05, t, 0.05);
        }
      } else {
        if (audio.started && audio.ctx && audio.teslaGain) {
          audio.teslaGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05);
        }
      }

      // 2) Mor Yıldırım Işını (Yetenek 2 — 120m dar/keskin lazer izi)
      if (state.beamRemaining > 0) {
        state.beamRemaining = Math.max(0, state.beamRemaining - dt);
        const remRatio = THREE.MathUtils.clamp(state.beamRemaining / state.beamDuration, 0, 1);

        showChargeBar = true;
        isMaxed = true;
        chargeRatio = remRatio;
        chargeLabel = 'MOR YILDIRIM';
        chargeValueText = `${state.beamRemaining.toFixed(1)}s`;

        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(1.25 + Math.sin(elapsed * 42) * 0.22);
        mouthLight.intensity = 34;
        visualState.bodyGlowIntensity = 1.0;
        visualState.jawOpenTarget = 0.62;

        if (audio.started && !audio.muted && audio.ctx) {
          const t = audio.ctx.currentTime;
          audio.lightningBeamOsc.frequency.setTargetAtTime(94 + Math.sin(elapsed * 32) * 14, t, 0.04);
          audio.lightningBeamFilter.frequency.setTargetAtTime(1150 + Math.sin(elapsed * 26) * 280, t, 0.04);
          audio.lightningBeamGain.gain.setTargetAtTime(0.11, t, 0.04);
        }

        const maxBeamRange = 120.0;
        tmpBeamStart.copy(tmpMouthPos);
        let hitDist = maxBeamRange;
        let beamHit = { hit: false, type: 'none', y: 0 };

        for (let d = 2.5; d <= maxBeamRange; d += 2.0) {
          tmpBeamStep.copy(tmpBeamStart).addScaledVector(tmpAimDir, d);
          const h = mapManager.checkAttackSurfaceHit(tmpBeamStep.x, tmpBeamStep.y, tmpBeamStep.z, 0.9);
          if (h.hit) {
            hitDist = d;
            beamHit = h;
            break;
          }
        }
        tmpBeamEnd.copy(tmpBeamStart).addScaledVector(tmpAimDir, hitDist);

        lightningBeamGroup.visible = true;
        lightningBeamGroup.position.copy(tmpBeamStart);
        lightningBeamGroup.quaternion.setFromUnitVectors(tmpBeamUp, tmpAimDir);
        const pulse = 0.88 + Math.sin(elapsed * 55) * 0.16;
        beamCoreMesh.scale.set(pulse, hitDist, pulse);
        beamGlowMesh.scale.set(pulse * 1.15, hitDist, pulse * 1.15);
        beamOuterMesh.scale.set(pulse * 1.25, hitDist, pulse * 1.25);

        tmpRightVec.set(-tmpAimDir.z, 0, tmpAimDir.x).normalize();
        tmpUpVec.crossVectors(tmpRightVec, tmpAimDir).normalize();
        for (let a = 0; a < beamArcLines.length; a++) {
          const arc = beamArcLines[a];
          arc.line.visible = true;
          const arr = arc.pts;
          const phase = elapsed * 24 + a * 1.7;
          for (let s = 0; s <= BEAM_ARC_SEGMENTS; s++) {
            const t = s / BEAM_ARC_SEGMENTS;
            const envelope = Math.sin(t * Math.PI);
            const spread = (0.55 + t * 2.15) * envelope;
            const twist = t * 14 + phase;
            const jx = (Math.cos(twist) * 0.65 + (Math.random() - 0.5) * 1.55) * spread;
            const jy = (Math.sin(twist) * 0.65 + (Math.random() - 0.5) * 1.55) * spread;
            arr[s * 3] = tmpBeamStart.x + tmpAimDir.x * (t * hitDist) + tmpRightVec.x * jx + tmpUpVec.x * jy;
            arr[s * 3 + 1] = tmpBeamStart.y + tmpAimDir.y * (t * hitDist) + tmpRightVec.y * jx + tmpUpVec.y * jy;
            arr[s * 3 + 2] = tmpBeamStart.z + tmpAimDir.z * (t * hitDist) + tmpRightVec.z * jx + tmpUpVec.z * jy;
          }
          arc.geo.attributes.position.needsUpdate = true;
        }

        for (let k = 0; k < 5; k++) {
          const t = Math.random();
          tmpBeamStep.copy(tmpBeamStart).addScaledVector(tmpAimDir, t * hitDist);
          tmpBeamStep.addScaledVector(tmpRightVec, (Math.random() - 0.5) * 2.2);
          tmpBeamStep.addScaledVector(tmpUpVec, (Math.random() - 0.5) * 2.2);
          spawnBeamSpark(
            tmpBeamStep,
            new THREE.Vector3((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26),
            Math.random() > 0.45 ? 0xe879f9 : 0x38f2ff
          );
        }

        if (beamHit.hit) {
          beamImpactOrb.visible = true;
          beamImpactOrb.position.copy(tmpBeamEnd);
          beamImpactOrb.scale.setScalar(0.9 + Math.random() * 0.65);
          beamImpactLight.position.copy(tmpBeamEnd);
          beamImpactLight.intensity = 38 + Math.random() * 14;

          for (let k = 0; k < 4; k++) {
            spawnBeamSpark(
              tmpBeamEnd,
              new THREE.Vector3((Math.random() - 0.5) * 34, 6 + Math.random() * 20, (Math.random() - 0.5) * 34),
              k % 2 === 0 ? 0x38f2ff : 0xc084fc
            );
          }

          if (beamHit.type === 'water') {
            beamMarkTracker.active = false;
            if (Math.random() < 0.35) {
              spawnWaterSteam(new THREE.Vector3(tmpBeamEnd.x, beamHit.y, tmpBeamEnd.z), 0.9, 2, 0xe2e8f0, true);
            }
          } else {
            const onFlat = beamHit.type === 'bridge' || beamHit.type === 'stone';
            emitWorldImpact({
              pos: { x: tmpBeamEnd.x, y: beamHit.y, z: tmpBeamEnd.z },
              radius: 2.2,
              element: 'lightning',
              intensity: 0.9,
              kind: 'continuous',
              hitType: beamHit.type,
              onFlatSurface: onFlat,
              tracker: beamMarkTracker
            });
          }
        } else {
          beamMarkTracker.active = false;
          beamImpactOrb.visible = false;
          beamImpactLight.position.copy(tmpBeamStart).addScaledVector(tmpAimDir, 28);
          beamImpactLight.intensity = 22;
        }
        if (queryEntityHitRay && dealEntityDamage) {
          laserDamageTimer += dt;
          if (laserDamageTimer >= 0.2) {
            const step = laserDamageTimer;
            laserDamageTimer = 0.0;
            const hitEntity = queryEntityHitRay(tmpBeamStart, tmpAimDir, 150.0, 2.4);
            if (hitEntity && hitEntity.target && hitEntity.target.entity && hitEntity.target.entity.alive) {
              const cfg = COMBAT_CONFIG.dragons.lightning;
              const isConductive = hitEntity.target.entity.statuses.conductiveTimer > 0;
              dealEntityDamage(hitEntity.target, {
                amount: cfg.laserDps * step,
                element: 'lightning',
                extraMult: isConductive ? COMBAT_CONFIG.multipliers.conductiveLaserMult : 1.0,
                tag: isConductive ? 'YÜKLÜ!' : ''
              });
              if (hitEntity.target.entity.alive) {
                hitEntity.target.entity.addShockMeter(cfg.laserShockRatePerSec * step);
              }
            }
          }
        }
      } else {
        laserDamageTimer = 0.0;
        beamMarkTracker.active = false;
        hideBeamVisuals();
        if (audio.started && audio.ctx && audio.lightningBeamGain) {
          audio.lightningBeamGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
        }
        if (!state.isCharging) {
          mouthChargeCore.visible = false;
          mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, dt * 12);
          visualState.bodyGlowIntensity = 0.0;
          visualState.jawOpenTarget = 0.0;
        }
      }

      // 3) Yıldırım Mızrağı Fizik ve Çarpışma
      for (let i = lightningSpears.length - 1; i >= 0; i--) {
        const sp = lightningSpears[i];
        sp.age += dt;
        sp.trailTimer += dt;
        let hitTriggered = false;

        const subSteps = 6;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          sp.pos.addScaledVector(sp.vel, sDt);
          const directTarget = queryEntityHitSphere ? queryEntityHitSphere(sp.pos.x, sp.pos.y, sp.pos.z, 1.35) : null;
          if (directTarget) {
            if (dealEntityDamage) {
              const cfg = COMBAT_CONFIG.dragons.lightning;
              dealEntityDamage(directTarget, {
                amount: cfg.spearBaseDamage,
                element: 'lightning'
              });
              // 1. Yetenek Mızrak: Yüklü işaretler + her top %30 Çarpılma Barı doldurur.
              // Yalnızca aynı 3x (300%) atışından çıkan 3 topun 3'ü de aynı hedefe isabet ederse bardan bağımsız ÇARPILMA tetiklenir!
              if (directTarget.entity && directTarget.entity.alive) {
                directTarget.entity.applyConductive(cfg.conductiveDuration);
                let triggeredBy3xCombo = false;
                if (sp.volleyTotal === 3 && volleyHitTrackers.has(sp.volleyId)) {
                  const tracker = volleyHitTrackers.get(sp.volleyId);
                  const prevHits = tracker.hitsByTarget.get(directTarget.id) || 0;
                  const nextHits = prevHits + 1;
                  tracker.hitsByTarget.set(directTarget.id, nextHits);
                  if (nextHits >= 3) {
                    triggeredBy3xCombo = true;
                    directTarget.entity.forceTriggerShock('3x TAM İSABET!');
                  }
                }
                if (!triggeredBy3xCombo) {
                  directTarget.entity.addShockMeter(cfg.spearShockFill, { raw: true });
                }
              }
            }
            spawnLightningStrike(sp.pos.clone(), 'target');
            playThunderStrike();
            hitTriggered = true;
            break;
          }
          const hit = mapManager.checkAttackSurfaceHit(sp.pos.x, sp.pos.y, sp.pos.z, 1.0);
          if (hit.hit) {
            spawnLightningStrike(new THREE.Vector3(sp.pos.x, hit.y, sp.pos.z), hit.type);
            playThunderStrike();
            hitTriggered = true;
            break;
          }
        }

        if (hitTriggered || sp.age > 5.5) {
          scene.remove(sp.group);
          lightningSpears.splice(i, 1);
          continue;
        }

        sp.group.position.copy(sp.pos);
        for (let r = 0; r < sp.rings.length; r++) {
          sp.rings[r].rotation.z += dt * (r % 2 === 0 ? 16 : -20);
        }

        if (sp.trailTimer > 0.018) {
          sp.trailTimer = 0;
          spawnBeamSpark(
            sp.pos,
            new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
            Math.random() > 0.5 ? 0x38f2ff : 0xc084fc
          );
        }
      }

      // 4) Kıvılcım Havuzu Güncellemesi
      let beamSparkDirty = false;
      for (let i = 0; i < BEAM_SPARK_POOL; i++) {
        const sp = beamSparks[i];
        if (!sp.active) continue;
        beamSparkDirty = true;
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.active = false;
          beamSparkDummy.scale.set(0, 0, 0);
          beamSparkDummy.updateMatrix();
          beamSparkInst.setMatrixAt(i, beamSparkDummy.matrix);
        } else {
          sp.pos.addScaledVector(sp.vel, dt);
          sp.vel.multiplyScalar(0.92);
          beamSparkDummy.position.copy(sp.pos);
          beamSparkDummy.rotation.set(elapsed * 8 + i, elapsed * 10, 0);
          beamSparkDummy.scale.setScalar(Math.min(1.3, sp.life * 3.4));
          beamSparkDummy.updateMatrix();
          beamSparkInst.setMatrixAt(i, beamSparkDummy.matrix);
        }
      }
      if (beamSparkDirty) beamSparkInst.instanceMatrix.needsUpdate = true;

      // 5) Gökyüzünden Düşen Şimşekler
      for (let i = lightningStrikes.length - 1; i >= 0; i--) {
        const ls = lightningStrikes[i];
        ls.life -= dt * 2.2;
        if (ls.life <= 0) {
          scene.remove(ls.group);
          lightningStrikes.splice(i, 1);
        } else {
          const f = ls.life;
          ls.colMat.opacity = f * 0.92;
          ls.haloMat.opacity = f * 0.55;
          for (let b = 0; b < ls.boltMats.length; b++) ls.boltMats[b].opacity = f * 0.98;
          const rGrow = 1.0 + (1.0 - f) * 4.2;
          ls.ringMesh.scale.set(rGrow, rGrow, 1);
          ls.ringMat.opacity = f * 0.9;
          ls.light.intensity = f * 68;
        }
      }

      return {
        showChargeBar,
        isMaxed,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        slot1CooldownRatio: state.spearCooldown / Math.max(0.1, state.spearCooldownTotal)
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