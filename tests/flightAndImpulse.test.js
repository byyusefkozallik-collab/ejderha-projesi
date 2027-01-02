import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { COMBAT_CONFIG } from '../src/core/combatConfig.js';
import { MAX_DPR, GRAPHICS_PRESETS } from '../src/core/graphicsConfig.js';
import { extractRoomCode } from '../src/net/multiplayer.js';
import { createFlightState, createFlightController, MAX_EXTERNAL_SPEED } from '../src/actors/dragonFlight.js';
import { AIM_LIMITS, createAimState, updateDragonAimAndHead } from '../src/actors/dragonAim.js';
import { createVisualState } from '../src/actors/dragonAnim.js';

function createStubMapManager() {
  return {
    getSpawnPoint: () => ({ x: 0, y: 60, z: 0, yaw: Math.PI }),
    getBounds: () => ({ minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000, maxY: 900 }),
    getLandingSupportHeight: () => 0,
    resolveDragonCollision: () => ({ collided: false, speedScale: 1.0 })
  };
}

describe('Çekirdek Sözleşmeler — Config, Grafik Kırmızı Çizgileri ve Oda Kodları', () => {
  it('6 ejderhanın tamamı COMBAT_CONFIG içinde geçerli, sonlu HP ve pasif profillerine sahip', () => {
    const dragons = ['fire', 'frost', 'lightning', 'venom', 'wind', 'water'];
    for (const id of dragons) {
      const cfg = COMBAT_CONFIG.dragons[id];
      expect(cfg).toBeDefined();
      expect(cfg.passive).toBeDefined();
      expect(Number.isFinite(cfg.passive.maxHp)).toBe(true);
      expect(cfg.passive.maxHp).toBeGreaterThanOrEqual(800);
      expect(Number.isFinite(cfg.passive.speedMult)).toBe(true);
      expect(Number.isFinite(cfg.passive.turnMult)).toBe(true);
    }
  });

  it('Kırmızı çizgi: Tüm grafik profillerinde maxDpr <= 1.5 ve ultra_low profili mevcut', () => {
    expect(MAX_DPR).toBeLessThanOrEqual(1.5);
    expect(GRAPHICS_PRESETS.ultra_low).toBeDefined();
    expect(GRAPHICS_PRESETS.ultra_low.bloomEnabled).toBe(false);
    for (const preset of Object.values(GRAPHICS_PRESETS)) {
      expect(preset.maxDpr).toBeLessThanOrEqual(1.5);
      expect(preset.maxDpr).toBeGreaterThan(0);
    }
  });

  it('extractRoomCode düz kodu ve tam davet URL sini hatasız ayrıştırır', () => {
    expect(extractRoomCode('ab12cd')).toBe('AB12CD');
    expect(extractRoomCode('https://byyusefkozallik-collab.github.io/ejderha-projesi/?room=mc9wlz')).toBe('MC9WLZ');
    expect(extractRoomCode('?room=g7qfes&debug=1')).toBe('G7QFES');
    expect(extractRoomCode('')).toBe('');
  });
});

describe('Uçuş Fiziği, İtme & Nişan Modülleri (src/actors/dragonFlight.js & dragonAim.js)', () => {
  it('applyExternalImpulse hem Vector3 hem (x,y,z) kabul etmeli, NaN reddetmeli ve MAX_EXTERNAL_SPEED ile sınırlamalı', () => {
    const dragonRoot = new THREE.Group();
    dragonRoot.position.set(0, 60, 0);
    const flight = createFlightState({ x: 0, y: 60, z: 0, yaw: Math.PI });
    const visualState = createVisualState();
    const ctrl = createFlightController({
      dragonRoot,
      flight,
      visualState,
      mapManager: createStubMapManager(),
      decals: null
    });

    ctrl.applyExternalImpulse(new THREE.Vector3(10, 0, 0));
    expect(flight.externalVelocity.x).toBeCloseTo(10, 5);

    ctrl.applyExternalImpulse(0, 5, 0);
    expect(flight.externalVelocity.y).toBeCloseTo(5, 5);

    // NaN / Infinity itmeleri kesinlikle reddedilmeli
    ctrl.applyExternalImpulse(new THREE.Vector3(NaN, 10, 0));
    ctrl.applyExternalImpulse(Infinity, 0, 0);
    expect(Number.isFinite(flight.externalVelocity.x)).toBe(true);
    expect(flight.externalVelocity.x).toBeCloseTo(10, 5);

    // Aşırı büyük itme MAX_EXTERNAL_SPEED ile sınırlanmalı
    ctrl.applyExternalImpulse(new THREE.Vector3(500, 0, 0));
    expect(flight.externalVelocity.length()).toBeCloseTo(MAX_EXTERNAL_SPEED, 3);
  });

  it('updateFlight konum veya externalVelocity içine NaN sızarsa otomatik kurtarmalı (siyah ekran kalkanı)', () => {
    const dragonRoot = new THREE.Group();
    dragonRoot.position.set(NaN, 60, 0);
    const flight = createFlightState({ x: 0, y: 60, z: 0, yaw: Math.PI });
    flight.externalVelocity.set(NaN, Infinity, 0);
    const visualState = createVisualState();
    const ctrl = createFlightController({
      dragonRoot,
      flight,
      visualState,
      mapManager: createStubMapManager(),
      decals: null
    });

    ctrl.updateFlight(0.016, 1.0, {});
    expect(Number.isFinite(dragonRoot.position.x)).toBe(true);
    expect(Number.isFinite(dragonRoot.position.y)).toBe(true);
    expect(Number.isFinite(flight.externalVelocity.x)).toBe(true);
  });

  it('triggerWindFlare kuadratik frenleme sonunda otomatik hoverMode = true geçmeli', () => {
    const dragonRoot = new THREE.Group();
    dragonRoot.position.set(0, 80, 0);
    const flight = createFlightState({ x: 0, y: 80, z: 0, yaw: Math.PI });
    const visualState = createVisualState();
    const ctrl = createFlightController({
      dragonRoot,
      flight,
      visualState,
      mapManager: createStubMapManager(),
      decals: null
    });

    ctrl.triggerWindFlare(0.5, 45);
    expect(flight.flare.active).toBe(true);
    for (let i = 0; i < 20; i++) {
      ctrl.updateFlight(0.04, i * 0.04, {});
    }
    expect(flight.flare.active).toBe(false);
    expect(flight.hoverMode).toBe(true);
    expect(flight.hoverBlend).toBeCloseTo(1.0, 2);
  });

  it('updateDragonAimAndHead aşırı hedef açılarını AIM_LIMITS sınırlarında kırpmalı', () => {
    const aimState = createAimState();
    aimState.active = true;
    aimState.targetYaw = Math.PI * 2;
    aimState.targetPitch = Math.PI;
    const flight = createFlightState({ x: 0, y: 60, z: 0, yaw: Math.PI });
    const visualState = createVisualState();
    const rig = {
      neckSegments: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
      headGroup: new THREE.Group(),
      jawPivot: new THREE.Group()
    };

    for (let i = 0; i < 60; i++) {
      updateDragonAimAndHead({
        safeDt: 0.05,
        elapsed: i * 0.05,
        aimState,
        flight,
        visualState,
        rig,
        bowStance: 0,
        bounce: 0,
        isGrounded: false,
        isHovering: false
      });
    }

    expect(aimState.currentYaw).toBeLessThanOrEqual(AIM_LIMITS.maxYaw + 1e-4);
    expect(aimState.currentPitch).toBeLessThanOrEqual(AIM_LIMITS.maxPitchUp + 1e-4);
    expect(aimState.currentYaw).toBeGreaterThan(AIM_LIMITS.maxYaw * 0.95);
  });

  it('updateDragonAimAndHead Su 2 dar nişan (±30°) override sınırına tam uymalı', () => {
    const aimState = createAimState();
    const limit30 = THREE.MathUtils.degToRad(30);
    aimState.active = true;
    aimState.maxYawOverride = limit30;
    aimState.maxPitchUpOverride = limit30;
    aimState.maxPitchDownOverride = -limit30;
    aimState.targetYaw = THREE.MathUtils.degToRad(75);
    aimState.targetPitch = THREE.MathUtils.degToRad(-65);

    const flight = createFlightState({ x: 0, y: 60, z: 0, yaw: Math.PI });
    const visualState = createVisualState();
    const rig = {
      neckSegments: [new THREE.Group(), new THREE.Group(), new THREE.Group()],
      headGroup: new THREE.Group(),
      jawPivot: new THREE.Group()
    };

    for (let i = 0; i < 60; i++) {
      updateDragonAimAndHead({
        safeDt: 0.05,
        elapsed: i * 0.05,
        aimState,
        flight,
        visualState,
        rig,
        bowStance: 0,
        bounce: 0,
        isGrounded: false,
        isHovering: false
      });
    }

    expect(aimState.currentYaw).toBeLessThanOrEqual(limit30 + 1e-4);
    expect(aimState.currentPitch).toBeGreaterThanOrEqual(-limit30 - 1e-4);
  });

  it('dragonFlight Su Hapsi (waterTrapActive) sırasında hızı aniden değil kademeli olarak 0a indirmeli', () => {
    const dragonRoot = new THREE.Group();
    dragonRoot.position.set(0, 80, 0);
    const flight = createFlightState({ x: 0, y: 80, z: 0, yaw: 0 });
    flight.speed = 48.0;
    flight.vel.set(0, 0, 48.0);
    const visualState = createVisualState();
    const ctrl = createFlightController({
      dragonRoot,
      flight,
      visualState,
      mapManager: createStubMapManager(),
      decals: null
    });

    flight.waterTrapActive = true;
    flight.waterTrapSpeedScale = 0.85;
    ctrl.updateFlight(0.05, 0.05, { isFlightInput: true, turn: 1.0, forward: 1.0 });
    expect(flight.speed).toBeCloseTo(48.0 * 0.85, 1);

    flight.waterTrapSpeedScale = 0.35;
    ctrl.updateFlight(0.05, 0.10, { isFlightInput: true, turn: 1.0, forward: 1.0 });
    expect(flight.speed).toBeCloseTo(48.0 * 0.35, 1);

    flight.waterTrapSpeedScale = 0.0;
    ctrl.updateFlight(0.05, 0.15, { isFlightInput: true, turn: 1.0, forward: 1.0 });
    expect(flight.speed).toBeCloseTo(0.0, 2);
  });
});
