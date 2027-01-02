import * as THREE from 'three';
import { playChargeMilestoneCue } from '../core/audio.js';

// ============================================================================
// SAVAŞ HUD & DOM KATMANI (Sıfır Fizik Bağımlılığı, Değişiklik Bazlı DOM)
// Slot ikon/cooldown barları, oyuncu HP/durum rozetleri, yüzen hasar sayıları,
// 3D→2D hedef can plakaları ve sesli şarj takipçisi.
// ============================================================================

const ELEMENT_POPUP_COLORS = {
  fire: '#fb923c',
  frost: '#38bdf8',
  lightning: '#facc15',
  venom: '#84cc16',
  wind: '#e0f2fe',
  water: '#38f2ff',
  neutral: '#f8fafc'
};

export function renderStatusBadgesHtml(badges) {
  if (!badges || badges.length === 0) return '';
  return badges
    .map((b) => `<span class="status-badge" style="color:${b.color}">${b.icon} ${b.text}</span>`)
    .join('');
}

export function renderStatusMetersHtml(meters) {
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

export function createCombatHud() {
  const slot1El = document.getElementById('slot-1');
  const slot2El = document.getElementById('slot-2');
  const slot3El = document.getElementById('slot-3');
  const slot4El = document.getElementById('slot-4');
  const slot1IconEl = slot1El ? slot1El.querySelector('.ability-icon') : null;
  const slot1NameEl = slot1El ? slot1El.querySelector('.ability-name') : null;
  const slot2IconEl = slot2El ? slot2El.querySelector('.ability-icon') : null;
  const slot2NameEl = slot2El ? slot2El.querySelector('.ability-name') : null;
  const slot3IconEl = slot3El ? slot3El.querySelector('.ability-icon') : null;
  const slot3NameEl = slot3El ? slot3El.querySelector('.ability-name') : null;
  const slot4IconEl = slot4El ? slot4El.querySelector('.ability-icon') : null;
  const slot4NameEl = slot4El ? slot4El.querySelector('.ability-name') : null;
  const slot1CdBar = document.getElementById('slot-1-cd-bar');
  const slot1CdFill = document.getElementById('slot-1-cd-fill');
  const slot2CdBar = document.getElementById('slot-2-cd-bar');
  const slot2CdFill = document.getElementById('slot-2-cd-fill');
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

  const damagePopups = [];
  const tmpProj = new THREE.Vector3();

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

  function updateWorldHpPlate(plate, worldPos, yOffset, hp, maxHp, meters, badges, camera, maxDist = 480) {
    if (!plate || !camera) return;
    tmpProj.set(worldPos.x, worldPos.y + yOffset, worldPos.z).project(camera);
    const distCam = camera.position.distanceTo(worldPos);
    if (tmpProj.z < 1.0 && distCam < maxDist) {
      const sx = Math.round((tmpProj.x * 0.5 + 0.5) * window.innerWidth);
      const sy = Math.round((-tmpProj.y * 0.5 + 0.5) * window.innerHeight);
      if (!plate._vis) {
        plate._vis = true;
        plate.root.style.display = 'block';
      }
      if (sx !== plate._lx) {
        plate._lx = sx;
        plate.root.style.left = `${sx}px`;
      }
      if (sy !== plate._ly) {
        plate._ly = sy;
        plate.root.style.top = `${sy}px`;
      }
      const ratio = THREE.MathUtils.clamp(hp / Math.max(1, maxHp), 0, 1);
      const pct = `${(ratio * 100).toFixed(1)}%`;
      if (pct !== plate._pct) {
        plate._pct = pct;
        plate.fill.style.width = pct;
      }
      const nums = `${Math.ceil(hp)}/${maxHp}`;
      if (nums !== plate._nums) {
        plate._nums = nums;
        plate.nums.textContent = nums;
      }
      if (plate.meters) {
        const mHtml = renderStatusMetersHtml(meters);
        if (mHtml !== plate._mHtml) {
          plate._mHtml = mHtml;
          plate.meters.innerHTML = mHtml;
        }
      }
      const bHtml = renderStatusBadgesHtml(badges);
      if (bHtml !== plate._bHtml) {
        plate._bHtml = bHtml;
        plate.statuses.innerHTML = bHtml;
      }
    } else if (plate._vis !== false) {
      plate._vis = false;
      plate.root.style.display = 'none';
    }
  }

  const playerHudCache = { pct: '', text: '', bg: '', locked: false, meters: '', badges: '' };

  function updatePlayerHpHud(playerEntity) {
    if (!playerHpFillEl || !playerHpTextEl) return;
    const ratio = THREE.MathUtils.clamp(playerEntity.hp / Math.max(1, playerEntity.maxHp), 0, 1);
    const pct = `${(ratio * 100).toFixed(1)}%`;
    if (pct !== playerHudCache.pct) {
      playerHudCache.pct = pct;
      playerHpFillEl.style.width = pct;
      if (playerHpDelayEl) playerHpDelayEl.style.width = pct;
    }
    const hpText = `${Math.ceil(playerEntity.hp)} / ${playerEntity.maxHp}`;
    if (hpText !== playerHudCache.text) {
      playerHudCache.text = hpText;
      playerHpTextEl.textContent = hpText;
    }
    const bg =
      ratio > 0.5
        ? 'linear-gradient(90deg, #16a34a 0%, #4ade80 100%)'
        : ratio > 0.25
          ? 'linear-gradient(90deg, #d97706 0%, #facc15 100%)'
          : 'linear-gradient(90deg, #b91c1c 0%, #f87171 100%)';
    if (bg !== playerHudCache.bg) {
      playerHudCache.bg = bg;
      playerHpFillEl.style.background = bg;
    }
    const locked = playerEntity.isControlLocked();
    if (playerHpWrapEl && locked !== playerHudCache.locked) {
      playerHudCache.locked = locked;
      playerHpWrapEl.classList.toggle('control-locked', locked);
    }
    if (playerMeterRowEl) {
      const mHtml = renderStatusMetersHtml(playerEntity.getActiveMeters());
      if (mHtml !== playerHudCache.meters) {
        playerHudCache.meters = mHtml;
        playerMeterRowEl.innerHTML = mHtml;
      }
    }
    if (playerStatusRowEl) {
      const bHtml = renderStatusBadgesHtml(playerEntity.getActiveStatusBadges());
      if (bHtml !== playerHudCache.badges) {
        playerHudCache.badges = bHtml;
        playerStatusRowEl.innerHTML = bHtml;
      }
    }
  }

  function applyDragonTheme(dragonDef, passiveCfg) {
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

    if (slot1IconEl) slot1IconEl.textContent = t.slot1.icon;
    if (slot1NameEl) slot1NameEl.textContent = t.slot1.name;
    if (slot1El) slot1El.title = t.slot1.title;

    if (slot2IconEl) slot2IconEl.textContent = t.slot2.icon;
    if (slot2NameEl) slot2NameEl.textContent = t.slot2.name;
    if (slot2El) slot2El.title = t.slot2.title;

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

    document.querySelectorAll('.dragon-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.dragonId === dragonDef.id);
    });

    if (playerHpLabelEl && passiveCfg) {
      playerHpLabelEl.textContent = passiveCfg.name.toUpperCase();
      playerHpLabelEl.title = passiveCfg.summary;
    }
  }

  function setActiveAbilityHighlight(slotNum) {
    document.querySelectorAll('.ability-slot').forEach((el, idx) => {
      const num = Number(el.dataset.slot || idx + 1);
      el.classList.toggle('active', num === slotNum);
    });
  }

  function isSlotVisible(slotNum) {
    const el = document.getElementById(`slot-${slotNum}`);
    return Boolean(el && el.style.display !== 'none');
  }

  // Sesli dolum takipçisi (bar gizli kalır, eşik/orta/tam dolum sesleri çalar)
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

  function updateFromAbilityState(hud, activeDragonDef) {
    if (slot1CdBar && slot1CdFill) {
      if (hud && hud.slot1CooldownRatio > 0) {
        slot1CdBar.classList.add('visible');
        slot1CdFill.style.width = `${THREE.MathUtils.clamp((1 - hud.slot1CooldownRatio) * 100, 0, 100)}%`;
      } else {
        slot1CdBar.classList.remove('visible');
      }
    }

    if (slot2CdBar && slot2CdFill) {
      if (hud && hud.slot2CooldownRatio > 0) {
        slot2CdBar.classList.add('visible');
        slot2CdFill.style.width = `${THREE.MathUtils.clamp((1 - hud.slot2CooldownRatio) * 100, 0, 100)}%`;
      } else {
        slot2CdBar.classList.remove('visible');
      }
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

    if (slot1NameEl) {
      if (hud && hud.slot1DynamicName) {
        slot1NameEl.textContent = hud.slot1DynamicName;
      } else if (activeDragonDef) {
        slot1NameEl.textContent = activeDragonDef.theme.slot1.name;
      }
    }

    if (chargeBarEl) chargeBarEl.classList.remove('visible', 'maxed', 'armed-blink');
    if (chargeThresholdEl) {
      chargeThresholdEl.style.display = 'none';
      chargeThresholdEl.classList.remove('passed');
    }

    if (hud && hud.showChargeBar) {
      const ratio = THREE.MathUtils.clamp(hud.chargeRatio || 0, 0, 1);
      const isRising = !chargeAudioTracker.wasCharging || ratio >= chargeAudioTracker.prevRatio - 0.02;
      const elemId = activeDragonDef ? activeDragonDef.id : 'fire';

      if (chargeBarEl && !document.body.classList.contains('hide-charge-bar')) {
        chargeBarEl.classList.add('visible');
        chargeBarEl.classList.toggle('maxed', Boolean(hud.isMaxed));
        chargeBarEl.classList.toggle('armed-blink', Boolean(hud.armedBlink));
        if (chargeLabelEl) chargeLabelEl.textContent = hud.chargeLabel || 'ŞARJ';
        if (chargeMultEl) {
          chargeMultEl.textContent = hud.chargeValueText || hud.chargeText || `${Math.round(ratio * 100)}%`;
        }
        if (chargeFillEl) {
          chargeFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
        }
        if (chargeThresholdEl) {
          if (hud.thresholdMark !== undefined && hud.thresholdMark !== null) {
            chargeThresholdEl.style.display = 'block';
            chargeThresholdEl.style.left = `${(THREE.MathUtils.clamp(hud.thresholdMark, 0, 1) * 100).toFixed(1)}%`;
            chargeThresholdEl.classList.toggle('passed', ratio >= hud.thresholdMark);
          } else {
            chargeThresholdEl.style.display = 'none';
            chargeThresholdEl.classList.remove('passed');
          }
        }
      }

      if (!chargeAudioTracker.wasCharging) {
        chargeAudioTracker.wasCharging = true;
        chargeAudioTracker.passedThreshold = false;
        chargeAudioTracker.passedMid = false;
        chargeAudioTracker.playedMax = false;
      } else if (ratio < chargeAudioTracker.prevRatio - 0.18) {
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

  function clearChargeBarVisuals() {
    if (chargeBarEl) chargeBarEl.classList.remove('visible', 'maxed', 'armed-blink');
  }

  function updateDamagePopups(safeDt, camera) {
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
  }

  return {
    slot1El,
    slot2El,
    slot3El,
    slot4El,
    spawnDamagePopup,
    createTargetHpPlateEl,
    updateWorldHpPlate,
    updatePlayerHpHud,
    applyDragonTheme,
    setActiveAbilityHighlight,
    isSlotVisible,
    updateFromAbilityState,
    clearChargeBarVisuals,
    updateDamagePopups
  };
}
