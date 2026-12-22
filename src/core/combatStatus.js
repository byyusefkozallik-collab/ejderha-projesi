import * as THREE from 'three';
import { COMBAT_CONFIG } from './combatConfig.js';

// ============================================================================
// GENİŞLETİLEBİLİR DURUM ETKİSİ KAYIT SİSTEMİ (STATUS_REGISTRY)
// İleride eklenecek yeni yetenekler / durumlar (kanama, körlük, kalkan vb.)
// yalnızca registerStatusEffect(id, def) ile kaydedilip tüm ejderhalarda çalışır.
// ============================================================================

export const STATUS_REGISTRY = new Map();

export function registerStatusEffect(id, def) {
  STATUS_REGISTRY.set(id, { id, priority: 10, ...def });
  return STATUS_REGISTRY.get(id);
}

// 1) ALEV — Birleşik Yanma Barı (0 -> 100 dolar, dolunca 100 -> 0 bitene kadar sürekli yanar!)
registerStatusEffect('burn', {
  priority: 90,
  init(s) {
    s.burnMeter = 0.0;
    s.burnGraceTimer = 0.0;
    s.isBurning = false;
  },
  reset(s) {
    s.burnMeter = 0.0;
    s.burnGraceTimer = 0.0;
    s.isBurning = false;
  },
  apply(s, payload, entity) {
    const amount = typeof payload === 'number' ? payload : (payload && payload.amount) || 0;
    if (amount <= 0) return;
    const cfg = COMBAT_CONFIG.dragons.fire;
    if (s.isBurning) {
      // Halihazırda yanarken ek alev teması barı sonsuza uzatmadan hafifçe besler (en fazla %20 oranında)
      s.burnMeter = Math.min(cfg.burnThreshold, s.burnMeter + amount * 0.2);
      return;
    }
    s.burnGraceTimer = cfg.burnMeterGrace;
    s.burnMeter = Math.min(cfg.burnThreshold, s.burnMeter + amount);
    if (s.burnMeter >= cfg.burnThreshold) {
      s.burnMeter = cfg.burnThreshold;
      s.isBurning = true;
      entity.applyDamage({
        amount: cfg.burnBurstOnFull,
        element: 'fire',
        tag: 'TUTUŞTU!'
      });
    }
  },
  update(s, dt) {
    const cfg = COMBAT_CONFIG.dragons.fire;
    if (s.isBurning) {
      s.burnMeter = Math.max(0, s.burnMeter - cfg.burnDrainPerSec * dt);
      if (s.burnMeter <= 0) {
        s.isBurning = false;
      }
    } else if (s.burnMeter > 0) {
      if (s.burnGraceTimer > 0) {
        s.burnGraceTimer = Math.max(0, s.burnGraceTimer - dt);
      } else {
        s.burnMeter = Math.max(0, s.burnMeter - cfg.burnMeterDecayPerSec * dt);
      }
    }
  },
  onDotTick(s, step, entity) {
    if (s.isBurning && s.burnMeter > 0) {
      entity.applyDamage({
        amount: COMBAT_CONFIG.dragons.fire.burnDps * step,
        element: 'fire',
        tag: 'YANMA',
        isDot: true
      });
    }
  },
  getDamageTakenMult(s, element) {
    if (element === 'fire' && s.isBurning) {
      return COMBAT_CONFIG.multipliers.burnFireBonusMult;
    }
    return 1.0;
  },
  getBadge(s) {
    if (s.isBurning) {
      return { icon: '🔥', text: `YANIYOR %${Math.ceil(s.burnMeter)}`, color: '#ff4d00' };
    }
    if (s.burnMeter >= 5) {
      return { icon: '🌡️', text: `Yanma %${Math.round(s.burnMeter)}`, color: '#fb923c' };
    }
    return null;
  },
  getMeter(s) {
    if (s.burnMeter <= 1) return null;
    const ratio = s.burnMeter / COMBAT_CONFIG.dragons.fire.burnThreshold;
    return {
      id: 'burn',
      label: s.isBurning ? 'YANMA' : 'YANMA BARI',
      ratio,
      color: s.isBurning
        ? 'linear-gradient(90deg, #dc2626 0%, #ff5500 55%, #fde047 100%)'
        : 'linear-gradient(90deg, #9a3412 0%, #f97316 100%)',
      active: s.isBurning
    };
  },
  getVisualGlow(s, elapsed) {
    if (s.isBurning) {
      return { hex: 0xff3d00, intensity: 0.95 + Math.sin(elapsed * 14.0) * 0.25 };
    }
    if (s.burnMeter >= 25) {
      return { hex: 0xff781f, intensity: 0.42 + (s.burnMeter / 100) * 0.35 };
    }
    return null;
  }
});

// 2) YILDIRIM — Çarpılma (5 sn gecikmeli azalma, 1.5 sn tam kontrol kilidi, kişi başı 10 sn bekleme süresi!)
registerStatusEffect('shock', {
  priority: 100,
  init(s) {
    s.shockMeter = 0.0;
    s.shockGraceTimer = 0.0;
    s.shockTimer = 0.0;
    s.shockCooldownTimer = 0.0;
  },
  reset(s) {
    s.shockMeter = 0.0;
    s.shockGraceTimer = 0.0;
    s.shockTimer = 0.0;
    s.shockCooldownTimer = 0.0;
  },
  apply(s, payload, entity) {
    const cfg = COMBAT_CONFIG.dragons.lightning;
    // Doğrudan test amaçlı anlık tetikleme (F6 test kısayolu)
    if (payload && payload.instant) {
      s.shockMeter = 0.0;
      s.shockTimer = Math.max(s.shockTimer, payload.duration || cfg.shockDuration);
      if (!payload.ignoreCooldown) {
        s.shockCooldownTimer = Math.max(s.shockCooldownTimer, cfg.shockCooldownPerTarget);
      }
      if (payload.burstDamage) {
        entity.applyDamage({
          amount: payload.burstDamage,
          element: 'lightning',
          tag: payload.tag || 'ÇARPILMA!'
        });
      }
      return;
    }

    // Kişi başı 10 sn Çarpılma bekleme süresi veya aktif çarpılma süresince bar dolmaz / tetiklenmez
    if (s.shockTimer > 0 || s.shockCooldownTimer > 0) return;

    // 3x tam isabet (bardan bağımsız anında fulleyip Çarpılma tetikler!)
    if (payload && payload.forceFull) {
      s.shockMeter = 0.0;
      s.shockTimer = cfg.shockDuration;
      s.shockCooldownTimer = cfg.shockCooldownPerTarget;
      entity.applyDamage({
        amount: cfg.shockBurstDamage,
        element: 'lightning',
        tag: payload.tag || '3x ÇARPILMA!'
      });
      return;
    }

    const amount = typeof payload === 'number' ? payload : (payload && payload.amount) || 0;
    if (amount <= 0) return;
    const isRaw = Boolean(payload && payload.raw);
    const bonus = !isRaw && s.conductiveTimer > 0 ? 1.35 : 1.0;
    s.shockGraceTimer = cfg.shockMeterGrace; // Vurduktan sonra 5 sn boyunca azalmaz
    s.shockMeter = Math.min(cfg.shockThreshold, s.shockMeter + amount * bonus);
    if (s.shockMeter >= cfg.shockThreshold) {
      s.shockMeter = 0.0;
      s.shockTimer = cfg.shockDuration;
      s.shockCooldownTimer = cfg.shockCooldownPerTarget;
      entity.applyDamage({
        amount: cfg.shockBurstDamage,
        element: 'lightning',
        tag: 'ÇARPILMA!'
      });
    }
  },
  update(s, dt) {
    const cfg = COMBAT_CONFIG.dragons.lightning;
    if (s.shockCooldownTimer > 0) {
      s.shockCooldownTimer = Math.max(0, s.shockCooldownTimer - dt);
    }
    if (s.shockTimer > 0) {
      s.shockTimer = Math.max(0, s.shockTimer - dt);
    } else if (s.shockMeter > 0) {
      if (s.shockGraceTimer > 0) {
        s.shockGraceTimer = Math.max(0, s.shockGraceTimer - dt);
      } else {
        s.shockMeter = Math.max(0, s.shockMeter - cfg.shockMeterDecayPerSec * dt);
      }
    }
  },
  isControlLocked(s) {
    return s.shockTimer > 0;
  },
  getBadge(s) {
    if (s.shockTimer > 0) {
      return { icon: '⚡', text: `ÇARPILMA ${s.shockTimer.toFixed(1)}s`, color: '#facc15' };
    }
    if (s.shockCooldownTimer > 0) {
      return { icon: '🛡️', text: `Çarpılma CD ${s.shockCooldownTimer.toFixed(1)}s`, color: '#94a3b8' };
    }
    if (s.shockMeter >= 5) {
      return { icon: '⚡', text: `Çarpılma %${Math.round(s.shockMeter)}`, color: '#fde047' };
    }
    return null;
  },
  getMeter(s) {
    const cfg = COMBAT_CONFIG.dragons.lightning;
    if (s.shockTimer > 0) {
      return {
        id: 'shock',
        label: 'ÇARPILMA!',
        ratio: s.shockTimer / cfg.shockDuration,
        color: 'linear-gradient(90deg, #a855f7 0%, #facc15 55%, #ffffff 100%)',
        active: true
      };
    }
    if (s.shockCooldownTimer <= 0 && s.shockMeter >= 5) {
      return {
        id: 'shock',
        label: 'ÇARPILMA BARI',
        ratio: s.shockMeter / cfg.shockThreshold,
        color: 'linear-gradient(90deg, #6366f1 0%, #38f2ff 60%, #fde047 100%)',
        active: false
      };
    }
    return null;
  },
  getVisualGlow(s, elapsed) {
    if (s.shockTimer > 0) {
      return { hex: 0xfacc15, intensity: 1.15 + Math.sin(elapsed * 30.0) * 0.4 };
    }
    return null;
  }
});

// 3) YILDIRIM — Yüklü (Conductive: Lazer hasarı x1.40 + Çarpılma +%35 hızlı)
registerStatusEffect('conductive', {
  priority: 45,
  init(s) {
    s.conductiveTimer = 0.0;
  },
  reset(s) {
    s.conductiveTimer = 0.0;
  },
  apply(s, payload) {
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || COMBAT_CONFIG.dragons.lightning.conductiveDuration;
    s.conductiveTimer = Math.max(s.conductiveTimer, dur);
  },
  update(s, dt) {
    if (s.conductiveTimer > 0) {
      s.conductiveTimer = Math.max(0, s.conductiveTimer - dt);
    }
  },
  getBadge(s) {
    if (s.conductiveTimer > 0) {
      return { icon: '🔋', text: `Yüklü ${s.conductiveTimer.toFixed(1)}s`, color: '#67e8f9' };
    }
    return null;
  },
  getVisualGlow(s, elapsed) {
    if (s.conductiveTimer > 0) {
      return { hex: 0x22d3ee, intensity: 0.68 + Math.sin(elapsed * 16.0) * 0.2 };
    }
    return null;
  }
});

// 4) BUZ — Kademeli Donma (0..5 yük, 3.2sn sonra her 1.5sn'de 1 yük çözülür)
registerStatusEffect('chill', {
  priority: 75,
  init(s) {
    s.chillStacks = 0;
    s.chillGraceTimer = 0.0;
    s.chillDecayTimer = 0.0;
  },
  reset(s) {
    s.chillStacks = 0;
    s.chillGraceTimer = 0.0;
    s.chillDecayTimer = 0.0;
  },
  apply(s, payload) {
    const stacks = typeof payload === 'number' ? payload : (payload && payload.stacks) || 1;
    if (stacks <= 0) return;
    const cfg = COMBAT_CONFIG.dragons.frost;
    s.chillStacks = Math.min(cfg.chillMaxStacks, s.chillStacks + stacks);
    s.chillGraceTimer = cfg.chillGraceDuration;
    s.chillDecayTimer = cfg.chillDecayInterval;
  },
  update(s, dt) {
    if (s.chillStacks > 0) {
      if (s.chillGraceTimer > 0) {
        s.chillGraceTimer = Math.max(0, s.chillGraceTimer - dt);
      } else {
        s.chillDecayTimer -= dt;
        if (s.chillDecayTimer <= 0) {
          s.chillStacks = Math.max(0, s.chillStacks - 1);
          s.chillDecayTimer = COMBAT_CONFIG.dragons.frost.chillDecayInterval;
        }
      }
    }
  },
  getDamageTakenMult(s, element) {
    if (element === 'frost' && s.chillStacks >= COMBAT_CONFIG.dragons.frost.shatterMinStacks) {
      return COMBAT_CONFIG.multipliers.shatterBonusMult;
    }
    return 1.0;
  },
  getMoveSlow(s) {
    return Math.min(
      COMBAT_CONFIG.multipliers.maxMoveSlow,
      s.chillStacks * COMBAT_CONFIG.dragons.frost.chillMoveSlowPerStack
    );
  },
  getTurnSlow(s) {
    return Math.min(
      COMBAT_CONFIG.multipliers.maxTurnSlow,
      s.chillStacks * COMBAT_CONFIG.dragons.frost.chillTurnSlowPerStack
    );
  },
  getBadge(s, entity) {
    if (s.chillStacks <= 0) return null;
    const slowPct = Math.round((1.0 - entity.getMoveSpeedMultiplier()) * 100);
    const isShatter = s.chillStacks >= COMBAT_CONFIG.dragons.frost.shatterMinStacks;
    return {
      icon: '❄️',
      text: isShatter ? `KIRILGAN x${s.chillStacks} (-%${slowPct})` : `Donma x${s.chillStacks} (-%${slowPct})`,
      color: isShatter ? '#bae6fd' : '#38bdf8'
    };
  },
  getVisualGlow(s) {
    if (s.chillStacks > 0) {
      return { hex: 0x7dd3fc, intensity: 0.45 + s.chillStacks * 0.14 };
    }
    return null;
  }
});

// 5) ZEHİR — Zehir Dumanı Kaplaması (10 sn üzerinde kalır -> Yeşil Alev her yerden patlatabilir!)
registerStatusEffect('venomCoated', {
  priority: 65,
  init(s) {
    s.venomCoatedTimer = 0.0;
    s.venomDetonateCooldown = 0.0;
  },
  reset(s) {
    s.venomCoatedTimer = 0.0;
    s.venomDetonateCooldown = 0.0;
  },
  apply(s, payload) {
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || COMBAT_CONFIG.dragons.venom.venomCoatedDuration;
    s.venomCoatedTimer = Math.max(s.venomCoatedTimer, dur);
  },
  update(s, dt) {
    if (s.venomCoatedTimer > 0) {
      s.venomCoatedTimer = Math.max(0, s.venomCoatedTimer - dt);
    }
    if (s.venomDetonateCooldown > 0) {
      s.venomDetonateCooldown = Math.max(0, s.venomDetonateCooldown - dt);
    }
  },
  getBadge(s) {
    if (s.venomCoatedTimer > 0) {
      return { icon: '☁️', text: `Dumanlı ${s.venomCoatedTimer.toFixed(1)}s`, color: '#4ade80' };
    }
    return null;
  },
  getVisualGlow(s, elapsed) {
    if (s.venomCoatedTimer > 0) {
      return { hex: 0x22c55e, intensity: 0.65 + Math.sin(elapsed * 9.0) * 0.18 };
    }
    return null;
  }
});

// 6) ZEHİR — Zehir Yükü (0..6 DoT + Patlama Çarpanı)
registerStatusEffect('poison', {
  priority: 55,
  init(s) {
    s.poisonStacks = 0;
    s.poisonTimer = 0.0;
  },
  reset(s) {
    s.poisonStacks = 0;
    s.poisonTimer = 0.0;
  },
  apply(s, payload) {
    const stacks = typeof payload === 'number' ? payload : (payload && payload.stacks) || 1;
    if (stacks <= 0) return;
    const cfg = COMBAT_CONFIG.dragons.venom;
    s.poisonStacks = Math.min(cfg.poisonMaxStacks, s.poisonStacks + stacks);
    s.poisonTimer = cfg.poisonDuration;
  },
  update(s, dt) {
    if (s.poisonTimer > 0) {
      s.poisonTimer = Math.max(0, s.poisonTimer - dt);
      if (s.poisonTimer <= 0) s.poisonStacks = 0;
    }
  },
  onDotTick(s, step, entity) {
    if (s.poisonStacks > 0) {
      entity.applyDamage({
        amount: s.poisonStacks * COMBAT_CONFIG.dragons.venom.poisonDotPerStack * step,
        element: 'venom',
        tag: 'ZEHİR',
        isDot: true
      });
    }
  },
  getBadge(s) {
    if (s.poisonStacks > 0) {
      return { icon: '☠️', text: `Zehir x${s.poisonStacks}`, color: '#84cc16' };
    }
    return null;
  },
  getVisualGlow(s) {
    if (s.poisonStacks > 0) {
      return { hex: 0x84cc16, intensity: 0.45 + s.poisonStacks * 0.1 };
    }
    return null;
  }
});

// 7) ZEHİR — Aşınma (+%25 alınan tüm hasarlar)
registerStatusEffect('corrosion', {
  priority: 50,
  init(s) {
    s.corrosionTimer = 0.0;
  },
  reset(s) {
    s.corrosionTimer = 0.0;
  },
  apply(s, payload) {
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || COMBAT_CONFIG.dragons.venom.corrosionDuration;
    s.corrosionTimer = Math.max(s.corrosionTimer, dur);
  },
  update(s, dt) {
    if (s.corrosionTimer > 0) {
      s.corrosionTimer = Math.max(0, s.corrosionTimer - dt);
    }
  },
  getDamageTakenMult(s) {
    return s.corrosionTimer > 0 ? 1.0 + COMBAT_CONFIG.multipliers.corrosionTakenBonus : 1.0;
  },
  getBadge(s) {
    if (s.corrosionTimer > 0) {
      return { icon: '🧪', text: 'Aşınma +%25', color: '#a3e635' };
    }
    return null;
  },
  getVisualGlow(s) {
    if (s.corrosionTimer > 0) {
      return { hex: 0xa3e635, intensity: 0.55 };
    }
    return null;
  }
});

// 8) RÜZGAR — Savunma Kalkanı (-%45 alınan hasar)
registerStatusEffect('windShield', {
  priority: 40,
  init(s) {
    s.windShieldActive = false;
  },
  reset(s) {
    s.windShieldActive = false;
  },
  apply(s, payload) {
    s.windShieldActive = Boolean(typeof payload === 'boolean' ? payload : payload && payload.active);
  },
  getDamageTakenMult(s) {
    return s.windShieldActive ? 1.0 - COMBAT_CONFIG.multipliers.windShieldDamageReduction : 1.0;
  },
  getBadge(s) {
    if (s.windShieldActive) {
      return { icon: '🌪️', text: 'Kalkan -%45', color: '#e0f2fe' };
    }
    return null;
  }
});

// ============================================================================
// ORTAK SAVAŞ VARLIĞI (CombatEntity) — Oyuncu, Kuklalar ve Gelecekteki Rakipler İçin
// ============================================================================
export function createCombatEntity({
  id,
  name = 'Hedef',
  maxHp = COMBAT_CONFIG.hp.dummyMaxHp,
  radius = 4.0,
  pos = new THREE.Vector3(),
  isPlayer = false,
  onDamage = null,
  onDeath = null,
  onRespawn = null
}) {
  const statuses = {};
  STATUS_REGISTRY.forEach((def) => {
    if (typeof def.init === 'function') def.init(statuses);
  });

  let passiveDamageTakenMult = 1.0;
  let currentMaxHp = maxHp;
  let hp = maxHp;
  let alive = true;
  let respawnTimer = 0.0;
  let dotTickAcc = 0.0;

  function clearStatuses() {
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.reset === 'function') def.reset(statuses);
    });
  }

  function setPassiveProfile(passive) {
    if (!passive) return;
    const prevRatio = currentMaxHp > 0 ? hp / currentMaxHp : 1.0;
    currentMaxHp = passive.maxHp || COMBAT_CONFIG.hp.playerMaxHp;
    hp = Math.max(1, Math.round(currentMaxHp * prevRatio));
    passiveDamageTakenMult = passive.damageTakenMult !== undefined ? passive.damageTakenMult : 1.0;
  }

  // --- GENEL & GENİŞLETİLEBİLİR DURUM API'Sİ ---
  function applyStatus(statusId, payload) {
    if (!alive) return;
    const def = STATUS_REGISTRY.get(statusId);
    if (def && typeof def.apply === 'function') {
      def.apply(statuses, payload, entity);
    }
  }

  // Ergonomik kısayollar (mevcut & yeni ejderhalar için temiz arayüz)
  function addBurnMeter(amount) {
    applyStatus('burn', amount);
  }

  function applyChill(stacksToAdd = 1) {
    applyStatus('chill', stacksToAdd);
  }

  function applyConductive(duration = COMBAT_CONFIG.dragons.lightning.conductiveDuration) {
    applyStatus('conductive', duration);
  }

  function addShockMeter(amount, opts = null) {
    applyStatus('shock', opts ? { amount, ...opts } : amount);
  }

  function forceTriggerShock(tag = '3x ÇARPILMA!') {
    applyStatus('shock', { forceFull: true, tag });
  }

  function triggerShock(duration = COMBAT_CONFIG.dragons.lightning.shockDuration, burstDamage = 0, ignoreCooldown = true) {
    applyStatus('shock', { instant: true, duration, burstDamage, ignoreCooldown });
  }

  function applyVenomCoating(duration = COMBAT_CONFIG.dragons.venom.venomCoatedDuration) {
    applyStatus('venomCoated', duration);
  }

  function consumeVenomCoating() {
    const wasCoated = statuses.venomCoatedTimer > 0;
    statuses.venomCoatedTimer = 0.0;
    return wasCoated;
  }

  function canDetonateVenom() {
    return statuses.venomDetonateCooldown <= 0;
  }

  function markVenomDetonated() {
    statuses.venomDetonateCooldown = COMBAT_CONFIG.dragons.venom.detonateChainCooldown;
  }

  function applyPoison(stacksToAdd = 1) {
    applyStatus('poison', stacksToAdd);
  }

  function consumePoisonStacks() {
    const count = statuses.poisonStacks || 0;
    statuses.poisonStacks = 0;
    statuses.poisonTimer = 0.0;
    return count;
  }

  function applyCorrosion(duration = COMBAT_CONFIG.dragons.venom.corrosionDuration) {
    applyStatus('corrosion', duration);
  }

  function setWindShield(active) {
    applyStatus('windShield', Boolean(active));
  }

  function isControlLocked() {
    if (!alive) return false;
    for (const def of STATUS_REGISTRY.values()) {
      if (typeof def.isControlLocked === 'function' && def.isControlLocked(statuses)) {
        return true;
      }
    }
    return false;
  }

  function getDamageTakenMultiplier(element = 'neutral', extraMult = 1.0) {
    let mult = Math.max(0.05, extraMult) * passiveDamageTakenMult;
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.getDamageTakenMult === 'function') {
        mult *= def.getDamageTakenMult(statuses, element);
      }
    });
    return mult;
  }

  function getMoveSpeedMultiplier() {
    let slow = 0.0;
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.getMoveSlow === 'function') {
        slow = Math.max(slow, def.getMoveSlow(statuses));
      }
    });
    return 1.0 - THREE.MathUtils.clamp(slow, 0, 0.85);
  }

  function getTurnSpeedMultiplier() {
    let slow = 0.0;
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.getTurnSlow === 'function') {
        slow = Math.max(slow, def.getTurnSlow(statuses));
      }
    });
    return 1.0 - THREE.MathUtils.clamp(slow, 0, 0.85);
  }

  function applyDamage({
    amount = 0,
    element = 'neutral',
    extraMult = 1.0,
    tag = '',
    isDot = false
  }) {
    if (!alive || amount <= 0) {
      return { finalDamage: 0, mult: 1.0, killed: false };
    }
    const mult = getDamageTakenMultiplier(element, extraMult);
    const finalDamage = Math.max(1, Math.round(amount * mult));
    hp = Math.max(0, hp - finalDamage);

    const killed = hp <= 0;
    if (typeof onDamage === 'function') {
      onDamage({ entity, finalDamage, mult, element, tag, isDot, killed });
    }

    if (killed) {
      alive = false;
      clearStatuses();
      if (!isPlayer) {
        respawnTimer = COMBAT_CONFIG.hp.dummyRespawnSeconds;
      }
      if (typeof onDeath === 'function') {
        onDeath(entity);
      }
    }

    return { finalDamage, mult, killed };
  }

  function heal(amount) {
    if (!alive || amount <= 0) return;
    hp = Math.min(currentMaxHp, hp + amount);
  }

  function resetFull() {
    hp = currentMaxHp;
    alive = true;
    respawnTimer = 0.0;
    clearStatuses();
    if (typeof onRespawn === 'function') {
      onRespawn(entity);
    }
  }

  function getActiveStatusBadges() {
    const out = [];
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.getBadge === 'function') {
        const badge = def.getBadge(statuses, entity);
        if (badge) out.push(badge);
      }
    });
    return out;
  }

  function getActiveMeters() {
    const out = [];
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.getMeter === 'function') {
        const meter = def.getMeter(statuses, entity);
        if (meter) out.push(meter);
      }
    });
    return out;
  }

  function getDominantVisualGlow(elapsed) {
    let best = null;
    let bestPriority = -1;
    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.getVisualGlow === 'function') {
        const glow = def.getVisualGlow(statuses, elapsed);
        if (glow && def.priority >= bestPriority) {
          bestPriority = def.priority;
          best = glow;
        }
      }
    });
    return best;
  }

  function update(dt) {
    if (!alive) {
      if (!isPlayer && respawnTimer > 0) {
        respawnTimer -= dt;
        if (respawnTimer <= 0) {
          resetFull();
        }
      }
      return;
    }

    STATUS_REGISTRY.forEach((def) => {
      if (typeof def.update === 'function') {
        def.update(statuses, dt, entity);
      }
    });

    // Periyodik DoT (saniyede 2 vuruş)
    dotTickAcc += dt;
    if (dotTickAcc >= 0.5) {
      const step = dotTickAcc;
      dotTickAcc = 0.0;
      STATUS_REGISTRY.forEach((def) => {
        if (alive && typeof def.onDotTick === 'function') {
          def.onDotTick(statuses, step, entity);
        }
      });
    }
  }

  const entity = {
    id,
    name,
    isPlayer,
    radius,
    pos,
    statuses,
    get hp() {
      return hp;
    },
    get maxHp() {
      return currentMaxHp;
    },
    get alive() {
      return alive;
    },
    get respawnTimer() {
      return respawnTimer;
    },
    setPassiveProfile,
    applyStatus,
    addBurnMeter,
    applyChill,
    applyConductive,
    addShockMeter,
    forceTriggerShock,
    triggerShock,
    applyVenomCoating,
    consumeVenomCoating,
    canDetonateVenom,
    markVenomDetonated,
    applyPoison,
    consumePoisonStacks,
    applyCorrosion,
    setWindShield,
    isControlLocked,
    getDamageTakenMultiplier,
    getMoveSpeedMultiplier,
    getTurnSpeedMultiplier,
    getActiveStatusBadges,
    getActiveMeters,
    getDominantVisualGlow,
    applyDamage,
    heal,
    resetFull,
    clearStatuses,
    update
  };

  return entity;
}
