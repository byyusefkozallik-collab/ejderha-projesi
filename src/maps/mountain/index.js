import * as THREE from 'three';
import { MOUNTAIN_CONFIG, MAIN_CAVE, findMountainSurfaceZ } from './config.js';
import {
  buildGiantLavaTowerSpecs,
  buildRockPlatformSpecs,
  buildLavaSpireIslandSpecs,
  buildSmallAlcoveSpecs,
  buildCaveCoverRockSpecs,
  buildSummitMonolithSpecs,
  buildFloatingIslandSpecs
} from './specs.js';
import { createMountainAtmosphere } from './atmosphere.js';
import { buildMountainTerrainAndLava } from './terrainAndLava.js';
import { buildMountainCaves } from './cavesAndWaterfalls.js';
import { buildMountainSkyIslands } from './skyIslands.js';
import { createMountainCollision } from './collision.js';

export { MOUNTAIN_CONFIG };

// ============================================================================
// DİKEY DAĞ HARİTASI İNCE ORKESTRATÖRÜ (src/maps/mountain/index.js)
// Alt modüller: config · specs · atmosphere · terrainAndLava ·
// cavesAndWaterfalls · skyIslands · collision.
// ============================================================================

export function createMountainMap(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const disposableTexs = [];

  MAIN_CAVE.entryRampEndZ = findMountainSurfaceZ(0.0, MAIN_CAVE.entryOuterFloorY, 1.0);

  // Boğaz'ın arka plan gökyüzü kubbesini gizle ve dış güneş ışıklarını mağara içinde kısabilmek için kaydet
  const hiddenForeignSky = [];
  const foreignDirLights = [];
  scene.traverse((obj) => {
    if (obj === root || obj === scene) return;
    if (
      obj.isMesh &&
      obj.material &&
      obj.material.side === THREE.BackSide &&
      obj.geometry &&
      obj.geometry.type === 'SphereGeometry'
    ) {
      hiddenForeignSky.push({ obj, prevVisible: obj.visible });
      obj.visible = false;
    } else if (obj.isDirectionalLight) {
      foreignDirLights.push({ light: obj, baseIntensity: obj.intensity });
    }
  });

  // 1) Deterministik harita yerleşim şablonları
  const giantLavaTowers = buildGiantLavaTowerSpecs();
  const rockPlatforms = buildRockPlatformSpecs(giantLavaTowers);
  const lavaSpireIslands = buildLavaSpireIslandSpecs(rockPlatforms, giantLavaTowers);
  const smallAlcoves = buildSmallAlcoveSpecs();
  const caveCoverRocks = buildCaveCoverRockSpecs();
  const summitMonoliths = buildSummitMonolithSpecs();
  const { landable: landableIslands, decorative: decorativeRocks } = buildFloatingIslandSpecs(giantLavaTowers);

  // 2) Atmosfer (gökyüzü kubbesi, yıldızlar, 5 katmanlı sis, PMREM)
  const atmo = createMountainAtmosphere({
    scene,
    root,
    disposableGeos,
    disposableMats,
    disposableTexs,
    foreignDirLights
  });

  // 3) Ana dağ gövdesi, zirve arenası, GLSL lav denizi ve volkanik dikitler
  const terrainAndLava = buildMountainTerrainAndLava({
    root,
    smallAlcoves,
    giantLavaTowers,
    rockPlatforms,
    lavaSpireIslands,
    summitMonoliths,
    mountainSunDir: atmo.mountainSunDir,
    disposableGeos,
    disposableMats
  });

  // 4) Büyük mağara, üst şelale mağarası, pusu kovukları ve şelaleler
  const caves = buildMountainCaves({
    root,
    smallAlcoves,
    caveCoverRocks,
    disposableGeos,
    disposableMats,
    disposableTexs
  });

  // 5) Avatar uçan adaları, Büyük Göl Adası, sarmaşık köprüler ve Satürn asteroitleri
  const skyIslands = buildMountainSkyIslands({
    root,
    landableIslands,
    decorativeRocks,
    mountainSunDir: atmo.mountainSunDir,
    caveWaterShared: caves.caveWaterShared,
    waterfallTex: caves.waterfallTex,
    disposableGeos,
    disposableMats
  });

  // 6) Analitik mağara SDF + 3D hibrit çarpışma & kamera pull-in motoru
  const collision = createMountainCollision({
    giantLavaTowers,
    rockPlatforms,
    lavaSpireIslands,
    smallAlcoves,
    caveCoverRocks,
    summitMonoliths,
    landableIslands,
    decorativeRocks,
    exitInnerRefZ: caves.exitInnerRefZ
  });

  function update(dt, elapsed, cameraPos) {
    const camY = cameraPos ? cameraPos.y : 45.0;
    const camX = cameraPos ? cameraPos.x : 0.0;
    const camZ = cameraPos ? cameraPos.z : 760.0;

    terrainAndLava.updateTerrainAndLava(elapsed, camY);
    caves.updateCaves(elapsed, camX, camY, camZ);
    skyIslands.updateSkyIslands(elapsed, camY);
    atmo.updateAtmosphere({
      dt,
      elapsed,
      cameraPos,
      evalAllCavesUnionSD: collision.evalAllCavesUnionSD,
      lavaUniforms: terrainAndLava.lavaUniforms,
      caveWaterShared: caves.caveWaterShared
    });
  }

  function dispose() {
    scene.remove(root);
    hiddenForeignSky.forEach(({ obj, prevVisible }) => {
      obj.visible = prevVisible;
    });
    foreignDirLights.forEach(({ light, baseIntensity }) => {
      light.intensity = baseIntensity;
    });
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTexs.forEach((t) => t.dispose());
  }

  return {
    id: MOUNTAIN_CONFIG.id,
    name: MOUNTAIN_CONFIG.name,
    subtitle: MOUNTAIN_CONFIG.subtitle,
    usesCustomAtmosphere: true,
    getSpawnPoint: () => ({ x: 0, y: 45, z: 760, yaw: Math.PI }),
    getBounds: () => ({ minX: -1350, maxX: 1350, minZ: -1350, maxZ: 1350, maxY: 1750 }),
    getTerrainHeight: collision.getTerrainHeight,
    getLandingSupportHeight: collision.getLandingSupportHeight,
    checkAttackSurfaceHit: collision.checkAttackSurfaceHit,
    resolveDragonCollision: collision.resolveDragonCollision,
    clipCameraRay: collision.clipCameraRay,
    getLocationName: collision.getLocationName,
    getAtmosphereSnapshot: atmo.getAtmosphereSnapshot,
    update,
    dispose
  };
}
