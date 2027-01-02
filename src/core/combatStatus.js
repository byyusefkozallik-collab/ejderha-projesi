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
  update(s, dt, entity) {
    const cfg = COMBAT_CONFIG.dragons.fire;
    if (s.isBurning) {
      // Rüzgarla Sönen Yanma: Yerde/yavaşken (< 18 m/sn) sönmez; uçup hızlandıkça (~38 m/sn'de 2 sn'de) söner!
      const spd = (entity && typeof entity.currentSpeed === 'number') ? entity.currentSpeed : 0.0;
      const minSpd = cfg.burnQuenchMinSpeed || 18.0;
      if (spd >= minSpd) {
        const refSpd = cfg.burnQuenchRefSpeed || 38.0;
        const speedRatio = Math.max(0.25, (spd - minSpd * 0.5) / Math.max(1.0, refSpd - minSpd * 0.5));
        const quenchRate = (cfg.burnQuenchBaseRate || 50.0) * speedRatio;
        s.burnMeter = Math.max(0, s.burnMeter - quenchRate * dt);
        if (s.burnMeter <= 0) {
          s.isBurning = false;
        }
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
      const rate = COMBAT_CONFIG.dragons.fire.burnMaxHpPerSec || 0.025;
      entity.applyDamage({
        amount: entity.maxHp * rate * step,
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

// 4) BUZ — Yeni Donma Mekaniği (0 -> 100 Bar: ağır manevra/dönüş kısıtlaması + fullenince %10 MaxHP ani hasar + +%15 tüm hasarlar!)
registerStatusEffect('chill', {
  priority: 75,
  init(s) {
    s.chillMeter = 0.0;
    s.chillStacks = 0; // Geriye dönük uyumluluk için (0..5)
    s.chillGraceTimer = 0.0;
    s.isFrozen = false;
  },
  reset(s) {
    s.chillMeter = 0.0;
    s.chillStacks = 0;
    s.chillGraceTimer = 0.0;
    s.isFrozen = false;
  },
  apply(s, payload, entity) {
    const cfg = COMBAT_CONFIG.dragons.frost;
    let amount = 0;
    if (typeof payload === 'number') {
      // Eski 1..5 arası küçük stack çağrıları otomatik %20'şer bar puanına çevrilir; > 5 ise doğrudan bar puanıdır
      amount = payload <= 5 ? payload * 20 : payload;
    } else if (payload) {
      amount = payload.amount !== undefined ? payload.amount : (payload.stacks || 1) * 20;
    }
    if (amount <= 0) return;

    s.chillGraceTimer = cfg.chillGraceDuration;
    if (s.isFrozen) {
      // Donmuş haldeyken barı sonsuza kilitlemeden hafifçe tazele (en fazla %20 oranında)
      s.chillMeter = Math.min(cfg.chillThreshold, s.chillMeter + amount * 0.2);
      s.chillStacks = Math.ceil((s.chillMeter / cfg.chillThreshold) * 5);
      return;
    }

    s.chillMeter = Math.min(cfg.chillThreshold, s.chillMeter + amount);
    s.chillStacks = Math.ceil((s.chillMeter / cfg.chillThreshold) * 5);

    if (s.chillMeter >= cfg.chillThreshold) {
      s.chillMeter = cfg.chillThreshold;
      s.chillStacks = 5;
      s.isFrozen = true;
      // Bar fullendiğinde anında hedefin maksimum canının %10'u kadar ani hasar!
      const burstDmg = Math.max(1, Math.round(entity.maxHp * (cfg.frozenMaxHpBurstRatio || 0.10)));
      entity.applyDamage({
        amount: burstDmg,
        element: 'frost',
        tag: 'DONMA PATLAMASI!'
      });
    }
  },
  update(s, dt) {
    const cfg = COMBAT_CONFIG.dragons.frost;
    if (s.isFrozen) {
      s.chillMeter = Math.max(0, s.chillMeter - (cfg.frozenDrainPerSec || 16.5) * dt);
      s.chillStacks = Math.ceil((s.chillMeter / cfg.chillThreshold) * 5);
      if (s.chillMeter <= 0) {
        s.isFrozen = false;
        s.chillStacks = 0;
      }
    } else if (s.chillMeter > 0) {
      if (s.chillGraceTimer > 0) {
        s.chillGraceTimer = Math.max(0, s.chillGraceTimer - dt);
      } else {
        s.chillMeter = Math.max(0, s.chillMeter - (cfg.chillMeterDecayPerSec || 15.0) * dt);
        s.chillStacks = Math.ceil((s.chillMeter / cfg.chillThreshold) * 5);
      }
    }
  },
  getDamageTakenMult(s) {
    // Donma etkisi devam ettiği sürece hedef aldığı TÜM hasarları +%15 fazla alır!
    if (s.isFrozen && s.chillMeter > 0) {
      return COMBAT_CONFIG.multipliers.frozenAllDamageBonusMult || 1.15;
    }
    return 1.0;
  },
  getMoveSlow(s) {
    const cfg = COMBAT_CONFIG.dragons.frost;
    const ratio = s.isFrozen ? 1.0 : THREE.MathUtils.clamp(s.chillMeter / cfg.chillThreshold, 0, 1);
    return Math.min(COMBAT_CONFIG.multipliers.maxMoveSlow, ratio * (cfg.chillMaxMoveSlow || 0.34));
  },
  getTurnSlow(s) {
    // Asıl belirgin etki: Ağır manevra ve dönüş kısıtlaması!
    const cfg = COMBAT_CONFIG.dragons.frost;
    const ratio = s.isFrozen ? 1.0 : THREE.MathUtils.clamp(s.chillMeter / cfg.chillThreshold, 0, 1);
    return Math.min(COMBAT_CONFIG.multipliers.maxTurnSlow, ratio * (cfg.chillMaxTurnSlow || 0.68));
  },
  getBadge(s) {
    if (s.isFrozen) {
      return { icon: '🧊', text: `DONMUŞ +%15 HASAR (%${Math.ceil(s.chillMeter)})`, color: '#e0f2fe' };
    }
    if (s.chillMeter >= 5) {
      const turnPct = Math.round((s.chillMeter / 100) * 68);
      return { icon: '❄️', text: `Donma %${Math.round(s.chillMeter)} (Manevra -%${turnPct})`, color: '#38bdf8' };
    }
    return null;
  },
  getMeter(s) {
    if (s.chillMeter <= 1) return null;
    const ratio = s.chillMeter / COMBAT_CONFIG.dragons.frost.chillThreshold;
    return {
      id: 'chill',
      label: s.isFrozen ? 'DONMUŞ (+%15)' : 'DONMA BARI',
      ratio,
      color: s.isFrozen
        ? 'linear-gradient(90deg, #0284c7 0%, #38bdf8 50%, #ffffff 100%)'
        : 'linear-gradient(90deg, #0369a1 0%, #38bdf8 100%)',
      active: s.isFrozen
    };
  },
  getVisualGlow(s, elapsed) {
    if (s.isFrozen) {
      return { hex: 0xbae6fd, intensity: 1.05 + Math.sin(elapsed * 12.0) * 0.2 };
    }
    if (s.chillMeter >= 15) {
      return { hex: 0x38bdf8, intensity: 0.35 + (s.chillMeter / 100) * 0.55 };
    }
    return null;
  }
});

// 5) ZEHİR — Gaz / Dumanlı (1. Yetenek Duman: -%8 hareket hızı + 5 DPS + Yeşil Alev ile patlatılabilir!)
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
  onDotTick(s, step, entity) {
    if (s.venomCoatedTimer > 0) {
      entity.applyDamage({
        amount: (COMBAT_CONFIG.dragons.venom.venomCoatedDps || 5) * step,
        element: 'venom',
        tag: 'GAZ',
        isDot: true
      });
    }
  },
  getMoveSlow(s) {
    return s.venomCoatedTimer > 0 ? (COMBAT_CONFIG.dragons.venom.venomCoatedSlow || 0.08) : 0.0;
  },
  getBadge(s) {
    if (s.venomCoatedTimer > 0) {
      return { icon: '☁️', text: `Dumanlı ${s.venomCoatedTimer.toFixed(1)}s (-%8)`, color: '#4ade80' };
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

// 6) ZEHİR — Zehir (Yalnızca 4. Yetenek Bulaşıcı Sıvı: 6 sn boyunca saniyede %1.5 MaxHP!)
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
  apply(s) {
    const cfg = COMBAT_CONFIG.dragons.venom;
    s.poisonStacks = 1;
    s.poisonTimer = cfg.poisonDuration || 6.0;
  },
  update(s, dt) {
    if (s.poisonTimer > 0) {
      s.poisonTimer = Math.max(0, s.poisonTimer - dt);
      if (s.poisonTimer <= 0) s.poisonStacks = 0;
    }
  },
  onDotTick(s, step, entity) {
    if (s.poisonTimer > 0) {
      const rate = COMBAT_CONFIG.dragons.venom.poisonMaxHpPerSec || 0.015;
      entity.applyDamage({
        amount: entity.maxHp * rate * step,
        element: 'venom',
        tag: 'ZEHİR',
        isDot: true
      });
    }
  },
  getBadge(s) {
    if (s.poisonTimer > 0) {
      return { icon: '☠️', text: `Zehir ${s.poisonTimer.toFixed(1)}s (%1.5/s)`, color: '#84cc16' };
    }
    return null;
  },
  getVisualGlow(s) {
    if (s.poisonTimer > 0) {
      return { hex: 0x84cc16, intensity: 0.62 };
    }
    return null;
  }
});

// 6B) ZEHİR — Asit (3. Yetenek Toksik Kozalar: 4 sn boyunca +%20 alınan hasar Aşındırma + 20 DPS!)
registerStatusEffect('acid', {
  priority: 68,
  init(s) {
    s.acidTimer = 0.0;
  },
  reset(s) {
    s.acidTimer = 0.0;
  },
  apply(s, payload) {
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || COMBAT_CONFIG.dragons.venom.acidDuration || 4.0;
    s.acidTimer = Math.max(s.acidTimer, dur);
  },
  update(s, dt) {
    if (s.acidTimer > 0) {
      s.acidTimer = Math.max(0, s.acidTimer - dt);
    }
  },
  onDotTick(s, step, entity) {
    if (s.acidTimer > 0) {
      entity.applyDamage({
        amount: (COMBAT_CONFIG.dragons.venom.acidDps || 20) * step,
        element: 'venom',
        tag: 'ASİT',
        isDot: true
      });
    }
  },
  getDamageTakenMult(s) {
    if (s.acidTimer > 0) {
      return 1.0 + (COMBAT_CONFIG.dragons.venom.acidTakenBonus || 0.20);
    }
    return 1.0;
  },
  getBadge(s) {
    if (s.acidTimer > 0) {
      return { icon: '🧪', text: `Asit ${s.acidTimer.toFixed(1)}s (+%20)`, color: '#a3e635' };
    }
    return null;
  },
  getVisualGlow(s, elapsed) {
    if (s.acidTimer > 0) {
      return { hex: 0x39ff14, intensity: 0.72 + Math.sin(elapsed * 12.0) * 0.2 };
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

// 8) ZEHİR — Bulaşıcı Sıvı Yavaşlatması (%15 hareket & dönüş yavaşlatması)
registerStatusEffect('acidSlow', {
  priority: 48,
  init(s) {
    s.acidSlowTimer = 0.0;
  },
  reset(s) {
    s.acidSlowTimer = 0.0;
  },
  apply(s, payload) {
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || COMBAT_CONFIG.dragons.venom.acidSlowDuration;
    s.acidSlowTimer = Math.max(s.acidSlowTimer, dur);
  },
  update(s, dt) {
    if (s.acidSlowTimer > 0) {
      s.acidSlowTimer = Math.max(0, s.acidSlowTimer - dt);
    }
  },
  getMoveSlow(s) {
    return s.acidSlowTimer > 0 ? COMBAT_CONFIG.dragons.venom.acidSlowAmount : 0.0;
  },
  getTurnSlow(s) {
    return s.acidSlowTimer > 0 ? COMBAT_CONFIG.dragons.venom.acidSlowAmount : 0.0;
  },
  getBadge(s) {
    if (s.acidSlowTimer > 0) {
      return { icon: '🧪', text: `Asit -%15 (${s.acidSlowTimer.toFixed(1)}s)`, color: '#86efac' };
    }
    return null;
  }
});

// 9) RÜZGAR — Savunma Kalkanı (-%45 alınan hasar)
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

// 10) SU — Islak (wet: şimdilik işlevsiz/pasif altyapı & görsel rozet; ileride element sinerjilerine açık!)
registerStatusEffect('wet', {
  priority: 35,
  init(s) {
    s.wetTimer = 0.0;
  },
  reset(s) {
    s.wetTimer = 0.0;
  },
  apply(s, payload) {
    const cfg = COMBAT_CONFIG.dragons.water;
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || (cfg && cfg.wetDuration) || 6.0;
    s.wetTimer = Math.max(s.wetTimer, dur);
  },
  update(s, dt) {
    if (s.wetTimer > 0) {
      s.wetTimer = Math.max(0, s.wetTimer - dt);
    }
  },
  getBadge(s) {
    if (s.wetTimer > 0) {
      return { icon: '💧', text: `Islak ${s.wetTimer.toFixed(1)}s`, color: '#38f2ff' };
    }
    return null;
  },
  getVisualGlow(s, elapsed) {
    if (s.wetTimer > 0) {
      return { hex: 0x22d3ee, intensity: 0.30 + Math.sin(elapsed * 6.5) * 0.08 };
    }
    return null;
  }
});

// 11) SU — Su Hapsi (waterTrap: 1.7 sn tam kilit — hareket & yetenek kapalı, kamera serbest; hız kademeli 0'a iner!)
registerStatusEffect('waterTrap', {
  priority: 105,
  init(s) {
    s.waterTrapTimer = 0.0;
    s.waterTrapDuration = 1.7;
    s.waterTrapCooldownTimer = 0.0;
  },
  reset(s) {
    s.waterTrapTimer = 0.0;
    s.waterTrapDuration = 1.7;
    s.waterTrapCooldownTimer = 0.0;
  },
  apply(s, payload) {
    const cfg = COMBAT_CONFIG.dragons.water;
    const ignoreCooldown = Boolean(payload && payload.ignoreCooldown);
    if (!ignoreCooldown && (s.waterTrapTimer > 0 || s.waterTrapCooldownTimer > 0)) return;
    const dur = typeof payload === 'number'
      ? payload
      : (payload && payload.duration) || (cfg && cfg.bubbleTrapDuration) || 1.7;
    s.waterTrapDuration = Math.max(0.2, dur);
    s.waterTrapTimer = s.waterTrapDuration;
    if (!ignoreCooldown) {
      s.waterTrapCooldownTimer = (cfg && cfg.bubbleTrapCooldownPerTarget) || 5.5;
    }
  },
  update(s, dt) {
    if (s.waterTrapTimer > 0) {
      s.waterTrapTimer = Math.max(0, s.waterTrapTimer - dt);
    } else if (s.waterTrapCooldownTimer > 0) {
      s.waterTrapCooldownTimer = Math.max(0, s.waterTrapCooldownTimer - dt);
    }
  },
  isControlLocked(s) {
    return s.waterTrapTimer > 0;
  },
  getBadge(s) {
    if (s.waterTrapTimer > 0) {
      return { icon: '🫧', text: `SU HAPSİ ${s.waterTrapTimer.toFixed(1)}s`, color: '#67e8f9' };
    }
    return null;
  },
  getMeter(s) {
    if (s.waterTrapTimer > 0) {
      return {
        id: 'waterTrap',
        label: 'SU HAPSİ',
        ratio: s.waterTrapTimer / Math.max(0.1, s.waterTrapDuration),
        color: 'linear-gradient(90deg, #0284c7 0%, #22d3ee 55%, #e0fcff 100%)',
        active: true
      };
    }
    return null;
  },
  getVisualGlow(s, elapsed) {
    if (s.waterTrapTimer > 0) {
      return { hex: 0x38e8ff, intensity: 0.78 + Math.sin(elapsed * 14.0) * 0.18 };
    }
    return null;
  }
});

// 12) SU — Akıntı Küresi (waterShield: mermi, lazer ve nefes saldırılarını tamamen yutar; ejderhayı yavaşlatır!)
registerStatusEffect('waterShield', {
  priority: 95,
  init(s) {
    s.waterShieldActive = false;
    s.waterShieldTimer = 0.0;
  },
  reset(s) {
    s.waterShieldActive = false;
    s.waterShieldTimer = 0.0;
  },
  apply(s, payload) {
    const active = typeof payload === 'boolean' ? payload : Boolean(payload && payload.active);
    s.waterShieldActive = active;
    if (active) {
      const dur = payload && typeof payload.duration === 'number'
        ? payload.duration
        : (COMBAT_CONFIG.dragons.water && COMBAT_CONFIG.dragons.water.shieldDuration) || 3.5;
      s.waterShieldTimer = dur;
    } else {
      s.waterShieldTimer = 0.0;
    }
  },
  update(s, dt) {
    if (s.waterShieldActive && s.waterShieldTimer > 0) {
      s.waterShieldTimer = Math.max(0, s.waterShieldTimer - dt);
      if (s.waterShieldTimer <= 0) {
        s.waterShieldActive = false;
      }
    }
  },
  getMoveSlow(s) {
    if (!s.waterShieldActive) return 0.0;
    return (COMBAT_CONFIG.dragons.water && COMBAT_CONFIG.dragons.water.shieldMoveSlow) || 0.42;
  },
  getBadge(s) {
    if (s.waterShieldActive) {
      return { icon: '🌊', text: `Akıntı Küresi ${s.waterShieldTimer.toFixed(1)}s`, color: '#67f3ff' };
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

  function applyAcidSlow(duration = COMBAT_CONFIG.dragons.venom.acidSlowDuration) {
    applyStatus('acidSlow', duration);
  }

  function setWindShield(active) {
    applyStatus('windShield', Boolean(active));
  }

  function applyWet(duration) {
    const cfg = COMBAT_CONFIG.dragons.water;
    applyStatus('wet', duration !== undefined ? duration : (cfg && cfg.wetDuration) || 6.0);
  }

  function applyWaterTrap(duration, opts = null) {
    const cfg = COMBAT_CONFIG.dragons.water;
    const dur = duration !== undefined ? duration : (cfg && cfg.bubbleTrapDuration) || 1.7;
    applyStatus('waterTrap', opts ? { duration: dur, ...opts } : { duration: dur });
  }

  function setWaterShield(active, duration) {
    applyStatus('waterShield', { active: Boolean(active), duration });
  }

  function isWaterTrapped() {
    return alive && (statuses.waterTrapTimer || 0) > 0;
  }

  function getWaterTrapSpeedScale() {
    if (!alive || !statuses.waterTrapTimer || statuses.waterTrapTimer <= 0) return 1.0;
    const dur = Math.max(0.1, statuses.waterTrapDuration || 1.7);
    const progress = THREE.MathUtils.clamp(1.0 - statuses.waterTrapTimer / dur, 0, 1);
    return Math.pow(Math.max(0, 1.0 - progress), 1.65);
  }

  function isWaterShieldActive() {
    return alive && Boolean(statuses.waterShieldActive);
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
    isDot = false,
    bypassWaterShield = false
  }) {
    if (!alive || amount <= 0) {
      return { finalDamage: 0, mult: 1.0, killed: false, absorbed: false };
    }
    // Akıntı Küresi (Su 3): Dışarıdan gelen tüm direkt saldırı, mermi, lazer ve nefes hasarlarını yutar!
    if (statuses.waterShieldActive && !isDot && !bypassWaterShield) {
      return { finalDamage: 0, mult: 0.0, killed: false, absorbed: true };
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

  function applyAcid(duration) {
    applyStatus('acid', duration !== undefined ? { duration } : {});
  }

  const entity = {
    id,
    name,
    isPlayer,
    radius,
    pos,
    statuses,
    currentSpeed: 0.0,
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
    applyAcid,
    applyAcidSlow,
    setWindShield,
    applyWet,
    applyWaterTrap,
    setWaterShield,
    isWaterTrapped,
    getWaterTrapSpeedScale,
    isWaterShieldActive,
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
