import * as THREE from 'three';
import { getGraphicsConfig, onGraphicsQualityChange } from './graphicsConfig.js';

// Aşama 3: Hafif Prosedürel Normal & Roughness Haritaları (CanvasTexture + World-Space GLSL)
// Önbellekli tek üretim: çalışma zamanı maliyeti sıfıra yakındır.

const cached = {};

// Periyodik (dikişsiz) 2D değer üretici
function periodicHash(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u, v, freq, seed) {
  const fx = u * freq;
  const fy = v * freq;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = periodicHash(ix, iy, freq, seed);
  const b = periodicHash(ix + 1, iy, freq, seed);
  const c = periodicHash(ix, iy + 1, freq, seed);
  const d = periodicHash(ix + 1, iy + 1, freq, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function periodicFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function heightfieldToNormalTexture(heights, width, height, strength) {
  const data = new Uint8Array(width * height * 4);
  const idx = (x, y) => (((y + height) % height) * width + ((x + width) % width));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const hL = heights[idx(x - 1, y)];
      const hR = heights[idx(x + 1, y)];
      const hD = heights[idx(x, y - 1)];
      const hU = heights[idx(x, y + 1)];

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const o = (y * width + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeRoughnessTexture(roughData, width, height) {
  const tex = new THREE.DataTexture(roughData, width, height, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1) Boğaz Suyu için dikişsiz 256x256 çok katmanlı dalga normal haritası
 */
export function getWaterNormalTexture() {
  if (cached.waterNormal) return cached.waterNormal;
  const size = 256;
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Periyodik dalga tepecikleri + ince rüzgar kırışıklıkları
      const swell =
        Math.sin((u * 2 + v * 1) * Math.PI * 2) * 0.24 +
        Math.cos((u * 1 - v * 3) * Math.PI * 2) * 0.20 +
        Math.sin((u * 4 + v * 3) * Math.PI * 2) * 0.14;
      const chop = periodicFbm(u, v, 8, 4, 107) * 0.85;
      heights[y * size + x] = swell * 0.35 + chop;
    }
  }

  const tex = heightfieldToNormalTexture(heights, size, size, 3.6);
  cached.waterNormal = tex;
  return tex;
}

/**
 * 2) Boğaz Şehir Binaları için piksel-hizalı 256x512 Normal + Roughness haritası
 *    (bosphorus.js bldgTex ile birebir aynı 6x15 pencere düzeni: camlar parlak/yansıtıcı, sıva mat/pütürlü, pervazlar çıkıntılı)
 */
export function getCityBuildingSurfaceMaps() {
  if (cached.cityMaps) return cached.cityMaps;
  const width = 256;
  const height = 512;
  const heights = new Float32Array(width * height);
  const roughData = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const rowY = y % 32;
    const isCornice = rowY < 4;
    const inRowBand = y < 490;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const plaster = periodicFbm(u, v * 2.0, 16, 3, 211) * 0.16;

      // bldgTex pencere düzeni: wx = 14 + col*40 (w=22), wy = 10 + row*32 (h=18)
      const col = Math.floor((x - 14) / 40);
      const localX = x - (14 + col * 40);
      const isValidCol = col >= 0 && col < 6 && localX >= 0 && localX < 22;
      const isWindow = inRowBand && isValidCol && rowY >= 10 && rowY < 28;
      const isFrame =
        inRowBand &&
        col >= 0 &&
        col < 6 &&
        localX >= -2 &&
        localX < 24 &&
        rowY >= 8 &&
        rowY < 30 &&
        !isWindow;
      const isMullion = isWindow && (localX === 10 || localX === 11 || rowY === 18);

      let h = 0.12 + plaster;
      if (isCornice) h = 0.34 + plaster * 0.5;
      else if (isFrame) h = 0.24 + plaster * 0.4;
      else if (isMullion) h = -0.18;
      else if (isWindow) h = -0.46;

      heights[y * width + x] = h;

      // Cam: parlak (0.14–0.20) -> gün batımı / gece gökyüzünü yakalar; Beton & sıva: mat (0.78–0.94)
      let roughVal = 0.80 + plaster * 0.78;
      if (isWindow && !isMullion) roughVal = 0.14 + plaster * 0.22;
      else if (isMullion || isFrame) roughVal = 0.56;
      else if (isCornice) roughVal = 0.72 + plaster * 0.5;

      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * width + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, width, height, 2.8);
  const roughnessMap = makeRoughnessTexture(roughData, width, height);

  cached.cityMaps = { normalMap, roughnessMap };
  return cached.cityMaps;
}

/**
 * 3) Boğaz Tepelik Arazi için prosedürel Normal + Roughness haritası (24x24 tekrarlı)
 */
export function getTerrainSurfaceMaps() {
  if (cached.terrainMaps) return cached.terrainMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = periodicFbm(u, v, 6, 4, 389);
      const mid = periodicFbm(u, v, 16, 3, 503) * 0.35;
      const grain = periodicNoise(u, v, 48, 419) * 0.18;
      heights[y * size + x] = macro * 0.65 + mid + grain;

      const roughVal = 0.74 + macro * 0.16 + grain * 0.32;
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 3.6);
  normalMap.repeat.set(24, 24);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(24, 24);

  cached.terrainMaps = { normalMap, roughnessMap };
  return cached.terrainMaps;
}

/**
 * 3B) Kesme Taş Duvar / Rıhtım / İskele için Normal + Roughness haritası
 */
export function getStoneWallSurfaceMaps() {
  if (cached.stoneMaps) return cached.stoneMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(y / bh);
    const ly = y - row * bh;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const shiftedX = (x + (row % 2) * (bw * 0.5)) % size;
      const col = Math.floor(shiftedX / bw);
      const lx = shiftedX - col * bw;

      const edgeDist = Math.min(lx, bw - lx, ly, bh - ly);
      const isMortar = edgeDist < 2.2;
      const bevel = Math.min(1.0, Math.max(0.0, (edgeDist - 2.2) / 4.2));
      const rockGrain = periodicFbm(u, v, 14, 3, 617) * 0.28 + periodicNoise(u, v, 40, 709) * 0.12;
      const blockTilt = ((row * 17 + col * 31) % 11 - 5) * 0.018;

      heights[y * size + x] = isMortar ? -0.35 + rockGrain * 0.25 : 0.12 + bevel * 0.34 + rockGrain + blockTilt;

      const roughVal = isMortar ? 0.96 : 0.72 + rockGrain * 0.45;
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 3.2);
  normalMap.repeat.set(1.5, 2.5);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(1.5, 2.5);

  cached.stoneMaps = { normalMap, roughnessMap };
  return cached.stoneMaps;
}

/**
 * 3C) Ahşap İskele Tahtaları için Normal + Roughness haritası
 */
export function getWoodPlankSurfaceMaps() {
  if (cached.woodMaps) return cached.woodMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankY = y % 16;
    const isSeam = plankY < 2;
    const plankIdx = Math.floor(y / 16);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain =
        periodicFbm(u * 0.35, v * 3.0 + plankIdx * 0.17, 8, 3, 821) * 0.26 +
        Math.sin((v * 48 + periodicNoise(u, v, 8, 853) * 4.0) * Math.PI) * 0.05;
      const seamBevel = isSeam ? -0.36 : Math.min(1.0, Math.min(plankY - 1.5, 16 - plankY) / 2.8) * 0.18;
      heights[y * size + x] = seamBevel + grain;

      const roughVal = isSeam ? 0.96 : 0.66 + grain * 0.65;
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 2.8);
  normalMap.repeat.set(3, 2);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(3, 2);

  cached.woodMaps = { normalMap, roughnessMap };
  return cached.woodMaps;
}

/**
 * 3D) Osmanlı / İstanbul Kiremit Çatı Dokusu (Normal + Roughness)
 */
export function getRoofTileSurfaceMaps() {
  if (cached.roofMaps) return cached.roofMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const tileRow = (y % 16) / 16;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const scallop = Math.sin(u * 20.0 * Math.PI * 2.0) * 0.5 + 0.5;
      const step = tileRow < 0.14 ? -0.25 : (1.0 - tileRow) * 0.35;
      const clayGrain = periodicNoise(u, v, 32, 911) * 0.14;
      heights[y * size + x] = scallop * 0.42 + step + clayGrain;

      const roughVal = 0.64 + clayGrain * 0.9 + (1.0 - scallop) * 0.16;
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 3.0);
  normalMap.repeat.set(3, 3);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(3, 3);

  cached.roofMaps = { normalMap, roughnessMap };
  return cached.roofMaps;
}

/**
 * 3E) Köprü Asfalt Yolu için İnce Agrega Normal + Tekerlek İzi Roughness Haritası
 */
export function getAsphaltSurfaceMaps() {
  if (cached.asphaltMaps) return cached.asphaltMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Şerit içi lastik aşınma izleri (biraz daha pürüzsüz parlama alır)
    const laneTrack =
      Math.exp(-Math.pow((v - 0.27) / 0.08, 2)) +
      Math.exp(-Math.pow((v - 0.73) / 0.08, 2));
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grit = periodicNoise(u, v, 48, 977) * 0.45 + periodicFbm(u, v, 12, 3, 991) * 0.35;
      heights[y * size + x] = grit;

      const roughVal = 0.82 - laneTrack * 0.22 + (grit - 0.4) * 0.24;
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 2.2);
  normalMap.repeat.set(36, 1);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(36, 1);

  cached.asphaltMaps = { normalMap, roughnessMap };
  return cached.asphaltMaps;
}

/**
 * 3F) Ejderha Zırh / Metalik Plakalar için Dövme Metal Normal + Roughness Haritası
 */
export function getDragonMetalSurfaceMaps() {
  if (cached.dragonMetalMaps) return cached.dragonMetalMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Dövme zırh çekiç izi + ince fırçalanmış metal lifleri + hafif aşınma çizikleri
      const hammer = periodicFbm(u, v, 8, 3, 1103) * 0.45;
      const brush = periodicFbm(u * 0.4, v * 3.5, 16, 2, 1151) * 0.25;
      const micro = periodicNoise(u, v, 48, 1213) * 0.12;
      const h = hammer + brush + micro;
      heights[y * size + x] = h;

      const roughVal = 0.20 + (1.0 - hammer) * 0.26 + micro * 0.45;
      const rb = Math.min(255, Math.max(24, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 2.4);
  normalMap.repeat.set(2, 2);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(2, 2);

  cached.dragonMetalMaps = { normalMap, roughnessMap };
  return cached.dragonMetalMaps;
}

/**
 * 3G) Ejderha Boynuz & Pençeleri için Büyüme Halkalı Keratin Normal + Roughness Haritası
 */
export function getDragonHornSurfaceMaps() {
  if (cached.dragonHornMaps) return cached.dragonHornMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Boynuz boyunca enine büyüme boğumları + boyuna keratin olukları
      const rings = Math.sin((v * 18.0 + periodicNoise(u, v, 6, 1301) * 0.85) * Math.PI * 2.0) * 0.34;
      const flutes = periodicFbm(u * 3.0, v * 0.5, 10, 3, 1361) * 0.38;
      heights[y * size + x] = rings + flutes;

      const roughVal = 0.36 + (0.5 - rings) * 0.28 + flutes * 0.22;
      const rb = Math.min(255, Math.max(40, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, size, 3.0);
  normalMap.repeat.set(1, 2);
  const roughnessMap = makeRoughnessTexture(roughData, size, size);
  roughnessMap.repeat.set(1, 2);

  cached.dragonHornMaps = { normalMap, roughnessMap };
  return cached.dragonHornMaps;
}

/**
 * 4) UV'siz Prosedürel Dağ / Mağara / Kaya Geometrileri için Hafif World-Space Triplanar Normal + Roughness + Mikro-Renk Enjeksiyonu
 *    (Dikişsiz taş katmanları, yarık/çatlak derinliği ve kaya mikro kabartması — plastik görüntüyü yok eder)
 */
export const surfaceDetailUniforms = {
  uSurfaceDetailEnabled: { value: getGraphicsConfig().surfaceDetail ? 1.0 : 0.0 }
};

onGraphicsQualityChange((cfg) => {
  surfaceDetailUniforms.uSurfaceDetailEnabled.value = cfg.surfaceDetail ? 1.0 : 0.0;
});

const rockPatchedMats = new WeakSet();

export function patchTriplanarRockDetail(
  mat,
  {
    scale = 0.09,
    normalStrength = 0.48,
    roughVariance = 0.18,
    colorStrength = 0.14,
    macroScale = 0.0,
    lavaGlowHeight = 0.0,
    wetBandY = -9999.0,
    wetBandMaxR = 9999.0,
    rockStyle = 0,
    heatMaxY = 0.0,
    heatStrength = 1.0,
    heatSideOnly = 0.0,
    mossStrength = 0.0
  } = {}
) {
  if (!mat || rockPatchedMats.has(mat) || !mat.isMeshStandardMaterial) return;
  rockPatchedMats.add(mat);

  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;

  // Tüm 13 parametre uniform olduğu için GLSL kaynağı birebir aynıdır; tek paylaşımlı program anahtarı kullan!
  // (Dağ haritasında 20 ayrı ağır shader derlemesi yerine 1-2 paylaşımlı program -> 15-20 sn donma biter!)
  mat.customProgramCacheKey = () => {
    const base = prevKey ? prevKey() : '';
    return `${base}|trirock6`;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }

    shader.uniforms.uSurfaceDetailEnabled = surfaceDetailUniforms.uSurfaceDetailEnabled;
    shader.uniforms.uRockDetailScale = { value: scale };
    shader.uniforms.uRockNormalStr = { value: normalStrength };
    shader.uniforms.uRockRoughVar = { value: roughVariance };
    shader.uniforms.uRockColorStr = { value: colorStrength };
    shader.uniforms.uRockMacroScale = { value: macroScale };
    shader.uniforms.uLavaGlowHeight = { value: lavaGlowHeight };
    shader.uniforms.uWetBandY = { value: wetBandY };
    shader.uniforms.uWetBandMaxR = { value: wetBandMaxR };
    shader.uniforms.uRockStyle = { value: rockStyle };
    shader.uniforms.uHeatMaxY = { value: heatMaxY };
    shader.uniforms.uHeatStrength = { value: heatStrength };
    shader.uniforms.uHeatSideOnly = { value: heatSideOnly };
    shader.uniforms.uMossStrength = { value: mossStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRockWorldPos;
         varying float vRockLocalY;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vRockLocalY = position.y;
         vec4 rockWp = vec4( transformed, 1.0 );
         #ifdef USE_INSTANCING
           rockWp = instanceMatrix * rockWp;
         #endif
         rockWp = modelMatrix * rockWp;
         vRockWorldPos = rockWp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSurfaceDetailEnabled;
         uniform float uRockDetailScale;
         uniform float uRockNormalStr;
         uniform float uRockRoughVar;
         uniform float uRockColorStr;
         uniform float uRockMacroScale;
         uniform float uLavaGlowHeight;
         uniform float uWetBandY;
         uniform float uWetBandMaxR;
         uniform float uRockStyle;
         uniform float uHeatMaxY;
         uniform float uHeatStrength;
         uniform float uHeatSideOnly;
         uniform float uMossStrength;
         varying vec3 vRockWorldPos;
         varying float vRockLocalY;

         float rockHash31(vec3 p) {
           p = fract(p * vec3(0.1031, 0.1030, 0.0973));
           p += dot(p, p.yxz + 33.33);
           return fract((p.x + p.y) * p.z);
         }

         float rockNoise3(vec3 p) {
           vec3 i = floor(p);
           vec3 f = fract(p);
           vec3 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(
               mix(rockHash31(i + vec3(0,0,0)), rockHash31(i + vec3(1,0,0)), u.x),
               mix(rockHash31(i + vec3(0,1,0)), rockHash31(i + vec3(1,1,0)), u.x),
               u.y
             ),
             mix(
               mix(rockHash31(i + vec3(0,0,1)), rockHash31(i + vec3(1,0,1)), u.x),
               mix(rockHash31(i + vec3(0,1,1)), rockHash31(i + vec3(1,1,1)), u.x),
               u.y
             ),
             u.z
           );
         }

         float evalRockBumpStyled(vec3 p, float styleId) {
           if (styleId > 2.5) {
             // Stil 3: Uzay / Satürn asteroit kraterli mineral kaya
             float n1 = rockNoise3(p * 0.95);
             float n2 = rockNoise3(p * 2.45 + vec3(5.2, 1.3, 4.1));
             float pit = smoothstep(0.28, 0.72, n1);
             return pit * 0.62 + n2 * 0.38;
           } else if (styleId > 1.5) {
             // Stil 2: Avatar Sky Island — yatay tortul kumtaşı uçurum katmanları + dikey aşınma
             float warp = rockNoise3(p * 0.28) * 1.1;
             float strata = rockNoise3(vec3(p.x * 0.34, p.y * 1.85 + warp, p.z * 0.34));
             float grain = rockNoise3(p * 2.35 + vec3(2.7, 6.4, 1.9));
             return strata * 0.64 + grain * 0.36;
           } else if (styleId > 0.5) {
             // Stil 1: Lav Dikitleri — dikey yivli, köşeli siyah volkanik bazalt/obsidyen
             float flutes = rockNoise3(vec3(p.x * 1.15, p.y * 0.24, p.z * 1.15));
             float chip = rockNoise3(p * 2.15 + vec3(4.1, 2.8, 7.3));
             return flutes * 0.62 + chip * 0.38;
           } else {
             // Stil 0: Koyu Doğal Dağ Kayası — yumuşak kırıklı katmanlar + ince taş pütürü (plastik/solucan izi yok!)
             float warp = rockNoise3(p * 0.22) * 0.95;
             float layers = rockNoise3(vec3(p.x * 0.38, p.y * 1.18 + warp, p.z * 0.38));
             float fine = rockNoise3(p * 2.25 + vec3(3.7, 1.4, 5.9));
             return layers * 0.58 + fine * 0.42;
           }
         }

         float evalRockMacro(vec3 wp, float macroSc, float styleId) {
           vec3 mp = wp * macroSc;
           if (styleId > 0.5 && styleId < 1.5) {
             // Volkanik dikitlerde dikey kırık şeritleri
             float vRib = rockNoise3(vec3(mp.x * 1.6, mp.y * 0.38, mp.z * 1.6));
             float fracture = rockNoise3(mp * 2.3 + vec3(6.2, 1.5, 3.8));
             return vRib * 0.60 + fracture * 0.40;
           }
           float cliffBands = rockNoise3(vec3(mp.x * 0.45, mp.y * 1.65, mp.z * 0.45));
           float verticalCut = rockNoise3(vec3(mp.x * 1.25, mp.y * 0.42, mp.z * 1.25) + vec3(7.4, 2.1, 4.8));
           return cliffBands * 0.56 + verticalCut * 0.44;
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float rockH = 0.5;
         float rockBaseBump = 0.5;
         float rockWetFactor = 0.0;
         if ( uSurfaceDetailEnabled > 0.5 ) {
           vec3 rockP = vRockWorldPos * uRockDetailScale;
           rockBaseBump = evalRockBumpStyled( rockP, uRockStyle );
           rockH = rockBaseBump;
           if ( uRockMacroScale > 0.001 ) {
             float mVal = evalRockMacro( vRockWorldPos, uRockMacroScale, uRockStyle );
             rockH = rockBaseBump * 0.52 + mVal * 0.48;
           }
           float creviceShade = mix( 1.0 - uRockColorStr * 1.25, 1.0 + uRockColorStr * 0.62, smoothstep( 0.16, 0.86, rockH ) );
           diffuseColor.rgb *= creviceShade;

           // Avatar Sky Island kayalarında sıcak toprak/kumtaşı katman tonlaması
           if ( uRockStyle > 1.5 && uRockStyle < 2.5 ) {
             float bandT = rockNoise3( vec3( vRockWorldPos.x * 0.025, vRockWorldPos.y * 0.095, vRockWorldPos.z * 0.025 ) );
             vec3 warmTint = mix( vec3( 0.78, 0.70, 0.60 ), vec3( 1.14, 1.02, 0.84 ), smoothstep( 0.22, 0.80, bandT ) );
             diffuseColor.rgb *= warmTint;
           }

           // Mağara gölü ve kıyı su hattında ıslak kaya koyulaşması + nemli parlaklık
           if ( uWetBandY > -5000.0 && length( vRockWorldPos.xz ) < uWetBandMaxR ) {
             float dyWet = vRockWorldPos.y - uWetBandY;
             float band = (1.0 - smoothstep( 0.2, 6.2 + rockH * 2.4, dyWet )) * smoothstep( -9.0, -0.5, dyWet );
             rockWetFactor = clamp( band, 0.0, 1.0 );
             diffuseColor.rgb *= mix( 1.0, 0.70, rockWetFactor );
           }
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         if ( uSurfaceDetailEnabled > 0.5 ) {
           // Doğal mat kaya pürüzlülüğü: parlak plastik/zebra yansımasını tamamen önler
           float minRough = ( uRockStyle > 0.5 && uRockStyle < 1.5 ) ? 0.66 : 0.76;
           roughnessFactor = clamp( roughnessFactor + ( 0.54 - rockH ) * uRockRoughVar * 1.45, minRough, 0.99 );
           if ( rockWetFactor > 0.01 ) {
             roughnessFactor = mix( roughnessFactor, 0.26, rockWetFactor * 0.82 );
           }
         }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         if ( uSurfaceDetailEnabled > 0.5 ) {
           // Hafif 3-tık ileri-fark 3D analitik gradyan
           vec3 rockP = vRockWorldPos * uRockDetailScale;
           float eps = 0.28;
           float hx = evalRockBumpStyled( rockP + vec3( eps, 0.0, 0.0 ), uRockStyle );
           float hy = evalRockBumpStyled( rockP + vec3( 0.0, eps, 0.0 ), uRockStyle );
           float hz = evalRockBumpStyled( rockP + vec3( 0.0, 0.0, eps ), uRockStyle );
           vec3 gradW = vec3( hx - rockBaseBump, hy - rockBaseBump, hz - rockBaseBump ) * 1.35;
           vec3 gradV = ( viewMatrix * vec4( gradW, 0.0 ) ).xyz;
           vec3 tangentGradV = gradV - normal * dot( gradV, normal );
           vec3 nCand = normal - tangentGradV * uRockNormalStr;
           normal = nCand / max( length( nCand ), 0.0001 );
         }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         if ( uSurfaceDetailEnabled > 0.5 ) {
           float worldUpDot = dot( normal, viewMatrix[1].xyz );

           // Stil 0: Koyu dağ yamacında eğime bağlı kaya kontrastı (dik uçurum koyu arduvaz, düz omuz hafif kül/toz)
           if ( uRockStyle < 0.5 && uRockMacroScale > 0.001 ) {
             float cliffFactor = 1.0 - smoothstep( 0.28, 0.82, worldUpDot );
             float ledgeDust = smoothstep( 0.68, 0.95, worldUpDot ) * smoothstep( 0.40, 0.82, rockH );
             diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.72, 0.74, 0.79 ), cliffFactor * 0.48 );
             diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.12 + vec3( 0.025, 0.024, 0.022 ), ledgeDust * 0.28 );
           }

           // Stil 2: Avatar Sky Island — uçurum yüzeyinden sarkan gür orman yosunu & sarmaşık örtüsü
           if ( uMossStrength > 0.01 ) {
             float drapeN = rockNoise3( vec3( vRockWorldPos.x * 0.12, vRockWorldPos.y * 0.032, vRockWorldPos.z * 0.12 ) );
             float topMoss = smoothstep( 0.26, 0.72, worldUpDot );
             float hangMoss = smoothstep( 0.46, 0.78, drapeN ) * smoothstep( -0.30, 0.45, worldUpDot ) * 0.78;
             float mossMask = clamp( max( topMoss, hangMoss ) * uMossStrength, 0.0, 0.94 );
             vec3 mossCol = mix( vec3( 0.09, 0.23, 0.08 ), vec3( 0.22, 0.42, 0.13 ), smoothstep( 0.20, 0.84, rockH ) );
             diffuseColor.rgb = mix( diffuseColor.rgb, mossCol, mossMask );
             roughnessFactor = mix( roughnessFactor, 0.93, mossMask );
           }

           // Lav tabanı yakınında genel alt yüz sıcak yansıması (dağ eteği vb.)
           if ( uLavaGlowHeight > 0.5 && vRockWorldPos.y < uLavaGlowHeight ) {
             float hNorm = clamp( 1.0 - max( vRockWorldPos.y - 4.0, 0.0 ) / uLavaGlowHeight, 0.0, 1.0 );
             float underFace = clamp( 0.52 - worldUpDot * 0.78, 0.0, 1.0 );
             float ridgeCatch = 0.62 + 0.38 * smoothstep( 0.25, 0.85, rockH );
             float lavaGlow = pow( max( hNorm, 0.0001 ), 1.85 ) * underFace * ridgeCatch;
             totalEmissiveRadiance += vec3( 0.88, 0.24, 0.04 ) * lavaGlow * 0.44;
           }

           // Volkanik dikit & lav platformları: 3 bölge (Lava Yakın / Orta / Buluta Yakın) + 2'şer alt kademeli doğal soğuma
           if ( uHeatMaxY > 1.0 && vRockWorldPos.y < uHeatMaxY ) {
             float altT = clamp( ( vRockWorldPos.y - 6.0 ) / max( uHeatMaxY - 6.0, 1.0 ), 0.0, 1.0 );
             // Çok Yakın (0..0.167) -> Az Yakın (0.167..0.333) -> Çok Orta (0.333..0.50) -> Az Orta (0.50..0.667) -> Buluta Yakın (0.667..1.0 = 0!)
             float t1 = smoothstep( 0.0,   0.167, altT );
             float t2 = smoothstep( 0.167, 0.333, altT );
             float t3 = smoothstep( 0.333, 0.500, altT );
             float t4 = smoothstep( 0.500, 0.667, altT );
             float heatZone = mix( 1.00, 0.72, t1 );
             heatZone = mix( heatZone, 0.36, t2 );
             heatZone = mix( heatZone, 0.10, t3 );
             heatZone = mix( heatZone, 0.00, t4 );

             // Lav üstündeki konma kayaları: sadece yan duvarlar (üst yüzey 0!), o da üst kenara varmadan tamamen söner
             if ( uHeatSideOnly > 0.5 ) {
               float sideOnly = 1.0 - smoothstep( 0.40, 0.76, worldUpDot );
               float wallFade = smoothstep( 0.34, -0.36, vRockLocalY );
               heatZone = sideOnly * wallFade * smoothstep( 1.0, 0.0, altT * 0.65 );
             }

             if ( heatZone > 0.002 ) {
               float veinRaw = rockNoise3( vec3( vRockWorldPos.x * 0.068, vRockWorldPos.y * 0.024, vRockWorldPos.z * 0.068 ) + vec3( 2.3, 0.0, 5.7 ) );
               float veinMask = smoothstep( 0.66, 0.90, 1.0 - abs( veinRaw * 2.0 - 1.0 ) );
               float baseGlow = pow( heatZone, 1.25 );
               float crackGlow = veinMask * pow( heatZone, 0.85 );

               // Alt kayayı yanık koyu kızıl demir tonuna çek
               diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.22, 0.045, 0.025 ), heatZone * 0.65 );
               // Soğudukça parlak kızıl-turuncudan koyu köz kırmızısına geçiş
               vec3 coolCrimson = vec3( 0.78, 0.07, 0.012 );
               vec3 hotCrimson  = vec3( 1.05, 0.22, 0.030 );
               vec3 bodyGlowCol = mix( coolCrimson, hotCrimson, smoothstep( 0.22, 0.82, heatZone ) );
               vec3 crimsonRock = bodyGlowCol * baseGlow * ( 0.58 + 0.42 * rockH );
               vec3 moltenCracks = vec3( 1.22, 0.34, 0.045 ) * ( pow( heatZone, 2.35 ) * 0.48 + crackGlow * 0.76 );
               totalEmissiveRadiance += ( crimsonRock + moltenCracks ) * uHeatStrength;
             }
           }
         }`
      );
  };

  mat.needsUpdate = true;
}
