import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

// Ortak, önbellekli (cached) GLTF / Draco / Texture varlık yükleyici
const DRACO_DECODER_PATH = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

const loadingManager = new THREE.LoadingManager();
const dracoLoader = new DRACOLoader(loadingManager);
dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
dracoLoader.preload();

const gltfLoader = new GLTFLoader(loadingManager);
gltfLoader.setDRACOLoader(dracoLoader);

const textureLoader = new THREE.TextureLoader(loadingManager);

const modelCache = new Map();       // url -> Promise<GLTF>
const textureCache = new Map();     // cacheKey -> Promise<THREE.Texture>

function resolveAssetUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const base = (import.meta && import.meta.env && import.meta.env.BASE_URL) || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${cleanBase}${cleanPath}`;
}

/**
 * Bir .glb/.gltf modelini yükler ve önbelleğe alır.
 * Aynı URL tekrar istendiğinde ağdan tekrar indirmez; `clone: true` ile bağımsız kopya (SkeletonUtils destekli) döner.
 */
export async function loadModel(path, { clone = true } = {}) {
  const url = resolveAssetUrl(path);
  let promise = modelCache.get(url);

  if (!promise) {
    promise = new Promise((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          modelCache.delete(url);
          reject(err);
        }
      );
    });
    modelCache.set(url, promise);
  }

  const gltf = await promise;
  if (!clone) {
    return {
      scene: gltf.scene,
      animations: gltf.animations || [],
      raw: gltf
    };
  }

  // İskeletli (SkinnedMesh) modellerde SkeletonUtils.clone bozulmadan kopyalar
  const clonedScene = SkeletonUtils.clone(gltf.scene);
  return {
    scene: clonedScene,
    animations: (gltf.animations || []).map((clip) => clip.clone()),
    raw: gltf
  };
}

/**
 * Birden fazla .glb/.gltf modelini paralel ön-yükler (preload).
 */
export function preloadModels(paths = []) {
  return Promise.allSettled(paths.map((p) => loadModel(p, { clone: false })));
}

/**
 * Bir dokuyu yükler ve önbelleğe alır.
 */
export function loadTexture(
  path,
  {
    colorSpace = THREE.SRGBColorSpace,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 4
  } = {}
) {
  const url = resolveAssetUrl(path);
  const key = `${url}|${colorSpace}|${wrapS}|${wrapT}|${repeatX}x${repeatY}`;
  let promise = textureCache.get(key);

  if (!promise) {
    promise = new Promise((resolve, reject) => {
      textureLoader.load(
        url,
        (tex) => {
          tex.colorSpace = colorSpace;
          tex.wrapS = wrapS;
          tex.wrapT = wrapT;
          tex.repeat.set(repeatX, repeatY);
          tex.anisotropy = anisotropy;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        (err) => {
          textureCache.delete(key);
          reject(err);
        }
      );
    });
    textureCache.set(key, promise);
  }

  return promise;
}

export function getAssetCacheStats() {
  return {
    models: modelCache.size,
    textures: textureCache.size
  };
}

export function clearAssetCache() {
  modelCache.clear();
  textureCache.clear();
}
