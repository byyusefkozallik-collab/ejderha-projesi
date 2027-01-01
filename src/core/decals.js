import * as THREE from 'three';
import { envState } from './environment.js';
import { onEvent, WORLD_EVENTS } from './events.js';

export const ELEMENT_MARK_STYLES = {
  fire: {
    innerColor: '#120a08',
    midColor: '#291510',
    edgeColor: '#ff5a1f',
    opacity: 0.82,
    life: 14.0,
    pattern: 'scorch'
  },
  lightning: {
    innerColor: '#0c1526',
    midColor: '#1e3a5f',
    edgeColor: '#38bdf8',
    opacity: 0.8,
    life: 11.0,
    pattern: 'crackle'
  },
  frost: {
    innerColor: '#e0f2fe',
    midColor: '#7dd3fc',
    edgeColor: '#ffffff',
    opacity: 0.78,
    life: 16.0,
    pattern: 'frost'
  },
  venom: {
    innerColor: '#0e2916',
    midColor: '#166534',
    edgeColor: '#4ade80',
    opacity: 0.76,
    life: 14.0,
    pattern: 'acid'
  },
  wind: {
    innerColor: '#cbd5e1',
    midColor: '#e2e8f0',
    edgeColor: '#f8fafc',
    opacity: 0.44,
    life: 7.0, // 6-8 sn içinde yavaşça silinen açık renkli süpürülme izi
    pattern: 'sweep'
  }
};
ELEMENT_MARK_STYLES.tempest = ELEMENT_MARK_STYLES.wind;

const markTexCache = new Map();

// Her element profili için tek seferlik prosedürel yüzey dokusu üretir
function getElementMarkTexture(elementKey, isSnowCleared = false) {
  const style = ELEMENT_MARK_STYLES[elementKey] || ELEMENT_MARK_STYLES.fire;
  const cacheKey = `${elementKey}_${isSnowCleared ? 'snow' : 'std'}`;
  if (markTexCache.has(cacheKey)) return markTexCache.get(cacheKey);

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  if (style.pattern === 'sweep') {
    // Rüzgar izi: koyu yanık yerine açık renkli süpürülme halkası ve çizikler
    const grad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.48);
    if (isSnowCleared) {
      grad.addColorStop(0.0, 'rgba(71, 85, 105, 0.36)');
      grad.addColorStop(0.58, 'rgba(148, 163, 184, 0.16)');
      grad.addColorStop(0.78, 'rgba(248, 250, 252, 0.78)');
      grad.addColorStop(1.0, 'rgba(248, 250, 252, 0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(226, 232, 240, 0.12)');
      grad.addColorStop(0.52, 'rgba(226, 232, 240, 0.34)');
      grad.addColorStop(0.82, 'rgba(248, 250, 252, 0.52)');
      grad.addColorStop(1.0, 'rgba(248, 250, 252, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isSnowCleared ? 'rgba(255, 255, 255, 0.65)' : 'rgba(241, 245, 249, 0.55)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.08;
      const r0 = size * (0.14 + (i % 4) * 0.03);
      const r1 = size * (0.38 + (i % 3) * 0.04);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang + 0.12) * r1, cy + Math.sin(ang + 0.12) * r1);
      ctx.stroke();
    }
  } else {
    const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.48);
    grad.addColorStop(0.0, style.innerColor);
    grad.addColorStop(0.55, style.midColor);
    grad.addColorStop(0.82, style.edgeColor);
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    if (style.pattern === 'crackle' || style.pattern === 'frost') {
      ctx.strokeStyle = style.edgeColor;
      ctx.lineWidth = style.pattern === 'crackle' ? 2.4 : 1.8;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(
          cx + Math.cos(ang + 0.15) * size * 0.24,
          cy + Math.sin(ang + 0.15) * size * 0.24
        );
        ctx.lineTo(
          cx + Math.cos(ang) * size * 0.44,
          cy + Math.sin(ang) * size * 0.44
        );
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  markTexCache.set(cacheKey, tex);
  return tex;
}

function createTrackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(15, 23, 42, 0.0)');
  grad.addColorStop(0.3, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.7, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(10, 0, 44, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDecalSystem(scene, getActiveMap) {
  const MAX_IMPACT_MARKS = 120;
  const MAX_MOVEMENT_TRACKS = 400;

  const impactGeo = new THREE.PlaneGeometry(1, 1);
  impactGeo.rotateX(-Math.PI / 2);

  const trackGeo = new THREE.PlaneGeometry(1, 1);
  trackGeo.rotateX(-Math.PI / 2);
  const trackTex = createTrackTexture();

  const impactMarks = [];
  const movementTracks = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpNormal = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpYawQuat = new THREE.Quaternion();

  function alignMeshToSurface(mesh, x, y, z, yaw, onFlatSurface) {
    const activeMap = typeof getActiveMap === 'function' ? getActiveMap() : null;
    if (onFlatSurface || !activeMap || typeof activeMap.getTerrainHeight !== 'function') {
      mesh.position.set(x, y + 0.09, z);
      mesh.rotation.set(0, yaw, 0);
      return;
    }

    const eps = 1.1;
    const hL = activeMap.getTerrainHeight(x - eps, z);
    const hR = activeMap.getTerrainHeight(x + eps, z);
    const hD = activeMap.getTerrainHeight(x, z - eps);
    const hU = activeMap.getTerrainHeight(x, z + eps);
    tmpNormal.set(hL - hR, 2.0 * eps, hD - hU).normalize();

    mesh.position.set(x, y + 0.12, z);
    tmpQuat.setFromUnitVectors(upVec, tmpNormal);
    tmpYawQuat.setFromAxisAngle(upVec, yaw);
    mesh.quaternion.copy(tmpQuat).multiply(tmpYawQuat);
  }

  // Yükseklik farkını hesaba katan araziye tam oturan iz geometrisi (tepe/yamaç/mağara tabanında gömülmez ve havada kalmaz!)
  function createConformedMarkGeometry(cx, cy, cz, diameter, yaw, onFlatSurface) {
    const activeMap = typeof getActiveMap === 'function' ? getActiveMap() : null;
    const hasSupportFn = activeMap && typeof activeMap.getLandingSupportHeight === 'function';
    const hasTerrainFn = activeMap && typeof activeMap.getTerrainHeight === 'function';
    if (onFlatSurface || (!hasSupportFn && !hasTerrainFn)) {
      return null;
    }

    const segs = diameter >= 22.0 ? 12 : diameter >= 8.0 ? 8 : 5;
    const geo = new THREE.PlaneGeometry(diameter, diameter, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.attributes.position;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const maxDelta = Math.min(28.0, diameter * 0.45);

    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const rx = lx * cosY + lz * sinY;
      const rz = -lx * sinY + lz * cosY;
      const wx = cx + rx;
      const wz = cz + rz;

      let h = hasSupportFn
        ? activeMap.getLandingSupportHeight(wx, cy + 12.0, wz)
        : activeMap.getTerrainHeight(wx, wz);
      if (!Number.isFinite(h) || h < -50.0) h = cy;
      const clampedH = THREE.MathUtils.clamp(h, cy - maxDelta, cy + maxDelta);
      posAttr.setXYZ(i, rx, clampedH - cy + 0.16, rz);
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  function spawnImpactMark(payload) {
    if (!payload || !payload.pos) return;
    const { pos, radius = 3.0, element = 'fire', intensity = 1.0, onFlatSurface = false } = payload;
    if (pos.y <= 0.05) return; // Su yüzeyine kara izi koyma

    const style = ELEMENT_MARK_STYLES[element] || ELEMENT_MARK_STYLES.fire;
    const isWind = element === 'wind' || element === 'tempest';
    const isSnowCleared = isWind && envState.snowIntensity > 0;

    if (impactMarks.length >= MAX_IMPACT_MARKS) {
      const oldest = impactMarks.shift();
      scene.remove(oldest.mesh);
      if (oldest.customGeo) oldest.customGeo.dispose();
      oldest.mat.dispose();
    }

    const mat = new THREE.MeshBasicMaterial({
      map: getElementMarkTexture(element, isSnowCleared),
      transparent: true,
      opacity: Math.min(0.92, style.opacity * Math.max(0.45, intensity)),
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });

    const diameter = Math.max(1.8, radius * 2.0);
    const yaw = Math.random() * Math.PI * 2;
    const customGeo = createConformedMarkGeometry(pos.x, pos.y, pos.z, diameter, yaw, onFlatSurface);
    let mesh;
    if (customGeo) {
      mesh = new THREE.Mesh(customGeo, mat);
      mesh.position.set(pos.x, pos.y, pos.z);
    } else {
      mesh = new THREE.Mesh(impactGeo, mat);
      mesh.scale.set(diameter, 1, diameter);
      alignMeshToSurface(mesh, pos.x, pos.y, pos.z, yaw, onFlatSurface);
    }
    scene.add(mesh);

    const life = isWind ? 6.0 + Math.random() * 2.0 : style.life;
    impactMarks.push({
      mesh,
      customGeo,
      mat,
      age: 0,
      maxLife: life,
      baseOpacity: mat.opacity
    });
  }

  function spawnMovementTrack(x, y, z, yaw, width = 1.1, length = 2.6, onFlatSurface = false) {
    if (y <= 0.05) return;
    if (movementTracks.length >= MAX_MOVEMENT_TRACKS) {
      const oldest = movementTracks.shift();
      scene.remove(oldest.mesh);
      oldest.mat.dispose();
    }

    const mat = new THREE.MeshBasicMaterial({
      map: trackTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const mesh = new THREE.Mesh(trackGeo, mat);
    mesh.scale.set(width, 1, length);
    alignMeshToSurface(mesh, x, y, z, yaw, onFlatSurface);
    scene.add(mesh);

    movementTracks.push({
      mesh,
      mat,
      age: 0,
      maxLife: 12.0,
      baseOpacity: 0.48
    });
  }

  function clearAll() {
    while (impactMarks.length > 0) {
      const m = impactMarks.pop();
      scene.remove(m.mesh);
      if (m.customGeo) m.customGeo.dispose();
      m.mat.dispose();
    }
    while (movementTracks.length > 0) {
      const t = movementTracks.pop();
      scene.remove(t.mesh);
      t.mat.dispose();
    }
  }

  function update(dt) {
    const safeDt = Math.min(dt, 0.05);

    for (let i = impactMarks.length - 1; i >= 0; i--) {
      const m = impactMarks[i];
      m.age += safeDt;
      if (m.age >= m.maxLife) {
        scene.remove(m.mesh);
        if (m.customGeo) m.customGeo.dispose();
        m.mat.dispose();
        impactMarks.splice(i, 1);
      } else {
        const fadeStart = m.maxLife * 0.65;
        if (m.age > fadeStart) {
          const k = 1.0 - (m.age - fadeStart) / (m.maxLife - fadeStart);
          m.mat.opacity = m.baseOpacity * k;
        }
      }
    }

    for (let i = movementTracks.length - 1; i >= 0; i--) {
      const t = movementTracks[i];
      t.age += safeDt;
      if (t.age >= t.maxLife) {
        scene.remove(t.mesh);
        t.mat.dispose();
        movementTracks.splice(i, 1);
      } else if (t.age > t.maxLife * 0.7) {
        const k = 1.0 - (t.age - t.maxLife * 0.7) / (t.maxLife * 0.3);
        t.mat.opacity = t.baseOpacity * k;
      }
    }
  }

  // Dünya çarpışma olaylarını otomatik dinle
  const impactEvent = WORLD_EVENTS && (WORLD_EVENTS.WORLD_IMPACT || WORLD_EVENTS.IMPACT);
  if (typeof onEvent === 'function' && impactEvent) {
    onEvent(impactEvent, spawnImpactMark);
  }

  return {
    spawnImpactMark,
    spawnMovementTrack,
    clearAll,
    update
  };
}