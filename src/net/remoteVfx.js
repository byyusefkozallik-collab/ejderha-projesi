import * as THREE from 'three';

// ============================================================================
// UZAK OYUNCU YETENEK EFEKTİ OYNATICISI (Remote VFX Renderer)
// Sıfır çalışma zamanı PointLight, paylaşımlı hafif geometriler ve otomatik dispose!
// Arkadaşlarının attığı ateş topları, oklar, yıldırımlar, buz kesmeleri, hortumlar ve
// nefes efektleri diğer oyuncuların ekranında gerçek 3D görselle görünür.
// ============================================================================

const ELEMENT_COLORS = {
  fire: { main: 0xff6b00, hot: 0xffe066 },
  frost: { main: 0x38bdf8, hot: 0xe0f7ff },
  lightning: { main: 0xa855f7, hot: 0x38f2ff },
  venom: { main: 0x4ade80, hot: 0xbef264 },
  wind: { main: 0xdbeafe, hot: 0xffffff }
};

export function createRemoteVfxSystem(scene) {
  const sharedSphereGeo = new THREE.SphereGeometry(1.0, 10, 8);
  const sharedConeGeo = new THREE.ConeGeometry(0.65, 3.6, 8);
  sharedConeGeo.rotateX(Math.PI / 2);
  const sharedBeamGeo = new THREE.CylinderGeometry(0.45, 0.55, 1.0, 8, 1, true);
  sharedBeamGeo.rotateX(Math.PI / 2);
  const sharedRingGeo = new THREE.RingGeometry(0.65, 1.0, 24);
  sharedRingGeo.rotateX(-Math.PI / 2);
  const sharedSlashGeo = new THREE.TorusGeometry(4.2, 0.55, 6, 16, Math.PI * 0.72);

  const activeEffects = [];
  const tmpDir = new THREE.Vector3();

  function spawnRemoteVfx(payload) {
    if (!payload) return;
    const elem = payload.elem || 'fire';
    const pal = ELEMENT_COLORS[elem] || ELEMENT_COLORS.fire;
    const mainCol = payload.col !== undefined ? payload.col : pal.main;
    const hotCol = pal.hot;
    const kind = payload.kind || 'bolt';
    const power = THREE.MathUtils.clamp(payload.p || 1.0, 0.4, 3.0);

    const ox = payload.ox || 0;
    const oy = payload.oy || 0;
    const oz = payload.oz || 0;
    tmpDir.set(payload.dx || 0, payload.dy || 0, payload.dz || 1);
    if (tmpDir.lengthSq() < 0.0001) tmpDir.set(0, 0, 1);
    else tmpDir.normalize();

    if (kind === 'burst') {
      // Patlama / Nova / Alan yeteneği (Kar Fırtınası, Yıldırım Çarpması, Gaz Patlaması, Rüzgar Topu patlaması)
      const grp = new THREE.Group();
      grp.position.set(ox, oy, oz);

      const sphereMat = new THREE.MeshBasicMaterial({
        color: mainCol,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const sphere = new THREE.Mesh(sharedSphereGeo, sphereMat);
      grp.add(sphere);

      const ringMat = new THREE.MeshBasicMaterial({
        color: hotCol,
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
        targetR: 7.5 * power,
        age: 0,
        maxLife: 0.65
      });
      return;
    }

    if (kind === 'beam') {
      // Işın / Mor Yıldırım / Sürekli Nefes konisi
      const len = (payload.len || 95.0) * Math.min(1.5, power);
      const rad = (payload.rad || 1.35) * Math.min(1.8, 0.7 + power * 0.4);
      const mat = new THREE.MeshBasicMaterial({
        color: mainCol,
        transparent: true,
        opacity: elem === 'frost' ? 0.42 : 0.68,
        blending: elem === 'frost' ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(sharedBeamGeo, mat);
      mesh.position.set(ox + tmpDir.x * len * 0.5, oy + tmpDir.y * len * 0.5, oz + tmpDir.z * len * 0.5);
      mesh.lookAt(ox + tmpDir.x * (len + 10), oy + tmpDir.y * (len + 10), oz + tmpDir.z * (len + 10));
      mesh.scale.set(rad, rad, len);
      scene.add(mesh);

      activeEffects.push({
        type: 'beam',
        grp: mesh,
        mats: [mat],
        age: 0,
        maxLife: 0.22
      });
      return;
    }

    if (kind === 'slash') {
      // Rüzgar Dev Kılıcı veya Buzul Kılıcı kesme dalgası
      const mat = new THREE.MeshBasicMaterial({
        color: mainCol,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(sharedSlashGeo, mat);
      mesh.position.set(ox, oy, oz);
      mesh.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);
      if (elem === 'wind') mesh.rotation.z += Math.PI * 0.5 - 0.18;
      mesh.scale.setScalar(0.85 + power * 0.55);
      scene.add(mesh);

      activeEffects.push({
        type: 'proj',
        grp: mesh,
        mats: [mat],
        vel: tmpDir.clone().multiplyScalar(115.0),
        gravity: 0,
        age: 0,
        maxLife: 1.4
      });
      return;
    }

    if (kind === 'breath') {
      // Alev / Buz / Zehir nefes bulutu
      const useMatte = elem === 'frost' || elem === 'venom';
      const mat = new THREE.MeshBasicMaterial({
        color: mainCol,
        transparent: true,
        opacity: useMatte ? 0.52 : 0.65,
        blending: useMatte ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(sharedSphereGeo, mat);
      mesh.position.set(ox, oy, oz);
      mesh.scale.setScalar(1.4 * power);
      scene.add(mesh);

      activeEffects.push({
        type: 'breath',
        grp: mesh,
        mats: [mat],
        vel: tmpDir.clone().multiplyScalar(68.0),
        baseScale: 1.4 * power,
        age: 0,
        maxLife: 0.62
      });
      return;
    }

    // Varsayılan 'bolt' / 'arrow' / 'orb': Uçan mermi (Ateş Topu, Alev Oku, Yıldırım Mızrağı, Hava Oku, Asit Topu, Hortum)
    const grp = new THREE.Group();
    grp.position.set(ox, oy, oz);
    grp.lookAt(ox + tmpDir.x * 20, oy + tmpDir.y * 20, oz + tmpDir.z * 20);

    const isPointed = kind === 'arrow' || elem === 'lightning' || elem === 'wind';
    const isNormalBlend = elem === 'fire' && kind === 'arrow';
    const coreMat = new THREE.MeshBasicMaterial({
      color: isNormalBlend ? mainCol : hotCol,
      transparent: true,
      opacity: 0.92,
      blending: isNormalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    const core = new THREE.Mesh(isPointed ? sharedConeGeo : sharedSphereGeo, coreMat);
    const sz = (0.95 + power * 0.65) * (kind === 'orb' ? 1.8 : 1.0);
    core.scale.setScalar(sz);
    grp.add(core);

    const auraMat = new THREE.MeshBasicMaterial({
      color: mainCol,
      transparent: true,
      opacity: 0.45,
      blending: isNormalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    const aura = new THREE.Mesh(sharedSphereGeo, auraMat);
    aura.scale.set(sz * 1.35, sz * 1.35, sz * (isPointed ? 2.4 : 1.55));
    grp.add(aura);

    scene.add(grp);
    const spd = payload.spd || (isPointed ? 165.0 : 96.0);
    activeEffects.push({
      type: 'proj',
      grp,
      mats: [coreMat, auraMat],
      vel: tmpDir.clone().multiplyScalar(spd),
      gravity: payload.grav || 0,
      age: 0,
      maxLife: payload.life || 1.65
    });
  }

  function update(dt) {
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.age += dt;
      if (fx.age >= fx.maxLife) {
        scene.remove(fx.grp);
        fx.mats.forEach((m) => m.dispose());
        activeEffects.splice(i, 1);
        continue;
      }
      const t = fx.age / fx.maxLife;
      if (fx.type === 'burst') {
        const ease = 1.0 - Math.pow(1.0 - t, 3);
        const r = 1.2 + fx.targetR * ease;
        fx.sphere.scale.setScalar(r);
        fx.ring.scale.setScalar(r * 1.25);
        fx.mats[0].opacity = (1.0 - t) * 0.48;
        fx.mats[1].opacity = (1.0 - t) * 0.82;
      } else if (fx.type === 'beam') {
        fx.mats[0].opacity = (1.0 - t) * 0.65;
      } else if (fx.type === 'breath') {
        fx.grp.position.addScaledVector(fx.vel, dt);
        fx.vel.multiplyScalar(Math.exp(-2.6 * dt));
        fx.grp.scale.setScalar(fx.baseScale * (1.0 + t * 2.8));
        fx.mats[0].opacity = (1.0 - t) * 0.48;
      } else if (fx.type === 'proj') {
        if (fx.gravity) fx.vel.y -= fx.gravity * dt;
        fx.grp.position.addScaledVector(fx.vel, dt);
        const fade = t > 0.72 ? (1.0 - t) / 0.28 : 1.0;
        fx.mats.forEach((m, idx) => {
          m.opacity = fade * (idx === 0 ? 0.92 : 0.45);
        });
      }
    }
  }

  function clear() {
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      scene.remove(fx.grp);
      fx.mats.forEach((m) => m.dispose());
    }
    activeEffects.length = 0;
  }

  return {
    spawnRemoteVfx,
    update,
    clear
  };
}
