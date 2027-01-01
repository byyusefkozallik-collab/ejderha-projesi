import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { AIM_LIMITS } from './dragonBase.js';
import {
  audio,
  playFireballLaunch,
  playFireballExplosion,
  playMeteorVolleyLaunch,
  playFireRingRoar,
  playFireReject,
  playChargeMilestoneCue
} from '../core/audio.js';

export const fireDragonDef = {
  id: 'fire',
  name: 'Alev Ejderhası',
  subtitle: 'Lav Topu · Alev Nefesi · Meteor · Alev Oku',
  theme: {
    bipedalWarrior: true,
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
    hasChestCore: true,
    chestCoreColor: 0xff6b00,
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
    },
    slot3: {
      icon: '☄️',
      name: 'Meteor Yağmuru',
      title: 'Basılı tut (1→2→3 Aşama): 6 Meteor · 11 Meteor · 6 sn Volkan Püskürmesi (25 Meteor)!'
    },
    slot4: {
      icon: '🏹',
      name: 'Alev Oku',
      title: 'Yalnızca Hover modunda: Görünmez yayla elde büyüyen organik alev oku! Orta mesafe düz, sonrası yerçekimli — çarpana direkt Yanma!'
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
      dealEntityDamage,
      playerEntity,
      emitRemoteVfx
    } = ctx;
    let flameDamageTimer = 0.0;
    let remoteBreathVfxTimer = 0.0;
    let lavaTickTimer = 0.0;
    let ringTickTimer = 0.0;
    let meteorAudioTimer = 0.0;
    const { dragonRoot, mouthChargeCore, mouthLight, flight, aimState, visualState } = dragonSys;

    const state = {
      isCharging: false,
      chargeTime: 0.0,
      maxChargeTime: COMBAT_CONFIG.dragons.fire.fireballMaxChargeTime,
      fireballCooldown: 0.0,
      isBreathing: false,
      // Yetenek 3: Meteor Yağmuru (3 Aşama: 1: 6 top | 2: 11 top | 3: 6sn 0.3sn arayla Volkan Püskürmesi!)
      isChargingMeteor: false,
      meteorChargeTime: 0.0,
      meteorTier: 0,
      meteorCooldown: 0.0,
      volcanoActive: false,
      volcanoRemaining: 0.0,
      volcanoShotTimer: 0.0,
      volcanoShotIdx: 0,
      // Yetenek 4: Alev Oku (Hover'da görünmez yay; fullendikten sonra 5sn içinde atılmazsa hasarsız patlar!)
      isChargingRing: false,
      ringChargeTime: 0.0,
      fireArrowHoldTimer: 0.0,
      ringCooldown: 0.0,
      rejectMsgTimer: 0.0,
      sparkTimer: 0.0
    };

    const flameMarkTracker = { active: false, lastX: 0, lastZ: 0, lastIdx: -1, isLaser: false };
    const fireballs = [];
    const meteors = [];
    const fireArrows = [];
    const explosions = [];

    // --- PAYLAŞIMLI ALEV ZAMAN UNIFORMU & AKIŞKAN MAGMA / ALEV SHADER'LARI ---
    const fireSharedTime = { value: 0.0 };

    // --- YETENEK 4: ORGANİK KIZGIN ALEV SHADER'LI SUKUNA FUGA ALEV OKU (Geometrik Şekil YOK!) ---
    const fugaFlameUniformsList = [];

    function createFugaFlameMaterial(charge = 0.0) {
      const uniforms = {
        uTime: { value: 0.0 },
        uCharge: { value: charge }
      };
      fugaFlameUniformsList.push(uniforms);
      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // NormalBlending: blur/bloom patlaması yapmaz, gözle doğrudan rahatça bakılır!
        blending: THREE.NormalBlending,
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uCharge;
          varying vec2 vUv;
          varying vec3 vPos;
          void main() {
            vUv = uv;
            vec3 p = position;
            // Kızgın alev dili titreşimi (geometrik düz kenarları kırar!)
            float w1 = sin(p.z * 3.8 - uTime * 20.0 + p.x * 4.0) * 0.13;
            float w2 = cos(p.z * 6.2 - uTime * 28.0 + p.y * 5.0) * 0.08;
            float tipMask = smoothstep(5.4, 1.0, p.z);
            p.x += (w1 + w2) * tipMask * (0.35 + 0.65 * uCharge);
            p.y += (w2 - w1) * tipMask * (0.35 + 0.65 * uCharge);
            vPos = p;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uCharge;
          varying vec2 vUv;
          varying vec3 vPos;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i);
            float b = hash(i + vec2(1.0, 0.0));
            float c = hash(i + vec2(0.0, 1.0));
            float d = hash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float fbm(vec2 p) {
            float v = 0.0;
            v += 0.54 * noise(p);
            v += 0.30 * noise(p * 2.15 + vec2(1.7, 9.2));
            v += 0.16 * noise(p * 4.5 - vec2(4.1, 2.3));
            return v;
          }

          void main() {
            float flow = fbm(vec2(vPos.z * 0.92 - uTime * 8.2, length(vPos.xy) * 2.8 + vPos.x * 1.5));
            float lick = noise(vec2(vPos.z * 2.2 - uTime * 13.5, vPos.y * 3.4));
            float rad = length(vPos.xy);
            float edgeSoft = smoothstep(1.98, 0.04, rad + (0.48 - flow) * 1.28 + (0.5 - lick) * 0.22);
            float fireMask = clamp(edgeSoft * (0.58 + flow * 0.85), 0.0, 1.0);
            if (fireMask < 0.05) discard;

            // İçten dışa: SARI (ana renk) -> TURUNCU -> KIRMIZI alev geçişi!
            // Doldukça (uCharge 0->1) mat & sönük tonlardan canlı & parlak alev tonlarına geçer (bloom eşiği altında!)
            vec3 yellowDull = vec3(0.58, 0.44, 0.12);
            vec3 yellowVivid = vec3(0.96, 0.82, 0.16);
            vec3 orangeDull = vec3(0.54, 0.24, 0.06);
            vec3 orangeVivid = vec3(0.94, 0.40, 0.04);
            vec3 redDull = vec3(0.42, 0.08, 0.05);
            vec3 redVivid = vec3(0.84, 0.11, 0.04);

            vec3 cYellow = mix(yellowDull, yellowVivid, uCharge);
            vec3 cOrange = mix(orangeDull, orangeVivid, uCharge);
            vec3 cRed = mix(redDull, redVivid, uCharge);

            // İç sıcak omurga (sarı) -> Orta alev dili (turuncu) -> Dış yalımlar (kırmızı)
            float radialBand = clamp(rad * 0.72 + (0.44 - flow) * 0.46 - (lick - 0.5) * 0.12, 0.0, 1.0);
            vec3 col = mix(cYellow, cOrange, smoothstep(0.16, 0.56, radialBand));
            col = mix(col, cRed, smoothstep(0.54, 0.90, radialBand));

            gl_FragColor = vec4(col, fireMask * (0.76 + 0.22 * uCharge));
          }
        `
      });
      return { mat, uniforms };
    }

    // Organik kıvrımlı alev ok başı ve alev gövde şeritleri (keskin kutu/koni yok — saf dalgalı alev dilleri!)
    function buildOrganicArrowBladeGeo() {
      const s = new THREE.Shape();
      // Sivri alev ucu (+5.2) -> geriye dalgalı yanan büyük Sukuna alev kanatları -> incelen kızgın şaft (-3.2)
      s.moveTo(0.0, 5.25);
      s.bezierCurveTo(0.35, 4.1, 0.85, 3.1, 1.85, 1.85);   // Geniş alev başı kanadı
      s.quadraticCurveTo(1.2, 2.05, 0.95, 1.45);            // 1. alev dili oyuğu
      s.quadraticCurveTo(1.45, 0.95, 0.52, 0.85);           // 2. alev dili
      s.bezierCurveTo(0.32, -0.4, 0.22, -1.8, 0.42, -3.15); // Alev kuyruğu
      s.quadraticCurveTo(0.14, -2.55, 0.0, -3.45);          // Kuyruk ucu
      s.quadraticCurveTo(-0.14, -2.55, -0.42, -3.15);
      s.bezierCurveTo(-0.22, -1.8, -0.32, -0.4, -0.52, 0.85);
      s.quadraticCurveTo(-1.45, 0.95, -0.95, 1.45);
      s.quadraticCurveTo(-1.2, 2.05, -1.85, 1.85);
      s.bezierCurveTo(-0.85, 3.1, -0.35, 4.1, 0.0, 5.25);
      s.closePath();
      const geo = new THREE.ShapeGeometry(s, 14);
      geo.rotateX(Math.PI / 2); // +Z ileri uca bakar
      return geo;
    }

    const sharedOrganicArrowGeo = buildOrganicArrowBladeGeo();
    const sharedCoreStreakGeo = new THREE.CylinderGeometry(0.05, 0.14, 7.6, 8, 10, true);
    sharedCoreStreakGeo.rotateX(Math.PI / 2);
    sharedCoreStreakGeo.translate(0, 0, 0.8);

    function buildFlameArrowMesh() {
      const grp = new THREE.Group();
      const { mat: flameMat, uniforms } = createFugaFlameMaterial(0.0);

      // 3 eksende (60° açılı) çapraz organik alev düzlemi -> her açıdan hacimli, geometrisiz kızgın ateş oku!
      for (let i = 0; i < 3; i++) {
        const plane = new THREE.Mesh(sharedOrganicArrowGeo, flameMat);
        plane.rotation.z = (i / 3) * Math.PI;
        grp.add(plane);
      }
      const coreMesh = new THREE.Mesh(sharedCoreStreakGeo, flameMat);
      grp.add(coreMesh);

      // Yalnızca FULLENDİĞİNDE (%100) sivri uçta açılan dengeli, göz almayan blur/parlama kaplaması!
      const tipGlowMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const tipGlowMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), tipGlowMat);
      tipGlowMesh.position.set(0, 0, 4.65);
      tipGlowMesh.scale.set(0.55, 0.55, 1.25);
      tipGlowMesh.visible = false;
      grp.add(tipGlowMesh);

      return { grp, flameMat, uniforms, tipGlowMesh, tipGlowMat };
    }

    const heldFireArrow = buildFlameArrowMesh();
    heldFireArrow.grp.visible = false;
    scene.add(heldFireArrow.grp);
    const tmpBowFrontHand = new THREE.Vector3();
    const tmpBowDrawHand = new THREE.Vector3();

    // 1) Alev Oku Spiral Alev Çizgileri Havuzu (İnce sivri koni alev şeritleri — oka doğru sarmal çekilir!)
    const ARROW_SPIRAL_POOL = 24;
    const spiralStreakGeo = new THREE.ConeGeometry(0.11, 2.75, 5);
    spiralStreakGeo.rotateX(Math.PI / 2);
    const spiralStreaks = [];
    const spiralColors = [0xfacc15, 0xf97316, 0xdc2626];
    for (let i = 0; i < ARROW_SPIRAL_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: spiralColors[i % 3],
        transparent: true,
        opacity: 0.0,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(spiralStreakGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      spiralStreaks.push({
        mesh,
        mat,
        phase: i / ARROW_SPIRAL_POOL,
        angleOffset: (i / ARROW_SPIRAL_POOL) * Math.PI * 2,
        elevOffset: ((i % 5) - 2) * 1.4,
        speed: 0.65 + (i % 4) * 0.18
      });
    }

    // 2) %50 Geçilince Ejderhanın Etrafında Beliren Sıcak Alev Aurası Halkaları
    const bowAuraGrp = new THREE.Group();
    bowAuraGrp.visible = false;
    const bowAuraRings = [];
    const bowAuraGeo = new THREE.TorusGeometry(1.0, 0.075, 6, 26);
    bowAuraGeo.rotateX(Math.PI / 2);
    for (let r = 0; r < 3; r++) {
      const rm = new THREE.MeshBasicMaterial({
        color: r === 0 ? 0xfacc15 : (r === 1 ? 0xf97316 : 0xdc2626),
        transparent: true,
        opacity: 0.0,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(bowAuraGeo, rm);
      bowAuraGrp.add(mesh);
      bowAuraRings.push({ mesh, mat: rm, phase: r / 3 });
    }
    scene.add(bowAuraGrp);

    // 3) Ok Havada Giderken Arkasında Bıraktığı Belirgin Alev-Yanma İzi Havuzu (InstancedMesh, 0 GC!)
    const ARROW_TRAIL_POOL = 220;
    const arrowTrailInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.68, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.NormalBlending,
        depthWrite: false
      }),
      ARROW_TRAIL_POOL
    );
    arrowTrailInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    arrowTrailInst.frustumCulled = false;
    scene.add(arrowTrailInst);

    const arrowTrailDummy = new THREE.Object3D();
    const arrowTrailCol = new THREE.Color();
    const arrowTrailColMid = new THREE.Color(0xf97316);
    const arrowTrailColEnd = new THREE.Color(0x991b1b);
    const arrowTrailPool = [];
    for (let i = 0; i < ARROW_TRAIL_POOL; i++) {
      arrowTrailDummy.scale.set(0, 0, 0);
      arrowTrailDummy.updateMatrix();
      arrowTrailInst.setMatrixAt(i, arrowTrailDummy.matrix);
      arrowTrailPool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.55,
        startScale: 0.8,
        endScale: 2.4
      });
    }
    let arrowTrailWriteIdx = 0;

    function spawnArrowFlameTrail(pos, vel, startScale = 0.8, endScale = 2.4, life = 0.55) {
      const p = arrowTrailPool[arrowTrailWriteIdx];
      arrowTrailWriteIdx = (arrowTrailWriteIdx + 1) % ARROW_TRAIL_POOL;
      p.active = true;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.life = life;
      p.maxLife = life;
      p.startScale = startScale;
      p.endScale = endScale;
    }

    // 4) ALEV OKU ÇARPMA PATLAMASI (1 + 5): 0.14sn İçe Çekim -> Özel GLSL Burgu Alev Sütunu + Çift Şok Halkası + Saçılan Alev Çizgileri
    // (Tamamen NormalBlending: gözü alan beyaz blur/güneş patlaması YOK, isli koyu kenarlı canlı sarı-turuncu-kızıl anime alevi!)
    const fugaExplosions = [];
    const fugaPillarOuterGeo = new THREE.CylinderGeometry(1.22, 0.78, 1.0, 24, 14, true);
    fugaPillarOuterGeo.translate(0, 0.5, 0);
    const fugaPillarInnerGeo = new THREE.CylinderGeometry(0.68, 0.42, 1.0, 18, 10, true);
    fugaPillarInnerGeo.translate(0, 0.5, 0);
    const fugaBaseDomeGeo = new THREE.SphereGeometry(1.0, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const fugaImplodeCoreGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const fugaAirSphereGeo = new THREE.IcosahedronGeometry(1.0, 4);
    const fugaShardGeo = new THREE.ConeGeometry(0.36, 4.4, 5);
    fugaShardGeo.rotateX(Math.PI / 2);
    const fugaRingGeo = new THREE.TorusGeometry(1.0, 0.18, 8, 36);
    fugaRingGeo.rotateX(Math.PI / 2);

    function createFugaPillarMaterial(isInner = false) {
      return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0.0 },
          uProgress: { value: 0.0 },
          uOpacity: { value: 0.0 },
          uIsInner: { value: isInner ? 1.0 : 0.0 }
        },
        vertexShader: `
          uniform float uTime;
          uniform float uProgress;
          varying vec2 vUv;
          varying float vHeight;
          void main() {
            vUv = uv;
            vHeight = uv.y;
            vec3 pos = position;
            float ang = atan(pos.z, pos.x);
            // Burgu şeklinde dönen ve nefes alan organik alev kıvrımları
            float wave = sin(uv.y * 11.0 - uTime * 11.0 + ang * 3.0) * 0.14
                       + cos(uv.y * 19.0 - uTime * 16.0 - ang * 2.0) * 0.07;
            // Tabanda ve tepede hafifçe dışa açılan dramatik sütun silüeti
            float flare = 1.0 + pow(1.0 - uv.y, 2.2) * 0.42 + pow(uv.y, 2.6) * 0.35;
            pos.x = pos.x * (flare + wave);
            pos.z = pos.z * (flare + wave);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uProgress;
          uniform float uOpacity;
          uniform float uIsInner;
          varying vec2 vUv;
          varying float vHeight;

          float hash21(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float vnoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
              mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }
          float fbm(vec2 p) {
            float v = 0.0;
            v += 0.55 * vnoise(p);
            v += 0.30 * vnoise(p * 2.13 + vec2(4.2, -2.1));
            v += 0.15 * vnoise(p * 4.31 + vec2(-1.7, 5.4));
            return v;
          }

          void main() {
            // Yukarı hızla akan burgu alev dokusu
            vec2 flowUv = vec2(vUv.x * 5.0 + vHeight * 1.15, vHeight * 3.4 - uTime * (4.4 + uIsInner * 1.8));
            float n = fbm(flowUv);
            float n2 = fbm(flowUv * 1.9 + vec2(-uTime * 1.2, -uTime * 3.2));
            float fireVal = n * 0.65 + n2 * 0.35;

            // Alt/üst yumuşak kenar + zamanla anime tarzı keskin erozyon dağılması
            float edgeFade = smoothstep(0.0, 0.08, vHeight) * (1.0 - smoothstep(0.76, 1.0, vHeight));
            float erodeThresh = smoothstep(0.32, 1.0, uProgress) * 0.88;
            float mask = smoothstep(erodeThresh, erodeThresh + 0.22, fireVal * edgeFade + (1.0 - uProgress) * 0.25);
            if (mask < 0.02) discard;

            // Göz almayan, yüksek kontrastlı bantlı anime alev paleti (Sarı -> Turuncu -> Kızıl -> İsli Duman)
            vec3 colSmoke = vec3(0.18, 0.07, 0.05);
            vec3 colRed   = vec3(0.84, 0.15, 0.08);
            vec3 colOrg   = vec3(0.98, 0.45, 0.08);
            vec3 colGold  = vec3(1.00, 0.78, 0.18);

            float heat = clamp(fireVal * 1.25 - uProgress * 0.45 + uIsInner * 0.22, 0.0, 1.0);
            vec3 col = mix(colSmoke, colRed, smoothstep(0.12, 0.34, heat));
            col = mix(col, colOrg, smoothstep(0.34, 0.62, heat));
            col = mix(col, colGold, smoothstep(0.66, 0.90, heat));

            gl_FragColor = vec4(col, mask * uOpacity);
          }
        `
      });
    }

    function spawnFugaPillarExplosion(origin, ratio = 1.0, surfaceType = 'ground', oid = null) {
      const isAirHit = surfaceType === 'target' || surfaceType === 'air';
      const power = (0.76 + THREE.MathUtils.clamp(ratio, 0, 1) * 0.62) * (isAirHit ? 0.85 : 1.0);
      const grp = new THREE.Group();
      grp.position.copy(origin);
      scene.add(grp);

      const mats = [];
      const makeBasicMat = (hex, opacity = 0.92, doubleSide = false) => {
        const m = new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity,
          blending: THREE.NormalBlending,
          side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
          depthWrite: false
        });
        mats.push(m);
        return m;
      };

      // AŞAMA 1 (0.00 - 0.14sn): Kısa İçe Çekim (Vakum Gerilimi)
      const implodeRingMat = makeBasicMat(0xb91c1c, 0.88, true);
      const implodeRing = new THREE.Mesh(fugaRingGeo, implodeRingMat);
      implodeRing.position.y = 0.8;
      implodeRing.scale.setScalar(11.0 * power);
      grp.add(implodeRing);

      const implodeCoreMat = makeBasicMat(0xf97316, 0.9);
      const implodeCore = new THREE.Mesh(fugaImplodeCoreGeo, implodeCoreMat);
      implodeCore.position.y = 1.6;
      implodeCore.scale.setScalar(5.5 * power);
      grp.add(implodeCore);

      // AŞAMA 2 (0.14 - 2.25sn): Dev GLSL Burgu Alev Sütunu + Kaynayan Taban Kubbesi + Çift Şok Halkası + 28 Alev Çizgisi
      const pillarOuterMat = createFugaPillarMaterial(false);
      const pillarInnerMat = createFugaPillarMaterial(true);
      const baseDomeMat = createFugaPillarMaterial(false);
      mats.push(pillarOuterMat, pillarInnerMat, baseDomeMat);

      const pillarOuter = new THREE.Mesh(fugaPillarOuterGeo, pillarOuterMat);
      const pillarInner = new THREE.Mesh(fugaPillarInnerGeo, pillarInnerMat);
      const baseDome = new THREE.Mesh(fugaBaseDomeGeo, baseDomeMat);
      pillarOuter.visible = false;
      pillarInner.visible = false;
      baseDome.visible = false;
      grp.add(pillarOuter, pillarInner, baseDome);

      // Çift katmanlı keskin yer şok halkaları (1. hızlı turuncu, 2. gecikmeli koyu kızıl)
      const ring1Mat = makeBasicMat(0xf97316, 0.88, true);
      const ring2Mat = makeBasicMat(0xdc2626, 0.82, true);
      const shockRing1 = new THREE.Mesh(fugaRingGeo, ring1Mat);
      const shockRing2 = new THREE.Mesh(fugaRingGeo, ring2Mat);
      shockRing1.position.y = 0.7;
      shockRing2.position.y = 1.1;
      shockRing1.visible = false;
      shockRing2.visible = false;
      grp.add(shockRing1, shockRing2);

      // 28 Keskin Anime Alev Çizgisi / Hız Şeridi (Yatay şok çizgileri + yukarı fışkıran ateş şeritleri)
      const shardGoldMat = makeBasicMat(0xfbbf24, 0.94);
      const shardOrangeMat = makeBasicMat(0xf97316, 0.92);
      const shardRedMat = makeBasicMat(0xdc2626, 0.9);
      const shards = [];
      const shardCount = 28;
      for (let i = 0; i < shardCount; i++) {
        const isGroundLine = i < 14;
        const ang = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        const mat = i % 3 === 0 ? shardGoldMat : i % 3 === 1 ? shardOrangeMat : shardRedMat;
        const mesh = new THREE.Mesh(fugaShardGeo, mat);
        mesh.visible = false;
        const hSpd = (isGroundLine ? 34.0 + Math.random() * 26.0 : 14.0 + Math.random() * 18.0) * power;
        const vSpd = (isGroundLine ? 3.5 + Math.random() * 6.0 : 28.0 + Math.random() * 28.0) * power;
        const sc = (0.7 + Math.random() * 0.9) * power;
        grp.add(mesh);
        shards.push({
          mesh,
          ang,
          isGroundLine,
          vel: new THREE.Vector3(Math.cos(ang) * hSpd, vSpd, Math.sin(ang) * hSpd),
          baseScale: sc
        });
      }

      fugaExplosions.push({
        kind: 'pillar',
        grp,
        mats,
        implodeRing,
        implodeRingMat,
        implodeCore,
        implodeCoreMat,
        pillarOuter,
        pillarInner,
        baseDome,
        pillarOuterMat,
        pillarInnerMat,
        baseDomeMat,
        shockRing1,
        shockRing2,
        ring1Mat,
        ring2Mat,
        shards,
        shardMats: [shardGoldMat, shardOrangeMat, shardRedMat],
        power,
        isAirHit,
        maxHeight: 55.0 * power,
        implodeDur: 0.14,
        burstTriggered: false,
        origin: origin.clone(),
        surfaceType,
        oid,
        age: 0,
        maxAge: 2.25
      });
    }

    // 4B) HAVADA ÇARPMA PATLAMASI: 3D Kaynayan GLSL Alev Küresi + Kara Duman Halesi + 360° Radyal Kıvılcım Patlaması (Hortum YOK!)
    function createFugaAirBallMaterial(isSmokeShell = false) {
      return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0.0 },
          uProgress: { value: 0.0 },
          uOpacity: { value: 0.96 },
          uIsSmoke: { value: isSmokeShell ? 1.0 : 0.0 }
        },
        vertexShader: `
          uniform float uTime;
          uniform float uProgress;
          uniform float uIsSmoke;
          varying vec3 vNormalDir;
          varying vec3 vViewDir;
          varying float vDisp;

          float sHash(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }
          float sNoise(vec3 x) {
            vec3 i = floor(x);
            vec3 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(sHash(i + vec3(0,0,0)), sHash(i + vec3(1,0,0)), f.x),
                  mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x),
                  mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }

          void main() {
            vec3 p = normalize(position);
            float t = uTime * 2.6 + uProgress * 3.5;
            float n1 = sNoise(p * 3.2 - vec3(0.0, t, 0.0));
            float n2 = sNoise(p * 6.5 + vec3(t * 0.8, -t * 1.1, t * 0.6));
            float disp = n1 * 0.65 + n2 * 0.35;
            vDisp = disp;

            // Kaynayan kabarcıklı 3D alev topu silüeti (2. ve 3. referans resim)
            float amp = (uIsSmoke > 0.5 ? 0.38 : 0.32) * (0.6 + uProgress * 0.6);
            vec3 displaced = position + normal * ((disp - 0.35) * amp);

            vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
            vNormalDir = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uProgress;
          uniform float uOpacity;
          uniform float uIsSmoke;
          varying vec3 vNormalDir;
          varying vec3 vViewDir;
          varying float vDisp;

          void main() {
            float fresnel = 1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0);
            float erode = smoothstep(0.28, 1.0, uProgress) * 0.88;
            float mask = smoothstep(erode, erode + 0.24, vDisp + (1.0 - uProgress) * 0.32);
            if (mask < 0.02) discard;

            if (uIsSmoke > 0.5) {
              // Dış isli kara duman + kızıl kor kenar halesi (3. referans resim)
              vec3 smokeDark = vec3(0.09, 0.06, 0.05);
              vec3 emberEdge = vec3(0.75, 0.18, 0.05);
              float edgeHeat = smoothstep(0.55, 0.92, vDisp) * (1.0 - uProgress * 0.75);
              vec3 col = mix(smokeDark, emberEdge, edgeHeat * 0.65);
              float rimAlpha = (0.35 + fresnel * 0.65) * mask * uOpacity;
              gl_FragColor = vec4(col, rimAlpha);
              return;
            }

            // İç kaynayan alev çekirdeği: göz almayan canlı Altın Sarı -> Turuncu -> Kızıl -> Koyu İs
            vec3 colDark = vec3(0.16, 0.06, 0.04);
            vec3 colRed  = vec3(0.86, 0.16, 0.06);
            vec3 colOrg  = vec3(0.99, 0.48, 0.07);
            vec3 colGold = vec3(1.00, 0.82, 0.24);

            // Merkez sıcak sarı-turuncu, kenarlar (fresnel) koyu kızıl-dumanlı
            float heat = clamp(vDisp * 1.15 + (1.0 - fresnel) * 0.42 - uProgress * 0.58, 0.0, 1.0);
            vec3 col = mix(colDark, colRed, smoothstep(0.10, 0.34, heat));
            col = mix(col, colOrg, smoothstep(0.34, 0.62, heat));
            col = mix(col, colGold, smoothstep(0.66, 0.92, heat));

            gl_FragColor = vec4(col, mask * uOpacity);
          }
        `
      });
    }

    function spawnFugaAirBurst(origin, ratio = 1.0, oid = null) {
      const power = 0.75 + THREE.MathUtils.clamp(ratio, 0, 1) * 0.55; // 0.75 .. 1.30
      const grp = new THREE.Group();
      grp.position.copy(origin);
      scene.add(grp);

      const mats = [];
      const makeBasicMat = (hex, opacity = 0.92, doubleSide = false) => {
        const m = new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity,
          blending: THREE.NormalBlending,
          side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
          depthWrite: false
        });
        mats.push(m);
        return m;
      };

      // Dış isli kara duman halesi + İç kaynayan 3D GLSL alev küresi
      const fireBallMat = createFugaAirBallMaterial(false);
      const smokeShellMat = createFugaAirBallMaterial(true);
      mats.push(fireBallMat, smokeShellMat);

      const fireBall = new THREE.Mesh(fugaAirSphereGeo, fireBallMat);
      const smokeShell = new THREE.Mesh(fugaAirSphereGeo, smokeShellMat);
      fireBall.scale.setScalar(1.0);
      smokeShell.scale.setScalar(1.18);
      grp.add(smokeShell, fireBall);

      // 2 adet çapraz açılı 3D şok halkası
      const ring1Mat = makeBasicMat(0xf97316, 0.85, true);
      const ring2Mat = makeBasicMat(0xdc2626, 0.72, true);
      const ring1 = new THREE.Mesh(fugaRingGeo, ring1Mat);
      const ring2 = new THREE.Mesh(fugaRingGeo, ring2Mat);
      ring1.rotation.set(Math.random() * 0.8, Math.random() * Math.PI, Math.random() * 0.8);
      ring2.rotation.set(Math.PI * 0.45 + Math.random() * 0.5, Math.random() * Math.PI, Math.random() * 0.8);
      grp.add(ring1, ring2);

      // 32 adet 360° küresel yöne fışkıran keskin kor/alev çizgisi (2. referans resimdeki gibi!)
      const shardGoldMat = makeBasicMat(0xfbbf24, 0.95);
      const shardOrangeMat = makeBasicMat(0xf97316, 0.92);
      const shardRedMat = makeBasicMat(0xdc2626, 0.9);
      const shards = [];
      const shardCount = 32;
      for (let i = 0; i < shardCount; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const sqrtOneMinusU2 = Math.sqrt(Math.max(0, 1 - u * u));
        const dirX = sqrtOneMinusU2 * Math.cos(theta);
        const dirY = u;
        const dirZ = sqrtOneMinusU2 * Math.sin(theta);
        const mat = i % 3 === 0 ? shardGoldMat : i % 3 === 1 ? shardOrangeMat : shardRedMat;
        const mesh = new THREE.Mesh(fugaShardGeo, mat);
        const spd = (26.0 + Math.random() * 34.0) * power;
        const sc = (0.48 + Math.random() * 0.65) * power;
        mesh.position.set(dirX * 1.4 * power, dirY * 1.4 * power, dirZ * 1.4 * power);
        grp.add(mesh);
        shards.push({
          mesh,
          vel: new THREE.Vector3(dirX * spd, dirY * spd, dirZ * spd),
          baseScale: sc
        });
      }

      spawnSurfaceParticles(origin, 32, 0xf97316, 1.9 * power, 10.0);
      spawnSurfaceParticles(origin, 22, 0xfbbf24, 1.5 * power, 6.0);
      if (emitWorldImpact) {
        emitWorldImpact({ pos: origin, element: 'fire', radius: 14.0 * power, oid });
      }

      fugaExplosions.push({
        kind: 'airburst',
        grp,
        mats,
        fireBall,
        smokeShell,
        fireBallMat,
        smokeShellMat,
        ring1,
        ring2,
        ring1Mat,
        ring2Mat,
        shards,
        shardMats: [shardGoldMat, shardOrangeMat, shardRedMat],
        power,
        age: 0,
        maxAge: 1.55
      });
    }

    function hideBowChargeEffects() {
      bowAuraGrp.visible = false;
      for (let i = 0; i < ARROW_SPIRAL_POOL; i++) {
        spiralStreaks[i].mesh.visible = false;
      }
    }

    let fireProjSeq = 0;

    function triggerFireArrowTimeoutBurst() {
      // 5 sn içinde atılmazsa ejderhanın etrafında Kar Fırtınası tarzı görsel ateş patlaması (hasar almaz!)
      const origin = dragonRoot.position.clone();
      spawnFireballExplosion(origin, 3.2, 'air', false);
      spawnFireballExplosion(origin.clone().add(new THREE.Vector3(0, 1.5, 0)), 4.2, 'air', true);
      spawnSurfaceParticles(origin, 28, 0xff9f1c, 2.2);
      playFireballExplosion(1.65);

      state.isChargingRing = false;
      state.ringChargeTime = 0;
      state.fireArrowHoldTimer = 0;
      state.ringCooldown = COMBAT_CONFIG.dragons.fire.fireArrowCooldown || 10.0;
      heldFireArrow.grp.visible = false;
      hideBowChargeEffects();
      visualState.fireBowPull = 0.0;
      visualState.remoteWeapon = null;
      visualState.wingBurstBounce = 1.0;
    }

    function launchFireArrow(ratio) {
      const cfg = COMBAT_CONFIG.dragons.fire;
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      // Ağızdan DEĞİL — doğrudan ileri uzanan elin ucundan (frontHand) fırlar!
      if (dragonSys.getBowHandWorldPositions) {
        dragonSys.getBowHandWorldPositions(tmpBowFrontHand, tmpBowDrawHand);
      } else {
        getMouthWorldPosition(tmpBowFrontHand);
      }
      const startPos = tmpBowFrontHand.clone().addScaledVector(aimDir, 0.2);
      const speed = cfg.fireArrowSpeed || 132.0;

      const meshObj = buildFlameArrowMesh();
      meshObj.uniforms.uCharge.value = ratio;
      if (ratio >= 0.99) {
        meshObj.tipGlowMesh.visible = true;
        meshObj.tipGlowMat.opacity = 0.52;
      }
      const radSc = 0.38 + ratio * 1.15;
      const lenSc = 0.72 + ratio * 0.82;
      meshObj.grp.scale.set(radSc, radSc, lenSc);
      meshObj.grp.position.copy(startPos);
      meshObj.grp.lookAt(startPos.x + aimDir.x * 20, startPos.y + aimDir.y * 20, startPos.z + aimDir.z * 20);
      scene.add(meshObj.grp);

      const oid = 'fa_' + (++fireProjSeq);
      fireArrows.push({
        oid,
        meshObj,
        pos: startPos.clone(),
        vel: aimDir.clone().multiplyScalar(speed),
        traveled: 0.0,
        ratio,
        age: 0.0,
        trailTimer: 0.0
      });

      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'fire',
          kind: 'fire_arrow',
          oid,
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(aimDir.x * 1000) / 1000,
          dy: Math.round(aimDir.y * 1000) / 1000,
          dz: Math.round(aimDir.z * 1000) / 1000,
          spd: speed,
          flat: cfg.fireArrowFlatRange || 50,
          grav: cfg.fireArrowGravity || 24,
          p: 0.75 + ratio * 0.9,
          life: 6.0
        });
      }

      state.isChargingRing = false;
      state.ringChargeTime = 0;
      state.fireArrowHoldTimer = 0;
      state.ringCooldown = cfg.fireArrowCooldown || 10.0;
      heldFireArrow.grp.visible = false;
      hideBowChargeEffects();
      visualState.fireBowPull = 0.0;
      visualState.remoteWeapon = null;
      visualState.fireBowReleaseTimer = 0.28;
      playFireballLaunch(1.4 + ratio * 1.4);
    }

    // --- PAYLAŞIMLI GEOMETRİ, AKIŞKAN PLAZMA SHADER & SABİT PATLAMA IŞIK HAVUZU (0 Shader Derleme / 0 FPS Drop!) ---
    const sharedUnitSphereGeo = new THREE.SphereGeometry(1.0, 14, 12);
    const sharedUnitRingGeo = new THREE.RingGeometry(0.32, 1.0, 26);
    sharedUnitRingGeo.rotateX(-Math.PI / 2);

    // Ateş Topu & Meteor için ortak akışkan magma-plazma çekirdek ve korona shader'ı
    const sharedMoltenCoreMat = new THREE.ShaderMaterial({
      uniforms: { uTime: fireSharedTime },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vObjPos;
        void main() {
          vec3 p = position;
          float disp = sin(p.x * 5.0 + uTime * 9.0) * cos(p.y * 5.0 - uTime * 7.5) * sin(p.z * 5.0 + uTime * 8.2) * 0.08;
          p += normal * disp;
          vObjPos = p;
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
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
          float fres = pow(1.0 - max(dot(normalize(vNormalV), normalize(vViewDir)), 0.0), 1.8);
          float swirl = 0.5 + 0.5 * sin(vObjPos.x * 4.8 + uTime * 8.5 + cos(vObjPos.y * 5.2 - uTime * 6.8 + vObjPos.z * 4.5));
          vec3 hotCore = vec3(1.42, 1.15, 0.42);
          vec3 midFire = vec3(1.25, 0.48, 0.05);
          vec3 darkCrust = vec3(0.55, 0.10, 0.02);
          vec3 col = mix(hotCore, midFire, smoothstep(0.22, 0.72, swirl * 0.6 + fres * 0.55));
          col = mix(col, darkCrust, smoothstep(0.75, 0.98, fres * (1.0 - swirl * 0.5)));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const sharedFireShellMat = new THREE.ShaderMaterial({
      uniforms: { uTime: fireSharedTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vObjPos;
        void main() {
          vec3 p = position;
          float wave = sin(p.y * 6.0 - uTime * 14.0 + p.x * 4.0) * 0.09;
          p += normal * wave;
          vObjPos = p;
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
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
          float rim = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.55);
          float tongues = 0.55 + 0.45 * sin(vObjPos.z * 7.5 - uTime * 15.0 + vObjPos.x * 5.0);
          vec3 col = mix(vec3(1.15, 0.36, 0.03), vec3(1.38, 0.78, 0.14), tongues);
          gl_FragColor = vec4(col, clamp((0.28 + rim * 0.62) * tongues, 0.0, 0.85));
        }
      `
    });
    const sharedMeteorCoreMat = sharedMoltenCoreMat;
    const sharedMeteorOuterMat = sharedFireShellMat;

    const EXPLOSION_LIGHT_POOL = 2;
    const explosionLights = [];
    for (let i = 0; i < EXPLOSION_LIGHT_POOL; i++) {
      const l = new THREE.PointLight(0xff6b00, 0, 95, 1.5);
      scene.add(l);
      explosionLights.push({ light: l, life: 0, peak: 0 });
    }
    let explosionLightWriteIdx = 0;

    function triggerPooledExplosionLight(origin, scale) {
      const slot = explosionLights[explosionLightWriteIdx];
      explosionLightWriteIdx = (explosionLightWriteIdx + 1) % EXPLOSION_LIGHT_POOL;
      slot.light.position.set(origin.x, origin.y + 3.5, origin.z);
      slot.light.distance = Math.min(160, 72 * scale);
      slot.peak = Math.min(82, 34 * scale);
      slot.light.intensity = slot.peak;
      slot.life = 1.0;
    }

    // --- HAVUZLANMIŞ LAV HAVUZLARI (Maks 12 aktif — Dağ Haritası Magma Shader'ı + Arazi Yüksekliğine Tam Oturan Disk!) ---
    const MAX_LAVA_POOLS = 12;

    function createSubdividedDiscData(radialRings, angularSegs) {
      const positions = [];
      const unitXZ = [];
      const indices = [];
      // Merkez nokta (0, 0)
      positions.push(0, 0, 0);
      unitXZ.push(0, 0);
      for (let ri = 1; ri <= radialRings; ri++) {
        const rf = ri / radialRings;
        for (let ai = 0; ai < angularSegs; ai++) {
          const ang = (ai / angularSegs) * Math.PI * 2;
          const ux = Math.cos(ang) * rf;
          const uz = Math.sin(ang) * rf;
          positions.push(ux, 0, uz);
          unitXZ.push(ux, uz);
        }
      }
      // Merkez fan
      for (let ai = 0; ai < angularSegs; ai++) {
        const next = (ai + 1) % angularSegs;
        indices.push(0, 1 + next, 1 + ai);
      }
      // Dış halkalar
      for (let ri = 1; ri < radialRings; ri++) {
        const r0 = 1 + (ri - 1) * angularSegs;
        const r1 = 1 + ri * angularSegs;
        for (let ai = 0; ai < angularSegs; ai++) {
          const next = (ai + 1) % angularSegs;
          indices.push(r0 + ai, r0 + next, r1 + ai);
          indices.push(r0 + next, r1 + next, r1 + ai);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      return { geo, unitXZ: new Float32Array(unitXZ) };
    }

    const lavaPools = [];
    for (let i = 0; i < MAX_LAVA_POOLS; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const discData = createSubdividedDiscData(8, 22);
      const baseUniforms = {
        uTime: fireSharedTime,
        uOpacity: { value: 0.0 },
        uSeed: { value: i * 1.73 },
        uRadius: { value: 5.5 }
      };
      // Dağ haritasının akışkan kabuklu magma deniziyle aynı görsel dilde GLSL shader!
      const baseMat = new THREE.ShaderMaterial({
        uniforms: baseUniforms,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        vertexShader: /* glsl */ `
          varying vec3 vWorldPos;
          varying vec2 vLocalXZ;
          void main() {
            vLocalXZ = position.xz;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          uniform float uSeed;
          uniform float uRadius;
          varying vec3 vWorldPos;
          varying vec2 vLocalXZ;

          float hash21(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float noise2D(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
              mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }
          float fbm2(vec2 p) {
            mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
            return 0.66 * noise2D(p) + 0.34 * noise2D(m * p * 2.04 + vec2(13.7, 7.3));
          }
          float fbm3(vec2 p) {
            float v = 0.0;
            float a = 0.56;
            mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
            for (int k = 0; k < 3; k++) {
              v += a * noise2D(p);
              p = m * p * 2.04 + vec2(13.7, 7.3);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            float normR = length(vLocalXZ) / max(uRadius, 0.5);
            float ang = atan(vLocalXZ.y, vLocalXZ.x);
            float edgeWarp = sin(ang * 5.0 + uSeed) * 0.09 + cos(ang * 3.0 - uTime * 0.9 + uSeed) * 0.06;
            float radial = normR + edgeWarp;
            if (radial > 1.0) discard;

            // Dağ haritasındaki domain-warped bazalt kabuk + kızgın magma damarları
            vec2 p = vWorldPos.xz;
            vec2 flowUV = p * 0.14 + vec2(uSeed * 2.3, -uSeed * 1.7);
            float warpX = fbm2(flowUV * 1.15 + vec2(uTime * 0.08, -uTime * 0.05));
            float warpY = fbm2(flowUV * 1.15 + vec2(-uTime * 0.06, uTime * 0.07) + vec2(5.2, 9.1));
            vec2 warped = flowUV + vec2(warpX, warpY) * 1.25;

            float baseField = fbm3(warped * 1.55 + vec2(uTime * 0.04, uTime * 0.03));
            float veinA = 1.0 - abs(noise2D(warped * 3.1 - vec2(uTime * 0.11, -uTime * 0.07)) * 2.0 - 1.0);
            float veinB = 1.0 - abs(noise2D(warped * 5.6 + vec2(-uTime * 0.09, uTime * 0.10) + 4.3) * 2.0 - 1.0);
            float cracks = max(pow(veinA, 3.0), pow(veinB, 3.8) * 0.85);

            // Havuz kenarları hafif soğumuş koyu bazalt, içi sıcak akışkan magma
            float centerWarmth = 1.0 - smoothstep(0.35, 0.96, radial);
            float heat = clamp(baseField * 0.56 + cracks * 0.72 + centerWarmth * 0.24 - 0.12, 0.0, 1.0);
            float pulse = 0.90 + 0.12 * sin(uTime * 2.2 + baseField * 6.5 + uSeed);
            heat = clamp(heat * pulse, 0.0, 1.0);

            float crustGrain = noise2D(p * 1.2 + vec2(warpX * 2.0));
            vec3 crustCol = mix(vec3(0.06, 0.032, 0.032), vec3(0.16, 0.07, 0.055), crustGrain);
            vec3 deepRed = vec3(0.68, 0.10, 0.01);
            vec3 hotOrange = vec3(1.18, 0.42, 0.03);
            vec3 brightGold = vec3(1.38, 0.94, 0.24);

            vec3 magmaCol = mix(crustCol, deepRed, smoothstep(0.18, 0.44, heat));
            magmaCol = mix(magmaCol, hotOrange, smoothstep(0.42, 0.72, heat));
            magmaCol = mix(magmaCol, brightGold, smoothstep(0.72, 0.96, heat));

            float softEdge = 1.0 - smoothstep(0.72, 1.0, radial);
            gl_FragColor = vec4(magmaCol, softEdge * uOpacity);
          }
        `
      });
      const baseMesh = new THREE.Mesh(discData.geo, baseMat);
      grp.add(baseMesh);

      scene.add(grp);
      lavaPools.push({
        active: false,
        grp,
        baseGeo: discData.geo,
        unitXZ: discData.unitXZ,
        baseMat,
        baseUniforms,
        pos: new THREE.Vector3(),
        radius: 5.5,
        age: 0,
        maxLife: 10.0,
        emberTimer: 0
      });
    }
    let lavaPoolWriteIdx = 0;

    // --- ATEŞ ÇEMBERİ (Yetenek 4 — Tekrar Kullanılabilir Grup, 0 GC) ---
    const fireRingGroup = new THREE.Group();
    fireRingGroup.visible = false;
    const ringWallMat = new THREE.MeshBasicMaterial({
      color: 0xff5a00,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringWallMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.8, 40, 1, true), ringWallMat);
    ringWallMesh.position.y = 1.4;
    fireRingGroup.add(ringWallMesh);

    const ringEdgeMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringEdgeGeo = new THREE.RingGeometry(0.88, 1.0, 40);
    ringEdgeGeo.rotateX(-Math.PI / 2);
    const ringEdgeMesh = new THREE.Mesh(ringEdgeGeo, ringEdgeMat);
    ringEdgeMesh.position.y = 0.12;
    fireRingGroup.add(ringEdgeMesh);

    const ringFloorMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringFloorGeo = new THREE.CircleGeometry(0.95, 36);
    ringFloorGeo.rotateX(-Math.PI / 2);
    const ringFloorMesh = new THREE.Mesh(ringFloorGeo, ringFloorMat);
    ringFloorMesh.position.y = 0.08;
    fireRingGroup.add(ringFloorMesh);

    const ringLight = new THREE.PointLight(0xff5a00, 0, 95, 1.4);
    ringLight.position.y = 4.0;
    fireRingGroup.add(ringLight);
    scene.add(fireRingGroup);

    const activeFireRing = {
      active: false,
      pos: new THREE.Vector3(),
      radius: 32.0,
      age: 0,
      maxLife: 8.0,
      emberTimer: 0
    };

    // 60m Geniş ve Görkemli Alev Püskürtme Konisi Havuzu (Buz Nefesi ölçeğinde — tek InstancedMesh!)
    const FLAME_POOL = 168;
    const flameInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.82, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.80,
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
      fp.maxLife = 0.86 + Math.random() * 0.26;
      fp.life = fp.maxLife;
      fp.pos.copy(origin);
      const spd = 92 + Math.random() * 30;
      const spread = 0.34; // Buz Nefesi ile aynı geniş görkemli koni yayılımı!
      const vx = dir.x + (Math.random() - 0.5) * spread;
      const vy = dir.y + (Math.random() - 0.5) * spread;
      const vz = dir.z + (Math.random() - 0.5) * spread;
      const invLen = 1.0 / Math.max(0.001, Math.hypot(vx, vy, vz));
      fp.vel.set(vx * invLen * spd, vy * invLen * spd, vz * invLen * spd);
      fp.startScale = 0.82 + Math.random() * 0.45;
    }

    // Sabit Patlama Havuzu (0 çalışma zamanı Mesh/Material/GC -> Ateş Topu & Meteor FPS drop'u SIFIR!)
    const EXPLOSION_POOL = 24;
    const explosionPool = [];
    for (let i = 0; i < EXPLOSION_POOL; i++) {
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const coreMesh = new THREE.Mesh(sharedUnitSphereGeo, coreMat);
      coreMesh.visible = false;
      scene.add(coreMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff5a00,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(sharedUnitRingGeo, ringMat);
      ringMesh.visible = false;
      scene.add(ringMesh);

      explosionPool.push({ active: false, coreMesh, coreMat, ringMesh, ringMat, life: 0, scale: 1 });
    }
    let explosionWriteIdx = 0;

    function spawnFireballExplosion(origin, scale, hitType, isMeteor = false, oid = null) {
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'fire',
          kind: oid ? 'detonate_id' : 'burst',
          oid: oid || undefined,
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: Math.round(Math.max(4.5, 5.2 * scale) * 10) / 10,
          col: 0xff6b00,
          p: Math.min(2.2, scale)
        });
      }
      const ex = explosionPool[explosionWriteIdx];
      explosionWriteIdx = (explosionWriteIdx + 1) % EXPLOSION_POOL;
      ex.active = true;
      ex.life = 1.0;
      ex.scale = scale;
      ex.coreMesh.position.copy(origin);
      ex.coreMesh.scale.setScalar(2.0 * scale);
      ex.coreMat.opacity = 0.95;
      ex.coreMesh.visible = true;
      ex.ringMesh.position.set(origin.x, origin.y + 0.35, origin.z);
      ex.ringMesh.scale.set(2.4 * scale, 1, 2.4 * scale);
      ex.ringMat.opacity = 0.85;
      ex.ringMesh.visible = true;

      // Sabit ışık havuzu kullanılır -> sahneye yeni PointLight eklenmediği için shader derleme donması OLMAZ!
      triggerPooledExplosionLight(origin, scale);

      spawnSurfaceParticles(
        origin,
        isMeteor ? 4 : Math.min(28, Math.round(11 * scale)),
        0xff8c1a,
        Math.min(2.2, scale * 1.05)
      );

      if (!isMeteor) {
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
      }

      if (hitType === 'water') {
        spawnWaterSteam(origin, scale * 1.1, isMeteor ? 5 : 12, 0xe2e8f0, !isMeteor);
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

      const coreMesh = new THREE.Mesh(sharedUnitSphereGeo, sharedMoltenCoreMat);
      coreMesh.scale.setScalar(0.82 * sizeScale);
      fbGroup.add(coreMesh);

      const outerMesh = new THREE.Mesh(sharedUnitSphereGeo, sharedFireShellMat);
      outerMesh.scale.setScalar(1.22 * sizeScale);
      fbGroup.add(outerMesh);
      scene.add(fbGroup);

      const oid = 'fb_' + (++fireProjSeq);
      fireballs.push({
        oid,
        group: fbGroup,
        pos: fbGroup.position.clone(),
        vel,
        scale: sizeScale,
        age: 0,
        trailTimer: 0
      });

      if (emitRemoteVfx) {
        const vLen = vel.length() || 1;
        emitRemoteVfx({
          elem: 'fire',
          kind: 'fireball',
          oid,
          ox: Math.round(fbGroup.position.x * 10) / 10,
          oy: Math.round(fbGroup.position.y * 10) / 10,
          oz: Math.round(fbGroup.position.z * 10) / 10,
          dx: Math.round((vel.x / vLen) * 1000) / 1000,
          dy: Math.round((vel.y / vLen) * 1000) / 1000,
          dz: Math.round((vel.z / vLen) * 1000) / 1000,
          spd: Math.round(vLen),
          grav: 26.0,
          p: sizeScale,
          life: 6.0
        });
      }

      state.isCharging = false;
      state.chargeTime = 0;
      state.fireballCooldown = 1.5;
      visualState.spitAnimTimer = 0.28;
      playFireballLaunch(sizeScale);
    }

    // Yukarı bakma oranına göre Meteor Yağmuru dağılım açısı: ileri 140° -> yukarı sınıra dayayınca 360°!
    function getMeteorUpRatio(aimDir) {
      const headPitch = aimState && aimState.active ? (aimState.targetPitch || 0) : 0;
      const headRatio = THREE.MathUtils.clamp((headPitch / AIM_LIMITS.maxPitchUp - 0.15) / 0.72, 0, 1);
      const worldPitch = Math.asin(THREE.MathUtils.clamp(aimDir.y, -1, 1));
      const worldRatio = THREE.MathUtils.clamp(
        (worldPitch - THREE.MathUtils.degToRad(15)) / THREE.MathUtils.degToRad(65),
        0,
        1
      );
      return Math.max(headRatio, worldRatio);
    }

    function isFlatEnoughForLava(x, y, z) {
      const h0 = mapManager.getLandingSupportHeight(x, y + 3.0, z);
      if (h0 <= 0.1) return false;
      const d = 2.4;
      const h1 = mapManager.getLandingSupportHeight(x + d, y + 3.0, z);
      const h2 = mapManager.getLandingSupportHeight(x - d, y + 3.0, z);
      const h3 = mapManager.getLandingSupportHeight(x, y + 3.0, z + d);
      const h4 = mapManager.getLandingSupportHeight(x, y + 3.0, z - d);
      if (h1 <= 0.1 || h2 <= 0.1 || h3 <= 0.1 || h4 <= 0.1) return false;
      const maxDiff = Math.max(Math.abs(h1 - h0), Math.abs(h2 - h0), Math.abs(h3 - h0), Math.abs(h4 - h0));
      // Yükseklik farkına göre yüzeye giydirildiği için tepeli/eğimli arazilerde de doğal lav havuzu oluşabilir!
      return maxDiff <= 4.2;
    }

    function spawnLavaPool(origin, radius) {
      const cfg = COMBAT_CONFIG.dragons.fire;
      const pool = lavaPools[lavaPoolWriteIdx];
      lavaPoolWriteIdx = (lavaPoolWriteIdx + 1) % MAX_LAVA_POOLS;
      pool.active = true;
      pool.pos.set(origin.x, origin.y, origin.z);
      pool.radius = radius;
      pool.age = 0;
      pool.maxLife = cfg.lavaPoolDuration;
      pool.emberTimer = 0;
      pool.baseUniforms.uRadius.value = radius;
      pool.grp.position.set(origin.x, origin.y, origin.z);
      pool.grp.scale.set(1, 1, 1);

      // Her verteksi yerel arazi yüksekliğine oturt (tepe/yamaçta yerin içine gömülme ve havada kalma SIFIR!)
      const posAttr = pool.baseGeo.attributes.position;
      const unitXZ = pool.unitXZ;
      const maxDelta = Math.min(12.0, radius * 0.85);
      for (let vi = 0; vi < posAttr.count; vi++) {
        const lx = unitXZ[vi * 2] * radius;
        const lz = unitXZ[vi * 2 + 1] * radius;
        const wx = origin.x + lx;
        const wz = origin.z + lz;
        let h = mapManager.getLandingSupportHeight(wx, origin.y + 8.0, wz);
        if (!Number.isFinite(h) || h < -50.0) h = origin.y;
        const clampedH = THREE.MathUtils.clamp(h, origin.y - maxDelta, origin.y + maxDelta);
        posAttr.setXYZ(vi, lx, clampedH - origin.y + 0.16, lz);
      }
      posAttr.needsUpdate = true;
      pool.baseGeo.computeBoundingSphere();
      pool.grp.visible = true;
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'fire',
          kind: 'lava_pool',
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: Math.round(radius * 10) / 10,
          life: cfg.lavaPoolDuration || 10.0
        });
      }
    }

    function spawnSingleMeteor(spawnPos, vel, scale = 1.0) {
      // Sabit üst sınır (MAX 30 aktif meteor — 0 FPS drop!)
      if (meteors.length >= 30) {
        const old = meteors.shift();
        scene.remove(old.group);
      }
      const mGroup = new THREE.Group();
      mGroup.position.copy(spawnPos).addScaledVector(vel, 0.05);
      const core = new THREE.Mesh(sharedUnitSphereGeo, sharedMeteorCoreMat);
      core.scale.setScalar(0.95 * scale);
      const outer = new THREE.Mesh(sharedUnitSphereGeo, sharedMeteorOuterMat);
      outer.scale.setScalar(1.45 * scale);
      const oid = 'mt_' + (++fireProjSeq);
      if (emitRemoteVfx) {
        const vLen = vel.length() || 1;
        emitRemoteVfx({
          elem: 'fire',
          kind: 'fireball',
          oid,
          ox: Math.round(mGroup.position.x * 10) / 10,
          oy: Math.round(mGroup.position.y * 10) / 10,
          oz: Math.round(mGroup.position.z * 10) / 10,
          dx: Math.round((vel.x / vLen) * 1000) / 1000,
          dy: Math.round((vel.y / vLen) * 1000) / 1000,
          dz: Math.round((vel.z / vLen) * 1000) / 1000,
          spd: Math.round(vLen),
          grav: 30.0,
          p: scale * 1.15,
          life: 8.5
        });
      }
      mGroup.add(core, outer);
      scene.add(mGroup);

      meteors.push({
        oid,
        group: mGroup,
        pos: mGroup.position.clone(),
        vel,
        launchY: spawnPos.y,
        age: 0,
        trailTimer: 0
      });
    }

    function launchMeteorVolley(tier) {
      const cfg = COMBAT_CONFIG.dragons.fire;
      const spawnPos = getMouthWorldPosition(new THREE.Vector3());
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const upRatio = getMeteorUpRatio(aimDir);
      const spreadRad = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(140, 360, upRatio));
      const baseYaw = Math.atan2(aimDir.x, aimDir.z);
      const count = tier >= 2 ? (cfg.meteorCount + (cfg.meteorTier2Bonus || 5)) : cfg.meteorCount;

      for (let k = 0; k < count; k++) {
        let vel;
        if (k === 0) {
          // 1. TOP HER ZAMAN TAM NİŞAN ALINAN YÖNE GİDER (yerçekiminden etkilenir, 0 sapma!)
          const speed = 52.0 + upRatio * 12.0;
          vel = aimDir.clone().multiplyScalar(speed);
          vel.y += 10.0;
        } else {
          const frac = count > 2 ? ((k - 1) / (count - 2)) - 0.5 : 0;
          const jitter = (Math.random() - 0.5) * (spreadRad / count) * 0.85;
          const yaw = baseYaw + frac * spreadRad + jitter;
          // Yatay atışta uzun menzil, yukarı/hover volkan atışında ejderhanın etrafında yoğun dar çember!
          const horizSpeed = THREE.MathUtils.lerp(22.0 + Math.random() * 24.0, 3.5 + Math.random() * 10.5, upRatio);
          const upSpeed = 18.0 + (k % 6) * 2.0 + Math.random() * 6.0 + upRatio * 18.0;
          vel = new THREE.Vector3(Math.sin(yaw) * horizSpeed, upSpeed, Math.cos(yaw) * horizSpeed);
        }
        spawnSingleMeteor(spawnPos, vel, k === 0 ? 1.12 : 0.96);
      }

      state.isChargingMeteor = false;
      state.meteorChargeTime = 0;
      state.meteorTier = 0;
      state.meteorCooldown = cfg.meteorCooldown;
      visualState.spitAnimTimer = 0.36;
      playMeteorVolleyLaunch();
    }

    function fireVolcanoMeteor(shotIdx) {
      const spawnPos = getMouthWorldPosition(new THREE.Vector3());
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const upRatio = getMeteorUpRatio(aimDir);
      let vel;

      if (shotIdx === 0) {
        // 3. Aşama İLK TOP: Her zaman tam nişan alınan yöne gider (0 geri tepme!)
        const speed = THREE.MathUtils.lerp(54.0, 38.0, upRatio);
        vel = aimDir.clone().multiplyScalar(speed);
        vel.y += 10.0 + upRatio * 6.0;
      } else if (upRatio > 0.45) {
        // Hover / yukarı bakışta VOLKAN MODU: gökyüzüne yüksek fışkırıp ejderhanın etrafındaki yoğun çembere yağar!
        const recoilFrac = Math.min(1.0, shotIdx / 8.0);
        const ang = Math.random() * Math.PI * 2;
        const horizSpd = (2.5 + Math.random() * 11.5) * (0.4 + 0.6 * recoilFrac);
        const upSpd = 32.0 + Math.random() * 14.0;
        vel = new THREE.Vector3(Math.cos(ang) * horizSpd, upSpd, Math.sin(ang) * horizSpd);
      } else {
        // Yatay uçuşta BOMBARDIMAN MODU: silah geri tepmesi (recoil) gibi kademeli artan dağılma!
        const recoilFrac = Math.min(1.0, shotIdx / 8.0);
        const recoilRad = THREE.MathUtils.degToRad(26 * recoilFrac);
        const randAng = Math.random() * Math.PI * 2;
        const spreadAmp = Math.sin(recoilRad) * (0.45 + Math.random() * 0.65);

        const dir = aimDir.clone();
        dir.x += Math.cos(randAng) * spreadAmp;
        dir.z += Math.sin(randAng) * spreadAmp;
        dir.y += (Math.random() - 0.35) * spreadAmp * 0.5;
        dir.normalize();

        const speed = 44.0 + Math.random() * 18.0;
        vel = dir.multiplyScalar(speed);
        vel.y += 12.0;
      }

      spawnSingleMeteor(spawnPos, vel, 1.05);
      visualState.spitAnimTimer = 0.18;
      if (shotIdx % 2 === 0) playMeteorVolleyLaunch();
    }

    function triggerFireRing() {
      const cfg = COMBAT_CONFIG.dragons.fire;
      const origin = dragonRoot.position.clone();
      const groundH = mapManager.getLandingSupportHeight(origin.x, origin.y + 2.0, origin.z);
      const ringPos = new THREE.Vector3(origin.x, Math.max(0.15, groundH), origin.z);

      visualState.wingFoldAmount = 0.0;
      visualState.neckTuckAmount = 0.0;
      visualState.tailCurlAmount = 0.0;
      visualState.wingBurstBounce = 1.0;

      activeFireRing.active = true;
      activeFireRing.pos.copy(ringPos);
      activeFireRing.radius = cfg.fireRingRadius;
      activeFireRing.age = 0;
      activeFireRing.maxLife = cfg.fireRingDuration;
      activeFireRing.emberTimer = 0;

      fireRingGroup.position.copy(ringPos);
      fireRingGroup.scale.set(1, 1, 1);
      fireRingGroup.visible = true;
      ringLight.intensity = 60;

      // İlk patlama (itme yok — düşmanlar çemberin içinde kalıp yanmaya devam eder!)
      if (queryEntitiesInRadius && dealEntityDamage) {
        const hits = queryEntitiesInRadius(ringPos, cfg.fireRingRadius);
        hits.forEach(({ target, dist }) => {
          if (!target.entity || !target.entity.alive) return;
          const falloff = Math.max(0.6, 1.0 - (dist / (cfg.fireRingRadius + target.radius)) * 0.4);
          dealEntityDamage(target, {
            amount: cfg.fireRingBurstDamage * falloff,
            element: 'fire',
            tag: 'ATEŞ ÇEMBERİ!'
          });
          if (target.entity.alive) {
            target.entity.addBurnMeter(cfg.fireRingBurstBurnFill * falloff);
          }
        });
      }

      spawnSurfaceParticles(ringPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 28, 0xff6b00, 2.0, 14.0);
      emitWorldImpact({
        pos: { x: ringPos.x, y: ringPos.y, z: ringPos.z },
        radius: cfg.fireRingRadius * 0.55,
        element: 'fire',
        intensity: 1.6,
        kind: 'nova',
        hitType: 'terrain',
        onFlatSurface: true
      });

      state.isChargingRing = false;
      state.ringChargeTime = 0;
      state.ringCooldown = cfg.fireRingCooldown;
      playFireRingRoar();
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
      state.isChargingMeteor = false;
      state.meteorChargeTime = 0;
      state.isChargingRing = false;
      state.ringChargeTime = 0;
      state.rejectMsgTimer = 0;
      flameMarkTracker.active = false;
    }

    function onDeselect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      state.isChargingMeteor = false;
      state.meteorChargeTime = 0;
      state.isChargingRing = false;
      state.ringChargeTime = 0;
      state.rejectMsgTimer = 0;
      visualState.wingFoldAmount = 0;
      visualState.neckTuckAmount = 0;
      visualState.tailCurlAmount = 0;
      visualState.remoteWeapon = null;
      flameMarkTracker.active = false;
      flameBreathLight.intensity = 0;
      stopFireAudio();
    }

    function onAbilityChange() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      state.isChargingMeteor = false;
      state.meteorChargeTime = 0;
      state.isChargingRing = false;
      state.ringChargeTime = 0;
      visualState.remoteWeapon = null;
      flameMarkTracker.active = false;
      stopFireAudio();
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        if (state.fireballCooldown <= 0 && !state.isCharging) {
          state.isCharging = true;
          state.chargeTime = 0;
        }
      } else if (activeAbility === 2) {
        state.isBreathing = true;
      } else if (activeAbility === 3) {
        if (state.meteorCooldown <= 0 && !state.isChargingMeteor && !state.volcanoActive) {
          state.isChargingMeteor = true;
          state.meteorChargeTime = 0;
          state.meteorTier = 0;
        }
      } else if (activeAbility === 4) {
        if (state.ringCooldown > 0 || state.isChargingRing) return;
        // YALNIZCA HOVER MODUNDA KULLANILABİLİR!
        if (!flight.hoverMode || flight.isGrounded) {
          state.rejectMsgTimer = 1.0;
          playFireReject();
          return;
        }
        state.isChargingRing = true;
        state.ringChargeTime = 0;
        state.fireArrowHoldTimer = 0;
      }
    }

    function onFireRelease(activeAbility) {
      const cfg = COMBAT_CONFIG.dragons.fire;
      if (activeAbility === 1 && state.isCharging) {
        launchChargedFireball();
      } else if (activeAbility === 3 && state.isChargingMeteor) {
        const tier = state.meteorTier;
        state.isChargingMeteor = false;
        state.meteorChargeTime = 0;
        state.meteorTier = 0;
        if (tier >= 3) {
          // AŞAMA 3: 6 sn boyunca 0.24 sn arayla Volkan Püskürmesi başlar! (Bitince bekleme süresine girer)
          state.volcanoActive = true;
          state.volcanoRemaining = cfg.meteorVolcanoDuration || 6.0;
          state.volcanoShotTimer = 0.0;
          state.volcanoShotIdx = 0;
        } else if (tier >= 1) {
          launchMeteorVolley(tier);
        }
      } else if (activeAbility === 4 && state.isChargingRing) {
        const ratio = THREE.MathUtils.clamp(state.ringChargeTime / (cfg.fireArrowChargeTime || 2.6), 0, 1);
        launchFireArrow(ratio);
      }
      state.isBreathing = false;
      flameMarkTracker.active = false;
    }

    function onPause() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.isBreathing = false;
      state.isChargingMeteor = false;
      state.meteorChargeTime = 0;
      state.meteorTier = 0;
      state.volcanoActive = false;
      state.volcanoRemaining = 0;
      state.isChargingRing = false;
      state.ringChargeTime = 0;
      state.fireArrowHoldTimer = 0;
      heldFireArrow.grp.visible = false;
      hideBowChargeEffects();
      visualState.fireBowPull = 0.0;
      visualState.remoteWeapon = null;
      flameMarkTracker.active = false;
      stopFireAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const tmpFlameProbe = new THREE.Vector3();

    function update(dt, elapsed, keys, activeAbility) {
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      const fireCfg = COMBAT_CONFIG.dragons.fire;
      if (state.meteorCooldown > 0) state.meteorCooldown = Math.max(0, state.meteorCooldown - dt);
      if (state.ringCooldown > 0) state.ringCooldown = Math.max(0, state.ringCooldown - dt);
      if (state.rejectMsgTimer > 0) state.rejectMsgTimer = Math.max(0, state.rejectMsgTimer - dt);
      if (meteorAudioTimer > 0) meteorAudioTimer = Math.max(0, meteorAudioTimer - dt);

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
      let chargeLabel = '';
      let chargeValueText = '';
      let thresholdMark = null;

      // 1) Şarj fazı (Yetenek 1: Lav Topu | Yetenek 3: Meteor Yağmuru | Yetenek 4: Ateş Çemberi)
      const anyCharging = state.isCharging || state.isChargingMeteor || state.isChargingRing;
      if (state.isCharging) {
        state.chargeTime = Math.min(state.maxChargeTime, state.chargeTime + dt);
        chargeRatio = state.chargeTime / state.maxChargeTime;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        thresholdMark = 0.5;
        const currentMult = THREE.MathUtils.lerp(fireCfg.fireballScaleMin, fireCfg.fireballScaleMax, chargeRatio);
        chargeLabel = isMaxed ? 'MAKS GÜÇ (3.0x)' : (currentMult >= 2.0 ? 'BÜYÜK LAV TOPU' : 'LAV ŞARJI');
        chargeValueText = `${currentMult.toFixed(1)}x`;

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
      } else if (state.isChargingMeteor) {
        const [t1, t2, t3] = fireCfg.meteorTierTimes || [1.0, 2.1, 3.3];
        state.meteorChargeTime = Math.min(t3, state.meteorChargeTime + dt);
        chargeRatio = state.meteorChargeTime / t3;
        const prevMeteorTier = state.meteorTier;
        if (state.meteorChargeTime >= t3 - 0.01) state.meteorTier = 3;
        else if (state.meteorChargeTime >= t2) state.meteorTier = 2;
        else if (state.meteorChargeTime >= t1) state.meteorTier = 1;
        else state.meteorTier = 0;

        if (state.meteorTier > prevMeteorTier) {
          playChargeMilestoneCue('fire', state.meteorTier, state.meteorTier === 3);
        }

        isMaxed = state.meteorTier === 3;
        showChargeBar = true;
        thresholdMark = t1 / t3;
        chargeLabel =
          state.meteorTier === 3
            ? 'AŞAMA 3 — VOLKAN PÜSKÜRMESİ (BIRAK!)'
            : state.meteorTier === 2
            ? 'AŞAMA 2 — 11 METEOR'
            : state.meteorTier === 1
            ? 'AŞAMA 1 — 6 METEOR'
            : 'ALEV KÜRESİ BÜYÜYOR';
        chargeValueText = state.meteorTier > 0 ? `Aşama ${state.meteorTier}/3` : `${Math.round(chargeRatio * 100)}%`;

        // Ağızdan ısı ve ışık yayan büyüyen ateş küresi (etraftan çekmiyor, ağızdan dışa yayıyor!)
        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar((0.45 + chargeRatio * 1.95) * (1.0 + Math.sin(elapsed * 28) * 0.1));
        mouthLight.intensity = 18 + chargeRatio * 48;
        visualState.bodyGlowIntensity = 0.35 + chargeRatio * 0.95;
        visualState.jawOpenTarget = 0.35 + chargeRatio * 0.38;
      } else if (state.volcanoActive) {
        // 3. AŞAMA VOLKAN PÜSKÜRMESİ: 6 sn boyunca 0.3 sn arayla tek tek meteor fışkırtır!
        state.volcanoRemaining -= dt;
        state.volcanoShotTimer -= dt;
        if (state.volcanoShotTimer <= 0) {
          state.volcanoShotTimer = fireCfg.meteorVolcanoInterval || 0.30;
          fireVolcanoMeteor(state.volcanoShotIdx);
          state.volcanoShotIdx++;
        }
        showChargeBar = true;
        chargeRatio = THREE.MathUtils.clamp(state.volcanoRemaining / (fireCfg.meteorVolcanoDuration || 6.0), 0, 1);
        isMaxed = true;
        chargeLabel = 'VOLKAN PÜSKÜRMESİ!';
        chargeValueText = `${Math.max(0, state.volcanoRemaining).toFixed(1)}s`;
        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(1.35 + Math.sin(elapsed * 32) * 0.25);
        mouthLight.intensity = 42;
        visualState.jawOpenTarget = 0.62;

        if (state.volcanoRemaining <= 0) {
          state.volcanoActive = false;
          state.volcanoRemaining = 0;
          state.meteorCooldown = fireCfg.meteorCooldown;
        }

        state.sparkTimer += dt;
        if (state.sparkTimer > 0.03) {
          state.sparkTimer = 0;
          spawnInwardSpark(tmpMouthPos, 0xff6b00, 3.5, 3.2);
        }
      } else if (state.isChargingRing) {
        // YALNIZCA HOVER MODUNDA: Hover'dan çıkılırsa şarj iptal edilir!
        if (!flight.hoverMode || flight.isGrounded) {
          state.isChargingRing = false;
          state.ringChargeTime = 0;
          state.fireArrowHoldTimer = 0;
          heldFireArrow.grp.visible = false;
          hideBowChargeEffects();
          visualState.fireBowPull = 0.0;
          visualState.remoteWeapon = null;
        } else {
          // YETENEK 4: ALEV OKU (Mat/sönükten canlı sarı-turuncu-kırmızıya geçiş; fullenince sivri uçta kontrollü blur + 5 sn zaman aşımı!)
          const maxT = fireCfg.fireArrowChargeTime || 2.5;
          state.ringChargeTime = Math.min(maxT, state.ringChargeTime + dt);
          chargeRatio = THREE.MathUtils.clamp(state.ringChargeTime / maxT, 0, 1);
          isMaxed = chargeRatio >= 0.99;
          showChargeBar = true;

          // Ok çekildikten (fullendikten) sonra 5 sn içinde atılmazsa hasarsız görsel patlama yaşanır!
          if (isMaxed) {
            state.fireArrowHoldTimer += dt;
            const rem = Math.max(0, 5.0 - state.fireArrowHoldTimer);
            chargeLabel = `ALEV OKU DOLU — AT! (${rem.toFixed(1)}s)`;
            chargeValueText = `${rem.toFixed(1)}s`;
            if (state.fireArrowHoldTimer >= 5.0) {
              triggerFireArrowTimeoutBurst();
            }
          } else {
            chargeLabel = 'ALEV OKU GERİLİYOR';
            chargeValueText = `${Math.round(chargeRatio * 100)}%`;
          }

          if (state.isChargingRing) {
            visualState.fireBowPull = THREE.MathUtils.lerp(visualState.fireBowPull || 0, 0.4 + chargeRatio * 0.6, dt * 10);
            visualState.remoteWeapon = { t: 'fire_bow', p: Math.round(chargeRatio * 100) / 100, s: isMaxed ? 1 : 0 };
            visualState.bodyGlowIntensity = 0.15 + chargeRatio * 0.55;
            mouthLight.intensity = 4 + chargeRatio * 12;

            if (dragonSys.getBowHandWorldPositions) {
              dragonSys.getBowHandWorldPositions(tmpBowFrontHand, tmpBowDrawHand);
            } else {
              tmpBowFrontHand.copy(tmpMouthPos).addScaledVector(tmpAimDir, 2.0);
              tmpBowDrawHand.copy(tmpMouthPos);
            }
            // OK TAM İKİ ELİN ARASINA GERİLİR:
            // Kuyruk (lokal z = -3.45) TAM kırık/çeken elin (tmpBowDrawHand) içinde,
            // Alev başı tabanı (lokal z = +1.65) TAM açık/ileri elin (tmpBowFrontHand) içinde,
            // Sivri alev başı (+5.25) açık elden hedefe doğru uzanır!
            const handVec = tmpBowFrontHand.clone().sub(tmpBowDrawHand);
            const handSpan = Math.max(2.2, handVec.length());
            const handDir = handVec.normalize();
            const lenSc = handSpan / 5.10;
            const radSc = 0.26 + chargeRatio * 1.12;
            const arrowOrigin = tmpBowDrawHand.clone().addScaledVector(handDir, 3.45 * lenSc);

            heldFireArrow.grp.visible = true;
            heldFireArrow.grp.position.copy(arrowOrigin);
            heldFireArrow.grp.lookAt(
              arrowOrigin.x + handDir.x * 20,
              arrowOrigin.y + handDir.y * 20,
              arrowOrigin.z + handDir.z * 20
            );
            heldFireArrow.grp.scale.set(radSc, radSc, lenSc);
            heldFireArrow.uniforms.uTime.value = elapsed;
            heldFireArrow.uniforms.uCharge.value = chargeRatio;

            // Yalnızca fullendiğinde sivri uca gözle rahat bakılabilen dengeli blur kaplaması gelir!
            heldFireArrow.tipGlowMesh.visible = isMaxed;
            if (isMaxed) {
              heldFireArrow.tipGlowMat.opacity = 0.46 + Math.sin(elapsed * 14.0) * 0.08;
            }

            // 1) Etraftan Oka Doğru Spiral Şeklinde Çekilen Alev Çizgileri!
            const activeSpirals = Math.min(ARROW_SPIRAL_POOL, Math.floor(6 + chargeRatio * (ARROW_SPIRAL_POOL - 6)));
            for (let s = 0; s < ARROW_SPIRAL_POOL; s++) {
              const st = spiralStreaks[s];
              if (s >= activeSpirals) {
                st.mesh.visible = false;
                continue;
              }
              st.mesh.visible = true;
              st.phase = (st.phase + dt * st.speed * (0.85 + chargeRatio * 0.9)) % 1.0;
              const inward = 1.0 - st.phase; // 1 = dışarıda (12m), 0 = okun içinde!
              const rad = 0.35 + inward * (8.5 + chargeRatio * 5.0);
              const ang = st.angleOffset + st.phase * Math.PI * 3.8 + elapsed * 2.2;
              const px = arrowOrigin.x + Math.cos(ang) * rad;
              const py = arrowOrigin.y + st.elevOffset * inward + Math.sin(ang * 0.7) * inward * 2.0;
              const pz = arrowOrigin.z + Math.sin(ang) * rad;
              st.mesh.position.set(px, py, pz);
              // Çizgi teğetsel olarak oka doğru dönerek uzanır
              const nextIn = Math.max(0, inward - 0.08);
              const nextAng = ang + 0.32;
              const nextRad = 0.35 + nextIn * (8.5 + chargeRatio * 5.0);
              st.mesh.lookAt(
                arrowOrigin.x + Math.cos(nextAng) * nextRad,
                arrowOrigin.y + st.elevOffset * nextIn,
                arrowOrigin.z + Math.sin(nextAng) * nextRad
              );
              const sEnv = Math.sin(st.phase * Math.PI);
              st.mesh.scale.set(0.6 + chargeRatio * 0.7, 0.6 + chargeRatio * 0.7, 0.7 + inward * 1.1);
              st.mat.opacity = sEnv * (0.45 + chargeRatio * 0.45);
            }

            // 2) %50 Geçilince Ejderhanın Etrafında Dönen & Yükselen Alev Efektleri!
            if (chargeRatio >= 0.5) {
              const over50 = THREE.MathUtils.clamp((chargeRatio - 0.5) / 0.5, 0, 1);
              bowAuraGrp.visible = true;
              bowAuraGrp.position.copy(dragonRoot.position);
              for (let r = 0; r < bowAuraRings.length; r++) {
                const ar = bowAuraRings[r];
                ar.phase = (ar.phase + dt * (0.95 + over50 * 0.75)) % 1.0;
                const rr = 3.2 + Math.sin(ar.phase * Math.PI) * (3.2 + over50 * 2.4);
                ar.mesh.position.y = -2.8 + ar.phase * 7.2;
                ar.mesh.scale.set(rr, 1.0, rr);
                ar.mesh.rotation.y = elapsed * (4.0 + r * 2.0) * (r % 2 === 0 ? 1 : -1);
                ar.mat.opacity = Math.sin(ar.phase * Math.PI) * (0.38 + over50 * 0.48);
              }
              // Ejderhanın etrafında yukarı yükselen alev kümeleri
              if (Math.random() < dt * (18 + over50 * 28)) {
                const aAng = Math.random() * Math.PI * 2;
                const aRad = 2.6 + Math.random() * (3.5 + over50 * 2.8);
                const fPos = new THREE.Vector3(
                  dragonRoot.position.x + Math.cos(aAng) * aRad,
                  dragonRoot.position.y - 2.2 + Math.random() * 2.0,
                  dragonRoot.position.z + Math.sin(aAng) * aRad
                );
                spawnArrowFlameTrail(
                  fPos,
                  new THREE.Vector3(-Math.sin(aAng) * 5.0, 9.0 + Math.random() * 7.0, Math.cos(aAng) * 5.0),
                  0.65 + over50 * 0.5,
                  1.9 + over50 * 1.1,
                  0.52
                );
              }
            } else {
              bowAuraGrp.visible = false;
            }

            state.sparkTimer += dt;
            if (state.sparkTimer > Math.max(0.024, 0.06 - chargeRatio * 0.036)) {
              state.sparkTimer = 0;
              spawnSurfaceParticles(
                tmpBowFrontHand.clone().addScaledVector(tmpAimDir, 1.0),
                1 + Math.floor(chargeRatio * 2),
                chargeRatio > 0.7 ? 0xfacc15 : 0xf97316,
                0.5 + chargeRatio * 0.6,
                7.0 + chargeRatio * 9.0
              );
            }
          }
        }
      } else if (state.rejectMsgTimer > 0) {
        heldFireArrow.grp.visible = false;
        hideBowChargeEffects();
        visualState.fireBowPull = THREE.MathUtils.lerp(visualState.fireBowPull || 0, 0.0, dt * 10);
        showChargeBar = true;
        chargeRatio = 0;
        chargeLabel = 'YALNIZCA HOVER MODUNDA!';
        chargeValueText = 'HOVER';
      } else {
        heldFireArrow.grp.visible = false;
        hideBowChargeEffects();
        visualState.fireBowPull = THREE.MathUtils.lerp(visualState.fireBowPull || 0, 0.0, dt * 10);
      }

      if (!state.isChargingRing) {
        visualState.remoteWeapon = null;
        visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, 0.0, dt * 7);
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, 0.0, dt * 7);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, 0.0, dt * 7);
      }

      if (anyCharging && (state.isCharging || state.isChargingMeteor || state.isChargingRing)) {
        if (audio.started && !audio.muted && audio.ctx) {
          const t = audio.ctx.currentTime;
          // Bar görünmediği için doluluk seviyesi tırmanan ateş uğultusuyla kulaktan net takip edilir!
          const tensionPulse = isMaxed ? Math.sin(elapsed * 26.0) * 14.0 : 0.0;
          audio.chargeOsc1.frequency.setTargetAtTime(64 + chargeRatio * 116 + tensionPulse, t, 0.045);
          audio.chargeOsc2.frequency.setTargetAtTime(128 + chargeRatio * 232 + tensionPulse * 1.5, t, 0.045);
          audio.chargeHumFilter.frequency.setTargetAtTime(240 + chargeRatio * 920, t, 0.045);
          audio.chargeHumGain.gain.setTargetAtTime(0.045 + chargeRatio * 0.072, t, 0.05);
          audio.chargeBellowFilter.frequency.setTargetAtTime(220 + chargeRatio * 560, t, 0.045);
          audio.chargeBellowGain.gain.setTargetAtTime(0.032 + chargeRatio * 0.062, t, 0.05);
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

        for (let b = 0; b < 4; b++) spawnFlameBlob(tmpMouthPos, tmpAimDir);
        flameBreathLight.position.copy(tmpMouthPos).addScaledVector(tmpAimDir, 22);
        flameBreathLight.intensity = 34 + Math.sin(elapsed * 36) * 7;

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
        if (!state.isCharging && !state.isChargingMeteor && !state.isChargingRing) {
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
            spawnFireballExplosion(impactPos, fb.scale, hit.type, false, fb.oid);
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
      if (activelyBreathing && emitRemoteVfx) {
        remoteBreathVfxTimer += dt;
        if (remoteBreathVfxTimer >= 0.09) {
          remoteBreathVfxTimer = 0.0;
          emitRemoteVfx({
            elem: 'fire',
            kind: 'fire_breath',
            ox: Math.round(tmpMouthPos.x * 10) / 10,
            oy: Math.round(tmpMouthPos.y * 10) / 10,
            oz: Math.round(tmpMouthPos.z * 10) / 10,
            dx: Math.round(tmpAimDir.x * 1000) / 1000,
            dy: Math.round(tmpAimDir.y * 1000) / 1000,
            dz: Math.round(tmpAimDir.z * 1000) / 1000,
            p: 1.45,
            spd: 82
          });
        }
      } else {
        remoteBreathVfxTimer = 0.09;
      }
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
          fp.vel.multiplyScalar(Math.exp(-1.4 * dt));
          const sc = (fp.startScale + ageRatio * 5.2) * Math.sin((1.0 - ageRatio) * Math.PI * 0.5 + 0.12);
          flameDummy.position.copy(fp.pos);
          flameDummy.rotation.set(elapsed * 2.2 + i, elapsed * 1.8, 0);
          flameDummy.scale.setScalar(Math.max(0.01, sc));
          flameDummy.updateMatrix();
          flameInst.setMatrixAt(i, flameDummy.matrix);

          if (ageRatio < 0.28) flameColorTmp.setHex(0xfff3b0);
          else if (ageRatio < 0.62) flameColorTmp.setHex(0xff6b00);
          else flameColorTmp.setHex(0xc81e1e);
          flameInst.setColorAt(i, flameColorTmp);
        }
      }
      if (flameDirty) {
        flameInst.instanceMatrix.needsUpdate = true;
        if (flameInst.instanceColor) flameInst.instanceColor.needsUpdate = true;
      }

      // 5) Patlama Efektleri & Havuzlu Işık Sönümleme
      for (let i = 0; i < EXPLOSION_LIGHT_POOL; i++) {
        const el = explosionLights[i];
        if (el.life <= 0) continue;
        el.life = Math.max(0, el.life - dt * 2.2);
        el.light.intensity = el.life * el.peak;
      }

      for (let i = 0; i < EXPLOSION_POOL; i++) {
        const ex = explosionPool[i];
        if (!ex.active) continue;
        ex.life -= dt * 2.1;
        if (ex.life <= 0) {
          ex.active = false;
          ex.coreMesh.visible = false;
          ex.ringMesh.visible = false;
        } else {
          const g = 1.0 + (1.0 - ex.life) * 3.4;
          ex.coreMesh.scale.setScalar(2.0 * ex.scale * g);
          ex.coreMat.opacity = ex.life * 0.95;
          const rg = 2.4 * ex.scale * g * 1.25;
          ex.ringMesh.scale.set(rg, 1, rg);
          ex.ringMat.opacity = ex.life * 0.85;
        }
      }

      // 6) Meteor Yağmuru Balistiği + Düz Zeminde Lav Havuzu (FPS Düşüş/Uzaklık Korumalı)
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.age += dt;
        m.trailTimer += dt;
        let hitTriggered = false;
        const subSteps = 3;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          m.vel.y -= 30.0 * sDt;
          m.pos.addScaledVector(m.vel, sDt);
          const directTarget = queryEntityHitSphere ? queryEntityHitSphere(m.pos.x, m.pos.y, m.pos.z, 1.4) : null;
          const hit = directTarget
            ? { hit: true, y: m.pos.y, type: 'target' }
            : mapManager.checkAttackSurfaceHit(m.pos.x, m.pos.y, m.pos.z, 1.15);
          if (hit.hit) {
            const impactPos = new THREE.Vector3(m.pos.x, hit.y, m.pos.z);
            const dropHeight = m.launchY - hit.y;
            const distToPlayer = impactPos.distanceTo(dragonRoot.position);
            spawnFireballExplosion(impactPos, 1.1, hit.type, true, m.oid);
            if (distToPlayer < 220 && meteorAudioTimer <= 0) {
              playFireballExplosion(0.9);
              meteorAudioTimer = 0.09;
            }

            if (queryEntitiesInRadius && dealEntityDamage) {
              const hits = queryEntitiesInRadius(impactPos, fireCfg.meteorBlastRadius);
              hits.forEach(({ target, dist }) => {
                if (!target.entity || !target.entity.alive) return;
                const falloff = target === directTarget ? 1.0 : Math.max(0.5, 1.0 - dist / (fireCfg.meteorBlastRadius + target.radius));
                dealEntityDamage(target, {
                  amount: fireCfg.meteorDirectDamage * falloff,
                  element: 'fire',
                  tag: 'METEOR!'
                });
                if (target.entity.alive) {
                  target.entity.addBurnMeter(fireCfg.meteorDirectBurnFill * falloff);
                }
              });
            }

            // Yalnızca belirli düşüş/mesafe içindeyse ve düz bir yüzeye düştüyse 10 sn lav havuzu bırak!
            if (
              hit.type !== 'water' &&
              hit.type !== 'target' &&
              dropHeight <= fireCfg.lavaMaxDropHeight &&
              distToPlayer <= fireCfg.lavaMaxPlayerDist &&
              isFlatEnoughForLava(impactPos.x, impactPos.y, impactPos.z)
            ) {
              spawnLavaPool(impactPos, fireCfg.lavaPoolRadius);
            }
            hitTriggered = true;
            break;
          }
        }
        if (hitTriggered || m.age > 14.0) {
          scene.remove(m.group);
          meteors.splice(i, 1);
          continue;
        }
        m.group.position.copy(m.pos);
        if (m.trailTimer > 0.04) {
          m.trailTimer = 0;
          spawnSurfaceParticles(m.pos, 1, 0xff5a00, 0.45);
        }
      }

      // 7) Aktif Lav Havuzları (10 sn ömür + azaltılmış yanma hasarı & Yanma Barı)
      fireSharedTime.value = elapsed;
      lavaTickTimer += dt;
      const doLavaDamage = lavaTickTimer >= 0.4;
      const lavaStep = doLavaDamage ? lavaTickTimer : 0;
      if (doLavaDamage) lavaTickTimer = 0;

      for (let i = 0; i < MAX_LAVA_POOLS; i++) {
        const pool = lavaPools[i];
        if (!pool.active) continue;
        pool.age += dt;
        if (pool.age >= pool.maxLife) {
          pool.active = false;
          pool.grp.visible = false;
          continue;
        }
        const fade = THREE.MathUtils.clamp((pool.maxLife - pool.age) / 1.8, 0, 1);
        pool.baseUniforms.uOpacity.value = 0.94 * fade;

        pool.emberTimer += dt;
        if (pool.emberTimer > 0.28) {
          pool.emberTimer = 0;
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * pool.radius * 0.8;
          spawnSurfaceParticles(
            new THREE.Vector3(pool.pos.x + Math.cos(a) * r, pool.pos.y + 0.2, pool.pos.z + Math.sin(a) * r),
            1,
            0xff8c1a,
            0.38,
            -6.0
          );
        }

        if (doLavaDamage && queryEntitiesInRadius && dealEntityDamage) {
          const hits = queryEntitiesInRadius(pool.pos, pool.radius);
          for (let h = 0; h < hits.length; h++) {
            const t = hits[h].target;
            if (!t.entity || !t.entity.alive) continue;
            if (Math.abs(t.pos.y - pool.pos.y) > t.radius + 5.0) continue;
            dealEntityDamage(t, {
              amount: fireCfg.lavaPoolDps * lavaStep,
              element: 'fire',
              isDot: true,
              tag: 'LAV'
            });
            if (t.entity.alive) {
              t.entity.addBurnMeter(fireCfg.lavaPoolBurnFillPerSec * lavaStep);
            }
          }
        }
      }

      // 8) Aktif Ateş Çemberi (8 sn · düşmana hasar+yanma · Alev Ejderhasına +35 HP/sn iyileşme!)
      if (activeFireRing.active) {
        activeFireRing.age += dt;
        if (activeFireRing.age >= activeFireRing.maxLife) {
          activeFireRing.active = false;
          fireRingGroup.visible = false;
          ringLight.intensity = 0;
        } else {
          const tNorm = activeFireRing.age / activeFireRing.maxLife;
          const openScale = Math.min(1.0, activeFireRing.age / 0.28);
          const curR = activeFireRing.radius * (1.0 - Math.pow(1.0 - openScale, 3));
          const fade = THREE.MathUtils.clamp((activeFireRing.maxLife - activeFireRing.age) / 1.2, 0, 1);
          fireRingGroup.scale.set(curR, 1.0 + Math.sin(elapsed * 8.0) * 0.12, curR);
          ringWallMat.opacity = 0.56 * fade;
          ringEdgeMat.opacity = 0.82 * fade;
          ringFloorMat.opacity = 0.18 * fade;
          ringLight.intensity = 45 * fade;

          activeFireRing.emberTimer += dt;
          if (activeFireRing.emberTimer > 0.08) {
            activeFireRing.emberTimer = 0;
            const ang = Math.random() * Math.PI * 2;
            spawnSurfaceParticles(
              new THREE.Vector3(
                activeFireRing.pos.x + Math.cos(ang) * curR,
                activeFireRing.pos.y + 0.5,
                activeFireRing.pos.z + Math.sin(ang) * curR
              ),
              1,
              0xffb703,
              0.55,
              -10.0
            );
          }

          ringTickTimer += dt;
          if (ringTickTimer >= 0.35) {
            const step = ringTickTimer;
            ringTickTimer = 0;
            // Düşmanlara çember içi hasar + Yanma Barı
            if (queryEntitiesInRadius && dealEntityDamage) {
              const hits = queryEntitiesInRadius(activeFireRing.pos, activeFireRing.radius);
              hits.forEach(({ target }) => {
                if (!target.entity || !target.entity.alive) return;
                if (Math.abs(target.pos.y - activeFireRing.pos.y) > target.radius + 14.0) return;
                dealEntityDamage(target, {
                  amount: fireCfg.fireRingEnemyDps * step,
                  element: 'fire',
                  isDot: true
                });
                if (target.entity.alive) {
                  target.entity.addBurnMeter(fireCfg.fireRingEnemyBurnPerSec * step);
                }
              });
            }
            // Alev Ejderhası çemberin içindeyse canını (HP) yeniler!
            if (playerEntity && playerEntity.alive) {
              const dx = dragonRoot.position.x - activeFireRing.pos.x;
              const dz = dragonRoot.position.z - activeFireRing.pos.z;
              const dy = Math.abs(dragonRoot.position.y - activeFireRing.pos.y);
              if (dx * dx + dz * dz <= activeFireRing.radius * activeFireRing.radius && dy <= 16.0) {
                playerEntity.heal(fireCfg.fireRingSelfHealPerSec * step);
              }
            }
          }
        }
      }

      // 6) Uçan Alev Okları (İlk 50m yerçekimsiz düz -> 50m sonrası balistik düşüş -> Çarpana direkt YANMA!)
      const flatRange = fireCfg.fireArrowFlatRange || 50.0;
      const arrowGrav = fireCfg.fireArrowGravity || 24.0;
      for (let i = fireArrows.length - 1; i >= 0; i--) {
        const fa = fireArrows[i];
        fa.age += dt;
        fa.trailTimer += dt;

        // 50 m geçildikten sonra yerçekimi devreye girer!
        if (fa.traveled >= flatRange) {
          fa.vel.y -= arrowGrav * dt;
        }

        let arrowHit = false;
        const subSteps = 5;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const prevX = fa.pos.x, prevY = fa.pos.y, prevZ = fa.pos.z;
          fa.pos.addScaledVector(fa.vel, sDt);
          fa.traveled += Math.hypot(fa.pos.x - prevX, fa.pos.y - prevY, fa.pos.z - prevZ);

          const directTarget = queryEntityHitSphere
            ? queryEntityHitSphere(fa.pos.x, fa.pos.y, fa.pos.z, 1.4 + fa.ratio * 1.2)
            : null;
          if (directTarget) {
            const dmg = THREE.MathUtils.lerp(
              fireCfg.fireArrowMinDamage || 95,
              fireCfg.fireArrowMaxDamage || 260,
              fa.ratio
            );
            if (dealEntityDamage && directTarget.entity && directTarget.entity.alive) {
              dealEntityDamage(directTarget, {
                amount: dmg,
                element: 'fire',
                tag: 'ALEV OKU!'
              });
              // Çarptığı kişiye DİREKT Yanma efekti uygular!
              if (directTarget.entity.alive) {
                directTarget.entity.addBurnMeter(100);
              }
            }
            spawnFugaAirBurst(fa.pos, fa.ratio, fa.oid);
            playFireballExplosion(1.35 + fa.ratio * 0.85);
            arrowHit = true;
            break;
          }

          const hit = mapManager.checkAttackSurfaceHit(fa.pos.x, fa.pos.y, fa.pos.z, 0.9);
          if (hit.hit) {
            const impPos = new THREE.Vector3(fa.pos.x, hit.y, fa.pos.z);
            spawnFugaPillarExplosion(impPos, fa.ratio, hit.type, fa.oid);
            playFireballExplosion(1.45 + fa.ratio * 0.95);
            if (queryEntitiesInRadius && dealEntityDamage) {
              const blastR = (fireCfg.fireArrowBlastRadius || 13.0) * (0.75 + fa.ratio * 0.45);
              const blastDmg = THREE.MathUtils.lerp(65, 165, fa.ratio);
              const hits = queryEntitiesInRadius(impPos, blastR);
              hits.forEach(({ target }) => {
                if (!target.entity || !target.entity.alive) return;
                dealEntityDamage(target, { amount: blastDmg, element: 'fire', tag: 'ALEV OKU PATLAMASI' });
                if (target.entity.alive) target.entity.addBurnMeter(100);
              });
            }
            arrowHit = true;
            break;
          }
        }

        if (arrowHit || fa.age > 6.5) {
          scene.remove(fa.meshObj.grp);
          fa.meshObj.flameMat.dispose();
          if (fa.meshObj.tipGlowMat) fa.meshObj.tipGlowMat.dispose();
          fireArrows.splice(i, 1);
          continue;
        }

        fa.meshObj.uniforms.uTime.value = elapsed;
        fa.meshObj.grp.position.copy(fa.pos);
        fa.meshObj.grp.lookAt(fa.pos.x + fa.vel.x, fa.pos.y + fa.vel.y, fa.pos.z + fa.vel.z);
        // 3) Ok havada giderken arkasında bol, kesintisiz sarı -> turuncu -> kırmızı alev-yanma izi bırakır!
        const sc = 0.85 + fa.ratio * 1.1;
        const backDir = fa.vel.clone().normalize().multiplyScalar(-1);
        for (let k = 0; k < 3; k++) {
          const backOff = 0.9 + k * 1.45;
          const jitter = 0.42 + fa.ratio * 0.35;
          spawnArrowFlameTrail(
            new THREE.Vector3(
              fa.pos.x + backDir.x * backOff + (Math.random() - 0.5) * jitter,
              fa.pos.y + backDir.y * backOff + (Math.random() - 0.5) * jitter,
              fa.pos.z + backDir.z * backOff + (Math.random() - 0.5) * jitter
            ),
            new THREE.Vector3(
              backDir.x * (6.0 + Math.random() * 6.0) + (Math.random() - 0.5) * 5.0,
              2.6 + Math.random() * 4.2,
              backDir.z * (6.0 + Math.random() * 6.0) + (Math.random() - 0.5) * 5.0
            ),
            sc * (0.75 + Math.random() * 0.35),
            sc * (2.3 + Math.random() * 0.9),
            0.48 + fa.ratio * 0.28
          );
        }
        if (fa.trailTimer > 0.025) {
          fa.trailTimer = 0;
          spawnSurfaceParticles(fa.pos, 3, fa.ratio > 0.5 ? 0xfbbf24 : 0xf97316, 0.9 + fa.ratio * 0.7, 10.0);
        }
      }

      // 7) Alev Oku Patlamaları Güncellemesi (Yerde: İçe Çekim + GLSL Sütun | Havada: 3D Kaynayan Alev Topu + Duman + 360° Kıvılcım)
      for (let i = fugaExplosions.length - 1; i >= 0; i--) {
        const fx = fugaExplosions[i];
        fx.age += dt;

        if (fx.kind === 'airburst') {
          const u = THREE.MathUtils.clamp(fx.age / fx.maxAge, 0, 1);
          const expandT = 1.0 - Math.pow(1.0 - THREE.MathUtils.clamp(u / 0.25, 0, 1), 3.0);
          const coreR = (2.4 + expandT * 9.5 + u * 2.5) * fx.power;
          const smokeR = coreR * (1.22 + u * 0.28);
          const ballAlpha = u < 0.55 ? 0.96 : (1.0 - THREE.MathUtils.smoothstep(u, 0.55, 1.0)) * 0.96;

          fx.fireBall.scale.setScalar(coreR);
          fx.fireBall.rotation.y += dt * 1.4;
          fx.fireBall.rotation.x += dt * 0.9;
          fx.smokeShell.scale.setScalar(smokeR);
          fx.smokeShell.rotation.y -= dt * 0.8;

          fx.fireBallMat.uniforms.uTime.value = elapsed;
          fx.fireBallMat.uniforms.uProgress.value = u;
          fx.fireBallMat.uniforms.uOpacity.value = ballAlpha;

          fx.smokeShellMat.uniforms.uTime.value = elapsed * 0.85;
          fx.smokeShellMat.uniforms.uProgress.value = u;
          fx.smokeShellMat.uniforms.uOpacity.value = ballAlpha * 0.88;

          const r1 = 1.5 + Math.pow(u, 0.52) * 20.0 * fx.power;
          fx.ring1.scale.setScalar(r1);
          fx.ring1Mat.opacity = Math.max(0, (1.0 - u * 1.7) * 0.82);

          const r2 = 1.2 + Math.pow(u, 0.6) * 16.0 * fx.power;
          fx.ring2.scale.setScalar(r2);
          fx.ring2Mat.opacity = Math.max(0, (1.0 - u * 1.55) * 0.72);

          const shardFade = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(u, 0.28, 0.92));
          for (let s = 0; s < fx.shards.length; s++) {
            const sh = fx.shards[s];
            sh.vel.multiplyScalar(Math.exp(-2.2 * dt));
            sh.mesh.position.addScaledVector(sh.vel, dt);
            sh.mesh.lookAt(
              fx.grp.position.x + sh.mesh.position.x + sh.vel.x,
              fx.grp.position.y + sh.mesh.position.y + sh.vel.y,
              fx.grp.position.z + sh.mesh.position.z + sh.vel.z
            );
            const sc = sh.baseScale * Math.max(0.01, shardFade);
            sh.mesh.scale.set(sc, sc, sc * 2.2);
          }
          for (let sm = 0; sm < fx.shardMats.length; sm++) {
            fx.shardMats[sm].opacity = shardFade * 0.95;
          }

          if (u >= 1.0) {
            scene.remove(fx.grp);
            for (let m = 0; m < fx.mats.length; m++) fx.mats[m].dispose();
            fugaExplosions.splice(i, 1);
          }
          continue;
        }

        if (fx.age < fx.implodeDur) {
          // AŞAMA 1: İçe doğru vakum çekimi (kısa gerilim anı!)
          const ip = THREE.MathUtils.clamp(fx.age / fx.implodeDur, 0, 1);
          const shrink = 1.0 - ip * 0.88;
          fx.implodeRing.scale.setScalar(11.0 * fx.power * shrink);
          fx.implodeRingMat.opacity = 0.85 * (0.4 + ip * 0.6);
          fx.implodeCore.scale.setScalar(5.5 * fx.power * shrink);
          fx.implodeCore.rotation.y += dt * 12.0;
          continue;
        }

        // AŞAMA 2: Patlama anı tetiği (tek seferlik kor + buhar + şok başlangıcı)
        if (!fx.burstTriggered) {
          fx.burstTriggered = true;
          fx.implodeRing.visible = false;
          fx.implodeCore.visible = false;
          fx.pillarOuter.visible = true;
          fx.pillarInner.visible = true;
          fx.baseDome.visible = true;
          fx.shockRing1.visible = true;
          fx.shockRing2.visible = true;
          for (let s = 0; s < fx.shards.length; s++) {
            const sh = fx.shards[s];
            sh.mesh.visible = true;
            sh.mesh.position.set(
              Math.cos(sh.ang) * 1.5 * fx.power,
              sh.isGroundLine ? 1.0 : (3.0 + Math.random() * 8.0) * fx.power,
              Math.sin(sh.ang) * 1.5 * fx.power
            );
          }
          spawnSurfaceParticles(fx.origin, 34, 0xf97316, 2.1 * fx.power, 20.0);
          spawnSurfaceParticles(fx.origin, 20, 0xfbbf24, 1.6 * fx.power, 14.0);
          if (fx.surfaceType === 'water') {
            spawnWaterSteam(fx.origin, 2.6 * fx.power, 16, 0xe2e8f0, true);
          }
          if (emitWorldImpact) {
            emitWorldImpact({ pos: fx.origin, element: 'fire', radius: 20.0 * fx.power, oid: fx.oid });
          }
        }

        const burstAge = fx.age - fx.implodeDur;
        const burstDur = fx.maxAge - fx.implodeDur;
        const u = THREE.MathUtils.clamp(burstAge / burstDur, 0, 1);

        // Hızla göğe fırlayan ince, uzun (%30 daha yüksek, yarı kalınlıkta) GLSL burgu alev sütunu
        const riseT = 1.0 - Math.pow(1.0 - THREE.MathUtils.clamp(u / 0.22, 0, 1), 3.2);
        const curH = Math.max(1.0, fx.maxHeight * riseT);
        const pillarW = (1.9 + riseT * 1.1) * fx.power * (1.0 - THREE.MathUtils.smoothstep(u, 0.55, 1.0) * 0.45);
        const pillarAlpha = u < 0.6 ? 0.96 : (1.0 - THREE.MathUtils.smoothstep(u, 0.6, 1.0)) * 0.96;

        fx.pillarOuter.scale.set(pillarW, curH, pillarW);
        fx.pillarOuter.rotation.y += dt * 1.6;
        fx.pillarInner.scale.set(pillarW * 0.6, curH * 0.94, pillarW * 0.6);
        fx.pillarInner.rotation.y -= dt * 2.8;

        // Kaynayan taban alev kubbesi (daha toplu etki alanı)
        const domeW = (5.6 + riseT * 5.2 + u * 2.8) * fx.power;
        const domeH = (3.8 + riseT * 3.4) * fx.power * (1.0 - u * 0.3);
        fx.baseDome.scale.set(domeW, domeH, domeW);
        fx.baseDome.rotation.y -= dt * 1.1;

        fx.pillarOuterMat.uniforms.uTime.value = elapsed;
        fx.pillarOuterMat.uniforms.uProgress.value = u;
        fx.pillarOuterMat.uniforms.uOpacity.value = pillarAlpha;

        fx.pillarInnerMat.uniforms.uTime.value = elapsed * 1.35;
        fx.pillarInnerMat.uniforms.uProgress.value = u;
        fx.pillarInnerMat.uniforms.uOpacity.value = pillarAlpha * 0.92;

        fx.baseDomeMat.uniforms.uTime.value = elapsed * 1.15;
        fx.baseDomeMat.uniforms.uProgress.value = u;
        fx.baseDomeMat.uniforms.uOpacity.value = pillarAlpha;

        // Çift katmanlı keskin şok halkaları (daha dengeli etki çapı)
        const r1 = 1.2 + Math.pow(u, 0.58) * 23.0 * fx.power;
        fx.shockRing1.scale.set(r1, r1, 1.1 + u * 1.6);
        fx.ring1Mat.opacity = Math.max(0, (1.0 - u * 1.45) * 0.88);

        const u2 = THREE.MathUtils.clamp((u - 0.08) / 0.92, 0, 1);
        const r2 = 1.0 + Math.pow(u2, 0.62) * 17.5 * fx.power;
        fx.shockRing2.scale.set(r2, r2, 1.4 + u2 * 2.4);
        fx.ring2Mat.opacity = u < 0.08 ? 0 : Math.max(0, (1.0 - u2 * 1.35) * 0.82);

        // 28 Keskin anime alev çizgisi
        const shardFade = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(u, 0.35, 0.95));
        for (let s = 0; s < fx.shards.length; s++) {
          const sh = fx.shards[s];
          sh.vel.y -= (sh.isGroundLine ? 12.0 : 28.0) * dt;
          sh.mesh.position.addScaledVector(sh.vel, dt);
          sh.mesh.lookAt(
            fx.grp.position.x + sh.mesh.position.x + sh.vel.x,
            fx.grp.position.y + sh.mesh.position.y + sh.vel.y,
            fx.grp.position.z + sh.mesh.position.z + sh.vel.z
          );
          const scShard = sh.baseScale * Math.max(0.01, shardFade);
          sh.mesh.scale.set(scShard, scShard, scShard * (sh.isGroundLine ? 2.4 : 1.9));
        }
        for (let sm = 0; sm < fx.shardMats.length; sm++) {
          fx.shardMats[sm].opacity = shardFade * 0.94;
        }

        if (u >= 1.0) {
          scene.remove(fx.grp);
          for (let m = 0; m < fx.mats.length; m++) fx.mats[m].dispose();
          fugaExplosions.splice(i, 1);
        }
      }

      // Alev Oku Yanma İzi & %50+ Aura Alevleri Güncellemesi (Sarı -> Turuncu -> Kırmızı geçişli, 0-GC!)
      let arrowTrailDirty = false;
      for (let i = 0; i < ARROW_TRAIL_POOL; i++) {
        const p = arrowTrailPool[i];
        if (!p.active) continue;
        arrowTrailDirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          arrowTrailDummy.scale.set(0, 0, 0);
          arrowTrailDummy.updateMatrix();
          arrowTrailInst.setMatrixAt(i, arrowTrailDummy.matrix);
        } else {
          p.pos.addScaledVector(p.vel, dt);
          p.vel.multiplyScalar(Math.exp(-2.0 * dt));
          const prog = 1.0 - p.life / p.maxLife;
          const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, prog) * (1.0 - Math.pow(prog, 2.2));
          arrowTrailDummy.position.copy(p.pos);
          arrowTrailDummy.rotation.set(elapsed * 4 + i, elapsed * 3, i);
          arrowTrailDummy.scale.setScalar(Math.max(0.01, sc));
          arrowTrailDummy.updateMatrix();
          arrowTrailInst.setMatrixAt(i, arrowTrailDummy.matrix);
          // Sarı (yeni) -> Turuncu (orta) -> Koyu Kırmızı (sönerken)
          if (prog < 0.38) {
            arrowTrailCol.setHex(0xfbbf24).lerp(arrowTrailColMid, prog / 0.38);
          } else {
            arrowTrailCol.setHex(0xf97316).lerp(arrowTrailColEnd, (prog - 0.38) / 0.62);
          }
          arrowTrailInst.setColorAt(i, arrowTrailCol);
        }
      }
      if (arrowTrailDirty) {
        arrowTrailInst.instanceMatrix.needsUpdate = true;
        if (arrowTrailInst.instanceColor) arrowTrailInst.instanceColor.needsUpdate = true;
      }

      return {
        showChargeBar,
        isMaxed,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        slot1CooldownRatio: state.fireballCooldown / 1.5,
        slot3CooldownRatio: state.meteorCooldown / Math.max(0.1, fireCfg.meteorCooldown),
        slot4CooldownRatio: state.ringCooldown / Math.max(0.1, fireCfg.fireArrowCooldown || 10.0)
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