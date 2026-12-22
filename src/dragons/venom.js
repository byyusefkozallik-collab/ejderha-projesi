import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { envState } from '../core/environment.js';
import {
  audio,
  playVenomChainPop,
  playVenomSmokeBurst
} from '../core/audio.js';

const DRAGON_REF_RADIUS = 11.0; // Ejderha yarıçapı referansı (Yerde 1x = 11m, Havada 2x = 22m)
const MAX_GAS_NODES = 72;

export const venomDragonDef = {
  id: 'venom',
  name: 'Zehir Ejderhası',
  subtitle: 'Zehirli Gaz · Yeşil Alev · Duman Formu',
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
      name: 'Zehirli Gaz',
      title: 'Basılı tut: Gaz barını doldur, bırakınca püskürt (değen hedef 10 sn Dumanlı kalır).'
    },
    slot2: {
      icon: '🔥',
      name: 'Yeşil Alev',
      title: 'Basılı tut: Direkt dar yeşil alev püskürtür (%80 menzil) — Dumanlı hedefleri ve gazı patlatır!'
    },
    slot3: {
      icon: '💨',
      name: 'Duman Formu',
      title: 'Basılı tut: Duman örtüsü +%15 hız. %100 olunca 1.5-6.0 sn arası patlar (Hava 2x / Yer 1x).'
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
      queryEntityHitRay,
      queryEntitiesInRadius,
      dealEntityDamage,
      playerEntity
    } = ctx;
    let venomFlameDamageTimer = 0.0;
    let venomCloudTickTimer = 0.0;
    let venomCoatTouchTimer = 0.0;
    const { dragonRoot, extraGroup, mouthChargeCore, mouthLight, flight, visualState } = dragonSys;

    const state = {
      // Yetenek 1: Sadece Zehirli Gaz ('IDLE_GAS' | 'CHARGING_GAS' | 'SPRAYING_GAS' | 'COOLDOWN')
      s1Phase: 'IDLE_GAS',
      s1ChargeTime: 0.0,
      maxGasChargeTime: 2.0,
      gasChargeRatio: 0.0,
      sprayRemaining: 0.0,
      sprayTotal: 1.0,
      cooldownRemaining: 0.0,
      cooldownTotal: 4.0,
      gasSpawnTimer: 0.0,
      popAudioTimer: 0.0,

      // Yetenek 2: Yeşil Alev (Alev Ejderhası 2. yeteneği gibi direkt püskürtme, %80 menzil & dar saçılma)
      isBreathingFlame: false,

      // Yetenek 3: Duman Formu ('IDLE' | 'CHARGING' | 'ARMED')
      s3Phase: 'IDLE',
      smokeCharge: 0.0,       // 0..1 (%0 - %100)
      maxSmokeChargeTime: 4.4, // 2 kat yavaş dolum
      armTimer: 0.0,          // 0..6.0 sn
      releaseQueued: false,
      s3Cooldown: 0.0,
      smokeTrailTimer: 0.0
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

    // --- ZEHİRLİ GAZ DÜĞÜMLERİ (gasNodes[]) ---
    const gasNodes = [];
    const gasGeo = new THREE.DodecahedronGeometry(1.0, 1);

    function spawnGasNode(origin, dir) {
      if (gasNodes.length >= MAX_GAS_NODES) {
        const oldest = gasNodes.shift();
        scene.remove(oldest.mesh);
        oldest.mat.dispose();
      }

      const isRainy = envState.rainIntensity > 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isRainy ? 0x15803d : 0x22c55e,
        transparent: true,
        opacity: isRainy ? 0.58 : 0.46,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(gasGeo, mat);
      const spawnPos = origin.clone().addScaledVector(dir, 3.2);
      spawnPos.x += (Math.random() - 0.5) * 1.6;
      spawnPos.y += (Math.random() - 0.5) * 1.2;
      spawnPos.z += (Math.random() - 0.5) * 1.6;
      mesh.position.copy(spawnPos);

      const radius = 2.6 + Math.random() * 1.1;
      mesh.scale.setScalar(0.4);
      scene.add(mesh);

      gasNodes.push({
        mesh,
        mat,
        pos: spawnPos,
        vel: dir.clone().multiplyScalar(22.0),
        y0: spawnPos.y,
        radius,
        age: 0,
        maxLife: 14.0,
        baseOpacity: isRainy ? 0.58 : 0.46,
        ignited: false,
        igniteTimer: 0,
        seed: Math.random() * 20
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
        const onFlat = groundH > 34 || Math.abs(groundH - 2.45) < 0.35;
        emitWorldImpact({
          pos: { x: origin.x, y: groundH, z: origin.z },
          radius: node.radius * 1.45,
          element: 'venom',
          intensity: 0.95,
          kind: 'chain',
          hitType: onFlat ? 'bridge' : 'terrain',
          onFlatSurface: onFlat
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

      // Bonus etkileşim: Menzildeki Yetenek 1 gaz düğümlerini domino patlat
      igniteNearbyGasNodes(origin, radius + 6.0, 0.04, 0.1);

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
        const onFlat = groundH > 34 || Math.abs(groundH - 2.45) < 0.35;
        emitWorldImpact({
          pos: { x: origin.x, y: groundH, z: origin.z },
          radius,
          element: 'venom',
          intensity: grounded ? 1.25 : 1.65,
          kind: 'nova',
          hitType: onFlat ? 'bridge' : 'terrain',
          onFlatSurface: onFlat
        });
      }

      state.s3Phase = 'IDLE';
      state.smokeCharge = 0.0;
      state.armTimer = 0.0;
      state.releaseQueued = false;
      state.s3Cooldown = 2.0;
      visualState.speedMultiplier = 1.0;
      visualState.smokeFormActive = false;
      visualState.bodyGlowColor = null;
      visualState.bodyGlowIntensity = 0.0;
      smokeShroudGroup.visible = false;
    }

    function stopVenomAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.venomGasGain) audio.venomGasGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.venomFlameGain) audio.venomFlameGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.venomSmokeGain) audio.venomSmokeGain.gain.setTargetAtTime(0, t, 0.05);
    }

    // 3. Yetenek (Duman Formu) aktifken diğer slotlara geçiş KİLİTLİDİR
    function canSwitchAbility(nextSlot) {
      if (nextSlot !== 3 && (state.s3Phase !== 'IDLE' || state.smokeCharge > 0.02)) {
        return false;
      }
      return true;
    }

    function onSelect() {
      state.isBreathingFlame = false;
      state.s3Phase = 'IDLE';
      state.smokeCharge = 0;
      state.armTimer = 0;
      state.releaseQueued = false;
      smokeShroudGroup.visible = false;
      visualState.speedMultiplier = 1.0;
      visualState.smokeFormActive = false;
    }

    function onDeselect() {
      if (state.s1Phase === 'CHARGING_GAS') state.s1Phase = 'IDLE_GAS';
      state.isBreathingFlame = false;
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
      if (nextSlot !== 1 && state.s1Phase === 'CHARGING_GAS') {
        state.s1Phase = 'IDLE_GAS';
        state.s1ChargeTime = 0;
      }
      if (nextSlot !== 2) {
        state.isBreathingFlame = false;
      }
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        if (state.s1Phase === 'IDLE_GAS') {
          state.s1Phase = 'CHARGING_GAS';
          state.s1ChargeTime = 0;
        }
      } else if (activeAbility === 2) {
        // Yetenek 2: Yeşil Alev — Alev Ejderhası 2. yeteneği gibi basılı tutunca direkt çıkar!
        state.isBreathingFlame = true;
      } else if (activeAbility === 3) {
        // Yetenek 3: Duman Formu
        if (state.s3Cooldown > 0) return;
        if (state.s3Phase === 'IDLE') {
          state.s3Phase = 'CHARGING';
        }
      }
    }

    function onFireRelease(activeAbility) {
      if (activeAbility === 1) {
        if (state.s1Phase === 'CHARGING_GAS') {
          const c = THREE.MathUtils.clamp(state.s1ChargeTime / state.maxGasChargeTime, 0, 1);
          if (c >= 0.12) {
            state.gasChargeRatio = c;
            state.sprayTotal = c * 4.5; // Ne kadar doldurduysan o kadar süre püskürtüp boşalır
            state.sprayRemaining = state.sprayTotal;
            state.s1Phase = 'SPRAYING_GAS';
          } else {
            state.s1Phase = 'IDLE_GAS';
          }
          state.s1ChargeTime = 0;
        }
      } else if (activeAbility === 2) {
        state.isBreathingFlame = false;
      } else if (activeAbility === 3) {
        if (state.s3Phase === 'CHARGING') {
          state.s3Phase = 'IDLE';
        } else if (state.s3Phase === 'ARMED') {
          if (state.armTimer >= 1.5) {
            triggerSmokeBurst();
          } else {
            state.releaseQueued = true;
          }
        }
      }
    }

    function onPause() {
      if (state.s1Phase === 'CHARGING_GAS') state.s1Phase = 'IDLE_GAS';
      state.isBreathingFlame = false;
      if (state.s3Phase === 'CHARGING') state.s3Phase = 'IDLE';
      stopVenomAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const coreBaseCol = new THREE.Color(0xa3e635);
    const ringBaseCol = new THREE.Color(0x22c55e);

    function update(dt, elapsed, keys, activeAbility) {
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      if (state.s3Cooldown > 0) state.s3Cooldown = Math.max(0, state.s3Cooldown - dt);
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
      // YETENEK 1: SADECE ZEHİRLİ GAZ (DOLDUR -> BIRAKINCA BOŞALT -> COOLDOWN)
      // ============================================================
      if (state.s1Phase === 'CHARGING_GAS') {
        state.s1ChargeTime = Math.min(state.maxGasChargeTime, state.s1ChargeTime + dt);
        chargeRatio = state.s1ChargeTime / state.maxGasChargeTime;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed ? 'GAZ DOLU (BIRAK)' : 'ZEHİRLİ GAZ ŞARJI';
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.35 + chargeRatio * 0.7);
        mouthLight.intensity = 6 + chargeRatio * 14;
      } else if (state.s1Phase === 'SPRAYING_GAS') {
        state.sprayRemaining = Math.max(0, state.sprayRemaining - dt);
        chargeRatio = state.sprayRemaining / Math.max(0.01, state.sprayTotal);
        showChargeBar = true;
        isMaxed = true;
        chargeLabel = 'GAZ PÜSKÜRTÜLÜYOR';
        chargeValueText = `${state.sprayRemaining.toFixed(1)}s`;

        visualState.jawOpenTarget = 0.55;
        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.65 + Math.sin(elapsed * 24) * 0.12);
        mouthLight.intensity = 16;

        state.gasSpawnTimer += dt;
        if (state.gasSpawnTimer >= 0.13) {
          state.gasSpawnTimer = 0;
          spawnGasNode(tmpMouthPos, tmpAimDir);
        }

        if (audio.started && !audio.muted && audio.ctx && audio.venomGasGain) {
          const t = audio.ctx.currentTime;
          audio.venomGasFilter.frequency.setTargetAtTime(920 + Math.sin(elapsed * 12) * 180, t, 0.05);
          audio.venomGasGain.gain.setTargetAtTime(0.085, t, 0.05);
        }

        if (state.sprayRemaining <= 0) {
          state.cooldownTotal = Math.max(1.2, state.gasChargeRatio * 4.0);
          state.cooldownRemaining = state.cooldownTotal;
          state.s1Phase = 'COOLDOWN';
          if (audio.started && audio.ctx && audio.venomGasGain) {
            audio.venomGasGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
          }
        }
      } else if (state.s1Phase === 'COOLDOWN') {
        state.cooldownRemaining = Math.max(0, state.cooldownRemaining - dt);
        if (state.cooldownRemaining <= 0) {
          state.s1Phase = 'IDLE_GAS';
        }
      }

      if (state.s1Phase !== 'SPRAYING_GAS' && audio.started && audio.ctx && audio.venomGasGain) {
        audio.venomGasGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
      }

      // ============================================================
      // YETENEK 2: YEŞİL ALEV (DİREKT PÜSKÜRTME · %80 MENZİL · DAR SAÇILMA)
      // ============================================================
      const activelyBreathingFlame = state.isBreathingFlame && activeAbility === 2 && keys.KeyF;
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
          if (activeAbility === 3 || state.s3Phase === 'CHARGING') {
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
        if (!activelyBreathingFlame) {
          visualState.bodyGlowColor = null;
          if (state.s1Phase !== 'CHARGING_GAS' && state.s1Phase !== 'SPRAYING_GAS') {
            visualState.bodyGlowIntensity = 0.0;
            visualState.jawOpenTarget = 0.0;
            mouthChargeCore.visible = false;
            mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, dt * 12);
          }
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
              t.entity.applyPoison(1);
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
        node.vel.multiplyScalar(Math.max(0, 1 - dt * 2.8));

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
        node.mat.opacity = node.baseOpacity * fade;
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
        slot1CooldownRatio: state.s1Phase === 'COOLDOWN' ? state.cooldownRemaining / Math.max(0.1, state.cooldownTotal) : 0,
        slot3CooldownRatio: state.s3Cooldown > 0 ? state.s3Cooldown / 2.0 : 0
      };
    }

    return {
      canSwitchAbility,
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