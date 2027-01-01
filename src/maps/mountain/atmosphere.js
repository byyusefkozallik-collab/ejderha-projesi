import * as THREE from 'three';
import { MOUNTAIN_CONFIG, mulberry32, evalMountainTerrainHeight } from './config.js';

// ============================================================================
// DİKEY DAĞ ATMOSFERİ: GÖKYÜZÜ KUBBESİ, YILDIZLAR, 5 KATMANLI SİS & PMREM
// ============================================================================

// Görüş kesen sis kuşağı için yumuşak, parça bulutlu yatay halka dokusu
function createMistBeltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.5);
  baseGrad.addColorStop(0.0, 'rgba(218, 228, 238, 1.0)');
  baseGrad.addColorStop(0.78, 'rgba(208, 220, 234, 1.0)');
  baseGrad.addColorStop(0.92, 'rgba(198, 212, 228, 0.78)');
  baseGrad.addColorStop(1.0, 'rgba(195, 210, 226, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + (i % 5) * 0.13;
    const dist = (0.14 + ((i * 37) % 100) / 150) * size * 0.5;
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist;
    const rad = 26 + (i % 34);
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0.0, 'rgba(240, 246, 252, 0.34)');
    g.addColorStop(1.0, 'rgba(220, 232, 242, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMountainAtmosphere({
  scene,
  root,
  disposableGeos,
  disposableMats,
  disposableTexs,
  foreignDirLights
}) {
  const mountainHemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x3b2422, 0.78);
  root.add(mountainHemiLight);

  // --- 1) İRTİFAYA BAĞLI UZAY + FBM BULUT GÖKYÜZÜ KUBBESİ VE YILDIZLAR (fog: false) ---
  const mountainSunDir = new THREE.Vector3(0.55, 0.34, -0.76).normalize();
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color(0x3878c8) },
    uHorizonColor: { value: new THREE.Color(0x9ec5e8) },
    uBottomColor: { value: new THREE.Color(0x281e22) },
    uSunDir: { value: mountainSunDir.clone() },
    uSunColor: { value: new THREE.Color(0xffcfa0) },
    uTime: { value: 0.0 },
    uCloudFade: { value: 0.85 },
    uSpaceBlend: { value: 0.0 },
    uLavaGlow: { value: 0.85 }
  };
  const skyGeo = new THREE.SphereGeometry(3800, 36, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uCloudFade;
      uniform float uSpaceBlend;
      uniform float uLavaGlow;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm2(vec2 p) {
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        return 0.66 * noise2D(p) + 0.34 * noise2D(m * p * 2.04 + vec2(11.3, 7.9));
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * noise2D(p);
          p = m * p * 2.03 + vec2(11.3, 7.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float h = dir.y;
        vec3 midSky = mix(uHorizonColor, uZenithColor, 0.42);
        vec3 col;
        if (h >= 0.0) {
          float tLow = smoothstep(0.0, 0.28, h);
          float tHigh = smoothstep(0.20, 0.88, h);
          col = mix(uHorizonColor, midSky, pow(tLow, 0.72));
          col = mix(col, uZenithColor, pow(tHigh, 0.85));
        } else {
          col = mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.48));
        }

        // Alt volkanik bölgede ufuk altında kor kızılı atmosfer yansıması
        if (uLavaGlow > 0.01) {
          float emberBand = exp(-abs(h + 0.05) * 9.5) * uLavaGlow;
          col += vec3(0.55, 0.16, 0.05) * emberBand * 0.55;
        }

        // Uzay geçişinde atmosfer kenarı (orbital blue limb) parıltısı + derin uzay Samanyolu bulutsusu
        if (uSpaceBlend > 0.01) {
          float limb = exp(-abs(h + 0.015) * 15.0) * uSpaceBlend;
          float outerLimb = exp(-abs(h - 0.032) * 6.0) * uSpaceBlend;
          float innerCyan = exp(-abs(h + 0.005) * 32.0) * uSpaceBlend;
          col += vec3(0.20, 0.56, 1.0) * (limb * 0.68 + outerLimb * 0.20) + vec3(0.45, 0.86, 1.0) * innerCyan * 0.34;

          if (h > 0.04) {
            vec2 nebUV = dir.xz / (h + 0.35);
            float mwBand = abs(dot(normalize(vec3(dir.x, dir.y * 0.65, dir.z)), normalize(vec3(-0.58, 0.34, 0.74))));
            float nebN = fbm(nebUV * 1.35 + vec2(4.2, 8.7));
            float nebMask = smoothstep(0.38, 0.0, mwBand) * smoothstep(0.34, 0.76, nebN) * smoothstep(0.05, 0.42, h);
            vec3 nebCol = mix(vec3(0.10, 0.16, 0.36), vec3(0.24, 0.16, 0.40), smoothstep(0.45, 0.78, nebN));
            col += nebCol * nebMask * uSpaceBlend * 0.78;
          }
        }

        // Güneş halesi + net güneş diski
        float sunAmt = max(dot(dir, sunD), 0.0);
        float sunHorizon = pow(sunAmt, 3.0) * exp(-abs(h) * 5.2) * (1.0 - uSpaceBlend * 0.75);
        col += uSunColor * (
          sunHorizon * 0.28 +
          pow(sunAmt, 10.0) * 0.24 +
          pow(sunAmt, 96.0) * 0.35 +
          smoothstep(0.9985, 0.9996, sunAmt) * 1.25
        ) * (0.35 + uCloudFade * 0.65);

        // İki katmanlı yönlü öz-gölgeli FBM bulutlar + yüksek sirüs
        if (uCloudFade > 0.02 && h > 0.015) {
          vec2 uv = dir.xz / (h + 0.19);
          float hFade = smoothstep(0.015, 0.22, h) * smoothstep(0.98, 0.55, h);

          // Yüksek ince sirüs bulutları (hızlı 2-oktav)
          vec2 cirrusUV = uv * vec2(0.85, 1.65) + vec2(uTime * 0.006, -uTime * 0.003);
          float cirrusN = fbm2(cirrusUV);
          float cirrusMask = smoothstep(0.56, 0.84, cirrusN) * hFade * uCloudFade * 0.36;
          vec3 cirrusCol = mix(uHorizonColor, vec3(1.0, 0.97, 0.94), 0.65) + uSunColor * pow(sunAmt, 4.0) * 0.22;
          col = mix(col, cirrusCol, cirrusMask);

          // Yönlü öz-gölgeli kümülüs bulutları
          vec2 cUV = uv * 1.22 + vec2(uTime * 0.012, uTime * 0.005);
          float n = fbm(cUV);
          float cm = smoothstep(0.47, 0.77, n) * hFade * uCloudFade;
          if (cm > 0.005) {
            vec2 lightStep = normalize(sunD.xz + vec2(0.0001)) * 0.18;
            float nShadow = fbm2(cUV + lightStep);
            float lit = clamp((n - nShadow) * 2.1 + 0.56, 0.0, 1.0);
            vec3 cloudDark = mix(uHorizonColor * 0.62, uZenithColor * 0.55, 0.35);
            vec3 cloudBright = mix(uHorizonColor * 0.85, vec3(1.0, 0.97, 0.94), 0.62);
            vec3 cloudCol = mix(cloudDark, cloudBright, lit);
            float silverRim = pow(sunAmt, 6.0) * (1.0 - cm * 0.55) * 0.48;
            cloudCol += uSunColor * (silverRim + pow(sunAmt, 2.5) * 0.14);
            col = mix(col, cloudCol, cm * 0.76);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  root.add(skyDome);
  disposableGeos.push(skyGeo);
  disposableMats.push(skyMat);

  // Çok renkli, farklı büyüklüklü ve hafif titreşen derin uzay yıldız alanı (GLSL)
  const starCount = 2400;
  const starPos = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starTint = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);
  const starRand = mulberry32(99173);
  for (let i = 0; i < starCount; i++) {
    const u = starRand();
    const v = starRand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(1.0 - v * 0.94);
    const rad = 3500;
    starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.cos(phi);
    starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    const magRoll = starRand();
    starSize[i] = magRoll > 0.94 ? 6.2 + starRand() * 3.4 : magRoll > 0.72 ? 3.4 + starRand() * 2.0 : 1.8 + starRand() * 1.4;
    starTint[i] = starRand();
    starPhase[i] = starRand() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTint, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  const starUniforms = {
    uOpacity: { value: 0.0 },
    uTime: { value: 0.0 }
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      attribute float aSize;
      attribute float aTint;
      attribute float aPhase;
      varying float vTint;
      varying float vTwinkle;
      void main() {
        vTint = aTint;
        vTwinkle = 0.68 + 0.32 * sin(uTime * (1.8 + aTint * 2.4) + aPhase * 9.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vTint;
      varying float vTwinkle;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.2);
        float halo = pow(1.0 - d, 2.4) * 0.45;
        vec3 col = vTint < 0.32
          ? vec3(0.74, 0.88, 1.0)
          : vTint < 0.72
            ? vec3(0.96, 0.98, 1.0)
            : vTint < 0.90
              ? vec3(1.0, 0.91, 0.74)
              : vec3(1.0, 0.78, 0.62);
        gl_FragColor = vec4(col * (core + halo) * 1.15, (core + halo) * vTwinkle * uOpacity);
      }
    `
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.frustumCulled = false;
  starField.renderOrder = -99;
  root.add(starField);
  disposableGeos.push(starGeo);
  disposableMats.push(starMat);

  // --- 8) GÖRÜŞÜ TAM KESEN 5 KATMANLI YOĞUN SİS / BULUT BANDI (296m – 342m) ---
  // Alt katmandaki parlak lavın sisin üstünden görülmesini tamamen engeller
  const mistTex = createMistBeltTexture();
  disposableTexs.push(mistTex);

  const mistLayers = [];
  const mistSpecs = [
    { y: 296.0, opacity: 0.88, color: 0xc5d3e2 },
    { y: 308.0, opacity: 0.96, color: 0xd0ddea },
    { y: 318.0, opacity: 1.0,  color: 0xdbe6f2 },
    { y: 330.0, opacity: 0.94, color: 0xd0ddea },
    { y: 342.0, opacity: 0.84, color: 0xc8d6e6 }
  ];
  const mistGeo = new THREE.PlaneGeometry(4400, 4400);
  mistGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(mistGeo);

  mistSpecs.forEach((ms, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: ms.color,
      transparent: true,
      opacity: ms.opacity,
      side: THREE.DoubleSide,
      depthWrite: idx === 2
    });
    const mesh = new THREE.Mesh(mistGeo, mat);
    mesh.position.set(0, ms.y, 0);
    mesh.rotation.y = idx * 0.95;
    root.add(mesh);
    disposableMats.push(mat);
    mistLayers.push({
      mesh,
      mat,
      idx,
      baseOpacity: ms.opacity,
      baseColor: new THREE.Color(ms.color),
      speed: (idx % 2 === 0 ? 1 : -1) * (0.006 + idx * 0.003)
    });
  });

  const cLowerZenith = new THREE.Color(0x323a48);
  const cLowerHorizon = new THREE.Color(0x7c4334);
  const cLowerBottom = new THREE.Color(0x381510);
  const cMidZenith = new THREE.Color(0x2268c4);
  const cMidHorizon = new THREE.Color(0xa6cff0);
  const cMidBottom = new THREE.Color(0x3a4a5e);
  const cSpaceZenith = new THREE.Color(0x02040d);
  const cSpaceHorizon = new THREE.Color(0x0a1a3d);
  const cSpaceBottom = new THREE.Color(0x040814);
  const cFogLower = new THREE.Color(0x523938);
  const cFogMist = new THREE.Color(0xd5e0ec);
  const cFogMid = new THREE.Color(0xa4cce9);
  const cFogSpace = new THREE.Color(0x08132b);
  const cFogCave = new THREE.Color(0x52687a);
  const cMistLavaTint = new THREE.Color(0xb8705e);
  const cMistSunTint = new THREE.Color(0xeef5fc);
  const cHemiSkyLower = new THREE.Color(0x9aa4b6);
  const cHemiGroundLower = new THREE.Color(0x6e2a18);
  const cHemiSkyMid = new THREE.Color(0xd6ebff);
  const cHemiGroundMid = new THREE.Color(0x465464);
  const cHemiSkySpace = new THREE.Color(0x6a8cc0);
  const cHemiGroundSpace = new THREE.Color(0x141d2e);
  const cHemiSkyCave = new THREE.Color(0x94b2cc);
  const cHemiGroundCave = new THREE.Color(0x4e6474);
  const tmpFogColor = new THREE.Color();
  let smoothCaveDepth = 0.0;
  const mountainAtmoState = {
    zone: 'lower',
    aerialStrength: 0.35,
    inCaveDepth: 0.0,
    spaceBlend: 0.0
  };


  function updateAtmosphere({ dt, elapsed, cameraPos, evalAllCavesUnionSD, lavaUniforms, caveWaterShared }) {
    const camY = cameraPos ? cameraPos.y : 45.0;
    const camX = cameraPos ? cameraPos.x : 0.0;
    const camZ = cameraPos ? cameraPos.z : 760.0;

    if (cameraPos) {
      skyDome.position.copy(cameraPos);
      starField.position.copy(cameraPos);
    }
    skyUniforms.uTime.value = elapsed;
    starUniforms.uTime.value = elapsed;

    const inMistFactor =
      THREE.MathUtils.smoothstep(camY, MOUNTAIN_CONFIG.mistMinY - 18.0, 315.0) *
      (1.0 - THREE.MathUtils.smoothstep(camY, 322.0, MOUNTAIN_CONFIG.mistMaxY + 20.0));

    // Sis katmanları: alttan bakıldığında sıcak lav altı parıltısı, üstten bakıldığında güneşli bulut denizi
    // (Merkez idx === 2 katmanı depthWrite: true ve opacity: 1.0 kalarak sisin altını tamamen gizler)
    const belowMistBlend = 1.0 - THREE.MathUtils.smoothstep(camY, 275.0, 316.0);
    const aboveMistBlend = THREE.MathUtils.smoothstep(camY, 320.0, 365.0);
    for (let i = 0; i < mistLayers.length; i++) {
      const ml = mistLayers[i];
      ml.mesh.rotation.y += ml.speed * dt;
      const dy = Math.abs(camY - ml.mesh.position.y);
      const nearFade = THREE.MathUtils.clamp(dy / 10.0, 0.28, 1.0);
      ml.mat.opacity = ml.baseOpacity * nearFade;
      ml.mat.color.copy(ml.baseColor);
      if (ml.idx <= 1 && belowMistBlend > 0.01) {
        ml.mat.color.lerp(cMistLavaTint, belowMistBlend * (ml.idx === 0 ? 0.52 : 0.30));
      } else if (ml.idx >= 3 && aboveMistBlend > 0.01) {
        ml.mat.color.lerp(cMistSunTint, aboveMistBlend * (ml.idx === 4 ? 0.55 : 0.32));
      }
    }

    const caveSD = evalAllCavesUnionSD(camX, camY, camZ);
    const roofCover = evalMountainTerrainHeight(camX, camZ) - camY;
    const sdBlend = 1.0 - THREE.MathUtils.smoothstep(caveSD, -3.5, 11.0);
    const coverBlend = THREE.MathUtils.smoothstep(roofCover, 2.0, 26.0);
    const radialBlend = THREE.MathUtils.clamp(1.0 - Math.max(0.0, (Math.hypot(camX, camZ) - 270.0) / 210.0), 0.38, 1.0);
    const targetCaveDepth = sdBlend * coverBlend * radialBlend;
    // Göz adaptasyonu gibi yumuşak, kesintisiz mağara giriş-çıkış geçişi
    const caveDamp = 1.0 - Math.exp(-Math.min(dt, 0.1) * 2.4);
    smoothCaveDepth += (targetCaveDepth - smoothCaveDepth) * caveDamp;
    if (smoothCaveDepth < 0.002 && targetCaveDepth === 0.0) smoothCaveDepth = 0.0;
    const inCaveDepth = smoothCaveDepth;

    const midBlend = THREE.MathUtils.smoothstep(camY, 285.0, 370.0);
    const spaceBlend = THREE.MathUtils.smoothstep(camY, MOUNTAIN_CONFIG.spaceStartY, MOUNTAIN_CONFIG.spaceFullY);

    skyUniforms.uZenithColor.value
      .copy(cLowerZenith)
      .lerp(cMidZenith, midBlend)
      .lerp(cSpaceZenith, spaceBlend);
    skyUniforms.uHorizonColor.value
      .copy(cLowerHorizon)
      .lerp(cMidHorizon, midBlend)
      .lerp(cSpaceHorizon, spaceBlend);
    skyUniforms.uBottomColor.value
      .copy(cLowerBottom)
      .lerp(cMidBottom, midBlend)
      .lerp(cSpaceBottom, spaceBlend);
    skyUniforms.uCloudFade.value = (1.0 - spaceBlend) * (0.45 + midBlend * 0.55);
    skyUniforms.uSpaceBlend.value = spaceBlend;
    skyUniforms.uLavaGlow.value = (1.0 - midBlend) * (1.0 - inCaveDepth);
    starUniforms.uOpacity.value = Math.pow(spaceBlend, 1.35) * 0.96;

    // İrtifa ve mağara derinliğine göre yumuşak yarımküre dolgu ışığı
    // (Mağara içinde ortam aydınlığı yüksek tutulur: dışarıdan yalnızca birkaç ton loş, sert geçişsiz)
    mountainHemiLight.color
      .copy(cHemiSkyLower)
      .lerp(cHemiSkyMid, midBlend)
      .lerp(cHemiSkySpace, spaceBlend)
      .lerp(cHemiSkyCave, inCaveDepth);
    mountainHemiLight.groundColor
      .copy(cHemiGroundLower)
      .lerp(cHemiGroundMid, midBlend)
      .lerp(cHemiGroundSpace, spaceBlend)
      .lerp(cHemiGroundCave, inCaveDepth);
    const outdoorHemiInt = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.76, 0.84, midBlend),
      0.56,
      spaceBlend * 0.75
    );
    mountainHemiLight.intensity = THREE.MathUtils.lerp(outdoorHemiInt, 0.96, inCaveDepth);

    mountainAtmoState.inCaveDepth = inCaveDepth;
    mountainAtmoState.spaceBlend = spaceBlend;
    // PMREM titremesini önleyen küçük histerezis ile bölge seçimi
    const prevZ = mountainAtmoState.zone;
    let nextZone;
    if (inCaveDepth > (prevZ === 'cave' ? 0.54 : 0.64)) {
      nextZone = 'cave';
    } else if (inCaveDepth > (prevZ === 'cave_mouth' || prevZ === 'cave' ? 0.18 : 0.28)) {
      nextZone = 'cave_mouth';
    } else if (spaceBlend > (prevZ === 'space' ? 0.48 : 0.56)) {
      nextZone = 'space';
    } else if (midBlend > (prevZ === 'mid' ? 0.44 : 0.54)) {
      nextZone = 'mid';
    } else {
      nextZone = 'lower';
    }
    mountainAtmoState.zone = nextZone;
    mountainAtmoState.aerialStrength =
      (1.0 - inCaveDepth) * (1.0 - spaceBlend * 0.85) * (0.32 + midBlend * 0.22);

    // Mağara derinliğine girdikçe dış güneş ışığı yumuşakça sönümlenir (yeraltı gölünde dış güneş yansıması oluşmaz)
    const outdoorSunMul = THREE.MathUtils.clamp(1.0 - inCaveDepth * 1.45, 0.0, 1.0);
    for (let i = 0; i < foreignDirLights.length; i++) {
      foreignDirLights[i].light.intensity = foreignDirLights[i].baseIntensity * outdoorSunMul;
    }

    if (!scene.fog || !scene.fog.isFogExp2) {
      scene.fog = new THREE.FogExp2(0x523938, 0.0012);
    }
    tmpFogColor
      .copy(cFogLower)
      .lerp(cFogMid, midBlend)
      .lerp(cFogSpace, spaceBlend)
      .lerp(cFogMist, inMistFactor)
      .lerp(cFogCave, inCaveDepth * 0.68);

    const baseDensity = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.00118, 0.00038, midBlend),
      0.00018,
      spaceBlend
    );
    const caveDensity = THREE.MathUtils.lerp(baseDensity, 0.00062, inCaveDepth);
    scene.fog.color.copy(tmpFogColor);
    scene.fog.density = THREE.MathUtils.lerp(caveDensity, 0.0135, inMistFactor * (1.0 - inCaveDepth));
    scene.background = tmpFogColor;
    lavaUniforms.uFogColor.value.copy(tmpFogColor);
    lavaUniforms.uFogDensity.value = scene.fog.density;
    caveWaterShared.uFogColor.value.copy(tmpFogColor);
    caveWaterShared.uFogDensity.value = scene.fog.density;
  }

  function getAtmosphereSnapshot() {
    const z = mountainAtmoState.zone;
    if (z === 'cave') {
      return {
        key: 'mountain_cave',
        topColor: 0x6e8da8,
        horizonColor: 0x8aa8c2,
        bottomColor: 0x445a6e,
        sunDir: mountainSunDir,
        sunColor: 0x6e8da8,
        sunStrength: 0.0,
        aerialColor: 0x6e8da8,
        aerialStrength: 0.0
      };
    }
    if (z === 'cave_mouth') {
      return {
        key: 'mountain_cave_mouth',
        topColor: 0x4e7eb2,
        horizonColor: 0x92b4d2,
        bottomColor: 0x405264,
        sunDir: mountainSunDir,
        sunColor: 0xcfe0f0,
        sunStrength: 0.25,
        aerialColor: 0x9ab4cc,
        aerialStrength: mountainAtmoState.aerialStrength
      };
    }
    if (z === 'space') {
      return {
        key: 'mountain_space',
        topColor: 0x02040d,
        horizonColor: 0x0a1632,
        bottomColor: 0x060b16,
        sunDir: mountainSunDir,
        sunColor: 0xdbeafe,
        sunStrength: 0.75,
        aerialColor: 0x93c5fd,
        aerialStrength: mountainAtmoState.aerialStrength
      };
    }
    if (z === 'mid') {
      return {
        key: 'mountain_mid',
        topColor: 0x286ec2,
        horizonColor: 0x9ac4e8,
        bottomColor: 0x3b4858,
        sunDir: mountainSunDir,
        sunColor: 0xffdeb0,
        sunStrength: 1.15,
        aerialColor: 0xffd29d,
        aerialStrength: mountainAtmoState.aerialStrength
      };
    }
    return {
      key: 'mountain_lower',
      topColor: 0x404956,
      horizonColor: 0x7a4838,
      bottomColor: 0x4a1d14,
      sunDir: mountainSunDir,
      sunColor: 0xff9b54,
      sunStrength: 1.05,
      aerialColor: 0xff8c42,
      aerialStrength: mountainAtmoState.aerialStrength
    };
  }

  return {
    mountainSunDir,
    updateAtmosphere,
    getAtmosphereSnapshot
  };
}
