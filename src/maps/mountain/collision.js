import * as THREE from 'three';
import {
  MOUNTAIN_CONFIG,
  MAIN_CAVE,
  UPPER_CAVE,
  evalUpperCaveLakeDepth,
  FALLEN_CHUNK,
  GRAND_LAKE_ISLAND,
  worldToGrandIslandLocal,
  evalGrandIslandOuterNorm,
  evalGrandIslandSurfaceY,
  CAVE_PLATEAU_TIERS,
  CAVE_SPIRE,
  wrapAngleDiff,
  evalPlateauRadius,
  getMainEntryFloorY,
  getExitCenterX,
  getExitCenterY,
  evalCaveShoreHeight,
  evalLavaBasinHeight,
  evalMountainTerrainHeight,
  evalGiantTowerSlice,
  evalMonolithProfile
} from './config.js';

// ============================================================================
// ANALİTİK MAĞARA SDF + 3D HİBRİT ÇARPIŞMA & KAMERA PULL-IN MOTORU
// ============================================================================

// --- ANALİTİK MAĞARA SDF FONKSİYONLARI (NEGATİF = MAĞARA BOŞLUĞU İÇİ) ---
export function sdDProfile(side, up, halfW, wallH, archR) {
  const ax = Math.abs(side);
  const dFloor = -up;
  const dWall = ax - halfW;
  const dArch = Math.hypot(ax, Math.max(0.0, up - wallH)) - archR;
  const dSideOrRoof = up <= wallH ? dWall : dArch;
  return Math.max(dFloor, dSideOrRoof);
}

// 1) Ana Giriş D-Kesitli Koridor SDF (+Z, kubbenin içine derin uzanır)
export function sdMainEntry(x, y, z) {
  const floorY = getMainEntryFloorY(z);
  const dProfile = sdDProfile(x, y - floorY, MAIN_CAVE.entryHalfW, MAIN_CAVE.entryWallH, MAIN_CAVE.entryHalfW);
  const dZ = Math.max(MAIN_CAVE.entryStartZ - z, z - MAIN_CAVE.entryEndZ);
  return Math.max(dProfile, dZ);
}

// 2) Merkez Dev Kubbe Salonu SDF (R=210m, H=150m)
export function sdMainHall(x, y, z) {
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
export function sdMainExit(x, y, z) {
  const cx = getExitCenterX(z);
  const cy = getExitCenterY(z);
  const dRad = Math.hypot(x - cx, y - cy) - MAIN_CAVE.exitRadius;
  const dZ = Math.max(MAIN_CAVE.exitEndZ - z, z - MAIN_CAVE.exitStartZ);
  return Math.max(dRad, dZ);
}

// 4) Alt Yamaç Küçük Pusu Mağarası SDF
export function sdSmallAlcove(alc, x, y, z) {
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
export function sdUpperMouth(x, y, z) {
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
export function sdUpperChamber(x, y, z) {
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

export function evalUpperShaftCenter(t) {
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

export function evalUpperShaftTangent(t) {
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

export function sdUpperShaft(x, y, z) {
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

export function evalUpperCaveUnionSD(x, y, z) {
  return Math.min(sdUpperMouth(x, y, z), sdUpperChamber(x, y, z), sdUpperShaft(x, y, z));
}

export function createMountainCollision({
  giantLavaTowers,
  rockPlatforms,
  lavaSpireIslands,
  smallAlcoves,
  caveCoverRocks,
  summitMonoliths,
  landableIslands,
  decorativeRocks = [],
  exitInnerRefZ
}) {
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


  return {
    evalMainCaveUnionSD,
    evalAllCavesUnionSD,
    getCaveFloorIfInside,
    getTerrainHeight,
    getLandingSupportHeight,
    isPointInsideSolidVolume,
    checkAttackSurfaceHit,
    resolveDragonCollision,
    clipCameraRay,
    getLocationName
  };
}
