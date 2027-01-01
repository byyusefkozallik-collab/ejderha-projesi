import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  normalizeFlightInput,
  createHumanInputSource,
  createScriptedInputSource,
  createNetworkInputSource
} from '../src/actors/inputSources.js';
import { createAutonomousDragonActor } from '../src/actors/dragonActor.js';
import { createDragonAnimator, createVisualState } from '../src/actors/dragonAnim.js';
import { createFlightState } from '../src/actors/dragonFlight.js';
import { createAimState } from '../src/actors/dragonAim.js';
import { createTargetingSystem } from '../src/combat/targeting.js';

function createStubMapManager() {
  return {
    getSpawnPoint: () => ({ x: 0, y: 80, z: 0, yaw: 0 }),
    getBounds: () => ({ minX: -2000, maxX: 2000, minZ: -2000, maxZ: 2000, maxY: 1200 }),
    getLandingSupportHeight: () => 0,
    resolveDragonCollision: () => ({ collided: false, speedScale: 1.0 })
  };
}

describe('Soyut InputSource Sözleşmesi (src/actors/inputSources.js)', () => {
  it('createHumanInputSource ham klavye haritasını 0-GC ile normalleştirir', () => {
    const keys = { KeyW: true, KeyA: true, ShiftLeft: true };
    const human = createHumanInputSource(keys);
    const s1 = human.sample();
    expect(s1.isFlightInput).toBe(true);
    expect(s1.forward).toBe(1);
    expect(s1.turn).toBe(1);
    expect(s1.boost).toBe(true);
    expect(s1.vertical).toBe(1);

    keys.KeyA = false;
    keys.KeyD = true;
    keys.ShiftLeft = false;
    keys.ControlLeft = true;
    const s2 = human.sample();
    expect(s2).toBe(s1); // aynı yeniden kullanılabilir buffer (0-GC)
    expect(s2.turn).toBe(-1);
    expect(s2.vertical).toBe(-1);
    expect(s2.boost).toBe(false);
  });

  it('normalizeFlightInput aşırı değerleri [-1, 1] aralığında kırpar', () => {
    const res = normalizeFlightInput({ isFlightInput: true, turn: 5, forward: -9, vertical: 3, boost: true });
    expect(res.turn).toBe(1);
    expect(res.forward).toBe(-1);
    expect(res.vertical).toBe(1);
    expect(res.brake).toBe(true);
    expect(res.accel).toBe(false);
  });

  it('createNetworkInputSource son snapshot ve girdi bilgisini saklar', () => {
    const net = createNetworkInputSource();
    net.pushSnapshot({ x: 12, inp: { isFlightInput: true, turn: -0.5, forward: 1 } });
    expect(net.getLastSnapshot().x).toBe(12);
    expect(net.sample().turn).toBe(-0.5);
    expect(net.sample().forward).toBe(1);
  });
});

describe('Evrensel DragonActor & Gelecek Bot Uyumluluğu (src/actors/dragonActor.js)', () => {
  it('createAutonomousDragonActor klavye olmadan ScriptedInputSource ile uçup dönebilmeli', () => {
    const scripted = createScriptedInputSource({ turn: 0.75, forward: 0.2, boost: true });
    const bot = createAutonomousDragonActor({
      id: 'bot_alpha',
      name: 'Bot Ejderha',
      dragonId: 'wind',
      mapManager: createStubMapManager(),
      inputSource: scripted,
      headless: true
    });

    const startYaw = bot.flight.yaw;
    const startZ = bot.position.z;
    for (let i = 0; i < 40; i++) {
      bot.update(0.025, i * 0.025);
    }

    expect(bot.flight.yaw).toBeGreaterThan(startYaw + 0.3);
    expect(bot.position.z).not.toBeCloseTo(startZ, 1);
    expect(bot.flight.speed).toBeGreaterThan(45);
  });

  it('DragonActor targeting.registerTargetProvider ile tek satırda tüm yeteneklerden hasar, itme ve şok alabilmeli', () => {
    const scripted = createScriptedInputSource({ turn: 1.0, boost: true });
    const bot = createAutonomousDragonActor({
      id: 'bot_beta',
      name: 'Test Bot',
      dragonId: 'frost',
      mapManager: createStubMapManager(),
      inputSource: scripted,
      spawn: { x: 0, y: 80, z: 20, yaw: 0 },
      headless: true
    });

    const targeting = createTargetingSystem();
    targeting.registerTargetProvider(() => [bot.toTargetRecord()]);

    // Küre isabeti + hasar + şok kilidi
    const hit = targeting.queryEntityHitSphere(0, 80, 20, 2.0);
    expect(hit).not.toBeNull();
    expect(hit.id).toBe('bot_beta');

    const startHp = bot.entity.hp;
    targeting.dealEntityDamage(hit, { amount: 120, element: 'fire' });
    expect(bot.entity.hp).toBeLessThan(startHp);

    // Rüzgar radyal itmesi aktörün dış hız vektörüne doğrudan geçmeli
    targeting.applyWindRadialForce(new THREE.Vector3(0, 80, 15), 20, 18);
    expect(bot.flight.externalVelocity.z).toBeGreaterThan(0);

    // Şok kilidi uygulandığında ScriptedInputSource dönmeye çalışsa bile kontrol kilitlenmeli
    bot.entity.triggerShock(1.5, 0);
    bot.update(0.03, 0.1);
    expect(bot.flight.controlLocked).toBe(true);
  });
});

describe('Eklenti Bazlı Animasyon Katmanları (registerAnimLayer)', () => {
  it('katmanlar öncelik (priority) sırasıyla çalışmalı, aynı id üzerine yazılmalı ve güvenle kaldırılabilmeli', () => {
    const dragonRoot = new THREE.Group();
    const rig = {
      model: new THREE.Group(),
      chestCore: { visible: false },
      neckSegments: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
      headGroup: new THREE.Group(),
      jawPivot: new THREE.Group(),
      tailSegments: [new THREE.Group()],
      leftWingPivot: new THREE.Group(),
      rightWingPivot: new THREE.Group(),
      leftWingOuter: new THREE.Group(),
      rightWingOuter: new THREE.Group(),
      leftWingTip: new THREE.Object3D(),
      rightWingTip: new THREE.Object3D(),
      frontLeftLeg: Object.assign(new THREE.Group(), { userData: {} }),
      frontRightLeg: Object.assign(new THREE.Group(), { userData: {} }),
      backLeftLeg: new THREE.Group(),
      backRightLeg: new THREE.Group()
    };
    const mats = {
      coreMat: { emissive: new THREE.Color(), emissiveIntensity: 0 },
      chestPlateMat: { emissive: new THREE.Color(), emissiveIntensity: 0 },
      gapMat: { emissive: new THREE.Color(), emissiveIntensity: 0 },
      chestCoreMat: { emissive: new THREE.Color(), emissiveIntensity: 0 }
    };
    const wingUniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uGlowBoost: { value: 0 },
      uLightLevel: { value: 1 },
      uTime: { value: 0 }
    };
    const animator = createDragonAnimator({
      dragonRoot,
      rig,
      mats,
      wingUniforms,
      morphKits: { update() {} },
      leftTrail: null,
      rightTrail: null,
      windStreakRig: { group: { visible: false }, streaks: [] },
      flight: createFlightState({ x: 0, y: 60, z: 0, yaw: 0 }),
      aimState: createAimState(),
      visualState: createVisualState(),
      getActiveDragonId: () => 'fire',
      getActiveTheme: () => null
    });

    const callOrder = [];
    const removeHigh = animator.registerAnimLayer(
      'ulti_overlay',
      (ctx) => {
        callOrder.push('high');
        ctx.rig.headGroup.rotation.z = 0.77;
      },
      { priority: 10 }
    );
    animator.registerAnimLayer(
      'base_emote',
      () => {
        callOrder.push('low');
      },
      { priority: 1 }
    );

    expect(animator.getAnimLayerNames()).toEqual(['base_emote', 'ulti_overlay']);

    animator.update(0.016, 1.0, null, { extSpeed: 0, isLocked: false });
    expect(callOrder).toEqual(['low', 'high']);
    expect(rig.headGroup.rotation.z).toBeCloseTo(0.77, 5);

    removeHigh();
    expect(animator.getAnimLayerNames()).toEqual(['base_emote']);
  });
});
