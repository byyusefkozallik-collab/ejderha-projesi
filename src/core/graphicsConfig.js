// Merkezi Grafik Kalite Profili ve Performans Bütçesi (Seviye 2.5)
// Kırmızı çizgi: devicePixelRatio en fazla 1.5 ile sınırlandırılır.

export const MAX_DPR = 1.5;

export const GRAPHICS_PRESETS = {
  ultra_low: {
    id: 'ultra_low',
    label: 'Çok Düşük (Maks FPS)',
    maxDpr: 0.75,
    bloomEnabled: false,
    bloomStrength: 0.0,
    cloudQuality: 0,
    pmremEnabled: false,
    shadowMapSize: 256,
    waterDetail: 0,
    surfaceDetail: false
  },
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

const STORAGE_KEY = 'ejderha_graphics_quality_v2';
const listeners = new Set();
let hasUserExplicitChoice = false;

function loadInitialQuality() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && GRAPHICS_PRESETS[saved]) {
      hasUserExplicitChoice = true;
      return saved;
    }
  } catch {
    // localStorage erişilemezse varsayılana dön
  }
  return 'medium';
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

export function setGraphicsQuality(qualityId, renderer = null, { persist = true } = {}) {
  if (!GRAPHICS_PRESETS[qualityId]) return getGraphicsConfig();
  currentQualityId = qualityId;
  if (persist) {
    hasUserExplicitChoice = true;
    try {
      window.localStorage.setItem(STORAGE_KEY, qualityId);
    } catch {
      // sessiz geç
    }
  }
  if (renderer) {
    applyRendererGraphics(renderer, qualityId);
  }
  const cfg = getGraphicsConfig();
  listeners.forEach((fn) => fn(cfg));
  return cfg;
}

export function cycleGraphicsQuality(renderer = null) {
  const order = ['ultra_low', 'low', 'medium', 'high'];
  const next = order[(order.indexOf(currentQualityId) + 1) % order.length];
  return setGraphicsQuality(next, renderer, { persist: true });
}

/**
 * Yazılım WebGL (SwiftShader / Basic Render Driver / llvmpipe) tarayıcılarını algılayıp
 * 4 FPS yerine akıcı oynanış için otomatik Çok Düşük profile alır.
 */
export function autoDetectGraphicsProfile(renderer) {
  if (!renderer || hasUserExplicitChoice) return getGraphicsConfig();
  try {
    const gl = renderer.getContext();
    if (!gl) return getGraphicsConfig();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rawName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const name = String(rawName || '').toLowerCase();
    const isSoftware =
      name.includes('swiftshader') ||
      name.includes('llvmpipe') ||
      name.includes('software') ||
      name.includes('microsoft basic render');
    if (isSoftware) {
      return setGraphicsQuality('ultra_low', renderer, { persist: false });
    }
  } catch {
    // sessiz geç
  }
  return getGraphicsConfig();
}

export function stepDownQualityForLowFps(renderer) {
  if (hasUserExplicitChoice) return null;
  const order = ['ultra_low', 'low', 'medium', 'high'];
  const idx = order.indexOf(currentQualityId);
  if (idx <= 0) return null;
  return setGraphicsQuality(order[idx - 1], renderer, { persist: false });
}

export function onGraphicsQualityChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
