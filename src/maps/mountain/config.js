import * as THREE from 'three';

// ============================================================================
// DİKEY DAĞ HARİTASI SABİTLERİ & SAF ANALİTİK YÜKSEKLİK / GEOMETRİ FORMÜLLERİ
// ============================================================================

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
export const MAIN_CAVE = {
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
export const UPPER_CAVE = {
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
export function evalUpperCaveLakeDepth(x, z) {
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
export const FALLEN_CHUNK = {
  angle: -0.14,
  dist: 715.0,
  x: Math.cos(-0.14) * 715.0,
  z: Math.sin(-0.14) * 715.0,
  radius: 44.0,
  height: 68.0
};

// Gökyüzü Sığınağı: Ortası (sol-merkez) göllü dev Avatar uçan adası + üstünde ince şelale akıtan 2 küçük besleyici ada
export const GRAND_LAKE_ISLAND = (() => {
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

export function worldToGrandIslandLocal(x, z) {
  const dx = x - GRAND_LAKE_ISLAND.cx;
  const dz = z - GRAND_LAKE_ISLAND.cz;
  // Three.js rotation.y = rotY tersi (-rotY)
  return {
    lx: dx * GRAND_LAKE_ISLAND.cosR - dz * GRAND_LAKE_ISLAND.sinR,
    lz: dx * GRAND_LAKE_ISLAND.sinR + dz * GRAND_LAKE_ISLAND.cosR
  };
}

// Grand Lake Island organik dış sınır oranı (<= 1.0 ise ada içinde)
export function evalGrandIslandOuterNorm(lx, lz) {
  const ang = Math.atan2(lz, lx);
  const contour = 1.0 + Math.sin(ang * 2.0 + 0.45) * 0.065 + Math.cos(ang * 3.0 - 0.85) * 0.045;
  const nx = lx / (GRAND_LAKE_ISLAND.rx * contour);
  const nz = lz / (GRAND_LAKE_ISLAND.rz * contour);
  return Math.hypot(nx, nz);
}

// Grand Lake Island göl çukuru derinliği (kıyıda ayak bileği, ortada ejderha gövdesi derinliğinde — tamamen yürünebilir!)
export function evalGrandIslandLakeDepth(lx, lz) {
  const dlx = lx - GRAND_LAKE_ISLAND.lakeCx;
  const dlz = lz - GRAND_LAKE_ISLAND.lakeCz;
  const ang = Math.atan2(dlz, dlx);
  const shoreWave = 1.0 + Math.sin(ang * 2.0 - 0.5) * 0.075 + Math.cos(ang * 3.0 + 1.1) * 0.055;
  const n = Math.hypot(dlx / (GRAND_LAKE_ISLAND.lakeRx * shoreWave), dlz / (GRAND_LAKE_ISLAND.lakeRz * shoreWave));
  if (n >= 1.0) return 0.0;
  return 2.65 * Math.pow(1.0 - n * n, 0.75);
}

// Grand Lake Island üst yüzey / yürünebilir göl tabanı yüksekliği (görsel mesh ve çarpışma birebir aynı fonksiyonu kullanır)
export function evalGrandIslandSurfaceY(lx, lz) {
  const lakeD = evalGrandIslandLakeDepth(lx, lz);
  if (lakeD > 0.001) {
    return GRAND_LAKE_ISLAND.topY - 0.25 - lakeD;
  }
  return GRAND_LAKE_ISLAND.topY;
}

// Merkez ada: 3 basamaklı doğal sığ su platosu (1. geniş, 2. küçük + yan lob, 3. küçük-orta)
export const CAVE_PLATEAU_TIERS = [
  { cx: 0.0, cz: -4.0, floorY: 500.0, waterY: 500.45, rimH: 1.05, baseR: 46.0, seedA: 1.2, seedB: 2.1 },
  { cx: 12.0, cz: 38.0, floorY: 489.5, waterY: 489.95, rimH: 0.95, baseR: 22.0, seedA: 3.4, seedB: 0.8 },
  { cx: -28.0, cz: 26.0, floorY: 491.0, waterY: 491.45, rimH: 0.9, baseR: 19.0, seedA: 5.1, seedB: 1.9 },
  { cx: -2.0, cz: 58.0, floorY: 480.0, waterY: 480.45, rimH: 0.9, baseR: 30.0, seedA: 2.7, seedB: 4.2 }
];

// 1. platonun üzerinde yükselen kalın, doğal katmanlı, aşınmış su kaynağı kaya kulesi
export const CAVE_SPIRE = {
  cx: -4.0,
  cz: -10.0,
  baseY: 500.0,
  height: 46.0,
  baseR: 12.5,
  topR: 4.2
};

// Deterministik yalancı-rastgele sayı üretici
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Organik traverten plato yarıçapı (tam daire değil, doğal girintili çıkıntılı)
export function evalPlateauRadius(tier, ang) {
  const wave =
    Math.sin(ang * 3.0 + tier.seedA) * 0.11 +
    Math.cos(ang * 5.0 - tier.seedB) * 0.065 +
    Math.sin(ang * 7.0 + tier.seedA * 1.7) * 0.035;
  return tier.baseR * (1.0 + wave);
}

// Ana giriş dev merdiven/rampa taban yüksekliği (y=372m -> güney sahanlığı y=471.4m)
export function getMainEntryFloorY(z) {
  const t = THREE.MathUtils.clamp(
    (z - MAIN_CAVE.entryRampStartZ) / (MAIN_CAVE.entryRampEndZ - MAIN_CAVE.entryRampStartZ),
    0.0,
    1.0
  );
  return THREE.MathUtils.lerp(MAIN_CAVE.hallFloorY + 1.4, MAIN_CAVE.entryOuterFloorY, t);
}

// Arka dar tünel ekseni: Salonun tavan-duvar arası üst köşesinden S-kıvrımıyla dağ arkasına çıkar
export function getExitCenterX(z) {
  const t = THREE.MathUtils.clamp((-z - 138.0) / 285.0, 0.0, 1.0);
  return 36.0 + Math.sin(t * Math.PI * 1.1) * 32.0;
}

export function getExitCenterY(z) {
  const t = THREE.MathUtils.clamp((-z - 138.0) / 285.0, 0.0, 1.0);
  return THREE.MathUtils.lerp(574.0, 524.0, t) + Math.sin(t * Math.PI) * 12.0;
}

// 4 yönlü asimetrik mağara tabanı ve kıyı yüksekliği:
// Doğu (+X): kumlu kumsal | Batı (-X): kayalık kıyı | Güney (+Z): ana giriş sahanlığı | Kuzey (-Z): duvara kadar derin göl
export function evalCaveShoreHeight(x, z) {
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


// Dağ ve lav tabanı analitik yükseklik fonksiyonu
export function evalLavaBasinHeight(x, z) {
  const n1 = Math.sin(x * 0.015) * Math.cos(z * 0.014) * 4.6;
  const n2 = Math.sin((x - z) * 0.038) * 1.9;
  const n3 = Math.cos((x + z) * 0.072) * 0.75;
  return Math.max(0.8, 5.4 + n1 + n2 + n3);
}

export function evalMountainTerrainHeight(x, z) {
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

export function approxMountainRadiusAtY(targetY) {
  const { summitRadius, summitRimY, baseRadius } = MOUNTAIN_CONFIG;
  const clamped = THREE.MathUtils.clamp(targetY / summitRimY, 0.01, 0.99);
  const u = 1.0 - Math.pow(clamped, 1.0 / 1.16);
  return summitRadius + u * (baseRadius + 85.0 - summitRadius);
}

// Verilen (x, y) için dağın gerçek dış yüzeyindeki Z koordinatını ikili aramayla tam bulur
export function findMountainSurfaceZ(x, targetY, signZ) {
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
export function findHallDomeZ(x, y, signZ) {
  const nx = x / MAIN_CAVE.hallRadius;
  const ny = Math.max(0.0, y - MAIN_CAVE.hallFloorY) / MAIN_CAVE.hallHeight;
  const rem = Math.max(0.02, 1.0 - nx * nx - ny * ny);
  return signZ * MAIN_CAVE.hallRadius * Math.sqrt(rem);
}

// 0) Lavdan yükselip sisin üstüne çıkan 8 DEV eğik volkanik kaya kulesi (%75 büyütülmüş, öncelikli yerleşim)

// Verilen y yüksekliğinde dev lav kulesinin eğik merkez ekseni ve kesit yarıçapı
export function evalGiantTowerSlice(tower, y) {
  const t = THREE.MathUtils.clamp((y - tower.baseY) / tower.height, 0.0, 1.0);
  const curve = Math.pow(t, 1.12);
  const cx = tower.x + tower.leanDirX * tower.leanHoriz * curve;
  const cz = tower.z + tower.leanDirZ * tower.leanHoriz * curve;
  const radius = tower.baseRadius * Math.pow(1.0 - t * 0.96, 0.86);
  return { cx, cz, radius, t };
}


export function evalMonolithProfile(spec, v) {
  const halfSpan = spec.baseHalfSpan * (1.0 - 0.62 * Math.pow(v, 1.15));
  const outwardBelly = Math.sin(v * Math.PI) * 9.0 * (1.0 - v);
  const inwardArch = Math.pow(v, 1.55) * spec.archIn;
  const thickness = THREE.MathUtils.lerp(spec.baseOuterR - spec.baseInnerR, 9.5, Math.pow(v, 1.2));
  const innerR = spec.baseInnerR + outwardBelly - inwardArch;
  const outerR = innerR + thickness;
  const y = spec.baseY + v * spec.height - Math.pow(Math.max(0, v - 0.72) / 0.28, 2.0) * spec.hookDrop;
  return { halfSpan, innerR, outerR, y };
}
