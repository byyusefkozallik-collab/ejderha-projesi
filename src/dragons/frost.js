import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { envState } from '../core/environment.js';
import {
  audio,
  playFrostChime,
  playFrostSpearLaunch,
  playFrostShatter,
  playBlizzardBurst
} from '../core/audio.js';

const DRAGON_REF_RADIUS = 11.0; // Ejderha kanat yarıçapı referansı (3x = 33m, 4x = 44m)
const MAX_ACTIVE_STALAGMITES = 28;
const MAX_WATER_ICE_CHUNKS = 24;

export const frostDragonDef = {
  id: 'frost',
  name: 'Buz Ejderhası',
  subtitle: 'Buz Mızrağı & Kar Fırtınası',
  theme: {
    scalePalette: {
      bg: '#1c3b57',
      scaleCenter: '#d8f3ff',
      scaleMid: '#5ca9d6',
      scaleEdge: '#eefaff',
      roughBg: '#7a8a99',
      roughScale: '#34495e'
    },
    metalness: 0.18,
    roughness: 0.34,
    metalColor: 0xdcf4ff,
    hornColor: 0x9bd7f2,
    eyeColor: 0x7df9ff,
    gapBaseColor: 0x0e2c44,
    hasChestCore: true,
    chestCoreColor: 0x38bdf8,
    hasWingCrystals: true,
    wingCrystalColor: 0xd6f6ff,
    wingCrystalEmissive: 0x38bdf8,
    wingBase: 0x2d6d96,
    wingSubsurface: 0x7dd3fc,
    wingGlowBoost: 0.16,
    wingVeinIntensity: 0.12,
    wingOpacity: 0.78,
    glowColorLow: 0x0284c7,
    glowColorHigh: 0xbae6fd,
    nightGlowIntensity: 0.28, // Gece modunda hafif camgöbeği parıltı
    trailColor: 0xbfefff,
    mouthCoreColor: 0xf0fbff,
    mouthAuraColor: 0x38bdf8,
    mouthLightColor: 0x7dd3fc,
    previewKeyColor: 0xe6f7ff,
    previewRimColor: 0x38bdf8,
    previewGapEmissive: 0x38bdf8,
    previewGapIntensity: 0.8,
    hudAccent: '#38bdf8',
    hudGlow: 'rgba(56, 189, 248, 0.42)',
    hudBarGradient: 'linear-gradient(90deg, #0284c7, #38bdf8, #e0f2fe)',
    slot1: {
      icon: '❄️',
      name: 'Buz Mızrağı',
      title: '0 mızrakta basılı tut: Depola (1-4). Hazırken F ile seri fırlat.'
    },
    slot2: {
      icon: '🌨️',
      name: 'Kar Fırtınası',
      title: 'Basılı tut (%100): Havada 3x (+3 Donma) / Yerde 4x (FULL Donma & Kırılma) fırtına patlar.'
    }
  },

  createController(ctx) {
    const {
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
      queryEntityHitSphere,
      queryEntitiesInRadius,
      dealEntityDamage
    } = ctx;
    const { dragonRoot, extraGroup, mouthChargeCore, mouthLight, flight, visualState } = dragonSys;

    // 200 birimlik ağır şarj hissi (Alev/Yıldırım'ın 2.0 sn barına göre ~3.6-3.8 sn)
    const state = {
      // Yetenek 1: Buz Mızrağı
      isChargingSpears: false,
      spearChargeTime: 0.0,
      maxSpearChargeTime: 3.6, // Mızrak başına 0.9 sn
      storedSpears: 0,
      lastChimeStep: 0,
      fireCooldown: 0.0,

      // Yetenek 2: Kar Fırtınası
      isChargingBlizzard: false,
      blizzardChargeTime: 0.0,
      maxBlizzardChargeTime: 3.8,
      blizzardCooldown: 0.0,

      // Efekt sayaçları
      mouthMistTimer: 0.0,
      inwardPullTimer: 0.0
    };

    // --- EJDERHA SIRT/KANAT KENARLARINDA YÜZEN 4 BUZ MIZRAĞI ---
    const floatingGroup = new THREE.Group();
    extraGroup.add(floatingGroup);

    const spearCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xdcf7ff,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.9
    });
    const spearCoreMat = new THREE.MeshBasicMaterial({ color: 0xf4fcff });

    function buildIceSpearMesh(scale = 1.0) {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.06 * scale, 3.4 * scale, 6), spearCrystalMat);
      shaft.rotation.x = Math.PI / 2;
      grp.add(shaft);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 1.35 * scale, 5), spearCoreMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 2.25 * scale;
      grp.add(tip);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 0.95 * scale, 5), spearCrystalMat);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -2.1 * scale;
      grp.add(tail);

      return grp;
    }

    const floatingSlots = [
      new THREE.Vector3(-2.45, 1.55, 0.35),
      new THREE.Vector3(2.45, 1.55, 0.35),
      new THREE.Vector3(-3.85, 1.15, -1.25),
      new THREE.Vector3(3.85, 1.15, -1.25)
    ];
    const floatingSpears = floatingSlots.map((pos) => {
      const mesh = buildIceSpearMesh(0.82);
      mesh.position.copy(pos);
      mesh.visible = false;
      floatingGroup.add(mesh);
      return { mesh, basePos: pos.clone() };
    });

    // --- AKTİF UÇAN MIZRAKLAR, SARKITLAR VE SUDAKİ BUZ KÜMELERİ ---
    const iceSpears = [];
    const iceStalagmites = [];
    const waterIceChunks = [];
    const blizzardWaves = [];

    const stalagmiteGeo = new THREE.ConeGeometry(0.75, 1.0, 5);
    stalagmiteGeo.translate(0, 0.5, 0);
    const stalagmiteMat = new THREE.MeshStandardMaterial({
      color: 0xcbeeff,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9
    });

    const iceChunkGeo = new THREE.DodecahedronGeometry(1.0, 0);

    // Ağızdan sürekli dökülen hafif soğuk buhar + Kar Fırtınası kar taneleri (InstancedMesh Havuzu)
    const SNOW_POOL = 260;
    const snowInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({
        color: 0xe6f8ff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      SNOW_POOL
    );
    snowInst.frustumCulled = false;
    scene.add(snowInst);

    const snowParticles = [];
    const snowDummy = new THREE.Object3D();
    for (let i = 0; i < SNOW_POOL; i++) {
      snowDummy.scale.set(0, 0, 0);
      snowDummy.updateMatrix();
      snowInst.setMatrixAt(i, snowDummy.matrix);
      snowParticles.push({
        active: false,
        life: 0,
        maxLife: 1.0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        center: new THREE.Vector3(),
        swirlSpeed: 0,
        scale: 1.0
      });
    }
    let snowWriteIdx = 0;

    function spawnSnowParticle(pos, vel, maxLife, scale, swirlCenter = null, swirlSpeed = 0) {
      const idx = snowWriteIdx;
      snowWriteIdx = (snowWriteIdx + 1) % SNOW_POOL;
      const p = snowParticles[idx];
      p.active = true;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.scale = scale;
      p.swirlSpeed = swirlSpeed;
      if (swirlCenter) p.center.copy(swirlCenter);
    }

    function spawnStalagmiteCluster(origin, hitType) {
      const count = 5 + Math.floor(Math.random() * 3); // 5-7 adet sivri buz sarkıtı
      for (let i = 0; i < count; i++) {
        // Üst sınırı koru (en eskiyi kaldır)
        if (iceStalagmites.length >= MAX_ACTIVE_STALAGMITES) {
          const oldest = iceStalagmites.shift();
          scene.remove(oldest.mesh);
        }

        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
        const dist = i === 0 ? 0.2 : 1.0 + Math.random() * 2.4;
        const mesh = new THREE.Mesh(stalagmiteGeo, stalagmiteMat);
        mesh.position.set(origin.x + Math.cos(ang) * dist, origin.y - 0.15, origin.z + Math.sin(ang) * dist);
        mesh.rotation.set(
          (Math.random() - 0.5) * 0.65,
          Math.random() * Math.PI * 2,
          (Math.random() - 0.5) * 0.65
        );

        const targetH = (i === 0 ? 4.8 : 2.6) + Math.random() * 2.5;
        const targetR = (i === 0 ? 1.15 : 0.72) + Math.random() * 0.45;
        mesh.scale.set(targetR, 0.05, targetR);
        scene.add(mesh);

        iceStalagmites.push({
          mesh,
          targetH,
          targetR,
          age: 0,
          riseTime: 0.12 + Math.random() * 0.08, // ~0.1-0.2 sn içinde yükselir
          maxLife: 6.2 + Math.random() * 1.8     // ~6-8 sn sonra eriyerek kaybolur
        });
      }

      spawnSurfaceParticles(origin, 14, 0xbfefff, 1.3);
      const onFlat = hitType === 'bridge' || hitType === 'stone';
      emitWorldImpact({
        pos: { x: origin.x, y: origin.y, z: origin.z },
        radius: 4.5,
        element: 'frost',
        intensity: 1.0,
        kind: 'burst',
        hitType,
        onFlatSurface: onFlat
      });
    }

    function spawnWaterIceCluster(origin) {
      const count = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        if (waterIceChunks.length >= MAX_WATER_ICE_CHUNKS) {
          const oldest = waterIceChunks.shift();
          scene.remove(oldest.mesh);
        }
        const mesh = new THREE.Mesh(iceChunkGeo, stalagmiteMat);
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.6;
        const dist = 0.6 + Math.random() * 2.8;
        const baseScale = 0.7 + Math.random() * 0.75;
        mesh.position.set(origin.x + Math.cos(ang) * dist, 0.18, origin.z + Math.sin(ang) * dist);
        mesh.scale.set(baseScale * 1.35, baseScale * 0.45, baseScale * 1.2);
        mesh.rotation.set(Math.random(), Math.random() * Math.PI, Math.random());
        scene.add(mesh);

        waterIceChunks.push({
          mesh,
          baseScale,
          driftX: (Math.random() - 0.5) * 1.2,
          driftZ: (Math.random() - 0.5) * 1.2,
          seed: Math.random() * 20,
          age: 0,
          maxLife: 6.5 + Math.random() * 1.5
        });
      }
      spawnWaterSteam(origin, 1.15, 8, 0xd8f3ff, false);
    }

    function launchOneIceSpear() {
      if (state.storedSpears <= 0) return;

      const slotIdx = state.storedSpears - 1;
      state.storedSpears--;
      state.fireCooldown = 0.18; // ~0.15-0.20 sn seri atış aralığı

      // Yüzen mızrağın dünya konumundan başlayıp ileri fırlat
      const startPos = new THREE.Vector3();
      dragonRoot.updateMatrixWorld(true);
      floatingSpears[slotIdx].mesh.getWorldPosition(startPos);

      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const spearMesh = buildIceSpearMesh(1.15);
      spearMesh.position.copy(startPos);
      spearMesh.lookAt(startPos.clone().add(aimDir));

      const light = new THREE.PointLight(0x7dd3fc, 16, 36, 1.5);
      spearMesh.add(light);
      scene.add(spearMesh);

      iceSpears.push({
        group: spearMesh,
        pos: startPos.clone(),
        vel: aimDir.clone().multiplyScalar(215),
        age: 0,
        trailTimer: 0
      });

      visualState.spitAnimTimer = 0.22;
      playFrostSpearLaunch();
    }

    function triggerBlizzardBurst() {
      const grounded = flight.isGrounded;
      const radius = DRAGON_REF_RADIUS * (grounded ? 4.0 : 3.0); // Yerde 4x (44m), Havada 3x (33m)
      const origin = dragonRoot.position.clone();

      // Görsel yaylanma: kanatlar sonuna kadar açılır
      visualState.wingFoldAmount = 0.0;
      visualState.neckTuckAmount = 0.0;
      visualState.tailCurlAmount = 0.0;
      visualState.wingBurstBounce = 1.0;

      // Dönen yoğun kar taneleri
      const flakeCount = grounded ? 110 : 85;
      for (let i = 0; i < flakeCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const speed = radius * (0.45 + Math.random() * 0.65);
        const startPos = origin.clone().add(
          new THREE.Vector3(Math.cos(ang) * 2.5, (Math.random() - 0.35) * 4.0, Math.sin(ang) * 2.5)
        );
        const vel = new THREE.Vector3(
          Math.cos(ang) * speed,
          (Math.random() - 0.3) * 14.0,
          Math.sin(ang) * speed
        );
        spawnSnowParticle(startPos, vel, 1.8 + Math.random() * 1.4, 0.9 + Math.random() * 1.3, origin, 2.8);
      }

      // Karlı mavi sis dalgası ve yarı saydam halka katmanları
      const waveGroup = new THREE.Group();
      waveGroup.position.copy(origin);

      const domeMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 14), domeMat);
      waveGroup.add(domeMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe0f7ff,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.68, 1.0, 32), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      waveGroup.add(ringMesh);

      const burstLight = new THREE.PointLight(0x7dd3fc, 55, radius * 2.4, 1.4);
      waveGroup.add(burstLight);
      scene.add(waveGroup);

      blizzardWaves.push({
        group: waveGroup,
        domeMesh,
        domeMat,
        ringMesh,
        ringMat,
        light: burstLight,
        targetRadius: radius,
        age: 0,
        maxLife: 1.9
      });

      // Kar Fırtınası (%100 Tam Şarjlı Alan Saldırısı):
      // Havada direkt 3 Buz Oku eşdeğeri (+3 Donma), yerde bufflı 4x halinde direkt FULL etki (5/5 Donma + Kırılma)!
      if (queryEntitiesInRadius && dealEntityDamage) {
        const cfg = COMBAT_CONFIG.dragons.frost;
        const baseDmg = grounded ? cfg.stormGroundDamage : cfg.stormAirDamage;
        const chillToApply = grounded ? cfg.stormGroundChillStacks : cfg.stormAirChillStacks;
        const hits = queryEntitiesInRadius(origin, radius);
        hits.forEach(({ target, dist }) => {
          const falloff = Math.max(0.55, 1.0 - (dist / (radius + target.radius)) * 0.45);
          if (target.entity && target.entity.alive) {
            target.entity.applyChill(chillToApply);
            const isShatter = target.entity.statuses.chillStacks >= cfg.shatterMinStacks;
            dealEntityDamage(target, {
              amount: baseDmg * falloff,
              element: 'frost',
              tag: grounded ? 'TAM DONMA!' : (isShatter ? 'KIRILMA!' : 'FIRTINA (+3)')
            });
          }
        });
      }

      // Yüzey / Su / Hava Durumu Etkileşimleri
      const groundH = mapManager.getLandingSupportHeight(origin.x, origin.y, origin.z);
      const distToSurface = origin.y - Math.max(0, groundH);

      if (groundH <= 0.1 && origin.y < radius * 0.95) {
        // Suya yakın kullanım: soğuk beyaz sis ve buzlanma halkaları
        spawnWaterSteam(new THREE.Vector3(origin.x, 0.2, origin.z), radius * 0.08, 18, 0xe0f4ff, false);
        spawnWaterIceCluster(new THREE.Vector3(origin.x, 0, origin.z));
      } else if (distToSurface <= radius * 1.1) {
        const onFlat = groundH > 34 || Math.abs(groundH - 2.45) < 0.35;
        emitWorldImpact({
          pos: { x: origin.x, y: groundH, z: origin.z },
          radius,
          element: 'frost',
          intensity: grounded ? 1.8 : 1.35,
          kind: 'nova',
          hitType: onFlat ? 'bridge' : 'terrain',
          onFlatSurface: onFlat
        });
      }

      // Yağmurlu havada etki alanında yağmuru geçici olarak kara çevir
      if (envState.rainIntensity > 0) {
        envSys.addWeatherZone({ x: origin.x, z: origin.z, radius, duration: 9.0, type: 'snow' });
      }

      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
      state.blizzardCooldown = 1.5;
      playBlizzardBurst();
    }

    function stopFrostAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.frostHumGain) audio.frostHumGain.gain.setTargetAtTime(0, t, 0.06);
      if (audio.frostVacuumGain) audio.frostVacuumGain.gain.setTargetAtTime(0, t, 0.06);
    }

    function onSelect() {
      floatingGroup.visible = true;
      state.isChargingSpears = false;
      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
    }

    function onDeselect() {
      floatingGroup.visible = false;
      state.isChargingSpears = false;
      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
      visualState.wingFoldAmount = 0;
      visualState.neckTuckAmount = 0;
      visualState.tailCurlAmount = 0;
      visualState.chestEmissive = 0;
      stopFrostAudio();
    }

    function onAbilityChange(nextSlot) {
      // Depolanmış mızraklar (storedSpears) slot değiştirince KORUNUR!
      if (nextSlot === 2) {
        if (state.isChargingSpears) {
          state.isChargingSpears = false;
          state.spearChargeTime = 0;
        }
      } else {
        if (state.isChargingBlizzard) {
          state.isChargingBlizzard = false;
          state.blizzardChargeTime = 0;
        }
      }
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        if (state.storedSpears > 0) {
          // Hazır mızrak varken her F basışında 1 mızrak fırlat
          if (state.fireCooldown <= 0) {
            launchOneIceSpear();
          }
        } else {
          // 0 mızrak varken F basılı tutmak şarjı başlatır
          state.isChargingSpears = true;
          state.spearChargeTime = 0;
          state.lastChimeStep = 0;
        }
      } else {
        if (state.blizzardCooldown <= 0 && !state.isChargingBlizzard) {
          state.isChargingBlizzard = true;
          state.blizzardChargeTime = 0;
        }
      }
    }

    function onFireRelease(activeAbility) {
      if (activeAbility === 1) {
        if (state.isChargingSpears) {
          // Bırakıldığında fırlatmaz; dolan mızrak sayısı (%25 eşikler) elde hazır bekler
          const ratio = THREE.MathUtils.clamp(state.spearChargeTime / state.maxSpearChargeTime, 0, 1);
          const count = Math.floor(ratio / 0.25 + 0.0001);
          state.storedSpears = Math.min(4, count);
          state.isChargingSpears = false;
          state.spearChargeTime = 0;
        }
      } else {
        if (state.isChargingBlizzard) {
          const ratio = state.blizzardChargeTime / state.maxBlizzardChargeTime;
          if (ratio >= 0.995) {
            triggerBlizzardBurst();
          } else {
            // %100 olmadan bırakılırsa iptal olur
            state.isChargingBlizzard = false;
            state.blizzardChargeTime = 0;
          }
        }
      }
    }

    function onPause() {
      state.isChargingSpears = false;
      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
      stopFrostAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();

    function update(dt, elapsed, keys, activeAbility) {
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      if (state.fireCooldown > 0) state.fireCooldown = Math.max(0, state.fireCooldown - dt);
      if (state.blizzardCooldown > 0) state.blizzardCooldown = Math.max(0, state.blizzardCooldown - dt);

      // Ağızdan sürekli dökülen hafif soğuk buhar parçacıkları
      state.mouthMistTimer += dt;
      if (state.mouthMistTimer > 0.09) {
        state.mouthMistTimer = 0;
        spawnSnowParticle(
          tmpMouthPos,
          new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            -1.4 - Math.random() * 1.2,
            (Math.random() - 0.5) * 2.2
          ),
          0.65,
          0.45
        );
      }

      let showChargeBar = false;
      let chargeRatio = 0;
      let isMaxed = false;
      let chargeLabel = '';
      let chargeValueText = '';

      // --- YETENEK 1: BUZ MIZRAĞI ŞARJI ---
      let displaySpearCount = state.storedSpears;
      if (state.isChargingSpears) {
        state.spearChargeTime = Math.min(state.maxSpearChargeTime, state.spearChargeTime + dt);
        chargeRatio = state.spearChargeTime / state.maxSpearChargeTime;
        const step = Math.min(4, Math.floor(chargeRatio / 0.25 + 0.0001));
        displaySpearCount = step;

        if (step > state.lastChimeStep) {
          for (let s = state.lastChimeStep + 1; s <= step; s++) {
            playFrostChime(s);
          }
          state.lastChimeStep = step;
        }

        showChargeBar = true;
        isMaxed = step === 4;
        chargeLabel = step === 4 ? 'MIZRAKLAR DOLU (BIRAK)' : `BUZ MIZRAĞI (${step}/4)`;
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        mouthChargeCore.visible = true;
        mouthChargeCore.scale.setScalar(0.35 + chargeRatio * 0.75);
        mouthLight.intensity = 6 + chargeRatio * 16;
      }

      // Yüzen buz mızraklarını güncelle (1-4 adet)
      for (let i = 0; i < 4; i++) {
        const fs = floatingSpears[i];
        const visible = i < displaySpearCount;
        fs.mesh.visible = visible;
        if (visible) {
          fs.mesh.position.set(
            fs.basePos.x,
            fs.basePos.y + Math.sin(elapsed * 3.4 + i * 1.4) * 0.24,
            fs.basePos.z
          );
          fs.mesh.rotation.z = Math.sin(elapsed * 2.1 + i) * 0.08;
        }
      }

      // Göğüs çekirdeği parlaklığı: N < 4 için 0.25*N; N = 4 için 1.0 + 0.35*sin(6t)
      if (displaySpearCount >= 4) {
        visualState.chestEmissive = 1.0 + 0.35 * Math.sin(elapsed * 6.0);
      } else {
        visualState.chestEmissive = 0.25 * displaySpearCount;
      }
      visualState.bodyGlowIntensity = displaySpearCount * 0.14;

      // 3-4 mızrakta devreye giren yüksek frekanslı kristal uğultusu
      if (audio.started && !audio.muted && audio.ctx && audio.frostHumGain) {
        const humTarget = displaySpearCount >= 3 ? (displaySpearCount === 4 ? 0.042 : 0.022) : 0.0;
        audio.frostHumGain.gain.setTargetAtTime(humTarget, audio.ctx.currentTime, 0.08);
      }

      // --- YETENEK 2: KAR FIRTINASI ŞARJI (Kanat Kasılması + Mızrak Başına +%5 Hız) ---
      if (state.isChargingBlizzard) {
        const speedBonus = 1.0 + state.storedSpears * 0.05;
        state.blizzardChargeTime = Math.min(state.maxBlizzardChargeTime, state.blizzardChargeTime + dt * speedBonus);
        chargeRatio = state.blizzardChargeTime / state.maxBlizzardChargeTime;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;

        const scaleTag = flight.isGrounded ? '4x YER' : '3x HAVA';
        const bonusTag = state.storedSpears > 0 ? ` (+%${state.storedSpears * 5})` : '';
        chargeLabel = isMaxed ? `FIRTINA HAZIR (${scaleTag})` : `KAR FIRTINASI${bonusTag}`;
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        // Animasyon kilitsiz kasılma katmanı
        visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, chargeRatio, dt * 8);
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, chargeRatio, dt * 8);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, chargeRatio, dt * 8);
        visualState.bodyGlowIntensity = Math.max(visualState.bodyGlowIntensity, 0.35 + chargeRatio * 0.75);

        // Şarjda çevreden içe çekilen soğuk buhar/kar parçacıkları
        state.inwardPullTimer += dt;
        if (state.inwardPullTimer > 0.03) {
          state.inwardPullTimer = 0;
          spawnInwardSpark(dragonRoot.position, 0xbae6fd, 5.5, 6.5);
        }

        // Giderek alçalan/gerilen vakum rüzgar sesi
        if (audio.started && !audio.muted && audio.ctx && audio.frostVacuumGain) {
          const t = audio.ctx.currentTime;
          audio.frostVacuumFilter.frequency.setTargetAtTime(760 - chargeRatio * 420, t, 0.06);
          audio.frostVacuumGain.gain.setTargetAtTime(0.025 + chargeRatio * 0.06, t, 0.06);
        }
      } else {
        visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, 0.0, dt * 7);
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, 0.0, dt * 7);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, 0.0, dt * 7);

        if (audio.started && audio.ctx && audio.frostVacuumGain) {
          audio.frostVacuumGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.06);
        }

        if (!state.isChargingSpears) {
          mouthChargeCore.visible = false;
          mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, dt * 12);
        }
      }

      // --- UÇAN BUZ MIZRAKLARI ---
      for (let i = iceSpears.length - 1; i >= 0; i--) {
        const sp = iceSpears[i];
        sp.age += dt;
        sp.trailTimer += dt;
        let hitTriggered = false;

        const subSteps = 5;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          sp.pos.addScaledVector(sp.vel, sDt);
          const directTarget = queryEntityHitSphere ? queryEntityHitSphere(sp.pos.x, sp.pos.y, sp.pos.z, 1.25) : null;
          if (directTarget) {
            if (dealEntityDamage && directTarget.entity && directTarget.entity.alive) {
              const cfg = COMBAT_CONFIG.dragons.frost;
              const wasShatter = directTarget.entity.statuses.chillStacks >= cfg.shatterMinStacks;
              dealEntityDamage(directTarget, {
                amount: cfg.shardBaseDamage,
                element: 'frost',
                tag: wasShatter ? 'KIRILDI!' : ''
              });
              // Her isabet eden buz oku kademeli Donma (+1) ekler (hız ve manevrayı kademeli düşürür)
              if (directTarget.entity.alive) {
                directTarget.entity.applyChill(1);
              }
            }
            spawnSurfaceParticles(sp.pos, 10, 0x7dd3fc, 0.9, 14.0);
            playFrostShatter();
            hitTriggered = true;
            break;
          }
          const hit = mapManager.checkAttackSurfaceHit(sp.pos.x, sp.pos.y, sp.pos.z, 0.9);
          if (hit.hit) {
            const impactPos = new THREE.Vector3(sp.pos.x, hit.y, sp.pos.z);
            if (hit.type === 'water') {
              spawnWaterIceCluster(impactPos);
            } else {
              spawnStalagmiteCluster(impactPos, hit.type);
            }
            playFrostShatter();
            hitTriggered = true;
            break;
          }
        }

        if (hitTriggered || sp.age > 5.0) {
          scene.remove(sp.group);
          iceSpears.splice(i, 1);
          continue;
        }

        sp.group.position.copy(sp.pos);
        if (sp.trailTimer > 0.025) {
          sp.trailTimer = 0;
          spawnSnowParticle(
            sp.pos,
            new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4),
            0.38,
            0.55
          );
        }
      }

      // --- YERDEN YÜKSELEN BUZ SARKITLARI (0.15 sn yüksel, 6-8 sn sonra eriyerek kaybol) ---
      for (let i = iceStalagmites.length - 1; i >= 0; i--) {
        const st = iceStalagmites[i];
        st.age += dt;
        if (st.age >= st.maxLife) {
          scene.remove(st.mesh);
          iceStalagmites.splice(i, 1);
        } else if (st.age < st.riseTime) {
          const t = st.age / st.riseTime;
          const ease = 1 - Math.pow(1 - t, 3);
          st.mesh.scale.set(st.targetR, Math.max(0.05, st.targetH * ease), st.targetR);
        } else if (st.age > st.maxLife - 1.4) {
          const shrink = Math.max(0, (st.maxLife - st.age) / 1.4);
          st.mesh.scale.set(st.targetR * shrink, Math.max(0.01, st.targetH * shrink), st.targetR * shrink);
        } else {
          st.mesh.scale.set(st.targetR, st.targetH, st.targetR);
        }
      }

      // --- SUDA YÜZEN BUZ PARÇALARI ---
      for (let i = waterIceChunks.length - 1; i >= 0; i--) {
        const ch = waterIceChunks[i];
        ch.age += dt;
        if (ch.age >= ch.maxLife) {
          scene.remove(ch.mesh);
          waterIceChunks.splice(i, 1);
        } else {
          ch.mesh.position.x += ch.driftX * dt;
          ch.mesh.position.z += ch.driftZ * dt;
          ch.mesh.position.y = 0.16 + Math.sin(elapsed * 2.6 + ch.seed) * 0.12;
          ch.mesh.rotation.y += dt * 0.45;
          if (ch.age > ch.maxLife - 1.5) {
            const f = Math.max(0, (ch.maxLife - ch.age) / 1.5);
            ch.mesh.scale.set(ch.baseScale * 1.35 * f, ch.baseScale * 0.45 * f, ch.baseScale * 1.2 * f);
          }
        }
      }

      // --- KAR FIRTINASI DALGALARI ---
      for (let i = blizzardWaves.length - 1; i >= 0; i--) {
        const w = blizzardWaves[i];
        w.age += dt;
        if (w.age >= w.maxLife) {
          scene.remove(w.group);
          w.domeMat.dispose();
          w.ringMat.dispose();
          blizzardWaves.splice(i, 1);
        } else {
          const t = w.age / w.maxLife;
          const easeOut = 1 - Math.pow(1 - t, 3);
          const curR = 1.5 + w.targetRadius * easeOut;
          w.domeMesh.scale.set(curR, curR * 0.58, curR);
          w.domeMat.opacity = (1 - t) * 0.36;
          w.ringMesh.scale.set(curR, curR, 1);
          w.ringMat.opacity = (1 - t) * 0.78;
          w.light.intensity = (1 - t) * 55;
        }
      }

      // --- KAR TANESİ & SOĞUK BUHAR HAVUZU ---
      let snowDirty = false;
      for (let i = 0; i < SNOW_POOL; i++) {
        const p = snowParticles[i];
        if (!p.active) continue;
        snowDirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          snowDummy.scale.set(0, 0, 0);
          snowDummy.updateMatrix();
          snowInst.setMatrixAt(i, snowDummy.matrix);
        } else {
          if (p.swirlSpeed > 0) {
            // Fırtına merkezi etrafında dönen teğetsel ivme
            const dx = p.pos.x - p.center.x;
            const dz = p.pos.z - p.center.z;
            const len = Math.max(1.0, Math.hypot(dx, dz));
            p.pos.x += (-dz / len) * p.swirlSpeed * 9.0 * dt;
            p.pos.z += (dx / len) * p.swirlSpeed * 9.0 * dt;
            p.vel.multiplyScalar(0.95);
          }
          p.pos.addScaledVector(p.vel, dt);
          const f = p.life / p.maxLife;
          snowDummy.position.copy(p.pos);
          snowDummy.rotation.set(elapsed * 4 + i, elapsed * 3, 0);
          snowDummy.scale.setScalar(p.scale * Math.min(1.0, f * 1.6));
          snowDummy.updateMatrix();
          snowInst.setMatrixAt(i, snowDummy.matrix);
        }
      }
      if (snowDirty) snowInst.instanceMatrix.needsUpdate = true;

      return {
        showChargeBar,
        isMaxed,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        slot1DynamicName: state.storedSpears > 0 ? `Buz Mızrağı (${state.storedSpears}/4)` : 'Buz Mızrağı',
        slot1CooldownRatio: 0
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