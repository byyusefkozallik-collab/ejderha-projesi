import * as THREE from 'three';
import { TIME_MODES, WEATHER_MODES, envState } from '../core/environment.js';
import { onEvent, onWorldImpact, WORLD_EVENTS } from '../core/events.js';
import {
  getWaterNormalTexture,
  getCityBuildingSurfaceMaps,
  getTerrainSurfaceMaps,
  getStoneWallSurfaceMaps,
  getWoodPlankSurfaceMaps,
  getRoofTileSurfaceMaps,
  getAsphaltSurfaceMaps
} from '../core/proceduralTextures.js';
import {
  buildKizKulesiLandmark,
  enhanceBosphorusBridgeDetails
} from '../core/landmarks.js';

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function getBosphorusCenterX(z) {
  return Math.sin(z * 0.0022) * 145 + Math.cos(z * 0.0011) * 55;
}

export function getBosphorusHalfWidth(z) {
  return 165 + Math.sin(z * 0.0031 + 0.7) * 28;
}

// Tepelik İstanbul Boğazı arazisi: Maksimum ~33.5m ile 38.0m köprü yolunu asla geçmez
export function getBosphorusTerrainHeight(x, z) {
  const cx = getBosphorusCenterX(z);
  const hw = getBosphorusHalfWidth(z);
  const distFromWater = Math.abs(x - cx) - hw;

  if (distFromWater <= -16) return -5.5;
  if (distFromWater < 14) {
    const shoreT = smoothstep(-16, 14, distFromWater);
    return -5.5 + shoreT * 7.2;
  }

  const inlandFactor = smoothstep(14, 520, distFromWater);
  const ridgeMask = smoothstep(16, 230, distFromWater);

  const hillMacro = Math.sin(x * 0.0046 + z * 0.0038) * 6.8 + Math.cos(x * 0.0031 - z * 0.0052) * 5.2;
  const hillMid = Math.cos(x * 0.0092 - z * 0.0076) * 4.4 + Math.sin(x * 0.011 + z * 0.0085) * 3.1;
  const hillDetail = Math.sin(x * 0.019 + z * 0.015) * 1.6;

  const undulation = (hillMacro + hillMid + hillDetail) * 0.55 + 6.5;
  let rawHeight = 1.7 + inlandFactor * 16.5 + Math.max(0, undulation) * ridgeMask;

  if (rawHeight > 26.0) {
    rawHeight = 26.0 + 7.5 * Math.tanh((rawHeight - 26.0) / 11.0);
  }

  const dBridge1 = Math.abs(z - -90);
  const dBridge2 = Math.abs(z - -760);
  const nearBridge = Math.min(dBridge1, dBridge2);
  if (nearBridge < 52) {
    const corridorBlend = 1.0 - smoothstep(16, 52, nearBridge);
    const maxBridgeUnder = 25.0;
    if (rawHeight > maxBridgeUnder) {
      rawHeight = THREE.MathUtils.lerp(rawHeight, maxBridgeUnder, corridorBlend);
    }
  }

  return rawHeight;
}

export function getBosphorusLocationName(x, z) {
  const cx = getBosphorusCenterX(z);
  const isEurope = x < cx;
  if (z > 420) return isEurope ? 'Sarayburnu / Eminönü' : 'Üsküdar / Kız Kulesi';
  if (z > 40) return isEurope ? 'Beşiktaş / Dolmabahçe' : 'Kuzguncuk / Beylerbeyi';
  if (z > -220) return '15 Temmuz Şehitler Köprüsü';
  if (z > -620) return isEurope ? 'Ortaköy / Bebek Sahili' : 'Çengelköy / Kandilli';
  return 'Fatih Sultan Mehmet Köprüsü';
}

// Elementlerin arazi yüzey katmanına nasıl etki edeceğini belirleyen genişletilebilir kurallar
const TERRAIN_SURFACE_RULES = {
  fire: { meltSnow: 1.65, addFrost: 0.0, addToxic: 0.0 },
  lightning: { meltSnow: 1.35, addFrost: 0.0, addToxic: 0.0 },
  frost: { meltSnow: -1.5, addFrost: 1.35, addToxic: 0.0 }, // Karı eritmez, aksine kırağı/kar biriktirir
  venom: { meltSnow: 1.45, addFrost: 0.0, addToxic: 1.25 },   // Karı eritir ve koyu yeşil zehir lekesi bırakır
  water: { meltSnow: 1.15, addFrost: 0.0, addToxic: 0.0 }     // Karı & zehir/kırağı tabakasını suyla yıkar
};

function createBosphorusTextures() {
  const tCan = document.createElement('canvas');
  tCan.width = tCan.height = 256;
  const tCtx = tCan.getContext('2d');
  tCtx.fillStyle = '#cfd4c8';
  tCtx.fillRect(0, 0, 256, 256);
  // Organik toprak / çimen kümeleri (geniş yumuşak lekeler)
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 6 + Math.random() * 18;
    const shade = 186 + Math.floor(Math.random() * 52);
    tCtx.fillStyle = `rgba(${shade},${shade + 5},${shade - 6},0.28)`;
    tCtx.beginPath();
    tCtx.arc(x, y, r, 0, Math.PI * 2);
    tCtx.fill();
  }
  // İnce çakıl ve bitki taneleri
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 175 + Math.floor(Math.random() * 72);
    tCtx.fillStyle = `rgb(${shade},${shade + 4},${shade - 5})`;
    tCtx.fillRect(x, y, 2.2, 2.2);
  }
  const terrainDetailTex = new THREE.CanvasTexture(tCan);
  terrainDetailTex.wrapS = terrainDetailTex.wrapT = THREE.RepeatWrapping;
  terrainDetailTex.repeat.set(46, 46);

  const sCan = document.createElement('canvas');
  sCan.width = sCan.height = 256;
  const sCtx = sCan.getContext('2d');
  sCtx.fillStyle = '#535a63';
  sCtx.fillRect(0, 0, 256, 256);
  const rows = 8, cols = 4;
  const bh = 256 / rows, bw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + (r % 2) * (bw * 0.5);
      const by = r * bh;
      const v = 104 + ((r * 17 + c * 31) & 28);
      const g = sCtx.createLinearGradient(bx, by, bx, by + bh);
      g.addColorStop(0, `rgb(${v + 14},${v + 17},${v + 20})`);
      g.addColorStop(1, `rgb(${v - 8},${v - 5},${v - 2})`);
      sCtx.fillStyle = g;
      sCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      // Üst kenar ince aydınlık pah + alt harç gölgesi
      sCtx.fillStyle = 'rgba(255,255,255,0.12)';
      sCtx.fillRect(bx + 3, by + 3, bw - 6, 2);
      sCtx.strokeStyle = '#363c44';
      sCtx.lineWidth = 2.2;
      sCtx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }
  for (let i = 0; i < 2400; i++) {
    const shade = 80 + Math.floor(Math.random() * 85);
    sCtx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.16)`;
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const stoneTex = new THREE.CanvasTexture(sCan);
  stoneTex.colorSpace = THREE.SRGBColorSpace;
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(1.5, 2.5);

  const rCan = document.createElement('canvas');
  rCan.width = 512;
  rCan.height = 256;
  const rCtx = rCan.getContext('2d');
  rCtx.fillStyle = '#252930';
  rCtx.fillRect(0, 0, 512, 256);
  // Şerit içi lastik aşınma karartması
  rCtx.fillStyle = 'rgba(15, 18, 24, 0.35)';
  rCtx.fillRect(0, 52, 512, 34);
  rCtx.fillRect(0, 170, 512, 34);
  for (let i = 0; i < 4200; i++) {
    const g = 28 + Math.floor(Math.random() * 22);
    rCtx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
    rCtx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }
  rCtx.fillStyle = '#f8fafc';
  rCtx.fillRect(0, 14, 512, 5);
  rCtx.fillRect(0, 237, 512, 5);
  rCtx.fillStyle = '#f59e0b';
  rCtx.fillRect(0, 123, 512, 4);
  rCtx.fillRect(0, 130, 512, 4);
  rCtx.fillStyle = '#e2e8f0';
  for (let x = 12; x < 512; x += 64) {
    rCtx.fillRect(x, 68, 34, 4);
    rCtx.fillRect(x, 184, 34, 4);
  }
  const roadTex = new THREE.CanvasTexture(rCan);
  roadTex.colorSpace = THREE.SRGBColorSpace;
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.repeat.set(36, 1);

  const bCan = document.createElement('canvas');
  const eCan = document.createElement('canvas');
  bCan.width = eCan.width = 256;
  bCan.height = eCan.height = 512;
  const bCtx = bCan.getContext('2d');
  const eCtx = eCan.getContext('2d');

  bCtx.fillStyle = '#d2c8b8';
  bCtx.fillRect(0, 0, 256, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 512);

  // Sıva dokusu ve hafif dikey mimari cephe tonlaması
  for (let i = 0; i < 3600; i++) {
    const shade = 185 + Math.floor(Math.random() * 34);
    bCtx.fillStyle = `rgba(${shade},${shade - 6},${shade - 15},0.22)`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 512, 3, 3);
  }

  for (let y = 0; y < 512; y += 32) {
    bCtx.fillStyle = '#b7ab98';
    bCtx.fillRect(0, y, 256, 4);
    bCtx.fillStyle = 'rgba(65, 55, 45, 0.22)';
    bCtx.fillRect(0, y + 4, 256, 2);
  }
  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 6; col++) {
      const wx = 14 + col * 40;
      const wy = 10 + row * 32;
      // Pervaz çerçevesi
      bCtx.fillStyle = '#eee6d8';
      bCtx.fillRect(wx - 2, wy - 2, 26, 22);
      // Yansıtıcı cam gradyanı
      const wg = bCtx.createLinearGradient(wx, wy, wx, wy + 18);
      wg.addColorStop(0, '#172234');
      wg.addColorStop(0.55, '#25354d');
      wg.addColorStop(1, '#121a28');
      bCtx.fillStyle = wg;
      bCtx.fillRect(wx, wy, 22, 18);
      // Pencere içi ince doğrama çizgileri (mullion)
      bCtx.fillStyle = '#64748b';
      bCtx.fillRect(wx + 10, wy, 2, 18);
      bCtx.fillRect(wx, wy + 8, 22, 1.5);

      const litHash = Math.sin(row * 19.3 + col * 47.7) * 43758.5453;
      const frac = litHash - Math.floor(litHash);
      if (frac > 0.42) {
        eCtx.fillStyle = frac > 0.82 ? '#fef08a' : frac > 0.62 ? '#fdba74' : '#fde68a';
        eCtx.fillRect(wx + 2, wy + 2, 8, 6);
        eCtx.fillRect(wx + 12, wy + 2, 8, 6);
        eCtx.fillRect(wx + 2, wy + 10, 8, 6);
        eCtx.fillRect(wx + 12, wy + 10, 8, 6);
      }
    }
  }
  const bldgTex = new THREE.CanvasTexture(bCan);
  bldgTex.colorSpace = THREE.SRGBColorSpace;
  bldgTex.wrapS = bldgTex.wrapT = THREE.RepeatWrapping;

  const bldgEmissiveTex = new THREE.CanvasTexture(eCan);
  bldgEmissiveTex.colorSpace = THREE.SRGBColorSpace;
  bldgEmissiveTex.wrapS = bldgEmissiveTex.wrapT = THREE.RepeatWrapping;

  const wCan = document.createElement('canvas');
  wCan.width = wCan.height = 256;
  const wCtx = wCan.getContext('2d');
  wCtx.fillStyle = '#6b442a';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = 82 + ((y * 7) % 30);
    wCtx.fillStyle = `rgb(${shade + 22},${shade},${Math.floor(shade * 0.64)})`;
    wCtx.fillRect(0, y + 1, 256, 14);
    // Yatay ahşap damar lifleri
    for (let g = 0; g < 6; g++) {
      wCtx.fillStyle = g % 2 === 0 ? 'rgba(42, 22, 10, 0.16)' : 'rgba(185, 136, 92, 0.12)';
      wCtx.fillRect(0, y + 2 + g * 2, 256, 1);
    }
    wCtx.fillStyle = '#26150a';
    wCtx.fillRect(0, y, 256, 2);
  }
  const woodTex = new THREE.CanvasTexture(wCan);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(3, 2);

  return { terrainDetailTex, stoneTex, roadTex, bldgTex, bldgEmissiveTex, woodTex };
}

export function createBosphorusMap(scene) {
  const mapGroup = new THREE.Group();
  scene.add(mapGroup);

  const textures = createBosphorusTextures();
  const curTime = TIME_MODES[envState.timeIdx];
  const curWeather = WEATHER_MODES[envState.weatherIdx];

  // --- 1. ÖZEL GLSL İSTANBUL BOĞAZI SU SHADER'I (Aşama 3: Çift Katmanlı Kayan Normal, Güçlü Fresnel, Güneş Yolu & Kıyı Köpüğü) ---
  const waterNormalTex = getWaterNormalTexture();
  const maidenFoamZ = 520.0;
  const maidenFoamX = getBosphorusCenterX(maidenFoamZ) + 88.0;

  const waterUniforms = {
    uTime: { value: 0 },
    uNormalMap: { value: waterNormalTex },
    uSunDir: { value: envState.sunDir.clone() },
    uSunColor: { value: new THREE.Color(curTime.sunSpecColor) },
    uSkyTopColor: { value: new THREE.Color(curTime.skyTop) },
    uSkyHorizonColor: { value: new THREE.Color(curTime.skyHorizon) },
    uShallowColor: { value: new THREE.Color(curTime.waterShallow) },
    uDeepColor: { value: new THREE.Color(curTime.waterDeep) },
    uFogColor: { value: new THREE.Color(curTime.fogColor) },
    uFogDensity: { value: curTime.fogDensity * curWeather.fogMul },
    uWaveAmp: { value: curWeather.waveMul },
    uNightFactor: { value: curTime.isNight ? 1.0 : 0.0 },
    uMaidenPos: { value: new THREE.Vector2(maidenFoamX, maidenFoamZ) }
  };

  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uWaveAmp;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      varying float vWaveH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.052 + wp.z * 0.038 + uTime * 2.0) * 0.26;
        float w2 = cos(wp.x * 0.031 - wp.z * 0.064 + uTime * 1.55) * 0.20;
        float w3 = sin((wp.x - wp.z) * 0.088 + uTime * 2.75) * 0.09;
        float waveH = (w1 + w2 + w3) * uWaveAmp;
        wp.y += waveH;
        vWorldPos = wp.xyz;
        vWaveH = waveH;
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNormalMap;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTopColor;
      uniform vec3 uSkyHorizonColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uWaveAmp;
      uniform float uNightFactor;
      uniform vec2 uMaidenPos;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      varying float vWaveH;

      float bosphorusCenter(float z) {
        return sin(z * 0.0022) * 145.0 + cos(z * 0.0011) * 55.0;
      }
      float bosphorusHalfW(float z) {
        return 165.0 + sin(z * 0.0031 + 0.7) * 28.0;
      }

      vec3 sampleWaterNormal(vec2 uv) {
        vec3 n = texture2D(uNormalMap, uv).rgb * 2.0 - 1.0;
        return vec3(n.x, n.z, n.y);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float distFade = 1.0 - smoothstep(130.0, 1400.0, vFogDepth);
        float nearMicro = 1.0 - smoothstep(45.0, 420.0, vFogDepth);

        // Boğaz akıntısına uyumlu 3 katmanlı normal haritası + yakında ince mikro kırışıklık
        vec2 uvA = p * 0.0082 + vec2(uTime * 0.022, uTime * 0.028);
        vec2 uvB = p * 0.0185 + vec2(-uTime * 0.021, uTime * 0.031);
        vec2 uvC = p * 0.0480 + vec2(uTime * 0.038, -uTime * 0.035);

        vec3 nA = sampleWaterNormal(uvA);
        vec3 nB = sampleWaterNormal(uvB);
        vec3 nC = sampleWaterNormal(uvC);

        float normalStrength = (0.34 + 0.28 * distFade) * clamp(uWaveAmp, 0.75, 1.55);
        vec2 combinedXZ = (nA.xz * 0.52 + nB.xz * 0.44 + nC.xz * (0.20 * distFade + 0.16 * nearMicro)) * normalStrength;
        vec3 N = normalize(vec3(combinedXZ.x, 1.0, combinedXZ.y));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        vec3 R = reflect(-V, N);

        // Kıyı mesafesi (iki yaka + Kız Kulesi adacığı)
        float cx = bosphorusCenter(p.y);
        float hw = bosphorusHalfW(p.y);
        float channelEdge = hw - abs(p.x - cx);
        float maidenEdge = length(p - uMaidenPos) - 18.5;
        float minEdge = min(channelEdge, maidenEdge);
        float shoreDist = clamp(minEdge / 48.0, 0.0, 1.0);

        // Sığ zümrüt-turkuaz -> derin Boğaz laciverti + dalga tepesinde yarı saydam SSS ışık saçılması
        vec3 baseWater = mix(uShallowColor, uDeepColor, pow(shoreDist, 0.68));
        float waveCrest = clamp(vWaveH * 1.45 + 0.45, 0.0, 1.0);
        float sssDir = pow(clamp(dot(V, normalize(-L + N * 0.48)), 0.0, 1.0), 3.0);
        float crestSlope = clamp(N.x * L.x + N.z * L.z, 0.0, 1.0);
        vec3 sssTint = mix(uShallowColor, vec3(0.08, 0.52, 0.54), 0.45);
        baseWater += sssTint * (waveCrest * sssDir * 0.42 + crestSlope * 0.20) * (1.0 - uNightFactor * 0.82);

        // Fiziksel Schlick Fresnel Gökyüzü / Ufuk Yansıması
        float NdotV = max(dot(N, V), 0.0);
        float fresnel = 0.025 + 0.975 * pow(1.0 - NdotV, 4.6);
        float refElev = clamp(R.y * 1.35, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizonColor, uSkyTopColor, pow(refElev, 0.58));
        float reflSun = max(dot(R, L), 0.0);
        skyRefl += uSunColor * (pow(reflSun, 7.0) * 0.34 + pow(reflSun, 48.0) * 0.55) * (1.0 - uNightFactor * 0.52);

        vec3 waterCol = mix(baseWater, skyRefl, clamp(fresnel * 0.90, 0.0, 0.94));

        // Çok Katmanlı Güneş Yolu (Gündüz/Gün Batımı) & Gümüş Ay Işığı (Gece)
        float NdotH = max(dot(N, H), 0.0);
        float sharpGlint = pow(NdotH, 420.0) * 2.65;
        float midGlint = pow(NdotH, 82.0) * 0.58;
        float broadPath = pow(NdotH, 22.0) * 0.28;
        float glitterMask = 0.68 + 0.32 * sin(nC.x * 18.0 + nB.z * 11.0 + uTime * 4.8);
        vec3 specCol = mix(uSunColor, vec3(0.76, 0.88, 1.0), uNightFactor * 0.65);
        float specStrength = mix(1.0, 0.58, uNightFactor);
        waterCol += specCol * (sharpGlint * glitterMask + midGlint + broadPath) * specStrength;

        // Gece Modunda İstanbul Yalı / Kıyı & Kız Kulesi Şehir Işığı Yansımaları
        if (uNightFactor > 0.01) {
          float shoreLightBand = smoothstep(78.0, 2.0, minEdge);
          float cityCluster = 0.55 + 0.45 * sin(p.y * 0.042 + sin(p.y * 0.013) * 2.5);
          float rippleStreak = pow(clamp(0.5 + 0.5 * sin(nA.x * 12.0 + nB.z * 9.0 + uTime * 2.2), 0.0, 1.0), 2.4);
          float maidenLantern = smoothstep(42.0, 0.0, maidenEdge) * 0.85;
          vec3 cityGold = mix(vec3(1.0, 0.68, 0.28), vec3(1.0, 0.86, 0.55), rippleStreak);
          float cityMask = (shoreLightBand * cityCluster + maidenLantern) * (0.28 + 0.72 * rippleStreak);
          waterCol += cityGold * cityMask * uNightFactor * (0.22 + 0.40 * fresnel);
        }

        // Çift Şeritli Dantelli Kıyı & Kız Kulesi Köpüğü
        float foamBand = smoothstep(15.5, -1.2, minEdge);
        float washA = sin(minEdge * 0.68 - uTime * 2.5 + nA.x * 5.5) * 0.5 + 0.5;
        float washB = sin(minEdge * 1.15 - uTime * 3.1 + nB.z * 4.5) * 0.5 + 0.5;
        float lace = smoothstep(0.32, 0.80, (nC.x * 0.5 + 0.5) * 0.48 + washA * 0.34 + washB * 0.22);
        float shoreLip = smoothstep(2.6, -0.4, minEdge) * 0.75;
        float foamAlpha = clamp((foamBand * (0.24 + 0.76 * lace) + shoreLip) * (0.68 + 0.25 * uWaveAmp), 0.0, 0.90);
        vec3 foamColor = mix(vec3(0.90, 0.95, 0.99), uSkyHorizonColor * 0.58 + vec3(0.52), 0.38) * (1.0 - uNightFactor * 0.56);
        waterCol = mix(waterCol, foamColor, foamAlpha);

        // Çift Loblu Güneş Yönlü Atmosferik Sis (postAndAtmosphere.js ile tam uyumlu)
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        float viewSun = max(dot(-V, L), 0.0);
        float sunScatter = (pow(viewSun, 2.2) * 0.36 + pow(viewSun, 7.5) * 0.54) * (1.0 - uNightFactor * 0.75);
        vec3 aerialFog = mix(uFogColor, uSunColor, clamp(sunScatter, 0.0, 0.72));
        waterCol = mix(waterCol, aerialFog, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(waterCol, 0.97);
      }
    `,
    transparent: true
  });

  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600, 140, 140), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  mapGroup.add(waterMesh);

  // --- 2. TEPELİK ARAZİ + GENEL YÜZEY ETKİ KATMANLARI (Kar Eritme, Kırağı/Kar Birikimi, Zehir Lekesi) ---
  const TERRAIN_SIZE = 3400;
  const TERRAIN_SEGS = 180;
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGS, TERRAIN_SEGS);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  const baseTerrainColors = new Float32Array(tPos.count * 3);
  const curTerrainColors = new Float32Array(tPos.count * 3);

  const terrainSnowMelt = new Float32Array(tPos.count);   // 0..1: Karlı havada erimiş bölge
  const terrainFrostCover = new Float32Array(tPos.count); // 0..1: Buz yeteneğiyle anlık kırağı/kar katmanı
  const terrainToxicCover = new Float32Array(tPos.count); // 0..1: Zehir yeteneğiyle koyu yeşil leke katmanı
  let terrainColorDirty = false;
  let hasActiveSurfaceMods = false;

  const colSand = new THREE.Color(0x6d6859);
  const colGrass = new THREE.Color(0x31592d);
  const colHill = new THREE.Color(0x465b38);
  const colPeak = new THREE.Color(0x5b614b);
  const colSnow = new THREE.Color(0xf1f6fb);
  const colFrost = new THREE.Color(0xd8f1ff);
  const colToxic = new THREE.Color(0x1f3a1e);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const y = getBosphorusTerrainHeight(x, z);
    tPos.setY(i, y);

    if (y < 2.2) tmpCol.copy(colSand);
    else if (y < 14.0) tmpCol.copy(colGrass).lerp(colHill, (y - 2.2) / 11.8);
    else tmpCol.copy(colHill).lerp(colPeak, Math.min(1, (y - 14.0) / 18.0));

    baseTerrainColors[i * 3] = curTerrainColors[i * 3] = tmpCol.r;
    baseTerrainColors[i * 3 + 1] = curTerrainColors[i * 3 + 1] = tmpCol.g;
    baseTerrainColors[i * 3 + 2] = curTerrainColors[i * 3 + 2] = tmpCol.b;
  }
  const terrainColorAttr = new THREE.BufferAttribute(curTerrainColors, 3);
  terrainGeo.setAttribute('color', terrainColorAttr);
  terrainGeo.computeVertexNormals();

  const terrainMaps = getTerrainSurfaceMaps();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.terrainDetailTex,
    normalMap: terrainMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: terrainMaps.roughnessMap,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.02
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  mapGroup.add(terrainMesh);

  function applyTerrainSurfaceImpact(wx, wz, radius, element) {
    const rule = TERRAIN_SURFACE_RULES[element];
    if (!rule) return;

    const effRadius = Math.max(radius, 8.0);
    const gridW = TERRAIN_SEGS + 1;
    const cellSize = TERRAIN_SIZE / TERRAIN_SEGS;
    const half = TERRAIN_SIZE * 0.5;
    const cxIdx = Math.round((wx + half) / cellSize);
    const czIdx = Math.round((wz + half) / cellSize);
    const span = Math.ceil(effRadius / cellSize) + 1;
    const rSq = effRadius * effRadius;

    for (let gz = czIdx - span; gz <= czIdx + span; gz++) {
      if (gz < 0 || gz >= gridW) continue;
      for (let gx = cxIdx - span; gx <= cxIdx + span; gx++) {
        if (gx < 0 || gx >= gridW) continue;
        const idx = gz * gridW + gx;
        if (tPos.getY(idx) <= 0.25) continue;

        const vx = tPos.getX(idx);
        const vz = tPos.getZ(idx);
        const dSq = (vx - wx) * (vx - wx) + (vz - wz) * (vz - wz);
        if (dSq > rSq) continue;

        const falloff = 1.0 - Math.sqrt(dSq) / effRadius;
        const strength = Math.min(1.0, falloff * 1.45);

        if (rule.meltSnow > 0) {
          if (envState.snowAccum > 0.05) {
            terrainSnowMelt[idx] = Math.max(terrainSnowMelt[idx], Math.min(1.0, strength * rule.meltSnow));
          }
          // Sıcak/enerji yetenekleri mevcut buz/kırağı tabakasını da eritir
          if (terrainFrostCover[idx] > 0) {
            terrainFrostCover[idx] = Math.max(0, terrainFrostCover[idx] - strength * 1.2);
          }
        } else if (rule.meltSnow < 0) {
          // Buz yetenekleri erimiş karı anında geri dondurur
          terrainSnowMelt[idx] = Math.max(0, terrainSnowMelt[idx] - strength * 1.5);
        }

        if (rule.addFrost > 0) {
          terrainFrostCover[idx] = Math.max(terrainFrostCover[idx], Math.min(1.0, strength * rule.addFrost));
          terrainToxicCover[idx] = Math.max(0, terrainToxicCover[idx] - strength * 0.7);
        }

        if (rule.addToxic > 0) {
          terrainToxicCover[idx] = Math.max(terrainToxicCover[idx], Math.min(1.0, strength * rule.addToxic));
        }

        hasActiveSurfaceMods = true;
        terrainColorDirty = true;
      }
    }
  }

  function refreshTerrainSurfaceColors() {
    const s = envState.snowAccum;
    for (let i = 0; i < tPos.count; i++) {
      const y = tPos.getY(i);
      let r = baseTerrainColors[i * 3];
      let g = baseTerrainColors[i * 3 + 1];
      let b = baseTerrainColors[i * 3 + 2];

      if (y > 0.35) {
        const shoreFade = smoothstep(0.35, 2.2, y);

        // 1) Karlı hava beyazlaması (bölgesel erime düşülerek)
        if (s > 0.002) {
          const localSnow = s * shoreFade * (1.0 - terrainSnowMelt[i]);
          r += (colSnow.r - r) * localSnow;
          g += (colSnow.g - g) * localSnow;
          b += (colSnow.b - b) * localSnow;
        }

        // 2) Buz yeteneğiyle anlık kırağı/kar katmanı (güneşli/yağmurlu havada da çalışır)
        const frost = terrainFrostCover[i] * shoreFade;
        if (frost > 0.005) {
          r += (colFrost.r - r) * frost;
          g += (colFrost.g - g) * frost;
          b += (colFrost.b - b) * frost;
        }

        // 3) Zehir yeteneği koyu yeşil leke katmanı
        const toxic = terrainToxicCover[i] * shoreFade;
        if (toxic > 0.005) {
          r += (colToxic.r - r) * toxic * 0.78;
          g += (colToxic.g - g) * toxic * 0.78;
          b += (colToxic.b - b) * toxic * 0.78;
        }
      }

      curTerrainColors[i * 3] = r;
      curTerrainColors[i * 3 + 1] = g;
      curTerrainColors[i * 3 + 2] = b;
    }
    terrainColorAttr.needsUpdate = true;
    terrainColorDirty = false;
  }

  // --- 3. İSKELELER VE 100M SAHİL YÜRÜYÜŞ YOLLARI ---
  const stoneMaps = getStoneWallSurfaceMaps();
  const woodMaps = getWoodPlankSurfaceMaps();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneTex,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: stoneMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.04
  });
  const woodDeckMat = new THREE.MeshStandardMaterial({
    map: textures.woodTex,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: woodMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.04
  });
  const pierPillarMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.65, metalness: 0.3 });
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const surfaceColliders = [];

  function addBoxCollider(cx, cz, lenX, lenZ, topY) {
    surfaceColliders.push({
      shape: 'box',
      minX: cx - lenX * 0.5,
      maxX: cx + lenX * 0.5,
      minZ: cz - lenZ * 0.5,
      maxZ: cz + lenZ * 0.5,
      topY
    });
  }

  function addCircleCollider(cx, cz, radius, topY) {
    surfaceColliders.push({
      shape: 'circle',
      cx,
      cz,
      rSq: radius * radius,
      r: radius,
      topY
    });
  }

  function addLampPost(x, y, z) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 3.8, 6), lampPostMat);
    post.position.set(x, y + 1.9, z);
    mapGroup.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), lampBulbMat);
    bulb.position.set(x, y + 3.95, z);
    mapGroup.add(bulb);
  }

  function buildCoastalWalkwayFromPier(startZ, side, walkDir) {
    const totalLen = 100;
    const segCount = 10;
    const stepZ = (totalLen / segCount) * walkDir;
    const walkW = 6.2;

    for (let s = 0; s < segCount; s++) {
      const z0 = startZ + s * stepZ;
      const z1 = startZ + (s + 1) * stepZ;
      const midZ = (z0 + z1) * 0.5;
      const x0 = getBosphorusCenterX(z0) + side * (getBosphorusHalfWidth(z0) + 12.0);
      const x1 = getBosphorusCenterX(z1) + side * (getBosphorusHalfWidth(z1) + 12.0);
      const midX = (x0 + x1) * 0.5;

      const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.8;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const groundY = Math.max(1.75, getBosphorusTerrainHeight(midX, midZ));
      const topY = groundY + 0.55;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(walkW, 1.4, segLen), stoneMat);
      slab.position.set(midX, topY - 0.7, midZ);
      slab.rotation.y = yaw;
      mapGroup.add(slab);

      const halfBoundX = Math.abs(Math.sin(yaw)) * segLen * 0.5 + Math.abs(Math.cos(yaw)) * walkW * 0.5;
      const halfBoundZ = Math.abs(Math.cos(yaw)) * segLen * 0.5 + Math.abs(Math.sin(yaw)) * walkW * 0.5;
      addBoxCollider(midX, midZ, halfBoundX * 2, halfBoundZ * 2, topY);

      if (s % 3 === 1) {
        addLampPost(midX - side * (walkW * 0.36), topY, midZ);
      }
    }
  }

  const pierConfigs = [
    { z: -560, side: -1, form: 'long-narrow', walkDir: 1 },
    { z: -410, side: 1, form: 'semicircle', walkDir: -1 },
    { z: -260, side: -1, form: 'l-pier', walkDir: 1 },
    { z: 95, side: 1, form: 't-pier', walkDir: 1 },
    { z: 270, side: -1, form: 'semicircle', walkDir: -1 },
    { z: 445, side: 1, form: 'long-narrow', walkDir: 1 },
    { z: 625, side: -1, form: 't-pier', walkDir: -1 },
    { z: 805, side: 1, form: 'l-pier', walkDir: -1 }
  ];

  pierConfigs.forEach((cfg) => {
    const pz = cfg.z;
    const side = cfg.side;
    const seaDir = -side;
    const cx = getBosphorusCenterX(pz);
    const hw = getBosphorusHalfWidth(pz);
    const shoreX = cx + side * (hw + 12.0);
    const topY = 2.45;

    if (cfg.form === 'long-narrow') {
      const len = 44;
      const wid = 5.6;
      const midX = shoreX + seaDir * (len * 0.5);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.7, wid), woodDeckMat);
      deck.position.set(midX, topY - 0.35, pz);
      mapGroup.add(deck);
      addBoxCollider(midX, pz, len, wid, topY);

      for (let d = 6; d <= len - 2; d += 9) {
        const px = shoreX + seaDir * d;
        [-2.2, 2.2].forEach((oz) => {
          const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 5.5, 6), pierPillarMat);
          pil.position.set(px, 0.2, pz + oz);
          mapGroup.add(pil);
        });
      }
      addLampPost(shoreX + seaDir * (len - 2.5), topY, pz);
    } else if (cfg.form === 'semicircle') {
      const neckLen = 12;
      const neckW = 14;
      const neckX = shoreX + seaDir * (neckLen * 0.5);
      const neckDeck = new THREE.Mesh(new THREE.BoxGeometry(neckLen, 0.85, neckW), stoneMat);
      neckDeck.position.set(neckX, topY - 0.42, pz);
      mapGroup.add(neckDeck);
      addBoxCollider(neckX, pz, neckLen, neckW, topY);

      const radius = 12.5;
      const semiX = shoreX + seaDir * neckLen;
      const thetaStart = seaDir > 0 ? 0 : Math.PI;
      const semiGeo = new THREE.CylinderGeometry(radius, radius * 1.04, 3.6, 24, 1, false, thetaStart, Math.PI);
      const semiMesh = new THREE.Mesh(semiGeo, stoneMat);
      semiMesh.position.set(semiX, topY - 1.8, pz);
      mapGroup.add(semiMesh);
      addCircleCollider(semiX, pz, radius, topY);

      [-7, 7].forEach((oz) => addLampPost(semiX + seaDir * 6.5, topY, pz + oz));
    } else if (cfg.form === 'l-pier') {
      const mainLen = 30;
      const mainW = 7.4;
      const mainX = shoreX + seaDir * (mainLen * 0.5);
      const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(mainLen, 0.72, mainW), woodDeckMat);
      mainDeck.position.set(mainX, topY - 0.36, pz);
      mapGroup.add(mainDeck);
      addBoxCollider(mainX, pz, mainLen, mainW, topY);

      const wingLenX = 8.4;
      const wingLenZ = 24;
      const wingX = shoreX + seaDir * (mainLen - wingLenX * 0.5);
      const wingZ = pz + cfg.walkDir * (wingLenZ * 0.5 - mainW * 0.5);
      const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(wingLenX, 0.76, wingLenZ), woodDeckMat);
      wingDeck.position.set(wingX, topY - 0.36, wingZ);
      mapGroup.add(wingDeck);
      addBoxCollider(wingX, wingZ, wingLenX, wingLenZ, topY);

      for (let d = 8; d <= mainLen; d += 10) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.5, 6), pierPillarMat);
        pil.position.set(shoreX + seaDir * d, 0.2, pz);
        mapGroup.add(pil);
      }
      addLampPost(wingX, topY, wingZ + cfg.walkDir * (wingLenZ * 0.42));
    } else {
      const stemLen = 32;
      const stemW = 7.5;
      const stemX = shoreX + seaDir * (stemLen * 0.5);
      const stemDeck = new THREE.Mesh(new THREE.BoxGeometry(stemLen, 0.72, stemW), woodDeckMat);
      stemDeck.position.set(stemX, topY - 0.36, pz);
      mapGroup.add(stemDeck);
      addBoxCollider(stemX, pz, stemLen, stemW, topY);

      const headLenX = 8.5;
      const headLenZ = 28;
      const headX = shoreX + seaDir * (stemLen + headLenX * 0.35);
      const headDeck = new THREE.Mesh(new THREE.BoxGeometry(headLenX, 0.78, headLenZ), woodDeckMat);
      headDeck.position.set(headX, topY - 0.34, pz);
      mapGroup.add(headDeck);
      addBoxCollider(headX, pz, headLenX, headLenZ, topY);

      [-11, 0, 11].forEach((oz) => {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 5.8, 6), pierPillarMat);
        pil.position.set(headX, 0.2, pz + oz);
        mapGroup.add(pil);
      });
      addLampPost(headX, topY, pz - 11.5);
      addLampPost(headX, topY, pz + 11.5);
    }

    buildCoastalWalkwayFromPier(pz, side, cfg.walkDir);
  });

  // --- 4. BOĞAZ KÖPRÜLERİ (y = 38.0m) VE TRAFİK ---
  const bridgeSpecs = [
    { z: -90, color: 0xd9463e, name: '15 Temmuz Şehitler Köprüsü' },
    { z: -760, color: 0x3b6ea5, name: 'Fatih Sultan Mehmet Köprüsü' }
  ];
  const bridges = [];
  const bridgeCars = [];
  const landmarkUpdaters = [];
  const asphaltMaps = getAsphaltSurfaceMaps();
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadTex,
    normalMap: asphaltMaps.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: asphaltMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.08
  });
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.45 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.75 });
  const carHeadlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const carTaillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const carBodyColors = [0xf8fafc, 0x1e293b, 0xdc2626, 0x2563eb, 0xf59e0b, 0x64748b];

  bridgeSpecs.forEach((bSpec, bIdx) => {
    const bz = bSpec.z;
    const cx = getBosphorusCenterX(bz);
    const hw = getBosphorusHalfWidth(bz);
    const deckY = 38.0;
    const mainSpanLen = 960;
    const mainHalf = mainSpanLen * 0.5;
    const deckW = 24;

    const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(mainSpanLen, 2.4, deckW), roadMat);
    roadDeck.position.set(cx, deckY - 1.2, bz);
    mapGroup.add(roadDeck);

    [-deckW * 0.5 + 0.4, deckW * 0.5 - 0.4].forEach((rzOff) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(mainSpanLen, 1.3, 0.6), barrierMat);
      rail.position.set(cx, deckY + 0.65, bz + rzOff);
      mapGroup.add(rail);
    });

    const rampLen = 480;
    const rampInfo = {};
    [-1, 1].forEach((side) => {
      const startX = cx + side * mainHalf;
      const endX = cx + side * (mainHalf + rampLen);
      const endY = Math.max(12.0, getBosphorusTerrainHeight(endX, bz));
      rampInfo[side] = { startX, endX, endY };

      const dx = endX - startX;
      const dy = endY - deckY;
      const slopeLen = Math.hypot(dx, dy);
      const slopeAngle = Math.atan2(dy, dx);

      const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 2.2, deckW), roadMat);
      rampMesh.position.set((startX + endX) * 0.5, (deckY + endY) * 0.5 - 1.1, bz);
      rampMesh.rotation.z = slopeAngle;
      mapGroup.add(rampMesh);

      for (let p = 1; p <= 4; p++) {
        const pt = p / 5;
        const px = startX + dx * pt;
        const py = deckY + dy * pt;
        const groundY = getBosphorusTerrainHeight(px, bz);
        const colH = Math.max(4, py - groundY);
        const pierCol = new THREE.Mesh(new THREE.BoxGeometry(3.2, colH, 14), stoneMat);
        pierCol.position.set(px, groundY + colH * 0.5, bz);
        mapGroup.add(pierCol);
      }
    });

    const towerMat = new THREE.MeshStandardMaterial({ color: bSpec.color, roughness: 0.38, metalness: 0.52 });
    const towerOffsets = [-(hw + 12), hw + 12];
    const towerHitboxes = [];

    towerOffsets.forEach((tOff) => {
      const tx = cx + tOff;
      [-8.5, 8.5].forEach((tzOff) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 114, 4.2), towerMat);
        leg.position.set(tx, 55, bz + tzOff);
        mapGroup.add(leg);
        towerHitboxes.push({
          minX: tx - 2.3,
          maxX: tx + 2.3,
          minZ: bz + tzOff - 2.3,
          maxZ: bz + tzOff + 2.3,
          topY: 112
        });
      });
      [58, 86, 108].forEach((beamY) => {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 20), towerMat);
        cross.position.set(tx, beamY, bz);
        mapGroup.add(cross);
      });
    });

    const cablePts = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44;
      const x = cx - (hw + 210) + t * (hw + 210) * 2;
      const norm = Math.abs(x - cx) / (hw + 12);
      const y =
        norm <= 1.0
          ? deckY + 4 + (104 - (deckY + 4)) * Math.pow(norm, 2.05)
          : Math.max(deckY + 2, 104 - (norm - 1.0) * 92);
      cablePts.push(new THREE.Vector3(x, y, bz));
    }
    const curve = new THREE.CatmullRomCurve3(cablePts);
    [-9.5, 9.5].forEach((czOff) => {
      const cMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.44, 6, false), cableMat);
      cMesh.position.z = czOff;
      mapGroup.add(cMesh);
    });

    // Aşama 5: Köprü mimari yükseltmesi (su seviyesi pabuçlar, X-çelik çaprazlar, dikey askı halatları, Boğaz LED ışıkları)
    const bridgeFx = enhanceBosphorusBridgeDetails({
      mapGroup,
      bSpec,
      bIdx,
      cx,
      hw,
      bz,
      deckY,
      towerOffsets,
      curve,
      towerMat,
      cableMat,
      stoneMat
    });
    landmarkUpdaters.push(bridgeFx.update);

    for (let c = 0; c < 16; c++) {
      const dir = c % 2 === 0 ? 1 : -1;
      const laneZ = bz + (dir === 1 ? 5.2 : -5.2) + ((c % 4 < 2 ? -1 : 1) * 2.1);
      const carGroup = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: carBodyColors[(c + bIdx) % carBodyColors.length],
        roughness: 0.35,
        metalness: 0.45
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.45, 2.1), bodyMat);
      body.position.y = 0.75;
      carGroup.add(body);

      const frontX = dir * 2.22;
      const backX = -dir * 2.22;
      [-0.68, 0.68].forEach((lz) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.42), carHeadlightMat);
        hl.position.set(frontX, 0.65, lz);
        carGroup.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.42), carTaillightMat);
        tl.position.set(backX, 0.65, lz);
        carGroup.add(tl);
      });

      mapGroup.add(carGroup);
      bridgeCars.push({
        mesh: carGroup,
        cx,
        mainHalf,
        rampLen,
        rampInfo,
        deckY,
        laneZ,
        dir,
        xOff: -650 + c * 85,
        speed: 24 + (c % 4) * 5.5
      });
    }

    bridges.push({
      z: bz,
      cx,
      mainHalf,
      rampLen,
      rampInfo,
      minX: cx - (mainHalf + rampLen),
      maxX: cx + (mainHalf + rampLen),
      minZ: bz - deckW * 0.5,
      maxZ: bz + deckW * 0.5,
      topY: deckY,
      towers: towerHitboxes
    });
  });

  function getBridgeDeckHeightAt(bridge, x) {
    const absDx = Math.abs(x - bridge.cx);
    if (absDx <= bridge.mainHalf) return bridge.topY;
    const side = Math.sign(x - bridge.cx);
    const rInfo = bridge.rampInfo[side];
    const tRamp = THREE.MathUtils.clamp((absDx - bridge.mainHalf) / bridge.rampLen, 0, 1);
    return bridge.topY + (rInfo.endY - bridge.topY) * tRamp;
  }

  // --- 5. KIZ KULESİ (Aşama 5: Seviye 3 Mimari Simge Yapı — Mevcut çarpışma alanı korunur) ---
  const maidenZ = 520;
  const maidenX = getBosphorusCenterX(maidenZ) + 88;
  const kizKulesi = buildKizKulesiLandmark(stoneMat);
  kizKulesi.group.position.set(maidenX, 0, maidenZ);
  mapGroup.add(kizKulesi.group);
  addCircleCollider(maidenX, maidenZ, 16, 3.2);
  addCircleCollider(maidenX, maidenZ - 0.4, 5.4, 28.0);
  landmarkUpdaters.push(kizKulesi.update);

  // --- 6. ÇAKIŞMASIZ ŞEHİR BİNALARI VE ÇATIYA UYUMLU KAR ---
  const buildingData = [];
  const flatBuildings = [];
  const pitchedBuildings = [];
  const rng = (seed) => {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  let seed = 1;
  for (let i = 0; i < 680; i++) {
    const z = (rng(seed++) - 0.5) * 2300;
    const cx = getBosphorusCenterX(z);
    const hw = getBosphorusHalfWidth(z);
    const side = rng(seed++) > 0.5 ? 1 : -1;
    const offset = hw + 28 + rng(seed++) * 520;
    const x = cx + side * offset;

    if (Math.abs(z - -90) < 32 || Math.abs(z - -760) < 32) continue;

    const w = 9 + rng(seed++) * 13;
    const d = 9 + rng(seed++) * 13;
    const h = 8 + rng(seed++) * 25;
    const isPitched = rng(seed++) > 0.52;

    let overlaps = false;
    const minSep = Math.max(w, d) * 0.72;
    for (let j = 0; j < buildingData.length; j++) {
      const other = buildingData[j];
      const dx = x - other.x;
      const dz = z - other.z;
      const need = minSep + Math.max(other.w, other.d) * 0.72;
      if (dx * dx + dz * dz < need * need) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const gy = getBosphorusTerrainHeight(x, z);
    const bObj = { x, y: gy, z, w, d, h, isPitched };
    buildingData.push(bObj);
    if (isPitched) pitchedBuildings.push(bObj);
    else flatBuildings.push(bObj);
  }

  const cityMaps = getCityBuildingSurfaceMaps();
  const roofMaps = getRoofTileSurfaceMaps();
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshStandardMaterial({
    map: textures.bldgTex,
    normalMap: cityMaps.normalMap,
    normalScale: new THREE.Vector2(0.86, 0.86),
    roughnessMap: cityMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.28,
    emissive: new THREE.Color(0xffb74d),
    emissiveMap: textures.bldgEmissiveTex,
    emissiveIntensity: curTime.cityEmissive
  });
  const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, buildingData.length);

  const flatSnowInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.01, 1, 1.01),
    new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.55 }),
    Math.max(1, flatBuildings.length)
  );
  const pitchedRoofInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.74, 1, 4),
    new THREE.MeshStandardMaterial({
      color: 0x943d2d,
      normalMap: roofMaps.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: roofMaps.roughnessMap,
      roughness: 0.96,
      metalness: 0.05
    }),
    Math.max(1, pitchedBuildings.length)
  );
  const pitchedSnowInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.755, 1, 4),
    new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.5 }),
    Math.max(1, pitchedBuildings.length)
  );

  const dummy = new THREE.Object3D();
  buildingData.forEach((b, idx) => {
    dummy.position.set(b.x, b.y + b.h * 0.5 - 1.2, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h + 2.4, b.d);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(idx, dummy.matrix);
  });

  flatBuildings.forEach((_, idx) => {
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    flatSnowInst.setMatrixAt(idx, dummy.matrix);
  });

  pitchedBuildings.forEach((b, idx) => {
    const roofH = Math.min(b.w, b.d) * 0.45;
    dummy.position.set(b.x, b.y + b.h + roofH * 0.5, b.z);
    dummy.rotation.set(0, Math.PI * 0.25, 0);
    dummy.scale.set(b.w, roofH, b.d);
    dummy.updateMatrix();
    pitchedRoofInst.setMatrixAt(idx, dummy.matrix);

    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    pitchedSnowInst.setMatrixAt(idx, dummy.matrix);
  });

  mapGroup.add(bldgInst, pitchedRoofInst, flatSnowInst, pitchedSnowInst);

  // --- 7. BOĞAZ VAPURLARI ---
  const ferries = [];
  const ferryHullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const ferryTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
  for (let i = 0; i < 6; i++) {
    const fGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.4, 24), ferryTrimMat);
    hull.position.y = 1.0;
    fGroup.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 16), ferryHullMat);
    cabin.position.set(0, 3.4, -1);
    fGroup.add(cabin);
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.75, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97706 })
    );
    funnel.position.set(0, 5.5, -2);
    fGroup.add(funnel);
    mapGroup.add(fGroup);
    ferries.push({
      mesh: fGroup,
      z: -900 + i * 360,
      laneOffset: (i % 2 === 0 ? -1 : 1) * 48,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 9 + (i % 3) * 2.5
    });
  }

  // --- 8. ÇARPIŞMA VE KONMA YÜZEYİ SORGULARI ---
  function getLandingSupportHeight(x, y, z) {
    let bestH = getBosphorusTerrainHeight(x, z);

    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        const deckH = getBridgeDeckHeightAt(b, x);
        if (y >= deckH - 4.0) {
          bestH = Math.max(bestH, deckH);
        }
      }
    }

    for (let i = 0; i < surfaceColliders.length; i++) {
      const col = surfaceColliders[i];
      if (y < col.topY - 3.0) continue;
      if (col.shape === 'box') {
        if (x >= col.minX && x <= col.maxX && z >= col.minZ && z <= col.maxZ) {
          bestH = Math.max(bestH, col.topY);
        }
      } else if (col.shape === 'circle') {
        const dx = x - col.cx;
        const dz = z - col.cz;
        if (dx * dx + dz * dz <= col.rSq) {
          bestH = Math.max(bestH, col.topY);
        }
      }
    }

    return bestH;
  }

  function checkAttackSurfaceHit(x, y, z, radius = 0.8) {
    if (y <= radius) return { hit: true, type: 'water', y: 0.0 };

    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        const deckH = getBridgeDeckHeightAt(b, x);
        if (y <= deckH + radius && y >= deckH - 3.2) {
          return { hit: true, type: 'bridge', y: deckH };
        }
      }
      for (let t = 0; t < b.towers.length; t++) {
        const tw = b.towers[t];
        if (
          x >= tw.minX - radius &&
          x <= tw.maxX + radius &&
          z >= tw.minZ - radius &&
          z <= tw.maxZ + radius &&
          y <= tw.topY
        ) {
          return { hit: true, type: 'bridge', y: Math.min(y, tw.topY) };
        }
      }
    }

    for (let i = 0; i < surfaceColliders.length; i++) {
      const col = surfaceColliders[i];
      if (y > col.topY + radius) continue;
      if (col.shape === 'box') {
        if (
          x >= col.minX - radius &&
          x <= col.maxX + radius &&
          z >= col.minZ - radius &&
          z <= col.maxZ + radius
        ) {
          return { hit: true, type: 'stone', y: col.topY };
        }
      } else if (col.shape === 'circle') {
        const dx = x - col.cx;
        const dz = z - col.cz;
        const r = col.r + radius;
        if (dx * dx + dz * dz <= r * r) {
          return { hit: true, type: 'stone', y: col.topY };
        }
      }
    }

    const gy = getBosphorusTerrainHeight(x, z);
    if (gy > 0 && y <= gy + radius) {
      return { hit: true, type: 'terrain', y: gy };
    }

    return { hit: false, type: 'none', y: 0 };
  }

  // --- 9. OLAY ABONELİKLERİ (Ortam Değişimi ve Yetenek Çarpmaları) ---
  const unsubEnv = onEvent(WORLD_EVENTS.ENVIRONMENT_CHANGED, ({ timeMode, weatherMode, fogDensity }) => {
    waterUniforms.uSunDir.value.copy(envState.sunDir);
    waterUniforms.uSunColor.value.setHex(timeMode.sunSpecColor);
    waterUniforms.uSkyTopColor.value.setHex(timeMode.skyTop);
    waterUniforms.uSkyHorizonColor.value.setHex(timeMode.skyHorizon);
    waterUniforms.uShallowColor.value.setHex(timeMode.waterShallow);
    waterUniforms.uDeepColor.value.setHex(timeMode.waterDeep);
    waterUniforms.uFogColor.value.setHex(timeMode.fogColor);
    waterUniforms.uFogDensity.value = fogDensity;
    waterUniforms.uWaveAmp.value = weatherMode.waveMul;
    waterUniforms.uNightFactor.value = timeMode.isNight ? 1.0 : 0.0;
    bldgMat.emissiveIntensity = timeMode.cityEmissive;
  });

  const unsubImpact = onWorldImpact((impact) => {
    if (!impact || !impact.pos) return;
    if (impact.hitType === 'water') return;

    const onFlat = impact.onFlatSurface || impact.hitType === 'bridge' || impact.hitType === 'stone';
    if (!onFlat) {
      const r = impact.kind === 'nova' ? impact.radius : (impact.radius || 4.0) * 1.85;
      applyTerrainSurfaceImpact(impact.pos.x, impact.pos.z, r, impact.element);
    }

    // İleride yıkılabilir binalar eklendiğinde tek satırla buraya bağlanacak:
    // buildingDestructionSystem.handleImpact(impact);
  });

  let lastAppliedSnow = -1;

  function update(dt, elapsed) {
    waterUniforms.uTime.value = elapsed;
    for (let i = 0; i < landmarkUpdaters.length; i++) {
      landmarkUpdaters[i](elapsed, envState.isNight);
    }

    // Köprü trafiği
    for (let i = 0; i < bridgeCars.length; i++) {
      const car = bridgeCars[i];
      const maxSpan = car.mainHalf + car.rampLen;
      car.xOff += car.dir * car.speed * dt;
      if (car.xOff > maxSpan) car.xOff = -maxSpan;
      if (car.xOff < -maxSpan) car.xOff = maxSpan;

      const wx = car.cx + car.xOff;
      let wy = car.deckY;
      let slopeZ = 0;
      if (Math.abs(car.xOff) > car.mainHalf) {
        const side = Math.sign(car.xOff);
        const rInfo = car.rampInfo[side];
        const tRamp = (Math.abs(car.xOff) - car.mainHalf) / car.rampLen;
        wy = car.deckY + (rInfo.endY - car.deckY) * tRamp;
        slopeZ = Math.atan2(rInfo.endY - car.deckY, side * car.rampLen);
      }
      car.mesh.position.set(wx, wy, car.laneZ);
      car.mesh.rotation.z = slopeZ;
    }

    // Boğaz vapurları
    for (let i = 0; i < ferries.length; i++) {
      const f = ferries[i];
      f.z += f.dir * f.speed * dt;
      if (f.z > 1300) f.z = -1300;
      if (f.z < -1300) f.z = 1300;
      const fx = getBosphorusCenterX(f.z) + f.laneOffset;
      const nextX = getBosphorusCenterX(f.z + f.dir * 5) + f.laneOffset;
      f.mesh.position.set(fx, 0, f.z);
      f.mesh.rotation.y = Math.atan2(nextX - fx, f.dir * 5);
    }

    // Arazi yüzey modifikasyonlarının (kar erimesi, kırağı birikimi, zehir lekesi) zamanla toparlanması
    const wMode = WEATHER_MODES[envState.weatherIdx];
    if (hasActiveSurfaceMods) {
      let anyLeft = false;
      const meltRecoverRate = wMode.snow > 0 ? dt * 0.025 : 0;
      const frostDecayRate = wMode.snow > 0 ? dt * 0.015 : dt * 0.075; // Güneşlide ~13 sn içinde erir
      const toxicDecayRate = dt * 0.055; // ~18 sn içinde solar

      for (let i = 0; i < tPos.count; i++) {
        if (terrainSnowMelt[i] > 0) {
          if (envState.snowAccum <= 0.002) {
            terrainSnowMelt[i] = 0;
          } else if (meltRecoverRate > 0) {
            terrainSnowMelt[i] = Math.max(0, terrainSnowMelt[i] - meltRecoverRate);
          }
          if (terrainSnowMelt[i] > 0) anyLeft = true;
        }
        if (terrainFrostCover[i] > 0) {
          terrainFrostCover[i] = Math.max(0, terrainFrostCover[i] - frostDecayRate);
          if (terrainFrostCover[i] > 0) anyLeft = true;
        }
        if (terrainToxicCover[i] > 0) {
          terrainToxicCover[i] = Math.max(0, terrainToxicCover[i] - toxicDecayRate);
          if (terrainToxicCover[i] > 0) anyLeft = true;
        }
      }
      hasActiveSurfaceMods = anyLeft;
      terrainColorDirty = true;
    }

    // Çatı karları ve genel arazi kar seviyesi güncellemesi
    const s = envState.snowAccum;
    if (Math.abs(s - lastAppliedSnow) > 0.0005) {
      lastAppliedSnow = s;
      terrainColorDirty = true;

      for (let i = 0; i < flatBuildings.length; i++) {
        const b = flatBuildings[i];
        if (s <= 0.005) {
          dummy.scale.set(0, 0, 0);
        } else {
          const snowThick = 0.65 * s;
          dummy.position.set(b.x, b.y + b.h + snowThick * 0.5, b.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(b.w, snowThick, b.d);
        }
        dummy.updateMatrix();
        flatSnowInst.setMatrixAt(i, dummy.matrix);
      }
      flatSnowInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < pitchedBuildings.length; i++) {
        const b = pitchedBuildings[i];
        if (s <= 0.005) {
          dummy.scale.set(0, 0, 0);
        } else {
          const roofH = Math.min(b.w, b.d) * 0.45;
          const capH = roofH * (0.22 + 0.78 * s);
          const capY = b.y + b.h + roofH - capH * 0.5 + 0.12 * s;
          const capScaleXZ = 0.25 + 0.76 * s;
          dummy.position.set(b.x, capY, b.z);
          dummy.rotation.set(0, Math.PI * 0.25, 0);
          dummy.scale.set(b.w * capScaleXZ, capH, b.d * capScaleXZ);
        }
        dummy.updateMatrix();
        pitchedSnowInst.setMatrixAt(i, dummy.matrix);
      }
      pitchedSnowInst.instanceMatrix.needsUpdate = true;
    }

    if (terrainColorDirty) {
      refreshTerrainSurfaceColors();
    }
  }

  function dispose() {
    unsubEnv();
    unsubImpact();
    scene.remove(mapGroup);
    mapGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    Object.values(textures).forEach((t) => t.dispose());
  }

  return {
    id: 'bosphorus',
    name: 'İstanbul Boğazı',
    root: mapGroup,
    spawnPoint: { x: 15, y: 76, z: 390, yaw: Math.PI },
    bounds: { minX: -1450, maxX: 1450, minZ: -1450, maxZ: 1450, maxY: 460 },
    getTerrainHeight: getBosphorusTerrainHeight,
    getLocationName: getBosphorusLocationName,
    getLandingSupportHeight,
    checkAttackSurfaceHit,
    update,
    dispose
  };
}