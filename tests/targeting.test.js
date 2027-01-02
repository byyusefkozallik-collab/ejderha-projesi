import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { createTargetingSystem, MAX_TARGET_EXT_SPEED } from '../src/combat/targeting.js';
import { createCombatEntity } from '../src/core/combatStatus.js';

function makeDummyTarget(id, x, y, z, radius = 3.0, opts = {}) {
  const pos = new THREE.Vector3(x, y, z);
  const entity = createCombatEntity({
    id,
    name: id,
    maxHp: opts.maxHp || 1000,
    radius,
    pos
  });
  return {
    id,
    pos,
    radius,
    entity,
    externalVelocity: new THREE.Vector3(),
    flashTimer: 0,
    isRemotePlayer: Boolean(opts.isRemotePlayer),
    avatar: opts.isRemotePlayer ? { triggerHitFlash: vi.fn() } : null
  };
}

describe('Genişletilebilir Hedefleme Motoru (src/combat/targeting.js)', () => {
  it('registerTargetProvider ile yeni hedef kaynakları (ör. gelecekteki botlar) dinamik eklenip çıkarılabilmeli', () => {
    const targeting = createTargetingSystem();
    const bot = makeDummyTarget('bot_1', 10, 20, 30, 3.5);
    const unregister = targeting.registerTargetProvider(() => [bot]);

    expect(targeting.queryEntityHitSphere(12, 20, 30, 1.5)).toBe(bot);
    expect(targeting.checkWindTestTargetHit(12, 20, 30, 1.5)).toBe(true);

    unregister();
    expect(targeting.queryEntityHitSphere(12, 20, 30, 1.5)).toBeNull();
    expect(targeting.checkWindTestTargetHit(12, 20, 30, 1.5)).toBe(false);
  });

  it('queryEntityHitSphere ölü hedefleri yoksaymalı', () => {
    const targeting = createTargetingSystem();
    const t = makeDummyTarget('dead_t', 0, 10, 0, 4.0, { maxHp: 50 });
    targeting.registerTargetProvider(() => [t]);

    targeting.dealEntityDamage(t, { amount: 100, element: 'fire' });
    expect(t.entity.alive).toBe(false);
    expect(targeting.queryEntityHitSphere(0, 10, 0, 2.0)).toBeNull();
  });

  it('queryEntityHitRay ışın üzerindeki en yakın hedefi seçmeli, arkadakileri yoksaymalı', () => {
    const targeting = createTargetingSystem();
    const behind = makeDummyTarget('behind', 0, 10, -20, 3.0);
    const near = makeDummyTarget('near', 0, 10, 25, 3.0);
    const far = makeDummyTarget('far', 0, 10, 60, 3.0);
    targeting.registerTargetProvider(() => [behind, far, near]);

    const hit = targeting.queryEntityHitRay(
      new THREE.Vector3(0, 10, 0),
      new THREE.Vector3(0, 0, 1),
      120,
      1.5
    );
    expect(hit).not.toBeNull();
    expect(hit.target).toBe(near);
    expect(hit.dist).toBeCloseTo(25, 4);
  });

  it('queryEntitiesInRadius yarıçap içindeki tüm canlı hedefleri döndürmeli', () => {
    const targeting = createTargetingSystem();
    const t1 = makeDummyTarget('a', 5, 0, 0, 2.0);
    const t2 = makeDummyTarget('b', 11, 0, 0, 2.0);
    const t3 = makeDummyTarget('c', 50, 0, 0, 2.0);
    targeting.registerTargetProvider(() => [t1, t2, t3]);

    const list = targeting.queryEntitiesInRadius(new THREE.Vector3(0, 0, 0), 10.0);
    expect(list.map((e) => e.target.id)).toEqual(['a', 'b']);
  });

  it('applyWindRadialForce hızı MAX_TARGET_EXT_SPEED ile sınırlamalı ve kontrolcüleri bilgilendirmeli', () => {
    const ctrlSpy = { onWindRadialForce: vi.fn() };
    const targeting = createTargetingSystem({ controllerCache: new Map([['wind', ctrlSpy]]) });
    const dummy = makeDummyTarget('d1', 6, 0, 0, 3.0);
    targeting.registerTargetProvider(() => [dummy]);

    targeting.applyWindRadialForce(new THREE.Vector3(0, 0, 0), 20, 120);
    expect(dummy.externalVelocity.x).toBeGreaterThan(0);
    expect(dummy.externalVelocity.length()).toBeLessThanOrEqual(MAX_TARGET_EXT_SPEED + 1e-4);
    expect(dummy.flashTimer).toBeGreaterThan(0);
    expect(ctrlSpy.onWindRadialForce).toHaveBeenCalledTimes(1);
  });

  it('applyWindCylinderForce tekil vuruş setine uymalı ve dalga hasarı uygulamalı', () => {
    const ctrlSpy = { onWindCylinderForce: vi.fn() };
    const targeting = createTargetingSystem({ controllerCache: new Map([['wind', ctrlSpy]]) });
    const dummy = makeDummyTarget('d2', 0, 0, 20, 3.0);
    targeting.registerTargetProvider(() => [dummy]);

    const hitSet = new Set();
    const origin = new THREE.Vector3(0, 0, 0);
    const dir = new THREE.Vector3(0, 0, 1);

    targeting.applyWindCylinderForce(origin, dir, 30, 20, 6, 20, hitSet, 90, 50);
    const hpAfterFirst = dummy.entity.hp;
    expect(hpAfterFirst).toBeLessThan(1000);
    expect(hitSet.has('d2')).toBe(true);
    expect(dummy.externalVelocity.z).toBeGreaterThan(0);

    // İkinci kez aynı dalga setiyle çağrılınca tekrar hasar/itme vermemeli
    const velBeforeSecond = dummy.externalVelocity.z;
    targeting.applyWindCylinderForce(origin, dir, 30, 20, 6, 20, hitSet, 90, 50);
    expect(dummy.entity.hp).toBe(hpAfterFirst);
    expect(dummy.externalVelocity.z).toBe(velBeforeSecond);
    expect(ctrlSpy.onWindCylinderForce).toHaveBeenCalledTimes(2);
  });

  it('Akıntı Küresi aktif hedef mermi/ışını kalkan yarıçapında yakalamalı ve rüzgar itmesini engellemeli', () => {
    const targeting = createTargetingSystem();
    const shielded = makeDummyTarget('water_shielded', 0, 50, 40, 3.0);
    shielded.entity.setWaterShield(true, 3.5);
    targeting.registerTargetProvider(() => [shielded]);

    // Normal 3m hedef yarıçapının dışında (12m mesafede) ama 15.5m Akıntı Küresi içinde yakalanmalı!
    const sphereHit = targeting.queryEntityHitSphere(12, 50, 40, 1.0);
    expect(sphereHit).toBe(shielded);

    // Rüzgar radyal ve silindir itmeleri Akıntı Küresi tarafından engellenmeli
    targeting.applyWindRadialForce(new THREE.Vector3(0, 50, 30), 25, 40);
    expect(shielded.externalVelocity.length()).toBe(0);
    targeting.applyWindCylinderForce(
      new THREE.Vector3(0, 50, 0),
      new THREE.Vector3(0, 0, 1),
      60,
      30,
      10,
      30,
      new Set(),
      90,
      120
    );
    expect(shielded.externalVelocity.length()).toBe(0);
    expect(shielded.entity.hp).toBe(1000);
  });
});
