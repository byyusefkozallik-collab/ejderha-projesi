import * as THREE from 'three';
import { patchTriplanarRockDetail } from '../../core/proceduralTextures.js';
import { buildMountainHeroMonuments } from '../../core/landmarks.js';
import {
  MOUNTAIN_CONFIG,
  MAIN_CAVE,
  FALLEN_CHUNK,
  mulberry32,
  evalLavaBasinHeight,
  evalMountainTerrainHeight,
  approxMountainRadiusAtY,
  evalGiantTowerSlice,
  evalMonolithProfile
} from './config.js';
import {
  sdMainEntry,
  sdMainExit,
  sdSmallAlcove,
  sdUpperMouth
} from './collision.js';

// ============================================================================
// ANA DAĞ GÖVDESİ, ZİRVE ARENASI, GLSL LAV DENİZİ VE VOLKANİK DİKİTLER
// ============================================================================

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

export function buildMountainTerrainAndLava({
  root,
  smallAlcoves,
  giantLavaTowers,
  rockPlatforms,
  lavaSpireIslands,
  summitMonoliths,
  mountainSunDir,
  disposableGeos,
  disposableMats
}) {
  const dummy = new THREE.Object3D();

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

  function updateTerrainAndLava(elapsed, camY) {
    lavaUniforms.uTime.value = elapsed;
    emberUniforms.uTime.value = elapsed;
    emberPoints.visible = camY < 345.0;
    mountainMonuments.update(elapsed);
  }

  return {
    lavaUniforms,
    updateTerrainAndLava
  };
}
