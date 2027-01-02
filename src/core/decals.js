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
  },
  water: {
    innerColor: '#0284c7',
    midColor: '#22d3ee',
    edgeColor: '#e0fcff',
    opacity: 0.62,
    life: 9.0, // Islak parlak sığ su dalga & köpük halkası izi
    pattern: 'ripple'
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

    if (style.pattern === 'ripple') {
      // Su halkaları + parlak köpük dalgaları
      ctx.strokeStyle = 'rgba(224, 252, 255, 0.85)';
      ctx.lineWidth = 2.6;
      [0.2, 0.34, 0.44].forEach((rf) => {
        ctx.beginPath();
        ctx.arc(cx, cy, size * rf, 0, Math.PI * 2);
        ctx.stroke();
      });
    } else if (style.pattern === 'crackle' || style.pattern === 'frost') {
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
  const MAX_IMPACT_MARKS = 72;
  const MAX_MOVEMENT_TRACKS = 240;

  const impactGeo = new THREE.PlaneGeometry(1, 1);
  impactGeo.rotateX(-Math.PI / 2);

  const trackGeo = new THREE.PlaneGeometry(1, 1);
  trackGeo.rotateX(-Math.PI / 2);
  const trackTex = createTrackTexture();

  // Sabit havuzlu izler (0 çalışma zamanı Material/Mesh tahsisi & USE_MAP ön-derlemeli -> 0 shader recompile!)
  const defaultMarkTex = getElementMarkTexture('fire', false);
  const impactPool = [];
  for (let i = 0; i < MAX_IMPACT_MARKS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: defaultMarkTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    const mesh = new THREE.Mesh(impactGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    impactPool.push({
      active: false,
      mesh,
      mat,
      customGeo: null,
      age: 0,
      maxLife: 10.0,
      baseOpacity: 0.8
    });
  }
  let impactWriteIdx = 0;

  // Hareket/kayma izleri tek InstancedMesh (400 draw call -> 1 draw call!)
  const trackInst = new THREE.InstancedMesh(
    trackGeo,
    new THREE.MeshBasicMaterial({
      map: trackTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    }),
    MAX_MOVEMENT_TRACKS
  );
  trackInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trackInst.frustumCulled = false;
  scene.add(trackInst);

  const trackDummy = new THREE.Object3D();
  const trackSlots = [];
  for (let i = 0; i < MAX_MOVEMENT_TRACKS; i++) {
    trackDummy.scale.set(0, 0, 0);
    trackDummy.updateMatrix();
    trackInst.setMatrixAt(i, trackDummy.matrix);
    trackSlots.push({
      active: false,
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      width: 1.0,
      length: 2.0,
      age: 0,
      maxLife: 12.0
    });
  }
  let trackWriteIdx = 0;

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

    const segs = diameter >= 22.0 ? 8 : diameter >= 8.0 ? 6 : 4;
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

    const slot = impactPool[impactWriteIdx];
    impactWriteIdx = (impactWriteIdx + 1) % MAX_IMPACT_MARKS;
    if (slot.customGeo) {
      slot.customGeo.dispose();
      slot.customGeo = null;
    }

    slot.mat.map = getElementMarkTexture(element, isSnowCleared);
    slot.baseOpacity = Math.min(0.92, style.opacity * Math.max(0.45, intensity));
    slot.mat.opacity = slot.baseOpacity;
    slot.mat.needsUpdate = false;

    const diameter = Math.max(1.8, radius * 2.0);
    const yaw = Math.random() * Math.PI * 2;
    const customGeo = createConformedMarkGeometry(pos.x, pos.y, pos.z, diameter, yaw, onFlatSurface);
    if (customGeo) {
      slot.customGeo = customGeo;
      slot.mesh.geometry = customGeo;
      slot.mesh.scale.set(1, 1, 1);
      slot.mesh.rotation.set(0, 0, 0);
      slot.mesh.position.set(pos.x, pos.y, pos.z);
    } else {
      slot.mesh.geometry = impactGeo;
      slot.mesh.scale.set(diameter, 1, diameter);
      alignMeshToSurface(slot.mesh, pos.x, pos.y, pos.z, yaw, onFlatSurface);
    }
    slot.mesh.visible = true;
    slot.active = true;
    slot.age = 0;
    slot.maxLife = isWind ? 6.0 + Math.random() * 2.0 : style.life;
  }

  function spawnMovementTrack(x, y, z, yaw, width = 1.1, length = 2.6, onFlatSurface = false) {
    if (y <= 0.05) return;
    const idx = trackWriteIdx;
    trackWriteIdx = (trackWriteIdx + 1) % MAX_MOVEMENT_TRACKS;
    const slot = trackSlots[idx];

    slot.active = true;
    slot.age = 0;
    slot.maxLife = 12.0;
    slot.width = width;
    slot.length = length;

    trackDummy.scale.set(width, 1, length);
    alignMeshToSurface(trackDummy, x, y, z, yaw, onFlatSurface);
    slot.pos.copy(trackDummy.position);
    slot.quat.copy(trackDummy.quaternion);
    trackDummy.updateMatrix();
    trackInst.setMatrixAt(idx, trackDummy.matrix);
    trackInst.instanceMatrix.needsUpdate = true;
  }

  function clearAll() {
    for (let i = 0; i < MAX_IMPACT_MARKS; i++) {
      const m = impactPool[i];
      m.active = false;
      m.mesh.visible = false;
      if (m.customGeo) {
        m.customGeo.dispose();
        m.customGeo = null;
        m.mesh.geometry = impactGeo;
      }
    }
    let clearedTracks = false;
    for (let i = 0; i < MAX_MOVEMENT_TRACKS; i++) {
      if (trackSlots[i].active) {
        trackSlots[i].active = false;
        trackDummy.scale.set(0, 0, 0);
        trackDummy.updateMatrix();
        trackInst.setMatrixAt(i, trackDummy.matrix);
        clearedTracks = true;
      }
    }
    if (clearedTracks) trackInst.instanceMatrix.needsUpdate = true;
  }

  function update(dt) {
    const safeDt = Math.min(dt, 0.05);

    for (let i = 0; i < MAX_IMPACT_MARKS; i++) {
      const m = impactPool[i];
      if (!m.active) continue;
      m.age += safeDt;
      if (m.age >= m.maxLife) {
        m.active = false;
        m.mesh.visible = false;
        if (m.customGeo) {
          m.customGeo.dispose();
          m.customGeo = null;
          m.mesh.geometry = impactGeo;
        }
      } else {
        const fadeStart = m.maxLife * 0.65;
        if (m.age > fadeStart) {
          const k = 1.0 - (m.age - fadeStart) / (m.maxLife - fadeStart);
          m.mat.opacity = m.baseOpacity * k;
        }
      }
    }

    let tracksDirty = false;
    for (let i = 0; i < MAX_MOVEMENT_TRACKS; i++) {
      const t = trackSlots[i];
      if (!t.active) continue;
      t.age += safeDt;
      if (t.age >= t.maxLife) {
        t.active = false;
        trackDummy.scale.set(0, 0, 0);
        trackDummy.updateMatrix();
        trackInst.setMatrixAt(i, trackDummy.matrix);
        tracksDirty = true;
      } else if (t.age > t.maxLife * 0.7) {
        const k = 1.0 - (t.age - t.maxLife * 0.7) / (t.maxLife * 0.3);
        trackDummy.position.copy(t.pos);
        trackDummy.quaternion.copy(t.quat);
        trackDummy.scale.set(t.width * k, 1, t.length * k);
        trackDummy.updateMatrix();
        trackInst.setMatrixAt(i, trackDummy.matrix);
        tracksDirty = true;
      }
    }
    if (tracksDirty) trackInst.instanceMatrix.needsUpdate = true;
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