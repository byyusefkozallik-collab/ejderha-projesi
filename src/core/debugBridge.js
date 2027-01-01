import * as THREE from 'three';
import { getGraphicsConfig, setGraphicsQuality } from './graphicsConfig.js';

// ============================================================================
// ADMIN DEBUG KÖPRÜSÜ (window.__DRAGON_DEBUG__)
// Yalnızca localhost / 127.0.0.1 veya ?debug=1 ortamında aktif olur.
// Canlı üretimde (GitHub Pages normal ziyaret) sıfır yük ve sıfır global iz!
// ============================================================================

export function isDebugBridgeAllowed() {
  if (typeof window === 'undefined' || !window.location) return false;
  const host = window.location.hostname || '';
  const search = window.location.search || '';
  return host === 'localhost' || host === '127.0.0.1' || host === '' || search.includes('debug=1');
}

export function attachAdminDebugBridge({
  renderer,
  scene,
  camera,
  dragonSys,
  playerActor = null,
  combat,
  mapManager,
  mp,
  getIsPaused,
  setPaused,
  switchMapWithTransition,
  syncEnvAndSettingsUi
}) {
  if (!isDebugBridgeAllowed()) {
    return { enabled: false, update() {} };
  }

  const capturedErrors = [];
  const MAX_CAPTURED = 40;
  let lastFps = 60;
  let fpsAccum = 0;
  let fpsFrames = 0;

  function recordError(source, detail) {
    capturedErrors.push({
      t: Math.round(performance.now()),
      source,
      msg: String(detail || '')
    });
    if (capturedErrors.length > MAX_CAPTURED) capturedErrors.shift();
  }

  window.addEventListener('error', (ev) => {
    recordError('window.error', ev && ev.message ? ev.message : ev);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    recordError('unhandledrejection', ev && ev.reason ? ev.reason : ev);
  });

  const { dragonRoot, flight, visualState, aimState } = dragonSys;

  function vec3Summary(v) {
    if (!v) return { x: 0, y: 0, z: 0, isFinite: false };
    const ok = Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
    return {
      x: ok ? Math.round(v.x * 100) / 100 : v.x,
      y: ok ? Math.round(v.y * 100) / 100 : v.y,
      z: ok ? Math.round(v.z * 100) / 100 : v.z,
      isFinite: ok
    };
  }

  function getState() {
    const pos = vec3Summary(dragonRoot.position);
    const camPos = vec3Summary(camera.position);
    const extVel = vec3Summary(flight.externalVelocity);
    const pe = combat.playerEntity;
    const info = renderer && renderer.info ? renderer.info : null;
    const hasNaN = !pos.isFinite || !camPos.isFinite || !extVel.isFinite || !Number.isFinite(flight.speed);

    return {
      mapId: mapManager.getActiveMapId(),
      dragonId: combat.getActiveDragonId(),
      ability: combat.getActiveAbility(),
      paused: Boolean(getIsPaused()),
      quality: getGraphicsConfig().id,
      position: pos,
      flight: {
        mode: flight.mode,
        isGrounded: Boolean(flight.isGrounded),
        isSliding: Boolean(flight.isSliding),
        hoverMode: Boolean(flight.hoverMode),
        speed: Math.round((flight.speed || 0) * 100) / 100,
        speedKmh: Math.round((flight.speed || 0) * 3.6),
        yaw: Math.round((flight.yaw || 0) * 1000) / 1000,
        pitch: Math.round((flight.pitch || 0) * 1000) / 1000,
        roll: Math.round((flight.roll || 0) * 1000) / 1000,
        controlLocked: Boolean(flight.controlLocked),
        statusMoveMult: Math.round((flight.statusMoveMult ?? 1) * 100) / 100,
        statusTurnMult: Math.round((flight.statusTurnMult ?? 1) * 100) / 100,
        extVel
      },
      aim: {
        active: Boolean(aimState && aimState.active),
        isZooming: Boolean(aimState && aimState.isZooming),
        yaw: Math.round(((aimState && aimState.currentYaw) || 0) * 1000) / 1000,
        pitch: Math.round(((aimState && aimState.currentPitch) || 0) * 1000) / 1000
      },
      camera: {
        ...camPos,
        fov: Math.round((camera.fov || 62) * 10) / 10,
        shakeIntensity: Math.round(((visualState.cameraFx && visualState.cameraFx.shakeIntensity) || 0) * 1000) / 1000,
        hitShake: Math.round(((visualState.cameraFx && visualState.cameraFx.hitShake) || 0) * 1000) / 1000,
        fovBoost: Math.round(((visualState.cameraFx && visualState.cameraFx.fovBoost) || 0) * 100) / 100,
        distBoost: Math.round(((visualState.cameraFx && visualState.cameraFx.distBoost) || 0) * 100) / 100
      },
      player: {
        hp: Math.ceil(pe.hp),
        maxHp: pe.maxHp,
        alive: Boolean(pe.alive),
        respawning: Boolean(combat.isLocalRespawning && combat.isLocalRespawning()),
        badges: pe.getActiveStatusBadges(),
        meters: pe.getActiveMeters()
      },
      visual: {
        bodyGlowColor: visualState.bodyGlowColor || null,
        bodyGlowIntensity: Math.round((visualState.bodyGlowIntensity || 0) * 100) / 100,
        smokeFormActive: Boolean(visualState.smokeFormActive),
        remoteWeapon: visualState.remoteWeapon || null,
        animLayers: dragonSys.getAnimLayerNames ? dragonSys.getAnimLayerNames() : []
      },
      actor: playerActor
        ? {
            id: playerActor.id,
            kind: playerActor.kind,
            inputKind: playerActor.getInputSource() ? playerActor.getInputSource().kind : 'none'
          }
        : null,
      render: {
        fps: lastFps,
        dpr: renderer ? renderer.getPixelRatio() : 1,
        drawCalls: info && info.render ? info.render.calls : 0,
        triangles: info && info.render ? info.render.triangles : 0,
        geometries: info && info.memory ? info.memory.geometries : 0,
        textures: info && info.memory ? info.memory.textures : 0
      },
      multiplayer: mp
        ? {
            connected: Boolean(mp.isConnected()),
            role: mp.getRole(),
            roomCode: mp.getRoomCode(),
            rosterCount: mp.getRosterList().length
          }
        : null,
      health: {
        hasNaN,
        errorCount: capturedErrors.length,
        recentErrors: capturedErrors.slice(-5)
      }
    };
  }

  const api = {
    version: '1.0',
    getState,
    setDragon(dragonId) {
      combat.selectDragon(dragonId);
      if (mp && mp.isConnected()) {
        mp.updateLocalProfile(mp.getLocalName(), combat.getActiveDragonId());
      }
      return combat.getActiveDragonId();
    },
    selectAbility(slotNum) {
      combat.selectAbility(slotNum);
      return combat.getActiveAbility();
    },
    setMap(mapId) {
      switchMapWithTransition(mapId, false);
      return mapId;
    },
    setQuality(qualityId) {
      const cfg = setGraphicsQuality(qualityId, renderer, { persist: false });
      if (syncEnvAndSettingsUi) syncEnvAndSettingsUi();
      return cfg.id;
    },
    setPaused(paused) {
      setPaused(Boolean(paused), !paused);
      return Boolean(getIsPaused());
    },
    setHover(enabled) {
      if (flight.mode === 'grounded' && enabled && dragonSys.triggerInstantTakeoff) {
        dragonSys.triggerInstantTakeoff();
      }
      flight.hoverMode = Boolean(enabled);
      return flight.hoverMode;
    },
    teleport(x, y, z, yaw = null) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
      dragonRoot.position.set(x, y, z);
      if (yaw !== null && Number.isFinite(yaw)) flight.yaw = yaw;
      flight.externalVelocity.set(0, 0, 0);
      return vec3Summary(dragonRoot.position);
    },
    applyImpulse(x, y, z) {
      dragonSys.applyExternalImpulse(new THREE.Vector3(x, y, z));
      return vec3Summary(flight.externalVelocity);
    },
    applyStatus(statusId, payload) {
      combat.playerEntity.applyStatus(statusId, payload);
      return combat.playerEntity.getActiveStatusBadges();
    },
    simulateIncomingHit(hitMsg) {
      combat.applyIncomingRemoteHit(hitMsg);
      return getState().player;
    },
    healFull() {
      combat.playerEntity.resetFull();
      return getState().player;
    },
    firePress() {
      combat.handleFirePress();
    },
    fireRelease() {
      combat.handleFireRelease();
    },
    rmbPress() {
      combat.handleRightClickPress();
    },
    rmbRelease() {
      combat.handleRightClickRelease();
    },
    getErrors() {
      return capturedErrors.slice();
    },
    clearErrors() {
      capturedErrors.length = 0;
    }
  };

  window.__DRAGON_DEBUG__ = api;

  // Yalnızca ?debug=1 URL parametresi varken hafif DOM Admin Köprüsü kur (normal oyunda 0 DOM)
  const wantDomPanel = typeof document !== 'undefined' && (window.location.search || '').includes('debug=1');
  let statePreEl = null;
  let resultPreEl = null;
  let domSyncAccum = 0;

  function runSafeCommand(rawText) {
    try {
      const parsed = JSON.parse(rawText);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const results = [];
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const cmd = item && typeof item.cmd === 'string' ? item.cmd : '';
        const args = Array.isArray(item && item.args) ? item.args : [];
        if (cmd && typeof api[cmd] === 'function') {
          results.push({ cmd, ok: true, value: api[cmd](...args) });
        } else {
          results.push({ cmd, ok: false, error: 'unknown_command' });
        }
      }
      return { ok: true, results, state: getState() };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  }

  if (wantDomPanel && document.body) {
    const panel = document.createElement('div');
    panel.id = 'dragon-debug-panel';
    panel.style.cssText =
      'position:fixed;right:10px;bottom:10px;z-index:99999;width:320px;max-height:260px;' +
      'background:rgba(7,12,24,0.88);color:#e2e8f0;border:1px solid rgba(56,189,248,0.45);' +
      'border-radius:10px;padding:8px;font:11px/1.35 monospace;display:flex;flex-direction:column;gap:6px;';
    panel.innerHTML =
      '<div style="display:flex;gap:4px;align-items:center;">' +
      '<input id="dragon-debug-cmd" type="text" placeholder=\'{"cmd":"setMap","args":["mountain"]}\' ' +
      'style="flex:1;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:4px 6px;font:11px monospace;" />' +
      '<button id="dragon-debug-run" type="button" ' +
      'style="background:#0284c7;color:#fff;border:none;border-radius:6px;padding:4px 10px;cursor:pointer;font:11px monospace;">Run</button>' +
      '</div>' +
      '<pre id="dragon-debug-result" style="margin:0;max-height:64px;overflow:auto;color:#7dd3fc;white-space:pre-wrap;word-break:break-all;"></pre>' +
      '<pre id="dragon-debug-state" style="margin:0;max-height:130px;overflow:auto;color:#cbd5e1;white-space:pre-wrap;word-break:break-all;"></pre>';
    document.body.appendChild(panel);
    const cmdInputEl = panel.querySelector('#dragon-debug-cmd');
    const runBtnEl = panel.querySelector('#dragon-debug-run');
    resultPreEl = panel.querySelector('#dragon-debug-result');
    statePreEl = panel.querySelector('#dragon-debug-state');
    statePreEl.textContent = JSON.stringify(getState());

    runBtnEl.addEventListener('click', () => {
      const out = runSafeCommand(cmdInputEl.value || '{}');
      if (resultPreEl) resultPreEl.textContent = JSON.stringify(out);
      if (statePreEl) statePreEl.textContent = JSON.stringify(getState());
    });
  }

  return {
    enabled: true,
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      fpsAccum += dt;
      fpsFrames += 1;
      if (fpsAccum >= 0.5) {
        lastFps = Math.round(fpsFrames / fpsAccum);
        fpsAccum = 0;
        fpsFrames = 0;
      }
      if (statePreEl) {
        domSyncAccum += dt;
        if (domSyncAccum >= 0.25) {
          domSyncAccum = 0;
          statePreEl.textContent = JSON.stringify(getState());
        }
      }
    }
  };
}
