import * as THREE from 'three';

// ============================================================================
// SAF BOYUN, KAFA VE ÇENE NİŞAN MATEMATİĞİ (DragonAim)
// DOM/fare dinleyicisi yok — yalnızca aimState sınırları ve eklem rotasyonları.
// ============================================================================

export const AIM_LIMITS = {
  maxYaw: THREE.MathUtils.degToRad(80),       // Sağ / Sol ±80°
  maxPitchUp: THREE.MathUtils.degToRad(52),   // Yukarı +52° (sırt dikenlerine girmeden doğal sınır)
  maxPitchDown: THREE.MathUtils.degToRad(-78) // Aşağı -78° (dalışsız yer tarama)
};

export const NECK_AIM_WEIGHTS = [0.22, 0.26, 0.24];
export const HEAD_AIM_WEIGHT = 0.28;

export function createAimState() {
  return {
    active: false,
    isZooming: false,
    blend: 0.0,
    targetYaw: 0.0,
    targetPitch: 0.0,
    currentYaw: 0.0,
    currentPitch: 0.0,
    maxYawOverride: null,
    maxPitchUpOverride: null,
    maxPitchDownOverride: null,
    targetWorldPoint: new THREE.Vector3(),
    hasTargetPoint: false
  };
}

export function updateDragonAimAndHead({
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
}) {
  const targetAimBlend = aimState.active ? 1.0 : 0.0;
  aimState.blend = THREE.MathUtils.lerp(aimState.blend, targetAimBlend, 1.0 - Math.exp(-safeDt * 11.0));

  const effMaxYaw = aimState.maxYawOverride !== null && aimState.maxYawOverride !== undefined
    ? aimState.maxYawOverride
    : AIM_LIMITS.maxYaw;
  const effMaxPitchUp = aimState.maxPitchUpOverride !== null && aimState.maxPitchUpOverride !== undefined
    ? aimState.maxPitchUpOverride
    : AIM_LIMITS.maxPitchUp;
  const effMaxPitchDown = aimState.maxPitchDownOverride !== null && aimState.maxPitchDownOverride !== undefined
    ? aimState.maxPitchDownOverride
    : AIM_LIMITS.maxPitchDown;

  const clampedAimYaw = THREE.MathUtils.clamp(aimState.targetYaw, -effMaxYaw, effMaxYaw);
  const clampedAimPitch = THREE.MathUtils.clamp(
    aimState.targetPitch,
    effMaxPitchDown,
    effMaxPitchUp
  );
  const goalYaw = aimState.active ? clampedAimYaw : 0.0;
  const goalPitch = aimState.active ? clampedAimPitch : 0.0;
  const neckFollowRate = 1.0 - Math.exp(-safeDt * (aimState.active ? 14.0 : 8.5));
  aimState.currentYaw = THREE.MathUtils.lerp(aimState.currentYaw, goalYaw, neckFollowRate);
  aimState.currentPitch = THREE.MathUtils.lerp(aimState.currentPitch, goalPitch, neckFollowRate);

  const idleNeckYaw = isGrounded ? Math.sin(elapsed * 1.3) * 0.06 : (isHovering ? flight.yawRate * 0.08 : 0);
  let spitPulse = 0;
  if (visualState.spitAnimTimer > 0) {
    visualState.spitAnimTimer = Math.max(0, visualState.spitAnimTimer - safeDt);
    spitPulse = Math.sin((visualState.spitAnimTimer / 0.36) * Math.PI);
  }

  // Buz 1 (Adula Buzul Kılıcı): Kılıç oluşma -> gerilme -> savurma fazıyla %100 senkron boyun + kafa hareketi
  const frostSwingYaw = visualState.frostHeadYaw || 0.0;
  const frostSwingPitch = visualState.frostHeadPitch || 0.0;
  const frostSwingRoll = visualState.frostHeadRoll || 0.0;
  const tuck = THREE.MathUtils.clamp(visualState.neckTuckAmount, 0, 1);
  const ab = aimState.blend;

  const baseNeckPitch = [
    THREE.MathUtils.lerp(-0.12, 0.28, flight.hoverBlend) + spitPulse * 0.14 - tuck * 0.24,
    THREE.MathUtils.lerp(0.1, 0.34, flight.hoverBlend) - spitPulse * 0.18 + tuck * 0.28,
    THREE.MathUtils.lerp(0.05, 0.22, flight.hoverBlend) - spitPulse * 0.1 + tuck * 0.14
  ];

  // Gövde okçu duruşunda -1.50 rad yana döndüğünde, boyun + kafa ters yöne (+1.42 rad) dönerek omzunun üzerinden hedefe bakar
  const bowNeckCompYaw = bowStance * 1.42;
  const headAimYawEff = aimState.currentYaw * (1.0 - bowStance);
  rig.neckSegments[0].position.z = 2.25 + spitPulse * 0.65 - tuck * 0.42 + bounce * 0.55;
  for (let i = 0; i < 3; i++) {
    const w = NECK_AIM_WEIGHTS[i];
    const segPitch = baseNeckPitch[i] * (1.0 - ab * 0.85) + (-aimState.currentPitch * w) + frostSwingPitch * w;
    const segYaw =
      idleNeckYaw * (1.0 - ab) +
      headAimYawEff * w +
      frostSwingYaw * (0.24 + i * 0.10) +
      bowNeckCompYaw * (0.22 + i * 0.08);
    rig.neckSegments[i].rotation.x = segPitch;
    rig.neckSegments[i].rotation.y = THREE.MathUtils.lerp(
      rig.neckSegments[i].rotation.y,
      segYaw,
      1.0 - Math.exp(-safeDt * 20.0)
    );
  }

  rig.headGroup.rotation.y = headAimYawEff * HEAD_AIM_WEIGHT + frostSwingYaw * 0.46 + bowNeckCompYaw * 0.42;
  rig.headGroup.rotation.x = -aimState.currentPitch * HEAD_AIM_WEIGHT + frostSwingPitch * 0.45;
  rig.headGroup.rotation.z = -aimState.currentYaw * 0.12 * ab + frostSwingRoll;

  const targetJaw = Math.max(
    visualState.jawOpenTarget,
    spitPulse > 0.05 ? 0.62 * spitPulse : 0.08 + Math.sin(elapsed * 2.5) * 0.04
  );
  rig.jawPivot.rotation.x = THREE.MathUtils.lerp(rig.jawPivot.rotation.x, targetJaw, safeDt * 12.0);
}
