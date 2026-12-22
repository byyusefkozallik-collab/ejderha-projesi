import * as THREE from 'three';
import { emitEvent, WORLD_EVENTS } from './events.js';

export const TIME_MODES = [
  {
    id: 'sunset',
    name: 'Gün Batımı',
    isNight: false,
    sunDir: new THREE.Vector3(0.62, 0.24, -0.75).normalize(),
    skyTop: 0x0b1630,
    skyHorizon: 0xf0783c,
    fogColor: 0xc86446,
    fogDensity: 0.00118,
    sunColor: 0xff9a44,
    sunIntensity: 2.9,
    hemiSky: 0xffb380,
    hemiGround: 0x1e293b,
    hemiIntensity: 1.1,
    waterShallow: 0x136f8a,
    waterDeep: 0x061d36,
    sunSpecColor: 0xffb057,
    cityEmissive: 0.52
  },
  {
    id: 'noon',
    name: 'Öğle',
    isNight: false,
    sunDir: new THREE.Vector3(0.28, 0.88, -0.38).normalize(),
    skyTop: 0x1d63b8,
    skyHorizon: 0x8cc8f8,
    fogColor: 0x8cc8f8,
    fogDensity: 0.00088,
    sunColor: 0xfff8e7,
    sunIntensity: 3.2,
    hemiSky: 0xdbeafe,
    hemiGround: 0x334155,
    hemiIntensity: 1.4,
    waterShallow: 0x0ea5e9,
    waterDeep: 0x083358,
    sunSpecColor: 0xffffff,
    cityEmissive: 0.04
  },
  {
    id: 'night',
    name: 'Gece',
    isNight: true,
    sunDir: new THREE.Vector3(-0.45, 0.32, -0.83).normalize(),
    skyTop: 0x030612,
    skyHorizon: 0x0f1c38,
    fogColor: 0x0a1226,
    fogDensity: 0.00138,
    sunColor: 0x93c5fd,
    sunIntensity: 1.25,
    hemiSky: 0x3b5998,
    hemiGround: 0x090d16,
    hemiIntensity: 0.72,
    waterShallow: 0x082a45,
    waterDeep: 0x030d1c,
    sunSpecColor: 0x93c5fd,
    cityEmissive: 1.45
  }
];

// 3 temel hava durumu: Güneşli, Yağmurlu, Karlı
export const WEATHER_MODES = [
  { id: 'sunny', name: 'Güneşli', rain: 0.0, snow: 0.0, wind: 1.0, fogMul: 1.0, waveMul: 1.0 },
  { id: 'rainy', name: 'Yağmurlu', rain: 0.75, snow: 0.0, wind: 1.28, fogMul: 1.32, waveMul: 1.24 },
  { id: 'snowy', name: 'Karlı', rain: 0.0, snow: 1.0, wind: 1.15, fogMul: 1.42, waveMul: 1.1 }
];

// Tüm sistemlerin okuyabileceği ortak reaktif ortam durumu
export const envState = {
  timeIdx: 0,
  weatherIdx: 0,
  isNight: false,
  sunDir: TIME_MODES[0].sunDir.clone(),
  windSpeed: 1.0,
  rainIntensity: 0.0,
  snowIntensity: 0.0,
  snowAccum: 0.0
};

export function createEnvironmentSystem(scene) {
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(TIME_MODES[0].skyTop) },
    uHorizonColor: { value: new THREE.Color(TIME_MODES[0].skyHorizon) },
    uSunDir: { value: envState.sunDir.clone() },
    uSunColor: { value: new THREE.Color(TIME_MODES[0].sunColor) },
    uTime: { value: 0.0 },
    uWindSpeed: { value: 1.0 },
    uCloudCoverage: { value: 0.48 },
    uNightFactor: { value: 0.0 },
    uCloudLitColor: { value: new THREE.Color(0xffc98a) },
    uCloudShadowColor: { value: new THREE.Color(0x3a2a46) }
  };

  const skyGeo = new THREE.SphereGeometry(2800, 36, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uWindSpeed;
      uniform float uCloudCoverage;
      uniform float uNightFactor;
      uniform vec3 uCloudLitColor;
      uniform vec3 uCloudShadowColor;
      varying vec3 vLocalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += amp * noise2D(p);
          p = rot * p * 2.04 + vec2(17.1, 9.7);
          amp *= 0.50;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vLocalDir);
        vec3 sunD = normalize(uSunDir);
        float sunAmt = max(dot(dir, sunD), 0.0);

        // Çok katmanlı atmosferik gün batımı / gökyüzü gradyanı
        float h = clamp(dir.y * 1.28 + 0.06, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));

        // Ufuk boyunca sıcak gün batımı / güneş kuşağı saçılması
        float horizonGlow = pow(1.0 - clamp(abs(dir.y), 0.0, 1.0), 4.5);
        col += uSunColor * horizonGlow * (0.14 + pow(sunAmt, 2.5) * 0.34) * (1.0 - uNightFactor * 0.72);

        // Güneş halesi ve kalibre güneş diski (Bloom için kontrollü HDR)
        float sunHalo = pow(sunAmt, 8.0) * 0.28 + pow(sunAmt, 48.0) * 0.55;
        float sunDisc = smoothstep(0.9982, 0.9994, sunAmt) * (1.35 - uNightFactor * 0.75);
        col += uSunColor * (sunHalo + sunDisc);

        // Gece yıldız parıltıları (yalnızca üst gökyüzünde)
        if (uNightFactor > 0.05 && dir.y > 0.08) {
          vec2 starUV = floor(dir.xz / (dir.y + 0.25) * 190.0);
          float sVal = hash21(starUV);
          float star = smoothstep(0.9955, 0.9995, sVal) * smoothstep(0.08, 0.42, dir.y);
          float twinkle = 0.7 + 0.3 * sin(uTime * 2.6 + sVal * 90.0);
          col += vec3(0.82, 0.90, 1.0) * star * twinkle * uNightFactor * 0.95;
        }

        // Prosedürel 2D FBM Bulut Katmanı (hafif, akıcı, güneş kenar ışıklı)
        if (dir.y > 0.015) {
          vec2 domeUV = dir.xz / (dir.y + 0.16);
          vec2 drift = vec2(uTime * 0.014, uTime * 0.006) * uWindSpeed;
          float n1 = fbmClouds(domeUV * 1.32 + drift);
          float n2 = fbmClouds(domeUV * 2.65 - drift * 0.65 + vec2(n1 * 0.75));
          float density = mix(n1, n2, 0.36);

          float lowThresh = mix(0.60, 0.30, uCloudCoverage);
          float cloudMask = smoothstep(lowThresh, lowThresh + 0.26, density);
          // Ufukta yumuşak erime (keskin çizgi oluşmaz)
          cloudMask *= smoothstep(0.015, 0.20, dir.y);

          // Güneş yönlü aydınlanma + gümüş/altın kenar parıltısı (silver lining)
          float lightSample = smoothstep(lowThresh - 0.05, lowThresh + 0.34, n1);
          float silverLining = pow(sunAmt, 5.0) * (1.0 - cloudMask * 0.45) * (0.65 - uNightFactor * 0.4);
          vec3 cCol = mix(uCloudShadowColor, uCloudLitColor, clamp(lightSample * 0.72 + pow(sunAmt, 2.5) * 0.38, 0.0, 1.0));
          cCol += uSunColor * silverLining * 0.55;

          // Ufuk sisinde uzak bulutları ufuk rengiyle harmanla
          float distFade = smoothstep(0.02, 0.26, dir.y);
          cCol = mix(uHorizonColor, cCol, distFade);

          col = mix(col, cCol, cloudMask * mix(0.76, 0.92, uCloudCoverage));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  scene.fog = new THREE.FogExp2(TIME_MODES[0].fogColor, TIME_MODES[0].fogDensity);

  const sunLight = new THREE.DirectionalLight(TIME_MODES[0].sunColor, TIME_MODES[0].sunIntensity);
  sunLight.position.copy(envState.sunDir).multiplyScalar(600);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    TIME_MODES[0].hemiSky,
    TIME_MODES[0].hemiGround,
    TIME_MODES[0].hemiIntensity
  );
  scene.add(hemiLight);

  // Genel Yağmur ve Kar Parçacık Sistemi
  const PRECIP_COUNT = 2600;
  const precipPos = new Float32Array(PRECIP_COUNT * 3);
  for (let i = 0; i < PRECIP_COUNT; i++) {
    precipPos[i * 3] = (Math.random() - 0.5) * 420;
    precipPos[i * 3 + 1] = Math.random() * 190;
    precipPos[i * 3 + 2] = (Math.random() - 0.5) * 420;
  }
  const precipGeo = new THREE.BufferGeometry();
  precipGeo.setAttribute('position', new THREE.BufferAttribute(precipPos, 3));
  const precipMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.75,
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const precipPoints = new THREE.Points(precipGeo, precipMat);
  precipPoints.frustumCulled = false;
  scene.add(precipPoints);

  // Geçici bölgesel hava alanları (örn. yağmurda Buz Fırtınası açılan bölgenin geçici kara dönmesi)
  const weatherZones = [];

  function addWeatherZone({ x, z, radius, duration = 8.0, type = 'snow' }) {
    weatherZones.push({
      x,
      z,
      radius,
      rSq: radius * radius,
      life: duration,
      maxLife: duration,
      type
    });
    // Bellek ve performans için aktif bölge sayısını sınırla
    if (weatherZones.length > 16) {
      weatherZones.shift();
    }
  }

  function isPointInWeatherZone(x, z, type) {
    for (let i = 0; i < weatherZones.length; i++) {
      const zObj = weatherZones[i];
      if (zObj.type !== type) continue;
      const dx = x - zObj.x;
      const dz = z - zObj.z;
      if (dx * dx + dz * dz <= zObj.rSq) return true;
    }
    return false;
  }

  function getCurrentTimeMode() {
    return TIME_MODES[envState.timeIdx];
  }

  function getCurrentWeatherMode() {
    return WEATHER_MODES[envState.weatherIdx];
  }

  function applySettings() {
    const tMode = getCurrentTimeMode();
    const wMode = getCurrentWeatherMode();

    envState.sunDir.copy(tMode.sunDir);
    envState.isNight = tMode.isNight;
    envState.windSpeed = wMode.wind;
    envState.rainIntensity = wMode.rain;
    envState.snowIntensity = wMode.snow;

    skyUniforms.uTopColor.value.setHex(tMode.skyTop);
    skyUniforms.uHorizonColor.value.setHex(tMode.skyHorizon);
    skyUniforms.uSunDir.value.copy(envState.sunDir);
    skyUniforms.uSunColor.value.setHex(tMode.sunColor);
    skyUniforms.uWindSpeed.value = wMode.wind;
    skyUniforms.uNightFactor.value = tMode.isNight ? 1.0 : 0.0;
    skyUniforms.uCloudCoverage.value =
      wMode.rain > 0.4 ? 0.84 : wMode.snow > 0.4 ? 0.76 : 0.46;

    if (tMode.id === 'sunset') {
      skyUniforms.uCloudLitColor.value.setHex(wMode.rain > 0.4 ? 0x8a6d72 : 0xffbe7d);
      skyUniforms.uCloudShadowColor.value.setHex(wMode.rain > 0.4 ? 0x262938 : 0x3b2a47);
    } else if (tMode.id === 'noon') {
      skyUniforms.uCloudLitColor.value.setHex(wMode.rain > 0.4 ? 0x94a3b8 : 0xf8fafc);
      skyUniforms.uCloudShadowColor.value.setHex(wMode.rain > 0.4 ? 0x334155 : 0x64748b);
    } else {
      skyUniforms.uCloudLitColor.value.setHex(0x475e85);
      skyUniforms.uCloudShadowColor.value.setHex(0x0b1326);
    }

    scene.fog.color.setHex(tMode.fogColor);
    scene.fog.density = tMode.fogDensity * wMode.fogMul;

    sunLight.color.setHex(tMode.sunColor);
    sunLight.intensity = tMode.sunIntensity * (wMode.rain > 0.5 ? 0.65 : 1.0);
    sunLight.position.copy(envState.sunDir).multiplyScalar(600);

    hemiLight.color.setHex(tMode.hemiSky);
    hemiLight.groundColor.setHex(tMode.hemiGround);
    hemiLight.intensity = tMode.hemiIntensity;

    if (wMode.snow > 0) {
      precipMat.color.setHex(0xffffff);
      precipMat.size = 1.15;
      precipMat.opacity = 0.85;
    } else if (wMode.rain > 0) {
      precipMat.color.setHex(0xbae6fd);
      precipMat.size = 0.65;
      precipMat.opacity = 0.45 + wMode.rain * 0.32;
    } else {
      precipMat.opacity = 0.0;
    }

    // Haritalar ve ejderhalar için ortam değişikliği olayını yayınla
    emitEvent(WORLD_EVENTS.ENVIRONMENT_CHANGED, {
      timeMode: tMode,
      weatherMode: wMode,
      fogDensity: scene.fog.density
    });
  }

  function cycleTimeMode() {
    envState.timeIdx = (envState.timeIdx + 1) % TIME_MODES.length;
    applySettings();
    return getCurrentTimeMode();
  }

  function cycleWeatherMode() {
    envState.weatherIdx = (envState.weatherIdx + 1) % WEATHER_MODES.length;
    applySettings();
    return getCurrentWeatherMode();
  }

  function update(dt, elapsed, focusPos) {
    skyUniforms.uTime.value = elapsed;
    if (focusPos) {
      skyDome.position.copy(focusPos);
    }

    // Geçici bölgesel hava alanlarının ömrünü güncelle
    for (let i = weatherZones.length - 1; i >= 0; i--) {
      weatherZones[i].life -= dt;
      if (weatherZones[i].life <= 0) {
        weatherZones.splice(i, 1);
      }
    }

    // Yağmur / kar parçacıklarını kameraya (ejderhaya) bağlı hacimde döndür
    const wMode = getCurrentWeatherMode();
    if ((wMode.rain > 0 || wMode.snow > 0) && focusPos) {
      const arr = precipGeo.attributes.position.array;
      const baseFallSpeed = wMode.snow > 0 ? 11.0 : (46.0 + wMode.rain * 24.0);
      const hasSnowZones = wMode.rain > 0 && weatherZones.length > 0;

      for (let i = 0; i < PRECIP_COUNT; i++) {
        let px = arr[i * 3];
        let py = arr[i * 3 + 1];
        let pz = arr[i * 3 + 2];

        // Yağmurlu havada geçici kar/fırtına alanına giren damlalar kar gibi yavaşça süzülür
        const actAsSnow = wMode.snow > 0 || (hasSnowZones && isPointInWeatherZone(px, pz, 'snow'));
        const fallSpeed = actAsSnow ? 11.0 : baseFallSpeed;
        const driftX = actAsSnow ? Math.sin(elapsed * 1.6 + i) * 3.2 : 6.0;

        py -= fallSpeed * dt;
        px += driftX * dt;

        if (py < 0) py = 185;
        if (px - focusPos.x > 210) px -= 420;
        if (px - focusPos.x < -210) px += 420;
        if (pz - focusPos.z > 210) pz -= 420;
        if (pz - focusPos.z < -210) pz += 420;

        arr[i * 3] = px;
        arr[i * 3 + 1] = py;
        arr[i * 3 + 2] = pz;
      }
      precipGeo.attributes.position.needsUpdate = true;
    }

    // Genel kar birikimi / erimesi (7.5 sn yumuşak geçiş)
    const targetSnow = wMode.snow > 0 ? 1.0 : 0.0;
    const snowDelta = targetSnow - envState.snowAccum;
    const snowStep = dt / 7.5;
    envState.snowAccum += Math.abs(snowDelta) <= snowStep ? snowDelta : Math.sign(snowDelta) * snowStep;
  }

  function dispose() {
    scene.remove(skyDome, sunLight, hemiLight, precipPoints);
    skyGeo.dispose();
    skyMat.dispose();
    precipGeo.dispose();
    precipMat.dispose();
  }

  function getAtmosphereSnapshot() {
    const tMode = getCurrentTimeMode();
    const wMode = getCurrentWeatherMode();
    const isOvercast = wMode.rain > 0.4 || wMode.snow > 0.4;
    const aerialStrength = tMode.isNight ? 0.22 : isOvercast ? 0.28 : tMode.id === 'sunset' ? 0.62 : 0.42;
    return {
      key: `bosphorus_${tMode.id}_${wMode.id}`,
      topColor: tMode.skyTop,
      horizonColor: tMode.skyHorizon,
      bottomColor: tMode.hemiGround,
      sunDir: envState.sunDir,
      sunColor: tMode.sunColor,
      sunStrength: tMode.isNight ? 0.55 : isOvercast ? 0.7 : 1.25,
      aerialColor: tMode.sunSpecColor,
      aerialStrength
    };
  }

  applySettings();

  return {
    applySettings,
    cycleTimeMode,
    cycleWeatherMode,
    getCurrentTimeMode,
    getCurrentWeatherMode,
    getAtmosphereSnapshot,
    addWeatherZone,
    isPointInWeatherZone,
    update,
    dispose
  };
}