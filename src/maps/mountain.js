import * as THREE from 'three';

export const MOUNTAIN_CONFIG = {
  id: 'mountain',
  name: 'Dikey Dağ',
  subtitle: 'Lav Tabanı, Dev Mağaralar & Uzay Zirvesi',
  baseRadius: 560.0,
  basinOuterRadius: 1350.0,
  summitRadius: 188.0,
  arenaFlatRadius: 145.0,
  summitRimY: 1150.0,
  arenaFloorY: 1122.0,
  mistMinY: 285.0,
  mistMaxY: 350.0,
  spaceStartY: 840.0,
  spaceFullY: 1180.0,
  maxStepUp: 2.0
};

// 3x büyütülmüş Büyük İki Taraflı Doğal Mağara Kompleksi sabitleri (ana giriş sisin tamamen üstünde)
const MAIN_CAVE = {
  hallFloorY: 470.0,
  lakeY: 470.0,            // Çevre göl su seviyesi
  hallRadius: 210.0,       // 420m çaplı dev yeraltı kubbe salonu
  hallHeight: 150.0,       // 150m tavan yüksekliği (tavan tepe noktası y=620m)
  // Ana Giriş (+Z): Sis üstünden (y=372m) başlayıp 18 dev basamakla güney sahanlığına (y=471.4m) tırmanır
  entryHalfW: 32.0,        // 64m geniş D-kesitli koridor
  entryWallH: 22.0,        // +32m kemer = 54m toplam yükseklik
  entryStartZ: 140.0,      // Görünmez duvar olmaması için kubbenin içine derin uzanır
  entryRampStartZ: 205.0,  // Rampanın güney sahanlığına kavuştuğu Z
  entryRampEndZ: 472.0,    // Rampanın dış ağızda bittiği Z (dağ yüzeyine göre güncellenir)
  entryEndZ: 545.0,        // Dış dağ yüzeyini tamamen aşan ağız SDF sınırı
  entryOuterFloorY: 372.0,
  // Arka Çıkış (-Z): Kubbenin tavan-duvar arası üst köşesinden (y≈574m) çıkan uzun dar tünel
  exitRadius: 17.5,        // 35m çaplı uçuş tüneli
  exitStartZ: -70.0,       // Kubbe üst boşluğunun derin içine kadar uzanır (sıfır görünmez duvar)
  exitEndZ: -510.0
};

// Merkez ada: 3 basamaklı doğal sığ su platosu (1. geniş, 2. küçük + yan lob, 3. küçük-orta)
const CAVE_PLATEAU_TIERS = [
  { cx: 0.0, cz: -4.0, floorY: 500.0, waterY: 500.45, rimH: 1.05, baseR: 46.0, seedA: 1.2, seedB: 2.1 },
  { cx: 12.0, cz: 38.0, floorY: 489.5, waterY: 489.95, rimH: 0.95, baseR: 22.0, seedA: 3.4, seedB: 0.8 },
  { cx: -28.0, cz: 26.0, floorY: 491.0, waterY: 491.45, rimH: 0.9, baseR: 19.0, seedA: 5.1, seedB: 1.9 },
  { cx: -2.0, cz: 58.0, floorY: 480.0, waterY: 480.45, rimH: 0.9, baseR: 30.0, seedA: 2.7, seedB: 4.2 }
];

// 1. platonun üzerinde yükselen kalın, doğal katmanlı, aşınmış su kaynağı kaya kulesi
const CAVE_SPIRE = {
  cx: -4.0,
  cz: -10.0,
  baseY: 500.0,
  height: 46.0,
  baseR: 12.5,
  topR: 4.2
};

// Deterministik yalancı-rastgele sayı üretici
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Organik traverten plato yarıçapı (tam daire değil, doğal girintili çıkıntılı)
function evalPlateauRadius(tier, ang) {
  const wave =
    Math.sin(ang * 3.0 + tier.seedA) * 0.11 +
    Math.cos(ang * 5.0 - tier.seedB) * 0.065 +
    Math.sin(ang * 7.0 + tier.seedA * 1.7) * 0.035;
  return tier.baseR * (1.0 + wave);
}

// Ana giriş dev merdiven/rampa taban yüksekliği (y=372m -> güney sahanlığı y=471.4m)
function getMainEntryFloorY(z) {
  const t = THREE.MathUtils.clamp(
    (z - MAIN_CAVE.entryRampStartZ) / (MAIN_CAVE.entryRampEndZ - MAIN_CAVE.entryRampStartZ),
    0.0,
    1.0
  );
  return THREE.MathUtils.lerp(MAIN_CAVE.hallFloorY + 1.4, MAIN_CAVE.entryOuterFloorY, t);
}

// Arka dar tünel ekseni: Salonun tavan-duvar arası üst köşesinden S-kıvrımıyla dağ arkasına çıkar
function getExitCenterX(z) {
  const t = THREE.MathUtils.clamp((-z - 138.0) / 285.0, 0.0, 1.0);
  return 36.0 + Math.sin(t * Math.PI * 1.1) * 32.0;
}

function getExitCenterY(z) {
  const t = THREE.MathUtils.clamp((-z - 138.0) / 285.0, 0.0, 1.0);
  return THREE.MathUtils.lerp(574.0, 524.0, t) + Math.sin(t * Math.PI) * 12.0;
}

// 4 yönlü asimetrik mağara tabanı ve kıyı yüksekliği:
// Doğu (+X): kumlu kumsal | Batı (-X): kayalık kıyı | Güney (+Z): ana giriş sahanlığı | Kuzey (-Z): duvara kadar derin göl
function evalCaveShoreHeight(x, z) {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);
  const lakeY = MAIN_CAVE.lakeY;
  const deepBed = lakeY - 5.5;

  let h = deepBed;

  // Güney (+Z): Ana giriş ağzı taş sahanlığı
  if (z > 132.0) {
    const zBlend = THREE.MathUtils.smoothstep(z, 136.0, 178.0);
    const xBlend = 1.0 - THREE.MathUtils.smoothstep(Math.abs(x), 34.0, 68.0);
    const southY = THREE.MathUtils.lerp(deepBed, lakeY + 1.4, zBlend * xBlend);
    h = Math.max(h, southY);
  }

  // Doğu (+X, açı ≈ 0.08): Zirve arenasındaki kum tonuyla yükselen kumsal
  const eastMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(wrapAngleDiff(ang, 0.08)), 0.52, 0.96);
  if (eastMask > 0.001) {
    const shoreWave = Math.sin(ang * 5.0) * 8.0 + Math.cos(ang * 9.0) * 4.0;
    const rBlend = THREE.MathUtils.smoothstep(r, 128.0 + shoreWave, 168.0 + shoreWave);
    const sandDune = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 1.2;
    const eastY = THREE.MathUtils.lerp(deepBed, lakeY + 4.8 + sandDune, rBlend * eastMask);
    h = Math.max(h, eastY);
  }

  // Batı (-X, açı ≈ PI - 0.06): Su üstüne kademeli yükselen doğal kayalık kıyı
  const westMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(wrapAngleDiff(ang, Math.PI - 0.06)), 0.48, 0.92);
  if (westMask > 0.001) {
    const cragWave = Math.cos(ang * 6.0) * 9.0 + Math.sin(ang * 11.0) * 4.5;
    const rBlend = THREE.MathUtils.smoothstep(r, 124.0 + cragWave, 164.0 + cragWave);
    const rockyBump = Math.sin(x * 0.07 + z * 0.06) * 2.2 + Math.cos(x * 0.11 - z * 0.09) * 1.1;
    const westY = THREE.MathUtils.lerp(deepBed, lakeY + 6.4 + rockyBump, rBlend * westMask);
    h = Math.max(h, westY);
  }

  return h;
}

// Akan şelale şeritleri için prosedürel su akış dokusu
function createWaterfallTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, 'rgba(180, 232, 245, 0.0)');
  grad.addColorStop(0.18, 'rgba(195, 238, 248, 0.55)');
  grad.addColorStop(0.5, 'rgba(225, 248, 255, 0.82)');
  grad.addColorStop(0.82, 'rgba(195, 238, 248, 0.55)');
  grad.addColorStop(1.0, 'rgba(180, 232, 245, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Dikey su ve köpük şeritleri
  for (let i = 0; i < 48; i++) {
    const x = 22 + ((i * 53) % (size - 44));
    const y = (i * 71) % size;
    const h = 34 + (i % 56);
    const w = 2 + (i % 5);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(150, 224, 242, 0.42)';
    ctx.fillRect(x, y, w, h);
    if (y + h > size) {
      ctx.fillRect(x, 0, w, y + h - size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Engebeli, kabuklu lav tabanı için prosedürel renk ve parıltı dokusu
function createLavaCrustTextures() {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  const emiCanvas = document.createElement('canvas');
  diffCanvas.width = emiCanvas.width = size;
  diffCanvas.height = emiCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d');
  const eCtx = emiCanvas.getContext('2d');

  dCtx.fillStyle = '#181416';
  dCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    const r = 8 + (i % 24);
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(42, 34, 38, 0.55)' : 'rgba(22, 18, 22, 0.65)';
    dCtx.beginPath();
    dCtx.arc(px, py, r, 0, Math.PI * 2);
    dCtx.fill();
  }

  for (let i = 0; i < 42; i++) {
    let x = (i * 73) % size;
    let y = (i * 137) % size;
    eCtx.strokeStyle = i % 3 === 0 ? '#ff6a00' : '#d92600';
    eCtx.lineWidth = i % 4 === 0 ? 4.2 : 2.4;
    eCtx.beginPath();
    eCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += Math.cos(i * 1.7 + s * 1.3) * 34;
      y += Math.sin(i * 2.1 + s * 1.1) * 34;
      eCtx.lineTo(x, y);
    }
    eCtx.stroke();

    dCtx.strokeStyle = '#5c1808';
    dCtx.lineWidth = 5.0;
    dCtx.beginPath();
    dCtx.moveTo((i * 73) % size, (i * 137) % size);
    dCtx.lineTo(x, y);
    dCtx.stroke();
  }

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  const emissive = new THREE.CanvasTexture(emiCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  emissive.colorSpace = THREE.SRGBColorSpace;
  [diffuse, emissive].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(22, 22);
  });
  return { diffuse, emissive };
}

// Görüş kesen sis kuşağı için yumuşak, parça bulutlu yatay halka dokusu
function createMistBeltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  baseGrad.addColorStop(0.0, 'rgba(218, 228, 238, 0.92)');
  baseGrad.addColorStop(0.68, 'rgba(206, 218, 232, 0.86)');
  baseGrad.addColorStop(0.88, 'rgba(195, 210, 226, 0.52)');
  baseGrad.addColorStop(1.0, 'rgba(195, 210, 226, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + (i % 5) * 0.13;
    const dist = (0.14 + ((i * 37) % 100) / 150) * size * 0.5;
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist;
    const rad = 26 + (i % 34);
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0.0, 'rgba(240, 246, 252, 0.34)');
    g.addColorStop(1.0, 'rgba(220, 232, 242, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Dağ ve lav tabanı analitik yükseklik fonksiyonu
function evalLavaBasinHeight(x, z) {
  const n1 = Math.sin(x * 0.015) * Math.cos(z * 0.014) * 4.6;
  const n2 = Math.sin((x - z) * 0.038) * 1.9;
  const n3 = Math.cos((x + z) * 0.072) * 0.75;
  return Math.max(0.8, 5.4 + n1 + n2 + n3);
}

function evalMountainTerrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const { summitRadius, arenaFlatRadius, summitRimY, arenaFloorY, baseRadius } = MOUNTAIN_CONFIG;

  if (r <= arenaFlatRadius) {
    return arenaFloorY;
  }

  if (r <= summitRadius) {
    const t = (r - arenaFlatRadius) / (summitRadius - arenaFlatRadius);
    const smooth = t * t * (3.0 - 2.0 * t);
    const rimRough = Math.sin(theta * 7.0) * 3.4 * smooth;
    return THREE.MathUtils.lerp(arenaFloorY, summitRimY, smooth) + rimRough;
  }

  const outerFootR = baseRadius + 85.0;
  if (r < outerFootR) {
    const u = (r - summitRadius) / (outerFootR - summitRadius);
    const slopeProfile = Math.pow(1.0 - u, 1.16);
    const baseSlopeY = summitRimY * slopeProfile;

    const envelope = Math.sin(u * Math.PI);

    const majorRidge =
      (Math.sin(theta * 5.0 + u * 4.6) * 20.0 +
        Math.cos(theta * 9.0 - u * 7.2) * 10.5 +
        Math.sin(theta * 14.0 + u * 3.2) * 4.8) *
      envelope;

    const lowerBand =
      THREE.MathUtils.smoothstep(u, 0.38, 0.54) * (1.0 - THREE.MathUtils.smoothstep(u, 0.78, 0.94));
    const spurWave = Math.pow(Math.max(0.0, Math.sin(theta * 8.0 + u * 2.4)), 2.0) * 22.0;
    const windGully = Math.cos(theta * 17.0 - u * 9.5) * 6.5;
    const rockShelf = Math.sin(u * 26.0 + Math.sin(theta * 6.0) * 1.2) * 5.0;
    const lowerNaturalDetail = (spurWave + windGully + rockShelf) * lowerBand;

    const lavaY = evalLavaBasinHeight(x, z);
    const footBlend = THREE.MathUtils.smoothstep(u, 0.85, 1.0);
    return THREE.MathUtils.lerp(Math.max(lavaY, baseSlopeY + majorRidge + lowerNaturalDetail), lavaY, footBlend);
  }

  return evalLavaBasinHeight(x, z);
}

function approxMountainRadiusAtY(targetY) {
  const { summitRadius, summitRimY, baseRadius } = MOUNTAIN_CONFIG;
  const clamped = THREE.MathUtils.clamp(targetY / summitRimY, 0.01, 0.99);
  const u = 1.0 - Math.pow(clamped, 1.0 / 1.16);
  return summitRadius + u * (baseRadius + 85.0 - summitRadius);
}

// Verilen (x, y) için dağın gerçek dış yüzeyindeki Z koordinatını ikili aramayla tam bulur
function findMountainSurfaceZ(x, targetY, signZ) {
  let lo = 160.0;
  let hi = 635.0;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) * 0.5;
    const h = evalMountainTerrainHeight(x, signZ * mid);
    if (h > targetY) lo = mid;
    else hi = mid;
  }
  return signZ * (lo + hi) * 0.5;
}

// Verilen (x, y) için merkez kubbe duvarındaki gerçek Z koordinatını bulur
function findHallDomeZ(x, y, signZ) {
  const nx = x / MAIN_CAVE.hallRadius;
  const ny = Math.max(0.0, y - MAIN_CAVE.hallFloorY) / MAIN_CAVE.hallHeight;
  const rem = Math.max(0.02, 1.0 - nx * nx - ny * ny);
  return signZ * MAIN_CAVE.hallRadius * Math.sqrt(rem);
}

// 1) Lav tabanı bazalt kaya platformları
function buildRockPlatformSpecs() {
  const specs = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + 0.2;
    const dist = 695.0 + (i % 3) * 95.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const radius = 22.0 + (i % 3) * 6.0;
    const topY = 16.0 + (i % 4) * 4.5;
    specs.push({ x, z, radius, topY });
  }
  return specs;
}

// 2) Alt Yamaç: Dağın içine gerçek oyulmuş 4 küçük pusu/saklanma mağarası
function buildSmallAlcoveSpecs() {
  return [
    { angle: 0.48, floorY: 105.0, halfW: 19.0, wallH: 12.0, depth: 68.0 },
    { angle: 2.02, floorY: 152.0, halfW: 20.0, wallH: 12.5, depth: 72.0 },
    { angle: 3.65, floorY: 198.0, halfW: 19.0, wallH: 12.0, depth: 68.0 },
    { angle: 5.18, floorY: 242.0, halfW: 20.0, wallH: 12.5, depth: 70.0 }
  ].map((a) => {
    const mouthR = approxMountainRadiusAtY(a.floorY + a.wallH * 0.5) + 6.0;
    const dirX = Math.cos(a.angle);
    const dirZ = Math.sin(a.angle);
    return {
      ...a,
      mouthR,
      dirX,
      dirZ,
      sideX: -dirZ,
      sideZ: dirX,
      mouthX: dirX * mouthR,
      mouthZ: dirZ * mouthR,
      archR: a.halfW * 0.85
    };
  });
}

// 3) Doğu Kumsal ve Batı Kayalık Kıyılarında arkasına saklanılabilen büyük siper kayaları
function buildCaveCoverRockSpecs() {
  const raw = [
    // Doğu kumsal pusu kayaları
    { x: 162, z: 54, radius: 14.5, height: 26.0 },
    { x: 174, z: -8, radius: 16.0, height: 31.0 },
    { x: 156, z: -64, radius: 13.5, height: 24.0 },
    { x: 144, z: 18, radius: 10.5, height: 18.0 },
    // Batı kayalık kıyı büyük siper kayaları
    { x: -164, z: 52, radius: 17.5, height: 36.0 },
    { x: -176, z: -12, radius: 19.0, height: 40.0 },
    { x: -158, z: -68, radius: 16.5, height: 32.0 },
    { x: -142, z: 22, radius: 13.5, height: 25.0 },
    { x: -145, z: -38, radius: 12.5, height: 22.0 }
  ];
  return raw.map((r) => ({
    ...r,
    baseY: Math.max(MAIN_CAVE.lakeY - 1.0, evalCaveShoreHeight(r.x, r.z))
  }));
}

// 4) Zirve Arenası: 5 dev kavisli antik kaya monoliti (290m arena ölçeğine göre)
function buildSummitMonolithSpecs() {
  return [
    { centerAngle: -Math.PI * 0.78, baseHalfSpan: 0.26, baseY: 1128.0, height: 275.0, baseInnerR: 158.0, baseOuterR: 200.0, archIn: 68.0, hookDrop: 22.0 },
    { centerAngle: -Math.PI * 0.34, baseHalfSpan: 0.24, baseY: 1128.0, height: 242.0, baseInnerR: 160.0, baseOuterR: 198.0, archIn: 58.0, hookDrop: 18.0 },
    { centerAngle: Math.PI * 0.08, baseHalfSpan: 0.27, baseY: 1128.0, height: 292.0, baseInnerR: 158.0, baseOuterR: 202.0, archIn: 74.0, hookDrop: 25.0 },
    { centerAngle: Math.PI * 0.52, baseHalfSpan: 0.23, baseY: 1128.0, height: 232.0, baseInnerR: 160.0, baseOuterR: 196.0, archIn: 54.0, hookDrop: 17.0 },
    { centerAngle: Math.PI * 0.88, baseHalfSpan: 0.25, baseY: 1128.0, height: 262.0, baseInnerR: 159.0, baseOuterR: 199.0, archIn: 64.0, hookDrop: 20.0 }
  ];
}

function evalMonolithProfile(spec, v) {
  const halfSpan = spec.baseHalfSpan * (1.0 - 0.62 * Math.pow(v, 1.15));
  const outwardBelly = Math.sin(v * Math.PI) * 9.0 * (1.0 - v);
  const inwardArch = Math.pow(v, 1.55) * spec.archIn;
  const thickness = THREE.MathUtils.lerp(spec.baseOuterR - spec.baseInnerR, 9.5, Math.pow(v, 1.2));
  const innerR = spec.baseInnerR + outwardBelly - inwardArch;
  const outerR = innerR + thickness;
  const y = spec.baseY + v * spec.height - Math.pow(Math.max(0, v - 0.72) / 0.28, 2.0) * spec.hookDrop;
  return { halfSpan, innerR, outerR, y };
}

function createSummitMonolithGeometry(spec, seed) {
  const segU = 12;
  const segV = 14;
  const positions = [];
  const colors = [];
  const indices = [];

  const colRoot = new THREE.Color(0x3f3c3a);
  const colMid = new THREE.Color(0x5d5b59);
  const colTip = new THREE.Color(0x949ba6);
  const colFadedSlate = new THREE.Color(0x364a54);
  const tmpC = new THREE.Color();

  function samplePoint(u, v, isOuter) {
    const prof = evalMonolithProfile(spec, v);
    const localAng = spec.centerAngle + (u * 2.0 - 1.0) * prof.halfSpan;

    const centerPeak = Math.sin(u * Math.PI);
    const tipTaper = v > 0.78 ? (v - 0.78) / 0.22 : 0.0;
    const y = prof.y + (centerPeak - 0.5) * 16.0 * tipTaper;

    const baseR = isOuter ? prof.outerR : prof.innerR;
    const rough =
      (Math.sin(u * 11.0 + v * 9.0 + seed) * 2.4 + Math.cos(u * 19.0 - v * 13.0 + seed) * 1.2) *
      (1.0 - tipTaper * 0.55);
    const r = baseR + (isOuter ? rough : -rough * 0.65);

    const x = Math.cos(localAng) * r;
    const z = Math.sin(localAng) * r;

    const edgeDist = Math.min(u, 1.0 - u);
    const rim = THREE.MathUtils.clamp(v * 0.75 + (edgeDist < 0.16 ? (0.16 - edgeDist) * 2.4 : 0), 0, 1);
    tmpC.copy(colRoot).lerp(colMid, v * 0.85).lerp(colTip, rim * 0.48);
    if (!isOuter && v < 0.28) {
      tmpC.lerp(colFadedSlate, (1.0 - v / 0.28) * 0.14);
    }
    const shade = isOuter ? 0.9 : 1.04;
    return { x, y, z, r: tmpC.r * shade, g: tmpC.g * shade, b: tmpC.b * shade };
  }

  const cols = segU + 1;
  const rows = segV + 1;
  const faceVertCount = cols * rows;

  for (let side = 0; side < 2; side++) {
    const isOuter = side === 1;
    for (let vi = 0; vi <= segV; vi++) {
      const v = vi / segV;
      for (let ui = 0; ui <= segU; ui++) {
        const u = ui / segU;
        const p = samplePoint(u, v, isOuter);
        positions.push(p.x, p.y, p.z);
        colors.push(p.r, p.g, p.b);
      }
    }
  }

  for (let vi = 0; vi < segV; vi++) {
    for (let ui = 0; ui < segU; ui++) {
      const a0 = vi * cols + ui;
      const b0 = a0 + 1;
      const c0 = a0 + cols;
      const d0 = c0 + 1;
      indices.push(a0, b0, c0, b0, d0, c0);

      const a1 = faceVertCount + a0;
      const b1 = faceVertCount + b0;
      const c1 = faceVertCount + c0;
      const d1 = faceVertCount + d0;
      indices.push(a1, c1, b1, b1, c1, d1);
    }
  }

  for (let ui = 0; ui < segU; ui++) {
    const i0 = segV * cols + ui;
    const i1 = i0 + 1;
    const o0 = faceVertCount + i0;
    const o1 = faceVertCount + i1;
    indices.push(i0, i1, o0, i1, o1, o0);
  }

  for (let vi = 0; vi < segV; vi++) {
    const li0 = vi * cols;
    const li1 = (vi + 1) * cols;
    const lo0 = faceVertCount + li0;
    const lo1 = faceVertCount + li1;
    indices.push(li0, li1, lo0, li1, lo1, lo0);

    const ri0 = vi * cols + segU;
    const ri1 = (vi + 1) * cols + segU;
    const ro0 = faceVertCount + ri0;
    const ro1 = faceVertCount + ri1;
    indices.push(ri0, ro0, ri1, ri1, ro0, ro1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 5) Uçan Adalar: Yeni 1150m ölçeğe uygun (545-895m), yukarı çıktıkça sıklaşır
function buildFloatingIslandSpecs() {
  const rand = mulberry32(42071);

  const landable = [
    { angle: 0.45, distOffset: 115, y: 550, radius: 34.0, depth: 32.0, lush: true },
    { angle: 2.55, distOffset: 130, y: 600, radius: 32.0, depth: 30.0, lush: false },
    { angle: 4.35, distOffset: 110, y: 645, radius: 38.0, depth: 36.0, lush: true },
    { angle: 1.25, distOffset: 140, y: 690, radius: 31.0, depth: 29.0, lush: true },
    { angle: 3.45, distOffset: 120, y: 732, radius: 36.0, depth: 34.0, lush: false },
    { angle: 5.42, distOffset: 132, y: 770, radius: 34.0, depth: 32.0, lush: true },
    { angle: 2.02, distOffset: 148, y: 805, radius: 40.0, depth: 38.0, lush: false },
    { angle: 0.08, distOffset: 135, y: 836, radius: 35.0, depth: 33.0, lush: true },
    { angle: 2.95, distOffset: 125, y: 864, radius: 33.0, depth: 31.0, lush: false },
    { angle: 4.92, distOffset: 142, y: 888, radius: 37.0, depth: 35.0, lush: true }
  ].map((s) => {
    const mR = approxMountainRadiusAtY(s.y);
    const r = mR + s.distOffset;
    return {
      x: Math.cos(s.angle) * r,
      y: s.y,
      z: Math.sin(s.angle) * r,
      topY: s.y,
      radius: s.radius,
      depth: s.depth,
      lush: s.lush,
      rotY: rand() * Math.PI * 2
    };
  });

  const decorative = [];
  const decoCount = 54;
  for (let i = 0; i < decoCount; i++) {
    const altBias = 1.0 - Math.pow(rand(), 1.85);
    const y = 535.0 + altBias * 365.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const dist = mR + 68.0 + rand() * 240.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;

    let tooClose = false;
    for (let j = 0; j < landable.length; j++) {
      const l = landable[j];
      const d = Math.hypot(x - l.x, y - l.y, z - l.z);
      if (d < l.radius + 26.0) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const radius = 6.5 + rand() * 9.5;
    decorative.push({
      x,
      y,
      z,
      radius,
      depth: radius * (1.25 + rand() * 0.7),
      lush: rand() > 0.48,
      rotY: rand() * Math.PI * 2
    });
  }

  return { landable, decorative };
}

// --- ANALİTİK MAĞARA SDF FONKSİYONLARI (NEGATİF = MAĞARA BOŞLUĞU İÇİ) ---
function sdDProfile(side, up, halfW, wallH, archR) {
  const ax = Math.abs(side);
  const dFloor = -up;
  const dWall = ax - halfW;
  const dArch = Math.hypot(ax, Math.max(0.0, up - wallH)) - archR;
  const dSideOrRoof = up <= wallH ? dWall : dArch;
  return Math.max(dFloor, dSideOrRoof);
}

// 1) Ana Giriş D-Kesitli Koridor SDF (+Z, kubbenin içine derin uzanır)
function sdMainEntry(x, y, z) {
  const floorY = getMainEntryFloorY(z);
  const dProfile = sdDProfile(x, y - floorY, MAIN_CAVE.entryHalfW, MAIN_CAVE.entryWallH, MAIN_CAVE.entryHalfW);
  const dZ = Math.max(MAIN_CAVE.entryStartZ - z, z - MAIN_CAVE.entryEndZ);
  return Math.max(dProfile, dZ);
}

// 2) Merkez Dev Kubbe Salonu SDF (R=210m, H=150m)
function sdMainHall(x, y, z) {
  const up = y - (MAIN_CAVE.hallFloorY - 6.0);
  const dFloor = -up;
  const nx = x / MAIN_CAVE.hallRadius;
  const nz = z / MAIN_CAVE.hallRadius;
  const ny = Math.max(0.0, y - MAIN_CAVE.hallFloorY) / MAIN_CAVE.hallHeight;
  const ellip = Math.sqrt(nx * nx + nz * nz + ny * ny);
  const dDome = (ellip - 1.0) * 155.0;
  return Math.max(dFloor, dDome);
}

// 3) Arka Dar Silindir Çıkış Tüneli SDF (-Z, tavan-duvar arası üst köşeden kubbe içine derin uzanır)
function sdMainExit(x, y, z) {
  const cx = getExitCenterX(z);
  const cy = getExitCenterY(z);
  const dRad = Math.hypot(x - cx, y - cy) - MAIN_CAVE.exitRadius;
  const dZ = Math.max(MAIN_CAVE.exitEndZ - z, z - MAIN_CAVE.exitStartZ);
  return Math.max(dRad, dZ);
}

// 4) Alt Yamaç Küçük Pusu Mağarası SDF
function sdSmallAlcove(alc, x, y, z) {
  const dx = x - alc.mouthX;
  const dz = z - alc.mouthZ;
  const along = -(dx * alc.dirX + dz * alc.dirZ);
  const side = dx * alc.sideX + dz * alc.sideZ;
  const up = y - alc.floorY;

  const dProf = sdDProfile(side, up, alc.halfW, alc.wallH, alc.archR);
  const dLen = Math.max(-16.0 - along, along - alc.depth);
  return Math.max(dProf, dLen);
}

// --- MAĞARA GÖRSEL GEOMETRİ & YÜZEYE BİREBİR OTURAN SIZDIRMAZ KAYA YAKASI ÜRETİCİLERİ ---

function createDTubeShellGeometry(lenSegs, profSegs, sampleSectionFn, closeBackCap, seed) {
  const positions = [];
  const colors = [];
  const indices = [];
  const tmpC = new THREE.Color();

  const cols = profSegs + 1;
  for (let li = 0; li <= lenSegs; li++) {
    const t = li / lenSegs;
    for (let pi = 0; pi <= profSegs; pi++) {
      const s = pi / profSegs;
      const pt = sampleSectionFn(t, s, seed, tmpC);
      positions.push(pt.x, pt.y, pt.z);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  for (let li = 0; li < lenSegs; li++) {
    for (let pi = 0; pi < profSegs; pi++) {
      const a = li * cols + pi;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  if (closeBackCap) {
    const centerIdx = positions.length / 3;
    const backCenter = sampleSectionFn(1.0, -1, seed, tmpC);
    positions.push(backCenter.x, backCenter.y, backCenter.z);
    colors.push(tmpC.r * 0.72, tmpC.g * 0.72, tmpC.b * 0.72);

    const lastRow = lenSegs * cols;
    for (let pi = 0; pi < profSegs; pi++) {
      indices.push(lastRow + pi, centerIdx, lastRow + pi + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function evalDProfilePoint(s, halfW, wallH, archR) {
  if (s <= 0.28) {
    const u = s / 0.28;
    return { side: THREE.MathUtils.lerp(-halfW, halfW, u), up: 0.0, nx: 0, ny: -1, isFloor: true };
  }
  if (s <= 0.42) {
    const u = (s - 0.28) / 0.14;
    return { side: halfW, up: u * wallH, nx: 1, ny: 0, isFloor: false };
  }
  if (s <= 0.86) {
    const u = (s - 0.42) / 0.44;
    const ang = u * Math.PI;
    return {
      side: Math.cos(ang) * halfW,
      up: wallH + Math.sin(ang) * archR,
      nx: Math.cos(ang),
      ny: Math.sin(ang),
      isFloor: false
    };
  }
  const u = (s - 0.86) / 0.14;
  return { side: -halfW, up: (1.0 - u) * wallH, nx: -1, ny: 0, isFloor: false };
}

function createPortalFlangeGeometry(profSegs, flareWidth, mapPointFn, baseColorHex, seed) {
  const rings = 5;
  const positions = [];
  const colors = [];
  const indices = [];
  const col = new THREE.Color(baseColorHex);
  const cols = profSegs + 1;

  for (let ri = 0; ri <= rings; ri++) {
    const f = ri / rings;
    const expand = Math.pow(f, 0.85) * flareWidth;
    for (let pi = 0; pi <= profSegs; pi++) {
      const s = pi / profSegs;
      const pt = mapPointFn(s, expand, f, seed);
      positions.push(pt.x, pt.y, pt.z);
      const shade = (0.86 + Math.sin(s * 24.0 + ri * 2.1 + seed) * 0.12) * (1.0 - f * 0.12);
      colors.push(col.r * shade, col.g * shade, col.b * shade);
    }
  }

  for (let ri = 0; ri < rings; ri++) {
    for (let pi = 0; pi < profSegs; pi++) {
      const a = ri * cols + pi;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Merkez Dev Kubbe Salonu: Keskin kırıklı mağara kayalıkları + plato hizasına göre aynı rengin ton geçişi
// Plato altı koyu/gölgeli kaya -> orta geçiş tonu -> plato üstü su yansıması gibi daha aydınlık/parlak kaya tonu
function createMainHallDomeGeometry() {
  const segA = 96;
  const segV = 42;
  const positions = [];
  const colors = [];
  const indices = [];

  const colDarkRock = new THREE.Color(0x1b2127);   // Plato altı ve göl seviyesi (karanlık, nemli kaya)
  const colMidRock = new THREE.Color(0x3a454f);    // Plato hizası geçiş tonu
  const colBrightRock = new THREE.Color(0x748695); // Plato üstü (su yansıması gibi daha parlak kaya tonu)
  const colBakedMoss = new THREE.Color(0x1e5c52);  // Yosun ceplerinin kayaya verdiği doğal yumuşak parıltı
  const tmpC = new THREE.Color();

  for (let vi = 0; vi <= segV; vi++) {
    const v = vi / segV;
    const elev = v * (Math.PI * 0.5);
    const cosE = Math.cos(elev);
    const sinE = Math.sin(elev);

    for (let ai = 0; ai <= segA; ai++) {
      const ang = (ai / segA) * Math.PI * 2;
      const env = Math.sin(v * Math.PI);

      // Keskin kırıklı mağara kayası kabartması (toprak gibi pürüzsüz değil, katmanlı kayalık)
      const ridge1 = (1.0 - Math.abs(Math.sin(ang * 11.0 + v * 7.5))) * 6.5;
      const ridge2 = (1.0 - Math.abs(Math.cos(ang * 19.0 - v * 14.0))) * 3.4;
      const strataStep = Math.sin(v * 34.0 + Math.sin(ang * 7.0) * 0.8) * 2.1;
      const rough = (ridge1 + ridge2 + strataStep - 4.8) * env;

      const r = (MAIN_CAVE.hallRadius + rough) * cosE;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = MAIN_CAVE.hallFloorY - 2.0 + sinE * (MAIN_CAVE.hallHeight + 2.0) + rough * 0.38;
      positions.push(x, y, z);

      // Plato yüksekliğine (y=502m) göre aynı rengin ton geçişi
      const lowerToMid = THREE.MathUtils.smoothstep(y, 476.0, 510.0);
      const midToBright = THREE.MathUtils.smoothstep(y, 508.0, 588.0);
      tmpC.copy(colDarkRock).lerp(colMidRock, lowerToMid).lerp(colBrightRock, midToBright);

      // Üst kubbede hafif su yansıması parlaklığı dalgaları (plato üstünde belirgin)
      const causticWave =
        (Math.sin(x * 0.045 + z * 0.038) * Math.cos(x * 0.032 - z * 0.05) * 0.5 + 0.5) * midToBright;
      tmpC.multiplyScalar(0.88 + causticWave * 0.24 + (ridge1 / 6.5 - 0.5) * 0.14);

      // Nemli kaya ceplerinde yosun ışığının duvar kayasına gömülü yumuşak yansıması
      const mossPocket = Math.max(0.0, Math.sin(ang * 6.0 + v * 9.0) * Math.cos(ang * 4.0 - v * 5.0));
      const mossBand = THREE.MathUtils.smoothstep(y, 474.0, 495.0) * (1.0 - THREE.MathUtils.smoothstep(y, 545.0, 585.0));
      if (mossPocket > 0.45 && mossBand > 0.05) {
        tmpC.lerp(colBakedMoss, (mossPocket - 0.45) * 0.72 * mossBand);
      }

      colors.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  const cols = segA + 1;
  for (let vi = 0; vi < segV; vi++) {
    for (let ai = 0; ai < segA; ai++) {
      const a = vi * cols + ai;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;

      const cx = (positions[a * 3] + positions[d * 3]) * 0.5;
      const cy = (positions[a * 3 + 1] + positions[d * 3 + 1]) * 0.5;
      const cz = (positions[a * 3 + 2] + positions[d * 3 + 2]) * 0.5;

      if (cz > 140.0 && sdMainEntry(cx, cy, cz) < 1.2) continue;
      if (cz < -90.0 && sdMainExit(cx, cy, cz) < 1.2) continue;

      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 4 yönlü asimetrik mağara tabanı ve kıyıları (Doğu kumsal, Batı kayalık, Güney giriş sahanlığı, Kuzey derin göl)
function createCaveFloorAndShoresGeometry() {
  const segA = 88;
  const segR = 34;
  const maxR = MAIN_CAVE.hallRadius + 8.0;
  const positions = [];
  const colors = [];
  const indices = [];

  const colDeepMud = new THREE.Color(0x13191f);
  const colSandDark = new THREE.Color(0x52473d);
  const colSandMid = new THREE.Color(0x746552);   // Zirve arenasındaki kum tonu (mağara içi hafif sönük)
  const colSandDust = new THREE.Color(0x837562);
  const colWestRock = new THREE.Color(0x283038);
  const colWestHigh = new THREE.Color(0x3b444e);
  const colSouthStone = new THREE.Color(0x343c44);
  const tmpC = new THREE.Color();
  const tmpBeach = new THREE.Color();
  const tmpWest = new THREE.Color();

  for (let ri = 0; ri <= segR; ri++) {
    const r = (ri / segR) * maxR;
    for (let ai = 0; ai <= segA; ai++) {
      const ang = (ai / segA) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = evalCaveShoreHeight(x, z);
      positions.push(x, y, z);

      const eastMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(wrapAngleDiff(ang, 0.08)), 0.55, 0.98);
      const westMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(wrapAngleDiff(ang, Math.PI - 0.06)), 0.52, 0.95);
      const aboveWater = THREE.MathUtils.smoothstep(y, MAIN_CAVE.lakeY - 0.6, MAIN_CAVE.lakeY + 1.8);

      tmpC.copy(colDeepMud);
      if (z > 135.0 && Math.abs(x) < 64.0) {
        tmpC.lerp(colSouthStone, aboveWater);
      } else if (eastMask > 0.05 && aboveWater > 0.02) {
        const nS = Math.sin(x * 0.06 + z * 0.05) * 0.5 + 0.5;
        const nD = Math.cos(x * 0.09 - z * 0.08) * 0.5 + 0.5;
        tmpBeach.copy(colSandDark).lerp(colSandMid, nS * 0.72).lerp(colSandDust, nD * 0.35);
        tmpC.lerp(tmpBeach, aboveWater * eastMask);
      } else if (westMask > 0.05 && aboveWater > 0.02) {
        const rockTone = THREE.MathUtils.smoothstep(y, MAIN_CAVE.lakeY + 1.0, MAIN_CAVE.lakeY + 8.5);
        tmpWest.copy(colWestRock).lerp(colWestHigh, rockTone);
        tmpC.lerp(tmpWest, aboveWater * westMask);
      }

      const shade = 0.88 + Math.sin(x * 0.05 + z * 0.045) * 0.12;
      colors.push(tmpC.r * shade, tmpC.g * shade, tmpC.b * shade);
    }
  }

  const stride = segA + 1;
  for (let ri = 0; ri < segR; ri++) {
    for (let ai = 0; ai < segA; ai++) {
      const a = ri * stride + ai;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Doğal traverten/kaya platosu geometrisi: düz sığ havuz tabanı, kırık doğal kenar dudağı ve göle inen pürüzlü etek
function createNaturalPlateauGeometry(tier, baseBottomY) {
  const segA = 44;
  const skirtSegs = 6;
  const positions = [];
  const colors = [];
  const indices = [];

  // Aynı kaya rengi ailesi: üst havuz kenarı aydınlık, göl dibine indikçe koyulaşır
  const colTopLight = new THREE.Color(0x6e7d8a);
  const colRimBright = new THREE.Color(0x82919e);
  const colSkirtMid = new THREE.Color(0x3e4953);
  const colSkirtDark = new THREE.Color(0x1b2228);
  const tmpC = new THREE.Color();

  // 1) Düz sığ havuz tabanı (merkez + iç halka)
  const centerIdx = 0;
  positions.push(tier.cx, tier.floorY, tier.cz);
  colors.push(colTopLight.r * 0.92, colTopLight.g * 0.92, colTopLight.b * 0.92);

  const ringInnerStart = 1;
  for (let ai = 0; ai <= segA; ai++) {
    const ang = (ai / segA) * Math.PI * 2;
    const r = evalPlateauRadius(tier, ang) * 0.88;
    positions.push(tier.cx + Math.cos(ang) * r, tier.floorY, tier.cz + Math.sin(ang) * r);
    const shade = 0.92 + Math.sin(ang * 6.0 + tier.seedA) * 0.08;
    colors.push(colTopLight.r * shade, colTopLight.g * shade, colTopLight.b * shade);
  }
  for (let ai = 0; ai < segA; ai++) {
    indices.push(centerIdx, ringInnerStart + ai + 1, ringInnerStart + ai);
  }

  // 2) Doğal yükseltilmiş kırık havuz dudağı (su taşma gedikleri yer yer alçalır)
  const rimStart = positions.length / 3;
  for (let ai = 0; ai <= segA; ai++) {
    const ang = (ai / segA) * Math.PI * 2;
    const r = evalPlateauRadius(tier, ang);
    const notch = Math.pow(Math.max(0, Math.sin(ang * 3.0 - tier.seedB)), 4.0);
    const rimY = tier.floorY + tier.rimH * (1.0 - notch * 0.82) + Math.sin(ang * 13.0 + tier.seedA) * 0.22;
    positions.push(tier.cx + Math.cos(ang) * r, rimY, tier.cz + Math.sin(ang) * r);
    const shade = 0.94 + Math.cos(ang * 9.0 + tier.seedB) * 0.08;
    colors.push(colRimBright.r * shade, colRimBright.g * shade, colRimBright.b * shade);
  }
  for (let ai = 0; ai < segA; ai++) {
    const i0 = ringInnerStart + ai;
    const i1 = i0 + 1;
    const r0 = rimStart + ai;
    const r1 = r0 + 1;
    indices.push(i0, i1, r0, i1, r1, r0);
  }

  // 3) Göle kadar inen pürüzlü, kademeli doğal kaya eteği
  const skirtStart = positions.length / 3;
  const cols = segA + 1;
  for (let si = 0; si <= skirtSegs; si++) {
    const f = si / skirtSegs;
    for (let ai = 0; ai <= segA; ai++) {
      const ang = (ai / segA) * Math.PI * 2;
      const baseR = evalPlateauRadius(tier, ang);
      const flare = 1.0 + f * 0.22;
      const strataBulge = Math.sin(f * Math.PI * 4.5 + ang * 4.0 + tier.seedA) * 2.2 * Math.sin(f * Math.PI);
      const crag = Math.cos(ang * 11.0 - f * 7.0 + tier.seedB) * 1.4 * f;
      const r = baseR * flare + strataBulge + crag;

      const notch = Math.pow(Math.max(0, Math.sin(ang * 3.0 - tier.seedB)), 4.0);
      const topY = tier.floorY + tier.rimH * (1.0 - notch * 0.82);
      const y = THREE.MathUtils.lerp(topY, baseBottomY, f);

      positions.push(tier.cx + Math.cos(ang) * r, y, tier.cz + Math.sin(ang) * r);

      tmpC
        .copy(colRimBright)
        .lerp(colSkirtMid, THREE.MathUtils.smoothstep(f, 0.05, 0.55))
        .lerp(colSkirtDark, THREE.MathUtils.smoothstep(f, 0.45, 1.0));
      const shade = 0.86 + Math.sin(ang * 8.0 + si * 1.7) * 0.14;
      colors.push(tmpC.r * shade, tmpC.g * shade, tmpC.b * shade);
    }
  }

  for (let si = 0; si < skirtSegs; si++) {
    for (let ai = 0; ai < segA; ai++) {
      const a = skirtStart + si * cols + ai;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Platonun üstündeki sığ su yüzeyi (organik kenarlı)
function createPlateauWaterGeometry(tier) {
  const segA = 40;
  const positions = [tier.cx, tier.waterY, tier.cz];
  const indices = [];
  for (let ai = 0; ai <= segA; ai++) {
    const ang = (ai / segA) * Math.PI * 2;
    const r = evalPlateauRadius(tier, ang) * 0.96;
    positions.push(tier.cx + Math.cos(ang) * r, tier.waterY, tier.cz + Math.sin(ang) * r);
  }
  for (let ai = 0; ai < segA; ai++) {
    indices.push(0, ai + 2, ai + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Merkezdeki doğal, kalın, katmanlı, kırık-dökük kaya kaynak yükseltisi (tamamen doğal aşınmış yapı)
function createNaturalSourceSpireGeometry() {
  const segA = 32;
  const segV = 24;
  const positions = [];
  const colors = [];
  const indices = [];

  const colBase = new THREE.Color(0x525f6a);
  const colMid = new THREE.Color(0x6c7c89);
  const colTop = new THREE.Color(0x8595a3);
  const colWetChannel = new THREE.Color(0x3c525e);
  const tmpC = new THREE.Color();

  for (let vi = 0; vi <= segV; vi++) {
    const v = vi / segV;
    const baseTaper = THREE.MathUtils.lerp(CAVE_SPIRE.baseR, CAVE_SPIRE.topR, Math.pow(v, 0.88));
    const strataLedge = Math.sin(v * Math.PI * 16.0) * 1.45 * (1.0 - v * 0.45);

    for (let ai = 0; ai <= segA; ai++) {
      const ang = (ai / segA) * Math.PI * 2;

      // Suyun kendi yolunu açtığı 3 doğal aşınma oluğu
      const channel1 = Math.exp(-Math.pow(wrapAngleDiff(ang, 1.15) / 0.32, 2.0));
      const channel2 = Math.exp(-Math.pow(wrapAngleDiff(ang, 2.35) / 0.34, 2.0));
      const channel3 = Math.exp(-Math.pow(wrapAngleDiff(ang, -0.55) / 0.3, 2.0));
      const waterCarve = (channel1 + channel2 + channel3) * 2.8 * Math.sin(v * Math.PI);

      // Rastgele kırık kaya çıkıntıları ve kusurlu yatay basamaklar
      const rockJitter =
        Math.sin(ang * 5.0 + v * 9.0) * 1.85 +
        Math.cos(ang * 9.0 - v * 15.0) * 1.15 +
        Math.sin(ang * 13.0 + Math.floor(v * 8.0) * 2.1) * 0.95;

      const r = Math.max(1.8, baseTaper + strataLedge + rockJitter - waterCarve);
      const wobbleX = Math.sin(v * 3.8) * 1.6;
      const wobbleZ = Math.cos(v * 3.1) * 1.4;

      const x = CAVE_SPIRE.cx + wobbleX + Math.cos(ang) * r;
      const z = CAVE_SPIRE.cz + wobbleZ + Math.sin(ang) * r;
      const y = CAVE_SPIRE.baseY + v * CAVE_SPIRE.height + (v > 0.92 ? Math.sin(ang * 4.0) * 1.8 : 0.0);
      positions.push(x, y, z);

      tmpC.copy(colBase).lerp(colMid, v * 0.7).lerp(colTop, Math.pow(v, 1.5));
      if (waterCarve > 0.7) {
        tmpC.lerp(colWetChannel, THREE.MathUtils.clamp(waterCarve / 3.0, 0, 0.55));
      }
      const shade = 0.85 + Math.sin(ang * 7.0 + v * 12.0) * 0.15;
      colors.push(tmpC.r * shade, tmpC.g * shade, tmpC.b * shade);
    }
  }

  const cols = segA + 1;
  for (let vi = 0; vi < segV; vi++) {
    for (let ai = 0; ai < segA; ai++) {
      const a = vi * cols + ai;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Kırık doğal tepe kapağı
  const topCenterIdx = positions.length / 3;
  positions.push(
    CAVE_SPIRE.cx + Math.sin(3.8) * 1.6,
    CAVE_SPIRE.baseY + CAVE_SPIRE.height - 1.5,
    CAVE_SPIRE.cz + Math.cos(3.1) * 1.4
  );
  colors.push(colTop.r * 0.82, colTop.g * 0.82, colTop.b * 0.82);
  const lastRow = segV * cols;
  for (let ai = 0; ai < segA; ai++) {
    indices.push(lastRow + ai, topCenterIdx, lastRow + ai + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Kavisli akan şelale şeridi geometrisi (üst kenardan parabolik olarak alttaki havuza/göle akar)
function createWaterfallRibbonGeometry(startX, startY, startZ, dirX, dirZ, dropDist, outThrow, widthTop, widthBot) {
  const segV = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  const sideX = -dirZ;
  const sideZ = dirX;

  for (let vi = 0; vi <= segV; vi++) {
    const f = vi / segV;
    const out = Math.sin(f * Math.PI * 0.5) * outThrow;
    const y = startY - Math.pow(f, 1.55) * dropDist;
    const hw = THREE.MathUtils.lerp(widthTop, widthBot, f) * 0.5;
    const cx = startX + dirX * out;
    const cz = startZ + dirZ * out;

    positions.push(cx - sideX * hw, y, cz - sideZ * hw);
    positions.push(cx + sideX * hw, y, cz + sideZ * hw);
    uvs.push(0, f * (dropDist / 16.0));
    uvs.push(1, f * (dropDist / 16.0));
  }

  for (let vi = 0; vi < segV; vi++) {
    const a = vi * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createMountainMap(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const disposableTexs = [];

  MAIN_CAVE.entryRampEndZ = findMountainSurfaceZ(0.0, MAIN_CAVE.entryOuterFloorY, 1.0);

  // Boğaz'ın arka plan gökyüzü kubbesi Dağ'ın uzay gökyüzünü kapatmasın diye geçici gizle
  const hiddenForeignSky = [];
  scene.traverse((obj) => {
    if (obj === root || obj === scene) return;
    if (
      obj.isMesh &&
      obj.material &&
      obj.material.side === THREE.BackSide &&
      obj.geometry &&
      obj.geometry.type === 'SphereGeometry'
    ) {
      hiddenForeignSky.push({ obj, prevVisible: obj.visible });
      obj.visible = false;
    }
  });

  const rockPlatforms = buildRockPlatformSpecs();
  const smallAlcoves = buildSmallAlcoveSpecs();
  const caveCoverRocks = buildCaveCoverRockSpecs();
  const summitMonoliths = buildSummitMonolithSpecs();
  const { landable: landableIslands, decorative: decorativeRocks } = buildFloatingIslandSpecs();

  const mountainHemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x3b2422, 0.78);
  root.add(mountainHemiLight);

  // --- 1) İRTİFAYA BAĞLI UZAY GÖKYÜZÜ KUBBESİ VE YILDIZLAR (fog: false) ---
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color(0x3878c8) },
    uHorizonColor: { value: new THREE.Color(0x9ec5e8) },
    uBottomColor: { value: new THREE.Color(0x281e22) }
  };
  const skyGeo = new THREE.SphereGeometry(3800, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.58))
          : mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.5));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  root.add(skyDome);
  disposableGeos.push(skyGeo);
  disposableMats.push(skyMat);

  const starCount = 1800;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(1.0 - v * 0.92);
    const rad = 3500;
    starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.cos(phi);
    starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6f2ff,
    size: 4.5,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.0,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.frustumCulled = false;
  starField.renderOrder = -99;
  root.add(starField);
  disposableGeos.push(starGeo);
  disposableMats.push(starMat);

  // --- 2) YÜKSEK ÇÖZÜNÜRLÜKLÜ POLAR DAĞ GÖVDESİ (SIKI MAĞARA DELİKLERİ) ---
  function isMountainSurfaceCavePortal(x, y, z) {
    if (z > 370.0 && sdMainEntry(x, y, z) < 1.2) return true;
    if (z < -330.0 && sdMainExit(x, y, z) < 1.2) return true;
    if (y >= 95.0 && y <= 290.0) {
      for (let i = 0; i < smallAlcoves.length; i++) {
        if (sdSmallAlcove(smallAlcoves[i], x, y, z) < 0.8) return true;
      }
    }
    return false;
  }

  const radialSegs = 148;
  const ringSegs = 112;
  const maxMountainR = MOUNTAIN_CONFIG.baseRadius + 90.0;

  const mPositions = [];
  const mColors = [];
  const mIndices = [];

  const colLavaRock = new THREE.Color(0x281e20);
  const colMistySlope = new THREE.Color(0x3a4350);
  const colMidGranite = new THREE.Color(0x6d747e);
  const colHighStone = new THREE.Color(0x888480);
  const colArenaDirt = new THREE.Color(0x52473d);
  const colArenaSand = new THREE.Color(0x7c6c58);
  const colArenaDust = new THREE.Color(0x91836f);
  const colArenaBasalt = new THREE.Color(0x3a3736);
  const tmpColor = new THREE.Color();

  for (let ri = 0; ri <= ringSegs; ri++) {
    const frac = ri / ringSegs;
    const r = frac * maxMountainR;
    for (let ai = 0; ai <= radialSegs; ai++) {
      const ang = (ai / radialSegs) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = evalMountainTerrainHeight(x, z);
      mPositions.push(x, y, z);

      if (r <= MOUNTAIN_CONFIG.arenaFlatRadius + 5.0 && y >= MOUNTAIN_CONFIG.arenaFloorY - 3.0) {
        const nSand = Math.sin(x * 0.042 + Math.cos(z * 0.036) * 1.4) * 0.5 + 0.5;
        const nDust = Math.cos(x * 0.072 - z * 0.064) * 0.5 + 0.5;
        const nRock = Math.sin(x * 0.11 + z * 0.095) * 0.5 + 0.5;
        const edgeDust = THREE.MathUtils.smoothstep(r, 75.0, MOUNTAIN_CONFIG.arenaFlatRadius);

        tmpColor.copy(colArenaDirt);
        tmpColor.lerp(colArenaBasalt, Math.pow(nRock, 2.0) * 0.45 * (1.0 - edgeDust * 0.5));
        tmpColor.lerp(colArenaSand, nSand * 0.52 + edgeDust * 0.25);
        tmpColor.lerp(colArenaDust, Math.pow(nDust, 1.8) * 0.34 + edgeDust * 0.18);
      } else if (y < 95.0) {
        tmpColor.copy(colLavaRock).lerp(colMistySlope, THREE.MathUtils.clamp(y / 95.0, 0, 1));
      } else if (y < 330.0) {
        tmpColor.copy(colMistySlope);
      } else if (y < 860.0) {
        tmpColor.copy(colMistySlope).lerp(colMidGranite, THREE.MathUtils.clamp((y - 330.0) / 320.0, 0, 1));
      } else {
        tmpColor.copy(colMidGranite).lerp(colHighStone, THREE.MathUtils.clamp((y - 860.0) / 260.0, 0, 1));
      }

      const shade = 0.91 + Math.sin(x * 0.04 + z * 0.038) * 0.09;
      mColors.push(tmpColor.r * shade, tmpColor.g * shade, tmpColor.b * shade);
    }
  }

  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringSegs; ri++) {
    for (let ai = 0; ai < radialSegs; ai++) {
      const a = ri * stride + ai;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;

      const cx = (mPositions[a * 3] + mPositions[c * 3]) * 0.5;
      const cy = (mPositions[a * 3 + 1] + mPositions[c * 3 + 1]) * 0.5;
      const cz = (mPositions[a * 3 + 2] + mPositions[c * 3 + 2]) * 0.5;

      if (isMountainSurfaceCavePortal(cx, cy, cz)) continue;

      if (cz < -320.0) {
        const hitsExit =
          sdMainExit(mPositions[a * 3], mPositions[a * 3 + 1], mPositions[a * 3 + 2]) < 1.0 ||
          sdMainExit(mPositions[b * 3], mPositions[b * 3 + 1], mPositions[b * 3 + 2]) < 1.0 ||
          sdMainExit(mPositions[c * 3], mPositions[c * 3 + 1], mPositions[c * 3 + 2]) < 1.0 ||
          sdMainExit(mPositions[d * 3], mPositions[d * 3 + 1], mPositions[d * 3 + 2]) < 1.0;
        if (hitsExit) continue;
      }

      mIndices.push(a, d, b, d, c, b);
    }
  }

  const mountainGeo = new THREE.BufferGeometry();
  mountainGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPositions, 3));
  mountainGeo.setAttribute('color', new THREE.Float32BufferAttribute(mColors, 3));
  mountainGeo.setIndex(mIndices);
  mountainGeo.computeVertexNormals();

  const mountainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true
  });
  root.add(new THREE.Mesh(mountainGeo, mountainMat));
  disposableGeos.push(mountainGeo);
  disposableMats.push(mountainMat);

  // --- 3) DEV İKİ TARAFLI DOĞAL MAĞARA KOMPLEKSİ & YERALTI EKOSİSTEMİ ---
  const caveShellMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
    side: THREE.DoubleSide
  });
  const caveStoneMat = new THREE.MeshStandardMaterial({
    color: 0x353d45,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true
  });
  const caveDarkRockMat = new THREE.MeshStandardMaterial({
    color: 0x262d34,
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true
  });
  disposableMats.push(caveShellMat, caveStoneMat, caveDarkRockMat);

  const dummy = new THREE.Object3D();
  const caveRand = mulberry32(60413);

  // A) Ana Giriş Koridoru (+Z)
  const colEntrySunlit = new THREE.Color(0x6e6a62);
  const colEntryDeep = new THREE.Color(0x28323c);
  const entryShellGeo = createDTubeShellGeometry(
    42,
    28,
    (t, s, seed, outC) => {
      const p = evalDProfilePoint(s, MAIN_CAVE.entryHalfW, MAIN_CAVE.entryWallH, MAIN_CAVE.entryHalfW);
      const outerY = MAIN_CAVE.entryOuterFloorY + p.up;
      const innerY = MAIN_CAVE.hallFloorY + 1.4 + p.up;
      const zOuter = findMountainSurfaceZ(p.side, outerY, 1.0) + 1.2;
      const zInner = findHallDomeZ(p.side, innerY, 1.0) - 2.0;
      const z = THREE.MathUtils.lerp(zOuter, zInner, t);
      const floorY = getMainEntryFloorY(z);
      const env = Math.sin(t * Math.PI);
      const rough = p.isFloor
        ? 0.0
        : (Math.sin(t * 32.0 + s * 21.0 + seed) * 1.9 + Math.cos(t * 20.0 - s * 31.0) * 0.95) * env;
      const side = p.side + p.nx * rough * 0.75;
      const up = p.up + (p.isFloor ? 0 : p.ny * rough * 0.65);
      outC.copy(colEntrySunlit).lerp(colEntryDeep, THREE.MathUtils.smoothstep(t, 0.06, 0.74));
      return { x: side, y: floorY + up, z };
    },
    false,
    1.7
  );
  root.add(new THREE.Mesh(entryShellGeo, caveShellMat));
  disposableGeos.push(entryShellGeo);

  const entryOuterFlange = createPortalFlangeGeometry(
    28,
    38.0,
    (s, expand, f, seed) => {
      const p = evalDProfilePoint(s, MAIN_CAVE.entryHalfW, MAIN_CAVE.entryWallH, MAIN_CAVE.entryHalfW);
      const rough = Math.sin(s * 18.0 + seed) * 2.2 * f;
      const fx = p.side + p.nx * (expand + rough);
      const fy = MAIN_CAVE.entryOuterFloorY + p.up + p.ny * (expand + rough);
      const surfZ = findMountainSurfaceZ(fx, fy, 1.0);
      const zOffset = THREE.MathUtils.lerp(1.5, -4.0, f);
      return { x: fx, y: fy, z: surfZ + zOffset };
    },
    0x565e68,
    1.1
  );
  root.add(new THREE.Mesh(entryOuterFlange, caveShellMat));
  disposableGeos.push(entryOuterFlange);

  const entryInnerFlange = createPortalFlangeGeometry(
    28,
    36.0,
    (s, expand, f, seed) => {
      const p = evalDProfilePoint(s, MAIN_CAVE.entryHalfW, MAIN_CAVE.entryWallH, MAIN_CAVE.entryHalfW);
      const rough = Math.sin(s * 20.0 + seed) * 2.0 * f;
      const fx = p.side + p.nx * (expand + rough);
      const fy = MAIN_CAVE.hallFloorY + 1.4 + p.up + (p.isFloor ? -expand * 0.35 : p.ny * (expand + rough));
      const domeZ = findHallDomeZ(fx, Math.max(MAIN_CAVE.hallFloorY, fy), 1.0);
      const zOffset = THREE.MathUtils.lerp(-2.0, 5.0, f);
      return { x: fx, y: fy, z: domeZ + zOffset };
    },
    0x252d35,
    2.3
  );
  root.add(new THREE.Mesh(entryInnerFlange, caveShellMat));
  disposableGeos.push(entryInnerFlange);

  // Ana girişte 18 dev taş basamak (çarpışmada takılmasız yumuşak rampa)
  const stepCount = 18;
  const stepStartZ = MAIN_CAVE.entryRampEndZ - 3.0;
  const stepDepth = (stepStartZ - MAIN_CAVE.entryRampStartZ) / stepCount;
  const stepGeo = new THREE.BoxGeometry(MAIN_CAVE.entryHalfW * 2.04, 7.2, stepDepth + 2.2);
  disposableGeos.push(stepGeo);
  const stepInst = new THREE.InstancedMesh(stepGeo, caveStoneMat, stepCount);
  for (let si = 0; si < stepCount; si++) {
    const zMid = stepStartZ - (si + 0.5) * stepDepth;
    const stepTopY = getMainEntryFloorY(zMid);
    dummy.position.set(0, stepTopY - 3.65, zMid);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stepInst.setMatrixAt(si, dummy.matrix);
  }
  stepInst.instanceMatrix.needsUpdate = true;
  root.add(stepInst);

  // Tasarım okunabilirliği için dengeli mağara içi aydınlatma (tavan deliği/ışık huzmesi henüz yok):
  // Merkez plato aydınlık ve net; dış göl/kumsal/kayalık kenarları daha sönük ve loş kalır
  const entryLight = new THREE.PointLight(0xffe4b8, 2.6, 290, 1.25);
  entryLight.position.set(0, MAIN_CAVE.entryOuterFloorY + 34.0, MAIN_CAVE.entryRampEndZ - 20.0);
  root.add(entryLight);

  const plateauKeyLight = new THREE.PointLight(0xdff4ff, 3.8, 265, 1.45);
  plateauKeyLight.position.set(0, CAVE_SPIRE.baseY + 52.0, 10.0);
  root.add(plateauKeyLight);

  const plateauPoolBounce = new THREE.PointLight(0x88d4e8, 2.0, 155, 1.5);
  plateauPoolBounce.position.set(2.0, 508.0, 26.0);
  root.add(plateauPoolBounce);

  // B) Merkez Dev Kubbe Salonu + 4 Yönlü Asimetrik Kıyılar + Çevre Gölü
  const hallDomeGeo = createMainHallDomeGeometry();
  root.add(new THREE.Mesh(hallDomeGeo, caveShellMat));
  disposableGeos.push(hallDomeGeo);

  const caveShoreGeo = createCaveFloorAndShoresGeometry();
  root.add(new THREE.Mesh(caveShoreGeo, caveShellMat));
  disposableGeos.push(caveShoreGeo);

  // Çevre derin göl su yüzeyi (kuzeyde doğrudan duvara vurur, doğu/batı kıyılar üstüne çıkar)
  const lakeGeo = new THREE.CircleGeometry(MAIN_CAVE.hallRadius + 4.0, 72);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x0d2e38,
    emissive: new THREE.Color(0x071d24),
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.32,
    transparent: true,
    opacity: 0.88
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.y = MAIN_CAVE.lakeY;
  root.add(lakeMesh);
  disposableGeos.push(lakeGeo);
  disposableMats.push(lakeMat);

  // C) MERKEZ ADA: 3 BASAMAKLI DOĞAL SU PLATOSU + DOĞAL KATMANLI KAYA KULESİ + ŞELALELER
  const plateauWaterMat = new THREE.MeshStandardMaterial({
    color: 0x3b8ea5,
    emissive: new THREE.Color(0x1b596e),
    emissiveIntensity: 0.32,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.68
  });
  disposableMats.push(plateauWaterMat);

  CAVE_PLATEAU_TIERS.forEach((tier) => {
    const pGeo = createNaturalPlateauGeometry(tier, MAIN_CAVE.lakeY - 4.0);
    root.add(new THREE.Mesh(pGeo, caveShellMat));
    disposableGeos.push(pGeo);

    const wGeo = createPlateauWaterGeometry(tier);
    root.add(new THREE.Mesh(wGeo, plateauWaterMat));
    disposableGeos.push(wGeo);
  });

  // Ortadaki doğal, kalın, katmanlı ve kırık dökük kaya kaynak yükseltisi
  const spireGeo = createNaturalSourceSpireGeometry();
  root.add(new THREE.Mesh(spireGeo, caveShellMat));
  disposableGeos.push(spireGeo);

  // Akan şelale şeritleri ve düştükleri noktalarda hafif su köpüğü halkaları
  const waterfallTex = createWaterfallTexture();
  disposableTexs.push(waterfallTex);
  const waterfallMat = new THREE.MeshBasicMaterial({
    map: waterfallTex,
    color: 0xd8f3fa,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  disposableMats.push(waterfallMat);

  const foamSpots = [];
  function addWaterfall(startX, startY, startZ, dirX, dirZ, targetY, outThrow, wTop, wBot) {
    const drop = Math.max(2.0, startY - targetY);
    const wfGeo = createWaterfallRibbonGeometry(startX, startY, startZ, dirX, dirZ, drop, outThrow, wTop, wBot);
    root.add(new THREE.Mesh(wfGeo, waterfallMat));
    disposableGeos.push(wfGeo);
    foamSpots.push({ x: startX + dirX * outThrow, y: targetY + 0.18, z: startZ + dirZ * outThrow, r: wBot * 0.72 });
  }

  // 1) Merkez kaya kulesinin aşınmış oluklarından 1. platoya akan 3 su kolu
  [1.15, 2.35, -0.55].forEach((ang, idx) => {
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const srcY = CAVE_SPIRE.baseY + 34.0 - idx * 3.5;
    const srcR = 8.2 + idx * 0.6;
    addWaterfall(
      CAVE_SPIRE.cx + dirX * srcR,
      srcY,
      CAVE_SPIRE.cz + dirZ * srcR,
      dirX,
      dirZ,
      CAVE_PLATEAU_TIERS[0].waterY,
      5.5,
      3.8,
      6.4
    );
  });

  // 2) 1. Platodan 2. Platoya, yan loba ve doğrudan kuzey gölüne taşan şelaleler
  const t1 = CAVE_PLATEAU_TIERS[0];
  const t2 = CAVE_PLATEAU_TIERS[1];
  const t2b = CAVE_PLATEAU_TIERS[2];
  const t3 = CAVE_PLATEAU_TIERS[3];

  [
    { tier: t1, ang: 1.05, targetY: t2.waterY, outThrow: 5.5, wT: 7.0, wB: 9.5 },
    { tier: t1, ang: 1.48, targetY: t2.waterY, outThrow: 5.0, wT: 5.5, wB: 7.5 },
    { tier: t1, ang: 2.48, targetY: t2b.waterY, outThrow: 4.5, wT: 5.5, wB: 7.8 },
    { tier: t1, ang: -1.35, targetY: MAIN_CAVE.lakeY, outThrow: 9.0, wT: 6.0, wB: 10.5 },
    { tier: t2, ang: 1.85, targetY: t3.waterY, outThrow: 4.8, wT: 6.5, wB: 8.8 },
    { tier: t2, ang: 0.78, targetY: MAIN_CAVE.lakeY, outThrow: 6.8, wT: 5.2, wB: 8.2 },
    { tier: t2b, ang: 2.15, targetY: t3.waterY, outThrow: 4.5, wT: 5.0, wB: 7.2 },
    { tier: t3, ang: 1.25, targetY: MAIN_CAVE.lakeY, outThrow: 4.6, wT: 7.5, wB: 10.2 },
    { tier: t3, ang: 2.05, targetY: MAIN_CAVE.lakeY, outThrow: 4.4, wT: 6.2, wB: 8.8 }
  ].forEach((wf) => {
    const dirX = Math.cos(wf.ang);
    const dirZ = Math.sin(wf.ang);
    const edgeR = evalPlateauRadius(wf.tier, wf.ang) - 0.6;
    addWaterfall(
      wf.tier.cx + dirX * edgeR,
      wf.tier.waterY + 0.1,
      wf.tier.cz + dirZ * edgeR,
      dirX,
      dirZ,
      wf.targetY,
      wf.outThrow,
      wf.wT,
      wf.wB
    );
  });

  // Şelale düşüş noktalarında köpük halkaları (InstancedMesh)
  const foamGeo = new THREE.RingGeometry(0.42, 1.0, 14);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xd8f3fa,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  disposableGeos.push(foamGeo);
  disposableMats.push(foamMat);
  const foamInst = new THREE.InstancedMesh(foamGeo, foamMat, foamSpots.length);
  foamSpots.forEach((fs, idx) => {
    dummy.position.set(fs.x, fs.y, fs.z);
    dummy.rotation.set(0, idx * 0.8, 0);
    dummy.scale.set(fs.r, 1.0, fs.r);
    dummy.updateMatrix();
    foamInst.setMatrixAt(idx, dummy.matrix);
  });
  foamInst.instanceMatrix.needsUpdate = true;
  root.add(foamInst);

  // D) Doğu Kumsal ve Batı Kayalık Kıyı Siper Kayaları + Doğal Kıyı Yeşilliği
  const coverRockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  disposableGeos.push(coverRockGeo);
  caveCoverRocks.forEach((cr, idx) => {
    const mesh = new THREE.Mesh(coverRockGeo, caveDarkRockMat);
    mesh.scale.set(cr.radius, cr.height * 0.62, cr.radius * 0.92);
    mesh.position.set(cr.x, cr.baseY + cr.height * 0.34, cr.z);
    mesh.rotation.set(0.14, idx * 1.15, 0.08);
    root.add(mesh);
  });

  // Kıyı ve plato kenarlarında doğal yeşil yosun minderleri ve yeraltı bitkileri (InstancedMesh — parlama yok, doğal yeşil)
  const greeneryGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const greeneryMat = new THREE.MeshStandardMaterial({
    color: 0x2a6642,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true
  });
  disposableGeos.push(greeneryGeo);
  disposableMats.push(greeneryMat);

  const greenItems = [];
  CAVE_PLATEAU_TIERS.forEach((tier) => {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (caveRand() - 0.5) * 0.25;
      const r = evalPlateauRadius(tier, ang) * (0.94 + caveRand() * 0.08);
      const s = 1.6 + caveRand() * 2.6;
      greenItems.push({
        x: tier.cx + Math.cos(ang) * r,
        y: tier.floorY + tier.rimH * 0.65,
        z: tier.cz + Math.sin(ang) * r,
        sx: s * 1.35,
        sy: s * 0.55,
        sz: s * 1.25
      });
    }
  });
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + caveRand() * 0.3;
    const r = CAVE_SPIRE.baseR + 0.5 + caveRand() * 2.5;
    const s = 1.8 + caveRand() * 2.4;
    greenItems.push({
      x: CAVE_SPIRE.cx + Math.cos(ang) * r,
      y: CAVE_SPIRE.baseY + 1.0,
      z: CAVE_SPIRE.cz + Math.sin(ang) * r,
      sx: s * 1.4,
      sy: s * 0.65,
      sz: s * 1.3
    });
  }
  for (let i = 0; i < 64; i++) {
    const isEast = i < 32;
    const baseAng = isEast ? 0.08 : Math.PI - 0.06;
    const ang = baseAng + (caveRand() - 0.5) * 1.55;
    const r = 138.0 + caveRand() * 58.0;
    const gx = Math.cos(ang) * r;
    const gz = Math.sin(ang) * r;
    const gy = evalCaveShoreHeight(gx, gz);
    if (gy < MAIN_CAVE.lakeY + 0.3) continue;
    const s = 1.8 + caveRand() * 3.4;
    greenItems.push({ x: gx, y: gy + s * 0.2, z: gz, sx: s * 1.4, sy: s * 0.55, sz: s * 1.3 });
  }

  const greenInst = new THREE.InstancedMesh(greeneryGeo, greeneryMat, greenItems.length);
  greenItems.forEach((g, idx) => {
    dummy.position.set(g.x, g.y, g.z);
    dummy.rotation.set(caveRand() * 0.3, caveRand() * Math.PI * 2, caveRand() * 0.3);
    dummy.scale.set(g.sx, g.sy, g.sz);
    dummy.updateMatrix();
    greenInst.setMatrixAt(idx, dummy.matrix);
  });
  greenInst.instanceMatrix.needsUpdate = true;
  root.add(greenInst);

  // E) Tavandan Sarkan Doğal Kaya Sarkıtları (InstancedMesh — üst kubbenin aydınlık kaya tonuyla uyumlu)
  const stalactiteGeo = new THREE.ConeGeometry(1.0, 1.0, 6);
  stalactiteGeo.rotateX(Math.PI);
  const stalactiteMat = new THREE.MeshStandardMaterial({
    color: 0x5d6c79,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true
  });
  disposableGeos.push(stalactiteGeo);
  disposableMats.push(stalactiteMat);

  const stalactites = [];
  for (let i = 0; i < 92; i++) {
    const ang = caveRand() * Math.PI * 2;
    const elev = 0.32 + caveRand() * 0.58;
    const cosE = Math.cos(elev);
    const sinE = Math.sin(elev);
    const r = (MAIN_CAVE.hallRadius - 3.0) * cosE;
    const sx = Math.cos(ang) * r;
    const sz = Math.sin(ang) * r;
    const sy = MAIN_CAVE.hallFloorY + sinE * MAIN_CAVE.hallHeight;

    if (sz < -80.0 && sdMainExit(sx, sy - 10.0, sz) < 34.0) continue;
    if (sz > 120.0 && sdMainEntry(sx, sy - 10.0, sz) < 32.0) continue;

    const len = 12.0 + caveRand() * 24.0;
    const rad = 2.0 + caveRand() * 4.4;
    stalactites.push({ x: sx, y: sy - len * 0.42, z: sz, rad, len, rotY: caveRand() * Math.PI * 2 });
  }
  const stalactiteInst = new THREE.InstancedMesh(stalactiteGeo, stalactiteMat, stalactites.length);
  stalactites.forEach((st, idx) => {
    dummy.position.set(st.x, st.y, st.z);
    dummy.rotation.set(0, st.rotY, 0);
    dummy.scale.set(st.rad, st.len, st.rad);
    dummy.updateMatrix();
    stalactiteInst.setMatrixAt(idx, dummy.matrix);
  });
  stalactiteInst.instanceMatrix.needsUpdate = true;
  root.add(stalactiteInst);

  // F) Arka Çıkış: Tavan-Duvar Arası Üst Köşeden Kıvrılan Uzun Dar Silindir Tünel (-Z)
  const exitInnerRefZ = findHallDomeZ(36.0, 574.0, -1.0);
  const exitOuterRefZ = findMountainSurfaceZ(getExitCenterX(-420.0), 524.0, -1.0);

  const colExitDeep = new THREE.Color(0x28323b);
  const colExitRim = new THREE.Color(0x5b6166);
  const exitShellGeo = createDTubeShellGeometry(
    42,
    24,
    (t, s, seed, outC) => {
      const ang = s * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);

      const inX = getExitCenterX(exitInnerRefZ) + cosA * MAIN_CAVE.exitRadius;
      const inY = getExitCenterY(exitInnerRefZ) + sinA * MAIN_CAVE.exitRadius;
      const zIn = findHallDomeZ(inX, inY, -1.0) + 4.5;

      const outX = getExitCenterX(exitOuterRefZ) + cosA * MAIN_CAVE.exitRadius;
      const outY = getExitCenterY(exitOuterRefZ) + sinA * MAIN_CAVE.exitRadius;
      const zOut = findMountainSurfaceZ(outX, outY, -1.0) - 2.0;

      const z = THREE.MathUtils.lerp(zIn, zOut, t);
      const cx = getExitCenterX(z);
      const cy = getExitCenterY(z);
      const env = Math.sin(t * Math.PI);
      const rough = (Math.sin(t * 28.0 + ang * 5.0 + seed) * 1.45 + Math.cos(t * 18.0 - ang * 7.0) * 0.65) * env;
      const rad = MAIN_CAVE.exitRadius + rough;
      outC.copy(colExitDeep).lerp(colExitRim, THREE.MathUtils.smoothstep(t, 0.72, 1.0));
      return { x: cx + cosA * rad, y: cy + sinA * rad, z };
    },
    false,
    4.3
  );
  root.add(new THREE.Mesh(exitShellGeo, caveShellMat));
  disposableGeos.push(exitShellGeo);

  const exitInnerFlange = createPortalFlangeGeometry(
    24,
    52.0,
    (s, expand, f, seed) => {
      const ang = s * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const rough = Math.sin(ang * 6.0 + seed) * 2.0 * f;

      const baseX = getExitCenterX(exitInnerRefZ) + cosA * MAIN_CAVE.exitRadius;
      const baseY = getExitCenterY(exitInnerRefZ) + sinA * MAIN_CAVE.exitRadius;
      const baseZ = findHallDomeZ(baseX, baseY, -1.0) + 4.5;

      const rad = MAIN_CAVE.exitRadius + expand + rough;
      const fx = getExitCenterX(baseZ) + cosA * rad;
      const fy = Math.min(MAIN_CAVE.hallFloorY + MAIN_CAVE.hallHeight - 3.0, getExitCenterY(baseZ) + sinA * rad);
      const targetDomeZ = findHallDomeZ(fx, fy, -1.0) - 9.5;
      const fz = THREE.MathUtils.lerp(baseZ, targetDomeZ, f);
      return { x: fx, y: fy, z: fz };
    },
    0x556472,
    3.5
  );
  root.add(new THREE.Mesh(exitInnerFlange, caveShellMat));
  disposableGeos.push(exitInnerFlange);

  const exitOuterFlange = createPortalFlangeGeometry(
    24,
    50.0,
    (s, expand, f, seed) => {
      const ang = s * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const rough = Math.sin(ang * 6.0 + seed) * 2.2 * f;

      const baseX = getExitCenterX(exitOuterRefZ) + cosA * MAIN_CAVE.exitRadius;
      const baseY = getExitCenterY(exitOuterRefZ) + sinA * MAIN_CAVE.exitRadius;
      const baseZ = findMountainSurfaceZ(baseX, baseY, -1.0) - 2.0;

      const rad = MAIN_CAVE.exitRadius + expand + rough;
      const fx = getExitCenterX(baseZ) + cosA * rad;
      const fy = getExitCenterY(baseZ) + sinA * rad;
      const targetSurfZ = findMountainSurfaceZ(fx, fy, -1.0) + 5.5;
      const fz = THREE.MathUtils.lerp(baseZ, targetSurfZ, f);
      return { x: fx, y: fy, z: fz };
    },
    0x5a626d,
    4.7
  );
  root.add(new THREE.Mesh(exitOuterFlange, caveShellMat));
  disposableGeos.push(exitOuterFlange);

  // G) Doğal Doygun Parlayan Yosun Kümeleri (beyaza patlamayan zengin zümrüt-turkuaz tonu)
  const mossGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x167a69,
    emissive: new THREE.Color(0x0d6b5b),
    emissiveIntensity: 0.72,
    roughness: 0.72,
    flatShading: true
  });
  disposableGeos.push(mossGeo);
  disposableMats.push(mossMat);

  const mossItems = [];
  const tmpCenter = new THREE.Vector3(0, MAIN_CAVE.hallFloorY + 45.0, 0);

  // 1) Ana girişin iç yarısı (giriş gün ışığından içeri doğru kademeli başlar)
  for (let i = 0; i < 42; i++) {
    const progress = Math.pow(caveRand(), 0.65);
    const z = THREE.MathUtils.lerp(350.0, 225.0, progress);
    const floorY = getMainEntryFloorY(z);
    const sideSign = caveRand() > 0.5 ? 1 : -1;
    const up = 3.0 + caveRand() * 34.0;
    const x =
      up <= MAIN_CAVE.entryWallH
        ? sideSign * (MAIN_CAVE.entryHalfW - 0.3)
        : sideSign *
          Math.sqrt(Math.max(1.0, MAIN_CAVE.entryHalfW * MAIN_CAVE.entryHalfW - Math.pow(up - MAIN_CAVE.entryWallH, 2))) *
          0.99;
    const sc = (1.3 + progress * 2.2) * (0.75 + caveRand() * 0.55);
    mossItems.push({
      x,
      y: floorY + up,
      z,
      lookX: 0,
      lookY: floorY + 18.0,
      lookZ: z,
      sx: sc * 1.6,
      sy: sc * 1.2,
      sz: sc * 0.25
    });
  }

  // 2) Salon duvarlarındaki nemli yosun cepleri (duvarın baked-glow bölgeleriyle uyumlu)
  for (let i = 0; i < 165; i++) {
    const ang = caveRand() * Math.PI * 2;
    const elev = 0.04 + caveRand() * 0.48;
    const cosE = Math.cos(elev);
    const sinE = Math.sin(elev);
    const r = (MAIN_CAVE.hallRadius - 1.2) * cosE;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const y = MAIN_CAVE.hallFloorY + sinE * (MAIN_CAVE.hallHeight - 1.0);

    if (z > 145.0 && sdMainEntry(x, y, z) < 22.0) continue;
    if (z < -85.0 && sdMainExit(x, y, z) < 26.0) continue;

    const sc = 2.2 + caveRand() * 3.4;
    mossItems.push({
      x,
      y,
      z,
      lookX: tmpCenter.x,
      lookY: tmpCenter.y,
      lookZ: tmpCenter.z,
      sx: sc * 1.6,
      sy: sc * 1.2,
      sz: sc * 0.26
    });
  }

  // 3) Arka çıkış tünelinin salon tarafı
  for (let i = 0; i < 24; i++) {
    const progress = Math.pow(caveRand(), 1.6);
    const z = THREE.MathUtils.lerp(exitInnerRefZ - 18.0, exitOuterRefZ + 95.0, progress);
    const cx = getExitCenterX(z);
    const cy = getExitCenterY(z);
    const ang = caveRand() * Math.PI * 2;
    const rad = MAIN_CAVE.exitRadius - 0.3;
    const sc = (1.7 - progress * 0.95) * (0.75 + caveRand() * 0.5);
    mossItems.push({
      x: cx + Math.cos(ang) * rad,
      y: cy + Math.sin(ang) * rad,
      z,
      lookX: cx,
      lookY: cy,
      lookZ: z,
      sx: sc * 1.4,
      sy: sc * 1.1,
      sz: sc * 0.24
    });
  }

  const mossInst = new THREE.InstancedMesh(mossGeo, mossMat, mossItems.length);
  mossItems.forEach((m, idx) => {
    dummy.position.set(m.x, m.y, m.z);
    dummy.lookAt(m.lookX, m.lookY, m.lookZ);
    dummy.scale.set(m.sx, m.sy, m.sz);
    dummy.updateMatrix();
    mossInst.setMatrixAt(idx, dummy.matrix);
  });
  mossInst.instanceMatrix.needsUpdate = true;
  root.add(mossInst);

  // H) Alt Yamaç: 4 Gerçek Dağa Oyulmuş Küçük Pusu Mağarası + Sızdırmaz Kaya Yakaları
  const colAlcoveRim = new THREE.Color(0x3a4350);
  const colAlcoveBack = new THREE.Color(0x161b22);
  smallAlcoves.forEach((alc, idx) => {
    const alcGeo = createDTubeShellGeometry(
      12,
      20,
      (t, s, seed, outC) => {
        if (s < 0) {
          outC.copy(colAlcoveBack);
          return {
            x: alc.mouthX - alc.dirX * alc.depth,
            y: alc.floorY + alc.wallH * 0.85,
            z: alc.mouthZ - alc.dirZ * alc.depth
          };
        }
        const along = THREE.MathUtils.lerp(-8.0, alc.depth, t);
        const taper = 1.0 - Math.pow(t, 2.2) * 0.28;
        const p = evalDProfilePoint(s, alc.halfW * taper, alc.wallH * taper, alc.archR * taper);
        const rough = p.isFloor ? 0.0 : Math.sin(t * 14.0 + s * 17.0 + seed) * 1.3;
        const side = p.side + p.nx * rough * 0.65;
        const up = p.up + (p.isFloor ? 0 : p.ny * rough * 0.5);
        outC.copy(colAlcoveRim).lerp(colAlcoveBack, THREE.MathUtils.smoothstep(t, 0.05, 0.85));
        return {
          x: alc.mouthX - alc.dirX * along + alc.sideX * side,
          y: alc.floorY + up,
          z: alc.mouthZ - alc.dirZ * along + alc.sideZ * side
        };
      },
      true,
      idx * 2.9 + 0.5
    );
    root.add(new THREE.Mesh(alcGeo, caveShellMat));
    disposableGeos.push(alcGeo);

    const alcFlange = createPortalFlangeGeometry(
      20,
      24.0,
      (s, expand, f, seed) => {
        const p = evalDProfilePoint(s, alc.halfW, alc.wallH, alc.archR);
        const rough = Math.sin(s * 16.0 + seed) * 1.8 * f;
        const side = p.side + p.nx * (expand + rough);
        const up = p.up + p.ny * (expand + rough);
        const along = -6.0 + Math.pow(f, 1.3) * 20.0;
        return {
          x: alc.mouthX - alc.dirX * along + alc.sideX * side,
          y: alc.floorY + up,
          z: alc.mouthZ - alc.dirZ * along + alc.sideZ * side
        };
      },
      0x37404c,
      idx * 1.9 + 0.7
    );
    root.add(new THREE.Mesh(alcFlange, caveShellMat));
    disposableGeos.push(alcFlange);
  });

  // --- 4) ZİRVE ARENASI YIPRANMIŞ TAŞ PLAKALAR & KENAR BORDÜRÜ ---
  const arenaRand = mulberry32(88241);

  const wornSlabMat = new THREE.MeshStandardMaterial({
    color: 0x625c55,
    roughness: 0.93,
    metalness: 0.05,
    flatShading: true
  });
  const dustedStoneMat = new THREE.MeshStandardMaterial({
    color: 0x766c60,
    roughness: 0.95,
    metalness: 0.04,
    flatShading: true
  });
  disposableMats.push(wornSlabMat, dustedStoneMat);

  const slabGeo = new THREE.CylinderGeometry(1.0, 1.06, 0.34, 6);
  disposableGeos.push(slabGeo);
  const slabCount = 24;
  const slabInst = new THREE.InstancedMesh(slabGeo, wornSlabMat, slabCount);
  for (let i = 0; i < slabCount; i++) {
    const ang = (i / slabCount) * Math.PI * 2 + (arenaRand() - 0.5) * 0.3;
    const rad = 58.0 + arenaRand() * 68.0;
    const sx = 6.5 + arenaRand() * 8.5;
    const sz = 4.8 + arenaRand() * 7.2;
    dummy.position.set(Math.cos(ang) * rad, MOUNTAIN_CONFIG.arenaFloorY - 0.13, Math.sin(ang) * rad);
    dummy.rotation.set(0, arenaRand() * Math.PI * 2, 0);
    dummy.scale.set(sx, 1.0, sz);
    dummy.updateMatrix();
    slabInst.setMatrixAt(i, dummy.matrix);
  }
  slabInst.instanceMatrix.needsUpdate = true;
  root.add(slabInst);

  const curbGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
  disposableGeos.push(curbGeo);
  const curbSpecs = [];
  const curbTotal = 42;
  for (let i = 0; i < curbTotal; i++) {
    if (arenaRand() < 0.18) continue;
    const ang = (i / curbTotal) * Math.PI * 2 + (arenaRand() - 0.5) * 0.05;
    const rad = MOUNTAIN_CONFIG.arenaFlatRadius - 2.2 + (arenaRand() - 0.5) * 3.0;
    const w = 6.5 + arenaRand() * 4.0;
    const h = 2.0 + arenaRand() * 2.0;
    const l = 13.0 + arenaRand() * 7.5;
    curbSpecs.push({
      x: Math.cos(ang) * rad,
      y: MOUNTAIN_CONFIG.arenaFloorY + h * 0.32,
      z: Math.sin(ang) * rad,
      ry: -ang + (arenaRand() - 0.5) * 0.12,
      rx: (arenaRand() - 0.5) * 0.08,
      rz: (arenaRand() - 0.5) * 0.08,
      w,
      h,
      l
    });
  }
  const curbInst = new THREE.InstancedMesh(curbGeo, dustedStoneMat, curbSpecs.length);
  curbSpecs.forEach((cb, idx) => {
    dummy.position.set(cb.x, cb.y, cb.z);
    dummy.rotation.set(cb.rx, cb.ry, cb.rz);
    dummy.scale.set(cb.w, cb.h, cb.l);
    dummy.updateMatrix();
    curbInst.setMatrixAt(idx, dummy.matrix);
  });
  curbInst.instanceMatrix.needsUpdate = true;
  root.add(curbInst);

  const dustMoundGeo = new THREE.SphereGeometry(1.0, 8, 6);
  const dustMoundMat = new THREE.MeshStandardMaterial({
    color: 0x7e6f5c,
    roughness: 0.96,
    metalness: 0.02,
    flatShading: true
  });
  disposableGeos.push(dustMoundGeo);
  disposableMats.push(dustMoundMat);

  const dustCount = 30;
  const dustInst = new THREE.InstancedMesh(dustMoundGeo, dustMoundMat, dustCount);
  for (let i = 0; i < dustCount; i++) {
    const ang = arenaRand() * Math.PI * 2;
    const rad = 98.0 + arenaRand() * 42.0;
    const sx = 9.0 + arenaRand() * 12.0;
    const sy = 0.7 + arenaRand() * 1.0;
    const sz = 8.0 + arenaRand() * 11.0;
    dummy.position.set(Math.cos(ang) * rad, MOUNTAIN_CONFIG.arenaFloorY - 0.15, Math.sin(ang) * rad);
    dummy.rotation.set(0, arenaRand() * Math.PI, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    dustInst.setMatrixAt(i, dummy.matrix);
  }
  dustInst.instanceMatrix.needsUpdate = true;
  root.add(dustInst);

  // --- 5) ENGEBELİ KABUKLU LAV TABANI VE BAZALT PLATFORMLAR ---
  const lavaTex = createLavaCrustTextures();
  disposableTexs.push(lavaTex.diffuse, lavaTex.emissive);

  const lavaGeo = new THREE.RingGeometry(
    MOUNTAIN_CONFIG.baseRadius - 20.0,
    MOUNTAIN_CONFIG.basinOuterRadius + 150.0,
    96,
    34
  );
  lavaGeo.rotateX(-Math.PI / 2);
  const lavaPosAttr = lavaGeo.attributes.position;
  for (let i = 0; i < lavaPosAttr.count; i++) {
    lavaPosAttr.setY(i, evalLavaBasinHeight(lavaPosAttr.getX(i), lavaPosAttr.getZ(i)));
  }
  lavaGeo.computeVertexNormals();

  const lavaMat = new THREE.MeshStandardMaterial({
    map: lavaTex.diffuse,
    emissiveMap: lavaTex.emissive,
    emissive: new THREE.Color(0xff5511),
    emissiveIntensity: 1.35,
    roughness: 0.82,
    metalness: 0.14
  });
  root.add(new THREE.Mesh(lavaGeo, lavaMat));
  disposableGeos.push(lavaGeo);
  disposableMats.push(lavaMat);

  const platGeo = new THREE.CylinderGeometry(1.0, 1.28, 1.0, 9);
  const platMat = new THREE.MeshStandardMaterial({
    color: 0x3b383d,
    roughness: 0.86,
    metalness: 0.1,
    flatShading: true
  });
  disposableGeos.push(platGeo);
  disposableMats.push(platMat);

  rockPlatforms.forEach((p, idx) => {
    const h = p.topY + 5.0;
    const mesh = new THREE.Mesh(platGeo, platMat);
    mesh.scale.set(p.radius, h, p.radius);
    mesh.position.set(p.x, p.topY - h * 0.5, p.z);
    mesh.rotation.y = idx * 0.7;
    root.add(mesh);
  });

  // --- 6) ZİRVE ARENASI: 5 DEV KAVİSLİ MONOLİT + KENAR DÖKÜNTÜ KAYALARI ---
  const monolithMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.1,
    emissive: new THREE.Color(0x14171c),
    emissiveIntensity: 0.36,
    flatShading: true,
    side: THREE.DoubleSide
  });
  disposableMats.push(monolithMat);

  summitMonoliths.forEach((spec, idx) => {
    const mGeo = createSummitMonolithGeometry(spec, idx * 3.7 + 1.1);
    disposableGeos.push(mGeo);
    root.add(new THREE.Mesh(mGeo, monolithMat));
  });

  const rubbleRand = mulberry32(7731);
  const rubbleGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rubbleMat = new THREE.MeshStandardMaterial({
    color: 0x5c5854,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true
  });
  disposableGeos.push(rubbleGeo);
  disposableMats.push(rubbleMat);

  const rubbleTransforms = [];
  for (let i = 0; i < 68; i++) {
    const ang = rubbleRand() * Math.PI * 2;
    const r = 152.0 + rubbleRand() * 38.0;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const y = evalMountainTerrainHeight(x, z);
    const sx = 4.2 + rubbleRand() * 7.5;
    const sy = 2.6 + rubbleRand() * 4.8;
    const sz = 4.2 + rubbleRand() * 7.5;
    rubbleTransforms.push({ x, y: y + sy * 0.32, z, sx, sy, sz, rx: rubbleRand() * 3, ry: rubbleRand() * 6 });
  }
  const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, rubbleTransforms.length);
  rubbleTransforms.forEach((rt, idx) => {
    dummy.position.set(rt.x, rt.y, rt.z);
    dummy.rotation.set(rt.rx, rt.ry, 0);
    dummy.scale.set(rt.sx, rt.sy, rt.sz);
    dummy.updateMatrix();
    rubbleInst.setMatrixAt(idx, dummy.matrix);
  });
  rubbleInst.instanceMatrix.needsUpdate = true;
  root.add(rubbleInst);

  // --- 7) ORTA-ÜST KUŞAK: UÇAN ADALAR (KONULABİLİR + DEKORATİF) ---
  const islandUnderGeo = new THREE.ConeGeometry(1.0, 1.0, 11);
  islandUnderGeo.rotateX(Math.PI);
  const islandTopGeo = new THREE.CylinderGeometry(1.0, 1.04, 3.0, 11);

  const rockBarrenMat = new THREE.MeshStandardMaterial({
    color: 0x7a7672,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true
  });
  const rockTopBarrenMat = new THREE.MeshStandardMaterial({
    color: 0x9b948a,
    roughness: 0.85,
    metalness: 0.06,
    flatShading: true
  });
  const lushTopMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a47,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true
  });
  const treeFoliageGeo = new THREE.ConeGeometry(1.0, 2.8, 6);
  const treeFoliageMat = new THREE.MeshStandardMaterial({
    color: 0x265c36,
    roughness: 0.88,
    flatShading: true
  });
  disposableGeos.push(islandUnderGeo, islandTopGeo, treeFoliageGeo);
  disposableMats.push(rockBarrenMat, rockTopBarrenMat, lushTopMat, treeFoliageMat);

  const treeTransforms = [];
  const treeRand = mulberry32(5519);

  landableIslands.forEach((isl) => {
    const grp = new THREE.Group();
    grp.position.set(isl.x, isl.topY, isl.z);
    grp.rotation.y = isl.rotY;

    const topDeck = new THREE.Mesh(islandTopGeo, isl.lush ? lushTopMat : rockTopBarrenMat);
    topDeck.scale.set(isl.radius, 1.0, isl.radius);
    topDeck.position.y = -1.5;
    grp.add(topDeck);

    const underRock = new THREE.Mesh(islandUnderGeo, rockBarrenMat);
    underRock.scale.set(isl.radius * 0.98, isl.depth, isl.radius * 0.98);
    underRock.position.y = -2.8 - isl.depth * 0.5;
    grp.add(underRock);

    root.add(grp);

    if (isl.lush) {
      const tCount = 8;
      for (let t = 0; t < tCount; t++) {
        const ta = (t / tCount) * Math.PI * 2 + treeRand() * 0.4;
        const tr = isl.radius * (0.68 + treeRand() * 0.18);
        const s = 2.4 + treeRand() * 2.0;
        treeTransforms.push({
          x: isl.x + Math.cos(ta) * tr,
          y: isl.topY + s * 1.3,
          z: isl.z + Math.sin(ta) * tr,
          s
        });
      }
    }
  });

  if (treeTransforms.length > 0) {
    const treeInst = new THREE.InstancedMesh(treeFoliageGeo, treeFoliageMat, treeTransforms.length);
    treeTransforms.forEach((tr, idx) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.set(tr.s, tr.s, tr.s);
      dummy.updateMatrix();
      treeInst.setMatrixAt(idx, dummy.matrix);
    });
    treeInst.instanceMatrix.needsUpdate = true;
    root.add(treeInst);
  }

  const decoRockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  disposableGeos.push(decoRockGeo);
  const decoInst = new THREE.InstancedMesh(decoRockGeo, rockBarrenMat, decorativeRocks.length);
  const lushDecoIndices = [];
  decorativeRocks.forEach((dr, idx) => {
    dummy.position.set(dr.x, dr.y, dr.z);
    dummy.rotation.set(0.2, dr.rotY, 0.15);
    dummy.scale.set(dr.radius, dr.depth * 0.65, dr.radius);
    dummy.updateMatrix();
    decoInst.setMatrixAt(idx, dummy.matrix);
    if (dr.lush) lushDecoIndices.push(idx);
  });
  decoInst.instanceMatrix.needsUpdate = true;
  root.add(decoInst);

  if (lushDecoIndices.length > 0) {
    const capGeo = new THREE.CylinderGeometry(0.85, 0.95, 0.35, 7);
    disposableGeos.push(capGeo);
    const capInst = new THREE.InstancedMesh(capGeo, lushTopMat, lushDecoIndices.length);
    lushDecoIndices.forEach((drIdx, i) => {
      const dr = decorativeRocks[drIdx];
      dummy.position.set(dr.x, dr.y + dr.depth * 0.42, dr.z);
      dummy.rotation.set(0, dr.rotY, 0);
      dummy.scale.set(dr.radius * 0.9, 2.0, dr.radius * 0.9);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    });
    capInst.instanceMatrix.needsUpdate = true;
    root.add(capInst);
  }

  // --- 8) GÖRÜŞ KESEN 3 KATMANLI SİS / BULUT BANDI (302m, 318m, 336m) ---
  const mistTex = createMistBeltTexture();
  disposableTexs.push(mistTex);

  const mistLayers = [];
  const mistHeights = [302.0, 318.0, 336.0];
  const mistGeo = new THREE.PlaneGeometry(3100, 3100);
  mistGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(mistGeo);

  mistHeights.forEach((my, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: idx === 1 ? 0xd8e4f0 : 0xcbd8e6,
      transparent: true,
      opacity: idx === 1 ? 0.8 : 0.64,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(mistGeo, mat);
    mesh.position.set(0, my, 0);
    mesh.rotation.y = idx * 1.1;
    root.add(mesh);
    disposableMats.push(mat);
    mistLayers.push({ mesh, mat, baseOpacity: mat.opacity, speed: (idx % 2 === 0 ? 1 : -1) * (0.008 + idx * 0.004) });
  });

  // --- BİRLEŞİK MAĞARA SDF + PLATO/KULE/KIYI 3D HİBRİT ÇARPIŞMA MOTORU ---
  const tmpNormal = new THREE.Vector3();
  const tmpProbe = new THREE.Vector3();

  function evalMainCaveUnionSD(x, y, z) {
    return Math.min(sdMainEntry(x, y, z), sdMainHall(x, y, z), sdMainExit(x, y, z));
  }

  function evalAllCavesUnionSD(x, y, z) {
    let best = 9999.0;
    if (y >= 360.0 && y <= 635.0) {
      best = Math.min(best, evalMainCaveUnionSD(x, y, z));
    }
    if (y >= 95.0 && y <= 290.0) {
      for (let i = 0; i < smallAlcoves.length; i++) {
        best = Math.min(best, sdSmallAlcove(smallAlcoves[i], x, y, z));
      }
    }
    return best;
  }

  // Mağara içi konulabilir yüzey sorgusu:
  // 1) Ana giriş merdiven rampası | 2) 3 Basamaklı plato üst sığ havuzları | 3) Doğu kumsal / Batı kayalık / Güney sahanlık
  // Derin göl üzerinde null döner (ejderha suya basmaz, su üstünden sıyrılıp uçar)
  function getCaveFloorIfInside(x, y, z) {
    if (y >= 364.0 && y <= 630.0) {
      const sdMain = evalMainCaveUnionSD(x, y, z);
      if (sdMain < 3.5) {
        if (z > MAIN_CAVE.entryRampStartZ && sdMainEntry(x, y, z) < 3.5) {
          return getMainEntryFloorY(z);
        }
        if (sdMainHall(x, y, z) < 3.5) {
          let bestH = null;
          for (let i = 0; i < CAVE_PLATEAU_TIERS.length; i++) {
            const tier = CAVE_PLATEAU_TIERS[i];
            const dx = x - tier.cx;
            const dz = z - tier.cz;
            const ang = Math.atan2(dz, dx);
            const rLim = evalPlateauRadius(tier, ang);
            if (dx * dx + dz * dz <= rLim * rLim && y >= tier.floorY - 3.2) {
              if (bestH === null || tier.floorY > bestH) bestH = tier.floorY;
            }
          }
          if (bestH !== null) return bestH;

          const shoreY = evalCaveShoreHeight(x, z);
          if (shoreY >= MAIN_CAVE.lakeY + 0.15) {
            return shoreY;
          }
          return null;
        }
        return null;
      }
    }
    if (y >= 98.0 && y <= 285.0) {
      for (let i = 0; i < smallAlcoves.length; i++) {
        if (sdSmallAlcove(smallAlcoves[i], x, y, z) < 2.5) {
          return smallAlcoves[i].floorY;
        }
      }
    }
    return null;
  }

  function getTerrainHeight(x, z) {
    return evalMountainTerrainHeight(x, z);
  }

  function getLandingSupportHeight(x, y, z) {
    const caveFloor = getCaveFloorIfInside(x, y, z);
    if (caveFloor !== null) {
      return caveFloor;
    }

    if (y >= 460.0 && y <= 625.0 && evalMainCaveUnionSD(x, y, z) < 4.0) {
      return 0.0;
    }

    let bestH = evalMountainTerrainHeight(x, z);

    for (let i = 0; i < rockPlatforms.length; i++) {
      const p = rockPlatforms[i];
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz <= p.radius * p.radius && y + 3.5 >= p.topY && p.topY > bestH) {
        bestH = p.topY;
      }
    }

    for (let i = 0; i < landableIslands.length; i++) {
      const isl = landableIslands[i];
      const dx = x - isl.x;
      const dz = z - isl.z;
      if (dx * dx + dz * dz <= isl.radius * isl.radius && y >= isl.topY - 3.2 && isl.topY > bestH) {
        bestH = isl.topY;
      }
    }

    return bestH;
  }

  function isPointInsideSolidVolume(x, y, z, pad = 0.0) {
    // 1) Mağara içi merkez kaynak kaya kulesi
    if (y >= CAVE_SPIRE.baseY - 1.0 && y <= CAVE_SPIRE.baseY + CAVE_SPIRE.height + pad) {
      const v = THREE.MathUtils.clamp((y - CAVE_SPIRE.baseY) / CAVE_SPIRE.height, 0, 1);
      const rLim = THREE.MathUtils.lerp(CAVE_SPIRE.baseR, CAVE_SPIRE.topR, Math.pow(v, 0.88)) + pad;
      const dx = x - (CAVE_SPIRE.cx + Math.sin(v * 3.8) * 1.6);
      const dz = z - (CAVE_SPIRE.cz + Math.cos(v * 3.1) * 1.4);
      if (dx * dx + dz * dz <= rLim * rLim) return true;
    }

    // 2) Mağara içi 3 basamaklı plato kaya gövdeleri
    if (y >= MAIN_CAVE.lakeY - 2.0 && y <= 505.0 + pad) {
      for (let i = 0; i < CAVE_PLATEAU_TIERS.length; i++) {
        const tier = CAVE_PLATEAU_TIERS[i];
        if (y <= tier.floorY + pad) {
          const f = THREE.MathUtils.clamp((tier.floorY - y) / Math.max(1.0, tier.floorY - MAIN_CAVE.lakeY), 0, 1);
          const dx = x - tier.cx;
          const dz = z - tier.cz;
          const ang = Math.atan2(dz, dx);
          const rLim = evalPlateauRadius(tier, ang) * (1.0 + f * 0.2) + pad;
          if (dx * dx + dz * dz <= rLim * rLim) return true;
        }
      }
    }

    // 3) Kıyı siper kayaları
    if (y >= MAIN_CAVE.lakeY - 2.0 && y <= MAIN_CAVE.lakeY + 52.0) {
      for (let i = 0; i < caveCoverRocks.length; i++) {
        const cr = caveCoverRocks[i];
        const dx = x - cr.x;
        const dz = z - cr.z;
        const effR = cr.radius + pad;
        if (dx * dx + dz * dz <= effR * effR && y <= cr.baseY + cr.height + pad) {
          return true;
        }
      }
    }

    // 4) Zirve arenası 5 dev kavisli monolit
    if (y >= 1120.0 && y <= 1445.0) {
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      for (let i = 0; i < summitMonoliths.length; i++) {
        const m = summitMonoliths[i];
        if (y < m.baseY - pad || y > m.baseY + m.height + pad) continue;
        const v = THREE.MathUtils.clamp((y - m.baseY) / m.height, 0, 1);
        const prof = evalMonolithProfile(m, v);
        if (Math.abs(wrapAngleDiff(ang, m.centerAngle)) <= prof.halfSpan + 0.025) {
          if (r >= prof.innerR - pad && r <= prof.outerR + pad) {
            return true;
          }
        }
      }
    }

    // 5) Uçan adalar
    for (let i = 0; i < landableIslands.length; i++) {
      const isl = landableIslands[i];
      if (y <= isl.topY + pad && y >= isl.topY - isl.depth - pad) {
        const depthFrac = THREE.MathUtils.clamp((isl.topY - y) / isl.depth, 0, 1);
        const rAtY = isl.radius * (1.0 - depthFrac * 0.88) + pad;
        const dx = x - isl.x;
        const dz = z - isl.z;
        if (dx * dx + dz * dz <= rAtY * rAtY) return true;
      }
    }

    return false;
  }

  function checkAttackSurfaceHit(x, y, z, radius = 0.9) {
    if (isPointInsideSolidVolume(x, y, z, radius)) {
      for (let i = 0; i < CAVE_PLATEAU_TIERS.length; i++) {
        const tier = CAVE_PLATEAU_TIERS[i];
        if (Math.abs(y - tier.waterY) <= radius + 1.2) {
          return { hit: true, y: tier.waterY, type: 'water' };
        }
      }
      return { hit: true, y, type: 'stone' };
    }

    const caveSD = evalAllCavesUnionSD(x, y, z);
    if (caveSD < 10.0) {
      const surfY = evalMountainTerrainHeight(x, z);
      const insideMountainBody = y < surfY - 2.0;
      if (insideMountainBody && caveSD > -radius) {
        return { hit: true, y, type: 'stone' };
      }
      const cFloor = getCaveFloorIfInside(x, y, z);
      if (cFloor !== null && y - radius <= cFloor) {
        return { hit: true, y: cFloor, type: 'terrain' };
      }
      if (insideMountainBody && sdMainHall(x, y, z) < 3.0 && y - radius <= MAIN_CAVE.lakeY) {
        return { hit: true, y: MAIN_CAVE.lakeY, type: 'water' };
      }
      if (insideMountainBody) {
        return { hit: false, y: cFloor || MAIN_CAVE.lakeY, type: 'air' };
      }
    }

    const h = getLandingSupportHeight(x, y + radius, z);
    if (y - radius <= h) {
      const r = Math.hypot(x, z);
      const type = r > MOUNTAIN_CONFIG.baseRadius + 60.0 && h < 14.0 ? 'stone' : 'terrain';
      return { hit: true, y: h, type };
    }
    return { hit: false, y: h, type: 'air' };
  }

  function computeTerrainNormal(x, z, outVec) {
    const eps = 2.4;
    const hL = evalMountainTerrainHeight(x - eps, z);
    const hR = evalMountainTerrainHeight(x + eps, z);
    const hD = evalMountainTerrainHeight(x, z - eps);
    const hU = evalMountainTerrainHeight(x, z + eps);
    return outVec.set(hL - hR, 2.0 * eps, hD - hU).normalize();
  }

  function computeCaveInwardNormal(x, y, z, outVec) {
    const eps = 0.9;
    const gx = evalAllCavesUnionSD(x + eps, y, z) - evalAllCavesUnionSD(x - eps, y, z);
    const gy = evalAllCavesUnionSD(x, y + eps, z) - evalAllCavesUnionSD(x, y - eps, z);
    const gz = evalAllCavesUnionSD(x, y, z + eps) - evalAllCavesUnionSD(x, y, z - eps);
    outVec.set(-gx, -gy, -gz);
    if (outVec.lengthSq() < 1e-6) outVec.set(0, 1, 0);
    else outVec.normalize();
    return outVec;
  }

  function applySmoothGraze(vel, normal, speedScaleRef) {
    const spd = vel.length();
    const vn = vel.dot(normal);
    if (vn < 0 && spd > 0.1) {
      const steepness = THREE.MathUtils.clamp(-vn / spd, 0, 1);
      vel.addScaledVector(normal, -vn);
      speedScaleRef.val = Math.min(speedScaleRef.val, 1.0 - steepness * 0.64);
      return true;
    }
    return false;
  }

  function resolveDragonCollision(pos, vel, radius = 2.4, isSliding = false) {
    let collided = false;
    const speedScaleRef = { val: 1.0 };

    // 0) Mağara ağız ve iç hacim birleşimi (SDF) kontrolü
    const surfY = evalMountainTerrainHeight(pos.x, pos.z);
    const caveSD = evalAllCavesUnionSD(pos.x, pos.y, pos.z);

    if (caveSD < 8.5) {
      // A) Merkez doğal kaya kaynak kulesi çarpışması (açıyla orantılı akıcı sıyırma)
      if (pos.y >= CAVE_SPIRE.baseY - 0.5 && pos.y <= CAVE_SPIRE.baseY + CAVE_SPIRE.height + radius) {
        const v = THREE.MathUtils.clamp((pos.y - CAVE_SPIRE.baseY) / CAVE_SPIRE.height, 0, 1);
        const cx = CAVE_SPIRE.cx + Math.sin(v * 3.8) * 1.6;
        const cz = CAVE_SPIRE.cz + Math.cos(v * 3.1) * 1.4;
        const effR = THREE.MathUtils.lerp(CAVE_SPIRE.baseR, CAVE_SPIRE.topR, Math.pow(v, 0.88)) + radius;
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < effR * effR) {
          const d = Math.max(0.001, Math.sqrt(dSq));
          tmpNormal.set(dx / d, 0.15, dz / d).normalize();
          pos.x = cx + (dx / d) * effR;
          pos.z = cz + (dz / d) * effR;
          if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
        }
      }

      // B) 3 basamaklı traverten platosu yan kaya etekleri (üstüne konmaya izin verir, yan duvardan sıyırır)
      if (pos.y >= MAIN_CAVE.lakeY - 1.0 && pos.y <= 503.0) {
        for (let i = 0; i < CAVE_PLATEAU_TIERS.length; i++) {
          const tier = CAVE_PLATEAU_TIERS[i];
          if (pos.y < tier.floorY - 0.8) {
            const f = THREE.MathUtils.clamp((tier.floorY - pos.y) / Math.max(1.0, tier.floorY - MAIN_CAVE.lakeY), 0, 1);
            const dx = pos.x - tier.cx;
            const dz = pos.z - tier.cz;
            const ang = Math.atan2(dz, dx);
            const effR = evalPlateauRadius(tier, ang) * (1.0 + f * 0.2) + radius;
            const dSq = dx * dx + dz * dz;
            if (dSq < effR * effR) {
              const d = Math.max(0.001, Math.sqrt(dSq));
              tmpNormal.set(dx / d, 0, dz / d);
              pos.x = tier.cx + tmpNormal.x * effR;
              pos.z = tier.cz + tmpNormal.z * effR;
              if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
            }
          }
        }
      }

      // C) Doğu Kumsal ve Batı Kayalık Kıyı Siper Kayaları
      if (pos.y >= MAIN_CAVE.lakeY - 2.0 && pos.y <= MAIN_CAVE.lakeY + 52.0) {
        for (let i = 0; i < caveCoverRocks.length; i++) {
          const cr = caveCoverRocks[i];
          const dx = pos.x - cr.x;
          const dz = pos.z - cr.z;
          const effR = cr.radius + radius;
          const dSq = dx * dx + dz * dz;
          if (dSq < effR * effR && pos.y < cr.baseY + cr.height + radius * 0.5) {
            const d = Math.max(0.001, Math.sqrt(dSq));
            tmpNormal.set(dx / d, 0, dz / d);
            pos.x = cr.x + tmpNormal.x * effR;
            pos.z = cr.z + tmpNormal.z * effR;
            if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
          }
        }
      }

      // D) Derin göl yüzeyi üstünden yumuşak sıyırma (suyun içine batmayı önler)
      if (sdMainHall(pos.x, pos.y, pos.z) < 3.0 && pos.y < MAIN_CAVE.lakeY + radius + 0.35) {
        const shoreY = evalCaveShoreHeight(pos.x, pos.z);
        if (shoreY < MAIN_CAVE.lakeY + 0.15) {
          pos.y = MAIN_CAVE.lakeY + radius + 0.35;
          if (vel.y < 0) vel.y = 0;
        }
      }

      // E) Mağara dış duvar ve kubbe tavanı SDF sınırı
      if (pos.y < surfY - 1.5 && caveSD > -radius) {
        computeCaveInwardNormal(pos.x, pos.y, pos.z, tmpNormal);
        const push = caveSD + radius + 0.1;
        pos.addScaledVector(tmpNormal, push);
        if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
      }

      if (caveSD < 2.8) {
        return { collided, speedScale: speedScaleRef.val };
      }
    }

    // 1) Bazalt platform yan duvarları + step-up
    for (let i = 0; i < rockPlatforms.length; i++) {
      const p = rockPlatforms[i];
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      const distSq = dx * dx + dz * dz;
      const effR = p.radius + radius;

      if (distSq < effR * effR && pos.y < p.topY - 0.5) {
        const diffTop = p.topY - (pos.y - radius);
        if (isSliding && diffTop > 0 && diffTop <= MOUNTAIN_CONFIG.maxStepUp) {
          pos.y = THREE.MathUtils.lerp(pos.y, p.topY + radius, 0.35);
          continue;
        }
        const dist = Math.max(0.001, Math.sqrt(distSq));
        tmpNormal.set(dx / dist, 0, dz / dist);
        pos.x = p.x + tmpNormal.x * effR;
        pos.z = p.z + tmpNormal.z * effR;
        if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
      }
    }

    // 2) Zirve Arenası 5 dev kavisli monolit
    if (pos.y >= 1118.0 && pos.y <= 1450.0) {
      const r = Math.hypot(pos.x, pos.z);
      const ang = Math.atan2(pos.z, pos.x);
      for (let i = 0; i < summitMonoliths.length; i++) {
        const m = summitMonoliths[i];
        if (pos.y < m.baseY - radius || pos.y > m.baseY + m.height + radius) continue;
        const v = THREE.MathUtils.clamp((pos.y - m.baseY) / m.height, 0, 1);
        const prof = evalMonolithProfile(m, v);
        if (Math.abs(wrapAngleDiff(ang, m.centerAngle)) <= prof.halfSpan + 0.03) {
          const inR = prof.innerR - radius;
          const outR = prof.outerR + radius;
          if (r > inR && r < outR) {
            const midR = (inR + outR) * 0.5;
            const pushSign = r < midR ? -1 : 1;
            const targetR = pushSign < 0 ? inR : outR;
            const safeR = Math.max(0.001, r);
            tmpNormal.set((pos.x / safeR) * pushSign, 0, (pos.z / safeR) * pushSign);
            pos.x = (pos.x / safeR) * targetR;
            pos.z = (pos.z / safeR) * targetR;
            if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
          }
        }
      }
    }

    // 3) Konulabilir Uçan Adalar
    for (let i = 0; i < landableIslands.length; i++) {
      const isl = landableIslands[i];
      if (pos.y < isl.topY - 0.6 && pos.y > isl.topY - isl.depth - radius) {
        const depthFrac = THREE.MathUtils.clamp((isl.topY - pos.y) / isl.depth, 0, 1);
        const rAtY = isl.radius * (1.0 - depthFrac * 0.88) + radius;
        const dx = pos.x - isl.x;
        const dz = pos.z - isl.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < rAtY * rAtY) {
          const dist = Math.max(0.001, Math.sqrt(distSq));
          tmpNormal.set(dx / dist, -0.45, dz / dist).normalize();
          pos.addScaledVector(tmpNormal, rAtY - dist + 0.15);
          if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
        }
      }
    }

    // 4) Büyük dekoratif uçan kayalar
    for (let i = 0; i < decorativeRocks.length; i++) {
      const dr = decorativeRocks[i];
      if (dr.radius < 8.5) continue;
      const dx = pos.x - dr.x;
      const dy = pos.y - dr.y;
      const dz = pos.z - dr.z;
      const effR = dr.radius + radius * 0.8;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < effR * effR) {
        const d = Math.max(0.001, Math.sqrt(dSq));
        tmpNormal.set(dx / d, dy / d, dz / d);
        pos.set(dr.x + tmpNormal.x * effR, dr.y + tmpNormal.y * effR, dr.z + tmpNormal.z * effR);
        if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
      }
    }

    // 5) Dış dağ yamacı 3D sıyırma çarpışması
    if (pos.y < surfY + radius) {
      computeTerrainNormal(pos.x, pos.z, tmpNormal);
      const penetration = surfY + radius - pos.y;
      if (tmpNormal.y < 0.72) {
        pos.addScaledVector(tmpNormal, penetration + 0.12);
        if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
      }
    }

    return { collided, speedScale: speedScaleRef.val };
  }

  function clipCameraRay(pivotPos, desiredCamPos, margin = 2.0) {
    const steps = 16;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      tmpProbe.lerpVectors(pivotPos, desiredCamPos, t);

      const caveSD = evalAllCavesUnionSD(tmpProbe.x, tmpProbe.y, tmpProbe.z);
      const h = evalMountainTerrainHeight(tmpProbe.x, tmpProbe.z);

      const blockedByCave = caveSD < 8.0 && tmpProbe.y < h - 1.5 && caveSD > -margin * 0.85;
      const blockedByCaveShore =
        caveSD < 2.0 &&
        sdMainHall(tmpProbe.x, tmpProbe.y, tmpProbe.z) < 2.0 &&
        tmpProbe.y < Math.max(MAIN_CAVE.lakeY, evalCaveShoreHeight(tmpProbe.x, tmpProbe.z)) + margin * 0.65;
      const blockedByMountain = caveSD >= 0.0 && tmpProbe.y < h + margin;
      const blockedBySolid = isPointInsideSolidVolume(tmpProbe.x, tmpProbe.y, tmpProbe.z, margin * 0.7);

      if (blockedByCave || blockedByCaveShore || blockedByMountain || blockedBySolid) {
        const safeT = Math.max(0.16, (s - 1) / steps);
        desiredCamPos.lerpVectors(pivotPos, desiredCamPos, safeT);
        return true;
      }
    }
    return false;
  }

  function getLocationName(x, z, y = 0) {
    if (y >= 364.0 && y <= 630.0 && evalMainCaveUnionSD(x, y, z) < 2.5) {
      if (z > MAIN_CAVE.entryRampStartZ + 10.0) return 'Büyük Mağara – Basamaklı Ana Giriş';
      if (z < exitInnerRefZ - 8.0) return 'Büyük Mağara – Üst Dar Tünel';
      if (Math.hypot(x, z - 8.0) < 78.0 && y > 476.0) return 'Büyük Mağara – Şelale Platosu';
      return 'Büyük Mağara – Yeraltı Gölü';
    }
    if (y >= 98.0 && y <= 285.0) {
      for (let i = 0; i < smallAlcoves.length; i++) {
        if (sdSmallAlcove(smallAlcoves[i], x, y, z) < 1.5) return 'Pusu Mağarası';
      }
    }
    const r = Math.hypot(x, z);
    if (y >= 1090.0 && r <= 240.0) return 'Zirve Arenası';
    if (y >= MOUNTAIN_CONFIG.spaceStartY) return 'Üst Kuşak – Uzay Geçişi';
    if (y >= MOUNTAIN_CONFIG.mistMaxY) return 'Orta-Üst Kuşak – Uçan Adalar';
    if (y >= MOUNTAIN_CONFIG.mistMinY) return 'Görüş Kesen Sis Kuşağı';
    if (y >= 95.0) return 'Rüzgarlı Pusu Yamacı';
    return 'Lav Tabanı';
  }

  const cLowerZenith = new THREE.Color(0x404956);
  const cLowerHorizon = new THREE.Color(0x664e4a);
  const cMidZenith = new THREE.Color(0x286ec2);
  const cMidHorizon = new THREE.Color(0x9ac4e8);
  const cSpaceZenith = new THREE.Color(0x02040d);
  const cSpaceHorizon = new THREE.Color(0x0a1632);
  const cFogLower = new THREE.Color(0x52484d);
  const cFogMist = new THREE.Color(0xd2dde8);
  const cFogMid = new THREE.Color(0x9cc4e6);
  const cFogSpace = new THREE.Color(0x08132b);
  const cFogCave = new THREE.Color(0x111920);
  const tmpFogColor = new THREE.Color();

  function update(dt, elapsed, cameraPos) {
    const camY = cameraPos ? cameraPos.y : 45.0;
    const camX = cameraPos ? cameraPos.x : 0.0;
    const camZ = cameraPos ? cameraPos.z : 760.0;

    if (cameraPos) {
      skyDome.position.copy(cameraPos);
      starField.position.copy(cameraPos);
    }

    lavaMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 1.8) * 0.22;
    mossMat.emissiveIntensity = 0.68 + Math.sin(elapsed * 1.3) * 0.1;

    // Şelale su akış animasyonu
    waterfallTex.offset.y = (waterfallTex.offset.y + dt * 1.35) % 1.0;

    const inMistFactor =
      THREE.MathUtils.smoothstep(camY, MOUNTAIN_CONFIG.mistMinY - 18.0, 315.0) *
      (1.0 - THREE.MathUtils.smoothstep(camY, 322.0, MOUNTAIN_CONFIG.mistMaxY + 20.0));

    for (let i = 0; i < mistLayers.length; i++) {
      const ml = mistLayers[i];
      ml.mesh.rotation.y += ml.speed * dt;
      const dy = Math.abs(camY - ml.mesh.position.y);
      const nearFade = THREE.MathUtils.clamp(dy / 10.0, 0.28, 1.0);
      ml.mat.opacity = ml.baseOpacity * nearFade;
    }

    const caveSD = evalAllCavesUnionSD(camX, camY, camZ);
    const inCaveDepth =
      caveSD < 1.5 && camY < evalMountainTerrainHeight(camX, camZ) - 8.0
        ? THREE.MathUtils.clamp(1.0 - Math.max(0.0, (Math.hypot(camX, camZ) - 290.0) / 170.0), 0.28, 1.0)
        : 0.0;

    const midBlend = THREE.MathUtils.smoothstep(camY, 285.0, 370.0);
    const spaceBlend = THREE.MathUtils.smoothstep(camY, MOUNTAIN_CONFIG.spaceStartY, MOUNTAIN_CONFIG.spaceFullY);

    skyUniforms.uZenithColor.value
      .copy(cLowerZenith)
      .lerp(cMidZenith, midBlend)
      .lerp(cSpaceZenith, spaceBlend);
    skyUniforms.uHorizonColor.value
      .copy(cLowerHorizon)
      .lerp(cMidHorizon, midBlend)
      .lerp(cSpaceHorizon, spaceBlend);
    starMat.opacity = Math.pow(spaceBlend, 1.35) * 0.92;

    if (!scene.fog || !scene.fog.isFogExp2) {
      scene.fog = new THREE.FogExp2(0x52484d, 0.0012);
    }
    tmpFogColor
      .copy(cFogLower)
      .lerp(cFogMid, midBlend)
      .lerp(cFogSpace, spaceBlend)
      .lerp(cFogMist, inMistFactor)
      .lerp(cFogCave, inCaveDepth * 0.88);

    const baseDensity = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.0011, 0.00038, midBlend),
      0.00018,
      spaceBlend
    );
    const caveDensity = THREE.MathUtils.lerp(baseDensity, 0.00135, inCaveDepth);
    scene.fog.color.copy(tmpFogColor);
    scene.fog.density = THREE.MathUtils.lerp(caveDensity, 0.0135, inMistFactor * (1.0 - inCaveDepth));
    scene.background = tmpFogColor;
  }

  function dispose() {
    scene.remove(root);
    hiddenForeignSky.forEach(({ obj, prevVisible }) => {
      obj.visible = prevVisible;
    });
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTexs.forEach((t) => t.dispose());
  }

  return {
    id: MOUNTAIN_CONFIG.id,
    name: MOUNTAIN_CONFIG.name,
    subtitle: MOUNTAIN_CONFIG.subtitle,
    usesCustomAtmosphere: true,
    getSpawnPoint: () => ({ x: 0, y: 45, z: 760, yaw: Math.PI }),
    getBounds: () => ({ minX: -1350, maxX: 1350, minZ: -1350, maxZ: 1350, maxY: 1750 }),
    getTerrainHeight,
    getLandingSupportHeight,
    checkAttackSurfaceHit,
    resolveDragonCollision,
    clipCameraRay,
    getLocationName,
    update,
    dispose
  };
}
