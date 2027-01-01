import * as THREE from 'three';
import { envState } from '../core/environment.js';
import { playWingFlap } from '../core/audio.js';
import { updateDragonAimAndHead } from './dragonAim.js';
import { createEmptyFlightInput, normalizeFlightInput } from './inputSources.js';

// ============================================================================
// PROSEDÜREL EJDERHA ANİMASYON MOTORU (DragonAnim)
// Kanat çırpma/katlama/frenleme, kuyruk, 4 ayak + eklemli özel silah pozları
// (Alev Oku okçu yan duruşu + dirsek/bilek, İaijutsu Rüzgar Kılıcı, Şimşek
// Mızrağı cirit, Adula kılıç kafa takibi), gövde parıltısı ve contrail izleri.
// ============================================================================

export function createVisualState() {
  return {
    chestEmissive: 0.0,
    chestEmissiveColor: null,
    bodyGlowIntensity: 0.0,
    bodyGlowColor: null,
    wingFoldAmount: 0.0,
    wingBurstBounce: 0.0,
    wingFlareAmount: 0.0,
    neckTuckAmount: 0.0,
    tailCurlAmount: 0.0,
    jawOpenTarget: 0.0,
    spitAnimTimer: 0.0,
    spearHoldAmount: 0.0,
    spearSpreadAmount: 0.0,
    spearReadyPose: 0.0,
    spearThrowTimer: 0.0,
    windSlashPhase: 0,
    windSlashProgress: 0.0,
    frostHeadYaw: 0.0,
    frostHeadPitch: 0.0,
    frostHeadRoll: 0.0,
    fireBowPull: 0.0,
    fireBowReleaseTimer: 0.0,
    speedMultiplier: 1.0,
    smokeFormActive: false,
    remoteWeapon: null,
    cameraFx: {
      fovBoost: 0.0,
      shakeIntensity: 0.0,
      hitShake: 0.0,
      distBoost: 0.0
    }
  };
}

export function resetVisualState(visualState, flight) {
  visualState.chestEmissive = 0.0;
  visualState.chestEmissiveColor = null;
  visualState.bodyGlowIntensity = 0.0;
  visualState.bodyGlowColor = null;
  visualState.wingFoldAmount = 0.0;
  visualState.wingBurstBounce = 0.0;
  visualState.wingFlareAmount = 0.0;
  visualState.neckTuckAmount = 0.0;
  visualState.tailCurlAmount = 0.0;
  visualState.jawOpenTarget = 0.0;
  visualState.spearHoldAmount = 0.0;
  visualState.spearSpreadAmount = 0.0;
  visualState.spearReadyPose = 0.0;
  visualState.spearThrowTimer = 0.0;
  visualState.windSlashPhase = 0;
  visualState.windSlashProgress = 0.0;
  visualState.frostHeadYaw = 0.0;
  visualState.frostHeadPitch = 0.0;
  visualState.frostHeadRoll = 0.0;
  visualState.fireBowPull = 0.0;
  visualState.fireBowReleaseTimer = 0.0;
  visualState.cameraFx.distBoost = 0.0;
  visualState.spitAnimTimer = 0.0;
  visualState.speedMultiplier = 1.0;
  visualState.smokeFormActive = false;
  visualState.remoteWeapon = null;
  visualState.cameraFx.fovBoost = 0.0;
  visualState.cameraFx.shakeIntensity = 0.0;
  visualState.cameraFx.hitShake = 0.0;
  if (flight) {
    flight.speedOverride = null;
    flight.flare.active = false;
  }
}

export function createWindStreakRig(dragonRoot) {
  const windStreakGroup = new THREE.Group();
  windStreakGroup.visible = false;
  dragonRoot.add(windStreakGroup);
  const windStreaks = [];
  const streakGeo = new THREE.BoxGeometry(0.06, 0.06, 4.2);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(streakGeo, mat);
    const angle = (i / 10) * Math.PI * 2;
    const rad = 2.6 + (i % 3) * 1.15;
    mesh.position.set(Math.cos(angle) * rad, Math.sin(angle) * (rad * 0.55), (Math.random() - 0.5) * 6.0);
    windStreakGroup.add(mesh);
    windStreaks.push({ mesh, mat, baseAngle: angle, rad, offset: Math.random() * 6.0 });
  }
  return { group: windStreakGroup, streaks: windStreaks };
}

export function createWingTrail(scene) {
  const maxPts = 36;
  const history = Array.from({ length: maxPts }, () => new THREE.Vector3());
  const vertCount = maxPts * 2;
  const positions = new Float32Array(vertCount * 3);
  const alphas = new Float32Array(vertCount);
  const sides = new Float32Array(vertCount);
  const alongs = new Float32Array(vertCount);
  const indices = [];
  for (let i = 0; i < maxPts; i++) {
    const t = i / (maxPts - 1);
    const fade = Math.sin(Math.min(1.0, t * 5.0) * Math.PI * 0.5) * Math.pow(1.0 - t, 1.55);
    alphas[i * 2] = fade;
    alphas[i * 2 + 1] = fade;
    sides[i * 2] = -1.0;
    sides[i * 2 + 1] = 1.0;
    alongs[i * 2] = t;
    alongs[i * 2 + 1] = t;
    if (i < maxPts - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geo.setAttribute('aAlong', new THREE.BufferAttribute(alongs, 1));
  geo.setIndex(indices);

  const uniforms = {
    uColor: { value: new THREE.Color(0xffe4c4) },
    uOpacity: { value: 0.45 },
    uTime: { value: 0.0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aAlpha;
      attribute float aSide;
      attribute float aAlong;
      varying float vAlpha;
      varying float vSide;
      varying float vAlong;
      void main() {
        vAlpha = aAlpha;
        vSide = aSide;
        vAlong = aAlong;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying float vAlpha;
      varying float vSide;
      varying float vAlong;
      void main() {
        float radial = pow(clamp(1.0 - abs(vSide), 0.0, 1.0), 1.75);
        float wisp = 0.82 + 0.18 * sin(vAlong * 18.0 - uTime * 9.5 + vSide * 2.4);
        float core = pow(radial, 2.2) * (1.0 - vAlong * 0.65);
        float a = vAlpha * radial * wisp * uOpacity;
        if (a < 0.004) discard;
        vec3 col = mix(uColor, vec3(1.0, 0.99, 0.96), core * 0.48);
        gl_FragColor = vec4(col, a);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, geo, positions, history, uniforms, maxPts, initialized: false };
}

export function createDragonAnimator({
  dragonRoot,
  rig,
  mats,
  wingUniforms,
  morphKits,
  leftTrail,
  rightTrail,
  windStreakRig,
  flight,
  aimState,
  visualState,
  getActiveDragonId,
  getActiveTheme
}) {
  const tmpLTip = new THREE.Vector3();
  const tmpRTip = new THREE.Vector3();
  const tmpInput = createEmptyFlightInput();
  const glowColorA = new THREE.Color();
  const glowColorB = new THREE.Color();
  const finalGlowCol = new THREE.Color();
  let smoothBodyGlow = 0.0;

  // Eklenti bazlı animasyon katmanları (gelecekteki ultiler/özel pozlar dragonAnim.js'i düzenlemeden bağlanır)
  const animLayers = [];
  const layerCtx = {
    rig,
    dragonRoot,
    flight,
    aimState,
    visualState,
    mats,
    wingUniforms,
    dt: 0,
    elapsed: 0,
    dragonId: 'fire',
    theme: null,
    isGrounded: false,
    isHovering: false,
    extSpeed: 0,
    isLocked: false
  };

  function registerAnimLayer(id, fn, { priority = 0 } = {}) {
    if (!id || typeof fn !== 'function') return () => {};
    unregisterAnimLayer(id);
    animLayers.push({ id, fn, priority });
    animLayers.sort((a, b) => a.priority - b.priority);
    return () => unregisterAnimLayer(id);
  }

  function unregisterAnimLayer(id) {
    const idx = animLayers.findIndex((l) => l.id === id);
    if (idx >= 0) animLayers.splice(idx, 1);
  }

  function getAnimLayerNames() {
    return animLayers.map((l) => l.id);
  }

  function update(safeDt, elapsed, rawInput, { extSpeed, isLocked }) {
    const inp = normalizeFlightInput(rawInput, tmpInput);
    const activeTheme = getActiveTheme ? getActiveTheme() : null;
    const activeDragonId = getActiveDragonId ? getActiveDragonId() : 'fire';

    wingUniforms.uSunDir.value.copy(envState.sunDir);

    // Dış rüzgar türbülansı (yalpalama + beyaz hava çizgileri)
    const turbAmp = THREE.MathUtils.clamp(extSpeed / 22.0, 0, 1);
    const turbRoll = turbAmp > 0.04 ? Math.sin(elapsed * 22.0) * 0.11 * turbAmp : 0.0;
    const turbPitch = turbAmp > 0.04 ? Math.cos(elapsed * 18.0) * 0.055 * turbAmp : 0.0;

    if (turbAmp > 0.06) {
      windStreakRig.group.visible = true;
      for (let i = 0; i < windStreakRig.streaks.length; i++) {
        const ws = windStreakRig.streaks[i];
        ws.offset -= safeDt * (24.0 + extSpeed * 1.4);
        if (ws.offset < -5.5) ws.offset = 5.5;
        ws.mesh.position.z = ws.offset;
        ws.mat.opacity = turbAmp * 0.48;
      }
    } else {
      windStreakRig.group.visible = false;
    }

    const shockJitterRoll = isLocked ? Math.sin(elapsed * 42.0) * 0.065 : 0.0;
    const shockJitterPitch = isLocked ? Math.cos(elapsed * 36.0) * 0.03 : 0.0;

    dragonRoot.rotation.order = 'YXZ';
    dragonRoot.rotation.y = flight.yaw;
    dragonRoot.rotation.x = -flight.pitch + turbPitch + shockJitterPitch;
    dragonRoot.rotation.z = flight.roll + turbRoll + shockJitterRoll;

    // Dikey uçuş (Hover) duruşu + Savaşçı İki Ayaklı Ejderha dik duruşu + Gerçek Okçu Yan Duruşu
    rig.model.rotation.order = 'YXZ';
    const isBipedal = Boolean(activeTheme && activeTheme.bipedalWarrior);
    const fbPullTorso = THREE.MathUtils.clamp(visualState.fireBowPull || 0.0, 0, 1);
    const fbRelTorso =
      visualState.fireBowReleaseTimer > 0
        ? Math.sin((visualState.fireBowReleaseTimer / 0.28) * Math.PI) * 0.75
        : 0.0;
    const bowStance = Math.max(fbPullTorso, fbRelTorso);

    const uprightBlend = flight.hoverBlend;
    const baseUprightX = -uprightBlend * (isBipedal ? 0.88 : 0.76);
    rig.model.rotation.x = THREE.MathUtils.lerp(baseUprightX, -1.22, bowStance);

    const spReadyTorso = THREE.MathUtils.clamp(visualState.spearReadyPose || 0.0, 0, 1);
    const spThrowTwist =
      visualState.spearThrowTimer > 0
        ? Math.sin((visualState.spearThrowTimer / 0.36) * Math.PI) * 0.34
        : 0.0;
    const bowAimActive = Boolean(aimState.isZooming);
    const bowAimYawFollow = bowStance * (bowAimActive ? (aimState.currentYaw || 0.0) : 0.0);
    const targetModelY = -spReadyTorso * 0.24 + spThrowTwist - bowStance * 1.50 + bowAimYawFollow;
    rig.model.rotation.y = THREE.MathUtils.lerp(
      rig.model.rotation.y,
      targetModelY,
      1.0 - Math.exp(-safeDt * 18.0)
    );

    // --- KANAT ANİMASYONU ---
    const isGrounded = flight.mode === 'grounded';
    const isHovering = flight.hoverMode && !isGrounded;
    const windFlapBoost = isHovering ? turbAmp * 1.8 : 0.0;
    const flapFreq = isGrounded
      ? 0.5
      : isHovering
        ? 5.2 + windFlapBoost
        : flight.pitch > 0.12 || inp.boost || flight.flapBoost > 0.1
          ? 4.4
          : 2.1;
    flight.wingPhase += safeDt * flapFreq;

    if (
      !isGrounded &&
      Math.sin(flight.wingPhase) > 0.94 &&
      flight.flapCooldown <= 0 &&
      visualState.wingFoldAmount < 0.4 &&
      !flight.flare.active &&
      (isHovering || flight.pitch > 0.1 || inp.boost || flight.flapBoost > 0.1)
    ) {
      flight.flapCooldown = 0.42;
      playWingFlap(isHovering ? 0.72 : 0.95);
    }

    const fold = THREE.MathUtils.clamp(visualState.wingFoldAmount, 0, 1);
    const bounce = visualState.wingBurstBounce;
    const flareSpread = THREE.MathUtils.clamp(visualState.wingFlareAmount, 0, 1);
    const highSpeedWingTuck = isGrounded ? 0.0 : THREE.MathUtils.clamp((flight.speed - 98.0) / 55.0, 0, 1);
    const flapAmp =
      (isGrounded
        ? 0.04
        : isHovering
          ? 0.68
          : flight.pitch > 0.1 || inp.boost || flight.flapBoost > 0.1
            ? 0.48
            : 0.24) *
      (1.0 - fold * 0.78) *
      (1.0 - flareSpread * 0.65) *
      (1.0 - highSpeedWingTuck * 0.82);
    const flapAngle = Math.sin(flight.wingPhase) * flapAmp;
    const microBank = isGrounded ? 0 : flight.roll * 0.24;

    const hoverWingPitch = flight.hoverBlend * 0.32;
    let baseLx = hoverWingPitch;
    let baseLy = -0.06;
    let baseLz = 0.14 + flapAngle - microBank;
    let baseRx = hoverWingPitch;
    let baseRy = 0.06;
    let baseRz = -0.14 - flapAngle - microBank;
    let baseLOutZ = -0.12 + Math.sin(flight.wingPhase - 0.55) * flapAmp * 0.65;
    let baseROutZ = 0.12 - Math.sin(flight.wingPhase - 0.55) * flapAmp * 0.65;

    if (isGrounded && flight.isSliding) {
      baseLx = 0.08;
      baseLy = -0.22;
      baseLz = 0.34;
      baseRx = 0.08;
      baseRy = 0.22;
      baseRz = -0.34;
      baseLOutZ = -0.3;
      baseROutZ = 0.3;
    } else if (isGrounded) {
      baseLx = 0.18;
      baseLy = -0.52;
      baseLz = 0.85;
      baseRx = 0.18;
      baseRy = 0.52;
      baseRz = -0.85;
      baseLOutZ = -1.15;
      baseROutZ = 1.15;
    } else if (flareSpread > 0.02) {
      baseLx = THREE.MathUtils.lerp(baseLx, -0.35, flareSpread);
      baseRx = THREE.MathUtils.lerp(baseRx, -0.35, flareSpread);
      baseLy = THREE.MathUtils.lerp(baseLy, 0.28, flareSpread);
      baseRy = THREE.MathUtils.lerp(baseRy, -0.28, flareSpread);
      baseLz = THREE.MathUtils.lerp(baseLz, -0.15, flareSpread);
      baseRz = THREE.MathUtils.lerp(baseRz, 0.15, flareSpread);
    }

    const foldJitter = fold > 0.96 ? Math.sin(elapsed * 34) * 0.035 : 0.0;
    rig.leftWingPivot.rotation.set(
      THREE.MathUtils.lerp(baseLx, 0.24, fold),
      THREE.MathUtils.lerp(baseLy, -0.78, fold) + bounce * 0.24,
      THREE.MathUtils.lerp(baseLz, 1.05, fold) + foldJitter - bounce * 0.38
    );
    rig.rightWingPivot.rotation.set(
      THREE.MathUtils.lerp(baseRx, 0.24, fold),
      THREE.MathUtils.lerp(baseRy, 0.78, fold) - bounce * 0.24,
      THREE.MathUtils.lerp(baseRz, -1.05, fold) - foldJitter + bounce * 0.38
    );
    rig.leftWingOuter.rotation.z = THREE.MathUtils.lerp(baseLOutZ, -1.35, fold) + bounce * 0.3;
    rig.rightWingOuter.rotation.z = THREE.MathUtils.lerp(baseROutZ, 1.35, fold) - bounce * 0.3;

    // --- BOYUN, KAFA VE ÇENE NİŞANI ---
    updateDragonAimAndHead({
      safeDt,
      elapsed,
      aimState,
      flight,
      visualState,
      rig,
      bowStance,
      bounce,
      isGrounded,
      isHovering
    });

    // --- KUYRUK ---
    const tailCurl = THREE.MathUtils.clamp(visualState.tailCurlAmount, 0, 1);
    const hoverTailDroop = flight.hoverBlend * 0.048;
    rig.tailSegments.forEach((seg, idx) => {
      seg.rotation.y = Math.sin(elapsed * 3.2 - idx * 0.38) * (0.065 * (1 - tailCurl * 0.5)) + flight.yawRate * 0.03;
      seg.rotation.x = Math.cos(elapsed * 2.4 - idx * 0.3) * 0.03 - tailCurl * 0.095 - hoverTailDroop;
    });

    // --- BACAKLAR & ÖZEL SİLAH POZLARI ---
    if (isGrounded && flight.isSliding) {
      rig.frontLeftLeg.rotation.x = -0.32;
      rig.frontRightLeg.rotation.x = -0.32;
      rig.backLeftLeg.rotation.x = -0.25;
      rig.backRightLeg.rotation.x = -0.25;
    } else {
      const airLegPitch = THREE.MathUtils.lerp(0.62, -0.36, flight.hoverBlend);
      const legPitch = isGrounded ? Math.sin(elapsed * Math.abs(flight.speed) * 0.7) * 0.32 : airLegPitch;
      rig.frontLeftLeg.rotation.x = legPitch;
      rig.frontRightLeg.rotation.x = isGrounded ? -legPitch : legPitch;
      rig.backLeftLeg.rotation.x = isGrounded ? -legPitch : legPitch;
      rig.backRightLeg.rotation.x = legPitch;
    }

    if (visualState.spearThrowTimer > 0) {
      visualState.spearThrowTimer = Math.max(0, visualState.spearThrowTimer - safeDt);
    }
    const spHold = THREE.MathUtils.clamp(visualState.spearHoldAmount || 0.0, 0, 1);
    const spSpread = THREE.MathUtils.clamp(visualState.spearSpreadAmount || 0.0, 0, 1);
    const spReady = THREE.MathUtils.clamp(visualState.spearReadyPose || 0.0, 0, 1);
    const spThrowProg = visualState.spearThrowTimer > 0 ? 1.0 - visualState.spearThrowTimer / 0.36 : 0.0;
    const spThrowEnv = visualState.spearThrowTimer > 0 ? Math.sin(spThrowProg * Math.PI) : 0.0;
    const wsPhase = visualState.windSlashPhase || 0;
    const wsProg = THREE.MathUtils.clamp(visualState.windSlashProgress || 0.0, 0, 1);
    const shX = isBipedal ? 1.48 : 0.82;
    const shY = isBipedal ? 0.38 : -0.45;
    const shZ = isBipedal ? 1.62 : 1.25;

    if (isBipedal) {
      rig.backLeftLeg.position.set(-1.02, -0.48, -1.75);
      rig.backRightLeg.position.set(1.02, -0.48, -1.75);
    } else {
      rig.backLeftLeg.position.set(-0.88, -0.45, -2.25);
      rig.backRightLeg.position.set(0.88, -0.45, -2.25);
    }

    const fbPull = THREE.MathUtils.clamp(visualState.fireBowPull || 0.0, 0, 1);
    if (visualState.fireBowReleaseTimer > 0) {
      visualState.fireBowReleaseTimer = Math.max(0, visualState.fireBowReleaseTimer - safeDt);
    }
    const fbRel =
      visualState.fireBowReleaseTimer > 0 ? Math.sin((visualState.fireBowReleaseTimer / 0.28) * Math.PI) : 0.0;
    const leftElbow = rig.frontLeftLeg.userData.elbow;
    const rightElbow = rig.frontRightLeg.userData.elbow;
    const leftWrist = rig.frontLeftLeg.userData.wrist;
    const rightWrist = rig.frontRightLeg.userData.wrist;

    if (fbPull > 0.01 || fbRel > 0.01) {
      const p = Math.max(fbPull, fbRel * 0.7);
      const aimPitchOffset = aimState.isZooming
        ? THREE.MathUtils.clamp(aimState.currentPitch || 0.0, -0.55, 0.55)
        : 0.0;

      const bowArmScale = THREE.MathUtils.lerp(1.32, 1.56, p);
      rig.frontLeftLeg.scale.set(1.26, bowArmScale, 1.26);
      rig.frontRightLeg.scale.set(1.26, bowArmScale, 1.26);

      // 1) Ön kol (frontRightLeg, +X omuz -> tam hedef +Z)
      rig.frontRightLeg.position.set(
        THREE.MathUtils.lerp(shX, 1.58, p),
        THREE.MathUtils.lerp(shY, 0.08, p),
        THREE.MathUtils.lerp(shZ, 1.85, p)
      );
      rig.frontRightLeg.rotation.set(
        THREE.MathUtils.lerp(0.0, -0.14 - aimPitchOffset * 1.05, p),
        THREE.MathUtils.lerp(0.0, 0.06, p),
        THREE.MathUtils.lerp(-0.1, 1.56, p)
      );
      if (rightElbow) rightElbow.rotation.set(0.0, 0.0, 0.0);
      if (rightWrist) rightWrist.rotation.set(0.0, 0.0, THREE.MathUtils.lerp(0.0, -0.32, p));

      // 2) Arka kiriş çeken kol (frontLeftLeg, -X omuz -> dirsek bükülü)
      rig.frontLeftLeg.position.set(
        THREE.MathUtils.lerp(-shX, -1.42, p),
        THREE.MathUtils.lerp(shY, 0.05, p),
        THREE.MathUtils.lerp(shZ, 1.82, p)
      );
      const drawPull = 0.25 + fbPull * 0.75;
      rig.frontLeftLeg.rotation.set(
        THREE.MathUtils.lerp(0.0, -0.16 - aimPitchOffset * 0.55, p),
        THREE.MathUtils.lerp(0.0, -0.14 - drawPull * 0.22 - fbRel * 0.38, p),
        THREE.MathUtils.lerp(0.1, -1.28 - drawPull * 0.22 - fbRel * 0.3, p)
      );
      if (leftElbow) {
        leftElbow.rotation.set(
          THREE.MathUtils.lerp(0.0, -0.12, p),
          THREE.MathUtils.lerp(0.0, 0.18, p),
          THREE.MathUtils.lerp(0.0, 2.52 - drawPull * 0.25 - fbRel * 0.95, p)
        );
      }
      if (leftWrist) leftWrist.rotation.set(0.0, 0.0, THREE.MathUtils.lerp(0.0, -0.45, p));
    } else {
      if (isBipedal) {
        rig.frontLeftLeg.scale.set(1.26, 1.32, 1.26);
        rig.frontRightLeg.scale.set(1.26, 1.32, 1.26);
      }
      if (leftElbow) leftElbow.rotation.set(0, 0, 0);
      if (rightElbow) rightElbow.rotation.set(0, 0, 0);
      if (leftWrist) leftWrist.rotation.set(0, 0, 0);
      if (rightWrist) rightWrist.rotation.set(0, 0, 0);

      if (wsPhase === 1) {
        rig.frontRightLeg.position.set(
          THREE.MathUtils.lerp(shX, 1.62, wsProg),
          THREE.MathUtils.lerp(shY, 0.12, wsProg),
          THREE.MathUtils.lerp(shZ, 1.35, wsProg)
        );
        rig.frontRightLeg.rotation.set(
          THREE.MathUtils.lerp(0.1, 0.42, wsProg),
          0,
          THREE.MathUtils.lerp(-0.15, 0.22, wsProg)
        );
        rig.frontLeftLeg.position.set(
          THREE.MathUtils.lerp(-shX, -1.32, wsProg),
          THREE.MathUtils.lerp(shY, -0.18, wsProg),
          THREE.MathUtils.lerp(shZ, 1.48, wsProg)
        );
        rig.frontLeftLeg.rotation.set(
          THREE.MathUtils.lerp(0.1, 0.36, wsProg),
          0,
          THREE.MathUtils.lerp(0.15, 0.68, wsProg)
        );
      } else if (wsPhase === 2) {
        const tension = wsProg * 0.12;
        rig.frontRightLeg.position.set(1.62, 0.12 - tension * 0.4, 1.35);
        rig.frontRightLeg.rotation.set(0.42 + tension, 0, 0.22);
        rig.frontLeftLeg.position.set(-1.28, -0.22 - tension * 0.3, 1.48);
        rig.frontLeftLeg.rotation.set(0.36 + tension, 0, 0.72);
      } else if (wsPhase === 3) {
        const draw = THREE.MathUtils.smoothstep(wsProg, 0.0, 0.58);
        rig.frontRightLeg.position.set(1.66, 0.18, 1.25);
        rig.frontRightLeg.rotation.set(0.48, 0, 0.28);
        rig.frontLeftLeg.position.set(
          THREE.MathUtils.lerp(-1.28, -1.72, draw),
          THREE.MathUtils.lerp(-0.22, -0.05, draw),
          THREE.MathUtils.lerp(1.48, 1.88, draw)
        );
        rig.frontLeftLeg.rotation.set(
          THREE.MathUtils.lerp(0.36, -1.18, draw),
          0,
          THREE.MathUtils.lerp(0.72, -0.48, draw)
        );
      } else if (spThrowEnv > 0.005) {
        const whip = THREE.MathUtils.smoothstep(spThrowProg, 0.0, 0.55);
        rig.frontRightLeg.position.set(
          THREE.MathUtils.lerp(shX + 0.12, shX - 0.1, whip),
          THREE.MathUtils.lerp(shY + 0.35, shY - 0.15, whip),
          THREE.MathUtils.lerp(shZ - 0.35, shZ + 0.55, whip)
        );
        rig.frontRightLeg.rotation.set(
          THREE.MathUtils.lerp(-2.55, -0.55, whip),
          0,
          THREE.MathUtils.lerp(-0.48, 0.2, whip)
        );
        rig.frontLeftLeg.position.set(-shX, shY, THREE.MathUtils.lerp(shZ + 0.35, shZ - 0.25, whip));
        rig.frontLeftLeg.rotation.set(THREE.MathUtils.lerp(-1.42, 0.35, whip), 0, 0.38);
      } else if (spReady > 0.005) {
        rig.frontRightLeg.position.set(
          THREE.MathUtils.lerp(shX, shX + 0.12, spReady),
          THREE.MathUtils.lerp(shY, shY + 0.38, spReady),
          THREE.MathUtils.lerp(shZ, shZ - 0.35, spReady)
        );
        rig.frontRightLeg.rotation.set(
          THREE.MathUtils.lerp(-1.24, -2.55, spReady),
          0,
          THREE.MathUtils.lerp(-0.2, -0.52, spReady)
        );
        rig.frontLeftLeg.position.set(-shX, shY + 0.08 * spReady, THREE.MathUtils.lerp(shZ, shZ + 0.38, spReady));
        rig.frontLeftLeg.rotation.set(
          THREE.MathUtils.lerp(-1.24, -1.48, spReady),
          0,
          THREE.MathUtils.lerp(0.2, 0.28, spReady)
        );
      } else if (spHold > 0.005) {
        const targetX = THREE.MathUtils.lerp(0.65, shX + 0.08, spSpread);
        const targetZ = THREE.MathUtils.lerp(shZ, shZ + 0.45, spHold);
        const targetRotZ = THREE.MathUtils.lerp(0.45, -0.35, spSpread);
        rig.frontLeftLeg.position.set(THREE.MathUtils.lerp(-shX, -targetX, spHold), shY, targetZ);
        rig.frontRightLeg.position.set(THREE.MathUtils.lerp(shX, targetX, spHold), shY, targetZ);
        rig.frontLeftLeg.rotation.x = THREE.MathUtils.lerp(rig.frontLeftLeg.rotation.x, -1.24, spHold);
        rig.frontRightLeg.rotation.x = THREE.MathUtils.lerp(rig.frontRightLeg.rotation.x, -1.24, spHold);
        rig.frontLeftLeg.rotation.z = targetRotZ * spHold;
        rig.frontRightLeg.rotation.z = -targetRotZ * spHold;
      } else {
        rig.frontLeftLeg.position.set(-shX, shY, shZ);
        rig.frontRightLeg.position.set(shX, shY, shZ);
        rig.frontLeftLeg.rotation.z = isBipedal ? 0.24 : 0;
        rig.frontRightLeg.rotation.z = isBipedal ? -0.24 : 0;
      }
    }

    // --- GÖVDE VE GÖĞÜS PARILTI KATMANI ---
    const targetBodyGlow = visualState.bodyGlowIntensity;
    smoothBodyGlow = THREE.MathUtils.lerp(smoothBodyGlow, targetBodyGlow, safeDt * 7.5);

    if (smoothBodyGlow > 0.01 && activeTheme) {
      if (visualState.bodyGlowColor !== null) {
        finalGlowCol.setHex(visualState.bodyGlowColor);
      } else {
        glowColorA.setHex(activeTheme.glowColorLow || activeTheme.wingSubsurface);
        glowColorB.setHex(activeTheme.glowColorHigh || activeTheme.eyeColor);
        finalGlowCol.copy(glowColorA).lerp(glowColorB, Math.min(1, smoothBodyGlow));
      }
      mats.coreMat.emissive.copy(finalGlowCol);
      mats.coreMat.emissiveIntensity = smoothBodyGlow * 1.25;
      mats.chestPlateMat.emissive.copy(finalGlowCol);
      mats.chestPlateMat.emissiveIntensity = smoothBodyGlow * 1.55;
      mats.gapMat.emissive.copy(finalGlowCol);
      mats.gapMat.emissiveIntensity = smoothBodyGlow * 3.1;
    } else {
      mats.coreMat.emissiveIntensity = 0;
      mats.chestPlateMat.emissiveIntensity = 0;
      mats.gapMat.emissiveIntensity = 0;
    }

    if (rig.chestCore.visible) {
      const cEmissive = Math.max(visualState.chestEmissive, 0.06);
      if (visualState.chestEmissiveColor !== null) {
        mats.chestCoreMat.emissive.setHex(visualState.chestEmissiveColor);
      }
      mats.chestCoreMat.emissiveIntensity = cEmissive * 2.4;
      wingUniforms.uGlowBoost.value =
        (activeTheme ? activeTheme.wingGlowBoost || 0 : 0) + visualState.chestEmissive * 0.28;
    } else if (activeTheme) {
      wingUniforms.uGlowBoost.value = activeTheme.wingGlowBoost || 0;
    }

    const targetWingLight = envState.isNight ? 0.34 : 1.0;
    wingUniforms.uLightLevel.value = THREE.MathUtils.lerp(
      wingUniforms.uLightLevel.value,
      targetWingLight,
      safeDt * 4.0
    );
    wingUniforms.uTime.value = elapsed;
    wingUniforms.uSunDir.value.copy(envState.sunDir);
    morphKits.update(elapsed, activeDragonId, flight.speed);

    // --- EKLENTİ ANİMASYON KATMANLARI (Özel ulti / gelecek poz kancaları) ---
    if (animLayers.length > 0) {
      layerCtx.dt = safeDt;
      layerCtx.elapsed = elapsed;
      layerCtx.dragonId = activeDragonId;
      layerCtx.theme = activeTheme;
      layerCtx.isGrounded = isGrounded;
      layerCtx.isHovering = isHovering;
      layerCtx.extSpeed = extSpeed;
      layerCtx.isLocked = isLocked;
      for (let i = 0; i < animLayers.length; i++) {
        animLayers[i].fn(layerCtx);
      }
    }

    // --- KANAT UCU 3D RÜZGAR İZLERİ (CONTRAIL RIBBON) ---
    dragonRoot.updateMatrixWorld(true);
    if (!leftTrail || !rightTrail) return;
    rig.leftWingTip.getWorldPosition(tmpLTip);
    rig.rightWingTip.getWorldPosition(tmpRTip);
    const speedFactor = isGrounded ? 0.0 : THREE.MathUtils.clamp((flight.speed - 14.0) / 62.0, 0.0, 1.35);
    const ribbonOpacity = isGrounded ? 0.0 : THREE.MathUtils.clamp(speedFactor * 0.56, 0.0, 0.58);
    const upOffsetX = Math.sin(flight.roll) * 0.5;
    const upOffsetY = Math.cos(flight.roll);

    [
      [leftTrail, tmpLTip],
      [rightTrail, tmpRTip]
    ].forEach(([tr, pt]) => {
      if (!tr.initialized) {
        for (let i = 0; i < tr.maxPts; i++) {
          tr.history[i].copy(pt);
        }
        tr.initialized = true;
      } else {
        for (let i = tr.maxPts - 1; i > 0; i--) {
          tr.history[i].copy(tr.history[i - 1]);
        }
        tr.history[0].copy(pt);
      }

      const maxHalfW = 0.14 + speedFactor * 0.42;
      for (let i = 0; i < tr.maxPts; i++) {
        const t = i / (tr.maxPts - 1);
        const w =
          maxHalfW *
          (0.28 + Math.sin(Math.min(1.0, t * 3.5) * Math.PI * 0.5) * 0.72) *
          (1.0 - t * 0.78);
        const h = tr.history[i];
        const o = i * 6;
        tr.positions[o] = h.x - upOffsetX * w;
        tr.positions[o + 1] = h.y - upOffsetY * w;
        tr.positions[o + 2] = h.z;
        tr.positions[o + 3] = h.x + upOffsetX * w;
        tr.positions[o + 4] = h.y + upOffsetY * w;
        tr.positions[o + 5] = h.z;
      }
      tr.geo.attributes.position.needsUpdate = true;
      tr.uniforms.uOpacity.value = ribbonOpacity;
      tr.uniforms.uTime.value = elapsed;
    });
  }

  return {
    update,
    registerAnimLayer,
    unregisterAnimLayer,
    getAnimLayerNames
  };
}
