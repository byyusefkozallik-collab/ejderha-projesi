import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { envState } from '../core/environment.js';
import {
  audio,
  playFrostChime,
  playFrostShatter,
  playBlizzardBurst,
  playFrostBladeSlash,
  stopFrostBladeSlash,
  playFrostGlacierLaunch,
  stopFrostGlacierLaunch,
  updateFrostGlacierAudio
} from '../core/audio.js';

const DRAGON_REF_RADIUS = 11.0; // Ejderha kanat yarıçapı referansı (3x = 33m, 4x = 44m)
const MAX_WATER_ICE_CHUNKS = 24;

export const frostDragonDef = {
  id: 'frost',
  name: 'Buz Ejderhası',
  subtitle: 'Buzul Kılıcı · Buz Nefesi · Kar Fırtınası · Yatay Buzul Hortumu',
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
    nightGlowIntensity: 0.28,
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
      name: 'Buzul Kılıcı',
      title: '3\'lü ardışık ağız kesmesi (Sağ→Sol · Sol→Sağ · Bitirici): Kristal buz dalgası + Donma!'
    },
    slot2: {
      icon: '🌬️',
      name: 'Buz Nefesi',
      title: 'Basılı tut: Yoğun buz mavisi soğuk toz ve donmuş sis püskürtür, hızla Donma doldurur.'
    },
    slot3: {
      icon: '🌨️',
      name: 'Kar Fırtınası',
      title: 'Basılı tut (%100): Havada 1x (+65 Donma) / Yerde 2x genişlik (FULL Donma Patlaması %4.5 HP!) fırtına patlar.'
    },
    slot4: {
      icon: '🌀',
      name: 'Yatay Buzul Hortumu',
      title: 'Hover\'da dışarıdan güç topla, bırakınca pompalı gibi genişleyerek saçılan yatay buz hortumu fırlat!'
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
      queryEntitiesInRadius,
      dealEntityDamage,
      emitRemoteVfx
    } = ctx;
    let remoteFrostBreathTimer = 0.0;
    const { dragonRoot, mouthAnchor, mouthChargeCore, mouthLight, flight, visualState } = dragonSys;

    const state = {
      // Slot 1: Buzul Kılıcı (İlk F: Kılıcı ağızda oluştur -> Sonraki her F: Savurma! Slot değişince kristallere parçalanır!)
      bladeEquipped: false,   // İlk F ile kılıç ağıza gelir, başka slota geçince parçalanıp kaybolur
      bladePhase: 'IDLE',     // 'IDLE' | 'EQUIP' | 'WINDUP' | 'SWING' | 'FOLLOW'
      bladePhaseTimer: 0.0,
      bladePhaseDur: 0.5,
      bladeSwingFired: false,
      bladeComboQueued: false,
      comboStep: 0,           // 1, 2, 3 (sıradaki savurma)
      s1Cooldown: 0.0,
      s1CooldownTotal: 1.0,

      // Slot 2: Buz Nefesi (Soğuk Toz & Donmuş Sis püskürtme)
      isBreathingFrost: false,
      breathSpawnTimer: 0.0,
      breathDmgTick: 0.0,

      // Slot 3: Kar Fırtınası (Eski 2. yetenek)
      isChargingBlizzard: false,
      blizzardChargeTime: 0.0,
      maxBlizzardChargeTime: 3.6,
      s3Cooldown: 0.0,
      s3CooldownTotal: 1.0,

      // Slot 4: Yatay Buzul Hortumu (Ulti — Hover + Dışarıdan güç toplama + Pompalı saçılma)
      isChargingGlacier: false,
      glacierChargeTime: 0.0,
      glacierFullCuePlayed: false,
      s4Cooldown: 0.0,
      s4CooldownTotal: 1.0,

      // Efekt sayaçları
      mouthMistTimer: 0.0,
      inwardPullTimer: 0.0
    };

    // ========================================================================
    // 1) AĞIZDA TUTULAN ADULA'S MOONBLADE (Resimdeki Düz Greatsword: Kar Beyazı Kabza/Balçak + Buz Mavisi Kristal Bıçak)
    // ========================================================================
    const mouthIceBladeGrp = new THREE.Group();
    mouthIceBladeGrp.visible = false;
    mouthIceBladeGrp.position.set(0, -0.08, 0.72);
    mouthAnchor.add(mouthIceBladeGrp);

    // Savurma pivotu (kılıç ağzın içinde yanlamasına tutulur; kabza bir yanda, uzun bıçak diğer yana uzanır!)
    const bladeSwingPivot = new THREE.Group();
    mouthIceBladeGrp.add(bladeSwingPivot);

    // Kılıç ekseni: lokal +Y boyunca kabzadan (y = -2.2) uca (y = +12.2) uzanır
    const bladeOrientGrp = new THREE.Group();
    // Yatay ağız tutuşu: lokal +Y -> -X (ekranda SAĞA uzanır, kabza +X SOLDA kalır!)
    bladeOrientGrp.rotation.z = Math.PI / 2;
    bladeSwingPivot.add(bladeOrientGrp);

    const frostSharedTime = { value: 0.0 };

    const bladeHiltMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98
    });
    const iceBladeDeepMat = new THREE.MeshStandardMaterial({
      color: 0x0369a1,          // Koyu buz mavisi kristal gövde
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 1.15,
      roughness: 0.08,
      metalness: 0.28,
      envMapIntensity: 1.8,
      transparent: true,
      opacity: 0.92
    });
    const iceBladeCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf8fdff,          // Kar beyazı parlak iç çekirdek
      transparent: true,
      opacity: 0.95
    });
    const iceBladeAuraMat = new THREE.MeshBasicMaterial({
      color: 0x075985,          // Koyu buz mavisi büyülü dış hale
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // Kar beyazı kabza, yuvarlak topuz ve ince haç-balçak (crossguard — Adula's Moonblade birebir!)
    const hiltGrp = new THREE.Group();
    const gripMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.2, 8), bladeHiltMat);
    gripMesh.position.y = -1.25;
    const pommelMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bladeHiltMat);
    pommelMesh.position.y = -2.42;
    const crossguardMesh = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.18, 0.22), bladeHiltMat);
    crossguardMesh.position.y = -0.1;
    hiltGrp.add(gripMesh, pommelMesh, crossguardMesh);
    bladeOrientGrp.add(hiltGrp);

    // Kabzadan uca doğru uzayarak oluşan bıçak grubu (0.50 sn FORM aşamasında scale.y: 0 -> 1 büyür!)
    const bladeLengthGrp = new THREE.Group();
    bladeOrientGrp.add(bladeLengthGrp);

    // Düz şövalye greatsword bıçak silueti (resimdeki gibi uzun, düz kenarlı, sivri uçlu!)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.56, 0.0);
    bladeShape.lineTo(-0.48, 10.2);
    bladeShape.lineTo(0.0, 12.6);   // Sivri keskin uç
    bladeShape.lineTo(0.48, 10.2);
    bladeShape.lineTo(0.56, 0.0);
    bladeShape.closePath();

    const mouthBladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.06,
      bevelSegments: 1
    });
    mouthBladeGeo.translate(0, 0, -0.08);

    const mouthBladeMain = new THREE.Mesh(mouthBladeGeo, iceBladeDeepMat);
    const mouthBladeWhiteCore = new THREE.Mesh(mouthBladeGeo, iceBladeCoreMat);
    mouthBladeWhiteCore.scale.set(0.48, 0.98, 1.12);
    const mouthBladeAura = new THREE.Mesh(mouthBladeGeo, iceBladeAuraMat);
    mouthBladeAura.scale.set(1.55, 1.03, 1.65);
    bladeLengthGrp.add(mouthBladeMain, mouthBladeWhiteCore, mouthBladeAura);

    // ========================================================================
    // 2) BELİRGİN KAVİSLİ YAY (HİLAL) KAR BEYAZI + BUZ MAVİSİ KESME DALGALARI (%50 İnceltilmiş!)
    // ========================================================================
    const MAX_ICE_SLASHES = 4;

    function buildSolidCrescentBladeGeo(depth, bevel) {
      const s = new THREE.Shape();
      const segs = 30;
      const halfSpan = Math.PI * 0.48; // Geniş, belirgin kavisli kılıç kesme yayı!
      // Ön keskin yay (r = 1.0)
      for (let i = 0; i <= segs; i++) {
        const a = -halfSpan + (i / segs) * (halfSpan * 2);
        const x = Math.sin(a) * 1.0;
        const y = Math.cos(a) * 1.0;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      // Arka kavisli iç yay: ortada r = 0.74, uçlarda 1.0'da sivrilen gerçek hilal yayı (düz çizgi değil!)
      for (let i = segs; i >= 0; i--) {
        const t = i / segs;
        const a = -halfSpan + t * (halfSpan * 2);
        const belly = Math.sin(t * Math.PI);
        const r = 1.0 - 0.26 * Math.pow(belly, 0.75);
        s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
      }
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel * 0.5,
        bevelSegments: 2
      });
      geo.translate(0, 0, -depth * 0.5);
      geo.rotateX(Math.PI / 2); // Yatay/çapraz düzlemde +Z ileri kesen kavisli hilal yay!
      return geo;
    }

    // %50 inceltilmiş, zarif ama kesintisiz 3D buz hilali geometrileri
    const solidSlashCoreGeo = buildSolidCrescentBladeGeo(0.14, 0.055);
    const solidSlashBodyGeo = buildSolidCrescentBladeGeo(0.23, 0.08);
    const solidSlashAuraGeo = buildSolidCrescentBladeGeo(0.36, 0.11);

    const iceSlashPool = [];
    for (let i = 0; i < MAX_ICE_SLASHES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      // 1) Kar beyazı baskın keskin ön çekirdek (donmuş karlı buz teması!)
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      // 2) Kar beyazı + kristal buz mavisi + koyu buzul damarlı özel hilal shader'ı!
      const bodyUniforms = {
        uTime: frostSharedTime,
        uOpacity: { value: 0.0 }
      };
      const bodyMat = new THREE.ShaderMaterial({
        uniforms: bodyUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec3 vObjPos;
          void main() {
            vObjPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec3 vObjPos;
          void main() {
            float r = length(vObjPos.xz);
            float ang = atan(vObjPos.x, vObjPos.z);
            // Keskin ön kenar kar beyazı, arka gövde buz mavisi + koyu kristal damarları
            float leadEdge = smoothstep(0.84, 0.99, r);
            float veins = 0.5 + 0.5 * sin(ang * 14.0 - uTime * 11.0 + r * 12.0) * cos(r * 18.0 + uTime * 7.0);
            float snowFlecks = smoothstep(0.68, 0.96, veins);
            vec3 deepIce = vec3(0.06, 0.45, 0.72);
            vec3 crystalBlue = vec3(0.48, 0.84, 0.99);
            vec3 snowWhite = vec3(0.98, 0.99, 1.0);
            vec3 col = mix(deepIce, crystalBlue, smoothstep(0.74, 0.92, r) * 0.75 + veins * 0.35);
            col = mix(col, snowWhite, clamp(leadEdge * 0.88 + snowFlecks * 0.42, 0.0, 1.0));
            gl_FragColor = vec4(col, uOpacity);
          }
        `
      });
      // 3) Koyu buz mavisi dış aura
      const auraMat = new THREE.MeshBasicMaterial({
        color: 0x0369a1,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const coreMesh = new THREE.Mesh(solidSlashCoreGeo, coreMat);
      coreMesh.scale.set(1.01, 1.0, 1.02);
      coreMesh.position.z = 0.05;
      const bodyMesh = new THREE.Mesh(solidSlashBodyGeo, bodyMat);
      bodyMesh.scale.set(1.03, 1.0, 1.06);
      const auraMesh = new THREE.Mesh(solidSlashAuraGeo, auraMat);
      auraMesh.scale.set(1.07, 1.18, 1.16);
      auraMesh.position.z = -0.05;

      grp.add(auraMesh, bodyMesh, coreMesh);

      scene.add(grp);
      iceSlashPool.push({
        active: false,
        grp,
        coreMat,
        bodyMat,
        bodyUniforms,
        auraMat,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        dist: 0,
        maxRange: 144,
        width: 16,
        comboStep: 1,
        trailTick: 0,
        hitTargets: new Set()
      });
    }
    let iceSlashWriteIdx = 0;

    // ========================================================================
    // 3) PARLAYARAK DÖKÜLEN KÜÇÜK BUZ KRİSTALLERİ HAVUZU (InstancedMesh)
    // ========================================================================
    const CRYSTAL_SHARD_POOL = 96;
    const crystalInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({
        color: 0xe0f7ff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      CRYSTAL_SHARD_POOL
    );
    crystalInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    crystalInst.frustumCulled = false;
    scene.add(crystalInst);

    const crystalDummy = new THREE.Object3D();
    const crystalParticles = [];
    for (let i = 0; i < CRYSTAL_SHARD_POOL; i++) {
      crystalDummy.scale.set(0, 0, 0);
      crystalDummy.updateMatrix();
      crystalInst.setMatrixAt(i, crystalDummy.matrix);
      crystalParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 1
      });
    }
    let crystalWriteIdx = 0;

    function spawnCrystalShard(pos, vel, life = 0.85, scale = 1.0) {
      const p = crystalParticles[crystalWriteIdx];
      crystalWriteIdx = (crystalWriteIdx + 1) % CRYSTAL_SHARD_POOL;
      p.active = true;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.life = life;
      p.maxLife = life;
      p.scale = scale;
    }

    // ========================================================================
    // 4) BUZ NEFESİ & KESME YOĞUN BUZ MAVİSİ SOĞUK SİS HAVUZU (Mat NormalBlending — Parlama/Blur YOK!)
    // ========================================================================
    const FROST_DUST_POOL = 180;
    const frostDustInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.95, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,          // Instance rengiyle kar beyazı + buz mavisi + soğuk sis katmanı (NormalBlending!)
        transparent: true,
        opacity: 0.56,
        blending: THREE.NormalBlending,
        depthWrite: false
      }),
      FROST_DUST_POOL
    );
    frostDustInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    frostDustInst.frustumCulled = false;
    scene.add(frostDustInst);

    const dustDummy = new THREE.Object3D();
    const dustColorTmp = new THREE.Color();
    const frostDustPalette = [0xf0f9ff, 0xbae6fd, 0x7dd3fc, 0xe0f2fe];
    const frostDustParticles = [];
    for (let i = 0; i < FROST_DUST_POOL; i++) {
      dustDummy.scale.set(0, 0, 0);
      dustDummy.updateMatrix();
      frostDustInst.setMatrixAt(i, dustDummy.matrix);
      frostDustInst.setColorAt(i, dustColorTmp.setHex(frostDustPalette[i % frostDustPalette.length]));
      frostDustParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        startScale: 0.6,
        endScale: 3.2
      });
    }
    if (frostDustInst.instanceColor) frostDustInst.instanceColor.needsUpdate = true;
    let frostDustWriteIdx = 0;

    function spawnFrostDust(pos, vel, life = 0.72, startScale = 0.65, endScale = 3.2) {
      const p = frostDustParticles[frostDustWriteIdx];
      frostDustWriteIdx = (frostDustWriteIdx + 1) % FROST_DUST_POOL;
      p.active = true;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.life = life;
      p.maxLife = life;
      p.startScale = startScale;
      p.endScale = endScale;
    }

    // ========================================================================
    // 5) KAR TANESİ & SOĞUK SİS HAVUZU (Kar Fırtınası + Buz Dalga Sisi + Hortum Karı)
    // ========================================================================
    const SNOW_POOL = 260;
    const snowInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({
        color: 0xe6f8ff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      SNOW_POOL
    );
    snowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    snowInst.frustumCulled = false;
    scene.add(snowInst);

    const snowDummy = new THREE.Object3D();
    const snowParticles = [];
    for (let i = 0; i < SNOW_POOL; i++) {
      snowDummy.scale.set(0, 0, 0);
      snowDummy.updateMatrix();
      snowInst.setMatrixAt(i, snowDummy.matrix);
      snowParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 1,
        center: new THREE.Vector3(),
        swirlSpeed: 0
      });
    }
    let snowWriteIdx = 0;

    function spawnSnowParticle(pos, vel, life = 1.4, scale = 1.0, swirlCenter = null, swirlSpeed = 0) {
      const p = snowParticles[snowWriteIdx];
      snowWriteIdx = (snowWriteIdx + 1) % SNOW_POOL;
      p.active = true;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.life = life;
      p.maxLife = life;
      p.scale = scale;
      if (swirlCenter) p.center.copy(swirlCenter);
      p.swirlSpeed = swirlSpeed;
    }

    // ========================================================================
    // 6) YETENEK 4: AĞZIN ÖNÜNDE DIŞARIDAN GÜÇ TOPLAYAN KÜRE + YATAY BUZUL HORTUMU HAVUZU
    // ========================================================================
    const glacierOrbGrp = new THREE.Group();
    glacierOrbGrp.visible = false;
    scene.add(glacierOrbGrp);

    const glacierOrbCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,          // Kar beyazı çekirdek
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const glacierOrbMid = new THREE.Mesh(
      new THREE.SphereGeometry(1.95, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,          // Kristal mavisi orta katman
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const glacierOrbShell = new THREE.Mesh(
      new THREE.SphereGeometry(2.65, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0x0369a1,          // Koyu buz mavisi dış girdap katmanı
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glacierOrbGrp.add(glacierOrbCore, glacierOrbMid, glacierOrbShell);

    // Dışarıdan içeri doğru sıkışan soğuk hava çekim halkaları
    const glacierInwardRings = [];
    const gRingGeo = new THREE.TorusGeometry(1.0, 0.06, 6, 22);
    for (let r = 0; r < 4; r++) {
      const rm = new THREE.MeshBasicMaterial({
        color: r % 2 === 0 ? 0xe0f7ff : 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(gRingGeo, rm);
      glacierOrbGrp.add(mesh);
      glacierInwardRings.push({ mesh, mat: rm, phase: r / 4 });
    }

    // Yatay Buzul Hortumu Havuzu (4 Renkli Sarmal GLSL Final Kasırgası: Koyu Buz Mavisi + Kristal Mavisi + Kar Beyazı!)
    function createGlacierVortexMaterial(colorA, colorB, twist, speed) {
      const uniforms = {
        uTime: frostSharedTime,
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
            // Ön/arka uçlarda yumuşak sönümleme + çapraz dönen tipili buz şeritleri!
            float endFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
            float spiralA = 0.5 + 0.5 * sin(vUv.x * 18.85 + vUv.y * uTwist - uTime * uSpeed);
            float spiralB = 0.5 + 0.5 * cos(vUv.x * 31.4 - vUv.y * (uTwist * 1.4) + uTime * (uSpeed * 1.35));
            float ribbon = smoothstep(0.24, 0.88, spiralA * 0.65 + spiralB * 0.45);
            vec3 col = mix(uColorA, uColorB, smoothstep(0.32, 0.90, spiralA * 0.55 + spiralB * 0.55));
            gl_FragColor = vec4(col, endFade * (0.28 + 0.72 * ribbon) * uOpacity);
          }
        `
      });
      return { mat, uniforms };
    }

    const MAX_GLACIER_TORNADOES = 2;
    const hTornOuterGeo = new THREE.CylinderGeometry(1.0, 0.48, 1.0, 24, 1, true);
    hTornOuterGeo.rotateX(Math.PI / 2); // +Z yatay ileri ekseninde uzanır!
    const hTornMidGeo = new THREE.CylinderGeometry(0.78, 0.34, 0.96, 20, 1, true);
    hTornMidGeo.rotateX(Math.PI / 2);
    const hTornInnerGeo = new THREE.CylinderGeometry(0.48, 0.18, 0.90, 18, 1, true);
    hTornInnerGeo.rotateX(Math.PI / 2);
    const hTornRingGeo = new THREE.TorusGeometry(1.0, 0.085, 6, 22);

    const glacierTornadoes = [];
    for (let i = 0; i < MAX_GLACIER_TORNADOES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const outerV = createGlacierVortexMaterial(0x0369a1, 0x38bdf8, 14.0, 12.0);
      const midV = createGlacierVortexMaterial(0x38bdf8, 0xbae6fd, -18.0, 15.5);
      const innerV = createGlacierVortexMaterial(0xbae6fd, 0xffffff, 22.0, 19.0);
      const outerCyl = new THREE.Mesh(hTornOuterGeo, outerV.mat);
      const midCyl = new THREE.Mesh(hTornMidGeo, midV.mat);
      const innerCyl = new THREE.Mesh(hTornInnerGeo, innerV.mat);
      grp.add(outerCyl, midCyl, innerCyl);

      const ringColors = [0xffffff, 0x38bdf8, 0x0284c7];
      const rings = [];
      for (let r = 0; r < 7; r++) {
        const rm = new THREE.MeshBasicMaterial({
          color: ringColors[r % 3],
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(hTornRingGeo, rm);
        grp.add(mesh);
        rings.push({ mesh, mat: rm, phase: r / 7 });
      }

      scene.add(grp);
      glacierTornadoes.push({
        active: false,
        grp,
        outerCyl,
        midCyl,
        innerCyl,
        outerMat: outerV.mat,
        outerUniforms: outerV.uniforms,
        midMat: midV.mat,
        midUniforms: midV.uniforms,
        innerMat: innerV.mat,
        innerUniforms: innerV.uniforms,
        rings,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        life: 0,
        maxLife: 3.6,
        power: 1.0,
        dmgTick: 0,
        snowTick: 0
      });
    }
    let glacierWriteIdx = 0;

    // Kar Fırtınası dalgaları & su buz kümeleri
    const waterIceChunks = [];
    const blizzardWaves = [];
    // Sabit ışık ve geometri havuzu (çalışma zamanı PointLight / shader recompile FPS drop'unu sıfırlar!)
    const sharedBlizzardDomeGeo = new THREE.SphereGeometry(1.0, 20, 14);
    const sharedBlizzardRingGeo = new THREE.RingGeometry(0.68, 1.0, 32);
    const pooledFrostBurstLight = new THREE.PointLight(0x7dd3fc, 0, 110, 1.4);
    scene.add(pooledFrostBurstLight);
    let frostBurstLightLife = 0;
    let frostBurstLightPeak = 0;

    function triggerFrostBurstLight(pos, colorHex, peak, dist) {
      pooledFrostBurstLight.color.setHex(colorHex);
      pooledFrostBurstLight.position.copy(pos);
      pooledFrostBurstLight.distance = dist;
      pooledFrostBurstLight.intensity = peak;
      frostBurstLightPeak = peak;
      frostBurstLightLife = 1.0;
    }
    const iceChunkGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const stalagmiteMat = new THREE.MeshStandardMaterial({
      color: 0xcbeeff,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9
    });

    function spawnWaterIceCluster(pos) {
      for (let i = 0; i < 4; i++) {
        const sc = 0.75 + Math.random() * 0.85;
        const mesh = new THREE.Mesh(iceChunkGeo, stalagmiteMat);
        mesh.position.set(
          pos.x + (Math.random() - 0.5) * 4.5,
          0.16,
          pos.z + (Math.random() - 0.5) * 4.5
        );
        mesh.scale.set(sc * 1.35, sc * 0.45, sc * 1.2);
        mesh.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
        scene.add(mesh);
        waterIceChunks.push({
          mesh,
          baseScale: sc,
          driftX: (Math.random() - 0.5) * 0.8,
          driftZ: (Math.random() - 0.5) * 0.8,
          seed: Math.random() * 10,
          age: 0,
          maxLife: 8.0 + Math.random() * 2.0
        });
        if (waterIceChunks.length > MAX_WATER_ICE_CHUNKS) {
          const old = waterIceChunks.shift();
          scene.remove(old.mesh);
        }
      }
      spawnWaterSteam(new THREE.Vector3(pos.x, 0.2, pos.z), 1.3, 10, 0xd8f3ff, false);
    }

    // ========================================================================
    // YETENEK 1: BUZUL KILICI — İLK F: AĞIZDA OLUŞTUR (0.50s) | SONRAKİ HER F: SAVURMA!
    // ========================================================================
    function startEquipIceBlade() {
      state.bladeEquipped = false;
      state.bladePhase = 'EQUIP';
      state.bladePhaseTimer = 0.0;
      state.bladePhaseDur = 0.50;
      state.bladeComboQueued = false;
      state.comboStep = 0;
      mouthIceBladeGrp.visible = true;
      bladeOrientGrp.rotation.z = Math.PI / 2; // Kabza solda (+X), uç sağda (-X)
      playFrostChime(1);
    }

    function startIceBladeSwing(step) {
      state.comboStep = step;
      state.bladePhase = 'WINDUP';
      state.bladePhaseTimer = 0.0;
      state.bladePhaseDur = step === 3 ? 0.24 : 0.18;
      state.bladeSwingFired = false;
      state.bladeComboQueued = false;
      mouthIceBladeGrp.visible = true;
      bladeOrientGrp.rotation.z = step === 2 ? -Math.PI / 2 : Math.PI / 2;
    }

    function shatterEquippedBlade() {
      if (state.bladeEquipped || mouthIceBladeGrp.visible) {
        const origin = getMouthWorldPosition(new THREE.Vector3());
        const dir = getDragonAimDirection(new THREE.Vector3());
        const center = origin.clone().addScaledVector(dir, 2.5);
        for (let i = 0; i < 18; i++) {
          spawnCrystalShard(
            center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 6)),
            new THREE.Vector3((Math.random() - 0.5) * 18, 3.0 + Math.random() * 8.0, (Math.random() - 0.5) * 18),
            0.7 + Math.random() * 0.45,
            0.85 + Math.random() * 0.65
          );
        }
        for (let d = 0; d < 6; d++) {
          spawnFrostDust(
            center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5)),
            new THREE.Vector3((Math.random() - 0.5) * 8, 1.5, (Math.random() - 0.5) * 8),
            0.65,
            0.9,
            2.6
          );
        }
        playFrostShatter();
      }
      resetIceBladeState();
    }

    function launchIceBladeWave(step) {
      const cfg = COMBAT_CONFIG.dragons.frost;
      const stepIdx = Math.max(0, Math.min(2, step - 1));
      const origin = getMouthWorldPosition(new THREE.Vector3());
      const dir = getDragonAimDirection(new THREE.Vector3());
      const startPos = origin.clone().addScaledVector(dir, 4.5);

      const sw = iceSlashPool[iceSlashWriteIdx];
      iceSlashWriteIdx = (iceSlashWriteIdx + 1) % MAX_ICE_SLASHES;
      sw.active = true;
      sw.pos.copy(startPos);
      sw.dir.copy(dir);
      sw.dist = 0;
      sw.comboStep = step;
      sw.maxRange = (cfg.bladeWaveRange && cfg.bladeWaveRange[stepIdx]) || 144;
      sw.width = step === 3 ? 25.0 : (step === 2 ? 18.0 : 16.5);
      sw.trailTick = 0;
      sw.hitTargets.clear();

      sw.grp.position.copy(startPos);
      // %50 inceltilmiş (y: 0.17), belirgin kavisli yay (z: 1.15) formunda 3D buz hilali!
      sw.grp.scale.set(sw.width, sw.width * 0.17, sw.width * 1.15);
      sw.grp.lookAt(startPos.x + dir.x * 20, startPos.y + dir.y * 20, startPos.z + dir.z * 20);
      const rollDeg = step === 1 ? -12 : (step === 2 ? 14 : -5);
      sw.grp.rotateZ(THREE.MathUtils.degToRad(rollDeg));
      sw.grp.visible = true;

      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'frost',
          kind: 'frost_slash',
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(dir.x * 1000) / 1000,
          dy: Math.round(dir.y * 1000) / 1000,
          dz: Math.round(dir.z * 1000) / 1000,
          tilt: THREE.MathUtils.degToRad(rollDeg),
          p: step === 3 ? 1.55 : (step === 2 ? 1.15 : 1.0),
          spd: 122,
          life: 1.25
        });
      }

      // Yakın mesafe fiziksel Buzul Kılıcı darbesi (kılıcın gerçek erişimiyle birebir uyumlu!)
      if (queryEntitiesInRadius && dealEntityDamage) {
        const meleeCenter = origin.clone().addScaledVector(dir, 7.2);
        const meleeHits = queryEntitiesInRadius(meleeCenter, step === 3 ? 8.2 : 6.5);
        meleeHits.forEach(({ target }) => {
          if (!target.entity || !target.entity.alive) return;
          dealEntityDamage(target, {
            amount: cfg.bladeMeleeBonusDmg || 30,
            element: 'frost',
            tag: step === 3 ? 'BUZUL BİTİRİCİ!' : 'KILIÇ DARBESİ'
          });
          if (target.entity.alive) {
            target.entity.applyChill({ amount: cfg.bladeMeleeBonusChill || 14 });
          }
        });
      }

      // Kesme anında ağız çevresine kar beyazı kristaller + koyu buz mavisi sis fırlat
      for (let c = 0; c < (step === 3 ? 16 : 10); c++) {
        spawnCrystalShard(
          startPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 5)),
          dir.clone().multiplyScalar(16 + Math.random() * 16).add(new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 14)),
          0.7 + Math.random() * 0.45,
          0.95 + Math.random() * 0.7
        );
      }
      for (let d = 0; d < 6; d++) {
        spawnFrostDust(
          startPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5)),
          dir.clone().multiplyScalar(12 + Math.random() * 10),
          0.75,
          1.1,
          3.4
        );
      }

      playFrostBladeSlash(step);
    }

    function resetIceBladeState() {
      state.bladeEquipped = false;
      state.bladePhase = 'IDLE';
      state.bladePhaseTimer = 0.0;
      state.bladeSwingFired = false;
      state.bladeComboQueued = false;
      state.comboStep = 0;
      mouthIceBladeGrp.visible = false;
      visualState.frostHeadYaw = 0.0;
      visualState.frostHeadPitch = 0.0;
      visualState.frostHeadRoll = 0.0;
    }

    // ========================================================================
    // YETENEK 3: KAR FIRTINASI (Eski 2. Yetenek — Yeni Donma Mekaniğiyle Uyumlu)
    // ========================================================================
    function triggerBlizzardBurst() {
      const grounded = flight.isGrounded;
      // Havada 1x temel fırtına (33m), yerdeyken tam 2x (66m — havadaki çapın tam 2 katı!)
      const radius = grounded ? DRAGON_REF_RADIUS * 6.0 : DRAGON_REF_RADIUS * 3.0;
      const origin = dragonRoot.position.clone();

      visualState.wingFoldAmount = 0;
      visualState.neckTuckAmount = 0;
      visualState.tailCurlAmount = 0;
      visualState.wingBurstBounce = 1.0;

      const burstCount = grounded ? 110 : 80;
      for (let i = 0; i < burstCount; i++) {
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
      const domeMesh = new THREE.Mesh(sharedBlizzardDomeGeo, domeMat);
      waveGroup.add(domeMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe0f7ff,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(sharedBlizzardRingGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      waveGroup.add(ringMesh);

      triggerFrostBurstLight(origin, 0x7dd3fc, 55, radius * 2.4);
      scene.add(waveGroup);

      blizzardWaves.push({
        group: waveGroup,
        domeMesh,
        domeMat,
        ringMesh,
        ringMat,
        targetRadius: radius,
        age: 0,
        maxLife: 1.9
      });

      // Yeni Donma Mekaniğiyle Tam Uyum: Havada +65 Donma, Yerde 4x bufflı halde direkt 100 FULL Donma (%10 HP Patlama!)
      if (queryEntitiesInRadius && dealEntityDamage) {
        const cfg = COMBAT_CONFIG.dragons.frost;
        const baseDmg = grounded ? cfg.stormGroundDamage : cfg.stormAirDamage;
        const chillFill = grounded ? (cfg.stormGroundChillFill || 100) : (cfg.stormAirChillFill || 65);
        const hits = queryEntitiesInRadius(origin, radius);
        hits.forEach(({ target, dist }) => {
          const tPos = target.mesh ? target.mesh.position : target.position;
          if (tPos && Math.abs(tPos.y - origin.y) > radius * 0.58 + (target.radius || 2.5)) return;
          const falloff = Math.max(0.55, 1.0 - (dist / (radius + target.radius)) * 0.45);
          if (target.entity && target.entity.alive) {
            dealEntityDamage(target, {
              amount: baseDmg * falloff,
              element: 'frost',
              tag: grounded ? '2x KAR FIRTINASI!' : 'KAR FIRTINASI'
            });
            if (target.entity.alive) {
              target.entity.applyChill({ amount: chillFill });
            }
          }
        });
      }

      const groundH = mapManager.getLandingSupportHeight(origin.x, origin.y, origin.z);
      const distToSurface = origin.y - Math.max(0, groundH);
      if (groundH <= 0.1 && origin.y < radius * 0.95) {
        spawnWaterSteam(new THREE.Vector3(origin.x, 0.2, origin.z), radius * 0.08, 18, 0xe0f4ff, false);
        spawnWaterIceCluster(new THREE.Vector3(origin.x, 0, origin.z));
      } else if (distToSurface <= radius * 1.1) {
        const isBosphorusFlat =
          !mapManager.usesCustomAtmosphere() &&
          (Math.abs(groundH - 38.0) < 1.2 || Math.abs(groundH - 2.45) < 0.35);
        emitWorldImpact({
          pos: { x: origin.x, y: groundH, z: origin.z },
          radius,
          element: 'frost',
          intensity: grounded ? 1.8 : 1.35,
          kind: 'nova',
          hitType: isBosphorusFlat ? 'bridge' : 'terrain',
          onFlatSurface: isBosphorusFlat
        });
      }

      if (envState.rainIntensity > 0) {
        envSys.addWeatherZone({ x: origin.x, z: origin.z, radius, duration: 9.0, type: 'snow' });
      }

      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
      state.s3CooldownTotal = COMBAT_CONFIG.dragons.frost.stormCooldown || 1.0;
      state.s3Cooldown = state.s3CooldownTotal;
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'frost',
          kind: 'blizzard_nova',
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: Math.round(radius * 10) / 10,
          p: 1.0
        });
      }
      playBlizzardBurst();
    }

    // ========================================================================
    // YETENEK 4: YATAY BUZUL HORTUMU FIRLATMA (Pompalı Gibi Genişleyerek Saçılır!)
    // ========================================================================
    function fireGlacierTornado(power) {
      const cfg = COMBAT_CONFIG.dragons.frost;
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const startPos = getMouthWorldPosition(new THREE.Vector3()).addScaledVector(aimDir, 5.2);

      const gt = glacierTornadoes[glacierWriteIdx];
      glacierWriteIdx = (glacierWriteIdx + 1) % MAX_GLACIER_TORNADOES;
      gt.active = true;
      gt.pos.copy(startPos);
      gt.dir.copy(aimDir);
      gt.maxLife = cfg.glacierDuration || 3.6;
      gt.life = gt.maxLife;
      gt.power = power;
      gt.dmgTick = 0;
      gt.snowTick = 0;

      gt.grp.position.copy(startPos);
      gt.grp.lookAt(startPos.x + aimDir.x * 20, startPos.y + aimDir.y * 20, startPos.z + aimDir.z * 20);
      gt.grp.visible = true;

      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'frost',
          kind: 'glacier_tornado',
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(aimDir.x * 1000) / 1000,
          dy: Math.round(aimDir.y * 1000) / 1000,
          dz: Math.round(aimDir.z * 1000) / 1000,
          p: power,
          spd: cfg.glacierSpeed || 64.0,
          life: cfg.glacierDuration || 3.6
        });
      }

      // Final Saldırısı Etkisi: Ejderhanın kendi etrafında 1x (11m) yarıçaplı görsel buzul patlaması!
      const blastOrigin = dragonRoot.position.clone();
      const blastR = DRAGON_REF_RADIUS; // 1x = 11m (dibindekileri etkiler, güçlü görsel şok!)
      const waveGroup = new THREE.Group();
      waveGroup.position.copy(blastOrigin);
      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const domeMesh = new THREE.Mesh(sharedBlizzardDomeGeo, domeMat);
      waveGroup.add(domeMesh);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(sharedBlizzardRingGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      waveGroup.add(ringMesh);
      triggerFrostBurstLight(blastOrigin, 0x38bdf8, 45, blastR * 2.5);
      scene.add(waveGroup);
      blizzardWaves.push({
        group: waveGroup,
        domeMesh,
        domeMat,
        ringMesh,
        ringMat,
        targetRadius: blastR,
        age: 0,
        maxLife: 1.05
      });

      for (let i = 0; i < 36; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = blastR * (0.65 + Math.random() * 0.75);
        const vel = new THREE.Vector3(Math.cos(ang) * spd, (Math.random() - 0.3) * 10.0, Math.sin(ang) * spd);
        if (i % 2 === 0) {
          spawnCrystalShard(blastOrigin, vel, 0.85, 0.9 + Math.random() * 0.6);
        } else {
          spawnSnowParticle(blastOrigin, vel, 1.1, 1.0 + Math.random() * 0.8, blastOrigin, 3.2);
        }
      }
      if (queryEntitiesInRadius) {
        const nearHits = queryEntitiesInRadius(blastOrigin, blastR);
        nearHits.forEach(({ target }) => {
          if (!target.entity || !target.entity.alive) return;
          target.entity.applyChill({ amount: 22 });
          if (target.externalVelocity) {
            const tPos = target.mesh ? target.mesh.position : target.position;
            if (tPos) {
              const push = tPos.clone().sub(blastOrigin);
              if (push.lengthSq() > 0.0001) {
                push.normalize();
              } else {
                push.copy(aimDir);
              }
              target.externalVelocity.addScaledVector(push, 18.0);
            }
          }
        });
      }

      state.isChargingGlacier = false;
      state.glacierChargeTime = 0;
      state.glacierFullCuePlayed = false;
      glacierOrbGrp.visible = false;
      state.s4CooldownTotal = cfg.glacierCooldown || 1.0;
      state.s4Cooldown = state.s4CooldownTotal;
      visualState.spitAnimTimer = 0.36;
      playFrostGlacierLaunch();
    }

    function stopFrostAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.frostHumGain) audio.frostHumGain.gain.setTargetAtTime(0, t, 0.06);
      if (audio.frostVacuumGain) audio.frostVacuumGain.gain.setTargetAtTime(0, t, 0.06);
      stopFrostBladeSlash(0.06);
      stopFrostGlacierLaunch(0.08);
    }

    function onSelect() {
      state.isBreathingFrost = false;
      state.isChargingBlizzard = false;
      state.isChargingGlacier = false;
      glacierOrbGrp.visible = false;
      resetIceBladeState();
    }

    function onDeselect() {
      state.isBreathingFrost = false;
      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
      state.isChargingGlacier = false;
      state.glacierChargeTime = 0;
      glacierOrbGrp.visible = false;
      resetIceBladeState();
      visualState.wingFoldAmount = 0;
      visualState.neckTuckAmount = 0;
      visualState.tailCurlAmount = 0;
      visualState.chestEmissive = 0;
      visualState.remoteWeapon = null;
      stopFrostAudio();
    }

    function onAbilityChange(nextSlot) {
      // Başka yeteneğe geçildiğinde ağızdaki kılıç ışınlanmaz — buz kristallerine parçalanarak dağılır!
      if (nextSlot !== 1 && (state.bladeEquipped || state.bladePhase !== 'IDLE')) {
        shatterEquippedBlade();
      }
      if (nextSlot !== 2) state.isBreathingFrost = false;
      if (nextSlot !== 3 && state.isChargingBlizzard) {
        state.isChargingBlizzard = false;
        state.blizzardChargeTime = 0;
      }
      if (nextSlot !== 4 && state.isChargingGlacier) {
        state.isChargingGlacier = false;
        state.glacierChargeTime = 0;
        glacierOrbGrp.visible = false;
      }
    }

    function onFirePress(activeAbility) {
      if (activeAbility === 1) {
        // 1) Kılıç henüz ağızda değilse: ilk F kılıcı 0.50 sn içinde ağızda oluşturur!
        if (!state.bladeEquipped) {
          if (state.bladePhase === 'IDLE') {
            startEquipIceBlade();
          }
          return;
        }
        // 2) Kılıç ağızdaysa: sonraki her F doğrudan bir kılıç savurmasına denk gelir (1 -> 2 -> 3 -> 1)!
        if (state.s1Cooldown > 0) return;
        if (state.bladePhase === 'IDLE') {
          const nextStep = (state.comboStep % 3) + 1;
          startIceBladeSwing(nextStep);
        } else if (state.bladePhase === 'SWING' || state.bladePhase === 'FOLLOW') {
          state.bladeComboQueued = true;
        }
      } else if (activeAbility === 2) {
        state.isBreathingFrost = true;
      } else if (activeAbility === 3) {
        if (state.s3Cooldown <= 0 && !state.isChargingBlizzard) {
          state.isChargingBlizzard = true;
          state.blizzardChargeTime = 0;
        }
      } else if (activeAbility === 4) {
        if (state.s4Cooldown > 0 || state.isChargingGlacier) return;
        // Yatay Buzul Hortumu başladığında dikey uçuş (hover) pozisyonuna geçer!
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
        state.isChargingGlacier = true;
        state.glacierChargeTime = 0.0;
        state.glacierFullCuePlayed = false;
        glacierOrbGrp.visible = true;
      }
    }

    function onFireRelease(activeAbility) {
      if (activeAbility === 2) {
        state.isBreathingFrost = false;
      } else if (activeAbility === 3) {
        if (state.isChargingBlizzard) {
          const ratio = state.blizzardChargeTime / state.maxBlizzardChargeTime;
          if (ratio >= 0.995) {
            triggerBlizzardBurst();
          } else {
            state.isChargingBlizzard = false;
            state.blizzardChargeTime = 0;
          }
        }
      } else if (activeAbility === 4) {
        if (state.isChargingGlacier) {
          const cfg = COMBAT_CONFIG.dragons.frost;
          const ratio = state.glacierChargeTime / (cfg.glacierChargeTime || 2.1);
          if (ratio >= (cfg.glacierMinRatio || 0.45)) {
            fireGlacierTornado(THREE.MathUtils.clamp(ratio, 0.45, 1.0));
          } else {
            state.isChargingGlacier = false;
            state.glacierChargeTime = 0;
            glacierOrbGrp.visible = false;
          }
        }
      }
    }

    function onPause() {
      state.isBreathingFrost = false;
      state.isChargingBlizzard = false;
      state.blizzardChargeTime = 0;
      state.isChargingGlacier = false;
      state.glacierChargeTime = 0;
      glacierOrbGrp.visible = false;
      visualState.remoteWeapon = null;
      resetIceBladeState();
      stopFrostAudio();
    }

    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const tmpRight = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const tmpWorldUp = new THREE.Vector3(0, 1, 0);
    const tmpOrbPos = new THREE.Vector3();

    function update(dt, elapsed, keys, activeAbility) {
      const safeDt = Math.min(dt, 0.05);
      const cfg = COMBAT_CONFIG.dragons.frost;
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      if (state.s1Cooldown > 0) state.s1Cooldown = Math.max(0, state.s1Cooldown - safeDt);
      if (state.s3Cooldown > 0) state.s3Cooldown = Math.max(0, state.s3Cooldown - safeDt);
      if (state.s4Cooldown > 0) state.s4Cooldown = Math.max(0, state.s4Cooldown - safeDt);

      // Ağızdan sürekli dökülen hafif soğuk buhar parçacıkları
      state.mouthMistTimer += safeDt;
      if (state.mouthMistTimer > 0.1) {
        state.mouthMistTimer = 0;
        spawnSnowParticle(
          tmpMouthPos,
          new THREE.Vector3((Math.random() - 0.5) * 2.0, -1.4 - Math.random() * 1.1, (Math.random() - 0.5) * 2.0),
          0.65,
          0.42
        );
      }

      // ============================================================
      // YETENEK 1: BUZUL KILICI (İLK F: 0.50s OLUŞTURMA -> SONRAKİ HER F: SAVURMA & YAY DALGASI!)
      // ============================================================
      const bladeStep = state.comboStep || 1;
      const isReverse = bladeStep === 2; // 1 & 3: sağdan sola | 2: soldan sağa
      const dirSign = isReverse ? -1 : 1;
      const finisherScale = bladeStep === 3 ? 1.24 : 1.0;

      if (state.bladePhase === 'EQUIP') {
        // İLK F: Kılıç 0.50 sn içinde ağızda kabzadan uca doğru oluşur (saldırı atmaz, hazır tutar!)
        state.bladePhaseTimer += safeDt;
        const p = THREE.MathUtils.clamp(state.bladePhaseTimer / Math.max(0.05, state.bladePhaseDur), 0, 1);
        const ease = 1.0 - Math.pow(1.0 - p, 2.5);

        mouthIceBladeGrp.visible = true;
        visualState.jawOpenTarget = 0.22 + ease * 0.24;
        visualState.chestEmissive = 0.45 + ease * 0.55;
        mouthLight.intensity = 8 + ease * 14;

        const formScale = Math.max(0.02, ease);
        bladeLengthGrp.scale.set(0.6 + 0.4 * formScale, formScale, 0.6 + 0.4 * formScale);
        hiltGrp.scale.setScalar(0.35 + 0.65 * formScale);
        iceBladeDeepMat.opacity = 0.25 + 0.7 * formScale;
        iceBladeCoreMat.opacity = 0.3 + 0.68 * formScale;
        iceBladeAuraMat.opacity = 0.15 + 0.5 * formScale;

        // Kılıç oluşurken kafa hafifçe sağa dönük hazırlanır
        visualState.frostHeadYaw = THREE.MathUtils.lerp(visualState.frostHeadYaw, -0.32, 1.0 - Math.exp(-safeDt * 10.0));
        bladeSwingPivot.rotation.set(0.04, -0.16, 0);

        if (Math.random() < safeDt * 24) {
          spawnCrystalShard(
            tmpMouthPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.0, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3.0)),
            new THREE.Vector3((Math.random() - 0.5) * 6, -2.5 - Math.random() * 3, (Math.random() - 0.5) * 6),
            0.45,
            0.55 + ease * 0.45
          );
        }

        if (p >= 1.0) {
          state.bladeEquipped = true;
          state.bladePhase = 'IDLE';
          state.bladePhaseTimer = 0.0;
        }
      } else if (state.bladePhase === 'WINDUP') {
        // Her F basışında kısa akıcı gerilme (0.18s): kafa gerilme tarafına döner
        state.bladePhaseTimer += safeDt;
        const p = THREE.MathUtils.clamp(state.bladePhaseTimer / Math.max(0.05, state.bladePhaseDur), 0, 1);

        mouthIceBladeGrp.visible = true;
        bladeLengthGrp.scale.setScalar(finisherScale);
        hiltGrp.scale.setScalar(finisherScale);
        iceBladeDeepMat.opacity = 0.92;
        iceBladeCoreMat.opacity = 0.96;
        iceBladeAuraMat.opacity = 0.62;
        visualState.jawOpenTarget = 0.45;
        mouthLight.intensity = 16;

        visualState.frostHeadYaw = THREE.MathUtils.lerp(visualState.frostHeadYaw, -0.45 * dirSign * (bladeStep === 3 ? 1.18 : 1.0), 1.0 - Math.exp(-safeDt * 18.0));
        visualState.frostHeadPitch = THREE.MathUtils.lerp(visualState.frostHeadPitch, -0.10, 1.0 - Math.exp(-safeDt * 14.0));
        visualState.frostHeadRoll = THREE.MathUtils.lerp(visualState.frostHeadRoll, 0.14 * dirSign, 1.0 - Math.exp(-safeDt * 14.0));
        bladeSwingPivot.rotation.set(0.06, -0.18 * dirSign, 0);

        if (p >= 1.0) {
          state.bladePhase = 'SWING';
          state.bladePhaseTimer = 0.0;
          state.bladePhaseDur = bladeStep === 3 ? 0.36 : 0.32;
          state.bladeSwingFired = false;
        }
      } else if (state.bladePhase === 'SWING') {
        // Savurma: kafa ve kılıç birlikte karşı tarafa savrulur; TAM ORTADA (p >= 0.52) kavisli yay dalgası fırlar!
        state.bladePhaseTimer += safeDt;
        const p = THREE.MathUtils.clamp(state.bladePhaseTimer / Math.max(0.05, state.bladePhaseDur), 0, 1);
        const swingEase = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;

        mouthIceBladeGrp.visible = true;
        bladeLengthGrp.scale.setScalar(finisherScale);
        hiltGrp.scale.setScalar(finisherScale);
        visualState.jawOpenTarget = 0.58;
        mouthLight.intensity = 22 + Math.sin(p * Math.PI) * 14;

        const startYaw = -0.45 * dirSign * (bladeStep === 3 ? 1.18 : 1.0);
        const endYaw = 0.62 * dirSign * (bladeStep === 3 ? 1.2 : 1.0);
        visualState.frostHeadYaw = THREE.MathUtils.lerp(startYaw, endYaw, swingEase);
        visualState.frostHeadPitch = Math.sin(p * Math.PI) * 0.15;
        visualState.frostHeadRoll = THREE.MathUtils.lerp(0.14 * dirSign, -0.22 * dirSign, swingEase);

        bladeSwingPivot.rotation.set(
          Math.sin(p * Math.PI) * 0.14,
          THREE.MathUtils.lerp(-0.18 * dirSign, 2.45 * dirSign, swingEase),
          0
        );

        if (!state.bladeSwingFired && p >= 0.52) {
          state.bladeSwingFired = true;
          launchIceBladeWave(bladeStep);
        }

        if (p >= 1.0) {
          if (state.bladeComboQueued) {
            startIceBladeSwing((bladeStep % 3) + 1);
          } else {
            state.bladePhase = 'FOLLOW';
            state.bladePhaseTimer = 0.0;
            state.bladePhaseDur = 0.16;
            if (bladeStep >= 3) {
              state.s1CooldownTotal = cfg.bladeFullCooldown || 1.0;
              state.s1Cooldown = state.s1CooldownTotal;
            }
          }
        }
      } else if (state.bladePhase === 'FOLLOW') {
        state.bladePhaseTimer += safeDt;
        const p = THREE.MathUtils.clamp(state.bladePhaseTimer / Math.max(0.05, state.bladePhaseDur), 0, 1);

        visualState.frostHeadYaw = THREE.MathUtils.lerp(visualState.frostHeadYaw, 0.0, 1.0 - Math.exp(-safeDt * 12.0));
        visualState.frostHeadPitch = THREE.MathUtils.lerp(visualState.frostHeadPitch, 0.0, 1.0 - Math.exp(-safeDt * 12.0));
        visualState.frostHeadRoll = THREE.MathUtils.lerp(visualState.frostHeadRoll, 0.0, 1.0 - Math.exp(-safeDt * 12.0));

        if (state.bladeComboQueued && state.s1Cooldown <= 0) {
          startIceBladeSwing((bladeStep % 3) + 1);
        } else if (p >= 1.0) {
          state.bladePhase = 'IDLE';
        }
      } else {
        // IDLE: Kılıç ağızda çağrılıysa (bladeEquipped) sürekli ağızda hazır bekler!
        visualState.frostHeadYaw = THREE.MathUtils.lerp(visualState.frostHeadYaw, 0.0, 1.0 - Math.exp(-safeDt * 9.0));
        visualState.frostHeadPitch = THREE.MathUtils.lerp(visualState.frostHeadPitch, 0.0, 1.0 - Math.exp(-safeDt * 9.0));
        visualState.frostHeadRoll = THREE.MathUtils.lerp(visualState.frostHeadRoll, 0.0, 1.0 - Math.exp(-safeDt * 9.0));

        if (state.bladeEquipped) {
          mouthIceBladeGrp.visible = true;
          bladeLengthGrp.scale.setScalar(1.0);
          hiltGrp.scale.setScalar(1.0);
          iceBladeDeepMat.opacity = 0.88;
          iceBladeCoreMat.opacity = 0.94;
          iceBladeAuraMat.opacity = 0.48 + Math.sin(elapsed * 5.0) * 0.1;
          bladeOrientGrp.rotation.z = Math.PI / 2;
          bladeSwingPivot.rotation.set(0.04, THREE.MathUtils.lerp(bladeSwingPivot.rotation.y, -0.14, safeDt * 7.0), 0);
          visualState.jawOpenTarget = 0.24;
        } else {
          mouthIceBladeGrp.visible = false;
        }
      }

      // Çok oyunculu senkron: Ağızdaki Adula Buzul Kılıcı veya Buz 4 toplama küresi!
      if (mouthIceBladeGrp.visible) {
        const bSc = Math.round(Math.min(1.35, Math.max(0.05, bladeLengthGrp.scale.x)) * 100) / 100;
        const sw = Math.round((visualState.frostHeadYaw || 0) * 100) / 100;
        visualState.remoteWeapon = { t: 'frost_sword', p: bSc, s: sw };
      } else if (state.isChargingGlacier) {
        const gp = THREE.MathUtils.clamp(state.glacierChargeTime / (cfg.glacierChargeTime || 2.1), 0, 1);
        visualState.remoteWeapon = { t: 'frost_orb', p: Math.round(gp * 100) / 100 };
      } else {
        visualState.remoteWeapon = null;
      }

      let showChargeBar = false;
      let chargeRatio = 0;
      let isMaxed = false;
      let chargeLabel = '';
      let chargeValueText = '';
      let thresholdMark = null;
      let vacuumTargetGain = 0.0;
      let vacuumTargetFreq = 520;

      // ============================================================
      // YETENEK 2: BUZ NEFESİ (YOĞUN SOĞUK TOZ & DONMUŞ SİS — ALEV NEFESİ ÖLÇEĞİNDE!)
      // ============================================================
      if (state.isBreathingFrost && activeAbility === 2) {
        if (emitRemoteVfx) {
          remoteFrostBreathTimer += safeDt;
          if (remoteFrostBreathTimer >= 0.09) {
            remoteFrostBreathTimer = 0.0;
            emitRemoteVfx({
              elem: 'frost',
              kind: 'frost_breath',
              ox: Math.round(tmpMouthPos.x * 10) / 10,
              oy: Math.round(tmpMouthPos.y * 10) / 10,
              oz: Math.round(tmpMouthPos.z * 10) / 10,
              dx: Math.round(tmpAimDir.x * 1000) / 1000,
              dy: Math.round(tmpAimDir.y * 1000) / 1000,
              dz: Math.round(tmpAimDir.z * 1000) / 1000,
              p: 1.45,
              spd: 76
            });
          }
        }
        visualState.jawOpenTarget = 0.68;
        visualState.chestEmissive = 0.45;
        mouthLight.intensity = 0;
        vacuumTargetGain = 0.095;
        vacuumTargetFreq = 1350 + Math.sin(elapsed * 18) * 210;

        state.breathSpawnTimer += safeDt;
        if (state.breathSpawnTimer >= 0.016) {
          state.breathSpawnTimer = 0;
          const spread = 0.34; // Alev Nefesi gibi geniş yayılan koni!
          for (let k = 0; k < 4; k++) {
            const vel = tmpAimDir.clone().add(new THREE.Vector3(
              (Math.random() - 0.5) * spread,
              (Math.random() - 0.5) * spread,
              (Math.random() - 0.5) * spread
            )).normalize().multiplyScalar(92 + Math.random() * 34);
            spawnFrostDust(tmpMouthPos, vel, 0.92 + Math.random() * 0.28, 0.78, 5.2 + Math.random() * 1.8);
          }
          // Soğuk toz akımı içinde parlayan kar beyazı kristaller + savrulan kar taneleri!
          for (let c = 0; c < 2; c++) {
            const cVel = tmpAimDir.clone().add(new THREE.Vector3(
              (Math.random() - 0.5) * spread * 1.15,
              (Math.random() - 0.5) * spread * 1.15,
              (Math.random() - 0.5) * spread * 1.15
            )).normalize().multiplyScalar(96 + Math.random() * 30);
            spawnCrystalShard(tmpMouthPos, cVel, 0.72 + Math.random() * 0.25, 0.75 + Math.random() * 0.5);
            spawnSnowParticle(tmpMouthPos, cVel.clone().multiplyScalar(0.88), 0.85, 0.95 + Math.random() * 0.65);
          }
        }

        // Sürekli koni hasarı + Donma barı dolumu (Dumanın gerçek görsel koni sınırıyla birebir uyumlu!)
        state.breathDmgTick += safeDt;
        if (state.breathDmgTick >= 0.14) {
          const tick = state.breathDmgTick;
          state.breathDmgTick = 0;
          const range = cfg.breathRange || 48.0;
          if (queryEntitiesInRadius && dealEntityDamage) {
            const mid = tmpMouthPos.clone().addScaledVector(tmpAimDir, range * 0.5);
            const hits = queryEntitiesInRadius(mid, range * 0.52);
            hits.forEach(({ target }) => {
              if (!target.entity || !target.entity.alive) return;
              const tPos = target.mesh ? target.mesh.position : target.position;
              if (!tPos) return;
              const toT = tPos.clone().sub(tmpMouthPos);
              const along = toT.dot(tmpAimDir);
              if (along < 0.5 || along > range + (target.radius || 2.0)) return;
              // Işına dik mesafe: dumanın gerçek koni yarıçapı (1.1 + along * 0.175) içindeyse vurur!
              const perpSq = Math.max(0, toT.lengthSq() - along * along);
              const maxConeR = 1.1 + along * 0.175 + (target.radius || 2.0) * 0.65;
              if (perpSq > maxConeR * maxConeR) return;
              dealEntityDamage(target, {
                amount: (cfg.breathDps || 56) * tick,
                element: 'frost',
                isDot: true
              });
              if (target.entity.alive) {
                target.entity.applyChill({ amount: (cfg.breathChillPerSec || 36) * tick });
              }
            });
          }

          // Suya veya zemine değerse soğuk sis/buzlanma
          const probePos = tmpMouthPos.clone().addScaledVector(tmpAimDir, 38.0);
          const surf = mapManager.checkAttackSurfaceHit(probePos.x, probePos.y, probePos.z, 2.5);
          if (surf.hit && surf.type === 'water') {
            spawnWaterSteam(new THREE.Vector3(probePos.x, 0.25, probePos.z), 1.8, 5, 0xd8f3ff, false);
          }
        }
      } else {
        state.breathDmgTick = 0;
      }

      // ============================================================
      // YETENEK 3: KAR FIRTINASI ŞARJI
      // ============================================================
      if (state.isChargingBlizzard) {
        state.blizzardChargeTime = Math.min(state.maxBlizzardChargeTime, state.blizzardChargeTime + safeDt);
        chargeRatio = state.blizzardChargeTime / state.maxBlizzardChargeTime;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;

        const scaleTag = flight.isGrounded ? '2x YER — FULL DONMA' : '1x HAVA';
        chargeLabel = isMaxed ? `FIRTINA HAZIR (${scaleTag})` : `KAR FIRTINASI (${scaleTag})`;
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, chargeRatio, safeDt * 8);
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, chargeRatio, safeDt * 8);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, chargeRatio, safeDt * 8);
        visualState.bodyGlowIntensity = Math.max(visualState.bodyGlowIntensity, 0.35 + chargeRatio * 0.75);

        state.inwardPullTimer += safeDt;
        if (state.inwardPullTimer > 0.03) {
          state.inwardPullTimer = 0;
          spawnInwardSpark(dragonRoot.position, 0xbae6fd, 5.5, 6.5);
        }

        vacuumTargetGain = Math.max(vacuumTargetGain, 0.025 + chargeRatio * 0.065);
        vacuumTargetFreq = 760 - chargeRatio * 420;
      } else {
        visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, 0.0, safeDt * 7);
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, 0.0, safeDt * 7);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, 0.0, safeDt * 7);
      }

      // ============================================================
      // YETENEK 4: YATAY BUZUL HORTUMU ŞARJI (Ağzın Biraz Önünde Dışarıdan Güç Toplama!)
      // ============================================================
      if (state.isChargingGlacier) {
        const maxT = cfg.glacierChargeTime || 2.1;
        state.glacierChargeTime = Math.min(maxT, state.glacierChargeTime + safeDt);
        chargeRatio = THREE.MathUtils.clamp(state.glacierChargeTime / maxT, 0, 1);
        thresholdMark = cfg.glacierMinRatio || 0.45;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed
          ? 'BUZUL HORTUMU DOLU (BIRAK!)'
          : (chargeRatio >= thresholdMark ? 'BUZUL HORTUMU HAZIR' : 'DIŞARIDAN SOĞUK TOPLANIYOR');
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        // Küre ağzın içinde değil, ağzın 4.6 m ÖNÜNDE oluşur ve döner!
        tmpOrbPos.copy(tmpMouthPos).addScaledVector(tmpAimDir, 4.6);
        glacierOrbGrp.visible = true;
        glacierOrbGrp.position.copy(tmpOrbPos);
        glacierOrbGrp.lookAt(tmpOrbPos.x + tmpAimDir.x * 10, tmpOrbPos.y + tmpAimDir.y * 10, tmpOrbPos.z + tmpAimDir.z * 10);

        const sc = 0.42 + chargeRatio * 1.75;
        glacierOrbCore.scale.setScalar(sc);
        glacierOrbMid.scale.setScalar(sc * (1.0 + Math.sin(elapsed * 24) * 0.07));
        glacierOrbMid.rotation.z -= safeDt * 10.0;
        glacierOrbShell.scale.setScalar(sc * (1.0 + Math.cos(elapsed * 18) * 0.09));
        glacierOrbShell.rotation.z += safeDt * 8.0;
        visualState.jawOpenTarget = 0.35 + chargeRatio * 0.45;
        visualState.chestEmissive = 0.6 + chargeRatio * 0.85;
        mouthLight.intensity = 10 + chargeRatio * 24;

        // Dışarıdan içeri doğru kapanan soğuk hava çekim halkaları
        for (let r = 0; r < glacierInwardRings.length; r++) {
          const gr = glacierInwardRings[r];
          gr.phase = (gr.phase + safeDt * (1.2 + chargeRatio * 1.5)) % 1.0;
          const inward = 1.0 - gr.phase;
          gr.mesh.scale.setScalar(0.4 + inward * (5.2 + chargeRatio * 2.8));
          gr.mesh.position.z = inward * 2.6;
          gr.mesh.rotation.z = elapsed * (5.0 + r * 2.5);
          gr.mat.opacity = Math.sin(gr.phase * Math.PI) * (0.38 + chargeRatio * 0.55);
        }

        // Çevreden (10-22 m uzaktan!) GİRDAP ŞEKLİNDE dönerek ağız önündeki küreye çekilen kar ve kristaller!
        state.inwardPullTimer += safeDt;
        if (state.inwardPullTimer >= 0.018) {
          state.inwardPullTimer = 0;
          for (let k = 0; k < 3; k++) {
            const ang = Math.random() * Math.PI * 2;
            const elev = (Math.random() - 0.5) * Math.PI * 0.85;
            const dist = 10.0 + Math.random() * 12.0;
            const pPos = new THREE.Vector3(
              tmpOrbPos.x + Math.cos(ang) * Math.cos(elev) * dist,
              tmpOrbPos.y + Math.sin(elev) * dist,
              tmpOrbPos.z + Math.sin(ang) * Math.cos(elev) * dist
            );
            const toCenter = tmpOrbPos.clone().sub(pPos).normalize().multiplyScalar(dist * 1.55);
            // Teğetsel girdap hızı ekleyerek spiral şeklinde ağza çekilsin!
            const swirlSpeed = 4.6 + chargeRatio * 3.0;
            if (k === 0) {
              spawnCrystalShard(pPos, toCenter, 0.52, 0.7 + chargeRatio * 0.55);
            } else {
              spawnSnowParticle(pPos, toCenter, 0.58, 0.9 + chargeRatio * 0.75, tmpOrbPos, swirlSpeed);
            }
          }
        }

        vacuumTargetGain = Math.max(vacuumTargetGain, 0.04 + chargeRatio * 0.085);
        vacuumTargetFreq = 380 + chargeRatio * 640;

        if (isMaxed && !state.glacierFullCuePlayed) {
          state.glacierFullCuePlayed = true;
          playFrostChime(4);
        }
      } else {
        glacierOrbGrp.visible = false;
      }

      frostSharedTime.value = elapsed;
      if (!state.isBreathingFrost && !state.isChargingGlacier && !state.isChargingBlizzard) {
        mouthChargeCore.visible = false;
        mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, safeDt * 12);
        visualState.chestEmissive = THREE.MathUtils.lerp(visualState.chestEmissive, 0.08, safeDt * 6);
        visualState.bodyGlowIntensity = THREE.MathUtils.lerp(visualState.bodyGlowIntensity, 0.0, safeDt * 6);
      }

      // ============================================================
      // AKTİF BUZ KESME DALGALARI (Kesintisiz Kar Beyazı + Koyu Buz Mavisi Hilal & Kristal/Sis İzi!)
      // ============================================================
      for (let i = 0; i < MAX_ICE_SLASHES; i++) {
        const sw = iceSlashPool[i];
        if (!sw.active) continue;
        const step = (cfg.bladeWaveSpeed || 135.0) * safeDt;
        sw.dist += step;
        sw.pos.addScaledVector(sw.dir, step);
        sw.grp.position.copy(sw.pos);

        const fade = THREE.MathUtils.clamp(1.0 - sw.dist / sw.maxRange, 0, 1);
        const env = THREE.MathUtils.smoothstep(fade, 0.0, 0.25);
        sw.coreMat.opacity = env * 0.96;
        sw.bodyUniforms.uOpacity.value = env * 0.92;
        sw.auraMat.opacity = env * 0.62;

        // Arkasından parlayarak dökülen kar beyazı buz kristalleri + koyu buz mavisi soğuk sis izi!
        sw.trailTick += safeDt;
        if (sw.trailTick >= 0.018) {
          sw.trailTick = 0;
          tmpRight.crossVectors(sw.dir, tmpWorldUp);
          if (tmpRight.lengthSq() < 0.001) tmpRight.set(1, 0, 0);
          tmpRight.normalize();
          for (let k = 0; k < 2; k++) {
            const lat = (Math.random() - 0.5) * sw.width * 1.1;
            const pPos = sw.pos.clone().addScaledVector(tmpRight, lat);
            spawnCrystalShard(
              pPos,
              new THREE.Vector3((Math.random() - 0.5) * 5, -5.0 - Math.random() * 5.0, (Math.random() - 0.5) * 5),
              0.75 + Math.random() * 0.45,
              0.85 + Math.random() * 0.6
            );
            spawnFrostDust(
              pPos,
              new THREE.Vector3((Math.random() - 0.5) * 3.5, -1.2, (Math.random() - 0.5) * 3.5),
              0.7,
              1.05,
              3.2
            );
          }
        }

        // Hedef çarpışma kontrolü: İnce yatay hilalin gerçek 3D sınırlarıyla birebir eşleşir!
        if (queryEntitiesInRadius && dealEntityDamage) {
          const hits = queryEntitiesInRadius(sw.pos, sw.width * 0.52);
          const idx = Math.max(0, Math.min(2, sw.comboStep - 1));
          const dmg = (cfg.bladeComboDamage && cfg.bladeComboDamage[idx]) || 72;
          const chillAmt = (cfg.bladeComboChill && cfg.bladeComboChill[idx]) || 26;
          for (let h = 0; h < hits.length; h++) {
            const target = hits[h].target;
            if (sw.hitTargets.has(target.id) || !target.entity || !target.entity.alive) continue;
            const tPos = target.mesh ? target.mesh.position : target.position;
            if (tPos) {
              const tRad = (target.radius || 2.2) * 0.75;
              const dx = tPos.x - sw.pos.x;
              const dy = tPos.y - sw.pos.y;
              const dz = tPos.z - sw.pos.z;
              // Dikey kalınlık kontrolü (dalganın üstünden/altından geçeni vurmaz!)
              if (Math.abs(dy) > 2.4 + tRad) continue;
              // Dalga ilerleme eksenindeki ince derinlik kontrolü
              const fwdOff = Math.abs(dx * sw.dir.x + dy * sw.dir.y + dz * sw.dir.z);
              if (fwdOff > sw.width * 0.32 + tRad) continue;
            }
            sw.hitTargets.add(target.id);
            dealEntityDamage(target, {
              amount: dmg,
              element: 'frost',
              tag: sw.comboStep === 3 ? 'BUZUL KESME!' : 'BUZ KESMESİ'
            });
            if (target.entity.alive) {
              target.entity.applyChill({ amount: chillAmt });
            }
          }
        }

        // Duvar/yüzey temasında kristal patlaması
        const surf = mapManager.checkAttackSurfaceHit(sw.pos.x, sw.pos.y, sw.pos.z, 1.4);
        if (surf.hit || sw.dist >= sw.maxRange) {
          if (surf.hit) {
            spawnSurfaceParticles(sw.pos, 10, 0x7dd3fc, 0.9, 14.0);
            playFrostShatter();
          }
          sw.active = false;
          sw.grp.visible = false;
        }
      }

      // ============================================================
      // AKTİF YATAY BUZUL HORTUMLARI (Pompalı Gibi Genişleyerek Saçılır!)
      // ========================================================================
      let loudestGlacier = 0.0;
      let activeGlacierPos = null;
      let activeGlacierFade = 0.0;
      for (let i = 0; i < MAX_GLACIER_TORNADOES; i++) {
        const gt = glacierTornadoes[i];
        if (!gt.active) continue;
        gt.life -= safeDt;
        if (gt.life <= 0) {
          gt.active = false;
          gt.grp.visible = false;
          continue;
        }

        const prog = 1.0 - gt.life / gt.maxLife; // 0 -> 1
        const fadeOut = THREE.MathUtils.smoothstep(gt.life / gt.maxLife, 0.0, 0.25);

        const moveStep = (cfg.glacierSpeed || 64.0) * safeDt;
        gt.pos.addScaledVector(gt.dir, moveStep);
        gt.grp.position.copy(gt.pos);

        // Duvar / dağ / zemin temasında hortum parçalanıp yok olur — sesi de onunla beraber kesilir
        const wallHit = mapManager.checkAttackSurfaceHit(gt.pos.x, gt.pos.y, gt.pos.z, 2.0);
        if (wallHit.hit) {
          spawnSurfaceParticles(gt.pos, 18, 0x7dd3fc, 1.3, 22.0);
          playFrostShatter();
          gt.active = false;
          gt.grp.visible = false;
          continue;
        }

        if (fadeOut >= loudestGlacier) {
          loudestGlacier = fadeOut;
          activeGlacierPos = gt.pos;
          activeGlacierFade = fadeOut;
        }

        // Pompalı tüfek gibi ileri gittikçe genişleyen yatay 4 renkli final kasırgası!
        const startR = cfg.glacierStartRadius || 6.8;
        const endR = (cfg.glacierEndRadius || 32.0) * (0.78 + gt.power * 0.28);
        const curR = THREE.MathUtils.lerp(startR, endR, Math.pow(prog, 0.78));
        const curLen = THREE.MathUtils.lerp(16.0, 36.0, prog);

        gt.grp.scale.set(curR, curR, curLen);
        gt.outerCyl.rotation.z += safeDt * 7.2;
        gt.midCyl.rotation.z -= safeDt * 10.5;
        gt.innerCyl.rotation.z += safeDt * 14.5;
        gt.outerUniforms.uOpacity.value = fadeOut * 0.54;
        gt.midUniforms.uOpacity.value = fadeOut * 0.52;
        gt.innerUniforms.uOpacity.value = fadeOut * 0.64;

        for (let r = 0; r < gt.rings.length; r++) {
          const ring = gt.rings[r];
          ring.phase = (ring.phase + safeDt * 1.5) % 1.0;
          ring.mesh.position.z = -0.46 + ring.phase * 0.92;
          const rSc = THREE.MathUtils.lerp(0.48, 1.08, ring.phase);
          ring.mesh.scale.set(rSc, rSc, 1);
          ring.mesh.rotation.z = elapsed * (10 + r * 2);
          ring.mat.opacity = fadeOut * Math.sin(ring.phase * Math.PI) * 0.72;
        }

        // Kasırga duvarlarından etrafa saçılan bol kar tanesi, parlayan kristal ve koyu buz mavisi soğuk sis!
        gt.snowTick += safeDt;
        if (gt.snowTick >= 0.018) {
          gt.snowTick = 0;
          tmpRight.crossVectors(gt.dir, tmpWorldUp);
          if (tmpRight.lengthSq() < 0.001) tmpRight.set(1, 0, 0);
          tmpRight.normalize();
          tmpUp.crossVectors(tmpRight, gt.dir).normalize();
          for (let k = 0; k < 2; k++) {
            const ang = Math.random() * Math.PI * 2;
            const outDir = tmpRight.clone().multiplyScalar(Math.cos(ang)).addScaledVector(tmpUp, Math.sin(ang));
            const wallPos = gt.pos.clone().addScaledVector(outDir, curR * (0.65 + Math.random() * 0.4));
            const scatterVel = gt.dir.clone().multiplyScalar(18).addScaledVector(outDir, 10 + Math.random() * 10);
            if (k === 0) {
              spawnCrystalShard(wallPos, scatterVel, 0.65, 0.9 + prog * 0.7);
              spawnFrostDust(wallPos, scatterVel.clone().multiplyScalar(0.55), 0.72, 1.4, 4.2 + prog * 2.0);
            } else {
              spawnSnowParticle(wallPos, scatterVel, 0.65, 1.2 + prog * 1.1);
            }
          }
        }

        // Hedeflere hafif itme + sürekli hasar + yoğun Donma (Yatay hortumun gerçek silindir sınırıyla birebir!)
        gt.dmgTick += safeDt;
        if (gt.dmgTick >= 0.16) {
          const tick = gt.dmgTick;
          gt.dmgTick = 0;
          if (queryEntitiesInRadius && dealEntityDamage) {
            const searchR = Math.max(curR, curLen * 0.55) + 2.0;
            const hits = queryEntitiesInRadius(gt.pos, searchR);
            const dps = (cfg.glacierDps || 86) * (0.75 + gt.power * 0.3);
            const chillRate = (cfg.glacierChillPerSec || 48) * (0.75 + gt.power * 0.3);
            const pushImp = (cfg.glacierPushImpulse || 18.0) * (0.75 + gt.power * 0.3);
            for (let h = 0; h < hits.length; h++) {
              const target = hits[h].target;
              if (!target.entity || !target.entity.alive) continue;
              const tPos = target.mesh ? target.mesh.position : target.position;
              if (tPos) {
                const tRad = (target.radius || 2.2) * 0.7;
                const toT = tPos.clone().sub(gt.pos);
                const along = toT.dot(gt.dir);
                if (Math.abs(along) > curLen * 0.5 + tRad) continue;
                const perpSq = Math.max(0, toT.lengthSq() - along * along);
                const maxWallR = curR * 0.85 + tRad;
                if (perpSq > maxWallR * maxWallR) continue;
              }
              dealEntityDamage(target, {
                amount: dps * tick,
                element: 'frost',
                tag: 'BUZUL HORTUMU'
              });
              if (target.entity.alive) {
                target.entity.applyChill({ amount: chillRate * tick });
              }
              if (target.externalVelocity) {
                target.externalVelocity.addScaledVector(gt.dir, pushImp * tick * 4.5);
              }
            }
          }
        }
      }

      // Ses güncellemesi (Buz Nefesi / Kar Fırtınası / Yatay Buzul Hortumu)
      updateFrostGlacierAudio(activeGlacierPos !== null, activeGlacierPos, activeGlacierFade);
      if (audio.started && !audio.muted && audio.ctx && audio.frostVacuumGain) {
        const proceduralGlacierGain = audio.frostSfxBuffers.glacierLaunch ? 0.0 : loudestGlacier * 0.11;
        const finalGain = Math.max(vacuumTargetGain, proceduralGlacierGain);
        const finalFreq = proceduralGlacierGain > 0.005 ? 320 + loudestGlacier * 360 : vacuumTargetFreq;
        audio.frostVacuumFilter.frequency.setTargetAtTime(finalFreq, audio.ctx.currentTime, 0.06);
        audio.frostVacuumGain.gain.setTargetAtTime(finalGain, audio.ctx.currentTime, 0.06);
      }
      if (audio.started && !audio.muted && audio.ctx && audio.frostHumGain) {
        const humTarget = state.isChargingGlacier ? 0.045 : 0.0;
        audio.frostHumGain.gain.setTargetAtTime(humTarget, audio.ctx.currentTime, 0.08);
      }

      // ============================================================
      // HAVUZLU PARÇACIK GÜNCELLEMELERİ (Kristaller, Soğuk Toz, Kar, Dalgalar)
      // ============================================================
      let crystalDirty = false;
      for (let i = 0; i < CRYSTAL_SHARD_POOL; i++) {
        const p = crystalParticles[i];
        if (!p.active) continue;
        crystalDirty = true;
        p.life -= safeDt;
        if (p.life <= 0) {
          p.active = false;
          crystalDummy.scale.set(0, 0, 0);
          crystalDummy.updateMatrix();
          crystalInst.setMatrixAt(i, crystalDummy.matrix);
        } else {
          p.vel.y -= 12.0 * safeDt;
          p.pos.addScaledVector(p.vel, safeDt);
          const f = p.life / p.maxLife;
          crystalDummy.position.copy(p.pos);
          crystalDummy.rotation.set(elapsed * 8 + i, elapsed * 6, i);
          crystalDummy.scale.setScalar(p.scale * Math.min(1.0, f * 1.8));
          crystalDummy.updateMatrix();
          crystalInst.setMatrixAt(i, crystalDummy.matrix);
        }
      }
      if (crystalDirty) crystalInst.instanceMatrix.needsUpdate = true;

      let dustDirty = false;
      for (let i = 0; i < FROST_DUST_POOL; i++) {
        const p = frostDustParticles[i];
        if (!p.active) continue;
        dustDirty = true;
        p.life -= safeDt;
        if (p.life <= 0) {
          p.active = false;
          dustDummy.scale.set(0, 0, 0);
          dustDummy.updateMatrix();
          frostDustInst.setMatrixAt(i, dustDummy.matrix);
        } else {
          p.vel.multiplyScalar(Math.exp(-2.2 * safeDt));
          p.pos.addScaledVector(p.vel, safeDt);
          const prog = 1.0 - p.life / p.maxLife;
          const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, prog) * Math.sin((1.0 - prog) * Math.PI * 0.5 + 0.15);
          dustDummy.position.copy(p.pos);
          dustDummy.rotation.set(elapsed * 1.5 + i, elapsed * 1.2, 0);
          dustDummy.scale.setScalar(Math.max(0.01, sc));
          dustDummy.updateMatrix();
          frostDustInst.setMatrixAt(i, dustDummy.matrix);
        }
      }
      if (dustDirty) frostDustInst.instanceMatrix.needsUpdate = true;

      for (let i = waterIceChunks.length - 1; i >= 0; i--) {
        const ch = waterIceChunks[i];
        ch.age += safeDt;
        if (ch.age >= ch.maxLife) {
          scene.remove(ch.mesh);
          waterIceChunks.splice(i, 1);
        } else {
          ch.mesh.position.x += ch.driftX * safeDt;
          ch.mesh.position.z += ch.driftZ * safeDt;
          ch.mesh.position.y = 0.16 + Math.sin(elapsed * 2.6 + ch.seed) * 0.12;
          ch.mesh.rotation.y += safeDt * 0.45;
          if (ch.age > ch.maxLife - 1.5) {
            const f = Math.max(0, (ch.maxLife - ch.age) / 1.5);
            ch.mesh.scale.set(ch.baseScale * 1.35 * f, ch.baseScale * 0.45 * f, ch.baseScale * 1.2 * f);
          }
        }
      }

      if (frostBurstLightLife > 0) {
        frostBurstLightLife = Math.max(0, frostBurstLightLife - safeDt * 1.15);
        pooledFrostBurstLight.intensity = frostBurstLightPeak * frostBurstLightLife;
      }

      for (let i = blizzardWaves.length - 1; i >= 0; i--) {
        const w = blizzardWaves[i];
        w.age += safeDt;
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
        }
      }

      let snowDirty = false;
      for (let i = 0; i < SNOW_POOL; i++) {
        const p = snowParticles[i];
        if (!p.active) continue;
        snowDirty = true;
        p.life -= safeDt;
        if (p.life <= 0) {
          p.active = false;
          snowDummy.scale.set(0, 0, 0);
          snowDummy.updateMatrix();
          snowInst.setMatrixAt(i, snowDummy.matrix);
        } else {
          if (p.swirlSpeed > 0) {
            const dx = p.pos.x - p.center.x;
            const dz = p.pos.z - p.center.z;
            const len = Math.max(1.0, Math.hypot(dx, dz));
            p.pos.x += (-dz / len) * p.swirlSpeed * 9.0 * safeDt;
            p.pos.z += (dx / len) * p.swirlSpeed * 9.0 * safeDt;
            p.vel.multiplyScalar(0.95);
          }
          p.pos.addScaledVector(p.vel, safeDt);
          const f = p.life / p.maxLife;
          snowDummy.position.copy(p.pos);
          snowDummy.rotation.set(elapsed * 4 + i, elapsed * 3, 0);
          snowDummy.scale.setScalar(p.scale * Math.min(1.0, f * 1.6));
          snowDummy.updateMatrix();
          snowInst.setMatrixAt(i, snowDummy.matrix);
        }
      }
      if (snowDirty) snowInst.instanceMatrix.needsUpdate = true;

      const slot1DynamicName = state.bladeEquipped
        ? `Buzul Kılıcı (Hazır)`
        : 'Buzul Kılıcı (Çıkar)';

      return {
        showChargeBar,
        isMaxed,
        isArmedBlink: false,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        slot1DynamicName,
        slot1CooldownRatio: state.s1Cooldown > 0 ? state.s1Cooldown / Math.max(0.1, state.s1CooldownTotal) : 0,
        slot3CooldownRatio: state.s3Cooldown > 0 ? state.s3Cooldown / Math.max(0.1, state.s3CooldownTotal) : 0,
        slot4CooldownRatio: state.s4Cooldown > 0 ? state.s4Cooldown / Math.max(0.1, state.s4CooldownTotal) : 0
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
