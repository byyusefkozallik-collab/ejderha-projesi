import * as THREE from 'three';
import { initAudio, playSteamSound, silenceAllAudio, playChargeMilestoneCue } from '../core/audio.js';
import { emitEvent, onEvent, emitWorldImpact, WORLD_EVENTS } from '../core/events.js';
import { COMBAT_CONFIG } from '../core/combatConfig.js';
import { createCombatEntity, STATUS_REGISTRY, registerStatusEffect } from '../core/combatStatus.js';
import { createRemoteDragonAvatar } from './dragonBase.js';
import { createRemoteVfxSystem } from '../net/remoteVfx.js';

const MAX_TARGET_EXT_SPEED = 30.0;

export function createCombatCore(scene, mapManager, envSys, dragonSys, dragonRegistry) {
  const { dragonRoot, mouthAnchor, mouthChargeCore, mouthLight, aimState } = dragonSys;

  // HUD Referansları (Genişletilebilir 4 Yetenek Slotu)
  const slot1El = document.getElementById('slot-1');
  const slot2El = document.getElementById('slot-2');
  const slot3El = document.getElementById('slot-3');
  const slot4El = document.getElementById('slot-4');
  const slot1IconEl = slot1El.querySelector('.ability-icon');
  const slot1NameEl = slot1El.querySelector('.ability-name');
  const slot2IconEl = slot2El.querySelector('.ability-icon');
  const slot2NameEl = slot2El.querySelector('.ability-name');
  const slot3IconEl = slot3El ? slot3El.querySelector('.ability-icon') : null;
  const slot3NameEl = slot3El ? slot3El.querySelector('.ability-name') : null;
  const slot4IconEl = slot4El ? slot4El.querySelector('.ability-icon') : null;
  const slot4NameEl = slot4El ? slot4El.querySelector('.ability-name') : null;
  const slot1CdBar = document.getElementById('slot-1-cd-bar');
  const slot1CdFill = document.getElementById('slot-1-cd-fill');
  const slot3CdBar = document.getElementById('slot-3-cd-bar');
  const slot3CdFill = document.getElementById('slot-3-cd-fill');
  const slot4CdBar = document.getElementById('slot-4-cd-bar');
  const slot4CdFill = document.getElementById('slot-4-cd-fill');

  const chargeBarEl = document.getElementById('dragon-charge-bar');
  const chargeLabelEl = document.getElementById('charge-label');
  const chargeMultEl = document.getElementById('charge-mult');
  const chargeFillEl = document.getElementById('charge-fill');
  const chargeThresholdEl = document.getElementById('charge-threshold');
  const combatOverlayEl = document.getElementById('combat-overlay');
  const playerHpWrapEl = document.getElementById('player-hp-wrap');
  const playerHpFillEl = document.getElementById('player-hp-fill');
  const playerHpDelayEl = document.getElementById('player-hp-delay');
  const playerHpTextEl = document.getElementById('player-hp-text');
  const playerHpLabelEl = document.querySelector('.player-hp-label');
  const playerMeterRowEl = document.getElementById('player-meter-row');
  const playerStatusRowEl = document.getElementById('player-status-row');

  const ELEMENT_POPUP_COLORS = {
    fire: '#fb923c',
    frost: '#38bdf8',
    lightning: '#facc15',
    venom: '#84cc16',
    wind: '#e0f2fe',
    neutral: '#f8fafc'
  };

  // Oyuncu ejderhası için ortak CombatEntity (ileride multiplayer & çevre hasarlarına hazır)
  const playerEntity = createCombatEntity({
    id: 'player',
    name: 'Ejderha',
    maxHp: COMBAT_CONFIG.hp.playerMaxHp,
    radius: 3.0,
    pos: dragonRoot.position,
    isPlayer: true
  });

  // Yüzen hasar sayıları (Floating Damage Popups)
  const damagePopups = [];
  function spawnDamagePopup(worldPos, finalDamage, mult, element = 'neutral', tag = '', isDot = false) {
    if (!combatOverlayEl || finalDamage <= 0) return;
    const el = document.createElement('div');
    const boosted = !isDot && mult >= 1.2;
    el.className = `dmg-popup${isDot ? ' is-dot' : ''}${boosted ? ' is-boosted' : ''}`;
    el.style.color = ELEMENT_POPUP_COLORS[element] || ELEMENT_POPUP_COLORS.neutral;
    const multTxt = !isDot && Math.abs(mult - 1.0) >= 0.05 ? ` x${mult.toFixed(2)}` : '';
    const tagTxt = tag ? `${tag} ` : '';
    el.textContent = `${tagTxt}-${finalDamage}${multTxt}`;
    combatOverlayEl.appendChild(el);
    damagePopups.push({
      el,
      pos: worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.8, (Math.random() - 0.5) * 2.2)),
      velY: isDot ? 4.5 : 8.5,
      life: isDot ? 0.72 : 1.05,
      maxLife: isDot ? 0.72 : 1.05
    });
    if (damagePopups.length > 42) {
      const old = damagePopups.shift();
      old.el.remove();
    }
  }

  function renderStatusBadgesHtml(badges) {
    if (!badges || badges.length === 0) return '';
    return badges
      .map((b) => `<span class="status-badge" style="color:${b.color}">${b.icon} ${b.text}</span>`)
      .join('');
  }

  function renderStatusMetersHtml(meters) {
    if (!meters || meters.length === 0) return '';
    return meters
      .map(
        (m) =>
          `<div class="status-meter-wrap${m.active ? ' is-active' : ''}" title="${m.label}">` +
          `<div class="status-meter-track"><div class="status-meter-fill" style="width:${(
            THREE.MathUtils.clamp(m.ratio, 0, 1) * 100
          ).toFixed(1)}%;background:${m.color}"></div></div>` +
          `</div>`
      )
      .join('');
  }

  function updatePlayerHpHud() {
    if (!playerHpFillEl || !playerHpTextEl) return;
    const ratio = THREE.MathUtils.clamp(playerEntity.hp / Math.max(1, playerEntity.maxHp), 0, 1);
    const pct = `${(ratio * 100).toFixed(1)}%`;
    playerHpFillEl.style.width = pct;
    if (playerHpDelayEl) playerHpDelayEl.style.width = pct;
    playerHpTextEl.textContent = `${Math.ceil(playerEntity.hp)} / ${playerEntity.maxHp}`;
    if (ratio > 0.5) {
      playerHpFillEl.style.background = 'linear-gradient(90deg, #16a34a 0%, #4ade80 100%)';
    } else if (ratio > 0.25) {
      playerHpFillEl.style.background = 'linear-gradient(90deg, #d97706 0%, #facc15 100%)';
    } else {
      playerHpFillEl.style.background = 'linear-gradient(90deg, #b91c1c 0%, #f87171 100%)';
    }
    if (playerHpWrapEl) {
      playerHpWrapEl.classList.toggle('control-locked', playerEntity.isControlLocked());
    }
    if (playerMeterRowEl) {
      playerMeterRowEl.innerHTML = renderStatusMetersHtml(playerEntity.getActiveMeters());
    }
    if (playerStatusRowEl) {
      playerStatusRowEl.innerHTML = renderStatusBadgesHtml(playerEntity.getActiveStatusBadges());
    }
  }

  let activeAbility = 1;
  let activeDragonDef = null;
  let activeController = null;
  const controllerCache = new Map();

  // --- ORTAK EFEKT HAVUZLARI (Parçacık, Su Buharı / Köpük, Şarj Kıvılcımları) ---
  const surfaceParticles = [];
  const steamPuffs = [];
  const chargeSparks = [];
  let steamAudioTimer = 0;

  const surfPartGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const steamGeo = new THREE.SphereGeometry(0.95, 8, 8);
  const sparkGeo = new THREE.SphereGeometry(0.14, 5, 5);

  function spawnSurfaceParticles(origin, count, colorHex, speedScale = 1.0, gravity = 24.0) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(surfPartGeo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar((0.6 + Math.random() * 0.9) * speedScale);
      scene.add(mesh);
      surfaceParticles.push({
        mesh,
        mat,
        gravity,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 22 * speedScale,
          (4 + Math.random() * 14) * speedScale,
          (Math.random() - 0.5) * 22 * speedScale
        ),
        life: 1.0
      });
    }
  }

  function spawnWaterSteam(origin, scale = 1.0, count = 6, colorHex = 0xe2e8f0, withSound = false) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(steamGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 3.5 * scale,
        Math.max(0.4, origin.y) + Math.random() * 1.2,
        origin.z + (Math.random() - 0.5) * 3.5 * scale
      );
      mesh.scale.setScalar((0.8 + Math.random() * 0.8) * scale);
      scene.add(mesh);
      steamPuffs.push({
        mesh,
        mat,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 5.2 + Math.random() * 4.5, (Math.random() - 0.5) * 4.5),
        life: 1.0
      });
    }
    if (withSound && steamAudioTimer <= 0) {
      playSteamSound(scale);
      steamAudioTimer = 0.28;
    }
  }

  function spawnInwardSpark(targetPos, colorHex, distMin = 3.0, distSpread = 3.2) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.5) * Math.PI;
    const dist = distMin + Math.random() * distSpread;
    mesh.position.set(
      targetPos.x + Math.cos(theta) * Math.cos(phi) * dist,
      targetPos.y + Math.sin(phi) * dist,
      targetPos.z + Math.sin(theta) * Math.cos(phi) * dist
    );
    scene.add(mesh);
    chargeSparks.push({ mesh, mat, life: 1.0 });
  }

  // --- EVRENSEL TEST HEDEFLERİ (DUMMY) — Her İki Haritada Çalışır (F4 Aç/Kapa, F5 Önüne Çağır/Sıfırla) ---
  let testTargetsActive = true;
  const windTestTargets = [];
  const testSphereGeo = new THREE.SphereGeometry(1.0, 18, 14);
  const testRingGeo = new THREE.TorusGeometry(1.25, 0.06, 8, 24);
  testRingGeo.rotateX(Math.PI / 2);

  function createTargetHpPlateEl(label) {
    if (!combatOverlayEl) return null;
    const plate = document.createElement('div');
    plate.className = 'target-hp-plate';
    plate.innerHTML =
      `<div class="target-hp-title"><span>${label}</span><span class="target-hp-nums">1000/1000</span></div>` +
      `<div class="target-hp-track"><div class="target-hp-fill"></div></div>` +
      `<div class="target-meter-row"></div>` +
      `<div class="target-status-row"></div>`;
    combatOverlayEl.appendChild(plate);
    return {
      root: plate,
      nums: plate.querySelector('.target-hp-nums'),
      fill: plate.querySelector('.target-hp-fill'),
      meters: plate.querySelector('.target-meter-row'),
      statuses: plate.querySelector('.target-status-row')
    };
  }

  function initWindTestTargets() {
    const sp = mapManager.getSpawnPoint();
    const specs = [
      { id: 'dummy_1', label: 'Hedef 1 (Sabit)', ox: -28, oy: -4, oz: -82, radius: 3.8, color: 0x38bdf8, patrol: false },
      { id: 'dummy_2', label: 'Hedef 2 (Sabit)', ox: 26, oy: 4, oz: -115, radius: 4.0, color: 0xf59e0b, patrol: false },
      { id: 'dummy_3', label: 'Hedef 3 (Yüksek)', ox: -8, oy: 24, oz: -98, radius: 4.2, color: 0xa855f7, patrol: false },
      { id: 'dummy_4', label: 'Hedef 4 (Hareketli)', ox: 0, oy: 8, oz: -135, radius: 4.2, color: 0xec4899, patrol: true }
    ];

    specs.forEach((s) => {
      const mat = new THREE.MeshStandardMaterial({
        color: s.color,
        emissive: new THREE.Color(s.color),
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.35
      });
      const mesh = new THREE.Mesh(testSphereGeo, mat);
      mesh.scale.setScalar(s.radius);
      const px = sp.x + s.ox;
      const py = Math.max(12, sp.y + s.oy);
      const pz = sp.z + s.oz;
      mesh.position.set(px, py, pz);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.45
      });
      const ring = new THREE.Mesh(testRingGeo, ringMat);
      mesh.add(ring);
      scene.add(mesh);

      const posVec = new THREE.Vector3(px, py, pz);
      const plate = createTargetHpPlateEl(s.label);

      const targetObj = {
        id: s.id,
        label: s.label,
        mesh,
        mat,
        plate,
        baseColor: s.color,
        radius: s.radius,
        offset: new THREE.Vector3(s.ox, s.oy, s.oz),
        pos: posVec,
        homePos: posVec.clone(),
        patrol: s.patrol,
        patrolAngle: 0.0,
        lockDir: new THREE.Vector3(1, 0, 0),
        shockSparkTimer: 0.0,
        externalVelocity: new THREE.Vector3(),
        flashTimer: 0.0,
        splashCooldown: 0.0,
        wallSlamCooldown: 0.0,
        entity: null
      };

      targetObj.entity = createCombatEntity({
        id: s.id,
        name: s.label,
        maxHp: COMBAT_CONFIG.hp.dummyMaxHp,
        radius: s.radius,
        pos: posVec,
        isPlayer: false,
        onDamage: ({ finalDamage, mult, element, tag, isDot }) => {
          targetObj.flashTimer = isDot ? 0.14 : 0.32;
          spawnDamagePopup(targetObj.pos, finalDamage, mult, element, tag, isDot);
        },
        onDeath: () => {
          spawnSurfaceParticles(targetObj.pos, 18, targetObj.baseColor, 1.35, 16.0);
          targetObj.mesh.visible = false;
          if (targetObj.plate) targetObj.plate.root.style.display = 'none';
        },
        onRespawn: () => {
          targetObj.externalVelocity.set(0, 0, 0);
          targetObj.pos.copy(targetObj.homePos);
          targetObj.mesh.position.copy(targetObj.homePos);
          targetObj.mesh.visible = testTargetsActive;
        }
      });

      windTestTargets.push(targetObj);
    });
  }
  initWindTestTargets();

  function positionTargetsRelativeTo(anchorPos, yaw = Math.PI) {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      const distFwd = Math.abs(t.offset.z);
      const distSide = t.offset.x;
      const nx = anchorPos.x + fwdX * distFwd + rightX * distSide;
      const nz = anchorPos.z + fwdZ * distFwd + rightZ * distSide;
      const groundY = mapManager.getLandingSupportHeight(nx, anchorPos.y + t.offset.y + 8, nz);
      const ny = Math.max(groundY + t.radius + 5.0, anchorPos.y + t.offset.y);

      t.homePos.set(nx, ny, nz);
      t.pos.copy(t.homePos);
      t.externalVelocity.set(0, 0, 0);
      t.entity.resetFull();
      t.mesh.position.copy(t.homePos);
      t.mesh.visible = testTargetsActive;
    }
  }

  function syncForActiveMap() {
    const sp = mapManager.getSpawnPoint();
    positionTargetsRelativeTo(new THREE.Vector3(sp.x, sp.y, sp.z), sp.yaw !== undefined ? sp.yaw : Math.PI);
  }

  function toggleTestTargets() {
    testTargetsActive = !testTargetsActive;
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      t.mesh.visible = testTargetsActive && t.entity.alive;
      if (!testTargetsActive && t.plate) {
        t.plate.root.style.display = 'none';
      }
    }
    return testTargetsActive;
  }

  function summonTestTargetsInFront() {
    testTargetsActive = true;
    positionTargetsRelativeTo(dragonRoot.position, dragonSys.flight.yaw);
  }

  // --- ÇOK OYUNCULU (MULTIPLAYER) UZAK EJDERHA HEDEFLERİ & PvP SENKRONU ---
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
  let localFireHeld = false;
  let localRmbHeld = false;
  let continuousVfxTimer = 0.0;

  function shortestAngleLerp(cur, target, alpha) {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * alpha;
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
        if (!remoteObj.alive) return { finalDamage: 0, mult: 1.0, killed: false };
        const raw = Math.max(0, Math.round(payload && payload.amount ? payload.amount : 0));
        if (raw <= 0) return { finalDamage: 0, mult: 1.0, killed: false };
        const elem = (payload && payload.element) || 'neutral';
        const tag = (payload && payload.tag) || '';
        remoteObj.avatar.triggerHitFlash();
        spawnDamagePopup(remoteObj.pos, raw, 1.0, elem, tag, Boolean(payload && payload.isDot));
        pushHit({ amount: raw, element: elem, tag, isDot: Boolean(payload && payload.isDot) });
        return { finalDamage: raw, mult: 1.0, killed: false };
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
        pushHit({ fx: { acid: dur || 4.0 } });
      },
      applyAcid(dur) {
        pushHit({ fx: { acid: dur || 4.0 } });
      },
      applyAcidSlow(dur) {
        pushHit({ fx: { acidSlow: dur || 3.0 } });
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

    const plate = createTargetHpPlateEl(peer.name || 'Ejderha');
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
    r.targetPos.set(st.x || 0, st.y || 30, st.z || 0);
    if (!r.hasSnapshot) {
      r.pos.copy(r.targetPos);
      r.avatar.root.rotation.set(-(st.p || 0), st.yw || 0, st.rl || 0);
      r.hasSnapshot = true;
    }
    r.targetYaw = st.yw || 0;
    r.targetPitch = st.p || 0;
    r.targetRoll = st.rl || 0;
    r.animState.speed = st.spd || 0;
    r.animState.hoverBlend = st.hb || 0;
    r.animState.grounded = Boolean(st.grd);
    r.animState.sliding = Boolean(st.sl);
    r.animState.locked = Boolean(st.lck);
    r.animState.modelX = st.mX;
    r.animState.modelY = st.mY || 0;

    if (typeof st.hp === 'number') r.hp = st.hp;
    if (typeof st.mhp === 'number') r.maxHp = Math.max(1, st.mhp);
    const prevAlive = r.alive;
    r.alive = st.al !== false;
    r.avatar.root.visible = r.alive;
    if (prevAlive && !r.alive) {
      spawnSurfaceParticles(r.pos, 22, 0xff7b29, 1.45, 16.0);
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

  function updateRemotePlayers(dt, elapsed, camera) {
    const lerpPos = 1.0 - Math.exp(-dt * 14.0);
    const lerpRot = 1.0 - Math.exp(-dt * 16.0);
    remoteTargets.forEach((r) => {
      try {
        // Rüzgar/Buz itme birikimini tek pakette karşı oyuncuya ilet ve sıfırla
        if (r.externalVelocity && r.externalVelocity.lengthSq() > 0.002) {
          if (mpHooks.onSendHit) {
            const ev = r.externalVelocity;
            const len = ev.length();
            if (len > MAX_TARGET_EXT_SPEED) ev.setLength(MAX_TARGET_EXT_SPEED);
            mpHooks.onSendHit({ targetId: r.id, fx: { impulse: [ev.x, ev.y, ev.z] } });
          }
          r.externalVelocity.set(0, 0, 0);
        }

        if (!r.alive) {
          r.avatar.root.visible = false;
          if (r.plate) r.plate.root.style.display = 'none';
          return;
        }
        r.avatar.root.visible = true;
        r.pos.lerp(r.targetPos, lerpPos);
        r.avatar.root.rotation.y = shortestAngleLerp(r.avatar.root.rotation.y, r.targetYaw, lerpRot);
        r.avatar.root.rotation.x = THREE.MathUtils.lerp(r.avatar.root.rotation.x, -r.targetPitch, lerpRot);
        r.avatar.root.rotation.z = THREE.MathUtils.lerp(r.avatar.root.rotation.z, r.targetRoll, lerpRot);
        r.avatar.animate(dt, elapsed, r.animState);

        if (r.plate && camera) {
          tmpProj.set(r.pos.x, r.pos.y + 5.2, r.pos.z).project(camera);
          const distCam = camera.position.distanceTo(r.pos);
          if (tmpProj.z < 1.0 && distCam < 950) {
            const sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
            const sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
            r.plate.root.style.display = 'block';
            r.plate.root.style.left = `${sx}px`;
            r.plate.root.style.top = `${sy}px`;
            const ratio = THREE.MathUtils.clamp(r.hp / Math.max(1, r.maxHp), 0, 1);
            r.plate.fill.style.width = `${(ratio * 100).toFixed(1)}%`;
            r.plate.nums.textContent = `${Math.ceil(r.hp)}/${r.maxHp}`;
            if (r.plate.meters) r.plate.meters.innerHTML = renderStatusMetersHtml(r.syncedMeters);
            r.plate.statuses.innerHTML = renderStatusBadgesHtml(r.syncedBadges);
          } else {
            r.plate.root.style.display = 'none';
          }
        }
      } catch (err) {
        console.error('[MP] updateRemotePlayers error:', err);
      }
    });
  }

  function triggerLocalPlayerRespawnSequence() {
    if (localRespawnTimer > 0) return;
    localRespawnTimer = 4.0;
    cancelActiveAttacksOnPause();
    spawnSurfaceParticles(dragonRoot.position, 26, 0xff6b00, 1.6, 18.0);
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

    if (hitMsg.amount && hitMsg.amount > 0) {
      const res = playerEntity.applyDamage({
        amount: hitMsg.amount,
        element: hitMsg.element || 'neutral',
        tag: hitMsg.tag || '',
        isDot: Boolean(hitMsg.isDot)
      });
      if (res.finalDamage > 0) {
        spawnDamagePopup(dragonRoot.position, res.finalDamage, res.mult, hitMsg.element || 'neutral', hitMsg.tag || '', Boolean(hitMsg.isDot));
        dragonSys.visualState.cameraFx.shakeIntensity = Math.max(dragonSys.visualState.cameraFx.shakeIntensity || 0, 0.35);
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
      if (fx.acid) playerEntity.applyAcid(fx.acid);
      if (fx.acidSlow) playerEntity.applyAcidSlow(fx.acidSlow);
      if (fx.statusId) playerEntity.applyStatus(fx.statusId, fx.statusPayload || {});
      if (Array.isArray(fx.impulse) && fx.impulse.length === 3) {
        dragonSys.applyExternalImpulse(fx.impulse[0], fx.impulse[1], fx.impulse[2]);
      }
    }

    if (!playerEntity.alive) {
      triggerLocalPlayerRespawnSequence();
    }
  }

  function buildLocalNetworkSnapshot(playerName) {
    const st = playerEntity.statuses || {};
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
      dId: activeDragonDef ? activeDragonDef.id : 'fire',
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

  // Tüm yerel dünya patlamalarını (Ateş topu, Yıldırım, Kar Fırtınası, Gaz, Rüzgar Topu) arkadaşlara otomatik yayınla!
  onEvent(WORLD_EVENTS.IMPACT, (ev) => {
    if (!mpHooks.onEmitVfx || !ev || !ev.pos) return;
    mpHooks.onEmitVfx({
      elem: ev.element || (activeDragonDef ? activeDragonDef.id : 'fire'),
      kind: 'burst',
      ox: Math.round(ev.pos.x * 10) / 10,
      oy: Math.round(ev.pos.y * 10) / 10,
      oz: Math.round(ev.pos.z * 10) / 10,
      p: Math.min(2.6, Math.max(0.7, (ev.radius || 8) / 8.0))
    });
  });

  function emitLocalAbilityVfx(triggerKind) {
    if (!mpHooks.onEmitVfx || !activeDragonDef) return;
    const elem = activeDragonDef.id;
    const mouth = getMouthWorldPosition(new THREE.Vector3());
    const dir = getDragonAimDirection(new THREE.Vector3());
    const base = {
      elem,
      ox: Math.round(mouth.x * 10) / 10,
      oy: Math.round(mouth.y * 10) / 10,
      oz: Math.round(mouth.z * 10) / 10,
      dx: Math.round(dir.x * 1000) / 1000,
      dy: Math.round(dir.y * 1000) / 1000,
      dz: Math.round(dir.z * 1000) / 1000
    };

    if (triggerKind === 'continuous') {
      if (elem === 'fire' && activeAbility === 2 && localFireHeld) {
        mpHooks.onEmitVfx({ ...base, kind: 'breath', p: 1.5 });
      } else if (elem === 'frost' && activeAbility === 2 && localFireHeld) {
        mpHooks.onEmitVfx({ ...base, kind: 'breath', p: 1.5 });
      } else if (elem === 'lightning' && activeAbility === 2 && localFireHeld) {
        mpHooks.onEmitVfx({ ...base, kind: 'beam', len: 135, rad: 1.6, p: 1.2 });
      } else if (elem === 'venom' && activeAbility === 1 && (localFireHeld || localRmbHeld)) {
        mpHooks.onEmitVfx({ ...base, kind: 'breath', p: 1.35, col: localRmbHeld ? 0x65a30d : 0x22c55e });
      }
      return;
    }

    if (triggerKind === 'release') {
      if (elem === 'fire') {
        if (activeAbility === 1) mpHooks.onEmitVfx({ ...base, kind: 'bolt', p: 1.35, spd: 115 });
        else if (activeAbility === 3) mpHooks.onEmitVfx({ ...base, kind: 'bolt', p: 1.5, spd: 86, grav: 26 });
        else if (activeAbility === 4) mpHooks.onEmitVfx({ ...base, kind: 'arrow', p: 1.6, spd: 210 });
      } else if (elem === 'frost') {
        if (activeAbility === 3) mpHooks.onEmitVfx({ ...base, kind: 'burst', p: 2.2 });
        else if (activeAbility === 4) mpHooks.onEmitVfx({ ...base, kind: 'orb', p: 2.2, spd: 72, life: 2.4 });
      } else if (elem === 'lightning') {
        if (activeAbility === 1) mpHooks.onEmitVfx({ ...base, kind: 'arrow', p: 1.25, spd: 225 });
        else if (activeAbility === 3) mpHooks.onEmitVfx({ ...base, kind: 'burst', p: 1.6 });
      } else if (elem === 'venom') {
        if (activeAbility === 2) mpHooks.onEmitVfx({ ...base, kind: 'burst', p: 1.8 });
        else if (activeAbility === 3) mpHooks.onEmitVfx({ ...base, kind: 'bolt', p: 1.0, spd: 75, grav: 22, col: 0x39ff14 });
        else if (activeAbility === 4) mpHooks.onEmitVfx({ ...base, kind: 'orb', p: 1.4, spd: 95, grav: 16, col: 0x4d7c0f });
      } else if (elem === 'wind') {
        if (activeAbility === 1) mpHooks.onEmitVfx({ ...base, kind: 'arrow', p: 1.15, spd: 195 });
        else if (activeAbility === 2) mpHooks.onEmitVfx({ ...base, kind: 'orb', p: 1.9, spd: 85, life: 1.8 });
        else if (activeAbility === 3) mpHooks.onEmitVfx({ ...base, kind: 'slash', p: 1.8 });
        else if (activeAbility === 4) mpHooks.onEmitVfx({ ...base, kind: 'orb', p: 1.7, spd: 160 });
      }
      return;
    }

    if (triggerKind === 'press') {
      if (elem === 'frost' && activeAbility === 1) {
        mpHooks.onEmitVfx({ ...base, kind: 'slash', p: 1.35 });
      } else if (elem === 'lightning' && activeAbility === 4) {
        mpHooks.onEmitVfx({ ...base, kind: 'arrow', p: 2.0, spd: 230 });
      }
    }
  }

  // --- ORTAK HEDEF SORGULAMA VE HASAR UYGULAMA API'Sİ (TÜM 5 EJDERHA + PvP OYUNCULAR İÇİN) ---
  function queryEntityHitSphere(x, y, z, projRadius = 1.4) {
    for (const r of remoteTargets.values()) {
      if (!r.alive) continue;
      const dx = x - r.pos.x;
      const dy = y - r.pos.y;
      const dz = z - r.pos.z;
      const hitR = r.radius + projRadius;
      if (dx * dx + dy * dy + dz * dz <= hitR * hitR) {
        return r;
      }
    }
    if (!testTargetsActive) return null;
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      if (!t.entity.alive) continue;
      const dx = x - t.pos.x;
      const dy = y - t.pos.y;
      const dz = z - t.pos.z;
      const hitR = t.radius + projRadius;
      if (dx * dx + dy * dy + dz * dz <= hitR * hitR) {
        return t;
      }
    }
    return null;
  }

  function queryEntityHitRay(origin, dir, maxDist = 150.0, beamRadius = 1.6) {
    let best = null;
    let bestDist = maxDist;
    const testCandidate = (t) => {
      if (!t.entity || !t.entity.alive) return;
      const ox = t.pos.x - origin.x;
      const oy = t.pos.y - origin.y;
      const oz = t.pos.z - origin.z;
      const proj = ox * dir.x + oy * dir.y + oz * dir.z;
      if (proj < 0 || proj > bestDist) return;
      const px = origin.x + dir.x * proj;
      const py = origin.y + dir.y * proj;
      const pz = origin.z + dir.z * proj;
      const dPerp = Math.hypot(t.pos.x - px, t.pos.y - py, t.pos.z - pz);
      if (dPerp <= t.radius + beamRadius) {
        bestDist = proj;
        best = { target: t, dist: proj, point: new THREE.Vector3(px, py, pz) };
      }
    };
    remoteTargets.forEach((r) => testCandidate(r));
    if (testTargetsActive) {
      for (let i = 0; i < windTestTargets.length; i++) testCandidate(windTestTargets[i]);
    }
    return best;
  }

  function queryEntitiesInRadius(center, radius) {
    const out = [];
    remoteTargets.forEach((r) => {
      if (!r.alive) return;
      const dist = r.pos.distanceTo(center);
      if (dist <= radius + r.radius) {
        out.push({ target: r, dist });
      }
    });
    if (!testTargetsActive) return out;
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      if (!t.entity.alive) continue;
      const dist = t.pos.distanceTo(center);
      if (dist <= radius + t.radius) {
        out.push({ target: t, dist });
      }
    }
    return out;
  }

  function dealEntityDamage(target, payload) {
    if (!target || !target.entity || !target.entity.alive) {
      return { finalDamage: 0, mult: 1.0, killed: false };
    }
    return target.entity.applyDamage(payload);
  }

  function checkWindTestTargetHit(x, y, z, projRadius = 1.4) {
    return queryEntityHitSphere(x, y, z, projRadius) !== null;
  }

  // 3 kademeli mesafe zayıflaması (0-30m / 30-60m / 60-90m yumuşak lerp geçişi)
  function getCylinderDistanceFactor(dist, maxRange) {
    const r1 = maxRange / 3;
    const r2 = (maxRange * 2) / 3;
    if (dist <= 0) return 1.0;
    if (dist < r1) return THREE.MathUtils.lerp(1.0, 0.7, dist / r1);
    if (dist < r2) return THREE.MathUtils.lerp(0.7, 0.35, (dist - r1) / r1);
    if (dist < maxRange) return THREE.MathUtils.lerp(0.35, 0.0, (dist - r2) / r1);
    return 0.0;
  }

  const tmpPushVec = new THREE.Vector3();
  const tmpWVec = new THREE.Vector3();
  const tmpPerpVec = new THREE.Vector3();

  // Radyal basınç dalgası (Hava Okları 1x / 2x / 4x itme + PvP oyuncular!)
  function applyWindRadialForce(origin, radius, maxImpulse) {
    remoteTargets.forEach((r) => {
      if (!r.alive) return;
      tmpPushVec.subVectors(r.pos, origin);
      const dist = tmpPushVec.length();
      const effRange = radius + r.radius;
      if (dist <= effRange) {
        if (dist < 0.001) tmpPushVec.set(0, 1, 0);
        else tmpPushVec.divideScalar(dist);
        const falloff = 1.0 - THREE.MathUtils.clamp(dist / effRange, 0, 1) * 0.65;
        r.externalVelocity.addScaledVector(tmpPushVec, maxImpulse * falloff);
        r.avatar.triggerHitFlash();
      }
    });
    if (testTargetsActive) {
      for (let i = 0; i < windTestTargets.length; i++) {
        const t = windTestTargets[i];
        tmpPushVec.subVectors(t.pos, origin);
        const dist = tmpPushVec.length();
        const effRange = radius + t.radius;
        if (dist <= effRange) {
          if (dist < 0.001) tmpPushVec.set(0, 1, 0);
          else tmpPushVec.divideScalar(dist);
          const falloff = 1.0 - THREE.MathUtils.clamp(dist / effRange, 0, 1) * 0.65;
          t.externalVelocity.addScaledVector(tmpPushVec, maxImpulse * falloff);
          if (t.externalVelocity.length() > MAX_TARGET_EXT_SPEED) {
            t.externalVelocity.setLength(MAX_TARGET_EXT_SPEED);
          }
          t.flashTimer = 0.38;
        }
      }
    }

    controllerCache.forEach((ctrl) => {
      if (ctrl && typeof ctrl.onWindRadialForce === 'function') {
        ctrl.onWindRadialForce(origin, radius, maxImpulse);
      }
    });
  }

  // İlerleyen silindirik dalga çarpışma testi, tek-vuruşlu itme ve dalga alan hasarı (+ PvP oyuncular!)
  function applyWindCylinderForce(origin, dir, frontDist, length, cylRadius, baseImpulse, hitTargetsSet, maxRange, waveDamage = 0) {
    const backDist = frontDist - length;

    const testCylTarget = (t) => {
      if (!t.entity || !t.entity.alive) return;
      if (hitTargetsSet && hitTargetsSet.has(t.id)) return;

      tmpWVec.subVectors(t.pos, origin);
      const dParallel = tmpWVec.dot(dir);
      if (dParallel < backDist || dParallel > frontDist) return;

      tmpPerpVec.copy(tmpWVec).addScaledVector(dir, -dParallel);
      const dPerp = tmpPerpVec.length();
      if (dPerp <= cylRadius + t.radius) {
        const kDist = getCylinderDistanceFactor(dParallel, maxRange);
        if (kDist > 0.001) {
          t.externalVelocity.addScaledVector(dir, baseImpulse * kDist);
          if (!t.isRemotePlayer && t.externalVelocity.length() > MAX_TARGET_EXT_SPEED) {
            t.externalVelocity.setLength(MAX_TARGET_EXT_SPEED);
          }
          if (t.isRemotePlayer) t.avatar.triggerHitFlash();
          else t.flashTimer = 0.55;
          if (waveDamage > 0) {
            dealEntityDamage(t, {
              amount: waveDamage * (0.45 + 0.55 * kDist),
              element: 'wind',
              tag: 'DALGA!'
            });
          }
        }
        if (hitTargetsSet) hitTargetsSet.add(t.id);
      }
    };

    remoteTargets.forEach((r) => testCylTarget(r));
    if (testTargetsActive) {
      for (let i = 0; i < windTestTargets.length; i++) {
        testCylTarget(windTestTargets[i]);
      }
    }

    controllerCache.forEach((ctrl) => {
      if (ctrl && typeof ctrl.onWindCylinderForce === 'function') {
        ctrl.onWindCylinderForce(origin, dir, frontDist, length, cylRadius, baseImpulse, maxRange);
      }
    });
  }

  function updateWindTestTargets(dt, elapsed, camera) {
    if (!testTargetsActive) return;
    const bounds = mapManager.getBounds();
    for (let i = 0; i < windTestTargets.length; i++) {
      const t = windTestTargets[i];
      t.entity.update(dt);
      if (!t.entity.alive) continue;

      if (t.splashCooldown > 0) t.splashCooldown = Math.max(0, t.splashCooldown - dt);
      if (t.wallSlamCooldown > 0) t.wallSlamCooldown = Math.max(0, t.wallSlamCooldown - dt);

      // Hareketli devriye hedefi (Buz yavaşlatması hızı düşürür; Çarpılma kontrolü kilitleyip dümdüz ileri uçurur!)
      const targetLocked = t.entity.isControlLocked();
      if (targetLocked) {
        t.shockSparkTimer += dt;
        if (t.shockSparkTimer >= 0.12) {
          t.shockSparkTimer = 0.0;
          spawnSurfaceParticles(t.pos, 2, 0xfacc15, 0.7, 4.0);
        }
      }
      if (t.patrol) {
        if (targetLocked) {
          // Çarpılma (1.5 sn): dönemez, son gittiği yönde dümdüz ileri uçar!
          t.pos.addScaledVector(t.lockDir, 18.0 * dt);
        } else {
          const moveMul = t.entity.getMoveSpeedMultiplier();
          t.patrolAngle += dt * 0.85 * moveMul;
          const targetX = t.homePos.x + Math.cos(t.patrolAngle) * 24.0;
          const targetZ = t.homePos.z + Math.sin(t.patrolAngle) * 18.0;
          if (t.externalVelocity.length() < 2.0) {
            const prevX = t.pos.x;
            const prevZ = t.pos.z;
            t.pos.x = THREE.MathUtils.lerp(t.pos.x, targetX, dt * 3.5 * moveMul);
            t.pos.z = THREE.MathUtils.lerp(t.pos.z, targetZ, dt * 3.5 * moveMul);
            const dx = t.pos.x - prevX;
            const dz = t.pos.z - prevZ;
            const dLen = Math.hypot(dx, dz);
            if (dLen > 0.001) {
              t.lockDir.set(dx / dLen, 0, dz / dLen);
            }
          }
        }
      }

      t.pos.addScaledVector(t.externalVelocity, dt);
      t.externalVelocity.multiplyScalar(Math.exp(-1.55 * dt));

      const extSpd = t.externalVelocity.length();
      // Duvar Çarpması (Wall Slam) kontrolü
      if (extSpd >= COMBAT_CONFIG.multipliers.wallSlamSpeedThreshold && t.wallSlamCooldown <= 0) {
        const wallHit = mapManager.checkAttackSurfaceHit(t.pos.x, t.pos.y, t.pos.z, t.radius + 0.8);
        if (wallHit && wallHit.hit && wallHit.type !== 'water') {
          t.wallSlamCooldown = 0.9;
          t.externalVelocity.multiplyScalar(-0.35);
          dealEntityDamage(t, {
            amount: COMBAT_CONFIG.multipliers.wallSlamDamage,
            element: 'wind',
            tag: 'DUVAR!'
          });
        }
      }

      if (!t.patrol && extSpd < 1.2) {
        t.pos.lerp(t.homePos, dt * 0.45);
      }

      const supportY = mapManager.getLandingSupportHeight(t.pos.x, t.pos.y + t.radius, t.pos.z);
      const floorY = Math.max(t.radius, supportY + t.radius);
      if (t.pos.y < floorY) {
        t.pos.y = floorY;
        if (supportY <= 0.1 && extSpd > 3.0 && t.splashCooldown <= 0) {
          spawnWaterSteam(new THREE.Vector3(t.pos.x, 0.3, t.pos.z), 1.3, 5, 0xf0f9ff, false);
          t.splashCooldown = 0.35;
        }
        if (t.externalVelocity.y < 0) t.externalVelocity.y *= -0.35;
      }

      t.pos.x = THREE.MathUtils.clamp(t.pos.x, bounds.minX + 10, bounds.maxX - 10);
      t.pos.z = THREE.MathUtils.clamp(t.pos.z, bounds.minZ + 10, bounds.maxZ - 10);
      t.pos.y = Math.min(bounds.maxY - 5, t.pos.y);

      const bob = extSpd < 1.5 ? Math.sin(elapsed * 2.1 + i * 1.3) * 0.45 : 0.0;
      t.mesh.position.set(t.pos.x, t.pos.y + bob, t.pos.z);
      t.mesh.rotation.y += dt * (0.6 + extSpd * 0.12) * t.entity.getTurnSpeedMultiplier();

      if (t.flashTimer > 0) {
        t.flashTimer = Math.max(0, t.flashTimer - dt);
        t.mat.emissive.setHex(0xffffff);
        t.mat.emissiveIntensity = 0.4 + t.flashTimer * 2.2;
      } else {
        // STATUS_REGISTRY önceliğine göre 3D hedef görsel parıltısı (yeni durumlar otomatik çalışır)
        const glow = t.entity.getDominantVisualGlow(elapsed);
        if (glow) {
          t.mat.emissive.setHex(glow.hex);
          t.mat.emissiveIntensity = glow.intensity;
        } else {
          t.mat.emissive.setHex(t.baseColor);
          t.mat.emissiveIntensity = 0.35;
        }
      }

      // Yüzen Hedef Can Barı + Canlı Durum Metresi (3D -> 2D ekran projeksiyonu)
      if (t.plate && camera) {
        tmpProj.set(t.pos.x, t.pos.y + t.radius + 2.8, t.pos.z).project(camera);
        const distCam = camera.position.distanceTo(t.pos);
        if (tmpProj.z < 1.0 && distCam < 480) {
          const sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
          t.plate.root.style.display = 'block';
          t.plate.root.style.left = `${sx}px`;
          t.plate.root.style.top = `${sy}px`;
          const ratio = THREE.MathUtils.clamp(t.entity.hp / Math.max(1, t.entity.maxHp), 0, 1);
          t.plate.fill.style.width = `${(ratio * 100).toFixed(1)}%`;
          t.plate.nums.textContent = `${Math.ceil(t.entity.hp)}/${t.entity.maxHp}`;
          if (t.plate.meters) {
            t.plate.meters.innerHTML = renderStatusMetersHtml(t.entity.getActiveMeters());
          }
          t.plate.statuses.innerHTML = renderStatusBadgesHtml(t.entity.getActiveStatusBadges());
        } else {
          t.plate.root.style.display = 'none';
        }
      }
    }
  }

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
      // Kafa/boyun sınırları içindeki güncel hedef yönü (kamera sınır dışına çıksa bile 0'a dönmez, son sınır açısında kalır)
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
          // Hedef nokta, kafanın dönebildiği sınır yönüne yakınsa doğrudan nişangaha at; sınır dışındaysa kafanın kaldığı son açıda at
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
    spawnSurfaceParticles,
    spawnWaterSteam,
    spawnInwardSpark,
    getMouthWorldPosition,
    getDragonAimDirection,
    checkWindTestTargetHit,
    queryEntityHitSphere,
    queryEntityHitRay,
    queryEntitiesInRadius,
    dealEntityDamage,
    playerEntity,
    registerStatusEffect,
    STATUS_REGISTRY,
    applyWindRadialForce,
    applyWindCylinderForce,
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

  function applyHudTheme(dragonDef) {
    const t = dragonDef.theme;
    const accent = t.hudAccent || '#ff8c2b';
    const glow = t.hudGlow || 'rgba(255, 115, 25, 0.35)';
    const barGrad = t.hudBarGradient || 'linear-gradient(90deg, #ff7b00, #ffd166)';

    [slot1El, slot2El, slot3El, slot4El, chargeBarEl].forEach((el) => {
      if (!el) return;
      el.style.setProperty('--dragon-accent', accent);
      el.style.setProperty('--dragon-glow', glow);
      el.style.setProperty('--dragon-bar-grad', barGrad);
      el.dataset.dragon = dragonDef.id;
    });

    slot1IconEl.textContent = t.slot1.icon;
    slot1NameEl.textContent = t.slot1.name;
    slot1El.title = t.slot1.title;

    slot2IconEl.textContent = t.slot2.icon;
    slot2NameEl.textContent = t.slot2.name;
    slot2El.title = t.slot2.title;

    if (slot3El) {
      if (t.slot3) {
        slot3El.style.display = '';
        if (slot3IconEl) slot3IconEl.textContent = t.slot3.icon;
        if (slot3NameEl) slot3NameEl.textContent = t.slot3.name;
        slot3El.title = t.slot3.title;
      } else {
        slot3El.style.display = 'none';
      }
    }

    if (slot4El) {
      if (t.slot4) {
        slot4El.style.display = '';
        if (slot4IconEl) slot4IconEl.textContent = t.slot4.icon;
        if (slot4NameEl) slot4NameEl.textContent = t.slot4.name;
        slot4El.title = t.slot4.title;
      } else {
        slot4El.style.display = 'none';
      }
    }
  }

  // Sesli dolum takip durumu (ekranda bar göstermeden eşik/kademe/tam dolum sesleri üretir)
  const chargeAudioTracker = {
    wasCharging: false,
    prevRatio: 0.0,
    passedThreshold: false,
    passedMid: false,
    playedMax: false
  };

  function resetChargeAudioTracker() {
    chargeAudioTracker.wasCharging = false;
    chargeAudioTracker.prevRatio = 0.0;
    chargeAudioTracker.passedThreshold = false;
    chargeAudioTracker.passedMid = false;
    chargeAudioTracker.playedMax = false;
  }

  function updateHudFromState(hud) {
    if (hud && hud.slot1CooldownRatio > 0) {
      slot1CdBar.classList.add('visible');
      slot1CdFill.style.width = `${THREE.MathUtils.clamp((1 - hud.slot1CooldownRatio) * 100, 0, 100)}%`;
    } else {
      slot1CdBar.classList.remove('visible');
    }

    if (slot3CdBar && slot3CdFill) {
      if (hud && hud.slot3CooldownRatio > 0) {
        slot3CdBar.classList.add('visible');
        slot3CdFill.style.width = `${THREE.MathUtils.clamp((1 - hud.slot3CooldownRatio) * 100, 0, 100)}%`;
      } else {
        slot3CdBar.classList.remove('visible');
      }
    }

    if (slot4CdBar && slot4CdFill) {
      if (hud && hud.slot4CooldownRatio > 0) {
        slot4CdBar.classList.add('visible');
        slot4CdFill.style.width = `${THREE.MathUtils.clamp((1 - hud.slot4CooldownRatio) * 100, 0, 100)}%`;
      } else {
        slot4CdBar.classList.remove('visible');
      }
    }

    if (hud && hud.slot1DynamicName) {
      slot1NameEl.textContent = hud.slot1DynamicName;
    } else if (activeDragonDef) {
      slot1NameEl.textContent = activeDragonDef.theme.slot1.name;
    }

    // Ekranda ejderha yanında açılan yetenek dolum barı gizli kalır — doluluk tamamen SESLE takip edilir!
    if (chargeBarEl) {
      chargeBarEl.classList.remove('visible', 'maxed', 'armed-blink');
    }
    if (chargeThresholdEl) {
      chargeThresholdEl.style.display = 'none';
      chargeThresholdEl.classList.remove('passed');
    }

    // Sesli Dolum Takibi: Şarj artarken eşik / %50 / %100 (tam dolum) kademelerini ejderhanın kendi ses tonuyla bildirir!
    if (hud && hud.showChargeBar) {
      const ratio = THREE.MathUtils.clamp(hud.chargeRatio || 0, 0, 1);
      const isRising = !chargeAudioTracker.wasCharging || ratio >= chargeAudioTracker.prevRatio - 0.02;
      const elemId = activeDragonDef ? activeDragonDef.id : 'fire';

      if (!chargeAudioTracker.wasCharging) {
        chargeAudioTracker.wasCharging = true;
        chargeAudioTracker.passedThreshold = false;
        chargeAudioTracker.passedMid = false;
        chargeAudioTracker.playedMax = false;
      } else if (ratio < chargeAudioTracker.prevRatio - 0.18) {
        // Yeni bir şarj döngüsü başladıysa eşikleri sıfırla
        chargeAudioTracker.passedThreshold = false;
        chargeAudioTracker.passedMid = false;
        chargeAudioTracker.playedMax = false;
      }

      if (isRising) {
        if (
          hud.thresholdMark !== undefined &&
          hud.thresholdMark !== null &&
          !chargeAudioTracker.passedThreshold &&
          ratio >= hud.thresholdMark &&
          !hud.isMaxed
        ) {
          chargeAudioTracker.passedThreshold = true;
          playChargeMilestoneCue(elemId, 1, false);
        } else if (
          (hud.thresholdMark === undefined || hud.thresholdMark === null) &&
          !chargeAudioTracker.passedMid &&
          ratio >= 0.5 &&
          !hud.isMaxed
        ) {
          chargeAudioTracker.passedMid = true;
          playChargeMilestoneCue(elemId, 1, false);
        }

        if ((hud.isMaxed || ratio >= 0.995) && !chargeAudioTracker.playedMax) {
          chargeAudioTracker.playedMax = true;
          playChargeMilestoneCue(elemId, 3, true);
        }
      }
      chargeAudioTracker.prevRatio = ratio;
    } else if (chargeAudioTracker.wasCharging) {
      resetChargeAudioTracker();
    }
  }

  function selectDragon(dragonId) {
    const nextDef = dragonRegistry.getById(dragonId);
    if (!nextDef) return;

    if (activeController && activeController.onDeselect) {
      activeController.onDeselect();
    }

    silenceAllAudio();
    dragonSys.applyTheme(nextDef.id, nextDef.theme);
    applyHudTheme(nextDef);

    activeDragonDef = nextDef;
    activeController = getOrCreateController(nextDef);
    if (activeController && activeController.onSelect) {
      activeController.onSelect();
    }

    // Seçilen ejderhada aktif slot yoksa 1'e çek
    if ((activeAbility === 3 && !nextDef.theme.slot3) || (activeAbility === 4 && !nextDef.theme.slot4)) {
      activeAbility = 1;
    }
    document.querySelectorAll('.ability-slot').forEach((el, idx) => {
      const num = Number(el.dataset.slot || idx + 1);
      el.classList.toggle('active', num === activeAbility);
    });

    mouthChargeCore.visible = false;
    mouthLight.intensity = 0;
    updateHudFromState(null);

    document.querySelectorAll('.dragon-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.dragonId === nextDef.id);
    });

    // Seçilen ejderhanın pasif özelliklerini (Max HP, hız/çeviklik çarpanı, zırh) canlı uygula
    const dCfg = COMBAT_CONFIG.dragons[nextDef.id];
    if (dCfg && dCfg.passive) {
      playerEntity.setPassiveProfile(dCfg.passive);
      playerEntity.setWindShield(false);
      dragonSys.flight.passiveSpeedMult = dCfg.passive.speedMult || 1.0;
      dragonSys.flight.passiveTurnMult = dCfg.passive.turnMult || 1.0;
      if (playerHpLabelEl) {
        playerHpLabelEl.textContent = dCfg.passive.name.toUpperCase();
        playerHpLabelEl.title = dCfg.passive.summary;
      }
    }

    emitEvent(WORLD_EVENTS.DRAGON_CHANGED, { id: nextDef.id, name: nextDef.name });
  }

  function selectAbility(slotNum) {
    if (playerEntity.isControlLocked()) return;
    const targetSlotEl = document.getElementById(`slot-${slotNum}`);
    if (!targetSlotEl || targetSlotEl.style.display === 'none') return;
    if (activeAbility === slotNum) return;
    if (activeController && activeController.canSwitchAbility && !activeController.canSwitchAbility(slotNum)) {
      return;
    }

    const prevSlot = activeAbility;
    activeAbility = slotNum;
    const allSlotEls = document.querySelectorAll('.ability-slot');
    allSlotEls.forEach((el, idx) => {
      const num = Number(el.dataset.slot || idx + 1);
      el.classList.toggle('active', num === slotNum);
    });

    if (activeController && activeController.onAbilityChange) {
      activeController.onAbilityChange(slotNum, prevSlot);
    }
  }

  function handleFirePress() {
    if (playerEntity.isControlLocked() || localRespawnTimer > 0) return;
    initAudio();
    localFireHeld = true;
    emitLocalAbilityVfx('press');
    if (activeController && activeController.onFirePress) {
      activeController.onFirePress(activeAbility);
    }
  }

  function handleFireRelease() {
    localFireHeld = false;
    if (localRespawnTimer <= 0) emitLocalAbilityVfx('release');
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
    if (playerEntity.isControlLocked() || localRespawnTimer > 0) return;
    initAudio();
    localRmbHeld = true;
    if (activeController && activeController.onRightClickPress) {
      activeController.onRightClickPress(activeAbility);
    }
  }

  function handleRightClickRelease() {
    localRmbHeld = false;
    if (playerEntity.isControlLocked()) return;
    if (activeController && activeController.onRightClickRelease) {
      activeController.onRightClickRelease(activeAbility);
    }
  }

  function triggerSelfShockTest() {
    playerEntity.triggerShock(COMBAT_CONFIG.dragons.lightning.shockDuration, 0);
    spawnSurfaceParticles(dragonRoot.position, 14, 0xfacc15, 1.35, 6.0);
  }

  function cancelActiveAttacksOnPause() {
    if (activeController && activeController.onPause) {
      activeController.onPause();
    }
    chargeBarEl.classList.remove('visible', 'maxed', 'armed-blink');
  }

  const tmpMouthPos = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  let wasPlayerControlLocked = false;
  let playerShockSparkTimer = 0.0;

  function updateCombat(dt, elapsed, keys, camera) {
    const safeDt = Math.min(dt, 0.05);
    if (steamAudioTimer > 0) steamAudioTimer = Math.max(0, steamAudioTimer - safeDt);

    getMouthWorldPosition(tmpMouthPos);
    playerEntity.currentSpeed = dragonSys.flight.isGrounded
      ? (dragonSys.flight.isSliding ? dragonSys.flight.slideSpeed : Math.abs(dragonSys.flight.speed))
      : dragonSys.flight.speed;
    playerEntity.update(safeDt);
    dragonSys.flight.statusMoveMult = playerEntity.getMoveSpeedMultiplier();
    dragonSys.flight.statusTurnMult = playerEntity.getTurnSpeedMultiplier();

    const playerLocked = playerEntity.isControlLocked();
    dragonSys.flight.controlLocked = playerLocked;
    if (playerLocked && !wasPlayerControlLocked) {
      // Çarpılma tetiklendiğinde devam eden şarj/saldırıları kes
      cancelActiveAttacksOnPause();
    }
    wasPlayerControlLocked = playerLocked;

    if (localRespawnTimer > 0) {
      localRespawnTimer = Math.max(0, localRespawnTimer - safeDt);
      if (mpHooks.onRespawnState) {
        mpHooks.onRespawnState({ active: localRespawnTimer > 0, remaining: localRespawnTimer, killerName: lastAttackerName });
      }
      if (localRespawnTimer <= 0) {
        playerEntity.resetFull();
        dragonSys.resetPositionToMapSpawn();
        dragonRoot.position.x += (Math.random() - 0.5) * 40;
        dragonRoot.position.y += 28;
        dragonRoot.position.z += (Math.random() - 0.5) * 40;
        dragonRoot.visible = true;
      }
    } else if (!playerEntity.alive) {
      triggerLocalPlayerRespawnSequence();
    }

    if (localFireHeld || localRmbHeld) {
      continuousVfxTimer += safeDt;
      if (continuousVfxTimer >= 0.14) {
        continuousVfxTimer = 0.0;
        emitLocalAbilityVfx('continuous');
      }
    } else {
      continuousVfxTimer = 0.12;
    }

    updatePlayerHpHud();
    updateWindTestTargets(safeDt, elapsed, camera);
    updateRemotePlayers(safeDt, elapsed, camera);
    remoteVfx.update(safeDt);

    // Yüzen hasar sayılarını güncelle
    for (let i = damagePopups.length - 1; i >= 0; i--) {
      const dp = damagePopups[i];
      dp.life -= safeDt;
      if (dp.life <= 0) {
        dp.el.remove();
        damagePopups.splice(i, 1);
        continue;
      }
      dp.pos.y += dp.velY * safeDt;
      dp.velY *= Math.exp(-2.2 * safeDt);
      tmpProj.copy(dp.pos).project(camera);
      if (tmpProj.z < 1.0) {
        dp.el.style.display = 'block';
        dp.el.style.left = `${(tmpProj.x * 0.5 + 0.5) * window.innerWidth}px`;
        dp.el.style.top = `${(-tmpProj.y * 0.5 + 0.5) * window.innerHeight}px`;
        dp.el.style.opacity = `${THREE.MathUtils.clamp(dp.life / (dp.maxLife * 0.45), 0, 1)}`;
      } else {
        dp.el.style.display = 'none';
      }
    }

    let hudState = null;
    if (activeController && activeController.update) {
      hudState = activeController.update(safeDt, elapsed, keys, activeAbility);
    }

    if (playerLocked) {
      dragonSys.visualState.bodyGlowColor = 0xfacc15;
      dragonSys.visualState.bodyGlowIntensity = 0.85 + Math.sin(elapsed * 32.0) * 0.35;
      playerShockSparkTimer += safeDt;
      if (playerShockSparkTimer >= 0.09) {
        playerShockSparkTimer = 0.0;
        spawnSurfaceParticles(dragonRoot.position, 2, 0xfacc15, 0.75, 4.0);
      }
    } else if (dragonSys.visualState.bodyGlowColor === 0xfacc15) {
      dragonSys.visualState.bodyGlowColor = null;
      dragonSys.visualState.bodyGlowIntensity = 0.0;
    }

    updateHudFromState(hudState);

    for (let i = chargeSparks.length - 1; i >= 0; i--) {
      const sp = chargeSparks[i];
      sp.life -= safeDt * 3.4;
      if (sp.life <= 0) {
        scene.remove(sp.mesh);
        sp.mat.dispose();
        chargeSparks.splice(i, 1);
      } else {
        sp.mesh.position.lerp(tmpMouthPos, safeDt * 11);
        sp.mesh.scale.setScalar(sp.life);
      }
    }

    for (let i = surfaceParticles.length - 1; i >= 0; i--) {
      const sp = surfaceParticles[i];
      sp.life -= safeDt * 1.8;
      if (sp.life <= 0) {
        scene.remove(sp.mesh);
        sp.mat.dispose();
        surfaceParticles.splice(i, 1);
      } else {
        sp.vel.y -= sp.gravity * safeDt;
        sp.mesh.position.addScaledVector(sp.vel, safeDt);
        sp.mat.opacity = sp.life;
      }
    }

    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const st = steamPuffs[i];
      st.life -= safeDt * 0.85;
      if (st.life <= 0) {
        scene.remove(st.mesh);
        st.mat.dispose();
        steamPuffs.splice(i, 1);
      } else {
        st.mesh.position.addScaledVector(st.vel, safeDt);
        st.mesh.scale.addScalar(safeDt * 1.6);
        st.mat.opacity = st.life * 0.52;
      }
    }

    if (hudState && hudState.showChargeBar) {
      tmpProj.copy(dragonRoot.position);
      tmpProj.y += 2.2;
      tmpProj.project(camera);
      if (tmpProj.z < 1.0) {
        const sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth + 86;
        const sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight - 18;
        chargeBarEl.style.left = `${THREE.MathUtils.clamp(sx, 86, window.innerWidth - 86)}px`;
        chargeBarEl.style.top = `${THREE.MathUtils.clamp(sy, 54, window.innerHeight - 54)}px`;
      }
    }
  }

  return {
    slot1El,
    slot2El,
    slot3El,
    slot4El,
    getActiveAbility: () => activeAbility,
    getActiveDragonId: () => (activeDragonDef ? activeDragonDef.id : null),
    selectDragon,
    selectAbility,
    syncForActiveMap,
    toggleTestTargets,
    summonTestTargetsInFront,
    triggerSelfShockTest,
    playerEntity,
    handleFirePress,
    handleFireRelease,
    shouldSuppressRightClickZoom,
    handleRightClickPress,
    handleRightClickRelease,
    cancelActiveAttacksOnPause,
    updateCombat,
    // Çok Oyunculu (Multiplayer) Köprü API'si
    setMultiplayerHooks(hooks) {
      Object.assign(mpHooks, hooks || {});
    },
    registerRemotePlayer,
    removeRemotePlayer,
    updateRemotePlayerProfile,
    updateRemotePlayerSnapshot,
    clearRemotePlayers,
    applyIncomingRemoteHit,
    spawnRemoteVfx: (payload) => remoteVfx.spawnRemoteVfx(payload),
    buildLocalNetworkSnapshot,
    isLocalRespawning: () => localRespawnTimer > 0
  };
}
