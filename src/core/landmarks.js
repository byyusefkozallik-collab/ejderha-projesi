import * as THREE from 'three';
import {
  patchTriplanarRockDetail,
  getRoofTileSurfaceMaps
} from './proceduralTextures.js';

// Aşama 5: Seçilmiş Simge Yapılar (Seviye 3 — Odak Varlıklar)
// İstanbul Boğazı: Kız Kulesi + Köprü Kule/Askı Halatı/LED Aydınlatma Detayları
// Dikey Dağ: Zirve Arenası Antik Ejderha Sunak Kapısı & Büyük Mağara Nöbetçi Anıtları

/**
 * 1) İSTANBUL BOĞAZI — Seviye 3 Mimari Kız Kulesi (Maiden's Tower)
 *    Mevcut dairesel çarpışma alanı (r=16m, y=3.2m) ile birebir uyumlu.
 */
export function buildKizKulesiLandmark(stoneMat) {
  const group = new THREE.Group();
  const glowingMats = [];

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x52565c,
    roughness: 0.92,
    metalness: 0.05,
    flatShading: true
  });
  patchTriplanarRockDetail(rockMat, { scale: 0.18, normalStrength: 0.48, roughVariance: 0.16, colorStrength: 0.15 });

  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xf1eadc,
    roughness: 0.72,
    metalness: 0.04
  });
  patchTriplanarRockDetail(limestoneMat, { scale: 0.32, normalStrength: 0.22, roughVariance: 0.14, colorStrength: 0.07 });

  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb8,
    roughness: 0.78,
    metalness: 0.05
  });
  patchTriplanarRockDetail(warmStoneMat, { scale: 0.26, normalStrength: 0.30, roughVariance: 0.15, colorStrength: 0.09 });

  const roofMaps = getRoofTileSurfaceMaps();
  const tileRoofMat = new THREE.MeshStandardMaterial({
    color: 0xa63c2e,
    normalMap: roofMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: roofMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0.06
  });
  const leadDomeMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.34,
    metalness: 0.72
  });
  patchTriplanarRockDetail(leadDomeMat, { scale: 0.45, normalStrength: 0.16, roughVariance: 0.12, colorStrength: 0.05 });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.22,
    metalness: 0.90
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: new THREE.Color(0xffa938),
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.12
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfff7cc,
    emissive: new THREE.Color(0xffc247),
    emissiveIntensity: 1.35,
    roughness: 0.12
  });
  glowingMats.push(windowGlowMat, beaconMat);

  // A) Dalgakıran kayalık taban + sekizgen taş rıhtım platformu (y = 0 .. 3.2m)
  const reef = new THREE.Mesh(new THREE.CylinderGeometry(18.2, 21.5, 2.2, 12), rockMat);
  reef.position.y = 0.6;
  group.add(reef);

  const quay = new THREE.Mesh(new THREE.CylinderGeometry(15.6, 16.6, 2.6, 10), stoneMat || warmStoneMat);
  quay.position.y = 1.9;
  group.add(quay);

  // Rıhtım korkuluk duvarı ve 6 sıcak fener direği
  const parapet = new THREE.Mesh(new THREE.TorusGeometry(14.9, 0.42, 6, 20), warmStoneMat);
  parapet.rotation.x = Math.PI * 0.5;
  parapet.position.y = 3.45;
  group.add(parapet);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.3;
    const lx = Math.cos(ang) * 14.3;
    const lz = Math.sin(ang) * 14.3;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.8, 6), postMat);
    post.position.set(lx, 4.6, lz);
    group.add(post);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), windowGlowMat);
    lamp.position.set(lx, 6.1, lz);
    group.add(lamp);
  }

  // B) Alt avlu köşkü (kireçtaşı kemerli duvarlar + kiremit kırma çatı + sıcak ışıklı pencereler)
  const lowerHall = new THREE.Mesh(new THREE.BoxGeometry(15.4, 5.4, 12.6), limestoneMat);
  lowerHall.position.set(0, 5.9, 0.4);
  group.add(lowerHall);

  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(10.6, 3.0, 4), tileRoofMat);
  lowerRoof.rotation.y = Math.PI * 0.25;
  lowerRoof.scale.set(1.06, 1.0, 0.88);
  lowerRoof.position.set(0, 10.05, 0.4);
  group.add(lowerRoof);

  // Alt köşk kemerli pencereleri (ön ve arka cephe)
  [-4.8, -1.6, 1.6, 4.8].forEach((wx) => {
    [-5.95, 6.75].forEach((wz) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.2, 0.16), windowGlowMat);
      win.position.set(wx, 6.2, wz);
      group.add(win);
    });
  });

  // C) İkonik kare-prizma -> daralan ana kule gövdesi (y = 8.5 .. 22.5m)
  const towerLower = new THREE.Mesh(new THREE.BoxGeometry(8.2, 9.2, 8.2), limestoneMat);
  towerLower.position.set(0, 12.8, -0.4);
  group.add(towerLower);

  const towerMid = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.75, 5.6, 8), warmStoneMat);
  towerMid.rotation.y = Math.PI / 8;
  towerMid.position.set(0, 19.6, -0.4);
  group.add(towerMid);

  // Kule pencereleri
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.2), windowGlowMat);
    win.position.set(Math.sin(a) * 4.15, 14.2, -0.4 + Math.cos(a) * 4.15);
    win.rotation.y = a;
    group.add(win);
  }

  // D) Üst seyir balkonu (çıkmalı ahşap/taş galeri + kırmızı saçak kornişi)
  const balconyFloor = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 4.4, 1.0, 10), warmStoneMat);
  balconyFloor.position.set(0, 22.6, -0.4);
  group.add(balconyFloor);

  const balconyRail = new THREE.Mesh(new THREE.TorusGeometry(5.25, 0.22, 6, 16), tileRoofMat);
  balconyRail.rotation.x = Math.PI * 0.5;
  balconyRail.position.y = 23.65;
  balconyRail.position.z = -0.4;
  group.add(balconyRail);

  // E) Fener köşkü (8 ince sütun + parlayan deniz feneri çekirdeği + kurşun kubbe + altın alem)
  const lanternCore = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 3.6, 10), beaconMat);
  lanternCore.position.set(0, 24.9, -0.4);
  group.add(lanternCore);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.0, 6), limestoneMat);
    col.position.set(Math.cos(a) * 2.75, 25.0, -0.4 + Math.sin(a) * 2.75);
    group.add(col);
  }

  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.65, 0.55, 12), tileRoofMat);
  cornice.position.set(0, 27.1, -0.4);
  group.add(cornice);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.95, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), leadDomeMat);
  dome.scale.set(1.0, 1.35, 1.0);
  dome.position.set(0, 27.2, -0.4);
  group.add(dome);

  const finialPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 3.8, 6), goldMat);
  finialPole.position.set(0, 32.1, -0.4);
  group.add(finialPole);

  const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), goldMat);
  finialOrb.position.set(0, 32.8, -0.4);
  group.add(finialOrb);

  function update(elapsed, isNight) {
    const nightBoost = isNight ? 1.55 : 0.72;
    const pulse = 0.92 + Math.sin(elapsed * 2.4) * 0.08;
    windowGlowMat.emissiveIntensity = 0.65 * nightBoost;
    beaconMat.emissiveIntensity = 1.05 * nightBoost * pulse;
  }

  return { group, update };
}

/**
 * 2) İSTANBUL BOĞAZI — Köprü Mimari Yükseltmesi
 *    Su seviyesi beton dalgakıran ayakları, kule çapraz çelik bağlantıları, dikey askı halatları ve
 *    gece/gün batımı parlayan Boğaz Köprüsü LED kablo ışıkları (InstancedMesh — yüksek FPS).
 */
export function enhanceBosphorusBridgeDetails({
  mapGroup,
  bSpec,
  bIdx,
  cx,
  hw,
  bz,
  deckY,
  towerOffsets,
  curve,
  towerMat,
  cableMat,
  stoneMat
}) {
  const dummy = new THREE.Object3D();

  // A) Kule ayakları için su seviyesi beton dalgakıran pabuçları + üst kablo semerleri + çapraz kirişler + tepe ikaz ışıkları
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });

  towerOffsets.forEach((tOff) => {
    const tx = cx + tOff;
    // Deniz seviyesinde geniş kademeli köprü ayağı pabuçları
    const pierFooting = new THREE.Mesh(new THREE.BoxGeometry(10.5, 11.0, 26.5), stoneMat);
    pierFooting.position.set(tx, 4.5, bz);
    mapGroup.add(pierFooting);

    const pierCap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.2, 24.0), stoneMat);
    pierCap.position.set(tx, 10.6, bz);
    mapGroup.add(pierCap);

    // Kule kolları arasında diyagonal X-çelik çapraz destekler
    [72, 97].forEach((midY) => {
      [-1, 1].forEach((diagSign) => {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 21.5), towerMat);
        brace.position.set(tx, midY, bz);
        brace.rotation.x = diagSign * 0.56;
        mapGroup.add(brace);
      });
    });

    // Kule tepesinde kablo semer başlıkları ve havacılık ikaz fenerleri
    [-8.5, 8.5].forEach((tzOff) => {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 5.4), saddleMat);
      saddle.position.set(tx, 112.8, bz + tzOff);
      mapGroup.add(saddle);

      const avLight = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 8), beaconMat);
      avLight.position.set(tx, 114.9, bz + tzOff);
      mapGroup.add(avLight);
    });
  });

  // B) Dikey Askı Halatları (Suspender Cables) — tek InstancedMesh
  const suspCountPerSide = 30;
  const suspGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.0, 5);
  const suspInst = new THREE.InstancedMesh(suspGeo, cableMat, suspCountPerSide * 2);
  let sIdx = 0;
  const ptTmp = new THREE.Vector3();

  for (let i = 1; i <= suspCountPerSide; i++) {
    const u = i / (suspCountPerSide + 1);
    curve.getPoint(u, ptTmp);
    const len = ptTmp.y - deckY;
    if (len < 1.5) continue;
    [-9.5, 9.5].forEach((czOff) => {
      dummy.position.set(ptTmp.x, deckY + len * 0.5, bz + czOff);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      suspInst.setMatrixAt(sIdx++, dummy.matrix);
    });
  }
  suspInst.count = sIdx;
  suspInst.instanceMatrix.needsUpdate = true;
  mapGroup.add(suspInst);

  // C) Boğaz Köprüsü LED Kablo Aydınlatması (15 Temmuz: sıcak altın-kızıl | FSM: kraliyet mavi-turkuaz)
  const ledColorHex = bIdx === 0 ? 0xffb347 : 0x38bdf8;
  const ledMat = new THREE.MeshStandardMaterial({
    color: ledColorHex,
    emissive: new THREE.Color(ledColorHex),
    emissiveIntensity: 1.05,
    roughness: 0.2
  });
  const ledCountPerSide = 44;
  const ledGeo = new THREE.SphereGeometry(0.46, 6, 6);
  const ledInst = new THREE.InstancedMesh(ledGeo, ledMat, ledCountPerSide * 2);
  let lIdx = 0;
  for (let i = 0; i < ledCountPerSide; i++) {
    const u = (i + 0.5) / ledCountPerSide;
    curve.getPoint(u, ptTmp);
    [-9.5, 9.5].forEach((czOff) => {
      dummy.position.set(ptTmp.x, ptTmp.y + 0.45, bz + czOff);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ledInst.setMatrixAt(lIdx++, dummy.matrix);
    });
  }
  ledInst.instanceMatrix.needsUpdate = true;
  mapGroup.add(ledInst);

  return {
    update: (elapsed, isNight) => {
      const pulse = 0.88 + Math.sin(elapsed * 2.2 + bIdx * 1.4) * 0.12;
      ledMat.emissiveIntensity = (isNight ? 1.45 : 0.72) * pulse;
    }
  };
}

/**
 * 3) DİKEY DAĞ — Odak Anıt Yapıları (Seviye 3):
 *    - Zirve Arenası Antik Ejderha Sunak Kapısı + 5 Rünik Ateş Çanağı (dış kenarda, arena içi tamamen açık)
 *    - Büyük Mağara Güney (+Z) Girişi Antik Nöbetçi Taş Sütunları
 */
export function buildMountainHeroMonuments({
  root,
  arenaFloorY,
  arenaFlatRadius,
  entryRampEndZ,
  entryOuterFloorY,
  disposableGeos,
  disposableMats
}) {
  const obsidianStoneMat = new THREE.MeshStandardMaterial({
    color: 0x32343a,
    roughness: 0.84,
    metalness: 0.18,
    flatShading: true
  });
  patchTriplanarRockDetail(obsidianStoneMat, { scale: 0.12, normalStrength: 0.78, roughVariance: 0.22, colorStrength: 0.18 });

  const antiqueGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a342,
    roughness: 0.28,
    metalness: 0.85
  });
  patchTriplanarRockDetail(antiqueGoldMat, { scale: 0.38, normalStrength: 0.24, roughVariance: 0.14, colorStrength: 0.08 });
  const runeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffc864,
    emissive: new THREE.Color(0xff8c24),
    emissiveIntensity: 1.05,
    roughness: 0.2
  });
  const caveCrystalRuneMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: new THREE.Color(0x22d3ee),
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.22
  });
  disposableMats.push(obsidianStoneMat, antiqueGoldMat, runeGlowMat, caveCrystalRuneMat);

  // Özel GLSL Canlı Antik Tören Alevi Shader'ı (Sunak Kapısı + 5 Zirve Mangalı)
  const monumentTimeUniform = { value: 0.0 };
  const ceremonialFlameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: monumentTimeUniform },
    vertexShader: `
      uniform float uTime;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vec3 p = position;
        float h = clamp((p.y + 2.6) / 5.2, 0.0, 1.0);
        vH = h;
        // Yukarı doğru rüzgarda titreyen alev dili kıvrımı
        float sway = sin(uTime * 6.5 + h * 5.0 + p.x * 2.0) * 0.18 * h;
        float swayZ = cos(uTime * 5.4 + h * 4.5 + p.z * 2.0) * 0.14 * h;
        p.x += sway;
        p.z += swayZ;
        p.xz *= (1.0 - h * 0.45) * (1.0 + 0.08 * sin(uTime * 11.0 + h * 8.0));
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float rim = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float flicker = 0.85 + 0.15 * sin(uTime * 9.5 - vH * 10.0);
        vec3 colCore = vec3(1.45, 1.08, 0.36);
        vec3 colMid = vec3(1.25, 0.48, 0.06);
        vec3 colTip = vec3(0.75, 0.14, 0.02);
        vec3 col = mix(colCore, colMid, smoothstep(0.18, 0.62, vH));
        col = mix(col, colTip, smoothstep(0.58, 0.96, vH));
        float alpha = (1.0 - smoothstep(0.68, 1.0, vH)) * (0.35 + 0.65 * pow(rim, 0.7)) * flicker;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `
  });
  const runeHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffc456,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const crystalHaloMat = new THREE.MeshBasicMaterial({
    color: 0x38e4ff,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  disposableMats.push(ceremonialFlameMat, runeHaloMat, crystalHaloMat);

  // --- A) ZİRVE ARENASI: ANTİK EJDERHA SUNAK KAPISI (Güney kenar, r ≈ 134m) ---
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, arenaFloorY, arenaFlatRadius - 10.0);
  root.add(gateGroup);

  const pillarGeo = new THREE.CylinderGeometry(2.6, 4.2, 34.0, 6);
  const capGeo = new THREE.BoxGeometry(8.5, 3.2, 8.5);
  const runeStripGeo = new THREE.BoxGeometry(0.65, 22.0, 0.65);
  const flameOuterGeo = new THREE.ConeGeometry(1.75, 5.2, 10, 6);
  const flameCoreGeo = new THREE.OctahedronGeometry(1.25, 1);
  disposableGeos.push(pillarGeo, capGeo, runeStripGeo, flameOuterGeo, flameCoreGeo);

  const flameAnchors = [];
  const brazierFlames = [];

  [-18.0, 18.0].forEach((px) => {
    const pil = new THREE.Mesh(pillarGeo, obsidianStoneMat);
    pil.position.set(px, 17.0, 0);
    gateGroup.add(pil);

    const base = new THREE.Mesh(capGeo, obsidianStoneMat);
    base.position.set(px, 1.4, 0);
    gateGroup.add(base);

    const cap = new THREE.Mesh(capGeo, antiqueGoldMat);
    cap.scale.set(0.88, 0.7, 0.88);
    cap.position.set(px, 34.4, 0);
    gateGroup.add(cap);

    // Sütun yüzünde parlayan altın rün şeridi (ön ve arka)
    [-3.2, 3.2].forEach((rz) => {
      const rune = new THREE.Mesh(runeStripGeo, runeGlowMat);
      rune.position.set(px, 17.0, rz);
      gateGroup.add(rune);
    });

    // Sütun üstü tören ateş çanağı + çift katmanlı GLSL alev
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.5, 2.0, 8), obsidianStoneMat);
    bowl.position.set(px, 36.2, 0);
    gateGroup.add(bowl);

    const flameCore = new THREE.Mesh(flameCoreGeo, runeGlowMat);
    flameCore.scale.set(0.85, 1.35, 0.85);
    flameCore.position.set(px, 38.0, 0);
    gateGroup.add(flameCore);
    brazierFlames.push(flameCore);

    const flameTongue = new THREE.Mesh(flameOuterGeo, ceremonialFlameMat);
    flameTongue.position.set(px, 39.6, 0);
    gateGroup.add(flameTongue);

    flameAnchors.push({ x: px, y: arenaFloorY + 38.2, z: arenaFlatRadius - 10.0, isCyan: false });
  });

  // Kırık antik üst kemer lentosu + parlayan rünik enerji halkası
  const archGeo = new THREE.TorusGeometry(18.0, 2.2, 6, 18, Math.PI * 0.82);
  disposableGeos.push(archGeo);
  const arch = new THREE.Mesh(archGeo, obsidianStoneMat);
  arch.position.set(0, 29.0, 0);
  arch.rotation.z = Math.PI * 0.09;
  gateGroup.add(arch);

  const archRuneGeo = new THREE.TorusGeometry(16.1, 0.28, 6, 20, Math.PI * 0.78);
  disposableGeos.push(archRuneGeo);
  const archRune = new THREE.Mesh(archRuneGeo, runeGlowMat);
  archRune.position.set(0, 29.0, 0);
  archRune.rotation.z = Math.PI * 0.11;
  gateGroup.add(archRune);

  const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), antiqueGoldMat);
  keystone.scale.set(1.1, 1.45, 0.85);
  keystone.position.set(0, 47.2, 0);
  gateGroup.add(keystone);

  const keystoneHaloGeo = new THREE.RingGeometry(4.4, 5.2, 24);
  disposableGeos.push(keystoneHaloGeo);
  const keystoneHalo = new THREE.Mesh(keystoneHaloGeo, runeHaloMat);
  keystoneHalo.position.set(0, 47.2, 0);
  gateGroup.add(keystoneHalo);

  // Zirve Arenası çevresinde 5 rünik tören mangalı (r = 135m, savaş alanını engellemez)
  const brazierBaseGeo = new THREE.CylinderGeometry(1.8, 3.0, 7.5, 6);
  const brazierCollarGeo = new THREE.TorusGeometry(2.05, 0.28, 6, 12);
  disposableGeos.push(brazierBaseGeo, brazierCollarGeo);

  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI * 0.78 + (i / 5) * Math.PI * 2;
    const bx = Math.cos(ang) * (arenaFlatRadius - 9.0);
    const bz = Math.sin(ang) * (arenaFlatRadius - 9.0);
    // Kapıyla üst üste binmesin
    if (bz > arenaFlatRadius - 32.0 && Math.abs(bx) < 34.0) continue;

    const stand = new THREE.Mesh(brazierBaseGeo, obsidianStoneMat);
    stand.position.set(bx, arenaFloorY + 3.5, bz);
    root.add(stand);

    const collar = new THREE.Mesh(brazierCollarGeo, antiqueGoldMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(bx, arenaFloorY + 7.2, bz);
    root.add(collar);

    const fl = new THREE.Mesh(flameCoreGeo, runeGlowMat);
    fl.scale.set(0.85, 1.45, 0.85);
    fl.position.set(bx, arenaFloorY + 8.6, bz);
    root.add(fl);
    brazierFlames.push(fl);

    const outerFl = new THREE.Mesh(flameOuterGeo, ceremonialFlameMat);
    outerFl.scale.set(0.95, 1.05, 0.95);
    outerFl.position.set(bx, arenaFloorY + 10.2, bz);
    root.add(outerFl);

    flameAnchors.push({ x: bx, y: arenaFloorY + 8.8, z: bz, isCyan: false });
  }

  // --- B) BÜYÜK MAĞARA GÜNEY (+Z) GİRİŞİ ANTİK NÖBETÇİ SÜTUNLARI ---
  const sentinelGeo = new THREE.CylinderGeometry(2.8, 4.6, 36.0, 6);
  const sentinelCrystalGeo = new THREE.OctahedronGeometry(2.6, 0);
  const sentinelHaloGeo = new THREE.TorusGeometry(4.2, 0.16, 6, 22);
  disposableGeos.push(sentinelGeo, sentinelCrystalGeo, sentinelHaloGeo);
  const sentinelCrystals = [];
  const sentinelHalos = [];

  [-38.0, 38.0].forEach((sx) => {
    const sz = entryRampEndZ - 14.0;
    const sy = entryOuterFloorY + 4.0;

    const pil = new THREE.Mesh(sentinelGeo, obsidianStoneMat);
    pil.position.set(sx, sy + 16.0, sz);
    pil.rotation.z = sx < 0 ? -0.08 : 0.08;
    root.add(pil);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.45, 6, 12), antiqueGoldMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(sx, sy + 28.0, sz);
    root.add(ring);

    const crys = new THREE.Mesh(sentinelCrystalGeo, caveCrystalRuneMat);
    crys.scale.set(0.85, 1.75, 0.85);
    crys.position.set(sx, sy + 37.5, sz);
    root.add(crys);
    sentinelCrystals.push(crys);

    const cHalo = new THREE.Mesh(sentinelHaloGeo, crystalHaloMat);
    cHalo.position.set(sx, sy + 37.5, sz);
    cHalo.rotation.x = Math.PI * 0.35;
    root.add(cHalo);
    sentinelHalos.push(cHalo);

    flameAnchors.push({ x: sx, y: sy + 37.5, z: sz, isCyan: true });
  });

  // Tüm anıt alevlerinden ve nöbetçi kristallerden yükselen tek GPU kıvılcım sistemi
  const sparksPerAnchor = 22;
  const totalSparks = flameAnchors.length * sparksPerAnchor;
  const spPos = new Float32Array(totalSparks * 3);
  const spSeed = new Float32Array(totalSparks);
  const spType = new Float32Array(totalSparks);
  let sPtr = 0;
  flameAnchors.forEach((anc, aIdx) => {
    for (let k = 0; k < sparksPerAnchor; k++) {
      spPos[sPtr * 3] = anc.x;
      spPos[sPtr * 3 + 1] = anc.y;
      spPos[sPtr * 3 + 2] = anc.z;
      spSeed[sPtr] = ((aIdx * 17 + k * 31) % 997) / 997.0;
      spType[sPtr] = anc.isCyan ? 1.0 : 0.0;
      sPtr++;
    }
  });
  const monumentSparkGeo = new THREE.BufferGeometry();
  monumentSparkGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  monumentSparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(spSeed, 1));
  monumentSparkGeo.setAttribute('aType', new THREE.BufferAttribute(spType, 1));
  const monumentSparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: monumentTimeUniform },
    vertexShader: `
      uniform float uTime;
      attribute float aSeed;
      attribute float aType;
      varying float vAlpha;
      varying float vType;
      void main() {
        float life = fract(aSeed + uTime * (0.36 + fract(aSeed * 9.3) * 0.24));
        float ang = aSeed * 62.83 + life * 4.5;
        vec3 p = position;
        float rad = (aType > 0.5 ? 4.2 : 2.6) * (0.35 + life * 0.85);
        p.x += cos(ang) * rad;
        p.z += sin(ang) * rad;
        p.y += (aType > 0.5 ? sin(life * 6.283) * 3.8 : life * 12.5);

        float fade = smoothstep(0.0, 0.16, life) * (1.0 - smoothstep(0.55, 1.0, life));
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float distFade = 1.0 - smoothstep(180.0, 460.0, -mvPos.z);
        vAlpha = fade * distFade * 0.9;
        vType = aType;
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((3.2 + (1.0 - life) * 2.8) * (180.0 / max(-mvPos.z, 15.0)), 1.5, 8.5);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vType;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = pow(1.0 - d, 2.0);
        vec3 col = mix(vec3(1.35, 0.78, 0.20), vec3(0.42, 0.96, 1.25), vType);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `
  });
  const monumentSparks = new THREE.Points(monumentSparkGeo, monumentSparkMat);
  monumentSparks.frustumCulled = false;
  root.add(monumentSparks);
  disposableGeos.push(monumentSparkGeo);
  disposableMats.push(monumentSparkMat);

  function update(elapsed) {
    monumentTimeUniform.value = elapsed;
    const pulse = 0.88 + Math.sin(elapsed * 3.1) * 0.14;
    runeGlowMat.emissiveIntensity = 1.02 * pulse;
    caveCrystalRuneMat.emissiveIntensity = 0.88 + Math.sin(elapsed * 2.2) * 0.16;
    keystone.rotation.y = elapsed * 0.45;
    keystoneHalo.rotation.z = -elapsed * 0.55;
    runeHaloMat.opacity = 0.36 + Math.sin(elapsed * 2.6) * 0.14;
    brazierFlames.forEach((fl, idx) => {
      fl.rotation.y = elapsed * 1.6 + idx;
      fl.scale.y = 1.35 + Math.sin(elapsed * 5.6 + idx * 1.7) * 0.22;
    });
    sentinelCrystals.forEach((cr, idx) => {
      cr.rotation.y = elapsed * 0.8 + idx * 1.5;
      cr.position.y = entryOuterFloorY + 41.5 + Math.sin(elapsed * 1.8 + idx * 2.0) * 0.85;
    });
    sentinelHalos.forEach((hl, idx) => {
      hl.rotation.z = elapsed * (idx === 0 ? 0.9 : -0.9);
      hl.rotation.y = elapsed * 0.45;
      hl.position.y = sentinelCrystals[idx].position.y;
    });
  }

  return { update };
}
