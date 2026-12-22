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
    maxTurnSlow: 0.50,                // Donma manevra yavaşlatma tavanı (%50)
    wallSlamSpeedThreshold: 14.0,     // Duvar Çarpması minimum hız eşiği (m/sn)
    wallSlamDamage: 125               // Duvar Çarpması ek hasarı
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
      // Ortak Yanma Barı (0 -> 100 dolunca tutuşur, 100 -> 0 bitene kadar sürekli yanar!)
      burnThreshold: 100,
      burnMeterGrace: 2.0,            // Son alev temasından 2 sn sonra soğumaya başlar
      burnMeterDecayPerSec: 10.0,     // Henüz tutuşmadıysa soğuma hızı
      burnDrainPerSec: 16.0,          // Tutuşunca 100 -> 0 arası ~6.25 sn boyunca boşalarak yanar
      burnBurstOnFull: 45,            // %100 dolduğunda anlık "TUTUŞTU!" patlaması
      burnDps: 40,                    // Bar 0'a inene kadar sürekli Yanma hasarı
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
      // Yetenek 1: Buz Mızrakları (mızrak başına 0.9 sn şarj şartlı -> +1 kademeli Donma)
      shardBaseDamage: 78,
      chillMaxStacks: 5,
      chillMoveSlowPerStack: 0.11,    // 5 yükte %55 hareket yavaşlatması
      chillTurnSlowPerStack: 0.10,    // 5 yükte %50 manevra yavaşlatması
      chillGraceDuration: 3.2,        // Son vuruştan sonra 3.2 sn sabit kalır
      chillDecayInterval: 1.5,        // Ardından her 1.5 sn'de 1 yük azalarak çözülür (5->4->3->2->1->0)
      shatterMinStacks: 4,            // 4+ Donma yükünde Kırılganlık (x1.45 Buz hasarı)
      // Yetenek 2: Kar Fırtınası (%100 şarj şartlı -> havada 3 ok eşdeğeri, yerde FULL 5 Donma!)
      stormAirDamage: 145,
      stormGroundDamage: 185,         // Yerde 4x dev fırtına
      stormAirChillStacks: 3,         // Havada fırtına yerse direkt 3 Buz Oku yemiş gibi (+3 Donma)
      stormGroundChillStacks: 5,      // Yerde bufflı fırtına yerse direkt FULL etki (5/5 Donma + Kırılma!)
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
      // Yetenek 2: Yıldırım Lazeri (%100 2 sn şarj şartlı -> Yüklü'ye x1.40 + Çarpılma!)
      laserDps: 118,
      laserShockRatePerSec: 56,       // Yüklü hedefte +%35 daha hızlı dolar (~1.3 sn)
      shockThreshold: 100,
      shockMeterGrace: 5.0,           // Son vuruştan 5 sn geçtikten sonra azalmaya başlar!
      shockMeterDecayPerSec: 12.0,
      shockBurstDamage: 95,
      shockDuration: 1.5,             // 1.5 sn Çarpılma: ejderha kontrol edilemez, dümdüz ileri uçar, aksiyon alamaz!
      shockCooldownPerTarget: 10.0,   // Çarpılma tetiklenen hedefte 10 sn tekrar tetiklenemez (kişi başı)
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
      // Yetenek 1 Aşama 1: Zehir Gaz Bulutu (temas anında 10 sn Zehir Dumanı bırakır + Zehir yükü)
      cloudDps: 18,
      venomCoatedDuration: 10.0,      // Duman hedefe değdiğinde 10 sn üzerinde "Zehir Dumanı" kalır
      poisonMaxStacks: 6,
      poisonDuration: 7.0,
      poisonDotPerStack: 6.5,
      // Yetenek 1 Aşama 2: Yeşil Alev (şarjsız direkt püskürtme -> Dumanlı hedefi anında patlatır!)
      greenFlameDps: 42,
      detonateBaseDamage: 105,
      detonatePerStackMult: 0.35,     // 6 Zehir yükünde x3.10 kombo patlama!
      detonateChainCooldown: 0.45,    // Üst üste gaz düğümlerinin tek seferde 10x katlanmasını engeller
      // Yetenek 2: Duman Patlaması (%100 şarj şartlı -> alan hasarı + Aşınma +%25 + 10 sn Dumanlı)
      smokeAirDamage: 145,
      smokeGroundDamage: 105,
      corrosionDuration: 5.5,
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
      // Yetenek 2: Dalış Kalkanı (-%45 hasar) & İtme Dalgası (alan hasarı + Wall Slam)
      pushWaveBaseDamage: 78,
      pushWavePowerBonus: 65,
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
