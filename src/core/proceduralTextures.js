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

function heightfieldToNormalTexture(heights, size, strength) {
  const data = new Uint8Array(size * size * 4);
  const idx = (x, y) => (((y + size) % size) * size + ((x + size) % size));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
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

      const o = (y * size + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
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

  const tex = heightfieldToNormalTexture(heights, size, 3.6);
  cached.waterNormal = tex;
  return tex;
}

/**
 * 2) Boğaz Şehir Binaları için prosedürel Normal + Roughness haritası
 *    (bldgTex 256x256 pencere ızgarasıyla aynı düzende: cam pencereler parlak/düşük roughness, beton sıva mat/pütürlü)
 */
export function getCityBuildingSurfaceMaps() {
  if (cached.cityMaps) return cached.cityMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Beton sıva ve kat derz çizgileri
      const plaster = periodicFbm(u, v, 16, 3, 211) * 0.14;
      const floorLine = y % 20 < 2 ? -0.18 : 0.0;
      const colLine = x % 16 < 1 ? -0.08 : 0.0;

      // Pencere girintisi (bosphorus.js createBosphorusTextures pencere ızgarası: 16x20 hücre, iç 10x13 cam)
      const cellX = x % 16;
      const cellY = y % 20;
      const isWindow = cellX >= 3 && cellX <= 12 && cellY >= 3 && cellY <= 15;

      const h = isWindow ? -0.42 : 0.1 + plaster + floorLine + colLine;
      heights[y * size + x] = h;

      // Cam: düşük roughness (0.16-0.24) -> PMREM gün batımı yansıması alır; Beton: mat (0.78-0.94)
      const roughVal = isWindow ? 0.18 + plaster * 0.25 : 0.80 + plaster * 0.85;
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, 2.4);
  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  cached.cityMaps = { normalMap, roughnessMap };
  return cached.cityMaps;
}

/**
 * 3) Boğaz Tepelik Arazi için prosedürel Normal + Roughness haritası (18x18 tekrarlı)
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
      const n = periodicFbm(u, v, 8, 4, 389);
      const grain = periodicNoise(u, v, 32, 419) * 0.22;
      heights[y * size + x] = n * 0.78 + grain;

      const roughVal = 0.76 + (n * 0.16 + grain * 0.25);
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (y * size + x) * 4;
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const normalMap = heightfieldToNormalTexture(heights, size, 3.0);
  normalMap.repeat.set(22, 22);
  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(22, 22);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  cached.terrainMaps = { normalMap, roughnessMap };
  return cached.terrainMaps;
}

/**
 * 4) UV'siz Prosedürel Dağ / Mağara / Kaya Geometrileri için Hafif World-Space Triplanar Normal + Roughness Enjeksiyonu
 *    (Dikişsiz taş katmanları, kaya mikro kabartması ve pürüzlülük kırılımı — plastik görüntüyü yok eder)
 */
export const surfaceDetailUniforms = {
  uSurfaceDetailEnabled: { value: getGraphicsConfig().surfaceDetail ? 1.0 : 0.0 }
};

onGraphicsQualityChange((cfg) => {
  surfaceDetailUniforms.uSurfaceDetailEnabled.value = cfg.surfaceDetail ? 1.0 : 0.0;
});

const rockPatchedMats = new WeakSet();

export function patchTriplanarRockDetail(mat, { scale = 0.09, normalStrength = 0.42, roughVariance = 0.18 } = {}) {
  if (!mat || rockPatchedMats.has(mat) || !mat.isMeshStandardMaterial) return;
  rockPatchedMats.add(mat);

  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;

  mat.customProgramCacheKey = () => {
    const base = prevKey ? prevKey() : '';
    return `${base}|trirock_${scale}_${normalStrength}_${roughVariance}`;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') {
      prevCompile(shader, renderer);
    }

    shader.uniforms.uSurfaceDetailEnabled = surfaceDetailUniforms.uSurfaceDetailEnabled;
    shader.uniforms.uRockDetailScale = { value: scale };
    shader.uniforms.uRockNormalStr = { value: normalStrength };
    shader.uniforms.uRockRoughVar = { value: roughVariance };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRockWorldPos;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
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
         varying vec3 vRockWorldPos;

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

         float evalRockMicroHeight(vec3 wp, float sc) {
           // Yatay kaya tabakalanması + çapraz pürüzlü taş tanesi
           vec3 p = wp * sc;
           float strata = rockNoise3(vec3(p.x * 0.55, p.y * 1.65, p.z * 0.55));
           float grain = rockNoise3(p * 2.45);
           return strata * 0.65 + grain * 0.35;
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float rockH = 0.5;
         if ( uSurfaceDetailEnabled > 0.5 ) {
           rockH = evalRockMicroHeight( vRockWorldPos, uRockDetailScale );
           roughnessFactor = clamp( roughnessFactor + ( rockH - 0.5 ) * uRockRoughVar * 2.0, 0.15, 0.99 );
         }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         if ( uSurfaceDetailEnabled > 0.5 ) {
           vec3 dPosX = dFdx( vRockWorldPos );
           vec3 dPosY = dFdy( vRockWorldPos );
           float dHx = dFdx( rockH );
           float dHy = dFdy( rockH );
           vec3 surfGrad = normalize( cross( dPosX, dPosY ) + vec3( 1e-5 ) );
           vec3 worldBump = ( dPosX * dHx + dPosY * dHy );
           float bLen = length( worldBump );
           if ( bLen > 1e-5 ) {
             vec3 bumpView = normalize( ( viewMatrix * vec4( worldBump / max( bLen, 0.08 ), 0.0 ) ).xyz );
             normal = normalize( normal - bumpView * uRockNormalStr * min( bLen * 1.4, 1.0 ) );
           }
         }`
      );
  };

  mat.needsUpdate = true;
}
