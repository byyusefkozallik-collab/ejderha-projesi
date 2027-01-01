import * as THREE from 'three';
import { createDragonMaterials, buildDragonRig, applyRigTheme } from './dragonRig.js';
import { createAimState } from './dragonAim.js';
import { createFlightState, createFlightController } from './dragonFlight.js';
import {
  createVisualState,
  resetVisualState as resetVisualStateObj,
  createWindStreakRig,
  createWingTrail,
  createDragonAnimator
} from './dragonAnim.js';
import { createDragonShowcaseRenderer } from './dragonShowcase.js';
import { attachElementalMorphKits } from '../dragons/elementalMorphs.js';

// ============================================================================
// İNCE EJDERHA SİSTEMİ ORKESTRATÖRÜ (DragonSystem)
// Alt modüller: dragonRig (iskelet/tema) · dragonFlight (fizik) · dragonAim
// (kafa/boyun nişanı) · dragonAnim (prosedürel animasyon) · dragonShowcase.
// ============================================================================

export function createDragonSystem(scene, mapManager, decals) {
  const { mats, wingUniforms } = createDragonMaterials({ isRemote: false });

  const dragonRoot = new THREE.Group();
  const spawn = mapManager.getSpawnPoint();
  dragonRoot.position.set(spawn.x, spawn.y, spawn.z);
  scene.add(dragonRoot);

  const rig = buildDragonRig(mats);
  const morphKits = attachElementalMorphKits(rig);
  dragonRoot.add(rig.model);

  const extraGroup = new THREE.Group();
  rig.model.add(extraGroup);

  const mouthAnchor = new THREE.Object3D();
  mouthAnchor.position.set(0, -0.05, 1.98);
  rig.headGroup.add(mouthAnchor);

  const mouthChargeCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
  const mouthChargeAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff5a00,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mouthChargeCore = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), mouthChargeCoreMat);
  const mouthChargeAura = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 12), mouthChargeAuraMat);
  mouthChargeCore.add(mouthChargeAura);
  mouthChargeCore.visible = false;
  mouthAnchor.add(mouthChargeCore);

  const mouthLight = new THREE.PointLight(0xff7216, 0, 48, 1.6);
  mouthAnchor.add(mouthLight);

  const windStreakRig = createWindStreakRig(dragonRoot);
  const leftTrail = createWingTrail(scene);
  const rightTrail = createWingTrail(scene);

  const flight = createFlightState(spawn);
  const aimState = createAimState();
  const visualState = createVisualState();

  let activeTheme = null;
  let activeDragonId = 'fire';
  let activeInputSource = null;

  function resetVisualState() {
    resetVisualStateObj(visualState, flight);
  }

  function applyTheme(dragonId, theme) {
    if (!theme) return;
    activeDragonId = dragonId;
    activeTheme = theme;
    resetVisualState();

    applyRigTheme({ rig, mats, wingUniforms, morphKits, dragonId, theme });

    leftTrail.uniforms.uColor.value.setHex(theme.trailColor);
    rightTrail.uniforms.uColor.value.setHex(theme.trailColor);
    mouthChargeCoreMat.color.setHex(theme.mouthCoreColor);
    mouthChargeAuraMat.color.setHex(theme.mouthAuraColor);
    mouthLight.color.setHex(theme.mouthLightColor);
  }

  const flightCtrl = createFlightController({
    dragonRoot,
    flight,
    visualState,
    mapManager,
    decals,
    onResetTrails: () => {
      leftTrail.initialized = false;
      rightTrail.initialized = false;
    },
    getActiveTheme: () => activeTheme
  });

  const animator = createDragonAnimator({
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
    getActiveDragonId: () => activeDragonId,
    getActiveTheme: () => activeTheme
  });

  const renderStaticDragonShowcase = createDragonShowcaseRenderer();

  function updateDragon(dt, elapsed, rawInput) {
    const safeDt = Math.min(dt, 0.05);
    const inputArg = rawInput !== undefined ? rawInput : (activeInputSource ? activeInputSource.sample(safeDt, elapsed) : null);
    const flightFrame = flightCtrl.updateFlight(safeDt, elapsed, inputArg);
    animator.update(safeDt, elapsed, inputArg, flightFrame);
  }

  return {
    dragonRoot,
    rig,
    extraGroup,
    mouthAnchor,
    mouthChargeCore,
    mouthLight,
    flight,
    aimState,
    visualState,
    getActiveDragonId: () => activeDragonId,
    getActiveTheme: () => activeTheme,
    getInputSource: () => activeInputSource,
    setInputSource(src) {
      activeInputSource = src || null;
    },
    registerAnimLayer: animator.registerAnimLayer,
    unregisterAnimLayer: animator.unregisterAnimLayer,
    getAnimLayerNames: animator.getAnimLayerNames,
    getBowHandWorldPositions(frontOut, drawOut) {
      dragonRoot.updateMatrixWorld(true);
      // Simetrik yan okçu duruşunda frontRightLeg (+X) tam hedef (+Z) ön el, frontLeftLeg (-X) gerideki çeken el
      const frontHand = rig.frontRightLeg && rig.frontRightLeg.userData.handAnchor;
      const drawHand = rig.frontLeftLeg && rig.frontLeftLeg.userData.handAnchor;
      if (frontHand && frontOut) frontHand.getWorldPosition(frontOut);
      if (drawHand && drawOut) drawHand.getWorldPosition(drawOut);
    },
    applyTheme,
    applyExternalImpulse: flightCtrl.applyExternalImpulse,
    triggerWindFlare: flightCtrl.triggerWindFlare,
    triggerWindTornadoSpin: flightCtrl.triggerWindTornadoSpin,
    resetVisualState,
    resetPositionToMapSpawn: flightCtrl.resetPositionToMapSpawn,
    renderStaticDragonShowcase,
    triggerInstantTakeoff: flightCtrl.triggerInstantTakeoff,
    tryCloseRangeLanding: flightCtrl.tryCloseRangeLanding,
    updateDragon
  };
}
