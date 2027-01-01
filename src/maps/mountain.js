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

// Gökyüzü Sığınağı: Ortası (sol-merkez) göllü dev Avatar uçan adası + üstünde ince şelale akıtan 2 küçük besleyici ada
const GRAND_LAKE_ISLAND = (() => {
  const ang = 1.08; // Güney-Doğu: bulutların üstüne çıkınca hemen görünen görkemli konum
  const topY = 640.0;
  const dist = 615.0;
  const cx = Math.cos(ang) * dist;
  const cz = Math.sin(ang) * dist;
  const rotY = -0.35;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  function localToWorld(lx, ly, lz) {
    return {
      x: cx + lx * cosR + lz * sinR,
      y: topY + ly,
      z: cz - lx * sinR + lz * cosR
    };
  }

  // Üstünde göle ince/zarif şelale akıtan 2 küçük besleyici uçan ada
  const f1Local = { lx: -46.0, ly: 52.0, lz: -18.0, spoutLx: -33.0, spoutLz: -8.0, radius: 18.5, depth: 30.0 };
  const f2Local = { lx: -6.0,  ly: 74.0, lz: -34.0, spoutLx: -11.0, spoutLz: -17.0, radius: 14.5, depth: 24.0 };
  const feeders = [f1Local, f2Local].map((f, idx) => {
    const pos = localToWorld(f.lx, f.ly, f.lz);
    const spout = localToWorld(f.spoutLx, f.ly - 1.2, f.spoutLz);
    return {
      idx,
      x: pos.x,
      topY: pos.y,
      z: pos.z,
      radius: f.radius,
      depth: f.depth,
      spoutX: spout.x,
      spoutY: spout.y,
      spoutZ: spout.z,
      rotY: rotY + idx * 1.4
    };
  });

  return {
    cx,
    cz,
    topY,
    waterY: topY - 0.55,
    rx: 86.0,
    rz: 62.0,
    depth: 98.0,
    rotY,
    cosR,
    sinR,
    lakeCx: -18.0,
    lakeCz: 2.0,
    lakeRx: 42.0,
    lakeRz: 28.0,
    feeders,
    localToWorld
  };
})();

function worldToGrandIslandLocal(x, z) {
  const dx = x - GRAND_LAKE_ISLAND.cx;
  const dz = z - GRAND_LAKE_ISLAND.cz;
  // Three.js rotation.y = rotY tersi (-rotY)
  return {
    lx: dx * GRAND_LAKE_ISLAND.cosR - dz * GRAND_LAKE_ISLAND.sinR,
    lz: dx * GRAND_LAKE_ISLAND.sinR + dz * GRAND_LAKE_ISLAND.cosR
  };
}

// Grand Lake Island organik dış sınır oranı (<= 1.0 ise ada içinde)
function evalGrandIslandOuterNorm(lx, lz) {
  const ang = Math.atan2(lz, lx);
  const contour = 1.0 + Math.sin(ang * 2.0 + 0.45) * 0.065 + Math.cos(ang * 3.0 - 0.85) * 0.045;
  const nx = lx / (GRAND_LAKE_ISLAND.rx * contour);
  const nz = lz / (GRAND_LAKE_ISLAND.rz * contour);
  return Math.hypot(nx, nz);
}

// Grand Lake Island göl çukuru derinliği (kıyıda ayak bileği, ortada ejderha gövdesi derinliğinde — tamamen yürünebilir!)
function evalGrandIslandLakeDepth(lx, lz) {
  const dlx = lx - GRAND_LAKE_ISLAND.lakeCx;
  const dlz = lz - GRAND_LAKE_ISLAND.lakeCz;
  const ang = Math.atan2(dlz, dlx);
  const shoreWave = 1.0 + Math.sin(ang * 2.0 - 0.5) * 0.075 + Math.cos(ang * 3.0 + 1.1) * 0.055;
  const n = Math.hypot(dlx / (GRAND_LAKE_ISLAND.lakeRx * shoreWave), dlz / (GRAND_LAKE_ISLAND.lakeRz * shoreWave));
  if (n >= 1.0) return 0.0;
  return 2.65 * Math.pow(1.0 - n * n, 0.75);
}

// Grand Lake Island üst yüzey / yürünebilir göl tabanı yüksekliği (görsel mesh ve çarpışma birebir aynı fonksiyonu kullanır)
function evalGrandIslandSurfaceY(lx, lz) {
  const lakeD = evalGrandIslandLakeDepth(lx, lz);
  if (lakeD > 0.001) {
    return GRAND_LAKE_ISLAND.topY - 0.25 - lakeD;
  }
  return GRAND_LAKE_ISLAND.topY;
}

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

  // Lavın soğumuş bazalt kabuğu yüksek/mat, erimiş parlak magma çatlakları çukur/parlak olacak şekilde Normal + Roughness haritası
  const emiPixels = eCtx.getImageData(0, 0, size, size).data;
  const hMap = new Float32Array(size * size);
  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    // Emissive parlaklığı yüksek -> sıcak çukur magma (h düşük, roughness düşük); koyu -> sert bazalt kabuğu (h yüksek, roughness yüksek)
    const heat = (emiPixels[o] * 0.55 + emiPixels[o + 1] * 0.45) / 255.0;
    const crust = 1.0 - heat;
    hMap[i] = crust * 0.85 + Math.sin(i * 0.07) * 0.02;
    const rb = Math.min(255, Math.max(38, Math.round((0.18 + crust * 0.76) * 255)));
    roughData[o] = rb;
    roughData[o + 1] = rb;
    roughData[o + 2] = rb;
    roughData[o + 3] = 255;
  }
  const hIdx = (x, y) => (((y + size) % size) * size + ((x + size) % size));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = hMap[hIdx(x - 1, y)];
      const hR = hMap[hIdx(x + 1, y)];
      const hD = hMap[hIdx(x, y - 1)];
      const hU = hMap[hIdx(x, y + 1)];
      let nx = (hL - hR) * 3.4;
      let ny = (hD - hU) * 3.4;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const o = (y * size + x) * 4;
      normData[o] = Math.round((nx * 0.5 + 0.5) * 255);
      normData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normData[o + 3] = 255;
    }
  }
  const normal = new THREE.DataTexture(normData, size, size, THREE.RGBAFormat);
  normal.colorSpace = THREE.NoColorSpace;
  normal.generateMipmaps = true;
  normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.magFilter = THREE.LinearFilter;
  normal.needsUpdate = true;

  const roughness = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.generateMipmaps = true;
  roughness.minFilter = THREE.LinearMipmapLinearFilter;
  roughness.magFilter = THREE.LinearFilter;
  roughness.needsUpdate = true;

  [diffuse, emissive, normal, roughness].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(20, 20);
  });
  return { diffuse, emissive, normal, roughness };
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

// 5) Uçan Adalar (2. Sınır: Geniş Enine Yayılan Avatar Ada Takımları) & Satürn Halkası (500m – 955m)
function buildFloatingIslandSpecs(giantLavaTowers = []) {
  const rand = mulberry32(42071);

  function hitsGiantTower(x, y, z, pad) {
    for (let i = 0; i < giantLavaTowers.length; i++) {
      const tw = giantLavaTowers[i];
      const topY = tw.baseY + tw.height;
      if (y > topY + 65.0) continue;
      const sampleY = THREE.MathUtils.clamp(y, tw.baseY, topY);
      const sl = evalGiantTowerSlice(tw, sampleY);
      const dx = x - sl.cx;
      const dz = z - sl.cz;
      const lim = sl.radius * 1.55 + pad;
      if (dx * dx + dz * dz < lim * lim) return true;
    }
    return false;
  }

  // A) Konulabilir Uçan Adalar: Geniş enine yayılan Avatar ada takımları (~52 yeşil + 6 üst Satürn = 58 ada)
  const landable = [];

  function canPlaceLandable(x, y, z, radius, padHoriz = 38.0, padVert = 54.0) {
    const r = Math.hypot(x, z);
    const mR = approxMountainRadiusAtY(y);
    if (r < mR + radius + 58.0 || r > 1165.0) return false;
    // Üst Mağara Batı (-X) giriş koridorunu açık bırak
    if (x < -235.0 && y > 750.0 && y < 875.0 && Math.abs(z - UPPER_CAVE.mouthZ) < 110.0) return false;
    // Göllü Büyük Sığınak Adası + üstündeki 2 şelale besleyici ada çevresini boş bırak
    if (Math.hypot(x - GRAND_LAKE_ISLAND.cx, z - GRAND_LAKE_ISLAND.cz) < radius + 112.0 && Math.abs(y - GRAND_LAKE_ISLAND.topY) < 135.0) {
      return false;
    }
    if (hitsGiantTower(x, y, z, radius + 28.0)) return false;
    for (let j = 0; j < landable.length; j++) {
      const o = landable[j];
      const horiz = Math.hypot(x - o.x, z - o.z);
      const vert = Math.abs(y - o.y);
      if (horiz < radius + o.radius + padHoriz && vert < padVert) {
        return false;
      }
    }
    return true;
  }

  // 1) 12 Doğal Avatar Ada Takımı (İç, Orta ve Dış geniş gökyüzü kuşağı — bulutun üstünde 2. sınır hissi!)
  const clusterSpecs = [
    // İç kuşak ada takımları (dağ çevresi)
    { ang: 0.25,  distOff: 185, baseY: 575, count: 4 },
    { ang: 1.55,  distOff: 210, baseY: 635, count: 4 },
    { ang: 2.75,  distOff: 195, baseY: 560, count: 3 },
    { ang: -1.85, distOff: 225, baseY: 660, count: 4 },
    // Orta kuşak ada takımları (enine geniş yayılım)
    { ang: -0.55, distOff: 430, baseY: 615, count: 4 },
    { ang: 0.92,  distOff: 465, baseY: 675, count: 4 },
    { ang: 2.15,  distOff: 440, baseY: 600, count: 4 },
    { ang: -2.65, distOff: 455, baseY: 690, count: 4 },
    // Dış kuşak ada takımları (geniş ufuk sınırı, r ≈ 920m–1140m)
    { ang: -1.22, distOff: 660, baseY: 645, count: 4 },
    { ang: 0.08,  distOff: 675, baseY: 705, count: 3 },
    { ang: 1.62,  distOff: 640, baseY: 585, count: 3 },
    { ang: 3.05,  distOff: 650, baseY: 650, count: 3 }
  ];

  clusterSpecs.forEach((cl) => {
    const mR = approxMountainRadiusAtY(cl.baseY);
    const centerR = Math.min(1045.0, mR + cl.distOff);
    const cx = Math.cos(cl.ang) * centerR;
    const cz = Math.sin(cl.ang) * centerR;

    let placed = 0;
    for (let attempt = 0; attempt < 48 && placed < cl.count; attempt++) {
      const isLeader = placed === 0;
      const spreadR = isLeader ? rand() * 35.0 : 88.0 + rand() * 148.0;
      const sa = rand() * Math.PI * 2;
      const x = cx + Math.cos(sa) * spreadR;
      const z = cz + Math.sin(sa) * spreadR;
      // Boyuna hafif kademeli yükseklik farkı — doğal ada takımı merdiveni
      const yOff = isLeader ? (rand() - 0.5) * 18.0 : (rand() - 0.5) * 96.0;
      const y = THREE.MathUtils.clamp(cl.baseY + yOff, 512.0, 815.0);
      const radius = isLeader ? 32.0 + rand() * 15.0 : 21.0 + rand() * 15.0;
      const depth = radius * (0.85 + rand() * 0.35);

      if (!canPlaceLandable(x, y, z, radius, 34.0, 48.0)) continue;
      landable.push({
        x,
        y,
        z,
        topY: y,
        radius,
        depth,
        lush: true,
        rotY: rand() * Math.PI * 2
      });
      placed++;
    }
  });

  // 2) Geniş enine boşlukları dolduran ek bağlantı/köprü Sky Island'lar (52 yeşil adaya tamamla)
  let fillAttempts = 0;
  while (landable.length < 52 && fillAttempts < 420) {
    fillAttempts++;
    const y = 515.0 + rand() * 295.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const distOffset = 105.0 + Math.pow(rand(), 0.78) * 690.0;
    const r = Math.min(1150.0, mR + distOffset);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const radius = 23.0 + rand() * 19.0;
    const depth = radius * (0.85 + rand() * 0.35);

    if (!canPlaceLandable(x, y, z, radius, 38.0, 52.0)) continue;
    landable.push({
      x,
      y,
      z,
      topY: y,
      radius,
      depth,
      lush: true,
      rotY: rand() * Math.PI * 2
    });
  }

  // 3) Dağa yakın üst boşluğu (y = 670m – 815m, r = mR + 58m..145m) dolduran dağ-kenarı geçiş adaları (~7 adet)
  let innerHighAttempts = 0;
  const innerHighTarget = landable.length + 7;
  while (landable.length < innerHighTarget && innerHighAttempts < 180) {
    innerHighAttempts++;
    const y = 675.0 + rand() * 138.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const radius = 17.5 + rand() * 10.5;
    const r = mR + radius + 42.0 + rand() * 82.0;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const depth = radius * (0.9 + rand() * 0.35);

    if (x < -220.0 && y > 745.0 && y < 875.0 && Math.abs(z - UPPER_CAVE.mouthZ) < 110.0) continue;
    if (Math.hypot(x - GRAND_LAKE_ISLAND.cx, z - GRAND_LAKE_ISLAND.cz) < radius + 112.0 && Math.abs(y - GRAND_LAKE_ISLAND.topY) < 135.0) continue;
    if (hitsGiantTower(x, y, z, radius + 26.0)) continue;

    let tooClose = false;
    for (let j = 0; j < landable.length; j++) {
      const o = landable[j];
      if (Math.hypot(x - o.x, z - o.z) < radius + o.radius + 32.0 && Math.abs(y - o.y) < 46.0) {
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
      lush: y < 760.0 ? rand() > 0.35 : false,
      rotY: rand() * Math.PI * 2
    });
  }

  // 4) Üst Satürn Halkası kuşağında 6 adet çıplak uzay kayası platformu (y = 842m – 922m)
  let satAttempts = 0;
  const satTarget = landable.length + 6;
  while (landable.length < satTarget && satAttempts < 160) {
    satAttempts++;
    const y = 842.0 + rand() * 80.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const r = mR + 105.0 + rand() * 215.0;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const radius = 25.0 + rand() * 17.0;
    const depth = radius * (0.85 + rand() * 0.3);

    if (!canPlaceLandable(x, y, z, radius, 42.0, 55.0)) continue;
    landable.push({
      x,
      y,
      z,
      topY: y,
      radius,
      depth,
      lush: false,
      rotY: rand() * Math.PI * 2
    });
  }

  // B) Üzerine Konulamayan Uçan Kaya Parçaları:
  // 1) Orta-üst Avatar Sky Island kuşağı (500m – 815m): ~260 adet (ada takımlarının etrafına + geniş enine yayılım!)
  // 1B) Dağ Yamacına Yakın Geçiş Kayaları (615m – 835m, r = mR + 16m..145m): ~150 adet kopmuş uçurum bloğu!
  // 2) Üst sınır Satürn Halkası kuşağı (815m – 955m): ~540 adet çok yoğun uçan kaya ve taş parçaları!
  const decorative = [];

  function isBlockedForDeco(x, y, z, pad) {
    if (x < -235.0 && y > 750.0 && y < 875.0 && Math.abs(z - UPPER_CAVE.mouthZ) < 100.0) return true;
    if (Math.hypot(x - GRAND_LAKE_ISLAND.cx, z - GRAND_LAKE_ISLAND.cz) < 102.0 + pad && Math.abs(y - GRAND_LAKE_ISLAND.topY) < 118.0) {
      return true;
    }
    if (hitsGiantTower(x, y, z, pad + 18.0)) return true;
    for (let j = 0; j < landable.length; j++) {
      const l = landable[j];
      if (Math.hypot(x - l.x, y - l.y, z - l.z) < l.radius + pad) return true;
    }
    return false;
  }

  const lushParents = landable.filter((l) => l.lush);

  // Katman 1: Geniş enine yayılan Avatar yosunlu uçan kaya adacıkları (~260 adet)
  for (let i = 0; i < 360 && decorative.length < 260; i++) {
    let x, y, z;
    if (lushParents.length > 0 && rand() < 0.62) {
      // Ada takımlarının etrafında doğal eşlikçi kaya parçaları
      const parent = lushParents[Math.floor(rand() * lushParents.length)];
      const pa = rand() * Math.PI * 2;
      const pd = parent.radius + 24.0 + rand() * 145.0;
      x = parent.x + Math.cos(pa) * pd;
      z = parent.z + Math.sin(pa) * pd;
      y = THREE.MathUtils.clamp(parent.topY + (rand() - 0.52) * 95.0, 502.0, 812.0);
      const r = Math.hypot(x, z);
      if (r < approxMountainRadiusAtY(y) + 52.0 || r > 1190.0) continue;
    } else {
      // Geniş ufuk boyunca enine serpilmiş uçan kayalar
      const altBias = 1.0 - Math.pow(rand(), 1.6);
      y = 502.0 + altBias * 310.0;
      const mR = approxMountainRadiusAtY(y);
      const ang = rand() * Math.PI * 2;
      const dist = Math.min(1190.0, mR + 65.0 + Math.pow(rand(), 0.78) * 740.0);
      x = Math.cos(ang) * dist;
      z = Math.sin(ang) * dist;
    }
    if (isBlockedForDeco(x, y, z, 18.0)) continue;

    const radius = 4.4 + rand() * 9.8;
    decorative.push({
      x,
      y,
      z,
      radius,
      depth: radius * (0.88 + rand() * 0.92),
      sx: 0.78 + rand() * 0.45,
      sz: 0.78 + rand() * 0.45,
      lush: y < 808.0 && radius > 4.4 && rand() > 0.20,
      rotX: (rand() - 0.5) * 1.1,
      rotY: rand() * Math.PI * 2,
      rotZ: (rand() - 0.5) * 1.1
    });
  }

  // Katman 1B: Dağ yamacına yakın üst boşluğu dolduran kopmuş uçurum kayaları & yörünge geçiş taşları (615m – 838m)
  const hugTarget = decorative.length + 150;
  for (let i = 0; i < 230 && decorative.length < hugTarget; i++) {
    const y = 615.0 + rand() * 223.0;
    const mR = approxMountainRadiusAtY(y);
    const ang = rand() * Math.PI * 2;
    const dist = mR + 18.0 + Math.pow(rand(), 1.15) * 135.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (isBlockedForDeco(x, y, z, 11.0)) continue;

    const sizeRoll = rand();
    const radius = sizeRoll < 0.45 ? 2.4 + rand() * 3.0 : sizeRoll < 0.85 ? 5.0 + rand() * 4.6 : 9.4 + rand() * 4.8;
    const isUpperRock = y > 735.0;
    decorative.push({
      x,
      y,
      z,
      radius,
      depth: radius * (isUpperRock ? 0.55 + rand() * 0.65 : 0.78 + rand() * 0.75),
      sx: isUpperRock ? 0.85 + rand() * 0.72 : 0.82 + rand() * 0.48,
      sz: isUpperRock ? 0.82 + rand() * 0.68 : 0.82 + rand() * 0.48,
      lush: !isUpperRock && radius > 5.4 && rand() > 0.48,
      forceAsteroid: isUpperRock,
      rotX: (rand() - 0.5) * (isUpperRock ? 2.4 : 0.9),
      rotY: rand() * Math.PI * 2,
      rotZ: (rand() - 0.5) * (isUpperRock ? 2.4 : 0.9)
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
  const { landable: landableIslands, decorative: decorativeRocks } = buildFloatingIslandSpecs(giantLavaTowers);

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
    uCloudFade: { value: 0.85 },
    uSpaceBlend: { value: 0.0 },
    uLavaGlow: { value: 0.85 }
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
      uniform float uSpaceBlend;
      uniform float uLavaGlow;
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

      float fbm2(vec2 p) {
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        return 0.66 * noise2D(p) + 0.34 * noise2D(m * p * 2.04 + vec2(11.3, 7.9));
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * noise2D(p);
          p = m * p * 2.03 + vec2(11.3, 7.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float h = dir.y;
        vec3 midSky = mix(uHorizonColor, uZenithColor, 0.42);
        vec3 col;
        if (h >= 0.0) {
          float tLow = smoothstep(0.0, 0.28, h);
          float tHigh = smoothstep(0.20, 0.88, h);
          col = mix(uHorizonColor, midSky, pow(tLow, 0.72));
          col = mix(col, uZenithColor, pow(tHigh, 0.85));
        } else {
          col = mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.48));
        }

        // Alt volkanik bölgede ufuk altında kor kızılı atmosfer yansıması
        if (uLavaGlow > 0.01) {
          float emberBand = exp(-abs(h + 0.05) * 9.5) * uLavaGlow;
          col += vec3(0.55, 0.16, 0.05) * emberBand * 0.55;
        }

        // Uzay geçişinde atmosfer kenarı (orbital blue limb) parıltısı + derin uzay Samanyolu bulutsusu
        if (uSpaceBlend > 0.01) {
          float limb = exp(-abs(h + 0.015) * 15.0) * uSpaceBlend;
          float outerLimb = exp(-abs(h - 0.032) * 6.0) * uSpaceBlend;
          float innerCyan = exp(-abs(h + 0.005) * 32.0) * uSpaceBlend;
          col += vec3(0.20, 0.56, 1.0) * (limb * 0.68 + outerLimb * 0.20) + vec3(0.45, 0.86, 1.0) * innerCyan * 0.34;

          if (h > 0.04) {
            vec2 nebUV = dir.xz / (h + 0.35);
            float mwBand = abs(dot(normalize(vec3(dir.x, dir.y * 0.65, dir.z)), normalize(vec3(-0.58, 0.34, 0.74))));
            float nebN = fbm(nebUV * 1.35 + vec2(4.2, 8.7));
            float nebMask = smoothstep(0.38, 0.0, mwBand) * smoothstep(0.34, 0.76, nebN) * smoothstep(0.05, 0.42, h);
            vec3 nebCol = mix(vec3(0.10, 0.16, 0.36), vec3(0.24, 0.16, 0.40), smoothstep(0.45, 0.78, nebN));
            col += nebCol * nebMask * uSpaceBlend * 0.78;
          }
        }

        // Güneş halesi + net güneş diski
        float sunAmt = max(dot(dir, sunD), 0.0);
        float sunHorizon = pow(sunAmt, 3.0) * exp(-abs(h) * 5.2) * (1.0 - uSpaceBlend * 0.75);
        col += uSunColor * (
          sunHorizon * 0.28 +
          pow(sunAmt, 10.0) * 0.24 +
          pow(sunAmt, 96.0) * 0.35 +
          smoothstep(0.9985, 0.9996, sunAmt) * 1.25
        ) * (0.35 + uCloudFade * 0.65);

        // İki katmanlı yönlü öz-gölgeli FBM bulutlar + yüksek sirüs
        if (uCloudFade > 0.02 && h > 0.015) {
          vec2 uv = dir.xz / (h + 0.19);
          float hFade = smoothstep(0.015, 0.22, h) * smoothstep(0.98, 0.55, h);

          // Yüksek ince sirüs bulutları (hızlı 2-oktav)
          vec2 cirrusUV = uv * vec2(0.85, 1.65) + vec2(uTime * 0.006, -uTime * 0.003);
          float cirrusN = fbm2(cirrusUV);
          float cirrusMask = smoothstep(0.56, 0.84, cirrusN) * hFade * uCloudFade * 0.36;
          vec3 cirrusCol = mix(uHorizonColor, vec3(1.0, 0.97, 0.94), 0.65) + uSunColor * pow(sunAmt, 4.0) * 0.22;
          col = mix(col, cirrusCol, cirrusMask);

          // Yönlü öz-gölgeli kümülüs bulutları
          vec2 cUV = uv * 1.22 + vec2(uTime * 0.012, uTime * 0.005);
          float n = fbm(cUV);
          float cm = smoothstep(0.47, 0.77, n) * hFade * uCloudFade;
          if (cm > 0.005) {
            vec2 lightStep = normalize(sunD.xz + vec2(0.0001)) * 0.18;
            float nShadow = fbm2(cUV + lightStep);
            float lit = clamp((n - nShadow) * 2.1 + 0.56, 0.0, 1.0);
            vec3 cloudDark = mix(uHorizonColor * 0.62, uZenithColor * 0.55, 0.35);
            vec3 cloudBright = mix(uHorizonColor * 0.85, vec3(1.0, 0.97, 0.94), 0.62);
            vec3 cloudCol = mix(cloudDark, cloudBright, lit);
            float silverRim = pow(sunAmt, 6.0) * (1.0 - cm * 0.55) * 0.48;
            cloudCol += uSunColor * (silverRim + pow(sunAmt, 2.5) * 0.14);
            col = mix(col, cloudCol, cm * 0.76);
          }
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

  // Çok renkli, farklı büyüklüklü ve hafif titreşen derin uzay yıldız alanı (GLSL)
  const starCount = 2400;
  const starPos = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starTint = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);
  const starRand = mulberry32(99173);
  for (let i = 0; i < starCount; i++) {
    const u = starRand();
    const v = starRand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(1.0 - v * 0.94);
    const rad = 3500;
    starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.cos(phi);
    starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    const magRoll = starRand();
    starSize[i] = magRoll > 0.94 ? 6.2 + starRand() * 3.4 : magRoll > 0.72 ? 3.4 + starRand() * 2.0 : 1.8 + starRand() * 1.4;
    starTint[i] = starRand();
    starPhase[i] = starRand() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTint, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  const starUniforms = {
    uOpacity: { value: 0.0 },
    uTime: { value: 0.0 }
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      attribute float aSize;
      attribute float aTint;
      attribute float aPhase;
      varying float vTint;
      varying float vTwinkle;
      void main() {
        vTint = aTint;
        vTwinkle = 0.68 + 0.32 * sin(uTime * (1.8 + aTint * 2.4) + aPhase * 9.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vTint;
      varying float vTwinkle;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.2);
        float halo = pow(1.0 - d, 2.4) * 0.45;
        vec3 col = vTint < 0.32
          ? vec3(0.74, 0.88, 1.0)
          : vTint < 0.72
            ? vec3(0.96, 0.98, 1.0)
            : vTint < 0.90
              ? vec3(1.0, 0.91, 0.74)
              : vec3(1.0, 0.78, 0.62);
        gl_FragColor = vec4(col * (core + halo) * 1.15, (core + halo) * vTwinkle * uOpacity);
      }
    `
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

  const colLavaRock = new THREE.Color(0x161113);
  const colMistySlope = new THREE.Color(0x1d2128);
  const colMidGranite = new THREE.Color(0x2b2f37);
  const colHighStone = new THREE.Color(0x3c3e44);
  const colArenaDirt = new THREE.Color(0x453b33);
  const colArenaSand = new THREE.Color(0x685a49);
  const colArenaDust = new THREE.Color(0x7c6f5e);
  const colArenaBasalt = new THREE.Color(0x2c2a2a);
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
    roughness: 0.94,
    metalness: 0.04,
    flatShading: false
  });
  patchTriplanarRockDetail(mountainMat, {
    rockStyle: 0,
    scale: 0.042,
    macroScale: 0.015,
    normalStrength: 0.56,
    roughVariance: 0.16,
    colorStrength: 0.22,
    lavaGlowHeight: 165.0
  });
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
  patchTriplanarRockDetail(caveShellMat, {
    scale: 0.09,
    macroScale: 0.028,
    normalStrength: 0.82,
    roughVariance: 0.22,
    colorStrength: 0.18,
    wetBandY: MAIN_CAVE.lakeY,
    wetBandMaxR: MAIN_CAVE.hallRadius + 16.0
  });
  patchTriplanarRockDetail(caveStoneMat, { scale: 0.11, normalStrength: 0.72, roughVariance: 0.20, colorStrength: 0.16 });
  patchTriplanarRockDetail(caveDarkRockMat, {
    scale: 0.12,
    normalStrength: 0.76,
    roughVariance: 0.20,
    colorStrength: 0.16,
    wetBandY: MAIN_CAVE.lakeY,
    wetBandMaxR: MAIN_CAVE.hallRadius + 16.0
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

  // Paylaşımlı Mağara Su & Şelale Shader Uniform'ları (SIFIR dış güneş yansıması!)
  const caveWaterShared = {
    uTime: { value: 0.0 },
    uFogColor: { value: new THREE.Color(0x52687a) },
    uFogDensity: { value: 0.00062 }
  };

  function createCaveWaterMaterial({
    deepColor,
    shallowColor,
    causticColor,
    opacity = 0.88,
    rippleOrigin = new THREE.Vector2(72.0, 4.0),
    rippleStrength = 0.0,
    edgeRadius = 0.0,
    doubleSide = false
  }) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      uniforms: {
        uTime: caveWaterShared.uTime,
        uFogColor: caveWaterShared.uFogColor,
        uFogDensity: caveWaterShared.uFogDensity,
        uDeepColor: { value: new THREE.Color(deepColor) },
        uShallowColor: { value: new THREE.Color(shallowColor) },
        uCausticColor: { value: new THREE.Color(causticColor) },
        uOpacity: { value: opacity },
        uRippleOrigin: { value: rippleOrigin.clone() },
        uRippleStrength: { value: rippleStrength },
        uEdgeRadius: { value: edgeRadius }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying float vFogDepth;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mvPos = viewMatrix * wp;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uCausticColor;
        uniform float uOpacity;
        uniform vec2 uRippleOrigin;
        uniform float uRippleStrength;
        uniform float uEdgeRadius;
        varying vec3 vWorldPos;
        varying float vFogDepth;

        float h21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }

        float n2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
            mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float caveCaustic(vec2 p, float t) {
          float c1 = 1.0 - abs(n2(p * 0.16 + vec2(t * 0.35, -t * 0.22)) * 2.0 - 1.0);
          float c2 = 1.0 - abs(n2(p * 0.24 + vec2(-t * 0.28, t * 0.31) + 4.7) * 2.0 - 1.0);
          return pow(c1 * c2, 1.85);
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float rFromCenter = length(p);

          // Organik çift yönlü su dalgacıkları (normal perturbation)
          float wA = n2(p * 0.12 + vec2(uTime * 0.42, uTime * 0.26));
          float wB = n2(p * 0.23 + vec2(-uTime * 0.34, uTime * 0.38));
          float wC = sin(p.x * 0.22 + uTime * 1.45) * cos(p.y * 0.19 - uTime * 1.15);

          // Şelale düşüş noktasından yayılan eşmerkezli su halkaları
          float splashFoam = 0.0;
          vec2 ringGrad = vec2(0.0);
          if (uRippleStrength > 0.01) {
            vec2 dVec = p - uRippleOrigin;
            float dSplash = length(dVec);
            float ringWave = sin(dSplash * 0.58 - uTime * 4.4);
            float ringDecay = exp(-dSplash * 0.024) * uRippleStrength;
            ringGrad = (dVec / max(dSplash, 0.1)) * ringWave * ringDecay * 0.45;
            float crest = smoothstep(0.55, 0.98, ringWave) * exp(-dSplash * 0.036) * uRippleStrength;
            float coreFoam = exp(-dSplash * 0.095) * (0.68 + 0.32 * wB) * uRippleStrength;
            splashFoam = clamp(coreFoam + crest * 0.42, 0.0, 0.95);
          }

          vec2 nXZ = vec2((wA - 0.5) * 0.22 + (wB - 0.5) * 0.16 + wC * 0.06, (wB - 0.5) * 0.22 - (wA - 0.5) * 0.16) + ringGrad;
          vec3 N = normalize(vec3(nXZ.x, 1.0, nXZ.y));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float NdotV = max(dot(N, V), 0.0);
          float fresnel = 0.04 + 0.72 * pow(1.0 - NdotV, 3.6);

          // Derinlik + sığ turkuaz harmanı + yeraltı kostik ışık dansı
          float shallowMask = uEdgeRadius > 1.0
            ? smoothstep(uEdgeRadius * 0.52, uEdgeRadius * 0.96, rFromCenter)
            : (0.45 + 0.35 * wA);
          vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(shallowMask, 0.0, 1.0));
          float caust = caveCaustic(p + nXZ * 3.5, uTime);
          baseCol += uCausticColor * caust * (0.34 + 0.26 * shallowMask);

          // Yalnızca mağara içi tavan & biyolüminesans yosun yansıması (DIŞ GÜNEŞ YANSIMASI KESİNLİKLE SIFIR!)
          vec3 cavernRefl = mix(vec3(0.14, 0.34, 0.40), vec3(0.24, 0.52, 0.56), clamp(wA * 0.7 + 0.25, 0.0, 1.0));
          vec3 col = mix(baseCol, cavernRefl, fresnel * 0.58);

          // Yumuşak kıyı köpüğü + şelale düşüş köpüğü
          float shoreFoam = uEdgeRadius > 1.0
            ? smoothstep(uEdgeRadius - 12.0, uEdgeRadius - 1.0, rFromCenter) * smoothstep(0.32, 0.78, wB) * 0.45
            : 0.0;
          float totalFoam = clamp(splashFoam + shoreFoam, 0.0, 0.92);
          col = mix(col, vec3(0.76, 0.92, 0.96), totalFoam);

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(uOpacity + totalFoam * 0.14, 0.0, 0.96));
        }
      `
    });
  }

  // Çevre derin göl su yüzeyi (mağara içi — canlı dalga/kostik/şelale halkaları, SIFIR dış güneş yansıması)
  const lakeGeo = new THREE.CircleGeometry(MAIN_CAVE.hallRadius + 4.0, 72);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = createCaveWaterMaterial({
    deepColor: 0x0b2c38,
    shallowColor: 0x1a687c,
    causticColor: 0x45c4d6,
    opacity: 0.90,
    rippleOrigin: new THREE.Vector2(72.0, 4.0),
    rippleStrength: 1.0,
    edgeRadius: MAIN_CAVE.hallRadius + 2.0
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.y = MAIN_CAVE.lakeY;
  root.add(lakeMesh);
  disposableGeos.push(lakeGeo);
  disposableMats.push(lakeMat);

  // C) MERKEZ ADA: 3 BASAMAKLI DOĞAL SU PLATOSU + DOĞAL KATMANLI KAYA KULESİ + ŞELALELER
  const plateauWaterMat = createCaveWaterMaterial({
    deepColor: 0x1d7088,
    shallowColor: 0x43b5c8,
    causticColor: 0x8ef2ff,
    opacity: 0.78,
    rippleOrigin: new THREE.Vector2(CAVE_SPIRE.cx, CAVE_SPIRE.cz),
    rippleStrength: 0.65,
    edgeRadius: 0.0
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

  // Özel GLSL Akan Şelale Shader'ı (çift hızlı köpük akışı + yan sis tülü + canlı su parıltısı)
  const waterfallTex = createWaterfallTexture();
  disposableTexs.push(waterfallTex);
  const waterfallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: caveWaterShared.uTime,
      uMap: { value: waterfallTex },
      uFogColor: caveWaterShared.uFogColor,
      uFogDensity: caveWaterShared.uFogDensity
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uMap;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        // İki farklı hızda akan su katmanı -> gerçekçi köpüklü düşüş hissi
        vec2 uvFast = vec2(vUv.x, vUv.y - uTime * 1.45);
        vec2 uvSlow = vec2(fract(vUv.x * 1.35 + 0.18), vUv.y * 0.72 - uTime * 0.85);
        vec4 s1 = texture2D(uMap, uvFast);
        vec4 s2 = texture2D(uMap, uvSlow);

        float edgeSoft = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float streak = clamp(s1.a * 0.72 + s2.a * 0.55, 0.0, 1.0);
        float foamCrest = smoothstep(0.55, 0.96, s1.r * 0.65 + s2.r * 0.55);

        vec3 waterTint = mix(vec3(0.42, 0.82, 0.92), vec3(0.88, 0.97, 1.0), foamCrest);
        float alpha = clamp(streak * edgeSoft * 0.78, 0.0, 0.86);

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        waterTint = mix(waterTint, uFogColor, clamp(fogFactor * 0.75, 0.0, 1.0));
        gl_FragColor = vec4(waterTint, alpha);
      }
    `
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

  // Şelale düşüş noktalarında canlı kaynayan köpük halkaları (InstancedMesh + GLSL dalga)
  const foamGeo = new THREE.RingGeometry(0.18, 1.0, 18);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: caveWaterShared.uTime },
    vertexShader: `
      varying vec2 vLocalXZ;
      void main() {
        vLocalXZ = position.xz;
        vec4 wp = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vLocalXZ;
      void main() {
        float r = length(vLocalXZ);
        float ang = atan(vLocalXZ.y, vLocalXZ.x);
        float ripple = 0.5 + 0.5 * sin(r * 14.0 - uTime * 5.2 + sin(ang * 4.0) * 0.9);
        float mask = smoothstep(0.16, 0.34, r) * (1.0 - smoothstep(0.55, 1.0, r));
        float alpha = mask * (0.28 + 0.44 * ripple);
        gl_FragColor = vec4(vec3(0.84, 0.96, 1.0), alpha);
      }
    `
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
  patchTriplanarRockDetail(stalactiteMat, { scale: 0.14, normalStrength: 0.72, roughVariance: 0.20, colorStrength: 0.16 });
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
    patchTriplanarRockDetail(uFloorMat, {
      scale: 0.15,
      normalStrength: 0.56,
      roughVariance: 0.18,
      colorStrength: 0.14,
      wetBandY: uc.waterY,
      wetBandMaxR: 340.0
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

    // 5) Büyük & Küçük Organik Çukur Göllerin Suyu (canlı kostikli yeraltı göl shader'ı — SIFIR dış güneş yansıması)
    const uPoolMat = createCaveWaterMaterial({
      deepColor: 0x0e5e78,
      shallowColor: 0x2ca2ba,
      causticColor: 0x7ef0ff,
      opacity: 0.88,
      rippleOrigin: new THREE.Vector2(uc.shaftTopX, uc.shaftTopZ),
      rippleStrength: 0.48,
      edgeRadius: 0.0,
      doubleSide: true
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

    // Suyun Ana Mağara gölüne düştüğü noktada canlı köpük dalgası
    const splashGeo = new THREE.RingGeometry(1.8, 15.5, 32);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: caveWaterShared.uTime },
      vertexShader: `
        varying vec2 vLocalXZ;
        void main() {
          vLocalXZ = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vLocalXZ;
        void main() {
          float r = length(vLocalXZ) / 15.5;
          float ang = atan(vLocalXZ.y, vLocalXZ.x);
          float w = 0.5 + 0.5 * sin(r * 16.0 - uTime * 5.8 + sin(ang * 5.0) * 1.1);
          float fade = smoothstep(0.08, 0.25, r) * (1.0 - smoothstep(0.45, 1.0, r));
          gl_FragColor = vec4(vec3(0.86, 0.97, 1.0), fade * (0.35 + 0.45 * w));
        }
      `
    });
    const splashMesh = new THREE.Mesh(splashGeo, splashMat);
    splashMesh.position.set(lakeHitX, MAIN_CAVE.lakeY + 0.28, lakeHitZ);
    root.add(splashMesh);
    disposableGeos.push(splashGeo);
    disposableMats.push(splashMat);
  }

  // J) MAĞARA ATMOSFERİ: ŞELALE SU BUHARI / SPREY BULUTLARI + BİYOLÜMİNESANS SPOR PARÇACIKLARI (GPU-Animasyonlu)
  const caveSpraySpots = [
    { x: 72.0, y: MAIN_CAVE.lakeY + 1.0, z: UPPER_CAVE.shaftBotZ, r: 16.0, h: 24.0, count: 95 },
    { x: UPPER_CAVE.shaftTopX, y: UPPER_CAVE.waterY + 1.0, z: UPPER_CAVE.shaftTopZ, r: 18.0, h: 14.0, count: 45 },
    ...foamSpots.map((fs) => ({ x: fs.x, y: fs.y + 0.5, z: fs.z, r: Math.max(4.5, fs.r * 0.9), h: 10.5, count: 15 }))
  ];
  const sprayTotal = caveSpraySpots.reduce((acc, s) => acc + s.count, 0);
  const sprayPos = new Float32Array(sprayTotal * 3);
  const spraySeed = new Float32Array(sprayTotal);
  const spraySpan = new Float32Array(sprayTotal * 2); // [riseH, spreadR]
  const sprayRand = mulberry32(81247);
  let spPtr = 0;
  caveSpraySpots.forEach((sp) => {
    for (let i = 0; i < sp.count; i++) {
      const a = sprayRand() * Math.PI * 2;
      const rr = Math.pow(sprayRand(), 0.7) * sp.r * 0.65;
      sprayPos[spPtr * 3] = sp.x + Math.cos(a) * rr;
      sprayPos[spPtr * 3 + 1] = sp.y;
      sprayPos[spPtr * 3 + 2] = sp.z + Math.sin(a) * rr;
      spraySeed[spPtr] = sprayRand();
      spraySpan[spPtr * 2] = sp.h * (0.7 + sprayRand() * 0.6);
      spraySpan[spPtr * 2 + 1] = sp.r * (0.45 + sprayRand() * 0.75);
      spPtr++;
    }
  });
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  sprayGeo.setAttribute('aSeed', new THREE.BufferAttribute(spraySeed, 1));
  sprayGeo.setAttribute('aSpan', new THREE.BufferAttribute(spraySpan, 2));
  const sprayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: caveWaterShared.uTime },
    vertexShader: `
      uniform float uTime;
      attribute float aSeed;
      attribute vec2 aSpan;
      varying float vAlpha;
      void main() {
        float life = fract(aSeed + uTime * (0.24 + fract(aSeed * 7.13) * 0.18));
        float ang = aSeed * 62.83 + life * 1.4;
        vec3 p = position;
        p.y += pow(life, 0.82) * aSpan.x;
        p.x += cos(ang) * life * aSpan.y;
        p.z += sin(ang) * life * aSpan.y;

        float fade = smoothstep(0.0, 0.22, life) * (1.0 - smoothstep(0.45, 1.0, life));
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float distFade = 1.0 - smoothstep(180.0, 420.0, -mvPos.z);
        vAlpha = fade * distFade * 0.34;
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((14.0 + life * 22.0) * (170.0 / max(-mvPos.z, 18.0)), 4.0, 58.0);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float soft = pow(1.0 - d, 2.2);
        gl_FragColor = vec4(vec3(0.76, 0.92, 0.97), soft * vAlpha);
      }
    `
  });
  const caveSprayPoints = new THREE.Points(sprayGeo, sprayMat);
  caveSprayPoints.frustumCulled = false;
  root.add(caveSprayPoints);
  disposableGeos.push(sprayGeo);
  disposableMats.push(sprayMat);

  // Mağara içi yavaş süzülen biyolüminesans spor / toz tanecikleri (Ana Mağara + Üst Şelale Mağarası)
  const sporeCount = 420;
  const sporePos = new Float32Array(sporeCount * 3);
  const sporePhase = new Float32Array(sporeCount);
  const sporeRand = mulberry32(39417);
  for (let i = 0; i < sporeCount; i++) {
    if (i < 310) {
      // Ana Mağara kubbesi içi
      const ang = sporeRand() * Math.PI * 2;
      const rad = Math.pow(sporeRand(), 0.58) * (MAIN_CAVE.hallRadius - 14.0);
      const maxH = MAIN_CAVE.hallHeight * Math.sqrt(Math.max(0.05, 1.0 - (rad / MAIN_CAVE.hallRadius) ** 2));
      sporePos[i * 3] = Math.cos(ang) * rad;
      sporePos[i * 3 + 1] = MAIN_CAVE.lakeY + 4.0 + sporeRand() * (maxH - 8.0);
      sporePos[i * 3 + 2] = Math.sin(ang) * rad;
    } else {
      // Üst Şelale Mağarası içi
      const ang = sporeRand() * Math.PI * 2;
      const rad = Math.pow(sporeRand(), 0.6) * (UPPER_CAVE.radius - 12.0);
      sporePos[i * 3] = UPPER_CAVE.cx + Math.cos(ang) * rad;
      sporePos[i * 3 + 1] = UPPER_CAVE.floorY + 3.0 + sporeRand() * 64.0;
      sporePos[i * 3 + 2] = UPPER_CAVE.cz + Math.sin(ang) * rad * 0.9;
    }
    sporePhase[i] = sporeRand() * Math.PI * 2;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
  sporeGeo.setAttribute('aPhase', new THREE.BufferAttribute(sporePhase, 1));
  const sporeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: caveWaterShared.uTime },
    vertexShader: `
      uniform float uTime;
      attribute float aPhase;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec3 p = position;
        float t = uTime * 0.35 + aPhase;
        p.x += sin(t * 1.1 + aPhase) * 3.2;
        p.y += cos(t * 0.8 + aPhase * 1.7) * 2.4;
        p.z += sin(t * 0.9 - aPhase * 1.3) * 3.2;

        float twinkle = 0.45 + 0.55 * sin(uTime * 1.9 + aPhase * 7.0);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float distFade = 1.0 - smoothstep(140.0, 340.0, -mvPos.z);
        vAlpha = twinkle * distFade * 0.62;
        vTint = fract(aPhase * 5.37);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((2.6 + vTint * 2.4) * (200.0 / max(-mvPos.z, 20.0)), 1.5, 7.5);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = pow(1.0 - d, 2.2);
        vec3 col = mix(vec3(0.28, 0.92, 0.82), vec3(0.86, 0.95, 0.68), step(0.72, vTint));
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `
  });
  const caveSporePoints = new THREE.Points(sporeGeo, sporeMat);
  caveSporePoints.frustumCulled = false;
  root.add(caveSporePoints);
  disposableGeos.push(sporeGeo);
  disposableMats.push(sporeMat);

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
  patchTriplanarRockDetail(wornSlabMat, { scale: 0.14, normalStrength: 0.44, roughVariance: 0.16, colorStrength: 0.12 });
  patchTriplanarRockDetail(dustedStoneMat, { scale: 0.12, normalStrength: 0.42, roughVariance: 0.16, colorStrength: 0.11 });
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
  patchTriplanarRockDetail(dustMoundMat, { scale: 0.18, normalStrength: 0.30, roughVariance: 0.12, colorStrength: 0.09 });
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

  // --- 5) ÖZEL GLSL AKIŞKAN MAGMA / LAV DENİZİ, YÜKSELEN KOR KIVILCIMLARI VE BAZALT PLATFORMLAR ---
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

  const lavaUniforms = {
    uTime: { value: 0.0 },
    uFogColor: { value: new THREE.Color(0x523938) },
    uFogDensity: { value: 0.00118 },
    uSunDir: { value: mountainSunDir.clone() },
    uBaseRadius: { value: MOUNTAIN_CONFIG.baseRadius },
    uChunkPos: { value: new THREE.Vector2(FALLEN_CHUNK.x, FALLEN_CHUNK.z) },
    uChunkRad: { value: FALLEN_CHUNK.radius },
    uTowers: {
      value: giantLavaTowers.slice(0, 8).map((t) => new THREE.Vector3(t.x, t.z, t.baseRadius))
    }
  };

  const lavaMat = new THREE.ShaderMaterial({
    uniforms: lavaUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      uniform float uBaseRadius;
      uniform vec2 uChunkPos;
      uniform float uChunkRad;
      uniform vec3 uTowers[8];
      varying vec3 vWorldPos;
      varying float vFogDepth;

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

      float fbm2(vec2 p) {
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        return 0.66 * noise2D(p) + 0.34 * noise2D(m * p * 2.04 + vec2(13.7, 7.3));
      }

      float fbm3(vec2 p) {
        float v = 0.0;
        float a = 0.56;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * noise2D(p);
          p = m * p * 2.04 + vec2(13.7, 7.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float r = length(p);

        // Yavaş akışkan kıvrımlı magma domain warp + çift yönlü akış (optimize 2+3 oktav)
        vec2 flowUV = p * 0.011;
        float warpX = fbm2(flowUV * 1.15 + vec2(uTime * 0.032, -uTime * 0.019));
        float warpY = fbm2(flowUV * 1.15 + vec2(-uTime * 0.022, uTime * 0.028) + vec2(5.2, 9.1));
        vec2 warped = flowUV + vec2(warpX, warpY) * 1.35;

        // Kırık bazalt kabuk plakaları vs sıcak erimiş magma damarları
        float baseField = fbm3(warped * 1.55 + vec2(uTime * 0.018, uTime * 0.012));
        float veinA = 1.0 - abs(noise2D(warped * 3.1 - vec2(uTime * 0.045, -uTime * 0.026)) * 2.0 - 1.0);
        float veinB = 1.0 - abs(noise2D(warped * 5.8 + vec2(-uTime * 0.035, uTime * 0.042) + 4.3) * 2.0 - 1.0);
        float cracks = max(pow(veinA, 3.2), pow(veinB, 4.0) * 0.82);

        // Kıyı (dağ tabanı), 8 dev lav kulesi ve Kopmuş Dağ Parçası etrafında kaynayan sıcak magma halkası
        float shoreHeat = exp(-max(r - (uBaseRadius - 8.0), 0.0) * 0.032);
        float chunkHeat = exp(-max(length(p - uChunkPos) - uChunkRad * 0.85, 0.0) * 0.042);
        float towerHeat = 0.0;
        for (int ti = 0; ti < 8; ti++) {
          towerHeat += exp(-max(length(p - uTowers[ti].xy) - uTowers[ti].z * 0.85, 0.0) * 0.036);
        }
        float edgeChurn = clamp(shoreHeat + chunkHeat * 1.15 + towerHeat, 0.0, 1.0);

        // Soğumuş koyu bazalt kabuğu (0) -> kor kızıl (0.4) -> parlak turuncu (0.7) -> sarı-kor çekirdek (1.0)
        float heat = clamp(baseField * 0.62 + cracks * 0.68 + edgeChurn * 0.42 - 0.16, 0.0, 1.0);
        float pulse = 0.90 + 0.12 * sin(uTime * 1.85 + baseField * 7.5 + r * 0.015);
        heat = clamp(heat * pulse, 0.0, 1.0);

        // Bazalt kabuğunda ince yüzey kabartması (soğuk plaka gölgelenmesi)
        float crustMask = 1.0 - smoothstep(0.18, 0.50, heat);
        float crustGrain = noise2D(p * 0.18 + vec2(warpX * 2.0));
        vec3 crustCol = mix(vec3(0.055, 0.032, 0.032), vec3(0.15, 0.07, 0.055), crustGrain);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(V.y, 0.0), 3.0);
        crustCol += vec3(0.14, 0.05, 0.025) * fresnel;

        // Sıcak akışkan magma renk rampası (Bloom için kalibre HDR — beyaza patlamaz!)
        vec3 deepRed = vec3(0.68, 0.10, 0.01);
        vec3 hotOrange = vec3(1.18, 0.42, 0.03);
        vec3 brightGold = vec3(1.38, 0.94, 0.24);

        vec3 magmaCol = mix(crustCol, deepRed, smoothstep(0.18, 0.44, heat));
        magmaCol = mix(magmaCol, hotOrange, smoothstep(0.42, 0.72, heat));
        magmaCol = mix(magmaCol, brightGold, smoothstep(0.72, 0.96, heat));

        // Magma damarlarında hafif parlayan ısı kıvılcımı
        float hotSpots = smoothstep(0.84, 0.98, cracks * baseField * 1.35 + edgeChurn * 0.35);
        magmaCol += vec3(0.32, 0.20, 0.04) * hotSpots * (1.0 - crustMask);

        // Sahne FogExp2 ile birebir uyumlu volkanik sis
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        vec3 finalCol = mix(magmaCol, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `
  });
  root.add(new THREE.Mesh(lavaGeo, lavaMat));
  disposableGeos.push(lavaGeo);
  disposableMats.push(lavaMat);

  // GPU-animasyonlu yükselen volkanik kor kıvılcımları ve kül tanecikleri (sadece sis altı y < 272m)
  const emberCount = 900;
  const emberPos = new Float32Array(emberCount * 3);
  const emberPhase = new Float32Array(emberCount);
  const emberSize = new Float32Array(emberCount);
  const emberRand = mulberry32(55129);
  for (let i = 0; i < emberCount; i++) {
    const ang = emberRand() * Math.PI * 2;
    const rad = 525.0 + Math.pow(emberRand(), 0.78) * 740.0;
    emberPos[i * 3] = Math.cos(ang) * rad;
    emberPos[i * 3 + 1] = emberRand() * 255.0;
    emberPos[i * 3 + 2] = Math.sin(ang) * rad;
    emberPhase[i] = emberRand() * Math.PI * 2;
    emberSize[i] = 2.4 + emberRand() * 4.8;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(emberPhase, 1));
  emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSize, 1));
  const emberUniforms = {
    uTime: { value: 0.0 }
  };
  const emberMat = new THREE.ShaderMaterial({
    uniforms: emberUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      attribute float aPhase;
      attribute float aSize;
      varying float vAlpha;
      varying float vHeat;
      void main() {
        vec3 p = position;
        float speed = 6.5 + fract(aPhase * 3.17) * 9.5;
        float h = mod(p.y + uTime * speed, 258.0);
        p.y = 4.0 + h;
        float swirl = uTime * (0.45 + fract(aPhase * 1.9) * 0.55) + aPhase;
        p.x += sin(swirl) * (5.5 + h * 0.04);
        p.z += cos(swirl * 0.85) * (5.5 + h * 0.04);

        // Lav yüzeyinden yumuşak doğuş, sis kuşağının altında (y≈262m) tamamen sönme
        float birth = smoothstep(4.0, 26.0, p.y);
        float mistFade = 1.0 - smoothstep(200.0, 262.0, p.y);
        float flicker = 0.62 + 0.38 * sin(uTime * 5.8 + aPhase * 11.0);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float distFade = 1.0 - smoothstep(420.0, 980.0, -mvPos.z);
        vAlpha = birth * mistFade * flicker * distFade * 0.82;
        vHeat = clamp(1.0 - h / 210.0, 0.0, 1.0);

        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp(aSize * (280.0 / max(-mvPos.z, 25.0)), 1.5, 9.5);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vHeat;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = pow(1.0 - d, 2.1);
        vec3 col = mix(vec3(0.95, 0.30, 0.05), vec3(1.25, 0.85, 0.25), vHeat * core);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.frustumCulled = false;
  root.add(emberPoints);
  disposableGeos.push(emberGeo);
  disposableMats.push(emberMat);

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
    metalness: 0.08,
    flatShading: true
  });
  patchTriplanarRockDetail(jaggedSpireMat, {
    rockStyle: 1,
    scale: 0.072,
    normalStrength: 0.58,
    roughVariance: 0.16,
    colorStrength: 0.18,
    heatMaxY: MOUNTAIN_CONFIG.mistMinY,
    heatStrength: 0.82
  });
  disposableGeos.push(jaggedSpireGeo);
  disposableMats.push(jaggedSpireMat);

  // A) Konabilir ünik lav adaları (InstancedMesh ile yüksek performans + kırıklı etek kayaları)
  const platGeo = new THREE.CylinderGeometry(1.0, 1.24, 1.0, 7);
  const platMat = new THREE.MeshStandardMaterial({
    color: 0x1d1a1e,
    roughness: 0.89,
    metalness: 0.08,
    flatShading: true
  });
  patchTriplanarRockDetail(platMat, {
    rockStyle: 1,
    scale: 0.085,
    normalStrength: 0.55,
    roughVariance: 0.16,
    colorStrength: 0.16,
    heatMaxY: 110.0,
    heatStrength: 0.72,
    heatSideOnly: 1.0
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

    const colBase = new THREE.Color(0x2c110c); // Lavdan çıkan kor kızıl-yanık taban
    const colMid = new THREE.Color(0x181a20);  // Sisin altı sert siyah volkanik bazalt
    const colTip = new THREE.Color(0x2e333d);  // Sisin üstüne çıkan soğuk sivri kaya ucu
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
    roughness: 0.87,
    metalness: 0.08,
    flatShading: true
  });
  patchTriplanarRockDetail(giantTowerMat, {
    rockStyle: 1,
    scale: 0.048,
    macroScale: 0.018,
    normalStrength: 0.62,
    roughVariance: 0.16,
    colorStrength: 0.20,
    heatMaxY: MOUNTAIN_CONFIG.mistMinY,
    heatStrength: 0.96
  });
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
    patchTriplanarRockDetail(chunkMat, {
      scale: 0.09,
      normalStrength: 0.82,
      roughVariance: 0.20,
      colorStrength: 0.18,
      lavaGlowHeight: 85.0
    });
    const chunkMesh = new THREE.Mesh(chunkGeo, chunkMat);
    chunkMesh.position.set(FALLEN_CHUNK.x, fcBaseY + FALLEN_CHUNK.height * 0.24, FALLEN_CHUNK.z);
    chunkMesh.rotation.set(0.12, FALLEN_CHUNK.angle + 0.5, -0.14);
    root.add(chunkMesh);
    disposableGeos.push(chunkGeo);
    disposableMats.push(chunkMat);

    // Düşme/çarpma noktasında yumuşak kaynayan magma dalga halkası (düz turuncu çıkartma yerine organik geçiş)
    const impactRingGeo = new THREE.RingGeometry(FALLEN_CHUNK.radius * 0.78, FALLEN_CHUNK.radius * 1.62, 36);
    impactRingGeo.rotateX(-Math.PI / 2);
    const impactRingMat = new THREE.ShaderMaterial({
      uniforms: { uTime: lavaUniforms.uTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vLocalXZ;
        void main() {
          vLocalXZ = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vLocalXZ;
        void main() {
          float r = length(vLocalXZ);
          float normR = clamp((r - ${ (FALLEN_CHUNK.radius * 0.78).toFixed(2) }) / ${ (FALLEN_CHUNK.radius * 0.84).toFixed(2) }, 0.0, 1.0);
          float ang = atan(vLocalXZ.y, vLocalXZ.x);
          float wave = 0.5 + 0.5 * sin(normR * 12.0 - uTime * 2.8 + sin(ang * 5.0) * 1.2);
          float fade = smoothstep(0.0, 0.22, normR) * (1.0 - smoothstep(0.38, 1.0, normR));
          vec3 col = mix(vec3(1.15, 0.34, 0.04), vec3(1.35, 0.88, 0.22), wave * (1.0 - normR));
          gl_FragColor = vec4(col, fade * (0.42 + 0.32 * wave));
        }
      `
    });
    const impactRing = new THREE.Mesh(impactRingGeo, impactRingMat);
    impactRing.position.set(FALLEN_CHUNK.x, fcBaseY + 1.35, FALLEN_CHUNK.z);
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
  patchTriplanarRockDetail(monolithMat, { scale: 0.06, macroScale: 0.024, normalStrength: 0.86, roughVariance: 0.20, colorStrength: 0.18 });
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
  patchTriplanarRockDetail(rubbleMat, { scale: 0.14, normalStrength: 0.46, roughVariance: 0.18, colorStrength: 0.14 });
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

  // --- 7) ORTA-ÜST KUŞAK: AVATAR SKY ISLAND UÇAN ADALAR, SARMAŞIK KÖPRÜLER & SATÜRN ASTEROİTLERİ ---
  // Avatar Hallelujah Mountains konsepti: dik yontulmuş uçurum kaya sütunu, sıcak kumtaşı + sarkan yosun dokusu,
  // gür yuvarlak orman ağaçları, altlarından sarkan kökler ve komşu adaları bağlayan organik sarmaşık ağları.
  function createSkyIslandCliffGeometry(seed) {
    const radial = 14;
    const rings = 7;
    const positions = [];
    const indices = [];

    // t=0 üst kenar (y=0), t=1 alt sivri uç (y=-1.0) — dik uçurum profili sonra kırıklı daralma
    for (let ri = 0; ri <= rings; ri++) {
      const t = ri / rings;
      const y = -t;
      // Üst %45 dik uçurum duvarı, sonra organik daralan kaya kökü
      const baseRad =
        t < 0.42
          ? 1.0 - t * 0.18 + Math.sin(t * 7.5 + seed) * 0.06
          : Math.max(0.06, Math.pow(1.0 - (t - 0.42) / 0.58, 0.78) * 0.92);

      for (let si = 0; si < radial; si++) {
        const ang = (si / radial) * Math.PI * 2;
        const rib =
          Math.sin(ang * 3.0 + seed) * 0.14 +
          Math.cos(ang * 5.0 - seed * 1.7 + t * 1.8) * 0.09 +
          Math.sin(ang * 7.0 + t * 4.5 + seed * 0.6) * 0.05;
        const ledge = t > 0.08 && t < 0.88 ? Math.sin(t * 16.0 + ang * 2.0 + seed) * 0.055 : 0.0;
        const r = Math.max(0.04, baseRad * (1.0 + rib + ledge));
        const px = Math.cos(ang) * r + Math.sin(seed + t * 2.6) * 0.06 * t;
        const pz = Math.sin(ang) * r + Math.cos(seed * 1.3 + t * 2.2) * 0.06 * t;
        const py = y + (t > 0.05 && t < 0.95 ? Math.sin(ang * 4.0 + seed) * 0.035 : 0.0);
        positions.push(px, py, pz);
      }
    }

    const tipIdx = (rings + 1) * radial;
    positions.push(Math.sin(seed) * 0.08, -1.08, Math.cos(seed) * 0.08);

    for (let ri = 0; ri < rings; ri++) {
      for (let si = 0; si < radial; si++) {
        const nSi = (si + 1) % radial;
        const a = ri * radial + si;
        const b = ri * radial + nSi;
        const c = (ri + 1) * radial + si;
        const d = (ri + 1) * radial + nSi;
        indices.push(a, b, c, b, d, c);
      }
    }
    const lastRing = rings * radial;
    for (let si = 0; si < radial; si++) {
      const nSi = (si + 1) % radial;
      indices.push(lastRing + si, lastRing + nSi, tipIdx);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const nonIdx = geo.toNonIndexed();
    nonIdx.computeVertexNormals();
    geo.dispose();
    return nonIdx;
  }

  function createSkyIslandTopGeometry() {
    const geo = new THREE.CylinderGeometry(1.02, 1.07, 3.2, 14, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.2) {
        const ang = Math.atan2(z, x);
        const w = 1.0 + Math.sin(ang * 3.0 + 0.5) * 0.08 + Math.cos(ang * 5.0 - 0.8) * 0.045;
        pos.setX(i, x * w);
        pos.setZ(i, z * w);
        // Sadece alt kenar sarkması; üst düzlem konma yüksekliğini (topY) korur
        if (y < 0) pos.setY(i, y - (Math.sin(ang * 4.0) * 0.5 + 0.5) * 1.1);
      }
    }
    const nonIdx = geo.toNonIndexed();
    nonIdx.computeVertexNormals();
    geo.dispose();
    return nonIdx;
  }

  const skyIslandUnderGeos = [
    createSkyIslandCliffGeometry(1.3),
    createSkyIslandCliffGeometry(4.7),
    createSkyIslandCliffGeometry(8.9)
  ];
  const islandTopGeo = createSkyIslandTopGeometry();

  // Avatar Sky Island: Sıcak aşınmış kumtaşı / kireçtaşı uçurum + aşağı sarkan doğal yosun örtüsü (Stil 2)
  const skyIslandCliffMat = new THREE.MeshStandardMaterial({
    color: 0x7a6a56,
    roughness: 0.91,
    metalness: 0.03,
    flatShading: true
  });
  patchTriplanarRockDetail(skyIslandCliffMat, {
    rockStyle: 2,
    scale: 0.072,
    macroScale: 0.022,
    normalStrength: 0.62,
    roughVariance: 0.14,
    colorStrength: 0.22,
    mossStrength: 0.88
  });

  // Avatar Sky Island üst yosunlu orman zemini
  const lushTopMat = new THREE.MeshStandardMaterial({
    color: 0x2f6127,
    roughness: 0.93,
    metalness: 0.02,
    flatShading: true
  });
  patchTriplanarRockDetail(lushTopMat, {
    rockStyle: 2,
    scale: 0.13,
    normalStrength: 0.44,
    roughVariance: 0.14,
    colorStrength: 0.16,
    mossStrength: 0.92
  });

  // Satürn Halkası & yüksek irtifa çıplak uzay asteroitleri (tamamen ayrı mineral kaya materyali — Stil 3)
  const saturnAsteroidMat = new THREE.MeshStandardMaterial({
    color: 0x525660,
    roughness: 0.86,
    metalness: 0.14,
    flatShading: true
  });
  const saturnTopMat = new THREE.MeshStandardMaterial({
    color: 0x676b74,
    roughness: 0.88,
    metalness: 0.10,
    flatShading: true
  });
  patchTriplanarRockDetail(saturnAsteroidMat, {
    rockStyle: 3,
    scale: 0.088,
    normalStrength: 0.58,
    roughVariance: 0.16,
    colorStrength: 0.18
  });
  patchTriplanarRockDetail(saturnTopMat, {
    rockStyle: 3,
    scale: 0.105,
    normalStrength: 0.50,
    roughVariance: 0.14,
    colorStrength: 0.15
  });

  // Gür Pandora ağaç gövdeleri + çok tonlu yuvarlak orman taçları + sarkan kök/sarmaşıklar
  const treeTrunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 1.0, 5);
  const treeTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c1e,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true
  });
  const canopyGeo = new THREE.IcosahedronGeometry(1.0, 1);
  // Organik sıkışık ağaç tacı silueti
  {
    const cp = canopyGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const vx = cp.getX(i);
      const vy = cp.getY(i);
      const vz = cp.getZ(i);
      const bump = 1.0 + Math.sin(vx * 4.2 + vy * 3.1) * 0.14 + Math.cos(vz * 3.8 - vx * 2.5) * 0.11;
      cp.setXYZ(i, vx * bump * 1.15, vy * bump * 0.78, vz * bump * 1.15);
    }
    canopyGeo.computeVertexNormals();
  }
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.90,
    metalness: 0.02,
    flatShading: true
  });
  const underRootGeo = new THREE.CylinderGeometry(0.07, 0.24, 1.0, 4);
  const vineWoodMat = new THREE.MeshStandardMaterial({
    color: 0x2d4123,
    roughness: 0.93,
    metalness: 0.02,
    flatShading: true
  });
  const vineLeafGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const vineLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.90,
    metalness: 0.02,
    flatShading: true
  });

  disposableGeos.push(
    ...skyIslandUnderGeos,
    islandTopGeo,
    treeTrunkGeo,
    canopyGeo,
    underRootGeo,
    vineLeafGeo
  );
  disposableMats.push(
    skyIslandCliffMat,
    lushTopMat,
    saturnAsteroidMat,
    saturnTopMat,
    treeTrunkMat,
    canopyMat,
    vineWoodMat,
    vineLeafMat
  );

  const trunkTransforms = [];
  const canopyTransforms = [];
  const rootHangTransforms = [];
  const treeRand = mulberry32(5519);
  const junglePalette = [
    new THREE.Color(0x1b4c21), // Derin zümrüt orman
    new THREE.Color(0x2a6929), // Canlı yaprak yeşili
    new THREE.Color(0x3f7e2d), // Güneş alan yosun tepesi
    new THREE.Color(0x163d23)  // Gölgeli sık çalı
  ];

  // Yüksek performans için tüm 58 konulabilir adayı 6 adet InstancedMesh'te topla (116 draw call -> 6 draw call!)
  const lushTopList = [];
  const barrenTopList = [];
  const lushUnderBuckets = [[], [], []];
  const barrenUnderList = [];

  landableIslands.forEach((isl, islIdx) => {
    const visualDepth = isl.lush ? isl.depth * 1.42 : isl.depth * 1.05;
    if (isl.lush) {
      lushTopList.push(isl);
      lushUnderBuckets[islIdx % skyIslandUnderGeos.length].push({ isl, visualDepth });
    } else {
      barrenTopList.push(isl);
      barrenUnderList.push({ isl, visualDepth });
    }

    if (isl.lush) {
      // 1) Adanın dış çemberinde çok katmanlı doğal orman ağaçları (ortadaki konma alanı açık kalır)
      const treeCount = 6 + Math.floor(isl.radius * 0.13);
      for (let t = 0; t < treeCount; t++) {
        const ta = (t / treeCount) * Math.PI * 2 + (treeRand() - 0.5) * 0.44;
        const tr = isl.radius * (0.64 + treeRand() * 0.25);
        const tx = isl.x + Math.cos(ta) * tr;
        const tz = isl.z + Math.sin(ta) * tr;
        const trunkH = 3.2 + treeRand() * 4.4;
        const leanX = (treeRand() - 0.5) * 0.28 + Math.cos(ta) * 0.14;
        const leanZ = (treeRand() - 0.5) * 0.28 + Math.sin(ta) * 0.14;

        trunkTransforms.push({
          x: tx,
          y: isl.topY + trunkH * 0.46,
          z: tz,
          sx: 1.0 + treeRand() * 0.65,
          sy: trunkH,
          sz: 1.0 + treeRand() * 0.65,
          rx: leanZ,
          ry: treeRand() * Math.PI * 2,
          rz: -leanX
        });

        // Her ağaçta 1-2 üst üste binmiş doğal taç kümesi
        const crownR = 2.8 + treeRand() * 2.9;
        const topX = tx + Math.sin(leanX) * trunkH * 0.5;
        const topZ = tz + Math.sin(leanZ) * trunkH * 0.5;
        canopyTransforms.push({
          x: topX,
          y: isl.topY + trunkH + crownR * 0.35,
          z: topZ,
          sx: crownR * (0.95 + treeRand() * 0.3),
          sy: crownR * (0.72 + treeRand() * 0.28),
          sz: crownR * (0.95 + treeRand() * 0.3),
          ry: treeRand() * Math.PI * 2,
          colIdx: Math.floor(treeRand() * junglePalette.length)
        });
        if (treeRand() > 0.35) {
          const subAng = treeRand() * Math.PI * 2;
          const subR = crownR * 0.72;
          canopyTransforms.push({
            x: topX + Math.cos(subAng) * crownR * 0.58,
            y: isl.topY + trunkH + crownR * 0.12,
            z: topZ + Math.sin(subAng) * crownR * 0.58,
            sx: subR * 1.08,
            sy: subR * 0.76,
            sz: subR * 1.08,
            ry: treeRand() * Math.PI * 2,
            colIdx: Math.floor(treeRand() * junglePalette.length)
          });
        }
      }

      // 2) Uçurum kenarından aşağıya doğru taşan yoğun yeşil çalı/sarmaşık yastıkları (Avatar silueti)
      const rimBushCount = 5 + Math.floor(treeRand() * 4);
      for (let b = 0; b < rimBushCount; b++) {
        const ba = (b / rimBushCount) * Math.PI * 2 + treeRand() * 0.5;
        const br = isl.radius * (0.92 + treeRand() * 0.12);
        const bs = 2.6 + treeRand() * 2.8;
        canopyTransforms.push({
          x: isl.x + Math.cos(ba) * br,
          y: isl.topY - 1.2 - treeRand() * 3.8,
          z: isl.z + Math.sin(ba) * br,
          sx: bs * 1.15,
          sy: bs * 0.65,
          sz: bs * 1.15,
          ry: treeRand() * Math.PI * 2,
          colIdx: Math.floor(treeRand() * junglePalette.length)
        });
      }

      // 3) Adanın altından boşluğa sarkan uzun kök & sarmaşık saçakları
      const rootCount = 4 + Math.floor(treeRand() * 4);
      for (let r = 0; r < rootCount; r++) {
        const ra = treeRand() * Math.PI * 2;
        const rr = isl.radius * (0.14 + treeRand() * 0.52);
        const len = 16.0 + treeRand() * 38.0;
        const attachY = isl.topY - visualDepth * (0.48 + treeRand() * 0.42);
        rootHangTransforms.push({
          x: isl.x + Math.cos(ra) * rr,
          y: attachY - len * 0.5,
          z: isl.z + Math.sin(ra) * rr,
          sx: 0.75 + treeRand() * 1.15,
          sy: len,
          sz: 0.75 + treeRand() * 1.15,
          rx: (treeRand() - 0.5) * 0.12,
          ry: treeRand() * Math.PI * 2,
          rz: (treeRand() - 0.5) * 0.12
        });
      }
    }
  });

  if (lushTopList.length > 0) {
    const lushTopInst = new THREE.InstancedMesh(islandTopGeo, lushTopMat, lushTopList.length);
    lushTopList.forEach((isl, idx) => {
      dummy.position.set(isl.x, isl.topY - 1.55, isl.z);
      dummy.rotation.set(0, isl.rotY, 0);
      dummy.scale.set(isl.radius, 1.0, isl.radius);
      dummy.updateMatrix();
      lushTopInst.setMatrixAt(idx, dummy.matrix);
    });
    lushTopInst.instanceMatrix.needsUpdate = true;
    root.add(lushTopInst);
  }

  if (barrenTopList.length > 0) {
    const barrenTopInst = new THREE.InstancedMesh(islandTopGeo, saturnTopMat, barrenTopList.length);
    barrenTopList.forEach((isl, idx) => {
      dummy.position.set(isl.x, isl.topY - 1.55, isl.z);
      dummy.rotation.set(0, isl.rotY, 0);
      dummy.scale.set(isl.radius, 1.0, isl.radius);
      dummy.updateMatrix();
      barrenTopInst.setMatrixAt(idx, dummy.matrix);
    });
    barrenTopInst.instanceMatrix.needsUpdate = true;
    root.add(barrenTopInst);
  }

  lushUnderBuckets.forEach((bucket, bIdx) => {
    if (bucket.length === 0) return;
    const inst = new THREE.InstancedMesh(skyIslandUnderGeos[bIdx], skyIslandCliffMat, bucket.length);
    bucket.forEach(({ isl, visualDepth }, idx) => {
      dummy.position.set(isl.x, isl.topY - 2.6, isl.z);
      dummy.rotation.set(0, isl.rotY, 0);
      dummy.scale.set(isl.radius * 0.99, visualDepth, isl.radius * 0.99);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  });

  if (barrenUnderList.length > 0) {
    const barrenUnderInst = new THREE.InstancedMesh(skyIslandUnderGeos[0], saturnAsteroidMat, barrenUnderList.length);
    barrenUnderList.forEach(({ isl, visualDepth }, idx) => {
      dummy.position.set(isl.x, isl.topY - 2.6, isl.z);
      dummy.rotation.set(0, isl.rotY, 0);
      dummy.scale.set(isl.radius * 0.99, visualDepth, isl.radius * 0.99);
      dummy.updateMatrix();
      barrenUnderInst.setMatrixAt(idx, dummy.matrix);
    });
    barrenUnderInst.instanceMatrix.needsUpdate = true;
    root.add(barrenUnderInst);
  }

  // Dekoratif kayaları ayır: Orta kuşak yosunlu Sky Island parçaları vs Yüksek dağ geçiş kayaları & Satürn asteroitleri
  const decoRockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  disposableGeos.push(decoRockGeo);
  const saturnDecoList = [];
  const lushDecoList = [];
  decorativeRocks.forEach((dr) => {
    if (!dr.forceAsteroid && (dr.lush || dr.y < 765.0)) lushDecoList.push(dr);
    else saturnDecoList.push(dr);
  });

  // Dağ yamacındaki üst boşluğu (y = 615m – 835m) kırıp derinleştiren çıkıntılı uçurum kaya dişleri / rafları
  {
    const cragRand = mulberry32(84217);
    const cragTransforms = [];
    for (let i = 0; i < 42; i++) {
      const y = 618.0 + cragRand() * 212.0;
      const ang = (i / 42) * Math.PI * 2 + (cragRand() - 0.5) * 0.14;
      const mR = approxMountainRadiusAtY(y);
      const cx = Math.cos(ang) * (mR - 2.0);
      const cz = Math.sin(ang) * (mR - 2.0);
      if (cx < -205.0 && y > 745.0 && y < 875.0 && Math.abs(cz - UPPER_CAVE.mouthZ) < 95.0) continue;
      const sx = 12.0 + cragRand() * 14.0;
      const sy = 5.5 + cragRand() * 8.5;
      const sz = 10.0 + cragRand() * 13.0;
      cragTransforms.push({
        x: cx + Math.cos(ang) * (sx * 0.35),
        y,
        z: cz + Math.sin(ang) * (sx * 0.35),
        sx,
        sy,
        sz,
        rx: (cragRand() - 0.5) * 0.35,
        ry: ang + cragRand() * 0.8,
        rz: (cragRand() - 0.5) * 0.35
      });
    }
    if (cragTransforms.length > 0) {
      const wallCragInst = new THREE.InstancedMesh(decoRockGeo, saturnAsteroidMat, cragTransforms.length);
      cragTransforms.forEach((cr, idx) => {
        dummy.position.set(cr.x, cr.y, cr.z);
        dummy.rotation.set(cr.rx, cr.ry, cr.rz);
        dummy.scale.set(cr.sx, cr.sy, cr.sz);
        dummy.updateMatrix();
        wallCragInst.setMatrixAt(idx, dummy.matrix);
      });
      wallCragInst.instanceMatrix.needsUpdate = true;
      root.add(wallCragInst);
    }
  }

  // Satürn halkası asteroitleri (tumblingDecoItems bu instanced mesh üzerinde döner)
  const decoInst = new THREE.InstancedMesh(decoRockGeo, saturnAsteroidMat, Math.max(1, saturnDecoList.length));
  const tumblingDecoItems = [];
  const tumbleRand = mulberry32(66191);
  if (saturnDecoList.length === 0) {
    decoInst.count = 0;
  } else {
    saturnDecoList.forEach((dr, idx) => {
      dummy.position.set(dr.x, dr.y, dr.z);
      dummy.rotation.set(dr.rotX || 0.2, dr.rotY, dr.rotZ || 0.15);
      dummy.scale.set(dr.radius * (dr.sx || 1.0), dr.depth * 0.65, dr.radius * (dr.sz || 1.0));
      dummy.updateMatrix();
      decoInst.setMatrixAt(idx, dummy.matrix);
      if (dr.y > 760.0) {
        tumblingDecoItems.push({
          idx,
          dr,
          sx: dr.radius * (dr.sx || 1.0),
          sy: dr.depth * 0.65,
          sz: dr.radius * (dr.sz || 1.0),
          spinX: (tumbleRand() - 0.5) * 0.26,
          spinY: (tumbleRand() - 0.5) * 0.34,
          spinZ: (tumbleRand() - 0.5) * 0.22
        });
      }
    });
  }
  decoInst.instanceMatrix.needsUpdate = true;
  root.add(decoInst);

  // Orta kuşak Avatar yosunlu uçan kaya adacıkları (dikey uzatılmış uçurum parçaları + üst yeşil örtü + sarkan kök)
  if (lushDecoList.length > 0) {
    const lushDecoInst = new THREE.InstancedMesh(decoRockGeo, skyIslandCliffMat, lushDecoList.length);
    lushDecoList.forEach((dr, idx) => {
      dummy.position.set(dr.x, dr.y, dr.z);
      dummy.rotation.set((dr.rotX || 0) * 0.25, dr.rotY, (dr.rotZ || 0) * 0.25);
      dummy.scale.set(dr.radius * (dr.sx || 1.0), dr.depth * 0.92, dr.radius * (dr.sz || 1.0));
      dummy.updateMatrix();
      lushDecoInst.setMatrixAt(idx, dummy.matrix);

      if (dr.lush) {
        // Üstüne yumuşak orman çalısı örtüsü ekle
        canopyTransforms.push({
          x: dr.x,
          y: dr.y + dr.depth * 0.66,
          z: dr.z,
          sx: dr.radius * 0.88,
          sy: dr.radius * 0.52,
          sz: dr.radius * 0.88,
          ry: dr.rotY,
          colIdx: idx % junglePalette.length
        });
        if (dr.radius > 7.2) {
          const rLen = 10.0 + (idx % 5) * 4.5;
          rootHangTransforms.push({
            x: dr.x,
            y: dr.y - dr.depth * 0.72 - rLen * 0.5,
            z: dr.z,
            sx: 0.55,
            sy: rLen,
            sz: 0.55,
            rx: 0.04,
            ry: dr.rotY,
            rz: -0.04
          });
        }
      }
    });
    lushDecoInst.instanceMatrix.needsUpdate = true;
    root.add(lushDecoInst);
  }

  // --- 7A-HERO) GÖKYÜZÜ SIĞINAĞI: ORTASI GÖLLÜ DEV AVATAR ADASI + 2 İNCE ŞELALELİ BESLEYİCİ ADA ---
  {
    const gl = GRAND_LAKE_ISLAND;
    const grandGrp = new THREE.Group();
    grandGrp.position.set(gl.cx, gl.topY, gl.cz);
    grandGrp.rotation.y = gl.rotY;
    root.add(grandGrp);

    // 1) Göl çukuru oyulmuş + sağ tarafı geniş yeşil çimenlikli üst ada yüzeyi (kuş bakışı taslağa birebir!)
    const gRadSegs = 48;
    const gRingSegs = 18;
    const deckPos = [];
    const deckCols = [];
    const deckIdx = [];
    const colMeadow = new THREE.Color(0x326f2b);
    const colBank = new THREE.Color(0x275722);
    const colRimGrass = new THREE.Color(0x22491f);
    const colShore = new THREE.Color(0x8a7d61);
    const colShallowBed = new THREE.Color(0x29868a);
    const colDeepBed = new THREE.Color(0x104152);
    const tmpGC = new THREE.Color();

    function evalGrandOutline(ang) {
      const contour = 1.0 + Math.sin(ang * 2.0 + 0.45) * 0.065 + Math.cos(ang * 3.0 - 0.85) * 0.045;
      return { ox: Math.cos(ang) * gl.rx * contour, oz: Math.sin(ang) * gl.rz * contour };
    }

    for (let ri = 0; ri <= gRingSegs; ri++) {
      const u = ri / gRingSegs;
      for (let si = 0; si <= gRadSegs; si++) {
        const ang = (si / gRadSegs) * Math.PI * 2;
        const out = evalGrandOutline(ang);
        const lx = out.ox * u;
        const lz = out.oz * u;
        const lakeD = evalGrandIslandLakeDepth(lx, lz);
        let ly = 0.0;
        if (lakeD > 0.01) {
          ly = -0.25 - lakeD;
          const dNorm = THREE.MathUtils.clamp(lakeD / 2.65, 0.0, 1.0);
          if (dNorm < 0.28) {
            tmpGC.copy(colShore).lerp(colShallowBed, dNorm / 0.28);
          } else {
            tmpGC.copy(colShallowBed).lerp(colDeepBed, (dNorm - 0.28) / 0.72);
          }
        } else {
          // Dış orman kenarı hafif tepecikli, iç sağ çimenlik düz konulabilir, en dış dudak uçuruma yumuşak kıvrılır
          const rimLift = THREE.MathUtils.smoothstep(u, 0.72, 0.93) * 1.65 * (1.0 - THREE.MathUtils.smoothstep(u, 0.94, 1.0));
          const cliffDrop = THREE.MathUtils.smoothstep(u, 0.94, 1.0) * 3.4;
          const micro = Math.sin(lx * 0.09) * Math.cos(lz * 0.09) * 0.28 * (1.0 - THREE.MathUtils.smoothstep(u, 0.88, 1.0));
          ly = rimLift - cliffDrop + micro;
          const bankT = THREE.MathUtils.smoothstep(u, 0.58, 0.96);
          tmpGC.copy(colMeadow).lerp(colBank, bankT * 0.75).lerp(colRimGrass, THREE.MathUtils.smoothstep(u, 0.92, 1.0));
        }
        deckPos.push(lx, ly, lz);
        deckCols.push(tmpGC.r, tmpGC.g, tmpGC.b);
      }
    }
    const gStride = gRadSegs + 1;
    for (let ri = 0; ri < gRingSegs; ri++) {
      for (let si = 0; si < gRadSegs; si++) {
        const a = ri * gStride + si;
        const b = a + gStride;
        const c = b + 1;
        const d = a + 1;
        // ri === 0 merkez kutup noktasıdır: a ve d çakıştığı için sadece tek dejenere-olmayan üçgen ekle
        if (ri === 0) {
          deckIdx.push(a, c, b);
        } else {
          deckIdx.push(a, d, b, d, c, b);
        }
      }
    }
    const grandDeckGeo = new THREE.BufferGeometry();
    grandDeckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
    grandDeckGeo.setAttribute('color', new THREE.Float32BufferAttribute(deckCols, 3));
    grandDeckGeo.setIndex(deckIdx);
    const grandDeckFlat = grandDeckGeo.toNonIndexed();
    grandDeckFlat.computeVertexNormals();
    grandDeckGeo.dispose();

    const grandDeckMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true
    });
    patchTriplanarRockDetail(grandDeckMat, {
      rockStyle: 2,
      scale: 0.095,
      normalStrength: 0.42,
      roughVariance: 0.14,
      colorStrength: 0.14,
      mossStrength: 0.22
    });
    grandGrp.add(new THREE.Mesh(grandDeckFlat, grandDeckMat));
    disposableGeos.push(grandDeckFlat);
    disposableMats.push(grandDeckMat);

    // 2) Heybetli Avatar uçurum altı (98m derinlikte yontulmuş eliptik kaya kütlesi)
    const uRad = 24;
    const uRings = 8;
    const uPos = [];
    const uIdx = [];
    for (let ri = 0; ri <= uRings; ri++) {
      const t = ri / uRings;
      const ly = -2.8 - t * gl.depth;
      const scaleProfile =
        t < 0.36
          ? 1.0 - t * 0.14 + Math.sin(t * 9.0 + 1.2) * 0.045
          : Math.max(0.06, Math.pow(1.0 - (t - 0.36) / 0.64, 0.80) * 0.94);
      for (let si = 0; si < uRad; si++) {
        const ang = (si / uRad) * Math.PI * 2;
        const out = evalGrandOutline(ang);
        const rib =
          t < 0.05
            ? 0.0
            : Math.sin(ang * 5.0 + 1.7) * 0.09 + Math.cos(ang * 8.0 + t * 2.5) * 0.055;
        const mult = Math.max(0.05, scaleProfile * (1.0 + rib));
        uPos.push(out.ox * mult, ly, out.oz * mult);
      }
    }
    const uTipIdx = (uRings + 1) * uRad;
    uPos.push(-6.0, -2.8 - gl.depth - 9.0, 2.0);
    for (let ri = 0; ri < uRings; ri++) {
      for (let si = 0; si < uRad; si++) {
        const nSi = (si + 1) % uRad;
        const a = ri * uRad + si;
        const b = ri * uRad + nSi;
        const c = (ri + 1) * uRad + si;
        const d = (ri + 1) * uRad + nSi;
        uIdx.push(a, b, c, b, d, c);
      }
    }
    const uLastRing = uRings * uRad;
    for (let si = 0; si < uRad; si++) {
      const nSi = (si + 1) % uRad;
      uIdx.push(uLastRing + si, uLastRing + nSi, uTipIdx);
    }
    const grandUnderGeo = new THREE.BufferGeometry();
    grandUnderGeo.setAttribute('position', new THREE.Float32BufferAttribute(uPos, 3));
    grandUnderGeo.setIndex(uIdx);
    const grandUnderFlat = grandUnderGeo.toNonIndexed();
    grandUnderFlat.computeVertexNormals();
    grandUnderGeo.dispose();
    grandGrp.add(new THREE.Mesh(grandUnderFlat, skyIslandCliffMat));
    disposableGeos.push(grandUnderFlat);

    // 3) Açık gökyüzü yansımalı berrak turkuaz göl yüzeyi + 2 şelale düşüş halkası
    const lRad = 36;
    const lakePos = [gl.lakeCx, gl.waterY - gl.topY, gl.lakeCz];
    const lakeUv = [0.5, 0.5];
    const lakeIdx = [];
    for (let si = 0; si <= lRad; si++) {
      const ang = (si / lRad) * Math.PI * 2;
      const shoreWave = 1.0 + Math.sin(ang * 2.0 - 0.5) * 0.075 + Math.cos(ang * 3.0 + 1.1) * 0.055;
      const px = gl.lakeCx + Math.cos(ang) * gl.lakeRx * shoreWave * 1.03;
      const pz = gl.lakeCz + Math.sin(ang) * gl.lakeRz * shoreWave * 1.03;
      lakePos.push(px, gl.waterY - gl.topY, pz);
      lakeUv.push(0.5 + Math.cos(ang) * 0.5, 0.5 + Math.sin(ang) * 0.5);
      if (si > 0) lakeIdx.push(0, si + 1, si);
    }
    const skyLakeGeo = new THREE.BufferGeometry();
    skyLakeGeo.setAttribute('position', new THREE.Float32BufferAttribute(lakePos, 3));
    skyLakeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lakeUv, 2));
    skyLakeGeo.setIndex(lakeIdx);
    skyLakeGeo.computeVertexNormals();

    const sp0 = gl.feeders[0];
    const sp1 = gl.feeders[1];
    const skyLakeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: caveWaterShared.uTime,
        uFogColor: caveWaterShared.uFogColor,
        uFogDensity: caveWaterShared.uFogDensity,
        uSunDir: { value: mountainSunDir.clone() },
        uSplashA: { value: new THREE.Vector2(sp0.spoutX, sp0.spoutZ) },
        uSplashB: { value: new THREE.Vector2(sp1.spoutX, sp1.spoutZ) }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uSunDir;
        uniform vec2 uSplashA;
        uniform vec2 uSplashB;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        varying float vFogDepth;

        float h21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float n2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
            mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float rNorm = clamp(length((vUv - 0.5) * 2.0), 0.0, 1.0);

          float wA = n2(p * 0.14 + vec2(uTime * 0.36, -uTime * 0.24));
          float wB = n2(p * 0.28 + vec2(-uTime * 0.30, uTime * 0.34));

          // 2 ince şelalenin göle düştüğü noktalarda zarif eşmerkezli su halkaları
          float dA = length(p - uSplashA);
          float dB = length(p - uSplashB);
          float ringA = smoothstep(0.60, 0.98, sin(dA * 0.85 - uTime * 4.0)) * exp(-dA * 0.085) * 0.45 + exp(-dA * 0.22) * 0.65;
          float ringB = smoothstep(0.62, 0.98, sin(dB * 0.95 - uTime * 4.5)) * exp(-dB * 0.105) * 0.38 + exp(-dB * 0.26) * 0.55;
          float splashFoam = clamp(ringA + ringB, 0.0, 0.88);

          vec3 N = normalize(vec3((wA - 0.5) * 0.18 + (wB - 0.5) * 0.12, 1.0, (wB - 0.5) * 0.18 - (wA - 0.5) * 0.12));
          vec3 viewDiff = cameraPosition - vWorldPos;
          vec3 V = viewDiff / max(length(viewDiff), 0.0001);
          float NdotV = clamp(dot(N, V), 0.0, 0.9999);
          float fresnel = 0.06 + 0.72 * pow(max(1.0 - NdotV, 0.0001), 3.4);

          // Açık mavi-turkuaz berrak gökyüzü gölü + güneş pırıltısı
          vec3 deepCol = vec3(0.05, 0.42, 0.74);
          vec3 shallowCol = vec3(0.16, 0.72, 0.84);
          vec3 skyRefl = vec3(0.58, 0.82, 0.98);
          vec3 baseCol = mix(deepCol, shallowCol, smoothstep(0.42, 0.96, rNorm));
          vec3 col = mix(baseCol, skyRefl, fresnel * 0.54);

          vec3 halfSum = normalize(uSunDir) + V;
          vec3 H = halfSum / max(length(halfSum), 0.0001);
          float spec = pow(max(dot(N, H), 0.0001), 96.0) * 0.65;
          col += vec3(1.0, 0.95, 0.84) * spec;

          float shoreFoam = smoothstep(0.84, 0.98, rNorm) * smoothstep(0.35, 0.78, wB) * 0.32;
          col = mix(col, vec3(0.88, 0.97, 1.0), clamp(splashFoam + shoreFoam, 0.0, 0.9));

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          float alpha = mix(0.82, 0.56, smoothstep(0.76, 1.0, rNorm));
          gl_FragColor = vec4(col, clamp(alpha + splashFoam * 0.16, 0.0, 0.96));
        }
      `
    });
    const skyLakeMesh = new THREE.Mesh(skyLakeGeo, skyLakeMat);
    skyLakeMesh.renderOrder = 2;
    grandGrp.add(skyLakeMesh);
    disposableGeos.push(skyLakeGeo);
    disposableMats.push(skyLakeMat);

    // 4) Taslaktaki kuş bakışı ağaç dağılımı: gölün ve sağdaki açık çimenliğin etrafını saran sık çevre ormanı!
    const gTreeRand = mulberry32(30917);
    const grandTreeCount = 38;
    for (let t = 0; t < grandTreeCount; t++) {
      const ta = (t / grandTreeCount) * Math.PI * 2 + (gTreeRand() - 0.5) * 0.16;
      const out = evalGrandOutline(ta);
      // Sağdaki açık çimenlik bölgesinde (lx > 16) ağaçları biraz daha dış kenara çekerek iniş meydanını açık bırak
      const isRightMeadow = Math.cos(ta) > 0.35 && Math.abs(Math.sin(ta)) < 0.65;
      const radFrac = isRightMeadow ? 0.80 + gTreeRand() * 0.13 : 0.72 + gTreeRand() * 0.20;
      const lx = out.ox * radFrac;
      const lz = out.oz * radFrac;
      // Göle veya göl kıyısına çok yaklaşan ağacı dışarı it
      if (evalGrandIslandLakeDepth(lx, lz) > 0.01) continue;
      if (evalGrandIslandLakeDepth(lx * 0.92, lz * 0.92) > 1.8) continue;

      const wp = gl.localToWorld(lx, 0.6, lz);
      const trunkH = 3.8 + gTreeRand() * 5.2;
      const leanX = (gTreeRand() - 0.5) * 0.24;
      const leanZ = (gTreeRand() - 0.5) * 0.24;
      trunkTransforms.push({
        x: wp.x,
        y: wp.y + trunkH * 0.45,
        z: wp.z,
        sx: 1.15 + gTreeRand() * 0.7,
        sy: trunkH,
        sz: 1.15 + gTreeRand() * 0.7,
        rx: leanZ,
        ry: gTreeRand() * Math.PI * 2,
        rz: -leanX
      });
      const crownR = 3.2 + gTreeRand() * 3.4;
      canopyTransforms.push({
        x: wp.x,
        y: wp.y + trunkH + crownR * 0.32,
        z: wp.z,
        sx: crownR * 1.1,
        sy: crownR * 0.78,
        sz: crownR * 1.1,
        ry: gTreeRand() * Math.PI * 2,
        colIdx: Math.floor(gTreeRand() * junglePalette.length)
      });
      if (gTreeRand() > 0.28) {
        const subA = gTreeRand() * Math.PI * 2;
        canopyTransforms.push({
          x: wp.x + Math.cos(subA) * crownR * 0.55,
          y: wp.y + trunkH + crownR * 0.1,
          z: wp.z + Math.sin(subA) * crownR * 0.55,
          sx: crownR * 0.78,
          sy: crownR * 0.6,
          sz: crownR * 0.78,
          ry: gTreeRand() * Math.PI * 2,
          colIdx: Math.floor(gTreeRand() * junglePalette.length)
        });
      }
    }

    // Büyük adanın uçurum kenar çalıları ve altından sarkan uzun kök saçakları
    for (let b = 0; b < 20; b++) {
      const ba = (b / 20) * Math.PI * 2 + gTreeRand() * 0.25;
      const out = evalGrandOutline(ba);
      const wp = gl.localToWorld(out.ox * 0.98, -1.8 - gTreeRand() * 3.2, out.oz * 0.98);
      const bs = 3.2 + gTreeRand() * 3.2;
      canopyTransforms.push({
        x: wp.x,
        y: wp.y,
        z: wp.z,
        sx: bs * 1.2,
        sy: bs * 0.65,
        sz: bs * 1.2,
        ry: gTreeRand() * Math.PI * 2,
        colIdx: Math.floor(gTreeRand() * junglePalette.length)
      });
    }
    for (let r = 0; r < 16; r++) {
      const ra = gTreeRand() * Math.PI * 2;
      const out = evalGrandOutline(ra);
      const frac = 0.18 + gTreeRand() * 0.48;
      const len = 24.0 + gTreeRand() * 48.0;
      const wp = gl.localToWorld(out.ox * frac, -gl.depth * (0.45 + gTreeRand() * 0.42), out.oz * frac);
      rootHangTransforms.push({
        x: wp.x,
        y: wp.y - len * 0.5,
        z: wp.z,
        sx: 1.0 + gTreeRand() * 1.35,
        sy: len,
        sz: 1.0 + gTreeRand() * 1.35,
        rx: (gTreeRand() - 0.5) * 0.1,
        ry: gTreeRand() * Math.PI * 2,
        rz: (gTreeRand() - 0.5) * 0.1
      });
    }

    // 5) Göle üstten çok ince, zarif şelale akıtan 2 küçük besleyici ada!
    const delicateWfMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: caveWaterShared.uTime,
        uMap: { value: waterfallTex },
        uFogColor: caveWaterShared.uFogColor,
        uFogDensity: caveWaterShared.uFogDensity
      },
      vertexShader: `
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uMap;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          // Çok ince, hafif ve zarif su tülü ("zayıf ama belirgin şelale")
          float s1 = texture2D(uMap, vec2(vUv.x, vUv.y * 3.0 + uTime * 0.85)).a;
          float s2 = texture2D(uMap, vec2(vUv.x * 1.3 + 0.15, vUv.y * 5.0 + uTime * 1.25)).a;
          float wisps = clamp(s1 * 0.65 + s2 * 0.55, 0.0, 1.0);
          // Kenarlardan ve en üst/alt ucundan yumuşak incelme (NaN korumalı clamp)
          float edgeSoft = clamp(sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265), 0.0, 1.0);
          float topFade = smoothstep(1.0, 0.90, vUv.y);
          float botFade = smoothstep(0.0, 0.08, vUv.y);
          float alpha = wisps * pow(max(edgeSoft, 0.0001), 0.85) * topFade * botFade * 0.58;
          vec3 col = mix(vec3(0.68, 0.90, 0.98), vec3(0.95, 0.99, 1.0), wisps * 0.65);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor * 0.72, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    disposableMats.push(delicateWfMat);

    const springPoolGeo = new THREE.CircleGeometry(4.4, 14);
    springPoolGeo.rotateX(-Math.PI / 2);
    disposableGeos.push(springPoolGeo);

    gl.feeders.forEach((f, fIdx) => {
      const fGrp = new THREE.Group();
      fGrp.position.set(f.x, f.topY, f.z);
      fGrp.rotation.y = f.rotY;

      const fTop = new THREE.Mesh(islandTopGeo, lushTopMat);
      fTop.scale.set(f.radius, 0.9, f.radius);
      fTop.position.y = -1.4;
      fGrp.add(fTop);

      const fUnder = new THREE.Mesh(skyIslandUnderGeos[(fIdx + 1) % skyIslandUnderGeos.length], skyIslandCliffMat);
      fUnder.scale.set(f.radius * 0.98, f.depth * 1.38, f.radius * 0.98);
      fUnder.position.y = -2.3;
      fGrp.add(fUnder);
      root.add(fGrp);

      // Besleyici adanın üstüne minik kaynak havuzu + 4 küçük orman ağacı + sarkan kökler
      const poolMesh = new THREE.Mesh(springPoolGeo, skyLakeMat);
      poolMesh.position.set(
        THREE.MathUtils.lerp(f.x, f.spoutX, 0.58),
        f.topY + 0.15,
        THREE.MathUtils.lerp(f.z, f.spoutZ, 0.58)
      );
      poolMesh.scale.setScalar(fIdx === 0 ? 1.0 : 0.78);
      root.add(poolMesh);

      for (let t = 0; t < 4; t++) {
        const ta = (t / 4) * Math.PI * 2 + fIdx * 0.7;
        const tr = f.radius * 0.56;
        const tx = f.x + Math.cos(ta) * tr;
        const tz = f.z + Math.sin(ta) * tr;
        const th = 2.6 + gTreeRand() * 2.5;
        trunkTransforms.push({ x: tx, y: f.topY + th * 0.45, z: tz, sx: 0.85, sy: th, sz: 0.85, rx: 0.06, ry: ta, rz: -0.06 });
        const cr = 2.2 + gTreeRand() * 1.5;
        canopyTransforms.push({
          x: tx,
          y: f.topY + th + cr * 0.3,
          z: tz,
          sx: cr * 1.1,
          sy: cr * 0.75,
          sz: cr * 1.1,
          ry: ta,
          colIdx: (t + fIdx) % junglePalette.length
        });
      }
      for (let r = 0; r < 3; r++) {
        const ra = r * 2.1 + fIdx;
        const rLen = 12.0 + r * 5.0;
        rootHangTransforms.push({
          x: f.x + Math.cos(ra) * f.radius * 0.32,
          y: f.topY - f.depth * 0.9 - rLen * 0.5,
          z: f.z + Math.sin(ra) * f.radius * 0.32,
          sx: 0.55,
          sy: rLen,
          sz: 0.55,
          rx: 0.04,
          ry: ra,
          rz: -0.04
        });
      }

      // Çok ince, hafif şelale tülü (üst besleyici adanın kenarından göle doğru hafif kavisle akar)
      const dropH = f.spoutY - gl.waterY + 1.0;
      const topW = fIdx === 0 ? 1.55 : 1.15;
      const botW = fIdx === 0 ? 2.65 : 2.05;
      const wfGeo = new THREE.CylinderGeometry(topW, botW, dropH, 8, 10, true);
      const wpAttr = wfGeo.attributes.position;
      const outDirX = f.spoutX - f.x;
      const outDirZ = f.spoutZ - f.z;
      const outLen = Math.hypot(outDirX, outDirZ) || 1.0;
      const ux = outDirX / outLen;
      const uz = outDirZ / outLen;
      for (let vi = 0; vi < wpAttr.count; vi++) {
        const vy = wpAttr.getY(vi);
        const fallT = THREE.MathUtils.clamp((dropH * 0.5 - vy) / dropH, 0.0, 1.0);
        // Suyun kayadan dışa hafifçe sıçrayıp yerçekimiyle dik inmesi
        const arc = Math.sin(Math.min(1.0, fallT * 1.4) * Math.PI * 0.5) * 2.4;
        wpAttr.setX(vi, wpAttr.getX(vi) + ux * arc);
        wpAttr.setZ(vi, wpAttr.getZ(vi) + uz * arc);
      }
      wfGeo.computeVertexNormals();
      const wfMesh = new THREE.Mesh(wfGeo, delicateWfMat);
      wfMesh.position.set(f.spoutX, (f.spoutY + gl.waterY) * 0.5, f.spoutZ);
      wfMesh.renderOrder = 3;
      root.add(wfMesh);
      disposableGeos.push(wfGeo);
    });
  }

  // Ağaç gövdeleri, orman taçları ve sarkan kök InstancedMesh'leri
  if (trunkTransforms.length > 0) {
    const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, trunkTransforms.length);
    trunkTransforms.forEach((tr, idx) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(tr.rx, tr.ry, tr.rz);
      dummy.scale.set(tr.sx, tr.sy, tr.sz);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    root.add(trunkInst);
  }

  if (canopyTransforms.length > 0) {
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, canopyTransforms.length);
    canopyTransforms.forEach((cn, idx) => {
      dummy.position.set(cn.x, cn.y, cn.z);
      dummy.rotation.set(0, cn.ry, 0);
      dummy.scale.set(cn.sx, cn.sy, cn.sz);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(idx, dummy.matrix);
      canopyInst.setColorAt(idx, junglePalette[cn.colIdx]);
    });
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    root.add(canopyInst);
  }

  if (rootHangTransforms.length > 0) {
    const rootHangInst = new THREE.InstancedMesh(underRootGeo, vineWoodMat, rootHangTransforms.length);
    rootHangTransforms.forEach((rh, idx) => {
      dummy.position.set(rh.x, rh.y, rh.z);
      dummy.rotation.set(rh.rx, rh.ry, rh.rz);
      dummy.scale.set(rh.sx, rh.sy, rh.sz);
      dummy.updateMatrix();
      rootHangInst.setMatrixAt(idx, dummy.matrix);
    });
    rootHangInst.instanceMatrix.needsUpdate = true;
    root.add(rootHangInst);
  }

  // --- 7B) AVATAR SARMAŞIK AĞLARI: Komşu Uçan Adaları Birbirine Bağlayan Sarkan Doğal Sarmaşıklar (1 Draw Call!) ---
  {
    const vinePositions = [];
    const vineIndices = [];
    const vineLeafItems = [];
    const vineRand = mulberry32(73913);
    const vStart = new THREE.Vector3();
    const vEnd = new THREE.Vector3();
    const vP = new THREE.Vector3();
    const vNext = new THREE.Vector3();
    const vTan = new THREE.Vector3();
    const vSide = new THREE.Vector3();
    const vBinorm = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);

    function appendCatenaryVine(pA, pB, thickness, sagAmount, swayAmp, swayPhase) {
      const segs = 12;
      const sides = 4;
      const baseVert = vinePositions.length / 3;

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const arch = 4.0 * t * (1.0 - t);
        vP.lerpVectors(pA, pB, t);
        vP.y -= arch * sagAmount;

        // Hafif doğal organik kıvrım
        const sway = Math.sin(t * Math.PI * 2.0 + swayPhase) * swayAmp * arch;
        vTan.subVectors(pB, pA).normalize();
        vSide.crossVectors(vTan, worldUp);
        if (vSide.lengthSq() < 0.001) vSide.set(1, 0, 0);
        else vSide.normalize();
        vP.addScaledVector(vSide, sway);

        // İleri teğet hesabı
        const tN = Math.min(1.0, t + 0.04);
        const archN = 4.0 * tN * (1.0 - tN);
        vNext.lerpVectors(pA, pB, tN);
        vNext.y -= archN * sagAmount;
        vNext.addScaledVector(vSide, Math.sin(tN * Math.PI * 2.0 + swayPhase) * swayAmp * archN);
        if (i < segs) vTan.subVectors(vNext, vP).normalize();

        vBinorm.crossVectors(vSide, vTan).normalize();
        // Uçlara yakın hafif kalın (kök tutunması), ortada zarif ince
        const rad = thickness * (0.72 + (1.0 - arch) * 0.55);

        for (let s = 0; s < sides; s++) {
          const ang = (s / sides) * Math.PI * 2 + t * 1.4;
          const ca = Math.cos(ang) * rad;
          const sa = Math.sin(ang) * rad;
          vinePositions.push(
            vP.x + vSide.x * ca + vBinorm.x * sa,
            vP.y + vSide.y * ca + vBinorm.y * sa,
            vP.z + vSide.z * ca + vBinorm.z * sa
          );
        }

        // Sarmaşık boyunca yaprak tutamları serp
        if (i >= 1 && i <= segs - 1 && (i % 2 === 1 || vineRand() > 0.55)) {
          vineLeafItems.push({
            x: vP.x + (vineRand() - 0.5) * 1.2,
            y: vP.y - 0.4 - vineRand() * 1.1,
            z: vP.z + (vineRand() - 0.5) * 1.2,
            s: 1.05 + vineRand() * 1.55,
            ry: vineRand() * Math.PI * 2,
            colIdx: Math.floor(vineRand() * junglePalette.length)
          });
        }
      }

      for (let i = 0; i < segs; i++) {
        for (let s = 0; s < sides; s++) {
          const ns = (s + 1) % sides;
          const a = baseVert + i * sides + s;
          const b = baseVert + i * sides + ns;
          const c = baseVert + (i + 1) * sides + s;
          const d = baseVert + (i + 1) * sides + ns;
          vineIndices.push(a, c, b, b, c, d);
        }
      }
    }

    const lushLandables = landableIslands.filter((isl) => isl.lush);
    // Göllü Büyük Sığınak Adası'nı da komşu Avatar adalarına sarmaşıklarla bağla!
    lushLandables.push({
      x: GRAND_LAKE_ISLAND.cx,
      y: GRAND_LAKE_ISLAND.topY,
      z: GRAND_LAKE_ISLAND.cz,
      topY: GRAND_LAKE_ISLAND.topY,
      radius: 72.0,
      depth: GRAND_LAKE_ISLAND.depth,
      lush: true
    });
    // Besleyici 2 küçük şelale adasını da zarif sarmaşıklarla Büyük Göl Adası'na bağla
    GRAND_LAKE_ISLAND.feeders.forEach((f) => {
      const targetAnchor = GRAND_LAKE_ISLAND.localToWorld(
        f.idx === 0 ? -62.0 : 4.0,
        -6.0,
        f.idx === 0 ? -32.0 : -46.0
      );
      vStart.set(f.x, f.topY - 8.0, f.z);
      vEnd.set(targetAnchor.x, targetAnchor.y, targetAnchor.z);
      const span = vStart.distanceTo(vEnd);
      appendCatenaryVine(vStart, vEnd, 0.36, span * 0.16, 2.0, f.idx * 2.1);
      vStart.set(f.x + 5.0, f.topY - 11.0, f.z - 4.0);
      vEnd.set(targetAnchor.x + 8.0, targetAnchor.y - 4.0, targetAnchor.z + 6.0);
      appendCatenaryVine(vStart, vEnd, 0.28, span * 0.22, 2.4, f.idx * 3.7 + 1.1);
    });
    const connectedPairs = new Set();

    // 1) Komşu konulabilir Sky Island'ları çoklu sarmaşık bağlarıyla birleştir
    for (let i = 0; i < lushLandables.length; i++) {
      const a = lushLandables[i];
      const candidates = [];
      for (let j = 0; j < lushLandables.length; j++) {
        if (i === j) continue;
        const b = lushLandables[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        const vert = Math.abs(a.y - b.y);
        if (dist > 55.0 && dist < 385.0 && vert < 155.0) {
          candidates.push({ idx: j, b, dist });
        }
      }
      candidates.sort((u, v) => u.dist - v.dist);
      const maxLinks = Math.min(3, candidates.length);
      for (let k = 0; k < maxLinks; k++) {
        const j = candidates[k].idx;
        const key = i < j ? `${i}_${j}` : `${j}_${i}`;
        if (connectedPairs.has(key)) continue;
        connectedPairs.add(key);

        const b = candidates[k].b;
        // Üst Mağara Batı giriş koridorunun önünden sarmaşık geçirme
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        const midZ = (a.z + b.z) * 0.5;
        if (midX < -225.0 && midY > 755.0 && midY < 870.0 && Math.abs(midZ - UPPER_CAVE.mouthZ) < 100.0) continue;

        const dirX = b.x - a.x;
        const dirZ = b.z - a.z;
        const hLen = Math.hypot(dirX, dirZ) || 1.0;
        const ux = dirX / hLen;
        const uz = dirZ / hLen;
        const px = -uz;
        const pz = ux;

        // Her ada çifti arasında 2-4 farklı sarkma derinliğinde doğal sarmaşık halatı
        const strandCount = candidates[k].dist < 220.0 ? 3 + (vineRand() > 0.5 ? 1 : 0) : 2;
        for (let st = 0; st < strandCount; st++) {
          const latA = (vineRand() - 0.5) * a.radius * 0.9;
          const latB = (vineRand() - 0.5) * b.radius * 0.9;
          const dropA = 2.5 + vineRand() * Math.min(a.depth * 0.72, 24.0);
          const dropB = 2.5 + vineRand() * Math.min(b.depth * 0.72, 24.0);

          vStart.set(a.x + ux * a.radius * 0.85 + px * latA, a.topY - dropA, a.z + uz * a.radius * 0.85 + pz * latA);
          vEnd.set(b.x - ux * b.radius * 0.85 + px * latB, b.topY - dropB, b.z - uz * b.radius * 0.85 + pz * latB);

          const span = vStart.distanceTo(vEnd);
          const sag = span * (0.14 + vineRand() * 0.16);
          const thick = 0.42 + vineRand() * 0.48;
          appendCatenaryVine(vStart, vEnd, thick, sag, 2.2 + vineRand() * 4.0, vineRand() * Math.PI * 2);
        }
      }
    }

    // 2) Yakındaki yosunlu büyük uçan kaya adacıklarını da en yakın Sky Island'a 1-2 sarmaşıkla bağla
    for (let i = 0; i < lushDecoList.length; i++) {
      const dr = lushDecoList[i];
      if (!dr.lush || dr.radius < 7.0) continue;
      let bestIsl = null;
      let bestD = 185.0;
      for (let j = 0; j < lushLandables.length; j++) {
        const isl = lushLandables[j];
        const d = Math.hypot(dr.x - isl.x, dr.y - isl.y, dr.z - isl.z);
        if (d > isl.radius + dr.radius + 14.0 && d < bestD && Math.abs(dr.y - isl.y) < 80.0) {
          bestD = d;
          bestIsl = isl;
        }
      }
      if (!bestIsl) continue;

      const ux = (bestIsl.x - dr.x) / bestD;
      const uz = (bestIsl.z - dr.z) / bestD;
      const strands = vineRand() > 0.45 ? 2 : 1;
      for (let st = 0; st < strands; st++) {
        vStart.set(dr.x + ux * dr.radius * 0.7, dr.y - vineRand() * dr.depth * 0.4, dr.z + uz * dr.radius * 0.7);
        vEnd.set(
          bestIsl.x - ux * bestIsl.radius * 0.85,
          bestIsl.topY - 3.0 - vineRand() * Math.min(bestIsl.depth * 0.65, 20.0),
          bestIsl.z - uz * bestIsl.radius * 0.85
        );
        const span = vStart.distanceTo(vEnd);
        appendCatenaryVine(vStart, vEnd, 0.34 + vineRand() * 0.32, span * (0.16 + vineRand() * 0.14), 2.5, vineRand() * 6.28);
      }
    }

    if (vineIndices.length > 0) {
      const vineBridgeGeo = new THREE.BufferGeometry();
      vineBridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(vinePositions, 3));
      vineBridgeGeo.setIndex(vineIndices);
      vineBridgeGeo.computeVertexNormals();
      const vineBridgeMesh = new THREE.Mesh(vineBridgeGeo, vineWoodMat);
      root.add(vineBridgeMesh);
      disposableGeos.push(vineBridgeGeo);
    }

    if (vineLeafItems.length > 0) {
      const vineLeafInst = new THREE.InstancedMesh(vineLeafGeo, vineLeafMat, vineLeafItems.length);
      vineLeafItems.forEach((lf, idx) => {
        dummy.position.set(lf.x, lf.y, lf.z);
        dummy.rotation.set(idx * 0.5, lf.ry, idx * 0.3);
        dummy.scale.set(lf.s * 1.15, lf.s * 0.75, lf.s * 1.15);
        dummy.updateMatrix();
        vineLeafInst.setMatrixAt(idx, dummy.matrix);
        vineLeafInst.setColorAt(idx, junglePalette[lf.colIdx]);
      });
      vineLeafInst.instanceMatrix.needsUpdate = true;
      if (vineLeafInst.instanceColor) vineLeafInst.instanceColor.needsUpdate = true;
      root.add(vineLeafInst);
    }
  }

  // Yüksek İrtifa Satürn Halkası Yörünge Tozu & Zirve Arenası Rüzgar Parçacıkları (GPU-Animasyonlu)
  const orbitalDustCount = 760;
  const oDustPos = new Float32Array(orbitalDustCount * 3);
  const oDustPhase = new Float32Array(orbitalDustCount);
  const oDustMode = new Float32Array(orbitalDustCount); // 0 = Satürn halkası buzul/mineral tozu, 1 = Zirve rüzgar tozu
  const oDustRand = mulberry32(48219);
  for (let i = 0; i < orbitalDustCount; i++) {
    if (i < 540) {
      const ang = oDustRand() * Math.PI * 2;
      const ringTiltY = Math.sin(ang + 0.65) * 22.0 + Math.cos(ang * 2.0 - 0.4) * 8.0;
      const y = THREE.MathUtils.clamp(888.0 + ringTiltY + (oDustRand() - 0.5) * 115.0, 805.0, 975.0);
      const mR = approxMountainRadiusAtY(y);
      const dist = mR + 55.0 + oDustRand() * 410.0;
      oDustPos[i * 3] = Math.cos(ang) * dist;
      oDustPos[i * 3 + 1] = y;
      oDustPos[i * 3 + 2] = Math.sin(ang) * dist;
      oDustMode[i] = 0.0;
    } else {
      const ang = oDustRand() * Math.PI * 2;
      const rad = Math.pow(oDustRand(), 0.6) * (MOUNTAIN_CONFIG.arenaFlatRadius + 32.0);
      oDustPos[i * 3] = Math.cos(ang) * rad;
      oDustPos[i * 3 + 1] = MOUNTAIN_CONFIG.arenaFloorY + 2.0 + oDustRand() * 54.0;
      oDustPos[i * 3 + 2] = Math.sin(ang) * rad;
      oDustMode[i] = 1.0;
    }
    oDustPhase[i] = oDustRand() * Math.PI * 2;
  }
  const orbitalDustGeo = new THREE.BufferGeometry();
  orbitalDustGeo.setAttribute('position', new THREE.BufferAttribute(oDustPos, 3));
  orbitalDustGeo.setAttribute('aPhase', new THREE.BufferAttribute(oDustPhase, 1));
  orbitalDustGeo.setAttribute('aMode', new THREE.BufferAttribute(oDustMode, 1));
  const orbitalDustUniforms = { uTime: { value: 0.0 } };
  const orbitalDustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: orbitalDustUniforms,
    vertexShader: `
      uniform float uTime;
      attribute float aPhase;
      attribute float aMode;
      varying float vAlpha;
      varying float vMode;
      void main() {
        vec3 p = position;
        if (aMode < 0.5) {
          // Satürn halkası yavaş yörüngesel dönüş
          float orbAng = uTime * 0.018;
          float ca = cos(orbAng);
          float sa = sin(orbAng);
          p.xz = mat2(ca, -sa, sa, ca) * p.xz;
          p.y += sin(uTime * 0.5 + aPhase * 5.0) * 2.2;
        } else {
          // Zirve arenası esintisi
          float wind = uTime * 0.45 + aPhase;
          p.x += sin(wind) * 10.0;
          p.z += cos(wind * 0.85) * 10.0;
          p.y += sin(uTime * 0.9 + aPhase * 4.0) * 2.5;
        }
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float distFade = 1.0 - smoothstep(260.0, 760.0, -mvPos.z);
        float glint = 0.52 + 0.48 * sin(uTime * 2.6 + aPhase * 11.0);
        vAlpha = distFade * glint * (aMode < 0.5 ? 0.62 : 0.48);
        vMode = aMode;
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((aMode < 0.5 ? 3.2 : 2.8) * (240.0 / max(-mvPos.z, 22.0)), 1.5, 8.0);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vMode;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = pow(1.0 - d, 2.1);
        vec3 col = mix(vec3(0.76, 0.90, 1.0), vec3(1.0, 0.86, 0.64), vMode);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `
  });
  const orbitalDustPoints = new THREE.Points(orbitalDustGeo, orbitalDustMat);
  orbitalDustPoints.frustumCulled = false;
  root.add(orbitalDustPoints);
  disposableGeos.push(orbitalDustGeo);
  disposableMats.push(orbitalDustMat);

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
    mistLayers.push({
      mesh,
      mat,
      idx,
      baseOpacity: ms.opacity,
      baseColor: new THREE.Color(ms.color),
      speed: (idx % 2 === 0 ? 1 : -1) * (0.006 + idx * 0.003)
    });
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

    // Göllü Büyük Sığınak Adası + 2 Besleyici Şelale Adası konma/yürüme yüzeyi (göl içi sığ->gövde derinliğinde yürünebilir!)
    {
      const gl = GRAND_LAKE_ISLAND;
      if (y >= gl.topY - 7.5 && gl.topY > bestH) {
        const { lx, lz } = worldToGrandIslandLocal(x, z);
        if (evalGrandIslandOuterNorm(lx, lz) <= 0.98) {
          const surfY = evalGrandIslandSurfaceY(lx, lz);
          if (y >= surfY - 4.0 && surfY > bestH) {
            bestH = surfY;
          }
        }
      }
      for (let i = 0; i < gl.feeders.length; i++) {
        const f = gl.feeders[i];
        const dx = x - f.x;
        const dz = z - f.z;
        if (dx * dx + dz * dz <= f.radius * f.radius && y >= f.topY - 3.2 && f.topY > bestH) {
          bestH = f.topY;
        }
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

    // 5B) Göllü Büyük Sığınak Adası & 2 Besleyici Şelale Adası katı hacmi
    {
      const gl = GRAND_LAKE_ISLAND;
      if (y <= gl.topY + pad && y >= gl.topY - gl.depth - pad) {
        const { lx, lz } = worldToGrandIslandLocal(x, z);
        const depthFrac = THREE.MathUtils.clamp((gl.topY - y) / gl.depth, 0, 1);
        const scaleLim = Math.max(0.12, 1.0 - depthFrac * 0.86);
        const norm = evalGrandIslandOuterNorm(lx / scaleLim, lz / scaleLim);
        if (norm <= 1.0 + pad / 72.0) {
          const surfY = evalGrandIslandSurfaceY(lx, lz);
          if (y <= surfY + pad) return true;
        }
      }
      for (let i = 0; i < gl.feeders.length; i++) {
        const f = gl.feeders[i];
        if (y <= f.topY + pad && y >= f.topY - f.depth - pad) {
          const depthFrac = THREE.MathUtils.clamp((f.topY - y) / f.depth, 0, 1);
          const rAtY = f.radius * (1.0 - depthFrac * 0.88) + pad;
          const dx = x - f.x;
          const dz = z - f.z;
          if (dx * dx + dz * dz <= rAtY * rAtY) return true;
        }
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
      // Yürünebilir/kayılabilir mağara tabanlarında (ör. sis altı pusu mağaraları) +0.1 yukarı itmesi yerine
      // taban hizasına yumuşak otur ki enterGroundContact otomatik kayma/konmayı algılasın!
      if (pos.y < surfY - 1.5 && caveSD > -radius) {
        computeCaveInwardNormal(pos.x, pos.y, pos.z, tmpNormal);
        const walkableCaveFloor = tmpNormal.y > 0.72 ? getCaveFloorIfInside(pos.x, pos.y, pos.z) : null;
        if (walkableCaveFloor !== null) {
          const minY = walkableCaveFloor + radius - 0.02;
          if (pos.y < minY) {
            pos.y = minY;
            if (vel.y < 0) vel.y = 0;
          }
        } else {
          const push = caveSD + radius + 0.1;
          pos.addScaledVector(tmpNormal, push);
          if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
        }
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

    // 3B) Göllü Büyük Sığınak Adası & 2 Besleyici Şelale Adası göl tabanı + alt gövde çarpışması
    {
      const gl = GRAND_LAKE_ISLAND;
      if (pos.y < gl.topY + radius && pos.y > gl.topY - gl.depth - radius) {
        const { lx, lz } = worldToGrandIslandLocal(pos.x, pos.z);
        const topNorm = evalGrandIslandOuterNorm(lx, lz);
        const surfY = evalGrandIslandSurfaceY(lx, lz);
        // Üst göl tabanı / çimenlik zemin koruması (uçuşta dalış yaparken adanın içine girmez ve kayarak konmayı tetikler!)
        if (topNorm <= 0.99 && pos.y >= surfY - 6.5 && pos.y < surfY + radius - 0.02) {
          pos.y = surfY + radius - 0.02;
          if (vel && vel.y < 0) vel.y = 0;
        } else if (pos.y < surfY - 0.8) {
          const depthFrac = THREE.MathUtils.clamp((gl.topY - pos.y) / gl.depth, 0, 1);
          const scaleLim = Math.max(0.12, 1.0 - depthFrac * 0.86);
          const norm = evalGrandIslandOuterNorm(lx / scaleLim, lz / scaleLim);
          const limit = 1.0 + radius / 70.0;
          if (norm < limit) {
            const dx = pos.x - gl.cx;
            const dz = pos.z - gl.cz;
            const dist = Math.max(0.001, Math.hypot(dx, dz));
            tmpNormal.set(dx / dist, -0.42, dz / dist).normalize();
            pos.addScaledVector(tmpNormal, (limit - norm) * 68.0 * scaleLim + 0.2);
            if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
          }
        }
      }
      for (let i = 0; i < gl.feeders.length; i++) {
        const f = gl.feeders[i];
        if (pos.y < f.topY - 0.6 && pos.y > f.topY - f.depth - radius) {
          const depthFrac = THREE.MathUtils.clamp((f.topY - pos.y) / f.depth, 0, 1);
          const rAtY = f.radius * (1.0 - depthFrac * 0.88) + radius;
          const dx = pos.x - f.x;
          const dz = pos.z - f.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < rAtY * rAtY) {
            const dist = Math.max(0.001, Math.sqrt(distSq));
            tmpNormal.set(dx / dist, -0.45, dz / dist).normalize();
            pos.addScaledVector(tmpNormal, rAtY - dist + 0.15);
            if (applySmoothGraze(vel, tmpNormal, speedScaleRef)) collided = true;
          }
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

  const cLowerZenith = new THREE.Color(0x323a48);
  const cLowerHorizon = new THREE.Color(0x7c4334);
  const cLowerBottom = new THREE.Color(0x381510);
  const cMidZenith = new THREE.Color(0x2268c4);
  const cMidHorizon = new THREE.Color(0xa6cff0);
  const cMidBottom = new THREE.Color(0x3a4a5e);
  const cSpaceZenith = new THREE.Color(0x02040d);
  const cSpaceHorizon = new THREE.Color(0x0a1a3d);
  const cSpaceBottom = new THREE.Color(0x040814);
  const cFogLower = new THREE.Color(0x523938);
  const cFogMist = new THREE.Color(0xd5e0ec);
  const cFogMid = new THREE.Color(0xa4cce9);
  const cFogSpace = new THREE.Color(0x08132b);
  const cFogCave = new THREE.Color(0x52687a);
  const cMistLavaTint = new THREE.Color(0xb8705e);
  const cMistSunTint = new THREE.Color(0xeef5fc);
  const cHemiSkyLower = new THREE.Color(0x9aa4b6);
  const cHemiGroundLower = new THREE.Color(0x6e2a18);
  const cHemiSkyMid = new THREE.Color(0xd6ebff);
  const cHemiGroundMid = new THREE.Color(0x465464);
  const cHemiSkySpace = new THREE.Color(0x6a8cc0);
  const cHemiGroundSpace = new THREE.Color(0x141d2e);
  const cHemiSkyCave = new THREE.Color(0x94b2cc);
  const cHemiGroundCave = new THREE.Color(0x4e6474);
  const tmpFogColor = new THREE.Color();
  let smoothCaveDepth = 0.0;
  const mountainAtmoState = {
    zone: 'lower',
    aerialStrength: 0.35,
    inCaveDepth: 0.0,
    spaceBlend: 0.0
  };

  let tumbleFrameToggle = 0;
  function update(dt, elapsed, cameraPos) {
    const camY = cameraPos ? cameraPos.y : 45.0;
    const camX = cameraPos ? cameraPos.x : 0.0;
    const camZ = cameraPos ? cameraPos.z : 760.0;

    if (cameraPos) {
      skyDome.position.copy(cameraPos);
      starField.position.copy(cameraPos);
    }

    // GLSL Akışkan magma, mağara suyu/şelale ve yükselen kor kıvılcımları güncellemesi
    lavaUniforms.uTime.value = elapsed;
    emberUniforms.uTime.value = elapsed;
    caveWaterShared.uTime.value = elapsed;
    emberPoints.visible = camY < 345.0;
    const nearCaves = camY > 335.0 && camY < 915.0 && Math.hypot(camX, camZ) < 560.0;
    caveSprayPoints.visible = nearCaves;
    caveSporePoints.visible = nearCaves;
    mossMat.emissiveIntensity = 0.56 + Math.sin(elapsed * 1.3) * 0.07;

    // Aşama 5 anıt ateş/kristal nabız animasyonu + Satürn halkası yerçekimsiz taş dönüşü & yüksek irtifa tozu
    skyUniforms.uTime.value = elapsed;
    starUniforms.uTime.value = elapsed;
    orbitalDustUniforms.uTime.value = elapsed;
    orbitalDustPoints.visible = camY > 475.0;
    mountainMonuments.update(elapsed);

    if (camY > 640.0 && camY < 1150.0 && tumblingDecoItems.length > 0 && (++tumbleFrameToggle & 1) === 0) {
      for (let i = 0; i < tumblingDecoItems.length; i++) {
        const it = tumblingDecoItems[i];
        dummy.position.set(it.dr.x, it.dr.y, it.dr.z);
        dummy.rotation.set(
          (it.dr.rotX || 0.2) + elapsed * it.spinX,
          it.dr.rotY + elapsed * it.spinY,
          (it.dr.rotZ || 0.15) + elapsed * it.spinZ
        );
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        decoInst.setMatrixAt(it.idx, dummy.matrix);
      }
      decoInst.instanceMatrix.needsUpdate = true;
    }

    const inMistFactor =
      THREE.MathUtils.smoothstep(camY, MOUNTAIN_CONFIG.mistMinY - 18.0, 315.0) *
      (1.0 - THREE.MathUtils.smoothstep(camY, 322.0, MOUNTAIN_CONFIG.mistMaxY + 20.0));

    // Sis katmanları: alttan bakıldığında sıcak lav altı parıltısı, üstten bakıldığında güneşli bulut denizi
    // (Merkez idx === 2 katmanı depthWrite: true ve opacity: 1.0 kalarak sisin altını tamamen gizler)
    const belowMistBlend = 1.0 - THREE.MathUtils.smoothstep(camY, 275.0, 316.0);
    const aboveMistBlend = THREE.MathUtils.smoothstep(camY, 320.0, 365.0);
    for (let i = 0; i < mistLayers.length; i++) {
      const ml = mistLayers[i];
      ml.mesh.rotation.y += ml.speed * dt;
      const dy = Math.abs(camY - ml.mesh.position.y);
      const nearFade = THREE.MathUtils.clamp(dy / 10.0, 0.28, 1.0);
      ml.mat.opacity = ml.baseOpacity * nearFade;
      ml.mat.color.copy(ml.baseColor);
      if (ml.idx <= 1 && belowMistBlend > 0.01) {
        ml.mat.color.lerp(cMistLavaTint, belowMistBlend * (ml.idx === 0 ? 0.52 : 0.30));
      } else if (ml.idx >= 3 && aboveMistBlend > 0.01) {
        ml.mat.color.lerp(cMistSunTint, aboveMistBlend * (ml.idx === 4 ? 0.55 : 0.32));
      }
    }

    const caveSD = evalAllCavesUnionSD(camX, camY, camZ);
    const roofCover = evalMountainTerrainHeight(camX, camZ) - camY;
    const sdBlend = 1.0 - THREE.MathUtils.smoothstep(caveSD, -3.5, 11.0);
    const coverBlend = THREE.MathUtils.smoothstep(roofCover, 2.0, 26.0);
    const radialBlend = THREE.MathUtils.clamp(1.0 - Math.max(0.0, (Math.hypot(camX, camZ) - 270.0) / 210.0), 0.38, 1.0);
    const targetCaveDepth = sdBlend * coverBlend * radialBlend;
    // Göz adaptasyonu gibi yumuşak, kesintisiz mağara giriş-çıkış geçişi
    const caveDamp = 1.0 - Math.exp(-Math.min(dt, 0.1) * 2.4);
    smoothCaveDepth += (targetCaveDepth - smoothCaveDepth) * caveDamp;
    if (smoothCaveDepth < 0.002 && targetCaveDepth === 0.0) smoothCaveDepth = 0.0;
    const inCaveDepth = smoothCaveDepth;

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
    skyUniforms.uBottomColor.value
      .copy(cLowerBottom)
      .lerp(cMidBottom, midBlend)
      .lerp(cSpaceBottom, spaceBlend);
    skyUniforms.uCloudFade.value = (1.0 - spaceBlend) * (0.45 + midBlend * 0.55);
    skyUniforms.uSpaceBlend.value = spaceBlend;
    skyUniforms.uLavaGlow.value = (1.0 - midBlend) * (1.0 - inCaveDepth);
    starUniforms.uOpacity.value = Math.pow(spaceBlend, 1.35) * 0.96;

    // İrtifa ve mağara derinliğine göre yumuşak yarımküre dolgu ışığı
    // (Mağara içinde ortam aydınlığı yüksek tutulur: dışarıdan yalnızca birkaç ton loş, sert geçişsiz)
    mountainHemiLight.color
      .copy(cHemiSkyLower)
      .lerp(cHemiSkyMid, midBlend)
      .lerp(cHemiSkySpace, spaceBlend)
      .lerp(cHemiSkyCave, inCaveDepth);
    mountainHemiLight.groundColor
      .copy(cHemiGroundLower)
      .lerp(cHemiGroundMid, midBlend)
      .lerp(cHemiGroundSpace, spaceBlend)
      .lerp(cHemiGroundCave, inCaveDepth);
    const outdoorHemiInt = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.76, 0.84, midBlend),
      0.56,
      spaceBlend * 0.75
    );
    mountainHemiLight.intensity = THREE.MathUtils.lerp(outdoorHemiInt, 0.96, inCaveDepth);

    mountainAtmoState.inCaveDepth = inCaveDepth;
    mountainAtmoState.spaceBlend = spaceBlend;
    // PMREM titremesini önleyen küçük histerezis ile bölge seçimi
    const prevZ = mountainAtmoState.zone;
    let nextZone;
    if (inCaveDepth > (prevZ === 'cave' ? 0.54 : 0.64)) {
      nextZone = 'cave';
    } else if (inCaveDepth > (prevZ === 'cave_mouth' || prevZ === 'cave' ? 0.18 : 0.28)) {
      nextZone = 'cave_mouth';
    } else if (spaceBlend > (prevZ === 'space' ? 0.48 : 0.56)) {
      nextZone = 'space';
    } else if (midBlend > (prevZ === 'mid' ? 0.44 : 0.54)) {
      nextZone = 'mid';
    } else {
      nextZone = 'lower';
    }
    mountainAtmoState.zone = nextZone;
    mountainAtmoState.aerialStrength =
      (1.0 - inCaveDepth) * (1.0 - spaceBlend * 0.85) * (0.32 + midBlend * 0.22);

    // Mağara derinliğine girdikçe dış güneş ışığı yumuşakça sönümlenir (yeraltı gölünde dış güneş yansıması oluşmaz)
    const outdoorSunMul = THREE.MathUtils.clamp(1.0 - inCaveDepth * 1.45, 0.0, 1.0);
    for (let i = 0; i < foreignDirLights.length; i++) {
      foreignDirLights[i].light.intensity = foreignDirLights[i].baseIntensity * outdoorSunMul;
    }

    if (!scene.fog || !scene.fog.isFogExp2) {
      scene.fog = new THREE.FogExp2(0x523938, 0.0012);
    }
    tmpFogColor
      .copy(cFogLower)
      .lerp(cFogMid, midBlend)
      .lerp(cFogSpace, spaceBlend)
      .lerp(cFogMist, inMistFactor)
      .lerp(cFogCave, inCaveDepth * 0.68);

    const baseDensity = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.00118, 0.00038, midBlend),
      0.00018,
      spaceBlend
    );
    const caveDensity = THREE.MathUtils.lerp(baseDensity, 0.00062, inCaveDepth);
    scene.fog.color.copy(tmpFogColor);
    scene.fog.density = THREE.MathUtils.lerp(caveDensity, 0.0135, inMistFactor * (1.0 - inCaveDepth));
    scene.background = tmpFogColor;
    lavaUniforms.uFogColor.value.copy(tmpFogColor);
    lavaUniforms.uFogDensity.value = scene.fog.density;
    caveWaterShared.uFogColor.value.copy(tmpFogColor);
    caveWaterShared.uFogDensity.value = scene.fog.density;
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
          topColor: 0x6e8da8,
          horizonColor: 0x8aa8c2,
          bottomColor: 0x445a6e,
          sunDir: mountainSunDir,
          sunColor: 0x6e8da8,
          sunStrength: 0.0,
          aerialColor: 0x6e8da8,
          aerialStrength: 0.0
        };
      }
      if (z === 'cave_mouth') {
        return {
          key: 'mountain_cave_mouth',
          topColor: 0x4e7eb2,
          horizonColor: 0x92b4d2,
          bottomColor: 0x405264,
          sunDir: mountainSunDir,
          sunColor: 0xcfe0f0,
          sunStrength: 0.25,
          aerialColor: 0x9ab4cc,
          aerialStrength: mountainAtmoState.aerialStrength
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
