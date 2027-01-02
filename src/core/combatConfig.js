// Merkezi Savaş, Can (HP), Hasar Çarpanı, Durum Etkisi ve Ejderha Pasif Ayarları
// Geliştirmeye Açık Yapı: Yeni yetenekler (Slot 3, 4...) veya yeni ejderhalar
// registerDragonCombatConfig / registerAbilityConfig ile doğrudan eklenebilir.

export const COMBAT_CONFIG = {
  hp: {
    playerMaxHp: 1000,
    dummyMaxHp: 1000,
    dummyRespawnSeconds: 3.0
  },

  multipliers: {
    corrosionTakenBonus: 0.25,        // Zehir Aşınması: +%25 alınan hasar (x1.25)
    shatterBonusMult: 1.45,           // Buz Kırılganlığı (4+ Donma): x1.45 hasar
    conductiveLaserMult: 1.40,        // Yıldırım Yüklü hedefe Lazer: x1.40 hasar
    burnFireBonusMult: 1.12,          // Alev Pasifi (Kor Hiddeti): yanan hedefe +%12 Alev hasarı
    windShieldDamageReduction: 0.45,  // Rüzgar Kalkanı aktifken: -%45 alınan hasar
    maxMoveSlow: 0.55,                // Donma hareket yavaşlatma tavanı (%55)
    maxTurnSlow: 0.72,                // Yeni Donma ağır manevra/dönüş kısıtlaması tavanı (%72)
    frozenAllDamageBonusMult: 1.15,   // Donma aktifken alınan TÜM hasarlara +%15 bonus!
    wallSlamSpeedThreshold: 14.0,     // Duvar Çarpması minimum hız eşiği (m/sn)
    wallSlamDamage: 110               // Duvar Çarpması ek hasarı
  },

  dragons: {
    fire: {
      passive: {
        name: 'Kor Hiddeti',
        summary: '1120 HP · Yanan hedefe +%12 Alev hasarı',
        maxHp: 1120,
        speedMult: 1.0,
        turnMult: 1.0,
        damageTakenMult: 1.0
      },
      // Yetenek 1: Şarjlı Alev Topu (1x -> 3x boyut, hasar ve Yanma Barı dolumu)
      fireballBaseDamage: 56,         // 1x: 56 | 2x: 126 | 3x: 210 (şarj ödüllü eğri)
      fireballMaxChargeTime: 3.0,     // 0 sn = 1x, 1.5 sn = 2x, 3.0 sn = 3x
      fireballScaleMin: 1.0,
      fireballScaleMax: 3.0,
      fireballOverchargeBonus: 0.125, // 3x tam şarjda ekstra ölçek ödülü
      fireballBurnFillPerScale: 25,   // 1x = %25, 2x = %50, 3x = %75 Yanma Barı
      // Yetenek 2: Alev Nefesi (basınca anında çıkar -> düşük anlık DPS, aynı Yanma Barı'nı doldurur)
      flameStreamDps: 42,
      flameBurnFillPerSec: 34,        // ~2.9 sn kesintisiz püskürtme veya 3x top + 0.75 sn püskürtme = %100
      // Ortak Yanma Barı (0 -> 100 dolunca tutuşur; yerde dururken sönmez, uçup hızlanınca ~2 sn'de rüzgarla söner!)
      burnThreshold: 100,
      burnMeterGrace: 2.0,            // Son alev temasından 2 sn sonra soğumaya başlar
      burnMeterDecayPerSec: 10.0,     // Henüz tutuşmadıysa soğuma hızı
      burnQuenchMinSpeed: 18.0,       // Bu hızın altındayken (yerde/dururken) yanma sönmez!
      burnQuenchRefSpeed: 38.0,       // Normal uçuş hızında (38 m/sn) tam ~2.0 sn'de söner (50/sn)
      burnQuenchBaseRate: 50.0,       // Referans hızda saniyelik sönme hızı (100 / 50 = 2.0 sn)
      burnBurstOnFull: 20,            // %100 dolduğunda hafif "TUTUŞTU!" patlaması
      burnMaxHpPerSec: 0.025,         // Saniyede %2.5 MaxHP!
      // Yetenek 3: Meteor Yağmuru (3 Aşamalı: 1: 6 top | 2: 11 top | 3: 6sn Volkan Püskürmesi 0.3sn aralıkla!)
      meteorTierTimes: [1.0, 2.1, 3.3],
      meteorChargeTime: 3.3,
      meteorCooldown: 9.0,
      meteorCount: 6,
      meteorTier2Bonus: 5,
      meteorVolcanoDuration: 6.0,
      meteorVolcanoInterval: 0.24,
      meteorDirectDamage: 72,
      meteorDirectBurnFill: 35,
      meteorBlastRadius: 5.5,
      lavaPoolDuration: 10.0,
      lavaPoolRadius: 5.5,
      lavaPoolDps: 16,
      lavaPoolBurnFillPerSec: 14,
      lavaMaxDropHeight: 220.0,       // Bu düşüşten sonra FPS için lav bırakmaz
      lavaMaxPlayerDist: 280.0,       // Oyuncudan bu mesafeden uzakta lav bırakmaz
      // Yetenek 4: Alev Oku (Yalnızca Hover; görünmez yay pozu, orta mesafe düz -> sniper yerçekimi, direkt Yanma!)
      fireArrowChargeTime: 2.5,
      fireArrowCooldown: 10.0,
      fireArrowSpeed: 132.0,          // Hızlı ama sniper mesafesinde yerçekimi hesabı gerektirir
      fireArrowFlatRange: 130.0,      // İlk 130m boyunca ip gibi düz gider, sonrası yerçekimli!
      fireArrowGravity: 34.0,
      fireArrowMinDamage: 90,
      fireArrowMaxDamage: 270,
      fireArrowBlastRadius: 13.0,
      abilities: {}
    },

    frost: {
      passive: {
        name: 'Buzul Zırhı',
        summary: '1250 HP · -%10 alınan hasar',
        maxHp: 1250,                  // Gerçek tank (+100 HP güçlendirme)
        speedMult: 0.96,
        turnMult: 0.96,
        damageTakenMult: 0.90
      },
      // Global Yeni Donma Mekaniği (0 -> 100 Bar: ağır manevra cezası + fullenince %10 MaxHP ani hasar + +%15 tüm hasarlar!)
      chillThreshold: 100,
      chillMaxMoveSlow: 0.34,         // Hareket yavaşlaması (%34)
      chillMaxTurnSlow: 0.68,         // Asıl belirgin etki: Ağır manevra/dönüş kısıtlaması (%68!)
      chillGraceDuration: 3.5,        // Son temastan sonra 3.5 sn sabit kalır
      chillMeterDecayPerSec: 15.0,    // Ardından saniyede 15 azalır
      frozenDrainPerSec: 20.0,        // Fullenince tam 5.0 sn boyunca Donmuş (+%15 tüm hasarlar) kalır
      frozenMaxHpBurstRatio: 0.045,   // Bar fullendiğinde anında MaxHP'nin %4.5'i kadar ani hasar!
      // Yetenek 1: Buzul Kılıcı (3'lü ardışık ağız kesmesi — Elden Ring Adula)
      bladeComboDamage: [68, 76, 108],
      bladeComboChill: [26, 28, 40],
      bladeMeleeBonusDmg: 30,
      bladeMeleeBonusChill: 14,
      bladeComboWindow: 1.55,
      bladeStepCooldown: 0.25,
      bladeFullCooldown: 2.0,
      bladeWaveSpeed: 135.0,
      bladeWaveRange: [144, 156, 192],
      // Yetenek 2: Buz Nefesi (Yoğun Soğuk Toz & Donmuş Sis — görsel duman sınırıyla birebir hitbox!)
      breathDps: 56,
      breathChillPerSec: 36,
      breathRange: 48.0,
      // Yetenek 3: Kar Fırtınası (Havada 1x, Yerde tam 2x genişlik!)
      stormAirDamage: 145,
      stormGroundDamage: 185,
      stormAirChillFill: 65,
      stormGroundChillFill: 100,
      stormCooldown: 9.5,
      // Yetenek 4: Yatay Buzul Hortumu (Ulti — Hover'da dışarıdan güç topla, pompalı gibi genişleyerek saç!)
      glacierChargeTime: 2.1,
      glacierMinRatio: 0.45,
      glacierSpeed: 64.0,
      glacierDuration: 3.6,
      glacierStartRadius: 6.8,
      glacierEndRadius: 32.0,
      glacierDps: 86,
      glacierChillPerSec: 48,
      glacierPushImpulse: 18.0,
      glacierCooldown: 13.0,
      abilities: {}
    },

    lightning: {
      passive: {
        name: 'Aşırı Yük',
        summary: '940 HP · +%6 hız & +%6 manevra',
        maxHp: 940,
        speedMult: 1.06,
        turnMult: 1.06,
        damageTakenMult: 1.0
      },
      // Yetenek 1: Yıldırım Mızrağı (100/200/300% -> 1/2/3 ardışık top! Her top %30 bar, 3x tam isabet direkt Çarpılma!)
      spearBaseDamage: 74,
      spearTierChargeTime: 1.2,       // 100% = 1.2sn, 200% = 2.4sn, 300% = 3.6sn
      spearBurstInterval: 0.16,       // Ardışık atış aralığı (sn)
      spearShockFill: 30,             // Her top tam %30 Çarpılma Barı doldurur
      conductiveDuration: 6.5,
      // Yetenek 2: Yıldırım Lazeri (%100 3 sn şarj şartlı -> son 2.5 sn kükreme, 3 sn ışın, Yüklü'ye x1.40 + Çarpılma!)
      laserDps: 118,
      laserShockRatePerSec: 56,       // Yüklü hedefte +%35 daha hızlı dolar (~1.3 sn)
      shockThreshold: 100,
      shockMeterGrace: 5.0,           // Son vuruştan 5 sn geçtikten sonra azalmaya başlar!
      shockMeterDecayPerSec: 12.0,
      shockBurstDamage: 50,           // Kontrol bazlı olduğu için %MaxHP değil sabit 50 ani hasar
      shockDuration: 1.5,             // 1.5 sn Çarpılma: ejderha kontrol edilemez, dümdüz ileri uçar, aksiyon alamaz!
      shockCooldownPerTarget: 10.0,   // Çarpılma tetiklenen hedefte 10 sn tekrar tetiklenemez (kişi başı)
      // Yetenek 3: Şimşek Atılışı (%300 uçuş hızı, ~2.5 sn enerji barı, %40+ yarım şarjla daha kısa atılış)
      dashChargeTime: 1.6,
      dashMinChargeRatio: 0.4,
      dashMaxDuration: 2.5,
      dashSpeedMult: 3.0,
      dashCooldown: 8.5,
      // Yetenek 4: Büyük Şimşek Mızrağı (Hover + Görünmez Bar ~2sn + 3sn Sağ Tık Penceresi / Elde Patlama -> Çarpılma)
      giantSpearChargeTime: 2.0,
      giantSpearReadyWindow: 3.0,
      giantSpearCooldown: 11.0,
      giantSpearDamage: 245,
      giantSpearSplashDamage: 110,
      giantSpearBlastRadius: 14.0,
      giantSpearSplashShockFill: 45,
      abilities: {}
    },

    venom: {
      passive: {
        name: 'Toksik Metabolizma',
        summary: '1000 HP · +%5 manevra · Zehirli düşman yakında +12 HP/sn',
        maxHp: 1000,
        speedMult: 1.02,
        turnMult: 1.05,
        damageTakenMult: 1.0,
        siphonHealPerSec: 12
      },
      // 1) GAZ / DUMANLI (1. yetenek Duman): -%8 hareket hızı + 5 DPS + Yeşil Alev patlamasına açık!
      cloudDps: 18,
      venomCoatedDuration: 10.0,
      venomCoatedSlow: 0.08,          // Dumanlı kaldığı sürece -%8 hareket hızı cezası
      venomCoatedDps: 5,              // Dumanlı kaldığı sürece saniyede 5 sabit hasar
      // 2) ZEHİR (Sadece 4. yetenek Bulaşıcı Sıvı): 6 sn boyunca saniyede %1.5 MaxHP!
      poisonMaxStacks: 1,
      poisonDuration: 6.0,
      poisonMaxHpPerSec: 0.015,       // Saniyede %1.5 MaxHP (6 sn = %9.0 MaxHP)
      // 3) ASİT (3. yetenek Toksik Kozalar): 4 sn boyunca +%20 alınan hasar (Aşındırma) + 20 DPS!
      acidDuration: 4.0,
      acidTakenBonus: 0.20,           // +%20 alınan hasar
      acidDps: 20,                    // Saniyede 20 sabit asit hasarı
      // Yetenek 1 Aşama 2: Yeşil Alev (şarjsız direkt püskürtme -> Dumanlı hedefi anında patlatır!)
      greenFlameDps: 42,
      detonateBaseDamage: 105,
      detonatePerStackMult: 0.35,     // 6 Zehir yükünde x3.10 kombo patlama!
      detonateChainCooldown: 0.45,    // Üst üste gaz düğümlerinin tek seferde 10x katlanmasını engeller
      // Yetenek 2: Duman Patlaması (%100 şarj şartlı -> alan hasarı + Aşınma +%25 + 10 sn Dumanlı)
      smokeAirDamage: 145,
      smokeGroundDamage: 105,
      corrosionDuration: 5.5,
      // Yetenek 3: Toksik Kozalar (Parlak neon yeşil, 1.5sn şarj, maks 6 aktif -> 7. atılınca 1. patlar!)
      cocoonChargeTime: 1.5,
      cocoonMaxActive: 6,
      cocoonTriggerRadius: 7.5,
      cocoonBlastRadius: 12.5,
      cocoonDominoRadius: 13.5,
      cocoonDamage: 68,
      cocoonPoisonStacks: 2,
      // Yetenek 4: Bulaşıcı Sıvı (Opak asit yeşili küre, 2sn şarj, yakın geçiş ~1.5x / direkt ~3x, %15 yavaşlatma + Dumanlı)
      acidOrbChargeTime: 2.0,
      acidOrbCooldown: 7.0,
      acidOrbSpeed: 105.0,
      acidOrbRadius: 1.9,             // Top yarıçapı (çap ~3.8m)
      acidOrbAuraRadius: 6.0,         // ~1.5x top çapı yakın geçiş alanı
      acidOrbBurstRadius: 12.0,       // ~3x top çapı direkt çarpma gaz alanı
      acidOrbAuraDamage: 28,
      acidOrbDirectDamage: 72,
      acidSlowAmount: 0.15,           // %15 yavaşlatma
      acidSlowDuration: 4.5,
      abilities: {}
    },

    wind: {
      passive: {
        name: 'Gök Hakimiyeti',
        summary: '960 HP · +%10 pasif uçuş hızı & +%18 çeviklik',
        maxHp: 960,
        speedMult: 1.10,
        turnMult: 1.18,
        damageTakenMult: 1.0
      },
      // Yetenek 1: Rüzgar Okları (hızla dolan tier 1x/2x/4x × anlık uçuş hızı çarpanı!)
      arrowBaseDamage: 40,
      arrowTierMult: 0.48,
      speedScaleMin: 0.80,
      speedScaleMax: 1.75,
      speedRefMin: 22.0,
      speedRefMax: 85.0,
      // Yetenek 2: Dalış Kalkanı (-%45 hasar) & İtme Dalgası / Sağ Tık+F Hortum Varyasyonu
      pushWaveBaseDamage: 78,
      pushWavePowerBonus: 65,
      tornadoDpsBase: 74,
      tornadoDpsPowerBonus: 44,
      tornadoSpeed: 44.0,
      tornadoDuration: 5.2,
      tornadoRadius: 12.5,
      tornadoHeight: 28.0,
      tornadoPullStrength: 36.0,
      tornadoLiftStrength: 28.0,
      tornadoSwirlStrength: 34.0,
      tornadoFlingImpulse: 52.0,      // Temasta rastgele sağ/sol sert savurma (Duvar Çarpması uyumlu!)
      tornadoCooldown: 8.0,
      // Yetenek 3: Dev Rüzgar Kılıcı (3 Aşamalı Büyüme & İaijutsu Kesme)
      slashTierTimes: [0.85, 1.85, 2.95],       // Aşama 1 / 2 / 3 şarj eşikleri (sn)
      slashWaveDamage: [85, 135, 195],          // Dikey Kesme Dalgası menzilli hasarı
      slashMeleeBonusDamage: [55, 95, 145],     // Fiziksel kılıç isabeti ekstra hasarı
      slashDownImpulse: [26, 36, 48],           // Sert savurma şiddeti (Duvar Çarpması uyumlu!)
      slashWaveRange: [112.5, 157.5, 217.5],    // Kesme dalgası menzili (1.5x uzatılmış, m)
      slashCooldown: [6.5, 8.5, 11.0],          // Aşamaya göre bekleme süresi (sn)
      // Yetenek 4: Basınçlı Rüzgar Topu (Uçuşta şarj + direkt/duvar/manuel [F] havada patlatma + Hortum sinerjisi)
      windOrbChargeTime: 1.45,
      windOrbMinRatio: 0.55,
      windOrbSpeed: 280.0,
      windOrbMaxLife: 2.6,
      windOrbDirectDamage: 145,
      windOrbDirectImpulse: 58.0,
      windOrbSplashRadius: 55.5,
      windOrbSplashDamage: 92,
      windOrbSplashImpulse: 44.0,
      windOrbCooldown: 7.5,
      abilities: {}
    },

    water: {
      passive: {
        name: 'Akışkan Çevik',
        summary: '1000 HP · +%5 hız & +%8 manevra',
        maxHp: 1000,
        speedMult: 1.05,
        turnMult: 1.08,
        damageTakenMult: 1.0
      },
      // Durum Etkisi — Islak (wet): Şimdilik pasif/görsel yer tutucu (mekanik ceza yok)
      wetDuration: 6.0,
      // Yetenek 1: Tazyikli Su (Ağzın önünde sıkışıp küçülen küre -> anlık tek vuruşluk ince su lazeri)
      jetMinChargeTime: 0.18,
      jetMaxChargeTime: 1.5,
      jetMinDamage: 56,
      jetMaxDamage: 158,
      jetRange: 180.0,
      jetBeamRadius: 1.55,
      jetCooldown: 1.0,
      // Yetenek 2: Su Kabarcığı (Dar ±30° nişan, ejderha boyutunda kabarcık -> 1.7 sn kademeli durdurma hapsi!)
      bubbleChargeTime: 1.75,
      bubbleMinChargeRatio: 0.65,
      bubbleAimMaxDeg: 30,
      bubbleSpeed: 78.0,
      bubbleRadius: 4.5,
      bubbleMaxLife: 3.4,
      bubbleDamage: 74,
      bubbleTrapDuration: 1.7,
      bubbleTrapCooldownPerTarget: 5.5,
      bubbleCooldown: 7.5,
      // Yetenek 3: Akıntı Küresi (2 sn şarj -> ~2x boyut, ~3.5 sn, iptal edilemez, yavaşlama + yalnızca savunma/hareket, mermi/lazer/nefes keser!)
      shieldChargeTime: 2.0,
      shieldDuration: 3.5,
      shieldRadius: 15.5,
      shieldMoveSlow: 0.42,
      shieldCooldown: 10.5,
      // Yetenek 4: Çift Dev Yatay Su Hortumu (Hover'da kapan -> kanat açarken 2 küre büyüt -> girdaplı çift hortum!)
      vortexCloseDuration: 0.65,
      vortexOpenDuration: 1.65,
      vortexChargeTime: 2.3,
      vortexMinRatio: 0.72,
      vortexMaxHoldDuration: 6.0,
      vortexSpeed: 62.0,
      vortexDuration: 3.8,
      vortexLength: 36.0,
      vortexRadius: 10.8,
      vortexWingOffset: 9.2,
      vortexDps: 88,
      vortexPullStrength: 42.0,
      vortexDragStrength: 36.0,
      vortexSwirlStrength: 32.0,
      vortexCooldown: 13.5,
      abilities: {}
    }
  }
};

// İleride yeni ejderha veya yeni yetenek (Slot 3, 4...) eklerken kullanılacak genişletme yardımcıları
export function registerDragonCombatConfig(dragonId, config) {
  COMBAT_CONFIG.dragons[dragonId] = {
    abilities: {},
    ...config
  };
  return COMBAT_CONFIG.dragons[dragonId];
}

export function registerAbilityConfig(dragonId, abilityKey, abilityCfg) {
  if (!COMBAT_CONFIG.dragons[dragonId]) {
    COMBAT_CONFIG.dragons[dragonId] = { abilities: {} };
  }
  if (!COMBAT_CONFIG.dragons[dragonId].abilities) {
    COMBAT_CONFIG.dragons[dragonId].abilities = {};
  }
  COMBAT_CONFIG.dragons[dragonId].abilities[abilityKey] = abilityCfg;
  return abilityCfg;
}
