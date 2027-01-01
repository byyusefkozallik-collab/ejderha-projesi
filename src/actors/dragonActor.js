import * as THREE from 'three';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { createCombatEntity } from '../core/combatStatus.js';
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
import { createEmptyInputSource } from './inputSources.js';
import { attachElementalMorphKits } from '../dragons/elementalMorphs.js';

// ============================================================================
// EVRENSEL EJDERHA AKTÖRÜ (DragonActor)
// Yerel oyuncu, uzak oyuncular ve gelecekteki AI botlar/boss'lar aynı aktör
// sözleşmesini paylaşır: konum + uçuş + nişan + savaş varlığı + girdi kaynağı
// + eklenti animasyon katmanları + targeting.registerTargetProvider uyumu.
// ============================================================================

/**
 * Mevcut yerel oyuncu sistemini sıfır ek yükle evrensel DragonActor arayüzüne sarar.
 */
export function wrapLocalPlayerAsActor({
  id = 'player',
  dragonSys,
  combat,
  inputSource = createEmptyInputSource()
}) {
  let currentInput = inputSource;

  return {
    id,
    kind: 'player',
    root: dragonSys.dragonRoot,
    position: dragonSys.dragonRoot.position,
    flight: dragonSys.flight,
    aimState: dragonSys.aimState,
    visualState: dragonSys.visualState,
    entity: combat.playerEntity,
    radius: combat.playerEntity ? combat.playerEntity.radius : 3.0,
    getDragonId: () => combat.getActiveDragonId(),
    getInputSource: () => currentInput,
    setInputSource(nextSource) {
      currentInput = nextSource || createEmptyInputSource();
      if (dragonSys.setInputSource) dragonSys.setInputSource(currentInput);
    },
    registerAnimLayer: dragonSys.registerAnimLayer,
    unregisterAnimLayer: dragonSys.unregisterAnimLayer,
    getAnimLayerNames: dragonSys.getAnimLayerNames,
    applyExternalImpulse: dragonSys.applyExternalImpulse,
    toTargetRecord() {
      return {
        id,
        pos: dragonSys.dragonRoot.position,
        radius: combat.playerEntity ? combat.playerEntity.radius : 3.0,
        entity: combat.playerEntity,
        externalVelocity: dragonSys.flight.externalVelocity,
        isRemotePlayer: false
      };
    }
  };
}

/**
 * Bağımsız (DOM/HUD'suz) DragonActor fabrikası:
 * Gelecekteki AI botlar, 50'li sandbox sürüleri, boss karşılaşmaları veya
 * headless Vitest uçuş/savaş simülasyonları için tek çağrıda tam aktör oluşturur.
 */
export function createAutonomousDragonActor({
  id,
  name = 'Ejderha Aktörü',
  kind = 'bot',
  dragonId = 'fire',
  theme = null,
  scene = null,
  mapManager,
  decals = null,
  inputSource = createEmptyInputSource(),
  maxHp = null,
  radius = 3.4,
  spawn = null,
  headless = false,
  withTrails = false
}) {
  const sp = spawn || (mapManager ? mapManager.getSpawnPoint() : { x: 0, y: 60, z: 0, yaw: Math.PI });
  const root = new THREE.Group();
  root.position.set(sp.x, sp.y, sp.z);

  const flight = createFlightState(sp);
  const aimState = createAimState();
  const visualState = createVisualState();

  const dCfg = COMBAT_CONFIG.dragons[dragonId];
  const passiveCfg = dCfg && dCfg.passive ? dCfg.passive : null;
  const resolvedMaxHp = maxHp || (passiveCfg ? passiveCfg.maxHp : COMBAT_CONFIG.hp.dummyMaxHp);

  const entity = createCombatEntity({
    id,
    name,
    maxHp: resolvedMaxHp,
    radius,
    pos: root.position,
    isPlayer: false
  });
  if (passiveCfg) {
    entity.setPassiveProfile(passiveCfg);
    flight.passiveSpeedMult = passiveCfg.speedMult || 1.0;
    flight.passiveTurnMult = passiveCfg.turnMult || 1.0;
  }

  let activeDragonId = dragonId;
  let activeTheme = theme;
  let currentInput = inputSource || createEmptyInputSource();

  let mats = null;
  let wingUniforms = null;
  let rig = null;
  let morphKits = null;
  let windStreakRig = null;
  let leftTrail = null;
  let rightTrail = null;
  let animator = null;

  if (!headless && scene) {
    const matBundle = createDragonMaterials({ isRemote: true });
    mats = matBundle.mats;
    wingUniforms = matBundle.wingUniforms;
    rig = buildDragonRig(mats);
    morphKits = attachElementalMorphKits(rig);
    root.add(rig.model);
    scene.add(root);

    if (theme) {
      applyRigTheme({ rig, mats, wingUniforms, morphKits, dragonId, theme });
    }

    windStreakRig = createWindStreakRig(root);
    if (withTrails) {
      leftTrail = createWingTrail(scene);
      rightTrail = createWingTrail(scene);
    }

    animator = createDragonAnimator({
      dragonRoot: root,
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
  }

  const flightCtrl = createFlightController({
    dragonRoot: root,
    flight,
    visualState,
    mapManager,
    decals,
    onResetTrails: () => {
      if (leftTrail) leftTrail.initialized = false;
      if (rightTrail) rightTrail.initialized = false;
    },
    getActiveTheme: () => activeTheme
  });

  const targetRecord = {
    id,
    label: name,
    pos: root.position,
    radius,
    entity,
    externalVelocity: flight.externalVelocity,
    flashTimer: 0.0,
    isRemotePlayer: false,
    actorKind: kind
  };

  function update(dt, elapsed) {
    const safeDt = Math.min(dt, 0.05);
    entity.currentSpeed = flight.isGrounded
      ? (flight.isSliding ? flight.slideSpeed : Math.abs(flight.speed))
      : flight.speed;
    entity.update(safeDt);

    if (!entity.alive) {
      root.visible = false;
      return;
    }
    root.visible = true;

    flight.statusMoveMult = entity.getMoveSpeedMultiplier();
    flight.statusTurnMult = entity.getTurnSpeedMultiplier();
    flight.controlLocked = entity.isControlLocked();

    const sampledInput = currentInput ? currentInput.sample(safeDt, elapsed) : null;
    const flightFrame = flightCtrl.updateFlight(safeDt, elapsed, sampledInput);

    if (animator) {
      animator.update(safeDt, elapsed, sampledInput, flightFrame);
    } else {
      root.rotation.order = 'YXZ';
      root.rotation.y = flight.yaw;
      root.rotation.x = -flight.pitch;
      root.rotation.z = flight.roll;
    }
  }

  function applyTheme(nextDragonId, nextTheme) {
    activeDragonId = nextDragonId;
    activeTheme = nextTheme;
    resetVisualStateObj(visualState, flight);
    if (rig && mats && nextTheme) {
      applyRigTheme({ rig, mats, wingUniforms, morphKits, dragonId: nextDragonId, theme: nextTheme });
    }
  }

  function dispose() {
    if (scene) {
      scene.remove(root);
      if (leftTrail) {
        scene.remove(leftTrail.mesh);
        leftTrail.geo.dispose();
        leftTrail.mesh.material.dispose();
      }
      if (rightTrail) {
        scene.remove(rightTrail.mesh);
        rightTrail.geo.dispose();
        rightTrail.mesh.material.dispose();
      }
    }
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    if (mats) {
      Object.values(mats).forEach((m) => m.dispose());
    }
  }

  return {
    id,
    name,
    kind,
    root,
    rig,
    position: root.position,
    flight,
    aimState,
    visualState,
    entity,
    radius,
    getDragonId: () => activeDragonId,
    getInputSource: () => currentInput,
    setInputSource(nextSource) {
      currentInput = nextSource || createEmptyInputSource();
    },
    applyTheme,
    applyExternalImpulse: flightCtrl.applyExternalImpulse,
    triggerWindFlare: flightCtrl.triggerWindFlare,
    triggerWindTornadoSpin: flightCtrl.triggerWindTornadoSpin,
    triggerInstantTakeoff: flightCtrl.triggerInstantTakeoff,
    tryCloseRangeLanding: flightCtrl.tryCloseRangeLanding,
    resetPositionToMapSpawn: flightCtrl.resetPositionToMapSpawn,
    registerAnimLayer: animator ? animator.registerAnimLayer : () => () => {},
    unregisterAnimLayer: animator ? animator.unregisterAnimLayer : () => {},
    getAnimLayerNames: animator ? animator.getAnimLayerNames : () => [],
    toTargetRecord: () => targetRecord,
    update,
    dispose
  };
}
