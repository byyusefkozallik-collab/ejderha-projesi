import * as THREE from 'three';
import { envState } from '../core/environment.js';
import { audio, playWingFlap } from '../core/audio.js';
import { getDragonMetalSurfaceMaps, getDragonHornSurfaceMaps } from '../core/proceduralTextures.js';
import { attachElementalMorphKits } from './elementalMorphs.js';

export const AIM_LIMITS = {
  maxYaw: THREE.MathUtils.degToRad(80),       // Sağ / Sol ±80°
  maxPitchUp: THREE.MathUtils.degToRad(52),   // Yukarı +52° (sırt dikenlerine girmeden doğal sınır)
  maxPitchDown: THREE.MathUtils.degToRad(-78) // Aşağı -78° (dalışsız yer tarama)
};

export const HOVER_FORWARD_SPEED = 28.0; // m/sn (~101 km/s)
export const MAX_EXTERNAL_SPEED = 30.0;  // Harita dışına savrulmayı engelleyen dış hız tavanı

const NECK_AIM_WEIGHTS = [0.22, 0.26, 0.24];
const HEAD_AIM_WEIGHT = 0.28;

const scaleTexCache = new Map();

/**
 * Her ejderha kendi renk paletini vererek yüksek çözünürlüklü 512px sivri uçlu üst üste binen
 * sürüngen pul dokusu (diffuse, bump, roughness, normal) üretir.
 */
export function createDragonScaleTextures(cacheKey, palette) {
  if (scaleTexCache.has(cacheKey)) {
    return scaleTexCache.get(cacheKey);
  }

  const size = 256;
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  dC.width = bC.width = rC.width = size;
  dC.height = bC.height = rC.height = size;
  const dCtx = dC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');

  dCtx.fillStyle = palette.bg || '#282828';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#0e0e0e';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = palette.roughBg || '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  const rows = 14;
  const cols = 12;
  const sy = size / rows;
  const sx = size / cols;

  // Sivri uçlu kalkan / baklava ejderha pulu path yardımcı çizicisi
  function traceDragonScalePath(ctx, cx, cy, hw, hh) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh * 0.92);
    ctx.quadraticCurveTo(cx + hw * 1.05, cy - hh * 0.35, cx + hw * 0.88, cy + hh * 0.25);
    ctx.quadraticCurveTo(cx + hw * 0.45, cy + hh * 0.88, cx, cy + hh * 1.08);
    ctx.quadraticCurveTo(cx - hw * 0.45, cy + hh * 0.88, cx - hw * 0.88, cy + hh * 0.25);
    ctx.quadraticCurveTo(cx - hw * 1.05, cy - hh * 0.35, cx, cy - hh * 0.92);
    ctx.closePath();
  }

  for (let r = -2; r <= rows + 1; r++) {
    for (let c = -1; c <= cols + 1; c++) {
      const cx = c * sx + (r % 2) * (sx * 0.5);
      const cy = r * sy;
      const hw = sx * 0.58;
      const hh = sy * 0.72;

      // 1) Alt gölge derzi (pul kenarı doğal ortam kapanması / AO)
      traceDragonScalePath(dCtx, cx, cy + 2.2, hw * 1.06, hh * 1.05);
      dCtx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      dCtx.fill();

      // 2) Pul ana renk gradyanı + keskin kenar vurgusu
      const g = dCtx.createRadialGradient(cx, cy - hh * 0.12, hw * 0.1, cx, cy + hh * 0.1, hw * 1.25);
      g.addColorStop(0, palette.scaleCenter);
      g.addColorStop(0.68, palette.scaleMid);
      g.addColorStop(0.92, palette.scaleEdge);
      g.addColorStop(1, palette.bg || '#1a1a1a');
      traceDragonScalePath(dCtx, cx, cy, hw, hh);
      dCtx.fillStyle = g;
      dCtx.fill();

      // Pul ortasında ince parlak omurga sırtı (keel ridge)
      dCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      dCtx.lineWidth = 1.6;
      dCtx.beginPath();
      dCtx.moveTo(cx, cy - hh * 0.55);
      dCtx.lineTo(cx, cy + hh * 0.85);
      dCtx.stroke();

      // 3) Yükseklik / Bump haritası (ortada keskin kabartmalı omurga, kenarda derin derz)
      const bg = bCtx.createRadialGradient(cx, cy - hh * 0.08, 2, cx, cy + hh * 0.05, hw * 1.15);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.55, '#bcbcbc');
      bg.addColorStop(0.88, '#4a4a4a');
      bg.addColorStop(1, '#0a0a0a');
      traceDragonScalePath(bCtx, cx, cy, hw, hh);
      bCtx.fillStyle = bg;
      bCtx.fill();

      // Omurga sırtı keskin kabartması
      bCtx.strokeStyle = '#ffffff';
      bCtx.lineWidth = 2.4;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - hh * 0.5);
      bCtx.lineTo(cx, cy + hh * 0.78);
      bCtx.stroke();

      // 4) Roughness haritası: pulun ortası/sırtı parlak (düşük roughness), derz kenarları mat
      const rg = rCtx.createRadialGradient(cx, cy, 2, cx, cy, hw * 1.1);
      rg.addColorStop(0, palette.roughScale || '#3e3e3e');
      rg.addColorStop(0.75, palette.roughScale || '#5a5a5a');
      rg.addColorStop(1, palette.roughBg || '#b0b0b0');
      traceDragonScalePath(rCtx, cx, cy, hw * 0.94, hh * 0.94);
      rCtx.fillStyle = rg;
      rCtx.fill();
    }
  }

  const diffuse = new THREE.CanvasTexture(dC);
  const bump = new THREE.CanvasTexture(bC);
  const roughness = new THREE.CanvasTexture(rC);

  // Pul kabartmasından yüksek keskinlikli tangent-space Normal Haritası üret (güneş + PMREM yansıması için)
  const bImg = bCtx.getImageData(0, 0, size, size).data;
  const nData = new Uint8Array(size * size * 4);
  const bAt = (x, y) => bImg[((((y + size) % size) * size + ((x + size) % size)) * 4)] / 255.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (bAt(x - 1, y) - bAt(x + 1, y)) * 3.8;
      const ny = (bAt(x, y - 1) - bAt(x, y + 1)) * 3.8;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const o = (y * size + x) * 4;
      nData[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nData[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nData[o + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nData[o + 3] = 255;
    }
  }
  const normal = new THREE.DataTexture(nData, size, size, THREE.RGBAFormat);
  normal.colorSpace = THREE.NoColorSpace;
  normal.generateMipmaps = true;
  normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.magFilter = THREE.LinearFilter;
  normal.needsUpdate = true;

  diffuse.colorSpace = THREE.SRGBColorSpace;
  [diffuse, bump, roughness, normal].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
  });

  const result = { diffuse, bump, roughness, normal };
  scaleTexCache.set(cacheKey, result);
  return result;
}

function createWingMembraneMaterial(sunDirVec, themeObj) {
  const uniforms = {
    uTime: { value: 0.0 },
    uSunDir: { value: sunDirVec.clone() },
    uBaseColor: { value: new THREE.Color(themeObj.wingBase) },
    uSubsurfaceColor: { value: new THREE.Color(themeObj.wingSubsurface) },
    uGlowBoost: { value: themeObj.wingGlowBoost || 0.0 },
    uVeinIntensity: { value: themeObj.wingVeinIntensity || 0.0 },
    uOpacity: { value: themeObj.wingOpacity !== undefined ? themeObj.wingOpacity : 0.88 },
    uLightLevel: { value: 1.0 }
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uBaseColor;
      uniform vec3 uSubsurfaceColor;
      uniform float uGlowBoost;
      uniform float uVeinIntensity;
      uniform float uOpacity;
      uniform float uLightLevel;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      float wHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Organik gergin deri mikro-dokusu + kanat parmak kıvrımları
        vec2 membraneUV = vec2(abs(vLocalPos.x), -vLocalPos.z);
        float leatherGrain = wNoise(membraneUV * 5.8) * 0.6 + wNoise(membraneUV * 14.5) * 0.4;
        float ribFolds = 0.5 + 0.5 * sin(membraneUV.x * 2.45 + sin(membraneUV.y * 1.4) * 0.65);

        // Temel deri zar aydınlanması + gece/karanlıkta doğal kararma (uLightLevel)
        float diff = (abs(dot(N, L)) * 0.54 + 0.30) * uLightLevel;
        float spec = pow(max(dot(N, H), 0.0), 26.0) * (0.20 + 0.14 * leatherGrain) * uLightLevel;

        // Çift katmanlı Güneş Arka Işık Geçirgenliği (SSS — karanlıkta doğal sönümlenir)
        vec3 sssHalf = normalize(-L + N * 0.35);
        float sssTrans = pow(clamp(dot(V, sssHalf), 0.0, 1.0), 2.4);
        float sssAmbient = 0.18 + 0.24 * abs(dot(N, -L));
        float thinMask = smoothstep(0.15, 1.45, membraneUV.y) * (0.58 + 0.42 * ribFolds);
        float sssGlow = (sssTrans * 1.25 + sssAmbient * 0.32) * thinMask * uLightLevel;

        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4) * (0.22 + 0.78 * uLightLevel);

        // Çift katmanlı dallanan element damarları (karanlıkta patlamayan ince zar detayı)
        float warp = wNoise(membraneUV * 1.8 - vec2(uTime * 0.35, 0.0)) * 1.35;
        float veinA = abs(sin(membraneUV.x * 2.4 + sin(membraneUV.y * 1.9 - uTime * 1.65) * 1.35 + warp));
        float veinB = abs(sin(membraneUV.y * 3.2 - membraneUV.x * 1.4 + warp * 1.4 - uTime * 1.2));
        float veins = (pow(1.0 - clamp(veinA, 0.0, 1.0), 8.5) + pow(1.0 - clamp(veinB, 0.0, 1.0), 11.0) * 0.55);
        float veinLevel = max(uVeinIntensity, 0.14) * (0.28 + 0.72 * uLightLevel);
        float veinGlow = veins * veinLevel * (0.75 + 0.25 * sin(uTime * 2.6 - membraneUV.x * 1.2));

        vec3 leatherBase = uBaseColor * (0.84 + 0.30 * leatherGrain) * (0.90 + 0.14 * ribFolds);
        vec3 col = leatherBase * diff
          + vec3(0.95, 0.92, 0.88) * spec * 0.32
          + uSubsurfaceColor * (sssGlow + rim * (0.42 + uGlowBoost * 0.65) + uGlowBoost * 0.24 * uLightLevel + veinGlow * 0.85);

        // Kanat arka zar kenarında hafif ince yarı saydamlık
        float edgeAlpha = mix(uOpacity, min(0.96, uOpacity + 0.08), 1.0 - thinMask * 0.45);
        gl_FragColor = vec4(col, edgeAlpha);
      }
    `
  });
  return { mat, uniforms };
}

function buildDragonRig(mats) {
  const model = new THREE.Group();

  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 12), mats.coreMat);
  chest.scale.set(0.86, 0.92, 1.72);
  chest.position.set(0, 0.12, 0.72);
  model.add(chest);

  const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 10), mats.chestPlateMat);
  chestPlate.scale.set(0.76, 0.55, 1.58);
  chestPlate.position.set(0, -0.34, 0.78);
  model.add(chestPlate);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 1), mats.chestCoreMat);
  chestCore.scale.set(0.95, 0.72, 1.35);
  chestCore.position.set(0, -0.18, 1.88);
  model.add(chestCore);

  const chestMagmaRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.08, 8, 18), mats.gapMat);
  chestMagmaRing1.position.set(0, 0.08, 1.45);
  model.add(chestMagmaRing1);
  const chestMagmaRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.07, 8, 18), mats.gapMat);
  chestMagmaRing2.position.set(0, 0.06, 0.65);
  model.add(chestMagmaRing2);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, 2.35, 12), mats.scaleMat);
  waist.rotation.x = Math.PI / 2;
  waist.position.set(0, 0.04, -1.18);
  model.add(waist);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.84, 12, 10), mats.scaleMat);
  pelvis.scale.set(0.86, 0.84, 1.25);
  pelvis.position.set(0, 0.02, -2.55);
  model.add(pelvis);

  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65 - i * 0.04, 5), mats.metalMat);
    sp.position.set(0, 0.96 - i * 0.04, 1.65 - i * 0.78);
    sp.rotation.x = -0.35;
    model.add(sp);
  }

  const neckSegments = [];
  let neckParent = model;
  const neckLengths = [1.25, 1.15, 0.95];
  const neckRadii = [0.62, 0.48, 0.38];
  for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    pivot.position.set(0, i === 0 ? 0.35 : 0.08, i === 0 ? 2.25 : neckLengths[i - 1]);
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(neckRadii[i] * 0.86, neckRadii[i], neckLengths[i], 10),
      mats.coreMat
    );
    seg.rotation.x = Math.PI / 2;
    seg.position.z = neckLengths[i] * 0.5;
    pivot.add(seg);

    const gapRing = new THREE.Mesh(new THREE.TorusGeometry(neckRadii[i] * 0.92, 0.065, 7, 14), mats.gapMat);
    gapRing.position.z = 0.08;
    pivot.add(gapRing);

    const nSpike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 5), mats.metalMat);
    nSpike.position.set(0, neckRadii[i] + 0.14, neckLengths[i] * 0.5);
    nSpike.rotation.x = -0.45;
    pivot.add(nSpike);

    neckParent.add(pivot);
    neckSegments.push(pivot);
    neckParent = pivot;
  }

  const headGroup = new THREE.Group();
  headGroup.rotation.order = 'YXZ';
  headGroup.position.set(0, 0.08, neckLengths[2]);
  neckParent.add(headGroup);

  // Aşama 4: Kutusal olmayan, keskin hatlı heykelsi ejderha kafası (kaş sırtları, sivrilen burun, çene dişleri)
  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), mats.coreMat);
  skull.scale.set(0.84, 0.64, 1.18);
  skull.position.set(0, 0.14, 0.48);
  headGroup.add(skull);

  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.38, 6), mats.coreMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.scale.set(1.05, 1.0, 0.72);
  snout.position.set(0, 0.06, 1.45);
  headGroup.add(snout);

  // Burun ucu sırtı ve keskin üst kaş plakaları
  const noseCrest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 4), mats.metalMat);
  noseCrest.position.set(0, 0.25, 1.98);
  noseCrest.rotation.x = -0.75;
  headGroup.add(noseCrest);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.16, 0.72);
  const lowerJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 1.35, 6), mats.coreMat);
  lowerJaw.rotation.x = Math.PI * 0.5;
  lowerJaw.scale.set(1.0, 1.0, 0.52);
  lowerJaw.position.set(0, -0.04, 0.66);
  jawPivot.add(lowerJaw);
  [-0.14, 0.14].forEach((tx) => {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.18, 4), mats.hornMat);
    fang.position.set(tx, 0.09, 1.12);
    jawPivot.add(fang);
  });
  headGroup.add(jawPivot);

  [-1, 1].forEach((sideSign) => {
    const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.62), mats.metalMat);
    browRidge.position.set(sideSign * 0.38, 0.34, 0.76);
    browRidge.rotation.set(0.18, sideSign * -0.18, sideSign * -0.22);
    headGroup.add(browRidge);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), mats.eyeMat);
    eye.scale.set(0.85, 0.85, 1.25);
    eye.position.set(sideSign * 0.42, 0.2, 0.88);
    headGroup.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.55, 6), mats.hornMat);
    horn.position.set(sideSign * 0.34, 0.54, -0.14);
    horn.rotation.x = -1.18;
    horn.rotation.z = sideSign * -0.22;
    headGroup.add(horn);

    const cheekHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.82, 5), mats.metalMat);
    cheekHorn.position.set(sideSign * 0.46, 0.05, 0.14);
    cheekHorn.rotation.x = -1.35;
    cheekHorn.rotation.z = sideSign * -0.45;
    headGroup.add(cheekHorn);
  });

  const tailRoot = new THREE.Group();
  tailRoot.position.set(0, 0, -3.1);
  model.add(tailRoot);

  const tailSegments = [];
  let tailParent = tailRoot;
  for (let i = 0; i < 12; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0, i === 0 ? 0 : -1.02);
    const rTop = Math.max(0.09, 0.62 - i * 0.045);
    const rBot = Math.max(0.07, 0.56 - i * 0.044);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 1.08, 8), mats.scaleMat);
    seg.rotation.x = Math.PI / 2;
    seg.position.z = -0.52;
    pivot.add(seg);

    if (i < 10) {
      const tSp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38 - i * 0.025, 4), mats.metalMat);
      tSp.position.set(0, rTop + 0.12, -0.5);
      tSp.rotation.x = -0.35;
      pivot.add(tSp);
    } else if (i === 11) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.55, 4), mats.metalMat);
      fin.rotation.x = -Math.PI / 2;
      fin.scale.set(1.3, 1.0, 0.18);
      fin.position.z = -1.15;
      pivot.add(fin);
    }

    tailParent.add(pivot);
    tailSegments.push(pivot);
    tailParent = pivot;
  }

  const wingCrystalGroups = [];

  function buildWingPart(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.92, 0.56, 1.05);

    const innerBone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.6, 8), mats.scaleMat);
    innerBone.rotation.z = sideSign * -Math.PI / 2;
    innerBone.position.set(sideSign * 2.25, 0.15, 0.15);
    pivot.add(innerBone);

    const innerShape = new THREE.BufferGeometry();
    const iv = new Float32Array([
      0, 0, 0.2,
      sideSign * 4.5, 0.15, 0.25,
      sideSign * 4.2, -0.25, -3.5,
      0, 0, 0.2,
      sideSign * 4.2, -0.25, -3.5,
      0, -0.15, -3.0
    ]);
    innerShape.setAttribute('position', new THREE.BufferAttribute(iv, 3));
    innerShape.computeVertexNormals();
    pivot.add(new THREE.Mesh(innerShape, mats.wingMat));

    const outer = new THREE.Group();
    outer.position.set(sideSign * 4.45, 0.15, 0.2);
    pivot.add(outer);

    const clawThumb = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 5), mats.hornMat);
    clawThumb.rotation.x = Math.PI * 0.42;
    clawThumb.position.set(0, 0.1, 0.35);
    outer.add(clawThumb);

    const outerBone = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 6.4, 8), mats.scaleMat);
    outerBone.rotation.z = sideSign * -Math.PI / 2;
    outerBone.rotation.y = sideSign * -0.14;
    outerBone.position.set(sideSign * 3.15, 0, -0.35);
    outer.add(outerBone);

    [[-0.25, -4.4], [-0.55, -3.9], [-0.85, -3.1]].forEach(([ang, len], idx) => {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, Math.abs(len), 6), mats.hornMat);
      finger.rotation.x = Math.PI / 2;
      finger.rotation.z = sideSign * ang;
      finger.position.set(sideSign * (1.2 + idx * 1.4), -0.15, len * 0.48);
      outer.add(finger);
    });

    const crystalGrp = new THREE.Group();
    crystalGrp.visible = false;
    const cSpecs = [
      { pos: [sideSign * 5.6, 0.1, -0.5], rot: [0.1, 0, sideSign * -1.3], r: 0.18, h: 1.5 },
      { pos: [sideSign * 6.2, 0.05, -0.8], rot: [-0.25, 0, sideSign * -1.52], r: 0.15, h: 1.85 },
      { pos: [sideSign * 4.2, -0.1, -1.6], rot: [-0.6, 0, sideSign * -1.1], r: 0.14, h: 1.25 }
    ];
    cSpecs.forEach((cs) => {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(cs.r, cs.h, 5), mats.crystalMat);
      crystal.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
      crystal.rotation.set(cs.rot[0], cs.rot[1], cs.rot[2]);
      crystalGrp.add(crystal);
    });
    outer.add(crystalGrp);
    wingCrystalGroups.push(crystalGrp);

    const outerShape = new THREE.BufferGeometry();
    const ov = new Float32Array([
      0, 0, 0.05,
      sideSign * 6.3, 0, -0.75,
      sideSign * 4.4, -0.35, -3.7,
      0, 0, 0.05,
      sideSign * 4.4, -0.35, -3.7,
      sideSign * -0.25, -0.4, -3.7
    ]);
    outerShape.setAttribute('position', new THREE.BufferAttribute(ov, 3));
    outerShape.computeVertexNormals();
    outer.add(new THREE.Mesh(outerShape, mats.wingMat));

    const tip = new THREE.Object3D();
    tip.position.set(sideSign * 6.3, 0, -0.75);
    outer.add(tip);

    model.add(pivot);
    return { pivot, outer, tip };
  }

  const leftWingObj = buildWingPart(-1);
  const rightWingObj = buildWingPart(1);

  function buildLegPart(xPos, zPos) {
    const leg = new THREE.Group();
    leg.position.set(xPos, -0.45, zPos);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.15, 7), mats.scaleMat);
    thigh.position.y = -0.52;
    leg.add(thigh);

    // Gerçek Dirsek / Diz Eklemi (elbowPivot): Yay çekme, kılıç savurma gibi doğal bükülmeler için!
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -1.04, 0.04);
    const jointBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), mats.scaleMat);
    elbowPivot.add(jointBall);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.12, 7), mats.scaleMat);
    shin.position.set(0, -0.54, 0.12);
    shin.rotation.x = -0.22;
    elbowPivot.add(shin);

    // Bilek & El Eklemi (wristPivot): Yay tutan/çeken elin nişan açısına doğal hizalanması için!
    const wristPivot = new THREE.Group();
    wristPivot.position.set(0, -1.08, 0.26);
    const wristBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 6), mats.scaleMat);
    wristPivot.add(wristBall);

    const handAnchor = new THREE.Object3D();
    handAnchor.position.set(0, -0.22, 0.18);
    wristPivot.add(handAnchor);

    [-0.16, 0, 0.16].forEach((cx) => {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 4), mats.hornMat);
      claw.position.set(cx, -0.14, 0.18);
      claw.rotation.x = Math.PI * 0.44;
      wristPivot.add(claw);
    });

    elbowPivot.add(wristPivot);
    leg.add(elbowPivot);
    leg.userData.elbow = elbowPivot;
    leg.userData.wrist = wristPivot;
    leg.userData.handAnchor = handAnchor;
    model.add(leg);
    return leg;
  }

  const frontLeftLeg = buildLegPart(-0.82, 1.25);
  const frontRightLeg = buildLegPart(0.82, 1.25);
  const backLeftLeg = buildLegPart(-0.88, -2.25);
  const backRightLeg = buildLegPart(0.88, -2.25);

  // Savaşçı İki Ayaklı Ejderha Zırh Katmanı (Rüzgar & Yıldırım için — omuz zırhları, kalça plakaları ve kuyruk ucu bıçağı)
  const warriorArmorGroup = new THREE.Group();
  warriorArmorGroup.visible = false;
  [-1, 1].forEach((side) => {
    const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.55, 5), mats.metalMat);
    pauldron.position.set(side * 1.48, 0.56, 1.62);
    pauldron.rotation.set(0.18, 0, -side * 0.92);
    warriorArmorGroup.add(pauldron);

    const pauldronPlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 1.05), mats.scaleMat);
    pauldronPlate.position.set(side * 1.32, 0.42, 1.58);
    pauldronPlate.rotation.z = -side * 0.38;
    warriorArmorGroup.add(pauldronPlate);

    const hipGuard = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.35, 5), mats.metalMat);
    hipGuard.position.set(side * 1.06, -0.25, -1.25);
    hipGuard.rotation.set(-0.4, 0, -side * 0.55);
    warriorArmorGroup.add(hipGuard);
  });
  model.add(warriorArmorGroup);

  // Büyük Şimşek Mızrağı için göğüs/ön pençeler arası çapa + sağ pençe fırlatma çapası (cirit duruşu)
  const spearHoldAnchor = new THREE.Object3D();
  spearHoldAnchor.position.set(0, -1.1, 2.35);
  model.add(spearHoldAnchor);

  const rightSpearHandAnchor = new THREE.Object3D();
  rightSpearHandAnchor.position.set(0, -1.95, 0.35);
  frontRightLeg.add(rightSpearHandAnchor);

  return {
    model,
    chestCore,
    warriorArmorGroup,
    neckSegments,
    headGroup,
    jawPivot,
    tailRoot,
    tailSegments,
    wingCrystalGroups,
    leftWingPivot: leftWingObj.pivot,
    rightWingPivot: rightWingObj.pivot,
    leftWingOuter: leftWingObj.outer,
    rightWingOuter: rightWingObj.outer,
    leftWingTip: leftWingObj.tip,
    rightWingTip: rightWingObj.tip,
    frontLeftLeg,
    frontRightLeg,
    backLeftLeg,
    backRightLeg,
    spearHoldAnchor,
    rightSpearHandAnchor
  };
}

export function createDragonSystem(scene, mapManager, decals) {
  const defaultPalette = {
    bg: '#4e0c12',
    scaleCenter: '#aa1e28',
    scaleMid: '#620e15',
    scaleEdge: '#d4a342',
    roughBg: '#999999',
    roughScale: '#505050'
  };
  const initTex = createDragonScaleTextures('default-init', defaultPalette);
  const dragonMetalMaps = getDragonMetalSurfaceMaps();
  const dragonHornMaps = getDragonHornSurfaceMaps();

  const dragonScaleMat = new THREE.MeshStandardMaterial({
    map: initTex.diffuse,
    normalMap: initTex.normal,
    normalScale: new THREE.Vector2(1.28, 1.28),
    roughnessMap: initTex.roughness,
    roughness: 0.52,
    metalness: 0.28,
    envMapIntensity: 1.35
  });
  const dragonCoreMat = dragonScaleMat.clone();
  dragonCoreMat.emissive = new THREE.Color(0x000000);
  dragonCoreMat.emissiveIntensity = 0.0;

  const dragonGoldMat = new THREE.MeshStandardMaterial({
    color: 0xdca540,
    normalMap: dragonMetalMaps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: dragonMetalMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0.82,
    envMapIntensity: 1.48
  });
  const dragonChestPlateMat = dragonGoldMat.clone();
  dragonChestPlateMat.emissive = new THREE.Color(0x000000);
  dragonChestPlateMat.emissiveIntensity = 0.0;

  const chestCoreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.0,
    roughness: 0.12,
    metalness: 0.26,
    envMapIntensity: 1.6
  });

  const magmaGapMat = new THREE.MeshStandardMaterial({
    color: 0x450a0a,
    emissive: new THREE.Color(0xff4500),
    emissiveIntensity: 0.0,
    roughness: 0.28,
    metalness: 0.18
  });

  const dragonHornMat = new THREE.MeshStandardMaterial({
    color: 0x261714,
    normalMap: dragonHornMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: dragonHornMaps.roughnessMap,
    roughness: 0.95,
    metalness: 0.24,
    envMapIntensity: 1.15
  });
  const dragonEyeMat = new THREE.MeshBasicMaterial({ color: 0xffb300 });

  const wingCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xbfefff,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.24,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0.88
  });

  const { mat: wingMembraneMat, uniforms: wingMembraneUniforms } = createWingMembraneMaterial(
    envState.sunDir,
    { wingBase: 0x6d1219, wingSubsurface: 0xff6b22, wingGlowBoost: 0.0, wingVeinIntensity: 0.0 }
  );

  const dragonRoot = new THREE.Group();
  const spawn = mapManager.getSpawnPoint();
  dragonRoot.position.set(spawn.x, spawn.y, spawn.z);
  scene.add(dragonRoot);

  const rig = buildDragonRig({
    scaleMat: dragonScaleMat,
    coreMat: dragonCoreMat,
    metalMat: dragonGoldMat,
    chestPlateMat: dragonChestPlateMat,
    chestCoreMat,
    gapMat: magmaGapMat,
    hornMat: dragonHornMat,
    eyeMat: dragonEyeMat,
    crystalMat: wingCrystalMat,
    wingMat: wingMembraneMat
  });
  const morphKits = attachElementalMorphKits(rig);
  dragonRoot.add(rig.model);

  const extraGroup = new THREE.Group();
  rig.model.add(extraGroup);

  const mouthAnchor = new THREE.Object3D();
  mouthAnchor.position.set(0, -0.05, 1.98);
  rig.headGroup.add(mouthAnchor);

  const mouthChargeCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
  const mouthChargeAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff5a00,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mouthChargeCore = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), mouthChargeCoreMat);
  const mouthChargeAura = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 12), mouthChargeAuraMat);
  mouthChargeCore.add(mouthChargeAura);
  mouthChargeCore.visible = false;
  mouthAnchor.add(mouthChargeCore);

  const mouthLight = new THREE.PointLight(0xff7216, 0, 48, 1.6);
  mouthAnchor.add(mouthLight);

  // Dış rüzgar kuvveti (externalVelocity) etkisindeyken okunabilirlik için beyaz hava çizgileri
  const windStreakGroup = new THREE.Group();
  windStreakGroup.visible = false;
  dragonRoot.add(windStreakGroup);
  const windStreaks = [];
  const streakGeo = new THREE.BoxGeometry(0.06, 0.06, 4.2);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(streakGeo, mat);
    const angle = (i / 10) * Math.PI * 2;
    const rad = 2.6 + (i % 3) * 1.15;
    mesh.position.set(Math.cos(angle) * rad, Math.sin(angle) * (rad * 0.55), (Math.random() - 0.5) * 6.0);
    windStreakGroup.add(mesh);
    windStreaks.push({ mesh, mat, baseAngle: angle, rad, offset: Math.random() * 6.0 });
  }

  // Aşama 4 & 6: Hıza bağlı yumuşak kenarlı 3D aerodinamik kanat ucu rüzgar izi (Contrail Ribbon)
  function createWingTrail() {
    const maxPts = 36;
    const history = Array.from({ length: maxPts }, () => new THREE.Vector3());
    const vertCount = maxPts * 2;
    const positions = new Float32Array(vertCount * 3);
    const alphas = new Float32Array(vertCount);
    const sides = new Float32Array(vertCount);
    const alongs = new Float32Array(vertCount);
    const indices = [];
    for (let i = 0; i < maxPts; i++) {
      const t = i / (maxPts - 1);
      // Uçta yumuşak başlar, gövdede parlar, kuyrukta 0'a sönümlenir
      const fade = Math.sin(Math.min(1.0, t * 5.0) * Math.PI * 0.5) * Math.pow(1.0 - t, 1.55);
      alphas[i * 2] = fade;
      alphas[i * 2 + 1] = fade;
      sides[i * 2] = -1.0;
      sides[i * 2 + 1] = 1.0;
      alongs[i * 2] = t;
      alongs[i * 2 + 1] = t;
      if (i < maxPts - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
    geo.setAttribute('aAlong', new THREE.BufferAttribute(alongs, 1));
    geo.setIndex(indices);

    const uniforms = {
      uColor: { value: new THREE.Color(0xffe4c4) },
      uOpacity: { value: 0.45 },
      uTime: { value: 0.0 }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aAlpha;
        attribute float aSide;
        attribute float aAlong;
        varying float vAlpha;
        varying float vSide;
        varying float vAlong;
        void main() {
          vAlpha = aAlpha;
          vSide = aSide;
          vAlong = aAlong;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying float vAlpha;
        varying float vSide;
        varying float vAlong;
        void main() {
          // Yumuşak Gaussian kenar geçişi + akışkan hava girdabı çekirdeği
          float radial = pow(clamp(1.0 - abs(vSide), 0.0, 1.0), 1.75);
          float wisp = 0.82 + 0.18 * sin(vAlong * 18.0 - uTime * 9.5 + vSide * 2.4);
          float core = pow(radial, 2.2) * (1.0 - vAlong * 0.65);
          float a = vAlpha * radial * wisp * uOpacity;
          if (a < 0.004) discard;
          vec3 col = mix(uColor, vec3(1.0, 0.99, 0.96), core * 0.48);
          gl_FragColor = vec4(col, a);
        }
      `
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, geo, positions, history, uniforms, maxPts, initialized: false };
  }
  const leftTrail = createWingTrail();
  const rightTrail = createWingTrail();

  const flight = {
    mode: 'airborne',
    isGrounded: false,
    hoverMode: false,
    hoverBlend: 0.0,
    hoverForwardSpeed: HOVER_FORWARD_SPEED,
    baseCruiseSpeed: 38.0,
    passiveSpeedMult: 1.0,
    passiveTurnMult: 1.0,
    statusMoveMult: 1.0,
    statusTurnMult: 1.0,
    speedOverride: null, // Rüzgar 2 dalış kalkanı aktifken asimetrik hızı doğrudan besler
    isSliding: false,
    slideSpeed: 0.0,
    takeoffGrace: 0.0,
    yaw: spawn.yaw !== undefined ? spawn.yaw : Math.PI,
    pitch: 0.0,
    roll: 0.0,
    yawRate: 0.0,
    speed: 36.0,
    vel: new THREE.Vector3(0, 0, -36),
    externalVelocity: new THREE.Vector3(), // Ortak dış kuvvet vektörü (v_toplam = v_oyuncu + v_dış)
    flare: {
      active: false,
      timer: 0.0,
      duration: 0.65,
      startSpeed: 0.0,
      dir: new THREE.Vector3(0, 0, -1),
      isTornadoSpin: false,
      spinStartYaw: 0.0,
      spinDir: 1,
      spinAngle: THREE.MathUtils.degToRad(120)
    },
    wingPhase: 0.0,
    flapCooldown: 0.0,
    flapBoost: 0.0,
    stepTimer: 0.0,
    slideTrackTimer: 0.0,
    controlLocked: false
  };

  // Nişan (Aim) modu için ortak durum
  const aimState = {
    active: false,
    isZooming: false,
    blend: 0.0,
    targetYaw: 0.0,
    targetPitch: 0.0,
    currentYaw: 0.0,
    currentPitch: 0.0,
    targetWorldPoint: new THREE.Vector3(),
    hasTargetPoint: false
  };

  const visualState = {
    chestEmissive: 0.0,
    chestEmissiveColor: null,
    bodyGlowIntensity: 0.0,
    bodyGlowColor: null,
    wingFoldAmount: 0.0,
    wingBurstBounce: 0.0,
    wingFlareAmount: 0.0,
    neckTuckAmount: 0.0,
    tailCurlAmount: 0.0,
    jawOpenTarget: 0.0,
    spitAnimTimer: 0.0,
    spearHoldAmount: 0.0,
    spearSpreadAmount: 0.0,
    spearReadyPose: 0.0,
    spearThrowTimer: 0.0,
    windSlashPhase: 0,       // 0: yok | 1: tek pençe oluşturma | 2: iki pençe baş üstü | 3: dikey kesme inişi
    windSlashProgress: 0.0,
    frostHeadYaw: 0.0,       // Buz 1 (Adula Buzul Kılıcı): doğrudan kılıç fazıyla senkron boyun/kafa yönü
    frostHeadPitch: 0.0,
    frostHeadRoll: 0.0,
    fireBowPull: 0.0,        // Alev 4 (Alev Oku): görünmez yay çekme oranı (0..1)
    fireBowReleaseTimer: 0.0,
    speedMultiplier: 1.0,
    smokeFormActive: false,
    remoteWeapon: null,      // Çok oyunculu senkron: { type, p, s } (frost_sword, fire_bow, light_spear, light_dash, wind_sword, wind_dive)
    cameraFx: {
      fovBoost: 0.0,
      shakeIntensity: 0.0,
      hitShake: 0.0,
      distBoost: 0.0
    }
  };

  let activeTheme = null;
  let activeDragonId = 'fire';

  function resetVisualState() {
    visualState.chestEmissive = 0.0;
    visualState.chestEmissiveColor = null;
    visualState.bodyGlowIntensity = 0.0;
    visualState.bodyGlowColor = null;
    visualState.wingFoldAmount = 0.0;
    visualState.wingBurstBounce = 0.0;
    visualState.wingFlareAmount = 0.0;
    visualState.neckTuckAmount = 0.0;
    visualState.tailCurlAmount = 0.0;
    visualState.jawOpenTarget = 0.0;
    visualState.spearHoldAmount = 0.0;
    visualState.spearSpreadAmount = 0.0;
    visualState.spearReadyPose = 0.0;
    visualState.spearThrowTimer = 0.0;
    visualState.windSlashPhase = 0;
    visualState.windSlashProgress = 0.0;
    visualState.frostHeadYaw = 0.0;
    visualState.frostHeadPitch = 0.0;
    visualState.frostHeadRoll = 0.0;
    visualState.fireBowPull = 0.0;
    visualState.fireBowReleaseTimer = 0.0;
    visualState.cameraFx.distBoost = 0.0;
    visualState.spitAnimTimer = 0.0;
    visualState.speedMultiplier = 1.0;
    visualState.smokeFormActive = false;
    visualState.remoteWeapon = null;
    visualState.cameraFx.fovBoost = 0.0;
    visualState.cameraFx.shakeIntensity = 0.0;
    visualState.cameraFx.hitShake = 0.0;
    flight.speedOverride = null;
    flight.flare.active = false;
  }

  function applyTheme(dragonId, theme) {
    if (!theme) return;
    activeDragonId = dragonId;
    activeTheme = theme;
    resetVisualState();

    const scaleTex = createDragonScaleTextures(dragonId, theme.scalePalette);

    // map / normalMap / roughnessMap başlangıçtan beri dolu olduğu için needsUpdate=true gerekmez (0 shader yeniden derleme!)
    [dragonScaleMat, dragonCoreMat].forEach((m) => {
      m.map = scaleTex.diffuse;
      m.normalMap = scaleTex.normal;
      m.roughnessMap = scaleTex.roughness;
      m.metalness = theme.metalness !== undefined ? theme.metalness : 0.26;
      m.roughness = theme.roughness !== undefined ? theme.roughness : 0.5;
    });
    morphKits.setElement(dragonId);

    dragonGoldMat.color.setHex(theme.metalColor);
    dragonChestPlateMat.color.setHex(theme.metalColor);
    dragonHornMat.color.setHex(theme.hornColor);
    dragonEyeMat.color.setHex(theme.eyeColor);
    magmaGapMat.color.setHex(theme.gapBaseColor);

    rig.chestCore.visible = !!theme.hasChestCore || !!theme.bipedalWarrior;
    if (rig.warriorArmorGroup) {
      rig.warriorArmorGroup.visible = !!theme.bipedalWarrior;
    }
    const armScale = theme.bipedalWarrior ? 1.32 : 1.0;
    const legScale = theme.bipedalWarrior ? 1.36 : 1.0;
    rig.frontLeftLeg.scale.set(armScale * 0.96, armScale, armScale * 0.96);
    rig.frontRightLeg.scale.set(armScale * 0.96, armScale, armScale * 0.96);
    rig.backLeftLeg.scale.set(legScale * 0.98, legScale, legScale * 0.98);
    rig.backRightLeg.scale.set(legScale * 0.98, legScale, legScale * 0.98);
    if (theme.chestCoreColor !== undefined) {
      chestCoreMat.color.setHex(theme.chestCoreColor);
      chestCoreMat.emissive.setHex(theme.chestCoreColor);
    }

    rig.wingCrystalGroups.forEach((grp) => {
      grp.visible = !!theme.hasWingCrystals;
    });
    if (theme.wingCrystalColor !== undefined) {
      wingCrystalMat.color.setHex(theme.wingCrystalColor);
      wingCrystalMat.emissive.setHex(theme.wingCrystalEmissive || theme.wingCrystalColor);
    }

    if (theme.silhouetteScale) {
      rig.model.scale.set(theme.silhouetteScale.x, theme.silhouetteScale.y, theme.silhouetteScale.z);
    } else {
      rig.model.scale.set(1, 1, 1);
    }

    if (theme.wingScale) {
      rig.leftWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
      rig.rightWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
    } else {
      rig.leftWingPivot.scale.set(1, 1, 1);
      rig.rightWingPivot.scale.set(1, 1, 1);
    }

    if (theme.tailScale) {
      rig.tailRoot.scale.set(theme.tailScale.x, theme.tailScale.y, theme.tailScale.z);
    } else {
      rig.tailRoot.scale.set(1, 1, 1);
    }

    wingMembraneUniforms.uBaseColor.value.setHex(theme.wingBase);
    wingMembraneUniforms.uSubsurfaceColor.value.setHex(theme.wingSubsurface);
    wingMembraneUniforms.uGlowBoost.value = theme.wingGlowBoost || 0.0;
    wingMembraneUniforms.uVeinIntensity.value = theme.wingVeinIntensity || 0.0;
    wingMembraneUniforms.uOpacity.value = theme.wingOpacity !== undefined ? theme.wingOpacity : 0.88;

    leftTrail.uniforms.uColor.value.setHex(theme.trailColor);
    rightTrail.uniforms.uColor.value.setHex(theme.trailColor);

    mouthChargeCoreMat.color.setHex(theme.mouthCoreColor);
    mouthChargeAuraMat.color.setHex(theme.mouthAuraColor);
    mouthLight.color.setHex(theme.mouthLightColor);
  }

  // Ortak dış itme kuvveti uygulayıcısı (Vector3 veya (x, y, z) kabul eder, NaN korumalı, v_dış üst sınırla korunur)
  function applyExternalImpulse(impulseOrX, y, z) {
    let ix = 0;
    let iy = 0;
    let iz = 0;
    if (impulseOrX && typeof impulseOrX === 'object') {
      ix = Number(impulseOrX.x);
      iy = Number(impulseOrX.y);
      iz = Number(impulseOrX.z);
    } else if (typeof impulseOrX === 'number') {
      ix = impulseOrX;
      iy = Number(y);
      iz = Number(z);
    }
    if (!Number.isFinite(ix) || !Number.isFinite(iy) || !Number.isFinite(iz)) return;
    flight.externalVelocity.x += ix;
    flight.externalVelocity.y += iy;
    flight.externalVelocity.z += iz;
    if (flight.externalVelocity.length() > MAX_EXTERNAL_SPEED) {
      flight.externalVelocity.setLength(MAX_EXTERNAL_SPEED);
    }
    if (flight.mode === 'grounded' && Math.hypot(flight.externalVelocity.x, flight.externalVelocity.z) > 6.0) {
      flight.isSliding = true;
      flight.slideSpeed = Math.max(flight.slideSpeed, Math.hypot(flight.externalVelocity.x, flight.externalVelocity.z));
    }
  }

  // Rüzgar 2: Kuadratik frenleme (flare) başlat → bitince otomatik hover moduna geçer
  function triggerWindFlare(duration = 0.65, startSpeed = null) {
    if (flight.mode !== 'airborne') return;
    const spd = startSpeed !== null ? startSpeed : Math.max(18.0, flight.speed);
    flight.flare.active = true;
    flight.flare.isTornadoSpin = false;
    flight.flare.timer = 0.0;
    flight.flare.duration = Math.max(0.35, duration);
    flight.flare.startSpeed = spd;

    const fwdX = Math.sin(flight.yaw) * Math.cos(flight.pitch);
    const fwdY = Math.sin(flight.pitch);
    const fwdZ = Math.cos(flight.yaw) * Math.cos(flight.pitch);
    flight.flare.dir.set(fwdX, fwdY, fwdZ).normalize();
    visualState.wingBurstBounce = 1.0;
  }

  // Rüzgar 2 (Sağ Tık + F): Akıcı ~120° kavisli dönüş → pürüzsüz Hover geçişi
  function triggerWindTornadoSpin(duration = 0.78, startSpeed = null, spinDir = 1) {
    if (flight.mode !== 'airborne') return;
    const spd = startSpeed !== null ? startSpeed : Math.max(20.0, flight.speed);
    flight.flare.active = true;
    flight.flare.isTornadoSpin = true;
    flight.flare.timer = 0.0;
    flight.flare.duration = Math.max(0.55, duration);
    flight.flare.startSpeed = spd;
    flight.flare.spinStartYaw = flight.yaw;
    flight.flare.spinDir = spinDir >= 0 ? 1 : -1;
    flight.flare.spinAngle = THREE.MathUtils.degToRad(120);
    flight.yawRate = 0.0;

    const fwdX = Math.sin(flight.yaw) * Math.cos(flight.pitch);
    const fwdY = Math.sin(flight.pitch);
    const fwdZ = Math.cos(flight.yaw) * Math.cos(flight.pitch);
    flight.flare.dir.set(fwdX, fwdY, fwdZ).normalize();
    visualState.wingBurstBounce = 0.85;
  }

  function resetPositionToMapSpawn() {
    const sp = mapManager.getSpawnPoint();
    dragonRoot.position.set(sp.x, sp.y, sp.z);
    flight.mode = 'airborne';
    flight.isGrounded = false;
    flight.hoverMode = false;
    flight.hoverBlend = 0.0;
    flight.isSliding = false;
    flight.slideSpeed = 0.0;
    flight.speedOverride = null;
    flight.flare.active = false;
    flight.externalVelocity.set(0, 0, 0);
    flight.yaw = sp.yaw !== undefined ? sp.yaw : Math.PI;
    flight.pitch = 0.0;
    flight.roll = 0.0;
    flight.speed = 36.0;
    leftTrail.initialized = false;
    rightTrail.initialized = false;
  }

  let showcaseRenderedKeys = new Set();
  let showcaseBusy = false;
  function renderStaticDragonShowcase(dragonDefs) {
    if (showcaseBusy) return;
    const pending = dragonDefs.filter((def) => !showcaseRenderedKeys.has(def.id));
    if (pending.length === 0) return;

    showcaseBusy = true;
    const w = 280, h = 194;
    let pRenderer;
    try {
      pRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true
      });
      pRenderer.setSize(w, h, false);
      pRenderer.setPixelRatio(1);
      pRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      pRenderer.toneMappingExposure = 1.28;
    } catch (e) {
      showcaseBusy = false;
      return;
    }

    const pCam = new THREE.PerspectiveCamera(40, w / h, 0.5, 120);
    pCam.position.set(11.4, 7.2, 12.8);
    pCam.lookAt(0, 0.25, -0.6);

    let idx = 0;
    function renderNextCard() {
      if (idx >= pending.length) {
        try {
          pRenderer.dispose();
        } catch (e) {}
        showcaseBusy = false;
        return;
      }

      const def = pending[idx++];
      try {
        const theme = def.theme;
        const scaleTex = createDragonScaleTextures(def.id, theme.scalePalette);
        const pScene = new THREE.Scene();

        const sunDir = new THREE.Vector3(0.5, 0.7, 0.55).normalize();
        const keyLight = new THREE.DirectionalLight(theme.previewKeyColor || 0xffe4cc, 2.8);
        keyLight.position.set(12, 16, 14);
        pScene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(theme.previewRimColor || theme.wingSubsurface, 2.3);
        rimLight.position.set(-14, 6, -12);
        pScene.add(rimLight);

        pScene.add(new THREE.HemisphereLight(0xeef6ff, 0x1a2238, 1.15));

        const sMat = new THREE.MeshStandardMaterial({
          map: scaleTex.diffuse,
          normalMap: scaleTex.normal,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: scaleTex.roughness,
          roughness: theme.roughness !== undefined ? theme.roughness : 0.46,
          metalness: theme.metalness !== undefined ? theme.metalness : 0.26
        });
        const mMat = new THREE.MeshStandardMaterial({ color: theme.metalColor, roughness: 0.3, metalness: 0.74 });
        const ccMat = new THREE.MeshStandardMaterial({
          color: theme.chestCoreColor || theme.eyeColor,
          emissive: new THREE.Color(theme.chestCoreColor || theme.eyeColor),
          emissiveIntensity: theme.hasChestCore ? 1.15 : 0.0
        });
        const gMat = new THREE.MeshStandardMaterial({
          color: theme.gapBaseColor,
          emissive: new THREE.Color(theme.previewGapEmissive || theme.wingSubsurface),
          emissiveIntensity: theme.previewGapIntensity !== undefined ? theme.previewGapIntensity : 0.75
        });
        const hMat = new THREE.MeshStandardMaterial({ color: theme.hornColor, roughness: 0.42, metalness: 0.25 });
        const eMat = new THREE.MeshBasicMaterial({ color: theme.eyeColor });
        const crMat = new THREE.MeshStandardMaterial({
          color: theme.wingCrystalColor || 0xbfefff,
          emissive: new THREE.Color(theme.wingCrystalEmissive || 0x38bdf8),
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.88
        });
        const { mat: wMat } = createWingMembraneMaterial(sunDir, theme);

        const sRig = buildDragonRig({
          scaleMat: sMat,
          coreMat: sMat,
          metalMat: mMat,
          chestPlateMat: mMat,
          chestCoreMat: ccMat,
          gapMat: gMat,
          hornMat: hMat,
          eyeMat: eMat,
          crystalMat: crMat,
          wingMat: wMat
        });

        sRig.chestCore.visible = !!theme.hasChestCore || !!theme.bipedalWarrior;
        if (sRig.warriorArmorGroup) sRig.warriorArmorGroup.visible = !!theme.bipedalWarrior;
        if (theme.bipedalWarrior) {
          sRig.frontLeftLeg.scale.set(1.26, 1.32, 1.26);
          sRig.frontRightLeg.scale.set(1.26, 1.32, 1.26);
          sRig.backLeftLeg.scale.set(1.32, 1.36, 1.32);
          sRig.backRightLeg.scale.set(1.32, 1.36, 1.32);
          sRig.frontLeftLeg.position.set(-1.46, 0.35, 1.62);
          sRig.frontRightLeg.position.set(1.46, 0.35, 1.62);
          sRig.frontLeftLeg.rotation.set(-0.35, 0, 0.25);
          sRig.frontRightLeg.rotation.set(-0.35, 0, -0.25);
          sRig.model.rotation.x = -0.52;
        }
        sRig.wingCrystalGroups.forEach((grp) => { grp.visible = !!theme.hasWingCrystals; });
        const sMorphs = attachElementalMorphKits(sRig);
        sMorphs.setElement(def.id);
        if (theme.silhouetteScale) {
          sRig.model.scale.set(theme.silhouetteScale.x, theme.silhouetteScale.y, theme.silhouetteScale.z);
        }
        if (theme.wingScale) {
          sRig.leftWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
          sRig.rightWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
        }
        if (theme.tailScale) {
          sRig.tailRoot.scale.set(theme.tailScale.x, theme.tailScale.y, theme.tailScale.z);
        }

        sRig.leftWingPivot.rotation.set(0, -0.06, 0.16);
        sRig.rightWingPivot.rotation.set(0, 0.06, -0.16);
        sRig.leftWingOuter.rotation.z = -0.12;
        sRig.rightWingOuter.rotation.z = 0.12;
        sRig.neckSegments[0].rotation.set(-0.12, 0.08, 0);
        sRig.neckSegments[1].rotation.set(0.08, 0.06, 0);
        sRig.neckSegments[2].rotation.set(0.04, 0.04, 0);
        sRig.jawPivot.rotation.x = 0.12;
        sRig.tailSegments.forEach((seg, sIdx) => {
          seg.rotation.y = Math.sin(sIdx * 0.42) * 0.09;
          seg.rotation.x = 0.03;
        });
        [sRig.frontLeftLeg, sRig.frontRightLeg, sRig.backLeftLeg, sRig.backRightLeg].forEach((leg) => {
          leg.rotation.x = 0.56;
        });

        sRig.model.rotation.y = 0.36;
        sRig.model.rotation.x = 0.05;
        pScene.add(sRig.model);

        pRenderer.render(pScene, pCam);

        const targetCanvas = document.getElementById(`preview-${def.id}-canvas`);
        if (targetCanvas) {
          const ctx2d = targetCanvas.getContext('2d');
          ctx2d.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
          ctx2d.drawImage(pRenderer.domElement, 0, 0, targetCanvas.width, targetCanvas.height);
          showcaseRenderedKeys.add(def.id);
        }

        // Geçici vitrin geometri ve materyallerini bellek sızıntısı bırakmadan temizle
        const disposedGeos = new Set();
        const disposedMats = new Set();
        sRig.model.traverse((obj) => {
          if (obj.geometry && !disposedGeos.has(obj.geometry)) {
            obj.geometry.dispose();
            disposedGeos.add(obj.geometry);
          }
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (!disposedMats.has(m)) {
                m.dispose();
                disposedMats.add(m);
              }
            });
          }
        });
      } catch (e) {}

      // Çok oyunculu ana WebGL bağlamıyla çakışmaması için kartlar arasında kısa nefes bırak
      setTimeout(() => requestAnimationFrame(renderNextCard), 45);
    }

    requestAnimationFrame(renderNextCard);
  }

  function enterGroundContact(supportY, incomingHorizSpeed) {
    flight.mode = 'grounded';
    flight.isGrounded = true;
    flight.hoverMode = false;
    flight.hoverBlend = 0.0;
    flight.flare.active = false;
    dragonRoot.position.y = supportY + 2.45;
    flight.pitch = 0;
    flight.roll = 0;

    if (incomingHorizSpeed > 10.5) {
      flight.isSliding = true;
      flight.slideSpeed = incomingHorizSpeed * 0.96;
      flight.speed = flight.slideSpeed;
    } else {
      flight.isSliding = false;
      flight.slideSpeed = 0.0;
      flight.speed = incomingHorizSpeed * 0.5;
    }

    const rightX = Math.cos(flight.yaw);
    const rightZ = -Math.sin(flight.yaw);
    const onFlat = supportY > 34 || Math.abs(supportY - 2.45) < 0.35;
    decals.spawnMovementTrack(
      dragonRoot.position.x + rightX * 0.85, supportY, dragonRoot.position.z + rightZ * 0.85,
      flight.yaw, 1.1, 3.2, onFlat
    );
    decals.spawnMovementTrack(
      dragonRoot.position.x - rightX * 0.85, supportY, dragonRoot.position.z - rightZ * 0.85,
      flight.yaw, 1.1, 3.2, onFlat
    );
  }

  function triggerInstantTakeoff() {
    const currentSpd = flight.isSliding ? flight.slideSpeed : Math.abs(flight.speed);
    const carrySpeed = Math.max(30.0 * visualState.speedMultiplier, currentSpd);

    flight.mode = 'airborne';
    flight.isGrounded = false;
    flight.hoverMode = false;
    flight.hoverBlend = 0.0;
    flight.flare.active = false;
    flight.isSliding = false;
    flight.slideSpeed = 0.0;
    flight.takeoffGrace = 0.32;
    flight.flapBoost = 1.0;
    flight.pitch = 0.22;
    flight.speed = carrySpeed;

    const fwdX = Math.sin(flight.yaw);
    const fwdZ = Math.cos(flight.yaw);
    dragonRoot.position.y += 2.2;
    flight.vel.set(fwdX * carrySpeed, Math.max(9.5, carrySpeed * 0.24), fwdZ * carrySpeed);
    playWingFlap(1.15);
  }

  function tryCloseRangeLanding() {
    if (flight.mode !== 'airborne') return false;
    const supportY = mapManager.getLandingSupportHeight(
      dragonRoot.position.x,
      dragonRoot.position.y,
      dragonRoot.position.z
    );
    if (supportY <= 0.1) return false;

    const clearance = dragonRoot.position.y - (supportY + 2.45);
    if (clearance <= 16.0) {
      const horizSpeed = Math.hypot(flight.vel.x + flight.externalVelocity.x, flight.vel.z + flight.externalVelocity.z);
      enterGroundContact(supportY, horizSpeed);
      return true;
    }
    return false;
  }

  const tmpLTip = new THREE.Vector3();
  const tmpRTip = new THREE.Vector3();
  const tmpTotalVel = new THREE.Vector3();
  const glowColorA = new THREE.Color();
  const glowColorB = new THREE.Color();
  const finalGlowCol = new THREE.Color();
  let smoothBodyGlow = 0.0;

  function updateDragon(dt, elapsed, keys) {
    const safeDt = Math.min(dt, 0.05);
    wingMembraneUniforms.uSunDir.value.copy(envState.sunDir);
    const bounds = mapManager.getBounds();
    const spdMul = visualState.speedMultiplier || 1.0;

    // Ejderha pasif hız/çeviklik çarpanları + Donma/Şok durum yavaşlatmaları (gerçek uçuş fiziğine bağlı)
    const passiveSpd = flight.passiveSpeedMult || 1.0;
    const statusSpd = flight.statusMoveMult !== undefined ? flight.statusMoveMult : 1.0;
    const passiveTurn = flight.passiveTurnMult || 1.0;
    const statusTurn = flight.statusTurnMult !== undefined ? flight.statusTurnMult : 1.0;

    const baseAgility = (activeTheme && activeTheme.agilityMultiplier ? activeTheme.agilityMultiplier : 1.0) * passiveTurn * statusTurn;
    const highSpeedFactor = THREE.MathUtils.clamp((flight.speed - 36.0) / 50.0, 0, 1);
    const agility = 1.0 + (baseAgility - 1.0) * (0.65 + 0.55 * highSpeedFactor);

    const isLocked = Boolean(flight.controlLocked);
    flight.baseCruiseSpeed = (!isLocked && (keys.ShiftLeft || keys.ShiftRight) ? 68.0 : 38.0) * passiveSpd * statusSpd;

    if (flight.flapCooldown > 0) flight.flapCooldown = Math.max(0, flight.flapCooldown - safeDt);
    if (flight.flapBoost > 0) flight.flapBoost = Math.max(0, flight.flapBoost - safeDt * 1.45);
    if (flight.takeoffGrace > 0) flight.takeoffGrace = Math.max(0, flight.takeoffGrace - safeDt);
    if (visualState.wingBurstBounce > 0) {
      visualState.wingBurstBounce = Math.max(0, visualState.wingBurstBounce - safeDt * 2.5);
    }

    // NaN / Infinity koruması (ağ itmeleri veya çarpışmalarda siyah ekran oluşmasını kesin engeller)
    if (
      !Number.isFinite(flight.externalVelocity.x) ||
      !Number.isFinite(flight.externalVelocity.y) ||
      !Number.isFinite(flight.externalVelocity.z)
    ) {
      flight.externalVelocity.set(0, 0, 0);
    }
    if (
      !Number.isFinite(dragonRoot.position.x) ||
      !Number.isFinite(dragonRoot.position.y) ||
      !Number.isFinite(dragonRoot.position.z)
    ) {
      resetPositionToMapSpawn();
    }

    // Dış hız vektörü üstel sönümleme: v_dış <- v_dış * e^(-k * dt)
    const extDecayRate = flight.mode === 'grounded' ? 2.6 : 1.75;
    flight.externalVelocity.multiplyScalar(Math.exp(-extDecayRate * safeDt));
    if (flight.externalVelocity.lengthSq() < 0.01) {
      flight.externalVelocity.set(0, 0, 0);
    }

    const extSpeed = flight.externalVelocity.length();

    if (flight.mode === 'grounded') {
      flight.isGrounded = true;
      flight.flare.active = false;
      flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, 0.0, safeDt * 8);
      const turnInput = isLocked ? 0 : (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
      const moveInput = isLocked ? 0 : (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);

      if (flight.isSliding) {
        flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, turnInput * 1.45 * agility, safeDt * 7);
        flight.yaw += flight.yawRate * safeDt;

        const decel = keys.KeyS ? 28.0 : (keys.KeyW ? 9.0 : 12.5);
        flight.slideSpeed = Math.max(0, flight.slideSpeed - decel * safeDt);
        flight.speed = flight.slideSpeed;

        const fwdX = Math.sin(flight.yaw);
        const fwdZ = Math.cos(flight.yaw);
        const rightX = Math.cos(flight.yaw);
        const rightZ = -Math.sin(flight.yaw);

        const effSlide = flight.slideSpeed * spdMul;
        const moveVx = fwdX * effSlide + flight.externalVelocity.x;
        const moveVz = fwdZ * effSlide + flight.externalVelocity.z;
        dragonRoot.position.x += moveVx * safeDt;
        dragonRoot.position.z += moveVz * safeDt;

        // Kayma sırasında küçük pürüzlerde step-up, büyük engellerde yan sıyırma
        tmpTotalVel.set(moveVx, 0, moveVz);
        const slideCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, true);
        if (slideCol && slideCol.collided) {
          flight.slideSpeed *= slideCol.speedScale;
        }

        const newSupport = mapManager.getLandingSupportHeight(
          dragonRoot.position.x,
          dragonRoot.position.y,
          dragonRoot.position.z
        );
        if (newSupport <= 0.1 || dragonRoot.position.y - (newSupport + 2.45) > 5.0) {
          flight.mode = 'airborne';
          flight.isGrounded = false;
          flight.hoverMode = false;
          flight.isSliding = false;
          flight.speed = Math.max(24.0, Math.hypot(moveVx, moveVz));
          flight.vel.set(moveVx, -2.0, moveVz);
          flight.slideSpeed = 0.0;
        } else {
          dragonRoot.position.y = THREE.MathUtils.lerp(dragonRoot.position.y, newSupport + 2.45, safeDt * 16);
          flight.vel.set(moveVx, 0, moveVz);

          flight.slideTrackTimer += safeDt * Math.hypot(moveVx, moveVz);
          if (flight.slideTrackTimer >= 2.1) {
            flight.slideTrackTimer = 0;
            const onFlat = newSupport > 34 || Math.abs(newSupport - 2.45) < 0.35;
            decals.spawnMovementTrack(
              dragonRoot.position.x + rightX * 0.85, newSupport, dragonRoot.position.z + rightZ * 0.85,
              flight.yaw, 0.88, 2.8, onFlat
            );
            decals.spawnMovementTrack(
              dragonRoot.position.x - rightX * 0.85, newSupport, dragonRoot.position.z - rightZ * 0.85,
              flight.yaw, 0.88, 2.8, onFlat
            );
          }

          if (audio.started && !audio.muted && audio.slideGain) {
            const slideVol = THREE.MathUtils.clamp((effSlide / 64) * 0.12, 0, 0.12);
            audio.slideGain.gain.setTargetAtTime(slideVol, audio.ctx.currentTime, 0.05);
          }

          if (flight.slideSpeed <= 4.0 && extSpeed <= 2.5) {
            flight.isSliding = false;
            flight.slideSpeed = 0.0;
          }
        }
        flight.pitch = THREE.MathUtils.lerp(flight.pitch, -0.05, safeDt * 8);
        flight.roll = THREE.MathUtils.lerp(flight.roll, -turnInput * 0.14, safeDt * 8);
      } else {
        if (audio.started && audio.slideGain) {
          audio.slideGain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.05);
        }

        flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, turnInput * 1.65 * agility, safeDt * 8);
        flight.yaw += flight.yawRate * safeDt;

        const targetGroundSpd = moveInput * (keys.ShiftLeft || keys.ShiftRight ? 22.0 : 11.0) * spdMul;
        flight.speed = THREE.MathUtils.lerp(flight.speed, targetGroundSpd, safeDt * 6);

        const fwdX = Math.sin(flight.yaw);
        const fwdZ = Math.cos(flight.yaw);
        const moveVx = fwdX * flight.speed + flight.externalVelocity.x;
        const moveVz = fwdZ * flight.speed + flight.externalVelocity.z;
        dragonRoot.position.x += moveVx * safeDt;
        dragonRoot.position.z += moveVz * safeDt;

        // Yürüme sırasında yan duvar koruması
        tmpTotalVel.set(moveVx, 0, moveVz);
        const walkCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, false);
        if (walkCol && walkCol.collided) {
          flight.speed *= walkCol.speedScale;
        }

        const newSupport = mapManager.getLandingSupportHeight(
          dragonRoot.position.x,
          dragonRoot.position.y,
          dragonRoot.position.z
        );
        if (newSupport <= 0.1 || dragonRoot.position.y - (newSupport + 2.45) > 5.0) {
          triggerInstantTakeoff();
        } else {
          dragonRoot.position.y = THREE.MathUtils.lerp(dragonRoot.position.y, newSupport + 2.45, safeDt * 14);
          flight.vel.set(moveVx, 0, moveVz);

          if (Math.abs(flight.speed) > 1.2) {
            flight.stepTimer += safeDt * Math.abs(flight.speed) * 0.32;
            if (flight.stepTimer >= 1.0) {
              flight.stepTimer = 0;
              const onFlat = newSupport > 34 || Math.abs(newSupport - 2.45) < 0.35;
              decals.spawnMovementTrack(
                dragonRoot.position.x, newSupport, dragonRoot.position.z,
                flight.yaw, 1.35, 2.2, onFlat
              );
            }
          }
        }
        flight.pitch = THREE.MathUtils.lerp(flight.pitch, 0, safeDt * 10);
        flight.roll = THREE.MathUtils.lerp(flight.roll, 0, safeDt * 10);
      }
    } else {
      flight.isGrounded = false;
      flight.isSliding = false;
      flight.slideSpeed = 0.0;
      if (audio.started && audio.slideGain) {
        audio.slideGain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.05);
      }

      const turnInput = isLocked ? 0 : (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
      if (isLocked && flight.hoverMode) {
        // Çarpılma sırasında süzülmeden çıkıp kontrolsüzce dümdüz ileri uçar
        flight.hoverMode = false;
        flight.speed = Math.max(flight.speed, 34.0 * passiveSpd);
      }

      // Rüzgar 2: Kuadratik Frenleme (Flare) VEYA Akıcı ~120° Hortum Dönüşü → Pürüzsüz Hover Geçişi
      if (flight.flare.active) {
        flight.flare.timer += safeDt;
        const u = THREE.MathUtils.clamp(flight.flare.timer / flight.flare.duration, 0, 1);

        const groundBelow = Math.max(0.0, mapManager.getLandingSupportHeight(
          dragonRoot.position.x, dragonRoot.position.y, dragonRoot.position.z
        ));
        const nearSurfaceLift = dragonRoot.position.y - groundBelow < 18.0 ? 7.5 * (1.0 - u) : 2.2 * (1.0 - u);

        if (flight.flare.isTornadoSpin) {
          // Ease-out ~120° tek parça akıcı kavisli dönüş: sonunda hover duruşu (roll=0, pitch=0.04, hoverBlend=1) ile 0 sıçramalı birleşir!
          const easeOut = 1.0 - Math.pow(1.0 - u, 2.5);
          const curSpd = flight.flare.startSpeed * Math.pow(1.0 - u, 1.85);
          const sweepAngle = flight.flare.spinDir * flight.flare.spinAngle * easeOut;
          flight.yaw = flight.flare.spinStartYaw + sweepAngle;
          flight.yawRate = 0.0;
          flight.speed = curSpd;

          // Yatay momentumu yana kavisli bir savrulmayla toplar (dönüş yönünde zarif yay)
          const velYaw = flight.flare.spinStartYaw + sweepAngle * 0.55;
          flight.vel.set(
            Math.sin(velYaw) * curSpd,
            Math.max(nearSurfaceLift, flight.flare.dir.y * curSpd * 0.35 + nearSurfaceLift),
            Math.cos(velYaw) * curSpd
          );

          const arcEnv = Math.sin(u * Math.PI);
          const targetPitch = THREE.MathUtils.lerp(0.24 * arcEnv, 0.04, easeOut);
          const targetRoll = -flight.flare.spinDir * 0.68 * arcEnv * (1.0 - u * 0.25);
          flight.pitch = THREE.MathUtils.lerp(flight.pitch, targetPitch, 1.0 - Math.exp(-safeDt * 12.0));
          flight.roll = THREE.MathUtils.lerp(flight.roll, targetRoll, 1.0 - Math.exp(-safeDt * 12.0));
          flight.hoverBlend = THREE.MathUtils.smoothstep(u, 0.12, 1.0);
          visualState.wingFlareAmount = arcEnv * 0.85;
        } else {
          const curSpd = flight.flare.startSpeed * (1.0 - u) * (1.0 - u); // v(t) = v0 * (1 - u)^2

          flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, turnInput * 1.1 * agility, safeDt * 6);
          flight.yaw += flight.yawRate * safeDt;
          flight.speed = curSpd;

          flight.vel.set(
            flight.flare.dir.x * curSpd,
            Math.max(nearSurfaceLift, flight.flare.dir.y * curSpd * 0.45 + nearSurfaceLift),
            flight.flare.dir.z * curSpd
          );
          flight.pitch = THREE.MathUtils.lerp(flight.pitch, 0.3 * (1.0 - u * 0.5), safeDt * 9);
          flight.roll = THREE.MathUtils.lerp(flight.roll, 0, safeDt * 8);
          flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, u, safeDt * 8);
          visualState.wingFlareAmount = Math.sin(u * Math.PI);
        }

        if (u >= 1.0) {
          flight.flare.active = false;
          flight.flare.isTornadoSpin = false;
          flight.hoverMode = true;
          flight.hoverBlend = 1.0;
          flight.roll = 0.0;
          flight.speed = 0.0;
          flight.vel.set(0, 0, 0);
          visualState.wingFlareAmount = 0.0;
        }
      } else {
        visualState.wingFlareAmount = THREE.MathUtils.lerp(visualState.wingFlareAmount, 0.0, safeDt * 10);
        const targetHover = flight.hoverMode ? 1.0 : 0.0;
        flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, targetHover, safeDt * 4.5);

        // Aşırı hızda (ör. Şimşek Atılışı + Shift > 95 m/sn) ileri ivme keskin dönüşleri sınırlar (Sion ultisi gibi geniş/yuvarlak yaylar)
        const extremeSpeedT = flight.hoverMode ? 0.0 : THREE.MathUtils.clamp((flight.speed - 95.0) / 95.0, 0, 1);
        const extremeTurnScale = THREE.MathUtils.lerp(1.0, 0.30, extremeSpeedT);
        const extremeYawLerp = THREE.MathUtils.lerp(6.5 * agility, 2.2, extremeSpeedT);
        const extremePitchScale = THREE.MathUtils.lerp(1.0, 0.45, extremeSpeedT);

        const targetYawRate = turnInput * (flight.hoverMode ? 1.85 : 1.38) * agility * extremeTurnScale;
        flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, targetYawRate, safeDt * extremeYawLerp);
        flight.yaw += flight.yawRate * safeDt;

        const fwdX = Math.sin(flight.yaw);
        const fwdZ = Math.cos(flight.yaw);

        if (flight.hoverMode) {
          const fwdIn = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
          const vertIn = (keys.ShiftLeft || keys.ShiftRight ? 1 : 0) - (keys.ControlLeft || keys.ControlRight ? 1 : 0);
          const maxHSpd = HOVER_FORWARD_SPEED * spdMul;
          const targetVx = fwdX * fwdIn * maxHSpd;
          const targetVz = fwdZ * fwdIn * maxHSpd;
          const targetVy = vertIn * 22.0 * spdMul + Math.sin(elapsed * 2.2) * 0.65;

          flight.vel.x = THREE.MathUtils.lerp(flight.vel.x, targetVx, safeDt * 4.5);
          flight.vel.z = THREE.MathUtils.lerp(flight.vel.z, targetVz, safeDt * 4.5);
          flight.vel.y = THREE.MathUtils.lerp(flight.vel.y, targetVy, safeDt * 5.0);
          flight.speed = Math.hypot(flight.vel.x, flight.vel.z);

          // Hover sırasında dış rüzgara karşı hafif gövde eğimi
          const windBackDot = -(flight.externalVelocity.x * fwdX + flight.externalVelocity.z * fwdZ);
          const windLean = THREE.MathUtils.clamp(windBackDot * 0.012, -0.22, 0.22);
          flight.pitch = THREE.MathUtils.lerp(flight.pitch, fwdIn * 0.14 + windLean, safeDt * 5);
          flight.roll = THREE.MathUtils.lerp(flight.roll, -turnInput * 0.22, safeDt * 6);
        } else {
          const pitchIn = isLocked ? 0 : (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
          const maxPitch = (activeTheme && activeTheme.maxDivePitch ? activeTheme.maxDivePitch : 0.72) * THREE.MathUtils.lerp(1.0, 0.65, extremeSpeedT);
          const targetPitch = isLocked ? 0.0 : THREE.MathUtils.clamp(pitchIn * maxPitch, -maxPitch, 0.62);
          flight.pitch = THREE.MathUtils.lerp(
            flight.pitch,
            targetPitch,
            safeDt * (isLocked ? 4.5 : 4.2 * agility * extremePitchScale)
          );

          if (flight.speedOverride !== null && !isLocked) {
            flight.speed = flight.speedOverride;
          } else {
            const boost = flight.baseCruiseSpeed;
            const diveGain = -Math.sin(flight.pitch) * 24.0;
            const rawTarget = (boost + diveGain + (isLocked ? 0 : flight.flapBoost * 16.0)) * spdMul;
            const maxAirSpeed = Math.max(108.0, 108.0 * Math.min(3.5, spdMul));
            const targetSpeed = THREE.MathUtils.clamp(
              isLocked ? Math.max(34.0 * passiveSpd, rawTarget) : rawTarget,
              20.0,
              maxAirSpeed
            );
            flight.speed = THREE.MathUtils.lerp(flight.speed, targetSpeed, safeDt * 2.8);
          }

          const cosP = Math.cos(flight.pitch);
          flight.vel.x = fwdX * cosP * flight.speed;
          flight.vel.z = fwdZ * cosP * flight.speed;
          flight.vel.y = Math.sin(flight.pitch) * flight.speed;

          const rollLimit = THREE.MathUtils.lerp(0.56, 0.42, extremeSpeedT);
          const targetRoll = isLocked
            ? 0.0
            : THREE.MathUtils.clamp(-flight.yawRate * (0.34 / Math.sqrt(agility)), -rollLimit, rollLimit);
          flight.roll = THREE.MathUtils.lerp(
            flight.roll,
            targetRoll,
            safeDt * (isLocked ? 9.0 : THREE.MathUtils.lerp(5.5 * agility, 2.8, extremeSpeedT))
          );
        }
      }

      // v_toplam = v_oyuncu + v_dış + %300 aşırı hızda dahi tünellemeyi önleyen dinamik alt-adımlı (sub-step) taşıma
      tmpTotalVel.copy(flight.vel).add(flight.externalVelocity);
      const totalSpeed = tmpTotalVel.length();
      const frameDist = totalSpeed * safeDt;
      const subSteps = Math.min(10, Math.max(1, Math.ceil(frameDist / 1.15)));
      const stepDt = safeDt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        dragonRoot.position.addScaledVector(tmpTotalVel, stepDt);

        // Dik dağ yamacı / kaya duvarlarında açıyla orantılı hız kaybıyla akıcı sıyırma
        const airCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, false);
        if (airCol && airCol.collided) {
          flight.speed = Math.max(12.0, flight.speed * airCol.speedScale);
          if (flight.speedOverride !== null) {
            flight.speedOverride = Math.max(12.0, flight.speedOverride * airCol.speedScale);
          }
          flight.vel.multiplyScalar(airCol.speedScale);
          flight.externalVelocity.multiplyScalar(airCol.speedScale);
        }

        const postSupportY = mapManager.getLandingSupportHeight(
          dragonRoot.position.x,
          dragonRoot.position.y,
          dragonRoot.position.z
        );
        const minFloor = Math.max(2.6, postSupportY + 2.45);

        if (dragonRoot.position.y <= minFloor) {
          if (!flight.hoverMode && !flight.flare.active && flight.takeoffGrace <= 0 && postSupportY > 0.1 && tmpTotalVel.y <= 3.5) {
            const horizSpeed = Math.hypot(tmpTotalVel.x, tmpTotalVel.z);
            enterGroundContact(postSupportY, horizSpeed);
            break;
          } else {
            dragonRoot.position.y = minFloor;
            if (flight.vel.y < 0) flight.vel.y = 0;
            if (flight.externalVelocity.y < 0) flight.externalVelocity.y = 0;
            if (flight.pitch < 0) flight.pitch *= 0.5;
          }
        }
      }

      if (dragonRoot.position.y > bounds.maxY) {
        dragonRoot.position.y = bounds.maxY;
        if (flight.vel.y > 0) flight.vel.y = 0;
      }
    }

    dragonRoot.position.x = THREE.MathUtils.clamp(dragonRoot.position.x, bounds.minX, bounds.maxX);
    dragonRoot.position.z = THREE.MathUtils.clamp(dragonRoot.position.z, bounds.minZ, bounds.maxZ);

    // Dış rüzgar türbülansı (yalpalama + beyaz hava çizgileri)
    const turbAmp = THREE.MathUtils.clamp(extSpeed / 22.0, 0, 1);
    const turbRoll = turbAmp > 0.04 ? Math.sin(elapsed * 22.0) * 0.11 * turbAmp : 0.0;
    const turbPitch = turbAmp > 0.04 ? Math.cos(elapsed * 18.0) * 0.055 * turbAmp : 0.0;

    if (turbAmp > 0.06) {
      windStreakGroup.visible = true;
      for (let i = 0; i < windStreaks.length; i++) {
        const ws = windStreaks[i];
        ws.offset -= safeDt * (24.0 + extSpeed * 1.4);
        if (ws.offset < -5.5) ws.offset = 5.5;
        ws.mesh.position.z = ws.offset;
        ws.mat.opacity = turbAmp * 0.48;
      }
    } else {
      windStreakGroup.visible = false;
    }

    const shockJitterRoll = isLocked ? Math.sin(elapsed * 42.0) * 0.065 : 0.0;
    const shockJitterPitch = isLocked ? Math.cos(elapsed * 36.0) * 0.03 : 0.0;

    dragonRoot.rotation.order = 'YXZ';
    dragonRoot.rotation.y = flight.yaw;
    dragonRoot.rotation.x = -flight.pitch + turbPitch + shockJitterPitch;
    dragonRoot.rotation.z = flight.roll + turbRoll + shockJitterRoll;
    // Dikey uçuş (Hover) duruşu + Savaşçı İki Ayaklı Ejderha dik duruşu + Gerçek Okçu Yan Duruşu!
    // YXZ sırası KRİTİK: Önce dünya dikey ekseni (Y) etrafında yan okçu duruşuna döner, sonra X ile dikleşir!
    rig.model.rotation.order = 'YXZ';
    const isBipedal = Boolean(activeTheme && activeTheme.bipedalWarrior);
    const fbPullTorso = THREE.MathUtils.clamp(visualState.fireBowPull || 0.0, 0, 1);
    const fbRelTorso = visualState.fireBowReleaseTimer > 0
      ? Math.sin((visualState.fireBowReleaseTimer / 0.28) * Math.PI) * 0.75
      : 0.0;
    const bowStance = Math.max(fbPullTorso, fbRelTorso);

    // Yerde yürürken tüm ejderhalar dört ayak üstünde doğal yatay durur; dik duruş yalnızca havada hover veya Alev Oku içindir
    const uprightBlend = flight.hoverBlend;
    const baseUprightX = -uprightBlend * (isBipedal ? 0.88 : 0.76);
    // Okçu duruşunda gövde neredeyse dimdik (-1.22 rad) durur ki kollar tam yatay omuz hattında yay çeksin!
    rig.model.rotation.x = THREE.MathUtils.lerp(baseUprightX, -1.22, bowStance);

    const spReadyTorso = THREE.MathUtils.clamp(visualState.spearReadyPose || 0.0, 0, 1);
    const spThrowTwist = visualState.spearThrowTimer > 0
      ? Math.sin((visualState.spearThrowTimer / 0.36) * Math.PI) * 0.34
      : 0.0;
    // Okçu yan duruşu (Simetrik) + Yalnızca Sağ Tık (zoom/nişan) basılıyken fare takibi (serbest bakışta gövde sabit kalır, ok incelenebilir!)
    const bowAimActive = Boolean(aimState.isZooming);
    const bowAimYawFollow = bowStance * (bowAimActive ? (aimState.currentYaw || 0.0) : 0.0);
    const targetModelY = -spReadyTorso * 0.24 + spThrowTwist - bowStance * 1.50 + bowAimYawFollow;
    rig.model.rotation.y = THREE.MathUtils.lerp(
      rig.model.rotation.y,
      targetModelY,
      1.0 - Math.exp(-safeDt * 18.0)
    );

    // --- KANAT, BOYUN, KAFA (NİŞAN DAHİL), ÇENE VE KUYRUK ANİMASYONU ---
    const isGrounded = flight.mode === 'grounded';
    const isHovering = flight.hoverMode && !isGrounded;
    const windFlapBoost = isHovering ? turbAmp * 1.8 : 0.0;
    const flapFreq = isGrounded
      ? 0.5
      : (isHovering ? 5.2 + windFlapBoost : (flight.pitch > 0.12 || keys.ShiftLeft || flight.flapBoost > 0.1 ? 4.4 : 2.1));
    flight.wingPhase += safeDt * flapFreq;

    if (
      !isGrounded &&
      Math.sin(flight.wingPhase) > 0.94 &&
      flight.flapCooldown <= 0 &&
      visualState.wingFoldAmount < 0.4 &&
      !flight.flare.active &&
      (isHovering || flight.pitch > 0.1 || keys.ShiftLeft || flight.flapBoost > 0.1)
    ) {
      flight.flapCooldown = 0.42;
      playWingFlap(isHovering ? 0.72 : 0.95);
    }

    const fold = THREE.MathUtils.clamp(visualState.wingFoldAmount, 0, 1);
    const bounce = visualState.wingBurstBounce;
    const flareSpread = THREE.MathUtils.clamp(visualState.wingFlareAmount, 0, 1);
    // Aşırı hızda kanatlar aerodinamik olarak geriye/süzülme pozisyonuna sabitlenir (doğal olmayan hızlı çırpmayı engeller)
    const highSpeedWingTuck = isGrounded ? 0.0 : THREE.MathUtils.clamp((flight.speed - 98.0) / 55.0, 0, 1);
    const flapAmp =
      (isGrounded ? 0.04 : (isHovering ? 0.68 : (flight.pitch > 0.1 || keys.ShiftLeft || flight.flapBoost > 0.1 ? 0.48 : 0.24))) *
      (1.0 - fold * 0.78) *
      (1.0 - flareSpread * 0.65) *
      (1.0 - highSpeedWingTuck * 0.82);
    const flapAngle = Math.sin(flight.wingPhase) * flapAmp;
    const microBank = isGrounded ? 0 : flight.roll * 0.24;

    const hoverWingPitch = flight.hoverBlend * 0.32;
    let baseLx = hoverWingPitch, baseLy = -0.06, baseLz = 0.14 + flapAngle - microBank;
    let baseRx = hoverWingPitch, baseRy = 0.06, baseRz = -0.14 - flapAngle - microBank;
    let baseLOutZ = -0.12 + Math.sin(flight.wingPhase - 0.55) * flapAmp * 0.65;
    let baseROutZ = 0.12 - Math.sin(flight.wingPhase - 0.55) * flapAmp * 0.65;

    if (isGrounded && flight.isSliding) {
      baseLx = 0.08; baseLy = -0.22; baseLz = 0.34;
      baseRx = 0.08; baseRy = 0.22; baseRz = -0.34;
      baseLOutZ = -0.3; baseROutZ = 0.3;
    } else if (isGrounded) {
      baseLx = 0.18; baseLy = -0.52; baseLz = 0.85;
      baseRx = 0.18; baseRy = 0.52; baseRz = -0.85;
      baseLOutZ = -1.15; baseROutZ = 1.15;
    } else if (flareSpread > 0.02) {
      // Frenleme (flare) anında kanatları rüzgara karşı genişçe aç
      baseLx = THREE.MathUtils.lerp(baseLx, -0.35, flareSpread);
      baseRx = THREE.MathUtils.lerp(baseRx, -0.35, flareSpread);
      baseLy = THREE.MathUtils.lerp(baseLy, 0.28, flareSpread);
      baseRy = THREE.MathUtils.lerp(baseRy, -0.28, flareSpread);
      baseLz = THREE.MathUtils.lerp(baseLz, -0.15, flareSpread);
      baseRz = THREE.MathUtils.lerp(baseRz, 0.15, flareSpread);
    }

    const foldJitter = fold > 0.96 ? Math.sin(elapsed * 34) * 0.035 : 0.0;
    rig.leftWingPivot.rotation.set(
      THREE.MathUtils.lerp(baseLx, 0.24, fold),
      THREE.MathUtils.lerp(baseLy, -0.78, fold) + bounce * 0.24,
      THREE.MathUtils.lerp(baseLz, 1.05, fold) + foldJitter - bounce * 0.38
    );
    rig.rightWingPivot.rotation.set(
      THREE.MathUtils.lerp(baseRx, 0.24, fold),
      THREE.MathUtils.lerp(baseRy, 0.78, fold) - bounce * 0.24,
      THREE.MathUtils.lerp(baseRz, -1.05, fold) - foldJitter + bounce * 0.38
    );
    rig.leftWingOuter.rotation.z = THREE.MathUtils.lerp(baseLOutZ, -1.35, fold) + bounce * 0.3;
    rig.rightWingOuter.rotation.z = THREE.MathUtils.lerp(baseROutZ, 1.35, fold) - bounce * 0.3;

    // --- DOĞAL BOYUN VE KAFA NİŞAN MATEMATİĞİ ---
    const targetAimBlend = aimState.active ? 1.0 : 0.0;
    aimState.blend = THREE.MathUtils.lerp(aimState.blend, targetAimBlend, 1.0 - Math.exp(-safeDt * 11.0));

    const clampedAimYaw = THREE.MathUtils.clamp(aimState.targetYaw, -AIM_LIMITS.maxYaw, AIM_LIMITS.maxYaw);
    const clampedAimPitch = THREE.MathUtils.clamp(
      aimState.targetPitch,
      AIM_LIMITS.maxPitchDown,
      AIM_LIMITS.maxPitchUp
    );
    const goalYaw = aimState.active ? clampedAimYaw : 0.0;
    const goalPitch = aimState.active ? clampedAimPitch : 0.0;
    const neckFollowRate = 1.0 - Math.exp(-safeDt * (aimState.active ? 14.0 : 8.5));
    aimState.currentYaw = THREE.MathUtils.lerp(aimState.currentYaw, goalYaw, neckFollowRate);
    aimState.currentPitch = THREE.MathUtils.lerp(aimState.currentPitch, goalPitch, neckFollowRate);

    const idleNeckYaw = isGrounded ? Math.sin(elapsed * 1.3) * 0.06 : (isHovering ? flight.yawRate * 0.08 : 0);
    let spitPulse = 0;
    if (visualState.spitAnimTimer > 0) {
      visualState.spitAnimTimer = Math.max(0, visualState.spitAnimTimer - safeDt);
      spitPulse = Math.sin((visualState.spitAnimTimer / 0.36) * Math.PI);
    }
    // Buz 1 (Adula Buzul Kılıcı): Kılıç oluşma -> gerilme -> savurma fazıyla %100 senkron boyun + kafa hareketi!
    const frostSwingYaw = visualState.frostHeadYaw || 0.0;
    const frostSwingPitch = visualState.frostHeadPitch || 0.0;
    const frostSwingRoll = visualState.frostHeadRoll || 0.0;
    const tuck = THREE.MathUtils.clamp(visualState.neckTuckAmount, 0, 1);
    const ab = aimState.blend;

    const baseNeckPitch = [
      THREE.MathUtils.lerp(-0.12, 0.28, flight.hoverBlend) + spitPulse * 0.14 - tuck * 0.24,
      THREE.MathUtils.lerp(0.1, 0.34, flight.hoverBlend) - spitPulse * 0.18 + tuck * 0.28,
      THREE.MathUtils.lerp(0.05, 0.22, flight.hoverBlend) - spitPulse * 0.1 + tuck * 0.14
    ];

    // Gövde okçu duruşunda -1.50 rad yana döndüğünde, boyun + kafa ters yöne (+1.42 rad) dönerek omzunun üzerinden TAM HEDEFE bakar!
    // Gövde zaten aimState.currentYaw ile döndüğü için okçu duruşunda kafa ekstra çift dönmez (1 - bowStance)
    const bowNeckCompYaw = bowStance * 1.42;
    const headAimYawEff = aimState.currentYaw * (1.0 - bowStance);
    rig.neckSegments[0].position.z = 2.25 + spitPulse * 0.65 - tuck * 0.42 + bounce * 0.55;
    for (let i = 0; i < 3; i++) {
      const w = NECK_AIM_WEIGHTS[i];
      const segPitch = baseNeckPitch[i] * (1.0 - ab * 0.85) + (-aimState.currentPitch * w) + frostSwingPitch * w;
      const segYaw = idleNeckYaw * (1.0 - ab) + headAimYawEff * w + frostSwingYaw * (0.24 + i * 0.10) + bowNeckCompYaw * (0.22 + i * 0.08);
      rig.neckSegments[i].rotation.x = segPitch;
      rig.neckSegments[i].rotation.y = THREE.MathUtils.lerp(rig.neckSegments[i].rotation.y, segYaw, 1.0 - Math.exp(-safeDt * 20.0));
    }

    rig.headGroup.rotation.y = headAimYawEff * HEAD_AIM_WEIGHT + frostSwingYaw * 0.46 + bowNeckCompYaw * 0.42;
    rig.headGroup.rotation.x = -aimState.currentPitch * HEAD_AIM_WEIGHT + frostSwingPitch * 0.45;
    rig.headGroup.rotation.z = -aimState.currentYaw * 0.12 * ab + frostSwingRoll;

    const targetJaw = Math.max(
      visualState.jawOpenTarget,
      spitPulse > 0.05 ? 0.62 * spitPulse : 0.08 + Math.sin(elapsed * 2.5) * 0.04
    );
    rig.jawPivot.rotation.x = THREE.MathUtils.lerp(rig.jawPivot.rotation.x, targetJaw, safeDt * 12.0);

    const tailCurl = THREE.MathUtils.clamp(visualState.tailCurlAmount, 0, 1);
    const hoverTailDroop = flight.hoverBlend * 0.048;
    rig.tailSegments.forEach((seg, idx) => {
      seg.rotation.y = Math.sin(elapsed * 3.2 - idx * 0.38) * (0.065 * (1 - tailCurl * 0.5)) + flight.yawRate * 0.03;
      seg.rotation.x = Math.cos(elapsed * 2.4 - idx * 0.3) * 0.03 - tailCurl * 0.095 - hoverTailDroop;
    });

    if (isGrounded && flight.isSliding) {
      rig.frontLeftLeg.rotation.x = -0.32;
      rig.frontRightLeg.rotation.x = -0.32;
      rig.backLeftLeg.rotation.x = -0.25;
      rig.backRightLeg.rotation.x = -0.25;
    } else {
      const airLegPitch = THREE.MathUtils.lerp(0.62, -0.36, flight.hoverBlend);
      const legPitch = isGrounded ? Math.sin(elapsed * Math.abs(flight.speed) * 0.7) * 0.32 : airLegPitch;
      rig.frontLeftLeg.rotation.x = legPitch;
      rig.frontRightLeg.rotation.x = isGrounded ? -legPitch : legPitch;
      rig.backLeftLeg.rotation.x = isGrounded ? -legPitch : legPitch;
      rig.backRightLeg.rotation.x = legPitch;
    }

    // Yıldırım 4 (Büyük Şimşek Mızrağı):
    // 1) Dolumda ön pençeler göğüste birleşip açılır (spearHoldAmount / spearSpreadAmount)
    // 2) Fullenince cirit atma pozisyonu (spearReadyPose): Sağ kol yukarı-geriye kurulur, sol kol hedefe uzanır!
    // 3) Atış anında (spearThrowTimer): Sağ kol hızla ileri-aşağı savrulup fırlatma hareketi yapar!
    if (visualState.spearThrowTimer > 0) {
      visualState.spearThrowTimer = Math.max(0, visualState.spearThrowTimer - safeDt);
    }
    const spHold = THREE.MathUtils.clamp(visualState.spearHoldAmount || 0.0, 0, 1);
    const spSpread = THREE.MathUtils.clamp(visualState.spearSpreadAmount || 0.0, 0, 1);
    const spReady = THREE.MathUtils.clamp(visualState.spearReadyPose || 0.0, 0, 1);
    const spThrowProg = visualState.spearThrowTimer > 0 ? 1.0 - visualState.spearThrowTimer / 0.36 : 0.0;
    const spThrowEnv = visualState.spearThrowTimer > 0 ? Math.sin(spThrowProg * Math.PI) : 0.0;
    const wsPhase = visualState.windSlashPhase || 0;
    const wsProg = THREE.MathUtils.clamp(visualState.windSlashProgress || 0.0, 0, 1);
    const shX = isBipedal ? 1.48 : 0.82;
    const shY = isBipedal ? 0.38 : -0.45;
    const shZ = isBipedal ? 1.62 : 1.25;

    if (isBipedal) {
      rig.backLeftLeg.position.set(-1.02, -0.48, -1.75);
      rig.backRightLeg.position.set(1.02, -0.48, -1.75);
    } else {
      rig.backLeftLeg.position.set(-0.88, -0.45, -2.25);
      rig.backRightLeg.position.set(0.88, -0.45, -2.25);
    }

    const fbPull = THREE.MathUtils.clamp(visualState.fireBowPull || 0.0, 0, 1);
    if (visualState.fireBowReleaseTimer > 0) {
      visualState.fireBowReleaseTimer = Math.max(0, visualState.fireBowReleaseTimer - safeDt);
    }
    const fbRel = visualState.fireBowReleaseTimer > 0 ? Math.sin((visualState.fireBowReleaseTimer / 0.28) * Math.PI) : 0.0;
    const leftElbow = rig.frontLeftLeg.userData.elbow;
    const rightElbow = rig.frontRightLeg.userData.elbow;
    const leftWrist = rig.frontLeftLeg.userData.wrist;
    const rightWrist = rig.frontRightLeg.userData.wrist;

    if (fbPull > 0.01 || fbRel > 0.01) {
      // SUKUNA FUGA GERÇEK YAN OKÇU DURUŞU!
      // Gövde YXZ sırasıyla +1.30 rad (~75°) yan dönüp -1.22 rad dikleştiğinde:
      // - frontLeftLeg (-X omuz): TAM HEDEF YÖNÜNE (+Z) bakar! Omuzdan hedefe dümdüz uzanan YAY TUTAN ÖN KOL!
      // - frontRightLeg (+X omuz): TAM GERİYE (-Z) bakar! Omuzdan yana açılıp dirsekten bükülerek çene/omuz hizasından KİRİŞ ÇEKEN ARKA KOL!
      // Böylece (drawHand -> frontHand) vektörü DOĞRUDAN 0° HEDEF DOĞRULTUSUNA (+Z) oturur!
      const p = Math.max(fbPull, fbRel * 0.7);
      const aimPitchOffset = aimState.isZooming ? THREE.MathUtils.clamp(aimState.currentPitch || 0.0, -0.55, 0.55) : 0.0;

      // Saldırı anında kolları belirgin okçu oranına hafifçe uzat
      const bowArmScale = THREE.MathUtils.lerp(1.32, 1.56, p);
      rig.frontLeftLeg.scale.set(1.26, bowArmScale, 1.26);
      rig.frontRightLeg.scale.set(1.26, bowArmScale, 1.26);

      // 1) ÖN KOL (frontRightLeg, +X omuz -> TAM HEDEF +Z'ye dümdüz uzanır!)
      rig.frontRightLeg.position.set(
        THREE.MathUtils.lerp(shX, 1.58, p),
        THREE.MathUtils.lerp(shY, 0.08, p),
        THREE.MathUtils.lerp(shZ, 1.85, p)
      );
      rig.frontRightLeg.rotation.set(
        THREE.MathUtils.lerp(0.0, -0.14 - aimPitchOffset * 1.05, p),
        THREE.MathUtils.lerp(0.0, 0.06, p),
        THREE.MathUtils.lerp(-0.1, 1.56, p)
      );
      if (rightElbow) rightElbow.rotation.set(0.0, 0.0, 0.0);
      if (rightWrist) rightWrist.rotation.set(0.0, 0.0, THREE.MathUtils.lerp(0.0, -0.32, p));

      // 2) ARKA KİRİŞ ÇEKEN KOL (frontLeftLeg, -X omuz -> geriye açılıp dirsekten keskin bükülerek çene/göğüs hizasında ok kuyruğunu tutar!)
      rig.frontLeftLeg.position.set(
        THREE.MathUtils.lerp(-shX, -1.42, p),
        THREE.MathUtils.lerp(shY, 0.05, p),
        THREE.MathUtils.lerp(shZ, 1.82, p)
      );
      const drawPull = 0.25 + fbPull * 0.75;
      rig.frontLeftLeg.rotation.set(
        THREE.MathUtils.lerp(0.0, -0.16 - aimPitchOffset * 0.55, p),
        THREE.MathUtils.lerp(0.0, -0.14 - drawPull * 0.22 - fbRel * 0.38, p),
        THREE.MathUtils.lerp(0.1, -1.28 - drawPull * 0.22 - fbRel * 0.3, p)
      );
      if (leftElbow) {
        leftElbow.rotation.set(
          THREE.MathUtils.lerp(0.0, -0.12, p),
          THREE.MathUtils.lerp(0.0, 0.18, p),
          THREE.MathUtils.lerp(0.0, 2.52 - drawPull * 0.25 - fbRel * 0.95, p)
        );
      }
      if (leftWrist) leftWrist.rotation.set(0.0, 0.0, THREE.MathUtils.lerp(0.0, -0.45, p));
    } else {
      if (isBipedal) {
        rig.frontLeftLeg.scale.set(1.26, 1.32, 1.26);
        rig.frontRightLeg.scale.set(1.26, 1.32, 1.26);
      }
      if (leftElbow) leftElbow.rotation.set(0, 0, 0);
      if (rightElbow) rightElbow.rotation.set(0, 0, 0);
      if (leftWrist) leftWrist.rotation.set(0, 0, 0);
      if (rightWrist) rightWrist.rotation.set(0, 0, 0);
    }

    if (fbPull > 0.01 || fbRel > 0.01) {
      // Yay pozu yukarıda uygulandı
    } else if (wsPhase === 1) {
      // Aşama 1 (İaijutsu Sağdan Kına Yerleşme): Sağ el sağ beldeki kını kavrar, sol el kabzaya uzanır (0 içe girme!)
      rig.frontRightLeg.position.set(
        THREE.MathUtils.lerp(shX, 1.62, wsProg),
        THREE.MathUtils.lerp(shY, 0.12, wsProg),
        THREE.MathUtils.lerp(shZ, 1.35, wsProg)
      );
      rig.frontRightLeg.rotation.set(
        THREE.MathUtils.lerp(0.1, 0.42, wsProg),
        0,
        THREE.MathUtils.lerp(-0.15, 0.22, wsProg)
      );
      rig.frontLeftLeg.position.set(
        THREE.MathUtils.lerp(-shX, -1.32, wsProg),
        THREE.MathUtils.lerp(shY, -0.18, wsProg),
        THREE.MathUtils.lerp(shZ, 1.48, wsProg)
      );
      rig.frontLeftLeg.rotation.set(
        THREE.MathUtils.lerp(0.1, 0.36, wsProg),
        0,
        THREE.MathUtils.lerp(0.15, 0.68, wsProg)
      );
    } else if (wsPhase === 2) {
      // Aşama 2 (Sağ Kında 3 Aşamalı Enerji Biriktirme): İki el gövdenin önünde kın & kabzada kilitli
      const tension = wsProg * 0.12;
      rig.frontRightLeg.position.set(1.62, 0.12 - tension * 0.4, 1.35);
      rig.frontRightLeg.rotation.set(0.42 + tension, 0, 0.22);
      rig.frontLeftLeg.position.set(-1.28, -0.22 - tension * 0.3, 1.48);
      rig.frontLeftLeg.rotation.set(0.36 + tension, 0, 0.72);
    } else if (wsPhase === 3) {
      // Aşama 3 (Sağdan Aşağıdan Yukarıya Çekip Kesme!): Sağ el belde kında kalır, sol kol dışarıdan sol-yukarıya savrulur!
      const draw = THREE.MathUtils.smoothstep(wsProg, 0.0, 0.58);
      rig.frontRightLeg.position.set(1.66, 0.18, 1.25);
      rig.frontRightLeg.rotation.set(0.48, 0, 0.28);
      rig.frontLeftLeg.position.set(
        THREE.MathUtils.lerp(-1.28, -1.72, draw),
        THREE.MathUtils.lerp(-0.22, -0.05, draw),
        THREE.MathUtils.lerp(1.48, 1.88, draw)
      );
      rig.frontLeftLeg.rotation.set(
        THREE.MathUtils.lerp(0.36, -1.18, draw),
        0,
        THREE.MathUtils.lerp(0.72, -0.48, draw)
      );
    } else if (spThrowEnv > 0.005) {
      // Hızlı cirit fırlatma savurma hareketi (dış omuzdan ileri-aşağı kırbaç!)
      const whip = THREE.MathUtils.smoothstep(spThrowProg, 0.0, 0.55);
      rig.frontRightLeg.position.set(
        THREE.MathUtils.lerp(shX + 0.12, shX - 0.1, whip),
        THREE.MathUtils.lerp(shY + 0.35, shY - 0.15, whip),
        THREE.MathUtils.lerp(shZ - 0.35, shZ + 0.55, whip)
      );
      rig.frontRightLeg.rotation.set(
        THREE.MathUtils.lerp(-2.55, -0.55, whip),
        0,
        THREE.MathUtils.lerp(-0.48, 0.2, whip)
      );
      rig.frontLeftLeg.position.set(-shX, shY, THREE.MathUtils.lerp(shZ + 0.35, shZ - 0.25, whip));
      rig.frontLeftLeg.rotation.set(THREE.MathUtils.lerp(-1.42, 0.35, whip), 0, 0.38);
    } else if (spReady > 0.005) {
      // Referans cirit duruşu: Sağ kol dış omuzdan yukarı-geriye kurulu, sol kol ileri hedefi gösterir!
      rig.frontRightLeg.position.set(
        THREE.MathUtils.lerp(shX, shX + 0.12, spReady),
        THREE.MathUtils.lerp(shY, shY + 0.38, spReady),
        THREE.MathUtils.lerp(shZ, shZ - 0.35, spReady)
      );
      rig.frontRightLeg.rotation.set(
        THREE.MathUtils.lerp(-1.24, -2.55, spReady),
        0,
        THREE.MathUtils.lerp(-0.2, -0.52, spReady)
      );
      rig.frontLeftLeg.position.set(-shX, shY + 0.08 * spReady, THREE.MathUtils.lerp(shZ, shZ + 0.38, spReady));
      rig.frontLeftLeg.rotation.set(
        THREE.MathUtils.lerp(-1.24, -1.48, spReady),
        0,
        THREE.MathUtils.lerp(0.2, 0.28, spReady)
      );
    } else if (spHold > 0.005) {
      const targetX = THREE.MathUtils.lerp(0.65, shX + 0.08, spSpread);
      const targetZ = THREE.MathUtils.lerp(shZ, shZ + 0.45, spHold);
      const targetRotZ = THREE.MathUtils.lerp(0.45, -0.35, spSpread);
      rig.frontLeftLeg.position.set(THREE.MathUtils.lerp(-shX, -targetX, spHold), shY, targetZ);
      rig.frontRightLeg.position.set(THREE.MathUtils.lerp(shX, targetX, spHold), shY, targetZ);
      rig.frontLeftLeg.rotation.x = THREE.MathUtils.lerp(rig.frontLeftLeg.rotation.x, -1.24, spHold);
      rig.frontRightLeg.rotation.x = THREE.MathUtils.lerp(rig.frontRightLeg.rotation.x, -1.24, spHold);
      rig.frontLeftLeg.rotation.z = targetRotZ * spHold;
      rig.frontRightLeg.rotation.z = -targetRotZ * spHold;
    } else {
      rig.frontLeftLeg.position.set(-shX, shY, shZ);
      rig.frontRightLeg.position.set(shX, shY, shZ);
      rig.frontLeftLeg.rotation.z = isBipedal ? 0.24 : 0;
      rig.frontRightLeg.rotation.z = isBipedal ? -0.24 : 0;
    }

    // --- GÖVDE VE GÖĞÜS PARILTI KATMANI (Yalnızca yetenek şarjında parlar; gece/karanlıkta yapay gövde parlaması yok) ---
    const targetBodyGlow = visualState.bodyGlowIntensity;
    smoothBodyGlow = THREE.MathUtils.lerp(smoothBodyGlow, targetBodyGlow, safeDt * 7.5);

    if (smoothBodyGlow > 0.01 && activeTheme) {
      if (visualState.bodyGlowColor !== null) {
        finalGlowCol.setHex(visualState.bodyGlowColor);
      } else {
        glowColorA.setHex(activeTheme.glowColorLow || activeTheme.wingSubsurface);
        glowColorB.setHex(activeTheme.glowColorHigh || activeTheme.eyeColor);
        finalGlowCol.copy(glowColorA).lerp(glowColorB, Math.min(1, smoothBodyGlow));
      }
      dragonCoreMat.emissive.copy(finalGlowCol);
      dragonCoreMat.emissiveIntensity = smoothBodyGlow * 1.25;
      dragonChestPlateMat.emissive.copy(finalGlowCol);
      dragonChestPlateMat.emissiveIntensity = smoothBodyGlow * 1.55;
      magmaGapMat.emissive.copy(finalGlowCol);
      magmaGapMat.emissiveIntensity = smoothBodyGlow * 3.1;
    } else {
      dragonCoreMat.emissiveIntensity = 0;
      dragonChestPlateMat.emissiveIntensity = 0;
      magmaGapMat.emissiveIntensity = 0;
    }

    if (rig.chestCore.visible) {
      const cEmissive = Math.max(visualState.chestEmissive, 0.06);
      if (visualState.chestEmissiveColor !== null) {
        chestCoreMat.emissive.setHex(visualState.chestEmissiveColor);
      }
      chestCoreMat.emissiveIntensity = cEmissive * 2.4;
      wingMembraneUniforms.uGlowBoost.value =
        (activeTheme ? activeTheme.wingGlowBoost || 0 : 0) + visualState.chestEmissive * 0.28;
    } else if (activeTheme) {
      wingMembraneUniforms.uGlowBoost.value = activeTheme.wingGlowBoost || 0;
    }

    // Aşama 4 & 6: Kanat zar SSS güneş yönü + gece/karanlık doğal ışık seviyesi + özgün element parça animasyonları
    const targetWingLight = envState.isNight ? 0.34 : 1.0;
    wingMembraneUniforms.uLightLevel.value = THREE.MathUtils.lerp(
      wingMembraneUniforms.uLightLevel.value,
      targetWingLight,
      safeDt * 4.0
    );
    wingMembraneUniforms.uTime.value = elapsed;
    wingMembraneUniforms.uSunDir.value.copy(envState.sunDir);
    morphKits.update(elapsed, activeDragonId, flight.speed);

    // Kanat ucu 3D rüzgar izi şeritleri (hıza bağlı genişleyen Contrail Ribbon)
    dragonRoot.updateMatrixWorld(true);
    rig.leftWingTip.getWorldPosition(tmpLTip);
    rig.rightWingTip.getWorldPosition(tmpRTip);
    const speedFactor = isGrounded ? 0.0 : THREE.MathUtils.clamp((flight.speed - 14.0) / 62.0, 0.0, 1.35);
    const ribbonOpacity = isGrounded ? 0.0 : THREE.MathUtils.clamp(speedFactor * 0.56, 0.0, 0.58);
    const upOffsetX = Math.sin(flight.roll) * 0.5;
    const upOffsetY = Math.cos(flight.roll);

    [
      [leftTrail, tmpLTip],
      [rightTrail, tmpRTip]
    ].forEach(([tr, pt]) => {
      if (!tr.initialized) {
        for (let i = 0; i < tr.maxPts; i++) {
          tr.history[i].copy(pt);
        }
        tr.initialized = true;
      } else {
        for (let i = tr.maxPts - 1; i > 0; i--) {
          tr.history[i].copy(tr.history[i - 1]);
        }
        tr.history[0].copy(pt);
      }

      const maxHalfW = 0.14 + speedFactor * 0.42;
      for (let i = 0; i < tr.maxPts; i++) {
        const t = i / (tr.maxPts - 1);
        const w = maxHalfW * (0.28 + Math.sin(Math.min(1.0, t * 3.5) * Math.PI * 0.5) * 0.72) * (1.0 - t * 0.78);
        const h = tr.history[i];
        const o = i * 6;
        tr.positions[o] = h.x - upOffsetX * w;
        tr.positions[o + 1] = h.y - upOffsetY * w;
        tr.positions[o + 2] = h.z;
        tr.positions[o + 3] = h.x + upOffsetX * w;
        tr.positions[o + 4] = h.y + upOffsetY * w;
        tr.positions[o + 5] = h.z;
      }
      tr.geo.attributes.position.needsUpdate = true;
      tr.uniforms.uOpacity.value = ribbonOpacity;
      tr.uniforms.uTime.value = elapsed;
    });
  }

  return {
    dragonRoot,
    rig,
    extraGroup,
    mouthAnchor,
    mouthChargeCore,
    mouthLight,
    flight,
    aimState,
    visualState,
    getActiveDragonId: () => activeDragonId,
    getActiveTheme: () => activeTheme,
    getBowHandWorldPositions(frontOut, drawOut) {
      dragonRoot.updateMatrixWorld(true);
      // Simetrik yan okçu duruşunda frontRightLeg (+X) TAM HEDEF (+Z) yönündeki ön el, frontLeftLeg (-X) gerideki çeken el!
      const frontHand = rig.frontRightLeg && rig.frontRightLeg.userData.handAnchor;
      const drawHand = rig.frontLeftLeg && rig.frontLeftLeg.userData.handAnchor;
      if (frontHand && frontOut) frontHand.getWorldPosition(frontOut);
      if (drawHand && drawOut) drawHand.getWorldPosition(drawOut);
    },
    applyTheme,
    applyExternalImpulse,
    triggerWindFlare,
    triggerWindTornadoSpin,
    resetVisualState,
    resetPositionToMapSpawn,
    renderStaticDragonShowcase,
    triggerInstantTakeoff,
    tryCloseRangeLanding,
    updateDragon
  };
}

/**
 * Çok Oyunculu (Multiplayer) için uzak arkadaşların gerçek 3D ejderha gövdesi:
 * Sıfır dinamik PointLight, tam pul/zırh/kanat zarı SSS, 5 element morph desteği ve akıcı 60 FPS interpolasyon!
 */
export function createRemoteDragonAvatar(scene) {
  const metalMaps = getDragonMetalSurfaceMaps();
  const hornMaps = getDragonHornSurfaceMaps();
  const initRemoteTex = createDragonScaleTextures('default-init', {
    bg: '#4e0c12',
    scaleCenter: '#aa1e28',
    scaleMid: '#620e15',
    scaleEdge: '#d4a342',
    roughBg: '#999999',
    roughScale: '#505050'
  });

  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: initRemoteTex.diffuse,
    normalMap: initRemoteTex.normal,
    roughnessMap: initRemoteTex.roughness,
    roughness: 0.48,
    metalness: 0.24,
    normalScale: new THREE.Vector2(1.05, 1.05),
    envMapIntensity: 1.25
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: initRemoteTex.diffuse,
    normalMap: initRemoteTex.normal,
    roughnessMap: initRemoteTex.roughness,
    roughness: 0.46,
    metalness: 0.26,
    normalScale: new THREE.Vector2(1.05, 1.05),
    envMapIntensity: 1.25
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.86,
    envMapIntensity: 1.45
  });
  const chestPlateMat = metalMat.clone();
  const chestCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffaa00,
    emissive: new THREE.Color(0xff5500),
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.35
  });
  const gapMat = new THREE.MeshStandardMaterial({
    color: 0x3a1408,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    roughness: 0.5
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x261714,
    normalMap: hornMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: hornMaps.roughnessMap,
    roughness: 0.95,
    metalness: 0.24,
    envMapIntensity: 1.15
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb300 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xbfefff,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.88
  });

  const { mat: wingMat, uniforms: wingUniforms } = createWingMembraneMaterial(
    envState.sunDir,
    { wingBase: 0x6d1219, wingSubsurface: 0xff6b22, wingGlowBoost: 0.0, wingVeinIntensity: 0.0 }
  );

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const rig = buildDragonRig({
    scaleMat,
    coreMat,
    metalMat,
    chestPlateMat,
    chestCoreMat,
    gapMat,
    hornMat,
    eyeMat,
    crystalMat,
    wingMat
  });
  const morphKits = attachElementalMorphKits(rig);
  root.add(rig.model);
  scene.add(root);

  // --- UZAK EJDERHA SİLAH, AĞIZ ŞARJ VE AURA EKLENTİLERİ (Sıfır dinamik PointLight!) ---
  const remoteDisposables = [];

  // 1) Ağız Şarj Küresi (Alev 1/3, Buz 4, Yıldırım 1/2, Rüzgar 4)
  const rMouthCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const rMouthAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff6b00,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rMouthCore = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), rMouthCoreMat);
  const rMouthAura = new THREE.Mesh(new THREE.SphereGeometry(0.78, 10, 8), rMouthAuraMat);
  rMouthCore.add(rMouthAura);
  rMouthCore.position.set(0, -0.05, 2.05);
  rMouthCore.visible = false;
  rig.headGroup.add(rMouthCore);
  remoteDisposables.push(rMouthCoreMat, rMouthAuraMat);

  // 2) Buz 1: Adula Buzul Kılıcı (Ejderhanın ağzında kabzası solda, namlusu sağa uzanan kristal kılıç!)
  const rFrostSwordGrp = new THREE.Group();
  rFrostSwordGrp.position.set(0, -0.18, 1.45);
  rFrostSwordGrp.visible = false;
  const rFrostBladeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rFrostCoreMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff });
  const rFrostHiltMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.65, roughness: 0.25 });
  const rFrostHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), rFrostHiltMat);
  rFrostHilt.rotation.z = Math.PI / 2;
  rFrostHilt.position.set(-2.2, 0, 0);
  rFrostSwordGrp.add(rFrostHilt);
  const rFrostGuard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.75, 0.36), rFrostHiltMat);
  rFrostGuard.position.set(-1.1, 0, 0);
  rFrostSwordGrp.add(rFrostGuard);
  const rFrostBladeCore = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.56, 0.16), rFrostCoreMat);
  rFrostBladeCore.position.set(4.5, 0, 0);
  rFrostSwordGrp.add(rFrostBladeCore);
  const rFrostBladeAura = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.05, 0.32), rFrostBladeMat);
  rFrostBladeAura.position.set(5.1, 0, 0);
  rFrostSwordGrp.add(rFrostBladeAura);
  const rFrostTip = new THREE.Mesh(new THREE.ConeGeometry(0.54, 2.4, 4), rFrostCoreMat);
  rFrostTip.rotation.z = -Math.PI / 2;
  rFrostTip.position.set(11.2, 0, 0);
  rFrostSwordGrp.add(rFrostTip);
  rig.headGroup.add(rFrostSwordGrp);
  remoteDisposables.push(rFrostBladeMat, rFrostCoreMat, rFrostHiltMat);

  // 3) Alev 4: Sukuna Alev Oku (Eller arasında büyüyen mat->canlı sarı-turuncu-kırmızı ok, NormalBlending!)
  const rFireArrowGrp = new THREE.Group();
  rFireArrowGrp.position.set(0.75, -0.35, 3.6);
  rFireArrowGrp.visible = false;
  const rFireShaftMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0.94,
    blending: THREE.NormalBlending,
    depthWrite: false
  });
  const rFireEdgeMat = new THREE.MeshBasicMaterial({
    color: 0xe63900,
    transparent: true,
    opacity: 0.72,
    blending: THREE.NormalBlending,
    depthWrite: false
  });
  const rFireShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 6.2, 7), rFireShaftMat);
  rFireShaft.rotation.x = Math.PI / 2;
  rFireArrowGrp.add(rFireShaft);
  const rFireHead = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.4, 6), rFireEdgeMat);
  rFireHead.rotation.x = Math.PI / 2;
  rFireHead.position.z = 3.8;
  rFireArrowGrp.add(rFireHead);
  const rFireTipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 8), rFireShaftMat);
  rFireTipGlow.position.z = 4.2;
  rFireArrowGrp.add(rFireTipGlow);
  rig.model.add(rFireArrowGrp);
  remoteDisposables.push(rFireShaftMat, rFireEdgeMat);

  // 4) Yıldırım 4: Büyük Şimşek Mızrağı (Elde büyüyen + fırlatma duruşuna kalkan dev plazma mızrağı!)
  const rLightSpearGrp = new THREE.Group();
  rLightSpearGrp.position.set(0.9, -0.8, 2.8);
  rLightSpearGrp.visible = false;
  const rLightCoreMat = new THREE.MeshBasicMaterial({ color: 0xeefcff });
  const rLightAuraMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rLightShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 14.5, 8), rLightCoreMat);
  rLightShaft.rotation.x = Math.PI / 2;
  rLightSpearGrp.add(rLightShaft);
  const rLightSheath = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 15.8, 8), rLightAuraMat);
  rLightSheath.rotation.x = Math.PI / 2;
  rLightSpearGrp.add(rLightSheath);
  const rLightTip = new THREE.Mesh(new THREE.ConeGeometry(0.68, 3.6, 6), rLightCoreMat);
  rLightTip.rotation.x = Math.PI / 2;
  rLightTip.position.z = 8.4;
  rLightSpearGrp.add(rLightTip);
  rig.model.add(rLightSpearGrp);
  remoteDisposables.push(rLightCoreMat, rLightAuraMat);

  // 5) Yıldırım 3: Şimşek Atılışı Mach Konisi & Elektrik Halesi
  const rLightDashMat = new THREE.MeshBasicMaterial({
    color: 0x38f2ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rLightDashCone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 12.5, 14, 1, true), rLightDashMat);
  rLightDashCone.rotation.x = Math.PI / 2;
  rLightDashCone.position.set(0, 0.2, 2.2);
  rLightDashCone.visible = false;
  rig.model.add(rLightDashCone);
  remoteDisposables.push(rLightDashMat);

  // 6) Rüzgar 3: Dev Rüzgar Kılıcı (Sağ kalçada 3 aşamalı büyüyen katana!)
  const rWindSwordGrp = new THREE.Group();
  rWindSwordGrp.position.set(-1.75, -1.25, 1.35);
  rWindSwordGrp.rotation.set(0.55, -0.25, -0.35);
  rWindSwordGrp.visible = false;
  const rWindBladeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rWindCoreMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const rWindBlade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 11.5), rWindCoreMat);
  rWindBlade.position.z = 5.4;
  rWindSwordGrp.add(rWindBlade);
  const rWindBladeAura = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, 12.8), rWindBladeMat);
  rWindBladeAura.position.z = 5.8;
  rWindSwordGrp.add(rWindBladeAura);
  rig.model.add(rWindSwordGrp);
  remoteDisposables.push(rWindBladeMat, rWindCoreMat);

  // 7) Rüzgar 2: Dalış Hava Yaran Oval Kubbesi
  const rWindDiveMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rWindDiveDome = new THREE.Mesh(new THREE.SphereGeometry(3.8, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), rWindDiveMat);
  rWindDiveDome.rotation.x = Math.PI / 2;
  rWindDiveDome.scale.set(1.15, 1.6, 1.15);
  rWindDiveDome.position.set(0, 0.2, 5.2);
  rWindDiveDome.visible = false;
  rig.model.add(rWindDiveDome);
  remoteDisposables.push(rWindDiveMat);

  let currentDragonId = '';
  let currentTheme = null;
  let wingPhase = Math.random() * Math.PI * 2;
  let hitFlashTimer = 0.0;

  function applyTheme(dragonId, theme) {
    if (!theme || dragonId === currentDragonId) return;
    currentDragonId = dragonId;
    currentTheme = theme;

    const scaleTex = createDragonScaleTextures(dragonId, theme.scalePalette);
    // Başlangıçtan beri map/normalMap/roughnessMap bağlı -> needsUpdate=true OLMADAN anında geçiş (0 shader donması!)
    [scaleMat, coreMat].forEach((m) => {
      m.map = scaleTex.diffuse;
      m.normalMap = scaleTex.normal;
      m.roughnessMap = scaleTex.roughness;
      m.metalness = theme.metalness !== undefined ? theme.metalness : 0.26;
      m.roughness = theme.roughness !== undefined ? theme.roughness : 0.5;
    });
    morphKits.setElement(dragonId);

    metalMat.color.setHex(theme.metalColor);
    chestPlateMat.color.setHex(theme.metalColor);
    hornMat.color.setHex(theme.hornColor);
    eyeMat.color.setHex(theme.eyeColor);
    gapMat.color.setHex(theme.gapBaseColor);

    rig.chestCore.visible = !!theme.hasChestCore || !!theme.bipedalWarrior;
    if (rig.warriorArmorGroup) rig.warriorArmorGroup.visible = !!theme.bipedalWarrior;
    const armScale = theme.bipedalWarrior ? 1.32 : 1.0;
    const legScale = theme.bipedalWarrior ? 1.36 : 1.0;
    rig.frontLeftLeg.scale.set(armScale * 0.96, armScale, armScale * 0.96);
    rig.frontRightLeg.scale.set(armScale * 0.96, armScale, armScale * 0.96);
    rig.backLeftLeg.scale.set(legScale * 0.98, legScale, legScale * 0.98);
    rig.backRightLeg.scale.set(legScale * 0.98, legScale, legScale * 0.98);
    if (theme.chestCoreColor !== undefined) {
      chestCoreMat.color.setHex(theme.chestCoreColor);
      chestCoreMat.emissive.setHex(theme.chestCoreColor);
    }
    rig.wingCrystalGroups.forEach((g) => {
      g.visible = !!theme.hasWingCrystals;
    });
    if (theme.wingCrystalColor !== undefined) {
      crystalMat.color.setHex(theme.wingCrystalColor);
      crystalMat.emissive.setHex(theme.wingCrystalEmissive || theme.wingCrystalColor);
    }
    if (theme.silhouetteScale) {
      rig.model.scale.set(theme.silhouetteScale.x, theme.silhouetteScale.y, theme.silhouetteScale.z);
    } else {
      rig.model.scale.set(1, 1, 1);
    }
    if (theme.wingScale) {
      rig.leftWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
      rig.rightWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
    } else {
      rig.leftWingPivot.scale.set(1, 1, 1);
      rig.rightWingPivot.scale.set(1, 1, 1);
    }
    if (theme.tailScale) {
      rig.tailRoot.scale.set(theme.tailScale.x, theme.tailScale.y, theme.tailScale.z);
    } else {
      rig.tailRoot.scale.set(1, 1, 1);
    }
    wingUniforms.uBaseColor.value.setHex(theme.wingBase);
    wingUniforms.uSubsurfaceColor.value.setHex(theme.wingSubsurface);
    wingUniforms.uGlowBoost.value = theme.wingGlowBoost || 0.0;
    wingUniforms.uVeinIntensity.value = theme.wingVeinIntensity || 0.0;
    wingUniforms.uOpacity.value = theme.wingOpacity !== undefined ? theme.wingOpacity : 0.88;
  }

  function triggerHitFlash() {
    hitFlashTimer = 0.24;
  }

  function animate(dt, elapsed, animState) {
    const safeDt = Math.min(dt, 0.05);
    const isGrounded = Boolean(animState.grounded);
    const isSliding = Boolean(animState.sliding);
    const hoverBlend = THREE.MathUtils.clamp(animState.hoverBlend || 0, 0, 1);
    const speed = animState.speed || 0;
    const isBipedal = Boolean(currentTheme && currentTheme.bipedalWarrior);

    rig.model.rotation.order = 'YXZ';
    rig.model.rotation.x = animState.modelX !== undefined
      ? animState.modelX
      : -hoverBlend * (isBipedal ? 0.88 : 0.76);
    rig.model.rotation.y = animState.modelY !== undefined ? animState.modelY : 0;

    const flapFreq = isGrounded ? 0.5 : (hoverBlend > 0.3 ? 5.2 : (speed > 55 ? 4.2 : 2.3));
    wingPhase += safeDt * flapFreq;
    const wingAmp = isGrounded ? 0.05 : (hoverBlend > 0.3 ? 0.65 : (speed > 55 ? 0.56 : 0.34));
    const flapAngle = Math.sin(wingPhase) * wingAmp;

    if (isGrounded && !isSliding) {
      rig.leftWingPivot.rotation.set(-0.22, -0.34, 0.34 + flapAngle);
      rig.rightWingPivot.rotation.set(-0.22, 0.34, -0.34 - flapAngle);
      rig.leftWingOuter.rotation.set(0, -0.65, -0.45);
      rig.rightWingOuter.rotation.set(0, 0.65, 0.45);
    } else {
      const hoverPitch = hoverBlend * 0.32;
      rig.leftWingPivot.rotation.set(hoverPitch, -0.1, flapAngle);
      rig.rightWingPivot.rotation.set(hoverPitch, 0.1, -flapAngle);
      rig.leftWingOuter.rotation.set(0, 0, Math.sin(wingPhase - 0.65) * wingAmp * 0.78);
      rig.rightWingOuter.rotation.set(0, 0, -Math.sin(wingPhase - 0.65) * wingAmp * 0.78);
    }

    const legPitch = isGrounded ? Math.sin(elapsed * Math.max(1.5, Math.abs(speed)) * 0.7) * 0.3 : THREE.MathUtils.lerp(0.62, -0.36, hoverBlend);
    rig.frontLeftLeg.rotation.set(legPitch, 0, 0);
    rig.frontRightLeg.rotation.set(isGrounded ? -legPitch : legPitch, 0, 0);
    rig.backLeftLeg.rotation.x = isGrounded ? -legPitch : legPitch;
    rig.backRightLeg.rotation.x = legPitch;

    // Boyun, kafa nişanı ve çene açıklığı senkronu
    const headYaw = animState.hy || 0;
    const headPitch = animState.hp || 0;
    const jawOpen = animState.jaw || 0;
    for (let i = 0; i < rig.neckSegments.length; i++) {
      rig.neckSegments[i].rotation.y = headYaw * 0.24;
      rig.neckSegments[i].rotation.x = -headPitch * 0.24 + hoverBlend * 0.22;
    }
    rig.headGroup.rotation.y = headYaw * 0.28;
    rig.headGroup.rotation.x = -headPitch * 0.28;
    rig.jawPivot.rotation.x = jawOpen * 0.55;

    // Ağız şarj küresi + Buz 4 / Rüzgar 4 toplama küresi senkronu
    const wpn = animState.wpn || null;
    const wType = wpn ? wpn.t : '';
    const wProg = wpn ? THREE.MathUtils.clamp(wpn.p || 0, 0, 1) : 0;

    if (wType === 'frost_orb' || wType === 'wind_orb_charge') {
      rMouthCore.visible = true;
      rMouthCore.position.set(0, -0.05, wType === 'frost_orb' ? 4.4 : 2.75);
      rMouthCore.scale.setScalar((0.65 + wProg * 1.85) * (1.0 + Math.sin(elapsed * 22.0) * 0.08));
      rMouthCoreMat.color.setHex(wType === 'frost_orb' ? 0xf0f9ff : 0xffffff);
      rMouthAuraMat.color.setHex(wType === 'frost_orb' ? 0x0284c7 : 0x7dd3fc);
    } else if (animState.mc && animState.mc > 0.02) {
      rMouthCore.visible = true;
      rMouthCore.position.set(0, -0.05, 2.05);
      rMouthCore.scale.setScalar(0.5 + animState.mc * 1.45);
      if (currentTheme) {
        rMouthCoreMat.color.setHex(currentTheme.mouthCoreColor || 0xffe066);
        rMouthAuraMat.color.setHex(currentTheme.mouthAuraColor || 0xff6b00);
      }
    } else {
      rMouthCore.visible = false;
    }

    // Aktif el/ağız silahı ve özel poz senkronu (Buzul Kılıcı, Alev Oku, Dev Şimşek Mızrağı, Şimşek Atılışı, Dev Rüzgar Kılıcı, Dalış Kubbesi)

    rFrostSwordGrp.visible = wType === 'frost_sword';
    if (rFrostSwordGrp.visible) {
      const fSc = Math.max(0.05, wProg);
      rFrostSwordGrp.scale.set(fSc, fSc, fSc);
      const swAng = (wpn.s || 0) * 1.15;
      rig.headGroup.rotation.y += swAng;
      rig.neckSegments.forEach((ns) => {
        ns.rotation.y += swAng * 0.35;
      });
    }

    rFireArrowGrp.visible = wType === 'fire_bow';
    if (rFireArrowGrp.visible) {
      const sc = 0.45 + wProg * 0.95;
      rFireArrowGrp.scale.set(sc, sc, 0.65 + wProg * 0.75);
      rFireShaftMat.color.setHex(wProg > 0.75 ? 0xffe066 : 0xf59e0b);
      rFireEdgeMat.color.setHex(wProg > 0.75 ? 0xff4500 : 0xb45309);
      // Okçu yan duruşunda ön kol uzatılı, çekme kolu geride!
      rig.frontRightLeg.rotation.set(-1.35, 0.0, -0.25);
      rig.frontLeftLeg.rotation.set(-0.75, 0.35, 0.55);
    }

    rLightSpearGrp.visible = wType === 'light_spear';
    if (rLightSpearGrp.visible) {
      const sc = 0.35 + wProg * 0.95;
      rLightSpearGrp.scale.set(sc, sc, sc);
      const isReady = wpn.s === 1;
      rLightSpearGrp.position.set(isReady ? -1.45 : 0.0, isReady ? 1.85 : -0.95, isReady ? 1.8 : 2.9);
      rLightSpearGrp.rotation.set(isReady ? -0.18 : 0.0, isReady ? 0.0 : Math.PI / 2, 0.0);
      rig.frontRightLeg.rotation.set(isReady ? -2.1 : -1.15, 0, isReady ? -0.35 : -0.2);
      rig.frontLeftLeg.rotation.set(isReady ? -0.85 : -1.15, 0, isReady ? 0.3 : 0.2);
    }

    rLightDashCone.visible = wType === 'light_dash';
    if (rLightDashCone.visible) {
      rLightDashCone.rotation.y = elapsed * 14.0;
      rLightDashMat.opacity = 0.28 + Math.sin(elapsed * 24.0) * 0.14;
    }

    rWindSwordGrp.visible = wType === 'wind_sword';
    if (rWindSwordGrp.visible) {
      const stgScale = 0.7 + wProg * 1.9;
      rWindSwordGrp.scale.set(stgScale * 0.65, stgScale * 0.65, stgScale);
      const isSlash = wpn.s === 1;
      rWindSwordGrp.rotation.set(isSlash ? -1.25 : 0.55, -0.22, isSlash ? 0.35 : -0.35);
      rig.frontRightLeg.rotation.set(isSlash ? -1.9 : -0.55, -0.25, -0.35);
      rig.frontLeftLeg.rotation.set(isSlash ? -1.6 : -0.65, 0.35, 0.25);
    }

    rWindDiveDome.visible = wType === 'wind_dive' && wProg > 0.05;
    if (rWindDiveDome.visible) {
      const dSc = 0.7 + wProg * 0.7;
      rWindDiveDome.scale.set(1.15 * dSc, 1.55 * dSc, 1.15 * dSc);
      rWindDiveMat.opacity = wProg * 0.38;
    }

    // Zehir 2: Duman Formu yarı saydam hayalet efekti!
    const isSmoke = Boolean(animState.smk);
    scaleMat.transparent = isSmoke;
    coreMat.transparent = isSmoke;
    scaleMat.opacity = isSmoke ? 0.28 : 1.0;
    coreMat.opacity = isSmoke ? 0.28 : 1.0;

    for (let i = 0; i < rig.tailSegments.length; i++) {
      rig.tailSegments[i].rotation.y = Math.sin(elapsed * 2.8 - i * 0.55) * (0.06 + i * 0.014);
      rig.tailSegments[i].rotation.x = hoverBlend * 0.045;
    }

    wingUniforms.uTime.value = elapsed;
    wingUniforms.uSunDir.value.copy(envState.sunDir);
    wingUniforms.uLightLevel.value = THREE.MathUtils.clamp((envState.sunIntensity || 0.2) * 0.85 + 0.16, 0.16, 1.0);
    wingUniforms.uOpacity.value = isSmoke ? 0.22 : (currentTheme && currentTheme.wingOpacity !== undefined ? currentTheme.wingOpacity : 0.88);

    if (hitFlashTimer > 0) {
      hitFlashTimer = Math.max(0, hitFlashTimer - safeDt);
      const fl = hitFlashTimer / 0.24;
      scaleMat.emissive.setHex(0xffffff);
      scaleMat.emissiveIntensity = fl * 0.65;
      coreMat.emissive.setHex(0xffffff);
      coreMat.emissiveIntensity = fl * 0.65;
    } else if (animState.locked) {
      scaleMat.emissive.setHex(0xfacc15);
      scaleMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 28.0) * 0.25;
      coreMat.emissive.setHex(0xfacc15);
      coreMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 28.0) * 0.25;
    } else if (isSmoke) {
      scaleMat.emissive.setHex(0x22c55e);
      scaleMat.emissiveIntensity = 0.42;
      coreMat.emissive.setHex(0x22c55e);
      coreMat.emissiveIntensity = 0.42;
    } else if (animState.bgI && animState.bgI > 0.04) {
      const glowHex = animState.bgC || (currentTheme ? currentTheme.mouthAuraColor : 0xff7b29);
      scaleMat.emissive.setHex(glowHex);
      scaleMat.emissiveIntensity = Math.min(0.85, animState.bgI * 0.65);
      coreMat.emissive.setHex(glowHex);
      coreMat.emissiveIntensity = Math.min(0.85, animState.bgI * 0.65);
    } else {
      scaleMat.emissiveIntensity = 0.0;
      coreMat.emissiveIntensity = 0.0;
    }
  }

  function dispose() {
    scene.remove(root);
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    [
      scaleMat, coreMat, metalMat, chestPlateMat, chestCoreMat,
      gapMat, hornMat, eyeMat, crystalMat, wingMat, ...remoteDisposables
    ].forEach((m) => m.dispose());
  }

  return {
    root,
    rig,
    applyTheme,
    triggerHitFlash,
    animate,
    dispose
  };
}
