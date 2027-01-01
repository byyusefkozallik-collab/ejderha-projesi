import * as THREE from 'three';
import { patchTriplanarRockDetail } from '../../core/proceduralTextures.js';
import {
  MAIN_CAVE,
  UPPER_CAVE,
  evalUpperCaveLakeDepth,
  CAVE_PLATEAU_TIERS,
  CAVE_SPIRE,
  mulberry32,
  wrapAngleDiff,
  evalPlateauRadius,
  getMainEntryFloorY,
  getExitCenterX,
  getExitCenterY,
  evalCaveShoreHeight,
  approxMountainRadiusAtY,
  findMountainSurfaceZ,
  findHallDomeZ
} from './config.js';
import {
  sdMainEntry,
  sdMainExit,
  sdUpperMouth,
  evalUpperShaftCenter,
  evalUpperShaftTangent,
  sdUpperShaft
} from './collision.js';

// ============================================================================
// BÜYÜK MAĞARA, ÜST ŞELALE MAĞARASI, PUSU KOVUKLARI VE YERALTI EKOSİSTEMİ
// ============================================================================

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

export function buildMountainCaves({
  root,
  smallAlcoves,
  caveCoverRocks,
  disposableGeos,
  disposableMats,
  disposableTexs
}) {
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

  function updateCaves(elapsed, camX, camY, camZ) {
    caveWaterShared.uTime.value = elapsed;
    const nearCaves = camY > 335.0 && camY < 915.0 && Math.hypot(camX, camZ) < 560.0;
    caveSprayPoints.visible = nearCaves;
    caveSporePoints.visible = nearCaves;
    mossMat.emissiveIntensity = 0.56 + Math.sin(elapsed * 1.3) * 0.07;
  }

  return {
    caveWaterShared,
    waterfallTex,
    exitInnerRefZ,
    updateCaves
  };
}
