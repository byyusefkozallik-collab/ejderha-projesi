import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { envState } from '../core/environment.js';
import {
  audio,
  playVenomChainPop,
  playVenomSmokeBurst,
  playVenomCocoonLaunch,
  playVenomAcidLaunch,
  playVenomAcidPop
} from '../core/audio.js';

const DRAGON_REF_RADIUS = 11.0; // Ejderha yarıçapı referansı (Yerde 1x = 11m, Havada 2x = 22m)
const MAX_GAS_NODES = 72;

export const venomDragonDef = {
  id: 'venom',
  name: 'Zehir Ejderhası',
  subtitle: 'Alev ve Duman · Duman Formu · Koza · Asit',
  theme: {
    scalePalette: {
      bg: '#101411',
      scaleCenter: '#273329',
      scaleMid: '#151c16',
      scaleEdge: '#22c55e',
      roughBg: '#7a807a',
      roughScale: '#343a34'
    },
    silhouetteScale: { x: 0.92, y: 0.94, z: 1.08 }, // Daha sürüngen, keskin hatlı siluet
    metalness: 0.28,
    roughness: 0.44,
    metalColor: 0x223828,
    hornColor: 0x0f1712,
    eyeColor: 0x4ade80,
    gapBaseColor: 0x0b1f12,
    hasChestCore: false,
    hasWingCrystals: false,
    wingBase: 0x131d16,
    wingSubsurface: 0x22c55e,
    wingGlowBoost: 0.18,
    wingVeinIntensity: 0.95, // Fosforlu zümrüt yeşili kanat damarları
    wingOpacity: 0.9,
    glowColorLow: 0x15803d,
    glowColorHigh: 0x4ade80,
    nightGlowIntensity: 0.34, // Gün batımı ve gece modunda yüksek kontrast
    trailColor: 0x4ade80,
    mouthCoreColor: 0xd9f99d,
    mouthAuraColor: 0x22c55e,
    mouthLightColor: 0x4ade80,
    previewKeyColor: 0xd8f5e0,
    previewRimColor: 0x22c55e,
    previewGapEmissive: 0x22c55e,
    previewGapIntensity: 1.1,
    hudAccent: '#4ade80',
    hudGlow: 'rgba(34, 197, 94, 0.42)',
    hudBarGradient: 'linear-gradient(90deg, #15803d, #22c55e, #86efac)',
    slot1: {
      icon: '☣️',
      name: 'Alev ve Duman',
      title: 'Sol Tık / F: Yeşil Alev püskürtür · Sağ Tık: Beklemeden aynı menzile Zehirli Gaz püskürtür (yakınlaştırma kapalı).'
    },
    slot2: {
      icon: '💨',
      name: 'Duman Formu',
      title: 'Basılı tut: Duman örtüsü +%15 hız. %100 olunca 1.5-6.0 sn arası patlar (Hava 2x / Yer 1x).'
    },
    slot3: {
      icon: '🟢',
      name: 'Toksik Kozalar',
      title: '1.5 sn şarj: Parlak neon yeşil yapışkan koza fırlatır (maks 6; 7. atılınca 1. patlar · domino!).'
    },
    slot4: {
      icon: '🧪',
      name: 'Bulaşıcı Sıvı',
      title: '2 sn şarj: Yakın geçişte (~1.5x) veya direkt çarpmada (~3x) %15 yavaşlatan & Dumanlı bırakan asit topu.'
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
      queryEntityHitSphere,
      queryEntityHitRay,
      queryEntitiesInRadius,
      dealEntityDamage,
      playerEntity,
      emitRemoteVfx
    } = ctx;
    let venomFlameDamageTimer = 0.0;
    let venomCloudTickTimer = 0.0;
    let venomCoatTouchTimer = 0.0;
    let remoteVenomFlameTimer = 0.0;
    let remoteVenomGasTimer = 0.0;
    let cocoonSeq = 0;
    let acidOrbSeq = 0;
    const { dragonRoot, extraGroup, mouthChargeCore, mouthLight, flight, visualState } = dragonSys;

    const state = {
      // Slot 1: Alev ve Duman (Sol Tık/F: Yeşil Alev | Sağ Tık: Beklemesiz Direkt Gaz Püskürtme)
      isSprayingGas: false,
      isBreathingFlame: false,
      gasSpawnTimer: 0.0,
      popAudioTimer: 0.0,

      // Slot 2: Duman Formu ('IDLE' | 'CHARGING' | 'ARMED')
      s3Phase: 'IDLE',
      smokeCharge: 0.0,       // 0..1 (%0 - %100)
      maxSmokeChargeTime: 4.4, // 2 kat yavaş dolum
      armTimer: 0.0,          // 0..6.0 sn
      releaseQueued: false,
      s3Cooldown: 0.0,
      smokeTrailTimer: 0.0,

      // Slot 3: Toksik Kozalar (1.5 sn şarj, haritada maks 6 aktif -> 7. atılınca 1. patlar!)
      isChargingCocoon: false,
      cocoonChargeTime: 0.0,

      // Slot 4: Bulaşıcı Sıvı (2.0 sn şarj, yakın geçiş ~1.5x / direkt ~3x)
      isChargingAcid: false,
      acidChargeTime: 0.0,
      acidCooldown: 0.0
    };

    // --- EJDERHA GÖVDESİNİ SARAN KOYU YEŞİL DUMAN ÖRTÜSÜ ---
    const smokeShroudGroup = new THREE.Group();
    smokeShroudGroup.visible = false;
    extraGroup.add(smokeShroudGroup);

    const shroudPuffs = [];
    const shroudGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const shroudPositions = [
      [0, 0.2, 1.2, 2.2],
      [0, 0.1, -0.8, 2.4],
      [0, 0.0, -2.6, 1.9],
      [-2.1, 0.4, 0.4, 1.8],
      [2.1, 0.4, 0.4, 1.8],
      [0, 0.5, 3.1, 1.5]
    ];
    shroudPositions.forEach(([x, y, z, sc], idx) => {
      const mat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0x0b2917 : 0x144526,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(shroudGeo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(sc);
      smokeShroudGroup.add(mesh);
      shroudPuffs.push({ mesh, mat, basePos: new THREE.Vector3(x, y, z), baseScale: sc, seed: idx * 1.7 });
    });

    // --- ZEHİRLİ GAZ DÜĞÜMLERİ (gasNodes[]), TOKSİK KOZALAR (cocoons[]) & BULAŞICI SIVI (acidOrbs[]) ---
    const venomSharedTime = { value: 0.0 };
    const gasNodes = [];
    const cocoons = [];
    const acidOrbs = [];
    const gasGeo = new THREE.IcosahedronGeometry(1.0, 2);
    const cocoonGeo = new THREE.IcosahedronGeometry(1.15, 2);
    const acidCoreGeo = new THREE.SphereGeometry(1.0, 16, 14);
    const acidAuraRingGeo = new THREE.TorusGeometry(1.0, 0.05, 6, 24);
    acidAuraRingGeo.rotateX(Math.PI / 2);

    // Zehirli Gaz Bulutu için hacimli Fresnel + dalgalanan miasma GLSL shader'ı
    function createToxicGasMaterial(baseColorHex, opacity, seed) {
      const uniforms = {
        uTime: venomSharedTime,
        uColor: { value: new THREE.Color(baseColorHex) },
        uOpacity: { value: opacity },
        uSeed: { value: seed }
      };
      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uSeed;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vec3 p = position;
            float puff = sin(p.x * 3.5 + uTime * 2.2 + uSeed) * cos(p.y * 3.2 - uTime * 1.9 + p.z * 2.8) * 0.14;
            p += normal * puff;
            vObjPos = p;
            vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
            vNormalV = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uSeed;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
            float swirl = 0.5 + 0.5 * sin(vObjPos.x * 4.2 + uTime * 2.6 + cos(vObjPos.y * 3.8 - uTime * 2.1 + uSeed));
            vec3 darkCore = uColor * 0.42;
            vec3 toxicRim = mix(uColor, vec3(0.55, 0.96, 0.25), 0.38);
            vec3 col = mix(darkCore, toxicRim, smoothstep(0.18, 0.85, swirl * 0.65 + (1.0 - ndv) * 0.5));
            // Yumuşak bulut kenarları (keskin poligon küre hissi yok!)
            float softBall = pow(ndv, 0.72) * (0.72 + 0.28 * swirl);
            gl_FragColor = vec4(col, softBall * uOpacity);
          }
        `
      });
      mat.color = uniforms.uColor.value;
      return { mat, uniforms };
    }

    // Yetenek 4 özgün yukarı tüten asit buharı havuzu (%35 daha kalın, 2 kat uzun iz!)
    const ACID_VAPOR_POOL = 150;
    const acidVaporInst = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.61, 0.19, 5, 10),
      new THREE.MeshBasicMaterial({
        color: 0xb7e486,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      ACID_VAPOR_POOL
    );
    acidVaporInst.frustumCulled = false;
    scene.add(acidVaporInst);

    const acidVapors = [];
    const acidVaporDummy = new THREE.Object3D();
    for (let i = 0; i < ACID_VAPOR_POOL; i++) {
      acidVaporDummy.scale.set(0, 0, 0);
      acidVaporDummy.updateMatrix();
      acidVaporInst.setMatrixAt(i, acidVaporDummy.matrix);
      acidVapors.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.85,
        baseScale: 1.0,
        rotSpeed: 1.5
      });
    }
    let acidVaporWriteIdx = 0;

    function spawnAcidVaporWisp(origin, count = 1, spread = 1.6, upSpeed = 3.6) {
      for (let i = 0; i < count; i++) {
        const idx = acidVaporWriteIdx;
        acidVaporWriteIdx = (acidVaporWriteIdx + 1) % ACID_VAPOR_POOL;
        const v = acidVapors[idx];
        v.active = true;
        v.maxLife = 1.3 + Math.random() * 0.9; // 2 kat daha uzun asit buharı izi!
        v.life = v.maxLife;
        v.pos.set(
          origin.x + (Math.random() - 0.5) * spread,
          origin.y + (Math.random() - 0.5) * spread,
          origin.z + (Math.random() - 0.5) * spread
        );
        v.vel.set(
          (Math.random() - 0.5) * 3.2,
          upSpeed + Math.random() * 2.4,
          (Math.random() - 0.5) * 3.2
        );
        v.baseScale = (0.75 + Math.random() * 0.75) * 1.35; // %35 daha kalın/dolgun iz!
        v.rotSpeed = (Math.random() - 0.5) * 4.5;
      }
    }

    function spawnGasNode(origin, dir) {
      if (gasNodes.length >= MAX_GAS_NODES) {
        const oldest = gasNodes.shift();
        scene.remove(oldest.mesh);
        oldest.mat.dispose();
      }

      const isRainy = envState.rainIntensity > 0;
      const seed = Math.random() * 20;
      const gasMatObj = createToxicGasMaterial(
        isRainy ? 0x15803d : 0x22c55e,
        isRainy ? 0.66 : 0.54,
        seed
      );
      const mat = gasMatObj.mat;
      const mesh = new THREE.Mesh(gasGeo, mat);
      const spawnPos = origin.clone().addScaledVector(dir, 3.2);
      spawnPos.x += (Math.random() - 0.5) * 1.6;
      spawnPos.y += (Math.random() - 0.5) * 1.2;
      spawnPos.z += (Math.random() - 0.5) * 1.6;
      mesh.position.copy(spawnPos);

      const radius = 2.6 + Math.random() * 1.1;
      mesh.scale.setScalar(0.4);
      scene.add(mesh);

      const spread = 4.5;
      const jetVel = new THREE.Vector3(
        dir.x * 78.0 + (Math.random() - 0.5) * spread,
        dir.y * 78.0 + (Math.random() - 0.5) * spread,
        dir.z * 78.0 + (Math.random() - 0.5) * spread
      );

      gasNodes.push({
        mesh,
        mat,
        matUniforms: gasMatObj.uniforms,
        pos: spawnPos,
        vel: jetVel,
        y0: spawnPos.y,
        radius,
        age: 0,
        maxLife: 14.0,
        baseOpacity: isRainy ? 0.66 : 0.54,
        ignited: false,
        igniteTimer: 0,
        seed
      });
    }

    // --- YEŞİL ALEV KONİSİ HAVUZU ---
    const VFLAME_POOL = 68;
    const vFlameInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.62, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      VFLAME_POOL
    );
    vFlameInst.frustumCulled = false;
    scene.add(vFlameInst);

    const vFlameParticles = [];
    const vFlameDummy = new THREE.Object3D();
    const vFlameColTmp = new THREE.Color();
    for (let i = 0; i < VFLAME_POOL; i++) {
      vFlameDummy.scale.set(0, 0, 0);
      vFlameDummy.updateMatrix();
      vFlameInst.setMatrixAt(i, vFlameDummy.matrix);
      vFlameInst.setColorAt(i, vFlameColTmp.setHex(0x4ade80));
      vFlameParticles.push({
        active: false,
        life: 0,
        maxLife: 0.58,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        startScale: 0.52
      });
    }
    let vFlameWriteIdx = 0;
    const venomFlameLight = new THREE.PointLight(0x22c55e, 0, 75, 1.4);
    scene.add(venomFlameLight);

    function spawnGreenFlameBlob(origin, dir) {
      const idx = vFlameWriteIdx;
      vFlameWriteIdx = (vFlameWriteIdx + 1) % VFLAME_POOL;
      const fp = vFlameParticles[idx];
      fp.active = true;
      // Alev Ejderhası 2. yeteneğinin %80 menzili (96 * 0.80 = 76.8 m/sn) ve azaltılmış dar saçılma (4.2)
      fp.maxLife = 0.62;
      fp.life = fp.maxLife;
      fp.pos.copy(origin);
      const spread = 4.2;
      fp.vel.set(
        dir.x * 76.8 + (Math.random() - 0.5) * spread,
        dir.y * 76.8 + (Math.random() - 0.5) * spread,
        dir.z * 76.8 + (Math.random() - 0.5) * spread
      );
      fp.startScale = 0.44 + Math.random() * 0.24;
    }

    // --- SABİT IŞIK HAVUZU (3 Adet PointLight — Shader yeniden derlemesi SIFIR) ---
    const LIGHT_POOL_SIZE = 3;
    const burstLights = [];
    for (let i = 0; i < LIGHT_POOL_SIZE; i++) {
      const l = new THREE.PointLight(0x4ade80, 0, 52, 1.5);
      scene.add(l);
      burstLights.push({ light: l, life: 0, maxIntensity: 0, decaySpeed: 2.2 });
    }
    let burstLightWriteIdx = 0;

    function triggerPooledBurstLight(origin, radius, isNova) {
      const slot = burstLights[burstLightWriteIdx];
      burstLightWriteIdx = (burstLightWriteIdx + 1) % LIGHT_POOL_SIZE;
      slot.light.position.set(origin.x, origin.y + 2.5, origin.z);
      slot.light.distance = Math.min(95, radius * 3.0);
      slot.maxIntensity = isNova ? 52 : 30;
      slot.light.intensity = slot.maxIntensity;
      slot.life = 1.0;
      slot.decaySpeed = isNova ? 1.5 : 2.4;
    }

    // --- INSTANCED PATLAMA ÇEKİRDEĞİ VE ŞOK HALKASI HAVUZU ---
    const BURST_POOL = 48;
    const burstDummy = new THREE.Object3D();
    const burstColTmp = new THREE.Color();

    const burstCoreInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1.0, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      BURST_POOL
    );
    burstCoreInst.frustumCulled = false;
    scene.add(burstCoreInst);

    const burstRingGeo = new THREE.RingGeometry(0.65, 1.0, 24);
    burstRingGeo.rotateX(-Math.PI / 2);
    const burstRingInst = new THREE.InstancedMesh(
      burstRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      BURST_POOL
    );
    burstRingInst.frustumCulled = false;
    scene.add(burstRingInst);

    const burstSlots = [];
    for (let i = 0; i < BURST_POOL; i++) {
      burstDummy.scale.set(0, 0, 0);
      burstDummy.updateMatrix();
      burstCoreInst.setMatrixAt(i, burstDummy.matrix);
      burstRingInst.setMatrixAt(i, burstDummy.matrix);
      burstCoreInst.setColorAt(i, burstColTmp.setHex(0x000000));
      burstRingInst.setColorAt(i, burstColTmp.setHex(0x000000));
      burstSlots.push({
        active: false,
        pos: new THREE.Vector3(),
        targetRadius: 4.0,
        life: 0,
        decaySpeed: 2.3
      });
    }
    let burstWriteIdx = 0;

    // --- INSTANCED PATLAMA KIVILCIM HAVUZU ---
    const SPARK_POOL = 240;
    const sparkDummy = new THREE.Object3D();
    const sparkColTmp = new THREE.Color();
    const burstSparkInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      SPARK_POOL
    );
    burstSparkInst.frustumCulled = false;
    scene.add(burstSparkInst);

    const sparkSlots = [];
    for (let i = 0; i < SPARK_POOL; i++) {
      sparkDummy.scale.set(0, 0, 0);
      sparkDummy.updateMatrix();
      burstSparkInst.setMatrixAt(i, sparkDummy.matrix);
      burstSparkInst.setColorAt(i, sparkColTmp.setHex(0x4ade80));
      sparkSlots.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        baseScale: 1.0,
        life: 0
      });
    }
    let sparkWriteIdx = 0;

    function spawnPooledVenomSparks(origin, count, speedScale) {
      for (let i = 0; i < count; i++) {
        const idx = sparkWriteIdx;
        sparkWriteIdx = (sparkWriteIdx + 1) % SPARK_POOL;
        const sp = sparkSlots[idx];
        sp.active = true;
        sp.life = 0.75 + Math.random() * 0.35;
        sp.pos.copy(origin);
        sp.vel.set(
          (Math.random() - 0.5) * 24 * speedScale,
          (4 + Math.random() * 14) * speedScale,
          (Math.random() - 0.5) * 24 * speedScale
        );
        sp.baseScale = (0.7 + Math.random() * 0.9) * speedScale;
        burstSparkInst.setColorAt(idx, sparkColTmp.setHex(i % 3 === 0 ? 0xbef264 : 0x22c55e));
      }
      if (burstSparkInst.instanceColor) burstSparkInst.instanceColor.needsUpdate = true;
    }

    function spawnVenomBurstVisual(origin, radius, isNova = false) {
      const idx = burstWriteIdx;
      burstWriteIdx = (burstWriteIdx + 1) % BURST_POOL;
      const b = burstSlots[idx];
      b.active = true;
      b.pos.copy(origin);
      b.targetRadius = radius;
      b.life = 1.0;
      b.decaySpeed = isNova ? 1.45 : 2.35;

      triggerPooledBurstLight(origin, radius, isNova);
      spawnPooledVenomSparks(origin, isNova ? 28 : 9, isNova ? 1.55 : 1.0);
    }

    // Zincirleme domino patlama tetikleyicisi
    function igniteNearbyGasNodes(origin, triggerRadius, delayMin = 0.08, delayMax = 0.15) {
      for (let i = 0; i < gasNodes.length; i++) {
        const node = gasNodes[i];
        if (node.ignited) continue;
        const d = node.pos.distanceTo(origin);
        if (d <= triggerRadius + node.radius) {
          node.ignited = true;
          node.igniteTimer = delayMin + Math.random() * (delayMax - delayMin);
        }
      }
    }

    // Ortak Zehir Dumanı Patlatma Fonksiyonu (hem bulut patlaması hem de Dumanlı hedefe direkt Yeşil Alev teması için)
    function triggerVenomTargetExplosion(target, spawnVisualOnTarget = false) {
      if (!target || !target.entity || !target.entity.alive) return false;
      if (!target.entity.canDetonateVenom()) return false;
      const cfg = COMBAT_CONFIG.dragons.venom;
      target.entity.consumeVenomCoating();
      const stacks = target.entity.consumePoisonStacks();
      target.entity.markVenomDetonated();
      const stackMult = 1.0 + stacks * cfg.detonatePerStackMult;
      dealEntityDamage(target, {
        amount: cfg.detonateBaseDamage,
        element: 'venom',
        extraMult: stackMult,
        tag: stacks > 0 ? `DUMAN PATLAMASI x${stacks}!` : 'DUMAN PATLAMASI!'
      });
      if (spawnVisualOnTarget) {
        spawnVenomBurstVisual(target.pos, 6.4, false);
        if (state.popAudioTimer <= 0) {
          playVenomChainPop(0.92 + Math.random() * 0.24);
          state.popAudioTimer = 0.06;
        }
        igniteNearbyGasNodes(target.pos, 9.5, 0.05, 0.12);
      }
      return true;
    }

    function detonateGasNode(node) {
      const origin = node.pos.clone();
      spawnVenomBurstVisual(origin, node.radius * 2.1, false);
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'venom',
          kind: 'burst',
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: Math.round(node.radius * 21) / 10,
          col: 0xa3e635,
          p: 0.95
        });
      }

      // Ses çakışmasını önlemek için minimum 0.055 sn aralık
      if (state.popAudioTimer <= 0) {
        playVenomChainPop(0.86 + Math.random() * 0.32);
        state.popAudioTimer = 0.055;
      }

      // Domino zincirleme: komşu düğümleri 0.08 - 0.15 sn gecikmeyle tutuştur
      igniteNearbyGasNodes(origin, node.radius + 6.5, 0.08, 0.15);

      // Zincirleme Gaz Patlaması Kombo Hasarı: Zehir Dumanı + Zehir yüklerini tüketerek kontrollü patlama vurur
      if (queryEntitiesInRadius && dealEntityDamage) {
        const blastR = node.radius * 2.15;
        const hits = queryEntitiesInRadius(origin, blastR);
        hits.forEach(({ target }) => {
          triggerVenomTargetExplosion(target, false);
        });
      }

      // Yüzey ve su etkileşimi
      const groundH = mapManager.getLandingSupportHeight(origin.x, origin.y + 2.0, origin.z);
      if (groundH <= 0.1 && origin.y < 8.5) {
        spawnWaterSteam(new THREE.Vector3(origin.x, 0.25, origin.z), 1.2, 4, 0x166534, false);
      } else if (origin.y - groundH <= 9.5) {
        const isBosphorusFlat =
          !mapManager.usesCustomAtmosphere() &&
          (Math.abs(groundH - 38.0) < 1.2 || Math.abs(groundH - 2.45) < 0.35);
        emitWorldImpact({
          pos: { x: origin.x, y: groundH, z: origin.z },
          radius: node.radius * 1.45,
          element: 'venom',
          intensity: 0.95,
          kind: 'chain',
          hitType: isBosphorusFlat ? 'bridge' : 'terrain',
          onFlatSurface: isBosphorusFlat
        });
      }
    }

    function triggerSmokeBurst() {
      const grounded = flight.isGrounded;
      const radius = DRAGON_REF_RADIUS * (grounded ? 1.0 : 2.0); // Yerde 1x (11m), Havada 2x (22m)
      const origin = dragonRoot.position.clone();

      spawnVenomBurstVisual(origin, radius, true);
      spawnWaterSteam(origin, grounded ? 1.4 : 2.2, 14, 0x14532d, false);
      playVenomSmokeBurst();
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'venom',
          kind: 'burst',
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: Math.round(radius * 10) / 10,
          col: 0x4ade80,
          p: 1.05
        });
      }

      // Bonus etkileşim: Menzildeki Yetenek 1 gaz düğümlerini ve Yetenek 3 Toksik Kozaları domino patlat
      igniteNearbyGasNodes(origin, radius + 6.0, 0.04, 0.1);
      for (let c = 0; c < cocoons.length; c++) {
        if (!cocoons[c].ignited && cocoons[c].pos.distanceTo(origin) <= radius + 8.0) {
          cocoons[c].ignited = true;
          cocoons[c].igniteTimer = 0.05 + Math.random() * 0.08;
        }
      }

      // Duman Patlaması (%100 şarj şartlı alan hasarı) + Aşınma (Corrosion: +%25 alınan hasar!)
      if (queryEntitiesInRadius && dealEntityDamage) {
        const cfg = COMBAT_CONFIG.dragons.venom;
        const baseDmg = grounded ? cfg.smokeGroundDamage : cfg.smokeAirDamage;
        const hits = queryEntitiesInRadius(origin, radius);
        hits.forEach(({ target, dist }) => {
          if (!target.entity || !target.entity.alive) return;
          const falloff = Math.max(0.55, 1.0 - (dist / (radius + target.radius)) * 0.45);
          dealEntityDamage(target, {
            amount: baseDmg * falloff,
            element: 'venom',
            tag: 'AŞINMA!'
          });
          if (target.entity.alive) {
            target.entity.applyCorrosion(cfg.corrosionDuration);
            target.entity.applyVenomCoating(cfg.venomCoatedDuration);
          }
        });
      }

      // Zemin / Su etkileşimi
      const groundH = mapManager.getLandingSupportHeight(origin.x, origin.y, origin.z);
      if (groundH <= 0.1 && origin.y < radius * 1.1) {
        spawnWaterSteam(new THREE.Vector3(origin.x, 0.25, origin.z), radius * 0.12, 14, 0x14532d, false);
      } else if (origin.y - groundH <= radius * 1.25) {
        const isBosphorusFlat =
          !mapManager.usesCustomAtmosphere() &&
          (Math.abs(groundH - 38.0) < 1.2 || Math.abs(groundH - 2.45) < 0.35);
        emitWorldImpact({
          pos: { x: origin.x, y: groundH, z: origin.z },
          radius,
          element: 'venom',
          intensity: grounded ? 1.25 : 1.65,
          kind: 'nova',
          hitType: isBosphorusFlat ? 'bridge' : 'terrain',
          onFlatSurface: isBosphorusFlat
        });
      }

      state.s3Phase = 'IDLE';
      state.smokeCharge = 0.0;
      state.armTimer = 0.0;
      state.releaseQueued = false;
      state.s3Cooldown = 7.5;
      visualState.speedMultiplier = 1.0;
      visualState.smokeFormActive = false;
      visualState.bodyGlowColor = null;
      visualState.bodyGlowIntensity = 0.0;
      smokeShroudGroup.visible = false;
    }

    // --- YETENEK 3: TOKSİK KOZALAR (Parlak Neon Yeşil · Maks 6 · 7. atılınca 1. patlar!) ---
    function detonateCocoon(c) {
      const cfg = COMBAT_CONFIG.dragons.venom;
      const origin = c.pos.clone();
      scene.remove(c.group);
      c.outerMat.dispose();
      c.coreMat.dispose();

      spawnVenomBurstVisual(origin, cfg.cocoonBlastRadius * 0.85, false);
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'venom',
          kind: 'detonate_id',
          oid: c.oid,
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: Math.round(cfg.cocoonBlastRadius * 10) / 10,
          col: 0x39ff14,
          p: 1.0
        });
      }
      if (state.popAudioTimer <= 0) {
        playVenomChainPop(0.78 + Math.random() * 0.2);
        state.popAudioTimer = 0.055;
      }

      // Patlayınca yoğun zehirli gaz bulutu salar (3 düğüm)
      for (let g = 0; g < 3; g++) {
        const ang = (g / 3) * Math.PI * 2 + Math.random() * 0.6;
        const burstDir = new THREE.Vector3(Math.cos(ang) * 0.35, 0.25, Math.sin(ang) * 0.35).normalize();
        spawnGasNode(origin, burstDir);
      }

      // Alan hasarı + 2 Zehir Yükü + 10 sn Dumanlı
      if (queryEntitiesInRadius && dealEntityDamage) {
        const hits = queryEntitiesInRadius(origin, cfg.cocoonBlastRadius);
        hits.forEach(({ target, dist }) => {
          if (!target.entity || !target.entity.alive) return;
          const falloff = Math.max(0.55, 1.0 - (dist / (cfg.cocoonBlastRadius + target.radius)) * 0.45);
          dealEntityDamage(target, {
            amount: cfg.cocoonDamage * falloff,
            element: 'venom',
            tag: 'KOZA PATLADI!'
          });
          if (target.entity.alive) {
            target.entity.applyAcid(cfg.acidDuration);
            target.entity.applyVenomCoating(cfg.venomCoatedDuration);
          }
        });
      }

      // Domino etkisi: yakındaki diğer gaz düğümleri ve kozaları tetikle!
      igniteNearbyGasNodes(origin, 9.5, 0.06, 0.14);
      for (let i = 0; i < cocoons.length; i++) {
        const other = cocoons[i];
        if (!other.ignited && other.pos.distanceTo(origin) <= cfg.cocoonDominoRadius) {
          other.ignited = true;
          other.igniteTimer = 0.1 + Math.random() * 0.06;
        }
      }
    }

    function launchToxicCocoon() {
      const cfg = COMBAT_CONFIG.dragons.venom;
      // Haritada maks 6 koza: 7. atıldığında 1. (en eski) kaybolmaz -> PATLAR!
      while (cocoons.length >= cfg.cocoonMaxActive) {
        const oldest = cocoons.shift();
        detonateCocoon(oldest);
      }

      const spawnPos = getMouthWorldPosition(new THREE.Vector3());
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const vel = aimDir.clone().multiplyScalar(68.0);
      vel.y += 9.5;

      const grp = new THREE.Group();
      grp.position.copy(spawnPos).addScaledVector(aimDir, 2.4);

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xeaff96 });
      const coreMesh = new THREE.Mesh(cocoonGeo, coreMat);
      coreMesh.scale.setScalar(0.55);
      grp.add(coreMesh);

      const outerMat = new THREE.ShaderMaterial({
        uniforms: { uTime: venomSharedTime },
        transparent: true,
        opacity: 0.92,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vec3 p = position;
            float pulse = 1.0 + sin(uTime * 5.2 + p.y * 3.0) * 0.06;
            p *= pulse;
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
            float fres = pow(1.0 - max(dot(normalize(vNormalV), normalize(vViewDir)), 0.0), 1.9);
            float vein = 0.5 + 0.5 * sin(vObjPos.x * 6.5 + cos(vObjPos.y * 6.0 - uTime * 3.8 + vObjPos.z * 5.5));
            // Parlak NEON YEŞİL koza (4. yetenekten keskin biçimde ayrışır!)
            vec3 sacDark = vec3(0.06, 0.38, 0.04);
            vec3 neonGreen = vec3(0.24, 1.18, 0.09);
            vec3 hotVein = vec3(0.88, 1.28, 0.42);
            vec3 col = mix(sacDark, neonGreen, smoothstep(0.22, 0.78, vein * 0.7 + fres * 0.6));
            col = mix(col, hotVein, smoothstep(0.76, 0.98, vein * fres * 1.4));
            gl_FragColor = vec4(col, 0.92);
          }
        `
      });
      const outerMesh = new THREE.Mesh(cocoonGeo, outerMat);
      grp.add(outerMesh);
      scene.add(grp);

      const oid = 'vc_' + (++cocoonSeq);
      cocoons.push({
        oid,
        group: grp,
        coreMat,
        outerMat,
        pos: grp.position.clone(),
        vel,
        stuck: false,
        ignited: false,
        igniteTimer: 0,
        age: 0,
        seed: Math.random() * 20
      });
      if (emitRemoteVfx) {
        const vLen = vel.length() || 1;
        emitRemoteVfx({
          elem: 'venom',
          kind: 'venom_cocoon',
          oid,
          ox: Math.round(grp.position.x * 10) / 10,
          oy: Math.round(grp.position.y * 10) / 10,
          oz: Math.round(grp.position.z * 10) / 10,
          dx: Math.round((vel.x / vLen) * 1000) / 1000,
          dy: Math.round((vel.y / vLen) * 1000) / 1000,
          dz: Math.round((vel.z / vLen) * 1000) / 1000,
          spd: Math.round(vLen),
          grav: 24.0,
          p: 1.0,
          life: 25.0
        });
      }

      state.isChargingCocoon = false;
      state.cocoonChargeTime = 0;
      visualState.spitAnimTimer = 0.24;
      playVenomCocoonLaunch();
    }

    // --- YETENEK 4: BULAŞICI SIVI (Opak Asit Yeşili Küre · ~1.5x Yakın Geçiş · ~3x Direkt Patlama) ---
    function applyAcidOrbEffect(target, isDirect, damageAmount, tag) {
      if (!target || !target.entity || !target.entity.alive) return;
      const cfg = COMBAT_CONFIG.dragons.venom;
      if (damageAmount > 0 && dealEntityDamage) {
        dealEntityDamage(target, {
          amount: damageAmount,
          element: 'venom',
          tag
        });
      }
      if (target.entity.alive) {
        target.entity.applyAcidSlow(cfg.acidSlowDuration);       // %15 yavaşlatma!
        target.entity.applyVenomCoating(cfg.venomCoatedDuration); // 10 sn Dumanlı!
        target.entity.applyPoison(isDirect ? 2 : 1);
      }
    }

    function launchAcidOrb() {
      const cfg = COMBAT_CONFIG.dragons.venom;
      const spawnPos = getMouthWorldPosition(new THREE.Vector3());
      const aimDir = getDragonAimDirection(new THREE.Vector3());

      const grp = new THREE.Group();
      grp.position.copy(spawnPos).addScaledVector(aimDir, 2.8);

      // Daha opak, hafif koyulaştırılmış açık asit yeşili kaynayan sıvı/gaz küresi (neon yeşilden net farklı!)
      const coreMat = new THREE.ShaderMaterial({
        uniforms: { uTime: venomSharedTime },
        transparent: true,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vec3 p = position;
            float boil = sin(p.x * 5.5 + uTime * 6.5) * cos(p.y * 5.5 - uTime * 5.2 + p.z * 5.0) * 0.07;
            p += normal * boil;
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
            float churn = 0.5 + 0.5 * sin(vObjPos.x * 5.2 - uTime * 4.8 + cos(vObjPos.z * 5.0 + uTime * 4.2 + vObjPos.y * 4.5));
            vec3 acidDark = vec3(0.22, 0.44, 0.20);
            vec3 acidMid = vec3(0.38, 0.64, 0.30);
            vec3 acidSteam = vec3(0.66, 0.84, 0.50);
            vec3 col = mix(acidDark, acidMid, smoothstep(0.18, 0.78, churn));
            col = mix(col, acidSteam, clamp(fres * 0.72 + smoothstep(0.75, 0.98, churn) * 0.35, 0.0, 1.0));
            gl_FragColor = vec4(col, 0.94);
          }
        `
      });
      const coreMesh = new THREE.Mesh(acidCoreGeo, coreMat);
      coreMesh.scale.setScalar(cfg.acidOrbRadius);
      grp.add(coreMesh);

      const hazeMat = new THREE.MeshBasicMaterial({
        color: 0x89ba72,
        transparent: true,
        opacity: 0.32,
        depthWrite: false
      });
      const hazeMesh = new THREE.Mesh(acidCoreGeo, hazeMat);
      hazeMesh.scale.setScalar(cfg.acidOrbRadius * 1.48);
      grp.add(hazeMesh);

      const auraMat = new THREE.MeshBasicMaterial({
        color: 0xa3d485,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const auraRing = new THREE.Mesh(acidAuraRingGeo, auraMat);
      auraRing.scale.setScalar(cfg.acidOrbAuraRadius);
      grp.add(auraRing);

      scene.add(grp);

      const orbVel = aimDir.clone().multiplyScalar(cfg.acidOrbSpeed);
      orbVel.y += 6.0; // Yerçekimiyle doğal parabolik alçalma yayı

      const oid = 'ao_' + (++acidOrbSeq);
      acidOrbs.push({
        oid,
        group: grp,
        coreMat,
        hazeMat,
        auraMat,
        auraRing,
        pos: grp.position.clone(),
        vel: orbVel,
        hitTargets: new Set(), // Aynı hedefe her kare tekrar yığmamak için temiz takip listesi
        age: 0,
        vaporTimer: 0
      });
      if (emitRemoteVfx) {
        const vLen = orbVel.length() || 1;
        emitRemoteVfx({
          elem: 'venom',
          kind: 'acid_orb',
          oid,
          ox: Math.round(grp.position.x * 10) / 10,
          oy: Math.round(grp.position.y * 10) / 10,
          oz: Math.round(grp.position.z * 10) / 10,
          dx: Math.round((orbVel.x / vLen) * 1000) / 1000,
          dy: Math.round((orbVel.y / vLen) * 1000) / 1000,
          dz: Math.round((orbVel.z / vLen) * 1000) / 1000,
          spd: Math.round(vLen),
          grav: 18.0,
          p: 1.15,
          life: 5.0
        });
      }

      state.isChargingAcid = false;
      state.acidChargeTime = 0;
      state.acidCooldown = cfg.acidOrbCooldown;
      visualState.spitAnimTimer = 0.28;
      playVenomAcidLaunch();
    }

    function stopVenomAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.venomGasGain) audio.venomGasGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.venomFlameGain) audio.venomFlameGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.venomSmokeGain) audio.venomSmokeGain.gain.setTargetAtTime(0, t, 0.05);
    }

    // 1. yetenekteyken Sağ Tık yakınlaştırma yapmaz (doğrudan duman/gaz atar!)
    function shouldSuppressRightClickZoom(activeAbility) {
      return activeAbility === 1;
    }

    // 2. Yetenek (Duman Formu) aktifken 1. slota geçiş KİLİTLİDİR
    function canSwitchAbility(nextSlot) {
      if (nextSlot !== 2 && (state.s3Phase !== 'IDLE' || state.smokeCharge > 0.02)) {
        return false;
      }
      return true;
    }

    function onSelect() {
      state.isSprayingGas = false;
      state.isBreathingFlame = false;
      state.isChargingCocoon = false;
      state.cocoonChargeTime = 0;
      state.isChargingAcid = false;
      state.acidChargeTime = 0;
      state.s3Phase = 'IDLE';
      state.smokeCharge = 0;
      state.armTimer = 0;
      state.releaseQueued = false;
      smokeShroudGroup.visible = false;
      visualState.speedMultiplier = 1.0;
      visualState.smokeFormActive = false;
    }

    function onDeselect() {
      state.isSprayingGas = false;
      state.isBreathingFlame = false;
      state.isChargingCocoon = false;
      state.cocoonChargeTime = 0;
      state.isChargingAcid = false;
      state.acidChargeTime = 0;
      state.s3Phase = 'IDLE';
      state.smokeCharge = 0;
      state.armTimer = 0;
      state.releaseQueued = false;
      smokeShroudGroup.visible = false;
      venomFlameLight.intensity = 0;
      for (let i = 0; i < burstLights.length; i++) {
        burstLights[i].life = 0;
        burstLights[i].light.intensity = 0;
      }
      visualState.speedMultiplier = 1.0;
      visualState.smokeFormActive = false;
      visualState.bodyGlowColor = null;
      stopVenomAudio();
    }

    function onAbilityChange(nextSlot) {
      if (nextSlot !== 1) {
        state.isSprayingGas = false;
        state.isBreathingFlame = false;
      }
      if (nextSlot !== 3) {
        state.isChargingCocoon = false;
        state.cocoonChargeTime = 0;
      }
      if (nextSlot !== 4) {
        state.isChargingAcid = false;
        state.acidChargeTime = 0;
      }
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        // Slot 1 — Sol Tık / F: Direkt dar Yeşil Alev püskürtür!
        state.isBreathingFlame = true;
      } else if (activeAbility === 2) {
        // Slot 2 — Duman Formu
        if (state.s3Cooldown > 0) return;
        if (state.s3Phase === 'IDLE') {
          state.s3Phase = 'CHARGING';
        }
      } else if (activeAbility === 3) {
        // Slot 3 — Toksik Kozalar (1.5 sn şarj)
        if (!state.isChargingCocoon) {
          state.isChargingCocoon = true;
          state.cocoonChargeTime = 0;
        }
      } else if (activeAbility === 4) {
        // Slot 4 — Bulaşıcı Sıvı (2.0 sn şarj)
        if (state.acidCooldown > 0 || state.isChargingAcid) return;
        state.isChargingAcid = true;
        state.acidChargeTime = 0;
      }
    }

    function onFireRelease(activeAbility) {
      const cfg = COMBAT_CONFIG.dragons.venom;
      if (activeAbility === 1) {
        state.isBreathingFlame = false;
      } else if (activeAbility === 2) {
        if (state.s3Phase === 'CHARGING') {
          state.s3Phase = 'IDLE';
        } else if (state.s3Phase === 'ARMED') {
          if (state.armTimer >= 1.5) {
            triggerSmokeBurst();
          } else {
            state.releaseQueued = true;
          }
        }
      } else if (activeAbility === 3 && state.isChargingCocoon) {
        if (state.cocoonChargeTime >= cfg.cocoonChargeTime - 0.02) {
          launchToxicCocoon();
        } else {
          state.isChargingCocoon = false;
          state.cocoonChargeTime = 0;
        }
      } else if (activeAbility === 4 && state.isChargingAcid) {
        if (state.acidChargeTime >= cfg.acidOrbChargeTime - 0.02) {
          launchAcidOrb();
        } else {
          state.isChargingAcid = false;
          state.acidChargeTime = 0;
        }
      }
    }

    function onRightClickPress(activeAbility) {
      if (activeAbility === 1) {
        // Slot 1 — Sağ Tık: Beklemesiz, şarj olmadan anında Zehirli Gaz püskürtür!
        state.isSprayingGas = true;
        state.gasSpawnTimer = 0.08;
      }
    }

    function onRightClickRelease(activeAbility) {
      if (activeAbility === 1) {
        state.isSprayingGas = false;
      }
    }

    function onPause() {
      state.isSprayingGas = false;
      state.isBreathingFlame = false;
      state.isChargingCocoon = false;
      state.cocoonChargeTime = 0;
      state.isChargingAcid = false;
      state.acidChargeTime = 0;
      state.s3Phase = 'IDLE';
      state.smokeCharge = 0;
      state.armTimer = 0;
      state.releaseQueued = false;
      smokeShroudGroup.visible = false;
      visualState.smokeFormActive = false;
      visualState.speedMultiplier = 1.0;
      if (visualState.bodyGlowColor === 0x4ade80 || visualState.bodyGlowColor === 0x16a34a) {
        visualState.bodyGlowColor = null;
        visualState.bodyGlowIntensity = 0.0;
      }
      stopVenomAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const coreBaseCol = new THREE.Color(0xa3e635);
    const ringBaseCol = new THREE.Color(0x22c55e);

    function update(dt, elapsed, keys, activeAbility) {
      venomSharedTime.value = elapsed;
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      const vCfg = COMBAT_CONFIG.dragons.venom;
      if (state.s3Cooldown > 0) state.s3Cooldown = Math.max(0, state.s3Cooldown - dt);
      if (state.acidCooldown > 0) state.acidCooldown = Math.max(0, state.acidCooldown - dt);
      if (state.popAudioTimer > 0) state.popAudioTimer = Math.max(0, state.popAudioTimer - dt);

      let showChargeBar = false;
      let chargeRatio = 0;
      let isMaxed = false;
      let isArmedBlink = false;
      let chargeLabel = '';
      let chargeValueText = '';
      let thresholdMark = null;
      let barColorOverride = null;

      // ============================================================
      // SLOT 1 — SAĞ TIK: BEKLEMESİZ DİREKT ZEHİRLİ GAZ PÜSKÜRTME (~45m MENZİL)
      // ============================================================
      const activelySprayingGas = state.isSprayingGas && activeAbility === 1;
      if (activelySprayingGas) {
        visualState.jawOpenTarget = 0.55;
        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.65 + Math.sin(elapsed * 24) * 0.12);
        mouthLight.intensity = 16;

        state.gasSpawnTimer += dt;
        if (state.gasSpawnTimer >= 0.095) {
          state.gasSpawnTimer = 0;
          spawnGasNode(tmpMouthPos, tmpAimDir);
        }
        if (emitRemoteVfx) {
          remoteVenomGasTimer += dt;
          if (remoteVenomGasTimer >= 0.16) {
            remoteVenomGasTimer = 0.0;
            emitRemoteVfx({
              elem: 'venom',
              kind: 'venom_gas',
              ox: Math.round(tmpMouthPos.x * 10) / 10,
              oy: Math.round(tmpMouthPos.y * 10) / 10,
              oz: Math.round(tmpMouthPos.z * 10) / 10,
              dx: Math.round(tmpAimDir.x * 1000) / 1000,
              dy: Math.round(tmpAimDir.y * 1000) / 1000,
              dz: Math.round(tmpAimDir.z * 1000) / 1000,
              p: 1.25,
              spd: 62,
              life: 6.5
            });
          }
        }

        if (audio.started && !audio.muted && audio.ctx && audio.venomGasGain) {
          const t = audio.ctx.currentTime;
          audio.venomGasFilter.frequency.setTargetAtTime(920 + Math.sin(elapsed * 12) * 180, t, 0.05);
          audio.venomGasGain.gain.setTargetAtTime(0.085, t, 0.05);
        }
      } else if (!state.isChargingCocoon && !state.isChargingAcid && audio.started && audio.ctx && audio.venomGasGain) {
        audio.venomGasGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
      }

      // ============================================================
      // SLOT 1 — SOL TIK / F: YEŞİL ALEV (DİREKT PÜSKÜRTME · %80 MENZİL · DAR SAÇILMA)
      // ============================================================
      const activelyBreathingFlame = state.isBreathingFlame && activeAbility === 1 && keys.KeyF;
      if (activelyBreathingFlame) {
        visualState.jawOpenTarget = 0.58;
        visualState.bodyGlowColor = 0x4ade80;
        visualState.bodyGlowIntensity = 0.68;
        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.68 + Math.sin(elapsed * 32) * 0.12);
        mouthLight.intensity = 20;

        for (let b = 0; b < 3; b++) spawnGreenFlameBlob(tmpMouthPos, tmpAimDir);
        venomFlameLight.position.copy(tmpMouthPos).addScaledVector(tmpAimDir, 14);
        venomFlameLight.intensity = 24 + Math.sin(elapsed * 34) * 5;
        if (emitRemoteVfx) {
          remoteVenomFlameTimer += dt;
          if (remoteVenomFlameTimer >= 0.09) {
            remoteVenomFlameTimer = 0.0;
            emitRemoteVfx({
              elem: 'venom',
              kind: 'venom_flame',
              ox: Math.round(tmpMouthPos.x * 10) / 10,
              oy: Math.round(tmpMouthPos.y * 10) / 10,
              oz: Math.round(tmpMouthPos.z * 10) / 10,
              dx: Math.round(tmpAimDir.x * 1000) / 1000,
              dy: Math.round(tmpAimDir.y * 1000) / 1000,
              dz: Math.round(tmpAimDir.z * 1000) / 1000,
              p: 1.2,
              spd: 76
            });
          }
        }

        if (audio.started && !audio.muted && audio.ctx && audio.venomFlameGain) {
          const t = audio.ctx.currentTime;
          audio.venomFlameFilter.frequency.setTargetAtTime(640 + Math.sin(elapsed * 16) * 140, t, 0.05);
          audio.venomFlameGain.gain.setTargetAtTime(0.11, t, 0.05);
        }
      } else {
        venomFlameLight.intensity = THREE.MathUtils.lerp(venomFlameLight.intensity, 0, dt * 12);
        if (audio.started && audio.ctx && audio.venomFlameGain) {
          audio.venomFlameGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
        }
      }

      // ============================================================
      // SLOT 3 & 4 ŞARJ FAZLARI (Toksik Kozalar 1.5sn | Bulaşıcı Sıvı 2.0sn)
      // ============================================================
      if (state.isChargingCocoon) {
        state.cocoonChargeTime = Math.min(vCfg.cocoonChargeTime, state.cocoonChargeTime + dt);
        chargeRatio = state.cocoonChargeTime / vCfg.cocoonChargeTime;
        if (audio.started && !audio.muted && audio.ctx && audio.venomGasGain) {
          const t = audio.ctx.currentTime;
          audio.venomGasFilter.frequency.setTargetAtTime(420 + chargeRatio * 980, t, 0.05);
          audio.venomGasGain.gain.setTargetAtTime(0.032 + chargeRatio * 0.065, t, 0.05);
        }
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed ? `KOZA HAZIR (${cocoons.length}/${vCfg.cocoonMaxActive})` : `TOKSİK KOZA (${cocoons.length}/${vCfg.cocoonMaxActive})`;
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;
        barColorOverride = 'linear-gradient(90deg, #16a34a, #39ff14, #d9f99d)';

        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.4 + chargeRatio * 0.85);
        mouthLight.intensity = 10 + chargeRatio * 20;
        visualState.jawOpenTarget = 0.25 + chargeRatio * 0.3;
      } else if (state.isChargingAcid) {
        state.acidChargeTime = Math.min(vCfg.acidOrbChargeTime, state.acidChargeTime + dt);
        chargeRatio = state.acidChargeTime / vCfg.acidOrbChargeTime;
        if (audio.started && !audio.muted && audio.ctx && audio.venomGasGain) {
          const t = audio.ctx.currentTime;
          audio.venomGasFilter.frequency.setTargetAtTime(360 + chargeRatio * 1080, t, 0.05);
          audio.venomGasGain.gain.setTargetAtTime(0.035 + chargeRatio * 0.072, t, 0.05);
        }
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed ? 'ASİT TOPU HAZIR (BIRAK)' : 'BULAŞICI SIVI ŞARJI';
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;
        barColorOverride = 'linear-gradient(90deg, #3f6212, #65a30d, #bef264)';

        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.45 + chargeRatio * 0.95);
        mouthLight.intensity = 10 + chargeRatio * 18;
        visualState.jawOpenTarget = 0.28 + chargeRatio * 0.34;
        if (Math.random() < 0.35) spawnAcidVaporWisp(tmpMouthPos, 1, 1.4, 2.5);
      }

      // ============================================================
      // YETENEK 3: ZEHİRLİ DUMAN FORMU (2 KAT YAVAŞ DOLUM + KİLİTLİ PATLAMA)
      // ============================================================
      if (state.s3Phase === 'CHARGING') {
        if (!keys.KeyF) {
          state.s3Phase = 'IDLE';
        } else {
          state.smokeCharge = Math.min(1.0, state.smokeCharge + dt / state.maxSmokeChargeTime);
          if (state.smokeCharge >= 0.999) {
            state.smokeCharge = 1.0;
            state.s3Phase = 'ARMED';
            state.armTimer = 0.0;
            state.releaseQueued = false;
          }
        }
      } else if (state.s3Phase === 'IDLE' && state.smokeCharge > 0) {
        state.smokeCharge = Math.max(0, state.smokeCharge - dt * 0.45);
      } else if (state.s3Phase === 'ARMED') {
        state.armTimer += dt;
        const shouldBurst = (state.armTimer >= 1.5 && state.releaseQueued) || state.armTimer >= 6.0;
        if (shouldBurst) {
          triggerSmokeBurst();
        }
      }

      const smokeActive = state.smokeCharge > 0.02 || state.s3Phase === 'ARMED';
      if (smokeActive) {
        const c = state.smokeCharge;
        visualState.smokeFormActive = c > 0.15;
        visualState.speedMultiplier = 1.0 + 0.15 * THREE.MathUtils.clamp(c / 0.25, 0, 1);

        smokeShroudGroup.visible = true;
        const rainBoost = envState.rainIntensity > 0 ? 0.12 : 0.0;
        for (let i = 0; i < shroudPuffs.length; i++) {
          const sp = shroudPuffs[i];
          const wobble = Math.sin(elapsed * 4.2 + sp.seed) * 0.25;
          sp.mesh.position.set(
            sp.basePos.x + Math.cos(elapsed * 2.8 + sp.seed) * 0.22,
            sp.basePos.y + wobble,
            sp.basePos.z
          );
          sp.mesh.rotation.set(elapsed * 0.8 + sp.seed, elapsed * 1.1, 0);
          sp.mesh.scale.setScalar(sp.baseScale * (0.55 + c * 0.65));
          sp.mat.opacity = Math.min(0.76, c * (0.62 + rainBoost));
        }

        state.smokeTrailTimer += dt;
        if (state.smokeTrailTimer > 0.085) {
          state.smokeTrailTimer = 0;
          spawnWaterSteam(dragonRoot.position, 0.85, 1, 0x144526, false);
        }

        if (state.s3Phase === 'ARMED') {
          showChargeBar = true;
          isMaxed = true;
          isArmedBlink = true;
          thresholdMark = null;
          const rem = Math.max(0, 6.0 - state.armTimer);
          chargeRatio = rem / 6.0;
          const scaleTag = flight.isGrounded ? '1x YER' : '2x HAVA';
          chargeLabel = state.armTimer < 1.5 ? `KİLİTLİ (${scaleTag})` : `PATLAT! (${scaleTag})`;
          chargeValueText = `${rem.toFixed(1)}s`;
          barColorOverride = 'linear-gradient(90deg, #16a34a, #4ade80, #ecfccb)';

          const pulseFreq =
            state.armTimer < 1.5
              ? 4.0
              : THREE.MathUtils.lerp(4.0, 16.0, THREE.MathUtils.clamp((state.armTimer - 1.5) / 4.5, 0, 1));
          const pulseVal = 0.55 + 0.45 * Math.sin(elapsed * pulseFreq * Math.PI * 2);
          visualState.bodyGlowColor = 0x4ade80;
          visualState.bodyGlowIntensity = 0.45 + pulseVal * 1.05;

          if (audio.started && !audio.muted && audio.ctx && audio.venomSmokeGain) {
            const t = audio.ctx.currentTime;
            audio.venomSmokeOsc.frequency.setTargetAtTime(64 + (state.armTimer / 6.0) * 48, t, 0.05);
            audio.venomSmokeLfo.frequency.setTargetAtTime(pulseFreq * 0.5, t, 0.05);
            audio.venomSmokeLfoGain.gain.setTargetAtTime(0.42, t, 0.05);
            audio.venomSmokeGain.gain.setTargetAtTime(0.09, t, 0.05);
          }
        } else {
          if (activeAbility === 2 || state.s3Phase === 'CHARGING') {
            showChargeBar = true;
            chargeRatio = c;
            thresholdMark = null;
            chargeLabel = 'DUMAN FORMU (+%15 HIZ)';
            chargeValueText = `${Math.round(c * 100)}%`;
            barColorOverride = 'linear-gradient(90deg, #14532d, #22c55e)';
          }
          visualState.bodyGlowColor = 0x16a34a;
          visualState.bodyGlowIntensity = c * 0.45;

          if (audio.started && !audio.muted && audio.ctx && audio.venomSmokeGain) {
            const t = audio.ctx.currentTime;
            audio.venomSmokeOsc.frequency.setTargetAtTime(52 + c * 18, t, 0.06);
            audio.venomSmokeLfoGain.gain.setTargetAtTime(0.0, t, 0.06);
            audio.venomSmokeGain.gain.setTargetAtTime(c * 0.06, t, 0.06);
          }
        }
      } else {
        smokeShroudGroup.visible = false;
        visualState.speedMultiplier = 1.0;
        visualState.smokeFormActive = false;
        if (!activelyBreathingFlame && !activelySprayingGas && !state.isChargingCocoon && !state.isChargingAcid) {
          visualState.bodyGlowColor = null;
          visualState.bodyGlowIntensity = 0.0;
          visualState.jawOpenTarget = 0.0;
          mouthChargeCore.visible = false;
          mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, dt * 12);
        }
        if (audio.started && audio.ctx && audio.venomSmokeGain) {
          audio.venomSmokeGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
        }
      }

      // ============================================================
      // GAZ DÜĞÜMLERİ (3.5 sn asılı → 1.2 m/sn çökme → 14 sn ömür)
      // ============================================================
      // Gaz bulutlarına anlık temas: değdiği hedefe hemen 10 sn "Zehir Dumanı" kaplaması bırakır!
      venomCoatTouchTimer += dt;
      if (venomCoatTouchTimer >= 0.14) {
        venomCoatTouchTimer = 0.0;
        const cfg = COMBAT_CONFIG.dragons.venom;
        if (gasNodes.length > 0 && queryEntitiesInRadius) {
          for (let g = 0; g < gasNodes.length; g++) {
            const node = gasNodes[g];
            if (node.ignited) continue;
            const found = queryEntitiesInRadius(node.pos, node.radius * 1.2);
            for (let f = 0; f < found.length; f++) {
              const t = found[f].target;
              if (t.entity && t.entity.alive) {
                t.entity.applyVenomCoating(cfg.venomCoatedDuration);
              }
            }
          }
        }
      }

      // Gaz bulutları içindeki hedeflere periyodik zehir yükü (+1) + Toksik Metabolizma pasif yenilenme
      venomCloudTickTimer += dt;
      if (venomCloudTickTimer >= 0.65) {
        const step = venomCloudTickTimer;
        venomCloudTickTimer = 0.0;
        const cfg = COMBAT_CONFIG.dragons.venom;
        if (gasNodes.length > 0 && queryEntitiesInRadius && dealEntityDamage) {
          const hitSet = new Set();
          for (let g = 0; g < gasNodes.length; g++) {
            const node = gasNodes[g];
            if (node.ignited) continue;
            const found = queryEntitiesInRadius(node.pos, node.radius * 1.15);
            for (let f = 0; f < found.length; f++) {
              const t = found[f].target;
              if (hitSet.has(t.id) || !t.entity || !t.entity.alive) continue;
              hitSet.add(t.id);
              t.entity.applyVenomCoating(cfg.venomCoatedDuration);
              dealEntityDamage(t, {
                amount: cfg.cloudDps * step,
                element: 'venom',
                isDot: true
              });
            }
          }
        }
        // Pasif: Toksik Metabolizma — yakında zehirli düşman varsa +12 HP/sn pasif iyileşme
        if (playerEntity && playerEntity.alive && queryEntitiesInRadius) {
          const nearby = queryEntitiesInRadius(dragonRoot.position, 115.0);
          const hasPoisonedEnemy = nearby.some(({ target }) => target.entity && target.entity.statuses.poisonStacks > 0);
          if (hasPoisonedEnemy) {
            playerEntity.heal(cfg.passive.siphonHealPerSec * step);
          }
        }
      }

      for (let i = gasNodes.length - 1; i >= 0; i--) {
        const node = gasNodes[i];
        node.age += dt;

        if (node.ignited) {
          node.igniteTimer -= dt;
          node.mesh.scale.setScalar(node.radius * (1.0 + Math.sin(elapsed * 45) * 0.14));
          node.mat.color.setHex(0xa3e635);
          if (node.igniteTimer <= 0) {
            scene.remove(node.mesh);
            node.mat.dispose();
            gasNodes.splice(i, 1);
            detonateGasNode(node);
            continue;
          }
        }

        if (node.age >= node.maxLife) {
          scene.remove(node.mesh);
          node.mat.dispose();
          gasNodes.splice(i, 1);
          continue;
        }

        node.pos.x += node.vel.x * dt;
        node.pos.z += node.vel.z * dt;
        node.vel.multiplyScalar(Math.max(0, 1 - dt * 1.75));

        if (node.age < 3.5) {
          node.pos.y += node.vel.y * dt;
          node.y0 = node.pos.y;
        } else {
          const groundH = Math.max(
            0.45,
            mapManager.getLandingSupportHeight(node.pos.x, node.pos.y + 3.0, node.pos.z) + 0.65
          );
          const targetY = node.y0 - 1.2 * (node.age - 3.5);
          node.pos.y = Math.max(groundH, targetY);
        }

        node.mesh.position.copy(node.pos);
        node.mesh.rotation.set(elapsed * 0.4 + node.seed, elapsed * 0.55, 0);

        const grow = Math.min(1.0, node.age * 2.4);
        node.mesh.scale.setScalar(node.radius * (0.45 + grow * 0.55));

        const fade = THREE.MathUtils.clamp((14.0 - node.age) / 2.0, 0, 1);
        node.matUniforms.uOpacity.value = node.baseOpacity * fade;
      }

      // ============================================================
      // YETENEK 2 YEŞİL ALEV HEDEF HASARI & DUMANLI HEDEF PATLATMA (%80 MENZİL = 44.8m)
      // ============================================================
      if (venomFlameDamageTimer > 0) {
        venomFlameDamageTimer = Math.max(0, venomFlameDamageTimer - dt);
      }
      if (activelyBreathingFlame && queryEntityHitRay && dealEntityDamage && venomFlameDamageTimer <= 0) {
        venomFlameDamageTimer = 0.25;
        const step = 0.25;
        const hitEnt = queryEntityHitRay(tmpMouthPos, tmpAimDir, 44.8, 3.4);
        if (hitEnt && hitEnt.target && hitEnt.target.entity && hitEnt.target.entity.alive) {
          const target = hitEnt.target;
          // Hedefin üzerinde 10 sn Zehir Dumanı etkisi varsa dumanın içinde olmasa bile patlat!
          if (target.entity.statuses.venomCoatedTimer > 0 && target.entity.canDetonateVenom()) {
            triggerVenomTargetExplosion(target, true);
          }
          if (target.entity.alive) {
            dealEntityDamage(target, {
              amount: COMBAT_CONFIG.dragons.venom.greenFlameDps * step,
              element: 'venom'
            });
          }
        }
      }

      // ============================================================
      // YEŞİL ALEV PARÇACIKLARI + GAZ TUTUŞTURMA KONTROLÜ
      // ============================================================
      let vFlameDirty = false;
      for (let i = 0; i < VFLAME_POOL; i++) {
        const fp = vFlameParticles[i];
        if (!fp.active) continue;
        vFlameDirty = true;
        fp.life -= dt;
        if (fp.life <= 0) {
          fp.active = false;
          vFlameDummy.scale.set(0, 0, 0);
          vFlameDummy.updateMatrix();
          vFlameInst.setMatrixAt(i, vFlameDummy.matrix);
        } else {
          const ageRatio = 1.0 - fp.life / fp.maxLife;
          fp.pos.addScaledVector(fp.vel, dt);

          for (let g = 0; g < gasNodes.length; g++) {
            const node = gasNodes[g];
            if (node.ignited) continue;
            const r = node.radius + 2.8;
            if (fp.pos.distanceToSquared(node.pos) <= r * r) {
              node.ignited = true;
              node.igniteTimer = 0.02;
            }
          }

          // Yeşil Alev değen Toksik Kozaları anında tutuştur (domino!)
          for (let c = 0; c < cocoons.length; c++) {
            const coc = cocoons[c];
            if (!coc.ignited && fp.pos.distanceToSquared(coc.pos) <= 9.0) {
              coc.ignited = true;
              coc.igniteTimer = 0.03;
            }
          }

          const hit = mapManager.checkAttackSurfaceHit(fp.pos.x, fp.pos.y, fp.pos.z, 0.75);
          if (hit.hit) {
            fp.pos.y = hit.y + 0.35;
            fp.vel.y = 1.2;
            fp.vel.x *= 0.84;
            fp.vel.z *= 0.84;
            if (hit.type === 'water' && Math.random() < 0.16) {
              spawnWaterSteam(fp.pos, 0.85, 1, 0x166534, false);
            } else if (hit.type !== 'water' && Math.random() < 0.08) {
              const onFlat = hit.type === 'bridge' || hit.type === 'stone';
              emitWorldImpact({
                pos: { x: fp.pos.x, y: hit.y, z: fp.pos.z },
                radius: 2.6,
                element: 'venom',
                intensity: 0.45,
                kind: 'burst',
                hitType: hit.type,
                onFlatSurface: onFlat
              });
            }
          }

          const sc = fp.startScale + ageRatio * 2.8;
          vFlameDummy.position.copy(fp.pos);
          vFlameDummy.scale.setScalar(sc);
          vFlameDummy.updateMatrix();
          vFlameInst.setMatrixAt(i, vFlameDummy.matrix);

          if (ageRatio < 0.35) vFlameColTmp.setHex(0xecfccb);
          else if (ageRatio < 0.7) vFlameColTmp.setHex(0x4ade80);
          else vFlameColTmp.setHex(0x15803d);
          vFlameInst.setColorAt(i, vFlameColTmp);
        }
      }
      if (vFlameDirty) {
        vFlameInst.instanceMatrix.needsUpdate = true;
        if (vFlameInst.instanceColor) vFlameInst.instanceColor.needsUpdate = true;
      }

      // ============================================================
      // YETENEK 3: TOKSİK KOZALAR GÜNCELLEMESİ (Yapışma + Yakınlık & Domino Patlama)
      // ============================================================
      for (let i = cocoons.length - 1; i >= 0; i--) {
        const c = cocoons[i];
        c.age += dt;
        if (c.ignited) {
          c.igniteTimer -= dt;
          c.group.scale.setScalar(1.0 + Math.sin(elapsed * 44) * 0.2);
          if (c.igniteTimer <= 0) {
            cocoons.splice(i, 1);
            detonateCocoon(c);
            continue;
          }
        }
        if (!c.stuck) {
          c.vel.y -= 24.0 * dt;
          c.pos.addScaledVector(c.vel, dt);
          const surf = mapManager.checkAttackSurfaceHit(c.pos.x, c.pos.y, c.pos.z, 1.1);
          if (surf.hit) {
            if (surf.type === 'water') {
              c.pos.y = 0.5;
            } else {
              c.pos.y = surf.y + 0.6;
            }
            c.vel.set(0, 0, 0);
            c.stuck = true;
            if (emitRemoteVfx && c.oid) {
              emitRemoteVfx({
                elem: 'venom',
                kind: 'stick_id',
                oid: c.oid,
                ox: Math.round(c.pos.x * 10) / 10,
                oy: Math.round(c.pos.y * 10) / 10,
                oz: Math.round(c.pos.z * 10) / 10
              });
            }
          }
          c.group.position.copy(c.pos);
          c.group.rotation.x += dt * 3.0;
          c.group.rotation.y += dt * 2.5;
        } else {
          // Yapışık koza neon yeşil nabız atar ve düşman yaklaşınca patlar!
          const pulse = 0.94 + Math.sin(elapsed * 5.0 + c.seed) * 0.1;
          c.group.scale.setScalar(pulse);
          if (!c.ignited && queryEntitiesInRadius) {
            const near = queryEntitiesInRadius(c.pos, vCfg.cocoonTriggerRadius);
            if (near.length > 0) {
              cocoons.splice(i, 1);
              detonateCocoon(c);
              continue;
            }
          }
        }
      }

      // ============================================================
      // YETENEK 4: BULAŞICI SIVI ASİT TOPU (Yakın Geçiş ~1.5x + Direkt Patlama ~3x)
      // ============================================================
      for (let i = acidOrbs.length - 1; i >= 0; i--) {
        const orb = acidOrbs[i];
        orb.age += dt;
        orb.vaporTimer += dt;
        let exploded = false;

        const subSteps = 3;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          orb.vel.y -= 18.0 * sDt; // Yerçekimi: top gittikçe alçalır!
          orb.pos.addScaledVector(orb.vel, sDt);

          // 1) Direkt çarpışma: hafif patlama + ~3x top çapı (12m) gaz & %15 yavaşlatma alanı!
          const directHit = queryEntityHitSphere
            ? queryEntityHitSphere(orb.pos.x, orb.pos.y, orb.pos.z, vCfg.acidOrbRadius)
            : null;
          const surfHit = directHit
            ? { hit: true, y: orb.pos.y, type: 'target' }
            : mapManager.checkAttackSurfaceHit(orb.pos.x, orb.pos.y, orb.pos.z, vCfg.acidOrbRadius * 0.85);

          if (surfHit.hit) {
            const impactPos = new THREE.Vector3(orb.pos.x, surfHit.y, orb.pos.z);
            spawnVenomBurstVisual(impactPos, vCfg.acidOrbBurstRadius * 0.72, false);
            spawnAcidVaporWisp(impactPos, 14, 4.5, 4.2);
            playVenomAcidPop();
            if (emitRemoteVfx) {
              emitRemoteVfx({
                elem: 'venom',
                kind: 'detonate_id',
                oid: orb.oid,
                ox: Math.round(impactPos.x * 10) / 10,
                oy: Math.round(impactPos.y * 10) / 10,
                oz: Math.round(impactPos.z * 10) / 10,
                rad: Math.round(vCfg.acidOrbBurstRadius * 10) / 10,
                col: 0x65a30d,
                p: 0.95
              });
            }

            if (directHit) {
              applyAcidOrbEffect(directHit, true, vCfg.acidOrbDirectDamage, 'BULAŞICI SIVI!');
              orb.hitTargets.add(directHit.id);
            }
            if (queryEntitiesInRadius) {
              const splash = queryEntitiesInRadius(impactPos, vCfg.acidOrbBurstRadius);
              splash.forEach(({ target }) => {
                if (target === directHit) return;
                applyAcidOrbEffect(target, false, vCfg.acidOrbAuraDamage, 'ASİT GAZI');
              });
            }
            exploded = true;
            break;
          }

          // 2) Yakın geçiş alanı (~1.5x top çapı = 6m): hedefe değmese bile %15 yavaşlatır + Dumanlı yapar!
          if (queryEntitiesInRadius) {
            const near = queryEntitiesInRadius(orb.pos, vCfg.acidOrbAuraRadius);
            for (let n = 0; n < near.length; n++) {
              const t = near[n].target;
              if (orb.hitTargets.has(t.id)) continue;
              orb.hitTargets.add(t.id);
              applyAcidOrbEffect(t, false, vCfg.acidOrbAuraDamage, 'ASİT BUHARI');
              spawnAcidVaporWisp(t.pos, 5, 2.5, 3.8);
            }
          }
        }

        if (exploded || orb.age > 5.0) {
          scene.remove(orb.group);
          orb.coreMat.dispose();
          orb.hazeMat.dispose();
          orb.auraMat.dispose();
          acidOrbs.splice(i, 1);
          continue;
        }

        orb.group.position.copy(orb.pos);
        orb.auraRing.rotation.z += dt * 3.5;
        if (orb.vaporTimer >= 0.024) {
          orb.vaporTimer = 0;
          spawnAcidVaporWisp(orb.pos, 2, 2.2, 3.4);
        }
      }

      // Yukarı tüten asit buharı havuzu güncellemesi (0 GC)
      let acidVaporDirty = false;
      for (let i = 0; i < ACID_VAPOR_POOL; i++) {
        const v = acidVapors[i];
        if (!v.active) continue;
        acidVaporDirty = true;
        v.life -= dt;
        if (v.life <= 0) {
          v.active = false;
          acidVaporDummy.scale.set(0, 0, 0);
          acidVaporDummy.updateMatrix();
          acidVaporInst.setMatrixAt(i, acidVaporDummy.matrix);
        } else {
          const prog = 1.0 - v.life / v.maxLife;
          v.pos.addScaledVector(v.vel, dt);
          v.vel.multiplyScalar(Math.max(0, 1 - dt * 1.4));
          const sc = v.baseScale * (0.65 + prog * 1.65) * Math.min(1.0, (v.life / v.maxLife) * 2.2);
          acidVaporDummy.position.copy(v.pos);
          acidVaporDummy.rotation.set(elapsed * v.rotSpeed, elapsed * 1.4 + i, 0);
          acidVaporDummy.scale.setScalar(sc);
          acidVaporDummy.updateMatrix();
          acidVaporInst.setMatrixAt(i, acidVaporDummy.matrix);
        }
      }
      if (acidVaporDirty) acidVaporInst.instanceMatrix.needsUpdate = true;

      // ============================================================
      // SABİT IŞIK HAVUZU + INSTANCED PATLAMA VE KIVILCIM GÜNCELLEMESİ
      // ============================================================
      for (let i = 0; i < burstLights.length; i++) {
        const bl = burstLights[i];
        if (bl.life <= 0) continue;
        bl.life = Math.max(0, bl.life - dt * bl.decaySpeed);
        bl.light.intensity = bl.life * bl.maxIntensity;
      }

      let burstDirty = false;
      for (let i = 0; i < BURST_POOL; i++) {
        const b = burstSlots[i];
        if (!b.active) continue;
        burstDirty = true;
        b.life -= dt * b.decaySpeed;
        if (b.life <= 0) {
          b.active = false;
          burstDummy.scale.set(0, 0, 0);
          burstDummy.updateMatrix();
          burstCoreInst.setMatrixAt(i, burstDummy.matrix);
          burstRingInst.setMatrixAt(i, burstDummy.matrix);
        } else {
          const prog = 1.0 - b.life;
          const ease = 1.0 - Math.pow(1.0 - prog, 3);
          const curR = 1.0 + b.targetRadius * ease;

          burstDummy.position.copy(b.pos);
          burstDummy.rotation.set(0, 0, 0);
          burstDummy.scale.setScalar(curR * 0.65);
          burstDummy.updateMatrix();
          burstCoreInst.setMatrixAt(i, burstDummy.matrix);
          burstCoreInst.setColorAt(i, burstColTmp.copy(coreBaseCol).multiplyScalar(b.life));

          burstDummy.position.set(b.pos.x, b.pos.y + 0.35, b.pos.z);
          burstDummy.scale.set(curR, 1, curR);
          burstDummy.updateMatrix();
          burstRingInst.setMatrixAt(i, burstDummy.matrix);
          burstRingInst.setColorAt(i, burstColTmp.copy(ringBaseCol).multiplyScalar(b.life));
        }
      }
      if (burstDirty) {
        burstCoreInst.instanceMatrix.needsUpdate = true;
        burstRingInst.instanceMatrix.needsUpdate = true;
        if (burstCoreInst.instanceColor) burstCoreInst.instanceColor.needsUpdate = true;
        if (burstRingInst.instanceColor) burstRingInst.instanceColor.needsUpdate = true;
      }

      let sparkDirty = false;
      for (let i = 0; i < SPARK_POOL; i++) {
        const sp = sparkSlots[i];
        if (!sp.active) continue;
        sparkDirty = true;
        sp.life -= dt * 1.8;
        if (sp.life <= 0) {
          sp.active = false;
          sparkDummy.scale.set(0, 0, 0);
          sparkDummy.updateMatrix();
          burstSparkInst.setMatrixAt(i, sparkDummy.matrix);
        } else {
          sp.vel.y -= 24.0 * dt;
          sp.pos.addScaledVector(sp.vel, dt);
          sparkDummy.position.copy(sp.pos);
          sparkDummy.rotation.set(elapsed * 6 + i, elapsed * 8, 0);
          sparkDummy.scale.setScalar(sp.baseScale * Math.min(1.0, sp.life * 1.4));
          sparkDummy.updateMatrix();
          burstSparkInst.setMatrixAt(i, sparkDummy.matrix);
        }
      }
      if (sparkDirty) {
        burstSparkInst.instanceMatrix.needsUpdate = true;
      }

      return {
        showChargeBar,
        isMaxed,
        isArmedBlink,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        barColorOverride,
        slot1CooldownRatio: 0,
        slot2CooldownRatio: state.s3Cooldown > 0 ? state.s3Cooldown / 7.5 : 0,
        slot3CooldownRatio: 0,
        slot4CooldownRatio: state.acidCooldown / Math.max(0.1, vCfg.acidOrbCooldown)
      };
    }

    return {
      canSwitchAbility,
      shouldSuppressRightClickZoom,
      onSelect,
      onDeselect,
      onAbilityChange,
      onFirePress,
      onFireRelease,
      onRightClickPress,
      onRightClickRelease,
      onPause,
      update
    };
  }
};