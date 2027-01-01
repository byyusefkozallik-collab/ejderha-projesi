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
  playWindReject,
  playWindSlashCleave,
  playTornadoSpinWhoosh,
  updateTornadoLoopAudio,
  playWindOrbFire,
  playWindOrbDetonate
} from '../core/windAudio.js';

// --- AYARLANABİLİR PARAMETRELER ---
export const WIND_ARROW_CONFIG = {
  minSpeedOffsetHud: 10.0, // V_min = V_hover_ileri(HUD) + 10
  tapThreshold: 0.25,      // 0 - 0.25 sn bas-çek atış, üstü birleştirme
  mergeDuration: 0.85,     // Birleştirme barı dolum süresi (sn)
  decayDuration: 12.0,     // Düşük hızda/yerde/hover'da okların dağılma süresi (sn)
  decayWarnStart: 9.0,     // Son 3 saniyede titreme ve şeffaflaşma uyarısı
  arrowSpeed: 250.0,       // Ok uçuş hızı (2x güçlendirilmiş, m/sn)
  arrowMaxLife: 2.0,
  tierRadius: { 1: 5.5, 2: 10.0, 3: 17.5 },     // Boğaz ölçeğine oranlı patlama yarıçapı (m)
  tierImpulse: { 1: 11.0, 2: 22.0, 3: 44.0 },   // 1x / 2x / 4x itme kuvveti
  regenRateMultiplier: 1.73, // Ok dolma hızı +%30 daha hızlı (1.33 -> 1.73)
  regenTimeByHudSpeed(hudSpeed) {
    if (hudSpeed > 300) return 2.5;
    if (hudSpeed > 250) return 4.0;
    if (hudSpeed > 200) return 6.0;
    return 8.0;
  }
};

export const WIND_SHIELD_CONFIG = {
  diveRadius: 3.5,          // Eski 2.8'den %25 daha büyük, yuvarlak oval hava yaran kubbe yarıçapı
  domeLength: 9.5,          // Eski 7.6'dan %25 daha uzun aerodinamik burun kubbesi
  waveRadius: 12.6,         // Silindirik dalga yarıçapı (1.5x genişleme)
  waveLength: 9.5,          // İlerleyen silindir dilimi kalınlığı (m)
  waveSpeed: 72.0,          // Dalga ilerleme hızı (m/sn)
  waveMaxRange: 90.0,       // 0-30m / 30-60m / 60-90m kademeli menzil
  waveBaseImpulse: 28.0,    // J_maks temel itme katsayısı
  diveSinMin: 0.22,         // ~13 derece dalış başlangıcı
  diveSinMax: 0.88,         // ~62 derece tam dalış
  levelSpeedMult: 1.25,     // Düz uçuş hedef bonusu (+%25)
  climbSpeedMult: 1.15,     // Yukarı tırmanış hız bonusu (+%15)
  diveSpeedMult: 1.50,      // Dalış maksimum hız bonusu (+%50)
  dashDuration: 1.0,        // İlk F basışında 2x hızlanmalı kalkış dash süresi (sn)
  dashHoldDuration: 3.0,    // Dash sonrası hız koruma süresi (sn)
  levelHoldDuration: 5.0,   // Düz uçuşta gizli hız koruma penceresi (sn)
  accelRate: 2.7,           // Normal hızlanma katsayısı
  decayRate: 0.6,           // Yavaşlama katsayısı
  flareDuration: 0.65,      // Kuadratik frenleme -> hover geçiş süresi (sn)
  cooldownMin: 4.0,
  cooldownMax: 5.5,
  cancelCooldown: 1.0
};

export const windDragonDef = {
  id: 'wind',
  name: 'Rüzgar Ejderhası',
  subtitle: 'Hava Okları · Fırtına Dalgası · Dev Rüzgar Kılıcı · Basınçlı Top',
  theme: {
    scalePalette: {
      bg: '#1c2633',
      scaleCenter: '#cbd5e1',
      scaleMid: '#64748b',
      scaleEdge: '#bae6fd',
      roughBg: '#6c7a89',
      roughScale: '#334155'
    },
    silhouetteScale: { x: 0.94, y: 0.98, z: 1.04 },
    bipedalWarrior: true,                    // İki ayaklı savaşçı ejderha gövdesi & dış omuzlu kollar!
    hasChestCore: true,
    chestCoreColor: 0x38bdf8,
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
      title: 'Basılı tut: Dalış hızlanması & kalkan. F bırak: İtme Dalgası | Sağ Tık + F bırak: 120° Dönüş & Hortum!'
    },
    slot3: {
      icon: '⚔️',
      name: 'Dev Rüzgar Kılıcı',
      title: 'Basılı tut (1→2→3 Aşama): Kınında 3 kez büyür; bırakınca aşağıdan yukarıya kesme dalgası savurur!'
    },
    slot4: {
      icon: '💨',
      name: 'Basınçlı Rüzgar Topu',
      title: 'Basılı tut: Ağızda sıkışan rüzgar topu atar. Havadayken tekrar [F] basarak manuel patlat! Hortum içinde patlarsa SÜPER HORTUM!'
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
      getDragonAimDirection,
      emitRemoteVfx
    } = ctx;
    const { dragonRoot, extraGroup, flight, visualState } = dragonSys;
    let windArrowSeq = 0;
    let windOrbSeq = 0;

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

      // Yetenek 2: Hava Yaran Kalkan & Aerodinamik Dalış Dalgası
      windShieldActive: false,
      shieldSpeed: 38.0,
      diveCharge: 0.0,
      domeReveal: 0.0,        // Yalnızca dalışta ortaya çıkan, yavaşlayınca küçülüp sönen oval hava kubbesi
      diveDomeActive: false,
      dashAccelTimer: 0.0,    // İlk 1 sn 2x ivmeli kalkış dash'i
      dashHoldTimer: 0.0,     // Dash sonrası 3 sn hız koruma
      levelHoldTimer: 0.0,    // Düz uçuşta 5 sn gizli hız koruma (bar/yazı yok)
      thresholdCrossed: false,
      s2Cooldown: 0.0,
      s2CooldownTotal: 1.0,
      pendingTornadoTimer: 0.0,
      pendingTornadoPower: 0.0,
      pendingTornadoDir: new THREE.Vector3(0, 0, -1),
      rightClickHeld: false,

      // Yetenek 3: Dev Rüzgar Mızrağı (3 Aşamalı Büyüme & Dikey Kesme — Kirioroshi)
      s3Phase: 'IDLE',        // 'IDLE' | 'CHARGING' | 'CLEAVING'
      s3ChargeTime: 0.0,
      s3Tier: 0,              // 0, 1, 2, 3
      s3CleaveTimer: 0.0,
      s3CleaveFired: false,
      s3Cooldown: 0.0,
      s3CooldownTotal: 6.0,

      // Yetenek 4: Basınçlı Rüzgar Topu (Uçuşta şarj + manuel [F] havada patlatma)
      s4Charging: false,
      s4ChargeTime: 0.0,
      s4FullCuePlayed: false,
      s4DetonatedThisPress: false,
      s4Cooldown: 0.0,
      s4CooldownTotal: 6.5
    };

    // --- 1) ÖZGÜN "RÜZGAR OKU" GEOMETRİSİ (Uzun kademeli incelen tok gövde + arkaya uzanan 3 kıvrık rüzgar kanatçığı) ---
    function buildWindArrowBodyGeometry() {
      const pts = [];
      const segs = 14;
      // y = +2.8 (keskin ön uç) -> y = -0.55 (düz/keskin arka taban); uzun incelme süreciyle kaba değil tok siluet!
      for (let i = 0; i <= segs; i++) {
        const t = i / segs; // 0 = ön uç, 1 = arka omuz
        const y = THREE.MathUtils.lerp(2.85, -0.55, t);
        const r = 0.005 + 0.36 * Math.pow(t, 0.72) * (1.0 - 0.12 * Math.pow(t, 3.0));
        pts.push(new THREE.Vector2(r, y));
      }
      pts.push(new THREE.Vector2(0.08, -0.62)); // Arkası düz-keskin bitiş
      const geo = new THREE.LatheGeometry(pts, 10);
      geo.rotateX(Math.PI / 2); // +Z ileri uca bakar
      return geo;
    }

    function buildWindArrowFinGeometry() {
      // Referans resimdeki gibi gövdeden çıkıp arkaya doğru kıvrılarak uzanan keskin rüzgar kanatçığı
      const s = new THREE.Shape();
      s.moveTo(0.18, 0.85);
      s.quadraticCurveTo(0.62, -0.35, 0.86, -2.15); // Dış yay arkaya uzanır
      s.quadraticCurveTo(0.46, -1.25, 0.22, -0.55); // İç oyuk (keskin tüy/pençe ucu)
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.05,
        bevelEnabled: false
      });
      geo.translate(0, 0, -0.025);
      geo.rotateX(Math.PI / 2); // Y (+0.85 -> -2.15) -> +Z (ön) -> -Z (arka) eksenine yatar
      return geo;
    }

    const windArrowBodyGeo = buildWindArrowBodyGeometry();
    const windArrowFinGeo = buildWindArrowFinGeometry();
    const windArrowCoreGeo = new THREE.CylinderGeometry(0.03, 0.12, 3.6, 6);
    windArrowCoreGeo.rotateX(Math.PI / 2);
    windArrowCoreGeo.translate(0, 0, 0.75);

    function createWindArrowAssembly(bodyMat, finMat, coreMat) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(windArrowBodyGeo, bodyMat);
      const core = new THREE.Mesh(windArrowCoreGeo, coreMat);
      grp.add(body, core);
      for (let f = 0; f < 3; f++) {
        const fin = new THREE.Mesh(windArrowFinGeo, finMat);
        fin.rotation.z = (f / 3) * Math.PI * 2;
        grp.add(fin);
      }
      return grp;
    }

    // EJDERHA ÜZERİNDEKİ HAVUZLANMIŞ 4 RÜZGAR OKU
    const backArrowsGroup = new THREE.Group();
    backArrowsGroup.visible = false;
    extraGroup.add(backArrowsGroup);

    const backArrowSlots = [];
    const tier1Positions = [
      [-1.45, 1.4, 0.25],
      [1.45, 1.4, 0.25],
      [-2.25, 1.2, -0.65],
      [2.25, 1.2, -0.65]
    ];
    const tier2Positions = [
      [-1.15, 1.6, 0.15],
      [1.15, 1.6, 0.15]
    ];

    const backCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const backFinMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = createWindArrowAssembly(mat, backFinMat, backCoreMat);
      mesh.scale.setScalar(0.72);
      backArrowsGroup.add(mesh);
      backArrowSlots.push({ mesh, mat });
    }

    // --- 2) HAVA YARAN OVAL KUBBE (Keskin koni yok -> yuvarlak tepe/parabolik burun + akışkan Fresnel shader!) ---
    const shieldGroup = new THREE.Group();
    shieldGroup.visible = false;
    extraGroup.add(shieldGroup);

    // Yuvarlak uçlu parabolik profil (tepe gibi oval uç, arkaya yumuşakça açılır; %25 büyütülmüş ölçek)
    function buildParabolicDomeGeometry(radius, length, radialSegs = 28, profileSegs = 18) {
      const pts = [];
      for (let i = 0; i <= profileSegs; i++) {
        const t = i / profileSegs; // 0 = yuvarlak burun ucu, 1 = arka etek
        const r = radius * Math.pow(Math.sin(t * Math.PI * 0.5), 0.72);
        const y = (1.0 - t) * length - length * 0.48;
        pts.push(new THREE.Vector2(Math.max(0.001, r), y));
      }
      const geo = new THREE.LatheGeometry(pts, radialSegs);
      geo.rotateX(Math.PI / 2); // +Z ileri (ejderhanın burnuna doğru yuvarlak kubbe!)
      return geo;
    }

    const domeUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPower: { value: 0 },
      uColorA: { value: new THREE.Color(0x7dd3fc) },
      uColorB: { value: new THREE.Color(0xf0f9ff) }
    };

    const domeShaderMat = new THREE.ShaderMaterial({
      uniforms: domeUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uPower;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;

        void main() {
          vec3 N = normalize(vNormalV);
          vec3 V = normalize(vViewPos);
          float ndv = abs(dot(N, V));
          // Yumuşak Fresnel kenar parıltısı: orta görüş açık, yuvarlak hava duvarı parlak
          float fresnel = pow(1.0 - ndv, 1.85);
          // Ön tepe (vUv.y ~ 0) yumuşak yoğunluk, arka etek (vUv.y ~ 1) tamamen eriyerek yok olur
          float noseCap = smoothstep(0.95, 0.0, vUv.y);
          float tailFade = smoothstep(1.0, 0.28, vUv.y);
          // Arkaya doğru akan akışkan rüzgar dalgaları
          float streak1 = sin(vUv.y * 18.0 - uTime * 14.0 + sin(vUv.x * 12.566) * 1.4) * 0.5 + 0.5;
          float streak2 = sin(vUv.x * 37.699 + vUv.y * 10.0 - uTime * 10.0) * 0.5 + 0.5;
          float flow = mix(0.45, 1.0, streak1 * 0.65 + streak2 * 0.35);

          float alpha = (fresnel * 0.85 + noseCap * 0.22) * tailFade * flow * uOpacity;
          vec3 col = mix(uColorA, uColorB, clamp(fresnel * 0.8 + uPower * 0.45 + noseCap * 0.25, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
        }
      `
    });

    const outerDomeGeo = buildParabolicDomeGeometry(WIND_SHIELD_CONFIG.diveRadius, WIND_SHIELD_CONFIG.domeLength, 30, 18);
    const outerDomeMesh = new THREE.Mesh(outerDomeGeo, domeShaderMat);
    outerDomeMesh.position.set(0, 0.1, 4.9);
    shieldGroup.add(outerDomeMesh);

    // İkinci iç hava tabakası (daha derin hacimli hava yarma hissi)
    const innerDomeGeo = buildParabolicDomeGeometry(
      WIND_SHIELD_CONFIG.diveRadius * 0.78,
      WIND_SHIELD_CONFIG.domeLength * 0.82,
      24,
      14
    );
    const innerDomeMesh = new THREE.Mesh(innerDomeGeo, domeShaderMat);
    innerDomeMesh.position.set(0, 0.1, 5.15);
    shieldGroup.add(innerDomeMesh);

    // Kubbenin kenarından geriye süzülen yumuşak hava halkası (keskin çizgi değil, ince akış halkası)
    const shieldRingGeo = new THREE.TorusGeometry(WIND_SHIELD_CONFIG.diveRadius * 0.86, 0.08, 8, 28);
    const shieldRingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shieldRingMesh = new THREE.Mesh(shieldRingGeo, shieldRingMat);
    shieldRingMesh.position.set(0, 0.1, 2.3);
    shieldGroup.add(shieldRingMesh);

    // --- 3) HAVUZLANMIŞ RÜZGAR OKU MERMİLERİ VE BASINÇ HALKALARI ---
    const MAX_ARROWS = 12;
    const arrowRingGeo = new THREE.TorusGeometry(0.78, 0.065, 6, 16);
    const projFinMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const projCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const activeArrows = [];
    for (let i = 0; i < MAX_ARROWS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const grp = createWindArrowAssembly(mat, projFinMat, projCoreMat);
      grp.visible = false;
      const ring = new THREE.Mesh(arrowRingGeo, mat);
      ring.position.z = -0.65;
      grp.add(ring);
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
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'detonate_id',
          oid: proj.oid,
          ox: Math.round(hitPos.x * 10) / 10,
          oy: Math.round(hitPos.y * 10) / 10,
          oz: Math.round(hitPos.z * 10) / 10,
          rad: Math.round(radius * 10) / 10,
          col: 0xbae6fd,
          p: 0.85
        });
      }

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
      slot.oid = 'wa_' + (++windArrowSeq);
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
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'wind_arrow',
          oid: slot.oid,
          ox: Math.round(slot.pos.x * 10) / 10,
          oy: Math.round(slot.pos.y * 10) / 10,
          oz: Math.round(slot.pos.z * 10) / 10,
          dx: Math.round(dir.x * 1000) / 1000,
          dy: Math.round(dir.y * 1000) / 1000,
          dz: Math.round(dir.z * 1000) / 1000,
          spd: WIND_ARROW_CONFIG.arrowSpeed,
          p: tier === 3 ? 1.85 : (tier === 2 ? 1.35 : 0.95),
          life: WIND_ARROW_CONFIG.arrowMaxLife
        });
      }

      state.arrowCount = Math.max(0, state.arrowCount - 1);
      if (state.arrowCount === 0) {
        state.arrowTier = 1;
      }

      visualState.spitAnimTimer = 0.24;
      playWindArrowShot(tier);
    }

    // --- PAYLAŞIMLI RÜZGAR ZAMAN UNIFORMU & SARMAL HAVA SHADER'I ---
    const windSharedTime = { value: 0.0 };

    function createWindVortexShaderMaterial(colorA, colorB, twist, speed) {
      const uniforms = {
        uTime: windSharedTime,
        uOpacity: { value: 0.0 },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uTwist: { value: twist },
        uSpeed: { value: speed }
      };
      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uTwist;
          uniform float uSpeed;
          varying vec2 vUv;
          void main() {
            float endFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.80, 1.0, vUv.y));
            float s1 = 0.5 + 0.5 * sin(vUv.x * 18.85 + vUv.y * uTwist - uTime * uSpeed);
            float s2 = 0.5 + 0.5 * cos(vUv.x * 31.4 - vUv.y * (uTwist * 1.35) + uTime * (uSpeed * 1.25));
            float ribbon = smoothstep(0.24, 0.88, s1 * 0.65 + s2 * 0.42);
            vec3 col = mix(uColorA, uColorB, smoothstep(0.35, 0.92, s1 * 0.55 + s2 * 0.55));
            gl_FragColor = vec4(col, endFade * (0.26 + 0.74 * ribbon) * uOpacity);
          }
        `
      });
      return { mat, uniforms };
    }

    // --- 4) HAVUZLANMIŞ İLERLEYEN SİLİNDİRİK RÜZGAR DALGALARI (Basınçlı Hava Tüneli Shader'ı) ---
    const MAX_WAVES = 3;
    const waveCylGeo = new THREE.CylinderGeometry(
      WIND_SHIELD_CONFIG.waveRadius,
      WIND_SHIELD_CONFIG.waveRadius,
      WIND_SHIELD_CONFIG.waveLength,
      20,
      1,
      true
    );
    waveCylGeo.rotateX(Math.PI / 2);
    const waveRingGeo = new THREE.TorusGeometry(WIND_SHIELD_CONFIG.waveRadius * 0.94, 0.14, 7, 24);
    const wavePool = [];

    for (let i = 0; i < MAX_WAVES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const cylObj = createWindVortexShaderMaterial(0x7dd3fc, 0xf8fcff, 12.0, 18.0);
      const cylMat = cylObj.mat;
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
        cylUniforms: cylObj.uniforms,
        rings
      });
    }
    let waveWriteIdx = 0;

    // --- 4B) YETENEK 2 HORTUM VARYASYONU (Sağ Tık + F Bırakma — Sarmal GLSL 3D Dönen Hortumlar) ---
    const MAX_TORNADOES = 2;
    const tornadoPool = [];
    const tornOuterGeo = new THREE.CylinderGeometry(8.8, 1.9, 25.0, 22, 1, true);
    tornOuterGeo.translate(0, 12.5, 0);
    const tornMidGeo = new THREE.CylinderGeometry(6.0, 1.35, 23.0, 18, 1, true);
    tornMidGeo.translate(0, 11.5, 0);
    const tornCoreGeo = new THREE.CylinderGeometry(3.2, 0.8, 21.0, 16, 1, true);
    tornCoreGeo.translate(0, 10.5, 0);
    const tornRingGeo = new THREE.TorusGeometry(1.0, 0.09, 6, 20);
    tornRingGeo.rotateX(Math.PI / 2);
    const tornDebrisGeo = new THREE.BoxGeometry(0.42, 0.16, 1.15);

    for (let i = 0; i < MAX_TORNADOES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;

      const outerObj = createWindVortexShaderMaterial(0x7dd3fc, 0xe0f2fe, 15.0, 12.0);
      const midObj = createWindVortexShaderMaterial(0xbae6fd, 0xffffff, -20.0, 15.5);
      const coreObj = createWindVortexShaderMaterial(0xe0f2fe, 0xffffff, 24.0, 19.0);
      const outerMat = outerObj.mat;
      const midMat = midObj.mat;
      const coreMat = coreObj.mat;

      const outerMesh = new THREE.Mesh(tornOuterGeo, outerMat);
      const midMesh = new THREE.Mesh(tornMidGeo, midMat);
      const coreMesh = new THREE.Mesh(tornCoreGeo, coreMat);
      grp.add(outerMesh, midMesh, coreMesh);

      const rings = [];
      for (let r = 0; r < 6; r++) {
        const rm = new THREE.MeshBasicMaterial({
          color: r % 2 === 0 ? 0xffffff : 0x7dd3fc,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const rMesh = new THREE.Mesh(tornRingGeo, rm);
        grp.add(rMesh);
        rings.push({ mesh: rMesh, mat: rm, phase: r / 6 });
      }

      const debris = [];
      const debrisMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      for (let d = 0; d < 18; d++) {
        const dm = new THREE.Mesh(tornDebrisGeo, debrisMat);
        grp.add(dm);
        debris.push({
          mesh: dm,
          angle: (d / 18) * Math.PI * 2,
          heightPhase: d / 18,
          speed: 5.5 + (d % 4) * 1.4
        });
      }

      scene.add(grp);
      tornadoPool.push({
        active: false,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        life: 0,
        maxLife: 5.2,
        powerE: 0.5,
        boosted: false,
        dmgTick: 0,
        surfaceTick: 0,
        flungTargets: new Map(),
        grp,
        outerMesh,
        midMesh,
        coreMesh,
        outerMat,
        outerUniforms: outerObj.uniforms,
        midMat,
        midUniforms: midObj.uniforms,
        coreMat,
        coreUniforms: coreObj.uniforms,
        rings,
        debris,
        debrisMat
      });
    }
    let tornadoWriteIdx = 0;
    const tmpTornDelta = new THREE.Vector3();

    function spawnWindTornado(aimDir, powerE) {
      const wCfg = COMBAT_CONFIG.dragons.wind;
      const t = tornadoPool[tornadoWriteIdx];
      tornadoWriteIdx = (tornadoWriteIdx + 1) % MAX_TORNADOES;

      t.active = true;
      t.powerE = powerE;
      t.boosted = false;
      t.maxLife = wCfg.tornadoDuration || 5.2;
      t.life = t.maxLife;
      t.dmgTick = 0;
      t.surfaceTick = 0;
      t.flungTargets.clear();
      t.dir.copy(aimDir).normalize();

      const startPos = dragonRoot.position.clone().addScaledVector(t.dir, 7.0);
      startPos.y = Math.max(0.4, startPos.y - 6.0);
      t.pos.copy(startPos);
      t.grp.position.copy(startPos);
      t.grp.scale.setScalar(0.15);
      t.grp.visible = true;

      spawnPressureShock(startPos.clone().add(new THREE.Vector3(0, 6, 0)), 9.5, 2);
      playWindFwump(0.85 + powerE * 0.25);
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'wind_tornado',
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(t.dir.x * 1000) / 1000,
          dy: Math.round(t.dir.y * 450) / 1000,
          dz: Math.round(t.dir.z * 1000) / 1000,
          spd: wCfg.tornadoSpeed || 44.0,
          p: 0.85 + powerE * 0.35,
          life: t.maxLife
        });
      }
    }

    // --- 4C) YETENEK 4: BASINÇLI RÜZGAR TOPU (Ağızda Sıkışan Küre + Fırlatılan Havuzlu Hava Bombası) ---
    const mouthOrbGroup = new THREE.Group();
    mouthOrbGroup.visible = false;
    mouthOrbGroup.position.set(0, 0, 0.55);
    dragonSys.mouthAnchor.add(mouthOrbGroup);

    const mouthOrbCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mouthOrbShellMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mouthOrbCore = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), mouthOrbCoreMat);
    const mouthOrbShell = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), mouthOrbShellMat);
    mouthOrbGroup.add(mouthOrbCore, mouthOrbShell);

    const mouthInwardRings = [];
    const mouthRingGeo = new THREE.TorusGeometry(1.0, 0.055, 6, 20);
    for (let r = 0; r < 3; r++) {
      const rm = new THREE.MeshBasicMaterial({
        color: r === 0 ? 0xffffff : 0xbae6fd,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(mouthRingGeo, rm);
      mouthOrbGroup.add(mesh);
      mouthInwardRings.push({ mesh, mat: rm, phase: r / 3 });
    }

    // Fırlatılan Basınçlı Rüzgar Topu (tek aktif mermi — tekrar [F] ile manuel havada patlatılabilir!)
    const windOrbMeshGrp = new THREE.Group();
    windOrbMeshGrp.visible = false;
    const orbCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const orbOuter = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 18, 16),
      new THREE.ShaderMaterial({
        uniforms: { uTime: windSharedTime },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vObjPos = position;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormalV = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            float fres = pow(1.0 - max(dot(normalize(vNormalV), normalize(vViewDir)), 0.0), 1.65);
            float ang = atan(vObjPos.z, vObjPos.x);
            float swirl = 0.5 + 0.5 * sin(ang * 5.0 + vObjPos.y * 4.2 - uTime * 14.0);
            vec3 col = mix(vec3(0.45, 0.84, 1.0), vec3(0.98, 1.0, 1.0), fres * 0.72 + swirl * 0.35);
            gl_FragColor = vec4(col, clamp((0.22 + fres * 0.65) * (0.58 + 0.42 * swirl), 0.0, 0.84));
          }
        `
      })
    );
    const orbBand1 = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.14, 7, 22),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const orbBand2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.12, 7, 22),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    orbBand2.rotation.x = Math.PI / 2;
    const orbBand3 = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.11, 7, 22),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    orbBand3.rotation.y = Math.PI / 3;
    orbBand3.rotation.x = Math.PI / 4;
    windOrbMeshGrp.add(orbCore, orbOuter, orbBand1, orbBand2, orbBand3);

    // Topun etrafında yüksek hızla dönen hareketli rüzgar akım şeritleri (pooling)
    const orbSwirls = [];
    const orbSwirlGeo = new THREE.BoxGeometry(0.18, 0.14, 2.8);
    const orbSwirlMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let s = 0; s < 10; s++) {
      const pivot = new THREE.Group();
      const streak = new THREE.Mesh(orbSwirlGeo, orbSwirlMat);
      const rad = 2.0 + (s % 3) * 0.55;
      streak.position.set(rad, (s % 2 === 0 ? 1 : -1) * 0.45, 0);
      pivot.add(streak);
      pivot.rotation.set((s / 10) * Math.PI, (s / 5) * Math.PI, (s / 7) * Math.PI);
      windOrbMeshGrp.add(pivot);
      orbSwirls.push({
        pivot,
        sx: (s % 2 === 0 ? 1 : -1) * (9.0 + (s % 4) * 3.5),
        sy: (s % 3 === 0 ? -1 : 1) * (13.0 + (s % 3) * 4.0),
        sz: (s % 2 === 0 ? -1 : 1) * (7.0 + (s % 5) * 2.5)
      });
    }
    scene.add(windOrbMeshGrp);

    const activeWindOrb = {
      active: false,
      pos: new THREE.Vector3(),
      prevPos: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      life: 0,
      power: 1.0
    };

    function fireWindOrb(power) {
      const wCfg = COMBAT_CONFIG.dragons.wind;
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const startPos = getMouthWorldPosition(new THREE.Vector3()).addScaledVector(aimDir, 2.2);

      activeWindOrb.oid = 'wo_' + (++windOrbSeq);
      activeWindOrb.active = true;
      activeWindOrb.pos.copy(startPos);
      activeWindOrb.prevPos.copy(startPos);
      activeWindOrb.dir.copy(aimDir);
      activeWindOrb.life = wCfg.windOrbMaxLife || 3.4;
      activeWindOrb.power = power;

      windOrbMeshGrp.position.copy(startPos);
      windOrbMeshGrp.scale.setScalar((0.65 + power * 0.5) * 2.0);
      windOrbMeshGrp.visible = true;
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'wind_orb',
          oid: activeWindOrb.oid,
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(aimDir.x * 1000) / 1000,
          dy: Math.round(aimDir.y * 1000) / 1000,
          dz: Math.round(aimDir.z * 1000) / 1000,
          spd: wCfg.windOrbSpeed || 280.0,
          p: 0.8 + power * 0.5,
          life: activeWindOrb.life
        });
      }

      state.s4Charging = false;
      state.s4ChargeTime = 0.0;
      state.s4FullCuePlayed = false;
      mouthOrbGroup.visible = false;
      updateWindShieldAudio(false, 0, 0);
      state.s4CooldownTotal = wCfg.windOrbCooldown || 6.5;
      state.s4Cooldown = state.s4CooldownTotal;
      visualState.spitAnimTimer = 0.32;
      playWindOrbFire(power);
    }

    function detonateWindOrb(mode, directTarget = null) {
      if (!activeWindOrb.active) return;
      const wCfg = COMBAT_CONFIG.dragons.wind;
      const pos = activeWindOrb.pos.clone();
      const power = activeWindOrb.power;
      const dir = activeWindOrb.dir.clone();

      activeWindOrb.active = false;
      windOrbMeshGrp.visible = false;

      // Bonus Sinerji: Kendi Hortumu içinde/yakınında patlatılırsa SÜPER HORTUM!
      let boostedTornado = false;
      for (let i = 0; i < MAX_TORNADOES; i++) {
        const torn = tornadoPool[i];
        if (!torn.active) continue;
        const dx = pos.x - torn.pos.x;
        const dz = pos.z - torn.pos.z;
        const dy = pos.y - (torn.pos.y + 12.0);
        if (Math.hypot(dx, dz) <= 16.5 && Math.abs(dy) <= 18.0) {
          torn.boosted = true;
          torn.life = Math.min(torn.maxLife + 2.5, torn.life + 2.5);
          torn.powerE = Math.min(1.4, torn.powerE + 0.5);
          boostedTornado = true;
        }
      }

      const splashR = (wCfg.windOrbSplashRadius || 18.5) * (0.78 + power * 0.28) * (boostedTornado ? 1.25 : 1.0);
      const scaleMult = 0.72 + power * 0.28;

      if (mode === 'direct' && directTarget && directTarget.entity && directTarget.entity.alive) {
        if (ctx.dealEntityDamage) {
          ctx.dealEntityDamage(directTarget, {
            amount: (wCfg.windOrbDirectDamage || 145) * scaleMult,
            element: 'wind',
            tag: 'BASINÇ DARBESİ!'
          });
        }
        if (directTarget.externalVelocity) {
          const imp = (wCfg.windOrbDirectImpulse || 58.0) * scaleMult;
          directTarget.externalVelocity.addScaledVector(dir, imp);
          directTarget.externalVelocity.y += 14.0 * scaleMult;
        }
      }

      // Patlama yarıçapındaki tüm hedeflere dışa doğru itme + alan hasarı (Duvar Çarpması uyumlu!)
      if (ctx.queryEntitiesInRadius && ctx.dealEntityDamage) {
        const hits = ctx.queryEntitiesInRadius(pos, splashR);
        const splashDmg = (wCfg.windOrbSplashDamage || 92) * scaleMult * (boostedTornado ? 1.2 : 1.0);
        const splashImp = (wCfg.windOrbSplashImpulse || 44.0) * scaleMult * (boostedTornado ? 1.25 : 1.0);
        for (let h = 0; h < hits.length; h++) {
          const target = hits[h].target;
          if (!target.entity || !target.entity.alive) continue;
          if (mode === 'direct' && directTarget && target.id === directTarget.id) continue;
          const tPos = target.mesh ? target.mesh.position : target.position;
          const dist = hits[h].dist || 0;
          const falloff = THREE.MathUtils.clamp(1.0 - dist / (splashR + 1.0), 0.35, 1.0);

          ctx.dealEntityDamage(target, {
            amount: splashDmg * falloff,
            element: 'wind',
            tag: boostedTornado ? 'SÜPER HORTUM!' : (mode === 'manual' ? 'HAVA BOMBASI!' : 'BASINÇ PATLAMASI')
          });
          if (target.externalVelocity && tPos) {
            const push = tmpTornDelta.subVectors(tPos, pos);
            if (push.lengthSq() < 0.01) push.copy(dir);
            push.normalize();
            target.externalVelocity.addScaledVector(push, splashImp * falloff);
            target.externalVelocity.y += 12.0 * falloff;
          }
        }
      }

      // Görsel şok dalgası halkaları + su/zemin etkileşimi + ses
      spawnPressureShock(pos, splashR, boostedTornado ? 3 : 2);
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'detonate_id',
          oid: activeWindOrb.oid,
          ox: Math.round(pos.x * 10) / 10,
          oy: Math.round(pos.y * 10) / 10,
          oz: Math.round(pos.z * 10) / 10,
          rad: Math.round(splashR * 10) / 10,
          col: boostedTornado ? 0xffffff : 0xbae6fd,
          p: boostedTornado ? 1.25 : 1.0
        });
      }
      if (boostedTornado) {
        spawnPressureShock(pos.clone().add(new THREE.Vector3(0, 4.0, 0)), splashR * 1.25, 3);
      }
      if (pos.y < 14.0) {
        const gH = mapManager.getLandingSupportHeight(pos.x, pos.y + 4.0, pos.z);
        if (gH <= 0.1) {
          spawnWaterSteam(new THREE.Vector3(pos.x, 0.35, pos.z), 2.1, 8, 0xf0f9ff, true);
        }
      }
      playWindOrbDetonate(mode === 'direct', boostedTornado);
    }

    // --- 5) YETENEK 3: DEV RÜZGAR KILICI (Çentikli Kıvrık Savaş Kılıcı + Kın + 3D Kesme Dalgaları) ---
    const giantWindSpear = new THREE.Group();
    giantWindSpear.visible = false;
    extraGroup.add(giantWindSpear);

    // Kın (Sol belde sabit duran kavisli kın — kılıç çekilince belde kalıp soluklaşır)
    const swordScabbard = new THREE.Group();
    swordScabbard.visible = false;
    extraGroup.add(swordScabbard);
    const scabbardMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      metalness: 0.72,
      roughness: 0.35,
      transparent: true,
      opacity: 0.92
    });
    const scabbardBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.52), scabbardMat);
    scabbardBody.position.set(0, 2.25, 0);
    swordScabbard.add(scabbardBody);
    const scabbardCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.08, 7, 14),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
    );
    scabbardCollar.rotation.x = Math.PI / 2;
    scabbardCollar.position.set(0, 0.05, 0);
    swordScabbard.add(scabbardCollar);

    // Çentikli Kıvrık Savaş Kılıcı (2. referans resim: sarmal kabza, kıvrık balçak, dişli/çentikli pala bıçak!)
    const swordMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.24
    });
    const swordHiltMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.68,
      roughness: 0.38
    });
    const swordAuraMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // Sarmal kabza + topuz (pommel)
    const hiltGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.45, 10), swordHiltMat);
    hiltGrip.position.y = -0.78;
    giantWindSpear.add(hiltGrip);
    for (let h = 0; h < 5; h++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.032, 6, 12), swordMetalMat);
      wrap.rotation.set(Math.PI / 2 + 0.28, 0, 0);
      wrap.position.y = -0.25 - h * 0.24;
      giantWindSpear.add(wrap);
    }
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.28, 10), swordMetalMat);
    pommel.position.y = -1.58;
    giantWindSpear.add(pommel);

    // Kıvrık kulaklı balçak (crossguard)
    const guardBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.18), swordMetalMat);
    guardBar.position.set(0, 0.0, 0);
    giantWindSpear.add(guardBar);
    [-1, 1].forEach((s) => {
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.06, 6, 12), swordMetalMat);
      curl.rotation.y = Math.PI / 2;
      curl.position.set(0, 0.08 * s, s * 0.62);
      giantWindSpear.add(curl);
    });

    // 2. resimdeki çentikli kıvrık pala bıçağı (THREE.Shape + ExtrudeGeometry)
    // X = bıçak genişliği (+X keskin çentikli ön kenar, -X kavisli sırt), Y = bıçak uzunluğu (0 -> 6.8)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.22, 0.08);
    // Sırt kenarı: hafifçe geriye kavislenip uçta keskin orak ucuna kıvrılır
    bladeShape.bezierCurveTo(-0.28, 2.2, -0.12, 4.4, 0.72, 6.05);
    bladeShape.quadraticCurveTo(1.25, 6.65, 1.65, 6.85); // Sivri kıvrık uç!
    // Keskin ön kenar: uçtaki büyük kanca çentik + 3 kademeli dişli oyuk!
    bladeShape.quadraticCurveTo(1.18, 6.18, 0.85, 5.75);
    bladeShape.quadraticCurveTo(1.18, 5.45, 0.92, 5.12); // 1. büyük kanca çentik
    bladeShape.quadraticCurveTo(0.62, 5.22, 0.54, 4.88);
    bladeShape.quadraticCurveTo(0.86, 4.55, 0.58, 4.24); // 2. dişli çentik
    bladeShape.quadraticCurveTo(0.42, 4.28, 0.36, 3.92);
    bladeShape.quadraticCurveTo(0.68, 3.62, 0.42, 3.34); // 3. dişli çentik
    bladeShape.quadraticCurveTo(0.26, 3.36, 0.24, 3.02);
    bladeShape.quadraticCurveTo(0.48, 2.75, 0.28, 2.48); // 4. küçük çentik
    bladeShape.lineTo(0.24, 0.08);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 2
    });
    bladeGeo.translate(0, 0, -0.06);
    bladeGeo.rotateY(Math.PI / 2); // Keskin çentikler +Z yönüne baksın

    const bladeMesh = new THREE.Mesh(bladeGeo, swordMetalMat);
    giantWindSpear.add(bladeMesh);

    const bladeAuraMesh = new THREE.Mesh(bladeGeo, swordAuraMat);
    bladeAuraMesh.scale.set(1.55, 1.03, 1.12);
    giantWindSpear.add(bladeAuraMesh);

    const gwsRings = [];
    const gwsRingGeo = new THREE.TorusGeometry(0.95, 0.08, 6, 20);
    gwsRingGeo.rotateX(Math.PI / 2);
    for (let r = 0; r < 3; r++) {
      const rm = new THREE.MeshBasicMaterial({
        color: r === 1 ? 0xffffff : 0x7dd3fc,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const rMesh = new THREE.Mesh(gwsRingGeo, rm);
      rMesh.position.y = 1.6 + r * 2.2;
      giantWindSpear.add(rMesh);
      gwsRings.push({ mesh: rMesh, mat: rm });
    }

    // Havuzlu 3D Kalın Dikey Kesme Dalgaları (Arkadan bakınca 2D ince görünmez — hacimli 3D hilal + yan rüzgar kanatları!)
    const MAX_SLASH_WAVES = 3;
    const slashCoreGeo = new THREE.TorusGeometry(0.76, 0.14, 10, 22, Math.PI * 0.86);
    slashCoreGeo.rotateZ(-Math.PI * 0.43);
    slashCoreGeo.rotateY(Math.PI / 2); // +Z ileri kesen kalın 3D dikey hilal çekirdeği!

    const slashOuterGeo = new THREE.TorusGeometry(0.78, 0.24, 10, 22, Math.PI * 0.9);
    slashOuterGeo.rotateZ(-Math.PI * 0.45);
    slashOuterGeo.rotateY(Math.PI / 2); // Dış yarı saydam hacimli rüzgar kılıfı

    const slashBladeGeo = new THREE.RingGeometry(0.46, 1.0, 22, 1, -Math.PI * 0.44, Math.PI * 0.88);
    slashBladeGeo.rotateY(Math.PI / 2);

    const slashWaves = [];
    for (let i = 0; i < MAX_SLASH_WAVES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const bMat = new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      // 3D kalın hilal çekirdeği + dış hacimli rüzgar kılıfı + hafif açılı 2 yan rüzgar kanadı
      const coreArc = new THREE.Mesh(slashCoreGeo, bMat);
      grp.add(coreArc);
      const outerArc = new THREE.Mesh(slashOuterGeo, outerMat);
      outerArc.position.z = -0.1;
      grp.add(outerArc);

      const leftFin = new THREE.Mesh(slashBladeGeo, outerMat);
      leftFin.rotation.y = 0.22;
      leftFin.position.x = -0.12;
      grp.add(leftFin);

      const rightFin = new THREE.Mesh(slashBladeGeo, outerMat);
      rightFin.rotation.y = -0.22;
      rightFin.position.x = 0.12;
      grp.add(rightFin);

      scene.add(grp);
      slashWaves.push({
        active: false,
        grp,
        bMat,
        outerMat,
        origin: new THREE.Vector3(),
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        dist: 0,
        maxRange: 90,
        tierIdx: 0,
        height: 14,
        hitTargets: new Set()
      });
    }
    let slashWaveWriteIdx = 0;

    function launchVerticalSlashWave(tierIdx) {
      const wCfg = COMBAT_CONFIG.dragons.wind;
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const startPos = dragonRoot.position.clone().addScaledVector(aimDir, 4.5);

      const sw = slashWaves[slashWaveWriteIdx];
      slashWaveWriteIdx = (slashWaveWriteIdx + 1) % MAX_SLASH_WAVES;
      sw.active = true;
      sw.origin.copy(startPos);
      sw.pos.copy(startPos);
      sw.dir.copy(aimDir);
      sw.dist = 0;
      sw.tierIdx = tierIdx;
      sw.maxRange = wCfg.slashWaveRange[tierIdx] || 135;
      sw.height = tierIdx === 2 ? 38.4 : (tierIdx === 1 ? 25.2 : 15.6);
      sw.hitTargets.clear();

      sw.grp.position.copy(startPos);
      sw.grp.scale.set(sw.height * 0.42, sw.height, sw.height * 0.78);
      sw.grp.lookAt(startPos.x + aimDir.x * 20, startPos.y + aimDir.y * 20, startPos.z + aimDir.z * 20);
      // Sağdan aşağıdan-yukarıya çekişin doğal açısı: ileri düz gider, hilal diğer tarafa 10 derece eğik durur!
      sw.grp.rotateZ(THREE.MathUtils.degToRad(10));
      sw.grp.visible = true;

      // 2) Fiziksel Dev Kılıç İsabeti (Yakın/Orta Menzil): ekstra hasar + aşağıdan yukarıya sert savurma!
      if (ctx.queryEntitiesInRadius && ctx.dealEntityDamage) {
        const reach = tierIdx === 2 ? 40.0 : (tierIdx === 1 ? 24.0 : 13.0);
        const center = dragonRoot.position.clone().addScaledVector(aimDir, reach * 0.5);
        const hits = ctx.queryEntitiesInRadius(center, reach * 0.55);
        hits.forEach(({ target }) => {
          if (!target.entity || !target.entity.alive) return;
          ctx.dealEntityDamage(target, {
            amount: wCfg.slashMeleeBonusDamage[tierIdx] || 60,
            element: 'wind',
            tag: 'KILIÇ KESMESİ!'
          });
          if (target.externalVelocity) {
            target.externalVelocity.y += (wCfg.slashDownImpulse[tierIdx] || 30) * 0.72;
            target.externalVelocity.addScaledVector(aimDir, 16.0);
          }
        });
      }

      spawnPressureShock(startPos.clone().addScaledVector(aimDir, 6.0), 6.0 + tierIdx * 4.5, tierIdx + 1);
      playWindSlashCleave(tierIdx + 1);
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'wind_slash',
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(aimDir.x * 1000) / 1000,
          dy: Math.round(aimDir.y * 1000) / 1000,
          dz: Math.round(aimDir.z * 1000) / 1000,
          spd: 115.0,
          p: tierIdx === 2 ? 1.85 : (tierIdx === 1 ? 1.3 : 0.9),
          life: (sw.maxRange || 135) / 115.0
        });
      }
    }

    function resetWindSlashState() {
      state.s3Phase = 'IDLE';
      state.s3ChargeTime = 0;
      state.s3Tier = 0;
      state.s3CleaveTimer = 0;
      state.s3CleaveFired = false;
      giantWindSpear.visible = false;
      swordScabbard.visible = false;
      visualState.windSlashPhase = 0;
      visualState.windSlashProgress = 0;
      visualState.cameraFx.distBoost = 0;
    }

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
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'wind',
          kind: 'wind_wave',
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(bodyFwd.x * 1000) / 1000,
          dy: Math.round(bodyFwd.y * 1000) / 1000,
          dz: Math.round(bodyFwd.z * 1000) / 1000,
          spd: WIND_SHIELD_CONFIG.waveSpeed,
          p: 0.75 + powerE * 0.5,
          life: WIND_SHIELD_CONFIG.waveMaxRange / WIND_SHIELD_CONFIG.waveSpeed
        });
      }
    }

    function canMergeArrows() {
      return (state.arrowTier === 1 && state.arrowCount === 4) || (state.arrowTier === 2 && state.arrowCount === 2);
    }

    function resetShieldState() {
      state.windShieldActive = false;
      state.diveCharge = 0.0;
      state.diveDomeActive = false;
      state.dashAccelTimer = 0.0;
      state.dashHoldTimer = 0.0;
      state.levelHoldTimer = 0.0;
      state.thresholdCrossed = false;
      state.pendingTornadoTimer = 0.0;
      flight.speedOverride = null;
      visualState.cameraFx.fovBoost = 0.0;
      visualState.cameraFx.shakeIntensity = 0.0;
    }

    function onSelect() {
      state.selected = true;
      backArrowsGroup.visible = true;
      resetShieldState();
      resetWindSlashState();
    }

    function onDeselect() {
      state.selected = false;
      state.s1Holding = false;
      state.holdTimer = 0;
      state.mergeProgress = 0;
      state.rightClickHeld = false;
      state.s4Charging = false;
      state.s4ChargeTime = 0;
      mouthOrbGroup.visible = false;
      backArrowsGroup.visible = false;
      visualState.remoteWeapon = null;
      resetShieldState();
      resetWindSlashState();
      stopWindAudio();
    }

    function onAbilityChange(nextSlot) {
      if (state.s1Holding) {
        state.s1Holding = false;
        state.holdTimer = 0;
        state.mergeProgress = 0;
      }
      if (state.windShieldActive) {
        resetShieldState();
        state.s2CooldownTotal = WIND_SHIELD_CONFIG.cancelCooldown;
        state.s2Cooldown = state.s2CooldownTotal;
        if (!state.s4Charging && state.s3Phase !== 'CHARGING') {
          updateWindShieldAudio(false, 0, 0);
        }
      }
      if (nextSlot !== 3 && state.s3Phase !== 'IDLE') {
        resetWindSlashState();
      }
      if (nextSlot !== 4 && state.s4Charging) {
        state.s4Charging = false;
        state.s4ChargeTime = 0;
        mouthOrbGroup.visible = false;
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
      } else if (activeAbility === 2) {
        if (state.s2Cooldown > 0 || flight.isGrounded || flight.hoverMode || flight.flare.active) {
          return;
        }
        state.windShieldActive = true;
        state.shieldSpeed = Math.max(flight.speed, flight.baseCruiseSpeed * 1.12);
        state.diveCharge = 0.0;
        // İlk F basışında 1 sn 2x ivmeli kalkış dash'i -> ardından 3 sn hız koruma + 5 sn düz uçuş koruması!
        state.dashAccelTimer = WIND_SHIELD_CONFIG.dashDuration;
        state.dashHoldTimer = WIND_SHIELD_CONFIG.dashHoldDuration;
        state.levelHoldTimer = WIND_SHIELD_CONFIG.levelHoldDuration;
        state.thresholdCrossed = false;
        playWindThresholdCrack();
      } else if (activeAbility === 3) {
        if (state.s3Cooldown > 0 || state.s3Phase !== 'IDLE') return;
        // Dikey uçuş (hover) pozisyonuna geç!
        if (flight.mode === 'grounded') {
          dragonRoot.position.y += 4.5;
          flight.mode = 'airborne';
          flight.isGrounded = false;
          flight.isSliding = false;
          flight.hoverMode = true;
          flight.hoverBlend = 0.3;
          flight.speed = 0.0;
          flight.vel.set(0, 4.5, 0);
        } else if (!flight.hoverMode) {
          flight.hoverMode = true;
        }
        state.s3Phase = 'CHARGING';
        state.s3ChargeTime = 0.0;
        state.s3Tier = 0;
        giantWindSpear.visible = true;
      } else if (activeAbility === 4) {
        // ÖNCELİK 1: Top hâlâ havadaysa (cooldown'da olsa bile!) tekrar [F] basışı manuel havada patlatır!
        if (activeWindOrb.active) {
          state.s4DetonatedThisPress = true;
          detonateWindOrb('manual');
          return;
        }
        state.s4DetonatedThisPress = false;
        if (state.s4Cooldown > 0) {
          playWindReject();
          return;
        }
        state.s4Charging = true;
        state.s4ChargeTime = 0.0;
        state.s4FullCuePlayed = false;
        mouthOrbGroup.visible = true;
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
      } else if (activeAbility === 2) {
        if (!state.windShieldActive) return;
        const powerE = state.diveCharge;
        const releaseSpeed = state.shieldSpeed;
        const isRightHeld = state.rightClickHeld || Boolean(dragonSys.aimState && dragonSys.aimState.isZooming);
        state.rightClickHeld = false;
        resetShieldState();
        if (!state.s4Charging && state.s3Phase !== 'CHARGING') {
          updateWindShieldAudio(false, 0, 0);
        }

        if (isRightHeld) {
          // YENİ ÇIKIŞ (Sağ Tık + F Bırakma): Akıcı ~120° kavisli dönüş → Zirvesinde Hortum fırlat + pürüzsüz Hover!
          getDragonAimDirection(state.pendingTornadoDir);
          const spinDir = dragonSys.aimState.targetYaw >= 0 ? 1 : -1;
          dragonSys.triggerWindTornadoSpin(0.78, releaseSpeed, spinDir);
          playTornadoSpinWhoosh();
          state.pendingTornadoTimer = 0.30;
          state.pendingTornadoPower = powerE;
          state.s2CooldownTotal = COMBAT_CONFIG.dragons.wind.tornadoCooldown || 7.5;
          state.s2Cooldown = state.s2CooldownTotal;
        } else if (powerE > 0.0) {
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
      } else if (activeAbility === 3 && state.s3Phase === 'CHARGING') {
        if (state.s3Tier >= 1) {
          state.s3Phase = 'CLEAVING';
          state.s3CleaveTimer = 0.38;
          state.s3CleaveFired = false;
        } else {
          resetWindSlashState();
        }
      } else if (activeAbility === 4) {
        if (state.s4DetonatedThisPress) {
          state.s4DetonatedThisPress = false;
          return;
        }
        if (state.s4Charging) {
          const wCfg = COMBAT_CONFIG.dragons.wind;
          const ratio = state.s4ChargeTime / (wCfg.windOrbChargeTime || 1.45);
          if (ratio >= (wCfg.windOrbMinRatio || 0.55)) {
            fireWindOrb(THREE.MathUtils.clamp(ratio, 0.55, 1.0));
          } else {
            state.s4Charging = false;
            state.s4ChargeTime = 0.0;
            state.s4FullCuePlayed = false;
            mouthOrbGroup.visible = false;
            if (!state.s4Charging && state.s3Phase !== 'CHARGING') {
          updateWindShieldAudio(false, 0, 0);
        }
          }
        }
      }
    }

    function onPause() {
      state.s1Holding = false;
      state.holdTimer = 0;
      state.mergeProgress = 0;
      state.rightClickHeld = false;
      state.s4Charging = false;
      state.s4ChargeTime = 0;
      mouthOrbGroup.visible = false;
      visualState.remoteWeapon = null;
      resetShieldState();
      resetWindSlashState();
      stopWindAudio();
    }

    const tmpBodyFwd = new THREE.Vector3();
    const tmpWavePos = new THREE.Vector3();

    function update(dt, elapsed, keys, activeAbility) {
      windSharedTime.value = elapsed;
      const safeDt = Math.min(dt, 0.05);
      if (state.s2Cooldown > 0) state.s2Cooldown = Math.max(0, state.s2Cooldown - safeDt);
      if (state.s3Cooldown > 0) state.s3Cooldown = Math.max(0, state.s3Cooldown - safeDt);
      if (state.s4Cooldown > 0) state.s4Cooldown = Math.max(0, state.s4Cooldown - safeDt);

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
      // YETENEK 2: AERODİNAMİK HIZLANMA, KALKIŞ DASH'İ VE HAVA YARAN OVAL KUBBE
      // - İlk F basışı: 1 sn boyunca 2x ivmeyle ileri dash -> ardından 3 sn hız azalmaz
      // - Düz uçuş (gizli pasif): İlk 5 sn hız kaybetmez; 5 sn sonra yavaşça +%25'e döner
      // - Yukarı tırmanış: Hız bonusu +%15'e düşer (yerçekimine karşı yavaşça iner)
      // - Dalış: Hız bonusu +%50'ye çıkar ve önündeki yuvarlak hava yarma kubbesi büyüyerek ortaya çıkar!
      // ============================================================
      if (state.windShieldActive) {
        if (!keys.KeyF || flight.isGrounded || flight.hoverMode) {
          onFireRelease(2);
        } else {
          const vBase = flight.baseCruiseSpeed;
          tmpBodyFwd.set(0, 0, 1).applyQuaternion(dragonRoot.quaternion).normalize();

          const isClimbing = tmpBodyFwd.y > 0.08;
          const aDive = THREE.MathUtils.clamp(
            (-tmpBodyFwd.y - WIND_SHIELD_CONFIG.diveSinMin) /
              (WIND_SHIELD_CONFIG.diveSinMax - WIND_SHIELD_CONFIG.diveSinMin),
            0.0,
            1.0
          );
          const isDiving = aDive > 0.01;
          const vLevel = vBase * WIND_SHIELD_CONFIG.levelSpeedMult; // +%25
          const vDiveMax = vBase * WIND_SHIELD_CONFIG.diveSpeedMult; // +%50
          const climbT = isClimbing ? THREE.MathUtils.clamp((tmpBodyFwd.y - 0.08) / 0.45, 0.0, 1.0) : 0.0;
          const vClimbTarget = vBase * THREE.MathUtils.lerp(
            WIND_SHIELD_CONFIG.levelSpeedMult,
            WIND_SHIELD_CONFIG.climbSpeedMult, // Dik yukarıda +%15!
            climbT
          );

          if (state.dashAccelTimer > 0) {
            // 1 sn kalkış dash'i: normal hızlanmadan 2 kat daha hızlı ileri ivmelenir!
            state.dashAccelTimer = Math.max(0, state.dashAccelTimer - safeDt);
            const dashTarget = isDiving ? vDiveMax : (isClimbing ? Math.max(vBase * 1.25, vClimbTarget) : vBase * 1.35);
            if (isDiving) state.diveDomeActive = true;
            if (dashTarget > state.shieldSpeed) {
              state.shieldSpeed = THREE.MathUtils.lerp(
                state.shieldSpeed,
                dashTarget,
                1.0 - Math.exp(-WIND_SHIELD_CONFIG.accelRate * 2.0 * safeDt)
              );
            }
          } else {
            // Dash bittikten sonraki 3 sn koruma sayacı
            if (state.dashHoldTimer > 0) {
              state.dashHoldTimer = Math.max(0, state.dashHoldTimer - safeDt);
            }

            if (isDiving) {
              // Dalışta hız bonusu +%50'ye kadar çıkar, kubbe açılır ve gizli 5 sn düz uçuş koruması tazelenir
              state.diveDomeActive = true;
              state.levelHoldTimer = WIND_SHIELD_CONFIG.levelHoldDuration;
              const vDiveTarget = vBase * THREE.MathUtils.lerp(
                WIND_SHIELD_CONFIG.levelSpeedMult,
                WIND_SHIELD_CONFIG.diveSpeedMult,
                aDive
              );
              if (vDiveTarget > state.shieldSpeed) {
                state.shieldSpeed = THREE.MathUtils.lerp(
                  state.shieldSpeed,
                  vDiveTarget,
                  1.0 - Math.exp(-WIND_SHIELD_CONFIG.accelRate * safeDt)
                );
              }
            } else if (isClimbing) {
              // Yukarı çıkarken yerçekimine karşı hız yavaşça +%15 tırmanış hızına döner
              state.shieldSpeed = THREE.MathUtils.lerp(
                state.shieldSpeed,
                vClimbTarget,
                1.0 - Math.exp(-WIND_SHIELD_CONFIG.decayRate * 1.15 * safeDt)
              );
            } else {
              // Düz uçuş: İlk 5 sn (veya dash sonrası 3 sn) hız kaybetmez; bitince yavaşça +%25'e döner
              if (state.dashHoldTimer <= 0 && state.levelHoldTimer > 0) {
                state.levelHoldTimer = Math.max(0, state.levelHoldTimer - safeDt);
              }
              if (state.dashHoldTimer > 0 || state.levelHoldTimer > 0) {
                // Hız artmaz ama mevcut hızını korur (tavan +%50'yi aşmaz)
                state.shieldSpeed = Math.min(state.shieldSpeed, vDiveMax);
              } else {
                // 5 sn bitti -> yavaş yavaş +%25 normal hızına döner
                state.shieldSpeed = THREE.MathUtils.lerp(
                  state.shieldSpeed,
                  vLevel,
                  1.0 - Math.exp(-WIND_SHIELD_CONFIG.decayRate * safeDt)
                );
              }
            }
          }

          flight.speedOverride = state.shieldSpeed;

          const vThresh = 1.30 * vBase;
          state.diveCharge = THREE.MathUtils.clamp(
            (state.shieldSpeed - vThresh) / Math.max(0.1, vDiveMax - vThresh),
            0,
            1
          );

          if (state.diveCharge > 0.01 && !state.thresholdCrossed) {
            state.thresholdCrossed = true;
            playWindThresholdCrack();
          } else if (state.diveCharge <= 0.0) {
            state.thresholdCrossed = false;
          }

          // Hava yaran yuvarlak kubbe basınca direkt çıkmaz -> yalnızca dalmaya başlayınca büyüyerek açılır;
          // hız kaybettikçe boyutu küçülüp yavaşça yok olur!
          const speedExcess = THREE.MathUtils.clamp((state.shieldSpeed - vLevel) / Math.max(0.1, vDiveMax - vLevel), 0, 1);
          let domeTarget = 0.0;
          if (isDiving) {
            domeTarget = Math.max(aDive * 0.65, speedExcess);
          } else if (state.diveDomeActive) {
            domeTarget = speedExcess;
            if (speedExcess <= 0.02 && state.domeReveal <= 0.03) {
              state.diveDomeActive = false;
            }
          }
          const revealRate = domeTarget > state.domeReveal ? 4.8 : 2.6;
          state.domeReveal = THREE.MathUtils.lerp(state.domeReveal, domeTarget, 1.0 - Math.exp(-revealRate * safeDt));

          visualState.cameraFx.fovBoost = 4.0 + state.domeReveal * 14.0 + (state.dashAccelTimer > 0 ? 4.0 : 0.0);
          visualState.cameraFx.shakeIntensity = state.domeReveal * 0.22;

          const speedNorm = THREE.MathUtils.clamp((state.shieldSpeed - 35) / 70, 0, 1);
          updateWindShieldAudio(true, speedNorm, state.domeReveal);
        }
      } else {
        state.domeReveal = THREE.MathUtils.lerp(state.domeReveal, 0.0, 1.0 - Math.exp(-4.5 * safeDt));
        visualState.cameraFx.fovBoost = THREE.MathUtils.lerp(visualState.cameraFx.fovBoost, 0.0, safeDt * 7.5);
        visualState.cameraFx.shakeIntensity = THREE.MathUtils.lerp(visualState.cameraFx.shakeIntensity, 0.0, safeDt * 9.0);
        if (!state.s4Charging && state.s3Phase !== 'CHARGING') {
          updateWindShieldAudio(false, 0, 0);
        }
      }

      // Yuvarlak parabolik hava yaran kubbe görseli (hızla büyür, yavaşlayınca küçülüp şeffaflaşarak yok olur)
      if (state.domeReveal > 0.015) {
        shieldGroup.visible = true;
        const r = state.domeReveal;
        // Boyut yavaşlamayla orantılı olarak 0.65x -> 1.0x (1.0x zaten eskisinin %25 büyüğü!) ölçeklenir
        const sc = 0.65 + r * 0.35;
        shieldGroup.scale.set(sc, sc, 0.72 + r * 0.28);
        domeUniforms.uTime.value = elapsed;
        domeUniforms.uOpacity.value = Math.pow(r, 1.15) * 0.72;
        domeUniforms.uPower.value = r;
        outerDomeMesh.rotation.z = elapsed * (2.2 + r * 4.5);
        innerDomeMesh.rotation.z = -elapsed * (3.0 + r * 5.2);
        shieldRingMat.opacity = Math.max(0, (r - 0.15) * 0.55);
        shieldRingMesh.scale.setScalar(0.88 + r * 0.16 + Math.sin(elapsed * 18) * 0.04);
      } else {
        shieldGroup.visible = false;
        domeUniforms.uOpacity.value = 0.0;
        shieldRingMat.opacity = 0.0;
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
        const subSteps = 6;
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
        w.cylUniforms.uOpacity.value = fade * (0.44 + w.powerE * 0.34);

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

      // ~120° Dönüşün zirvesinde bekleyen Hortumu fırlat!
      if (state.pendingTornadoTimer > 0) {
        state.pendingTornadoTimer -= safeDt;
        if (state.pendingTornadoTimer <= 0) {
          state.pendingTornadoTimer = 0;
          spawnWindTornado(state.pendingTornadoDir, state.pendingTornadoPower);
        }
      }

      // ============================================================
      // AKTİF HORTUMLARIN HAREKET, ÇEKİM/SAVURMA VE GÖRSEL GÜNCELLEMESİ
      // ============================================================
      const wTornCfg = COMBAT_CONFIG.dragons.wind;
      let loudestTornado = 0.0;
      for (let i = 0; i < MAX_TORNADOES; i++) {
        const torn = tornadoPool[i];
        if (!torn.active) continue;

        torn.life -= safeDt;
        if (torn.life <= 0) {
          torn.active = false;
          torn.grp.visible = false;
          continue;
        }

        const lifeRatio = torn.life / torn.maxLife;
        const spawnScale = THREE.MathUtils.smoothstep(1.0 - lifeRatio, 0.0, 0.14);
        const fadeOut = THREE.MathUtils.smoothstep(lifeRatio, 0.0, 0.22);
        const env = spawnScale * fadeOut;
        loudestTornado = Math.max(loudestTornado, env);

        // Nişan yönünde ilerle; dik duvara çarparsa sönümlen, zemine yakınsa yüzeyi yumuşakça takip et
        const moveStep = (wTornCfg.tornadoSpeed || 44.0) * safeDt;
        const nextX = torn.pos.x + torn.dir.x * moveStep;
        const nextY = torn.pos.y + torn.dir.y * moveStep * 0.45;
        const nextZ = torn.pos.z + torn.dir.z * moveStep;

        const wallHit = mapManager.checkAttackSurfaceHit(nextX, nextY + 8.0, nextZ, 2.2);
        if (wallHit.hit && wallHit.type !== 'water') {
          torn.life = Math.min(torn.life, 0.35);
        } else {
          torn.pos.set(nextX, Math.max(0.3, nextY), nextZ);
          const supportY = mapManager.getLandingSupportHeight(torn.pos.x, torn.pos.y + 12.0, torn.pos.z);
          if (supportY > 0.1 && torn.pos.y < supportY + 1.5) {
            torn.pos.y = THREE.MathUtils.lerp(torn.pos.y, supportY + 0.5, safeDt * 6.0);
          }
        }

        torn.grp.position.copy(torn.pos);
        const radScale = (0.85 + torn.powerE * 0.25) * (0.45 + 0.55 * env) * (torn.boosted ? 1.35 : 1.0);
        torn.grp.scale.set(radScale, (0.35 + 0.65 * env) * (torn.boosted ? 1.25 : 1.0), radScale);

        // Ters yönlerde dönen sarmal huni katmanları
        torn.outerMesh.rotation.y += safeDt * 5.8;
        torn.midMesh.rotation.y -= safeDt * 8.4;
        torn.coreMesh.rotation.y += safeDt * 12.0;
        torn.outerUniforms.uOpacity.value = env * 0.38;
        torn.midUniforms.uOpacity.value = env * 0.46;
        torn.coreUniforms.uOpacity.value = env * 0.56;

        // Yükselen ince rüzgar halkaları
        for (let r = 0; r < torn.rings.length; r++) {
          const ring = torn.rings[r];
          ring.phase = (ring.phase + safeDt * 0.85) % 1.0;
          const h = ring.phase * 24.5;
          const rRad = THREE.MathUtils.lerp(2.1, 9.2, ring.phase);
          ring.mesh.position.y = h;
          ring.mesh.scale.set(rRad, 1.0, rRad);
          ring.mesh.rotation.y = elapsed * (8.0 + r * 1.5);
          ring.mat.opacity = env * Math.sin(ring.phase * Math.PI) * 0.58;
        }

        // Spiral yükselen rüzgar parçacıkları (pooling)
        torn.debrisMat.opacity = env * 0.72;
        for (let d = 0; d < torn.debris.length; d++) {
          const db = torn.debris[d];
          db.heightPhase = (db.heightPhase + safeDt * 0.65) % 1.0;
          db.angle += safeDt * db.speed;
          const h = db.heightPhase * 25.0;
          const rRad = THREE.MathUtils.lerp(2.4, 9.8, db.heightPhase);
          db.mesh.position.set(Math.cos(db.angle) * rRad, h, Math.sin(db.angle) * rRad);
          db.mesh.rotation.set(0.35, -db.angle, 0.5);
        }

        // Hedefleri merkeze çek + döndür + yukarı/yana savur + rüzgar hasarı uygula!
        torn.dmgTick += safeDt;
        const doDamage = torn.dmgTick >= 0.22;
        if (doDamage) torn.dmgTick = 0;

        if (ctx.queryEntitiesInRadius) {
          const colCenter = tmpWavePos.set(torn.pos.x, torn.pos.y + 12.0, torn.pos.z);
          const pullR = (wTornCfg.tornadoRadius || 11.5) * (0.95 + torn.powerE * 0.2);
          const hits = ctx.queryEntitiesInRadius(colCenter, pullR + 3.5);
          const dps = (wTornCfg.tornadoDpsBase || 58) + (wTornCfg.tornadoDpsPowerBonus || 32) * torn.powerE;

          for (let h = 0; h < hits.length; h++) {
            const target = hits[h].target;
            if (!target.entity || !target.entity.alive) continue;
            const tPos = target.mesh ? target.mesh.position : target.position;
            if (!tPos) continue;

            tmpTornDelta.set(torn.pos.x - tPos.x, 0, torn.pos.z - tPos.z);
            const horizDist = tmpTornDelta.length();
            if (horizDist > pullR + 2.5) continue;
            if (Math.abs(tPos.y - (torn.pos.y + 12.0)) > (wTornCfg.tornadoHeight || 26.0) * 0.65) continue;

            const falloff = THREE.MathUtils.clamp(1.0 - horizDist / (pullR + 2.5), 0.25, 1.0);
            if (target.externalVelocity) {
              const invD = horizDist > 0.01 ? 1.0 / horizDist : 0.0;
              const nx = tmpTornDelta.x * invD;
              const nz = tmpTornDelta.z * invD;
              // Güçlü merkeze çekim + girdap dönüşü + yukarı kaldırma
              const pull = (wTornCfg.tornadoPullStrength || 36.0) * falloff * safeDt * 3.0;
              const swirl = (wTornCfg.tornadoSwirlStrength || 34.0) * falloff * safeDt * 3.0;
              const lift = (wTornCfg.tornadoLiftStrength || 28.0) * falloff * safeDt * 2.8;
              target.externalVelocity.x += nx * pull - nz * swirl;
              target.externalVelocity.z += nz * pull + nx * swirl;
              target.externalVelocity.y += lift;

              // İlk temas ve her 0.85 sn'de bir: rastgele sağa veya sola sert savurma (denge bozma + Duvar Çarpması!)
              const lastFling = torn.flungTargets.get(target.id) || -999;
              if (elapsed - lastFling >= 0.85) {
                torn.flungTargets.set(target.id, elapsed);
                const sideSign = Math.random() < 0.5 ? 1 : -1;
                // Hortumun ilerleme yönüne dik sağ/sol vektörü
                const rightX = -torn.dir.z;
                const rightZ = torn.dir.x;
                const rLen = Math.hypot(rightX, rightZ) || 1.0;
                const fling = (wTornCfg.tornadoFlingImpulse || 52.0) * (0.85 + torn.powerE * 0.35);
                target.externalVelocity.x += (rightX / rLen) * sideSign * fling + torn.dir.x * (fling * 0.28);
                target.externalVelocity.z += (rightZ / rLen) * sideSign * fling + torn.dir.z * (fling * 0.28);
                target.externalVelocity.y += 14.0 + Math.random() * 8.0;
              }
            }

            if (doDamage && ctx.dealEntityDamage) {
              ctx.dealEntityDamage(target, {
                amount: dps * 0.22 * falloff,
                element: 'wind',
                tag: 'HORTUM'
              });
            }
          }
        }

        // Su ve zemin yüzey etkileşimi
        torn.surfaceTick += safeDt;
        if (torn.surfaceTick >= 0.14) {
          torn.surfaceTick = 0;
          const groundH = mapManager.getLandingSupportHeight(torn.pos.x, torn.pos.y + 4.0, torn.pos.z);
          if (groundH <= 0.1 && torn.pos.y < 8.0) {
            spawnWaterSteam(new THREE.Vector3(torn.pos.x, 0.35, torn.pos.z), 1.65, 4, 0xf0f9ff, false);
          }
        }
      }
      updateTornadoLoopAudio(loudestTornado);

      // ============================================================
      // YETENEK 4: BASINÇLI RÜZGAR TOPU ŞARJ & SEGMENT ÇARPIŞMASI
      // ============================================================
      const wOrbCfg = COMBAT_CONFIG.dragons.wind;
      if (state.s4Charging) {
        const maxT = wOrbCfg.windOrbChargeTime || 1.45;
        state.s4ChargeTime = Math.min(maxT, state.s4ChargeTime + safeDt);
        const ratio = THREE.MathUtils.clamp(state.s4ChargeTime / maxT, 0, 1);

        mouthOrbGroup.visible = true;
        const sc = 0.35 + ratio * 1.65;
        mouthOrbCore.scale.setScalar(sc);
        mouthOrbShell.scale.setScalar(sc * (1.0 + Math.sin(elapsed * 28) * 0.08));
        mouthOrbShell.rotation.y += safeDt * 9.0;
        visualState.jawOpenTarget = 0.25 + ratio * 0.52;

        // Ağızda içeri doğru hava çeken rüzgar halkaları + gitgide yükselen basınç rüzgar sesi
        for (let r = 0; r < mouthInwardRings.length; r++) {
          const mr = mouthInwardRings[r];
          mr.phase = (mr.phase + safeDt * (1.4 + ratio * 1.6)) % 1.0;
          const inward = 1.0 - mr.phase;
          mr.mesh.scale.setScalar(0.35 + inward * (2.8 + ratio * 1.6));
          mr.mesh.position.z = inward * 1.4;
          mr.mesh.rotation.z = elapsed * (6.0 + r * 3.0);
          mr.mat.opacity = Math.sin(mr.phase * Math.PI) * (0.35 + ratio * 0.55);
        }
        updateWindShieldAudio(true, 0.35 + ratio * 0.65, ratio);

        if (ratio >= 0.999 && !state.s4FullCuePlayed) {
          state.s4FullCuePlayed = true;
          playWindThresholdCrack();
        }
      } else {
        mouthOrbGroup.visible = false;
      }

      if (activeWindOrb.active) {
        activeWindOrb.life -= safeDt;
        if (activeWindOrb.life <= 0) {
          detonateWindOrb('manual');
        } else {
          activeWindOrb.prevPos.copy(activeWindOrb.pos);
          const stepDist = (wOrbCfg.windOrbSpeed || 280.0) * safeDt;
          const subSteps = 8;
          let orbHit = false;

          for (let s = 1; s <= subSteps; s++) {
            const frac = s / subSteps;
            const px = activeWindOrb.prevPos.x + activeWindOrb.dir.x * stepDist * frac;
            const py = activeWindOrb.prevPos.y + activeWindOrb.dir.y * stepDist * frac;
            const pz = activeWindOrb.prevPos.z + activeWindOrb.dir.z * stepDist * frac;

            // 1) Direkt hedef teması (2x büyütülmüş topa uyumlu hitbox)
            const directTarget = ctx.queryEntityHitSphere
              ? ctx.queryEntityHitSphere(px, py, pz, 4.6)
              : null;
            if (directTarget) {
              activeWindOrb.pos.set(px, py, pz);
              detonateWindOrb('direct', directTarget);
              orbHit = true;
              break;
            }

            // 2) Duvar / dağ / zemin yüzeyi teması
            const surf = mapManager.checkAttackSurfaceHit(px, py, pz, 1.5);
            if (surf.hit) {
              activeWindOrb.pos.set(px, surf.y, pz);
              detonateWindOrb('surface');
              orbHit = true;
              break;
            }
          }

          if (!orbHit) {
            activeWindOrb.pos.addScaledVector(activeWindOrb.dir, stepDist);
            windOrbMeshGrp.position.copy(activeWindOrb.pos);
            orbBand1.rotation.y += safeDt * 18.0;
            orbBand1.rotation.x += safeDt * 11.0;
            orbBand2.rotation.z -= safeDt * 20.0;
            orbBand3.rotation.x -= safeDt * 16.0;
            orbBand3.rotation.y += safeDt * 14.0;
            for (let sw = 0; sw < orbSwirls.length; sw++) {
              const p = orbSwirls[sw];
              p.pivot.rotation.x += safeDt * p.sx;
              p.pivot.rotation.y += safeDt * p.sy;
              p.pivot.rotation.z += safeDt * p.sz;
            }
          }
        }
      }

      // ============================================================
      // YETENEK 3: DEV RÜZGAR KILICI (3 AŞAMALI BÜYÜME + İAİJUTSU KESME)
      // ============================================================
      const wSlashCfg = COMBAT_CONFIG.dragons.wind;
      if (state.s3Phase === 'CHARGING') {
        state.s3ChargeTime = Math.min(wSlashCfg.slashTierTimes[2], state.s3ChargeTime + safeDt);
        const t = state.s3ChargeTime;
        const [t1, t2, t3] = wSlashCfg.slashTierTimes;
        const prevTier = state.s3Tier;
        if (t >= t3 - 0.01) state.s3Tier = 3;
        else if (t >= t2) state.s3Tier = 2;
        else if (t >= t1) state.s3Tier = 1;
        else state.s3Tier = 0;

        if (state.s3Tier > prevTier) {
          playWindMergeComplete(state.s3Tier);
          if (state.s3Tier === 3) playWindThresholdCrack();
          spawnPressureShock(dragonRoot.position.clone().add(new THREE.Vector3(0, 3.5, 0)), 4.5 + state.s3Tier * 2.5, state.s3Tier);
        }

        giantWindSpear.visible = true;
        swordScabbard.visible = true;
        scabbardMat.opacity = 0.92;
        // Sağ kalçada doğal çapraz eğimli kın duruşu (dümdüz aşağı bakmaz, hafif geriye-dışa yatık!)
        swordScabbard.position.set(1.38, -1.52, 0.48);
        swordScabbard.rotation.set(-1.68, -0.52, -0.44);

        if (t < 0.35) {
          // 1) Sağ el sağ beldeki kına, sol el kabzaya yerleşir
          const p1 = t / 0.35;
          visualState.windSlashPhase = 1;
          visualState.windSlashProgress = p1;
          giantWindSpear.position.set(1.38, -1.52, 0.48);
          giantWindSpear.rotation.set(-1.68, -0.52, -0.44);
          const sc = 0.35 + p1 * 0.65;
          giantWindSpear.scale.setScalar(sc);
          swordScabbard.scale.setScalar(sc);
        } else {
          // 2) Kınında doğal çapraz eğimle 1 -> 2 -> 3 aşama büyür!
          const pHold = THREE.MathUtils.clamp((t - 0.35) / 0.4, 0, 1);
          visualState.windSlashPhase = 2;
          visualState.windSlashProgress = pHold;
          giantWindSpear.position.set(1.38, -1.52, 0.48);
          giantWindSpear.rotation.set(-1.68, -0.52, -0.44);

          const targetLen = state.s3Tier === 3 ? 3.2 : (state.s3Tier === 2 ? 2.05 : 1.12);
          const targetRad = state.s3Tier === 3 ? 2.1 : (state.s3Tier === 2 ? 1.5 : 1.05);
          giantWindSpear.scale.x = THREE.MathUtils.lerp(giantWindSpear.scale.x, targetRad, safeDt * 9);
          giantWindSpear.scale.y = THREE.MathUtils.lerp(giantWindSpear.scale.y, targetLen, safeDt * 9);
          giantWindSpear.scale.z = THREE.MathUtils.lerp(giantWindSpear.scale.z, targetRad, safeDt * 9);
          swordScabbard.scale.set(
            giantWindSpear.scale.x * 0.95,
            Math.min(1.85, giantWindSpear.scale.y * 0.75),
            giantWindSpear.scale.z * 0.95
          );
          swordMetalMat.emissiveIntensity = 0.45 + state.s3Tier * 0.42;
          swordAuraMat.opacity = 0.35 + state.s3Tier * 0.22;

          // 3. aşamada dev kılıç kadrajdan taşmasın diye kamera yumuşakça geri çekilir
          const camPull = state.s3Tier === 3 ? 10.5 : (state.s3Tier === 2 ? 4.2 : 0.0);
          visualState.cameraFx.distBoost = THREE.MathUtils.lerp(visualState.cameraFx.distBoost || 0, camPull, safeDt * 5);
        }

        for (let r = 0; r < gwsRings.length; r++) {
          gwsRings[r].mesh.rotation.y = elapsed * (6.0 + state.s3Tier * 4.0) * (r % 2 === 0 ? 1 : -1);
          gwsRings[r].mat.opacity = 0.45 + state.s3Tier * 0.18;
        }
        updateWindShieldAudio(true, 0.35 + state.s3Tier * 0.22, state.s3Tier / 3);
      } else if (state.s3Phase === 'CLEAVING') {
        state.s3CleaveTimer = Math.max(0, state.s3CleaveTimer - safeDt);
        const prog = 1.0 - state.s3CleaveTimer / 0.38;
        visualState.windSlashPhase = 3;
        visualState.windSlashProgress = prog;

        // İaijutsu Sağdan Sola Aşağıdan Yukarıya Kesme Yayı: (+1.38, -1.52) -> sol-yukarı ileriye (-1.85, -2.05, +3.15)!
        const swing = THREE.MathUtils.smoothstep(prog, 0.0, 0.58);
        giantWindSpear.visible = true;
        swordScabbard.visible = true;
        scabbardMat.opacity = Math.max(0, (1.0 - prog) * 0.85);
        giantWindSpear.position.set(
          THREE.MathUtils.lerp(1.38, -1.85, swing),
          THREE.MathUtils.lerp(-1.52, -2.05, Math.sin(swing * Math.PI * 0.65)),
          THREE.MathUtils.lerp(0.48, 3.15, swing)
        );
        giantWindSpear.rotation.set(
          THREE.MathUtils.lerp(-1.68, -0.32, swing),
          THREE.MathUtils.lerp(-0.52, 0.28, swing),
          THREE.MathUtils.lerp(-0.44, 0.34, swing)
        );

        if (!state.s3CleaveFired && prog >= 0.32) {
          state.s3CleaveFired = true;
          const tierIdx = Math.max(0, Math.min(2, state.s3Tier - 1));
          launchVerticalSlashWave(tierIdx);
          state.s3CooldownTotal = wSlashCfg.slashCooldown[tierIdx] || 6.0;
          state.s3Cooldown = state.s3CooldownTotal;
        }

        if (state.s3CleaveTimer <= 0) {
          resetWindSlashState();
        }
      } else if (visualState.cameraFx.distBoost > 0.05) {
        visualState.cameraFx.distBoost = THREE.MathUtils.lerp(visualState.cameraFx.distBoost, 0.0, safeDt * 6.0);
      } else {
        visualState.cameraFx.distBoost = 0.0;
      }

      // Aktif Dikey Kesme Dalgaları Güncellemesi
      for (let i = 0; i < MAX_SLASH_WAVES; i++) {
        const sw = slashWaves[i];
        if (!sw.active) continue;
        const step = 115.0 * safeDt;
        sw.dist += step;
        sw.pos.addScaledVector(sw.dir, step);
        sw.grp.position.copy(sw.pos);
        const fade = THREE.MathUtils.clamp(1.0 - sw.dist / sw.maxRange, 0, 1);
        sw.bMat.opacity = fade * 0.92;
        if (sw.outerMat) sw.outerMat.opacity = fade * 0.56;

        if (ctx.queryEntitiesInRadius && ctx.dealEntityDamage) {
          const hits = ctx.queryEntitiesInRadius(sw.pos, sw.height * 0.42);
          for (let h = 0; h < hits.length; h++) {
            const t = hits[h].target;
            if (sw.hitTargets.has(t.id) || !t.entity || !t.entity.alive) continue;
            sw.hitTargets.add(t.id);
            ctx.dealEntityDamage(t, {
              amount: wSlashCfg.slashWaveDamage[sw.tierIdx] || 85,
              element: 'wind',
              tag: sw.tierIdx === 2 ? 'DEV KESME!' : 'RÜZGAR KESMESİ'
            });
          }
        }

        if (sw.dist >= sw.maxRange) {
          sw.active = false;
          sw.grp.visible = false;
        }
      }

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

      let isArmedBlink = false;
      if (state.s4Charging) {
        showChargeBar = true;
        const maxT = wOrbCfg.windOrbChargeTime || 1.45;
        chargeRatio = THREE.MathUtils.clamp(state.s4ChargeTime / maxT, 0, 1);
        isMaxed = chargeRatio >= 0.96;
        thresholdMark = wOrbCfg.windOrbMinRatio || 0.55;
        chargeLabel = chargeRatio >= thresholdMark ? 'BASINÇLI TOP (HAZIR)' : 'HAVA SIKIŞTIRILIYOR';
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;
      } else if (activeAbility === 4 && activeWindOrb.active) {
        showChargeBar = true;
        chargeRatio = THREE.MathUtils.clamp(activeWindOrb.life / (wOrbCfg.windOrbMaxLife || 3.4), 0, 1);
        isArmedBlink = true;
        chargeLabel = 'HAVADA — PATLATMAK İÇİN [F] BAS!';
        chargeValueText = `${activeWindOrb.life.toFixed(1)}s`;
      } else if (state.s3Phase === 'CHARGING') {
        showChargeBar = true;
        const maxT = wSlashCfg.slashTierTimes[2];
        chargeRatio = THREE.MathUtils.clamp(state.s3ChargeTime / maxT, 0, 1);
        isMaxed = state.s3Tier === 3;
        thresholdMark = wSlashCfg.slashTierTimes[0] / maxT;
        chargeLabel =
          state.s3Tier === 3
            ? 'AŞAMA 3 — DEV KILIÇ (BIRAK!)'
            : state.s3Tier === 2
            ? 'AŞAMA 2 — BÜYÜK KILIÇ'
            : state.s3Tier === 1
            ? 'AŞAMA 1 — ÇEKME HAZIR'
            : 'KILIÇ KINA OTURUYOR';
        chargeValueText = state.s3Tier > 0 ? `Aşama ${state.s3Tier}/3` : `${Math.round(chargeRatio * 100)}%`;
      } else if (state.windShieldActive) {
        showChargeBar = true;
        const vBase = Math.max(1, flight.baseCruiseSpeed);
        const speedMult = state.shieldSpeed / vBase;
        // 1.25x -> 1.50x aralığını bar üzerinde göster (eşik 1.30x = %20 çizgisi; gizli 5sn sayacı gösterilmez!)
        chargeRatio = THREE.MathUtils.clamp((speedMult - 1.25) / 0.25, 0, 1);
        thresholdMark = 0.2;
        isMaxed = state.diveCharge >= 0.96;
        chargeLabel = state.diveCharge > 0 ? 'F: DALGA | SAĞ TIK+F: HORTUM' : 'FIRTINA HIZI (SAĞ TIK+F: HORTUM)';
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

      // Çok oyunculu senkron: Dev Rüzgar Kılıcı, Basınçlı Top ağız şarjı veya Dalış Hava Yaran Kubbesi!
      if (state.s3Phase === 'CHARGING' || state.s3Phase === 'CLEAVING') {
        const tierFrac = Math.max(0.25, state.s3Tier / 3);
        visualState.remoteWeapon = {
          t: 'wind_sword',
          p: Math.round(tierFrac * 100) / 100,
          s: state.s3Phase === 'CLEAVING' ? 1 : 0
        };
      } else if (state.s4Charging) {
        const wp = THREE.MathUtils.clamp(state.s4ChargeTime / (wOrbCfg.windOrbChargeTime || 1.45), 0, 1);
        visualState.remoteWeapon = { t: 'wind_orb_charge', p: Math.round(wp * 100) / 100 };
      } else if (state.domeReveal > 0.05) {
        visualState.remoteWeapon = { t: 'wind_dive', p: Math.round(state.domeReveal * 100) / 100 };
      } else {
        visualState.remoteWeapon = null;
      }

      return {
        showChargeBar,
        isMaxed,
        isArmedBlink,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        barColorOverride: null,
        slot1DynamicName,
        slot1CooldownRatio: activeAbility === 2 && state.s2Cooldown > 0 ? state.s2Cooldown / state.s2CooldownTotal : 0,
        slot3CooldownRatio: state.s3Cooldown > 0 ? state.s3Cooldown / Math.max(0.1, state.s3CooldownTotal) : 0,
        slot4CooldownRatio: state.s4Cooldown > 0 ? state.s4Cooldown / Math.max(0.1, state.s4CooldownTotal) : 0
      };
    }

    function onRightClickPress() {
      state.rightClickHeld = true;
    }

    function onRightClickRelease() {
      state.rightClickHeld = false;
    }

    function shouldSuppressRightClickZoom(activeAbility) {
      return activeAbility === 2 && state.windShieldActive;
    }

    return {
      onSelect,
      onDeselect,
      onAbilityChange,
      onFirePress,
      onFireRelease,
      onRightClickPress,
      onRightClickRelease,
      shouldSuppressRightClickZoom,
      onPause,
      update
    };
  }
};