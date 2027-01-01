import * as THREE from 'three';
import {
  MAIN_CAVE,
  UPPER_CAVE,
  FALLEN_CHUNK,
  GRAND_LAKE_ISLAND,
  mulberry32,
  evalCaveShoreHeight,
  evalLavaBasinHeight,
  approxMountainRadiusAtY,
  evalGiantTowerSlice
} from './config.js';

// ============================================================================
// DETERMİNİSTİK HARİTA YERLEŞİM ŞABLONLARI (Kuleler, Platformlar, Mağaralar, Adalar)
// ============================================================================

// Güney (+Z, açı ≈ 1.57) ana mağara girişinden uzak, komşu kuleler asla paralel/aynı yöne eğimli olmayacak şekilde dağıtılır.
export function buildGiantLavaTowerSpecs() {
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

// 1) Lav tabanı: ~80 ünik konabilir bazalt ada (%35 oran; Büyük / Orta / Küçük sınıflı, genel olarak daha geniş)
export function buildRockPlatformSpecs(giantLavaTowers = []) {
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
export function buildLavaSpireIslandSpecs(rockPlatforms, giantLavaTowers = []) {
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
export function buildSmallAlcoveSpecs() {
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
export function buildCaveCoverRockSpecs() {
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
export function buildSummitMonolithSpecs() {
  return [
    { centerAngle: -Math.PI * 0.78, baseHalfSpan: 0.26, baseY: 1128.0, height: 275.0, baseInnerR: 158.0, baseOuterR: 200.0, archIn: 68.0, hookDrop: 22.0 },
    { centerAngle: -Math.PI * 0.34, baseHalfSpan: 0.24, baseY: 1128.0, height: 242.0, baseInnerR: 160.0, baseOuterR: 198.0, archIn: 58.0, hookDrop: 18.0 },
    { centerAngle: Math.PI * 0.08, baseHalfSpan: 0.27, baseY: 1128.0, height: 292.0, baseInnerR: 158.0, baseOuterR: 202.0, archIn: 74.0, hookDrop: 25.0 },
    { centerAngle: Math.PI * 0.52, baseHalfSpan: 0.23, baseY: 1128.0, height: 232.0, baseInnerR: 160.0, baseOuterR: 196.0, archIn: 54.0, hookDrop: 17.0 },
    { centerAngle: Math.PI * 0.88, baseHalfSpan: 0.25, baseY: 1128.0, height: 262.0, baseInnerR: 159.0, baseOuterR: 199.0, archIn: 64.0, hookDrop: 20.0 }
  ];
}

// 5) Uçan Adalar (2. Sınır: Geniş Enine Yayılan Avatar Ada Takımları) & Satürn Halkası (500m – 955m)
export function buildFloatingIslandSpecs(giantLavaTowers = []) {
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
