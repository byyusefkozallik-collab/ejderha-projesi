// Merkezi Grafik Kalite Profili ve Performans Bütçesi (Seviye 2.5)
// Kırmızı çizgi: devicePixelRatio en fazla 1.5 ile sınırlandırılır.

export const MAX_DPR = 1.5;

export const GRAPHICS_PRESETS = {
  low: {
    id: 'low',
    label: 'Düşük',
    maxDpr: 1.0,
    bloomEnabled: false,
    bloomStrength: 0.0,
    cloudQuality: 1,
    pmremEnabled: false,
    shadowMapSize: 512,
    waterDetail: 1,
    surfaceDetail: false
  },
  medium: {
    id: 'medium',
    label: 'Orta',
    maxDpr: 1.25,
    bloomEnabled: true,
    bloomStrength: 0.32,
    cloudQuality: 2,
    pmremEnabled: true,
    shadowMapSize: 1024,
    waterDetail: 2,
    surfaceDetail: true
  },
  high: {
    id: 'high',
    label: 'Yüksek',
    maxDpr: MAX_DPR,
    bloomEnabled: true,
    bloomStrength: 0.44,
    cloudQuality: 3,
    pmremEnabled: true,
    shadowMapSize: 2048,
    waterDetail: 3,
    surfaceDetail: true
  }
};

const STORAGE_KEY = 'ejderha_graphics_quality_v1';
const listeners = new Set();

function loadInitialQuality() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && GRAPHICS_PRESETS[saved]) return saved;
  } catch {
    // localStorage erişilemezse varsayılana dön
  }
  return 'high';
}

let currentQualityId = loadInitialQuality();

export function getGraphicsQualityId() {
  return currentQualityId;
}

export function getGraphicsConfig() {
  return GRAPHICS_PRESETS[currentQualityId] || GRAPHICS_PRESETS.high;
}

export function computeEffectiveDpr(qualityId = currentQualityId) {
  const preset = GRAPHICS_PRESETS[qualityId] || GRAPHICS_PRESETS.high;
  const hardCap = Math.min(preset.maxDpr, MAX_DPR);
  return Math.min(window.devicePixelRatio || 1, hardCap);
}

export function applyRendererGraphics(renderer, qualityId = currentQualityId) {
  if (!renderer) return;
  renderer.setPixelRatio(computeEffectiveDpr(qualityId));
}

export function setGraphicsQuality(qualityId, renderer = null) {
  if (!GRAPHICS_PRESETS[qualityId]) return getGraphicsConfig();
  currentQualityId = qualityId;
  try {
    window.localStorage.setItem(STORAGE_KEY, qualityId);
  } catch {
    // sessiz geç
  }
  if (renderer) {
    applyRendererGraphics(renderer, qualityId);
  }
  const cfg = getGraphicsConfig();
  listeners.forEach((fn) => fn(cfg));
  return cfg;
}

export function cycleGraphicsQuality(renderer = null) {
  const order = ['low', 'medium', 'high'];
  const next = order[(order.indexOf(currentQualityId) + 1) % order.length];
  return setGraphicsQuality(next, renderer);
}

export function onGraphicsQualityChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
