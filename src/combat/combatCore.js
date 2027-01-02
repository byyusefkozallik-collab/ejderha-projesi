import * as THREE from 'three';
import { initAudio, silenceAllAudio } from '../core/audio.js';
import { emitEvent, emitWorldImpact, WORLD_EVENTS } from '../core/events.js';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { createCombatEntity, STATUS_REGISTRY, registerStatusEffect } from '../core/combatStatus.js';
import { createDragonScaleTextures } from '../actors/dragonRig.js';
import { createCombatFxPools } from './fxPools.js';
import { createCombatHud } from './combatHud.js';
import { createTargetingSystem } from './targeting.js';
import { createTestDummiesSystem } from './testDummies.js';
import { createRemoteSyncSystem } from '../net/remoteSync.js';

// ============================================================================
// İNCE SAVAŞ ORKESTRATÖRÜ (CombatCore)
// Alt modüller: fxPools (0-GC efektler) · combatHud (DOM) · targeting (hedefleme)
// · testDummies (F4/F5 kuklalar) · remoteSync (WebRTC PvP & uzak avatarlar).
// ============================================================================

export function createCombatCore(scene, mapManager, envSys, dragonSys, dragonRegistry) {
  const { dragonRoot, mouthAnchor, mouthChargeCore, mouthLight, aimState } = dragonSys;

  const playerEntity = createCombatEntity({
    id: 'player',
    name: 'Ejderha',
    maxHp: COMBAT_CONFIG.hp.playerMaxHp,
    radius: 3.0,
    pos: dragonRoot.position,
    isPlayer: true
  });

  let activeAbility = 1;
  let activeDragonDef = null;
  let activeController = null;
  const controllerCache = new Map();

  // Alt modülleri başlat
  const fxPools = createCombatFxPools(scene);
  const combatHud = createCombatHud();
  const targeting = createTargetingSystem({ controllerCache });
  const testDummies = createTestDummiesSystem({
    scene,
    mapManager,
    combatHud,
    fxPools,
    dealEntityDamage: targeting.dealEntityDamage
  });

  function cancelActiveAttacksOnPause() {
    if (activeController && activeController.onPause) {
      activeController.onPause();
    }
    combatHud.clearChargeBarVisuals();
  }

  const remoteSync = createRemoteSyncSystem({
    scene,
    mapManager,
    dragonSys,
    dragonRegistry,
    playerEntity,
    combatHud,
    fxPools,
    getActiveDragonDef: () => activeDragonDef,
    cancelActiveAttacksOnPause,
    getLocalWaterShield: () =>
      activeController && typeof activeController.getShieldInfo === 'function'
        ? activeController.getShieldInfo()
        : null,
    onWaterShieldAbsorb: (pos) => {
      if (activeController && typeof activeController.onShieldAbsorb === 'function') {
        activeController.onShieldAbsorb(pos);
      }
    }
  });

  // Hedef sağlayıcılarını kaydet (ileride AI bot yöneticisi de aynı şekilde 1 satırla bağlanır!)
  targeting.registerTargetProvider(() => remoteSync.getRemoteTargetsIterable());
  targeting.registerTargetProvider(() => testDummies.getActiveTargets());

  function getMouthWorldPosition(outVec) {
    dragonRoot.updateMatrixWorld(true);
    return mouthAnchor.getWorldPosition(outVec);
  }

  const tmpAimMouth = new THREE.Vector3();
  const tmpAimBodyFwd = new THREE.Vector3();
  const tmpAimClampedEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  function getDragonAimDirection(outVec) {
    dragonRoot.updateMatrixWorld(true);
    tmpAimBodyFwd.set(0, 0, 1).applyQuaternion(dragonRoot.quaternion).normalize();

    if (aimState && aimState.active) {
      const clampedYaw = aimState.targetYaw || 0.0;
      const clampedPitch = aimState.targetPitch || 0.0;
      tmpAimClampedEuler.set(-clampedPitch, clampedYaw, 0, 'YXZ');
      const clampedDir = outVec.set(0, 0, 1).applyEuler(tmpAimClampedEuler).applyQuaternion(dragonRoot.quaternion).normalize();

      if (aimState.hasTargetPoint) {
        mouthAnchor.getWorldPosition(tmpAimMouth);
        const toTargetX = aimState.targetWorldPoint.x - tmpAimMouth.x;
        const toTargetY = aimState.targetWorldPoint.y - tmpAimMouth.y;
        const toTargetZ = aimState.targetWorldPoint.z - tmpAimMouth.z;
        const lenSq = toTargetX * toTargetX + toTargetY * toTargetY + toTargetZ * toTargetZ;
        if (lenSq > 9.0) {
          const invLen = 1.0 / Math.sqrt(lenSq);
          const tx = toTargetX * invLen;
          const ty = toTargetY * invLen;
          const tz = toTargetZ * invLen;
          const dotClamped = tx * clampedDir.x + ty * clampedDir.y + tz * clampedDir.z;
          if (dotClamped > 0.92) {
            return outVec.set(tx, ty, tz);
          }
        }
      }

      return clampedDir;
    }

    return outVec.copy(tmpAimBodyFwd);
  }

  const sharedContext = {
    scene,
    mapManager,
    envSys,
    dragonSys,
    emitWorldImpact,
    spawnSurfaceParticles: fxPools.spawnSurfaceParticles,
    spawnWaterSteam: fxPools.spawnWaterSteam,
    spawnInwardSpark: fxPools.spawnInwardSpark,
    getMouthWorldPosition,
    getDragonAimDirection,
    checkWindTestTargetHit: targeting.checkWindTestTargetHit,
    queryEntityHitSphere: targeting.queryEntityHitSphere,
    queryEntityHitRay: targeting.queryEntityHitRay,
    queryEntitiesInRadius: targeting.queryEntitiesInRadius,
    dealEntityDamage: targeting.dealEntityDamage,
    playerEntity,
    registerStatusEffect,
    STATUS_REGISTRY,
    applyWindRadialForce: targeting.applyWindRadialForce,
    applyWindCylinderForce: targeting.applyWindCylinderForce,
    emitRemoteVfx: remoteSync.emitRemoteVfx,
    getActiveAbility: () => activeAbility
  };

  function getOrCreateController(dragonDef) {
    if (controllerCache.has(dragonDef.id)) {
      return controllerCache.get(dragonDef.id);
    }
    const ctrl = dragonDef.createController(sharedContext);
    controllerCache.set(dragonDef.id, ctrl);
    return ctrl;
  }

  function selectDragon(dragonId) {
    const nextDef = dragonRegistry.getById(dragonId);
    if (!nextDef) return;

    if (activeController && activeController.onDeselect) {
      activeController.onDeselect();
    }

    silenceAllAudio();
    dragonSys.applyTheme(nextDef.id, nextDef.theme);

    activeDragonDef = nextDef;
    activeController = getOrCreateController(nextDef);
    if (activeController && activeController.onSelect) {
      activeController.onSelect();
    }

    if ((activeAbility === 3 && !nextDef.theme.slot3) || (activeAbility === 4 && !nextDef.theme.slot4)) {
      activeAbility = 1;
    }

    const dCfg = COMBAT_CONFIG.dragons[nextDef.id];
    const passiveCfg = dCfg && dCfg.passive ? dCfg.passive : null;
    combatHud.applyDragonTheme(nextDef, passiveCfg);
    combatHud.setActiveAbilityHighlight(activeAbility);

    mouthChargeCore.visible = false;
    mouthLight.intensity = 0;
    combatHud.updateFromAbilityState(null, activeDragonDef);

    if (passiveCfg) {
      playerEntity.setPassiveProfile(passiveCfg);
      playerEntity.setWindShield(false);
      playerEntity.setWaterShield(false);
      dragonSys.flight.passiveSpeedMult = passiveCfg.speedMult || 1.0;
      dragonSys.flight.passiveTurnMult = passiveCfg.turnMult || 1.0;
    }

    emitEvent(WORLD_EVENTS.DRAGON_CHANGED, { id: nextDef.id, name: nextDef.name });
  }

  function selectAbility(slotNum) {
    if (playerEntity.isControlLocked()) return;
    if (!combatHud.isSlotVisible(slotNum)) return;
    if (activeAbility === slotNum) return;
    if (activeController && activeController.canSwitchAbility && !activeController.canSwitchAbility(slotNum)) {
      return;
    }

    const prevSlot = activeAbility;
    activeAbility = slotNum;
    combatHud.setActiveAbilityHighlight(slotNum);

    if (activeController && activeController.onAbilityChange) {
      activeController.onAbilityChange(slotNum, prevSlot);
    }
  }

  function handleFirePress() {
    if (playerEntity.isControlLocked() || remoteSync.isLocalRespawning()) return;
    initAudio();
    if (activeController && activeController.onFirePress) {
      activeController.onFirePress(activeAbility);
    }
  }

  function handleFireRelease() {
    if (activeController && activeController.onFireRelease) {
      activeController.onFireRelease(activeAbility);
    }
  }

  function shouldSuppressRightClickZoom() {
    if (activeController && typeof activeController.shouldSuppressRightClickZoom === 'function') {
      return Boolean(activeController.shouldSuppressRightClickZoom(activeAbility));
    }
    return false;
  }

  function handleRightClickPress() {
    if (playerEntity.isControlLocked() || remoteSync.isLocalRespawning()) return;
    initAudio();
    if (activeController && activeController.onRightClickPress) {
      activeController.onRightClickPress(activeAbility);
    }
  }

  function handleRightClickRelease() {
    if (activeController && activeController.onRightClickRelease) {
      activeController.onRightClickRelease(activeAbility);
    }
  }

  function triggerSelfShockTest() {
    playerEntity.triggerShock(COMBAT_CONFIG.dragons.lightning.shockDuration, 0);
    fxPools.spawnSurfaceParticles(dragonRoot.position, 14, 0xfacc15, 1.35, 6.0);
  }

  const tmpMouthPos = new THREE.Vector3();
  let wasPlayerControlLocked = false;
  let playerShockSparkTimer = 0.0;

  function updateCombat(dt, elapsed, keys, camera) {
    const safeDt = Math.min(dt, 0.05);

    getMouthWorldPosition(tmpMouthPos);
    playerEntity.currentSpeed = dragonSys.flight.isGrounded
      ? (dragonSys.flight.isSliding ? dragonSys.flight.slideSpeed : Math.abs(dragonSys.flight.speed))
      : dragonSys.flight.speed;
    playerEntity.update(safeDt);
    dragonSys.flight.statusMoveMult = playerEntity.getMoveSpeedMultiplier();
    dragonSys.flight.statusTurnMult = playerEntity.getTurnSpeedMultiplier();

    const playerLocked = playerEntity.isControlLocked();
    const playerWaterTrapped = playerEntity.isWaterTrapped();
    dragonSys.flight.controlLocked = playerLocked;
    dragonSys.flight.waterTrapActive = playerWaterTrapped;
    dragonSys.flight.waterTrapSpeedScale = playerEntity.getWaterTrapSpeedScale();
    if (playerLocked && !wasPlayerControlLocked) {
      cancelActiveAttacksOnPause();
    }
    wasPlayerControlLocked = playerLocked;

    combatHud.updatePlayerHpHud(playerEntity);
    testDummies.update(safeDt, elapsed, camera);
    remoteSync.update(safeDt, elapsed, camera);
    combatHud.updateDamagePopups(safeDt, camera);

    let hudState = null;
    if (activeController && activeController.update) {
      hudState = activeController.update(safeDt, elapsed, keys, activeAbility);
    }

    if (playerWaterTrapped) {
      dragonSys.visualState.bodyGlowColor = 0x38e8ff;
      dragonSys.visualState.bodyGlowIntensity = 0.78 + Math.sin(elapsed * 14.0) * 0.2;
      playerShockSparkTimer += safeDt;
      if (playerShockSparkTimer >= 0.11) {
        playerShockSparkTimer = 0.0;
        fxPools.spawnSurfaceParticles(dragonRoot.position, 2, 0x67f3ff, 0.85, 3.5);
      }
    } else if (playerLocked) {
      dragonSys.visualState.bodyGlowColor = 0xfacc15;
      dragonSys.visualState.bodyGlowIntensity = 0.85 + Math.sin(elapsed * 32.0) * 0.35;
      playerShockSparkTimer += safeDt;
      if (playerShockSparkTimer >= 0.09) {
        playerShockSparkTimer = 0.0;
        fxPools.spawnSurfaceParticles(dragonRoot.position, 2, 0xfacc15, 0.75, 4.0);
      }
    } else if (
      dragonSys.visualState.bodyGlowColor === 0xfacc15 ||
      dragonSys.visualState.bodyGlowColor === 0x38e8ff
    ) {
      dragonSys.visualState.bodyGlowColor = null;
      dragonSys.visualState.bodyGlowIntensity = 0.0;
    }

    combatHud.updateFromAbilityState(hudState, activeDragonDef);
    fxPools.setPlayerWaterTrapVisual(playerWaterTrapped, dragonRoot.position, elapsed);
    fxPools.update(safeDt, tmpMouthPos);
  }

  // Arka planda kademeli ejderha doku & kontrolcü ön-ısıtma (ejderha değiştirirken 0 ms geçiş!)
  function scheduleDragonPrewarm() {
    const allDefs = dragonRegistry.getAll();
    let idx = 0;
    function warmNext() {
      if (idx >= allDefs.length) return;
      const def = allDefs[idx++];
      if (def && def.theme && def.theme.scalePalette) {
        createDragonScaleTextures(def.id, def.theme.scalePalette);
      }
      if (def && !controllerCache.has(def.id)) {
        getOrCreateController(def);
      }
      setTimeout(warmNext, 240);
    }
    setTimeout(warmNext, 1200);
  }
  scheduleDragonPrewarm();

  return {
    slot1El: combatHud.slot1El,
    slot2El: combatHud.slot2El,
    slot3El: combatHud.slot3El,
    slot4El: combatHud.slot4El,
    getActiveAbility: () => activeAbility,
    getActiveDragonId: () => (activeDragonDef ? activeDragonDef.id : null),
    selectDragon,
    selectAbility,
    syncForActiveMap: testDummies.syncForActiveMap,
    toggleTestTargets: testDummies.toggle,
    summonTestTargetsInFront: () => testDummies.summonInFront(dragonRoot.position, dragonSys.flight.yaw),
    triggerSelfShockTest,
    registerTargetProvider: targeting.registerTargetProvider,
    playerEntity,
    handleFirePress,
    handleFireRelease,
    shouldSuppressRightClickZoom,
    handleRightClickPress,
    handleRightClickRelease,
    cancelActiveAttacksOnPause,
    updateCombat,
    setMultiplayerHooks: remoteSync.setMultiplayerHooks,
    registerRemotePlayer: remoteSync.registerRemotePlayer,
    removeRemotePlayer: remoteSync.removeRemotePlayer,
    updateRemotePlayerProfile: remoteSync.updateRemotePlayerProfile,
    updateRemotePlayerSnapshot: remoteSync.updateRemotePlayerSnapshot,
    clearRemotePlayers: remoteSync.clearRemotePlayers,
    applyIncomingRemoteHit: remoteSync.applyIncomingRemoteHit,
    spawnRemoteVfx: remoteSync.spawnRemoteVfx,
    buildLocalNetworkSnapshot: remoteSync.buildLocalNetworkSnapshot,
    isLocalRespawning: remoteSync.isLocalRespawning
  };
}
