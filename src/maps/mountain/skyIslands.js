import * as THREE from 'three';
import { patchTriplanarRockDetail } from '../../core/proceduralTextures.js';
import {
  MOUNTAIN_CONFIG,
  UPPER_CAVE,
  GRAND_LAKE_ISLAND,
  evalGrandIslandLakeDepth,
  mulberry32,
  approxMountainRadiusAtY
} from './config.js';

// ============================================================================
// AVATAR SKY ISLANDS, BÜYÜK GÖL ADASI, SARMAŞIK KÖPRÜLER & SATÜRN ASTEROİTLERİ
// ============================================================================

export function buildMountainSkyIslands({
  root,
  landableIslands,
  decorativeRocks,
  mountainSunDir,
  caveWaterShared,
  waterfallTex,
  disposableGeos,
  disposableMats
}) {
  const dummy = new THREE.Object3D();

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

  let tumbleFrameToggle = 0;
  function updateSkyIslands(elapsed, camY) {
    orbitalDustUniforms.uTime.value = elapsed;
    orbitalDustPoints.visible = camY > 475.0;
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
  }

  return {
    updateSkyIslands
  };
}
