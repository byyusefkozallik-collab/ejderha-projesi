import * as THREE from 'three';
import { playSteamSound } from '../core/audio.js';

// ============================================================================
// ORTAK 0-GC INSTANCEDMESH EFEKT HAVUZLARI
// Yüzey parçacıkları (240), su buharı/köpük (120) ve şarj kıvılcımları (120)
// Toplam yalnızca 3 sabit draw call — çalışma zamanı Material/Mesh tahsisi SIFIR!
// ============================================================================

export function createCombatFxPools(scene) {
  let steamAudioTimer = 0;
  const fxDummy = new THREE.Object3D();
  const fxColorTmp = new THREE.Color();

  const SURF_PART_POOL = 240;
  const surfPartGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const surfPartInst = new THREE.InstancedMesh(
    surfPartGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    SURF_PART_POOL
  );
  surfPartInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  surfPartInst.frustumCulled = false;
  scene.add(surfPartInst);

  const surfaceParticles = [];
  for (let i = 0; i < SURF_PART_POOL; i++) {
    fxDummy.scale.set(0, 0, 0);
    fxDummy.updateMatrix();
    surfPartInst.setMatrixAt(i, fxDummy.matrix);
    surfPartInst.setColorAt(i, fxColorTmp.setHex(0xffffff));
    surfaceParticles.push({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      gravity: 24.0,
      baseScale: 1.0,
      color: new THREE.Color(0xffffff),
      life: 0
    });
  }
  let surfPartWriteIdx = 0;

  const STEAM_POOL = 120;
  const steamGeo = new THREE.SphereGeometry(0.95, 8, 8);
  const steamInst = new THREE.InstancedMesh(
    steamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    }),
    STEAM_POOL
  );
  steamInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  steamInst.frustumCulled = false;
  scene.add(steamInst);

  const steamPuffs = [];
  for (let i = 0; i < STEAM_POOL; i++) {
    fxDummy.scale.set(0, 0, 0);
    fxDummy.updateMatrix();
    steamInst.setMatrixAt(i, fxDummy.matrix);
    steamInst.setColorAt(i, fxColorTmp.setHex(0xe2e8f0));
    steamPuffs.push({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      scale: 1.0,
      life: 0
    });
  }
  let steamWriteIdx = 0;

  const SPARK_POOL = 120;
  const sparkGeo = new THREE.SphereGeometry(0.14, 5, 5);
  const sparkInst = new THREE.InstancedMesh(
    sparkGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    SPARK_POOL
  );
  sparkInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparkInst.frustumCulled = false;
  scene.add(sparkInst);

  const chargeSparks = [];
  for (let i = 0; i < SPARK_POOL; i++) {
    fxDummy.scale.set(0, 0, 0);
    fxDummy.updateMatrix();
    sparkInst.setMatrixAt(i, fxDummy.matrix);
    sparkInst.setColorAt(i, fxColorTmp.setHex(0xffffff));
    chargeSparks.push({
      active: false,
      pos: new THREE.Vector3(),
      life: 0
    });
  }
  let sparkWriteIdx = 0;

  // Yerel oyuncu Su Hapsi (waterTrap) altında kaldığında etrafını saran şeffaf su kabarcığı
  const playerTrapUniforms = { uTime: { value: 0.0 } };
  const playerTrapMat = new THREE.ShaderMaterial({
    uniforms: playerTrapUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vec3 p = position + normal * sin(position.y * 3.0 + uTime * 5.0) * 0.05;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.1);
        vec3 col = mix(vec3(0.14, 0.85, 1.0), vec3(0.92, 1.0, 1.0), fresnel * 0.82);
        gl_FragColor = vec4(col, clamp(0.10 + fresnel * 0.68, 0.0, 0.86));
      }
    `
  });
  const playerTrapMesh = new THREE.Mesh(new THREE.SphereGeometry(6.4, 22, 16), playerTrapMat);
  playerTrapMesh.visible = false;
  scene.add(playerTrapMesh);

  function setPlayerWaterTrapVisual(active, pos, elapsed = 0) {
    playerTrapMesh.visible = Boolean(active);
    if (active && pos) {
      playerTrapMesh.position.copy(pos);
      playerTrapMesh.rotation.y = elapsed * 1.4;
      playerTrapUniforms.uTime.value = elapsed;
    }
  }

  function spawnSurfaceParticles(origin, count, colorHex, speedScale = 1.0, gravity = 24.0) {
    for (let i = 0; i < count; i++) {
      const idx = surfPartWriteIdx;
      surfPartWriteIdx = (surfPartWriteIdx + 1) % SURF_PART_POOL;
      const sp = surfaceParticles[idx];
      sp.active = true;
      sp.life = 1.0;
      sp.gravity = gravity;
      sp.pos.copy(origin);
      sp.baseScale = (0.6 + Math.random() * 0.9) * speedScale;
      sp.vel.set(
        (Math.random() - 0.5) * 22 * speedScale,
        (4 + Math.random() * 14) * speedScale,
        (Math.random() - 0.5) * 22 * speedScale
      );
      sp.color.setHex(colorHex);
      surfPartInst.setColorAt(idx, sp.color);
    }
    if (surfPartInst.instanceColor) surfPartInst.instanceColor.needsUpdate = true;
  }

  function spawnWaterSteam(origin, scale = 1.0, count = 6, colorHex = 0xe2e8f0, withSound = false) {
    fxColorTmp.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = steamWriteIdx;
      steamWriteIdx = (steamWriteIdx + 1) % STEAM_POOL;
      const st = steamPuffs[idx];
      st.active = true;
      st.life = 1.0;
      st.pos.set(
        origin.x + (Math.random() - 0.5) * 3.5 * scale,
        Math.max(0.4, origin.y) + Math.random() * 1.2,
        origin.z + (Math.random() - 0.5) * 3.5 * scale
      );
      st.scale = (0.8 + Math.random() * 0.8) * scale;
      st.vel.set((Math.random() - 0.5) * 4.5, 5.2 + Math.random() * 4.5, (Math.random() - 0.5) * 4.5);
      steamInst.setColorAt(idx, fxColorTmp);
    }
    if (steamInst.instanceColor) steamInst.instanceColor.needsUpdate = true;
    if (withSound && steamAudioTimer <= 0) {
      playSteamSound(scale);
      steamAudioTimer = 0.28;
    }
  }

  function spawnInwardSpark(targetPos, colorHex, distMin = 3.0, distSpread = 3.2) {
    const idx = sparkWriteIdx;
    sparkWriteIdx = (sparkWriteIdx + 1) % SPARK_POOL;
    const sp = chargeSparks[idx];
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.5) * Math.PI;
    const dist = distMin + Math.random() * distSpread;
    sp.active = true;
    sp.life = 1.0;
    sp.pos.set(
      targetPos.x + Math.cos(theta) * Math.cos(phi) * dist,
      targetPos.y + Math.sin(phi) * dist,
      targetPos.z + Math.sin(theta) * Math.cos(phi) * dist
    );
    sparkInst.setColorAt(idx, fxColorTmp.setHex(colorHex));
    if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
  }

  function update(safeDt, mouthPos) {
    if (steamAudioTimer > 0) steamAudioTimer = Math.max(0, steamAudioTimer - safeDt);

    let sparkDirty = false;
    for (let i = 0; i < SPARK_POOL; i++) {
      const sp = chargeSparks[i];
      if (!sp.active) continue;
      sparkDirty = true;
      sp.life -= safeDt * 3.4;
      if (sp.life <= 0) {
        sp.active = false;
        fxDummy.scale.set(0, 0, 0);
        fxDummy.updateMatrix();
        sparkInst.setMatrixAt(i, fxDummy.matrix);
      } else {
        sp.pos.lerp(mouthPos, safeDt * 11);
        fxDummy.position.copy(sp.pos);
        fxDummy.rotation.set(0, 0, 0);
        fxDummy.scale.setScalar(sp.life);
        fxDummy.updateMatrix();
        sparkInst.setMatrixAt(i, fxDummy.matrix);
      }
    }
    if (sparkDirty) sparkInst.instanceMatrix.needsUpdate = true;

    let surfDirty = false;
    for (let i = 0; i < SURF_PART_POOL; i++) {
      const sp = surfaceParticles[i];
      if (!sp.active) continue;
      surfDirty = true;
      sp.life -= safeDt * 1.8;
      if (sp.life <= 0) {
        sp.active = false;
        fxDummy.scale.set(0, 0, 0);
        fxDummy.updateMatrix();
        surfPartInst.setMatrixAt(i, fxDummy.matrix);
      } else {
        sp.vel.y -= sp.gravity * safeDt;
        sp.pos.addScaledVector(sp.vel, safeDt);
        fxDummy.position.copy(sp.pos);
        fxDummy.rotation.set(0, 0, 0);
        fxDummy.scale.setScalar(sp.baseScale * (0.25 + sp.life * 0.75));
        fxDummy.updateMatrix();
        surfPartInst.setMatrixAt(i, fxDummy.matrix);
        fxColorTmp.copy(sp.color).multiplyScalar(sp.life);
        surfPartInst.setColorAt(i, fxColorTmp);
      }
    }
    if (surfDirty) {
      surfPartInst.instanceMatrix.needsUpdate = true;
      if (surfPartInst.instanceColor) surfPartInst.instanceColor.needsUpdate = true;
    }

    let steamDirty = false;
    for (let i = 0; i < STEAM_POOL; i++) {
      const st = steamPuffs[i];
      if (!st.active) continue;
      steamDirty = true;
      st.life -= safeDt * 0.85;
      if (st.life <= 0) {
        st.active = false;
        fxDummy.scale.set(0, 0, 0);
        fxDummy.updateMatrix();
        steamInst.setMatrixAt(i, fxDummy.matrix);
      } else {
        st.pos.addScaledVector(st.vel, safeDt);
        st.scale += safeDt * 1.6;
        const visScale = st.scale * Math.min(1.0, st.life * 2.2);
        fxDummy.position.copy(st.pos);
        fxDummy.rotation.set(0, 0, 0);
        fxDummy.scale.setScalar(visScale);
        fxDummy.updateMatrix();
        steamInst.setMatrixAt(i, fxDummy.matrix);
      }
    }
    if (steamDirty) steamInst.instanceMatrix.needsUpdate = true;
  }

  return {
    spawnSurfaceParticles,
    spawnWaterSteam,
    spawnInwardSpark,
    setPlayerWaterTrapVisual,
    update
  };
}
