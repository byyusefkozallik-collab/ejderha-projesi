import { describe, it, expect, beforeEach } from 'vitest';
import {
  audio,
  FIRE_SFX_TRIM,
  LIGHTNING_SFX_TRIM,
  computeSpatialAcoustics,
  updateAudioListener
} from '../src/core/audio.js';

function makeMockCamera(x, y, z) {
  return {
    position: { x, y, z },
    matrixWorld: {
      // Identity basis (forward = -Z, up = +Y)
      elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
    }
  };
}

describe('3D Mekansal Ses, Ses Hızı Gecikmesi, Doppler ve Kırpma Doğrulaması', () => {
  beforeEach(() => {
    audio.listenerState.initialized = false;
    audio.listenerState.vx = 0;
    audio.listenerState.vy = 0;
    audio.listenerState.vz = 0;
  });

  it('yakın çarpışmalarda gecikme 0, uzak çarpışmalarda ses hızı (343 m/s) gecikmesi ve hava emilimi çalışmalı', () => {
    updateAudioListener(makeMockCamera(0, 20, 0), 0.016);

    const near = computeSpatialAcoustics({ x: 5, y: 20, z: 0 });
    const mid = computeSpatialAcoustics({ x: 114, y: 20, z: 0 });
    const far = computeSpatialAcoustics({ x: 260, y: 20, z: 0 });
    const tooFar = computeSpatialAcoustics({ x: 600, y: 20, z: 0 });

    expect(near.audible).toBe(true);
    expect(near.delay).toBe(0);
    expect(near.airLowpassHz).toBeGreaterThan(15000);

    expect(mid.audible).toBe(true);
    expect(mid.delay).toBeGreaterThan(0.25);
    expect(mid.airLowpassHz).toBeLessThan(near.airLowpassHz);

    expect(far.delay).toBeGreaterThan(mid.delay);
    expect(far.airLowpassHz).toBeLessThan(mid.airLowpassHz);
    expect(tooFar.audible).toBe(false);
  });

  it('Doppler etkisi kaynağa yaklaşırken perdeyi yükseltmeli, uzaklaşırken kalınlaştırmalı', () => {
    updateAudioListener(makeMockCamera(0, 0, 0), 0.016);
    // Kamera +X yönünde 60 m/s hızla uçuyor
    audio.listenerState.vx = 60;
    audio.listenerState.vy = 0;
    audio.listenerState.vz = 0;

    const ahead = computeSpatialAcoustics({ x: 80, y: 0, z: 0 });
    const behind = computeSpatialAcoustics({ x: -80, y: 0, z: 0 });

    expect(ahead.dopplerRate).toBeGreaterThan(1.0);
    expect(behind.dopplerRate).toBeLessThan(1.0);
    expect(ahead.dopplerRate).toBeGreaterThan(behind.dopplerRate);
  });

  it('FIRE_SFX_TRIM aralıkları geçerli ve boşluksuz olmalı', () => {
    expect(FIRE_SFX_TRIM.explosion.start).toBeGreaterThanOrEqual(0);
    expect(FIRE_SFX_TRIM.explosion.end).toBeGreaterThan(FIRE_SFX_TRIM.explosion.start);
    expect(FIRE_SFX_TRIM.breath.loopStart).toBeGreaterThanOrEqual(FIRE_SFX_TRIM.breath.start);
    expect(FIRE_SFX_TRIM.breath.end).toBeGreaterThan(FIRE_SFX_TRIM.breath.loopStart);
    expect(FIRE_SFX_TRIM.crackle.end).toBeGreaterThan(FIRE_SFX_TRIM.crackle.start);
    expect(FIRE_SFX_TRIM.charge.start).toBe(3.25);
    expect(FIRE_SFX_TRIM.charge.end).toBe(12.45);
    expect(FIRE_SFX_TRIM.arrowCharge.start).toBe(0.5);
    expect(FIRE_SFX_TRIM.arrowCharge.loopStart).toBe(3.1);
    expect(FIRE_SFX_TRIM.arrowCharge.end).toBe(3.6);
  });

  it('LIGHTNING_SFX_TRIM aralıkları ve 3 parçalı Mor Yıldırım geçiş zamanlaması geçerli olmalı', () => {
    expect(LIGHTNING_SFX_TRIM.spearImpact.start).toBe(0.4);
    expect(LIGHTNING_SFX_TRIM.spearImpact.end).toBe(2.2);
    expect(LIGHTNING_SFX_TRIM.giantSpearImpact.start).toBe(0.0);
    expect(LIGHTNING_SFX_TRIM.giantSpearImpact.end).toBe(2.3);
    expect(LIGHTNING_SFX_TRIM.beamChargeRoar.start).toBe(0.9);
    expect(LIGHTNING_SFX_TRIM.beamChargeRoar.end).toBe(3.5);
    expect(LIGHTNING_SFX_TRIM.beamChargeRoar.triggerBeforeFull).toBe(2.5);
    expect(LIGHTNING_SFX_TRIM.beamMain.start).toBe(0.0);
    expect(LIGHTNING_SFX_TRIM.beamMain.end).toBe(2.25);
    expect(LIGHTNING_SFX_TRIM.beamTail.start).toBe(0.0);
    expect(LIGHTNING_SFX_TRIM.beamTail.end).toBeGreaterThan(LIGHTNING_SFX_TRIM.beamTail.start);
    // Kuyruk, ana ışın bitmeden önce yumuşak crossfade ile başlamalı
    expect(LIGHTNING_SFX_TRIM.beamTail.enterAt).toBeLessThan(LIGHTNING_SFX_TRIM.beamMain.end);
    expect(LIGHTNING_SFX_TRIM.beamTail.enterAt + (LIGHTNING_SFX_TRIM.beamTail.end - LIGHTNING_SFX_TRIM.beamTail.start)).toBeCloseTo(3.02, 2);
  });
});
