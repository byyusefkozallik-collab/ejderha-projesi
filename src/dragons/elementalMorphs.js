import * as THREE from 'three';

// Aşama 4: Dragon City & HTTYD İlhamlı 5 Özgün Element Anatomi Kiti
// Her element, ana ejderha iskeletinin (kafa, boyun, gövde, kanatlar, kuyruk) eklemlerine doğrudan bağlanır;
// böylece tüm kristal kanatlar, alev boynuzları, plazma yeleler, kürk yakalar ve zehir keseleri canlı animasyonla birlikte hareket eder.

function makeMat(opts) {
  return new THREE.MeshStandardMaterial(opts);
}

function addSym(parent, buildFn) {
  [-1, 1].forEach((side) => buildFn(side, parent));
}

function createCurvedHorn(radius, height, curveX, curveZ, mat) {
  const grp = new THREE.Group();
  const segs = 4;
  let curY = 0;
  let curX = 0;
  let curZ = 0;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const rBot = radius * (1.0 - t0 * 0.78);
    const rTop = i === segs - 1 ? 0.01 : radius * (1.0 - t1 * 0.78);
    const segH = (height / segs) * 1.08;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 6), mat);
    m.position.set(curX, curY + segH * 0.45, curZ);
    m.rotation.z = curveX * (i + 0.5) * 0.22;
    m.rotation.x = curveZ * (i + 0.5) * 0.22;
    grp.add(m);
    curY += segH * 0.82;
    curX -= Math.sin(m.rotation.z) * segH * 0.72;
    curZ += Math.sin(m.rotation.x) * segH * 0.72;
  }
  return grp;
}

function createCrystalShard(r, h, mat) {
  const geo = new THREE.OctahedronGeometry(1.0, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) * r);
    pos.setZ(i, pos.getZ(i) * r * 0.65);
    pos.setY(i, y > 0 ? y * h * 0.76 : y * h * 0.24);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function createFlameFin(w, h, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(w * 0.55, h * 0.25, w * 0.35, h * 0.65);
  shape.quadraticCurveTo(w * 0.15, h * 0.88, 0, h);
  shape.quadraticCurveTo(-w * 0.32, h * 0.62, -w * 0.48, h * 0.22);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
  geo.center();
  return new THREE.Mesh(geo, mat);
}

function createAquaticFin(w, h, sweep, mat) {
  // Zarif, yuvarlak-kıvrımlı su yüzgeci (diken değil, akışkan yelken/beta yüzgeci silueti!)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(w * 0.55, h * 0.14, w * 0.65 + sweep * 0.35, h * 0.62, sweep, h);
  shape.bezierCurveTo(sweep * 0.62 - w * 0.18, h * 0.86, -w * 0.28, h * 0.56, -w * 0.38, h * 0.16);
  shape.quadraticCurveTo(-w * 0.18, h * 0.02, 0, 0);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 14);
  return new THREE.Mesh(geo, mat);
}

function createCurvedAquaticWingInnerGeo(sideSign) {
  // İç kanat için kıvrımlı, dalgalı arka kenarlı zarif su kanadı membranı
  const s = sideSign;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.22);
  shape.quadraticCurveTo(s * 2.25, 0.42, s * 4.5, 0.22);
  shape.bezierCurveTo(s * 4.45, -1.35, s * 4.35, -2.85, s * 4.05, -3.75);
  shape.bezierCurveTo(s * 3.05, -3.15, s * 2.25, -4.15, s * 1.4, -3.35);
  shape.bezierCurveTo(s * 0.72, -2.85, s * 0.28, -3.45, 0, -2.95);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 16);
  geo.rotateX(Math.PI / 2); // XY düzlemini XZ yatay kanat düzlemine yatır (+Y -> +Z, -Y -> -Z)
  // Hafif doğal kemer (kavisli aerodinamik kamber)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = Math.min(1, Math.abs(x) / 4.5);
    const v = Math.min(1, Math.max(0, -z / 4.0));
    const arch = Math.sin(u * Math.PI * 0.75) * 0.22 - v * v * 0.34;
    pos.setY(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedAquaticWingOuterGeo(sideSign) {
  // Dış kanat için manta/deniz ejderhası esintili uzun, zarif, kavisli ve dilimli su kanadı!
  const s = sideSign;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.12);
  shape.bezierCurveTo(s * 2.4, 0.52, s * 5.2, 0.15, s * 7.15, -1.15); // Zarif kıvrık ön kenar & sivri uç
  shape.bezierCurveTo(s * 6.45, -2.35, s * 5.55, -3.45, s * 4.75, -4.35); // 1. uzun akıcı lob
  shape.quadraticCurveTo(s * 3.95, -3.45, s * 3.25, -4.55);              // 2. dilimli dalga oyuğu
  shape.quadraticCurveTo(s * 2.15, -3.45, s * 1.45, -4.35);              // 3. dilimli dalga oyuğu
  shape.bezierCurveTo(s * 0.65, -3.4, s * 0.1, -3.95, -s * 0.28, -3.65);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 20);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = Math.min(1, Math.abs(x) / 7.2);
    const v = Math.min(1, Math.max(0, -z / 4.6));
    const arch = Math.sin(u * Math.PI * 0.85) * 0.34 - v * 0.28 + Math.sin(u * Math.PI * 2.0) * 0.08 * v;
    pos.setY(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedTailFlukeGeo() {
  // Kuyruk ucunda zarif lyr/hilal şeklinde şeffaf deniz ejderhası yüzgeci
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.25);
  shape.bezierCurveTo(0.85, -0.05, 1.95, -0.75, 2.35, -2.25);
  shape.bezierCurveTo(1.65, -1.85, 0.85, -1.55, 0.35, -2.65);
  shape.quadraticCurveTo(0, -1.85, -0.35, -2.65);
  shape.bezierCurveTo(-0.85, -1.55, -1.65, -1.85, -2.35, -2.25);
  shape.bezierCurveTo(-1.95, -0.75, -0.85, -0.05, 0, 0.25);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 18);
  geo.rotateX(Math.PI / 2); // Yatay kuyruk yüzgeci (+Y -> +Z, -Y -> -Z arkaya uzanır)
  return geo;
}

/**
 * Bir rig örneğine (canlı ejderha veya ESC 3D vitrin modeli) 6 elementin özgün parçalarını takar.
 * `setElement(dragonId)` çağrıldığında yalnızca o elementin özgün anatomi grubu görünür olur.
 */
export function attachElementalMorphKits(rig) {
  const kits = {
    fire: [],
    frost: [],
    lightning: [],
    wind: [],
    venom: [],
    water: []
  };
  const animatedRefs = {
    fireEmbers: [],
    lightningPlasms: [],
    venomSacs: [],
    windRibbons: [],
    waterFins: [],
    waterTailFluke: []
  };

  function register(id, parent) {
    const grp = new THREE.Group();
    grp.visible = false;
    parent.add(grp);
    kits[id].push(grp);
    return grp;
  }

  const lastTail = rig.tailSegments[rig.tailSegments.length - 1];
  const midTail = rig.tailSegments[Math.floor(rig.tailSegments.length * 0.6)];

  // =========================================================================
  // 1) ALEV EJDERHASI (Volkanik Kıvrık Boynuzlar, Magma Zırh, Alev Yelesi & Kor Kuyruk Topuzu)
  // =========================================================================
  {
    const obsidianMat = makeMat({ color: 0x1c1214, roughness: 0.42, metalness: 0.45, flatShading: true });
    const emberMat = makeMat({
      color: 0xff6a1a,
      emissive: new THREE.Color(0xff4500),
      emissiveIntensity: 1.05,
      roughness: 0.28,
      metalness: 0.1
    });
    const flameCrestMat = makeMat({
      color: 0xff8c24,
      emissive: new THREE.Color(0xff3d00),
      emissiveIntensity: 0.85,
      roughness: 0.3,
      side: THREE.DoubleSide
    });

    // Kafa: Kıvrık dev volkanik koç boynuzları + kor halkaları + keskin çene dikenleri
    const fHead = register('fire', rig.headGroup);
    addSym(fHead, (s, p) => {
      const h = createCurvedHorn(0.18, 2.35, s * 0.75, -1.5, obsidianMat);
      h.position.set(s * 0.38, 0.52, -0.05);
      h.rotation.x = -0.95;
      h.rotation.z = -s * 0.32;
      p.add(h);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 12), emberMat);
      ring.position.set(s * 0.42, 0.62, -0.25);
      ring.rotation.x = 0.55;
      p.add(ring);

      const brow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.75, 5), obsidianMat);
      brow.position.set(s * 0.38, 0.38, 0.75);
      brow.rotation.x = -1.15;
      brow.rotation.z = -s * 0.45;
      p.add(brow);
    });
    const crownFlame = createFlameFin(0.45, 1.15, flameCrestMat);
    crownFlame.position.set(0, 0.72, 0.12);
    crownFlame.rotation.y = Math.PI * 0.5;
    crownFlame.rotation.z = -0.35;
    fHead.add(crownFlame);

    // Boyun & Sırt: Yanan volkanik alev yüzgeçleri + ağır bazalt omuz zırhları
    rig.neckSegments.forEach((seg, idx) => {
      const g = register('fire', seg);
      const fin = createFlameFin(0.42, 0.92 - idx * 0.1, flameCrestMat);
      fin.position.set(0, 0.72 - idx * 0.08, 0.55);
      fin.rotation.y = Math.PI * 0.5;
      fin.rotation.z = -0.28;
      g.add(fin);
    });
    const fBody = register('fire', rig.model);
    addSym(fBody, (s, p) => {
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), obsidianMat);
      pauldron.scale.set(0.75, 0.55, 1.25);
      pauldron.position.set(s * 0.92, 0.45, 1.25);
      pauldron.rotation.z = -s * 0.35;
      p.add(pauldron);

      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.05, 5), emberMat);
      spike.position.set(s * 1.15, 0.78, 1.15);
      spike.rotation.z = -s * 0.65;
      spike.rotation.x = -0.35;
      p.add(spike);
    });
    for (let i = 0; i < 5; i++) {
      const spineFin = createFlameFin(0.55, 1.15 - i * 0.1, flameCrestMat);
      spineFin.position.set(0, 1.12 - i * 0.06, 1.5 - i * 0.92);
      spineFin.rotation.y = Math.PI * 0.5;
      spineFin.rotation.z = -0.25;
      fBody.add(spineFin);
    }

    // Kanatlar: Dirsekte dev obsidyen mahmuzlar ve ateş parıltılı kanat pençeleri
    [
      { s: -1, outer: rig.leftWingOuter },
      { s: 1, outer: rig.rightWingOuter }
    ].forEach(({ s, outer }) => {
      const wg = register('fire', outer);
      const claw = createCurvedHorn(0.16, 1.55, -s * 0.45, 0.9, obsidianMat);
      claw.position.set(0, 0.15, 0.35);
      claw.rotation.x = 0.75;
      wg.add(claw);

      const tipFlame = createFlameFin(0.65, 1.65, flameCrestMat);
      tipFlame.position.set(s * 5.8, 0.05, -0.95);
      tipFlame.rotation.z = -s * 1.4;
      wg.add(tipFlame);
    });

    // Kuyruk: Parlayan kor çekirdekli obsidyen alev topuzu
    const fTail = register('fire', lastTail);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), emberMat);
    core.scale.set(1.1, 0.85, 1.6);
    core.position.set(0, 0, -1.25);
    fTail.add(core);
    animatedRefs.fireEmbers.push(core);
    addSym(fTail, (s, p) => {
      const blade = createFlameFin(0.75, 1.95, flameCrestMat);
      blade.position.set(s * 0.52, 0.05, -1.3);
      blade.rotation.x = -Math.PI * 0.5;
      blade.rotation.z = -s * 0.42;
      p.add(blade);
    });
  }

  // =========================================================================
  // 2) BUZ EJDERHASI (Dragon City Referans #2: Kristal Taç, Kürk Yaka, Buz Kristali Kanat Tüyleri & Yelpaze Kuyruk)
  // =========================================================================
  {
    const crystalMat = makeMat({
      color: 0x8be9ff,
      emissive: new THREE.Color(0x1e88b8),
      emissiveIntensity: 0.48,
      roughness: 0.12,
      metalness: 0.22,
      transparent: true,
      opacity: 0.88,
      flatShading: true
    });
    const crystalDeepMat = makeMat({
      color: 0x2ba4c8,
      emissive: new THREE.Color(0x0c4a6e),
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.26,
      flatShading: true
    });
    const frostFurMat = makeMat({
      color: 0xf1f8ff,
      emissive: new THREE.Color(0x93c5fd),
      emissiveIntensity: 0.12,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true
    });

    // Kafa: 5 büyük yelpaze buz kristali tacı + zarif beyaz buz bıyıkları (Dragon City Referans 2!)
    const iHead = register('frost', rig.headGroup);
    const crownSpecs = [
      { x: 0, y: 0.65, z: -0.15, rx: -0.88, rz: 0, r: 0.24, h: 2.35 },
      { x: -0.32, y: 0.55, z: -0.05, rx: -0.96, rz: 0.28, r: 0.20, h: 1.95 },
      { x: 0.32, y: 0.55, z: -0.05, rx: -0.96, rz: -0.28, r: 0.20, h: 1.95 },
      { x: -0.52, y: 0.32, z: 0.08, rx: -1.12, rz: 0.55, r: 0.15, h: 1.42 },
      { x: 0.52, y: 0.32, z: 0.08, rx: -1.12, rz: -0.55, r: 0.15, h: 1.42 }
    ];
    crownSpecs.forEach((c) => {
      const sh = createCrystalShard(c.r, c.h, crystalMat);
      sh.position.set(c.x, c.y, c.z);
      sh.rotation.set(c.rx, 0, c.rz);
      iHead.add(sh);
    });
    addSym(iHead, (s, p) => {
      // Zarif buz ejderhası bıyığı ve yanak tüyü
      const whisker = createCurvedHorn(0.05, 1.35, -s * 0.9, -0.3, frostFurMat);
      whisker.position.set(s * 0.34, -0.02, 1.45);
      whisker.rotation.z = -s * 1.15;
      whisker.rotation.x = -0.35;
      p.add(whisker);
    });

    // Boyun & Gövde: Kabarık beyaz buz kürkü yakası/yelesi + sırt kristal sırası (Referans 2!)
    const iBody = register('frost', rig.model);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.54, 0), frostFurMat);
      tuft.scale.set(0.85, 0.72, 1.35);
      tuft.position.set(Math.cos(ang) * 0.95, 0.15 + Math.sin(ang) * 0.78, 1.68 + Math.sin(i * 1.7) * 0.24);
      tuft.rotation.set(0.35, ang, 0.2);
      iBody.add(tuft);
    }
    // Omuz ve sırt üstü kürk tutamları + kristal çıkıntılar
    addSym(iBody, (s, p) => {
      const shoulderFur = new THREE.Mesh(new THREE.DodecahedronGeometry(0.74, 0), frostFurMat);
      shoulderFur.scale.set(0.95, 0.78, 1.45);
      shoulderFur.position.set(s * 0.88, 0.35, 0.92);
      p.add(shoulderFur);

      const hipCrystal = createCrystalShard(0.24, 1.55, crystalDeepMat);
      hipCrystal.position.set(s * 0.58, 0.65, -1.75);
      hipCrystal.rotation.set(-0.52, 0, -s * 0.38);
      p.add(hipCrystal);
    });
    for (let i = 0; i < 5; i++) {
      const backCr = createCrystalShard(0.18, 1.1 - i * 0.08, crystalMat);
      backCr.position.set(0, 1.02 - i * 0.05, 1.1 - i * 0.85);
      backCr.rotation.x = -0.45;
      iBody.add(backCr);
    }

    // Bacaklarda beyaz kürk bileklikleri
    [rig.frontLeftLeg, rig.frontRightLeg, rig.backLeftLeg, rig.backRightLeg].forEach((leg) => {
      const lg = register('frost', leg);
      const cuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), frostFurMat);
      cuff.scale.set(1.0, 1.35, 1.1);
      cuff.position.set(0, -1.25, 0.1);
      lg.add(cuff);
    });

    // Kanatlar: Referans 2'deki gibi çok katmanlı parlak BUZ KRİSTALİ KANAT TÜYLERİ + omuz kürkü!
    [
      { s: -1, pivot: rig.leftWingPivot, outer: rig.leftWingOuter },
      { s: 1, pivot: rig.rightWingPivot, outer: rig.rightWingOuter }
    ].forEach(({ s, pivot, outer }) => {
      const wp = register('frost', pivot);
      const wingFur = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), frostFurMat);
      wingFur.scale.set(1.6, 0.65, 1.0);
      wingFur.position.set(s * 1.45, 0.25, 0.15);
      wp.add(wingFur);

      // İç kanat boyunca 4 büyük kristal tüy bıçağı
      for (let k = 0; k < 4; k++) {
        const blade = createCrystalShard(0.32, 3.2 - k * 0.25, k % 2 === 0 ? crystalMat : crystalDeepMat);
        blade.position.set(s * (1.2 + k * 0.95), -0.05, -0.45 - k * 0.18);
        blade.rotation.set(-Math.PI * 0.52, 0, -s * (0.28 + k * 0.12));
        wp.add(blade);
      }

      const wo = register('frost', outer);
      // Dış kanat boyunca 6 yelpaze şeklinde dev buz kristali bıçağı (Dragon City Buz Ejderhası imzası!)
      const outerShards = [
        { x: 1.0, z: -0.4, len: 4.5, r: 0.36, yaw: 0.22 },
        { x: 2.1, z: -0.5, len: 4.9, r: 0.34, yaw: 0.44 },
        { x: 3.3, z: -0.6, len: 4.7, r: 0.32, yaw: 0.68 },
        { x: 4.5, z: -0.65, len: 4.2, r: 0.28, yaw: 0.92 },
        { x: 5.5, z: -0.7, len: 3.6, r: 0.24, yaw: 1.18 },
        { x: 6.2, z: -0.75, len: 2.8, r: 0.20, yaw: 1.42 }
      ];
      outerShards.forEach((os, idx) => {
        const sh = createCrystalShard(os.r, os.len, idx % 2 === 0 ? crystalMat : crystalDeepMat);
        sh.position.set(s * os.x, 0.0, os.z);
        sh.rotation.set(-Math.PI * 0.5, 0, -s * os.yaw);
        wo.add(sh);
      });
    });

    // Kuyruk: Sırt kristal sırası + Referans 2'deki gibi 5'li yelpaze buz kristali kuyruk ucu!
    rig.tailSegments.forEach((seg, idx) => {
      if (idx % 2 === 1 && idx < 10) {
        const tg = register('frost', seg);
        const sCr = createCrystalShard(0.14, 0.85 - idx * 0.04, crystalMat);
        sCr.position.set(0, 0.55 - idx * 0.03, -0.45);
        sCr.rotation.x = -0.55;
        tg.add(sCr);
      }
    });
    const iTail = register('frost', lastTail);
    [
      { x: 0, z: -1.15, rz: 0, r: 0.32, h: 2.75 },
      { x: -0.45, z: -1.0, rz: 0.42, r: 0.26, h: 2.25 },
      { x: 0.45, z: -1.0, rz: -0.42, r: 0.26, h: 2.25 },
      { x: -0.82, z: -0.72, rz: 0.82, r: 0.20, h: 1.65 },
      { x: 0.82, z: -0.72, rz: -0.82, r: 0.20, h: 1.65 }
    ].forEach((tc, idx) => {
      const sh = createCrystalShard(tc.r, tc.h, idx % 2 === 0 ? crystalMat : crystalDeepMat);
      sh.position.set(tc.x, 0.05, tc.z);
      sh.rotation.set(-Math.PI * 0.5, 0, tc.rz);
      iTail.add(sh);
    });
  }

  // =========================================================================
  // 3) YILDIRIM EJDERHASI (Dragon City Referans #1: Parlayan Plazma Yele, Fildişi Boynuz, Enerji Kanat Kenarı & Plazma Kuyruk)
  // =========================================================================
  {
    const plasmaMat = makeMat({
      color: 0xa5f3fc,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 1.15,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    });
    const whitePlasmaMat = makeMat({
      color: 0xf0fdff,
      emissive: new THREE.Color(0x67e8f9),
      emissiveIntensity: 1.3,
      roughness: 0.1,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const ivoryHornMat = makeMat({ color: 0xfef3c7, roughness: 0.32, metalness: 0.18 });

    // Kafa: Yükselen yüksek turkuaz-plazma alev tacı + 2 ön fildişi kıvrık boynuz (Dragon City Referans 1!)
    const lHead = register('lightning', rig.headGroup);
    const bigPlume = createFlameFin(0.95, 2.35, plasmaMat);
    bigPlume.position.set(0, 1.05, -0.05);
    bigPlume.rotation.y = Math.PI * 0.5;
    bigPlume.rotation.z = -0.35;
    lHead.add(bigPlume);
    animatedRefs.lightningPlasms.push(bigPlume);

    addSym(lHead, (s, p) => {
      const ivory = createCurvedHorn(0.14, 1.45, -s * 0.55, 0.65, ivoryHornMat);
      ivory.position.set(s * 0.34, 0.42, 0.52);
      ivory.rotation.x = 0.25;
      ivory.rotation.z = -s * 0.22;
      p.add(ivory);

      const sidePlume = createFlameFin(0.55, 1.45, whitePlasmaMat);
      sidePlume.position.set(s * 0.35, 0.72, -0.15);
      sidePlume.rotation.y = Math.PI * 0.5 + s * 0.28;
      sidePlume.rotation.z = -0.45;
      p.add(sidePlume);
    });

    // Boyun & Sırt: Elektrikli turkuaz plazma yelesi
    rig.neckSegments.forEach((seg, idx) => {
      const g = register('lightning', seg);
      const fin = createFlameFin(0.52, 1.15 - idx * 0.1, plasmaMat);
      fin.position.set(0, 0.78 - idx * 0.08, 0.55);
      fin.rotation.y = Math.PI * 0.5;
      fin.rotation.z = -0.42;
      g.add(fin);
    });

    const lBody = register('lightning', rig.model);
    for (let i = 0; i < 6; i++) {
      const crest = createFlameFin(0.52, 1.15 - i * 0.08, i % 2 === 0 ? plasmaMat : whitePlasmaMat);
      crest.position.set(0, 1.08 - i * 0.05, 1.5 - i * 0.85);
      crest.rotation.y = Math.PI * 0.5;
      crest.rotation.z = -0.4;
      lBody.add(crest);
    }

    // Kanatlar: Referans 1'deki gibi beyaz-cyan ışıldayan plazma kanat kenarları & çatallı şimşek mahmuzları
    [
      { s: -1, outer: rig.leftWingOuter },
      { s: 1, outer: rig.rightWingOuter }
    ].forEach(({ s, outer }) => {
      const wg = register('lightning', outer);
      const edgeGlow = createFlameFin(1.15, 4.4, whitePlasmaMat);
      edgeGlow.position.set(s * 4.4, -0.05, -2.55);
      edgeGlow.rotation.x = -Math.PI * 0.5;
      edgeGlow.rotation.z = -s * 0.95;
      wg.add(edgeGlow);
      animatedRefs.lightningPlasms.push(edgeGlow);

      const elbowBolt = createCurvedHorn(0.13, 1.45, -s * 0.65, -0.5, plasmaMat);
      elbowBolt.position.set(0, 0.22, 0.35);
      elbowBolt.rotation.x = 0.65;
      wg.add(elbowBolt);
    });

    // Kuyruk: Parlayan beyaz-turkuaz plazma kuyruk alevi (Referans 1!)
    const lTail = register('lightning', lastTail);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), whitePlasmaMat);
    orb.scale.set(1.15, 0.95, 1.55);
    orb.position.set(0, 0.1, -1.25);
    lTail.add(orb);
    animatedRefs.lightningPlasms.push(orb);
    const tailPlume = createFlameFin(1.05, 2.2, plasmaMat);
    tailPlume.position.set(0, 0.25, -1.65);
    tailPlume.rotation.x = -Math.PI * 0.42;
    lTail.add(tailPlume);
  }

  // =========================================================================
  // 4) RÜZGAR EJDERHASI (HTTYD Sky-Fury / Aerodinamik İkiz Kuyruk Dümeni, Kulak Yüzgeçleri & Rüzgar Şeritleri)
  // =========================================================================
  {
    const aeroMat = makeMat({
      color: 0xe2eef8,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.24,
      roughness: 0.28,
      metalness: 0.35,
      side: THREE.DoubleSide
    });
    const ribbonMat = makeMat({
      color: 0xbae6fd,
      emissive: new THREE.Color(0x7dd3fc),
      emissiveIntensity: 0.72,
      roughness: 0.2,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });

    // Kafa: Aerodinamik geriye yatık ikiz kulak yüzgeçleri (Toothless/Night Fury tarzı!)
    const wHead = register('wind', rig.headGroup);
    addSym(wHead, (s, p) => {
      const earFin = createFlameFin(0.42, 1.75, aeroMat);
      earFin.position.set(s * 0.46, 0.42, -0.35);
      earFin.rotation.x = -1.28;
      earFin.rotation.z = -s * 0.52;
      p.add(earFin);

      const cheekFin = createFlameFin(0.26, 1.05, ribbonMat);
      cheekFin.position.set(s * 0.52, 0.08, -0.1);
      cheekFin.rotation.x = -1.42;
      cheekFin.rotation.z = -s * 0.75;
      p.add(cheekFin);
    });

    // Sırt: Jilet gibi ince aerodinamik denge omurgası
    const wBody = register('wind', rig.model);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.65, 4.4), aeroMat);
    keel.position.set(0, 1.02, -0.45);
    wBody.add(keel);

    // Kanatlar: Uçlarda aerodinamik rüzgar kanatçıkları + dalgalanan hava şeritleri
    [
      { s: -1, outer: rig.leftWingOuter },
      { s: 1, outer: rig.rightWingOuter }
    ].forEach(({ s, outer }) => {
      const wg = register('wind', outer);
      for (let f = 0; f < 4; f++) {
        const feather = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.45 - f * 0.25, 4), aeroMat);
        feather.scale.set(1.2, 1.0, 0.16);
        feather.position.set(s * (4.2 + f * 0.72), -0.04, -1.6 - f * 0.32);
        feather.rotation.set(-Math.PI * 0.5, 0, -s * (0.95 + f * 0.14));
        wg.add(feather);
      }
      const streamer = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3.6), ribbonMat);
      streamer.position.set(s * 0.35, -0.08, -2.35);
      streamer.rotation.x = -Math.PI * 0.5;
      wg.add(streamer);
      animatedRefs.windRibbons.push(streamer);
    });

    // Kuyruk: Geniş ikiz aerodinamik uçuş dümeni (Night Fury stili!)
    const wTail = register('wind', lastTail);
    addSym(wTail, (s, p) => {
      const rudder = createFlameFin(1.15, 2.45, aeroMat);
      rudder.position.set(s * 0.92, 0.02, -1.05);
      rudder.rotation.x = -Math.PI * 0.5;
      rudder.rotation.z = -s * 0.58;
      p.add(rudder);

      const trim = createFlameFin(0.42, 1.95, ribbonMat);
      trim.position.set(s * 1.25, 0.04, -1.25);
      trim.rotation.x = -Math.PI * 0.5;
      trim.rotation.z = -s * 0.65;
      p.add(trim);
    });
    const midFin = register('wind', midTail);
    const smallRudder = createFlameFin(0.45, 1.15, aeroMat);
    smallRudder.position.set(0, 0.45, -0.5);
    smallRudder.rotation.y = Math.PI * 0.5;
    smallRudder.rotation.z = -0.35;
    midFin.add(smallRudder);
  }

  // =========================================================================
  // 5) ZEHİR EJDERHASI (Kobra Boyun Yakası, Parlayan Asit Keseleri, Dikenli Kanat & Akrep İğnesi Kuyruk)
  // =========================================================================
  {
    const chitinMat = makeMat({ color: 0x162418, roughness: 0.38, metalness: 0.34, flatShading: true });
    const venomSacMat = makeMat({
      color: 0x84cc16,
      emissive: new THREE.Color(0x4ade80),
      emissiveIntensity: 0.92,
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.9
    });

    // Kafa: Kıvrık engerek dişleri/boynuzları + boyunda genişleyen KOBRA YAKASI
    const vHead = register('venom', rig.headGroup);
    addSym(vHead, (s, p) => {
      const fang = createCurvedHorn(0.11, 1.45, -s * 0.4, -1.2, chitinMat);
      fang.position.set(s * 0.32, 0.48, 0.15);
      fang.rotation.x = -1.05;
      fang.rotation.z = -s * 0.45;
      p.add(fang);

      // Ağız kenarı aşağı sarkan zehir dişleri
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 5), venomSacMat);
      tooth.position.set(s * 0.24, -0.18, 1.85);
      tooth.rotation.x = Math.PI;
      p.add(tooth);
    });

    // Boyun 1 & 2: Kobra başlığı yakaları (iki yana açılan zehirli zar + sivri kaburgalar)
    [0, 1].forEach((ni) => {
      const ng = register('venom', rig.neckSegments[ni]);
      addSym(ng, (s, p) => {
        const hood = createFlameFin(0.75 - ni * 0.12, 1.45, chitinMat);
        hood.position.set(s * (0.68 - ni * 0.08), 0.1, 0.55);
        hood.rotation.x = -Math.PI * 0.45;
        hood.rotation.z = -s * 1.15;
        p.add(hood);

        const sac = new THREE.Mesh(new THREE.SphereGeometry(0.24 - ni * 0.03, 10, 8), venomSacMat);
        sac.scale.set(0.85, 0.75, 1.35);
        sac.position.set(s * (0.58 - ni * 0.06), 0.18, 0.5);
        p.add(sac);
        animatedRefs.venomSacs.push(sac);
      });
    });

    // Gövde: Omuz ve sırtta nabız gibi atan parlayan asit keseleri + keskin zehir dikenleri
    const vBody = register('venom', rig.model);
    addSym(vBody, (s, p) => {
      for (let i = 0; i < 3; i++) {
        const sac = new THREE.Mesh(new THREE.SphereGeometry(0.32 - i * 0.04, 10, 8), venomSacMat);
        sac.scale.set(0.85, 0.75, 1.25);
        sac.position.set(s * (0.72 - i * 0.08), 0.52 - i * 0.06, 1.2 - i * 1.35);
        p.add(sac);
        animatedRefs.venomSacs.push(sac);
      }
    });

    // Kanatlar: Dirsekte zehir kesesi ve testere dişli dikenler
    [
      { s: -1, outer: rig.leftWingOuter },
      { s: 1, outer: rig.rightWingOuter }
    ].forEach(({ s, outer }) => {
      const wg = register('venom', outer);
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), venomSacMat);
      node.position.set(0, 0.12, 0.18);
      wg.add(node);
      animatedRefs.venomSacs.push(node);

      for (let k = 0; k < 3; k++) {
        const barb = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15 - k * 0.15, 5), chitinMat);
        barb.position.set(s * (1.8 + k * 1.7), 0.06, -0.25 - k * 0.22);
        barb.rotation.z = -s * 1.2;
        barb.rotation.x = -0.35;
        wg.add(barb);
      }
    });

    // Kuyruk: Kıvrık AKREP İĞNESİ + ucunda parlayan zehir damlası/kesesi!
    const vTail = register('venom', lastTail);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), venomSacMat);
    bulb.scale.set(0.95, 0.9, 1.35);
    bulb.position.set(0, 0.15, -1.05);
    vTail.add(bulb);
    animatedRefs.venomSacs.push(bulb);

    const stinger = createCurvedHorn(0.18, 1.95, 0, -1.5, chitinMat);
    stinger.position.set(0, 0.35, -1.15);
    stinger.rotation.x = -0.55;
    vTail.add(stinger);
  }

  // =========================================================================
  // 6) SU EJDERHASI (Sığ Su Berrak Açık Mavi: Baş Üstü Yüzgeçler, Kıvrımlı Zarif Kanatlar, Kuyruk Kenar & Uç Yüzgeçleri!)
  // =========================================================================
  {
    // Derin okyanus mavisi gövdeye zıt açık deniz köpüğü/nane yeşili yüzgeçler & koyu petrol mavisi kemik/kaburgalar!
    const waterFinMat = makeMat({
      color: 0x78e3b6,
      emissive: new THREE.Color(0x1f8f6f),
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    });
    const waterFinBrightMat = makeMat({
      color: 0x9ff2cd,
      emissive: new THREE.Color(0x2ea683),
      emissiveIntensity: 0.34,
      roughness: 0.18,
      metalness: 0.04,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const waterWingMemMat = makeMat({
      color: 0x7ce6b8,
      emissive: new THREE.Color(0x1c8c6c),
      emissiveIntensity: 0.24,
      roughness: 0.24,
      metalness: 0.06,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide
    });
    const waterRibMat = makeMat({
      color: 0x0b4b78,
      emissive: new THREE.Color(0x062b47),
      emissiveIntensity: 0.18,
      roughness: 0.36,
      metalness: 0.18
    });

    // BAŞ: Boynuz/diken yerine zarif baş üstü taç yüzgeci + iki yana kıvrılan kulak/şakak yüzgeçleri!
    const waHead = register('water', rig.headGroup);
    const headCrestFin = createAquaticFin(0.75, 1.85, -0.85, waterFinBrightMat);
    headCrestFin.position.set(0, 0.46, 0.25);
    headCrestFin.rotation.y = Math.PI * 0.5;
    headCrestFin.rotation.z = -0.18;
    waHead.add(headCrestFin);
    animatedRefs.waterFins.push({ mesh: headCrestFin, baseRotZ: -0.18, amp: 0.08, phase: 0.0, axis: 'z' });

    addSym(waHead, (s, p) => {
      // Baş üstü yan yüzgeçleri (diğer ejderhalarda boynuz gelen yerde zarif dalgalı su yüzgeçleri!)
      const topFin = createAquaticFin(0.68, 2.05, -0.95, waterFinMat);
      topFin.position.set(s * 0.34, 0.46, 0.08);
      topFin.rotation.set(-0.55, s * 0.38 + Math.PI * 0.5, -s * 0.24);
      p.add(topFin);
      animatedRefs.waterFins.push({ mesh: topFin, baseRotZ: -s * 0.24, amp: 0.12, phase: s * 0.6, axis: 'z' });

      // İkincil ince şakak/yanak yüzgeci
      const cheekFin = createAquaticFin(0.45, 1.32, -0.65, waterFinBrightMat);
      cheekFin.position.set(s * 0.48, 0.1, 0.24);
      cheekFin.rotation.set(-0.88, s * 0.52 + Math.PI * 0.5, -s * 0.55);
      p.add(cheekFin);
      animatedRefs.waterFins.push({ mesh: cheekFin, baseRotZ: -s * 0.55, amp: 0.14, phase: s * 1.1, axis: 'z' });

      // Zarif akışkan çene bıyık-şeridi
      const barb = createCurvedHorn(0.042, 1.25, -s * 0.85, -0.35, waterRibMat);
      barb.position.set(s * 0.3, -0.06, 1.48);
      barb.rotation.z = -s * 1.08;
      barb.rotation.x = -0.25;
      p.add(barb);
    });

    // BOYUN & SIRT: Kesintisiz akıcı dalgalı sırt yüzgeci (diken yerine şeffaf berrak su yelkeni!)
    rig.neckSegments.forEach((seg, idx) => {
      const ng = register('water', seg);
      const neckFin = createAquaticFin(0.62 - idx * 0.06, 1.15 - idx * 0.1, -0.45, waterFinMat);
      neckFin.position.set(0, 0.56 - idx * 0.06, 0.55);
      neckFin.rotation.y = Math.PI * 0.5;
      ng.add(neckFin);
      animatedRefs.waterFins.push({ mesh: neckFin, baseRotZ: 0.0, amp: 0.11, phase: idx * 0.5, axis: 'z' });
    });

    const waBody = register('water', rig.model);
    for (let i = 0; i < 5; i++) {
      const dorsalSail = createAquaticFin(0.86, 1.35 - i * 0.08, -0.52, i % 2 === 0 ? waterFinMat : waterFinBrightMat);
      dorsalSail.position.set(0, 0.92 - i * 0.04, 1.45 - i * 0.92);
      dorsalSail.rotation.y = Math.PI * 0.5;
      waBody.add(dorsalSail);
      animatedRefs.waterFins.push({ mesh: dorsalSail, baseRotZ: 0.0, amp: 0.09, phase: 1.4 + i * 0.45, axis: 'z' });
    }
    // Omuz ve kalçada hidrodinamik yan denge yüzgeçleri
    addSym(waBody, (s, p) => {
      const flankFin = createAquaticFin(0.55, 1.45, -0.7, waterFinBrightMat);
      flankFin.position.set(s * 0.95, 0.15, -1.65);
      flankFin.rotation.set(-Math.PI * 0.5, 0, -s * 0.42);
      p.add(flankFin);
      animatedRefs.waterFins.push({ mesh: flankFin, baseRotZ: -s * 0.42, amp: 0.11, phase: s * 0.9, axis: 'z' });
    });

    // KANATLAR: Daha zarif, kıvrımlı ve dilimli özel su kanatları + parlak kavisli kanat kaburgaları!
    [
      { s: -1, pivot: rig.leftWingPivot, outer: rig.leftWingOuter },
      { s: 1, pivot: rig.rightWingPivot, outer: rig.rightWingOuter }
    ].forEach(({ s, pivot, outer }) => {
      const wp = register('water', pivot);
      const innerCurvedMesh = new THREE.Mesh(createCurvedAquaticWingInnerGeo(s), waterWingMemMat);
      wp.add(innerCurvedMesh);

      // İç kanat tam simetrik zarif kavisli kaburga desteği (sol & sağ ayna simetrisi!)
      [
        { x: 1.55, z: -1.55, len: 3.1, yaw: 0.12 },
        { x: 3.15, z: -1.65, len: 3.35, yaw: -0.08 }
      ].forEach((ir) => {
        const iBone = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.058, ir.len, 6), waterRibMat);
        iBone.rotation.x = Math.PI * 0.5;
        iBone.rotation.z = s * ir.yaw;
        iBone.position.set(s * ir.x, -0.02, ir.z);
        wp.add(iBone);
      });

      const wo = register('water', outer);
      const outerCurvedMesh = new THREE.Mesh(createCurvedAquaticWingOuterGeo(s), waterWingMemMat);
      wo.add(outerCurvedMesh);

      // Kavisli zarif kanat parmak kaburgaları (uçları membranın içinde temiz biter, dışarı taşmaz!)
      [
        { x: 1.35, z: -1.85, len: 3.55, yaw: 0.22 },
        { x: 2.85, z: -2.02, len: 3.65, yaw: 0.44 },
        { x: 4.35, z: -1.82, len: 2.85, yaw: 0.68 }
      ].forEach((rib) => {
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.062, rib.len, 6), waterRibMat);
        bone.rotation.x = Math.PI * 0.5;
        bone.rotation.z = s * rib.yaw;
        bone.position.set(s * rib.x, -0.04, rib.z);
        wo.add(bone);
      });

      // Kanat ucundan arkaya süzülen akıcı su yüzgeci şeridi
      const tipRibbon = createAquaticFin(0.72, 2.55, -1.15, waterFinBrightMat);
      tipRibbon.position.set(s * 6.45, 0.02, -1.05);
      tipRibbon.rotation.set(-Math.PI * 0.5, 0, -s * 1.18);
      wo.add(tipRibbon);
      animatedRefs.waterFins.push({ mesh: tipRibbon, baseRotZ: -s * 1.18, amp: 0.14, phase: s * 0.7, axis: 'z' });
    });

    // KUYRUK: Kenarlarında akıcı çift yan yüzgeç şeridi + sırt yüzgeci + ucunda geniş kıvrımlı kuyruk yüzgeci!
    rig.tailSegments.forEach((seg, idx) => {
      if (idx >= 1 && idx <= 10) {
        const tg = register('water', seg);
        const taper = 1.0 - idx * 0.055;
        // Üst sırt kuyruk yüzgeci
        const topTailFin = createAquaticFin(0.55 * taper, 0.88 * taper, -0.4, waterFinMat);
        topTailFin.position.set(0, 0.44 * taper, -0.45);
        topTailFin.rotation.y = Math.PI * 0.5;
        tg.add(topTailFin);

        // KUYRUK KENARI YÜZGEÇLERİ (sağ & sol yan yüzgeçler!)
        if (idx >= 2) {
          const sideFinW = (0.48 + Math.sin(((idx - 2) / 9) * Math.PI) * 0.55);
          const sideFinL = 1.18;
          addSym(tg, (s, p) => {
            const sideFin = createAquaticFin(sideFinW, sideFinL, -0.35, idx % 2 === 0 ? waterFinBrightMat : waterFinMat);
            sideFin.position.set(s * (0.36 * taper), 0.0, -0.48);
            sideFin.rotation.set(-Math.PI * 0.5, 0, -s * 1.25);
            p.add(sideFin);
            animatedRefs.waterFins.push({
              mesh: sideFin,
              baseRotZ: -s * 1.25,
              amp: 0.12,
              phase: idx * 0.55 + s * 0.4,
              axis: 'z'
            });
          });
        }
      }
    });

    // KUYRUK UCU YÜZGEÇ KÜMESİ (Hilal şeklinde geniş deniz ejderhası yüzgeci + dikey üst yüzgeç!)
    const waTailTip = register('water', lastTail);
    const tailFluke = new THREE.Mesh(createCurvedTailFlukeGeo(), waterFinBrightMat);
    tailFluke.position.set(0, 0.02, -0.78);
    tailFluke.scale.set(1.22, 1.0, 1.32);
    waTailTip.add(tailFluke);
    animatedRefs.waterTailFluke.push(tailFluke);

    const tailVerticalFin = createAquaticFin(0.75, 2.25, -0.95, waterFinMat);
    tailVerticalFin.position.set(0, 0.05, -0.88);
    tailVerticalFin.rotation.set(-Math.PI * 0.48, Math.PI * 0.5, 0);
    waTailTip.add(tailVerticalFin);
    animatedRefs.waterFins.push({ mesh: tailVerticalFin, baseRotZ: 0.0, amp: 0.14, phase: 2.2, axis: 'z' });
  }

  function setElement(dragonId) {
    Object.keys(kits).forEach((key) => {
      const show = key === dragonId;
      kits[key].forEach((grp) => {
        grp.visible = show;
      });
    });
  }

  function update(elapsed, activeId, flightSpeed = 30) {
    if (activeId === 'fire') {
      const pulse = 0.92 + Math.sin(elapsed * 6.0) * 0.12;
      animatedRefs.fireEmbers.forEach((m) => m.scale.set(1.1 * pulse, 0.85 * pulse, 1.6 * pulse));
    } else if (activeId === 'lightning') {
      const flicker = 0.94 + Math.sin(elapsed * 18.0) * 0.08;
      animatedRefs.lightningPlasms.forEach((m) => {
        m.scale.setScalar(flicker);
      });
    } else if (activeId === 'venom') {
      const throb = 0.92 + Math.sin(elapsed * 4.5) * 0.11;
      animatedRefs.venomSacs.forEach((m, idx) => {
        const s = throb + Math.sin(elapsed * 4.5 + idx) * 0.04;
        m.scale.set(0.85 * s, 0.75 * s, 1.25 * s);
      });
    } else if (activeId === 'wind') {
      const spd = THREE.MathUtils.clamp(flightSpeed / 40.0, 0.4, 2.0);
      animatedRefs.windRibbons.forEach((m, idx) => {
        m.rotation.z = Math.sin(elapsed * 9.0 * spd + idx * 1.5) * 0.18;
      });
    } else if (activeId === 'water') {
      const spd = THREE.MathUtils.clamp(flightSpeed / 36.0, 0.45, 1.9);
      for (let i = 0; i < animatedRefs.waterFins.length; i++) {
        const f = animatedRefs.waterFins[i];
        f.mesh.rotation.z = f.baseRotZ + Math.sin(elapsed * 5.2 * spd + f.phase) * f.amp;
      }
      for (let i = 0; i < animatedRefs.waterTailFluke.length; i++) {
        animatedRefs.waterTailFluke[i].rotation.x = Math.sin(elapsed * 4.4 * spd) * 0.14;
      }
    }
  }

  return {
    setElement,
    update
  };
}
