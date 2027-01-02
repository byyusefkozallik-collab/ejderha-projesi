import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import {
  audio,
  playWaterJetFire,
  playWaterBubblePop,
  playWaterBubbleLaunch,
  playWaterTrapHit,
  playWaterShieldOpen,
  playWaterShieldAbsorb,
  playWaterVortexLaunch,
  playChargeMilestoneCue
} from '../core/audio.js';

const DEG_TO_RAD = Math.PI / 180;

export const waterDragonDef = {
  id: 'water',
  name: 'Su Ejderhası',
  subtitle: 'Tazyikli Su · Su Kabarcığı · Akıntı Küresi · Çift Su Hortumu',
  theme: {
    scalePalette: {
      bg: '#083459',
      scaleCenter: '#0f659c',
      scaleMid: '#0a4f80',
      scaleEdge: '#3aa3b3',
      roughBg: '#4c6678',
      roughScale: '#1c3a4f'
    },
    silhouetteScale: { x: 0.95, y: 0.96, z: 1.07 },
    wingScale: { x: 1.05, y: 1.0, z: 1.04 },
    tailScale: { x: 0.96, y: 0.96, z: 1.16 },
    hideDefaultHornsAndSpikes: true,
    useCustomWingMembranes: true,
    metalness: 0.16,
    roughness: 0.28,
    metalColor: 0x0d4f7a,
    hornColor: 0x0a3d61,
    eyeColor: 0xe6f9ff,
    gapBaseColor: 0x062440,
    hasChestCore: true,
    chestCoreColor: 0x7ce6b8,
    hasWingCrystals: false,
    wingBase: 0x7ce6b8,
    wingSubsurface: 0xaef5d5,
    wingGlowBoost: 0.16,
    wingVeinIntensity: 0.35,
    wingOpacity: 0.84,
    glowColorLow: 0x0a5d94,
    glowColorHigh: 0x7ce6b8,
    nightGlowIntensity: 0.30,
    trailColor: 0x8ef2c5,
    mouthCoreColor: 0xe6fff5,
    mouthAuraColor: 0x2ec4a6,
    mouthLightColor: 0x6ee7b7,
    previewKeyColor: 0xe2f7f5,
    previewRimColor: 0x6ee7b7,
    previewGapEmissive: 0x26b599,
    previewGapIntensity: 0.72,
    hudAccent: '#4de6b5',
    hudGlow: 'rgba(46, 196, 166, 0.46)',
    hudBarGradient: 'linear-gradient(90deg, #0b5d94, #22b5b8, #8cf2c8)',
    slot1: {
      icon: '💧',
      name: 'Tazyikli Su',
      title: 'Basılı tut: Ağzın önünde su küresi sıkışıp küçülür; bırakınca anlık yüksek basınçlı ince su lazeri fırlatır!'
    },
    slot2: {
      icon: '🫧',
      name: 'Su Kabarcığı',
      title: 'Basılı tut (±30° dar nişan): Etraftan kabarcıklar fışkırır; ejderha boyutunda kabarcık hedefi 1.7 sn kademeli hapseder + Islak!'
    },
    slot3: {
      icon: '🌊',
      name: 'Akıntı Küresi',
      title: '2 sn basılı tut, bırakınca 3.5 sn akan lacivert su kalkanı (~2x boyut) açılır (iptal edilemez): yavaşlar, mermi/lazer/nefes yutar + içine girene Islak!'
    },
    slot4: {
      icon: '🌀',
      name: 'Çift Su Hortumu',
      title: 'Hover\'da kanatları kapatıp yavaşça açarken 2 su küresi büyütür; finalde hedefleri içine çeken 2 dev yatay su hortumu fırlatır!'
    }
  },

  createController(ctx) {
    const {
      scene,
      mapManager,
      dragonSys,
      emitWorldImpact,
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
    const { dragonRoot, rig, mouthChargeCore, mouthLight, flight, aimState, visualState } = dragonSys;

    const waterSharedTime = { value: 0.0 };
    let bubbleSeq = 0;

    const state = {
      selected: false,

      // Yetenek 1: Tazyikli Su (Ağzın önünde sıkışıp küçülen küre -> anlık ince su lazeri)
      isChargingJet: false,
      jetChargeTime: 0.0,
      s1Cooldown: 0.0,
      s1CooldownTotal: 1.0,
      jetSparkTimer: 0.0,

      // Yetenek 2: Su Kabarcığı (Gitgide yoğunlaşan kabarcıklar + ±30° dar nişan + 1.7sn kademeli hapis)
      isChargingBubble: false,
      bubbleChargeTime: 0.0,
      bubbleReadyCuePlayed: false,
      bubbleEmitTimer: 0.0,
      bubblePopAudioTimer: 0.0,
      s2Cooldown: 0.0,
      s2CooldownTotal: 1.0,

      // Yetenek 3: Akıntı Küresi (2 sn şarj -> ~2x boyut, 3.5 sn, iptal edilemez, yavaşlar & saldırı kapalı)
      isChargingShield: false,
      shieldChargeTime: 0.0,
      shieldChargeReadyCue: false,
      shieldGatherTimer: 0.0,
      shieldActive: false,
      shieldRemaining: 0.0,
      shieldDuration: 3.5,
      shieldAbsorbPulse: 0.0,
      shieldWetTick: 0.0,
      shieldMistTimer: 0.0,
      s3Cooldown: 0.0,
      s3CooldownTotal: 1.0,

      // Yetenek 4: Çift Dev Yatay Su Hortumu (Hover: Kapan -> Kanat açılırken 2 küre büyüt -> Çift Hortum!)
      isChargingVortex: false,
      vortexChargeTime: 0.0,
      vortexHoldAtMax: 0.0,
      vortexMaxCuePlayed: false,
      vortexGatherTimer: 0.0,
      ultWingCloseAmount: 0.0,  // 0..1 kanat/gövde kapanması
      ultWingOpenAmount: 0.0,   // 0..1 kanatların yavaşça tam açılımı
      s4Cooldown: 0.0,
      s4CooldownTotal: 1.0
    };

    // Sabit tek ışık havuzu (çalışma zamanı PointLight oluşturulmaz -> 0 shader recompile!)
    const pooledWaterLight = new THREE.PointLight(0x38e8ff, 0, 95, 1.4);
    scene.add(pooledWaterLight);
    let burstLightLife = 0.0;
    let burstLightPeak = 0.0;
    function triggerWaterLight(pos, colorHex, peak, dist) {
      pooledWaterLight.color.setHex(colorHex);
      pooledWaterLight.position.copy(pos);
      pooledWaterLight.distance = dist;
      pooledWaterLight.intensity = peak;
      burstLightPeak = peak;
      burstLightLife = 1.0;
    }

    // ========================================================================
    // 0) HAVUZLU PARÇACIK SİSTEMLERİ (0-GC InstancedMesh: Kabarcıklar + Su Damlaları & Köpük)
    // ========================================================================
    const BUBBLE_POOL = 180;
    const bubblePoolGeo = new THREE.SphereGeometry(0.45, 10, 8);
    const bubblePoolMat = new THREE.ShaderMaterial({
      uniforms: { uTime: waterSharedTime },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
          float fresnel = pow(1.0 - ndv, 2.2);
          float spec = pow(max(dot(reflect(-normalize(vViewDir), normalize(vNormalV)), normalize(vec3(0.45, 0.8, 0.4))), 0.0), 18.0);
          vec3 deepNavy = vec3(0.015, 0.16, 0.40);
          vec3 oceanBlue = vec3(0.06, 0.38, 0.72);
          vec3 col = mix(deepNavy, oceanBlue, clamp(fresnel * 0.72 + spec * 0.90, 0.0, 1.0));
          float alpha = clamp(0.18 + fresnel * 0.72 + spec * 0.62, 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const bubbleInst = new THREE.InstancedMesh(bubblePoolGeo, bubblePoolMat, BUBBLE_POOL);
    bubbleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bubbleInst.frustumCulled = false;
    scene.add(bubbleInst);

    const bubbleDummy = new THREE.Object3D();
    const bubbleParticles = [];
    for (let i = 0; i < BUBBLE_POOL; i++) {
      bubbleDummy.scale.set(0, 0, 0);
      bubbleDummy.updateMatrix();
      bubbleInst.setMatrixAt(i, bubbleDummy.matrix);
      bubbleParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.0,
        scale: 1.0,
        seed: Math.random() * 10.0
      });
    }
    let bubbleWriteIdx = 0;

    function spawnBubbleParticle(pos, vel, life = 1.0, scale = 1.0) {
      const p = bubbleParticles[bubbleWriteIdx];
      bubbleWriteIdx = (bubbleWriteIdx + 1) % BUBBLE_POOL;
      p.active = true;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.life = life;
      p.maxLife = life;
      p.scale = scale;
    }

    const DROPLET_POOL = 260;
    const dropletInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.36, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.86,
        blending: THREE.NormalBlending,
        depthWrite: false
      }),
      DROPLET_POOL
    );
    dropletInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dropletInst.frustumCulled = false;
    scene.add(dropletInst);

    const dropDummy = new THREE.Object3D();
    const dropColTmp = new THREE.Color();
    const dropletPalette = [0x03396c, 0x05508c, 0x0a6bb0, 0x117ec7, 0x1e8cd4];
    const dropletParticles = [];
    for (let i = 0; i < DROPLET_POOL; i++) {
      dropDummy.scale.set(0, 0, 0);
      dropDummy.updateMatrix();
      dropletInst.setMatrixAt(i, dropDummy.matrix);
      dropletInst.setColorAt(i, dropColTmp.setHex(dropletPalette[i % dropletPalette.length]));
      dropletParticles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        scale: 1.0,
        gravity: 16.0,
        swirlCenter: null,
        swirlSpeed: 0.0
      });
    }
    if (dropletInst.instanceColor) dropletInst.instanceColor.needsUpdate = true;
    let dropletWriteIdx = 0;

    function spawnWaterDroplet(pos, vel, life = 0.72, scale = 1.0, gravity = 16.0, swirlCenter = null, swirlSpeed = 0.0) {
      const p = dropletParticles[dropletWriteIdx];
      dropletWriteIdx = (dropletWriteIdx + 1) % DROPLET_POOL;
      p.active = true;
      p.pos.copy(pos);
      p.vel.copy(vel);
      p.life = life;
      p.maxLife = life;
      p.scale = scale;
      p.gravity = gravity;
      if (swirlCenter) {
        if (!p.swirlCenter) p.swirlCenter = new THREE.Vector3();
        p.swirlCenter.copy(swirlCenter);
      } else {
        p.swirlCenter = null;
      }
      p.swirlSpeed = swirlSpeed;
    }

    // ========================================================================
    // 1) YETENEK 1: TAZYİKLİ SU — AĞZIN ÖNÜNDE SIKIŞIP KÜÇÜLEN KOYU OKYANUS KÜRESİ + İNCE SU LAZERİ
    // ========================================================================
    const jetChargeGroup = new THREE.Group();
    jetChargeGroup.visible = false;
    scene.add(jetChargeGroup);

    const jetOrbUniforms = {
      uTime: waterSharedTime,
      uCharge: { value: 0.0 }
    };
    const jetOrbMat = new THREE.ShaderMaterial({
      uniforms: jetOrbUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uCharge;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vObjPos;
        void main() {
          vec3 p = position;
          float freq = 5.5 + uCharge * 8.0;
          float amp = 0.065 * (1.0 - uCharge * 0.45);
          float ripple = sin(p.x * freq + uTime * 12.0) * cos(p.y * freq - uTime * 10.0) * sin(p.z * freq + uTime * 9.0);
          p += normal * ripple * amp;
          vObjPos = p;
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uCharge;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vObjPos;
        void main() {
          float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
          float fresnel = pow(1.0 - ndv, 2.0);
          float swirl = 0.5 + 0.5 * sin(atan(vObjPos.z, vObjPos.x) * 6.0 + vObjPos.y * 8.0 - uTime * (9.0 + uCharge * 12.0));
          float caustic = smoothstep(0.42, 0.92, swirl);
          // Koyu okyanus mavisi (açık mavi / buz mavisi yok!)
          vec3 deepOcean = vec3(0.01, 0.16, 0.38);
          vec3 oceanBlue = vec3(0.03, 0.34, 0.62);
          vec3 seaCrest = vec3(0.16, 0.56, 0.80);
          vec3 col = mix(deepOcean, oceanBlue, fresnel * 0.65 + caustic * 0.55);
          col = mix(col, seaCrest, clamp(uCharge * 0.55 + pow(fresnel, 1.8) * 0.42, 0.0, 1.0));
          float alpha = clamp(0.48 + fresnel * 0.44 + uCharge * 0.24 + caustic * 0.14, 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const jetChargeOrb = new THREE.Mesh(new THREE.SphereGeometry(1.0, 22, 18), jetOrbMat);
    const jetChargeInner = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 14, 12),
      new THREE.MeshBasicMaterial({
        color: 0x0b5ea8,
        transparent: true,
        opacity: 0.88,
        blending: THREE.NormalBlending,
        depthWrite: false
      })
    );
    jetChargeGroup.add(jetChargeOrb, jetChargeInner);

    // Halkalar yerine: Alev 4 (Alev Oku) gibi ejderhanın gövdesinden gelip ağız önündeki küreye spiral toplanan su akıntısı çizgileri!
    const JET_SPIRAL_POOL = 26;
    const jetSpiralGeo = new THREE.ConeGeometry(0.11, 2.95, 5);
    jetSpiralGeo.rotateX(Math.PI / 2);
    const jetSpiralStreaks = [];
    const jetSpiralColors = [0x03396c, 0x05508c, 0x0a6bb0];
    for (let i = 0; i < JET_SPIRAL_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: jetSpiralColors[i % jetSpiralColors.length],
        transparent: true,
        opacity: 0.0,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(jetSpiralGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      jetSpiralStreaks.push({
        mesh,
        mat,
        phase: i / JET_SPIRAL_POOL,
        angleOffset: (i / JET_SPIRAL_POOL) * Math.PI * 2,
        radialSpread: 0.72 + (i % 4) * 0.18,
        speed: 0.72 + (i % 5) * 0.16,
        bodyOffset: ((i % 6) - 1.5) * 1.15
      });
    }

    // Anlık Tek Vuruşluk İnce Su Lazeri Havuzu (2 slot -> seri atışlarda çakışmasız!)
    const MAX_JET_BEAMS = 2;
    const jetBeamCylGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 14, 1, true);
    jetBeamCylGeo.rotateX(Math.PI / 2);
    jetBeamCylGeo.translate(0, 0, 0.5); // 0 -> +1 Z boyunca uzanır
    const jetSprayRingGeo = new THREE.TorusGeometry(1.0, 0.08, 6, 20);
    const jetBeams = [];
    for (let i = 0; i < MAX_JET_BEAMS; i++) {
      const grp = new THREE.Group();
      grp.visible = false;

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0x0d72b8,
        transparent: true,
        opacity: 0.0,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const coreMesh = new THREE.Mesh(jetBeamCylGeo, coreMat);

      const sleeveUniforms = {
        uTime: waterSharedTime,
        uOpacity: { value: 0.0 }
      };
      const sleeveMat = new THREE.ShaderMaterial({
        uniforms: sleeveUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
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
          varying vec2 vUv;
          void main() {
            float endFade = smoothstep(0.0, 0.04, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
            float streamA = 0.5 + 0.5 * sin(vUv.x * 18.85 + vUv.y * 28.0 - uTime * 42.0);
            float streamB = 0.5 + 0.5 * cos(vUv.x * 31.4 - vUv.y * 36.0 - uTime * 54.0);
            float ribbon = smoothstep(0.22, 0.90, streamA * 0.6 + streamB * 0.4);
            vec3 col = mix(vec3(0.01, 0.18, 0.42), vec3(0.06, 0.46, 0.78), ribbon * 0.9);
            gl_FragColor = vec4(col, endFade * (0.42 + 0.58 * ribbon) * uOpacity);
          }
        `
      });
      const sleeveMesh = new THREE.Mesh(jetBeamCylGeo, sleeveMat);
      grp.add(sleeveMesh, coreMesh);

      const sprayRings = [];
      for (let r = 0; r < 6; r++) {
        const rm = new THREE.MeshBasicMaterial({
          color: r % 2 === 0 ? 0x0a63a6 : 0x023e73,
          transparent: true,
          opacity: 0.0,
          blending: THREE.NormalBlending,
          depthWrite: false
        });
        const ring = new THREE.Mesh(jetSprayRingGeo, rm);
        grp.add(ring);
        sprayRings.push({ mesh: ring, mat: rm, frac: (r + 0.45) / 6.2 });
      }

      scene.add(grp);
      jetBeams.push({
        active: false,
        grp,
        coreMesh,
        coreMat,
        sleeveMesh,
        sleeveUniforms,
        sprayRings,
        len: 100,
        radius: 0.4,
        life: 0,
        maxLife: 0.36
      });
    }
    let jetBeamWriteIdx = 0;

    // ========================================================================
    // 2) YETENEK 2: SU KABARCIĞI (EJDERHA BOYUTUNDA İRİDESAN KABARCIK + HAPİS KAFESİ!)
    // ========================================================================
    function createGiantBubbleMaterial() {
      const uniforms = {
        uTime: waterSharedTime,
        uOpacity: { value: 0.92 }
      };
      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vec3 p = position;
            // Akışkan organik kabarcık salınımı (katı top hissi yok!)
            float w = sin(p.y * 3.2 + uTime * 5.2) * cos(p.x * 2.9 - uTime * 4.4) * 0.075
                    + sin(p.z * 4.1 + uTime * 6.5) * 0.04;
            p += normal * w;
            vObjPos = p;
            vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
            vNormalV = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vec3 N = normalize(vNormalV);
            vec3 V = normalize(vViewDir);
            float ndv = abs(dot(N, V));
            float fresnel = pow(1.0 - ndv, 2.05);

            // Koyu okyanus / lacivert kabarcık tonu + derin mavi akışkan ışıltı
            float flow = 0.5 + 0.5 * sin(atan(vObjPos.z, vObjPos.x) * 4.0 + vObjPos.y * 4.2 - uTime * 4.8);
            float irid = 0.5 + 0.5 * sin(ndv * 9.0 + vObjPos.y * 3.0 + uTime * 2.6);
            vec3 deepNavy = vec3(0.01, 0.13, 0.36);
            vec3 oceanBlue = vec3(0.03, 0.31, 0.64);
            vec3 crestHighlight = vec3(0.24, 0.58, 0.86);

            vec3 col = mix(deepNavy, oceanBlue, irid * 0.52 + flow * 0.32);
            float spec1 = pow(max(dot(reflect(-V, N), normalize(vec3(0.55, 0.78, 0.35))), 0.0), 28.0);
            float spec2 = pow(max(dot(reflect(-V, N), normalize(vec3(-0.6, 0.45, 0.65))), 0.0), 16.0);
            col = mix(col, crestHighlight, clamp(fresnel * 0.68 + spec1 * 0.92 + spec2 * 0.42, 0.0, 1.0));

            float alpha = clamp((0.20 + fresnel * 0.68 + flow * 0.12 + spec1 * 0.55) * uOpacity, 0.0, 0.94);
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
      return { mat, uniforms };
    }

    const MAX_WATER_BUBBLES = 3;
    const giantBubbleGeo = new THREE.SphereGeometry(1.0, 26, 20);
    const bubbleInnerRingGeo = new THREE.TorusGeometry(0.92, 0.018, 6, 32);
    const activeBubbles = [];
    for (let i = 0; i < MAX_WATER_BUBBLES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const bObj = createGiantBubbleMaterial();
      const shell = new THREE.Mesh(giantBubbleGeo, bObj.mat);
      const swirlRingMat = new THREE.MeshBasicMaterial({
        color: 0x0a5ea8,
        transparent: true,
        opacity: 0.34,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const ringA = new THREE.Mesh(bubbleInnerRingGeo, swirlRingMat);
      const ringB = new THREE.Mesh(bubbleInnerRingGeo, swirlRingMat);
      ringB.rotation.x = Math.PI * 0.5;
      grp.add(shell, ringA, ringB);
      scene.add(grp);
      activeBubbles.push({
        active: false,
        oid: null,
        grp,
        shell,
        ringA,
        ringB,
        matUniforms: bObj.uniforms,
        swirlRingMat,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        radius: 4.5,
        speed: 78.0,
        damage: 74,
        life: 0,
        maxLife: 3.4,
        trailTick: 0
      });
    }
    let giantBubbleWriteIdx = 0;

    // Hedefleri 1.7 sn boyunca içine alan canlı Su Hapsi Küresi havuzu
    const MAX_TRAP_CAGES = 4;
    const trapCages = [];
    for (let i = 0; i < MAX_TRAP_CAGES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const bObj = createGiantBubbleMaterial();
      const shell = new THREE.Mesh(giantBubbleGeo, bObj.mat);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x0a5ea8,
        transparent: true,
        opacity: 0.52,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const ring = new THREE.Mesh(bubbleInnerRingGeo, ringMat);
      grp.add(shell, ring);
      scene.add(grp);
      trapCages.push({
        active: false,
        target: null,
        grp,
        ring,
        matUniforms: bObj.uniforms,
        ringMat,
        life: 0,
        maxLife: 1.7,
        radius: 5.0,
        bubbleTick: 0
      });
    }
    let trapCageWriteIdx = 0;

    function attachTrapCage(target, duration = 1.7) {
      if (!target) return;
      // Aynı hedefte zaten aktif kafes varsa süresini tazele
      let slot = trapCages.find((c) => c.active && c.target === target);
      if (!slot) {
        slot = trapCages[trapCageWriteIdx];
        trapCageWriteIdx = (trapCageWriteIdx + 1) % MAX_TRAP_CAGES;
      }
      slot.active = true;
      slot.target = target;
      slot.maxLife = duration;
      slot.life = duration;
      slot.radius = Math.max(4.6, (target.radius || 3.8) * 1.48);
      slot.bubbleTick = 0;
      slot.grp.scale.setScalar(slot.radius);
      slot.grp.position.copy(target.pos);
      slot.grp.visible = true;
    }

    // ========================================================================
    // 3) YETENEK 3: AKINTI KÜRESİ (~2x EJDERHA BOYUTU, AKAN DERE SHADER + MAĞARA KAMERA KORUMASI!)
    // ========================================================================
    const shieldGroup = new THREE.Group();
    shieldGroup.visible = false;
    dragonRoot.add(shieldGroup);

    const shieldUniforms = {
      uTime: waterSharedTime,
      uOpacity: { value: 0.0 },
      uAbsorbPulse: { value: 0.0 }
    };
    const shieldSphereMat = new THREE.ShaderMaterial({
      uniforms: shieldUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uAbsorbPulse;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vObjPos;
        varying float vCamDist;
        void main() {
          vec3 p = position;
          // Yüzey üzerinde sürekli akan dere dalgalanması (durgun cam gibi değil!)
          float az = atan(p.z, p.x);
          float flowWave = sin(az * 5.0 + p.y * 4.0 - uTime * 5.6) * 0.025
                         + cos(az * 8.0 - p.y * 5.5 + uTime * 7.2) * 0.016;
          p += normal * (flowWave + uAbsorbPulse * 0.045 * sin(p.y * 12.0 - uTime * 18.0));
          vObjPos = normalize(p);
          vec4 worldPos = modelMatrix * vec4(p, 1.0);
          vCamDist = length(cameraPosition - worldPos.xyz);
          vec4 mvPos = viewMatrix * worldPos;
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uAbsorbPulse;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vObjPos;
        varying float vCamDist;

        void main() {
          vec3 N = normalize(vNormalV);
          vec3 V = normalize(vViewDir);
          float ndv = abs(dot(N, V));
          float fresnel = pow(1.0 - ndv, 2.25);

          // Küre etrafında akan dere/nehir akıntısı şeritleri (çift yönlü sarmal akış!)
          float az = atan(vObjPos.z, vObjPos.x);
          float lat = vObjPos.y;
          float warp = sin(az * 3.0 + lat * 4.2 - uTime * 2.8) * 0.85;
          float riverA = 0.5 + 0.5 * sin(az * 7.0 + lat * 11.0 - uTime * 6.4 + warp);
          float riverB = 0.5 + 0.5 * cos(az * 11.0 - lat * 9.5 + uTime * 5.1 - warp * 1.2);
          float streamLines = smoothstep(0.54, 0.94, riverA * 0.62 + riverB * 0.48);
          float foamCrest = smoothstep(0.80, 0.98, riverA * riverB * 1.35 + uAbsorbPulse * 0.4);

          vec3 deepNavy = vec3(0.01, 0.14, 0.36);
          vec3 oceanBlue = vec3(0.03, 0.36, 0.70);
          vec3 foamCrestCol = vec3(0.24, 0.62, 0.88);

          vec3 col = mix(deepNavy, oceanBlue, streamLines * 0.82 + fresnel * 0.42);
          col = mix(col, foamCrestCol, clamp(foamCrest * 0.78 + fresnel * 0.34 + uAbsorbPulse * 0.42, 0.0, 1.0));

          // Mağara/tünel içi kamera pull-in koruması: merkez çok berrak, kenarlar canlı akan su akıntısı!
          float camClear = smoothstep(2.0, 11.0, vCamDist);
          float centerAlpha = 0.03 + streamLines * 0.12 + foamCrest * 0.14;
          float rimAlpha = fresnel * 0.62 + uAbsorbPulse * 0.24;
          float alpha = clamp((centerAlpha * (0.28 + 0.72 * camClear) + rimAlpha) * uOpacity, 0.0, 0.74);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const shieldSphereMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 34, 24), shieldSphereMat);
    shieldGroup.add(shieldSphereMesh);

    // Akıntı Küresi üzerinde dönen 3 zarif, ince akan dere akıntı şeridi
    const shieldBands = [];
    const shieldBandGeo = new THREE.TorusGeometry(1.005, 0.015, 8, 48);
    for (let b = 0; b < 3; b++) {
      const bUniforms = {
        uTime: waterSharedTime,
        uOpacity: { value: 0.0 },
        uSpeed: { value: (b % 2 === 0 ? 1 : -1) * (5.5 + b * 1.8) }
      };
      const bMat = new THREE.ShaderMaterial({
        uniforms: bUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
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
          uniform float uSpeed;
          varying vec2 vUv;
          void main() {
            float dash = smoothstep(0.32, 0.94, 0.5 + 0.5 * sin(vUv.x * 18.85 - uTime * uSpeed));
            vec3 col = mix(vec3(0.015, 0.22, 0.52), vec3(0.16, 0.52, 0.84), dash * 0.78);
            gl_FragColor = vec4(col, (0.20 + 0.76 * dash) * uOpacity);
          }
        `
      });
      const mesh = new THREE.Mesh(shieldBandGeo, bMat);
      mesh.rotation.set(0.52 * b + 0.3, 0.75 * b, 0.4 * b);
      shieldGroup.add(mesh);
      shieldBands.push({ mesh, uniforms: bUniforms, speedX: 0.45 + b * 0.25, speedY: 0.85 - b * 0.22 });
    }

    // ========================================================================
    // 4) YETENEK 4: KANAT ÖNÜNDE BÜYÜYEN 2 SU KÜRESİ + ÇİFT DEV YATAY SU HORTUMU!
    // ========================================================================
    function createWaterVortexMaterial(colorA, colorB, twist, speed) {
      const uniforms = {
        uTime: waterSharedTime,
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
        blending: THREE.NormalBlending,
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uTwist;
          uniform float uSpeed;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            // Yatay girdap boyunca canlı spiral su dalgası titreşimi!
            float wave = sin(uv.y * 14.0 - uTime * uSpeed * 0.65 + atan(p.y, p.x) * 3.0) * 0.095;
            p.x *= 1.0 + wave;
            p.y *= 1.0 + wave;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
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
            float endFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
            float spiralA = 0.5 + 0.5 * sin(vUv.x * 18.85 + vUv.y * uTwist - uTime * uSpeed);
            float spiralB = 0.5 + 0.5 * cos(vUv.x * 31.4 - vUv.y * (uTwist * 1.45) + uTime * (uSpeed * 1.25));
            float ribbon = smoothstep(0.20, 0.88, spiralA * 0.62 + spiralB * 0.45);
            float foam = smoothstep(0.76, 0.98, spiralA * spiralB * 1.45);
            vec3 col = mix(uColorA, uColorB, smoothstep(0.28, 0.90, ribbon));
            col = mix(col, vec3(0.32, 0.68, 0.92), foam * 0.65);
            gl_FragColor = vec4(col, endFade * (0.34 + 0.66 * ribbon) * uOpacity);
          }
        `
      });
      return { mat, uniforms };
    }

    // İki kanadın önünde büyüyen 2 yüksek basınçlı su küresi!
    const compRingGeo = new THREE.TorusGeometry(1.0, 0.055, 6, 26);
    const wingOrbs = [];
    for (let s = 0; s < 2; s++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const orbUniforms = {
        uTime: waterSharedTime,
        uCharge: { value: 0.0 }
      };
      const orbMat = new THREE.ShaderMaterial({
        uniforms: orbUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uCharge;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            vec3 p = position;
            float churn = sin(p.x * 5.0 + uTime * 11.0) * cos(p.y * 5.0 - uTime * 9.5) * 0.11 * (0.3 + 0.7 * uCharge);
            p += normal * churn;
            vObjPos = p;
            vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
            vNormalV = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uCharge;
          varying vec3 vNormalV;
          varying vec3 vViewDir;
          varying vec3 vObjPos;
          void main() {
            float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndv, 1.9);
            float swirl = 0.5 + 0.5 * sin(atan(vObjPos.z, vObjPos.x) * 7.0 + vObjPos.y * 9.0 - uTime * (8.0 + uCharge * 12.0));
            vec3 deepNavy = vec3(0.01, 0.14, 0.36);
            vec3 oceanBlue = vec3(0.03, 0.34, 0.68);
            vec3 crestHighlight = vec3(0.24, 0.60, 0.88);
            vec3 col = mix(deepNavy, oceanBlue, swirl * 0.65 + fresnel * 0.45);
            col = mix(col, crestHighlight, clamp(fresnel * 0.56 + uCharge * 0.42 + smoothstep(0.75, 0.98, swirl) * 0.36, 0.0, 1.0));
            float alpha = clamp(0.46 + fresnel * 0.46 + swirl * 0.16, 0.0, 0.94);
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.0, 22, 18), orbMat);
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 14, 12),
        new THREE.MeshBasicMaterial({
          color: 0x0a5ea8,
          transparent: true,
          opacity: 0.86,
          blending: THREE.NormalBlending,
          depthWrite: false
        })
      );
      grp.add(shell, core);

      const rings = [];
      for (let r = 0; r < 3; r++) {
        const rm = new THREE.MeshBasicMaterial({
          color: r === 0 ? 0x1674c0 : 0x03396c,
          transparent: true,
          opacity: 0.0,
          blending: THREE.NormalBlending,
          depthWrite: false
        });
        const ring = new THREE.Mesh(compRingGeo, rm);
        ring.rotation.set(r * 1.1, r * 0.8, 0);
        grp.add(ring);
        rings.push({ mesh: ring, mat: rm, phase: r / 3 });
      }
      scene.add(grp);
      wingOrbs.push({ side: s === 0 ? -1 : 1, grp, shell, core, orbUniforms, rings });
    }

    // Çift Dev Yatay Su Hortumu Havuzu (4 slot -> aynı anda 2 çift ulti bile temiz çalışır!)
    const MAX_WATER_VORTICES = 4;
    const wVortOuterGeo = new THREE.CylinderGeometry(1.0, 0.52, 1.0, 26, 10, true);
    wVortOuterGeo.rotateX(Math.PI / 2);
    const wVortMidGeo = new THREE.CylinderGeometry(0.76, 0.36, 0.96, 22, 8, true);
    wVortMidGeo.rotateX(Math.PI / 2);
    const wVortInnerGeo = new THREE.CylinderGeometry(0.44, 0.16, 0.90, 18, 6, true);
    wVortInnerGeo.rotateX(Math.PI / 2);
    const wVortRingGeo = new THREE.TorusGeometry(1.0, 0.095, 7, 26);

    const waterVortices = [];
    for (let i = 0; i < MAX_WATER_VORTICES; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const spinSign = i % 2 === 0 ? 1 : -1;
      const outerV = createWaterVortexMaterial(0x022147, 0x054682, 15.0 * spinSign, 13.5);
      const midV = createWaterVortexMaterial(0x033366, 0x0a5ea8, -20.0 * spinSign, 17.5);
      const innerV = createWaterVortexMaterial(0x054682, 0x1674c0, 24.0 * spinSign, 22.0);
      const outerCyl = new THREE.Mesh(wVortOuterGeo, outerV.mat);
      const midCyl = new THREE.Mesh(wVortMidGeo, midV.mat);
      const innerCyl = new THREE.Mesh(wVortInnerGeo, innerV.mat);
      grp.add(outerCyl, midCyl, innerCyl);

      const ringColors = [0x022c5e, 0x07569c, 0x1674c0];
      const rings = [];
      for (let r = 0; r < 6; r++) {
        const rm = new THREE.MeshBasicMaterial({
          color: ringColors[r % 3],
          transparent: true,
          opacity: 0.0,
          blending: THREE.NormalBlending,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(wVortRingGeo, rm);
        grp.add(mesh);
        rings.push({ mesh, mat: rm, phase: r / 6 });
      }
      scene.add(grp);
      waterVortices.push({
        active: false,
        spinSign,
        grp,
        outerCyl,
        midCyl,
        innerCyl,
        outerUniforms: outerV.uniforms,
        midUniforms: midV.uniforms,
        innerUniforms: innerV.uniforms,
        rings,
        pos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        life: 0,
        maxLife: 3.8,
        power: 1.0,
        dmgTick: 0,
        sprayTick: 0
      });
    }
    let vortexWriteIdx = 0;

    // ========================================================================
    // EKLENTİ ANİMASYON KATMANI: ULTİ KANAT KAPANMASI -> YAVAŞ AÇILIM POZU
    // ========================================================================
    function applyWaterUltAnimLayer(lCtx) {
      if (lCtx.dragonId !== 'water') return;
      const closeAmt = state.ultWingCloseAmount;
      const openAmt = state.ultWingOpenAmount;
      if (closeAmt <= 0.005 && openAmt <= 0.005) return;

      const r = lCtx.rig;
      if (closeAmt > 0.005) {
        // Faz 1: Hover'da kanatları/gövdeyi sıkıca koza gibi kapat (su toplama duruşu!)
        r.leftWingPivot.rotation.x = THREE.MathUtils.lerp(r.leftWingPivot.rotation.x, 0.34, closeAmt);
        r.rightWingPivot.rotation.x = THREE.MathUtils.lerp(r.rightWingPivot.rotation.x, 0.34, closeAmt);
        r.leftWingPivot.rotation.y = THREE.MathUtils.lerp(r.leftWingPivot.rotation.y, -0.82, closeAmt);
        r.rightWingPivot.rotation.y = THREE.MathUtils.lerp(r.rightWingPivot.rotation.y, 0.82, closeAmt);
        r.leftWingPivot.rotation.z = THREE.MathUtils.lerp(r.leftWingPivot.rotation.z, 1.18, closeAmt);
        r.rightWingPivot.rotation.z = THREE.MathUtils.lerp(r.rightWingPivot.rotation.z, -1.18, closeAmt);
        r.leftWingOuter.rotation.z = THREE.MathUtils.lerp(r.leftWingOuter.rotation.z, -1.48, closeAmt);
        r.rightWingOuter.rotation.z = THREE.MathUtils.lerp(r.rightWingOuter.rotation.z, 1.48, closeAmt);
      }
      if (openAmt > 0.005) {
        // Faz 2 & 3: Kanatları yavaşça görkemli biçimde tam aç, iki küreyi öne doğru kucakla!
        const shiver = openAmt > 0.85 ? Math.sin(lCtx.elapsed * 32.0) * 0.03 * (openAmt - 0.85) / 0.15 : 0;
        r.leftWingPivot.rotation.x = THREE.MathUtils.lerp(r.leftWingPivot.rotation.x, 0.18, openAmt);
        r.rightWingPivot.rotation.x = THREE.MathUtils.lerp(r.rightWingPivot.rotation.x, 0.18, openAmt);
        r.leftWingPivot.rotation.y = THREE.MathUtils.lerp(r.leftWingPivot.rotation.y, -0.32, openAmt);
        r.rightWingPivot.rotation.y = THREE.MathUtils.lerp(r.rightWingPivot.rotation.y, 0.32, openAmt);
        r.leftWingPivot.rotation.z = THREE.MathUtils.lerp(r.leftWingPivot.rotation.z, -0.14 + shiver, openAmt);
        r.rightWingPivot.rotation.z = THREE.MathUtils.lerp(r.rightWingPivot.rotation.z, 0.14 - shiver, openAmt);
        r.leftWingOuter.rotation.z = THREE.MathUtils.lerp(r.leftWingOuter.rotation.z, 0.18, openAmt);
        r.rightWingOuter.rotation.z = THREE.MathUtils.lerp(r.rightWingOuter.rotation.z, -0.18, openAmt);
      }
    }

    // ========================================================================
    // YARDIMCI FONKSİYONLAR: NİŞAN KISITI, SES, YETENEK FIRLATMALARI
    // ========================================================================
    function setNarrowBubbleAim(enabled) {
      if (!aimState) return;
      if (enabled) {
        const deg = (COMBAT_CONFIG.dragons.water && COMBAT_CONFIG.dragons.water.bubbleAimMaxDeg) || 30;
        const rad = deg * DEG_TO_RAD;
        aimState.maxYawOverride = rad;
        aimState.maxPitchUpOverride = rad;
        aimState.maxPitchDownOverride = -rad;
      } else {
        aimState.maxYawOverride = null;
        aimState.maxPitchUpOverride = null;
        aimState.maxPitchDownOverride = null;
      }
    }

    function stopWaterAudio() {
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      [audio.waterChargeGain, audio.waterBubbleGain, audio.waterShieldGain, audio.waterVortexGain].forEach((g) => {
        if (g) g.gain.setTargetAtTime(0.0, t, 0.05);
      });
    }

    function deactivateShield() {
      if (!state.shieldActive) return;
      state.shieldActive = false;
      state.shieldRemaining = 0.0;
      shieldGroup.visible = false;
      playerEntity.setWaterShield(false);
    }

    function onShieldAbsorb(impactPos = null) {
      if (!state.shieldActive) return;
      state.shieldAbsorbPulse = 1.0;
      playWaterShieldAbsorb();
      // Saldırının su akıntısına kapılıp sarmal biçimde kayboluş parçacıkları!
      const center = dragonRoot.position;
      const rad = (COMBAT_CONFIG.dragons.water && COMBAT_CONFIG.dragons.water.shieldRadius) || 15.5;
      const basePos = impactPos
        ? impactPos.clone()
        : center.clone().add(new THREE.Vector3((Math.random() - 0.5) * rad, (Math.random() - 0.5) * rad * 0.5, (Math.random() - 0.5) * rad));
      for (let i = 0; i < 16; i++) {
        const ang = Math.random() * Math.PI * 2;
        const p = basePos.clone().add(new THREE.Vector3(Math.cos(ang) * 2.2, (Math.random() - 0.5) * 2.2, Math.sin(ang) * 2.2));
        const vel = new THREE.Vector3((Math.random() - 0.5) * 8.0, 2.0 + Math.random() * 5.0, (Math.random() - 0.5) * 8.0);
        spawnWaterDroplet(p, vel, 0.65 + Math.random() * 0.35, 1.15 + Math.random() * 0.7, 4.0, center, 4.5);
      }
      for (let b = 0; b < 6; b++) {
        spawnBubbleParticle(
          basePos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)),
          new THREE.Vector3((Math.random() - 0.5) * 5, 3.0 + Math.random() * 4, (Math.random() - 0.5) * 5),
          0.9,
          1.1 + Math.random() * 0.6
        );
      }
    }

    // --- YETENEK 1 FIRLATMA: ANLIK TEK VURUŞLUK İNCE SU LAZERİ ---
    function fireWaterJet(chargeRatio) {
      const cfg = COMBAT_CONFIG.dragons.water;
      const origin = getMouthWorldPosition(new THREE.Vector3());
      const dir = getDragonAimDirection(new THREE.Vector3());
      const startPos = origin.clone().addScaledVector(dir, 3.2);
      const maxRange = cfg.jetRange || 180.0;

      // 1) Yüzey çarpışma mesafesini bul (raymarch)
      let surfaceDist = maxRange;
      let surfaceHitType = 'air';
      const probe = new THREE.Vector3();
      for (let d = 2.5; d <= maxRange; d += 2.2) {
        probe.copy(startPos).addScaledVector(dir, d);
        const surf = mapManager.checkAttackSurfaceHit(probe.x, probe.y, probe.z, 0.9);
        if (surf && surf.hit) {
          surfaceDist = d;
          surfaceHitType = surf.type || 'terrain';
          break;
        }
      }

      // 2) Varlık (entity) hitscan ışın sorgusu
      let finalDist = surfaceDist;
      const entHit = queryEntityHitRay ? queryEntityHitRay(startPos, dir, surfaceDist, cfg.jetBeamRadius || 1.55) : null;
      if (entHit && entHit.target) {
        finalDist = entHit.dist;
        const dmg = THREE.MathUtils.lerp(cfg.jetMinDamage || 56, cfg.jetMaxDamage || 158, chargeRatio);
        dealEntityDamage(entHit.target, {
          amount: dmg,
          element: 'water',
          tag: chargeRatio >= 0.95 ? 'TAZYİKLİ!' : ''
        });
      }

      const endPos = startPos.clone().addScaledVector(dir, finalDist);

      // 3) Anlık İnce Basınçlı Su Lazeri Görseli
      const beam = jetBeams[jetBeamWriteIdx];
      jetBeamWriteIdx = (jetBeamWriteIdx + 1) % MAX_JET_BEAMS;
      beam.active = true;
      beam.len = Math.max(4.0, finalDist);
      beam.radius = 0.28 + chargeRatio * 0.32; // Keskin, yüksek basınçlı belirgin ince su lazeri!
      beam.maxLife = 0.44 + chargeRatio * 0.14;
      beam.life = beam.maxLife;
      beam.grp.position.copy(startPos);
      beam.grp.lookAt(endPos);
      beam.coreMesh.scale.set(beam.radius * 0.72, beam.radius * 0.72, beam.len);
      beam.sleeveMesh.scale.set(beam.radius * 2.15, beam.radius * 2.15, beam.len);
      for (let r = 0; r < beam.sprayRings.length; r++) {
        const sr = beam.sprayRings[r];
        sr.mesh.position.set(0, 0, beam.len * sr.frac);
        sr.mesh.scale.setScalar(beam.radius * 2.2);
      }
      beam.grp.visible = true;

      // Çıkış ve çarpma noktasında su patlaması + köpük sıçraması
      for (let k = 0; k < 20; k++) {
        const spread = 12.0 + chargeRatio * 14.0;
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * spread - dir.x * 8.0,
          4.0 + Math.random() * 14.0,
          (Math.random() - 0.5) * spread - dir.z * 8.0
        );
        spawnWaterDroplet(endPos, vel, 0.55 + Math.random() * 0.4, 0.9 + chargeRatio * 0.7, 18.0);
      }
      for (let b = 0; b < 8; b++) {
        spawnBubbleParticle(
          endPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)),
          new THREE.Vector3((Math.random() - 0.5) * 9, 4.0 + Math.random() * 6, (Math.random() - 0.5) * 9),
          0.95,
          0.9 + Math.random() * 0.6
        );
      }

      if (!entHit && surfaceHitType === 'water') {
        spawnWaterSteam(new THREE.Vector3(endPos.x, 0.35, endPos.z), 1.6 + chargeRatio * 1.2, 10, 0xd4fcff, false);
      } else if (!entHit && surfaceHitType !== 'air') {
        emitWorldImpact({
          pos: { x: endPos.x, y: endPos.y, z: endPos.z },
          radius: 3.4 + chargeRatio * 3.0,
          element: 'water',
          intensity: 0.75 + chargeRatio * 0.5,
          kind: 'burst',
          hitType: surfaceHitType,
          onFlatSurface: surfaceHitType === 'bridge' || surfaceHitType === 'stone'
        });
      }

      triggerWaterLight(endPos, 0x0a5ca8, 20 + chargeRatio * 14, 60);
      visualState.spitAnimTimer = 0.28;
      visualState.cameraFx.hitShake = Math.max(visualState.cameraFx.hitShake || 0, 0.08 + chargeRatio * 0.10);
      playWaterJetFire(chargeRatio);

      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'water',
          kind: 'water_jet',
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(dir.x * 1000) / 1000,
          dy: Math.round(dir.y * 1000) / 1000,
          dz: Math.round(dir.z * 1000) / 1000,
          len: Math.round(beam.len * 10) / 10,
          rad: Math.round(beam.radius * 100) / 100,
          p: Math.round((0.6 + chargeRatio * 0.6) * 100) / 100
        });
      }

      state.s1CooldownTotal = cfg.jetCooldown || 1.0;
      state.s1Cooldown = state.s1CooldownTotal;
    }

    // --- YETENEK 2 FIRLATMA: EJDERHA BOYUTUNDA SU KABARCIĞI ---
    function launchWaterBubble(chargeRatio) {
      const cfg = COMBAT_CONFIG.dragons.water;
      const origin = getMouthWorldPosition(new THREE.Vector3());
      const dir = getDragonAimDirection(new THREE.Vector3());
      const startPos = origin.clone().addScaledVector(dir, 5.2);

      const slot = activeBubbles[giantBubbleWriteIdx];
      giantBubbleWriteIdx = (giantBubbleWriteIdx + 1) % MAX_WATER_BUBBLES;
      slot.active = true;
      slot.oid = 'wb_' + (++bubbleSeq);
      slot.pos.copy(startPos);
      slot.dir.copy(dir);
      slot.radius = (cfg.bubbleRadius || 4.5) * (0.9 + chargeRatio * 0.14);
      slot.speed = (cfg.bubbleSpeed || 78.0) * (0.92 + chargeRatio * 0.12);
      slot.damage = Math.round((cfg.bubbleDamage || 74) * (0.85 + chargeRatio * 0.25));
      slot.maxLife = cfg.bubbleMaxLife || 3.4;
      slot.life = slot.maxLife;
      slot.trailTick = 0;

      slot.grp.position.copy(startPos);
      slot.grp.scale.setScalar(slot.radius);
      slot.matUniforms.uOpacity.value = 0.94;
      slot.swirlRingMat.opacity = 0.52;
      slot.grp.visible = true;

      for (let i = 0; i < 18; i++) {
        spawnBubbleParticle(
          startPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4)),
          dir.clone().multiplyScalar(18 + Math.random() * 14).add(new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10)),
          0.9 + Math.random() * 0.5,
          0.9 + Math.random() * 0.85
        );
      }

      visualState.spitAnimTimer = 0.32;
      playWaterBubbleLaunch();

      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'water',
          kind: 'water_bubble',
          oid: slot.oid,
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(dir.x * 1000) / 1000,
          dy: Math.round(dir.y * 1000) / 1000,
          dz: Math.round(dir.z * 1000) / 1000,
          spd: Math.round(slot.speed),
          rad: Math.round(slot.radius * 10) / 10,
          p: 1.0,
          life: slot.maxLife
        });
      }

      state.s2CooldownTotal = cfg.bubbleCooldown || 7.5;
      state.s2Cooldown = state.s2CooldownTotal;
    }

    // --- YETENEK 3 BAŞLATMA: AKINTI KÜRESİ (~2x BOYUT, ~3.5 SN) ---
    function activateWaterShield() {
      const cfg = COMBAT_CONFIG.dragons.water;
      state.shieldDuration = cfg.shieldDuration || 3.5;
      state.shieldRemaining = state.shieldDuration;
      state.shieldActive = true;
      state.shieldAbsorbPulse = 0.55;
      state.shieldWetTick = 0.0;

      const rad = cfg.shieldRadius || 15.5;
      shieldGroup.scale.setScalar(rad);
      shieldGroup.visible = true;
      playerEntity.setWaterShield(true, state.shieldDuration);
      playWaterShieldOpen();

      // Açılış su dalgası damlaları
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const elev = (Math.random() - 0.5) * Math.PI * 0.65;
        const dir = new THREE.Vector3(Math.cos(ang) * Math.cos(elev), Math.sin(elev), Math.sin(ang) * Math.cos(elev));
        const p = dragonRoot.position.clone().addScaledVector(dir, rad * 0.55);
        spawnWaterDroplet(p, dir.multiplyScalar(14.0), 0.72, 1.25, 3.0, dragonRoot.position, 3.2);
      }

      state.s3CooldownTotal = cfg.shieldCooldown || 10.5;
      state.s3Cooldown = state.s3CooldownTotal;
    }

    // --- YETENEK 4 FIRLATMA: 2 DEVASA YATAY SU HORTUMU ---
    const tmpRight = new THREE.Vector3();
    const tmpWorldUp = new THREE.Vector3(0, 1, 0);

    function fireTwinWaterVortices(powerRatio) {
      const cfg = COMBAT_CONFIG.dragons.water;
      const dir = getDragonAimDirection(new THREE.Vector3());
      tmpRight.crossVectors(dir, tmpWorldUp);
      if (tmpRight.lengthSq() < 0.001) tmpRight.set(1, 0, 0);
      else tmpRight.normalize();

      const wingOffset = cfg.vortexWingOffset || 9.2;
      const basePos = dragonRoot.position.clone().addScaledVector(dir, 10.5);

      [-1, 1].forEach((side) => {
        const v = waterVortices[vortexWriteIdx];
        vortexWriteIdx = (vortexWriteIdx + 1) % MAX_WATER_VORTICES;
        v.active = true;
        v.spinSign = side;
        v.power = powerRatio;
        v.maxLife = cfg.vortexDuration || 3.8;
        v.life = v.maxLife;
        v.dmgTick = 0;
        v.sprayTick = 0;
        v.dir.copy(dir);
        v.pos.copy(basePos).addScaledVector(tmpRight, side * wingOffset);

        v.grp.position.copy(v.pos);
        v.grp.lookAt(v.pos.x + dir.x * 20, v.pos.y + dir.y * 20, v.pos.z + dir.z * 20);
        v.grp.visible = true;

        // Çıkışta köpüklü su halkası ve damla patlaması
        for (let k = 0; k < 22; k++) {
          const ang = (k / 22) * Math.PI * 2;
          const p = v.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 4.5, (Math.random() - 0.5) * 4.5, Math.sin(ang) * 4.5));
          const vel = dir.clone().multiplyScalar(28 + Math.random() * 24).add(new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14));
          spawnWaterDroplet(p, vel, 0.8 + Math.random() * 0.4, 1.35 + Math.random() * 0.7, 10.0);
        }

        if (emitRemoteVfx) {
          emitRemoteVfx({
            elem: 'water',
            kind: 'water_vortex',
            ox: Math.round(v.pos.x * 10) / 10,
            oy: Math.round(v.pos.y * 10) / 10,
            oz: Math.round(v.pos.z * 10) / 10,
            dx: Math.round(dir.x * 1000) / 1000,
            dy: Math.round(dir.y * 1000) / 1000,
            dz: Math.round(dir.z * 1000) / 1000,
            spd: Math.round(cfg.vortexSpeed || 62),
            rad: Math.round((cfg.vortexRadius || 10.8) * 10) / 10,
            p: Math.round(powerRatio * 100) / 100,
            life: v.maxLife
          });
        }
      });

      triggerWaterLight(basePos, 0x0a5ea8, 36, 110);
      visualState.wingBurstBounce = 1.0;
      visualState.cameraFx.hitShake = Math.max(visualState.cameraFx.hitShake || 0, 0.24);
      playWaterVortexLaunch();

      state.isChargingVortex = false;
      state.vortexChargeTime = 0.0;
      state.vortexHoldAtMax = 0.0;
      state.vortexMaxCuePlayed = false;
      wingOrbs.forEach((wo) => {
        wo.grp.visible = false;
      });
      state.s4CooldownTotal = cfg.vortexCooldown || 13.5;
      state.s4Cooldown = state.s4CooldownTotal;
    }

    // ========================================================================
    // YAŞAM DÖNGÜSÜ & GİRDİ KANCALARI
    // ========================================================================
    function cancelCharging() {
      state.isChargingJet = false;
      state.jetChargeTime = 0.0;
      jetChargeGroup.visible = false;
      for (let s = 0; s < JET_SPIRAL_POOL; s++) {
        jetSpiralStreaks[s].mesh.visible = false;
      }

      state.isChargingBubble = false;
      state.bubbleChargeTime = 0.0;
      state.bubbleReadyCuePlayed = false;
      setNarrowBubbleAim(false);

      state.isChargingShield = false;
      state.shieldChargeTime = 0.0;
      state.shieldChargeReadyCue = false;

      state.isChargingVortex = false;
      state.vortexChargeTime = 0.0;
      state.vortexHoldAtMax = 0.0;
      state.vortexMaxCuePlayed = false;
      wingOrbs.forEach((wo) => {
        wo.grp.visible = false;
      });
      visualState.remoteWeapon = null;
    }

    function onSelect() {
      state.selected = true;
      if (dragonSys.registerAnimLayer) {
        dragonSys.registerAnimLayer('water_ult_wings', applyWaterUltAnimLayer, { priority: 20 });
      }
    }

    function onDeselect() {
      state.selected = false;
      cancelCharging();
      deactivateShield();
      state.ultWingCloseAmount = 0.0;
      state.ultWingOpenAmount = 0.0;
      if (dragonSys.unregisterAnimLayer) {
        dragonSys.unregisterAnimLayer('water_ult_wings');
      }
      stopWaterAudio();
    }

    function canSwitchAbility() {
      // Akıntı Küresi aktifken yalnızca savunma/hareket yapılabilir!
      if (state.shieldActive) return false;
      return true;
    }

    function onAbilityChange() {
      cancelCharging();
      stopWaterAudio();
    }

    function onFirePress(activeAbility) {
      // Akıntı Küresi aktifken erken iptal YOK, başka yetenek kullanılamaz!
      if (state.shieldActive) {
        return;
      }

      if (activeAbility === 1) {
        if (state.s1Cooldown > 0 || state.isChargingJet) return;
        state.isChargingJet = true;
        state.jetChargeTime = 0.0;
        jetChargeGroup.visible = true;
      } else if (activeAbility === 2) {
        if (state.s2Cooldown > 0 || state.isChargingBubble) return;
        state.isChargingBubble = true;
        state.bubbleChargeTime = 0.0;
        state.bubbleReadyCuePlayed = false;
        setNarrowBubbleAim(true);
        playWaterBubblePop(0.95, 0.09);
      } else if (activeAbility === 3) {
        if (state.s3Cooldown > 0 || state.isChargingShield) return;
        state.isChargingShield = true;
        state.shieldChargeTime = 0.0;
        state.shieldChargeReadyCue = false;
      } else if (activeAbility === 4) {
        if (state.s4Cooldown > 0 || state.isChargingVortex) return;
        // Hover moduna otomatik pürüzsüz geçiş
        if (flight.mode === 'grounded') {
          dragonRoot.position.y += 4.5;
          flight.mode = 'airborne';
          flight.isGrounded = false;
          flight.isSliding = false;
          flight.hoverMode = true;
          flight.hoverBlend = 0.35;
          flight.speed = 0.0;
          flight.vel.set(0, 4.5, 0);
        } else if (!flight.hoverMode) {
          flight.hoverMode = true;
        }
        state.isChargingVortex = true;
        state.vortexChargeTime = 0.0;
        state.vortexHoldAtMax = 0.0;
        state.vortexMaxCuePlayed = false;
      }
    }

    function onFireRelease(activeAbility) {
      const cfg = COMBAT_CONFIG.dragons.water;
      if (activeAbility === 1 && state.isChargingJet) {
        const ratio = THREE.MathUtils.clamp(state.jetChargeTime / (cfg.jetMaxChargeTime || 1.5), 0, 1);
        state.isChargingJet = false;
        state.jetChargeTime = 0.0;
        jetChargeGroup.visible = false;
        fireWaterJet(ratio);
      } else if (activeAbility === 2 && state.isChargingBubble) {
        const ratio = THREE.MathUtils.clamp(state.bubbleChargeTime / (cfg.bubbleChargeTime || 1.75), 0, 1);
        state.isChargingBubble = false;
        state.bubbleChargeTime = 0.0;
        state.bubbleReadyCuePlayed = false;
        setNarrowBubbleAim(false);
        if (ratio >= (cfg.bubbleMinChargeRatio || 0.65)) {
          launchWaterBubble(ratio);
        }
      } else if (activeAbility === 3 && state.isChargingShield) {
        const chargeDur = cfg.shieldChargeTime || 2.0;
        const ratio = state.shieldChargeTime / chargeDur;
        state.isChargingShield = false;
        state.shieldChargeTime = 0.0;
        state.shieldChargeReadyCue = false;
        if (ratio >= 0.995) {
          activateWaterShield();
        }
      } else if (activeAbility === 4 && state.isChargingVortex) {
        const ratio = THREE.MathUtils.clamp(state.vortexChargeTime / (cfg.vortexChargeTime || 2.3), 0, 1);
        if (ratio >= (cfg.vortexMinRatio || 0.72)) {
          fireTwinWaterVortices(ratio);
        } else {
          state.isChargingVortex = false;
          state.vortexChargeTime = 0.0;
          state.vortexHoldAtMax = 0.0;
          state.vortexMaxCuePlayed = false;
          wingOrbs.forEach((wo) => {
            wo.grp.visible = false;
          });
        }
      }
    }

    function onPause() {
      cancelCharging();
      stopWaterAudio();
    }

    // ========================================================================
    // ANA GÜNCELLEME DÖNGÜSÜ (0-GC Vektörler, Shader, Fizik & Ses)
    // ========================================================================
    const tmpMouthPos = new THREE.Vector3();
    const tmpAimDir = new THREE.Vector3();
    const tmpOrbPos = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const tmpDelta = new THREE.Vector3();
    const tmpRadial = new THREE.Vector3();
    const tmpTangent = new THREE.Vector3();
    const tmpWingPos = new THREE.Vector3();

    function update(dt, elapsed) {
      const safeDt = Math.min(dt, 0.05);
      const cfg = COMBAT_CONFIG.dragons.water;
      waterSharedTime.value = elapsed;

      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      if (state.s1Cooldown > 0) state.s1Cooldown = Math.max(0, state.s1Cooldown - safeDt);
      if (state.s2Cooldown > 0) state.s2Cooldown = Math.max(0, state.s2Cooldown - safeDt);
      if (state.s3Cooldown > 0) state.s3Cooldown = Math.max(0, state.s3Cooldown - safeDt);
      if (state.s4Cooldown > 0) state.s4Cooldown = Math.max(0, state.s4Cooldown - safeDt);

      let showChargeBar = false;
      let chargeRatio = 0.0;
      let isMaxed = false;
      let chargeLabel = '';
      let chargeValueText = '';
      let thresholdMark = null;
      let waterChargeGainTarget = 0.0;
      let waterChargeFreqTarget = 620;
      let waterBubbleGainTarget = 0.0;
      let waterBubbleFreqTarget = 520;
      let waterShieldGainTarget = 0.0;
      let waterVortexGainTarget = 0.0;

      // ============================================================
      // 1) YETENEK 1: TAZYİKLİ SU ŞARJI (Ağzın önünde sıkışıp küçülen küre!)
      // ============================================================
      if (state.isChargingJet) {
        const maxT = cfg.jetMaxChargeTime || 1.5;
        state.jetChargeTime = Math.min(maxT, state.jetChargeTime + safeDt);
        chargeRatio = THREE.MathUtils.clamp(state.jetChargeTime / maxT, 0, 1);
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed ? 'MAKSİMUM BASINÇ!' : 'TAZYİKLİ SU SIKIŞIYOR';
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        // Küre ağzın içinde DEĞİL, 3.6m ÖNÜNDE durur ve şarj edildikçe 2.45 -> 0.56 sıkışarak küçülür!
        tmpOrbPos.copy(tmpMouthPos).addScaledVector(tmpAimDir, 3.6);
        jetChargeGroup.visible = true;
        jetChargeGroup.position.copy(tmpOrbPos);
        jetChargeGroup.lookAt(tmpOrbPos.x + tmpAimDir.x * 10, tmpOrbPos.y + tmpAimDir.y * 10, tmpOrbPos.z + tmpAimDir.z * 10);

        const compressRadius = THREE.MathUtils.lerp(2.45, 0.56, Math.pow(chargeRatio, 0.82));
        const jitter = chargeRatio > 0.7 ? Math.sin(elapsed * 42.0) * 0.05 * chargeRatio : 0.0;
        jetChargeOrb.scale.setScalar(compressRadius + jitter);
        jetChargeInner.scale.setScalar(compressRadius * (0.44 + chargeRatio * 0.34));
        jetOrbUniforms.uCharge.value = chargeRatio;

        // Alev 4 (Alev Oku) gibi: ejderhanın gövdesinden gelen koyu okyanus mavisi su akıntıları spiral olarak ağız önündeki küreye toplanır!
        tmpRight.crossVectors(tmpAimDir, tmpWorldUp);
        if (tmpRight.lengthSq() < 0.001) tmpRight.set(1, 0, 0);
        else tmpRight.normalize();
        tmpUp.crossVectors(tmpRight, tmpAimDir).normalize();

        const activeSpirals = Math.min(JET_SPIRAL_POOL, Math.floor(8 + chargeRatio * (JET_SPIRAL_POOL - 8)));
        for (let s = 0; s < JET_SPIRAL_POOL; s++) {
          const st = jetSpiralStreaks[s];
          if (s >= activeSpirals) {
            st.mesh.visible = false;
            continue;
          }
          st.mesh.visible = true;
          st.phase = (st.phase + safeDt * st.speed * (0.9 + chargeRatio * 1.15)) % 1.0;
          const u = st.phase;       // 0 = gövdede / kanatlarda, 1 = ağız önündeki küreye girdi
          const inward = 1.0 - u;   // 1 = gövde tarafında geniş, 0 = kürenin içinde

          // Başlangıç noktası ejderha gövdesi/omuzlarından öne doğru sarmal akar
          const spineBaseX = THREE.MathUtils.lerp(dragonRoot.position.x, tmpOrbPos.x, u);
          const spineBaseY = THREE.MathUtils.lerp(dragonRoot.position.y, tmpOrbPos.y, u);
          const spineBaseZ = THREE.MathUtils.lerp(dragonRoot.position.z, tmpOrbPos.z, u);

          const swirlR = compressRadius * 0.35 + inward * (4.2 + chargeRatio * 2.2) * st.radialSpread;
          const ang = st.angleOffset + u * Math.PI * 3.2 + elapsed * 3.8;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);

          st.mesh.position.set(
            spineBaseX + (tmpRight.x * cosA + tmpUp.x * sinA) * swirlR,
            spineBaseY + (tmpRight.y * cosA + tmpUp.y * sinA) * swirlR,
            spineBaseZ + (tmpRight.z * cosA + tmpUp.z * sinA) * swirlR
          );

          // Teğetsel ileri-içe yönelim (akıntı çizgisi küreye doğru kıvrılarak akar!)
          const nextU = Math.min(1.0, u + 0.08);
          const nextIn = 1.0 - nextU;
          const nextBaseX = THREE.MathUtils.lerp(dragonRoot.position.x, tmpOrbPos.x, nextU);
          const nextBaseY = THREE.MathUtils.lerp(dragonRoot.position.y, tmpOrbPos.y, nextU);
          const nextBaseZ = THREE.MathUtils.lerp(dragonRoot.position.z, tmpOrbPos.z, nextU);
          const nextR = compressRadius * 0.35 + nextIn * (4.2 + chargeRatio * 2.2) * st.radialSpread;
          const nextAng = ang + 0.38;
          st.mesh.lookAt(
            nextBaseX + (tmpRight.x * Math.cos(nextAng) + tmpUp.x * Math.sin(nextAng)) * nextR,
            nextBaseY + (tmpRight.y * Math.cos(nextAng) + tmpUp.y * Math.sin(nextAng)) * nextR,
            nextBaseZ + (tmpRight.z * Math.cos(nextAng) + tmpUp.z * Math.sin(nextAng)) * nextR
          );

          const lenScale = (0.72 + inward * (0.95 + chargeRatio * 0.6)) * 0.70;
          const thickScale = 0.78 + chargeRatio * 0.45;
          st.mesh.scale.set(thickScale, thickScale, lenScale);
          st.mat.opacity = Math.sin(u * Math.PI) * (0.58 + chargeRatio * 0.36);
        }

        // Çevreden küreye çekilen su damlacıkları
        state.jetSparkTimer += safeDt;
        if (state.jetSparkTimer >= 0.024) {
          state.jetSparkTimer = 0.0;
          const ang = Math.random() * Math.PI * 2;
          const elev = (Math.random() - 0.5) * Math.PI * 0.8;
          const dist = 3.2 + Math.random() * 3.5;
          const pPos = new THREE.Vector3(
            tmpOrbPos.x + Math.cos(ang) * Math.cos(elev) * dist,
            tmpOrbPos.y + Math.sin(elev) * dist,
            tmpOrbPos.z + Math.sin(ang) * Math.cos(elev) * dist
          );
          const toOrb = tmpOrbPos.clone().sub(pPos).normalize().multiplyScalar(dist * 2.2);
          spawnWaterDroplet(pPos, toOrb, 0.38, 0.65 + chargeRatio * 0.35, 0.0);
        }

        visualState.jawOpenTarget = 0.32 + chargeRatio * 0.32;
        visualState.chestEmissive = 0.45 + chargeRatio * 0.85;
        mouthLight.intensity = 8 + chargeRatio * 18;
        waterChargeGainTarget = 0.045 + chargeRatio * 0.075;
        waterChargeFreqTarget = 520 + chargeRatio * 1450;
      } else {
        jetChargeGroup.visible = false;
        for (let s = 0; s < JET_SPIRAL_POOL; s++) {
          jetSpiralStreaks[s].mesh.visible = false;
        }
      }

      // ============================================================
      // 2) YETENEK 2: SU KABARCIĞI ŞARJI (Gitgide artan kabarcıklar + ±30° dar nişan!)
      // ============================================================
      if (state.isChargingBubble) {
        const maxT = cfg.bubbleChargeTime || 1.75;
        state.bubbleChargeTime = Math.min(maxT, state.bubbleChargeTime + safeDt);
        chargeRatio = THREE.MathUtils.clamp(state.bubbleChargeTime / maxT, 0, 1);
        thresholdMark = cfg.bubbleMinChargeRatio || 0.65;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed ? 'KABARCIK HAZIR (±30° · BIRAK!)' : 'SU KABARCIĞI (±30° DAR NİŞAN)';
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        // Dolum ilerledikçe gövdenin her yerinden yoğunlaşarak kabarcık fışkırır!
        state.bubbleEmitTimer += safeDt;
        const emitInterval = THREE.MathUtils.lerp(0.085, 0.014, chargeRatio * chargeRatio);
        if (state.bubbleEmitTimer >= emitInterval) {
          state.bubbleEmitTimer = 0.0;
          const burstCount = chargeRatio > 0.78 ? 4 : (chargeRatio > 0.4 ? 2 : 1);
          for (let b = 0; b < burstCount; b++) {
            const spreadR = 2.8 + chargeRatio * 4.5;
            const ang = Math.random() * Math.PI * 2;
            const p = new THREE.Vector3(
              dragonRoot.position.x + Math.cos(ang) * spreadR * Math.random(),
              dragonRoot.position.y + (Math.random() - 0.35) * 4.2,
              dragonRoot.position.z + Math.sin(ang) * spreadR * Math.random()
            );
            const burstOut = chargeRatio > 0.75 ? 11.0 : 4.5;
            const vel = new THREE.Vector3(
              Math.cos(ang) * burstOut * (0.4 + Math.random() * 0.7),
              2.5 + Math.random() * (4.5 + chargeRatio * 6.0),
              Math.sin(ang) * burstOut * (0.4 + Math.random() * 0.7)
            );
            spawnBubbleParticle(p, vel, 0.85 + Math.random() * 0.55, 0.65 + chargeRatio * 1.15 + Math.random() * 0.55);
          }
        }

        // Artan kabarcık "pıt/bloop" sesleri
        state.bubblePopAudioTimer += safeDt;
        const popInterval = THREE.MathUtils.lerp(0.32, 0.09, chargeRatio);
        if (state.bubblePopAudioTimer >= popInterval) {
          state.bubblePopAudioTimer = 0.0;
          playWaterBubblePop(0.85 + chargeRatio * 0.55 + Math.random() * 0.25, 0.045 + chargeRatio * 0.04);
        }

        visualState.bodyGlowColor = 0x0a5ea8;
        visualState.bodyGlowIntensity = Math.max(visualState.bodyGlowIntensity, 0.28 + chargeRatio * 0.62);
        visualState.chestEmissive = 0.4 + chargeRatio * 0.75;
        visualState.jawOpenTarget = 0.22 + chargeRatio * 0.28;
        waterBubbleGainTarget = 0.035 + chargeRatio * 0.085;
        waterBubbleFreqTarget = 460 + chargeRatio * 560;

        if (isMaxed && !state.bubbleReadyCuePlayed) {
          state.bubbleReadyCuePlayed = true;
          playChargeMilestoneCue('water', 3, true);
        }
      }

      // ============================================================
      // 3) YETENEK 3: AKINTI KÜRESİ (2 sn Şarj -> 3.5 sn İptal Edilemez Lacivert Küre + İçine Girene Islak!)
      // ============================================================
      if (state.isChargingShield) {
        const chargeDur = cfg.shieldChargeTime || 2.0;
        state.shieldChargeTime = Math.min(chargeDur, state.shieldChargeTime + safeDt);
        chargeRatio = THREE.MathUtils.clamp(state.shieldChargeTime / chargeDur, 0, 1);
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;
        chargeLabel = isMaxed ? 'AKINTI KÜRESİ HAZIR (BIRAK!)' : 'AKINTI KÜRESİ TOPLANIYOR';
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        visualState.bodyGlowColor = 0x0a5ea8;
        visualState.bodyGlowIntensity = Math.max(visualState.bodyGlowIntensity, 0.25 + chargeRatio * 0.55);
        visualState.chestEmissive = 0.4 + chargeRatio * 0.65;
        waterShieldGainTarget = 0.02 + chargeRatio * 0.05;

        state.shieldGatherTimer += safeDt;
        const gatherInt = THREE.MathUtils.lerp(0.055, 0.022, chargeRatio);
        if (state.shieldGatherTimer >= gatherInt) {
          state.shieldGatherTimer = 0.0;
          const ang = Math.random() * Math.PI * 2;
          const elev = (Math.random() - 0.5) * Math.PI * 0.7;
          const dist = 7.5 + Math.random() * 8.0;
          const p = new THREE.Vector3(
            dragonRoot.position.x + Math.cos(ang) * Math.cos(elev) * dist,
            dragonRoot.position.y + Math.sin(elev) * dist,
            dragonRoot.position.z + Math.sin(ang) * Math.cos(elev) * dist
          );
          const toCenter = dragonRoot.position.clone().sub(p).normalize().multiplyScalar(dist * 1.45);
          spawnWaterDroplet(p, toCenter, 0.52, 0.85 + chargeRatio * 0.55, 0.0, dragonRoot.position, 4.0);
        }

        if (isMaxed && !state.shieldChargeReadyCue) {
          state.shieldChargeReadyCue = true;
          playChargeMilestoneCue('water', 3, true);
        }
      }

      if (state.shieldActive) {
        state.shieldRemaining = Math.max(0, state.shieldRemaining - safeDt);
        const fadeIn = THREE.MathUtils.clamp((state.shieldDuration - state.shieldRemaining) / 0.25, 0, 1);
        const fadeOut = THREE.MathUtils.clamp(state.shieldRemaining / 0.35, 0, 1);
        const alphaEnv = Math.min(fadeIn, fadeOut);

        shieldGroup.visible = true;
        const rad = cfg.shieldRadius || 15.5;
        const breathe = 1.0 + Math.sin(elapsed * 3.8) * 0.018;
        shieldGroup.scale.setScalar(rad * (0.78 + 0.22 * fadeIn) * breathe);
        shieldUniforms.uOpacity.value = alphaEnv * 0.96;

        if (state.shieldAbsorbPulse > 0) {
          state.shieldAbsorbPulse = Math.max(0, state.shieldAbsorbPulse - safeDt * 2.8);
        }
        shieldUniforms.uAbsorbPulse.value = state.shieldAbsorbPulse;

        for (let b = 0; b < shieldBands.length; b++) {
          const sb = shieldBands[b];
          sb.mesh.rotation.x += safeDt * sb.speedX;
          sb.mesh.rotation.y += safeDt * sb.speedY;
          sb.uniforms.uOpacity.value = alphaEnv * 0.34;
        }

        // Küre etrafında akan dere damlacıkları
        state.shieldMistTimer += safeDt;
        if (state.shieldMistTimer >= 0.045) {
          state.shieldMistTimer = 0.0;
          const ang = Math.random() * Math.PI * 2;
          const elev = (Math.random() - 0.5) * Math.PI * 0.72;
          const p = new THREE.Vector3(
            dragonRoot.position.x + Math.cos(ang) * Math.cos(elev) * rad,
            dragonRoot.position.y + Math.sin(elev) * rad,
            dragonRoot.position.z + Math.sin(ang) * Math.cos(elev) * rad
          );
          spawnWaterDroplet(p, new THREE.Vector3(0, 1.2, 0), 0.75, 0.95, 1.5, dragonRoot.position, 2.8);
        }

        // Kürenin içinden geçmeye çalışan hedeflere 'Islak (wet)' uygula!
        state.shieldWetTick += safeDt;
        if (state.shieldWetTick >= 0.16 && queryEntitiesInRadius) {
          state.shieldWetTick = 0.0;
          const inside = queryEntitiesInRadius(dragonRoot.position, rad);
          for (let h = 0; h < inside.length; h++) {
            const t = inside[h].target;
            if (t && t.entity && t.entity.alive && typeof t.entity.applyWet === 'function') {
              t.entity.applyWet(cfg.wetDuration || 6.0);
              spawnWaterDroplet(
                t.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)),
                new THREE.Vector3((Math.random() - 0.5) * 6, 3.5, (Math.random() - 0.5) * 6),
                0.65,
                1.0,
                8.0
              );
            }
          }
        }

        showChargeBar = true;
        chargeRatio = THREE.MathUtils.clamp(state.shieldRemaining / Math.max(0.1, state.shieldDuration), 0, 1);
        isMaxed = true;
        chargeLabel = 'AKINTI KÜRESİ AKTİF';
        chargeValueText = `${state.shieldRemaining.toFixed(1)}s`;
        visualState.bodyGlowColor = 0x0a5ea8;
        visualState.bodyGlowIntensity = Math.max(visualState.bodyGlowIntensity, 0.45 + state.shieldAbsorbPulse * 0.4);
        waterShieldGainTarget = 0.075 * alphaEnv;

        if (state.shieldRemaining <= 0) {
          deactivateShield();
        }
      } else {
        shieldGroup.visible = false;
      }

      // ============================================================
      // 4) YETENEK 4: ÇİFT DEV YATAY SU HORTUMU ŞARJI (Kapan -> Kanat Açılırken 2 Küre Büyür!)
      // ============================================================
      if (state.isChargingVortex) {
        const closeDur = cfg.vortexCloseDuration || 0.65;
        const openDur = cfg.vortexOpenDuration || 1.65;
        const totalDur = closeDur + openDur;

        state.vortexChargeTime = Math.min(totalDur, state.vortexChargeTime + safeDt);
        chargeRatio = THREE.MathUtils.clamp(state.vortexChargeTime / totalDur, 0, 1);
        thresholdMark = cfg.vortexMinRatio || 0.72;
        isMaxed = chargeRatio >= 0.995;
        showChargeBar = true;

        let targetClose = 0.0;
        let targetOpen = 0.0;
        let orbScaleRatio = 0.0;

        if (state.vortexChargeTime < closeDur) {
          // Faz 1: Kanatlar/gövde kapanır, etrafta su toplanır!
          const pClose = THREE.MathUtils.clamp(state.vortexChargeTime / closeDur, 0, 1);
          targetClose = THREE.MathUtils.smoothstep(pClose, 0, 1);
          targetOpen = 0.0;
          orbScaleRatio = 0.0;
          chargeLabel = 'SU TOPLANIYOR (KAPANMA)';
        } else {
          // Faz 2 & 3: Kanatlar yavaşça açılır -> açılma oranıyla doğru orantılı 2 su küresi büyür & kızışır!
          const pOpen = THREE.MathUtils.clamp((state.vortexChargeTime - closeDur) / openDur, 0, 1);
          const easeOpen = pOpen * pOpen * (3.0 - 2.0 * pOpen);
          targetClose = 1.0 - easeOpen;
          targetOpen = easeOpen;
          orbScaleRatio = easeOpen;
          chargeLabel = isMaxed ? 'ÇİFT SU HORTUMU ZİRVE! (BIRAK!)' : 'KANAT KÜRELERİ BÜYÜYOR';
        }
        chargeValueText = `${Math.round(chargeRatio * 100)}%`;

        state.ultWingCloseAmount = THREE.MathUtils.lerp(state.ultWingCloseAmount, targetClose, 1.0 - Math.exp(-safeDt * 12.0));
        state.ultWingOpenAmount = THREE.MathUtils.lerp(state.ultWingOpenAmount, targetOpen, 1.0 - Math.exp(-safeDt * 10.0));
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, targetClose * 0.65, safeDt * 10);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, targetClose * 0.55, safeDt * 10);
        visualState.chestEmissive = 0.55 + chargeRatio * 0.95;
        visualState.bodyGlowColor = 0x0a5ea8;
        visualState.bodyGlowIntensity = 0.35 + chargeRatio * 0.72;
        visualState.jawOpenTarget = 0.25 + orbScaleRatio * 0.52;
        // Mağara dostu hafif kamera açılımı (clipCameraRay pull-in koruması bozulmaz!)
        visualState.cameraFx.distBoost = THREE.MathUtils.lerp(visualState.cameraFx.distBoost || 0, 2.6 * orbScaleRatio, safeDt * 5.0);

        // Kanat önündeki 2 su küresi (kanat açıldıkça büyür ve kızışır!)
        tmpRight.crossVectors(tmpAimDir, tmpWorldUp);
        if (tmpRight.lengthSq() < 0.001) tmpRight.set(1, 0, 0);
        else tmpRight.normalize();
        tmpUp.crossVectors(tmpRight, tmpAimDir).normalize();

        for (let s = 0; s < wingOrbs.length; s++) {
          const wo = wingOrbs[s];
          if (orbScaleRatio > 0.02) {
            wo.grp.visible = true;
            const spreadDist = THREE.MathUtils.lerp(4.2, cfg.vortexWingOffset || 9.2, orbScaleRatio);
            const fwdDist = THREE.MathUtils.lerp(5.0, 7.6, orbScaleRatio);
            tmpWingPos
              .copy(dragonRoot.position)
              .addScaledVector(tmpRight, wo.side * spreadDist)
              .addScaledVector(tmpAimDir, fwdDist)
              .addScaledVector(tmpUp, 1.2);
            wo.grp.position.copy(tmpWingPos);

            const orbR = 0.55 + orbScaleRatio * 3.05;
            const pulse = isMaxed ? 1.0 + Math.sin(elapsed * 26.0 + s * 2.0) * 0.09 : 1.0 + Math.sin(elapsed * 14.0) * 0.04;
            wo.shell.scale.setScalar(orbR * pulse);
            wo.core.scale.setScalar(orbR * (0.45 + orbScaleRatio * 0.25));
            wo.orbUniforms.uCharge.value = orbScaleRatio;

            for (let r = 0; r < wo.rings.length; r++) {
              const rg = wo.rings[r];
              rg.phase = (rg.phase + safeDt * (1.2 + orbScaleRatio * 2.2)) % 1.0;
              rg.mesh.scale.setScalar(orbR * (1.05 + (1.0 - rg.phase) * 0.95));
              rg.mesh.rotation.x += safeDt * (3.5 + r * 1.4);
              rg.mesh.rotation.y += safeDt * (4.2 + r * 1.2) * wo.side;
              rg.mat.opacity = Math.sin(rg.phase * Math.PI) * (0.35 + orbScaleRatio * 0.58);
            }
          } else {
            wo.grp.visible = false;
          }
        }

        // Çevreden toplanan su damlaları & kabarcıklar (finalde maksimum yoğunluk!)
        state.vortexGatherTimer += safeDt;
        const gatherInt = THREE.MathUtils.lerp(0.036, 0.014, chargeRatio);
        if (state.vortexGatherTimer >= gatherInt) {
          state.vortexGatherTimer = 0.0;
          if (orbScaleRatio < 0.05) {
            spawnInwardSpark(dragonRoot.position, 0x0a5ea8, 7.5, 9.0);
          } else {
            for (let s = 0; s < wingOrbs.length; s++) {
              const center = wingOrbs[s].grp.position;
              const ang = Math.random() * Math.PI * 2;
              const elev = (Math.random() - 0.5) * Math.PI * 0.8;
              const dist = 5.5 + Math.random() * 8.5;
              const p = new THREE.Vector3(
                center.x + Math.cos(ang) * Math.cos(elev) * dist,
                center.y + Math.sin(elev) * dist,
                center.z + Math.sin(ang) * Math.cos(elev) * dist
              );
              const toOrb = center.clone().sub(p).normalize().multiplyScalar(dist * 1.85);
              spawnWaterDroplet(p, toOrb, 0.48, 0.8 + orbScaleRatio * 0.75, 0.0, center, 5.2 * wingOrbs[s].side);
            }
          }
        }

        waterVortexGainTarget = 0.045 + chargeRatio * 0.095;
        if (isMaxed) {
          if (!state.vortexMaxCuePlayed) {
            state.vortexMaxCuePlayed = true;
            playChargeMilestoneCue('water', 3, true);
          }
          // Zirvede bırakana kadar elde bekler; 6 sn dolarsa otomatik fırlatır!
          const maxHold = cfg.vortexMaxHoldDuration || 6.0;
          state.vortexHoldAtMax += safeDt;
          const remain = Math.max(0, maxHold - state.vortexHoldAtMax);
          chargeLabel = 'ÇİFT SU HORTUMU HAZIR (BIRAK!)';
          chargeValueText = `${remain.toFixed(1)}s`;
          if (state.vortexHoldAtMax >= maxHold) {
            fireTwinWaterVortices(1.0);
          }
        }
      } else {
        state.ultWingCloseAmount = THREE.MathUtils.lerp(state.ultWingCloseAmount, 0.0, 1.0 - Math.exp(-safeDt * 8.0));
        state.ultWingOpenAmount = THREE.MathUtils.lerp(state.ultWingOpenAmount, 0.0, 1.0 - Math.exp(-safeDt * 8.0));
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, 0.0, safeDt * 8.0);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, 0.0, safeDt * 8.0);
        visualState.cameraFx.distBoost = THREE.MathUtils.lerp(visualState.cameraFx.distBoost || 0, 0.0, safeDt * 6.0);
        wingOrbs.forEach((wo) => {
          wo.grp.visible = false;
        });
      }

      // Çok oyunculu senkron silah/kalkan görsel paketi
      if (state.shieldActive) {
        visualState.remoteWeapon = { t: 'water_shield', p: Math.round((state.shieldRemaining / Math.max(0.1, state.shieldDuration)) * 100) / 100 };
      } else if (state.isChargingVortex) {
        const vp = THREE.MathUtils.clamp(state.vortexChargeTime / (cfg.vortexChargeTime || 2.3), 0, 1);
        visualState.remoteWeapon = { t: 'water_ult', p: Math.round(vp * 100) / 100 };
      } else if (state.isChargingJet) {
        const jp = THREE.MathUtils.clamp(state.jetChargeTime / (cfg.jetMaxChargeTime || 1.5), 0, 1);
        visualState.remoteWeapon = { t: 'water_jet_charge', p: Math.round(jp * 100) / 100 };
      } else if (state.isChargingBubble) {
        const bp = THREE.MathUtils.clamp(state.bubbleChargeTime / (cfg.bubbleChargeTime || 1.75), 0, 1);
        visualState.remoteWeapon = { t: 'water_bubble_charge', p: Math.round(bp * 100) / 100 };
      } else {
        visualState.remoteWeapon = null;
      }

      if (!state.isChargingJet && !state.isChargingBubble && !state.shieldActive && !state.isChargingVortex) {
        mouthChargeCore.visible = false;
        mouthLight.intensity = THREE.MathUtils.lerp(mouthLight.intensity, 0, safeDt * 12);
        visualState.chestEmissive = THREE.MathUtils.lerp(visualState.chestEmissive, 0.10, safeDt * 6);
        visualState.jawOpenTarget = THREE.MathUtils.lerp(visualState.jawOpenTarget, 0.0, safeDt * 10);
      }

      if (!state.isChargingBubble && !state.isChargingShield && !state.shieldActive && !state.isChargingVortex) {
        visualState.bodyGlowIntensity = THREE.MathUtils.lerp(visualState.bodyGlowIntensity, 0.0, safeDt * 8);
        if (visualState.bodyGlowIntensity < 0.01) {
          visualState.bodyGlowIntensity = 0.0;
          if (visualState.bodyGlowColor === 0x0a5ea8 || visualState.bodyGlowColor === 0x38f2ff || visualState.bodyGlowColor === 0x22d3ee) {
            visualState.bodyGlowColor = null;
          }
        }
      }

      // ============================================================
      // AKTİF TAZYİKLİ SU LAZERLERİ GÜNCELLEME
      // ============================================================
      for (let i = 0; i < MAX_JET_BEAMS; i++) {
        const b = jetBeams[i];
        if (!b.active) continue;
        b.life -= safeDt;
        if (b.life <= 0) {
          b.active = false;
          b.grp.visible = false;
        } else {
          const t = b.life / b.maxLife; // 1 -> 0
          const expand = 1.0 + (1.0 - t) * 0.45;
          b.coreMesh.scale.set(b.radius * 0.65 * t, b.radius * 0.65 * t, b.len);
          b.sleeveMesh.scale.set(b.radius * 1.9 * expand, b.radius * 1.9 * expand, b.len);
          b.coreMat.opacity = Math.pow(t, 0.65) * 0.96;
          b.sleeveUniforms.uOpacity.value = Math.pow(t, 0.8) * 0.88;
          for (let r = 0; r < b.sprayRings.length; r++) {
            const sr = b.sprayRings[r];
            sr.mesh.scale.setScalar(b.radius * (2.2 + (1.0 - t) * 7.5));
            sr.mat.opacity = t * 0.65;
          }
        }
      }

      // ============================================================
      // AKTİF DEV SU KABARCIKLARI GÜNCELLEME (Çarpma -> 1.7 sn Kademeli Hapis + Islak!)
      // ============================================================
      for (let i = 0; i < MAX_WATER_BUBBLES; i++) {
        const b = activeBubbles[i];
        if (!b.active) continue;
        b.life -= safeDt;
        b.pos.addScaledVector(b.dir, b.speed * safeDt);
        b.grp.position.copy(b.pos);
        b.ringA.rotation.y += safeDt * 3.8;
        b.ringB.rotation.z -= safeDt * 4.4;

        // Arkasından küçük parlayan kabarcık izi bırakır
        b.trailTick += safeDt;
        if (b.trailTick >= 0.032) {
          b.trailTick = 0.0;
          spawnBubbleParticle(
            b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * b.radius, (Math.random() - 0.5) * b.radius, (Math.random() - 0.5) * b.radius)),
            new THREE.Vector3((Math.random() - 0.5) * 4, 2.2 + Math.random() * 2.5, (Math.random() - 0.5) * 4),
            0.75,
            0.75 + Math.random() * 0.75
          );
        }

        // Varlık çarpma kontrolü
        const hitTarget = queryEntityHitSphere ? queryEntityHitSphere(b.pos.x, b.pos.y, b.pos.z, b.radius) : null;
        if (hitTarget) {
          b.active = false;
          b.grp.visible = false;
          const res = dealEntityDamage(hitTarget, {
            amount: b.damage,
            element: 'water',
            tag: 'SU HAPSİ!'
          });
          if (!res.absorbed && hitTarget.entity && hitTarget.entity.alive) {
            const trapDur = cfg.bubbleTrapDuration || 1.7;
            if (typeof hitTarget.entity.applyWaterTrap === 'function') {
              hitTarget.entity.applyWaterTrap(trapDur);
            }
            if (typeof hitTarget.entity.applyWet === 'function') {
              hitTarget.entity.applyWet(cfg.wetDuration || 6.0);
            }
            attachTrapCage(hitTarget, trapDur);
          }
          playWaterTrapHit();
          triggerWaterLight(b.pos, 0x0a5ea8, 24, 65);
          for (let k = 0; k < 20; k++) {
            spawnBubbleParticle(
              b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4)),
              new THREE.Vector3((Math.random() - 0.5) * 16, 3.0 + Math.random() * 10, (Math.random() - 0.5) * 16),
              0.95,
              1.0 + Math.random() * 0.8
            );
          }
          if (emitRemoteVfx) {
            emitRemoteVfx({
              elem: 'water',
              kind: 'detonate_id',
              oid: b.oid,
              ox: Math.round(b.pos.x * 10) / 10,
              oy: Math.round(b.pos.y * 10) / 10,
              oz: Math.round(b.pos.z * 10) / 10,
              rad: Math.round(b.radius * 18) / 10,
              col: 0x38f2ff,
              p: 1.0
            });
          }
          continue;
        }

        // Yüzey / harita çarpma veya ömür sonu
        const surf = mapManager.checkAttackSurfaceHit(b.pos.x, b.pos.y, b.pos.z, b.radius * 0.65);
        if (b.life <= 0 || (surf && surf.hit)) {
          b.active = false;
          b.grp.visible = false;
          playWaterBubblePop(0.75, 0.14);
          for (let k = 0; k < 16; k++) {
            spawnBubbleParticle(
              b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)),
              new THREE.Vector3((Math.random() - 0.5) * 14, 3.0 + Math.random() * 8, (Math.random() - 0.5) * 14),
              0.85,
              0.9 + Math.random() * 0.7
            );
          }
          if (surf && surf.hit && surf.type !== 'water') {
            emitWorldImpact({
              pos: { x: b.pos.x, y: surf.y, z: b.pos.z },
              radius: b.radius * 1.4,
              element: 'water',
              intensity: 0.9,
              kind: 'burst',
              hitType: surf.type
            });
          } else if (surf && surf.hit && surf.type === 'water') {
            spawnWaterSteam(new THREE.Vector3(b.pos.x, 0.3, b.pos.z), 2.1, 10, 0xd4fcff, false);
          }
        }
      }

      // ============================================================
      // AKTİF SU HAPSİ KÜRELERİ (1.7 sn Hapsedilmiş Hedefleri Saran Şeffaf Su Küresi!)
      // ============================================================
      for (let i = 0; i < MAX_TRAP_CAGES; i++) {
        const c = trapCages[i];
        if (!c.active) continue;
        c.life -= safeDt;
        const aliveTarget = c.target && c.target.entity && c.target.entity.alive;
        if (c.life <= 0 || !aliveTarget) {
          c.active = false;
          c.grp.visible = false;
          if (aliveTarget) {
            playWaterBubblePop(1.15, 0.11);
            for (let k = 0; k < 14; k++) {
              spawnBubbleParticle(
                c.target.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4)),
                new THREE.Vector3((Math.random() - 0.5) * 14, 3.0 + Math.random() * 8, (Math.random() - 0.5) * 14),
                0.8,
                0.85 + Math.random() * 0.65
              );
            }
          }
          c.target = null;
        } else {
          c.grp.position.copy(c.target.pos);
          const fadeOut = THREE.MathUtils.clamp(c.life / 0.25, 0, 1);
          const pulse = 1.0 + Math.sin(elapsed * 7.5 + i) * 0.035;
          c.grp.scale.setScalar(c.radius * pulse);
          c.ring.rotation.x += safeDt * 2.8;
          c.ring.rotation.y += safeDt * 3.4;
          c.matUniforms.uOpacity.value = 0.92 * fadeOut;
          c.ringMat.opacity = 0.55 * fadeOut;

          c.bubbleTick += safeDt;
          if (c.bubbleTick >= 0.08) {
            c.bubbleTick = 0.0;
            spawnBubbleParticle(
              c.target.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * c.radius, (Math.random() - 0.5) * c.radius, (Math.random() - 0.5) * c.radius)),
              new THREE.Vector3((Math.random() - 0.5) * 3, 4.5 + Math.random() * 3, (Math.random() - 0.5) * 3),
              0.7,
              0.55 + Math.random() * 0.5
            );
          }
        }
      }

      // ============================================================
      // AKTİF ÇİFT DEV YATAY SU HORTUMLARI (İçine Çeken Girdap + Sürükleme + Islak!)
      // ============================================================
      let loudestVortex = 0.0;
      const vortSpd = cfg.vortexSpeed || 62.0;
      const vortLen = cfg.vortexLength || 36.0;
      const vortMaxR = cfg.vortexRadius || 10.8;
      const pullStr = cfg.vortexPullStrength || 42.0;
      const dragStr = cfg.vortexDragStrength || 36.0;
      const swirlStr = cfg.vortexSwirlStrength || 32.0;
      const vortDps = cfg.vortexDps || 88;

      for (let i = 0; i < MAX_WATER_VORTICES; i++) {
        const v = waterVortices[i];
        if (!v.active) continue;
        v.life -= safeDt;
        if (v.life <= 0) {
          v.active = false;
          v.grp.visible = false;
          continue;
        }
        const prog = 1.0 - v.life / v.maxLife;
        const fade = prog < 0.12 ? prog / 0.12 : (prog > 0.78 ? (1.0 - prog) / 0.22 : 1.0);
        loudestVortex = Math.max(loudestVortex, fade);

        v.pos.addScaledVector(v.dir, vortSpd * safeDt);
        v.grp.position.copy(v.pos);

        const curR = vortMaxR * (0.68 + 0.36 * Math.min(1.0, prog * 2.4)) * (0.85 + 0.2 * v.power);
        const curLen = vortLen * (0.72 + 0.35 * Math.min(1.0, prog * 2.2));
        v.grp.scale.set(curR, curR, curLen);

        v.outerCyl.rotation.z += safeDt * 7.5 * v.spinSign;
        v.midCyl.rotation.z -= safeDt * 11.0 * v.spinSign;
        v.innerCyl.rotation.z += safeDt * 15.0 * v.spinSign;
        v.outerUniforms.uOpacity.value = fade * 0.54;
        v.midUniforms.uOpacity.value = fade * 0.58;
        v.innerUniforms.uOpacity.value = fade * 0.62;

        for (let r = 0; r < v.rings.length; r++) {
          const rg = v.rings[r];
          rg.phase = (rg.phase + safeDt * 1.65) % 1.0;
          const zNorm = rg.phase - 0.5;
          const ringR = THREE.MathUtils.lerp(0.55, 1.08, rg.phase);
          rg.mesh.position.set(0, 0, zNorm);
          rg.mesh.scale.set(ringR, ringR, 0.08);
          rg.mesh.rotation.z = elapsed * 10.0 * v.spinSign + r;
          rg.mat.opacity = Math.sin(rg.phase * Math.PI) * fade * 0.74;
        }

        // Hortum etrafından savrulan parlak su damlaları & köpük şeritleri
        v.sprayTick += safeDt;
        if (v.sprayTick >= 0.025) {
          v.sprayTick = 0.0;
          for (let k = 0; k < 2; k++) {
            const ang = Math.random() * Math.PI * 2;
            const along = (Math.random() - 0.5) * curLen * 0.85;
            const p = v.pos.clone().addScaledVector(v.dir, along);
            p.x += Math.cos(ang) * curR * 0.85;
            p.y += Math.sin(ang) * curR * 0.85;
            const vel = v.dir.clone().multiplyScalar(22.0).add(new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14));
            spawnWaterDroplet(p, vel, 0.55 + Math.random() * 0.35, 1.2 + Math.random() * 0.8, 6.0);
          }
        }

        // GİRDAP FİZİĞİ: İçine doğru çeken + döndüren + ileri sürükleyen çift su hortumu!
        v.dmgTick += safeDt;
        if (v.dmgTick >= 0.10 && queryEntitiesInRadius && dealEntityDamage) {
          const tick = v.dmgTick;
          v.dmgTick = 0.0;
          const searchR = Math.hypot(curR + 6.0, curLen * 0.55);
          const near = queryEntitiesInRadius(v.pos, searchR);
          for (let h = 0; h < near.length; h++) {
            const target = near[h].target;
            if (!target || !target.entity || !target.entity.alive) continue;
            tmpDelta.subVectors(target.pos, v.pos);
            const along = tmpDelta.dot(v.dir);
            if (Math.abs(along) > curLen * 0.58 + (target.radius || 3.0)) continue;

            // Hortum eksenine dik vektör (merkeze çekim + teğetsel girdap!)
            tmpRadial.copy(tmpDelta).addScaledVector(v.dir, -along);
            const perpDist = tmpRadial.length();
            const captureR = curR * 1.25 + (target.radius || 3.0);
            if (perpDist > captureR) continue;

            const intensity = THREE.MathUtils.clamp(1.0 - perpDist / (captureR * 1.15), 0.25, 1.0);
            const res = dealEntityDamage(target, {
              amount: vortDps * tick * (0.75 + 0.35 * v.power),
              element: 'water',
              isDot: true,
              tag: 'SU HORTUMU'
            });
            if (!res.absorbed && target.entity.alive) {
              if (typeof target.entity.applyWet === 'function') {
                target.entity.applyWet(cfg.wetDuration || 6.0);
              }
              if (target.externalVelocity) {
                // 1) İçe doğru çekim (girdap vakumu)
                if (perpDist > 0.4) {
                  tmpRadial.divideScalar(perpDist);
                  target.externalVelocity.addScaledVector(tmpRadial, -pullStr * intensity * tick * 2.8);
                  // 2) Çevresel dönme (girdap swirl)
                  tmpTangent.crossVectors(v.dir, tmpRadial).normalize();
                  target.externalVelocity.addScaledVector(tmpTangent, swirlStr * v.spinSign * intensity * tick * 2.2);
                }
                // 3) İleri sürükleme (hortum akıntısı)
                target.externalVelocity.addScaledVector(v.dir, dragStr * intensity * tick * 2.6);
              }
            }
          }
        }
      }

      // ============================================================
      // WEB AUDIO SÜREKLİ SU SESLERİ GÜNCELLEME
      // ============================================================
      if (audio.started && !audio.muted && audio.ctx) {
        const now = audio.ctx.currentTime;
        if (audio.waterChargeGain && audio.waterChargeFilter && audio.waterChargeOsc) {
          audio.waterChargeOsc.frequency.setTargetAtTime(220 + chargeRatio * 540, now, 0.05);
          audio.waterChargeFilter.frequency.setTargetAtTime(waterChargeFreqTarget, now, 0.05);
          audio.waterChargeGain.gain.setTargetAtTime(waterChargeGainTarget, now, 0.05);
        }
        if (audio.waterBubbleGain && audio.waterBubbleFilter && audio.waterBubbleLfo) {
          audio.waterBubbleFilter.frequency.setTargetAtTime(waterBubbleFreqTarget, now, 0.06);
          audio.waterBubbleLfo.frequency.setTargetAtTime(9 + chargeRatio * 14, now, 0.06);
          audio.waterBubbleGain.gain.setTargetAtTime(waterBubbleGainTarget, now, 0.06);
        }
        if (audio.waterShieldGain && audio.waterShieldFilter) {
          audio.waterShieldFilter.frequency.setTargetAtTime(520 + state.shieldAbsorbPulse * 460, now, 0.06);
          audio.waterShieldGain.gain.setTargetAtTime(waterShieldGainTarget, now, 0.06);
        }
        if (audio.waterVortexGain && audio.waterVortexFilter) {
          const vGain = Math.max(waterVortexGainTarget, loudestVortex * 0.13);
          const vFreq = loudestVortex > 0.05 ? 360 + loudestVortex * 420 : 280 + chargeRatio * 540;
          audio.waterVortexFilter.frequency.setTargetAtTime(vFreq, now, 0.06);
          audio.waterVortexGain.gain.setTargetAtTime(vGain, now, 0.06);
        }
      }

      if (burstLightLife > 0) {
        burstLightLife = Math.max(0, burstLightLife - safeDt * 2.2);
        pooledWaterLight.intensity = burstLightPeak * burstLightLife;
      }

      // ============================================================
      // HAVUZLU KABARCIK & SU DAMLASI GÜNCELLEMELERİ (0-GC)
      // ============================================================
      let bubbleDirty = false;
      for (let i = 0; i < BUBBLE_POOL; i++) {
        const p = bubbleParticles[i];
        if (!p.active) continue;
        bubbleDirty = true;
        p.life -= safeDt;
        if (p.life <= 0) {
          p.active = false;
          bubbleDummy.scale.set(0, 0, 0);
          bubbleDummy.updateMatrix();
          bubbleInst.setMatrixAt(i, bubbleDummy.matrix);
        } else {
          p.vel.multiplyScalar(Math.exp(-1.8 * safeDt));
          p.pos.addScaledVector(p.vel, safeDt);
          p.pos.x += Math.sin(elapsed * 5.0 + p.seed) * 0.65 * safeDt;
          p.pos.y += 1.6 * safeDt;
          const f = p.life / p.maxLife;
          const sc = p.scale * Math.sin(Math.min(1.0, (1.0 - f) * 5.0) * Math.PI * 0.5) * Math.min(1.0, f * 2.2);
          bubbleDummy.position.copy(p.pos);
          bubbleDummy.scale.setScalar(Math.max(0.01, sc));
          bubbleDummy.updateMatrix();
          bubbleInst.setMatrixAt(i, bubbleDummy.matrix);
        }
      }
      if (bubbleDirty) bubbleInst.instanceMatrix.needsUpdate = true;

      let dropDirty = false;
      for (let i = 0; i < DROPLET_POOL; i++) {
        const p = dropletParticles[i];
        if (!p.active) continue;
        dropDirty = true;
        p.life -= safeDt;
        if (p.life <= 0) {
          p.active = false;
          dropDummy.scale.set(0, 0, 0);
          dropDummy.updateMatrix();
          dropletInst.setMatrixAt(i, dropDummy.matrix);
        } else {
          if (p.swirlCenter && Math.abs(p.swirlSpeed) > 0.01) {
            const dx = p.pos.x - p.swirlCenter.x;
            const dz = p.pos.z - p.swirlCenter.z;
            const len = Math.max(0.8, Math.hypot(dx, dz));
            p.pos.x += (-dz / len) * p.swirlSpeed * 8.0 * safeDt;
            p.pos.z += (dx / len) * p.swirlSpeed * 8.0 * safeDt;
          }
          p.vel.y -= p.gravity * safeDt;
          p.pos.addScaledVector(p.vel, safeDt);
          const f = p.life / p.maxLife;
          dropDummy.position.copy(p.pos);
          dropDummy.rotation.set(elapsed * 6 + i, elapsed * 5, i);
          dropDummy.scale.setScalar(p.scale * Math.min(1.0, f * 1.9));
          dropDummy.updateMatrix();
          dropletInst.setMatrixAt(i, dropDummy.matrix);
        }
      }
      if (dropDirty) dropletInst.instanceMatrix.needsUpdate = true;

      return {
        showChargeBar,
        isMaxed,
        isArmedBlink: false,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        slot1CooldownRatio: state.s1Cooldown > 0 ? state.s1Cooldown / Math.max(0.1, state.s1CooldownTotal) : 0,
        slot2CooldownRatio: state.s2Cooldown > 0 ? state.s2Cooldown / Math.max(0.1, state.s2CooldownTotal) : 0,
        slot3CooldownRatio: state.s3Cooldown > 0 ? state.s3Cooldown / Math.max(0.1, state.s3CooldownTotal) : 0,
        slot4CooldownRatio: state.s4Cooldown > 0 ? state.s4Cooldown / Math.max(0.1, state.s4CooldownTotal) : 0
      };
    }

    return {
      onSelect,
      onDeselect,
      canSwitchAbility,
      onAbilityChange,
      onFirePress,
      onFireRelease,
      onPause,
      onShieldAbsorb,
      getShieldInfo: () => ({
        active: state.shieldActive,
        radius: (COMBAT_CONFIG.dragons.water && COMBAT_CONFIG.dragons.water.shieldRadius) || 15.5,
        center: dragonRoot.position
      }),
      update
    };
  }
};
