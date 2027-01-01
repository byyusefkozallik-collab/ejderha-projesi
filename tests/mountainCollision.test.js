import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  MOUNTAIN_CONFIG,
  MAIN_CAVE,
  GRAND_LAKE_ISLAND,
  evalMountainTerrainHeight,
  findMountainSurfaceZ,
  evalGrandIslandSurfaceY
} from '../src/maps/mountain/config.js';
import {
  buildGiantLavaTowerSpecs,
  buildRockPlatformSpecs,
  buildLavaSpireIslandSpecs,
  buildSmallAlcoveSpecs,
  buildCaveCoverRockSpecs,
  buildSummitMonolithSpecs,
  buildFloatingIslandSpecs
} from '../src/maps/mountain/specs.js';
import { createMountainCollision, sdMainHall } from '../src/maps/mountain/collision.js';
import { createMountainMap } from '../src/maps/mountain/index.js';

function createTestCollision() {
  MAIN_CAVE.entryRampEndZ = findMountainSurfaceZ(0.0, MAIN_CAVE.entryOuterFloorY, 1.0);
  const giantLavaTowers = buildGiantLavaTowerSpecs();
  const rockPlatforms = buildRockPlatformSpecs(giantLavaTowers);
  const lavaSpireIslands = buildLavaSpireIslandSpecs(rockPlatforms, giantLavaTowers);
  const smallAlcoves = buildSmallAlcoveSpecs();
  const caveCoverRocks = buildCaveCoverRockSpecs();
  const summitMonoliths = buildSummitMonolithSpecs();
  const { landable: landableIslands, decorative: decorativeRocks } = buildFloatingIslandSpecs(giantLavaTowers);

  return {
    smallAlcoves,
    landableIslands,
    decorativeRocks,
    collision: createMountainCollision({
      giantLavaTowers,
      rockPlatforms,
      lavaSpireIslands,
      smallAlcoves,
      caveCoverRocks,
      summitMonoliths,
      landableIslands,
      decorativeRocks,
      exitInnerRefZ: -175.0
    })
  };
}

describe('Dikey Dağ Modüler Çarpışma, SDF ve Zemin Motoru (src/maps/mountain/)', () => {
  it('Zirve Arenası düz zemin yüksekliği ve bölge adı doğru dönmeli', () => {
    const { collision } = createTestCollision();
    expect(evalMountainTerrainHeight(0, 0)).toBeCloseTo(MOUNTAIN_CONFIG.arenaFloorY, 3);
    expect(collision.getLandingSupportHeight(0, MOUNTAIN_CONFIG.arenaFloorY + 6, 0)).toBeCloseTo(
      MOUNTAIN_CONFIG.arenaFloorY,
      2
    );
    expect(collision.getLocationName(0, 0, MOUNTAIN_CONFIG.arenaFloorY + 5)).toBe('Zirve Arenası');
  });

  it('Büyük Mağara içi SDF negatif olmalı ve yeraltı bölgesi doğru algılanmalı', () => {
    const { collision } = createTestCollision();
    expect(sdMainHall(0, 500, 0)).toBeLessThan(0);
    expect(collision.evalAllCavesUnionSD(0, 500, 0)).toBeLessThan(0);
    expect(collision.getLocationName(95, 20, 485)).toBe('Büyük Mağara – Yeraltı Gölü');
  });

  it('Büyük Göl Adası (Grand Lake Island) hem kıyısında hem göl ortasında yürünür destek vermeli', () => {
    const { collision } = createTestCollision();
    const g = GRAND_LAKE_ISLAND;
    const centerSupport = collision.getLandingSupportHeight(g.cx, g.topY + 4, g.cz);
    const expectedCenter = evalGrandIslandSurfaceY(0, 0);
    expect(centerSupport).toBeGreaterThan(g.topY - 6.0);
    expect(centerSupport).toBeCloseTo(expectedCenter, 1);

    // Gölün içi kenarından biraz daha alçak (sığdan derine yürünür havuz)
    const shoreY = evalGrandIslandSurfaceY(g.rx * 0.75, 0);
    const lakeCenterY = evalGrandIslandSurfaceY(g.lakeCx, g.lakeCz);
    expect(lakeCenterY).toBeLessThan(shoreY);
    expect(shoreY - lakeCenterY).toBeLessThan(4.5);
  });

  it('Sis altındaki Pusu Mağaraları zemin olarak algılanmalı (iniş ve kayma desteği)', () => {
    const { smallAlcoves, collision } = createTestCollision();
    expect(smallAlcoves.length).toBeGreaterThan(0);
    const alc = smallAlcoves[0];
    const inX = alc.mouthX - alc.dirX * (alc.depth * 0.45);
    const inZ = alc.mouthZ - alc.dirZ * (alc.depth * 0.45);
    const support = collision.getLandingSupportHeight(inX, alc.floorY + 3.0, inZ);
    expect(support).toBeCloseTo(alc.floorY, 1);
  });

  it('clipCameraRay dağ duvarının içine giren kamerayı geri çekmeli (pull-in)', () => {
    const { collision } = createTestCollision();
    const pivot = new THREE.Vector3(0, 420, 490);
    const desired = new THREE.Vector3(0, 420, 320); // dağ gövdesinin içine doğru
    const origDist = pivot.distanceTo(desired);
    const clipped = collision.clipCameraRay(pivot, desired, 2.0);
    expect(clipped).toBe(true);
    expect(pivot.distanceTo(desired)).toBeLessThan(origDist);
  });

  it('createMountainMap tüm 7 alt modülü hatasız kurmalı, 5 bölgede update() ve dispose() çalıştırmalı', () => {
    const prevDoc = globalThis.document;
    const makeStubCtx = () => {
      const grad = { addColorStop() {} };
      return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        clearRect() {},
        fillRect() {},
        beginPath() {},
        arc() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      };
    };
    globalThis.document = {
      createElement: () => ({ width: 256, height: 256, getContext: makeStubCtx })
    };

    try {
      const scene = new THREE.Scene();
      const map = createMountainMap(scene);
      expect(map.id).toBe('mountain');
      expect(scene.children.length).toBeGreaterThan(0);

      // 5 farklı irtifa/bölgede update() + getAtmosphereSnapshot() testi (sıfır ReferenceError!)
      const probes = [
        new THREE.Vector3(0, 45, 760),    // Lav tabanı
        new THREE.Vector3(0, 318, 650),   // Sis bandı
        new THREE.Vector3(0, 500, 0),     // Büyük Mağara içi
        new THREE.Vector3(350, 720, 520), // Uçan adalar & Satürn halkası
        new THREE.Vector3(0, 1140, 0)     // Uzay zirvesi
      ];
      probes.forEach((p, idx) => {
        map.update(0.032, (idx + 1) * 0.5, p);
        const vel = new THREE.Vector3(0, 0, -20);
        const col = map.resolveDragonCollision(p.clone(), vel, 2.45, false);
        expect(col && typeof col.collided === 'boolean').toBe(true);
        const snap = map.getAtmosphereSnapshot();
        expect(snap && snap.key).toBeTruthy();
      });

      map.dispose();
      expect(scene.children.length).toBe(0);
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  });
});
