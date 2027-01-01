import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { getGraphicsConfig, onGraphicsQualityChange } from './graphicsConfig.js';

// Aşama 2: Post-Processing (ACES + Kalibre UnrealBloomPass),
// Gökyüzü Tabanlı PMREM Ortam Yansıma Haritası ve Sıcak Atmosferik Sis (Aerial Perspective)

export const aerialUniforms = {
  uAerialSunDirView: { value: new THREE.Vector3(0.4, 0.3, -0.8) },
  uAerialSunColor: { value: new THREE.Color(0xffb46b) },
  uAerialStrength: { value: 0.52 }
};

const patchedMaterials = new WeakSet();

/**
 * Bir materyalin fog bloğuna güneş yönlü sıcak atmosferik saçılma (aerial perspective) enjekte eder.
 * View-space tabanlı olduğu için normal Mesh, InstancedMesh ve SkinnedMesh'te hatasız çalışır.
 */
export function patchMaterialForAerialPerspective(mat) {
  if (!mat || patchedMaterials.has(mat)) return;
  if (mat.isShaderMaterial || mat.isRawShaderMaterial || mat.isPointsMaterial || mat.isSpriteMaterial) return;
  if (mat.fog === false) return;
  if (!mat.isMeshStandardMaterial && !mat.isMeshPhongMaterial && !mat.isMeshLambertMaterial && !mat.isMeshBasicMaterial) {
    return;
  }

  patchedMaterials.add(mat);
  const prevOnBeforeCompile = mat.onBeforeCompile;
  const prevCacheKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return `${base}|aerial_v1`;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevOnBeforeCompile === 'function') {
      prevOnBeforeCompile(shader, renderer);
    }

    shader.uniforms.uAerialSunDirView = aerialUniforms.uAerialSunDirView;
    shader.uniforms.uAerialSunColor = aerialUniforms.uAerialSunColor;
    shader.uniforms.uAerialStrength = aerialUniforms.uAerialStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <fog_pars_vertex>',
        `#include <fog_pars_vertex>
         #ifdef USE_FOG
           varying vec3 vAerialViewPos;
         #endif`
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
         #ifdef USE_FOG
           vAerialViewPos = mvPosition.xyz;
         #endif`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>
         #ifdef USE_FOG
           uniform vec3 uAerialSunDirView;
           uniform vec3 uAerialSunColor;
           uniform float uAerialStrength;
           varying vec3 vAerialViewPos;
         #endif`
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
           #ifdef FOG_EXP2
             float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
           #else
             float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
           #endif
           vec3 aerialDir = vAerialViewPos / max( length( vAerialViewPos ), 0.0001 );
           float sunDot = clamp( dot( aerialDir, uAerialSunDirView ), 0.0, 1.0 );
           // Çift loblu atmosferik Mie saçılması (NaN korumalı): geniş ılık perspektif sisi + güneş yönünde altın parıltı
           float sunDotSafe = max( sunDot, 0.0001 );
           float sunScatter = pow( sunDotSafe, 2.2 ) * 0.45 + pow( sunDotSafe, 7.5 ) * 0.65;
           vec3 warmFogColor = mix( fogColor, uAerialSunColor, clamp( sunScatter * uAerialStrength, 0.0, 0.88 ) );
           gl_FragColor.rgb = mix( gl_FragColor.rgb, warmFogColor, fogFactor );
         #endif`
      );
  };

  mat.needsUpdate = true;
}

export function patchSceneAerialPerspective(root) {
  if (!root || typeof root.traverse !== 'function') return;
  root.traverse((obj) => {
    if (!obj || !obj.material) return;
    if (Array.isArray(obj.material)) {
      obj.material.forEach((m) => patchMaterialForAerialPerspective(m));
    } else {
      patchMaterialForAerialPerspective(obj.material);
    }
  });
}

export function createPostAndAtmosphereSystem(renderer, scene, camera) {
  // 1) WebGL2 MSAA + HalfFloat EffectComposer + Kalibre UnrealBloomPass + OutputPass
  const initialW = window.innerWidth;
  const initialH = window.innerHeight;
  const isWebGL2 = renderer.capabilities && renderer.capabilities.isWebGL2;

  const renderTarget = new THREE.WebGLRenderTarget(initialW, initialH, {
    type: THREE.HalfFloatType,
    samples: isWebGL2 ? 2 : 0
  });

  const composer = new EffectComposer(renderer, renderTarget);
  const renderPass = new RenderPass(scene, camera);
  // Final kalibre eşik (0.94): yalnızca lav, kor dikit, ateş, yıldırım, yıldızlar ve plazma alanları sinematik parlar;
  // mağara yosunu, bulut sisi, buz nefesi ve gün ışığı yüzeyleri asla beyaza patlamaz.
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(initialW, initialH),
    0.44, // strength (kaliteye göre güncellenir)
    0.38, // radius (daha keskin ve temiz HDR hare)
    0.94  // threshold
  );
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  let useComposer = true;

  // 2) Gökyüzünden PMREM Ortam Yansıma Haritası (envMap) Üretici
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envUniforms = {
    uTopColor: { value: new THREE.Color(0x0b1630) },
    uHorizonColor: { value: new THREE.Color(0xf0783c) },
    uBottomColor: { value: new THREE.Color(0x182230) },
    uSunDir: { value: new THREE.Vector3(0.62, 0.24, -0.75).normalize() },
    uSunColor: { value: new THREE.Color(0xff9a44) },
    uSunStrength: { value: 1.4 }
  };
  const envSkyGeo = new THREE.SphereGeometry(20, 24, 16);
  const envSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: envUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = d.y >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(max(clamp(d.y, 0.0, 1.0), 0.0001), 0.56))
          : mix(uHorizonColor * 0.82, uBottomColor, pow(max(clamp(-d.y, 0.0, 1.0), 0.0001), 0.42));
        float sunAmt = max(clamp(dot(d, normalize(uSunDir)), 0.0, 1.0), 0.0001);
        col += uSunColor * pow(sunAmt, 28.0) * (uSunStrength * 1.15);
        col += uSunColor * pow(sunAmt, 4.5) * (uSunStrength * 0.28);
        // Ufuk yansıma bandı -> metalik zırh ve su yüzeylerinde daha sinematik kenar parlaklığı
        float horizBand = pow(max(1.0 - clamp(abs(d.y), 0.0, 1.0), 0.0001), 6.0);
        col += uHorizonColor * horizBand * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));

  let currentEnvRT = null;
  let lastEnvKey = '';

  function rebuildEnvironmentMap({
    topColor,
    horizonColor,
    bottomColor = 0x1a2230,
    sunDir,
    sunColor,
    sunStrength = 1.25,
    key = ''
  }) {
    const cfg = getGraphicsConfig();
    if (!cfg.pmremEnabled) {
      if (scene.environment) scene.environment = null;
      lastEnvKey = 'disabled';
      return;
    }
    if (key && key === lastEnvKey && currentEnvRT) return;
    lastEnvKey = key;

    envUniforms.uTopColor.value.set(topColor);
    envUniforms.uHorizonColor.value.set(horizonColor);
    envUniforms.uBottomColor.value.set(bottomColor);
    if (sunDir) envUniforms.uSunDir.value.copy(sunDir).normalize();
    envUniforms.uSunColor.value.set(sunColor);
    envUniforms.uSunStrength.value = sunStrength;

    const nextRT = pmremGenerator.fromScene(envScene, 0.035);
    if (currentEnvRT) {
      currentEnvRT.dispose();
    }
    currentEnvRT = nextRT;
    scene.environment = currentEnvRT.texture;
  }

  const tmpSunView = new THREE.Vector3();

  function updateAerialUniforms(sunWorldDir, sunFogColor, strength) {
    if (sunWorldDir) {
      camera.updateMatrixWorld();
      tmpSunView.copy(sunWorldDir).normalize().transformDirection(camera.matrixWorldInverse).normalize();
      aerialUniforms.uAerialSunDirView.value.copy(tmpSunView);
    }
    if (sunFogColor) {
      aerialUniforms.uAerialSunColor.value.set(sunFogColor);
    }
    aerialUniforms.uAerialStrength.value = THREE.MathUtils.clamp(strength, 0.0, 1.0);
  }

  function applyQuality(cfg = getGraphicsConfig()) {
    useComposer = Boolean(cfg.bloomEnabled);
    bloomPass.enabled = Boolean(cfg.bloomEnabled);
    bloomPass.strength = cfg.bloomStrength || 0.0;

    if (!cfg.pmremEnabled) {
      scene.environment = null;
      lastEnvKey = 'disabled';
    } else if (lastEnvKey === 'disabled') {
      lastEnvKey = '';
    }
    resize();
  }

  function resize() {
    if (!useComposer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = renderer.getPixelRatio();
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloomPass.resolution.set(w * dpr, h * dpr);
  }

  function render() {
    if (useComposer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  const unsubQuality = onGraphicsQualityChange((cfg) => {
    applyQuality(cfg);
  });

  applyQuality(getGraphicsConfig());

  function dispose() {
    unsubQuality();
    if (currentEnvRT) currentEnvRT.dispose();
    envSkyGeo.dispose();
    envSkyMat.dispose();
    pmremGenerator.dispose();
    renderTarget.dispose();
    composer.dispose();
  }

  return {
    render,
    resize,
    rebuildEnvironmentMap,
    updateAerialUniforms,
    patchSceneAerialPerspective,
    getBloomPass: () => bloomPass,
    dispose
  };
}
