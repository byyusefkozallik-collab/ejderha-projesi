import * as THREE from 'three';
import { createDragonScaleTextures, createWingMembraneMaterial, buildDragonRig } from './dragonRig.js';
import { attachElementalMorphKits } from '../dragons/elementalMorphs.js';

// ============================================================================
// ESC EJDERHA VİTRİNİ ÖNİZLEME RENDER MOTORU (DragonShowcase)
// Geçici offscreen WebGL bağlamı açar, kartları sırayla çizer ve bellek
// sızıntısı bırakmadan tüm geçici geometri/materyalleri dispose eder.
// ============================================================================

export function createDragonShowcaseRenderer() {
  const showcaseRenderedKeys = new Set();
  let showcaseBusy = false;

  return function renderStaticDragonShowcase(dragonDefs) {
    if (showcaseBusy) return;
    const pending = dragonDefs.filter((def) => !showcaseRenderedKeys.has(def.id));
    if (pending.length === 0) return;

    showcaseBusy = true;
    const w = 280;
    const h = 194;
    let pRenderer;
    try {
      pRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true
      });
      pRenderer.setSize(w, h, false);
      pRenderer.setPixelRatio(1);
      pRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      pRenderer.toneMappingExposure = 1.28;
    } catch (e) {
      showcaseBusy = false;
      return;
    }

    const pCam = new THREE.PerspectiveCamera(40, w / h, 0.5, 120);
    pCam.position.set(11.4, 7.2, 12.8);
    pCam.lookAt(0, 0.25, -0.6);

    let idx = 0;
    function renderNextCard() {
      if (idx >= pending.length) {
        try {
          pRenderer.dispose();
        } catch (e) {}
        showcaseBusy = false;
        return;
      }

      const def = pending[idx++];
      try {
        const theme = def.theme;
        const scaleTex = createDragonScaleTextures(def.id, theme.scalePalette);
        const pScene = new THREE.Scene();

        const sunDir = new THREE.Vector3(0.5, 0.7, 0.55).normalize();
        const keyLight = new THREE.DirectionalLight(theme.previewKeyColor || 0xffe4cc, 2.8);
        keyLight.position.set(12, 16, 14);
        pScene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(theme.previewRimColor || theme.wingSubsurface, 2.3);
        rimLight.position.set(-14, 6, -12);
        pScene.add(rimLight);

        pScene.add(new THREE.HemisphereLight(0xeef6ff, 0x1a2238, 1.15));

        const sMat = new THREE.MeshStandardMaterial({
          map: scaleTex.diffuse,
          normalMap: scaleTex.normal,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: scaleTex.roughness,
          roughness: theme.roughness !== undefined ? theme.roughness : 0.46,
          metalness: theme.metalness !== undefined ? theme.metalness : 0.26
        });
        const mMat = new THREE.MeshStandardMaterial({ color: theme.metalColor, roughness: 0.3, metalness: 0.74 });
        const ccMat = new THREE.MeshStandardMaterial({
          color: theme.chestCoreColor || theme.eyeColor,
          emissive: new THREE.Color(theme.chestCoreColor || theme.eyeColor),
          emissiveIntensity: theme.hasChestCore ? 1.15 : 0.0
        });
        const gMat = new THREE.MeshStandardMaterial({
          color: theme.gapBaseColor,
          emissive: new THREE.Color(theme.previewGapEmissive || theme.wingSubsurface),
          emissiveIntensity: theme.previewGapIntensity !== undefined ? theme.previewGapIntensity : 0.75
        });
        const hMat = new THREE.MeshStandardMaterial({ color: theme.hornColor, roughness: 0.42, metalness: 0.25 });
        const eMat = new THREE.MeshBasicMaterial({ color: theme.eyeColor });
        const crMat = new THREE.MeshStandardMaterial({
          color: theme.wingCrystalColor || 0xbfefff,
          emissive: new THREE.Color(theme.wingCrystalEmissive || 0x38bdf8),
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.88
        });
        const { mat: wMat } = createWingMembraneMaterial(sunDir, theme);

        const sRig = buildDragonRig({
          scaleMat: sMat,
          coreMat: sMat,
          metalMat: mMat,
          chestPlateMat: mMat,
          chestCoreMat: ccMat,
          gapMat: gMat,
          hornMat: hMat,
          eyeMat: eMat,
          crystalMat: crMat,
          wingMat: wMat
        });

        sRig.chestCore.visible = !!theme.hasChestCore || !!theme.bipedalWarrior;
        if (sRig.warriorArmorGroup) sRig.warriorArmorGroup.visible = !!theme.bipedalWarrior;
        if (theme.bipedalWarrior) {
          sRig.frontLeftLeg.scale.set(1.26, 1.32, 1.26);
          sRig.frontRightLeg.scale.set(1.26, 1.32, 1.26);
          sRig.backLeftLeg.scale.set(1.32, 1.36, 1.32);
          sRig.backRightLeg.scale.set(1.32, 1.36, 1.32);
          sRig.frontLeftLeg.position.set(-1.46, 0.35, 1.62);
          sRig.frontRightLeg.position.set(1.46, 0.35, 1.62);
          sRig.frontLeftLeg.rotation.set(-0.35, 0, 0.25);
          sRig.frontRightLeg.rotation.set(-0.35, 0, -0.25);
          sRig.model.rotation.x = -0.52;
        }
        sRig.wingCrystalGroups.forEach((grp) => {
          grp.visible = !!theme.hasWingCrystals;
        });
        if (sRig.defaultHornsAndSpikes) {
          const showSpikes = !theme.hideDefaultHornsAndSpikes;
          sRig.defaultHornsAndSpikes.forEach((m) => {
            m.visible = showSpikes;
          });
        }
        if (sRig.defaultWingMembranes) {
          const showWings = !theme.useCustomWingMembranes;
          sRig.defaultWingMembranes.forEach((m) => {
            m.visible = showWings;
          });
        }
        const sMorphs = attachElementalMorphKits(sRig);
        sMorphs.setElement(def.id);
        if (theme.silhouetteScale) {
          sRig.model.scale.set(theme.silhouetteScale.x, theme.silhouetteScale.y, theme.silhouetteScale.z);
        }
        if (theme.wingScale) {
          sRig.leftWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
          sRig.rightWingPivot.scale.set(theme.wingScale.x, theme.wingScale.y, theme.wingScale.z);
        }
        if (theme.tailScale) {
          sRig.tailRoot.scale.set(theme.tailScale.x, theme.tailScale.y, theme.tailScale.z);
        }

        sRig.leftWingPivot.rotation.set(0, -0.06, 0.16);
        sRig.rightWingPivot.rotation.set(0, 0.06, -0.16);
        sRig.leftWingOuter.rotation.z = -0.12;
        sRig.rightWingOuter.rotation.z = 0.12;
        sRig.neckSegments[0].rotation.set(-0.12, 0.08, 0);
        sRig.neckSegments[1].rotation.set(0.08, 0.06, 0);
        sRig.neckSegments[2].rotation.set(0.04, 0.04, 0);
        sRig.jawPivot.rotation.x = 0.12;
        sRig.tailSegments.forEach((seg, sIdx) => {
          seg.rotation.y = Math.sin(sIdx * 0.42) * 0.09;
          seg.rotation.x = 0.03;
        });
        [sRig.frontLeftLeg, sRig.frontRightLeg, sRig.backLeftLeg, sRig.backRightLeg].forEach((leg) => {
          leg.rotation.x = 0.56;
        });

        sRig.model.rotation.y = 0.36;
        sRig.model.rotation.x = 0.05;
        pScene.add(sRig.model);

        pRenderer.render(pScene, pCam);

        const targetCanvas = document.getElementById(`preview-${def.id}-canvas`);
        if (targetCanvas) {
          const ctx2d = targetCanvas.getContext('2d');
          ctx2d.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
          ctx2d.drawImage(pRenderer.domElement, 0, 0, targetCanvas.width, targetCanvas.height);
          showcaseRenderedKeys.add(def.id);
        }

        const disposedGeos = new Set();
        const disposedMats = new Set();
        sRig.model.traverse((obj) => {
          if (obj.geometry && !disposedGeos.has(obj.geometry)) {
            obj.geometry.dispose();
            disposedGeos.add(obj.geometry);
          }
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (!disposedMats.has(m)) {
                m.dispose();
                disposedMats.add(m);
              }
            });
          }
        });
      } catch (e) {}

      setTimeout(() => requestAnimationFrame(renderNextCard), 45);
    }

    requestAnimationFrame(renderNextCard);
  };
}
