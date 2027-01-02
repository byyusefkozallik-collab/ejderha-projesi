import * as THREE from 'three';
import {
  playFireballExplosion,
  playFireArrowLaunch,
  playRemoteFireBreathBurst,
  playLightningSpearImpact,
  playGiantSpearImpact,
  playRemoteLightningBeamBurst,
  playFrostBladeSlash,
  playFrostGlacierLaunch
} from '../core/audio.js';

// ============================================================================
// TAM 20 YETENEK DESTEKLİ UZAK OYUNCU VFX OYNATICISI (Remote VFX Renderer)
// Sıfır çalışma zamanı PointLight, paylaşımlı hafif geometriler, temiz dispose!
// Her ejderhanın tüm 4 yeteneğini kendi gerçek görsel kimliğiyle çizer.
// ============================================================================

const ELEMENT_COLORS = {
  fire: { main: 0xff6b00, hot: 0xffe066 },
  frost: { main: 0x38bdf8, hot: 0xf0f9ff },
  lightning: { main: 0xa855f7, hot: 0x38f2ff },
  venom: { main: 0x4ade80, hot: 0xbef264 },
  wind: { main: 0xbae6fd, hot: 0xffffff },
  water: { main: 0x054682, hot: 0x1674c0 }
};

export function createRemoteVfxSystem(scene) {
  const sharedSphereGeo = new THREE.SphereGeometry(1.0, 12, 10);
  const sharedArrowGeo = new THREE.ConeGeometry(0.45, 5.2, 7);
  sharedArrowGeo.rotateX(Math.PI / 2);
  const sharedSpearGeo = new THREE.CylinderGeometry(0.18, 0.08, 10.5, 7);
  sharedSpearGeo.rotateX(Math.PI / 2);
  const sharedBeamGeo = new THREE.CylinderGeometry(0.45, 0.55, 1.0, 10, 1, true);
  sharedBeamGeo.rotateX(Math.PI / 2);
  const sharedVertCylGeo = new THREE.CylinderGeometry(1.0, 0.28, 1.0, 14, 1, true);
  const sharedHorizCylGeo = new THREE.CylinderGeometry(1.0, 0.36, 1.0, 14, 1, true);
  sharedHorizCylGeo.rotateX(Math.PI / 2);
  const sharedRingGeo = new THREE.RingGeometry(0.68, 1.0, 28);
  sharedRingGeo.rotateX(-Math.PI / 2);
  const sharedDiscGeo = new THREE.CircleGeometry(1.0, 22);
  sharedDiscGeo.rotateX(-Math.PI / 2);
  const sharedFrostCrescentGeo = new THREE.TorusGeometry(4.8, 0.42, 6, 18, Math.PI * 0.78);
  sharedFrostCrescentGeo.rotateX(Math.PI / 2);
  const sharedWindSlashGeo = new THREE.TorusGeometry(6.8, 0.85, 6, 18, Math.PI * 0.72);
  const sharedBoltRodGeo = new THREE.CylinderGeometry(0.28, 0.12, 1.0, 5);
  sharedBoltRodGeo.translate(0, 0.5, 0);

  const MAX_REMOTE_EFFECTS = 80;
  const activeEffects = [];
  const trackedById = new Map();
  const tmpDir = new THREE.Vector3();
  const tmpAudioPos = new THREE.Vector3();
  let lastRemoteFireBurstMs = 0;
  let lastRemoteFireBreathMs = 0;
  let lastRemoteLightBurstMs = 0;
  let lastRemoteLightBeamMs = 0;
  let lastRemoteFrostSlashMs = 0;
  let lastRemoteGlacierMs = 0;

  function removeEffectAt(idx) {
    const fx = activeEffects[idx];
    if (!fx) return;
    if (fx.oid && trackedById.get(fx.oid) === fx) {
      trackedById.delete(fx.oid);
    }
    scene.remove(fx.grp);
    fx.mats.forEach((m) => m.dispose());
    activeEffects.splice(idx, 1);
  }

  function spawnRemoteVfx(payload) {
    if (!payload) return;
    // Yoğun çok oyunculu çatışmada draw call patlamasını önlemek için en eski izsiz efekti temizle
    while (activeEffects.length >= MAX_REMOTE_EFFECTS) {
      removeEffectAt(0);
    }
    const elem = payload.elem || 'fire';
    const pal = ELEMENT_COLORS[elem] || ELEMENT_COLORS.fire;
    const mainCol = payload.col !== undefined ? payload.col : pal.main;
    const hotCol = pal.hot;
    const kind = payload.kind || 'fireball';
    const power = THREE.MathUtils.clamp(payload.p || 1.0, 0.35, 3.5);

    const ox = payload.ox || 0;
    const oy = payload.oy || 0;
    const oz = payload.oz || 0;
    tmpDir.set(payload.dx || 0, payload.dy || 0, payload.dz || 1);
    if (tmpDir.lengthSq() < 0.0001) tmpDir.set(0, 0, 1);
    else tmpDir.normalize();

    // İzlenen bir nesneyi erken patlatma (Rüzgar 4 manuel patlatma / Zehir 3 koza patlatma / ok / mızrak isabeti)
    if (kind === 'detonate_id' && payload.oid) {
      const existing = trackedById.get(payload.oid);
      if (existing) {
        const i = activeEffects.indexOf(existing);
        if (i >= 0) removeEffectAt(i);
      }
      // Ardından patlama halkasını da çiz!
      spawnRemoteVfx({ ...payload, kind: 'burst', oid: undefined });
      return;
    }

    // İzlenen bir nesneyi yüzeye yapıştırma (Zehir 3 Toksik Koza)
    if (kind === 'stick_id' && payload.oid) {
      const existing = trackedById.get(payload.oid);
      if (existing) {
        existing.grp.position.set(ox, oy, oz);
        existing.vel.set(0, 0, 0);
        existing.gravity = 0;
        existing.spin = false;
        existing.age = 0;
        existing.maxLife = 45.0;
      }
      return;
    }

    // 1) PATLAMA / NOVA (Ateş, Kar Fırtınası, Zehir, Rüzgar Şoku)
    if (kind === 'burst' || kind === 'blizzard_nova') {
      if (elem === 'fire' && kind === 'burst') {
        const nowMs = performance.now();
        if (nowMs - lastRemoteFireBurstMs > 70) {
          lastRemoteFireBurstMs = nowMs;
          tmpAudioPos.set(ox, oy, oz);
          playFireballExplosion(power, tmpAudioPos);
        }
      } else if (elem === 'lightning' && kind === 'burst') {
        const nowMs = performance.now();
        if (nowMs - lastRemoteLightBurstMs > 70) {
          lastRemoteLightBurstMs = nowMs;
          tmpAudioPos.set(ox, oy, oz);
          const rad = payload.rad || 6;
          if (rad >= 11 || power >= 1.6) {
            playGiantSpearImpact(tmpAudioPos);
          } else {
            playLightningSpearImpact(tmpAudioPos);
          }
        }
      }
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      const isIce = kind === 'blizzard_nova' || elem === 'frost';
      const sphereMat = new THREE.MeshBasicMaterial({
        color: isIce ? 0x38bdf8 : mainCol,
        transparent: true,
        opacity: isIce ? 0.36 : 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const sphere = new THREE.Mesh(sharedSphereGeo, sphereMat);
      grp.add(sphere);

      const ringMat = new THREE.MeshBasicMaterial({
        color: isIce ? 0xf0f9ff : hotCol,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      grp.add(ring);
      scene.add(grp);

      activeEffects.push({
        type: 'burst',
        grp,
        sphere,
        ring,
        mats: [sphereMat, ringMat],
        targetR: (payload.rad || 8.5) * power,
        age: 0,
        maxLife: isIce ? 1.15 : 0.68
      });
      return;
    }

    // 2) YERDEKİ LAV HAVUZU (Alev 3 Meteor Yağmuru)
    if (kind === 'lava_pool') {
      const grp = new THREE.Group();
      grp.position.set(ox, oy + 0.35, oz);
      const rad = payload.rad || 6.5;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff5a00,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const outer = new THREE.Mesh(sharedDiscGeo, mat);
      outer.scale.setScalar(rad);
      const inner = new THREE.Mesh(sharedDiscGeo, coreMat);
      inner.position.y = 0.08;
      inner.scale.setScalar(rad * 0.62);
      grp.add(outer, inner);
      scene.add(grp);

      activeEffects.push({
        type: 'pool',
        grp,
        mats: [mat, coreMat],
        age: 0,
        maxLife: payload.life || 9.5
      });
      return;
    }

    // 3) YILDIRIM 1: GÖKTEN DÜŞEN DİKEY ŞİMŞEK
    if (kind === 'light_strike') {
      if (payload.oid) {
        const existing = trackedById.get(payload.oid);
        if (existing) {
          const idx = activeEffects.indexOf(existing);
          if (idx >= 0) removeEffectAt(idx);
        }
      }
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      const colMat = new THREE.MeshBasicMaterial({
        color: 0xeefcff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const col = new THREE.Mesh(sharedBoltRodGeo, colMat);
      col.scale.set(1.6, 130, 1.6);
      const halo = new THREE.Mesh(sharedBoltRodGeo, haloMat);
      halo.scale.set(4.2, 130, 4.2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.y = 0.6;
      grp.add(col, halo, ring);
      scene.add(grp);

      activeEffects.push({
        type: 'strike',
        grp,
        ring,
        mats: [colMat, haloMat, ringMat],
        age: 0,
        maxLife: 0.48
      });
      return;
    }

    // 4) YILDIRIM 4: 12 KALIN UZUN RADYAL 3D YILDIRIM PATLAMASI!
    if (kind === 'radial_bolts') {
      if (payload.oid) {
        const existing = trackedById.get(payload.oid);
        if (existing) {
          const idx = activeEffects.indexOf(existing);
          if (idx >= 0) removeEffectAt(idx);
        }
      }
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const boltMatA = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const boltMatB = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const core = new THREE.Mesh(sharedSphereGeo, coreMat);
      core.scale.setScalar(3.2);
      grp.add(core);

      for (let b = 0; b < 12; b++) {
        const rod = new THREE.Mesh(sharedBoltRodGeo, b % 2 === 0 ? boltMatA : boltMatB);
        const theta = (b / 12) * Math.PI * 2 + (b % 3) * 0.25;
        const elev = ((b % 5) - 2) * 0.42;
        rod.rotation.set(Math.PI * 0.5 + elev, theta, 0);
        const len = 18.0 + (b % 4) * 7.5;
        rod.scale.set(1.65, len, 1.65);
        grp.add(rod);
      }
      scene.add(grp);

      activeEffects.push({
        type: 'radial_bolts',
        grp,
        core,
        mats: [coreMat, boltMatA, boltMatB],
        age: 0,
        maxLife: 0.62
      });
      return;
    }

    // 5) YILDIRIM 2: MOR YILDIRIM LAZER IŞINI
    if (kind === 'light_beam') {
      const nowMs = performance.now();
      if (nowMs - lastRemoteLightBeamMs > 2800) {
        lastRemoteLightBeamMs = nowMs;
        tmpAudioPos.set(ox, oy, oz);
        playRemoteLightningBeamBurst(tmpAudioPos);
      }
      const len = payload.len || 120.0;
      const rad = payload.rad || 1.45;
      const grp = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xeefcff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const core = new THREE.Mesh(sharedBeamGeo, coreMat);
      core.scale.set(rad * 0.55, rad * 0.55, len);
      const outer = new THREE.Mesh(sharedBeamGeo, outerMat);
      outer.scale.set(rad * 1.45, rad * 1.45, len);
      grp.add(core, outer);
      grp.position.set(ox + tmpDir.x * len * 0.5, oy + tmpDir.y * len * 0.5, oz + tmpDir.z * len * 0.5);
      grp.lookAt(ox + tmpDir.x * (len + 10), oy + tmpDir.y * (len + 10), oz + tmpDir.z * (len + 10));
      scene.add(grp);

      activeEffects.push({
        type: 'beam',
        grp,
        mats: [coreMat, outerMat],
        age: 0,
        maxLife: 0.18
      });
      return;
    }

    // 5B) SU 1: TAZYİKLİ SU LAZERİ (İnce yüksek basınçlı su şeridi!)
    if (kind === 'water_jet') {
      const len = payload.len || 140.0;
      const rad = payload.rad || 0.45;
      const grp = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0x0d72b8,
        transparent: true,
        opacity: 0.94,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x033366,
        transparent: true,
        opacity: 0.68,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const core = new THREE.Mesh(sharedBeamGeo, coreMat);
      core.scale.set(rad * 0.65, rad * 0.65, len);
      const outer = new THREE.Mesh(sharedBeamGeo, outerMat);
      outer.scale.set(rad * 1.85, rad * 1.85, len);
      grp.add(core, outer);
      grp.position.set(ox + tmpDir.x * len * 0.5, oy + tmpDir.y * len * 0.5, oz + tmpDir.z * len * 0.5);
      grp.lookAt(ox + tmpDir.x * (len + 10), oy + tmpDir.y * (len + 10), oz + tmpDir.z * (len + 10));
      scene.add(grp);

      activeEffects.push({
        type: 'beam',
        grp,
        mats: [coreMat, outerMat],
        age: 0,
        maxLife: 0.34
      });
      return;
    }

    // 5C) SU 2: EJDERHA BOYUTUNDA SU KABARCIĞI!
    if (kind === 'water_bubble') {
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      const rad = payload.rad || 4.5;
      const shellMat = new THREE.MeshBasicMaterial({
        color: 0x054682,
        transparent: true,
        opacity: 0.46,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const rimMat = new THREE.MeshBasicMaterial({
        color: 0x1674c0,
        transparent: true,
        opacity: 0.66,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      const shell = new THREE.Mesh(sharedSphereGeo, shellMat);
      shell.scale.setScalar(rad);
      const ring = new THREE.Mesh(sharedRingGeo, rimMat);
      ring.scale.setScalar(rad * 1.05);
      grp.add(shell, ring);
      scene.add(grp);

      const fxEntry = {
        type: 'proj',
        oid: payload.oid || null,
        grp,
        mats: [shellMat, rimMat],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 78),
        gravity: 0,
        flatRange: 0,
        traveled: 0,
        spin: true,
        age: 0,
        maxLife: payload.life || 3.4
      };
      activeEffects.push(fxEntry);
      if (fxEntry.oid) trackedById.set(fxEntry.oid, fxEntry);
      return;
    }

    // 5D) SU 4: DEVASA YATAY SU HORTUMU!
    if (kind === 'water_vortex') {
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);
      const m1 = new THREE.MeshBasicMaterial({ color: 0x022147, transparent: true, opacity: 0.56, blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false });
      const m2 = new THREE.MeshBasicMaterial({ color: 0x054682, transparent: true, opacity: 0.60, blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false });
      const m3 = new THREE.MeshBasicMaterial({ color: 0x1674c0, transparent: true, opacity: 0.64, blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false });
      const c1 = new THREE.Mesh(sharedHorizCylGeo, m1);
      const c2 = new THREE.Mesh(sharedHorizCylGeo, m2);
      c2.scale.set(0.74, 0.74, 0.96);
      const c3 = new THREE.Mesh(sharedHorizCylGeo, m3);
      c3.scale.set(0.42, 0.42, 0.9);
      grp.add(c1, c2, c3);
      scene.add(grp);

      const rad = payload.rad || 10.8;
      activeEffects.push({
        type: 'glacier',
        grp,
        cyls: [c1, c2, c3],
        mats: [m1, m2, m3],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 62.0),
        startR: rad * 0.7,
        endR: rad * 1.05,
        age: 0,
        maxLife: payload.life || 3.8
      });
      return;
    }

    // 6) NEFES BULUTLARI (Alev 2, Buz 2 mat soğuk toz, Zehir 1 yeşil alev & uzun süren gaz bulutu!)
    if (kind === 'fire_breath' || kind === 'frost_breath' || kind === 'venom_flame' || kind === 'venom_gas') {
      if (kind === 'fire_breath') {
        const nowMs = performance.now();
        if (nowMs - lastRemoteFireBreathMs > 420) {
          lastRemoteFireBreathMs = nowMs;
          tmpAudioPos.set(ox, oy, oz);
          playRemoteFireBreathBurst(tmpAudioPos);
        }
      }
      const isMatte = kind === 'frost_breath' || kind === 'venom_gas';
      const isGas = kind === 'venom_gas';
      const col =
        kind === 'frost_breath'
          ? (Math.random() > 0.45 ? 0xe0f2fe : 0x7dd3fc)
          : kind === 'venom_gas'
            ? 0x65a30d
            : kind === 'venom_flame'
              ? 0x22c55e
              : (Math.random() > 0.4 ? 0xff7b00 : 0xffbe0b);
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: isGas ? 0.44 : isMatte ? 0.54 : 0.68,
        blending: isMatte ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(sharedSphereGeo, mat);
      mesh.position.set(ox, oy, oz);
      const startSc = (isGas ? 2.2 : 1.7) * power;
      mesh.scale.setScalar(startSc);
      scene.add(mesh);

      activeEffects.push({
        type: isGas ? 'gas' : 'breath',
        grp: mesh,
        mats: [mat],
        vel: tmpDir.clone().multiplyScalar(payload.spd || (isGas ? 44.0 : 76.0)),
        baseScale: startSc,
        endScaleMult: isGas ? 3.2 : 3.4,
        age: 0,
        maxLife: payload.life || (isGas ? 5.2 : 0.66)
      });
      return;
    }

    // 7) BUZ 1: ADULA BUZUL KILICI YAY DALGASI (Kar beyazı + buz mavisi kavisli hilal!)
    if (kind === 'frost_slash') {
      const nowMs = performance.now();
      if (nowMs - lastRemoteFrostSlashMs > 70) {
        lastRemoteFrostSlashMs = nowMs;
        tmpAudioPos.set(ox, oy, oz);
        playFrostBladeSlash(payload.step || 1, tmpAudioPos);
      }
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);
      const tilt = payload.tilt || 0;
      grp.rotation.z += tilt;

      const iceMat = new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const snowMat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const outerArc = new THREE.Mesh(sharedFrostCrescentGeo, iceMat);
      outerArc.scale.set(1.25 * power, 1.0, 1.25 * power);
      const innerArc = new THREE.Mesh(sharedFrostCrescentGeo, snowMat);
      innerArc.scale.set(1.08 * power, 0.55, 1.08 * power);
      grp.add(outerArc, innerArc);
      scene.add(grp);

      activeEffects.push({
        type: 'proj',
        grp,
        mats: [iceMat, snowMat],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 118.0),
        gravity: 0,
        age: 0,
        maxLife: payload.life || 1.35
      });
      return;
    }

    // 8) BUZ 4: POMPALI GİBİ GENİŞLEYEN 4 RENKLİ YATAY BUZUL HORTUMU!
    if (kind === 'glacier_tornado') {
      const nowMs = performance.now();
      if (nowMs - lastRemoteGlacierMs > 800) {
        lastRemoteGlacierMs = nowMs;
        tmpAudioPos.set(ox, oy, oz);
        playFrostGlacierLaunch(tmpAudioPos);
      }
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);

      const m1 = new THREE.MeshBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const m2 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const m3 = new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const c1 = new THREE.Mesh(sharedHorizCylGeo, m1);
      const c2 = new THREE.Mesh(sharedHorizCylGeo, m2);
      c2.scale.set(0.76, 0.76, 0.96);
      const c3 = new THREE.Mesh(sharedHorizCylGeo, m3);
      c3.scale.set(0.46, 0.46, 0.9);
      grp.add(c1, c2, c3);
      scene.add(grp);

      activeEffects.push({
        type: 'glacier',
        grp,
        cyls: [c1, c2, c3],
        mats: [m1, m2, m3],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 64.0),
        startR: 6.8,
        endR: 28.0 * Math.min(1.3, 0.8 + power * 0.25),
        age: 0,
        maxLife: payload.life || 3.4
      });
      return;
    }

    // 9) RÜZGAR 2: DİKEY 3D HORTUM GİRDABI!
    if (kind === 'wind_tornado') {
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      const mOut = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const mCore = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const outCyl = new THREE.Mesh(sharedVertCylGeo, mOut);
      outCyl.scale.set(9.5 * power, 36.0 * power, 9.5 * power);
      const coreCyl = new THREE.Mesh(sharedVertCylGeo, mCore);
      coreCyl.scale.set(4.5 * power, 34.0 * power, 4.5 * power);
      grp.add(outCyl, coreCyl);
      scene.add(grp);

      activeEffects.push({
        type: 'tornado',
        grp,
        cyls: [outCyl, coreCyl],
        mats: [mOut, mCore],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 54.0),
        age: 0,
        maxLife: payload.life || 4.2
      });
      return;
    }

    // 10) RÜZGAR 2: YATAY İTME DALGASI
    if (kind === 'wind_wave') {
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const cyl = new THREE.Mesh(sharedHorizCylGeo, mat);
      cyl.scale.set(7.5 * power, 7.5 * power, 14.0);
      grp.add(cyl);
      scene.add(grp);

      activeEffects.push({
        type: 'proj',
        grp,
        mats: [mat],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 115.0),
        gravity: 0,
        age: 0,
        maxLife: payload.life || 0.9
      });
      return;
    }

    // 11) RÜZGAR 3: DEV RÜZGAR KILICI EĞİK DİKEY KESMESİ!
    if (kind === 'wind_slash') {
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);
      grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);
      const mOut = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const mCore = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const blade = new THREE.Mesh(sharedWindSlashGeo, mOut);
      blade.rotation.z = Math.PI * 0.5 + 0.18;
      blade.scale.set(1.25 * power, 1.25 * power, 2.2 * power);
      const core = new THREE.Mesh(sharedWindSlashGeo, mCore);
      core.rotation.z = Math.PI * 0.5 + 0.18;
      core.scale.set(1.12 * power, 1.12 * power, 1.2 * power);
      grp.add(blade, core);
      scene.add(grp);

      activeEffects.push({
        type: 'proj',
        grp,
        mats: [mOut, mCore],
        vel: tmpDir.clone().multiplyScalar(payload.spd || 128.0),
        gravity: 0,
        age: 0,
        maxLife: payload.life || 1.65
      });
      return;
    }

    // 12) UÇAN MERMİLER (Ateş Topu, Meteor, Alev Oku, Yıldırım 1/4 Mızrağı, Zehir Koza/Asit Topu, Rüzgar Oku/Topu)
    const grp = new THREE.Group();
    grp.position.set(ox, oy, oz);
    grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);

    const isFireArrow = kind === 'fire_arrow';
    if (isFireArrow) {
      tmpAudioPos.set(ox, oy, oz);
      playFireArrowLaunch(THREE.MathUtils.clamp((power - 0.75) / 0.9, 0, 1), tmpAudioPos);
    }
    const isSpear = kind === 'light_spear' || kind === 'giant_spear';
    const isArrow = kind === 'wind_arrow' || isFireArrow;
    const isCocoon = kind === 'venom_cocoon';
    const isAcidOrb = kind === 'acid_orb';
    const isWindOrb = kind === 'wind_orb';
    const normalBlend = isFireArrow || isAcidOrb;

    const coreCol = isFireArrow
      ? 0xffbe0b
      : isCocoon
        ? 0x39ff14
        : isAcidOrb
          ? 0x65a30d
          : isSpear
            ? 0xeefcff
            : hotCol;
    const auraCol = isFireArrow
      ? 0xe63900
      : isCocoon
        ? 0x22c55e
        : isAcidOrb
          ? 0x4d7c0f
          : mainCol;

    const coreMat = new THREE.MeshBasicMaterial({
      color: coreCol,
      transparent: true,
      opacity: isAcidOrb ? 0.94 : 0.92,
      blending: normalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: auraCol,
      transparent: true,
      opacity: isFireArrow ? 0.65 : isWindOrb ? 0.42 : 0.48,
      blending: normalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });

    const coreGeo = isSpear ? sharedSpearGeo : isArrow ? sharedArrowGeo : sharedSphereGeo;
    const core = new THREE.Mesh(coreGeo, coreMat);
    const sz = isWindOrb
      ? 3.8 * power
      : kind === 'giant_spear'
        ? 1.85 * power
        : isFireArrow
          ? 1.45 * power
          : isAcidOrb
            ? 1.85 * power
            : isCocoon
              ? 1.15
              : (0.95 + power * 0.55);
    core.scale.setScalar(sz);
    grp.add(core);

    const aura = new THREE.Mesh(sharedSphereGeo, auraMat);
    if (isSpear || isArrow) {
      aura.scale.set(sz * 0.85, sz * 0.85, sz * 3.2);
    } else {
      aura.scale.setScalar(sz * 1.48);
    }
    grp.add(aura);
    scene.add(grp);

    const spd = payload.spd || (isSpear ? 230 : isArrow ? 195 : 100);
    const fxEntry = {
      type: 'proj',
      oid: payload.oid || null,
      grp,
      mats: [coreMat, auraMat],
      vel: tmpDir.clone().multiplyScalar(spd),
      gravity: payload.grav || 0,
      flatRange: payload.flat || 0,
      traveled: 0,
      spin: isWindOrb || isAcidOrb,
      age: 0,
      maxLife: payload.life || (isCocoon ? 12.0 : 2.2)
    };
    activeEffects.push(fxEntry);
    if (fxEntry.oid) trackedById.set(fxEntry.oid, fxEntry);
  }

  function update(dt, localShield = null, onShieldAbsorb = null) {
    const shieldOn = Boolean(localShield && localShield.active && localShield.center);
    const shieldR = shieldOn ? (localShield.radius || 15.5) : 0;
    const shieldRSq = shieldR * shieldR;

    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.age += dt;
      if (fx.age >= fx.maxLife) {
        removeEffectAt(i);
        continue;
      }

      // Akıntı Küresi aktifken temas eden uzak saldırı görsellerini (mermi, nefes, lazer, hortum) su akıntısında yut!
      if (
        shieldOn &&
        (fx.type === 'proj' || fx.type === 'breath' || fx.type === 'gas' || fx.type === 'glacier' || fx.type === 'tornado')
      ) {
        const dx = fx.grp.position.x - localShield.center.x;
        const dy = fx.grp.position.y - localShield.center.y;
        const dz = fx.grp.position.z - localShield.center.z;
        if (dx * dx + dy * dy + dz * dz <= shieldRSq) {
          if (typeof onShieldAbsorb === 'function') {
            onShieldAbsorb(fx.grp.position);
          }
          removeEffectAt(i);
          continue;
        }
      }
      const t = fx.age / fx.maxLife;
      if (fx.type === 'burst') {
        const ease = 1.0 - Math.pow(1.0 - t, 3);
        const r = 1.2 + fx.targetR * ease;
        fx.sphere.scale.setScalar(r);
        fx.ring.scale.setScalar(r * 1.2);
        fx.mats[0].opacity = (1.0 - t) * 0.45;
        fx.mats[1].opacity = (1.0 - t) * 0.82;
      } else if (fx.type === 'pool') {
        const fade = t > 0.8 ? (1.0 - t) / 0.2 : 1.0;
        fx.mats[0].opacity = fade * 0.84;
        fx.mats[1].opacity = fade * (0.58 + Math.sin(fx.age * 5.0) * 0.14);
      } else if (fx.type === 'strike') {
        const f = 1.0 - t;
        fx.ring.scale.setScalar(1.0 + t * 5.5);
        fx.mats[0].opacity = f * 0.92;
        fx.mats[1].opacity = f * 0.55;
        fx.mats[2].opacity = f * 0.9;
      } else if (fx.type === 'radial_bolts') {
        const f = 1.0 - t;
        fx.core.scale.setScalar(3.2 + t * 6.5);
        fx.mats.forEach((m) => {
          m.opacity = f * 0.95;
        });
      } else if (fx.type === 'beam') {
        const f = 1.0 - t;
        fx.mats[0].opacity = f * 0.88;
        fx.mats[1].opacity = f * 0.55;
      } else if (fx.type === 'breath' || fx.type === 'gas') {
        fx.grp.position.addScaledVector(fx.vel, dt);
        fx.vel.multiplyScalar(Math.exp((fx.type === 'gas' ? -3.4 : -2.4) * dt));
        fx.grp.scale.setScalar(fx.baseScale * (1.0 + Math.min(1.0, t * 2.4) * (fx.endScaleMult - 1.0)));
        const fade = fx.type === 'gas' ? (t > 0.7 ? (1.0 - t) / 0.3 : 1.0) : (1.0 - t);
        fx.mats[0].opacity = fade * (fx.type === 'gas' ? 0.42 : 0.58);
      } else if (fx.type === 'glacier') {
        fx.grp.position.addScaledVector(fx.vel, dt);
        const curR = THREE.MathUtils.lerp(fx.startR, fx.endR, Math.pow(t, 0.78));
        const curLen = THREE.MathUtils.lerp(16.0, 36.0, t);
        fx.grp.scale.set(curR, curR, curLen);
        fx.cyls[0].rotation.z += dt * 7.0;
        fx.cyls[1].rotation.z -= dt * 10.5;
        fx.cyls[2].rotation.z += dt * 14.0;
        const fade = t > 0.75 ? (1.0 - t) / 0.25 : 1.0;
        fx.mats.forEach((m, idx) => {
          m.opacity = fade * (idx === 2 ? 0.58 : 0.46);
        });
      } else if (fx.type === 'tornado') {
        fx.grp.position.addScaledVector(fx.vel, dt);
        fx.cyls[0].rotation.y += dt * 6.5;
        fx.cyls[1].rotation.y -= dt * 10.0;
        const fade = t > 0.78 ? (1.0 - t) / 0.22 : 1.0;
        fx.mats[0].opacity = fade * 0.34;
        fx.mats[1].opacity = fade * 0.52;
      } else if (fx.type === 'proj') {
        const step = fx.vel.length() * dt;
        fx.traveled += step;
        if (fx.gravity && fx.traveled >= fx.flatRange) {
          fx.vel.y -= fx.gravity * dt;
        }
        fx.grp.position.addScaledVector(fx.vel, dt);
        if (fx.spin) {
          fx.grp.rotation.z += dt * 9.0;
        } else if (fx.gravity && fx.vel.lengthSq() > 1.0) {
          fx.grp.lookAt(
            fx.grp.position.x + fx.vel.x,
            fx.grp.position.y + fx.vel.y,
            fx.grp.position.z + fx.vel.z
          );
        }
        const fade = t > 0.78 ? (1.0 - t) / 0.22 : 1.0;
        fx.mats.forEach((m, idx) => {
          m.opacity = fade * (idx === 0 ? 0.92 : 0.48);
        });
      }
    }
  }

  function clear() {
    while (activeEffects.length > 0) {
      removeEffectAt(activeEffects.length - 1);
    }
    trackedById.clear();
  }

  return {
    spawnRemoteVfx,
    update,
    clear
  };
}
