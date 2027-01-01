import { createBosphorusMap } from './bosphorus.js';
import { createMountainMap, MOUNTAIN_CONFIG } from './mountain/index.js';
import { emitEvent, WORLD_EVENTS } from '../core/events.js';
import { patchSceneAerialPerspective } from '../core/postAndAtmosphere.js';

const MAP_CATALOG = [
  {
    id: 'bosphorus',
    name: 'İstanbul Boğazı',
    subtitle: 'Boğaz Köprüleri, Kıyılar & Açık Uçuş',
    badge: 'YATAY HARİTA',
    accent: '#38bdf8',
    create: createBosphorusMap
  },
  {
    id: MOUNTAIN_CONFIG.id,
    name: MOUNTAIN_CONFIG.name,
    subtitle: MOUNTAIN_CONFIG.subtitle,
    badge: 'DİKEY HARİTA',
    accent: '#f97316',
    create: createMountainMap
  }
];

export function createMapManager(scene, initialMapId = 'bosphorus') {
  let activeMapId = null;
  let activeMap = null;

  function findCatalogEntry(mapId) {
    return MAP_CATALOG.find((m) => m.id === mapId) || MAP_CATALOG[0];
  }

  function loadMap(mapId) {
    const entry = findCatalogEntry(mapId);
    if (!entry) return null;

    // Eski haritanın sahne nesnelerini ve GPU belleğini temizle
    if (activeMap) {
      if (typeof activeMap.dispose === 'function') {
        activeMap.dispose();
      } else if (activeMap.root) {
        scene.remove(activeMap.root);
      }
      activeMap = null;
    }

    activeMapId = entry.id;
    activeMap = entry.create(scene);
    if (activeMap && activeMap.root) {
      patchSceneAerialPerspective(activeMap.root);
    }

    if (typeof emitEvent === 'function' && WORLD_EVENTS && WORLD_EVENTS.MAP_CHANGED) {
      emitEvent(WORLD_EVENTS.MAP_CHANGED, { id: activeMapId, name: entry.name });
    }
    return activeMap;
  }

  loadMap(initialMapId);

  return {
    getAvailableMaps: () => MAP_CATALOG.map(({ create, ...meta }) => meta),
    getActiveMapId: () => activeMapId,
    getActiveMap: () => activeMap,
    switchMap: (mapId) => {
      if (mapId === activeMapId && activeMap) return false;
      loadMap(mapId);
      return true;
    },
    usesCustomAtmosphere: () => Boolean(activeMap && activeMap.usesCustomAtmosphere),
    getSpawnPoint: () =>
      activeMap && typeof activeMap.getSpawnPoint === 'function'
        ? activeMap.getSpawnPoint()
        : { x: 0, y: 45, z: 0, yaw: Math.PI },
    getBounds: () =>
      activeMap && typeof activeMap.getBounds === 'function'
        ? activeMap.getBounds()
        : { minX: -500, maxX: 500, minZ: -500, maxZ: 500, maxY: 320 },
    getTerrainHeight: (x, z) =>
      activeMap && typeof activeMap.getTerrainHeight === 'function'
        ? activeMap.getTerrainHeight(x, z)
        : 0,
    getLandingSupportHeight: (x, y, z) =>
      activeMap && typeof activeMap.getLandingSupportHeight === 'function'
        ? activeMap.getLandingSupportHeight(x, y, z)
        : 0,
    checkAttackSurfaceHit: (x, y, z, radius = 0.9) =>
      activeMap && typeof activeMap.checkAttackSurfaceHit === 'function'
        ? activeMap.checkAttackSurfaceHit(x, y, z, radius)
        : { hit: false, y: 0, type: 'air' },
    // 3D yan duvar sıyırma ve kaymada küçük pürüz step-up (desteklemeyen haritada etkisiz)
    resolveDragonCollision: (pos, vel, radius = 2.4, isSliding = false) =>
      activeMap && typeof activeMap.resolveDragonCollision === 'function'
        ? activeMap.resolveDragonCollision(pos, vel, radius, isSliding)
        : { collided: false, speedScale: 1.0 },
    // Kamera duvar koruması (pull-in)
    clipCameraRay: (pivotPos, desiredCamPos, margin = 2.0) =>
      activeMap && typeof activeMap.clipCameraRay === 'function'
        ? activeMap.clipCameraRay(pivotPos, desiredCamPos, margin)
        : false,
    getLocationName: (x, z, y = 0) =>
      activeMap && typeof activeMap.getLocationName === 'function'
        ? activeMap.getLocationName(x, z, y)
        : '',
    getAtmosphereSnapshot: () =>
      activeMap && typeof activeMap.getAtmosphereSnapshot === 'function'
        ? activeMap.getAtmosphereSnapshot()
        : null,
    update: (dt, elapsed, cameraPos) => {
      if (activeMap && typeof activeMap.update === 'function') {
        activeMap.update(dt, elapsed, cameraPos);
      }
    }
  };
}