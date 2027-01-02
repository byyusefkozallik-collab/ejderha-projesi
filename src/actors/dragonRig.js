import * as THREE from 'three';
import { envState } from '../core/environment.js';
import { getDragonMetalSurfaceMaps, getDragonHornSurfaceMaps } from '../core/proceduralTextures.js';

// ============================================================================
// PAYLAŞIMLI 3D EJDERHA İSKELETİ, PUL DOKULARI VE MATERYALLERİ (DragonRig)
// Yerel oyuncu, çok oyunculu uzak avatarlar, ESC vitrini ve gelecekteki botlar
// aynı iskelet + 0-recompile tema değiştiriciyi paylaşır.
// ============================================================================

const scaleTexCache = new Map();

export const DEFAULT_SCALE_PALETTE = {
  bg: '#4e0c12',
  scaleCenter: '#aa1e28',
  scaleMid: '#620e15',
  scaleEdge: '#d4a342',
  roughBg: '#999999',
  roughScale: '#505050'
};

/**
 * Her ejderha kendi renk paletini vererek sivri uçlu üst üste binen sürüngen
 * pul dokusu (diffuse, bump, roughness, normal) üretir ve önbelleğe alır.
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

      traceDragonScalePath(dCtx, cx, cy + 2.2, hw * 1.06, hh * 1.05);
      dCtx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      dCtx.fill();

      const g = dCtx.createRadialGradient(cx, cy - hh * 0.12, hw * 0.1, cx, cy + hh * 0.1, hw * 1.25);
      g.addColorStop(0, palette.scaleCenter);
      g.addColorStop(0.68, palette.scaleMid);
      g.addColorStop(0.92, palette.scaleEdge);
      g.addColorStop(1, palette.bg || '#1a1a1a');
      traceDragonScalePath(dCtx, cx, cy, hw, hh);
      dCtx.fillStyle = g;
      dCtx.fill();

      dCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      dCtx.lineWidth = 1.6;
      dCtx.beginPath();
      dCtx.moveTo(cx, cy - hh * 0.55);
      dCtx.lineTo(cx, cy + hh * 0.85);
      dCtx.stroke();

      const bg = bCtx.createRadialGradient(cx, cy - hh * 0.08, 2, cx, cy + hh * 0.05, hw * 1.15);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.55, '#bcbcbc');
      bg.addColorStop(0.88, '#4a4a4a');
      bg.addColorStop(1, '#0a0a0a');
      traceDragonScalePath(bCtx, cx, cy, hw, hh);
      bCtx.fillStyle = bg;
      bCtx.fill();

      bCtx.strokeStyle = '#ffffff';
      bCtx.lineWidth = 2.4;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - hh * 0.5);
      bCtx.lineTo(cx, cy + hh * 0.78);
      bCtx.stroke();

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

export function createWingMembraneMaterial(sunDirVec, themeObj) {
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

        vec2 membraneUV = vec2(abs(vLocalPos.x), -vLocalPos.z);
        float leatherGrain = wNoise(membraneUV * 5.8) * 0.6 + wNoise(membraneUV * 14.5) * 0.4;
        float ribFolds = 0.5 + 0.5 * sin(membraneUV.x * 2.45 + sin(membraneUV.y * 1.4) * 0.65);

        float diff = (abs(dot(N, L)) * 0.54 + 0.30) * uLightLevel;
        float spec = pow(max(dot(N, H), 0.0), 26.0) * (0.20 + 0.14 * leatherGrain) * uLightLevel;

        vec3 sssHalf = normalize(-L + N * 0.35);
        float sssTrans = pow(clamp(dot(V, sssHalf), 0.0, 1.0), 2.4);
        float sssAmbient = 0.18 + 0.24 * abs(dot(N, -L));
        float thinMask = smoothstep(0.15, 1.45, membraneUV.y) * (0.58 + 0.42 * ribFolds);
        float sssGlow = (sssTrans * 1.25 + sssAmbient * 0.32) * thinMask * uLightLevel;

        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4) * (0.22 + 0.78 * uLightLevel);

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

        float edgeAlpha = mix(uOpacity, min(0.96, uOpacity + 0.08), 1.0 - thinMask * 0.45);
        gl_FragColor = vec4(col, edgeAlpha);
      }
    `
  });
  return { mat, uniforms };
}

export function createDragonMaterials({ isRemote = false } = {}) {
  const initTex = createDragonScaleTextures('default-init', DEFAULT_SCALE_PALETTE);
  const metalMaps = getDragonMetalSurfaceMaps();
  const hornMaps = getDragonHornSurfaceMaps();

  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: initTex.diffuse,
    normalMap: initTex.normal,
    normalScale: new THREE.Vector2(isRemote ? 1.05 : 1.28, isRemote ? 1.05 : 1.28),
    roughnessMap: initTex.roughness,
    roughness: isRemote ? 0.48 : 0.52,
    metalness: isRemote ? 0.24 : 0.28,
    envMapIntensity: isRemote ? 1.25 : 1.35
  });

  const coreMat = scaleMat.clone();
  coreMat.roughness = isRemote ? 0.46 : 0.52;
  coreMat.metalness = isRemote ? 0.26 : 0.28;
  coreMat.emissive = new THREE.Color(0x000000);
  coreMat.emissiveIntensity = 0.0;

  const metalMat = new THREE.MeshStandardMaterial({
    color: isRemote ? 0xd4af37 : 0xdca540,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(isRemote ? 0.85 : 0.75, isRemote ? 0.85 : 0.75),
    roughnessMap: metalMaps.roughnessMap,
    roughness: isRemote ? 0.72 : 0.92,
    metalness: isRemote ? 0.86 : 0.82,
    envMapIntensity: isRemote ? 1.45 : 1.48
  });

  const chestPlateMat = metalMat.clone();
  chestPlateMat.emissive = new THREE.Color(0x000000);
  chestPlateMat.emissiveIntensity = 0.0;

  const chestCoreMat = new THREE.MeshStandardMaterial({
    color: isRemote ? 0xffaa00 : 0x38bdf8,
    emissive: new THREE.Color(isRemote ? 0xff5500 : 0x38bdf8),
    emissiveIntensity: isRemote ? 0.55 : 0.0,
    roughness: isRemote ? 0.16 : 0.12,
    metalness: isRemote ? 0.35 : 0.26,
    envMapIntensity: 1.6
  });

  const gapMat = new THREE.MeshStandardMaterial({
    color: isRemote ? 0x3a1408 : 0x450a0a,
    emissive: new THREE.Color(isRemote ? 0x000000 : 0xff4500),
    emissiveIntensity: 0.0,
    roughness: isRemote ? 0.5 : 0.28,
    metalness: isRemote ? 0.0 : 0.18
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
    roughness: isRemote ? 0.14 : 0.12,
    metalness: isRemote ? 0.22 : 0.24,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0.88
  });

  const { mat: wingMat, uniforms: wingUniforms } = createWingMembraneMaterial(
    envState.sunDir,
    { wingBase: 0x6d1219, wingSubsurface: 0xff6b22, wingGlowBoost: 0.0, wingVeinIntensity: 0.0 }
  );

  return {
    mats: {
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
    },
    wingUniforms
  };
}

export function buildDragonRig(mats) {
  const model = new THREE.Group();
  const defaultHornsAndSpikes = [];
  const defaultWingMembranes = [];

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
    defaultHornsAndSpikes.push(sp);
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
    defaultHornsAndSpikes.push(nSpike);

    neckParent.add(pivot);
    neckSegments.push(pivot);
    neckParent = pivot;
  }

  const headGroup = new THREE.Group();
  headGroup.rotation.order = 'YXZ';
  headGroup.position.set(0, 0.08, neckLengths[2]);
  neckParent.add(headGroup);

  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), mats.coreMat);
  skull.scale.set(0.84, 0.64, 1.18);
  skull.position.set(0, 0.14, 0.48);
  headGroup.add(skull);

  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.38, 6), mats.coreMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.scale.set(1.05, 1.0, 0.72);
  snout.position.set(0, 0.06, 1.45);
  headGroup.add(snout);

  const noseCrest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 4), mats.metalMat);
  noseCrest.position.set(0, 0.25, 1.98);
  noseCrest.rotation.x = -0.75;
  headGroup.add(noseCrest);
  defaultHornsAndSpikes.push(noseCrest);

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
    defaultHornsAndSpikes.push(horn);

    const cheekHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.82, 5), mats.metalMat);
    cheekHorn.position.set(sideSign * 0.46, 0.05, 0.14);
    cheekHorn.rotation.x = -1.35;
    cheekHorn.rotation.z = sideSign * -0.45;
    headGroup.add(cheekHorn);
    defaultHornsAndSpikes.push(cheekHorn);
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
      defaultHornsAndSpikes.push(tSp);
    } else if (i === 11) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.55, 4), mats.metalMat);
      fin.rotation.x = -Math.PI / 2;
      fin.scale.set(1.3, 1.0, 0.18);
      fin.position.z = -1.15;
      pivot.add(fin);
      defaultHornsAndSpikes.push(fin);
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
    const innerMemMesh = new THREE.Mesh(innerShape, mats.wingMat);
    pivot.add(innerMemMesh);
    defaultWingMembranes.push(innerMemMesh);

    const outer = new THREE.Group();
    outer.position.set(sideSign * 4.45, 0.15, 0.2);
    pivot.add(outer);

    const clawThumb = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 5), mats.hornMat);
    clawThumb.rotation.x = Math.PI * 0.42;
    clawThumb.position.set(0, 0.1, 0.35);
    outer.add(clawThumb);
    defaultHornsAndSpikes.push(clawThumb);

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
      defaultWingMembranes.push(finger);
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
    const outerMemMesh = new THREE.Mesh(outerShape, mats.wingMat);
    outer.add(outerMemMesh);
    defaultWingMembranes.push(outerMemMesh);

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

    // Gerçek Dirsek / Diz Eklemi (elbowPivot): Yay çekme, kılıç savurma gibi doğal bükülmeler için
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -1.04, 0.04);
    const jointBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), mats.scaleMat);
    elbowPivot.add(jointBall);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.12, 7), mats.scaleMat);
    shin.position.set(0, -0.54, 0.12);
    shin.rotation.x = -0.22;
    elbowPivot.add(shin);

    // Bilek & El Eklemi (wristPivot): Yay tutan/çeken elin nişan açısına doğal hizalanması için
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

  // Savaşçı İki Ayaklı Ejderha Zırh Katmanı (Rüzgar & Yıldırım için)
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
    defaultHornsAndSpikes,
    defaultWingMembranes,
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

/**
 * 0-recompile tema değişimi: map / normalMap / roughnessMap başlangıçtan beri dolu
 * olduğundan needsUpdate = true KULLANILMAZ (ejderha değişiminde 0 ms donma).
 */
export function applyRigTheme({ rig, mats, wingUniforms, morphKits, dragonId, theme }) {
  if (!theme) return;
  const scaleTex = createDragonScaleTextures(dragonId, theme.scalePalette);

  [mats.scaleMat, mats.coreMat].forEach((m) => {
    m.map = scaleTex.diffuse;
    m.normalMap = scaleTex.normal;
    m.roughnessMap = scaleTex.roughness;
    m.metalness = theme.metalness !== undefined ? theme.metalness : 0.26;
    m.roughness = theme.roughness !== undefined ? theme.roughness : 0.5;
  });

  if (morphKits) morphKits.setElement(dragonId);

  mats.metalMat.color.setHex(theme.metalColor);
  mats.chestPlateMat.color.setHex(theme.metalColor);
  mats.hornMat.color.setHex(theme.hornColor);
  mats.eyeMat.color.setHex(theme.eyeColor);
  mats.gapMat.color.setHex(theme.gapBaseColor);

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
    mats.chestCoreMat.color.setHex(theme.chestCoreColor);
    mats.chestCoreMat.emissive.setHex(theme.chestCoreColor);
  }

  rig.wingCrystalGroups.forEach((grp) => {
    grp.visible = !!theme.hasWingCrystals;
  });
  if (rig.defaultHornsAndSpikes) {
    const showDefaultSpikes = !theme.hideDefaultHornsAndSpikes;
    rig.defaultHornsAndSpikes.forEach((m) => {
      m.visible = showDefaultSpikes;
    });
  }
  if (rig.defaultWingMembranes) {
    const showDefaultWings = !theme.useCustomWingMembranes;
    rig.defaultWingMembranes.forEach((m) => {
      m.visible = showDefaultWings;
    });
  }
  if (theme.wingCrystalColor !== undefined) {
    mats.crystalMat.color.setHex(theme.wingCrystalColor);
    mats.crystalMat.emissive.setHex(theme.wingCrystalEmissive || theme.wingCrystalColor);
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
