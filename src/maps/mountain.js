import * as THREE from 'three';
import { patchTriplanarRockDetail } from '../core/proceduralTextures.js';
import { buildMountainHeroMonuments } from '../core/landmarks.js';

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

// Üst Şelale Mağarası (Uçan adalar ile zirve arası, y≈774m–870m):
// Tünel yok — Batı (-X) dağ yüzünde doğrudan büyük mağara salonuna açılan geniş doğal kapı!
// Kuş bakışı düzen: Ortada aşağıya inen açık şelale tüneli, iki yanında altın çöl kumsalı,
// arka yarım dairede büyük göl, giriş tarafında küçük göl (organik kıyılı gerçek çukur havuzlar).
const UPPER_CAVE = {
  cx: -185.0,
  cz: 4.0,
  floorY: 774.0,
  radius: 104.0,
  radiusZ: 96.0,
  height: 96.0,
  waterY: 773.2,
  // Doğrudan mağaraya açılan geniş doğal kapı (Batı -X yüzü; yüksekliği kubbenin içinde kalır -> sıfır gökyüzü boşluğu)
  mouthY: 801.0,
  mouthZ: 4.0,
  mouthRx: 46.0,
  mouthRy: 28.0,
  mouthStartX: -238.0,
  mouthEndX: -365.0,
  // Ortadaki aşağıya inen S-kavisli uçulabilir şelale tüneli:
  // Üstte zemine tam dik (%100 yatay daire delik -> taşma ve boşluk sıfır),
  // Altta Ana Mağara tavanına neredeyse dik geniş ağızla çıkar (kolay giriş, sarkan çirkin uzantı yok)
  shaftTopX: -185.0,
  shaftTopY: 774.2,
  shaftTopZ: 4.0,
  shaftBotX: 62.0,
  shaftBotY: 611.0,
  shaftBotZ: 4.0,
  shaftRadius: 16.5,
  // Giriş ve yan altın kumsallara rastgele, asimetrik serpiştirilmiş doğal kayalar
  entryRocks: [
    { x: -268.0, z: -38.0, radius: 11.0, height: 18.5, rotY: 0.4 },
    { x: -252.0, z: -61.0, radius: 7.5,  height: 12.0, rotY: 1.9 },
    { x: -275.0, z: 29.0,  radius: 9.5,  height: 16.0, rotY: 2.7 },
    { x: -244.0, z: 54.0,  radius: 12.5, height: 21.0, rotY: 0.9 },
    { x: -262.0, z: -14.0, radius: 5.8,  height: 8.5,  rotY: 4.1 },
    { x: -215.0, z: -68.0, radius: 8.8,  height: 14.0, rotY: 5.2 },
    { x: -196.0, z: 66.0,  radius: 7.2,  height: 11.5, rotY: 3.3 }
  ]
};

// Üst Mağara kuş bakışı organik göl sınırları (büyük göl arkada +X, küçük göl önde -X, yanlar altın kumsal)
function evalUpperCaveLakeDepth(x, z) {
  const uc = UPPER_CAVE;
  const lx = x - uc.cx;
  const lz = z - uc.cz;
  const dShaft = Math.hypot(x - uc.shaftTopX, z - uc.shaftTopZ);
  if (dShaft < uc.shaftRadius + 2.5) return 0.0;

  // 1) Büyük Göl (+X / arka yarı — mağaranın arka duvarına kadar yayılır, dalgalı kıyıyla orta tünele yaslanır)
  const bigShoreX =
    14.0 +
    Math.sin(lz * 0.058 + 1.15) * 14.0 +
    Math.cos(lz * 0.11 - 0.4) * 5.5 +
    Math.pow(Math.abs(lz) / 88.0, 2.0) * 12.0;
  let bigDepth = 0.0;
  if (lx > bigShoreX - 6.0) {
    const tBig = THREE.MathUtils.smoothstep(lx, bigShoreX - 6.0, bigShoreX + 20.0);
    bigDepth = 15.0 * tBig;
  }

  // 2) Küçük Göl (-X / giriş tarafı koyu — yanlarda geniş altın kumsal bırakarak önde kıvrılır, orta tünele yaslanır)
  const smallShoreX =
    -19.0 -
    Math.pow(Math.abs(lz) / 62.0, 1.9) * 44.0 +
    Math.sin(lz * 0.08 - 0.5) * 7.0;
  const frontLimitX = -74.0 + Math.sin(lz * 0.09) * 5.0;
  let smallDepth = 0.0;
  if (lx < smallShoreX + 5.0 && lx > frontLimitX - 5.0 && Math.abs(lz) < 62.0) {
    const tIn = 1.0 - THREE.MathUtils.smoothstep(lx, smallShoreX - 14.0, smallShoreX + 5.0);
    const tFront = THREE.MathUtils.smoothstep(lx, frontLimitX - 4.0, frontLimitX + 12.0);
    const tSide = 1.0 - THREE.MathUtils.smoothstep(Math.abs(lz), 42.0, 62.0);
    smallDepth = 11.5 * tIn * tFront * tSide;
  }

  return Math.max(bigDepth, smallDepth);
}

// Dağın karşı (Doğu, +X) üst yamacından kopmuş dev parça + lav denizine düşmüş karşılığı (yön bulma nirengi noktası)
const FALLEN_CHUNK = {
  angle: -0.14,
  dist: 715.0,
  x: Math.cos(-0.14) * 715.0,
  z: Math.sin(-0.14) * 715.0,
  radius: 44.0,
  height: 68.0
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

  // Doğu (+X, açı ≈ 0.08): Geniş, düz, kayasız açık çöl kumu kumsalı (çeşmeye/platoya daha yakın)
  const eastMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(wrapAngleDiff(ang, 0.08)), 0.68, 1.12);
  if (eastMask > 0.001) {
    const shoreWave = Math.sin(ang * 5.0) * 6.5 + Math.cos(ang * 9.0) * 3.0;
    const rBlend = THREE.MathUtils.smoothstep(r, 88.0 + shoreWave, 126.0 + shoreWave);
    const sandDune = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 0.45;
    const eastY = THREE.MathUtils.lerp(deepBed, lakeY + 3.2 + sandDune, rBlend * eastMask);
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

// Gerçekçi, parlayan akışkan volkanik lav dokusu (parlak sarı-turuncu magma gölleri + koyu yüzen bazalt kabukları)
function createLavaCrustTextures() {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  const emiCanvas = document.createElement('canvas');
  diffCanvas.width = emiCanvas.width = size;
  diffCanvas.height = emiCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d');
  const eCtx = emiCanvas.getContext('2d');
  const rand = mulberry32(918273);

  // 1) Ana erimiş magma tabanı (canlı parlak kırmızı-turuncu)
  dCtx.fillStyle = '#d93800';
  dCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#c42e00';
  eCtx.fillRect(0, 0, size, size);

  // Tile (döşeme) sınırlarında kesinti olmaması için sarma (wrap) yardımcı çizici
  function drawWrappedCircle(ctx, cx, cy, r, fillStyle) {
    ctx.fillStyle = fillStyle;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = cx + ox * size;
        const py = cy + oy * size;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2) Geniş sıcak turuncu-sarı akışkan lav hücreleri (Minecraft/stilize volkanik derinlik)
  for (let i = 0; i < 110; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 18 + rand() * 44;
    const hot = rand();
    const dCol = hot > 0.65 ? 'rgba(255, 195, 28, 0.72)' : hot > 0.3 ? 'rgba(255, 118, 8, 0.75)' : 'rgba(220, 48, 0, 0.72)';
    const eCol = hot > 0.65 ? 'rgba(255, 212, 55, 0.85)' : hot > 0.3 ? 'rgba(255, 130, 12, 0.82)' : 'rgba(210, 42, 0, 0.75)';
    drawWrappedCircle(dCtx, cx, cy, r, dCol);
    drawWrappedCircle(eCtx, cx, cy, r, eCol);
  }

  // 3) Koyu, soğumaya başlamış yüzen bazalt kabuk adacıkları (parlayan lavın üstünde güçlü kontrast)
  for (let i = 0; i < 85; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 9 + rand() * 24;
    // Önce sıcak kızıl kenarlık
    drawWrappedCircle(dCtx, cx, cy, r + 3.5, 'rgba(138, 28, 6, 0.72)');
    drawWrappedCircle(eCtx, cx, cy, r + 2.5, 'rgba(120, 22, 0, 0.55)');
    // Sonra koyu kömür kabuk çekirdeği
    drawWrappedCircle(dCtx, cx, cy, r, i % 2 === 0 ? 'rgba(34, 18, 16, 0.88)' : 'rgba(22, 13, 14, 0.92)');
    drawWrappedCircle(eCtx, cx, cy, r * 0.86, 'rgba(12, 4, 2, 0.92)');
  }

  // 4) Beyaz-sarı kor sıcaklığında kıvrımlı lav damarları ve parlayan benekler
  for (let i = 0; i < 36; i++) {
    let x = rand() * size;
    let y = rand() * size;
    const pts = [[x, y]];
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 68;
      y += (rand() - 0.5) * 68;
      pts.push([x, y]);
    }
    const isWhiteHot = i % 3 === 0;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        dCtx.strokeStyle = isWhiteHot ? 'rgba(255, 240, 135, 0.88)' : 'rgba(255, 168, 22, 0.82)';
        dCtx.lineWidth = isWhiteHot ? 3.8 : 6.0;
        dCtx.lineCap = 'round';
        dCtx.beginPath();
        dCtx.moveTo(pts[0][0] + ox * size, pts[0][1] + oy * size);
        for (let s = 1; s < pts.length; s++) {
          dCtx.lineTo(pts[s][0] + ox * size, pts[s][1] + oy * size);
        }
        dCtx.stroke();

        eCtx.strokeStyle = isWhiteHot ? 'rgba(255, 246, 168, 0.95)' : 'rgba(255, 180, 28, 0.88)';
        eCtx.lineWidth = isWhiteHot ? 3.4 : 5.4;
        eCtx.lineCap = 'round';
        eCtx.beginPath();
        eCtx.moveTo(pts[0][0] + ox * size, pts[0][1] + oy * size);
        for (let s = 1; s < pts.length; s++) {
          eCtx.lineTo(pts[s][0] + ox * size, pts[s][1] + oy * size);
        }
        eCtx.stroke();
      }
    }
  }

  // 5) Parlak kor kabarcıkları
  for (let i = 0; i < 95; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 2.5 + rand() * 6.5;
    drawWrappedCircle(dCtx, cx, cy, r, 'rgba(255, 244, 158, 0.86)');
    drawWrappedCircle(eCtx, cx, cy, r, 'rgba(255, 248, 182, 0.95)');
  }

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  const emissive = new THREE.CanvasTexture(emiCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  emissive.colorSpace = THREE.SRGBColorSpace;
  [diffuse, emissive].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(20, 20);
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

  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.5);
  baseGrad.addColorStop(0.0, 'rgba(218, 228, 238, 1.0)');
  baseGrad.addColorStop(0.78, 'rgba(208, 220, 234, 1.0)');
  baseGrad.addColorStop(0.92, 'rgba(198, 212, 228, 0.78)');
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

    // Yalnızca sisin altındaki (y < ~285m) yamaçta keskin, kırıklı volkanik sırt ve yarıklar
    const belowMistBand =
      THREE.MathUtils.smoothstep(u, 0.66, 0.75) * (1.0 - THREE.MathUtils.smoothstep(u, 0.90, 0.99));
    const sharpRidgeA = Math.pow(1.0 - Math.abs(Math.sin(theta * 13.0 + u * 5.8)), 2.2) * 20.0;
    const sharpRidgeB = Math.pow(1.0 - Math.abs(Math.cos(theta * 23.0 - u * 9.2)), 2.4) * 11.0;
    const jaggedCrag = (sharpRidgeA + sharpRidgeB - 9.5) * belowMistBand;

    // Üst Mağaranın karşı tarafında (Doğu, açı ≈ -0.14, y ≈ 900m–1040m) dağdan kopmuş büyük kaya parçası yarığı
    const scarAngDiff = Math.abs(wrapAngleDiff(theta, FALLEN_CHUNK.angle));
    const scarAngMask = 1.0 - THREE.MathUtils.smoothstep(scarAngDiff, 0.14, 0.36);
    const scarUMask =
      THREE.MathUtils.smoothstep(u, 0.06, 0.12) * (1.0 - THREE.MathUtils.smoothstep(u, 0.21, 0.29));
    const scarJag = 0.85 + Math.abs(Math.sin(theta * 29.0 + u * 38.0)) * 0.3;
    const tornChunkBite = -86.0 * scarAngMask * scarUMask * scarJag;

    const lavaY = evalLavaBasinHeight(x, z);
    const footBlend = THREE.MathUtils.smoothstep(u, 0.85, 1.0);
    return THREE.MathUtils.lerp(
      Math.max(lavaY, baseSlopeY + majorRidge + lowerNaturalDetail + jaggedCrag + tornChunkBite),
      lavaY,
      footBlend
    );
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

// 0) Lavdan yükselip sisin üstüne çıkan 8 DEV eğik volkanik kaya kulesi (%75 büyütülmüş, öncelikli yerleşim)
// Güney (+Z, açı ≈ 1.57) ana mağara girişinden uzak, komşu kuleler asla paralel/aynı yöne eğimli olmayacak şekilde dağıtılır.
function buildGiantLavaTowerSpecs() {
  // Her kulenin eğim yönü (leanAngle) komşusundan belirgin biçimde farklı:
  // Kimi dağa doğru, kimi dışarı, kimi saat yönüne/tersine teğetsel eğimli — yan yana iki kule asla hizalanmaz.
  const raw = [
    // 1) Güney-Doğu (ana mağara girişinden açıkta): Dışarı doğru eğimli dev mahmuz
    { angle: 0.72, dist: 910.0, baseRadius: 84.0, height: 675.0, leanHoriz: 295.0, leanOffsetAng: 0.18, seed: 7.4 },
    // 2) Doğu: Dağa doğru eğimli dev kıvrık diş
    { angle: -0.05, dist: 960.0, baseRadius: 88.0, height: 720.0, leanHoriz: 270.0, leanOffsetAng: Math.PI - 0.15, seed: 15.2 },
    // 3) Kuzey-Doğu: Saat yönü tersine teğetsel + hafif dışa eğimli
    { angle: -0.82, dist: 865.0, baseRadius: 79.0, height: 640.0, leanHoriz: 265.0, leanOffsetAng: -1.18, seed: 23.9 },
    // 4) Kuzey: Dışarı doğru eğimli en yüksek dev kule
    { angle: -1.56, dist: 1015.0, baseRadius: 92.0, height: 765.0, leanHoriz: 330.0, leanOffsetAng: -0.22, seed: 31.6 },
    // 5) Kuzey-Batı: Dağa doğru eğimli dev kaya kulesi
    { angle: -2.28, dist: 940.0, baseRadius: 82.0, height: 685.0, leanHoriz: 260.0, leanOffsetAng: Math.PI + 0.24, seed: 42.8 },
    // 6) Batı: Saat yönüne teğetsel + hafif dışa eğimli
    { angle: -3.02, dist: 890.0, baseRadius: 86.0, height: 710.0, leanHoriz: 285.0, leanOffsetAng: 1.15, seed: 54.1 },
    // 7) Güney-Batı: Dışarı doğru eğimli dev mahmuz
    { angle: 2.58, dist: 990.0, baseRadius: 90.0, height: 745.0, leanHoriz: 320.0, leanOffsetAng: 0.26, seed: 66.5 },
    // 8) Güney-Batı / Güney kenarı (ana mağara +Z=1.57 koridorundan net uzak): Dağa + yana çapraz eğimli
    { angle: 2.08, dist: 880.0, baseRadius: 78.0, height: 625.0, leanHoriz: 245.0, leanOffsetAng: Math.PI - 0.68, seed: 78.3 }
  ];
  return raw.map((t) => {
    const dirX = Math.cos(t.angle);
    const dirZ = Math.sin(t.angle);
    const x = dirX * t.dist;
    const z = dirZ * t.dist;
    const baseY = evalLavaBasinHeight(x, z) - 10.0;
    const leanAng = t.angle + t.leanOffsetAng;
    return {
      ...t,
      x,
      z,
      baseY,
      leanDirX: Math.cos(leanAng),
      leanDirZ: Math.sin(leanAng)
    };
  });
}

// Verilen y yüksekliğinde dev lav kulesinin eğik merkez ekseni ve kesit yarıçapı
function evalGiantTowerSlice(tower, y) {
  const t = THREE.MathUtils.clamp((y - tower.baseY) / tower.height, 0.0, 1.0);
  const curve = Math.pow(t, 1.12);
  const cx = tower.x + tower.leanDirX * tower.leanHoriz * curve;
  const cz = tower.z + tower.leanDirZ * tower.leanHoriz * curve;
  const radius = tower.baseRadius * Math.pow(1.0 - t * 0.96, 0.86);
  return { cx, cz, radius, t };
}

// 1) Lav tabanı: ~80 ünik konabilir bazalt ada (%35 oran; Büyük / Orta / Küçük sınıflı, genel olarak daha geniş)
function buildRockPlatformSpecs(giantLavaTowers = []) {
  const rand = mulberry32(41907);
  const specs = [];
  let attempts = 0;
  // Toplam ~230 ada hedefinin %35'i (~80 konabilir ada)
  while (specs.length < 80 && attempts < 1800) {
    attempts++;
    const ang = rand() * Math.PI * 2;
    const dist = 625.0 + Math.pow(rand(), 0.85) * 715.0;

    // Büyük (%25), Orta (%40), Küçük (%35) sınıf dağılımı — genel olarak biraz daha büyük ve konması rahat
    const tierRoll = rand();
    let radius;
    let topY;
    let tier;
    if (tierRoll < 0.25) {
      tier = 'large';
      radius = 36.0 + rand() * 18.0;
      topY = 18.0 + rand() * 14.0;
    } else if (tierRoll < 0.65) {
      tier = 'medium';
      radius = 24.0 + rand() * 11.0;
      topY = 14.0 + rand() * 10.0;
    } else {
      tier = 'small';
      radius = 15.0 + rand() * 8.0;
      topY = 10.5 + rand() * 7.5;
    }

    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;

    // Öncelik 3 dev kaya kulesinde ve kopmuş dağ parçasında: taban ve yakın etrafını açık bırak
    if (Math.hypot(x - FALLEN_CHUNK.x, z - FALLEN_CHUNK.z) < FALLEN_CHUNK.radius + radius + 50.0) continue;
    let blockedByTower = false;
    for (let ti = 0; ti < giantLavaTowers.length; ti++) {
      const tw = giantLavaTowers[ti];
      if (Math.hypot(x - tw.x, z - tw.z) < tw.baseRadius + radius + 55.0) {
        blockedByTower = true;
        break;
      }
    }
    if (blockedByTower) continue;

    // Diğer adalarla çakışmasın ve simetrik/paralel dizilim oluşmasın
    let tooClose = false;
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const minGap = radius + s.radius + 26.0;
      if (Math.hypot(x - s.x, z - s.z) < minGap) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    specs.push({
      x,
      z,
      radius,
      topY,
      tier,
      rotY: rand() * Math.PI * 2,
      seed: rand() * 100.0
    });
  }
  return specs;
}

// 1B) Lav tabanı konsept adaları: ~150 dikenli ada (%65 oran; konmak için değil, gruplu sivri volkanik kaya kuleleri)
function buildLavaSpireIslandSpecs(rockPlatforms, giantLavaTowers = []) {
  const rand = mulberry32(73319);
  const clusters = [];
  let attempts = 0;
  // Toplam ~230 ada hedefinin %65'i (~150 dikenli konsept ada)
  while (clusters.length < 150 && attempts < 3400) {
    attempts++;
    const ang = rand() * Math.PI * 2;
    const dist = 608.0 + Math.pow(rand(), 0.85) * 765.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;

    // Dev, orta ve küçük dikenli ada çeşitliliği
    const sizeRoll = rand();
    const isGiantCluster = sizeRoll < 0.24;
    const isMediumCluster = !isGiantCluster && sizeRoll < 0.66;
    const baseRadius = isGiantCluster
      ? 22.0 + rand() * 16.0
      : isMediumCluster
        ? 13.0 + rand() * 11.0
        : 7.5 + rand() * 7.5;

    let blocked = false;
    if (Math.hypot(x - FALLEN_CHUNK.x, z - FALLEN_CHUNK.z) < FALLEN_CHUNK.radius + baseRadius + 46.0) continue;
    for (let ti = 0; ti < giantLavaTowers.length; ti++) {
      const tw = giantLavaTowers[ti];
      if (Math.hypot(x - tw.x, z - tw.z) < tw.baseRadius + baseRadius + 48.0) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    for (let i = 0; i < rockPlatforms.length; i++) {
      if (Math.hypot(x - rockPlatforms[i].x, z - rockPlatforms[i].z) < baseRadius + rockPlatforms[i].radius + 22.0) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    for (let i = 0; i < clusters.length; i++) {
      if (Math.hypot(x - clusters[i].x, z - clusters[i].z) < baseRadius + clusters[i].baseRadius + 20.0) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const spires = [];
    const pushSpire = (sx, sz, height, rad, tiltSpread) => {
      const tiltDir = ang + (rand() - 0.5) * tiltSpread;
      const tiltAmt = 0.06 + rand() * 0.24;
      spires.push({
        x: sx,
        z: sz,
        baseY: evalLavaBasinHeight(sx, sz) - 2.5,
        height,
        rad,
        rotX: Math.sin(tiltDir) * tiltAmt,
        rotY: rand() * Math.PI * 2,
        rotZ: Math.cos(tiltDir) * tiltAmt
      });
    };

    if (isGiantCluster) {
      // Merkez dev diken + onu saran orta ve küçük diken grubu
      pushSpire(x, z, 86.0 + rand() * 58.0, 9.0 + rand() * 6.5, 1.4);
      const medCount = 3 + Math.floor(rand() * 3);
      for (let m = 0; m < medCount; m++) {
        const ma = (m / medCount) * Math.PI * 2 + (rand() - 0.5) * 0.65;
        const mr = 6.5 + rand() * (baseRadius * 0.45);
        pushSpire(x + Math.cos(ma) * mr, z + Math.sin(ma) * mr, 42.0 + rand() * 36.0, 5.2 + rand() * 4.0, 2.0);
      }
      const smCount = 4 + Math.floor(rand() * 4);
      for (let s = 0; s < smCount; s++) {
        const sa = rand() * Math.PI * 2;
        const sr = 10.0 + rand() * (baseRadius * 0.75);
        pushSpire(x + Math.cos(sa) * sr, z + Math.sin(sa) * sr, 16.0 + rand() * 22.0, 2.8 + rand() * 2.8, 2.4);
      }
    } else if (isMediumCluster) {
      pushSpire(x, z, 46.0 + rand() * 34.0, 5.5 + rand() * 3.8, 1.8);
      const subCount = 2 + Math.floor(rand() * 4);
      for (let s = 0; s < subCount; s++) {
        const sa = rand() * Math.PI * 2;
        const sr = 4.0 + rand() * (baseRadius * 0.7);
        pushSpire(x + Math.cos(sa) * sr, z + Math.sin(sa) * sr, 18.0 + rand() * 26.0, 2.8 + rand() * 3.0, 2.2);
      }
    } else {
      const subCount = 2 + Math.floor(rand() * 3);
      for (let s = 0; s < subCount; s++) {
        const sa = rand() * Math.PI * 2;
        const sr = s === 0 ? rand() * 2.0 : 3.0 + rand() * (baseRadius * 0.72);
        pushSpire(x + Math.cos(sa) * sr, z + Math.sin(sa) * sr, 16.0 + rand() * 24.0, 2.6 + rand() * 2.6, 2.2);
      }
    }

    clusters.push({ x, z, baseRadius, spires });
  }
  return clusters;
}

// 2) Alt Yamaç (Sisin Altı): Sivri volkanik çıkıntıların arasına gizlenmiş 10 küçük pusu/saklanma mağarası
function buildSmallAlcoveSpecs() {
  return [
    { angle: 0.36, floorY: 74.0, halfW: 16.5, wallH: 10.5, depth: 62.0 },
    { angle: 0.94, floorY: 168.0, halfW: 18.5, wallH: 12.0, depth: 70.0 },
    { angle: 1.56, floorY: 112.0, halfW: 15.5, wallH: 10.0, depth: 58.0 },
    { angle: 2.18, floorY: 226.0, halfW: 19.5, wallH: 12.5, depth: 72.0 },
    { angle: 2.74, floorY: 88.0, halfW: 17.5, wallH: 11.0, depth: 64.0 },
    { angle: 3.38, floorY: 192.0, halfW: 18.0, wallH: 11.5, depth: 68.0 },
    { angle: 4.02, floorY: 134.0, halfW: 16.0, wallH: 10.5, depth: 60.0 },
    { angle: 4.64, floorY: 244.0, halfW: 19.0, wallH: 12.0, depth: 70.0 },
    { angle: 5.26, floorY: 96.0, halfW: 17.0, wallH: 11.0, depth: 66.0 },
    { angle: 5.84, floorY: 182.0, halfW: 16.0, wallH: 10.5, depth: 60.0 }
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

// 3) Batı Kayalık Kıyısında ters uçlarda 2 siper kayası (biri büyük, diğeri arkasına saklanılabilecek kadar orta-büyük)
function buildCaveCoverRockSpecs() {
  const raw = [
    // Kuzey-Batı ucu: Büyük ana siper kayası
    { x: -158, z: -64, radius: 18.5, height: 38.0 },
    // Güney-Batı ucu: Arkasına saklanılabilecek boyutta, diğerinden daha küçük siper kayası
    { x: -154, z: 62, radius: 13.0, height: 24.0 }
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

// 5) Uçan Adalar & Satürn Halkası Yoğunluğunda Üst Kuşak Kaya Kuşağı (500m – 955m)
function buildFloatingIslandSpecs() {
  const rand = mulberry32(42071);

  // A) Konulabilir Uçan Adalar: 10 -> 24 adet (510m – 925m arası, Üst Mağara Batı girişini kapatmadan dağıtılır)
  const landable = [];
  let lAttempts = 0;
  while (landable.length < 24 && lAttempts < 420) {
    lAttempts++;
    const altT = Math.pow(rand(), 0.82); // Yukarı çıktıkça daha sık
    const y = 510.0 + altT * 415.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const distOffset = 98.0 + rand() * 195.0;
    const r = mR + distOffset;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const radius = 26.0 + rand() * 20.0;
    const depth = radius * (0.85 + rand() * 0.35);

    // Üst Mağara Batı (-X) giriş koridorunu açık bırak
    if (x < -240.0 && y > 755.0 && y < 870.0 && Math.abs(z - UPPER_CAVE.mouthZ) < 105.0) continue;

    let tooClose = false;
    for (let j = 0; j < landable.length; j++) {
      const o = landable[j];
      const horiz = Math.hypot(x - o.x, z - o.z);
      const vert = Math.abs(y - o.y);
      if (horiz < radius + o.radius + 42.0 && vert < 62.0) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    landable.push({
      x,
      y,
      z,
      topY: y,
      radius,
      depth,
      lush: rand() > (y > 835.0 ? 0.65 : 0.38),
      rotY: rand() * Math.PI * 2
    });
  }

  // B) Üzerine Konulamayan Uçan Kaya Parçaları:
  // 1) Orta-üst katman (500m – 815m): ~140 adet, yükseldikçe artan yoğunluk
  // 2) Üst sınır Satürn Halkası kuşağı (815m – 955m): ~540 adet çok yoğun uçan kaya ve taş parçaları!
  const decorative = [];

  function isBlockedForDeco(x, y, z, pad) {
    if (x < -240.0 && y > 760.0 && y < 865.0 && Math.abs(z - UPPER_CAVE.mouthZ) < 92.0) return true;
    for (let j = 0; j < landable.length; j++) {
      const l = landable[j];
      if (Math.hypot(x - l.x, y - l.y, z - l.z) < l.radius + pad) return true;
    }
    return false;
  }

  // Katman 1: Orta-üst yükselen uçan kayalar (~140 adet)
  for (let i = 0; i < 165 && decorative.length < 140; i++) {
    const altBias = 1.0 - Math.pow(rand(), 1.9);
    const y = 500.0 + altBias * 315.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const dist = mR + 62.0 + rand() * 290.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (isBlockedForDeco(x, y, z, 20.0)) continue;

    const radius = 4.2 + rand() * 8.8;
    decorative.push({
      x,
      y,
      z,
      radius,
      depth: radius * (0.85 + rand() * 0.9),
      sx: 0.78 + rand() * 0.45,
      sz: 0.78 + rand() * 0.45,
      lush: y < 785.0 && radius > 6.5 && rand() > 0.58,
      rotX: (rand() - 0.5) * 1.4,
      rotY: rand() * Math.PI * 2,
      rotZ: (rand() - 0.5) * 1.4
    });
  }

  // Katman 2: SATÜRN HALKASI — Üst sınıra yakın (y ≈ 815m – 955m) çok yoğun uçan taş ve kaya halkası (~540 adet)
  const saturnTarget = decorative.length + 540;
  for (let i = 0; i < 660 && decorative.length < saturnTarget; i++) {
    const ang = rand() * Math.PI * 2;
    // Halka hafif yörüngesel eğimli (Satürn halkası hissi) ve merkez bandı (860m – 925m) en yoğun
    const ringTiltY = Math.sin(ang + 0.65) * 22.0 + Math.cos(ang * 2.0 - 0.4) * 8.0;
    // Gaussian benzeri dağılım: halka merkezinde çok sık, alt/üst kenarlarda yumuşak dağılım
    const spread = (rand() + rand() + rand() - 1.5) * 44.0;
    const y = THREE.MathUtils.clamp(888.0 + ringTiltY + spread, 815.0, 958.0);
    const mR = approxMountainRadiusAtY(y);
    // Halkanın iç ve dış kuşakları (dağ yüzeyinden +48m -> +440m dışarıya kadar uzanan geniş yörünge halkası)
    const bandRoll = rand();
    const distOffset =
      bandRoll < 0.55
        ? 54.0 + rand() * 165.0
        : bandRoll < 0.85
          ? 200.0 + rand() * 145.0
          : 330.0 + rand() * 130.0;
    const dist = mR + distOffset;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (isBlockedForDeco(x, y, z, 15.0)) continue;

    // Boyut çeşitliliği: çoğu küçük/orta kaya parçası ve minik taşlar, arada büyükçe asteroit blokları
    const sizeRoll = rand();
    const radius =
      sizeRoll < 0.52
        ? 1.5 + rand() * 2.4   // Minik taş parçaları (yoğun halka tozu/çakılı)
        : sizeRoll < 0.86
          ? 3.8 + rand() * 3.6 // Küçük-orta uçan kayalar
          : 7.4 + rand() * 4.2; // Büyükçe çarpışmalı uçan kaya blokları

    decorative.push({
      x,
      y,
      z,
      radius,
      depth: radius * (0.65 + rand() * 0.95),
      sx: 0.68 + rand() * 0.65,
      sz: 0.68 + rand() * 0.65,
      lush: false,
      rotX: rand() * Math.PI * 2,
      rotY: rand() * Math.PI * 2,
      rotZ: rand() * Math.PI * 2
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

// 5) Üst Şelale Mağarası Doğrudan Açılan Geniş Doğal Giriş Kapısı SDF (Batı -X yüzü)
function sdUpperMouth(x, y, z) {
  const dy = y - UPPER_CAVE.mouthY;
  const dz = z - UPPER_CAVE.mouthZ;
  const ang = Math.atan2(dy, dz);
  const organic = 1.0 + Math.sin(ang * 3.0 + 0.6) * 0.11 + Math.cos(ang * 5.0 - 0.9) * 0.06;
  const nz = dz / (UPPER_CAVE.mouthRx * organic);
  const ny = dy / (UPPER_CAVE.mouthRy * organic);
  const dEllip = (Math.hypot(nz, ny) - 1.0) * 44.0;
  const dFloor = -(y - (UPPER_CAVE.floorY - 1.5));
  const dX = Math.max(UPPER_CAVE.mouthEndX - x, x - UPPER_CAVE.mouthStartX);
  return Math.max(dEllip, dFloor, dX);
}

// 6) Üst Şelale Mağarası Orta Boyutlu Ana Oda SDF
function sdUpperChamber(x, y, z) {
  const dFloor = -(y - (UPPER_CAVE.floorY - 1.5));
  const nx = (x - UPPER_CAVE.cx) / UPPER_CAVE.radius;
  const nz = (z - UPPER_CAVE.cz) / UPPER_CAVE.radiusZ;
  const ny = Math.max(0.0, y - UPPER_CAVE.floorY) / UPPER_CAVE.height;
  const dDome = (Math.sqrt(nx * nx + nz * nz + ny * ny) - 1.0) * 76.0;
  return Math.max(dFloor, dDome);
}

// 7) Üst Mağarayı Ana Mağaraya Bağlayan S-Kavisli Şelale Tüneli ekseni ve SDF'i
// t=0: Ana Mağara tavan ağzı (62, 611, 4) -> t=1: Üst Mağara zemin deliği (-185, 774.2, 4)
const UPPER_SHAFT_BEZIER = {
  p0: { x: 62.0,   y: 611.0, z: 4.0 },
  p1: { x: 35.0,   y: 678.0, z: 4.0 },
  p2: { x: -185.0, y: 718.0, z: 4.0 },
  p3: { x: -185.0, y: 774.2, z: 4.0 }
};

function evalUpperShaftCenter(t) {
  const { p0, p1, p2, p3 } = UPPER_SHAFT_BEZIER;
  const u = 1.0 - t;
  const u2 = u * u;
  const t2 = t * t;
  return {
    x: u2 * u * p0.x + 3 * u2 * t * p1.x + 3 * u * t2 * p2.x + t2 * t * p3.x,
    y: u2 * u * p0.y + 3 * u2 * t * p1.y + 3 * u * t2 * p2.y + t2 * t * p3.y,
    z: u2 * u * p0.z + 3 * u2 * t * p1.z + 3 * u * t2 * p2.z + t2 * t * p3.z
  };
}

function evalUpperShaftTangent(t) {
  const { p0, p1, p2, p3 } = UPPER_SHAFT_BEZIER;
  const ct = THREE.MathUtils.clamp(t, 0.0, 1.0);
  const u = 1.0 - ct;
  const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * ct * (p2.x - p1.x) + 3 * ct * ct * (p3.x - p2.x);
  const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * ct * (p2.y - p1.y) + 3 * ct * ct * (p3.y - p2.y);
  const dz = 3 * u * u * (p1.z - p0.z) + 6 * u * ct * (p2.z - p1.z) + 3 * ct * ct * (p3.z - p2.z);
  const len = Math.max(0.0001, Math.hypot(dx, dy, dz));
  return { x: dx / len, y: dy / len, z: dz / len };
}

const UPPER_SHAFT_SAMPLES = [];
for (let i = 0; i <= 20; i++) {
  UPPER_SHAFT_SAMPLES.push(evalUpperShaftCenter(i / 20));
}

function sdUpperShaft(x, y, z) {
  if (y < 582.0 || y > 794.0 || x < -215.0 || x > 92.0 || Math.abs(z - 4.0) > 36.0) {
    return 9999.0;
  }
  let bestDistSq = 1e12;
  for (let i = 0; i < UPPER_SHAFT_SAMPLES.length - 1; i++) {
    const a = UPPER_SHAFT_SAMPLES[i];
    const b = UPPER_SHAFT_SAMPLES[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    const t = THREE.MathUtils.clamp(((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / abLenSq, 0.0, 1.0);
    const dx = x - (a.x + abx * t);
    const dy = y - (a.y + aby * t);
    const dz = z - (a.z + abz * t);
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) bestDistSq = dSq;
  }
  return Math.sqrt(bestDistSq) - UPPER_CAVE.shaftRadius;
}

function evalUpperCaveUnionSD(x, y, z) {
  return Math.min(sdUpperMouth(x, y, z), sdUpperChamber(x, y, z), sdUpperShaft(x, y, z));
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
      if (cy > 580.0 && sdUpperShaft(cx, cy, cz) < 1.4) continue;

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
  const colSandDark = new THREE.Color(0xc29e5c);  // Sıcak altın-çöl kumu gölge tonu
  const colSandMid = new THREE.Color(0xdfc07a);   // Açık sarı çöl kumu ana tonu
  const colSandDust = new THREE.Color(0xf0d99c);  // Parlak açık kum dokusu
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

      const eastMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(wrapAngleDiff(ang, 0.08)), 0.70, 1.14);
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

  // Boğaz'ın arka plan gökyüzü kubbesini gizle ve dış güneş ışıklarını mağara içinde kısabilmek için kaydet
  const hiddenForeignSky = [];
  const foreignDirLights = [];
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
    } else if (obj.isDirectionalLight) {
      foreignDirLights.push({ light: obj, baseIntensity: obj.intensity });
    }
  });

  const giantLavaTowers = buildGiantLavaTowerSpecs();
  const rockPlatforms = buildRockPlatformSpecs(giantLavaTowers);
  const lavaSpireIslands = buildLavaSpireIslandSpecs(rockPlatforms, giantLavaTowers);
  const smallAlcoves = buildSmallAlcoveSpecs();
  const caveCoverRocks = buildCaveCoverRockSpecs();
  const summitMonoliths = buildSummitMonolithSpecs();
  const { landable: landableIslands, decorative: decorativeRocks } = buildFloatingIslandSpecs();

  const mountainHemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x3b2422, 0.78);
  root.add(mountainHemiLight);

  // --- 1) İRTİFAYA BAĞLI UZAY + FBM BULUT GÖKYÜZÜ KUBBESİ VE YILDIZLAR (fog: false) ---
  const mountainSunDir = new THREE.Vector3(0.55, 0.34, -0.76).normalize();
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color(0x3878c8) },
    uHorizonColor: { value: new THREE.Color(0x9ec5e8) },
    uBottomColor: { value: new THREE.Color(0x281e22) },
    uSunDir: { value: mountainSunDir.clone() },
    uSunColor: { value: new THREE.Color(0xffcfa0) },
    uTime: { value: 0.0 },
    uCloudFade: { value: 0.85 }
  };
  const skyGeo = new THREE.SphereGeometry(3800, 36, 24);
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
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uCloudFade;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = m * p * 2.03 + vec2(11.3, 7.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.58))
          : mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.5));

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sunAmt, 10.0) * 0.22 + smoothstep(0.9985, 0.9996, sunAmt) * 1.15) * (0.35 + uCloudFade * 0.65);

        if (uCloudFade > 0.02 && h > 0.02) {
          vec2 uv = dir.xz / (h + 0.18);
          float n = fbm(uv * 1.25 + vec2(uTime * 0.012, uTime * 0.005));
          float cm = smoothstep(0.48, 0.78, n) * smoothstep(0.02, 0.22, h) * uCloudFade;
          vec3 cloudCol = mix(uHorizonColor * 0.82, vec3(0.98, 0.95, 0.92), 0.55) + uSunColor * pow(sunAmt, 5.0) * 0.35;
          col = mix(col, cloudCol, cm * 0.72);
        }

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
    if (x < -195.0 && y >= 755.0 && y <= 875.0 && sdUpperMouth(x, y, z) < 4.5) return true;
    if (y >= 65.0 && y <= 290.0) {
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
    roughness: 0.90,
    metalness: 0.06,
    flatShading: true
  });
  patchTriplanarRockDetail(mountainMat, { scale: 0.055, normalStrength: 0.42, roughVariance: 0.16 });
  root.add(new THREE.Mesh(mountainGeo, mountainMat));
  disposableGeos.push(mountainGeo);
  disposableMats.push(mountainMat);

  // --- 3) DEV İKİ TARAFLI DOĞAL MAĞARA KOMPLEKSİ & YERALTI EKOSİSTEMİ ---
  const caveShellMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
    side: THREE.DoubleSide
  });
  const caveStoneMat = new THREE.MeshStandardMaterial({
    color: 0x353d45,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true
  });
  const caveDarkRockMat = new THREE.MeshStandardMaterial({
    color: 0x262d34,
    roughness: 0.90,
    metalness: 0.08,
    flatShading: true
  });
  patchTriplanarRockDetail(caveShellMat, { scale: 0.085, normalStrength: 0.48, roughVariance: 0.18 });
  patchTriplanarRockDetail(caveStoneMat, { scale: 0.10, normalStrength: 0.44, roughVariance: 0.16 });
  patchTriplanarRockDetail(caveDarkRockMat, { scale: 0.11, normalStrength: 0.46, roughVariance: 0.16 });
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

  // Çevre derin göl su yüzeyi (mağara içi — dış güneş/gökyüzü yansıması kapalı)
  const lakeGeo = new THREE.CircleGeometry(MAIN_CAVE.hallRadius + 4.0, 72);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x0d2e38,
    emissive: new THREE.Color(0x071d24),
    emissiveIntensity: 0.35,
    roughness: 0.42,
    metalness: 0.06,
    envMapIntensity: 0.08,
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
    roughness: 0.36,
    metalness: 0.05,
    envMapIntensity: 0.1,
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
  // Doğal kıyı yeşilliği yalnızca Batı kayalık kıyıda (Doğu kumsal sade ve açık kalır)
  for (let i = 0; i < 36; i++) {
    const baseAng = Math.PI - 0.06;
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

  // I) ÜST ŞELALE MAĞARASI (y≈774m–840m): Doğal Oval Giriş + Sarkıtlar + 1 Orta & 1 Küçük Göl +
  // Ana Mağaraya İnen Dar Uçulabilir Şelale Tüneli + Sarı Kumsala Vuran Doğal Güneş Işığı Hüzmesi
  {
    const uc = UPPER_CAVE;
    const upperRand = mulberry32(44192);
    const colUpOuter = new THREE.Color(0x6b727c);
    const colUpMid = new THREE.Color(0x4b5563);
    const colUpDeep = new THREE.Color(0x28323e);
    const colUpWarm = new THREE.Color(0x7c7666);

    // 1) Batı (-X) doğrudan mağaraya açılan doğal kapı kemeri
    // Kapı yüksekliği (829m) yüksek kubbenin (870m) tamamen altında kaldığından kubbe ön duvarını kesintisiz deler — SIFIR GÖKYÜZÜ BOŞLUĞU!
    const mouthOuterX = -approxMountainRadiusAtY(uc.mouthY) - 24.0;
    const mouthInnerX = -246.0; // Kubbe ön duvarının (-289m..-253m) tam içine oturur
    const uMouthGeo = createDTubeShellGeometry(
      10,
      32,
      (t, s, seed, outC) => {
        const ang = s * Math.PI * 2;
        const organic = 1.0 + Math.sin(ang * 3.0 + 0.6) * 0.11 + Math.cos(ang * 5.0 - 0.9) * 0.06;
        const outerFlare = Math.pow(1.0 - t, 2.0) * 0.12;
        const innerFlare = Math.pow(t, 2.0) * 0.22;
        const flare = 1.0 + outerFlare + innerFlare;
        const rough = Math.sin(t * 10.0 + ang * 7.0 + seed) * 1.4;
        const x = THREE.MathUtils.lerp(mouthOuterX, mouthInnerX, t);
        const z = uc.mouthZ + Math.cos(ang) * (uc.mouthRx * organic * flare + rough);
        const y = Math.max(uc.floorY - 4.0, uc.mouthY + Math.sin(ang) * (uc.mouthRy * organic * flare + rough * 0.8));
        outC.copy(colUpOuter).lerp(colUpMid, THREE.MathUtils.smoothstep(t, 0.05, 0.85));
        return { x, y, z };
      },
      false,
      4.2
    );
    root.add(new THREE.Mesh(uMouthGeo, caveShellMat));
    disposableGeos.push(uMouthGeo);

    // Kapı iç ağzından kubbenin dış kabuğuna oturan sızdırmaz iç kaya yakası (kenar boşluklarını %100 kapatır)
    const uMouthInnerSeal = createPortalFlangeGeometry(
      32,
      36.0,
      (s, expand, f, seed) => {
        const ang = s * Math.PI * 2;
        const organic = 1.0 + Math.sin(ang * 3.0 + 0.6) * 0.11 + Math.cos(ang * 5.0 - 0.9) * 0.06;
        const rough = Math.sin(ang * 7.0 + seed) * 1.4 * (1.0 - f * 0.5);
        const z = uc.mouthZ + Math.cos(ang) * (uc.mouthRx * organic * 1.22 + expand + rough);
        const y = Math.max(uc.floorY - 6.0, uc.mouthY + Math.sin(ang) * (uc.mouthRy * organic * 1.22 + expand * 0.85 + rough));
        // Genişledikçe tam kubbe elipsoidinin hemen arkasına (+4m dışına) yapışır
        const nz = (z - uc.cz) / uc.radiusZ;
        const ny = Math.max(0.0, y - uc.floorY) / uc.height;
        const rem = Math.max(0.04, 1.0 - nz * nz - ny * ny);
        const domeWallX = uc.cx - uc.radius * Math.sqrt(rem) - 4.0;
        const x = THREE.MathUtils.lerp(mouthInnerX, domeWallX, Math.pow(f, 0.7));
        return { x, y, z };
      },
      0x454e5a,
      4.2
    );
    root.add(new THREE.Mesh(uMouthInnerSeal, caveShellMat));
    disposableGeos.push(uMouthInnerSeal);

    // Geniş doğal giriş dış sızdırmaz kaya yakası (dış dağ yüzeyiyle kesintisiz birleşir)
    const uMouthFlange = createPortalFlangeGeometry(
      32,
      34.0,
      (s, expand, f, seed) => {
        const ang = s * Math.PI * 2;
        const organic = 1.0 + Math.sin(ang * 3.0 + 0.6) * 0.11 + Math.cos(ang * 5.0 - 0.9) * 0.06;
        const rough = Math.sin(ang * 11.0 + seed) * 2.8 * f;
        const z = uc.mouthZ + Math.cos(ang) * (uc.mouthRx * organic * 1.12 + expand + rough);
        const y = Math.max(uc.floorY - 6.0, uc.mouthY + Math.sin(ang) * (uc.mouthRy * organic * 1.12 + expand + rough * 0.8));
        const x = mouthOuterX + Math.pow(f, 1.2) * 32.0;
        return { x, y, z };
      },
      0x68707a,
      3.1
    );
    root.add(new THREE.Mesh(uMouthFlange, caveShellMat));
    disposableGeos.push(uMouthFlange);

    // 2) Üst Mağara Kubbesi — tam kapalı elipsoid kubbe, yalnızca kapı ağzının içi oyulur (sıfır mavi boşluk!)
    function evalUpperDomePoint(ang, elev) {
      const cosE = Math.cos(elev);
      const sinE = Math.sin(elev);
      const rough = Math.sin(ang * 6.0 + elev * 9.0) * 2.2 + Math.cos(ang * 11.0 - elev * 13.0) * 1.2;
      const rx = uc.radius + rough;
      const rz = uc.radiusZ + rough;
      return {
        x: uc.cx + Math.cos(ang) * cosE * rx,
        y: uc.floorY - 8.0 + sinE * (uc.height + 8.0) + rough * 0.4,
        z: uc.cz + Math.sin(ang) * cosE * rz
      };
    }

    const uSegA = 60;
    const uSegV = 26;
    const uPos = [];
    const uCol = [];
    const uIdx = [];
    const tmpUC = new THREE.Color();
    for (let vi = 0; vi <= uSegV; vi++) {
      const elev = (vi / uSegV) * (Math.PI * 0.5);
      for (let ai = 0; ai <= uSegA; ai++) {
        const ang = (ai / uSegA) * Math.PI * 2;
        const pt = evalUpperDomePoint(ang, elev);
        uPos.push(pt.x, pt.y, pt.z);
        tmpUC.copy(colUpDeep).lerp(colUpWarm, Math.sin(elev) * 0.52 + Math.max(0, -Math.cos(ang)) * 0.30);
        uCol.push(tmpUC.r, tmpUC.g, tmpUC.b);
      }
    }
    const uStride = uSegA + 1;
    for (let vi = 0; vi < uSegV; vi++) {
      for (let ai = 0; ai < uSegA; ai++) {
        const a = vi * uStride + ai;
        const b = a + 1;
        const c = a + uStride;
        const d = c + 1;
        const cx = (uPos[a * 3] + uPos[d * 3]) * 0.5;
        const cy = (uPos[a * 3 + 1] + uPos[d * 3 + 1]) * 0.5;
        const cz = (uPos[a * 3 + 2] + uPos[d * 3 + 2]) * 0.5;
        // Sadece kapı açıklığının tam içini oy (y < 832m ve x < -246m) — üst kubbe tamamen sağlam kalır!
        if (cx < -244.0 && sdUpperMouth(cx, cy, cz) < -1.0) continue;
        uIdx.push(a, b, c, b, d, c);
      }
    }
    const uDomeGeo = new THREE.BufferGeometry();
    uDomeGeo.setAttribute('position', new THREE.Float32BufferAttribute(uPos, 3));
    uDomeGeo.setAttribute('color', new THREE.Float32BufferAttribute(uCol, 3));
    uDomeGeo.setIndex(uIdx);
    uDomeGeo.computeVertexNormals();
    root.add(new THREE.Mesh(uDomeGeo, caveShellMat));
    disposableGeos.push(uDomeGeo);

    // 3) Üst Mağara Kuş Bakışı Yüksek Çözünürlüklü Tabanı:
    // - Arka yarı (+X): Büyük organik göl çukuru | Ön koy (-X): Küçük organik göl çukuru
    // - Sol & Sağ yanlar (-Z ve +Z): Aşağıdaki Doğu kumsalıyla birebir aynı açık sarı altın çöl kumu!
    // - Tam ortada: Aşağıya inen tamamen açık şelale tüneli
    const fgSegX = 56;
    const fgSegZ = 50;
    const fgMinX = mouthOuterX + 4.0;
    const fgMaxX = uc.cx + uc.radius + 10.0;
    const fgMinZ = uc.cz - uc.radiusZ - 6.0;
    const fgMaxZ = uc.cz + uc.radiusZ + 6.0;
    const fgPos = [];
    const fgCol = [];
    const fgIdx = [];
    // Aşağıdaki altın çöl kumsalıyla birebir aynı renk paleti
    const colUpSandDark = new THREE.Color(0xc29e5c);
    const colUpSandMid = new THREE.Color(0xdfc07a);
    const colUpSandDust = new THREE.Color(0xf0d99c);
    const colUpLakeBed = new THREE.Color(0x1b2d36);
    const colUpRimRock = new THREE.Color(0x5a5042);
    const tmpFC = new THREE.Color();
    const tmpUpSand = new THREE.Color();

    function evalUpperFloorHeight(x, z) {
      let y = uc.floorY + Math.sin(x * 0.055 + z * 0.05) * 0.75 + Math.cos(x * 0.11 - z * 0.085) * 0.35;
      // Giriş eşiğinde hafif engebeli doğal geçiş
      if (x < -258.0) {
        const entryFactor = THREE.MathUtils.smoothstep(-x, 258.0, 295.0);
        const sideLift = THREE.MathUtils.smoothstep(Math.abs(z - uc.mouthZ), 16.0, 48.0) * 3.8;
        y += (Math.sin(x * 0.13 + z * 0.15) * 1.1 + sideLift) * entryFactor;
      }
      // Organik büyük göl ve küçük göl çukurları
      const lakeDepth = evalUpperCaveLakeDepth(x, z);
      y -= lakeDepth;

      // Ortadaki şelale tüneli ağzı kenarını yumuşakça aşağı eğ
      const dShaft = Math.hypot(x - uc.shaftTopX, z - uc.shaftTopZ);
      if (dShaft < uc.shaftRadius + 9.0) {
        const funnel = 1.0 - THREE.MathUtils.smoothstep(dShaft, uc.shaftRadius * 0.78, uc.shaftRadius + 9.0);
        y -= funnel * 4.5;
      }
      return y;
    }

    for (let zi = 0; zi <= fgSegZ; zi++) {
      const z = THREE.MathUtils.lerp(fgMinZ, fgMaxZ, zi / fgSegZ);
      for (let xi = 0; xi <= fgSegX; xi++) {
        const x = THREE.MathUtils.lerp(fgMinX, fgMaxX, xi / fgSegX);
        const y = evalUpperFloorHeight(x, z);
        fgPos.push(x, y, z);

        const nS = Math.sin(x * 0.06 + z * 0.05) * 0.5 + 0.5;
        const nD = Math.cos(x * 0.09 - z * 0.08) * 0.5 + 0.5;
        tmpUpSand.copy(colUpSandDark).lerp(colUpSandMid, nS * 0.72).lerp(colUpSandDust, nD * 0.35);

        const wetMask = 1.0 - THREE.MathUtils.smoothstep(y, uc.waterY - 2.2, uc.waterY + 0.45);
        const shaftMask = 1.0 - THREE.MathUtils.smoothstep(Math.hypot(x - uc.shaftTopX, z - uc.shaftTopZ), uc.shaftRadius + 1.0, uc.shaftRadius + 9.0);
        tmpFC.copy(tmpUpSand).lerp(colUpRimRock, shaftMask * 0.72).lerp(colUpLakeBed, wetMask);
        const shade = 0.88 + Math.sin(x * 0.05 + z * 0.045) * 0.12;
        fgCol.push(tmpFC.r * shade, tmpFC.g * shade, tmpFC.b * shade);
      }
    }

    const fgStride = fgSegX + 1;
    for (let zi = 0; zi < fgSegZ; zi++) {
      for (let xi = 0; xi < fgSegX; xi++) {
        const a = zi * fgStride + xi;
        const b = a + 1;
        const c = a + fgStride;
        const d = c + 1;
        const cx = (fgPos[a * 3] + fgPos[d * 3]) * 0.5;
        const cz = (fgPos[a * 3 + 2] + fgPos[d * 3 + 2]) * 0.5;
        const inChamber = Math.hypot((cx - uc.cx) / (uc.radius + 8.0), (cz - uc.cz) / (uc.radiusZ + 8.0)) <= 1.05;
        const inMouth = cx <= -240.0 && Math.abs(cz - uc.mouthZ) <= uc.mouthRx * 1.24;
        if (!inChamber && !inMouth) continue;
        // Ortadaki dikey şelale tüneli deliğini KESKİN ve TAM DAİRESEL oy (tünel üstte tam dik girdiğinden kenar boşluğu sıfır!)
        const shaftElip = Math.hypot(cx - uc.shaftTopX, cz - uc.shaftTopZ) / (uc.shaftRadius * 0.96);
        if (shaftElip < 1.0) continue;
        fgIdx.push(a, c, b, b, c, d);
      }
    }

    const uFloorGeo = new THREE.BufferGeometry();
    uFloorGeo.setAttribute('position', new THREE.Float32BufferAttribute(fgPos, 3));
    uFloorGeo.setAttribute('color', new THREE.Float32BufferAttribute(fgCol, 3));
    uFloorGeo.setIndex(fgIdx);
    uFloorGeo.computeVertexNormals();
    const uFloorMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.05,
      flatShading: true,
      side: THREE.DoubleSide
    });
    root.add(new THREE.Mesh(uFloorGeo, uFloorMat));
    disposableGeos.push(uFloorGeo);
    disposableMats.push(uFloorMat);

    // Giriş ve yan altın kumsallarda asimetrik/rastgele serpiştirilmiş doğal kayalar
    uc.entryRocks.forEach((er) => {
      const rMesh = new THREE.Mesh(coverRockGeo, caveDarkRockMat);
      const ey = evalUpperFloorHeight(er.x, er.z);
      rMesh.scale.set(er.radius, er.height * 0.58, er.radius * 0.88);
      rMesh.position.set(er.x, ey + er.height * 0.24, er.z);
      rMesh.rotation.set(0.16, er.rotY, 0.11);
      root.add(rMesh);
    });

    // 4) Üst Mağara Tavan Sarkıtları — yalnızca gerçek sağlam tavanın iç yüzeyine gömülü (dışarıdan taşmaz, havada kalmaz!)
    const uStalItems = [];
    let stalTries = 0;
    while (uStalItems.length < 76 && stalTries < 360) {
      stalTries++;
      const ang = upperRand() * Math.PI * 2;
      const elev = 0.54 + upperRand() * 0.98;
      const pt = evalUpperDomePoint(ang, elev);
      // Kapı kesiminden ve ön kenardan net uzak tut
      if (pt.x < -238.0) continue;
      if (pt.y < uc.floorY + 42.0) continue;
      const len = 8.5 + upperRand() * 16.5;
      const rad = 1.2 + upperRand() * 2.4;
      // Üst tabanı tavan iç yüzeyinin tam hizasında (+0.5m içine gömülü), asla kubbenin üst dışından taşmaz
      uStalItems.push({ x: pt.x, y: pt.y - len * 0.5 + 0.5, z: pt.z, r: rad, h: len });
    }
    const uStalInst = new THREE.InstancedMesh(stalactiteGeo, stalactiteMat, uStalItems.length);
    uStalItems.forEach((st, idx) => {
      dummy.position.set(st.x, st.y, st.z);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(st.r, st.h, st.r);
      dummy.updateMatrix();
      uStalInst.setMatrixAt(idx, dummy.matrix);
    });
    uStalInst.instanceMatrix.needsUpdate = true;
    root.add(uStalInst);

    // 5) Büyük & Küçük Organik Çukur Göllerin Suyu (kıyılara duvar-duvara oturan organik su yüzeyi + tünele taşan akıntılar)
    const uPoolMat = new THREE.MeshStandardMaterial({
      color: 0x16809e,
      emissive: new THREE.Color(0x062c38),
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.06,
      envMapIntensity: 0.1,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    });
    disposableMats.push(uPoolMat);

    // Organik çukur havuzların tamamını dolduran tek su yüzeyi (yuvarlak değil, çukur kıyısını birebir takip eder)
    const wPos = [];
    const wIdx = [];
    for (let zi = 0; zi <= fgSegZ; zi++) {
      const z = THREE.MathUtils.lerp(fgMinZ, fgMaxZ, zi / fgSegZ);
      for (let xi = 0; xi <= fgSegX; xi++) {
        const x = THREE.MathUtils.lerp(fgMinX, fgMaxX, xi / fgSegX);
        wPos.push(x, uc.waterY, z);
      }
    }
    for (let zi = 0; zi < fgSegZ; zi++) {
      for (let xi = 0; xi < fgSegX; xi++) {
        const a = zi * fgStride + xi;
        const b = a + 1;
        const c = a + fgStride;
        const d = c + 1;
        const cx = (wPos[a * 3] + wPos[d * 3]) * 0.5;
        const cz = (wPos[a * 3 + 2] + wPos[d * 3 + 2]) * 0.5;
        if (Math.hypot((cx - uc.cx) / (uc.radius + 4.0), (cz - uc.cz) / (uc.radiusZ + 4.0)) > 1.03) continue;
        if (Math.hypot((cx - uc.shaftTopX) / (uc.shaftRadius * 1.12), (cz - uc.shaftTopZ) / (uc.shaftRadius * 0.96)) < 1.0) continue;
        // Yalnızca gerçek göl çukuru oyulmuş bölgelerde su yüzeyi çiz
        if (evalUpperCaveLakeDepth(cx, cz) < 0.35) continue;
        wIdx.push(a, c, b, b, c, d);
      }
    }
    const uWaterGeo = new THREE.BufferGeometry();
    uWaterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    uWaterGeo.setIndex(wIdx);
    uWaterGeo.computeVertexNormals();
    root.add(new THREE.Mesh(uWaterGeo, uPoolMat));
    disposableGeos.push(uWaterGeo);

    // İki gölden de ortadaki açık şelale tüneli ağzına taşan su akıntıları
    [-1, 1].forEach((dirSign) => {
      const streamGeo = new THREE.PlaneGeometry(9.0, 14.0);
      streamGeo.rotateX(-Math.PI / 2);
      const streamMesh = new THREE.Mesh(streamGeo, waterfallMat);
      streamMesh.position.set(uc.shaftTopX + dirSign * (uc.shaftRadius + 3.0), uc.waterY + 0.16, uc.shaftTopZ);
      streamMesh.rotation.y = dirSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      root.add(streamMesh);
      disposableGeos.push(streamGeo);
    });

    // 5) Üst Mağaradan Ana Mağara tavanına inen S-kavisli uçulabilir şelale tüneli
    // Üstte zemine %100 dik yatay daireyle oturur (silindir izi ve yan boşluk sıfır!);
    // Altta Ana Mağara tavanına neredeyse dik geniş ağızla (~3m yumuşak dudakla) bağlanır (sıfır mavi boşluk, kolay giriş!)
    const sRight = new THREE.Vector3(0, 0, -1); // Tünel XY düzleminde kıvrılır, sağ eksen daima -Z

    function evalShaftCrossBasis(t) {
      const tan = evalUpperShaftTangent(t); // Aşağıdan yukarıya birim teğet (tan.x <= 0, tan.y > 0)
      // floorDir: tünelin eğimli alt taş tabanına (daima fy <= 0 aşağı) bakan dik birim vektör
      const fx = -tan.y;
      const fy = tan.x;
      const fl = Math.max(0.0001, Math.hypot(fx, fy));
      return {
        tan,
        floorX: fx / fl,
        floorY: fy / fl
      };
    }

    const shaftGeo = createDTubeShellGeometry(
      28,
      24,
      (t, s, seed, outC) => {
        const ang = s * Math.PI * 2;
        // t=0 ucunda çok hafif (~3m) dışarı taşan yumuşak dudak, t=1 ucunda zemine tam gömülü temiz ağız
        const curveT = THREE.MathUtils.lerp(-0.025, 1.0, t);
        const clampedT = THREE.MathUtils.clamp(curveT, 0.0, 1.0);
        const c = evalUpperShaftCenter(clampedT);
        const basis = evalShaftCrossBasis(clampedT);
        let cx = c.x;
        let cy = c.y;
        let cz = c.z;
        if (curveT < 0.0) {
          cx += basis.tan.x * (curveT * 140.0);
          cy += basis.tan.y * (curveT * 140.0);
        }
        // Üst ağızda (t->1) zeminin hemen altında hafifçe (+2.4m) açılarak zemin deliğini sızdırmaz kapatır (göllere taşmaz!)
        const topLipFlare = Math.pow(Math.max(0.0, (t - 0.9) / 0.1), 2.0) * 2.4;
        const rough = Math.sin(t * 22.0 + ang * 5.0 + seed) * 0.85 * (1.0 - Math.pow(t, 6.0) * 0.7);
        const r = uc.shaftRadius + topLipFlare + rough;
        const cR = Math.cos(ang) * r;
        const cF = Math.sin(ang) * r;
        const vx = cx + sRight.x * cR + basis.floorX * cF;
        let vy = cy + sRight.y * cR + basis.floorY * cF;
        const vz = cz + sRight.z * cR;
        if (t > 0.92) {
          // Üst zemin deliği kenarı, zemin yüksekliğinin üstüne asla taşmaz
          const maxFloorY = evalUpperFloorHeight(vx, vz) - 0.1;
          if (vy > maxFloorY) vy = maxFloorY;
        }
        outC.copy(colUpDeep).lerp(colUpWarm, t * 0.58);
        return { x: vx, y: vy, z: vz };
      },
      false,
      7.9
    );
    root.add(new THREE.Mesh(shaftGeo, caveShellMat));
    disposableGeos.push(shaftGeo);

    // Ana Mağara tavanına sızdırmaz geniş kaya yakası (t=0 çıkış halkasını kubbe kabuğuna tam kapatır — sıfır mavi boşluk!)
    const botCenter = evalUpperShaftCenter(0.0);
    const botBasis = evalShaftCrossBasis(0.0);
    const shaftDomeFlange = createPortalFlangeGeometry(
      24,
      58.0,
      (s, expand, f, seed) => {
        const ang = s * Math.PI * 2;
        const baseR = uc.shaftRadius * 0.98;
        const rough = Math.sin(ang * 5.0 + seed) * 0.85 * (1.0 - f * 0.6);
        const r0 = baseR + rough;
        const x0 = botCenter.x + sRight.x * Math.cos(ang) * r0 + botBasis.floorX * Math.sin(ang) * r0;
        const y0 = botCenter.y + sRight.y * Math.cos(ang) * r0 + botBasis.floorY * Math.sin(ang) * r0;
        const z0 = botCenter.z + sRight.z * Math.cos(ang) * r0;

        const dirOutX = x0 - botCenter.x;
        const dirOutZ = z0 - botCenter.z;
        const dirOutLen = Math.max(0.001, Math.hypot(dirOutX, dirOutZ));
        const x = x0 + (dirOutX / dirOutLen) * expand;
        const z = z0 + (dirOutZ / dirOutLen) * expand;
        const domeRadSq = (x * x + z * z) / (MAIN_CAVE.hallRadius * MAIN_CAVE.hallRadius);
        const domeY = MAIN_CAVE.hallFloorY + MAIN_CAVE.hallHeight * Math.sqrt(Math.max(0.04, 1.0 - domeRadSq));
        const y = THREE.MathUtils.lerp(y0, domeY + 4.5, Math.pow(f, 0.55));
        return { x, y, z };
      },
      0x2a333e,
      7.9
    );
    root.add(new THREE.Mesh(shaftDomeFlange, caveShellMat));
    disposableGeos.push(shaftDomeFlange);

    // 6) Tek Parça, S-Kavisli Tünelin Tam İç Taş Tabanına Yapışık Doğal Şelale (ASLA havadan akmaz, kırılma yok!)
    const wfPoints = [];
    const wfWidths = [];
    const wfCradles = [];

    const chuteSegs = 28;
    const chuteOffset = uc.shaftRadius - 1.05;
    // t=1.0 (Üst Mağara zemin deliği) -> t=0.0 (Ana Mağara tavan çıkış dudağı)
    for (let i = 0; i <= chuteSegs; i++) {
      const t = 1.0 - i / chuteSegs;
      const c = evalUpperShaftCenter(t);
      const basis = evalShaftCrossBasis(t);
      // Tünelin tam alt kaya tabanına (floorDir yönünde) yapışır
      const px = c.x + basis.floorX * chuteOffset;
      const py = c.y + basis.floorY * chuteOffset;
      const pz = c.z;
      wfPoints.push(new THREE.Vector3(px, py, pz));
      wfWidths.push(THREE.MathUtils.lerp(8.2, 6.8, i / chuteSegs));
      wfCradles.push(1.0);
    }

    // Tünelin alt çıkış dudağından (pLip) aynı çıkış teğetiyle yumuşak kavisle Ana Mağara büyük gölüne (x=72, z=4) düşüş
    const pLip = wfPoints[wfPoints.length - 1].clone();
    const exitDownDir = new THREE.Vector3(-botBasis.tan.x, -botBasis.tan.y, 0).normalize();
    const pCtrl1 = pLip.clone().addScaledVector(exitDownDir, 34.0);
    const lakeHitX = 72.0;
    const lakeHitZ = uc.shaftBotZ;
    const pCtrl2 = new THREE.Vector3(lakeHitX, pLip.y - 68.0, lakeHitZ);
    const pLake = new THREE.Vector3(lakeHitX, MAIN_CAVE.lakeY - 1.5, lakeHitZ);

    const dropSegs = 26;
    for (let i = 1; i <= dropSegs; i++) {
      const u = i / dropSegs;
      const inv = 1.0 - u;
      const pt = new THREE.Vector3(
        inv * inv * inv * pLip.x + 3 * inv * inv * u * pCtrl1.x + 3 * inv * u * u * pCtrl2.x + u * u * u * pLake.x,
        inv * inv * inv * pLip.y + 3 * inv * inv * u * pCtrl1.y + 3 * inv * u * u * pCtrl2.y + u * u * u * pLake.y,
        inv * inv * inv * pLip.z + 3 * inv * inv * u * pCtrl1.z + 3 * inv * u * u * pCtrl2.z + u * u * u * pLake.z
      );
      wfPoints.push(pt);
      // Serbest düşüşte su doğal olarak hafifçe genişler ve köpüklenir
      wfWidths.push(THREE.MathUtils.lerp(6.8, 11.2, Math.pow(u, 0.85)));
      wfCradles.push(Math.max(0.0, 1.0 - u * 4.0));
    }

    function buildContinuousWaterfallRibbon(normalOffset, widthScale, archDepth) {
      const cols = 6;
      const wPos = [];
      const wUv = [];
      const wIdx = [];
      let arcLen = 0.0;
      const tmpTan = new THREE.Vector3();
      const tmpNorm = new THREE.Vector3();

      for (let i = 0; i < wfPoints.length; i++) {
        if (i > 0) arcLen += wfPoints[i].distanceTo(wfPoints[i - 1]);
        const prev = wfPoints[Math.max(0, i - 1)];
        const next = wfPoints[Math.min(wfPoints.length - 1, i + 1)];
        tmpTan.subVectors(next, prev).normalize();
        // Dışa/yukarı bakan yüzey normali
        tmpNorm.crossVectors(sRight, tmpTan).normalize();
        if (tmpNorm.y < 0 && i <= chuteSegs) tmpNorm.negate();

        const halfW = wfWidths[i] * 0.5 * widthScale;
        const cradle = wfCradles[i];
        const vCoord = arcLen * 0.035;

        for (let ci = 0; ci <= cols; ci++) {
          const uFrac = ci / cols;
          const signed = uFrac * 2.0 - 1.0; // -1 .. +1
          // Tüneldeyken taş tabana yapışık içbükey oluk, havada süzülürken hafif dışbükey yumuşak su perdesi
          const edgeCurl = cradle > 0.01 ? signed * signed * 1.15 * cradle : (1.0 - signed * signed) * archDepth;
          const nOff = normalOffset + edgeCurl;
          const px = wfPoints[i].x + sRight.x * (signed * halfW) + tmpNorm.x * nOff;
          const py = wfPoints[i].y + sRight.y * (signed * halfW) + tmpNorm.y * nOff;
          const pz = wfPoints[i].z + sRight.z * (signed * halfW) + tmpNorm.z * nOff;
          wPos.push(px, py, pz);
          wUv.push(uFrac, vCoord);
        }
      }

      const stride = cols + 1;
      for (let i = 0; i < wfPoints.length - 1; i++) {
        for (let ci = 0; ci < cols; ci++) {
          const a = i * stride + ci;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          wIdx.push(a, c, b, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
      geo.setIndex(wIdx);
      geo.computeVertexNormals();
      return geo;
    }

    // Ana tek parça kıvrımlı su şelalesi + derinlik/hacim veren ikinci yumuşak su perdesi
    const wfMainGeo = buildContinuousWaterfallRibbon(0.0, 1.0, 1.15);
    const wfInnerGeo = buildContinuousWaterfallRibbon(-1.35, 0.78, -0.85);
    root.add(new THREE.Mesh(wfMainGeo, waterfallMat));
    root.add(new THREE.Mesh(wfInnerGeo, waterfallMat));
    disposableGeos.push(wfMainGeo, wfInnerGeo);

    // Suyun Ana Mağara gölüne düştüğü noktada beyaz köpük dalgası
    const splashGeo = new THREE.RingGeometry(2.5, 11.5, 24);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const splashMesh = new THREE.Mesh(splashGeo, splashMat);
    splashMesh.position.set(lakeHitX, MAIN_CAVE.lakeY + 0.25, lakeHitZ);
    root.add(splashMesh);
    disposableGeos.push(splashGeo);
    disposableMats.push(splashMat);
  }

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
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.55,
    roughness: 0.62,
    metalness: 0.08
  });
  root.add(new THREE.Mesh(lavaGeo, lavaMat));
  disposableGeos.push(lavaGeo);
  disposableMats.push(lavaMat);

  // Keskin, çok yüzeyli sivri volkanik bazalt kule/iğne geometrisi (y=0 taban -> y=1 sivri uç)
  function createJaggedSpireGeometry() {
    const sides = 5;
    const rings = [
      { y: 0.0, r: 1.0, twist: 0.0, jag: 0.16 },
      { y: 0.24, r: 0.78, twist: 0.18, jag: 0.22 },
      { y: 0.54, r: 0.48, twist: -0.14, jag: 0.24 },
      { y: 0.80, r: 0.20, twist: 0.22, jag: 0.18 }
    ];
    const positions = [];
    const colors = [];
    const indices = [];
    const colBase = new THREE.Color(0x2d1e1c);
    const colMid = new THREE.Color(0x23272e);
    const colTip = new THREE.Color(0x313640);
    const tmpC = new THREE.Color();

    rings.forEach((rg, ri) => {
      for (let si = 0; si < sides; si++) {
        const ang = (si / sides) * Math.PI * 2 + rg.twist;
        const asym = 1.0 + Math.sin(si * 2.7 + ri * 1.9) * rg.jag;
        const rad = rg.r * asym;
        positions.push(Math.cos(ang) * rad, rg.y, Math.sin(ang) * rad);
        tmpC.copy(colBase).lerp(colMid, THREE.MathUtils.smoothstep(rg.y, 0.0, 0.48)).lerp(colTip, THREE.MathUtils.smoothstep(rg.y, 0.5, 1.0));
        colors.push(tmpC.r, tmpC.g, tmpC.b);
      }
    });
    // Sivri tepe noktası (hafif eksen dışı keskin uç)
    const tipIndex = rings.length * sides;
    positions.push(0.06, 1.0, -0.04);
    colors.push(colTip.r, colTip.g, colTip.b);

    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let si = 0; si < sides; si++) {
        const nextSi = (si + 1) % sides;
        const a = ri * sides + si;
        const b = ri * sides + nextSi;
        const c = (ri + 1) * sides + si;
        const d = (ri + 1) * sides + nextSi;
        indices.push(a, c, b, b, c, d);
      }
    }
    const topRingStart = (rings.length - 1) * sides;
    for (let si = 0; si < sides; si++) {
      const nextSi = (si + 1) % sides;
      indices.push(topRingStart + si, tipIndex, topRingStart + nextSi);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const nonIndexed = geo.toNonIndexed();
    nonIndexed.computeVertexNormals();
    geo.dispose();
    return nonIndexed;
  }

  const jaggedSpireGeo = createJaggedSpireGeometry();
  const jaggedSpireMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.14,
    flatShading: true
  });
  disposableGeos.push(jaggedSpireGeo);
  disposableMats.push(jaggedSpireMat);

  // A) Konabilir ünik lav adaları (InstancedMesh ile yüksek performans + kırıklı etek kayaları)
  const platGeo = new THREE.CylinderGeometry(1.0, 1.24, 1.0, 7);
  const platMat = new THREE.MeshStandardMaterial({
    color: 0x2b292e,
    roughness: 0.88,
    metalness: 0.12,
    flatShading: true
  });
  disposableGeos.push(platGeo);
  disposableMats.push(platMat);

  const platInst = new THREE.InstancedMesh(platGeo, platMat, rockPlatforms.length);
  const islandSkirtTransforms = [];
  const islandRand = mulberry32(61423);
  rockPlatforms.forEach((p, idx) => {
    const h = p.topY + 6.0;
    dummy.position.set(p.x, p.topY - h * 0.5, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.radius, h, p.radius);
    dummy.updateMatrix();
    platInst.setMatrixAt(idx, dummy.matrix);

    // Her adanın çevresinde ünik, düzensiz kırıklı kaya etekleri (konma yüzeyini engellemeden silueti kırar)
    const cragCount = p.tier === 'large' ? 5 : p.tier === 'medium' ? 4 : 3;
    for (let c = 0; c < cragCount; c++) {
      const ca = p.rotY + (c / cragCount) * Math.PI * 2 + (islandRand() - 0.5) * 0.55;
      const cr = p.radius * (0.95 + islandRand() * 0.22);
      const ch = p.topY * (0.55 + islandRand() * 0.42);
      const cw = 3.2 + islandRand() * (p.radius * 0.22);
      islandSkirtTransforms.push({
        x: p.x + Math.cos(ca) * cr,
        y: evalLavaBasinHeight(p.x + Math.cos(ca) * cr, p.z + Math.sin(ca) * cr) - 2.0,
        z: p.z + Math.sin(ca) * cr,
        sx: cw,
        sy: ch,
        sz: cw * (0.75 + islandRand() * 0.5),
        rx: (islandRand() - 0.5) * 0.28,
        ry: islandRand() * Math.PI * 2,
        rz: (islandRand() - 0.5) * 0.28
      });
    }
  });
  platInst.instanceMatrix.needsUpdate = true;
  root.add(platInst);

  // B) Konsept lav adaları: Konmak için değil, yalnızca sivri volkanik kaya iğnelerinden oluşan adalar
  const lavaSpireFlat = [];
  lavaSpireIslands.forEach((cluster) => {
    cluster.spires.forEach((sp) => {
      lavaSpireFlat.push(sp);
    });
  });

  // C) Yalnızca Sisin Altındaki Dağ Yüzeyi (y < 285m):
  // Dev diken grupları (etrafı orta+küçük dikenlerle sarılı) + tekil orta dikenler + boşlukları dolduran yoğun küçük dikenler
  const slopeSpireRand = mulberry32(314159);
  const slopeSpires = [];

  function isCaveMouthBlocked(sx, surfY, sz, extraPad) {
    for (let c = 0; c < smallAlcoves.length; c++) {
      const alc = smallAlcoves[c];
      const dx = sx - alc.mouthX;
      const dz = sz - alc.mouthZ;
      const dy = surfY - (alc.floorY + alc.wallH * 0.5);
      const rLim = alc.halfW + extraPad;
      if (dx * dx + dz * dz < rLim * rLim && Math.abs(dy) < alc.wallH + extraPad) {
        return true;
      }
    }
    return false;
  }

  function tryPushSlopeSpire(sx, sz, baseH, baseW, leanMin, leanMax, cavePad) {
    const surfY = evalMountainTerrainHeight(sx, sz);
    if (surfY < 8.0 || surfY > MOUNTAIN_CONFIG.mistMinY - 10.0) return false;
    if (isCaveMouthBlocked(sx, surfY, sz, cavePad)) return false;

    const ang = Math.atan2(sz, sx);
    const outX = Math.cos(ang);
    const outZ = Math.sin(ang);
    // Sisin üstüne taşmayı önleyen tavan kısıcı
    const mistCap = THREE.MathUtils.clamp((MOUNTAIN_CONFIG.mistMinY + 12.0 - surfY) / 95.0, 0.24, 1.0);
    const h = baseH * mistCap;
    const w = baseW * (0.65 + mistCap * 0.35);
    const leanOut = leanMin + slopeSpireRand() * (leanMax - leanMin);
    const leanSide = (slopeSpireRand() - 0.5) * 0.18;

    slopeSpires.push({
      x: sx,
      y: surfY - Math.min(9.0, h * 0.18),
      z: sz,
      sx: w,
      sy: h,
      sz: w * (0.68 + slopeSpireRand() * 0.56),
      rx: outZ * leanOut + outX * leanSide,
      ry: slopeSpireRand() * Math.PI * 2,
      rz: -outX * leanOut + outZ * leanSide
    });
    return true;
  }

  // 1. Katman: Dev diken grupları (46 grup — dev diken asla yalnız kalmaz; etrafı orta ve küçük dikenlerle sarılır)
  let giantGroups = 0;
  for (let i = 0; i < 120 && giantGroups < 46; i++) {
    const ang = slopeSpireRand() * Math.PI * 2;
    const targetY = 18.0 + Math.pow(slopeSpireRand(), 1.08) * 198.0;
    const r = approxMountainRadiusAtY(targetY) + (slopeSpireRand() - 0.5) * 20.0;
    const cx = Math.cos(ang) * r;
    const cz = Math.sin(ang) * r;

    // Merkez DEV diken
    const giantH = 78.0 + slopeSpireRand() * 56.0;
    const giantW = 12.0 + slopeSpireRand() * 8.0;
    if (!tryPushSlopeSpire(cx, cz, giantH, giantW, 0.05, 0.17, 13.0)) continue;
    giantGroups++;

    // Dev dikeni saran 3-5 ORTA diken
    const medCount = 3 + Math.floor(slopeSpireRand() * 3);
    for (let m = 0; m < medCount; m++) {
      const ma = (m / medCount) * Math.PI * 2 + (slopeSpireRand() - 0.5) * 0.55;
      const md = giantW * (0.85 + slopeSpireRand() * 0.95);
      tryPushSlopeSpire(
        cx + Math.cos(ma) * md,
        cz + Math.sin(ma) * md,
        34.0 + slopeSpireRand() * 34.0,
        6.2 + slopeSpireRand() * 4.8,
        0.08,
        0.24,
        10.5
      );
    }

    // Grubun eteklerini saran 5-7 KÜÇÜK keskin diken
    const smCount = 5 + Math.floor(slopeSpireRand() * 3);
    for (let s = 0; s < smCount; s++) {
      const sa = slopeSpireRand() * Math.PI * 2;
      const sd = giantW * (1.25 + slopeSpireRand() * 1.45);
      tryPushSlopeSpire(
        cx + Math.cos(sa) * sd,
        cz + Math.sin(sa) * sd,
        14.0 + slopeSpireRand() * 18.0,
        3.2 + slopeSpireRand() * 3.0,
        0.1,
        0.3,
        9.0
      );
    }
  }

  // 2. Katman: Yalnız (veya ikili) duran ORTA dikenler (~130 adet)
  let soloMediums = 0;
  for (let i = 0; i < 240 && soloMediums < 130; i++) {
    const ang = slopeSpireRand() * Math.PI * 2;
    const targetY = 14.0 + Math.pow(slopeSpireRand(), 0.94) * 244.0;
    const r = approxMountainRadiusAtY(targetY) + (slopeSpireRand() - 0.5) * 24.0;
    const sx = Math.cos(ang) * r;
    const sz = Math.sin(ang) * r;
    if (tryPushSlopeSpire(sx, sz, 28.0 + slopeSpireRand() * 32.0, 5.5 + slopeSpireRand() * 4.8, 0.06, 0.24, 10.5)) {
      soloMediums++;
    }
  }

  // 3. Katman: Yüzeydeki çoğu boşluğu keskin volkanik dişlerle dolduran yoğun KÜÇÜK dikenler (~520 adet)
  let fillerSmalls = 0;
  for (let i = 0; i < 820 && fillerSmalls < 520; i++) {
    const ang = slopeSpireRand() * Math.PI * 2;
    const targetY = 12.0 + Math.pow(slopeSpireRand(), 0.92) * 256.0;
    const r = approxMountainRadiusAtY(targetY) + (slopeSpireRand() - 0.5) * 26.0;
    const sx = Math.cos(ang) * r;
    const sz = Math.sin(ang) * r;
    if (tryPushSlopeSpire(sx, sz, 11.0 + slopeSpireRand() * 18.0, 2.8 + slopeSpireRand() * 3.4, 0.08, 0.3, 8.5)) {
      fillerSmalls++;
    }
  }

  // Tüm sivri volkanik çıkıntıları (ada etekleri + konsept lav kuleleri + sis altı dağ çıkıntıları) tek InstancedMesh'te çiz
  const totalSpireCount = islandSkirtTransforms.length + lavaSpireFlat.length + slopeSpires.length;
  const allSpiresInst = new THREE.InstancedMesh(jaggedSpireGeo, jaggedSpireMat, totalSpireCount);
  let spireIdx = 0;

  islandSkirtTransforms.forEach((t) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx, t.ry, t.rz);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    allSpiresInst.setMatrixAt(spireIdx++, dummy.matrix);
  });

  lavaSpireFlat.forEach((sp) => {
    dummy.position.set(sp.x, sp.baseY, sp.z);
    dummy.rotation.set(sp.rotX, sp.rotY, sp.rotZ);
    dummy.scale.set(sp.rad, sp.height, sp.rad * 0.86);
    dummy.updateMatrix();
    allSpiresInst.setMatrixAt(spireIdx++, dummy.matrix);
  });

  slopeSpires.forEach((sp) => {
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(sp.rx, sp.ry, sp.rz);
    dummy.scale.set(sp.sx, sp.sy, sp.sz);
    dummy.updateMatrix();
    allSpiresInst.setMatrixAt(spireIdx++, dummy.matrix);
  });

  allSpiresInst.instanceMatrix.needsUpdate = true;
  root.add(allSpiresInst);

  // D) Lavdan çıkıp sisin üstüne (y≈430–480m) uzanan 3 DEV eğik katmanlı volkanik kaya kulesi (referans görsel stili)
  function createGiantLavaTowerGeometry(tower) {
    const segV = 22;
    const sides = 9;
    const positions = [];
    const colors = [];
    const indices = [];

    const colBase = new THREE.Color(0x3a201b); // Lav yansıması alan koyu taban
    const colMid = new THREE.Color(0x282b33);  // Sisin altı sert volkanik bazalt
    const colTip = new THREE.Color(0x4b515d);  // Sisin üstüne çıkan aşınmış sivri kaya ucu
    const tmpC = new THREE.Color();

    // Ana gövde + referanstaki gibi üst üste binmiş eğik kaya kaburga/diş katmanları
    for (let vi = 0; vi <= segV; vi++) {
      const t = vi / segV;
      const y = tower.baseY + t * tower.height;
      const slice = evalGiantTowerSlice(tower, y);
      // Katmanlı keskin kırık basamakları
      const ledgeStep = 1.0 + Math.sin(t * 26.0 + tower.seed) * 0.12 + Math.cos(t * 47.0 - tower.seed) * 0.06;

      for (let si = 0; si < sides; si++) {
        const ang = (si / sides) * Math.PI * 2 + t * 0.35;
        // Eğim ekseni boyunca keskin bıçak/mahmuz profili
        const alignDot = Math.cos(ang - Math.atan2(tower.leanDirZ, tower.leanDirX));
        const bladeStretch = 1.0 + Math.abs(alignDot) * 0.38;
        const jag = 1.0 + Math.sin(si * 2.9 + vi * 0.85 + tower.seed) * 0.22;
        const rad = Math.max(0.8, slice.radius * bladeStretch * ledgeStep * jag);

        const vx = slice.cx + Math.cos(ang) * rad;
        const vz = slice.cz + Math.sin(ang) * rad;
        const vy = y + Math.sin(si * 3.4 + tower.seed) * (1.0 - t) * 4.5;
        positions.push(vx, vy, vz);

        tmpC
          .copy(colBase)
          .lerp(colMid, THREE.MathUtils.smoothstep(t, 0.0, 0.42))
          .lerp(colTip, THREE.MathUtils.smoothstep(t, 0.62, 0.96));
        const shade = 0.82 + Math.sin(si * 2.3 + vi * 1.4) * 0.18;
        colors.push(tmpC.r * shade, tmpC.g * shade, tmpC.b * shade);
      }
    }

    // En üstte jilet gibi keskin kaya ucu
    const tipSlice = evalGiantTowerSlice(tower, tower.baseY + tower.height);
    const tipIdx = (segV + 1) * sides;
    positions.push(
      tipSlice.cx + tower.leanDirX * 8.0,
      tower.baseY + tower.height + 16.0,
      tipSlice.cz + tower.leanDirZ * 8.0
    );
    colors.push(colTip.r * 1.06, colTip.g * 1.06, colTip.b * 1.06);

    for (let vi = 0; vi < segV; vi++) {
      for (let si = 0; si < sides; si++) {
        const nextSi = (si + 1) % sides;
        const a = vi * sides + si;
        const b = vi * sides + nextSi;
        const c = (vi + 1) * sides + si;
        const d = (vi + 1) * sides + nextSi;
        indices.push(a, c, b, b, c, d);
      }
    }
    const topRing = segV * sides;
    for (let si = 0; si < sides; si++) {
      const nextSi = (si + 1) % sides;
      indices.push(topRing + si, tipIdx, topRing + nextSi);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const nonIndexed = geo.toNonIndexed();
    nonIndexed.computeVertexNormals();
    geo.dispose();
    return nonIndexed;
  }

  const giantTowerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.12,
    flatShading: true
  });
  patchTriplanarRockDetail(giantTowerMat, { scale: 0.045, normalStrength: 0.46, roughVariance: 0.18 });
  disposableMats.push(giantTowerMat);

  // Her dev kulenin ana gövdesi + yanlarına kaynaşmış katmanlı keskin kaya dişleri (referans görseldeki katmanlı siluet)
  const giantFlankSpireList = [];
  const giantFlankRand = mulberry32(90917);
  giantLavaTowers.forEach((tw) => {
    const tGeo = createGiantLavaTowerGeometry(tw);
    disposableGeos.push(tGeo);
    root.add(new THREE.Mesh(tGeo, giantTowerMat));

    // Kulenin eğim yönüne paralel 9 katmanlı yan kaya mahmuzu/dişi (%75 büyütülmüş ölçeğe uyumlu)
    const tiltAngle = Math.atan2(tw.leanHoriz, tw.height);
    const leanAxisX = tw.leanDirX;
    const leanAxisZ = tw.leanDirZ;
    for (let k = 0; k < 9; k++) {
      const t = 0.04 + (k / 9) * 0.64;
      const y = tw.baseY + t * tw.height;
      const sl = evalGiantTowerSlice(tw, y);
      const sideAng = (k / 9) * Math.PI * 2 + giantFlankRand() * 0.7;
      const offR = sl.radius * (0.52 + giantFlankRand() * 0.34);
      const spurH = (1.0 - t * 0.62) * (155.0 + giantFlankRand() * 185.0);
      const spurW = sl.radius * (0.34 + giantFlankRand() * 0.24);
      const localTilt = tiltAngle * (0.9 + giantFlankRand() * 0.28);
      giantFlankSpireList.push({
        x: sl.cx + Math.cos(sideAng) * offR,
        y: y - 22.0,
        z: sl.cz + Math.sin(sideAng) * offR,
        sx: spurW,
        sy: spurH,
        sz: spurW * 0.78,
        rx: leanAxisZ * localTilt,
        ry: giantFlankRand() * Math.PI * 2,
        rz: -leanAxisX * localTilt
      });
    }
  });

  const giantFlankInst = new THREE.InstancedMesh(jaggedSpireGeo, jaggedSpireMat, giantFlankSpireList.length);
  giantFlankSpireList.forEach((sp, idx) => {
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(sp.rx, sp.ry, sp.rz);
    dummy.scale.set(sp.sx, sp.sy, sp.sz);
    dummy.updateMatrix();
    giantFlankInst.setMatrixAt(idx, dummy.matrix);
  });
  giantFlankInst.instanceMatrix.needsUpdate = true;
  root.add(giantFlankInst);

  // E) Yukarıdaki kopmuş dağ yarığından (Doğu, açı ≈ -0.14) lav denizine düşmüş DEV DAĞ PARÇASI (yön bulma nirengisi)
  {
    const fcBaseY = evalLavaBasinHeight(FALLEN_CHUNK.x, FALLEN_CHUNK.z);
    const chunkGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const cPos = chunkGeo.attributes.position;
    const cCols = [];
    const colGranite = new THREE.Color(0x88847e); // Üst dağ taşı rengi — koyu lav adalarından hemen ayrışır
    const colFracture = new THREE.Color(0x6d6a66);
    const colScorched = new THREE.Color(0x3a2018); // Lavla temas eden yanık taban
    const tmpFC = new THREE.Color();
    for (let i = 0; i < cPos.count; i++) {
      let vx = cPos.getX(i);
      let vy = cPos.getY(i);
      let vz = cPos.getZ(i);
      // Kırık, düzensiz kopmuş kaya bloğu formu (üst tarafı hafif düz/konulabilir)
      const jag = 1.0 + Math.sin(vx * 5.2 + vy * 3.7) * 0.16 + Math.cos(vz * 4.8 - vx * 3.1) * 0.12;
      vx *= FALLEN_CHUNK.radius * jag;
      vz *= FALLEN_CHUNK.radius * 0.92 * jag;
      vy = vy > 0.42 ? FALLEN_CHUNK.height * 0.44 : vy * FALLEN_CHUNK.height * 0.56 * jag;
      cPos.setXYZ(i, vx, vy, vz);

      const hNorm = THREE.MathUtils.clamp((vy + FALLEN_CHUNK.height * 0.4) / FALLEN_CHUNK.height, 0, 1);
      tmpFC.copy(colScorched).lerp(colFracture, THREE.MathUtils.smoothstep(hNorm, 0.05, 0.42)).lerp(colGranite, THREE.MathUtils.smoothstep(hNorm, 0.45, 0.92));
      cCols.push(tmpFC.r, tmpFC.g, tmpFC.b);
    }
    chunkGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCols, 3));
    chunkGeo.computeVertexNormals();
    const chunkMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true
    });
    const chunkMesh = new THREE.Mesh(chunkGeo, chunkMat);
    chunkMesh.position.set(FALLEN_CHUNK.x, fcBaseY + FALLEN_CHUNK.height * 0.24, FALLEN_CHUNK.z);
    chunkMesh.rotation.set(0.12, FALLEN_CHUNK.angle + 0.5, -0.14);
    root.add(chunkMesh);
    disposableGeos.push(chunkGeo);
    disposableMats.push(chunkMat);

    // Düşme/çarpma noktasında parlayan kızgın magma halkası
    const impactRingGeo = new THREE.RingGeometry(FALLEN_CHUNK.radius * 0.88, FALLEN_CHUNK.radius * 1.42, 28);
    impactRingGeo.rotateX(-Math.PI / 2);
    const impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });
    const impactRing = new THREE.Mesh(impactRingGeo, impactRingMat);
    impactRing.position.set(FALLEN_CHUNK.x, fcBaseY + 1.2, FALLEN_CHUNK.z);
    root.add(impactRing);
    disposableGeos.push(impactRingGeo);
    disposableMats.push(impactRingMat);
  }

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
  patchTriplanarRockDetail(monolithMat, { scale: 0.05, normalStrength: 0.45, roughVariance: 0.16 });
  disposableMats.push(monolithMat);

  summitMonoliths.forEach((spec, idx) => {
    const mGeo = createSummitMonolithGeometry(spec, idx * 3.7 + 1.1);
    disposableGeos.push(mGeo);
    root.add(new THREE.Mesh(mGeo, monolithMat));
  });

  // Aşama 5: Zirve Arenası Antik Ejderha Sunak Kapısı & Büyük Mağara Güney Girişi Nöbetçi Anıt Sütunları
  const mountainMonuments = buildMountainHeroMonuments({
    root,
    arenaFloorY: MOUNTAIN_CONFIG.arenaFloorY,
    arenaFlatRadius: MOUNTAIN_CONFIG.arenaFlatRadius,
    entryRampEndZ: MAIN_CAVE.entryRampEndZ,
    entryOuterFloorY: MAIN_CAVE.entryOuterFloorY,
    disposableGeos,
    disposableMats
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
    dummy.rotation.set(dr.rotX || 0.2, dr.rotY, dr.rotZ || 0.15);
    dummy.scale.set(dr.radius * (dr.sx || 1.0), dr.depth * 0.65, dr.radius * (dr.sz || 1.0));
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

  // --- 8) GÖRÜŞÜ TAM KESEN 5 KATMANLI YOĞUN SİS / BULUT BANDI (296m – 342m) ---
  // Alt katmandaki parlak lavın sisin üstünden görülmesini tamamen engeller
  const mistTex = createMistBeltTexture();
  disposableTexs.push(mistTex);

  const mistLayers = [];
  const mistSpecs = [
    { y: 296.0, opacity: 0.88, color: 0xc5d3e2 },
    { y: 308.0, opacity: 0.96, color: 0xd0ddea },
    { y: 318.0, opacity: 1.0,  color: 0xdbe6f2 },
    { y: 330.0, opacity: 0.94, color: 0xd0ddea },
    { y: 342.0, opacity: 0.84, color: 0xc8d6e6 }
  ];
  const mistGeo = new THREE.PlaneGeometry(4400, 4400);
  mistGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(mistGeo);

  mistSpecs.forEach((ms, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: ms.color,
      transparent: true,
      opacity: ms.opacity,
      side: THREE.DoubleSide,
      depthWrite: idx === 2
    });
    const mesh = new THREE.Mesh(mistGeo, mat);
    mesh.position.set(0, ms.y, 0);
    mesh.rotation.y = idx * 0.95;
    root.add(mesh);
    disposableMats.push(mat);
    mistLayers.push({ mesh, mat, baseOpacity: ms.opacity, speed: (idx % 2 === 0 ? 1 : -1) * (0.006 + idx * 0.003) });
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
    if (y >= 565.0 && y <= 890.0) {
      best = Math.min(best, evalUpperCaveUnionSD(x, y, z));
    }
    if (y >= 60.0 && y <= 290.0) {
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
    if (y >= 565.0 && y <= 885.0) {
      if (evalUpperCaveUnionSD(x, y, z) < 4.5) {
        // Şelale bacası içindeyken veya baca ağzındayken taban döndürme ki aşağı/yukarı serbest dalınabilsin
        if (y < UPPER_CAVE.floorY - 2.0 || Math.hypot(x - UPPER_CAVE.shaftTopX, z - UPPER_CAVE.shaftTopZ) <= UPPER_CAVE.shaftRadius * 1.12) {
          return null;
        }
        // Büyük ve küçük organik göl çukurları su bölgesidir: deniz/göl gibi üstüne basılamaz (null döner)
        if (evalUpperCaveLakeDepth(x, z) > 0.65) {
          return null;
        }
        if (sdUpperChamber(x, y, z) < 4.5 || sdUpperMouth(x, y, z) < 4.5) {
          return UPPER_CAVE.floorY;
        }
        return null;
      }
    }
    if (y >= 62.0 && y <= 285.0) {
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
    if (y >= 565.0 && y <= 890.0 && evalUpperCaveUnionSD(x, y, z) < 5.5) {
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

    // Kopmuş dev dağ parçası üstüne konulabilir yüzey
    {
      const fdx = x - FALLEN_CHUNK.x;
      const fdz = z - FALLEN_CHUNK.z;
      const fcTopY = evalLavaBasinHeight(FALLEN_CHUNK.x, FALLEN_CHUNK.z) + FALLEN_CHUNK.height * 0.66;
      if (fdx * fdx + fdz * fdz <= (FALLEN_CHUNK.radius * 0.82) ** 2 && y + 4.0 >= fcTopY && fcTopY > bestH) {
        bestH = fcTopY;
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

    // 3) Kıyı siper kayaları (görsel dodecahedron elipsoidiyle birebir uyumlu hitbox)
    if (y >= MAIN_CAVE.lakeY - 2.0 && y <= MAIN_CAVE.lakeY + 52.0) {
      for (let i = 0; i < caveCoverRocks.length; i++) {
        const cr = caveCoverRocks[i];
        const cy = cr.baseY + cr.height * 0.34;
        const rx = cr.radius * 0.90 + pad;
        const ry = cr.height * 0.56 + pad;
        const rz = cr.radius * 0.84 + pad;
        const nx = (x - cr.x) / rx;
        const ny = (y - cy) / ry;
        const nz = (z - cr.z) / rz;
        if (nx * nx + ny * ny + nz * nz <= 1.0) {
          return true;
        }
      }
    }

    // 3B) Lavdan çıkıp sisi delen 8 dev eğik kaya kulesi
    if (y <= 820.0) {
      for (let i = 0; i < giantLavaTowers.length; i++) {
        const tw = giantLavaTowers[i];
        if (y < tw.baseY - 4.0 || y > tw.baseY + tw.height + 18.0 + pad) continue;
        const sl = evalGiantTowerSlice(tw, y);
        const effR = sl.radius * 1.08 + pad;
        const dx = x - sl.cx;
        const dz = z - sl.cz;
        if (dx * dx + dz * dz <= effR * effR) return true;
      }
    }

    // 3C) Lav denizine düşmüş dev dağ parçası (yön nirengisi)
    if (y <= 90.0) {
      const fdx = x - FALLEN_CHUNK.x;
      const fdz = z - FALLEN_CHUNK.z;
      const fcBase = evalLavaBasinHeight(FALLEN_CHUNK.x, FALLEN_CHUNK.z);
      const effR = FALLEN_CHUNK.radius * 0.96 + pad;
      if (fdx * fdx + fdz * fdz <= effR * effR && y <= fcBase + FALLEN_CHUNK.height * 0.68 + pad) {
        return true;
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

      // C) Batı Kayalık Kıyı Siper Kayaları (görsel elipsoid ile uyumlu 3D çarpışma)
      if (pos.y >= MAIN_CAVE.lakeY - 2.0 && pos.y <= MAIN_CAVE.lakeY + 52.0) {
        for (let i = 0; i < caveCoverRocks.length; i++) {
          const cr = caveCoverRocks[i];
          const cy = cr.baseY + cr.height * 0.34;
          const rx = cr.radius * 0.90 + radius;
          const ry = cr.height * 0.56 + radius;
          const rz = cr.radius * 0.84 + radius;
          const dx = pos.x - cr.x;
          const dy = pos.y - cy;
          const dz = pos.z - cr.z;
          const nx = dx / rx;
          const ny = dy / ry;
          const nz = dz / rz;
          const ellSq = nx * nx + ny * ny + nz * nz;
          if (ellSq < 1.0) {
            const ellDist = Math.max(0.001, Math.sqrt(ellSq));
            const scaleOut = 1.0 / ellDist;
            pos.x = cr.x + dx * scaleOut;
            pos.y = cy + dy * scaleOut;
            pos.z = cr.z + dz * scaleOut;
            tmpNormal.set(dx / (rx * rx), dy / (ry * ry), dz / (rz * rz)).normalize();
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

      // D2) Üst Mağara organik büyük/küçük göl su bölgesi sıyırma (deniz/göl gibi suya basılmaz) + kumsal kayaları çarpışması
      if (pos.y >= UPPER_CAVE.floorY - 12.0 && pos.y <= UPPER_CAVE.floorY + 32.0 && sdUpperChamber(pos.x, pos.y, pos.z) < 6.0) {
        if (evalUpperCaveLakeDepth(pos.x, pos.z) > 0.65 && pos.y < UPPER_CAVE.waterY + radius + 0.35) {
          pos.y = UPPER_CAVE.waterY + radius + 0.35;
          if (vel.y < 0) vel.y = 0;
        }
        for (let ri = 0; ri < UPPER_CAVE.entryRocks.length; ri++) {
          const er = UPPER_CAVE.entryRocks[ri];
          const cy = UPPER_CAVE.floorY + er.height * 0.24;
          const rx = er.radius * 0.9 + radius;
          const ry = er.height * 0.52 + radius;
          const rz = er.radius * 0.82 + radius;
          const dx = pos.x - er.x;
          const dy = pos.y - cy;
          const dz = pos.z - er.z;
          const ellSq = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2;
          if (ellSq < 1.0) {
            const d = Math.max(0.001, Math.sqrt(ellSq));
            pos.x = er.x + dx / d;
            pos.y = cy + dy / d;
            pos.z = er.z + dz / d;
            tmpNormal.set(dx / (rx * rx), dy / (ry * ry), dz / (rz * rz)).normalize();
            if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
          }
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

    // 1B) Konsept lav kule adaları (sivri volkanik iğneler) küme-bazlı hızlı çarpışma koruması
    if (pos.y < 160.0 && pos.x * pos.x + pos.z * pos.z > 575.0 * 575.0) {
      for (let ci = 0; ci < lavaSpireIslands.length; ci++) {
        const cl = lavaSpireIslands[ci];
        const cdx = pos.x - cl.x;
        const cdz = pos.z - cl.z;
        const cLim = cl.baseRadius + 24.0 + radius;
        if (cdx * cdx + cdz * cdz > cLim * cLim) continue;
        for (let si = 0; si < cl.spires.length; si++) {
          const sp = cl.spires[si];
          if (pos.y < sp.baseY - 2.0 || pos.y > sp.baseY + sp.height) continue;
          const hFrac = THREE.MathUtils.clamp((pos.y - sp.baseY) / sp.height, 0.0, 1.0);
          const coneR = sp.rad * (1.0 - hFrac * 0.88) + radius;
          const dx = pos.x - sp.x;
          const dz = pos.z - sp.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < coneR * coneR) {
            const d = Math.max(0.001, Math.sqrt(dSq));
            tmpNormal.set(dx / d, 0.18, dz / d).normalize();
            pos.x = sp.x + (dx / d) * coneR;
            pos.z = sp.z + (dz / d) * coneR;
            if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
          }
        }
      }
    }

    // 1C) Lavdan çıkıp sisi delen 8 dev eğik kaya kulesi (eğimli eksene tam uyumlu 3D çarpışma — altına/etrafına uçulabilir)
    if (pos.y <= 820.0 && pos.x * pos.x + pos.z * pos.z > 520.0 * 520.0) {
      for (let i = 0; i < giantLavaTowers.length; i++) {
        const tw = giantLavaTowers[i];
        if (pos.y < tw.baseY - 4.0 || pos.y > tw.baseY + tw.height + 18.0 + radius) continue;
        const sl = evalGiantTowerSlice(tw, pos.y);
        const effR = sl.radius * 1.08 + radius;
        const dx = pos.x - sl.cx;
        const dz = pos.z - sl.cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < effR * effR) {
          const d = Math.max(0.001, Math.sqrt(dSq));
          tmpNormal.set(dx / d, 0.12, dz / d).normalize();
          pos.x = sl.cx + (dx / d) * effR;
          pos.z = sl.cz + (dz / d) * effR;
          if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
        }
      }
    }

    // 1D) Lav denizine düşmüş dev dağ parçası çarpışma koruması
    if (pos.y <= 92.0) {
      const fdx = pos.x - FALLEN_CHUNK.x;
      const fdz = pos.z - FALLEN_CHUNK.z;
      const fcBase = evalLavaBasinHeight(FALLEN_CHUNK.x, FALLEN_CHUNK.z);
      const fcTop = fcBase + FALLEN_CHUNK.height * 0.66;
      const effR = FALLEN_CHUNK.radius * 0.96 + radius;
      const dSq = fdx * fdx + fdz * fdz;
      if (dSq < effR * effR && pos.y < fcTop - 0.8) {
        const d = Math.max(0.001, Math.sqrt(dSq));
        tmpNormal.set(fdx / d, 0.08, fdz / d).normalize();
        pos.x = FALLEN_CHUNK.x + (fdx / d) * effR;
        pos.z = FALLEN_CHUNK.z + (fdz / d) * effR;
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

    // 4) Büyük dekoratif uçan kayalar (yalnızca uçan ada kuşağında kontrol edilir — yüksek performans)
    if (pos.y >= 490.0 && pos.y <= 980.0) {
      for (let i = 0; i < decorativeRocks.length; i++) {
        const dr = decorativeRocks[i];
        if (dr.radius < 8.0) continue;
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
    if (y >= 565.0 && y <= 860.0) {
      if (sdUpperChamber(x, y, z) < 2.0 || sdUpperMouth(x, y, z) < 2.0) return 'Üst Şelale Mağarası';
      if (sdUpperShaft(x, y, z) < 2.0) return 'Şelale Dalış Tüneli';
    }
    if (y <= 110.0 && Math.hypot(x - FALLEN_CHUNK.x, z - FALLEN_CHUNK.z) < FALLEN_CHUNK.radius + 35.0) {
      return 'Kopmuş Dağ Parçası';
    }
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
  const mountainAtmoState = {
    zone: 'lower',
    aerialStrength: 0.35,
    inCaveDepth: 0.0,
    spaceBlend: 0.0
  };

  function update(dt, elapsed, cameraPos) {
    const camY = cameraPos ? cameraPos.y : 45.0;
    const camX = cameraPos ? cameraPos.x : 0.0;
    const camZ = cameraPos ? cameraPos.z : 760.0;

    if (cameraPos) {
      skyDome.position.copy(cameraPos);
      starField.position.copy(cameraPos);
    }

    // Bloom kalibrasyonu: Lav canlı kor parıltısını korur ama beyaza patlamaz; yosun doğal biyolüminesans verir
    lavaMat.emissiveIntensity = 1.12 + Math.sin(elapsed * 1.9) * 0.14;
    lavaTex.diffuse.offset.x = (lavaTex.diffuse.offset.x + dt * 0.012) % 1.0;
    lavaTex.diffuse.offset.y = (lavaTex.diffuse.offset.y + dt * 0.008) % 1.0;
    lavaTex.emissive.offset.copy(lavaTex.diffuse.offset);
    mossMat.emissiveIntensity = 0.56 + Math.sin(elapsed * 1.3) * 0.07;

    // Şelale su akış animasyonu + Aşama 5 anıt ateş/kristal nabız animasyonu
    waterfallTex.offset.y = (waterfallTex.offset.y + dt * 1.35) % 1.0;
    skyUniforms.uTime.value = elapsed;
    mountainMonuments.update(elapsed);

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
    skyUniforms.uCloudFade.value = (1.0 - spaceBlend) * (0.45 + midBlend * 0.55);
    starMat.opacity = Math.pow(spaceBlend, 1.35) * 0.92;

    mountainAtmoState.inCaveDepth = inCaveDepth;
    mountainAtmoState.spaceBlend = spaceBlend;
    mountainAtmoState.zone =
      inCaveDepth > 0.25 ? 'cave' : spaceBlend > 0.55 ? 'space' : midBlend > 0.5 ? 'mid' : 'lower';
    mountainAtmoState.aerialStrength =
      (1.0 - inCaveDepth) * (1.0 - spaceBlend * 0.85) * (0.32 + midBlend * 0.22);

    // Mağara içindeyken dış güneş ışığını tamamen kes (yeraltı gölünde güneş yansıması oluşmaz)
    const outdoorSunMul = THREE.MathUtils.clamp(1.0 - inCaveDepth * 1.4, 0.0, 1.0);
    for (let i = 0; i < foreignDirLights.length; i++) {
      foreignDirLights[i].light.intensity = foreignDirLights[i].baseIntensity * outdoorSunMul;
    }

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
    foreignDirLights.forEach(({ light, baseIntensity }) => {
      light.intensity = baseIntensity;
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
    getAtmosphereSnapshot: () => {
      const z = mountainAtmoState.zone;
      if (z === 'cave') {
        return {
          key: 'mountain_cave',
          topColor: 0x16222c,
          horizonColor: 0x223342,
          bottomColor: 0x0c141c,
          sunDir: mountainSunDir,
          sunColor: 0x16222c,
          sunStrength: 0.0,
          aerialColor: 0x16222c,
          aerialStrength: 0.0
        };
      }
      if (z === 'space') {
        return {
          key: 'mountain_space',
          topColor: 0x02040d,
          horizonColor: 0x0a1632,
          bottomColor: 0x060b16,
          sunDir: mountainSunDir,
          sunColor: 0xdbeafe,
          sunStrength: 0.75,
          aerialColor: 0x93c5fd,
          aerialStrength: mountainAtmoState.aerialStrength
        };
      }
      if (z === 'mid') {
        return {
          key: 'mountain_mid',
          topColor: 0x286ec2,
          horizonColor: 0x9ac4e8,
          bottomColor: 0x3b4858,
          sunDir: mountainSunDir,
          sunColor: 0xffdeb0,
          sunStrength: 1.15,
          aerialColor: 0xffd29d,
          aerialStrength: mountainAtmoState.aerialStrength
        };
      }
      return {
        key: 'mountain_lower',
        topColor: 0x404956,
        horizonColor: 0x7a4838,
        bottomColor: 0x4a1d14,
        sunDir: mountainSunDir,
        sunColor: 0xff9b54,
        sunStrength: 1.05,
        aerialColor: 0xff8c42,
        aerialStrength: mountainAtmoState.aerialStrength
      };
    },
    update,
    dispose
  };
}
