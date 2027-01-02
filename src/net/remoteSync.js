import * as THREE from 'three';
import { onEvent, WORLD_EVENTS } from '../core/events.js';
import { createRemoteDragonAvatar } from '../actors/remoteAvatar.js';
import { createRemoteVfxSystem } from './remoteVfx.js';
import { MAX_TARGET_EXT_SPEED } from '../combat/targeting.js';

// ============================================================================
// ÇOK OYUNCULU UZAK EJDERHA & PvP SENKRON KÖPRÜSÜ (RemoteSync)
// Uzak oyuncuların 3D interpolasyonu, PvP vuruş aktarımı (NaN korumalı Vector3
// itme, hitShake darbe titremesi, 4sn ölüm/doğuş döngüsü) ve ağ snapshot'ı.
// ============================================================================

function shortestAngleLerp(cur, target, alpha) {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * alpha;
}

export function createRemoteSyncSystem({
  scene,
  mapManager,
  dragonSys,
  dragonRegistry,
  playerEntity,
  combatHud,
  fxPools,
  getActiveDragonDef,
  cancelActiveAttacksOnPause,
  getLocalWaterShield = null,
  onWaterShieldAbsorb = null
}) {
  const { dragonRoot, mouthChargeCore, aimState } = dragonSys;
  const remoteTargets = new Map();
  const remoteVfx = createRemoteVfxSystem(scene);

  const mpHooks = {
    onSendHit: null,
    onEmitVfx: null,
    onLocalDeath: null,
    onRespawnState: null
  };

  let localRespawnTimer = 0.0;
  let lastAttackerName = 'Rakip';
  let lastAttackerElem = 'neutral';

  function emitRemoteVfx(payload) {
    if (!mpHooks.onEmitVfx || !payload) return;
    mpHooks.onEmitVfx(payload);
  }

  function createRemotePlayerProxyEntity(remoteObj) {
    const pushHit = (hitBody) => {
      if (mpHooks.onSendHit) {
        mpHooks.onSendHit({ targetId: remoteObj.id, ...hitBody });
      }
    };
    const proxyStatuses = {
      isBurning: false,
      conductiveTimer: 0,
      venomCoatedTimer: 0,
      venomCoatingTimer: 0,
      poisonStacks: 0,
      acidTimer: 0,
      shockTimer: 0
    };
    return {
      id: remoteObj.id,
      get name() {
        return remoteObj.label;
      },
      isPlayer: true,
      isRemotePlayer: true,
      radius: remoteObj.radius,
      pos: remoteObj.pos,
      statuses: proxyStatuses,
      get hp() {
        return remoteObj.hp;
      },
      get maxHp() {
        return remoteObj.maxHp;
      },
      get alive() {
        return remoteObj.alive;
      },
      applyDamage(payload) {
        if (!remoteObj.alive) return { finalDamage: 0, mult: 1.0, killed: false, absorbed: false };
        if (remoteObj.animState.wsh && !(payload && payload.isDot)) {
          combatHud.spawnDamagePopup(remoteObj.pos, 1, 1.0, 'water', 'EMİLDİ!', false);
          return { finalDamage: 0, mult: 0.0, killed: false, absorbed: true };
        }
        const baseAmt = payload && Number.isFinite(payload.amount) ? payload.amount : 0;
        const extraMult = payload && Number.isFinite(payload.extraMult) ? Math.max(0.05, payload.extraMult) : 1.0;
        const raw = Math.max(0, Math.round(baseAmt * extraMult));
        if (raw <= 0) return { finalDamage: 0, mult: 1.0, killed: false, absorbed: false };
        const elem = (payload && payload.element) || 'neutral';
        const tag = (payload && payload.tag) || '';
        remoteObj.avatar.triggerHitFlash();
        combatHud.spawnDamagePopup(remoteObj.pos, raw, extraMult, elem, tag, Boolean(payload && payload.isDot));
        pushHit({ amount: raw, element: elem, tag, isDot: Boolean(payload && payload.isDot) });
        return { finalDamage: raw, mult: extraMult, killed: false, absorbed: false };
      },
      addBurnMeter(payload) {
        const amt = typeof payload === 'number' ? payload : (payload && payload.amount) || 0;
        if (amt > 0) pushHit({ fx: { burn: amt } });
      },
      applyChill(payload) {
        const amt = typeof payload === 'number' ? payload : (payload && payload.amount) || 0;
        if (amt > 0) pushHit({ fx: { chill: amt } });
      },
      applyConductive(dur) {
        pushHit({ fx: { conductive: dur || 5.0 } });
      },
      addShockMeter(amount, opts) {
        if (amount > 0) pushHit({ fx: { shock: amount, shockRaw: Boolean(opts && opts.raw) } });
      },
      forceTriggerShock(tag) {
        pushHit({ fx: { forceShock: true, tag: tag || '3x ÇARPILMA!' } });
      },
      triggerShock(duration, burstDamage) {
        pushHit({ fx: { instantShock: true, duration: duration || 1.5, burstDamage: burstDamage || 0 } });
      },
      applyVenomCoating(dur) {
        pushHit({ fx: { venomCoating: dur || 5.0 } });
      },
      consumeVenomCoating() {
        proxyStatuses.venomCoatedTimer = 0;
        proxyStatuses.venomCoatingTimer = 0;
        pushHit({ fx: { consumeVenom: true } });
      },
      canDetonateVenom() {
        return proxyStatuses.venomCoatedTimer > 0 || proxyStatuses.venomCoatingTimer > 0;
      },
      markVenomDetonated() {
        proxyStatuses.venomCoatedTimer = 0;
        proxyStatuses.venomCoatingTimer = 0;
      },
      applyPoison(payload) {
        pushHit({ fx: { poison: payload || true } });
      },
      consumePoisonStacks() {
        const s = proxyStatuses.poisonStacks || 0;
        proxyStatuses.poisonStacks = 0;
        return s;
      },
      applyCorrosion(dur) {
        pushHit({ fx: { corrosion: dur || 4.0 } });
      },
      applyAcid(dur) {
        pushHit({ fx: { acid: dur || 4.0 } });
      },
      applyAcidSlow(dur) {
        pushHit({ fx: { acidSlow: dur || 3.0 } });
      },
      applyWet(dur) {
        pushHit({ fx: { wet: dur || 6.0 } });
      },
      applyWaterTrap(dur) {
        pushHit({ fx: { waterTrap: dur || 1.7 } });
      },
      isWaterShieldActive() {
        return Boolean(remoteObj.animState.wsh);
      },
      isWaterTrapped() {
        return Boolean(remoteObj.animState.wt);
      },
      applyStatus(id, payload) {
        pushHit({ fx: { statusId: id, statusPayload: payload || {} } });
      },
      isControlLocked() {
        return Boolean(remoteObj.animState.locked);
      },
      getActiveStatusBadges() {
        return remoteObj.syncedBadges || [];
      },
      getActiveMeters() {
        return remoteObj.syncedMeters || [];
      }
    };
  }

  function registerRemotePlayer(peer) {
    if (!peer || !peer.id) return null;
    if (remoteTargets.has(peer.id)) {
      updateRemotePlayerProfile(peer.id, peer.name, peer.dragonId);
      return remoteTargets.get(peer.id);
    }
    const avatar = createRemoteDragonAvatar(scene);
    const def = dragonRegistry.getById(peer.dragonId || 'fire') || dragonRegistry.getAll()[0];
    if (def) avatar.applyTheme(def.id, def.theme);

    const sp = mapManager.getSpawnPoint();
    avatar.root.position.set(sp.x + (Math.random() - 0.5) * 18, sp.y + 8, sp.z + (Math.random() - 0.5) * 18);

    const plate = combatHud.createTargetHpPlateEl(peer.name || 'Ejderha');
    if (plate) plate.root.classList.add('is-remote-player');

    const remoteObj = {
      id: peer.id,
      isRemotePlayer: true,
      label: peer.name || 'Ejderha',
      dragonId: def ? def.id : 'fire',
      avatar,
      mesh: avatar.root,
      pos: avatar.root.position,
      radius: 3.4,
      hp: 1000,
      maxHp: 1000,
      alive: true,
      hasSnapshot: false,
      targetPos: avatar.root.position.clone(),
      targetYaw: sp.yaw !== undefined ? sp.yaw : Math.PI,
      targetPitch: 0,
      targetRoll: 0,
      animState: { speed: 0, hoverBlend: 0, grounded: false, sliding: false, locked: false, modelX: 0, modelY: 0 },
      syncedBadges: [],
      syncedMeters: [],
      plate,
      externalVelocity: new THREE.Vector3(),
      entity: null
    };
    remoteObj.entity = createRemotePlayerProxyEntity(remoteObj);
    remoteTargets.set(peer.id, remoteObj);
    return remoteObj;
  }

  function updateRemotePlayerProfile(peerId, name, dragonId) {
    const r = remoteTargets.get(peerId);
    if (!r) return;
    if (name) {
      r.label = name;
      if (r.plate) {
        const titleSpan = r.plate.root.querySelector('.target-hp-title span:first-child');
        if (titleSpan) titleSpan.textContent = name;
      }
    }
    if (dragonId && dragonId !== r.dragonId) {
      const def = dragonRegistry.getById(dragonId);
      if (def) {
        r.dragonId = def.id;
        r.avatar.applyTheme(def.id, def.theme);
      }
    }
  }

  function updateRemotePlayerSnapshot(peerId, st) {
    let r = remoteTargets.get(peerId);
    if (!r) {
      r = registerRemotePlayer({ id: peerId, name: st.nm || 'Ejderha', dragonId: st.dId || 'fire' });
    }
    if (!r) return;
    if (st.dId && st.dId !== r.dragonId) {
      updateRemotePlayerProfile(peerId, st.nm, st.dId);
    }
    const sx = Number.isFinite(st.x) ? st.x : 0;
    const sy = Number.isFinite(st.y) ? st.y : 30;
    const sz = Number.isFinite(st.z) ? st.z : 0;
    r.targetPos.set(sx, sy, sz);
    if (!r.hasSnapshot) {
      r.pos.copy(r.targetPos);
      r.avatar.root.rotation.set(
        -(Number.isFinite(st.p) ? st.p : 0),
        Number.isFinite(st.yw) ? st.yw : 0,
        Number.isFinite(st.rl) ? st.rl : 0
      );
      r.hasSnapshot = true;
    }
    r.targetYaw = Number.isFinite(st.yw) ? st.yw : 0;
    r.targetPitch = Number.isFinite(st.p) ? st.p : 0;
    r.targetRoll = Number.isFinite(st.rl) ? st.rl : 0;
    r.animState.speed = st.spd || 0;
    r.animState.hoverBlend = st.hb || 0;
    r.animState.grounded = Boolean(st.grd);
    r.animState.sliding = Boolean(st.sl);
    r.animState.locked = Boolean(st.lck);
    r.animState.modelX = st.mX;
    r.animState.modelY = st.mY || 0;
    r.animState.jaw = st.jw || 0;
    r.animState.hy = st.hy || 0;
    r.animState.hp = st.hpt || 0;
    r.animState.mc = st.mc || 0;
    r.animState.smk = Boolean(st.smk);
    r.animState.bgC = st.bgC || null;
    r.animState.bgI = st.bgI || 0;
    r.animState.wpn = st.wpn || null;
    r.animState.wsh = Boolean(st.wsh);
    r.animState.wt = Boolean(st.wt);

    if (typeof st.hp === 'number') r.hp = st.hp;
    if (typeof st.mhp === 'number') r.maxHp = Math.max(1, st.mhp);
    const prevAlive = r.alive;
    r.alive = st.al !== false;
    r.avatar.root.visible = r.alive;
    if (prevAlive && !r.alive) {
      fxPools.spawnSurfaceParticles(r.pos, 22, 0xff7b29, 1.45, 16.0);
    }
    if (st.st) r.syncedBadges = st.st;
    if (st.mt) r.syncedMeters = st.mt;
    if (st.fl) {
      r.entity.statuses.isBurning = Boolean(st.fl.b);
      r.entity.statuses.conductiveTimer = st.fl.c ? 2.0 : 0.0;
      r.entity.statuses.venomCoatedTimer = st.fl.v ? 2.0 : 0.0;
      r.entity.statuses.venomCoatingTimer = st.fl.v ? 2.0 : 0.0;
      r.entity.statuses.poisonStacks = st.fl.p || 0;
    }
  }

  function removeRemotePlayer(peerId) {
    const r = remoteTargets.get(peerId);
    if (!r) return;
    r.avatar.dispose();
    if (r.plate && r.plate.root) r.plate.root.remove();
    remoteTargets.delete(peerId);
  }

  function clearRemotePlayers() {
    Array.from(remoteTargets.keys()).forEach((pid) => removeRemotePlayer(pid));
    remoteVfx.clear();
  }

  function triggerLocalPlayerRespawnSequence() {
    if (localRespawnTimer > 0) return;
    localRespawnTimer = 4.0;
    cancelActiveAttacksOnPause();
    dragonSys.resetVisualState();
    fxPools.spawnSurfaceParticles(dragonRoot.position, 26, 0xff6b00, 1.6, 18.0);
    dragonRoot.visible = false;
    if (mpHooks.onLocalDeath) {
      mpHooks.onLocalDeath({ killerName: lastAttackerName, element: lastAttackerElem });
    }
    if (mpHooks.onRespawnState) {
      mpHooks.onRespawnState({ active: true, remaining: localRespawnTimer, killerName: lastAttackerName });
    }
  }

  function applyIncomingRemoteHit(hitMsg) {
    if (!hitMsg || !playerEntity.alive || localRespawnTimer > 0) return;
    if (hitMsg.attackerName) lastAttackerName = hitMsg.attackerName;
    if (hitMsg.element) lastAttackerElem = hitMsg.element;

    // Akıntı Küresi (Su 3) aktifken gelen direkt saldırı, lazer, nefes, durum & itmeleri tamamen yutar!
    if (playerEntity.isWaterShieldActive && playerEntity.isWaterShieldActive() && !hitMsg.isDot) {
      if (onWaterShieldAbsorb) onWaterShieldAbsorb(dragonRoot.position);
      combatHud.spawnDamagePopup(dragonRoot.position, 1, 1.0, 'water', 'EMİLDİ!', false);
      return;
    }

    if (hitMsg.amount && hitMsg.amount > 0) {
      const res = playerEntity.applyDamage({
        amount: hitMsg.amount,
        element: hitMsg.element || 'neutral',
        tag: hitMsg.tag || '',
        isDot: Boolean(hitMsg.isDot)
      });
      if (res.finalDamage > 0) {
        combatHud.spawnDamagePopup(
          dragonRoot.position,
          res.finalDamage,
          res.mult,
          hitMsg.element || 'neutral',
          hitMsg.tag || '',
          Boolean(hitMsg.isDot)
        );
        if (!hitMsg.isDot) {
          dragonSys.visualState.cameraFx.hitShake = Math.max(dragonSys.visualState.cameraFx.hitShake || 0, 0.24);
        }
      }
    }

    const fx = hitMsg.fx;
    if (fx && playerEntity.alive) {
      if (fx.burn) playerEntity.addBurnMeter({ amount: fx.burn });
      if (fx.chill) playerEntity.applyChill({ amount: fx.chill });
      if (fx.conductive) playerEntity.applyConductive(fx.conductive);
      if (fx.shock) playerEntity.addShockMeter(fx.shock, { raw: Boolean(fx.shockRaw) });
      if (fx.forceShock) playerEntity.forceTriggerShock(fx.tag || '3x ÇARPILMA!');
      if (fx.instantShock) playerEntity.triggerShock(fx.duration || 1.5, fx.burstDamage || 0);
      if (fx.venomCoating) playerEntity.applyVenomCoating(fx.venomCoating);
      if (fx.consumeVenom) playerEntity.consumeVenomCoating();
      if (fx.poison) playerEntity.applyPoison(fx.poison === true ? {} : fx.poison);
      if (fx.corrosion) playerEntity.applyCorrosion(fx.corrosion);
      if (fx.acid) playerEntity.applyAcid(fx.acid);
      if (fx.acidSlow) playerEntity.applyAcidSlow(fx.acidSlow);
      if (fx.wet) playerEntity.applyWet(fx.wet);
      if (fx.waterTrap) playerEntity.applyWaterTrap(fx.waterTrap);
      if (fx.statusId) playerEntity.applyStatus(fx.statusId, fx.statusPayload || {});
      if (Array.isArray(fx.impulse) && fx.impulse.length === 3) {
        const ix = Number(fx.impulse[0]);
        const iy = Number(fx.impulse[1]);
        const iz = Number(fx.impulse[2]);
        if (Number.isFinite(ix) && Number.isFinite(iy) && Number.isFinite(iz)) {
          dragonSys.applyExternalImpulse(new THREE.Vector3(ix, iy, iz));
        }
      }
    }

    if (!playerEntity.alive) {
      triggerLocalPlayerRespawnSequence();
    }
  }

  function buildLocalNetworkSnapshot(playerName) {
    const st = playerEntity.statuses || {};
    const activeDef = getActiveDragonDef();
    return {
      nm: playerName || 'Ejderha',
      x: Math.round(dragonRoot.position.x * 10) / 10,
      y: Math.round(dragonRoot.position.y * 10) / 10,
      z: Math.round(dragonRoot.position.z * 10) / 10,
      yw: Math.round(dragonSys.flight.yaw * 1000) / 1000,
      p: Math.round(dragonSys.flight.pitch * 1000) / 1000,
      rl: Math.round(dragonSys.flight.roll * 1000) / 1000,
      spd: Math.round((dragonSys.flight.speed || 0) * 10) / 10,
      hb: Math.round((dragonSys.flight.hoverBlend || 0) * 100) / 100,
      grd: dragonSys.flight.isGrounded ? 1 : 0,
      sl: dragonSys.flight.isSliding ? 1 : 0,
      lck: dragonSys.flight.controlLocked ? 1 : 0,
      mX: Math.round((dragonSys.rig.model.rotation.x || 0) * 100) / 100,
      mY: Math.round((dragonSys.rig.model.rotation.y || 0) * 100) / 100,
      jw: Math.round((dragonSys.visualState.jawOpenTarget || 0) * 100) / 100,
      hy: Math.round((aimState.currentYaw || 0) * 100) / 100,
      hpt: Math.round((aimState.currentPitch || 0) * 100) / 100,
      mc: mouthChargeCore.visible ? Math.round((mouthChargeCore.scale.x || 1) * 100) / 100 : 0,
      smk: dragonSys.visualState.smokeFormActive ? 1 : 0,
      bgC: dragonSys.visualState.bodyGlowColor || 0,
      bgI: Math.round((dragonSys.visualState.bodyGlowIntensity || 0) * 100) / 100,
      wpn: dragonSys.visualState.remoteWeapon || null,
      wsh: playerEntity.isWaterShieldActive && playerEntity.isWaterShieldActive() ? 1 : 0,
      wt: playerEntity.isWaterTrapped && playerEntity.isWaterTrapped() ? 1 : 0,
      dId: activeDef ? activeDef.id : 'fire',
      hp: Math.ceil(playerEntity.hp),
      mhp: playerEntity.maxHp,
      al: playerEntity.alive && localRespawnTimer <= 0,
      fl: {
        b: st.isBurning ? 1 : 0,
        c: (st.conductiveTimer || 0) > 0 ? 1 : 0,
        v: (st.venomCoatedTimer || st.venomCoatingTimer || 0) > 0 ? 1 : 0,
        p: st.poisonStacks || 0
      },
      st: playerEntity.getActiveStatusBadges(),
      mt: playerEntity.getActiveMeters()
    };
  }

  onEvent(WORLD_EVENTS.IMPACT, (ev) => {
    if (!mpHooks.onEmitVfx || !ev || !ev.pos) return;
    const activeDef = getActiveDragonDef();
    mpHooks.onEmitVfx({
      elem: ev.element || (activeDef ? activeDef.id : 'fire'),
      kind: 'burst',
      ox: Math.round(ev.pos.x * 10) / 10,
      oy: Math.round(ev.pos.y * 10) / 10,
      oz: Math.round(ev.pos.z * 10) / 10,
      rad: Math.min(28, Math.max(5, ev.radius || 8)),
      p: 1.0
    });
  });

  function update(dt, elapsed, camera) {
    // Yerel yeniden doğma sayacı
    if (localRespawnTimer > 0) {
      localRespawnTimer = Math.max(0, localRespawnTimer - dt);
      if (mpHooks.onRespawnState) {
        mpHooks.onRespawnState({ active: localRespawnTimer > 0, remaining: localRespawnTimer, killerName: lastAttackerName });
      }
      if (localRespawnTimer <= 0) {
        playerEntity.resetFull();
        dragonSys.resetVisualState();
        dragonSys.resetPositionToMapSpawn();
        dragonRoot.position.x += (Math.random() - 0.5) * 40;
        dragonRoot.position.y += 28;
        dragonRoot.position.z += (Math.random() - 0.5) * 40;
        dragonRoot.visible = true;
      }
    } else if (!playerEntity.alive) {
      triggerLocalPlayerRespawnSequence();
    }

    const lerpPos = 1.0 - Math.exp(-dt * 14.0);
    const lerpRot = 1.0 - Math.exp(-dt * 16.0);
    remoteTargets.forEach((r) => {
      try {
        if (r.externalVelocity) {
          const ev = r.externalVelocity;
          if (!Number.isFinite(ev.x) || !Number.isFinite(ev.y) || !Number.isFinite(ev.z)) {
            ev.set(0, 0, 0);
          } else if (ev.lengthSq() > 0.002) {
            if (mpHooks.onSendHit) {
              const len = ev.length();
              if (len > MAX_TARGET_EXT_SPEED) ev.setLength(MAX_TARGET_EXT_SPEED);
              mpHooks.onSendHit({
                targetId: r.id,
                fx: {
                  impulse: [
                    Math.round(ev.x * 100) / 100,
                    Math.round(ev.y * 100) / 100,
                    Math.round(ev.z * 100) / 100
                  ]
                }
              });
            }
            ev.set(0, 0, 0);
          }
        }

        if (!r.alive) {
          r.avatar.root.visible = false;
          if (r.plate) {
            r.plate._vis = false;
            r.plate.root.style.display = 'none';
          }
          return;
        }
        r.avatar.root.visible = true;
        r.pos.lerp(r.targetPos, lerpPos);
        r.avatar.root.rotation.y = shortestAngleLerp(r.avatar.root.rotation.y, r.targetYaw, lerpRot);
        r.avatar.root.rotation.x = THREE.MathUtils.lerp(r.avatar.root.rotation.x, -r.targetPitch, lerpRot);
        r.avatar.root.rotation.z = THREE.MathUtils.lerp(r.avatar.root.rotation.z, r.targetRoll, lerpRot);
        r.avatar.animate(dt, elapsed, r.animState);

        combatHud.updateWorldHpPlate(
          r.plate,
          r.pos,
          5.2,
          r.hp,
          r.maxHp,
          r.syncedMeters,
          r.syncedBadges,
          camera,
          950
        );
      } catch (err) {
        console.error('[MP] updateRemotePlayers error:', err);
      }
    });

    const localShield = typeof getLocalWaterShield === 'function' ? getLocalWaterShield() : null;
    remoteVfx.update(dt, localShield, onWaterShieldAbsorb);
  }

  return {
    getRemoteTargetsIterable: () => remoteTargets.values(),
    setMultiplayerHooks(hooks) {
      Object.assign(mpHooks, hooks || {});
    },
    emitRemoteVfx,
    registerRemotePlayer,
    removeRemotePlayer,
    updateRemotePlayerProfile,
    updateRemotePlayerSnapshot,
    clearRemotePlayers,
    applyIncomingRemoteHit,
    spawnRemoteVfx: (payload) => remoteVfx.spawnRemoteVfx(payload),
    buildLocalNetworkSnapshot,
    isLocalRespawning: () => localRespawnTimer > 0,
    update
  };
}
