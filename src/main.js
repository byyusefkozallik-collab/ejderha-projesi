import * as THREE from 'three';
import { createEnvironmentSystem, envState } from './core/environment.js';
import { audio, initAudio, silenceAllAudio, updateAudioListener } from './core/audio.js';
import { createDecalSystem } from './core/decals.js';
import { createMapManager } from './maps/mapManager.js';
import { createDragonSystem } from './actors/dragonSystem.js';
import { AIM_LIMITS } from './actors/dragonAim.js';
import { createHumanInputSource, createEmptyInputSource } from './actors/inputSources.js';
import { wrapLocalPlayerAsActor } from './actors/dragonActor.js';
import { createDragonRegistry } from './dragons/registry.js';
import { createCombatCore } from './combat/combatCore.js';
import {
  applyRendererGraphics,
  getGraphicsConfig,
  cycleGraphicsQuality,
  autoDetectGraphicsProfile,
  stepDownQualityForLowFps
} from './core/graphicsConfig.js';
import { createPerfMonitor } from './core/perfMonitor.js';
import { createPostAndAtmosphereSystem } from './core/postAndAtmosphere.js';
import { createMultiplayerClient, getInviteRoomFromUrl } from './net/multiplayer.js';
import { attachAdminDebugBridge } from './core/debugBridge.js';

// --- KAMERA, NİŞAN VE FPS KİLİDİ İNCE AYAR BLOĞU ---
const CAMERA_TUNING = {
  baseFov: 62,
  aimFov: 46,
  freeSensitivity: 0.0024,
  aimSensitivity: 0.0018,
  defaultDistance: 24.0,
  minDistance: 14.0,
  maxDistance: 42.0,
  aimDistance: 7.2,
  aimShoulderRight: 3.4,
  aimHeadUp: 2.35,
  aimBlendSpeed: 7.5,
  freeFollowSpeed: 7.2,
  aimFollowSpeed: 15.0,
  aimRayMaxDist: 185.0
};

const userSettings = {
  pointerLockEnabled: true,
  crosshairEnabled: true,
  aimToggleMode: false, // false: Basılı Tut, true: Bas-Çek (2 mod arası geçiş)
  chargeBarEnabled: true
};

// --- 1. RENDERER, SAHNE VE KAMERA ---
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
autoDetectGraphicsProfile(renderer);
applyRendererGraphics(renderer);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.appendChild(renderer.domElement);
const perfMonitor = createPerfMonitor(renderer);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  CAMERA_TUNING.baseFov,
  window.innerWidth / window.innerHeight,
  0.5,
  5000
);

// --- 2. MODÜLER SİSTEMLERİN BAŞLATILMASI ---
const envSys = createEnvironmentSystem(scene);
const mapManager = createMapManager(scene, 'bosphorus');
const decals = createDecalSystem(scene, () => mapManager.getActiveMap());
const dragonSys = createDragonSystem(scene, mapManager, decals);
const dragonRegistry = createDragonRegistry();
const combat = createCombatCore(scene, mapManager, envSys, dragonSys, dragonRegistry);
const postAtmo = createPostAndAtmosphereSystem(renderer, scene, camera);
postAtmo.patchSceneAerialPerspective(scene);

const { dragonRoot, rig, flight, aimState, visualState } = dragonSys;

// --- 3. HUD, DÜNYA AYARLARI, NİŞANGÂH VE ESC MENÜ ELEMANLARI ---
const hudLocationEl = document.getElementById('hud-location');
const hudSpeedEl = document.getElementById('hud-speed');
const hudAltEl = document.getElementById('hud-alt');
const hudModeEl = document.getElementById('hud-mode');
const hudTimeEl = document.getElementById('hud-time');
const hudWeatherEl = document.getElementById('hud-weather');
const hudMuteEl = document.getElementById('hud-mute');
const crosshairEl = document.getElementById('crosshair');

const btnWorldMenuEl = document.getElementById('btn-world-menu');
const worldSettingsMenuEl = document.getElementById('world-settings-menu');
const btnWorldTimeEl = document.getElementById('btn-world-time');
const btnWorldWeatherEl = document.getElementById('btn-world-weather');
const valWorldTimeEl = document.getElementById('val-world-time');
const valWorldWeatherEl = document.getElementById('val-world-weather');

const pauseOverlayEl = document.getElementById('pause-overlay');
const viewMainEl = document.getElementById('pause-view-main');
const viewDragonsEl = document.getElementById('pause-view-dragons');
const viewMapsEl = document.getElementById('pause-view-maps');
const viewSettingsEl = document.getElementById('pause-view-settings');
const viewMpEl = document.getElementById('pause-view-multiplayer');
const showcaseGridEl = document.getElementById('dragon-showcase-grid');
const mapGridEl = document.getElementById('map-selection-grid');
const mapTransitionEl = document.getElementById('map-transition-overlay');

const btnHudMpEl = document.getElementById('btn-hud-multiplayer');
const btnPauseEl = document.getElementById('btn-pause');
const btnResumeEl = document.getElementById('btn-resume');
const btnOpenMpEl = document.getElementById('btn-open-multiplayer');
const btnOpenDragonsEl = document.getElementById('btn-open-dragons');
const btnOpenMapsEl = document.getElementById('btn-open-maps');
const btnOpenSettingsEl = document.getElementById('btn-open-settings');
const btnBackFromDragonsEl = document.getElementById('btn-back-from-dragons');
const btnBackFromMapsEl = document.getElementById('btn-back-from-maps');
const btnBackFromSettingsEl = document.getElementById('btn-back-from-settings');
const btnBackFromMpEl = document.getElementById('btn-back-from-mp');

const mpNameInputEl = document.getElementById('mp-player-name');
const mpStatusPillEl = document.getElementById('mp-status-pill');
const mpInviteBannerEl = document.getElementById('mp-invite-banner');
const mpInviteBannerTitleEl = document.getElementById('mp-invite-banner-title');
const btnMpAcceptInviteEl = document.getElementById('btn-mp-accept-invite');
const btnMpHostEl = document.getElementById('btn-mp-host');
const mpHostShareBoxEl = document.getElementById('mp-host-share-box');
const mpRoomCodeDisplayEl = document.getElementById('mp-room-code-display');
const mpInviteLinkInputEl = document.getElementById('mp-invite-link-input');
const btnMpCopyLinkEl = document.getElementById('btn-mp-copy-link');
const mpJoinInputEl = document.getElementById('mp-join-input');
const btnMpJoinEl = document.getElementById('btn-mp-join');
const btnMpLeaveEl = document.getElementById('btn-mp-leave');
const mpRosterCountEl = document.getElementById('mp-roster-count');
const mpRosterListEl = document.getElementById('mp-roster-list');
const mpToastFeedEl = document.getElementById('mp-toast-feed');
const respawnOverlayEl = document.getElementById('respawn-overlay');
const respawnSubEl = document.getElementById('respawn-sub');
const respawnTimerEl = document.getElementById('respawn-timer');

const btnCrosshairEl = document.getElementById('btn-crosshair');
const btnAimModeEl = document.getElementById('btn-aim-mode');
const btnPointerLockEl = document.getElementById('btn-pointer-lock');
const btnMuteEl = document.getElementById('btn-mute');
const btnGraphicsQualityEl = document.getElementById('btn-graphics-quality');
const btnChargeBarEl = document.getElementById('btn-charge-bar');
const valChargeBarEl = document.getElementById('val-charge-bar');
const pausePanelEl = document.querySelector('.pause-panel');
const valGraphicsQualityEl = document.getElementById('val-graphics-quality');

const valCrosshairEl = document.getElementById('val-crosshair');
const valAimModeEl = document.getElementById('val-aim-mode');
const valPointerLockEl = document.getElementById('val-pointer-lock');
const valMuteEl = document.getElementById('val-mute');

// --- 4. POINTER LOCK, DÜNYA MENÜSÜ VE ESC MENÜ YÖNETİMİ ---
let isPaused = false;
let isWorldMenuOpen = false;
let isMapTransitioning = false;
let currentPauseView = 'main'; // 'main' | 'dragons' | 'maps' | 'settings'
let isPointerLocked = false;
let isAiming = false;
let isLeftDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;
let ignoreNextUnlockPause = false;

function setWorldMenuOpen(open) {
  isWorldMenuOpen = open;
  if (worldSettingsMenuEl) worldSettingsMenuEl.classList.toggle('open', open);
  if (btnWorldMenuEl) btnWorldMenuEl.classList.toggle('active', open);
}

function requestPointerLockSafe() {
  if (!userSettings.pointerLockEnabled || isPaused) return;
  if (document.pointerLockElement === renderer.domElement) return;
  try {
    const res = renderer.domElement.requestPointerLock();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch (e) {}
}

function exitPointerLockSafe() {
  if (document.pointerLockElement) {
    ignoreNextUnlockPause = true;
    try {
      document.exitPointerLock();
    } catch (e) {}
  }
}

document.addEventListener('pointerlockchange', () => {
  isPointerLocked = document.pointerLockElement === renderer.domElement;
  if (!isPointerLocked) {
    if (ignoreNextUnlockPause) {
      ignoreNextUnlockPause = false;
      return;
    }
    // Alt+Tab veya Ekran Alıntısı Aracı pencere odağını aldığında ESC menüsünü açma;
    // sadece oyun penceresi hâlâ odaktayken (oyun içinde ESC basıldığında) duraklat.
    if (!isPaused && userSettings.pointerLockEnabled) {
      setTimeout(() => {
        if (!isPointerLocked && !isPaused && document.hasFocus() && !document.hidden) {
          setPaused(true);
        }
      }, 80);
    }
  }
  syncCrosshairUi();
});

function setPauseView(viewName) {
  currentPauseView = viewName;
  if (viewMainEl) viewMainEl.classList.toggle('active', viewName === 'main');
  if (viewDragonsEl) viewDragonsEl.classList.toggle('active', viewName === 'dragons');
  if (viewMapsEl) viewMapsEl.classList.toggle('active', viewName === 'maps');
  if (viewSettingsEl) viewSettingsEl.classList.toggle('active', viewName === 'settings');
  if (viewMpEl) viewMpEl.classList.toggle('active', viewName === 'multiplayer');
  if (pausePanelEl) pausePanelEl.classList.toggle('is-settings-view', viewName === 'settings');

  if (viewName === 'dragons') {
    dragonSys.renderStaticDragonShowcase(dragonRegistry.getAll());
  } else if (viewName === 'maps') {
    syncMapCardsSelection();
  }
}

function setPaused(nextPaused, lockOnResume = false) {
  isPaused = nextPaused;
  if (pauseOverlayEl) {
    pauseOverlayEl.classList.toggle('open', isPaused);
  }
  if (isPaused) {
    setWorldMenuOpen(false);
    isAiming = false;
    isLeftDragging = false;
    aimState.active = false;
    setPauseView('main');
    combat.cancelActiveAttacksOnPause();
    silenceAllAudio();
    exitPointerLockSafe();
  } else {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    if (lockOnResume) {
      requestPointerLockSafe();
    }
  }
  syncCrosshairUi();
}

function syncCrosshairUi() {
  if (!crosshairEl) return;
  const shouldShow = !isPaused && userSettings.crosshairEnabled;
  crosshairEl.classList.toggle('visible', shouldShow);
  crosshairEl.classList.toggle('aiming', shouldShow && isAiming);
  const chargeBarEl = document.getElementById('dragon-charge-bar');
  if (chargeBarEl) chargeBarEl.classList.toggle('aiming', isAiming);
}

function syncEnvAndSettingsUi() {
  const tMode = envSys.getCurrentTimeMode();
  const wMode = envSys.getCurrentWeatherMode();
  if (hudTimeEl) hudTimeEl.textContent = tMode.name;
  if (hudWeatherEl) hudWeatherEl.textContent = wMode.name;
  if (hudMuteEl) hudMuteEl.textContent = audio.muted ? '🔇 Sessiz' : '🔊 Ses';

  if (valWorldTimeEl) valWorldTimeEl.textContent = tMode.name;
  if (valWorldWeatherEl) valWorldWeatherEl.textContent = wMode.name;

  if (valCrosshairEl) {
    valCrosshairEl.textContent = userSettings.crosshairEnabled ? 'Açık' : 'Kapalı';
  }
  if (valAimModeEl) {
    valAimModeEl.textContent = userSettings.aimToggleMode ? 'Bas-Çek (Mod Değiştir)' : 'Basılı Tut';
  }
  if (valPointerLockEl) {
    valPointerLockEl.textContent = userSettings.pointerLockEnabled
      ? 'FPS Kilidi (Tıkla & Gizle)'
      : 'Serbest İmleç';
  }
  if (valMuteEl) {
    valMuteEl.textContent = audio.muted ? 'Kapalı' : 'Açık';
  }
  if (valGraphicsQualityEl) {
    valGraphicsQualityEl.textContent = getGraphicsConfig().label;
  }
  if (valChargeBarEl) {
    valChargeBarEl.textContent = userSettings.chargeBarEnabled ? 'Açık' : 'Kapalı';
  }
  document.body.classList.toggle('hide-charge-bar', !userSettings.chargeBarEnabled);
  syncCrosshairUi();
}

// --- 5. DİNAMİK 3'LÜ ESC 3D VİTRİN & HARİTA SEÇİMİ ---
function buildDragonShowcaseCards() {
  if (!showcaseGridEl) return;
  showcaseGridEl.innerHTML = '';

  const allDragons = dragonRegistry.getAll();
  allDragons.forEach((def) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'dragon-card';
    card.dataset.dragonId = def.id;
    card.style.setProperty('--card-accent', def.theme.hudAccent || '#38bdf8');
    card.style.setProperty('--card-glow', def.theme.hudGlow || 'rgba(56, 189, 248, 0.35)');

    card.innerHTML = `
      <div class="dragon-preview-wrap">
        <canvas id="preview-${def.id}-canvas" width="520" height="358"></canvas>
      </div>
      <div class="dragon-card-meta">
        <div class="dragon-card-title">${def.name}</div>
        <div class="dragon-card-sub">${def.subtitle || ''}</div>
        <div class="dragon-card-skills">
          <span>1: ${def.theme.slot1.icon} ${def.theme.slot1.name}</span>
          <span>2: ${def.theme.slot2.icon} ${def.theme.slot2.name}</span>
          ${def.theme.slot3 ? `<span>3: ${def.theme.slot3.icon} ${def.theme.slot3.name}</span>` : ''}
          ${def.theme.slot4 ? `<span>4: ${def.theme.slot4.icon} ${def.theme.slot4.name}</span>` : ''}
        </div>
      </div>
    `;

    card.addEventListener('click', () => {
      initAudio();
      combat.selectDragon(def.id);
      if (typeof mp !== 'undefined') {
        mp.updateLocalProfile(null, def.id);
      }
      setPaused(false, true);
    });

    showcaseGridEl.appendChild(card);
  });
}

function syncMapCardsSelection() {
  const activeId = mapManager.getActiveMapId();
  document.querySelectorAll('.map-card').forEach((card) => {
    card.classList.toggle('selected', card.dataset.mapId === activeId);
  });
}

function switchMapWithTransition(targetMapId, fromNetworkSync = false) {
  if (isMapTransitioning) return;
  if (targetMapId === mapManager.getActiveMapId()) {
    if (!fromNetworkSync) setPaused(false, true);
    return;
  }

  isMapTransitioning = true;
  if (mapTransitionEl) {
    const label = targetMapId === 'mountain' ? 'Dikey Dağ Haritası Yükleniyor...' : 'İstanbul Boğazı Yükleniyor...';
    mapTransitionEl.innerHTML = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#e2e8f0;font-size:18px;font-weight:700;letter-spacing:0.06em;text-shadow:0 2px 12px rgba(0,0,0,0.6);">${label}</div>`;
    mapTransitionEl.classList.add('active');
  }

  setTimeout(() => {
    decals.clearAll();
    combat.cancelActiveAttacksOnPause();
    mapManager.switchMap(targetMapId);
    dragonSys.resetPositionToMapSpawn();
    if (combat.syncForActiveMap) {
      combat.syncForActiveMap();
    }
    camInitialized = false;
    freeYawOffset = 0.0;
    freeLookPitch = -0.14;
    syncMapCardsSelection();

    // Yeni haritanın ilk atmosfer karesini perde kalkmadan uygula
    if (mapManager.usesCustomAtmosphere()) {
      mapManager.update(0.016, elapsed, dragonRoot.position);
    } else {
      envSys.update(0.016, elapsed, dragonRoot.position);
    }

    if (!fromNetworkSync && typeof mp !== 'undefined' && mp.isHost()) {
      mp.broadcastWorldState({
        mapId: mapManager.getActiveMapId(),
        timeIdx: envState.timeIdx,
        weatherIdx: envState.weatherIdx
      });
    }

    if (!fromNetworkSync) setPaused(false, true);

    setTimeout(() => {
      if (mapTransitionEl) mapTransitionEl.classList.remove('active');
      isMapTransitioning = false;
    }, 120);
  }, 260);
}

function buildMapSelectionCards() {
  if (!mapGridEl) return;
  mapGridEl.innerHTML = '';

  const maps = mapManager.getAvailableMaps();
  maps.forEach((m) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'map-card';
    card.dataset.mapId = m.id;
    card.style.setProperty('--map-accent', m.accent || '#38bdf8');

    card.innerHTML = `
      <span class="map-card-badge">${m.badge || 'HARİTA'}</span>
      <div class="map-card-title">${m.name}</div>
      <div class="map-card-sub">${m.subtitle || ''}</div>
    `;

    card.addEventListener('click', () => {
      initAudio();
      switchMapWithTransition(m.id);
    });

    mapGridEl.appendChild(card);
  });
  syncMapCardsSelection();
}

buildDragonShowcaseCards();
buildMapSelectionCards();
combat.selectDragon(dragonRegistry.getDefaultId() || 'fire');
if (combat.syncForActiveMap) combat.syncForActiveMap();
syncEnvAndSettingsUi();

// --- 5B. ÇOK OYUNCULU (WEBRTC P2P + DAVET LİNKİ + PvP) ENTEGRASYONU ---
const MP_NAME_STORAGE_KEY = 'ejderha_mp_name_v1';
const DRAGON_ICONS = { fire: '🔥', frost: '❄️', lightning: '⚡', venom: '☠️', wind: '🌪️', water: '💧' };

function getSavedPlayerName() {
  try {
    const saved = window.localStorage.getItem(MP_NAME_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 18);
  } catch {}
  return `Ejderha-${Math.floor(100 + Math.random() * 899)}`;
}

if (mpNameInputEl) {
  mpNameInputEl.value = getSavedPlayerName();
  mpNameInputEl.addEventListener('change', () => {
    const v = mpNameInputEl.value.trim().slice(0, 18) || getSavedPlayerName();
    mpNameInputEl.value = v;
    try {
      window.localStorage.setItem(MP_NAME_STORAGE_KEY, v);
    } catch {}
    mp.updateLocalProfile(v, combat.getActiveDragonId());
  });
}

function showMpToast(text, isKill = false) {
  if (!mpToastFeedEl || !text) return;
  const el = document.createElement('div');
  el.className = `mp-toast${isKill ? ' is-kill' : ''}`;
  el.textContent = text;
  mpToastFeedEl.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(14px)';
    setTimeout(() => el.remove(), 380);
  }, 4200);
}

function renderMpUi(st) {
  if (mpStatusPillEl) {
    mpStatusPillEl.textContent = st.statusText;
    mpStatusPillEl.classList.toggle('online', st.connected && !st.isError);
    mpStatusPillEl.classList.toggle('error', Boolean(st.isError));
  }
  if (btnHudMpEl) {
    if (st.connected && st.roomCode) {
      btnHudMpEl.textContent = `🟢 Oda: ${st.roomCode} (${st.players.length})`;
      btnHudMpEl.classList.add('is-online');
    } else {
      btnHudMpEl.textContent = '🌐 Çok Oyunculu';
      btnHudMpEl.classList.remove('is-online');
    }
  }
  const isHost = st.role === 'host';
  if (mpHostShareBoxEl) mpHostShareBoxEl.style.display = isHost && st.roomCode ? 'flex' : 'none';
  if (mpRoomCodeDisplayEl && st.roomCode) mpRoomCodeDisplayEl.textContent = st.roomCode;
  if (mpInviteLinkInputEl && st.roomCode) mpInviteLinkInputEl.value = mp.getInviteUrl();
  if (btnMpLeaveEl) btnMpLeaveEl.style.display = st.role !== 'offline' ? 'block' : 'none';
  if (mpInviteBannerEl && st.connected) mpInviteBannerEl.style.display = 'none';

  if (mpRosterCountEl) mpRosterCountEl.textContent = `${st.players.length}`;
  if (mpRosterListEl) {
    if (!st.players || st.players.length === 0) {
      mpRosterListEl.innerHTML = '<div class="mp-roster-empty">Henüz bir odaya bağlı değilsin.</div>';
    } else {
      mpRosterListEl.innerHTML = st.players
        .map((p) => {
          const icon = DRAGON_ICONS[p.dragonId] || '🐉';
          const crown = p.isHost ? '👑 ' : '';
          const selfTag = p.isLocal ? ' (Sen)' : '';
          return `<span class="mp-roster-chip${p.isLocal ? ' is-self' : ''}">${crown}${icon} ${p.name}${selfTag}</span>`;
        })
        .join('');
    }
  }
}

const mp = createMultiplayerClient({
  onStatusChange: (st) => {
    renderMpUi(st);
  },
  onPeerJoin: (peer, silent) => {
    combat.registerRemotePlayer(peer);
    if (!silent) showMpToast(`🟢 ${peer.name} odaya katıldı!`);
  },
  onPeerLeave: (peerId, meta, silent) => {
    combat.removeRemotePlayer(peerId);
    if (!silent && meta && meta.name) showMpToast(`🔴 ${meta.name} odadan ayrıldı.`);
  },
  onPeerProfile: (msg) => {
    combat.updateRemotePlayerProfile(msg.id, msg.name, msg.dragonId);
  },
  onWorldSync: (world) => {
    if (!world) return;
    if (world.mapId && world.mapId !== mapManager.getActiveMapId()) {
      showMpToast(`🗺️ Harita eşitlendi: ${world.mapId === 'mountain' ? 'Dikey Dağ' : 'İstanbul Boğazı'}`);
      switchMapWithTransition(world.mapId, true);
    }
    if (typeof world.timeIdx === 'number' && typeof world.weatherIdx === 'number') {
      envState.timeIdx = world.timeIdx;
      envState.weatherIdx = world.weatherIdx;
      envSys.applySettings();
      syncEnvAndSettingsUi();
    }
  },
  onRemoteState: (peerId, st) => {
    combat.updateRemotePlayerSnapshot(peerId, st);
  },
  onRemoteVfx: (peerId, vfx) => {
    combat.spawnRemoteVfx(vfx);
  },
  onIncomingHit: (hitMsg) => {
    combat.applyIncomingRemoteHit(hitMsg);
  },
  onKillFeed: (ev) => {
    if (!ev) return;
    const icon = DRAGON_ICONS[ev.element] || '⚔️';
    showMpToast(`${icon} ${ev.killerName} → ${ev.victimName} alt edildi!`, true);
  }
});

mp.setWorldStateGetter(() => ({
  mapId: mapManager.getActiveMapId(),
  timeIdx: envState.timeIdx,
  weatherIdx: envState.weatherIdx
}));

combat.setMultiplayerHooks({
  onSendHit: (hitPayload) => mp.sendHit(hitPayload),
  onEmitVfx: (vfxPayload) => mp.sendVfx(vfxPayload),
  onLocalDeath: ({ killerName, element }) => {
    mp.sendKillEvent(killerName || 'Rakip', mp.getLocalName(), element || 'neutral');
  },
  onRespawnState: ({ active, remaining, killerName }) => {
    if (!respawnOverlayEl) return;
    respawnOverlayEl.classList.toggle('active', Boolean(active));
    if (respawnSubEl && killerName) respawnSubEl.textContent = `${killerName} tarafından alt edildin`;
    if (respawnTimerEl && active) {
      respawnTimerEl.textContent = `${Math.ceil(remaining)} sn içinde yeniden doğuyorsun...`;
    }
  }
});

function broadcastHostEnvIfHost() {
  if (mp.isHost()) {
    mp.broadcastWorldState({
      mapId: mapManager.getActiveMapId(),
      timeIdx: envState.timeIdx,
      weatherIdx: envState.weatherIdx
    });
  }
}

function getCurrentPlayerNameInput() {
  const raw = mpNameInputEl ? mpNameInputEl.value.trim() : '';
  const name = raw.slice(0, 18) || getSavedPlayerName();
  if (mpNameInputEl) mpNameInputEl.value = name;
  try {
    window.localStorage.setItem(MP_NAME_STORAGE_KEY, name);
  } catch {}
  return name;
}

if (btnHudMpEl) {
  btnHudMpEl.addEventListener('click', (e) => {
    e.stopPropagation();
    setPaused(true);
    setPauseView('multiplayer');
    btnHudMpEl.blur();
  });
}
if (btnOpenMpEl) btnOpenMpEl.addEventListener('click', () => setPauseView('multiplayer'));
if (btnBackFromMpEl) btnBackFromMpEl.addEventListener('click', () => setPauseView('main'));

if (btnMpHostEl) {
  btnMpHostEl.addEventListener('click', () => {
    initAudio();
    const name = getCurrentPlayerNameInput();
    const code = mp.hostRoom(name, combat.getActiveDragonId());
    showMpToast(`👑 Oda kuruldu: ${code}`);
  });
}

if (btnMpCopyLinkEl) {
  btnMpCopyLinkEl.addEventListener('click', async () => {
    const url = mp.getInviteUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      if (mpInviteLinkInputEl) {
        mpInviteLinkInputEl.select();
        document.execCommand('copy');
      }
    }
    btnMpCopyLinkEl.textContent = '✅ Kopyalandı!';
    showMpToast('🔗 Davet linki panoya kopyalandı!');
    setTimeout(() => {
      btnMpCopyLinkEl.textContent = '🔗 Kopyala';
    }, 1800);
  });
}

function handleJoinRoomAction(codeOrUrl) {
  initAudio();
  const name = getCurrentPlayerNameInput();
  const ok = mp.joinRoom(codeOrUrl, name, combat.getActiveDragonId());
  if (ok) {
    // Odaya katılan oyuncu kurucunun tam içine doğmasın diye hafifçe yana kaydır
    dragonRoot.position.x += (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 14);
    dragonRoot.position.y += 6 + Math.random() * 6;
    setPaused(false, true);
  }
}

if (btnMpJoinEl) {
  btnMpJoinEl.addEventListener('click', () => {
    handleJoinRoomAction(mpJoinInputEl ? mpJoinInputEl.value : '');
  });
}
if (mpJoinInputEl) {
  mpJoinInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleJoinRoomAction(mpJoinInputEl.value);
  });
}
if (btnMpLeaveEl) {
  btnMpLeaveEl.addEventListener('click', () => {
    mp.disconnect();
    combat.clearRemotePlayers();
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {}
    showMpToast('Odadan ayrıldın (Tek oyunculu mod).');
  });
}

// URL'de ?room=KOD davet linki varsa anında davet karşılamasını aç!
const urlInviteCode = getInviteRoomFromUrl();
if (urlInviteCode) {
  if (mpJoinInputEl) mpJoinInputEl.value = urlInviteCode;
  if (mpInviteBannerEl) mpInviteBannerEl.style.display = 'flex';
  if (mpInviteBannerTitleEl) mpInviteBannerTitleEl.textContent = `${urlInviteCode} Odasına Davet Edildin!`;
  if (btnMpAcceptInviteEl) {
    btnMpAcceptInviteEl.addEventListener('click', () => handleJoinRoomAction(urlInviteCode));
  }
  setPaused(true);
  setPauseView('multiplayer');
}

// --- 6. KLAVYE VE MENÜ BUTON KONTROLLERİ ---
const keys = {};
const humanInputSource = createHumanInputSource(keys);
const emptyInputSource = createEmptyInputSource();
dragonSys.setInputSource(humanInputSource);
const playerActor = wrapLocalPlayerAsActor({
  id: 'player',
  dragonSys,
  combat,
  inputSource: humanInputSource
});
let isKeyFDown = false;
let isLeftFireDown = false;

function syncFireInputState() {
  const wasDown = !!keys.KeyF;
  const nowDown = isKeyFDown || isLeftFireDown;
  keys.KeyF = nowDown;
  if (!wasDown && nowDown) {
    if (!flight.controlLocked) combat.handleFirePress();
  } else if (wasDown && !nowDown) {
    if (!isPaused) combat.handleFireRelease();
  }
}

function clearAllKeys() {
  isKeyFDown = false;
  isLeftFireDown = false;
  if (keys.KeyF) {
    keys.KeyF = false;
    combat.handleFireRelease();
  }
  isAiming = false;
  isLeftDragging = false;
  aimState.active = false;
  aimState.isZooming = false;
  Object.keys(keys).forEach((k) => {
    keys[k] = false;
  });
  syncCrosshairUi();
}

// --- OYUN İÇİ TUŞ KİLİDİ (Opera / Chrome Tam Ekran Kısayol Engelleme) ---
const GAME_LOCKED_CODES = [
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyC',
  'KeyT', 'KeyH', 'KeyM', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight'
];

async function lockKeyboardIfSupported() {
  try {
    if (navigator.keyboard && typeof navigator.keyboard.lock === 'function') {
      await navigator.keyboard.lock(GAME_LOCKED_CODES);
    }
  } catch (err) {}
}

function unlockKeyboardIfSupported() {
  try {
    if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') {
      navigator.keyboard.unlock();
    }
  } catch (err) {}
}

document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) {
    lockKeyboardIfSupported();
  } else {
    unlockKeyboardIfSupported();
  }
});

window.addEventListener('keydown', (e) => {
  const activeTag = document.activeElement && document.activeElement.tagName;
  const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';

  if (e.code === 'Escape') {
    if (e.repeat) return;
    if (isTyping && document.activeElement) document.activeElement.blur();
    if (isPaused) {
      if (currentPauseView !== 'main') {
        setPauseView('main');
      } else {
        setPaused(false);
      }
    } else {
      setPaused(true);
    }
    return;
  }

  if (isPaused || isTyping) return;

  // F11 dışındaki tüm oyun ve Ctrl/Alt kombinasyonlarının Opera kısayolu açmasını engelle
  if (e.code !== 'F11') {
    e.preventDefault();
  }

  initAudio();

  // Sağ tık ile eşzamanlı F basışlarında olayı kaçırmamak için durum tabanlı yakalama
  if (e.code === 'F3') {
    e.preventDefault();
    perfMonitor.toggle();
    return;
  }
  if (e.code === 'F4') {
    e.preventDefault();
    combat.toggleTestTargets();
    return;
  }
  if (e.code === 'F5') {
    e.preventDefault();
    combat.summonTestTargetsInFront();
    return;
  }
  if (e.code === 'F6') {
    e.preventDefault();
    if (combat.triggerSelfShockTest) combat.triggerSelfShockTest();
    return;
  }

  if (e.code === 'KeyF') {
    if (!isKeyFDown) {
      isKeyFDown = true;
      syncFireInputState();
    }
    return;
  }

  const wasDown = !!keys[e.code];
  keys[e.code] = true;
  if (wasDown || e.repeat) return;

  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
    const slotNum = Number(e.code.replace('Digit', ''));
    const slotEl = document.getElementById(`slot-${slotNum}`);
    if (!flight.controlLocked && slotEl && slotEl.style.display !== 'none') {
      combat.selectAbility(slotNum);
    }
  } else if (e.code === 'Space') {
    if (flight.controlLocked) return;
    if (flight.mode === 'grounded') {
      dragonSys.triggerInstantTakeoff();
    } else {
      flight.flapBoost = Math.min(1.2, flight.flapBoost + 0.85);
    }
  } else if (e.code === 'KeyC') {
    if (flight.controlLocked) return;
    dragonSys.tryCloseRangeLanding();
  } else if (e.code === 'KeyG') {
    if (flight.controlLocked) return;
    if (flight.mode === 'airborne') {
      flight.hoverMode = !flight.hoverMode;
    }
  } else if (e.code === 'KeyT') {
    if (!mapManager.usesCustomAtmosphere()) {
      envSys.cycleTimeMode();
      syncEnvAndSettingsUi();
      broadcastHostEnvIfHost();
    }
  } else if (e.code === 'KeyH') {
    if (!mapManager.usesCustomAtmosphere()) {
      envSys.cycleWeatherMode();
      syncEnvAndSettingsUi();
      broadcastHostEnvIfHost();
    }
  } else if (e.code === 'KeyM') {
    audio.muted = !audio.muted;
    if (audio.muted) silenceAllAudio();
    syncEnvAndSettingsUi();
  }
}, { passive: false });

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyF') {
    if (isKeyFDown) {
      isKeyFDown = false;
      syncFireInputState();
    }
    return;
  }
  keys[e.code] = false;
});

window.addEventListener('blur', clearAllKeys);

// Sağ Üst Dünya Ayarları Menüsü
if (btnWorldMenuEl) {
  btnWorldMenuEl.addEventListener('click', (e) => {
    e.stopPropagation();
    setWorldMenuOpen(!isWorldMenuOpen);
    btnWorldMenuEl.blur();
  });
}
if (btnWorldTimeEl) {
  btnWorldTimeEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!mapManager.usesCustomAtmosphere()) {
      envSys.cycleTimeMode();
      syncEnvAndSettingsUi();
      broadcastHostEnvIfHost();
    }
    btnWorldTimeEl.blur();
  });
}
if (btnWorldWeatherEl) {
  btnWorldWeatherEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!mapManager.usesCustomAtmosphere()) {
      envSys.cycleWeatherMode();
      syncEnvAndSettingsUi();
      broadcastHostEnvIfHost();
    }
    btnWorldWeatherEl.blur();
  });
}

// HUD & ESC Menü buton tıklamaları
if (combat.slot1El) combat.slot1El.addEventListener('click', () => combat.selectAbility(1));
if (combat.slot2El) combat.slot2El.addEventListener('click', () => combat.selectAbility(2));
if (combat.slot3El) combat.slot3El.addEventListener('click', () => combat.selectAbility(3));
if (combat.slot4El) combat.slot4El.addEventListener('click', () => combat.selectAbility(4));
if (btnPauseEl) btnPauseEl.addEventListener('click', () => setPaused(true));
if (btnResumeEl) btnResumeEl.addEventListener('click', () => setPaused(false, true));
if (btnOpenDragonsEl) btnOpenDragonsEl.addEventListener('click', () => setPauseView('dragons'));
if (btnOpenMapsEl) btnOpenMapsEl.addEventListener('click', () => setPauseView('maps'));
if (btnOpenSettingsEl) btnOpenSettingsEl.addEventListener('click', () => setPauseView('settings'));
if (btnBackFromDragonsEl) btnBackFromDragonsEl.addEventListener('click', () => setPauseView('main'));
if (btnBackFromMapsEl) btnBackFromMapsEl.addEventListener('click', () => setPauseView('main'));
if (btnBackFromSettingsEl) btnBackFromSettingsEl.addEventListener('click', () => setPauseView('main'));

// ESC -> Ayarlar -> Oyun Sekmesi Butonları
if (btnCrosshairEl) {
  btnCrosshairEl.addEventListener('click', () => {
    userSettings.crosshairEnabled = !userSettings.crosshairEnabled;
    syncEnvAndSettingsUi();
  });
}
if (btnAimModeEl) {
  btnAimModeEl.addEventListener('click', () => {
    userSettings.aimToggleMode = !userSettings.aimToggleMode;
    syncEnvAndSettingsUi();
  });
}
if (btnPointerLockEl) {
  btnPointerLockEl.addEventListener('click', () => {
    userSettings.pointerLockEnabled = !userSettings.pointerLockEnabled;
    if (!userSettings.pointerLockEnabled) {
      exitPointerLockSafe();
    }
    syncEnvAndSettingsUi();
  });
}
if (btnMuteEl) {
  btnMuteEl.addEventListener('click', () => {
    initAudio();
    audio.muted = !audio.muted;
    if (audio.muted) silenceAllAudio();
    syncEnvAndSettingsUi();
  });
}
if (btnGraphicsQualityEl) {
  btnGraphicsQualityEl.addEventListener('click', () => {
    cycleGraphicsQuality(renderer);
    syncEnvAndSettingsUi();
  });
}
if (btnChargeBarEl) {
  btnChargeBarEl.addEventListener('click', () => {
    userSettings.chargeBarEnabled = !userSettings.chargeBarEnabled;
    syncEnvAndSettingsUi();
  });
}

// --- 7. SERBEST KAMERA + SAĞ TIK NİŞAN (AIM) KAMERASI + DUVAR KORUMASI ---
let freeYawOffset = 0.0;
let freeLookPitch = -0.14;
let camDistance = CAMERA_TUNING.defaultDistance;
let aimYaw = 0.0;
let aimPitch = 0.0;
let aimCamBlend = 0.0;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function enterAimMode() {
  if (isAiming) return;
  isAiming = true;
  aimYaw = THREE.MathUtils.clamp(wrapAngle(freeYawOffset), -AIM_LIMITS.maxYaw, AIM_LIMITS.maxYaw);
  aimPitch = THREE.MathUtils.clamp(
    freeLookPitch - flight.pitch,
    AIM_LIMITS.maxPitchDown,
    AIM_LIMITS.maxPitchUp
  );
  aimState.active = true;
  aimState.targetYaw = aimYaw;
  aimState.targetPitch = aimPitch;
  syncCrosshairUi();
}

function exitAimMode() {
  if (!isAiming) return;
  isAiming = false;
  freeYawOffset = aimYaw;
  freeLookPitch = THREE.MathUtils.clamp(flight.pitch + aimPitch, -0.78, 0.72);
  aimState.active = false;
  syncCrosshairUi();
}

renderer.domElement.addEventListener('mousedown', (e) => {
  if (isPaused) return;
  initAudio();

  if (e.button === 2) {
    e.preventDefault();
  }
  if (isWorldMenuOpen) {
    setWorldMenuOpen(false);
  }
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }

  const hadPointerLock = isPointerLocked;
  if (userSettings.pointerLockEnabled && !isPointerLocked) {
    requestPointerLockSafe();
  }

  if (e.button === 2) {
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (combat.shouldSuppressRightClickZoom && combat.shouldSuppressRightClickZoom()) {
      if (isAiming) exitAimMode();
    } else if (userSettings.aimToggleMode) {
      if (isAiming) exitAimMode();
      else enterAimMode();
    } else {
      enterAimMode();
    }
    combat.handleRightClickPress();
  } else if (e.button === 0) {
    isLeftDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    // Sol tık F tuşu ile aynı işlevi görür (Pointer Lock ilk odak tıklamasında kazara ateş etmez)
    if (hadPointerLock || !userSettings.pointerLockEnabled) {
      isLeftFireDown = true;
      syncFireInputState();
    }
  }
});

window.addEventListener('mousemove', (e) => {
  if (isPaused) return;

  if (!userSettings.aimToggleMode && isAiming && (e.buttons & 2) === 0) {
    exitAimMode();
  }
  if (!isPointerLocked && isLeftDragging && (e.buttons & 1) === 0) {
    isLeftDragging = false;
  }

  let dx = 0;
  let dy = 0;
  if (isPointerLocked) {
    dx = e.movementX || 0;
    dy = e.movementY || 0;
  } else if (isAiming || isLeftDragging) {
    dx = e.clientX - lastMouseX;
    dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  } else {
    return;
  }

  if (isAiming) {
    const sens = CAMERA_TUNING.aimSensitivity;
    const effMaxYaw = aimState.maxYawOverride !== null && aimState.maxYawOverride !== undefined
      ? aimState.maxYawOverride
      : AIM_LIMITS.maxYaw;
    const effMaxPitchUp = aimState.maxPitchUpOverride !== null && aimState.maxPitchUpOverride !== undefined
      ? aimState.maxPitchUpOverride
      : AIM_LIMITS.maxPitchUp;
    const effMaxPitchDown = aimState.maxPitchDownOverride !== null && aimState.maxPitchDownOverride !== undefined
      ? aimState.maxPitchDownOverride
      : AIM_LIMITS.maxPitchDown;
    aimYaw = THREE.MathUtils.clamp(aimYaw - dx * sens, -effMaxYaw, effMaxYaw);
    aimPitch = THREE.MathUtils.clamp(
      aimPitch - dy * sens,
      effMaxPitchDown,
      effMaxPitchUp
    );
  } else {
    const sens = CAMERA_TUNING.freeSensitivity;
    freeYawOffset = wrapAngle(freeYawOffset - dx * sens);
    freeLookPitch = THREE.MathUtils.clamp(freeLookPitch - dy * sens, -0.82, 0.72);
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) {
    if (!isPaused) {
      combat.handleRightClickRelease();
    }
    if (!userSettings.aimToggleMode) {
      exitAimMode();
    }
  } else if (e.button === 0) {
    isLeftDragging = false;
    if (isLeftFireDown) {
      isLeftFireDown = false;
      syncFireInputState();
    }
  }
});

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    if (isPaused) return;
    camDistance = THREE.MathUtils.clamp(
      camDistance + e.deltaY * 0.015,
      CAMERA_TUNING.minDistance,
      CAMERA_TUNING.maxDistance
    );
  },
  { passive: true }
);

window.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

const worldUpVec = new THREE.Vector3(0, 1, 0);
const tmpHeadWorldPos = new THREE.Vector3();
const tmpAimLookDir = new THREE.Vector3();
const tmpAimRightVec = new THREE.Vector3();
const tmpFreeDesiredPos = new THREE.Vector3();
const tmpFreeLookTarget = new THREE.Vector3();
const tmpAimDesiredPos = new THREE.Vector3();
const tmpAimLookTarget = new THREE.Vector3();
const tmpFinalCamPos = new THREE.Vector3();
const tmpFinalLookTarget = new THREE.Vector3();
const tmpPivotPos = new THREE.Vector3();
const tmpRayProbe = new THREE.Vector3();
const smoothCamPos = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();
let camInitialized = false;

function updateAimTargetPoint(camPos, lookDir) {
  const maxDist = CAMERA_TUNING.aimRayMaxDist;
  for (let d = 8.0; d <= maxDist; d += 2.2) {
    tmpRayProbe.copy(camPos).addScaledVector(lookDir, d);
    const hit = mapManager.checkAttackSurfaceHit(tmpRayProbe.x, tmpRayProbe.y, tmpRayProbe.z, 0.85);
    if (hit.hit) {
      aimState.targetWorldPoint.set(tmpRayProbe.x, hit.y, tmpRayProbe.z);
      aimState.hasTargetPoint = true;
      return;
    }
  }
  aimState.targetWorldPoint.copy(camPos).addScaledVector(lookDir, maxDist);
  aimState.hasTargetPoint = true;
}

function updateCamera(dt, elapsed) {
  const targetBlend = isAiming ? 1.0 : 0.0;
  aimCamBlend = THREE.MathUtils.lerp(aimCamBlend, targetBlend, 1.0 - Math.exp(-dt * CAMERA_TUNING.aimBlendSpeed));

  // Rüzgar 2 dalış kalkanı dinamik FOV genişlemesi + nişan zoom harmanı
  const fovBoost = visualState && visualState.cameraFx ? visualState.cameraFx.fovBoost || 0.0 : 0.0;
  const targetFov = THREE.MathUtils.lerp(
    CAMERA_TUNING.baseFov + fovBoost,
    CAMERA_TUNING.aimFov + fovBoost * 0.45,
    aimCamBlend
  );
  if (Math.abs(camera.fov - targetFov) > 0.02) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }

  // 1) Serbest Kamera Konumu (Normal Uçuş / 360° Bakış)
  const freeWorldYaw = flight.yaw + freeYawOffset;
  const freeWorldPitch = THREE.MathUtils.clamp(freeLookPitch, -0.82, 0.72);
  const speedStretch = flight.isGrounded ? 0.0 : THREE.MathUtils.clamp((flight.speed - 32) * 0.09, 0, 5.5);
  const camDistBoost = visualState && visualState.cameraFx ? visualState.cameraFx.distBoost || 0.0 : 0.0;
  const dist = camDistance + speedStretch + camDistBoost;

  const freeCosP = Math.cos(freeWorldPitch);
  const freeLookX = Math.sin(freeWorldYaw) * freeCosP;
  const freeLookY = Math.sin(freeWorldPitch);
  const freeLookZ = Math.cos(freeWorldYaw) * freeCosP;

  tmpFreeDesiredPos.set(
    dragonRoot.position.x - freeLookX * dist,
    dragonRoot.position.y + 4.2 - freeLookY * dist,
    dragonRoot.position.z - freeLookZ * dist
  );
  tmpFreeLookTarget.set(
    dragonRoot.position.x + freeLookX * 14.0,
    dragonRoot.position.y + 1.8 + freeLookY * 14.0,
    dragonRoot.position.z + freeLookZ * 14.0
  );

  // 2) Nişan (Aim) Kamerası — Ejderhanın Kafasına Yakın Omuz Açısı
  dragonRoot.updateMatrixWorld(true);
  rig.headGroup.getWorldPosition(tmpHeadWorldPos);

  const worldAimYaw = flight.yaw + aimYaw;
  const worldAimPitch = THREE.MathUtils.clamp(flight.pitch + aimPitch, -1.36, 1.15);
  const aimCosP = Math.cos(worldAimPitch);
  tmpAimLookDir.set(
    Math.sin(worldAimYaw) * aimCosP,
    Math.sin(worldAimPitch),
    Math.cos(worldAimYaw) * aimCosP
  ).normalize();

  tmpAimRightVec.crossVectors(tmpAimLookDir, worldUpVec);
  if (tmpAimRightVec.lengthSq() < 0.0001) {
    tmpAimRightVec.set(1, 0, 0);
  } else {
    tmpAimRightVec.normalize();
  }

  // Alev Oku (fireBowPull) sırasında Third-Person Shooter omuz üstü açısı: okun hafifçe sağından ve biraz geriden zoom!
  const bowPullCam = visualState ? THREE.MathUtils.clamp(visualState.fireBowPull || 0.0, 0, 1) : 0.0;
  const effAimDist = CAMERA_TUNING.aimDistance + bowPullCam * 4.8;
  const effAimRight = CAMERA_TUNING.aimShoulderRight + bowPullCam * 3.4;
  const effAimUp = CAMERA_TUNING.aimHeadUp - bowPullCam * 0.45;

  tmpAimDesiredPos
    .copy(tmpHeadWorldPos)
    .addScaledVector(tmpAimLookDir, -effAimDist)
    .addScaledVector(tmpAimRightVec, effAimRight);
  tmpAimDesiredPos.y += effAimUp;

  tmpAimLookTarget.copy(tmpAimDesiredPos).addScaledVector(tmpAimLookDir, 150.0);

  // 3) Serbest ve Nişan Kameralarını Yumuşak Harmanla
  tmpFinalCamPos.lerpVectors(tmpFreeDesiredPos, tmpAimDesiredPos, aimCamBlend);
  tmpFinalLookTarget.lerpVectors(tmpFreeLookTarget, tmpAimLookTarget, aimCamBlend);

  // Kamera duvar koruması (pull-in): Dağ yamacı, mağara veya kaya duvarı araya girerse kamerayı yaklaştır
  // Zoom (sağ tık) sırasında pivot kafa/omuz yakınına kayar; böylece kaya arkasında kamera ejderhanın sırtına gömülmez
  tmpPivotPos.set(
    THREE.MathUtils.lerp(dragonRoot.position.x, tmpHeadWorldPos.x + tmpAimRightVec.x * 1.1, aimCamBlend),
    THREE.MathUtils.lerp(dragonRoot.position.y + 2.0, tmpHeadWorldPos.y + 1.2, aimCamBlend),
    THREE.MathUtils.lerp(dragonRoot.position.z, tmpHeadWorldPos.z + tmpAimRightVec.z * 1.1, aimCamBlend)
  );
  mapManager.clipCameraRay(tmpPivotPos, tmpFinalCamPos, 2.2);
if (!mapManager.usesCustomAtmosphere()) {
    const groundAtCam = Math.max(0.0, mapManager.getTerrainHeight(tmpFinalCamPos.x, tmpFinalCamPos.z));
    tmpFinalCamPos.y = Math.max(tmpFinalCamPos.y, groundAtCam + 2.1);
  }
  const followSpeed = THREE.MathUtils.lerp(
    CAMERA_TUNING.freeFollowSpeed,
    CAMERA_TUNING.aimFollowSpeed,
    aimCamBlend
  );

  if (!camInitialized || !Number.isFinite(smoothCamPos.x) || !Number.isFinite(smoothCamPos.y) || !Number.isFinite(smoothCamPos.z)) {
    smoothCamPos.copy(tmpFinalCamPos);
    camLookTarget.copy(tmpFinalLookTarget);
    camInitialized = true;
  } else {
    const k = 1.0 - Math.exp(-dt * followSpeed);
    smoothCamPos.lerp(tmpFinalCamPos, k);
    camLookTarget.lerp(tmpFinalLookTarget, 1.0 - Math.exp(-dt * (followSpeed + 3.5)));
  }

  // Dalış hızlanması & darbe kamera titremesi (hitShake her ejderhada otomatik 0'a sönümlenir — takılı kalmaz!)
  camera.position.copy(smoothCamPos);
  let shakeAmt = 0.0;
  if (visualState && visualState.cameraFx) {
    if (visualState.cameraFx.hitShake > 0) {
      visualState.cameraFx.hitShake *= Math.exp(-dt * 9.5);
      if (visualState.cameraFx.hitShake < 0.003) visualState.cameraFx.hitShake = 0.0;
    }
    shakeAmt = (visualState.cameraFx.shakeIntensity || 0.0) + (visualState.cameraFx.hitShake || 0.0);
  }
  if (shakeAmt > 0.004) {
    camera.position.x += Math.sin(elapsed * 47.0) * shakeAmt;
    camera.position.y += Math.cos(elapsed * 53.0) * shakeAmt * 0.85;
    camera.position.z += Math.sin(elapsed * 41.0 + 1.3) * shakeAmt * 0.7;
  }

  camera.lookAt(camLookTarget);

  // 4) Nişan Durumunu ve Paralaksız 3D Hedef Noktasını Güncelle
  // Sağ tık artık yalnızca kamera yakınlaştırma (zoom); kafa takibi ve F / Sol Tık ile ateş her zaman aktif
  aimState.active = !isPaused;
  aimState.isZooming = !isPaused && isAiming;
  const effAimMaxYaw = aimState.maxYawOverride !== null && aimState.maxYawOverride !== undefined
    ? aimState.maxYawOverride
    : AIM_LIMITS.maxYaw;
  const effAimMaxPitchUp = aimState.maxPitchUpOverride !== null && aimState.maxPitchUpOverride !== undefined
    ? aimState.maxPitchUpOverride
    : AIM_LIMITS.maxPitchUp;
  const effAimMaxPitchDown = aimState.maxPitchDownOverride !== null && aimState.maxPitchDownOverride !== undefined
    ? aimState.maxPitchDownOverride
    : AIM_LIMITS.maxPitchDown;
  if (isAiming) {
    aimYaw = THREE.MathUtils.clamp(aimYaw, -effAimMaxYaw, effAimMaxYaw);
    aimPitch = THREE.MathUtils.clamp(aimPitch, effAimMaxPitchDown, effAimMaxPitchUp);
    aimState.targetYaw = aimYaw;
    aimState.targetPitch = aimPitch;
  } else {
    aimState.targetYaw = THREE.MathUtils.clamp(wrapAngle(freeYawOffset), -effAimMaxYaw, effAimMaxYaw);
    aimState.targetPitch = THREE.MathUtils.clamp(
      freeLookPitch - flight.pitch,
      effAimMaxPitchDown,
      effAimMaxPitchUp
    );
  }
  if (!isPaused) {
    tmpAimLookDir.subVectors(camLookTarget, smoothCamPos).normalize();
    updateAimTargetPoint(smoothCamPos, tmpAimLookDir);
  } else {
    aimState.hasTargetPoint = false;
  }
}

// --- 8. ORTAM SESLERİ (RÜZGAR VE YÜZEYE DUYARLI YAĞMUR) ---
function updateAmbientAudio() {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const t = audio.ctx.currentTime;

  const spdNorm = THREE.MathUtils.clamp(flight.speed / 85, 0, 1);
  if (audio.windFilter && audio.windGain) {
    audio.windFilter.frequency.setTargetAtTime(140 + spdNorm * 280, t, 0.12);
    const windVol = (flight.isGrounded ? 0.012 : 0.022 + spdNorm * 0.048) * envState.windSpeed;
    audio.windGain.gain.setTargetAtTime(Math.min(0.085, windVol), t, 0.12);
  }

  if (audio.rainBodyGain && audio.rainSurfaceGain) {
    const rain = mapManager.usesCustomAtmosphere() ? 0 : envState.rainIntensity;
    if (rain > 0) {
      const groundH = Math.max(0, mapManager.getTerrainHeight(dragonRoot.position.x, dragonRoot.position.z));
      const altAboveSurface = Math.max(0, dragonRoot.position.y - groundH);
      const surfaceProx = 1.0 - THREE.MathUtils.clamp(altAboveSurface / 55.0, 0, 1);

      audio.rainBodyGain.gain.setTargetAtTime(rain * 0.036, t, 0.15);
      audio.rainSurfaceGain.gain.setTargetAtTime(rain * surfaceProx * 0.042, t, 0.15);
    } else {
      audio.rainBodyGain.gain.setTargetAtTime(0.0, t, 0.15);
      audio.rainSurfaceGain.gain.setTargetAtTime(0.0, t, 0.15);
    }
  }
}

// --- 9. ANA OYUN DÖNGÜSÜ ---
const clock = new THREE.Clock();
let elapsed = 0;
let hudTickTimer = 0;
let pauseNeedsRender = false;
let lowFpsAccum = 0;
let lowFpsCooldown = 5.0; // İlk 5 sn yükleme ısınması boyunca otomatik düşürme yapma

const EMPTY_KEYS = {};

function animate() {
  requestAnimationFrame(animate);

  const unClampedDt = clock.getDelta();
  const rawDt = Math.min(unClampedDt, 0.05);
  const mpOnline = mp.isConnected();

  if (isPaused && !mpOnline) {
    // Tek oyunculu duraklatma menüsündeyken her kare 3D sahneyi yeniden çizme -> ESC açılışı anlık, sıfır GPU yükü!
    if (pauseNeedsRender) {
      postAtmo.render();
      pauseNeedsRender = false;
    }
    return;
  }

  const dt = rawDt;
  elapsed += dt;
  const activeKeys = isPaused || combat.isLocalRespawning() ? EMPTY_KEYS : keys;
  const activeFlightInput = isPaused || combat.isLocalRespawning()
    ? emptyInputSource.sample()
    : playerActor.getInputSource().sample(dt, elapsed);

  if (!combat.isLocalRespawning()) {
    dragonSys.updateDragon(dt, elapsed, activeFlightInput);
  }
  updateCamera(dt, elapsed);
  camera.updateMatrixWorld();
  updateAudioListener(camera, dt);
  combat.updateCombat(dt, elapsed, activeKeys, camera);

  if (mpOnline) {
    mp.sendPlayerState(dt, () => combat.buildLocalNetworkSnapshot(mp.getLocalName()));
  }

  // Özel atmosferli haritalarda (Dikey Dağ) Boğaz hava/gökyüzü güncellemesini atla
  if (!mapManager.usesCustomAtmosphere()) {
    envSys.update(dt, elapsed, dragonRoot.position);
  }
  mapManager.update(dt, elapsed, camera.position);
  decals.update(dt, elapsed);
  updateAmbientAudio();

  hudTickTimer += dt;
  if (hudTickTimer >= 0.12) {
    hudTickTimer = 0;
    if (hudLocationEl) {
      hudLocationEl.textContent = mapManager.getLocationName(
        dragonRoot.position.x,
        dragonRoot.position.z,
        dragonRoot.position.y
      );
    }
    if (hudSpeedEl) {
      hudSpeedEl.textContent = `${Math.round(flight.speed * 3.6)} km/s`;
    }
    if (hudAltEl) {
      hudAltEl.textContent = `${Math.max(0, Math.round(dragonRoot.position.y))} m`;
    }
    if (hudModeEl) {
      if (flight.isGrounded) {
        hudModeEl.textContent = flight.isSliding ? 'Kayma' : 'Yerde';
      } else {
        hudModeEl.textContent = flight.hoverMode ? 'Süzülme (Hover)' : 'Uçuş';
      }
    }
  }

  // Aşama 2: PMREM ortam yansıması (yalnızca bölge/mod değişince yeniden üretilir) + Sıcak Atmosferik Sis (Aerial Perspective)
  const atmoSnap = mapManager.usesCustomAtmosphere()
    ? mapManager.getAtmosphereSnapshot()
    : envSys.getAtmosphereSnapshot();
  if (atmoSnap) {
    postAtmo.rebuildEnvironmentMap(atmoSnap);
    postAtmo.updateAerialUniforms(atmoSnap.sunDir, atmoSnap.aerialColor, atmoSnap.aerialStrength);
  }

  postAtmo.render();
  perfMonitor.update(dt);
  debugBridge.update(unClampedDt);

  // Sürekli düşük FPS (< 18 FPS, 4 sn boyunca, sekme görünürken) algılanırsa grafik profilini otomatik hafiflet
  if (!isPaused && !document.hidden) {
    if (lowFpsCooldown > 0) {
      lowFpsCooldown -= dt;
    } else if (unClampedDt > 0.055) {
      lowFpsAccum += Math.min(unClampedDt, 0.25);
      if (lowFpsAccum >= 4.0) {
        lowFpsAccum = 0;
        lowFpsCooldown = 8.0;
        const nextCfg = stepDownQualityForLowFps(renderer);
        if (nextCfg) {
          syncEnvAndSettingsUi();
          showMpToast(`⚡ Düşük FPS algılandı — Grafik: ${nextCfg.label}`);
        }
      }
    } else {
      lowFpsAccum = Math.max(0, lowFpsAccum - dt * 1.5);
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyRendererGraphics(renderer);
  renderer.setSize(window.innerWidth, window.innerHeight);
  postAtmo.resize();
  if (isPaused) pauseNeedsRender = true;
});

const debugBridge = attachAdminDebugBridge({
  renderer,
  scene,
  camera,
  dragonSys,
  playerActor,
  combat,
  mapManager,
  mp,
  getIsPaused: () => isPaused,
  setPaused,
  switchMapWithTransition,
  syncEnvAndSettingsUi
});

animate();
