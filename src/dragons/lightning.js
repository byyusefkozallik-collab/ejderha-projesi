import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import {
  audio,
  LIGHTNING_SFX_TRIM,
  playTeslaCrackle,
  playThunderStrike,
  playLightningSpearImpact,
  playGiantSpearImpact,
  startLightningBeamChargeSfx,
  stopLightningBeamChargeSfx,
  startLightningBeamSfx,
  stopLightningBeamSfx,
  playLightningReadyChime,
  playGiantSpearThrow,
  playGiantSpearBackfire,
  playChargeMilestoneCue
} from '../core/audio.js';

export const lightningDragonDef = {
  id: 'lightning',
  name: 'Yıldırım Ejderhası',
  subtitle: 'Mızrak · Mor Yıldırım · Atılış · Dev Mızrak',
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
    bipedalWarrior: true,
    hasChestCore: true,
    chestCoreColor: 0x38f2ff,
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
      title: '3 sn tam şarj: 3 sn 120m ışın (Yüklü\'ye x1.40 + 1.5sn Çarpılma kontrol kilidi · 10sn hedef bekleme)'
    },
    slot3: {
      icon: '⚡',
      name: 'Şimşek Atılışı',
      title: 'Basılı tut (%40–%100): Bırakınca elektrik patlamasıyla %300 uçuş hızına fırlar (~2.5 sn).'
    },
    slot4: {
      icon: '🔱',
      name: 'Büyük Şimşek Mızrağı',
      title: 'F/Sol Tık ile oluştur (görünmez ~2sn dolum) → cirit duruşunda 3 sn içinde SAĞ TIK (nişan) + SOL TIK/F ile fırlat!'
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
    let laserDamageTimer = 0.0;
    let remoteBeamVfxTimer = 0.0;
    let lightSpearSeq = 0;
    let giantSpearSeq = 0;
    const { dragonRoot, rig, flight, aimState, mouthChargeCore, mouthLight, visualState } = dragonSys;

    const state = {
      isCharging: false,
      chargeTime: 0.0,
      maxChargeTime: 3.0,         // Yetenek 2 lazer şarj süresi (son 2.5 sn Ejderha Yıldırım Kükremesi)
      lastTierBeep: 0,
      spearCooldown: 0.0,
      spearCooldownTotal: 1.1,
      lastSpearTierCue: 0,
      burstRemaining: 0,          // 2x / 3x ardışık atış kuyruğu
      burstTimer: 0.0,
      activeVolleyId: 0,
      activeVolleyTotal: 0,
      nextVolleyId: 1,
      beamRemaining: 0.0,
      beamDuration: 3.0,
      // Yetenek 3: Şimşek Atılışı (%300 hız)
      dashRemaining: 0.0,
      dashTotal: 4.0,
      dashCooldown: 0.0,
      dashCooldownTotal: 10.0,
      dashLaunchFxTimer: 0.0,     // İlk çıkış ses duvarı / şok konisi geçiş süresi
      dashCrackleTimer: 0.0,
      // Yetenek 4: Büyük Şimşek Mızrağı ('IDLE' | 'CHARGING' | 'READY') — Görünmez bar!
      s4Phase: 'IDLE',
      s4Timer: 0.0,
      s4ReadyTimer: 0.0,
      s4Cooldown: 0.0,
      s4CooldownTotal: 1.0,
      s4CrackleTimer: 0.0,
      sparkTimer: 0.0,
      crackleTimer: 0.0
    };

    const beamMarkTracker = { active: false, lastX: 0, lastZ: 0, lastIdx: -1, isLaser: true };
    const lightningSpears = [];
    const giantSpears = [];
    const lightningStrikes = [];
    // Sabit Yıldırım Işık & Paylaşımlı Geometri Havuzu (sıfır çalışma zamanı PointLight / sıfır GPU sızıntısı!)
    const sharedStrikeRingGeo = new THREE.RingGeometry(1.4, 3.1, 26);
    const sharedSpearShaftGeo = new THREE.CylinderGeometry(0.18, 0.08, 9.4, 8);
    const sharedSpearTipGeo = new THREE.ConeGeometry(0.46, 2.7, 6);
    const sharedSpearTailGeo = new THREE.ConeGeometry(0.26, 2.1, 6);
    const sharedSpearSheathGeo = new THREE.CylinderGeometry(0.42, 0.16, 11.4, 8);
    const sharedSpearCoreMat = new THREE.MeshBasicMaterial({ color: 0xeefcff });
    const STRIKE_LIGHT_POOL = 2;
    const strikeLightPool = [];
    for (let i = 0; i < STRIKE_LIGHT_POOL; i++) {
      const l = new THREE.PointLight(0xc084fc, 0, 120, 1.4);
      scene.add(l);
      strikeLightPool.push({ light: l, life: 0 });
    }
    let strikeLightWriteIdx = 0;
    function triggerPooledStrikeLight(origin) {
      const slot = strikeLightPool[strikeLightWriteIdx];
      strikeLightWriteIdx = (strikeLightWriteIdx + 1) % STRIKE_LIGHT_POOL;
      slot.light.position.set(origin.x, origin.y + 8, origin.z);
      slot.light.intensity = 68;
      slot.life = 1.0;
    }
    const spearDischarges = []; // Yetenek 4: Gökten değil, mızrağın kendi enerjisini etrafa saçtığı patlamalar!
    const midAirBolts = [];     // Uçuş sırasında mızraktan etrafa savrulan dengesiz elektrik dalları!
    const volleyHitTrackers = new Map(); // Yalnızca aynı 3x (300%) atışından gelen 3 isabeti takip eder!

    // --- PAYLAŞIMLI YILDIRIM ZAMAN UNIFORMU & PLAZMA SHADER'LARI ---
    const lightningSharedTime = { value: 0.0 };

    function createElectricStreamMaterial(colorA, colorB, opacity, speed, twist) {
      const uniforms = {
        uTime: lightningSharedTime,
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uOpacity: { value: opacity },
        uSpeed: { value: speed },
        uTwist: { value: twist }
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
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uOpacity;
          uniform float uSpeed;
          uniform float uTwist;
          varying vec2 vUv;
          void main() {
            float endFade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
            float arcA = 0.5 + 0.5 * sin(vUv.x * 18.85 + vUv.y * uTwist - uTime * uSpeed);
            float arcB = 0.5 + 0.5 * cos(vUv.x * 31.4 - vUv.y * (uTwist * 1.4) + uTime * (uSpeed * 1.3));
            float crackle = pow(arcA * 0.58 + arcB * 0.42, 1.4);
            vec3 col = mix(uColorA, uColorB, smoothstep(0.32, 0.88, crackle));
            gl_FragColor = vec4(col, endFade * (0.34 + 0.66 * crackle) * uOpacity);
          }
        `
      });
      // Mevcut .color.setHex(...) çağrılarıyla tam uyum için doğrudan uColorA referansı
      mat.color = uniforms.uColorA.value;
      return { mat, uniforms };
    }

    // --- 120m Mor Yıldırım Işını Grubu (Yüksek Voltaj Sarmal Plazma Shader'lı) ---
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
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    lightningBeamGroup.add(beamCoreMesh);

    const beamGlowGeo = new THREE.CylinderGeometry(0.72, 1.32, 1, 12, 1, true);
    beamGlowGeo.translate(0, 0.5, 0);
    const beamGlowMat = createElectricStreamMaterial(0xa855f7, 0x38f2ff, 0.66, 26.0, 22.0).mat;
    const beamGlowMesh = new THREE.Mesh(beamGlowGeo, beamGlowMat);
    lightningBeamGroup.add(beamGlowMesh);

    const beamOuterGeo = new THREE.CylinderGeometry(1.22, 2.35, 1, 10, 1, true);
    beamOuterGeo.translate(0, 0.5, 0);
    const beamOuterMat = createElectricStreamMaterial(0x6366f1, 0xe879f9, 0.36, -18.0, -16.0).mat;
    const beamOuterMesh = new THREE.Mesh(beamOuterGeo, beamOuterMat);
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

    // --- YETENEK 3: ŞİMŞEK ATILIŞI GÖVDE ARKLARI, ŞOK KONİSİ & 5 ŞİMŞEK İZİ (0 GC Sabit Buffer) ---
    const DASH_TRAIL_SEGS = 16;
    const dashTrails = [];
    const dashTrailColors = [0x38f2ff, 0x38f2ff, 0xe879f9, 0xe879f9, 0xfef08a];
    for (let t = 0; t < dashTrailColors.length; t++) {
      const pts = new Float32Array((DASH_TRAIL_SEGS + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: dashTrailColors[t],
        transparent: true,
        opacity: t === 4 ? 0.96 : 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      dashTrails.push({ line, geo, pts });
    }

    // Ejderhanın vücudunda (omurga + iki kanat) sürekli akan 4 canlı elektrik arkı
    const BODY_ARC_SEGS = 10;
    const bodyArcs = [];
    const bodyArcColors = [0xffffff, 0x38f2ff, 0xe879f9, 0xfef08a];
    for (let b = 0; b < bodyArcColors.length; b++) {
      const pts = new Float32Array((BODY_ARC_SEGS + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: bodyArcColors[b],
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      bodyArcs.push({ line, geo, pts });
    }

    // Çıkış anı ses duvarı / elektrik şok konisi & halkası (Mach Plazma Shader'lı, önceden hazır, 0 GC)
    const dashBurstGroup = new THREE.Group();
    dashBurstGroup.visible = false;
    const dashSonicObj = createElectricStreamMaterial(0x38f2ff, 0xe879f9, 0.0, 28.0, 18.0);
    const dashSonicMat = dashSonicObj.mat;
    const dashSonicUniforms = dashSonicObj.uniforms;
    const dashSonicConeGeo = new THREE.ConeGeometry(4.2, 11.5, 22, 1, true);
    dashSonicConeGeo.rotateX(Math.PI / 2);
    const dashSonicCone = new THREE.Mesh(dashSonicConeGeo, dashSonicMat);
    dashBurstGroup.add(dashSonicCone);

    const dashShockRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const dashShockRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 4.4, 28), dashShockRingMat);
    dashBurstGroup.add(dashShockRing);
    scene.add(dashBurstGroup);

    // Sabit Şimşek Atılışı gövde ışığı (önceden sahnede -> 0 shader derleme)
    const dashBodyLight = new THREE.PointLight(0x38f2ff, 0, 70, 1.4);
    scene.add(dashBodyLight);

    const tmpDashLeftTip = new THREE.Vector3();
    const tmpDashRightTip = new THREE.Vector3();
    const tmpDashHeadPos = new THREE.Vector3();
    const tmpDashTailPos = new THREE.Vector3();
    const tmpDashLeftMid = new THREE.Vector3();
    const tmpDashRightMid = new THREE.Vector3();
    const tmpDashBackDir = new THREE.Vector3();
    const tmpDashUp = new THREE.Vector3();
    const tmpDashRight = new THREE.Vector3();
    const tmpArcFrom = new THREE.Vector3();
    const tmpArcTo = new THREE.Vector3();

    function hideDashVisuals() {
      for (let i = 0; i < dashTrails.length; i++) dashTrails[i].line.visible = false;
      for (let i = 0; i < bodyArcs.length; i++) bodyArcs[i].line.visible = false;
      dashBurstGroup.visible = false;
      dashBodyLight.intensity = 0;
    }

    function updateBodyElectricArcs(intensity) {
      dragonRoot.updateMatrixWorld(true);
      if (rig && rig.headGroup) rig.headGroup.getWorldPosition(tmpDashHeadPos);
      else tmpDashHeadPos.copy(dragonRoot.position);
      if (rig && rig.leftWingTipAnchor && rig.rightWingTipAnchor) {
        rig.leftWingTipAnchor.getWorldPosition(tmpDashLeftTip);
        rig.rightWingTipAnchor.getWorldPosition(tmpDashRightTip);
      } else {
        tmpDashLeftTip.copy(dragonRoot.position);
        tmpDashRightTip.copy(dragonRoot.position);
      }
      tmpDashBackDir.set(0, 0, -1).applyQuaternion(dragonRoot.quaternion).normalize();
      tmpDashRight.set(1, 0, 0).applyQuaternion(dragonRoot.quaternion).normalize();
      tmpDashUp.set(0, 1, 0).applyQuaternion(dragonRoot.quaternion).normalize();
      tmpDashTailPos.copy(dragonRoot.position).addScaledVector(tmpDashBackDir, 6.2);

      // 4 canlı ark yolu: (0) Kafa->Kuyruk omurga, (1) Sol kanat->Gövde, (2) Sağ kanat->Gövde, (3) Sol kanat->Sağ kanat
      const pairs = [
        [tmpDashHeadPos, tmpDashTailPos],
        [tmpDashLeftTip, dragonRoot.position],
        [tmpDashRightTip, dragonRoot.position],
        [tmpDashLeftTip, tmpDashRightTip]
      ];

      for (let b = 0; b < bodyArcs.length; b++) {
        const arc = bodyArcs[b];
        arc.line.visible = true;
        tmpArcFrom.copy(pairs[b][0]);
        tmpArcTo.copy(pairs[b][1]);
        const arr = arc.pts;
        const amp = (0.42 + intensity * 0.65) * (b === 3 ? 1.25 : 1.0);
        for (let s = 0; s <= BODY_ARC_SEGS; s++) {
          const u = s / BODY_ARC_SEGS;
          const env = Math.sin(u * Math.PI);
          const jx = (Math.random() - 0.5) * 2.0 * amp * env;
          const jy = (Math.random() - 0.5) * 2.0 * amp * env;
          arr[s * 3] = THREE.MathUtils.lerp(tmpArcFrom.x, tmpArcTo.x, u) + tmpDashRight.x * jx + tmpDashUp.x * jy;
          arr[s * 3 + 1] = THREE.MathUtils.lerp(tmpArcFrom.y, tmpArcTo.y, u) + tmpDashRight.y * jx + tmpDashUp.y * jy;
          arr[s * 3 + 2] = THREE.MathUtils.lerp(tmpArcFrom.z, tmpArcTo.z, u) + tmpDashRight.z * jx + tmpDashUp.z * jy;
        }
        arc.geo.attributes.position.needsUpdate = true;
      }
    }

    function endLightningDash(snapCamera = true) {
      state.dashRemaining = 0.0;
      state.dashLaunchFxTimer = 0.0;
      visualState.speedMultiplier = 1.0;
      if (snapCamera) {
        visualState.cameraFx.fovBoost = 0.0;
        visualState.cameraFx.shakeIntensity = 0.0;
      }
      if (visualState.bodyGlowColor === 0x38f2ff) {
        visualState.bodyGlowColor = null;
      }
      hideDashVisuals();
    }

    function triggerLightningDash(chargeRatio) {
      const cfg = COMBAT_CONFIG.dragons.lightning;
      const ratio = THREE.MathUtils.clamp(chargeRatio, cfg.dashMinChargeRatio, 1.0);
      state.dashTotal = cfg.dashMaxDuration * ratio;
      state.dashRemaining = state.dashTotal;
      state.dashCooldownTotal = cfg.dashCooldown;
      state.dashLaunchFxTimer = 0.45; // İlk 0.45 sn geçiş efekti (ses duvarı şok konisi + FOV darbesi)

      // İçe kapanmayı patlatarak serbest bırak
      visualState.wingFoldAmount = 0.0;
      visualState.neckTuckAmount = 0.0;
      visualState.tailCurlAmount = 0.0;
      visualState.wingBurstBounce = 1.0;
      visualState.speedMultiplier = cfg.dashSpeedMult;
      visualState.cameraFx.fovBoost = 24.0; // İlk çıkışta güçlü hız darbesi -> 16°'ye yumuşak oturur
      visualState.cameraFx.shakeIntensity = 0.16;

      // Yerdeyse anında kalkışa geç, hover'daysa ileri uçuşa fırlat
      if (flight.mode === 'grounded' && dragonSys.triggerInstantTakeoff) {
        dragonSys.triggerInstantTakeoff();
      } else if (flight.hoverMode) {
        flight.hoverMode = false;
      }
      const launchSpeed = 38.0 * (flight.passiveSpeedMult || 1.0) * cfg.dashSpeedMult;
      flight.speed = Math.max(flight.speed, launchSpeed);

      // Çıkış şok konisini ejderhanın bulunduğu noktaya ve ileri yönüne yerleştir
      const origin = dragonRoot.position.clone();
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(dragonRoot.quaternion).normalize();
      dashBurstGroup.position.copy(origin).addScaledVector(fwd, 2.5);
      dashBurstGroup.lookAt(origin.clone().addScaledVector(fwd, 20.0));
      dashBurstGroup.scale.setScalar(1.0);
      dashBurstGroup.visible = true;
      dashBodyLight.position.copy(origin);
      dashBodyLight.intensity = 58;

      // Başlangıç elektrik patlaması & gök gürültüsü
      for (let k = 0; k < 34; k++) {
        spawnBeamSpark(
          origin,
          new THREE.Vector3((Math.random() - 0.5) * 52, (Math.random() - 0.5) * 38, (Math.random() - 0.5) * 52),
          k % 3 === 0 ? 0xfef08a : (k % 2 === 0 ? 0x38f2ff : 0xe879f9)
        );
      }
      spawnSurfaceParticles(origin, 18, 0x38f2ff, 1.8, 5.0);
      playThunderStrike();
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'lightning',
          kind: 'burst',
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10,
          rad: 10.5,
          col: 0x38f2ff,
          p: 1.0
        });
      }
    }

    // --- YETENEK 4: BÜYÜK ŞİMŞEK MIZRAĞI (Elde Oluşan + Fırlatılan Dev Mızrak) ---
    function buildGiantLightningSpearMesh() {
      const grp = new THREE.Group();

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.16, 14.5, 10), coreMat);
      shaft.rotation.x = Math.PI / 2;
      grp.add(shaft);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.88, 4.4, 6), coreMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 8.8;
      grp.add(tip);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.48, 3.2, 6), coreMat);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -8.2;
      grp.add(tail);

      const sheathMat = createElectricStreamMaterial(0x38f2ff, 0xffffff, 0.72, 24.0, 16.0).mat;
      const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.34, 17.5, 12, 1, true), sheathMat);
      sheath.rotation.x = Math.PI / 2;
      grp.add(sheath);

      const auraMat = createElectricStreamMaterial(0xc084fc, 0x38f2ff, 0.46, -19.0, -14.0).mat;
      const aura = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.62, 18.8, 10, 1, true), auraMat);
      aura.rotation.x = Math.PI / 2;
      grp.add(aura);

      const rings = [];
      [-4.6, -1.2, 2.2, 5.4].forEach((zOff, idx) => {
        const segs = 16;
        const pts = [];
        const baseR = 1.35 + (idx === 2 ? 0.45 : 0.15);
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const r = baseR + (i % 2 === 0 ? 0.52 : -0.34);
          pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, i % 2 === 0 ? 0.3 : -0.3));
        }
        const ringLine = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: idx % 2 === 0 ? 0xfef08a : 0x38f2ff,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        ringLine.position.z = zOff;
        grp.add(ringLine);
        rings.push(ringLine);
      });

      return { grp, rings, sheathMat, auraMat };
    }

    const heldGiantSpear = buildGiantLightningSpearMesh();
    heldGiantSpear.grp.visible = false;
    scene.add(heldGiantSpear.grp);
    const tmpSpearAnchorPos = new THREE.Vector3();
    const tmpSpearLookTarget = new THREE.Vector3();

    // Yetenek 4: Uçuş sırasında mızrağın etrafına kontrolsüzce savurduğu kısa mor-mavi yıldırım dalı
    function spawnMidAirDischargeBolt(origin, baseDir) {
      const boltGroup = new THREE.Group();
      const segs = 7;
      const randDir = new THREE.Vector3(
        (Math.random() - 0.5) * 2.0,
        (Math.random() - 0.5) * 2.0,
        (Math.random() - 0.5) * 2.0
      ).addScaledVector(baseDir, -0.35).normalize();
      const reach = 6.5 + Math.random() * 6.5;
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const j = s === 0 ? 0 : (0.9 + u * 1.9);
        pts.push(
          new THREE.Vector3(
            origin.x + randDir.x * u * reach + (Math.random() - 0.5) * j,
            origin.y + randDir.y * u * reach + (Math.random() - 0.5) * j,
            origin.z + randDir.z * u * reach + (Math.random() - 0.5) * j
          )
        );
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: Math.random() > 0.45 ? 0x38f2ff : 0xc084fc,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      boltGroup.add(new THREE.Line(geo, mat));
      scene.add(boltGroup);
      midAirBolts.push({ group: boltGroup, geos: [geo], mats: [mat], life: 0.16, maxLife: 0.16 });
    }

    // Yetenek 4: Çarpma anında gökten değil mızrağın kendi enerjisini 8 ince mor-mavi yıldırım olarak etrafa saçan patlama!
    function spawnGiantSpearDischarge(origin, hitType, oid = null) {
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'lightning',
          kind: 'radial_bolts',
          oid,
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10
        });
      }
      const grp = new THREE.Group();
      const geos = [];
      const mats = [];

      // 1) Parlak enerji çekirdeği
      const coreGeo = new THREE.SphereGeometry(3.4, 14, 12);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.copy(origin);
      grp.add(coreMesh);
      geos.push(coreGeo);
      mats.push(coreMat);

      // 2) 2 açılı 3D enerji şok halkası
      const rings = [];
      const ringColors = [0x67e8f9, 0xd8b4fe];
      for (let r = 0; r < 2; r++) {
        const rGeo = new THREE.RingGeometry(1.8, 4.0, 28);
        const rMat = new THREE.MeshBasicMaterial({
          color: ringColors[r],
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const rMesh = new THREE.Mesh(rGeo, rMat);
        rMesh.position.copy(origin);
        rMesh.rotation.set(r === 0 ? -Math.PI / 2 : Math.PI * 0.28, r * 0.8, r * 0.5);
        grp.add(rMesh);
        rings.push(rMesh);
        geos.push(rGeo);
        mats.push(rMat);
      }

      // 3) 16 adet 2x uzun (36-66m), 3D kalın (TubeGeometry) ve ekstra parlak mor-mavi-beyaz çatallanan yıldırım!
      const boltColors = [0x7dd3fc, 0xc084fc, 0xf0abfc, 0x38f2ff, 0xffffff];
      const boltCount = 16;
      for (let b = 0; b < boltCount; b++) {
        const yaw = (b / boltCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const elev = -0.15 + Math.random() * 1.25;
        const dir = new THREE.Vector3(
          Math.cos(yaw) * Math.cos(elev),
          Math.sin(elev),
          Math.sin(yaw) * Math.cos(elev)
        ).normalize();
        const reach = 36.0 + Math.random() * 30.0;
        const segs = 12;
        const pts = [];
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const jitter = s === 0 ? 0 : (1.8 + u * 6.2);
          pts.push(
            new THREE.Vector3(
              origin.x + dir.x * u * reach + (Math.random() - 0.5) * jitter,
              origin.y + dir.y * u * reach + (Math.random() - 0.5) * jitter,
              origin.z + dir.z * u * reach + (Math.random() - 0.5) * jitter
            )
          );
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const bGeo = new THREE.TubeGeometry(curve, 14, 0.28, 5, false);
        const bMat = new THREE.MeshBasicMaterial({
          color: boltColors[b % boltColors.length],
          transparent: true,
          opacity: 1.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        grp.add(new THREE.Mesh(bGeo, bMat));
        geos.push(bGeo);
        mats.push(bMat);

        // Ana yıldırımın ortasından ayrılan kalın & parlak yan dal (çatallanma)
        const forkStart = pts[Math.floor(segs * 0.45)];
        const forkDir = dir
          .clone()
          .add(new THREE.Vector3((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1))
          .normalize();
        const forkReach = reach * (0.42 + Math.random() * 0.25);
        const fPts = [];
        for (let fs = 0; fs <= 6; fs++) {
          const fu = fs / 6;
          const fj = fs === 0 ? 0 : (1.2 + fu * 3.6);
          fPts.push(
            new THREE.Vector3(
              forkStart.x + forkDir.x * fu * forkReach + (Math.random() - 0.5) * fj,
              forkStart.y + forkDir.y * fu * forkReach + (Math.random() - 0.5) * fj,
              forkStart.z + forkDir.z * fu * forkReach + (Math.random() - 0.5) * fj
            )
          );
        }
        const fCurve = new THREE.CatmullRomCurve3(fPts);
        const fGeo = new THREE.TubeGeometry(fCurve, 8, 0.16, 4, false);
        const fMat = new THREE.MeshBasicMaterial({
          color: b % 2 === 0 ? 0xd8b4fe : 0x67e8f9,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        grp.add(new THREE.Mesh(fGeo, fMat));
        geos.push(fGeo);
        mats.push(fMat);
      }

      scene.add(grp);
      dashBodyLight.position.copy(origin);
      dashBodyLight.intensity = 120;

      spearDischarges.push({
        group: grp,
        coreMesh,
        coreMat,
        rings,
        geos,
        mats,
        life: 0.72,
        maxLife: 0.72
      });

      spawnSurfaceParticles(origin, 18, 0x38f2ff, 2.0, 14.0);
      spawnSurfaceParticles(origin, 16, 0xa855f7, 1.8, 12.0);
      const onFlat = hitType === 'bridge' || hitType === 'stone';
      emitWorldImpact({
        pos: { x: origin.x, y: origin.y, z: origin.z },
        radius: 8.5,
        element: 'lightning',
        intensity: 1.65,
        kind: 'burst',
        hitType,
        onFlatSurface: onFlat
      });
      if (hitType === 'water') {
        spawnWaterSteam(origin, 1.85, 18, 0xe2e8f0, true);
      }
    }

    function resetGiantSpearState() {
      state.s4Phase = 'IDLE';
      state.s4Timer = 0.0;
      state.s4ReadyTimer = 0.0;
      heldGiantSpear.grp.visible = false;
      visualState.spearHoldAmount = 0.0;
      visualState.spearSpreadAmount = 0.0;
      visualState.spearReadyPose = 0.0;
      if (visualState.bodyGlowColor === 0x38f2ff || visualState.bodyGlowColor === 0xfef08a) {
        visualState.bodyGlowColor = null;
        visualState.bodyGlowIntensity = 0.0;
      }
    }

    function startGiantLightningSpear() {
      const cfg = COMBAT_CONFIG.dragons.lightning;
      if (state.s4Phase !== 'IDLE' || state.s4Cooldown > 0) return;

      // Yatay uçuştaysa dikey uçuşa (hover) geç; yerdeyse hafifçe yükselip dikey duruşa geç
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

      state.s4Phase = 'CHARGING';
      state.s4Timer = 0.0;
      state.s4ReadyTimer = 0.0;
      state.s4CooldownTotal = cfg.giantSpearCooldown;
      state.s4CrackleTimer = 0.0;
      heldGiantSpear.grp.visible = true;
      heldGiantSpear.grp.scale.set(0.05, 0.05, 0.05);
      playTeslaCrackle(0.06);
    }

    function launchGiantLightningSpear() {
      if (state.s4Phase !== 'READY') return;
      const cfg = COMBAT_CONFIG.dragons.lightning;
      dragonRoot.updateMatrixWorld(true);
      if (rig && rig.rightSpearHandAnchor) {
        rig.rightSpearHandAnchor.getWorldPosition(tmpSpearAnchorPos);
      } else if (rig && rig.spearHoldAnchor) {
        rig.spearHoldAnchor.getWorldPosition(tmpSpearAnchorPos);
      } else {
        getMouthWorldPosition(tmpSpearAnchorPos);
      }
      const aimDir = getDragonAimDirection(new THREE.Vector3());
      const startPos = tmpSpearAnchorPos.clone().addScaledVector(aimDir, 3.8);

      const proj = buildGiantLightningSpearMesh();
      proj.grp.position.copy(startPos);
      proj.grp.lookAt(startPos.clone().add(aimDir));
      scene.add(proj.grp);

      // Uçuş sırasında mızraktan etrafa savrulan 4 canlı dengesiz elektrik arkı!
      const wildArcs = [];
      const wildColors = [0xffffff, 0x38f2ff, 0xa855f7, 0xe879f9];
      const WILD_SEGS = 9;
      for (let w = 0; w < wildColors.length; w++) {
        const pts = new Float32Array((WILD_SEGS + 1) * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: wildColors[w],
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const line = new THREE.Line(geo, mat);
        line.frustumCulled = false;
        scene.add(line);
        wildArcs.push({ line, geo, mat, pts, segs: WILD_SEGS });
      }

      const oid = 'gs_' + (++giantSpearSeq);
      giantSpears.push({
        oid,
        group: proj.grp,
        rings: proj.rings,
        sheathMat: proj.sheathMat,
        wildArcs,
        pos: startPos.clone(),
        vel: aimDir.clone().multiplyScalar(285.0),
        dir: aimDir.clone(),
        age: 0,
        trailTimer: 0,
        boltTimer: 0,
        audioTimer: 0
      });
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'lightning',
          kind: 'giant_spear',
          oid,
          ox: Math.round(startPos.x * 10) / 10,
          oy: Math.round(startPos.y * 10) / 10,
          oz: Math.round(startPos.z * 10) / 10,
          dx: Math.round(aimDir.x * 1000) / 1000,
          dy: Math.round(aimDir.y * 1000) / 1000,
          dz: Math.round(aimDir.z * 1000) / 1000,
          spd: 285,
          p: 1.25,
          life: 4.5
        });
      }

      // Fırlatma anı güçlü enerji salınımı & cirit atma animasyonu!
      for (let k = 0; k < 34; k++) {
        spawnBeamSpark(
          startPos,
          aimDir.clone().multiplyScalar(36).add(
            new THREE.Vector3((Math.random() - 0.5) * 46, (Math.random() - 0.5) * 46, (Math.random() - 0.5) * 46)
          ),
          k % 3 === 0 ? 0xfef08a : (k % 2 === 0 ? 0x38f2ff : 0xa855f7)
        );
      }
      spawnMidAirDischargeBolt(startPos, aimDir);
      spawnMidAirDischargeBolt(startPos, aimDir);
      dashBodyLight.position.copy(startPos);
      dashBodyLight.intensity = 66;
      visualState.spitAnimTimer = 0.36;
      visualState.spearThrowTimer = 0.36; // Cirit fırlatma savurma animasyonu!
      visualState.wingBurstBounce = 0.85;
      playGiantSpearThrow();

      resetGiantSpearState();
      state.s4Cooldown = cfg.giantSpearCooldown;
    }

    function triggerGiantSpearBackfire() {
      const cfg = COMBAT_CONFIG.dragons.lightning;
      dragonRoot.updateMatrixWorld(true);
      if (rig && rig.spearHoldAnchor) {
        rig.spearHoldAnchor.getWorldPosition(tmpSpearAnchorPos);
      } else {
        tmpSpearAnchorPos.copy(dragonRoot.position);
      }

      // Elde patlama efektleri & boğuk kısa devre sesi (HASAR YOK -> sadece 1.5sn Çarpılma!)
      for (let k = 0; k < 38; k++) {
        spawnBeamSpark(
          tmpSpearAnchorPos,
          new THREE.Vector3((Math.random() - 0.5) * 48, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 48),
          k % 3 === 0 ? 0xfef08a : (k % 2 === 0 ? 0x38f2ff : 0xe879f9)
        );
      }
      spawnSurfaceParticles(tmpSpearAnchorPos, 20, 0xfacc15, 1.8, 5.0);
      dashBodyLight.position.copy(tmpSpearAnchorPos);
      dashBodyLight.intensity = 68;
      playGiantSpearBackfire();
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'lightning',
          kind: 'burst',
          ox: Math.round(tmpSpearAnchorPos.x * 10) / 10,
          oy: Math.round(tmpSpearAnchorPos.y * 10) / 10,
          oz: Math.round(tmpSpearAnchorPos.z * 10) / 10,
          rad: 9.0,
          col: 0xfacc15,
          p: 1.05
        });
      }

      resetGiantSpearState();
      state.s4Cooldown = cfg.giantSpearCooldown;

      // Oyuncuya hasarsız Çarpılma (~1.5 sn kontrolsüz düz uçuş) uygula!
      if (playerEntity && playerEntity.alive) {
        playerEntity.triggerShock(cfg.shockDuration, 0, true);
      }
    }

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

    function spawnLightningStrike(origin, hitType, oid = null) {
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'lightning',
          kind: 'light_strike',
          oid,
          ox: Math.round(origin.x * 10) / 10,
          oy: Math.round(origin.y * 10) / 10,
          oz: Math.round(origin.z * 10) / 10
        });
      }
      const strikeGroup = new THREE.Group();
      const strikeHeight = 155;

      const colMat = new THREE.MeshBasicMaterial({
        color: 0xe6fbff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const colGeo = new THREE.CylinderGeometry(0.55, 1.35, strikeHeight, 8);
      const colMesh = new THREE.Mesh(colGeo, colMat);
      colMesh.position.set(origin.x, origin.y + strikeHeight * 0.5, origin.z);
      strikeGroup.add(colMesh);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const haloGeo = new THREE.CylinderGeometry(1.6, 3.2, strikeHeight, 8);
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.set(origin.x, origin.y + strikeHeight * 0.5, origin.z);
      strikeGroup.add(haloMesh);

      const boltMats = [];
      const disposableGeos = [colGeo, haloGeo];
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
        const bGeo = new THREE.BufferGeometry().setFromPoints(pts);
        boltMats.push(bMat);
        disposableGeos.push(bGeo);
        strikeGroup.add(new THREE.Line(bGeo, bMat));
      }

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(sharedStrikeRingGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(origin.x, origin.y + 0.5, origin.z);
      strikeGroup.add(ringMesh);

      triggerPooledStrikeLight(origin);

      scene.add(strikeGroup);
      lightningStrikes.push({
        group: strikeGroup,
        colMat,
        haloMat,
        boltMats,
        ringMesh,
        ringMat,
        disposableGeos,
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

      const shaft = new THREE.Mesh(sharedSpearShaftGeo, sharedSpearCoreMat);
      shaft.rotation.x = Math.PI / 2;
      spearGroup.add(shaft);

      const tip = new THREE.Mesh(sharedSpearTipGeo, sharedSpearCoreMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 5.6;
      spearGroup.add(tip);

      const tailCone = new THREE.Mesh(sharedSpearTailGeo, sharedSpearCoreMat);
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
      const sheath = new THREE.Mesh(sharedSpearSheathGeo, sheathMat);
      sheath.rotation.x = Math.PI / 2;
      spearGroup.add(sheath);

      const rings = [];
      const disposableGeos = [];
      const disposableMats = [sheathMat];
      [-2.4, 0.8, 3.4].forEach((zOff, rIdx) => {
        const segs = 14;
        const pts = [];
        const baseR = 0.82 + (rIdx === 1 ? 0.34 : 0.12);
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const r = baseR + (i % 2 === 0 ? 0.36 : -0.24);
          pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, i % 2 === 0 ? 0.22 : -0.22));
        }
        const rGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const rMat = new THREE.LineBasicMaterial({
          color: rIdx % 2 === 0 ? 0x38f2ff : 0xd8b4fe,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        disposableGeos.push(rGeo);
        disposableMats.push(rMat);
        const ringLine = new THREE.LineLoop(rGeo, rMat);
        ringLine.position.z = zOff;
        spearGroup.add(ringLine);
        rings.push(ringLine);
      });

      spearGroup.lookAt(spearGroup.position.clone().add(aimDir));
      scene.add(spearGroup);

      const oid = 'ls_' + (++lightSpearSeq);
      lightningSpears.push({
        oid,
        group: spearGroup,
        rings,
        disposableGeos,
        disposableMats,
        pos: spearGroup.position.clone(),
        vel,
        volleyId,
        volleyTotal,
        age: 0,
        trailTimer: 0
      });
      if (emitRemoteVfx) {
        emitRemoteVfx({
          elem: 'lightning',
          kind: 'light_spear',
          oid,
          ox: Math.round(spearGroup.position.x * 10) / 10,
          oy: Math.round(spearGroup.position.y * 10) / 10,
          oz: Math.round(spearGroup.position.z * 10) / 10,
          dx: Math.round(aimDir.x * 1000) / 1000,
          dy: Math.round(aimDir.y * 1000) / 1000,
          dz: Math.round(aimDir.z * 1000) / 1000,
          spd: 235,
          col: volleyTotal === 3 ? 0xfacc15 : 0xa855f7,
          p: 1.0,
          life: 4.5
        });
      }

      visualState.spitAnimTimer = 0.24;
    }

    function hideBeamVisuals() {
      lightningBeamGroup.visible = false;
      beamImpactOrb.visible = false;
      beamImpactLight.intensity = 0;
      for (let i = 0; i < beamArcLines.length; i++) beamArcLines[i].line.visible = false;
    }

    function stopLightningAudio() {
      stopLightningBeamChargeSfx(0.08);
      stopLightningBeamSfx(0.08);
      if (!audio.started || !audio.ctx) return;
      const t = audio.ctx.currentTime;
      if (audio.teslaGain) audio.teslaGain.gain.setTargetAtTime(0, t, 0.05);
      if (audio.lightningBeamGain) audio.lightningBeamGain.gain.setTargetAtTime(0, t, 0.05);
    }

    function canSwitchAbility(nextSlot) {
      if (state.s4Phase !== 'IDLE' && nextSlot !== 4) {
        return false;
      }
      return true;
    }

    function onSelect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      state.beamRemaining = 0;
      endLightningDash();
      resetGiantSpearState();
      beamMarkTracker.active = false;
      hideBeamVisuals();
    }

    function onDeselect() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      state.beamRemaining = 0;
      endLightningDash();
      resetGiantSpearState();
      visualState.wingFoldAmount = 0;
      visualState.neckTuckAmount = 0;
      visualState.tailCurlAmount = 0;
      visualState.remoteWeapon = null;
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
      if (state.s4Phase === 'CHARGING') return; // Dolum bitmeden fırlatılamaz
      if (state.s4Phase === 'READY') {
        // Nişan almadan (Sağ Tık basılı olmadan) kesinlikle atılamaz!
        if (aimState && aimState.isZooming) {
          launchGiantLightningSpear();
        } else {
          playTeslaCrackle(0.055);
        }
        return;
      }
      if (state.beamRemaining > 0 || state.isCharging || state.burstRemaining > 0) return;
      if (activeAbility === 1 && state.spearCooldown > 0) return;
      if (activeAbility === 3 && (state.dashCooldown > 0 || state.dashRemaining > 0)) return;
      if (activeAbility === 4) {
        if (state.s4Cooldown > 0 || state.dashRemaining > 0) return;
        startGiantLightningSpear();
        return;
      }
      state.isCharging = true;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
    }

    function onRightClickPress() {
      // Sağ tık yalnızca nişan kamerasını açar; fırlatma Sağ Tık (nişan) + Sol Tık / F ile yapılır.
    }

    function onRightClickRelease() {
      // Sağ tık bırakıldığında fırlatmaz — fırlatma yalnızca nişan alırken Sol Tık veya F ile yapılır.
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
            state.spearCooldownTotal = 1.5;
            state.spearCooldown = state.spearCooldownTotal;
          }
        }
      } else if (activeAbility === 2) {
        const isFullyCharged = state.chargeTime >= state.maxChargeTime - 0.015;
        state.isCharging = false;
        state.chargeTime = 0;
        if (isFullyCharged) {
          state.beamRemaining = state.beamDuration;
          beamMarkTracker.active = false;
          getMouthWorldPosition(tmpMouthPos);
          startLightningBeamSfx(tmpMouthPos);
        } else {
          stopLightningBeamChargeSfx(0.08);
        }
      } else if (activeAbility === 3) {
        const ratio = THREE.MathUtils.clamp(state.chargeTime / cfg.dashChargeTime, 0, 1);
        state.isCharging = false;
        state.chargeTime = 0;
        if (ratio >= cfg.dashMinChargeRatio) {
          triggerLightningDash(ratio);
        }
      }
    }

    function onPause() {
      state.isCharging = false;
      state.chargeTime = 0;
      state.lastTierBeep = 0;
      state.burstRemaining = 0;
      state.beamRemaining = 0;
      endLightningDash();
      resetGiantSpearState();
      visualState.remoteWeapon = null;
      beamMarkTracker.active = false;
      hideBeamVisuals();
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
      lightningSharedTime.value = elapsed;
      getMouthWorldPosition(tmpMouthPos);
      getDragonAimDirection(tmpAimDir);

      const lCfg = COMBAT_CONFIG.dragons.lightning;
      if (state.dashCooldown > 0) state.dashCooldown = Math.max(0, state.dashCooldown - dt);
      if (state.s4Cooldown > 0) state.s4Cooldown = Math.max(0, state.s4Cooldown - dt);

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
            state.spearCooldownTotal = 1.5;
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
      let barColorOverride = null;

      // 1) Şarj fazı (Yetenek 1: 100/200/300% | Yetenek 2: Lazer | Yetenek 3: Şimşek Atılışı)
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
          if (readyTiers > state.lastSpearTierCue) {
            state.lastSpearTierCue = readyTiers;
            playChargeMilestoneCue('lightning', readyTiers, readyTiers === 3);
          } else if (readyTiers === 0) {
            state.lastSpearTierCue = 0;
          }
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
        } else if (activeAbility === 2) {
          state.chargeTime = Math.min(state.maxChargeTime, state.chargeTime + dt);
          chargeRatio = state.chargeTime / state.maxChargeTime;
          isMaxed = chargeRatio >= 0.995;
          showChargeBar = true;
          chargeLabel = isMaxed ? 'HAZIR (BIRAK)' : 'YILDIRIM ŞARJI';
          chargeValueText = `${Math.round(chargeRatio * 100)}%`;
          const remainingCharge = state.maxChargeTime - state.chargeTime;
          if (remainingCharge <= LIGHTNING_SFX_TRIM.beamChargeRoar.triggerBeforeFull) {
            startLightningBeamChargeSfx();
          }
        } else if (activeAbility === 3) {
          state.chargeTime = Math.min(lCfg.dashChargeTime, state.chargeTime + dt);
          chargeRatio = state.chargeTime / lCfg.dashChargeTime;
          isMaxed = chargeRatio >= 0.995;
          showChargeBar = true;
          thresholdMark = lCfg.dashMinChargeRatio;
          const estSec = (lCfg.dashMaxDuration * chargeRatio).toFixed(1);
          chargeLabel = isMaxed
            ? 'ŞİMŞEK ATILIŞI HAZIR (%300)'
            : chargeRatio >= lCfg.dashMinChargeRatio
            ? `ATILIŞ HAZIR (${estSec}s)`
            : 'ŞİMŞEK ATILIŞI ŞARJI';
          chargeValueText = `${Math.round(chargeRatio * 100)}%`;
          barColorOverride = 'linear-gradient(90deg, #6366f1, #38f2ff, #fef08a)';

          // Hafif içe kapanma / toplanma ve vücut boyunca yoğun elektrik arkları
          visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, chargeRatio * 0.68, dt * 8);
          visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, chargeRatio * 0.55, dt * 8);
          visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, chargeRatio * 0.45, dt * 8);
          visualState.bodyGlowColor = 0x38f2ff;
          updateBodyElectricArcs(0.35 + chargeRatio * 0.85);
          dashBodyLight.position.copy(dragonRoot.position);
          dashBodyLight.intensity = 10 + chargeRatio * 24;

          for (let sp = 0; sp < 2; sp++) {
            spawnBeamSpark(
              dragonRoot.position.clone().add(
                new THREE.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 7)
              ),
              new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20),
              Math.random() > 0.4 ? 0x38f2ff : 0xfef08a
            );
          }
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
          if (activeAbility === 2 && audio.lightningChargeRoarActive && audio.lightningSfxBuffers.beamChargeRoar) {
            audio.teslaGain.gain.setTargetAtTime(0, t, 0.05);
          } else {
            audio.teslaOsc1.frequency.setTargetAtTime(110 + chargeRatio * 110, t, 0.05);
            audio.teslaOsc2.frequency.setTargetAtTime(165 + chargeRatio * 165, t, 0.05);
            audio.teslaFilter.frequency.setTargetAtTime(620 + chargeRatio * 980, t, 0.05);
            audio.teslaGain.gain.setTargetAtTime(0.03 + chargeRatio * 0.05, t, 0.05);
          }
        }
      } else {
        if (audio.lightningChargeRoarActive) {
          stopLightningBeamChargeSfx(0.08);
        }
        visualState.wingFoldAmount = THREE.MathUtils.lerp(visualState.wingFoldAmount, 0.0, dt * 8);
        visualState.neckTuckAmount = THREE.MathUtils.lerp(visualState.neckTuckAmount, 0.0, dt * 8);
        visualState.tailCurlAmount = THREE.MathUtils.lerp(visualState.tailCurlAmount, 0.0, dt * 8);
        if (state.dashRemaining <= 0 && state.s4Phase === 'IDLE' && audio.started && audio.ctx && audio.teslaGain) {
          audio.teslaGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05);
        }
      }

      // 2C) YETENEK 4: BÜYÜK ŞİMŞEK MIZRAĞI (GÖRÜNMEZ BAR · ~2sn DOLUM · ~3sn SAĞ TIK PENCERESİ)
      if (state.s4Phase === 'CHARGING' || state.s4Phase === 'READY') {
        dragonRoot.updateMatrixWorld(true);
        if (rig && rig.spearHoldAnchor) {
          rig.spearHoldAnchor.getWorldPosition(tmpSpearAnchorPos);
        } else {
          tmpSpearAnchorPos.copy(tmpMouthPos);
        }
        heldGiantSpear.grp.visible = true;

        if (state.s4Phase === 'CHARGING') {
          state.s4Timer += dt;
          const p = THREE.MathUtils.clamp(state.s4Timer / lCfg.giantSpearChargeTime, 0, 1);

          // İlk %35'te ön pençeler göğüste birleşir, ardından mızrağı büyütürken yavaşça ayrılır
          visualState.spearHoldAmount = THREE.MathUtils.lerp(visualState.spearHoldAmount, 1.0, dt * 10);
          const spreadGoal = p < 0.32 ? 0.04 : THREE.MathUtils.clamp((p - 0.32) / 0.68, 0, 1);
          visualState.spearSpreadAmount = THREE.MathUtils.lerp(visualState.spearSpreadAmount, spreadGoal, dt * 7);

          // Mızrak iki pençe arasında yatay olarak gerilip büyür
          tmpDashRight.set(1, 0, 0).applyQuaternion(dragonRoot.quaternion).normalize();
          heldGiantSpear.grp.position.copy(tmpSpearAnchorPos);
          tmpSpearLookTarget.copy(tmpSpearAnchorPos).add(tmpDashRight);
          heldGiantSpear.grp.lookAt(tmpSpearLookTarget);
          const lenScale = 0.08 + p * 0.92;
          const radScale = 0.25 + p * 0.75;
          heldGiantSpear.grp.scale.set(radScale, radScale, lenScale);
          heldGiantSpear.sheathMat.color.setHex(0x38f2ff);
          for (let r = 0; r < heldGiantSpear.rings.length; r++) {
            heldGiantSpear.rings[r].rotation.z += dt * (10 + p * 18) * (r % 2 === 0 ? 1 : -1);
          }

          visualState.bodyGlowColor = 0x38f2ff;
          visualState.bodyGlowIntensity = 0.35 + p * 0.85;
          updateBodyElectricArcs(0.25 + p * 0.75);
          dashBodyLight.position.copy(tmpSpearAnchorPos);
          dashBodyLight.intensity = 12 + p * 30;

          // İçe çekilen elektrik kıvılcımları
          if (Math.random() < 0.5 + p * 0.45) {
            spawnInwardSpark(tmpSpearAnchorPos, Math.random() > 0.4 ? 0x38f2ff : 0xc084fc, 3.2, 4.2);
          }

          // Görünmez bar için artan frekanslı Web Audio şarj uğultusu + hızlanan elektrik cızırtısı
          state.s4CrackleTimer += dt;
          if (state.s4CrackleTimer > 0.16 - p * 0.11) {
            state.s4CrackleTimer = 0;
            playTeslaCrackle(0.02 + p * 0.045);
          }
          if (audio.started && !audio.muted && audio.ctx && audio.teslaGain) {
            const t = audio.ctx.currentTime;
            audio.teslaOsc1.frequency.setTargetAtTime(100 + p * 220, t, 0.05);
            audio.teslaOsc2.frequency.setTargetAtTime(150 + p * 330, t, 0.05);
            audio.teslaFilter.frequency.setTargetAtTime(480 + p * 1850, t, 0.05);
            audio.teslaGain.gain.setTargetAtTime(0.03 + p * 0.075, t, 0.05);
          }

          if (state.s4Timer >= lCfg.giantSpearChargeTime) {
            // DOLUM TAMAMLANDI -> ~3 SN HAZIR PENCERESİ & ZİRVE TONU!
            state.s4Phase = 'READY';
            state.s4ReadyTimer = lCfg.giantSpearReadyWindow;
            playLightningReadyChime();
            dashBodyLight.intensity = 60;
            for (let k = 0; k < 24; k++) {
              spawnBeamSpark(
                tmpSpearAnchorPos,
                new THREE.Vector3((Math.random() - 0.5) * 36, (Math.random() - 0.5) * 36, (Math.random() - 0.5) * 36),
                k % 2 === 0 ? 0xfef08a : 0x38f2ff
              );
            }
          }
        } else if (state.s4Phase === 'READY') {
          state.s4ReadyTimer -= dt;
          const urgency = 1.0 - THREE.MathUtils.clamp(state.s4ReadyTimer / lCfg.giantSpearReadyWindow, 0, 1);

          // Referans cirit duruşuna geçiş: sağ kol geriye/yukarıya kalkar, mızrak sağ pençede nişangaha kilitlenir!
          visualState.spearHoldAmount = 1.0;
          visualState.spearSpreadAmount = 1.0;
          visualState.spearReadyPose = THREE.MathUtils.lerp(visualState.spearReadyPose || 0, 1.0, dt * 10);

          dragonRoot.updateMatrixWorld(true);
          if (rig && rig.rightSpearHandAnchor) {
            rig.rightSpearHandAnchor.getWorldPosition(tmpSpearAnchorPos);
          }

          // Hazır mızrak sağ pençede ileri / nişangah yönüne döner ve kararsız elektrikle titrer
          const jitterAmp = 0.06 + urgency * 0.16;
          heldGiantSpear.grp.position.set(
            tmpSpearAnchorPos.x + (Math.random() - 0.5) * jitterAmp,
            tmpSpearAnchorPos.y + (Math.random() - 0.5) * jitterAmp,
            tmpSpearAnchorPos.z + (Math.random() - 0.5) * jitterAmp
          );
          tmpSpearLookTarget.copy(tmpSpearAnchorPos).addScaledVector(tmpAimDir, 20.0);
          heldGiantSpear.grp.lookAt(tmpSpearLookTarget);
          const pulseScale = 1.0 + Math.sin(elapsed * (24 + urgency * 28)) * 0.07;
          heldGiantSpear.grp.scale.setScalar(pulseScale);
          heldGiantSpear.sheathMat.color.setHex(urgency > 0.66 ? 0xfef08a : 0x38f2ff);
          for (let r = 0; r < heldGiantSpear.rings.length; r++) {
            heldGiantSpear.rings[r].rotation.z += dt * (28 + urgency * 24) * (r % 2 === 0 ? 1 : -1);
          }

          // Ejderha yoğun elektrik parlaması & gövde arklarıyla hazır olduğunu net belli eder
          visualState.bodyGlowColor = urgency > 0.66 ? 0xfef08a : 0x38f2ff;
          visualState.bodyGlowIntensity = 1.3 + Math.sin(elapsed * (30 + urgency * 24)) * 0.3;
          updateBodyElectricArcs(1.15 + urgency * 0.4);
          dashBodyLight.position.copy(tmpSpearAnchorPos);
          dashBodyLight.intensity = 38 + Math.sin(elapsed * 38) * 14;

          for (let k = 0; k < 2; k++) {
            spawnBeamSpark(
              tmpSpearAnchorPos,
              new THREE.Vector3((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 22),
              k === 0 ? 0xfef08a : 0x38f2ff
            );
          }

          // Zirve uğultusu + son 1 saniyede acil uyarı cızırtıları
          state.s4CrackleTimer += dt;
          if (state.s4CrackleTimer > (urgency > 0.66 ? 0.055 : 0.11)) {
            state.s4CrackleTimer = 0;
            playTeslaCrackle(urgency > 0.66 ? 0.065 : 0.038);
          }
          if (audio.started && !audio.muted && audio.ctx && audio.teslaGain) {
            const t = audio.ctx.currentTime;
            const vib = Math.sin(elapsed * (18 + urgency * 28)) * 35;
            audio.teslaOsc1.frequency.setTargetAtTime(340 + urgency * 90 + vib, t, 0.04);
            audio.teslaOsc2.frequency.setTargetAtTime(510 + urgency * 135 + vib, t, 0.04);
            audio.teslaFilter.frequency.setTargetAtTime(2400, t, 0.04);
            audio.teslaGain.gain.setTargetAtTime(0.085, t, 0.04);
          }

          if (state.s4ReadyTimer <= 0) {
            // ~3 sn doldu, sağ tıkla atılmadı -> ELDE PATLAR (Hasar yok, ~1.5sn Çarpılma!)
            triggerGiantSpearBackfire();
          }
        }
      } else {
        heldGiantSpear.grp.visible = false;
        visualState.spearHoldAmount = THREE.MathUtils.lerp(visualState.spearHoldAmount || 0, 0, dt * 10);
        visualState.spearSpreadAmount = THREE.MathUtils.lerp(visualState.spearSpreadAmount || 0, 0, dt * 10);
        visualState.spearReadyPose = THREE.MathUtils.lerp(visualState.spearReadyPose || 0, 0, dt * 10);
      }

      // 2B) YETENEK 3: ŞİMŞEK ATILIŞI (%300 HIZ · ~4 SN · VÜCUT ARKLARI + SES DUVARI GEÇİŞİ)
      if (state.dashLaunchFxTimer > 0) {
        state.dashLaunchFxTimer = Math.max(0, state.dashLaunchFxTimer - dt);
        const p = 1.0 - state.dashLaunchFxTimer / 0.45;
        const ease = 1.0 - Math.pow(1.0 - p, 3);
        dashBurstGroup.visible = true;
        dashBurstGroup.scale.set(1.0 + ease * 3.8, 1.0 + ease * 3.8, 1.0 + ease * 2.2);
        dashSonicUniforms.uOpacity.value = (1.0 - p) * 0.85;
        dashShockRingMat.opacity = (1.0 - p) * 0.92;
      } else {
        dashBurstGroup.visible = false;
      }

      if (state.dashRemaining > 0) {
        state.dashRemaining = Math.max(0, state.dashRemaining - dt);
        const remRatio = THREE.MathUtils.clamp(state.dashRemaining / Math.max(0.1, state.dashTotal), 0, 1);

        if (!state.isCharging && state.beamRemaining <= 0) {
          showChargeBar = true;
          isMaxed = true;
          chargeRatio = remRatio;
          thresholdMark = null;
          chargeLabel = 'ŞİMŞEK ATILIŞI (%300 HIZ)';
          chargeValueText = `${state.dashRemaining.toFixed(1)}s`;
          barColorOverride = 'linear-gradient(90deg, #38f2ff, #c084fc, #fef08a)';
        }

        visualState.speedMultiplier = lCfg.dashSpeedMult;
        visualState.bodyGlowColor = 0x38f2ff;
        visualState.bodyGlowIntensity = 1.1 + Math.sin(elapsed * 36.0) * 0.28;
        visualState.cameraFx.fovBoost = THREE.MathUtils.lerp(visualState.cameraFx.fovBoost, 16.0, dt * 6.0);
        visualState.cameraFx.shakeIntensity = THREE.MathUtils.lerp(visualState.cameraFx.shakeIntensity, 0.032, dt * 5.0);

        // Vücut boyunca akan 4 canlı elektrik arkı + gövde ışığı
        updateBodyElectricArcs(1.0);
        dashBodyLight.position.copy(dragonRoot.position);
        dashBodyLight.intensity = THREE.MathUtils.lerp(dashBodyLight.intensity, 24 + Math.sin(elapsed * 34) * 8, dt * 10);

        // Kanat uçları, orta kanatlar ve kuyruktan geriye uzanan 5 zikzak şimşek izi
        tmpDashLeftMid.lerpVectors(dragonRoot.position, tmpDashLeftTip, 0.55);
        tmpDashRightMid.lerpVectors(dragonRoot.position, tmpDashRightTip, 0.55);
        const anchors = [tmpDashLeftTip, tmpDashRightTip, tmpDashLeftMid, tmpDashRightMid, tmpDashTailPos];
        const trailLen = 28.0 + Math.sin(elapsed * 30.0) * 5.0;
        for (let tIdx = 0; tIdx < dashTrails.length; tIdx++) {
          const tr = dashTrails[tIdx];
          tr.line.visible = true;
          const origin = anchors[tIdx];
          const arr = tr.pts;
          for (let s = 0; s <= DASH_TRAIL_SEGS; s++) {
            const u = s / DASH_TRAIL_SEGS;
            const jitter = s === 0 ? 0 : (0.55 + u * 1.65);
            const jx = (Math.random() - 0.5) * 2.0 * jitter;
            const jy = (Math.random() - 0.5) * 2.0 * jitter;
            arr[s * 3] = origin.x + tmpDashBackDir.x * (u * trailLen) + tmpDashRight.x * jx + tmpDashUp.x * jy;
            arr[s * 3 + 1] = origin.y + tmpDashBackDir.y * (u * trailLen) + tmpDashRight.y * jx + tmpDashUp.y * jy;
            arr[s * 3 + 2] = origin.z + tmpDashBackDir.z * (u * trailLen) + tmpDashRight.z * jx + tmpDashUp.z * jy;
          }
          tr.geo.attributes.position.needsUpdate = true;
        }

        // Gövde ve kanat uçlarından yoğun elektrik kıvılcımları (havuzlu -> 0 ekstra draw call)
        for (let k = 0; k < 4; k++) {
          const srcPos = k === 0 ? tmpDashLeftTip : (k === 1 ? tmpDashRightTip : (k === 2 ? tmpDashHeadPos : dragonRoot.position));
          spawnBeamSpark(
            srcPos,
            tmpDashBackDir.clone().multiplyScalar(32 + Math.random() * 20).add(
              new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18)
            ),
            k % 3 === 0 ? 0xfef08a : (k % 2 === 0 ? 0x38f2ff : 0xe879f9)
          );
        }

        // Yüksek tempolu hafif elektrik cızırtısı (Web Audio)
        state.dashCrackleTimer += dt;
        if (state.dashCrackleTimer > 0.095) {
          state.dashCrackleTimer = 0;
          playTeslaCrackle(0.026);
        }
        if (audio.started && !audio.muted && audio.ctx && audio.teslaGain) {
          const t = audio.ctx.currentTime;
          audio.teslaOsc1.frequency.setTargetAtTime(195 + Math.sin(elapsed * 24) * 25, t, 0.05);
          audio.teslaOsc2.frequency.setTargetAtTime(290 + Math.cos(elapsed * 28) * 35, t, 0.05);
          audio.teslaFilter.frequency.setTargetAtTime(1350, t, 0.05);
          audio.teslaGain.gain.setTargetAtTime(0.038, t, 0.05);
        }

        if (state.dashRemaining <= 0) {
          state.dashCooldown = state.dashCooldownTotal;
          endLightningDash(false);
        }
      } else {
        for (let i = 0; i < dashTrails.length; i++) dashTrails[i].line.visible = false;
        if (!(state.isCharging && activeAbility === 3) && state.s4Phase === 'IDLE') {
          for (let i = 0; i < bodyArcs.length; i++) bodyArcs[i].line.visible = false;
          dashBodyLight.intensity = THREE.MathUtils.lerp(dashBodyLight.intensity, 0, dt * 10);
        }
        if (visualState.cameraFx.fovBoost > 0.05) {
          visualState.cameraFx.fovBoost = THREE.MathUtils.lerp(visualState.cameraFx.fovBoost, 0.0, dt * 6.0);
        } else {
          visualState.cameraFx.fovBoost = 0.0;
        }
        if (visualState.cameraFx.shakeIntensity > 0.004) {
          visualState.cameraFx.shakeIntensity = THREE.MathUtils.lerp(visualState.cameraFx.shakeIntensity, 0.0, dt * 8.0);
        } else {
          visualState.cameraFx.shakeIntensity = 0.0;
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
          if (audio.lightningSfxBuffers.beamMain || audio.lightningSfxBuffers.beamTail) {
            audio.lightningBeamGain.gain.setTargetAtTime(0, t, 0.03);
          } else {
            audio.lightningBeamOsc.frequency.setTargetAtTime(94 + Math.sin(elapsed * 32) * 14, t, 0.04);
            audio.lightningBeamFilter.frequency.setTargetAtTime(1150 + Math.sin(elapsed * 26) * 280, t, 0.04);
            audio.lightningBeamGain.gain.setTargetAtTime(0.11, t, 0.04);
          }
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
        if (emitRemoteVfx) {
          remoteBeamVfxTimer += dt;
          if (remoteBeamVfxTimer >= 0.11) {
            remoteBeamVfxTimer = 0.0;
            emitRemoteVfx({
              elem: 'lightning',
              kind: 'light_beam',
              ox: Math.round(tmpBeamStart.x * 10) / 10,
              oy: Math.round(tmpBeamStart.y * 10) / 10,
              oz: Math.round(tmpBeamStart.z * 10) / 10,
              dx: Math.round(tmpAimDir.x * 1000) / 1000,
              dy: Math.round(tmpAimDir.y * 1000) / 1000,
              dz: Math.round(tmpAimDir.z * 1000) / 1000,
              len: Math.round(hitDist * 10) / 10,
              rad: 1.45
            });
          }
        }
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
        if (!state.isCharging && state.dashRemaining <= 0 && state.s4Phase === 'IDLE') {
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
            spawnLightningStrike(sp.pos.clone(), 'target', sp.oid);
            playLightningSpearImpact(sp.pos, sp.vel);
            hitTriggered = true;
            break;
          }
          const hit = mapManager.checkAttackSurfaceHit(sp.pos.x, sp.pos.y, sp.pos.z, 1.0);
          if (hit.hit) {
            spawnLightningStrike(new THREE.Vector3(sp.pos.x, hit.y, sp.pos.z), hit.type, sp.oid);
            playLightningSpearImpact(sp.pos, sp.vel);
            hitTriggered = true;
            break;
          }
        }

        if (hitTriggered || sp.age > 5.5) {
          scene.remove(sp.group);
          if (sp.disposableGeos) sp.disposableGeos.forEach((g) => g.dispose());
          if (sp.disposableMats) sp.disposableMats.forEach((m) => m.dispose());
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

      // 3B) Yetenek 4 — Uçan Büyük Şimşek Mızrakları (Kontrolsüz Güç İzleri + Radyal Enerji Patlaması!)
      for (let i = giantSpears.length - 1; i >= 0; i--) {
        const gs = giantSpears[i];
        gs.age += dt;
        gs.trailTimer += dt;
        gs.boltTimer += dt;
        gs.audioTimer += dt;
        let hitTriggered = false;

        const subSteps = 7;
        const sDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          gs.pos.addScaledVector(gs.vel, sDt);
          const directTarget = queryEntityHitSphere ? queryEntityHitSphere(gs.pos.x, gs.pos.y, gs.pos.z, 2.2) : null;
          const hit = directTarget
            ? { hit: true, y: gs.pos.y, type: 'target' }
            : mapManager.checkAttackSurfaceHit(gs.pos.x, gs.pos.y, gs.pos.z, 1.4);
          if (hit.hit) {
            const impactPos = new THREE.Vector3(gs.pos.x, hit.y, gs.pos.z);
            // 1. yetenek gibi gökten değil -> kendi enerjisini 8 ince mor-mavi yıldırımla etrafa saçar!
            spawnGiantSpearDischarge(impactPos, hit.type, gs.oid);
            playGiantSpearImpact(impactPos, gs.vel);

            if (dealEntityDamage) {
              const cfg = COMBAT_CONFIG.dragons.lightning;
              if (directTarget && directTarget.entity && directTarget.entity.alive) {
                dealEntityDamage(directTarget, {
                  amount: cfg.giantSpearDamage,
                  element: 'lightning',
                  tag: 'DEV MIZRAK!'
                });
                if (directTarget.entity.alive) {
                  directTarget.entity.applyConductive(cfg.conductiveDuration);
                  directTarget.entity.forceTriggerShock('DEV ÇARPILMA!');
                }
              }
              if (queryEntitiesInRadius) {
                const splashHits = queryEntitiesInRadius(impactPos, cfg.giantSpearBlastRadius);
                splashHits.forEach(({ target, dist }) => {
                  if (target === directTarget || !target.entity || !target.entity.alive) return;
                  const falloff = Math.max(0.45, 1.0 - dist / (cfg.giantSpearBlastRadius + target.radius));
                  dealEntityDamage(target, {
                    amount: cfg.giantSpearSplashDamage * falloff,
                    element: 'lightning',
                    tag: 'ŞOK DALGASI!'
                  });
                  if (target.entity.alive) {
                    target.entity.applyConductive(cfg.conductiveDuration);
                    target.entity.addShockMeter(cfg.giantSpearSplashShockFill * falloff, { raw: true });
                  }
                });
              }
            }
            hitTriggered = true;
            break;
          }
        }

        if (hitTriggered || gs.age > 5.0) {
          scene.remove(gs.group);
          if (gs.wildArcs) {
            for (let w = 0; w < gs.wildArcs.length; w++) {
              scene.remove(gs.wildArcs[w].line);
              gs.wildArcs[w].geo.dispose();
              gs.wildArcs[w].mat.dispose();
            }
          }
          giantSpears.splice(i, 1);
          continue;
        }

        gs.group.position.copy(gs.pos);
        // Yolda giderken dengesiz güç titreşimi!
        const unstablePulse = 1.0 + Math.sin(elapsed * 52 + i) * 0.12;
        gs.group.scale.set(unstablePulse, unstablePulse, 1.0 + Math.cos(elapsed * 44) * 0.06);
        if (gs.sheathMat) {
          gs.sheathMat.color.setHex(Math.random() > 0.35 ? 0x38f2ff : 0xc084fc);
        }
        for (let r = 0; r < gs.rings.length; r++) {
          gs.rings[r].rotation.z += dt * (r % 2 === 0 ? 28 : -32);
        }

        // Mızraktan geriye ve yanlara kontrolsüzce kırbaçlanan 4 canlı elektrik arkı
        if (gs.wildArcs) {
          tmpRightVec.set(-gs.dir.z, 0, gs.dir.x);
          if (tmpRightVec.lengthSq() < 0.001) tmpRightVec.set(1, 0, 0);
          tmpRightVec.normalize();
          tmpUpVec.crossVectors(tmpRightVec, gs.dir).normalize();

          for (let w = 0; w < gs.wildArcs.length; w++) {
            const wa = gs.wildArcs[w];
            const arr = wa.pts;
            const tailReach = 18.0 + (w % 2) * 8.0;
            const lashSpread = 3.2 + w * 1.35;
            for (let s = 0; s <= wa.segs; s++) {
              const u = s / wa.segs;
              const j = s === 0 ? 0 : (0.65 + u * lashSpread);
              const jx = (Math.random() - 0.5) * 2.0 * j;
              const jy = (Math.random() - 0.5) * 2.0 * j;
              arr[s * 3] = gs.pos.x - gs.dir.x * (u * tailReach) + tmpRightVec.x * jx + tmpUpVec.x * jy;
              arr[s * 3 + 1] = gs.pos.y - gs.dir.y * (u * tailReach) + tmpRightVec.y * jx + tmpUpVec.y * jy;
              arr[s * 3 + 2] = gs.pos.z - gs.dir.z * (u * tailReach) + tmpRightVec.z * jx + tmpUpVec.z * jy;
            }
            wa.geo.attributes.position.needsUpdate = true;
          }
        }

        // Yolda etrafa rastgele fırlayan kısa elektrik dalları + yoğun kıvılcım + cızırtı!
        if (gs.boltTimer > 0.045) {
          gs.boltTimer = 0;
          spawnMidAirDischargeBolt(gs.pos, gs.dir);
        }
        if (gs.audioTimer > 0.09) {
          gs.audioTimer = 0;
          playTeslaCrackle(0.036);
        }
        if (gs.trailTimer > 0.012) {
          gs.trailTimer = 0;
          for (let k = 0; k < 4; k++) {
            spawnBeamSpark(
              gs.pos,
              new THREE.Vector3((Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34),
              k % 3 === 0 ? 0xfef08a : (k % 2 === 0 ? 0x38f2ff : 0xa855f7)
            );
          }
        }
      }

      // 3C) Havada Saçılan Kısa Yıldırım Dallarını Güncelle
      for (let i = midAirBolts.length - 1; i >= 0; i--) {
        const mb = midAirBolts[i];
        mb.life -= dt;
        if (mb.life <= 0) {
          scene.remove(mb.group);
          for (let g = 0; g < mb.geos.length; g++) mb.geos[g].dispose();
          for (let m = 0; m < mb.mats.length; m++) mb.mats[m].dispose();
          midAirBolts.splice(i, 1);
        } else {
          const f = mb.life / mb.maxLife;
          for (let m = 0; m < mb.mats.length; m++) mb.mats[m].opacity = f * 0.95;
        }
      }

      // 3D) Yetenek 4 Radyal Enerji Patlamaları (8 İnce Mor-Mavi Yıldırım Salınımı)
      for (let i = spearDischarges.length - 1; i >= 0; i--) {
        const sd = spearDischarges[i];
        sd.life -= dt;
        if (sd.life <= 0) {
          scene.remove(sd.group);
          for (let g = 0; g < sd.geos.length; g++) sd.geos[g].dispose();
          for (let m = 0; m < sd.mats.length; m++) sd.mats[m].dispose();
          spearDischarges.splice(i, 1);
        } else {
          const f = sd.life / sd.maxLife;
          const prog = 1.0 - f;
          const coreGrow = 1.0 + prog * 3.2;
          sd.coreMesh.scale.setScalar(coreGrow);
          sd.coreMat.opacity = f * 0.95;
          for (let r = 0; r < sd.rings.length; r++) {
            const rg = 1.0 + prog * (5.2 + r * 1.4);
            sd.rings[r].scale.set(rg, rg, 1);
          }
          for (let m = 1; m < sd.mats.length; m++) {
            sd.mats[m].opacity = f * (m <= 2 ? 0.9 : 0.98);
          }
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

      // 5) Havuzlu Yıldırım Işıkları + Gökyüzünden Düşen Şimşekler (temiz dispose!)
      for (let i = 0; i < STRIKE_LIGHT_POOL; i++) {
        const slot = strikeLightPool[i];
        if (slot.life > 0) {
          slot.life = Math.max(0, slot.life - dt * 2.2);
          slot.light.intensity = slot.life * 68;
        }
      }
      for (let i = lightningStrikes.length - 1; i >= 0; i--) {
        const ls = lightningStrikes[i];
        ls.life -= dt * 2.2;
        if (ls.life <= 0) {
          scene.remove(ls.group);
          ls.colMat.dispose();
          ls.haloMat.dispose();
          ls.ringMat.dispose();
          for (let b = 0; b < ls.boltMats.length; b++) ls.boltMats[b].dispose();
          if (ls.disposableGeos) ls.disposableGeos.forEach((g) => g.dispose());
          lightningStrikes.splice(i, 1);
        } else {
          const f = ls.life;
          ls.colMat.opacity = f * 0.92;
          ls.haloMat.opacity = f * 0.55;
          for (let b = 0; b < ls.boltMats.length; b++) ls.boltMats[b].opacity = f * 0.98;
          const rGrow = 1.0 + (1.0 - f) * 4.2;
          ls.ringMesh.scale.set(rGrow, rGrow, 1);
          ls.ringMat.opacity = f * 0.9;
        }
      }

      // Çok oyunculu senkron: Elde tutulan Dev Şimşek Mızrağı veya Şimşek Atılışı konisi!
      if (state.s4Phase === 'CHARGING' || state.s4Phase === 'READY') {
        const s4p = state.s4Phase === 'READY'
          ? 1.0
          : THREE.MathUtils.clamp(state.s4Timer / Math.max(0.1, lCfg.giantSpearChargeTime), 0, 1);
        visualState.remoteWeapon = {
          t: 'light_spear',
          p: Math.round(s4p * 100) / 100,
          s: state.s4Phase === 'READY' ? 1 : 0
        };
      } else if (state.dashRemaining > 0) {
        const dp = THREE.MathUtils.clamp(state.dashRemaining / Math.max(0.1, state.dashTotal), 0, 1);
        visualState.remoteWeapon = { t: 'light_dash', p: Math.round(dp * 100) / 100 };
      } else {
        visualState.remoteWeapon = null;
      }

      return {
        showChargeBar,
        isMaxed,
        chargeLabel,
        chargeValueText,
        chargeRatio,
        thresholdMark,
        barColorOverride,
        slot1CooldownRatio: state.spearCooldown / Math.max(0.1, state.spearCooldownTotal),
        slot3CooldownRatio: state.dashCooldown / Math.max(0.1, state.dashCooldownTotal),
        slot4CooldownRatio: state.s4Cooldown / Math.max(0.1, state.s4CooldownTotal)
      };
    }

    return {
      canSwitchAbility,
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