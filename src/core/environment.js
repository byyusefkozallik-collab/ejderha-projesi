import * as THREE from 'three';
import { emitEvent, WORLD_EVENTS } from './events.js';

export const TIME_MODES = [
  {
    id: 'sunset',
    name: 'Gün Batımı',
    isNight: false,
    sunDir: new THREE.Vector3(0.62, 0.24, -0.75).normalize(),
    skyTop: 0x0a142d,
    skyMid: 0x3b264e,
    skyHorizon: 0xf47b3e,
    fogColor: 0xc96548,
    fogDensity: 0.00112,
    sunColor: 0xffa04a,
    sunIntensity: 3.05,
    hemiSky: 0xffba86,
    hemiGround: 0x1c2536,
    hemiIntensity: 1.12,
    waterShallow: 0x147a94,
    waterDeep: 0x051a33,
    sunSpecColor: 0xffb860,
    cityEmissive: 0.56
  },
  {
    id: 'noon',
    name: 'Öğle',
    isNight: false,
    sunDir: new THREE.Vector3(0.28, 0.88, -0.38).normalize(),
    skyTop: 0x1557b0,
    skyMid: 0x4592de,
    skyHorizon: 0x9cd2fa,
    fogColor: 0x92ccf8,
    fogDensity: 0.00084,
    sunColor: 0xfff9ea,
    sunIntensity: 3.25,
    hemiSky: 0xe0f0ff,
    hemiGround: 0x2f3e52,
    hemiIntensity: 1.42,
    waterShallow: 0x0ea8e8,
    waterDeep: 0x072e54,
    sunSpecColor: 0xffffff,
    cityEmissive: 0.04
  },
  {
    id: 'night',
    name: 'Gece',
    isNight: true,
    sunDir: new THREE.Vector3(-0.45, 0.32, -0.83).normalize(),
    skyTop: 0x020510,
    skyMid: 0x081228,
    skyHorizon: 0x132242,
    fogColor: 0x0a1328,
    fogDensity: 0.00132,
    sunColor: 0x9ecaff,
    sunIntensity: 1.32,
    hemiSky: 0x3f60a4,
    hemiGround: 0x080c15,
    hemiIntensity: 0.76,
    waterShallow: 0x082d4a,
    waterDeep: 0x020b1a,
    sunSpecColor: 0xa5d2ff,
    cityEmissive: 1.55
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
    uMidColor: { value: new THREE.Color(TIME_MODES[0].skyMid) },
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

  const skyGeo = new THREE.SphereGeometry(2800, 40, 28);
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
      uniform vec3 uMidColor;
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

        // 3-bantlı sinematik gökyüzü gradyanı (Ufuk -> Ara Kuşak -> Tepe)
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.34, pow(h, 0.72)));
        col = mix(col, uTopColor, smoothstep(0.18, 0.92, pow(h, 0.68)));
        // Ufuk altı yumuşak yansıma karartması
        if (dir.y < 0.0) {
          col = mix(uHorizonColor, uTopColor * 0.45, smoothstep(0.0, 0.45, -dir.y));
        }

        // Rayleigh/Mie atmosferik ufuk kuşağı ve güneş çevresi sıcak saçılma
        float horizonBand = pow(1.0 - clamp(abs(dir.y), 0.0, 1.0), 5.0);
        float mieWide = pow(sunAmt, 3.2) * 0.36;
        col += uSunColor * horizonBand * (0.16 + mieWide) * (1.0 - uNightFactor * 0.74);
        col += uSunColor * pow(sunAmt, 2.0) * (1.0 - h) * 0.14 * (1.0 - uNightFactor * 0.75);

        // Güneş / Ay halesi ve kalibre diski (Bloom için dengeli HDR)
        float sunHalo = pow(sunAmt, 9.0) * 0.26 + pow(sunAmt, 54.0) * 0.52;
        float sunDisc = smoothstep(0.9983, 0.9994, sunAmt) * (1.28 - uNightFactor * 0.52);
        col += uSunColor * (sunHalo + sunDisc);

        // Gece yıldız katmanı + hafif Samanyolu parıltı bandı
        if (uNightFactor > 0.05 && dir.y > 0.06) {
          vec2 skyPlane = dir.xz / (dir.y + 0.24);
          // İnce Samanyolu bandı
          float mwDist = abs(dot(normalize(vec3(dir.x, dir.y * 0.7, dir.z)), normalize(vec3(0.55, 0.35, 0.75))));
          float mwNoise = fbmClouds(skyPlane * 1.4 + vec2(3.1, 7.4));
          float milkyWay = smoothstep(0.32, 0.0, mwDist) * smoothstep(0.38, 0.75, mwNoise) * smoothstep(0.08, 0.45, dir.y);
          col += vec3(0.14, 0.20, 0.36) * milkyWay * uNightFactor * 0.62;

          // İki katmanlı keskin parlayan yıldızlar
          vec2 starUV1 = floor(skyPlane * 210.0);
          float sVal1 = hash21(starUV1);
          float star1 = smoothstep(0.9958, 0.9996, sVal1);
          float twinkle1 = 0.68 + 0.32 * sin(uTime * 2.8 + sVal1 * 110.0);
          vec3 starCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(sVal1 * 37.0));

          vec2 starUV2 = floor(skyPlane * 115.0 + vec2(19.3, 41.7));
          float sVal2 = hash21(starUV2);
          float star2 = smoothstep(0.9978, 0.9998, sVal2) * 1.25;

          float starMask = smoothstep(0.06, 0.38, dir.y);
          col += starCol * (star1 * twinkle1 + star2) * starMask * uNightFactor * 0.92;
        }

        // 1) Yüksek irtifa ince Sirüs (Cirrus) tül bulutları
        if (dir.y > 0.04) {
          vec2 cirrusUV = dir.xz / (dir.y + 0.32);
          vec2 cDrift = vec2(uTime * 0.008, -uTime * 0.004) * uWindSpeed;
          float cWarp = noise2D(cirrusUV * 1.8 + cDrift);
          float cirrus = fbmClouds(cirrusUV * vec2(3.6, 1.4) + cDrift + vec2(cWarp * 0.85, 0.0));
          float cirrusMask = smoothstep(0.58, 0.82, cirrus) * smoothstep(0.04, 0.28, dir.y) * (1.0 - uNightFactor * 0.65);
          vec3 cirrusCol = mix(uCloudLitColor, uSunColor, 0.28 + pow(sunAmt, 3.0) * 0.35);
          col = mix(col, cirrusCol, cirrusMask * 0.32);
        }

        // 2) Hacimli Hisli Prosedürel FBM Kümülüs Bulutları (Güneş Yönlü Öz-Gölgeleme / Self-Shadowing!)
        if (dir.y > 0.012) {
          vec2 domeUV = dir.xz / (dir.y + 0.16);
          vec2 drift = vec2(uTime * 0.014, uTime * 0.006) * uWindSpeed;
          vec2 sampleUV = domeUV * 1.32 + drift;
          float n1 = fbmClouds(sampleUV);
          float n2 = fbmClouds(domeUV * 2.65 - drift * 0.65 + vec2(n1 * 0.72));
          float density = mix(n1, n2, 0.36);

          float lowThresh = mix(0.59, 0.29, uCloudCoverage);
          float cloudMask = smoothstep(lowThresh, lowThresh + 0.25, density);
          cloudMask *= smoothstep(0.012, 0.20, dir.y);

          // Güneş yönüne doğru kaydırılmış gölge örneği -> bulutun güneşe bakan kenarı parlar, altı derinleşir!
          vec2 sunStep = normalize(sunD.xz + vec2(0.0001)) * 0.085;
          float shadowDensity = fbmClouds(sampleUV + sunStep);
          float directionalLit = clamp((density - shadowDensity) * 3.2 + 0.55, 0.0, 1.0);
          float edgeSoft = smoothstep(lowThresh - 0.04, lowThresh + 0.30, n1);
          float litFactor = clamp(directionalLit * 0.62 + edgeSoft * 0.30 + pow(sunAmt, 2.4) * 0.35, 0.0, 1.0);

          // Gümüş/altın kenar parıltısı (silver lining) + kalın bulut alt gölgesi
          float silverLining = pow(sunAmt, 5.5) * (1.0 - cloudMask * 0.52) * (0.72 - uNightFactor * 0.45);
          vec3 cCol = mix(uCloudShadowColor, uCloudLitColor, litFactor);
          cCol += uSunColor * silverLining * 0.62;

          // Ufuk sisinde yumuşak atmosferik erime
          float distFade = smoothstep(0.018, 0.26, dir.y);
          cCol = mix(uHorizonColor, cCol, distFade);

          col = mix(col, cCol, cloudMask * mix(0.78, 0.93, uCloudCoverage));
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
    skyUniforms.uMidColor.value.setHex(tMode.skyMid || tMode.skyTop);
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