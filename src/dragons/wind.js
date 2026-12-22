import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { envState } from '../core/environment.js';
import { HOVER_FORWARD_SPEED } from './dragonBase.js';
import {
  updateWindShieldAudio,
  updateWindWaveLoopAudio,
  stopWindAudio,
  playWindThresholdCrack,
  playWindFwump,
  playWindArrowShot,
  playWindArrowImpact,
  playWindMergeComplete,
  playWindDecayDisperse,
  playWindReject
} from '../core/windAudio.js';

// --- AYARLANABİLİR PARAMETRELER ---
export const WIND_ARROW_CONFIG = {
  minSpeedOffsetHud: 10.0, // V_min = V_hover_ileri(HUD) + 10
  tapThreshold: 0.25,      // 0 - 0.25 sn bas-çek atış, üstü birleştirme
  mergeDuration: 0.85,     // Birleştirme barı dolum süresi (sn)
  decayDuration: 12.0,     // Düşük hızda/yerde/hover'da okların dağılma süresi (sn)
  decayWarnStart: 9.0,     // Son 3 saniyede titreme ve şeffaflaşma uyarısı
  arrowSpeed: 125.0,       // Ok uçuş hızı (m/sn)
  arrowMaxLife: 2.2,
  tierRadius: { 1: 5.5, 2: 10.0, 3: 17.5 },     // Boğaz ölçeğine oranlı patlama yarıçapı (m)
  tierImpulse: { 1: 11.0, 2: 22.0, 3: 44.0 },   // 1x / 2x / 4x itme kuvveti
  regenRateMultiplier: 1.33, // Ok dolma hızı +%33 güçlendirme
  regenTimeByHudSpeed(hudSpeed) {
    if (hudSpeed > 300) return 2.5;
    if (hudSpeed > 250) return 4.0;
    if (hudSpeed > 200) return 6.0;
    return 8.0;
  }
};

export const WIND_SHIELD_CONFIG = {
  diveRadius: 2.8,          // Dalış konisi yarıçapı (Boğaz ölçeği)
  waveRadius: 12.6,          // Silindirik dalga yarıçapı (1.5x genişleme)
  waveLength: 9.5,          // İlerleyen silindir dilimi kalınlığı (m)
  waveSpeed: 72.0,          // Dalga ilerleme hızı (m/sn)
  waveMaxRange: 90.0,       // 0-30m / 30-60m / 60-90m kademeli menzil
  waveBaseImpulse: 28.0,    // J_maks temel itme katsayısı
  diveSinMin: 0.26,         // ~15 derece dalış başlangıcı
  diveSinMax: 0.91,         // ~65 derece tam dalış
  accelRate: 2.7,           // Hızlanma katsayısı (k_ivme)
  decayRate: 0.6,           // Yavaşlama katsayısı (k_sönüm ~1.83 sn sapan penceresi)
  flareDuration: 0.65,      // Kuadratik frenleme -> hover geçiş süresi (sn)
  cooldownMin: 3.0,
  cooldownMax: 6.5,
  cancelCooldown: 1.0
};

export const windDragonDef = {
  id: 'wind',
  name: 'Rüzgar Ejderhası',
  subtitle: 'Hava Okları & Fırtına Dalgası',
  theme: {
    scalePalette: {
      bg: '#1c2633',
      scaleCenter: '#cbd5e1',
      scaleMid: '#64748b',
      scaleEdge: '#bae6fd',
      roughBg: '#6c7a89',
      roughScale: '#334155'
    },
    silhouetteScale: { x: 0.9, y: 0.92, z: 1.06 },
    wingScale: { x: 1.08, y: 0.9, z: 0.78 }, // İnce, aerodinamik kanat
    tailScale: { x: 0.9, y: 0.9, z: 1.28 },  // Uzun dengeleyici kuyruk
    agilityMultiplier: 1.28,                 // Yüksek hızda kolay manevra pasifi
    maxDivePitch: 1.15,                      // ~66 derece rahat dalış açısı
    metalness: 0.38,
    roughness: 0.38,
    metalColor: 0x94a3b8,
    hornColor: 0x334155,
    eyeColor: 0x7dd3fc,
    gapBaseColor: 0x1e3a5f,
    hasChestCore: false,
    hasWingCrystals: false,
    wingBase: 0x334155,
    wingSubsurface: 0x7dd3fc,
    wingGlowBoost: 0.14,
    wingVeinIntensity: 0.55,
    wingOpacity: 0.86,
    glowColorLow: 0x38bdf8,
    glowColorHigh: 0xe0f2fe,
    nightGlowIntensity: 0.24,
    trailColor: 0xe0f2fe,
    mouthCoreColor: 0xf0f9ff,
    mouthAuraColor: 0x7dd3fc,
    mouthLightColor: 0xbae6fd,
    previewKeyColor: 0xeef6ff,
    previewRimColor: 0x7dd3fc,
    previewGapEmissive: 0x7dd3fc,
    previewGapIntensity: 0.9,
    hudAccent: '#7dd3fc',
    hudGlow: 'rgba(125, 211, 252, 0.42)',
    hudBarGradient: 'linear-gradient(90deg, #38bdf8, #bae6fd, #ffffff)',
    slot1: {
      icon: '🏹',
      name: 'Hava Okları',
      title: 'Bas-çek: Atış | Basılı tut (tam doluyken): 4→2→1 Birleştir. Uçuş hızıyla pasif dolar.'
    },
    slot2: {
      icon: '🌪️',
      name: 'Fırtına Dalgası',
      title: 'Basılı tut: Kalkan +%25 / Dalış +%40 hız. Bırakınca gövde yönünde rüzgar dalgası ve Hover!'
    }
  },

  createController(ctx) {
    const {
      scene,
      mapManager,
      dragonSys,
      emitWorldImpact,
      spawnWaterSteam,
      getMouthWorldPosition,
      getDragonAimDirection
    } = ctx;
    const { dragonRoot, extraGroup, flight, visualState } = dragonSys;

    const state = {
      selected: false,

      // Yetenek 1: Hava Okları (Tek kademeli — karışık ok oluşmaz)
      arrowTier: 1,
      arrowCount: 4,
      regenProgress: 0.0,
      decayTimer: 0.0,
      s1Holding: false,
      holdTimer: 0.0,
      mergeProgress: 0.0,
      rejectionPlayed: false,
      mergeCompletedThisHold: false,

      // Yetenek 2: Hava Yaran Kalkan & Dalış Dalgası
      windShieldActive: false,
      shieldSpeed: 38.0,
      diveCharge: 0.0,
      thresholdCrossed: false,
      s2Cooldown: 0.0,
      s2CooldownTotal: 1.0
    };

    // --- 1) EJDERHA ÜZERİNDEKİ HAVUZLANMIŞ 4 HAVA OKU MESH'İ ---
    const backArrowsGroup = new THREE.Group();
    backArrowsGroup.visible = false;
    extraGroup.add(backArrowsGroup);

    const backArrowGeo = new THREE.ConeGeometry(0.24, 2.6, 6);
    backArrowGeo.rotateX(Math.PI / 2);
    const backArrowSlots = [];
    const tier1Positions = [
      [-1.35, 1.35, 0.3],
      [1.35, 1.35, 0.3],
      [-2.15, 1.15, -0.55],
      [2.15, 1.15, -0.55]
    ];
    const tier2Positions = [
      [-1.05, 1.55, 0.15],
      [1.05, 1.55, 0.15]
    ];

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(backArrowGeo, mat);
      backArrowsGroup.add(mesh);
      backArrowSlots.push({ mesh, mat });
    }

    // --- 2) HAVA YARAN DALIŞ KALKANI (Tek Kullanımlık Yeniden Kullanılan Koni) ---
    const shieldGroup = new THREE.Group();
    shieldGroup.visible = false;
    extraGroup.add(shieldGroup);

    const shieldConeGeo = new THREE.ConeGeometry(WIND_SHIELD_CONFIG.diveRadius, 7.6, 20, 1, true);
    shieldConeGeo.rotateX(Math.PI / 2);
    const shieldConeMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shieldConeMesh = new THREE.Mesh(shieldConeGeo, shieldConeMat);
    shieldConeMesh.position.set(0, 0.15, 4.6);
    shieldGroup.add(shieldConeMesh);

    const shieldRingGeo = new THREE.TorusGeometry(WIND_SHIELD_CONFIG.diveRadius * 0.72, 0.07, 6, 24);
    const shieldRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shieldRingMesh = new THREE.Mesh(shieldRingGeo, shieldRingMat);
    shieldRingMesh.position.set(0, 0.15, 2.2);
    shieldGroup.add(shieldRingMesh);

    // --- 3) HAVUZLANMIŞ HAVA OKU MERMİLERİ VE BASINÇ HALKALARI ---
    const MAX_ARROWS = 12;
    const arrowProjGeo = new THREE.ConeGeometry(0.32, 3.2, 7);
    arrowProjGeo.rotateX(Math.PI / 2);
    const arrowRingGeo = new THREE.TorusGeometry(0.65, 0.06, 6, 16);

    const activeArrows = [];
    for (let i = 0; i < MAX_ARROWS; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const cone = new THREE.Mesh(arrowProjGeo, mat);
      const ring = new THREE.Mesh(arrowRingGeo, mat);
      ring.position.z = -0.7;
      grp.add(cone, ring);
      scene.add(grp);
      activeArrows.push({
        active: false,
        tier: 1,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        life: 0,
        grp,
        mat
      });
    }
    let arrowWriteIdx = 0;

    const MAX_SHOCKS = 14;
    const shockSphereGeo = new THREE.SphereGeometry(1.0, 14, 12);
    const shockRingGeo = new THREE.RingGeometry(0.72, 1.0, 26);
    shockRingGeo.rotateX(-Math.PI / 2);
    const shockPool = [];
    for (let i = 0; i < MAX_SHOCKS; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        wireframe: false
      });
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sphere = new THREE.Mesh(shockSphereGeo, sMat);
      const ring = new THREE.Mesh(shockRingGeo, rMat);
      sphere.visible = false;
      ring.visible = false;
      scene.add(sphere, ring);
      shockPool.push({
        active: false,
        sphere,
        ring,
        sMat,
        rMat,
        targetRadius: 6.0,
        life: 0,
        decaySpeed: 2.6
      });
    }
    let shockWriteIdx = 0;

    function spawnPressureShock(origin, radius, tier) {
      const slot = shockPool[shockWriteIdx];
      shockWriteIdx = (shockWriteIdx + 1) % MAX_SHOCKS;
      slot.active = true;
      slot.life = 1.0;
      slot.targetRadius = radius;
      slot.decaySpeed = tier === 3 ? 1.85 : (tier === 2 ? 2.25 : 2.75);
      slot.sphere.position.copy(origin);
      slot.ring.position.set(origin.x, origin.y + 0.35, origin.z);
      slot.sphere.scale.setScalar(0.8);
      slot.ring.scale.set(0.8, 1, 0.8);
      slot.sphere.visible = true;
      slot.ring.visible = true;
    }

    function detonateAirArrow(proj, hitPos, hitType) {
      proj.active = false;
      proj.grp.visible = false;

      const tier = proj.tier;
      const radius = WIND_ARROW_CONFIG.tierRadius[tier] || 5.5;
      const impulse = WIND_ARROW_CONFIG.tierImpulse[tier] || 11.0;

      spawnPressureShock(hitPos, radius, tier);
      playWindArrowImpact(tier);

      if (ctx.applyWindRadialForce) {
        ctx.applyWindRadialForce(hitPos, radius, impulse);
      }

      if (hitType === 'water') {
        spawnWaterSteam(new THREE.Vector3(hitPos.x, 0.35, hitPos.z), 0.9 + tier * 0.5, 6 + tier * 4, 0xf0f9ff, false);
      } else if (hitType && hitType !== 'air') {
        const onFlat = hitType === 'bridge' || hitType === 'stone';
        emitWorldImpact({
          pos: { x: hitPos.x, y: hitPos.y, z: hitPos.z },
          radius: radius * 0.85,
          element: 'wind',
          intensity: 0.7 + tier * 0.35,
          kind: 'arrow',
          hitType,
          onFlatSurface: onFlat
        });
      }

      if (envState.snowIntensity > 0 || envState.rainIntensity > 0) {
        spawnWaterSteam(hitPos, 0.8 + tier * 0.35, 4 + tier * 2, 0xe2e8f0, false);
      }
    }

    function fireAirArrow() {
      const origin = getMouthWorldPosition(new THREE.Vector3());
      const dir = getDragonAimDirection(new THREE.Vector3());
      const tier = state.arrowTier;

      const slot = activeArrows[arrowWriteIdx];
      arrowWriteIdx = (arrowWriteIdx + 1) % MAX_ARROWS;
      slot.active = true;
      slot.tier = tier;
      slot.life = WIND_ARROW_CONFIG.arrowMaxLife;
      slot.pos.copy(origin).addScaledVector(dir, 2.2);
      slot.prevPos.copy(slot.pos);
      slot.dir.copy(dir);

      const scale = tier === 3 ? 2.1 : (tier === 2 ? 1.45 : 1.0);
      slot.grp.position.copy(slot.pos);
      slot.grp.scale.setScalar(scale);
      slot.grp.lookAt(slot.pos.x + dir.x * 10, slot.pos.y + dir.y * 10, slot.pos.z + dir.z * 10);
      slot.mat.color.setHex(tier === 3 ? 0xffffff : (tier === 2 ? 0xbae6fd : 0x7dd3fc));
      slot.grp.visible = true;

      state.arrowCount = Math.max(0, state.arrowCount - 1);
      if (state.arrowCount === 0) {
        state.arrowTier = 1;
      }

      visualState.spitAnimTimer = 0.24;
      playWindArrowShot(tier);
    }

    // --- 4) HAVUZLANMIŞ İLERLEYEN SİLİNDİRİK RÜZGAR DALGALARI ---
    const MAX_WAVES = 3;
    const waveCylGeo = new THREE.CylinderGeometry(
      WIND_SHIELD_CONFIG.waveRadius,
      WIND_SHIELD_CONFIG.waveRadius,
      WIND_SHIELD_CONFIG.waveLength,
      18,
      1,
      true
    );
    waveCylGeo.rotateX(Math.PI / 2);
    const waveRingGeo = new THREE.TorusGeometry(WIND_SHIELD_CONFIG.waveRadius * 0.94, 0.14, 7, 24);
    const wavePool = [];

    for (let i = 0; i < MAX_WAVES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const cylMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const cyl = new THREE.Mesh(waveCylGeo, cylMat);
      grp.add(cyl);

      const rings = [];
      for (let r = 0; r < 3; r++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const ring = new THREE.Mesh(waveRingGeo, rMat);
        ring.position.z = WIND_SHIELD_CONFIG.waveLength * (0.45 - r * 0.4);
        grp.add(ring);
        rings.push({ mesh: ring, mat: rMat });
      }
      scene.add(grp);
      wavePool.push({
        active: false,
        origin: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        frontDist: 0,
        powerE: 1.0,
        hitTargets: new Set(),
        surfaceTick: 0,
        grp,
        cylMat,
        rings
      });
    }
    let waveWriteIdx = 0;

    function launchWindCylinderWave(powerE) {
      // Yalnızca gövdenin baktığı ileri yöne çıkar (nişangâh/aim değil)
      const bodyFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(dragonRoot.quaternion).normalize();
      const startPos = dragonRoot.position.clone().addScaledVector(bodyFwd, 5.2);

      const w = wavePool[waveWriteIdx];
      waveWriteIdx = (waveWriteIdx + 1) % MAX_WAVES;
      w.active = true;
      w.origin.copy(startPos);
      w.dir.copy(bodyFwd);
      w.frontDist = WIND_SHIELD_CONFIG.waveLength * 0.5;
      w.powerE = powerE;
      w.hitTargets.clear();
      w.surfaceTick = 0;

      w.grp.position.copy(startPos);
      w.grp.lookAt(startPos.x + bodyFwd.x * 10, startPos.y + bodyFwd.y * 10, startPos.z + bodyFwd.z * 10);
      w.grp.visible = true;
    }

    function canMergeArrows() {
      return (state.arrowTier === 1 && state.arrowCount === 4) || (state.arrowTier === 2 && state.arrowCount === 2);
    }

    function resetShieldState() {
      state.windShieldActive = false;
      state.diveCharge = 0.0;
      state.thresholdCrossed = false;
      flight.speedOverride = null;
      shieldGroup.visible = false;
      visualState.cameraFx.fovBoost = 0.0;
      visualState.cameraFx.shakeIntensity = 0.0;
    }

    function onSelect() {
      state.selected = true;
      backArrowsGroup.visible = true;
      resetShieldState();
    }

    function onDeselect() {
      state.selected = false;
      state.s1Holding = false;
      state.holdTimer = 0;
      state.mergeProgress = 0;
      backArrowsGroup.visible = false;
      resetShieldState();
      stopWindAudio();
    }

    function onAbilityChange() {
      if (state.s1Holding) {
        state.s1Holding = false;
        state.holdTimer = 0;
        state.mergeProgress = 0;
      }
      if (state.windShieldActive) {
        resetShieldState();
        state.s2CooldownTotal = WIND_SHIELD_CONFIG.cancelCooldown;
        state.s2Cooldown = state.s2CooldownTotal;
        updateWindShieldAudio(false, 0, 0);
      }
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        state.s1Holding = true;
        state.holdTimer = 0.0;
        state.mergeProgress = 0.0;
        state.rejectionPlayed = false;
        state.mergeCompletedThisHold = false;

        // 0 ok varken anında tek seferlik sadece sesli reddetme
        if (state.arrowCount === 0) {
          playWindReject();
          state.rejectionPlayed = true;
        }
      } else {
        if (state.s2Cooldown > 0 || flight.isGrounded || flight.hoverMode || flight.flare.active) {
          return;
        }
        state.windShieldActive = true;
        state.shieldSpeed = Math.max(flight.speed, flight.baseCruiseSpeed * 1.1);
        state.diveCharge = 0.0;
        state.thresholdCrossed = false;
      }
    }

    function onFireRelease(activeAbility) {
      if (activeAbility === 1) {
        if (!state.s1Holding) return;
        const wasTap = state.holdTimer <= WIND_ARROW_CONFIG.tapThreshold;
        state.s1Holding = false;
        state.holdTimer = 0.0;
        state.mergeProgress = 0.0;

        if (wasTap && !state.mergeCompletedThisHold && !state.rejectionPlayed && state.arrowCount > 0) {
          fireAirArrow();
        }
      } else {
        if (!state.windShieldActive) return;
        const powerE = state.diveCharge;
        const releaseSpeed = state.shieldSpeed;
        resetShieldState();
        updateWindShieldAudio(false, 0, 0);

        if (powerE > 0.0) {
          launchWindCylinderWave(powerE);
          dragonSys.triggerWindFlare(WIND_SHIELD_CONFIG.flareDuration, releaseSpeed);
          playWindFwump(powerE);
          state.s2CooldownTotal = THREE.MathUtils.lerp(
            WIND_SHIELD_CONFIG.cooldownMin,
            WIND_SHIELD_CONFIG.cooldownMax,
            powerE
          );
          state.s2Cooldown = state.s2CooldownTotal;
        } else {
          state.s2CooldownTotal = WIND_SHIELD_CONFIG.cancelCooldown;
          state.s2Cooldown = state.s2CooldownTotal;
        }
      }
    }

    function onPause() {
      state.s1Holding = false;
      state.holdTimer = 0;
      state.mergeProgress = 0;
      resetShieldState();
      stopWindAudio();
    }

    const tmpBodyFwd = new THREE.Vector3();
    const tmpWavePos = new THREE.Vector3();

    function update(dt, elapsed, keys, activeAbility) {
      const safeDt = Math.min(dt, 0.05);
      if (state.s2Cooldown > 0) state.s2Cooldown = Math.max(0, state.s2Cooldown - safeDt);

      // ============================================================
      // YETENEK 1: PASİF DOLUM + 12 SN DAĞILMA (2. Yetenekteyken de çalışır)
      // ============================================================
      const hudSpeed = flight.speed * 3.6;
      const minArrowHudSpeed = HOVER_FORWARD_SPEED * 3.6 + WIND_ARROW_CONFIG.minSpeedOffsetHud;
      const isLowState = flight.isGrounded || flight.hoverMode || hudSpeed <= minArrowHudSpeed;

      if (!isLowState && state.arrowTier === 1 && state.arrowCount < 4) {
        const tPerArrow = WIND_ARROW_CONFIG.regenTimeByHudSpeed(hudSpeed);
        state.regenProgress += (safeDt * WIND_ARROW_CONFIG.regenRateMultiplier) / tPerArrow;
        if (state.regenProgress >= 1.0) {
          state.arrowCount = Math.min(4, state.arrowCount + 1);
          state.regenProgress = state.arrowCount >= 4 ? 0.0 : state.regenProgress - 1.0;
        }
      }

      if (isLowState && (state.arrowCount > 0 || state.regenProgress > 0)) {
        state.decayTimer += safeDt;
        if (state.decayTimer >= WIND_ARROW_CONFIG.decayDuration) {
          state.arrowCount = 0;
          state.arrowTier = 1;
          state.regenProgress = 0.0;
          state.decayTimer = 0.0;
          state.mergeProgress = 0.0;
          playWindDecayDisperse();
        }
      } else {
        state.decayTimer = 0.0;
      }

      // Yetenek 1 Basılı Tutma -> Birleştirme veya Tek Seferlik Sesli Reddetme
      if (state.s1Holding && activeAbility === 1) {
        if (!keys.KeyF) {
          onFireRelease(1);
        } else {
          state.holdTimer += safeDt;
          if (state.holdTimer > WIND_ARROW_CONFIG.tapThreshold && !state.mergeCompletedThisHold) {
            if (canMergeArrows()) {
              state.mergeProgress += safeDt / WIND_ARROW_CONFIG.mergeDuration;
              if (state.mergeProgress >= 1.0) {
                if (state.arrowTier === 1 && state.arrowCount === 4) {
                  state.arrowTier = 2;
                  state.arrowCount = 2;
                } else if (state.arrowTier === 2 && state.arrowCount === 2) {
                  state.arrowTier = 3;
                  state.arrowCount = 1;
                }
                state.mergeProgress = 0.0;
                state.mergeCompletedThisHold = true;
                playWindMergeComplete(state.arrowTier);
              }
            } else if (!state.rejectionPlayed) {
              playWindReject();
              state.rejectionPlayed = true;
            }
          }
        }
      }

      // Ejderha sırtındaki 4 havuzlanmış okun görsel güncellemesi
      if (state.selected) {
        backArrowsGroup.visible = state.arrowCount > 0;
        const decayFade =
          state.decayTimer >= WIND_ARROW_CONFIG.decayWarnStart
            ? THREE.MathUtils.clamp(
                (WIND_ARROW_CONFIG.decayDuration - state.decayTimer) /
                  (WIND_ARROW_CONFIG.decayDuration - WIND_ARROW_CONFIG.decayWarnStart),
                0.15,
                1.0
              )
            : 1.0;
        const decayJitter = state.decayTimer >= WIND_ARROW_CONFIG.decayWarnStart ? Math.sin(elapsed * 38) * 0.09 : 0.0;

        for (let i = 0; i < 4; i++) {
          const slot = backArrowSlots[i];
          if (i >= state.arrowCount) {
            slot.mesh.visible = false;
            continue;
          }
          slot.mesh.visible = true;
          const mProg = state.mergeProgress;
          const hoverBob = Math.sin(elapsed * 4.5 + i * 1.4) * 0.08;

          if (state.arrowTier === 1) {
            const p = tier1Positions[i];
            slot.mesh.position.set(
              THREE.MathUtils.lerp(p[0], p[0] * 0.45, mProg) + decayJitter,
              p[1] + hoverBob,
              p[2]
            );
            slot.mesh.scale.setScalar(0.85 + mProg * 0.25);
            slot.mat.color.setHex(0x7dd3fc);
          } else if (state.arrowTier === 2) {
            const p = tier2Positions[i % 2];
            slot.mesh.position.set(
              THREE.MathUtils.lerp(p[0], 0, mProg) + decayJitter,
              p[1] + hoverBob,
              p[2]
            );
            slot.mesh.scale.setScalar(1.3 + mProg * 0.3);
            slot.mat.color.setHex(0xbae6fd);
          } else {
            slot.mesh.position.set(decayJitter, 1.85 + hoverBob, 0.25);
            slot.mesh.scale.setScalar(1.85);
            slot.mat.color.setHex(0xffffff);
          }
          slot.mat.opacity = 0.85 * decayFade;
        }
      }

      // ============================================================
      // YETENEK 2: HAVA YARAN KALKAN & ASİMETRİK DALIŞ İVMESİ
      // ============================================================
      if (state.windShieldActive) {
        if (!keys.KeyF || flight.isGrounded || flight.hoverMode) {
          onFireRelease(2);
        } else {
          // Shift dahil aktif baz hız (V_baz)
          const vBase = flight.baseCruiseSpeed;
          tmpBodyFwd.set(0, 0, 1).applyQuaternion(dragonRoot.quaternion).normalize();

          // Dalış hizalanma faktörü: a_dalış ∈ [0, 1]
          const aDive = THREE.MathUtils.clamp(
            (-tmpBodyFwd.y - WIND_SHIELD_CONFIG.diveSinMin) /
              (WIND_SHIELD_CONFIG.diveSinMax - WIND_SHIELD_CONFIG.diveSinMin),
            0.0,
            1.0
          );
          const mSpeed = 1.25 + 0.15 * aDive;
          const vTarget = vBase * mSpeed;

          // Asimetrik ivme: hızlanma hızlı (2.7), yavaşlama ağır (0.6 -> ~1.83 sn sapan penceresi)
         // Dalışta hızlan; F basılıyken düz uçuşta barı koru, sadece yukarı tırmanırken (y > 0.08) azalt
          const isClimbing = tmpBodyFwd.y > 0.08;
          if (vTarget > state.shieldSpeed) {
            state.shieldSpeed = THREE.MathUtils.lerp(
              state.shieldSpeed,
              vTarget,
              1.0 - Math.exp(-WIND_SHIELD_CONFIG.accelRate * safeDt)
            );
          } else if (isClimbing) {
            state.shieldSpeed = THREE.MathUtils.lerp(
              state.shieldSpeed,
              vTarget,
              1.0 - Math.exp(-WIND_SHIELD_CONFIG.decayRate * safeDt)
            );
          } else {
            // Düz uçuşta mevcut hızı/şarjı koru (Shift bırakılırsa yeni tavanı aşmasın)
            state.shieldSpeed = Math.min(state.shieldSpeed, 1.40 * vBase);
          }
          flight.speedOverride = state.shieldSpeed;

          const vThresh = 1.30 * vBase;
          const vMax = 1.40 * vBase;
          state.diveCharge = THREE.MathUtils.clamp((state.shieldSpeed - vThresh) / Math.max(0.1, vMax - vThresh), 0, 1);

          if (state.diveCharge > 0.01 && !state.thresholdCrossed) {
            state.thresholdCrossed = true;
            playWindThresholdCrack();
          } else if (state.diveCharge <= 0.0) {
            state.thresholdCrossed = false;
          }

          // Kalkan konisi ve kamera FOV / titreme geri bildirimi
          shieldGroup.visible = true;
          const machGlow = state.diveCharge;
          shieldConeMat.color.setHex(machGlow > 0.02 ? 0xf0f9ff : 0x7dd3fc);
          shieldConeMat.opacity = 0.24 + machGlow * 0.34 + Math.sin(elapsed * 28) * 0.03;
          shieldRingMat.opacity = 0.2 + machGlow * 0.55;
          shieldConeMesh.rotation.z = elapsed * (4.0 + machGlow * 8.0);
          shieldRingMesh.scale.setScalar(0.95 + Math.sin(elapsed * 20) * 0.08);

          visualState.cameraFx.fovBoost = 6.0 + machGlow * 12.0;
          visualState.cameraFx.shakeIntensity = 0.08 + machGlow * 0.24;

          const speedNorm = THREE.MathUtils.clamp((state.shieldSpeed - 35) / 60, 0, 1);
          updateWindShieldAudio(true, speedNorm, machGlow);
        }
      } else {
        visualState.cameraFx.fovBoost = THREE.MathUtils.lerp(visualState.cameraFx.fovBoost, 0.0, safeDt * 7.5);
        visualState.cameraFx.shakeIntensity = THREE.MathUtils.lerp(visualState.cameraFx.shakeIntensity, 0.0, safeDt * 9.0);
        updateWindShieldAudio(false, 0, 0);
      }

      // ============================================================
      // AKTİF HAVA OKLARININ SEGMENT ÇARPIŞMASI VE GÜNCELLEMESİ
      // ============================================================
      for (let i = 0; i < MAX_ARROWS; i++) {
        const proj = activeArrows[i];
        if (!proj.active) continue;
        proj.life -= safeDt;
        if (proj.life <= 0) {
          detonateAirArrow(proj, proj.pos, 'air');
          continue;
        }

        proj.prevPos.copy(proj.pos);
        const stepDist = WIND_ARROW_CONFIG.arrowSpeed * safeDt;
        const subSteps = 3;
        let hitDetected = false;

        for (let s = 1; s <= subSteps; s++) {
          const frac = s / subSteps;
          const px = proj.prevPos.x + proj.dir.x * stepDist * frac;
          const py = proj.prevPos.y + proj.dir.y * stepDist * frac;
          const pz = proj.prevPos.z + proj.dir.z * stepDist * frac;

          // Önce test hedefleriyle doğrudan çarpışma kontrolü + hız & tier ölçekli hasar
          const directTarget = ctx.queryEntityHitSphere
            ? ctx.queryEntityHitSphere(px, py, pz, 1.2 + proj.tier * 0.5)
            : null;
          if (directTarget) {
            proj.pos.set(px, py, pz);
            if (ctx.dealEntityDamage) {
              const cfg = COMBAT_CONFIG.dragons.wind;
              const spdT = THREE.MathUtils.clamp(
                (dragonSys.flight.speed - cfg.speedRefMin) / Math.max(1, cfg.speedRefMax - cfg.speedRefMin),
                0,
                1
              );
              const speedMult = THREE.MathUtils.lerp(cfg.speedScaleMin, cfg.speedScaleMax, spdT);
              const tierMult = 1.0 + (proj.tier || 0) * cfg.arrowTierMult;
              ctx.dealEntityDamage(directTarget, {
                amount: cfg.arrowBaseDamage,
                element: 'wind',
                extraMult: speedMult * tierMult
              });
            }
            detonateAirArrow(proj, proj.pos, 'target');
            hitDetected = true;
            break;
          }

          const surf = mapManager.checkAttackSurfaceHit(px, py, pz, 0.85);
          if (surf.hit) {
            proj.pos.set(px, surf.y, pz);
            detonateAirArrow(proj, proj.pos, surf.type);
            hitDetected = true;
            break;
          }
        }

        if (!hitDetected) {
          proj.pos.addScaledVector(proj.dir, stepDist);
          proj.grp.position.copy(proj.pos);
          proj.grp.rotation.z += safeDt * 12.0;
        }
      }

      // Basınç halkaları güncellemesi
      for (let i = 0; i < MAX_SHOCKS; i++) {
        const sh = shockPool[i];
        if (!sh.active) continue;
        sh.life -= safeDt * sh.decaySpeed;
        if (sh.life <= 0) {
          sh.active = false;
          sh.sphere.visible = false;
          sh.ring.visible = false;
        } else {
          const prog = 1.0 - sh.life;
          const ease = 1.0 - Math.pow(1.0 - prog, 3);
          const curR = 0.8 + sh.targetRadius * ease;
          sh.sphere.scale.setScalar(curR * 0.72);
          sh.sMat.opacity = sh.life * 0.32;
          sh.ring.scale.set(curR, 1, curR);
          sh.rMat.opacity = sh.life * 0.78;
        }
      }

      // Dalış Kalkanı savunma durumunu her kare oyuncu varlığına aktar (-%45 alınan hasar!)
      if (ctx.playerEntity) {
        ctx.playerEntity.setWindShield(state.windShieldActive);
      }

      // ============================================================
      // İLERLEYEN SİLİNDİRİK RÜZGAR DALGALARI GÜNCELLEMESİ
      // ============================================================
      let loudestWave = 0.0;
      for (let i = 0; i < MAX_WAVES; i++) {
        const w = wavePool[i];
        if (!w.active) continue;

        w.frontDist += WIND_SHIELD_CONFIG.waveSpeed * safeDt;
        const maxRange = WIND_SHIELD_CONFIG.waveMaxRange;
        if (w.frontDist > maxRange + WIND_SHIELD_CONFIG.waveLength) {
          w.active = false;
          w.grp.visible = false;
          continue;
        }

        const fade = THREE.MathUtils.clamp(1.0 - w.frontDist / maxRange, 0, 1);
        loudestWave = Math.max(loudestWave, fade * (0.65 + w.powerE * 0.35));

        const centerDist = w.frontDist - WIND_SHIELD_CONFIG.waveLength * 0.5;
        tmpWavePos.copy(w.origin).addScaledVector(w.dir, centerDist);
        w.grp.position.copy(tmpWavePos);
        w.cylMat.opacity = fade * (0.28 + w.powerE * 0.22);

        for (let r = 0; r < w.rings.length; r++) {
          w.rings[r].mesh.rotation.z = elapsed * (8.0 + r * 3.0);
          w.rings[r].mat.opacity = fade * 0.65;
        }

        // Ortak silindirik çarpışma, mesafe kademeli itme VE dalga alan hasarı (kalkan/enerji bonuslu!)
        if (ctx.applyWindCylinderForce) {
          const wCfg = COMBAT_CONFIG.dragons.wind;
          const waveDmg = wCfg.pushWaveBaseDamage + wCfg.pushWavePowerBonus * (w.powerE || 0);
          ctx.applyWindCylinderForce(
            w.origin,
            w.dir,
            w.frontDist,
            WIND_SHIELD_CONFIG.waveLength,
            WIND_SHIELD_CONFIG.waveRadius,
            WIND_SHIELD_CONFIG.waveBaseImpulse * (0.5 + 0.5 * w.powerE),
            w.hitTargets,
            maxRange,
            waveDmg
          );
        }

        // Su ve arazi yüzey etkileşimi
        w.surfaceTick += safeDt;
        if (w.surfaceTick >= 0.08) {
          w.surfaceTick = 0;
          const groundH = mapManager.getLandingSupportHeight(tmpWavePos.x, tmpWavePos.y + 4.0, tmpWavePos.z);
          if (groundH <= 0.1 && tmpWavePos.y < 11.0) {
            spawnWaterSteam(new THREE.Vector3(tmpWavePos.x, 0.3, tmpWavePos.z), 1.45, 4, 0xf0f9ff, false);
          } else if (tmpWavePos.y - groundH <= 9.5) {
            const onFlat = groundH > 34 || Math.abs(groundH - 2.45) < 0.35;
            emitWorldImpact({
              pos: { x: tmpWavePos.x, y: groundH, z: tmpWavePos.z },
              radius: WIND_SHIELD_CONFIG.waveRadius * 1.15,
              element: 'wind',
              intensity: 0.75 * fade,
              kind: 'sweep',
              hitType: onFlat ? 'bridge' : 'terrain',
              onFlatSurface: onFlat
            });
          }
        }
      }
      updateWindWaveLoopAudio(loudestWave);

      // ============================================================
      // HUD DURUM BARI VE SLOT METNİ
      // ============================================================
      const tierLabel = state.arrowTier === 3 ? 'Büyük' : (state.arrowTier === 2 ? 'Orta' : 'Küçük');
      const maxCount = state.arrowTier === 3 ? 1 : (state.arrowTier === 2 ? 2 : 4);
      const slot1DynamicName = `Oklar (${state.arrowCount}/${maxCount} ${tierLabel})`;

      let showChargeBar = false;
      let chargeRatio = 0;
      let isMaxed = false;
      let chargeLabel = '';
      let chargeValueText = '';
      let thresholdMark = null;

      if (state.windShieldActive) {
        showChargeBar = true;
        const vBase = Math.max(1, flight.baseCruiseSpeed);
        const speedMult = state.shieldSpeed / vBase;
        // 1.25x -> 1.40x aralığını bar üzerinde göster (eşik 1.30x = %33 çizgisi)
        chargeRatio = THREE.MathUtils.clamp((speedMult - 1.25) / 0.15, 0, 1);
        thresholdMark = 0.333;
        isMaxed = state.diveCharge >= 0.96;
        chargeLabel = state.diveCharge > 0 ? 'DALGA HAZIR (BIRAK)' : 'DALIŞ İVMESİ';
        chargeValueText = `${Math.round(state.shieldSpeed * 3.6)} km/s`;
      } else if (activeAbility === 1 && state.mergeProgress > 0.01) {
        showChargeBar = true;
        chargeRatio = state.mergeProgress;
        isMaxed = state.mergeProgress >= 0.95;
        chargeLabel = state.arrowTier === 1 ? 'BİRLEŞTİR (4 → 2)' : 'BİRLEŞTİR (2 → 1)';
        chargeValueText = `${Math.round(state.mergeProgress * 100)}%`;
      } else if (activeAbility === 1 && state.decayTimer >= WIND_ARROW_CONFIG.decayWarnStart) {
        showChargeBar = true;
        const rem = Math.max(0, WIND_ARROW_CONFIG.decayDuration - state.decayTimer);
        chargeRatio = rem / (WIND_ARROW_CONFIG.decayDuration - WIND_ARROW_CONFIG.decayWarnStart);
        chargeLabel = 'OKLAR DAĞILIYOR';
        chargeValueText = `${rem.toFixed(1)}s`;
      } else if (activeAbility === 1 && state.arrowTier === 1 && state.arrowCount < 4 && !isLowState) {
        showChargeBar = true;
        chargeRatio = state.regenProgress;
        chargeLabel = `HAVA OKU (${state.arrowCount}/4)`;
        chargeValueText = `${Math.round(state.regenProgress * 100)}%`;
      }

      return {
        showChargeBar,
        isMaxed,
        isArmedBlink: false,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        barColorOverride: null,
        slot1DynamicName,
        slot1CooldownRatio: activeAbility === 2 && state.s2Cooldown > 0 ? state.s2Cooldown / state.s2CooldownTotal : 0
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