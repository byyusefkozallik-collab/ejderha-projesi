import { describe, it, expect, beforeEach } from 'vitest';
import {
  audio,
  FIRE_SFX_TRIM,
  LIGHTNING_SFX_TRIM,
  FROST_SFX_TRIM,
  computeSpatialAcoustics,
  computeFrostGlacierDistanceGain,
  updateAudioListener,
  playFrostBladeSlash,
  stopFrostBladeSlash,
  playFrostGlacierLaunch,
  updateFrostGlacierAudio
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

  it('FROST_SFX_TRIM aralıkları geçerli ve Buzul Kılıcı ardışık saldırıda öncekini kesmeli (last-hit-wins)', () => {
    expect(FROST_SFX_TRIM.bladeSlash.start).toBe(0.0);
    expect(FROST_SFX_TRIM.bladeSlash.end).toBe(1.65);
    expect(FROST_SFX_TRIM.glacierLaunch.start).toBe(0.0);
    expect(FROST_SFX_TRIM.glacierLaunch.end).toBe(6.4);

    const makeMockParam = (initial = 1.0) => ({
      value: initial,
      setValueAtTime(v) { this.value = v; },
      linearRampToValueAtTime(v) { this.value = v; },
      exponentialRampToValueAtTime(v) { this.value = v; },
      cancelScheduledValues() {}
    });
    const createdSrcs = [];
    const mockCtx = {
      currentTime: 0,
      destination: {},
      createBufferSource() {
        const src = {
          buffer: null,
          playbackRate: makeMockParam(1.0),
          stoppedAt: null,
          onended: null,
          connect() { return this; },
          start() {},
          stop(t) { this.stoppedAt = t; }
        };
        createdSrcs.push(src);
        return src;
      },
      createGain() {
        return {
          gain: makeMockParam(1.0),
          connect() { return this; }
        };
      }
    };

    const prevCtx = audio.ctx;
    const prevStarted = audio.started;
    const prevMuted = audio.muted;
    const prevBuf = audio.frostSfxBuffers.bladeSlash;

    try {
      audio.ctx = mockCtx;
      audio.started = true;
      audio.muted = false;
      audio.frostSfxBuffers.bladeSlash = { duration: 3.03 };

      playFrostBladeSlash(1);
      expect(createdSrcs).toHaveLength(1);
      expect(createdSrcs[0].stoppedAt).toBeNull();
      expect(createdSrcs[0].playbackRate.value).toBeCloseTo(1.0, 2);

      mockCtx.currentTime = 0.35;
      playFrostBladeSlash(2);
      expect(createdSrcs).toHaveLength(2);
      expect(createdSrcs[0].stoppedAt).not.toBeNull();
      expect(createdSrcs[1].stoppedAt).toBeNull();
      expect(createdSrcs[1].playbackRate.value).toBeCloseTo(1.06, 2);

      mockCtx.currentTime = 0.7;
      playFrostBladeSlash(3);
      expect(createdSrcs).toHaveLength(3);
      expect(createdSrcs[1].stoppedAt).not.toBeNull();
      expect(createdSrcs[2].stoppedAt).toBeNull();
      expect(createdSrcs[2].playbackRate.value).toBeCloseTo(0.92, 2);

      stopFrostBladeSlash(0.035);
      expect(createdSrcs[2].stoppedAt).not.toBeNull();
    } finally {
      audio.activeFrostBladeNode = null;
      audio.activeFrostBladeGain = null;
      audio.frostSfxBuffers.bladeSlash = prevBuf;
      audio.ctx = prevCtx;
      audio.started = prevStarted;
      audio.muted = prevMuted;
    }
  });

  it('Yatay Buzul Hortumu sesi Doppler olmadan uzaklaştıkça azalmalı ve hortum bitince/çarpınca kesilmeli', () => {
    updateAudioListener(makeMockCamera(0, 20, 0), 0.016);
    const nearGain = computeFrostGlacierDistanceGain({ x: 0, y: 20, z: -10 });
    const midGain = computeFrostGlacierDistanceGain({ x: 0, y: 20, z: -70 });
    const farGain = computeFrostGlacierDistanceGain({ x: 0, y: 20, z: -180 });
    expect(nearGain).toBe(1.0);
    expect(midGain).toBeLessThan(nearGain);
    expect(farGain).toBeLessThan(midGain);

    const makeMockParam = (initial = 1.0) => ({
      value: initial,
      lastTarget: null,
      setValueAtTime(v) { this.value = v; },
      linearRampToValueAtTime(v) { this.value = v; },
      exponentialRampToValueAtTime(v) { this.value = v; },
      setTargetAtTime(v) { this.value = v; this.lastTarget = v; },
      cancelScheduledValues() {}
    });
    const createdSrcs = [];
    const createdGains = [];
    const mockCtx = {
      currentTime: 0,
      destination: {},
      createBufferSource() {
        const src = {
          buffer: null,
          playbackRate: makeMockParam(1.0),
          stoppedAt: null,
          onended: null,
          connect() { return this; },
          start() {},
          stop(t) { this.stoppedAt = t; }
        };
        createdSrcs.push(src);
        return src;
      },
      createGain() {
        const g = {
          gain: makeMockParam(1.0),
          connect() { return this; },
          disconnect() {}
        };
        createdGains.push(g);
        return g;
      }
    };

    const prevCtx = audio.ctx;
    const prevStarted = audio.started;
    const prevMuted = audio.muted;
    const prevBuf = audio.frostSfxBuffers.glacierLaunch;

    try {
      audio.ctx = mockCtx;
      audio.started = true;
      audio.muted = false;
      audio.frostSfxBuffers.glacierLaunch = { duration: 6.43 };

      playFrostGlacierLaunch();
      expect(createdSrcs).toHaveLength(1);
      // Doppler olmamalı (rate = 1.0)
      expect(createdSrcs[0].playbackRate.value).toBe(1.0);
      expect(createdSrcs[0].stoppedAt).toBeNull();

      // Hortum uzaklaşırken ses azalmalı
      updateFrostGlacierAudio(true, { x: 0, y: 20, z: -10 }, 1.0);
      const gainClose = audio.activeFrostGlacierLiveGain.gain.lastTarget;
      updateFrostGlacierAudio(true, { x: 0, y: 20, z: -120 }, 1.0);
      const gainFar = audio.activeFrostGlacierLiveGain.gain.lastTarget;
      expect(gainFar).toBeLessThan(gainClose);

      // Hortum duvara çarpıp yok olunca ses de kesilmeli
      mockCtx.currentTime = 0.8;
      updateFrostGlacierAudio(false);
      expect(createdSrcs[0].stoppedAt).not.toBeNull();
      expect(audio.activeFrostGlacierNode).toBeNull();
    } finally {
      audio.activeFrostGlacierNode = null;
      audio.activeFrostGlacierGain = null;
      audio.activeFrostGlacierLiveGain = null;
      audio.frostSfxBuffers.glacierLaunch = prevBuf;
      audio.ctx = prevCtx;
      audio.started = prevStarted;
      audio.muted = prevMuted;
    }
  });
});
