import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createCombatEntity, STATUS_REGISTRY } from '../src/core/combatStatus.js';
import { COMBAT_CONFIG } from '../src/core/combatConfig.js';

function makeEntity(maxHp = 1000) {
  return createCombatEntity({
    id: 'test-dragon',
    name: 'Test',
    maxHp,
    radius: 3.0,
    pos: new THREE.Vector3(0, 50, 0),
    isPlayer: true
  });
}

describe('CombatStatus — Tüm 12 Durum Efekti Regresyon Testleri', () => {
  it('STATUS_REGISTRY beklenen 13 temel durum efektini içerir (Su durumları dahil)', () => {
    const required = [
      'burn', 'shock', 'conductive', 'chill',
      'venomCoated', 'poison', 'acid', 'corrosion', 'acidSlow', 'windShield',
      'wet', 'waterTrap', 'waterShield'
    ];
    for (const id of required) {
      expect(STATUS_REGISTRY.has(id)).toBe(true);
    }
  });

  it('Yanma (burn): 100 olunca tutuşur, yerde sönmez, hızlı uçuşta ~2 sn içinde söner', () => {
    const ent = makeEntity(1000);
    ent.currentSpeed = 0;
    ent.addBurnMeter(100);
    expect(ent.statuses.isBurning).toBe(true);
    const hpAfterBurst = ent.hp;
    const expectedBurst = Math.round(
      COMBAT_CONFIG.dragons.fire.burnBurstOnFull * COMBAT_CONFIG.multipliers.burnFireBonusMult
    );
    expect(hpAfterBurst).toBe(1000 - expectedBurst);

    // Yerdeyken (spd=0) 1 sn geçse bile yanma barı sönmez ve DoT hasar vurur
    ent.update(0.5);
    ent.update(0.5);
    expect(ent.statuses.isBurning).toBe(true);
    expect(ent.statuses.burnMeter).toBe(100);
    expect(ent.hp).toBeLessThan(hpAfterBurst);

    // Hızlı uçuşta (38 m/sn) 2.2 sn içinde tamamen sönmeli
    ent.currentSpeed = 38.0;
    for (let i = 0; i < 25; i++) ent.update(0.1);
    expect(ent.statuses.isBurning).toBe(false);
    expect(ent.statuses.burnMeter).toBe(0);
  });

  it('Çarpılma (shock): 1.5 sn kontrol kilitler, bitince temiz açılır ve 10 sn CD korur', () => {
    const ent = makeEntity(1000);
    ent.forceTriggerShock('TEST!');
    expect(ent.isControlLocked()).toBe(true);
    expect(ent.hp).toBe(1000 - COMBAT_CONFIG.dragons.lightning.shockBurstDamage);

    // 1.6 sn sonra kilit kesinlikle açılmalı (takılı kalmamalı!)
    for (let i = 0; i < 16; i++) ent.update(0.1);
    expect(ent.isControlLocked()).toBe(false);
    expect(ent.statuses.shockTimer).toBe(0);
    expect(ent.statuses.shockCooldownTimer).toBeGreaterThan(7.0);

    // 10 sn CD devam ederken tekrar Çarpılma dolmamalı
    ent.addShockMeter(100);
    expect(ent.isControlLocked()).toBe(false);
  });

  it('Donma (chill): %100 olunca anlık MaxHP hasarı + +%15 tüm hasarlar, 5 sn sonra tamamen çözülür', () => {
    const ent = makeEntity(1000);
    ent.applyChill({ amount: 50 });
    expect(ent.getTurnSpeedMultiplier()).toBeLessThan(0.75);
    expect(ent.statuses.isFrozen).toBe(false);

    ent.applyChill({ amount: 55 });
    expect(ent.statuses.isFrozen).toBe(true);
    expect(ent.hp).toBeLessThan(1000);
    expect(ent.getDamageTakenMultiplier('fire')).toBeCloseTo(1.15, 2);

    // 5.5 sn sonra tamamen çözülüp normal hız/dönüşe dönmeli
    for (let i = 0; i < 55; i++) ent.update(0.1);
    expect(ent.statuses.isFrozen).toBe(false);
    expect(ent.statuses.chillMeter).toBe(0);
    expect(ent.getMoveSpeedMultiplier()).toBe(1.0);
    expect(ent.getTurnSpeedMultiplier()).toBe(1.0);
    expect(ent.getDamageTakenMultiplier('fire')).toBe(1.0);
  });

  it('Zehir durumları (venomCoated, poison, acid, corrosion, acidSlow) süre bitince temiz sıfırlanır', () => {
    const ent = makeEntity(1000);
    ent.applyVenomCoating(1.0);
    ent.applyPoison(1);
    ent.applyAcid(1.0);
    ent.applyCorrosion(1.0);
    ent.applyAcidSlow(1.0);

    // Acid (+%20) * Corrosion (+%25) = 1.50x alınan hasar
    expect(ent.getDamageTakenMultiplier('neutral')).toBeCloseTo(1.5, 2);
    expect(ent.getMoveSpeedMultiplier()).toBeLessThan(1.0);

    for (let i = 0; i < 65; i++) ent.update(0.1);
    expect(ent.statuses.venomCoatedTimer).toBe(0);
    expect(ent.statuses.poisonTimer).toBe(0);
    expect(ent.statuses.poisonStacks).toBe(0);
    expect(ent.statuses.acidTimer).toBe(0);
    expect(ent.statuses.corrosionTimer).toBe(0);
    expect(ent.statuses.acidSlowTimer).toBe(0);
    expect(ent.getDamageTakenMultiplier('neutral')).toBe(1.0);
    expect(ent.getMoveSpeedMultiplier()).toBe(1.0);
    expect(ent.getTurnSpeedMultiplier()).toBe(1.0);
  });

  it('Rüzgar Kalkanı (windShield): aktifken -%45 hasar azaltır, kapanınca 1.0x döner', () => {
    const ent = makeEntity(1000);
    ent.setWindShield(true);
    expect(ent.getDamageTakenMultiplier('fire')).toBeCloseTo(0.55, 2);
    ent.setWindShield(false);
    expect(ent.getDamageTakenMultiplier('fire')).toBe(1.0);
  });

  it('Su — Islak (wet): şimdilik mekanik ceza vermez, rozet gösterir ve süresi bitince temizlenir', () => {
    const ent = makeEntity(1000);
    ent.applyWet(2.0);
    expect(ent.statuses.wetTimer).toBeCloseTo(2.0, 2);
    expect(ent.getMoveSpeedMultiplier()).toBe(1.0);
    expect(ent.getTurnSpeedMultiplier()).toBe(1.0);
    expect(ent.getDamageTakenMultiplier('fire')).toBe(1.0);
    expect(ent.getActiveStatusBadges().some((b) => b.icon === '💧')).toBe(true);

    for (let i = 0; i < 22; i++) ent.update(0.1);
    expect(ent.statuses.wetTimer).toBe(0);
  });

  it('Su — Su Hapsi (waterTrap): 1.7 sn kontrol kilitler, hız çarpanını kademeli 0a indirir ve temiz açılır', () => {
    const ent = makeEntity(1000);
    ent.applyWaterTrap(1.7);
    expect(ent.isControlLocked()).toBe(true);
    expect(ent.isWaterTrapped()).toBe(true);
    const startScale = ent.getWaterTrapSpeedScale();
    expect(startScale).toBeCloseTo(1.0, 2);

    // 0.85 sn sonra yarı yolda kademeli yavaşlamış olmalı (ne 1 ne de aniden 0!)
    for (let i = 0; i < 8; i++) ent.update(0.1);
    const midScale = ent.getWaterTrapSpeedScale();
    expect(midScale).toBeGreaterThan(0.1);
    expect(midScale).toBeLessThan(0.6);

    // 1.7 sn sonunda kilit temiz açılmalı
    for (let i = 0; i < 10; i++) ent.update(0.1);
    expect(ent.isWaterTrapped()).toBe(false);
    expect(ent.isControlLocked()).toBe(false);
    expect(ent.getWaterTrapSpeedScale()).toBe(1.0);
  });

  it('Su — Akıntı Küresi (waterShield): ejderhayı yavaşlatır, direkt saldırıları yutar ve süre bitince kapanır', () => {
    const ent = makeEntity(1000);
    ent.setWaterShield(true, 3.5);
    expect(ent.isWaterShieldActive()).toBe(true);
    expect(ent.getMoveSpeedMultiplier()).toBeLessThan(0.7);

    // Direkt mermi/lazer/nefes hasarı tamamen emilmeli
    const hit = ent.applyDamage({ amount: 250, element: 'lightning' });
    expect(hit.absorbed).toBe(true);
    expect(hit.finalDamage).toBe(0);
    expect(ent.hp).toBe(1000);

    // 3.6 sn sonra kalkan otomatik kapanıp normal hasar alınabilmeli
    for (let i = 0; i < 36; i++) ent.update(0.1);
    expect(ent.isWaterShieldActive()).toBe(false);
    const afterHit = ent.applyDamage({ amount: 100, element: 'fire' });
    expect(afterHit.finalDamage).toBe(100);
  });

  it('0 HP ölümde tüm durumlar temizlenir ve resetFull() ile sağlıklı dirilir', () => {
    const ent = makeEntity(200);
    ent.addBurnMeter(100);
    ent.applyChill({ amount: 100 });
    ent.forceTriggerShock();
    ent.applyDamage({ amount: 9999, element: 'fire' });

    expect(ent.alive).toBe(false);
    expect(ent.hp).toBe(0);
    expect(ent.isControlLocked()).toBe(false);
    expect(ent.statuses.isBurning).toBe(false);
    expect(ent.statuses.isFrozen).toBe(false);

    ent.resetFull();
    expect(ent.alive).toBe(true);
    expect(ent.hp).toBe(200);
  });
});
