import { describe, it, expect } from 'vitest';
import { COMBAT_CONFIG } from '../src/core/combatConfig.js';
import { MAX_DPR, GRAPHICS_PRESETS } from '../src/core/graphicsConfig.js';
import { extractRoomCode } from '../src/net/multiplayer.js';

describe('Çekirdek Sözleşmeler — Config, Grafik Kırmızı Çizgileri ve Oda Kodları', () => {
  it('5 ejderhanın tamamı COMBAT_CONFIG içinde geçerli, sonlu HP ve pasif profillerine sahip', () => {
    const dragons = ['fire', 'frost', 'lightning', 'venom', 'wind'];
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
