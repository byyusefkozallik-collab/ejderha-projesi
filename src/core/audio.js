// Merkezi Web Audio API Ses Motoru — Ortam sesleri (yumuşak/arkaplan odaklı) ve 4 ejderha yetenek sesleri

export const audio = {
  ctx: null,
  started: false,
  muted: false,
  noiseBuffer: null,

  // Ortam ve hareket düğümleri
  windFilter: null,
  windGain: null,
  rainBodyGain: null,
  rainSurfaceGain: null,
  slideGain: null,

  // Alev Ejderhası sürekli düğümleri
  chargeOsc1: null,
  chargeOsc2: null,
  chargeLfo: null,
  chargeLfoGain: null,
  chargeHumFilter: null,
  chargeHumGain: null,
  chargeBellowFilter: null,
  chargeBellowGain: null,
  flameFilter: null,
  flameGain: null,
  // 3D mekansal ses dinleyici (kamera konumu, yönü ve Doppler hızı — 0-GC)
  listenerState: {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    fx: 0,
    fy: 0,
    fz: -1,
    initialized: false
  },
  fireSfxBuffers: {
    explosion: null,
    breath: null,
    crackle: null,
    swoosh: null,
    charge: null,
    arrowCharge: null
  },
  fireSfxLoading: false,
  fireChargeMode: null,
  fireChargeNode: null,
  fireChargeGain: null,
  fireChargeFilter: null,
  fireChargePanner: null,
  fireBreathActive: false,
  fireBreathNode: null,
  fireBreathEnvGain: null,
  fireBreathSfxFilter: null,
  fireBreathSfxPanner: null,
  fireCrackleActive: false,
  fireCrackleNode: null,
  fireCrackleSfxGain: null,
  fireCrackleSfxPanner: null,
  activeFireArrowNode: null,
  activeFireArrowGain: null,

  // Yıldırım Ejderhası sürekli düğümleri
  teslaOsc1: null,
  teslaOsc2: null,
  teslaLfo: null,
  teslaLfoGain: null,
  teslaFilter: null,
  teslaGain: null,
  lightningBeamOsc: null,
  lightningBeamFilter: null,
  lightningBeamGain: null,
  lightningSfxBuffers: {
    spearImpact: null,
    giantSpearImpact: null,
    beamChargeRoar: null,
    beamMain: null,
    beamTail: null
  },
  lightningSfxLoading: false,
  lightningChargeRoarActive: false,
  lightningChargeRoarNode: null,
  lightningChargeRoarGain: null,
  lightningBeamSfxActive: false,
  lightningBeamMainNode: null,
  lightningBeamMainGain: null,
  lightningBeamTailNode: null,
  lightningBeamTailGain: null,
  activeSpearImpactNode: null,
  activeSpearImpactGain: null,

  // Buz Ejderhası sürekli düğümleri
  frostHumFilter: null,
  frostHumGain: null,
  frostVacuumFilter: null,
  frostVacuumGain: null,
  frostSfxBuffers: {
    bladeSlash: null,
    glacierLaunch: null
  },
  frostSfxLoading: false,
  activeFrostBladeNode: null,
  activeFrostBladeGain: null,
  activeFrostGlacierNode: null,
  activeFrostGlacierGain: null,
  activeFrostGlacierLiveGain: null,

  // Zehir Ejderhası sürekli düğümleri
  venomGasFilter: null,
  venomGasGain: null,
  venomFlameFilter: null,
  venomFlameLfo: null,
  venomFlameGain: null,
  venomSmokeOsc: null,
  venomSmokeLfo: null,
  venomSmokeLfoGain: null,
  venomSmokeFilter: null,
  venomSmokeGain: null,

  // Su Ejderhası sürekli düğümleri
  waterChargeOsc: null,
  waterChargeFilter: null,
  waterChargeGain: null,
  waterBubbleFilter: null,
  waterBubbleLfo: null,
  waterBubbleGain: null,
  waterShieldFilter: null,
  waterShieldLfo: null,
  waterShieldGain: null,
  waterVortexFilter: null,
  waterVortexSubOsc: null,
  waterVortexGain: null
};

function createWhiteNoiseBuffer(ctx, seconds = 2.0) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function createLoopingNoise(ctx, buf) {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.start();
  return src;
}

export function initAudio() {
  if (audio.started) {
    if (audio.ctx && audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
    return;
  }

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    audio.ctx = ctx;
    audio.started = true;

    const noiseBuf = createWhiteNoiseBuffer(ctx, 2.5);
    audio.noiseBuffer = noiseBuf;

    // --- 1. ORTAM SESLERİ (Arka plan odaklı, kulak tırmalamayan düşük/sıcak filtreler) ---
    const windSrc = createLoopingNoise(ctx, noiseBuf);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 180;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    windSrc.connect(windFilter).connect(windGain).connect(ctx.destination);
    audio.windFilter = windFilter;
    audio.windGain = windGain;

    const rainBodySrc = createLoopingNoise(ctx, noiseBuf);
    const rainBodyFilter = ctx.createBiquadFilter();
    rainBodyFilter.type = 'lowpass';
    rainBodyFilter.frequency.value = 520;
    const rainBodyGain = ctx.createGain();
    rainBodyGain.gain.value = 0.0;
    rainBodySrc.connect(rainBodyFilter).connect(rainBodyGain).connect(ctx.destination);
    audio.rainBodyGain = rainBodyGain;

    const rainSurfSrc = createLoopingNoise(ctx, noiseBuf);
    const rainSurfFilter = ctx.createBiquadFilter();
    rainSurfFilter.type = 'bandpass';
    rainSurfFilter.frequency.value = 1450;
    rainSurfFilter.Q.value = 0.85;
    const rainSurfaceGain = ctx.createGain();
    rainSurfaceGain.gain.value = 0.0;
    rainSurfSrc.connect(rainSurfFilter).connect(rainSurfaceGain).connect(ctx.destination);
    audio.rainSurfaceGain = rainSurfaceGain;

    const slideSrc = createLoopingNoise(ctx, noiseBuf);
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'bandpass';
    slideFilter.frequency.value = 340;
    slideFilter.Q.value = 1.1;
    const slideGain = ctx.createGain();
    slideGain.gain.value = 0.0;
    slideSrc.connect(slideFilter).connect(slideGain).connect(ctx.destination);
    audio.slideGain = slideGain;

    // --- 2. ALEV EJDERHASI SÜREKLİ DÜĞÜMLERİ ---
    const chargeOsc1 = ctx.createOscillator();
    const chargeOsc2 = ctx.createOscillator();
    const chargeLfo = ctx.createOscillator();
    const chargeLfoGain = ctx.createGain();
    const chargeHumFilter = ctx.createBiquadFilter();
    const chargeHumGain = ctx.createGain();

    chargeOsc1.type = 'sawtooth';
    chargeOsc2.type = 'triangle';
    chargeOsc1.frequency.value = 72;
    chargeOsc2.frequency.value = 144;
    chargeLfo.frequency.value = 10;
    chargeLfoGain.gain.value = 4;
    chargeHumFilter.type = 'lowpass';
    chargeHumFilter.frequency.value = 320;
    chargeHumGain.gain.value = 0.0;

    chargeLfo.connect(chargeLfoGain);
    chargeLfoGain.connect(chargeOsc1.frequency);
    chargeOsc1.connect(chargeHumFilter);
    chargeOsc2.connect(chargeHumFilter);
    chargeHumFilter.connect(chargeHumGain).connect(ctx.destination);
    chargeOsc1.start();
    chargeOsc2.start();
    chargeLfo.start();

    audio.chargeOsc1 = chargeOsc1;
    audio.chargeOsc2 = chargeOsc2;
    audio.chargeLfo = chargeLfo;
    audio.chargeLfoGain = chargeLfoGain;
    audio.chargeHumFilter = chargeHumFilter;
    audio.chargeHumGain = chargeHumGain;

    const bellowSrc = createLoopingNoise(ctx, noiseBuf);
    const chargeBellowFilter = ctx.createBiquadFilter();
    chargeBellowFilter.type = 'bandpass';
    chargeBellowFilter.frequency.value = 210;
    chargeBellowFilter.Q.value = 1.4;
    const chargeBellowGain = ctx.createGain();
    chargeBellowGain.gain.value = 0.0;
    bellowSrc.connect(chargeBellowFilter).connect(chargeBellowGain).connect(ctx.destination);
    audio.chargeBellowFilter = chargeBellowFilter;
    audio.chargeBellowGain = chargeBellowGain;

    const flameSrc = createLoopingNoise(ctx, noiseBuf);
    const flameFilter = ctx.createBiquadFilter();
    flameFilter.type = 'bandpass';
    flameFilter.frequency.value = 420;
    flameFilter.Q.value = 0.85;
    const flameGain = ctx.createGain();
    flameGain.gain.value = 0.0;
    flameSrc.connect(flameFilter).connect(flameGain).connect(ctx.destination);
    audio.flameFilter = flameFilter;
    audio.flameGain = flameGain;

    // --- 3. YILDIRIM EJDERHASI SÜREKLİ DÜĞÜMLERİ ---
    const teslaOsc1 = ctx.createOscillator();
    const teslaOsc2 = ctx.createOscillator();
    const teslaLfo = ctx.createOscillator();
    const teslaLfoGain = ctx.createGain();
    const teslaFilter = ctx.createBiquadFilter();
    const teslaGain = ctx.createGain();

    teslaOsc1.type = 'sawtooth';
    teslaOsc2.type = 'square';
    teslaOsc1.frequency.value = 120;
    teslaOsc2.frequency.value = 180;
    teslaLfo.frequency.value = 48;
    teslaLfoGain.gain.value = 12;
    teslaFilter.type = 'bandpass';
    teslaFilter.frequency.value = 720;
    teslaFilter.Q.value = 1.5;
    teslaGain.gain.value = 0.0;

    teslaLfo.connect(teslaLfoGain);
    teslaLfoGain.connect(teslaOsc1.frequency);
    teslaOsc1.connect(teslaFilter);
    teslaOsc2.connect(teslaFilter);
    teslaFilter.connect(teslaGain).connect(ctx.destination);
    teslaOsc1.start();
    teslaOsc2.start();
    teslaLfo.start();

    audio.teslaOsc1 = teslaOsc1;
    audio.teslaOsc2 = teslaOsc2;
    audio.teslaLfo = teslaLfo;
    audio.teslaLfoGain = teslaLfoGain;
    audio.teslaFilter = teslaFilter;
    audio.teslaGain = teslaGain;

    const lbOsc = ctx.createOscillator();
    const lbNoise = createLoopingNoise(ctx, noiseBuf);
    const lbFilter = ctx.createBiquadFilter();
    const lbGain = ctx.createGain();
    lbOsc.type = 'sawtooth';
    lbOsc.frequency.value = 98;
    lbFilter.type = 'bandpass';
    lbFilter.frequency.value = 1100;
    lbFilter.Q.value = 1.2;
    lbGain.gain.value = 0.0;
    lbOsc.connect(lbFilter);
    lbNoise.connect(lbFilter);
    lbFilter.connect(lbGain).connect(ctx.destination);
    lbOsc.start();

    audio.lightningBeamOsc = lbOsc;
    audio.lightningBeamFilter = lbFilter;
    audio.lightningBeamGain = lbGain;

    // --- 4. BUZ EJDERHASI SÜREKLİ DÜĞÜMLERİ ---
    // %50-%100 mızrak doluluğunda devreye giren yüksek frekanslı kristal uğultusu
    const frostHumSrc = createLoopingNoise(ctx, noiseBuf);
    const frostHumFilter = ctx.createBiquadFilter();
    frostHumFilter.type = 'bandpass';
    frostHumFilter.frequency.value = 2850;
    frostHumFilter.Q.value = 4.2;
    const frostHumGain = ctx.createGain();
    frostHumGain.gain.value = 0.0;
    frostHumSrc.connect(frostHumFilter).connect(frostHumGain).connect(ctx.destination);
    audio.frostHumFilter = frostHumFilter;
    audio.frostHumGain = frostHumGain;

    // Kar Fırtınası şarj fazında içe çekilen rüzgar vakum sesi
    const frostVacSrc = createLoopingNoise(ctx, noiseBuf);
    const frostVacFilter = ctx.createBiquadFilter();
    frostVacFilter.type = 'bandpass';
    frostVacFilter.frequency.value = 620;
    frostVacFilter.Q.value = 2.0;
    const frostVacGain = ctx.createGain();
    frostVacGain.gain.value = 0.0;
    frostVacSrc.connect(frostVacFilter).connect(frostVacGain).connect(ctx.destination);
    audio.frostVacuumFilter = frostVacFilter;
    audio.frostVacuumGain = frostVacGain;

    // --- 5. ZEHİR EJDERHASI SÜREKLİ DÜĞÜMLERİ ---
    // Zehirli gaz tıslaması / fıslaması
    const venomGasSrc = createLoopingNoise(ctx, noiseBuf);
    const venomGasFilter = ctx.createBiquadFilter();
    venomGasFilter.type = 'bandpass';
    venomGasFilter.frequency.value = 980;
    venomGasFilter.Q.value = 1.6;
    const venomGasGain = ctx.createGain();
    venomGasGain.gain.value = 0.0;
    venomGasSrc.connect(venomGasFilter).connect(venomGasGain).connect(ctx.destination);
    audio.venomGasFilter = venomGasFilter;
    audio.venomGasGain = venomGasGain;

    // Yeşil alev fokurdayan / cızzlayan AM modüle akış
    const venomFlameSrc = createLoopingNoise(ctx, noiseBuf);
    const venomFlameFilter = ctx.createBiquadFilter();
    venomFlameFilter.type = 'lowpass';
    venomFlameFilter.frequency.value = 680;
    const venomFlameModGain = ctx.createGain();
    venomFlameModGain.gain.value = 0.7;
    const venomFlameLfo = ctx.createOscillator();
    venomFlameLfo.type = 'sine';
    venomFlameLfo.frequency.value = 19;
    const venomFlameLfoDepth = ctx.createGain();
    venomFlameLfoDepth.gain.value = 0.35;
    venomFlameLfo.connect(venomFlameLfoDepth).connect(venomFlameModGain.gain);
    const venomFlameGain = ctx.createGain();
    venomFlameGain.gain.value = 0.0;
    venomFlameSrc.connect(venomFlameFilter).connect(venomFlameModGain).connect(venomFlameGain).connect(ctx.destination);
    venomFlameLfo.start();
    audio.venomFlameFilter = venomFlameFilter;
    audio.venomFlameLfo = venomFlameLfo;
    audio.venomFlameGain = venomFlameGain;

    // Duman formu boğuk uğultu + ARMED fazı hızlanan nabız
    const venomSmokeOsc = ctx.createOscillator();
    const venomSmokeNoise = createLoopingNoise(ctx, noiseBuf);
    const venomSmokeFilter = ctx.createBiquadFilter();
    const venomSmokePulseGain = ctx.createGain();
    const venomSmokeLfo = ctx.createOscillator();
    const venomSmokeLfoGain = ctx.createGain();
    const venomSmokeGain = ctx.createGain();

    venomSmokeOsc.type = 'triangle';
    venomSmokeOsc.frequency.value = 56;
    venomSmokeFilter.type = 'lowpass';
    venomSmokeFilter.frequency.value = 220;
    venomSmokePulseGain.gain.value = 1.0;
    venomSmokeLfo.type = 'sine';
    venomSmokeLfo.frequency.value = 4.0;
    venomSmokeLfoGain.gain.value = 0.0;
    venomSmokeGain.gain.value = 0.0;

    venomSmokeLfo.connect(venomSmokeLfoGain).connect(venomSmokePulseGain.gain);
    venomSmokeOsc.connect(venomSmokeFilter);
    venomSmokeNoise.connect(venomSmokeFilter);
    venomSmokeFilter.connect(venomSmokePulseGain).connect(venomSmokeGain).connect(ctx.destination);
    venomSmokeOsc.start();
    venomSmokeLfo.start();

    audio.venomSmokeOsc = venomSmokeOsc;
    audio.venomSmokeLfo = venomSmokeLfo;
    audio.venomSmokeLfoGain = venomSmokeLfoGain;
    audio.venomSmokeFilter = venomSmokeFilter;
    audio.venomSmokeGain = venomSmokeGain;

    // --- 6. SU EJDERHASI SÜREKLİ DÜĞÜMLERİ (Basınçlı Su, Kabarcık, Akan Dere Kalkanı & Dev Girdap) ---
    // 6A) Tazyikli Su sıkışma basıncı (yükselen hidrolik ıslık + akışkan rezonans)
    const waterChargeOsc = ctx.createOscillator();
    const waterChargeNoise = createLoopingNoise(ctx, noiseBuf);
    const waterChargeFilter = ctx.createBiquadFilter();
    const waterChargeGain = ctx.createGain();
    waterChargeOsc.type = 'sine';
    waterChargeOsc.frequency.value = 240;
    waterChargeFilter.type = 'bandpass';
    waterChargeFilter.frequency.value = 720;
    waterChargeFilter.Q.value = 3.2;
    waterChargeGain.gain.value = 0.0;
    waterChargeOsc.connect(waterChargeFilter);
    waterChargeNoise.connect(waterChargeFilter);
    waterChargeFilter.connect(waterChargeGain).connect(ctx.destination);
    waterChargeOsc.start();
    audio.waterChargeOsc = waterChargeOsc;
    audio.waterChargeFilter = waterChargeFilter;
    audio.waterChargeGain = waterChargeGain;

    // 6B) Su Kabarcığı fışkırma fokurtusu (LFO modüle bandpass su kabarcığı)
    const waterBubbleNoise = createLoopingNoise(ctx, noiseBuf);
    const waterBubbleFilter = ctx.createBiquadFilter();
    const waterBubbleLfo = ctx.createOscillator();
    const waterBubbleLfoDepth = ctx.createGain();
    const waterBubbleGain = ctx.createGain();
    waterBubbleFilter.type = 'bandpass';
    waterBubbleFilter.frequency.value = 620;
    waterBubbleFilter.Q.value = 4.6;
    waterBubbleLfo.type = 'sine';
    waterBubbleLfo.frequency.value = 11;
    waterBubbleLfoDepth.gain.value = 260;
    waterBubbleGain.gain.value = 0.0;
    waterBubbleLfo.connect(waterBubbleLfoDepth).connect(waterBubbleFilter.frequency);
    waterBubbleNoise.connect(waterBubbleFilter).connect(waterBubbleGain).connect(ctx.destination);
    waterBubbleLfo.start();
    audio.waterBubbleFilter = waterBubbleFilter;
    audio.waterBubbleLfo = waterBubbleLfo;
    audio.waterBubbleGain = waterBubbleGain;

    // 6C) Akıntı Küresi akan dere uğultusu (sıcak, kesintisiz akan su akıntısı)
    const waterShieldNoise = createLoopingNoise(ctx, noiseBuf);
    const waterShieldFilter = ctx.createBiquadFilter();
    const waterShieldLfo = ctx.createOscillator();
    const waterShieldLfoDepth = ctx.createGain();
    const waterShieldGain = ctx.createGain();
    waterShieldFilter.type = 'bandpass';
    waterShieldFilter.frequency.value = 540;
    waterShieldFilter.Q.value = 1.25;
    waterShieldLfo.type = 'sine';
    waterShieldLfo.frequency.value = 1.8;
    waterShieldLfoDepth.gain.value = 140;
    waterShieldGain.gain.value = 0.0;
    waterShieldLfo.connect(waterShieldLfoDepth).connect(waterShieldFilter.frequency);
    waterShieldNoise.connect(waterShieldFilter).connect(waterShieldGain).connect(ctx.destination);
    waterShieldLfo.start();
    audio.waterShieldFilter = waterShieldFilter;
    audio.waterShieldLfo = waterShieldLfo;
    audio.waterShieldGain = waterShieldGain;

    // 6D) Çift Yatay Su Hortumu derin okyanus dalga/girdap uğultusu
    const waterVortexNoise = createLoopingNoise(ctx, noiseBuf);
    const waterVortexSubOsc = ctx.createOscillator();
    const waterVortexFilter = ctx.createBiquadFilter();
    const waterVortexGain = ctx.createGain();
    waterVortexSubOsc.type = 'triangle';
    waterVortexSubOsc.frequency.value = 64;
    waterVortexFilter.type = 'lowpass';
    waterVortexFilter.frequency.value = 480;
    waterVortexGain.gain.value = 0.0;
    waterVortexSubOsc.connect(waterVortexFilter);
    waterVortexNoise.connect(waterVortexFilter);
    waterVortexFilter.connect(waterVortexGain).connect(ctx.destination);
    waterVortexSubOsc.start();
    audio.waterVortexFilter = waterVortexFilter;
    audio.waterVortexSubOsc = waterVortexSubOsc;
    audio.waterVortexGain = waterVortexGain;

    // Alev, Yıldırım ve Buz Ejderhası harici SFX dosyalarını arka planda asenkron yükle (oyunu bloklamaz)
    preloadFireSfx(ctx);
    preloadLightningSfx(ctx);
    preloadFrostSfx(ctx);
  } catch (e) {
    // Tarayıcı ses kısıtlamalarında oyunu durdurma
  }
}

// Ses kesim (trim) ayarları — her sesin yalnızca dolu/temiz aralığı çalınır (sondaki boşluklar kesilir)
export const FIRE_SFX_TRIM = {
  explosion: { start: 0.0, end: 2.65 },
  breath: { start: 0.22, loopStart: 0.65, end: 4.85 },
  crackle: { start: 0.25, end: 23.4 },
  swoosh: { start: 0.1, end: 1.05 },
  charge: { start: 3.25, end: 12.45 },
  arrowCharge: { start: 0.5, loopStart: 3.1, end: 3.6 }
};

export const LIGHTNING_SFX_TRIM = {
  spearImpact: { start: 0.4, end: 2.2 },
  giantSpearImpact: { start: 0.0, end: 2.3 },
  beamChargeRoar: { start: 0.9, end: 3.5, triggerBeforeFull: 2.5 },
  beamMain: { start: 0.0, end: 2.25 },
  beamTail: { start: 0.0, end: 0.92, enterAt: 2.1 }
};

export const FROST_SFX_TRIM = {
  bladeSlash: { start: 0.0, end: 1.65 },
  glacierLaunch: { start: 0.0, end: 6.4 }
};

const SPEED_OF_SOUND = 343.0;

function setPannerPos(panner, pos, t) {
  if (!panner || !pos) return;
  const x = Number.isFinite(pos.x) ? pos.x : 0;
  const y = Number.isFinite(pos.y) ? pos.y : 0;
  const z = Number.isFinite(pos.z) ? pos.z : 0;
  if (panner.positionX) {
    panner.positionX.setValueAtTime(x, t);
    panner.positionY.setValueAtTime(y, t);
    panner.positionZ.setValueAtTime(z, t);
  } else if (panner.setPosition) {
    panner.setPosition(x, y, z);
  }
}

// Her kare kamera güncellendikten sonra çağrılır (tüm ejderha yetenekleri için ortak 3D dinleyici)
export function updateAudioListener(camera, dt = 0.016) {
  if (!camera) return;
  const ls = audio.listenerState;
  const px = camera.position.x;
  const py = camera.position.y;
  const pz = camera.position.z;
  if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) return;

  if (ls.initialized && dt > 0.0005) {
    const invDt = 1.0 / dt;
    const rawVx = (px - ls.x) * invDt;
    const rawVy = (py - ls.y) * invDt;
    const rawVz = (pz - ls.z) * invDt;
    const spd = Math.hypot(rawVx, rawVy, rawVz);
    // Kamera ışınlanmalarında Doppler patlamasını önle
    if (spd < 180) {
      ls.vx += (rawVx - ls.vx) * 0.25;
      ls.vy += (rawVy - ls.vy) * 0.25;
      ls.vz += (rawVz - ls.vz) * 0.25;
    } else {
      ls.vx = 0;
      ls.vy = 0;
      ls.vz = 0;
    }
  } else {
    ls.vx = 0;
    ls.vy = 0;
    ls.vz = 0;
    ls.initialized = true;
  }

  ls.x = px;
  ls.y = py;
  ls.z = pz;

  const e = camera.matrixWorld.elements;
  const fx = -e[8], fy = -e[9], fz = -e[10];
  const ux = e[4], uy = e[5], uz = e[6];
  ls.fx = fx;
  ls.fy = fy;
  ls.fz = fz;

  if (!audio.started || !audio.ctx || !audio.ctx.listener) return;
  const ctx = audio.ctx;
  const listener = ctx.listener;
  const t = ctx.currentTime;

  if (listener.positionX) {
    listener.positionX.setValueAtTime(px, t);
    listener.positionY.setValueAtTime(py, t);
    listener.positionZ.setValueAtTime(pz, t);
  } else if (listener.setPosition) {
    listener.setPosition(px, py, pz);
  }

  if (listener.forwardX) {
    listener.forwardX.setValueAtTime(fx, t);
    listener.forwardY.setValueAtTime(fy, t);
    listener.forwardZ.setValueAtTime(fz, t);
    listener.upX.setValueAtTime(ux, t);
    listener.upY.setValueAtTime(uy, t);
    listener.upZ.setValueAtTime(uz, t);
  } else if (listener.setOrientation) {
    listener.setOrientation(fx, fy, fz, ux, uy, uz);
  }
}

// Tüm yetenekler için ortak 3D akustik hesaplayıcı: mesafe, ses hızı gecikmesi, hava emilimi, Doppler oranı
export function computeSpatialAcoustics(worldPos, worldVel = null, opts = {}) {
  const ls = audio.listenerState;
  const maxDist = opts.maxDistance || 460.0;
  const nearDelayFree = opts.nearDelayFree !== undefined ? opts.nearDelayFree : 14.0;
  const maxDelay = opts.maxDelay !== undefined ? opts.maxDelay : 0.85;

  if (!worldPos || !ls.initialized) {
    return { dist: 0, delay: 0, airLowpassHz: 18000, dopplerRate: 1.0, audible: true };
  }

  const dx = worldPos.x - ls.x;
  const dy = worldPos.y - ls.y;
  const dz = worldPos.z - ls.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > maxDist) {
    return { dist, delay: 0, airLowpassHz: 600, dopplerRate: 1.0, audible: false };
  }

  // Ses hızı (343 m/s) yayılım gecikmesi: yakında anlık, uzaktaki patlamalar gerçekçi gecikmeyle ulaşır
  const delay = dist <= nearDelayFree ? 0.0 : Math.min(maxDelay, (dist - nearDelayFree) / SPEED_OF_SOUND);

  // Mesafe arttıkça hava yüksek frekansları emer (uzaktan tok ve derin duyulur)
  const distNorm = Math.min(1.0, Math.max(0.0, (dist - 18.0) / 260.0));
  const airLowpassHz = 18000 * Math.pow(750 / 18000, distNorm);

  // Doppler etkisi: dinleyici ve kaynak arasındaki radyal yaklaşma/uzaklaşma hızı
  let dopplerRate = 1.0;
  if (dist > 1.0) {
    const invD = 1.0 / dist;
    const nx = dx * invD;
    const ny = dy * invD;
    const nz = dz * invD;
    const evx = worldVel && Number.isFinite(worldVel.x) ? worldVel.x : 0;
    const evy = worldVel && Number.isFinite(worldVel.y) ? worldVel.y : 0;
    const evz = worldVel && Number.isFinite(worldVel.z) ? worldVel.z : 0;
    // Pozitif = kaynak ile dinleyici birbirine yaklaşıyor (perde yükselir), negatif = uzaklaşıyor (kalınlaşır)
    const approachSpeed = (ls.vx - evx) * nx + (ls.vy - evy) * ny + (ls.vz - evz) * nz;
    const clampedApproach = Math.max(-95, Math.min(95, approachSpeed));
    dopplerRate = SPEED_OF_SOUND / (SPEED_OF_SOUND - clampedApproach);
  }
  // Uzaktaki patlamalar hafifçe daha derin/bas tonda tınlar
  dopplerRate *= 1.0 - Math.min(0.12, dist / 900.0);
  dopplerRate = Math.max(0.76, Math.min(1.26, dopplerRate));

  return { dist, delay, airLowpassHz, dopplerRate, audible: true };
}

// Tüm ejderha saldırıları için ortak 3D Panner + Hava Emilimi zinciri
export function createSpatialOutput(worldPos, worldVel = null, opts = {}) {
  if (!audio.started || !audio.ctx) return null;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  if (!worldPos || !audio.listenerState.initialized) {
    return {
      input: ctx.destination,
      panner: null,
      filter: null,
      startTime: t,
      acoustics: { dist: 0, delay: 0, airLowpassHz: 18000, dopplerRate: 1.0, audible: true }
    };
  }

  const acoustics = computeSpatialAcoustics(worldPos, worldVel, opts);
  if (!acoustics.audible) {
    return { input: null, panner: null, filter: null, startTime: t, acoustics };
  }

  const panner = ctx.createPanner();
  panner.panningModel = 'HRTF';
  panner.distanceModel = 'inverse';
  panner.refDistance = opts.refDistance || 26.0;
  panner.maxDistance = opts.maxDistance || 460.0;
  panner.rolloffFactor = opts.rolloffFactor !== undefined ? opts.rolloffFactor : 1.15;
  setPannerPos(panner, worldPos, t);

  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'lowpass';
  airFilter.frequency.setValueAtTime(acoustics.airLowpassHz, t);
  airFilter.Q.value = 0.65;

  airFilter.connect(panner).connect(ctx.destination);
  return {
    input: airFilter,
    panner,
    filter: airFilter,
    startTime: t + acoustics.delay,
    acoustics
  };
}

function preloadFireSfx(ctx) {
  if (audio.fireSfxLoading || typeof fetch !== 'function') return;
  audio.fireSfxLoading = true;

  const files = {
    explosion: './sfx/fire/fire_explosion.mp3',
    breath: './sfx/fire/fire_breath.mp3',
    crackle: './sfx/fire/fire_crackle.mp3',
    swoosh: './sfx/fire/fire_swoosh.mp3',
    charge: './sfx/fire/fire_charge.mp3',
    arrowCharge: './sfx/fire/fire_arrow_charge.mp3'
  };

  Object.entries(files).forEach(([key, url]) => {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab && audio.ctx === ctx ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (!buf || audio.ctx !== ctx) return;
        audio.fireSfxBuffers[key] = buf;
      })
      .catch(() => {
        // Dosya yüklenemezse prosedürel Web Audio yedeği kesintisiz devam eder
      });
  });
}

function preloadLightningSfx(ctx) {
  if (audio.lightningSfxLoading || typeof fetch !== 'function') return;
  audio.lightningSfxLoading = true;

  const files = {
    spearImpact: './sfx/lightning/spear_impact.mp3',
    giantSpearImpact: './sfx/lightning/giant_spear_impact.mp3',
    beamChargeRoar: './sfx/lightning/beam_charge_roar.mp3',
    beamMain: './sfx/lightning/beam_main.mp3',
    beamTail: './sfx/lightning/beam_tail.mp3'
  };

  Object.entries(files).forEach(([key, url]) => {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab && audio.ctx === ctx ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (!buf || audio.ctx !== ctx) return;
        audio.lightningSfxBuffers[key] = buf;
      })
      .catch(() => {
        // Dosya yüklenemezse prosedürel Web Audio yedeği kesintisiz devam eder
      });
  });
}

function preloadFrostSfx(ctx) {
  if (audio.frostSfxLoading || typeof fetch !== 'function') return;
  audio.frostSfxLoading = true;

  const files = {
    bladeSlash: './sfx/frost/blade_slash.mp3',
    glacierLaunch: './sfx/frost/glacier_launch.mp3'
  };

  Object.entries(files).forEach(([key, url]) => {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab && audio.ctx === ctx ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (!buf || audio.ctx !== ctx) return;
        audio.frostSfxBuffers[key] = buf;
      })
      .catch(() => {
        // Dosya yüklenemezse prosedürel Web Audio yedeği kesintisiz devam eder
      });
  });
}

function playSfxSample(
  buf,
  {
    gain = 0.32,
    rate = 1.0,
    offset = 0,
    duration = null,
    lowpassHz = null,
    destination = null,
    startTime = null,
    fadeIn = 0.0,
    fadeInFrom = 0.0001,
    fadeOut = 0.04
  } = {}
) {
  if (!buf || !audio.started || audio.muted || !audio.ctx) return null;
  const ctx = audio.ctx;
  const t = startTime !== null ? startTime : ctx.currentTime;
  const dest = destination || ctx.destination;

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const clampedRate = Math.max(0.5, Math.min(2.0, rate));
  src.playbackRate.setValueAtTime(clampedRate, t);

  const g = ctx.createGain();

  if (lowpassHz) {
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(lowpassHz, t);
    src.connect(flt).connect(g).connect(dest);
  } else {
    src.connect(g).connect(dest);
  }

  const safeOffset = Math.min(Math.max(0, offset), Math.max(0, buf.duration - 0.05));
  const avail = Math.max(0.05, buf.duration - safeOffset);
  const playDur = duration && duration > 0.05 ? Math.min(duration, avail) : avail;
  const realPlaySec = playDur / clampedRate;

  const startGain = fadeIn > 0 ? Math.max(0.0001, gain * fadeInFrom) : gain;
  g.gain.setValueAtTime(startGain, t);
  let rampEndT = t;
  if (fadeIn > 0) {
    const rampDur = Math.min(fadeIn, Math.max(0.01, realPlaySec - fadeOut - 0.01));
    rampEndT = t + rampDur;
    g.gain.linearRampToValueAtTime(gain, rampEndT);
  }

  if (fadeOut > 0 && playDur > fadeOut + 0.05) {
    const holdEnd = Math.max(rampEndT, t + realPlaySec - fadeOut);
    g.gain.setValueAtTime(gain, holdEnd);
    g.gain.linearRampToValueAtTime(0.0001, t + realPlaySec);
  }

  src.start(t, safeOffset, playDur);
  return { src, gainNode: g };
}

export function silenceAllAudio() {
  if (!audio.started || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  const gains = [
    audio.windGain,
    audio.rainBodyGain,
    audio.rainSurfaceGain,
    audio.slideGain,
    audio.chargeHumGain,
    audio.chargeBellowGain,
    audio.flameGain,
    audio.teslaGain,
    audio.lightningBeamGain,
    audio.frostHumGain,
    audio.frostVacuumGain,
    audio.venomGasGain,
    audio.venomFlameGain,
    audio.venomSmokeGain,
    audio.waterChargeGain,
    audio.waterBubbleGain,
    audio.waterShieldGain,
    audio.waterVortexGain
  ];
  for (let i = 0; i < gains.length; i++) {
    if (gains[i]) {
      gains[i].gain.setTargetAtTime(0.0, t, 0.04);
    }
  }
  stopFireChargeSfx();
  stopFireBreathSfx();
  stopFireCrackleSfx();
  stopFireArrowLaunch();
  stopLightningBeamChargeSfx(0.04);
  stopLightningBeamSfx(0.04);
  stopLightningSpearImpact(0.04);
  stopFrostBladeSlash(0.04);
  stopFrostGlacierLaunch(0.06);
}

// --- ORTAK TEK SEFERLİK SES EFEKTLERİ ---

export function playWingFlap(strength = 1.0) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(190 * strength, t);
  filter.frequency.exponentialRampToValueAtTime(68, t + 0.34);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.065 * strength, t + 0.07);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.38);
}

export function playSteamSound(scale = 1.0) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1900, t);
  filter.frequency.exponentialRampToValueAtTime(920, t + 0.45);
  filter.Q.value = 1.2;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.06 * Math.min(1.5, scale), t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.5);
}

// --- ALEV EJDERHASI EFEKTLERİ ---

function stopFireBreathSfx() {
  audio.fireBreathActive = false;
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  const node = audio.fireBreathNode;
  const env = audio.fireBreathEnvGain;
  audio.fireBreathNode = null;
  audio.fireBreathEnvGain = null;
  audio.fireBreathSfxFilter = null;
  audio.fireBreathSfxPanner = null;
  if (env) {
    try {
      env.gain.cancelScheduledValues(t);
      env.gain.setTargetAtTime(0.0001, t, 0.035);
    } catch (_) {}
  }
  if (node) {
    try {
      node.stop(t + 0.14);
    } catch (_) {}
  }
}

function stopFireCrackleSfx() {
  audio.fireCrackleActive = false;
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  const node = audio.fireCrackleNode;
  const g = audio.fireCrackleSfxGain;
  audio.fireCrackleNode = null;
  audio.fireCrackleSfxGain = null;
  audio.fireCrackleSfxPanner = null;
  if (g) {
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.05);
    } catch (_) {}
  }
  if (node) {
    try {
      node.stop(t + 0.18);
    } catch (_) {}
  }
}

export function stopFireArrowLaunch() {
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  const node = audio.activeFireArrowNode;
  const g = audio.activeFireArrowGain;
  audio.activeFireArrowNode = null;
  audio.activeFireArrowGain = null;
  if (g) {
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.025);
    } catch (_) {}
  }
  if (node) {
    try {
      node.stop(t + 0.09);
    } catch (_) {}
  }
}

export function stopFireChargeSfx() {
  audio.fireChargeMode = null;
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  const node = audio.fireChargeNode;
  const g = audio.fireChargeGain;
  audio.fireChargeNode = null;
  audio.fireChargeGain = null;
  audio.fireChargeFilter = null;
  audio.fireChargePanner = null;
  if (g) {
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.035);
    } catch (_) {}
  }
  if (node) {
    try {
      node.stop(t + 0.14);
    } catch (_) {}
  }
}

export function setFireChargeAudio(mode, active, chargeRatio = 0, isMaxed = false, elapsed = 0, worldPos = null) {
  if (!audio.started || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  if (!active || audio.muted) {
    if (audio.fireChargeMode || audio.fireChargeNode) stopFireChargeSfx();
    if (audio.chargeHumGain) audio.chargeHumGain.gain.setTargetAtTime(0, t, 0.06);
    if (audio.chargeBellowGain) audio.chargeBellowGain.gain.setTargetAtTime(0, t, 0.06);
    return;
  }

  const targetMode = mode === 'arrow' ? 'arrow' : 'ball';
  const buf = targetMode === 'arrow' ? audio.fireSfxBuffers.arrowCharge : audio.fireSfxBuffers.charge;
  const trim = targetMode === 'arrow' ? FIRE_SFX_TRIM.arrowCharge : FIRE_SFX_TRIM.charge;
  const ratio = Math.max(0, Math.min(1, chargeRatio));

  if (buf) {
    // Gerçek alev dolum SFX'i yüklüyse eski düz osilatör uğultusunu tamamen kapat
    if (audio.chargeHumGain) audio.chargeHumGain.gain.setTargetAtTime(0, t, 0.04);
    if (audio.chargeBellowGain) audio.chargeBellowGain.gain.setTargetAtTime(0, t, 0.04);

    if (audio.fireChargeMode !== targetMode || !audio.fireChargeNode) {
      stopFireChargeSfx();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const safeStart = Math.min(trim.start, Math.max(0, buf.duration - 0.3));
      const safeEnd = Math.max(safeStart + 0.5, Math.min(trim.end, buf.duration - 0.05));
      // Slot 4 (arrow): baştan 1 kez çal, sonra yalnızca son 0.5 sn'sini döngüde tut
      const safeLoopStart =
        targetMode === 'arrow' && typeof trim.loopStart === 'number'
          ? Math.max(safeStart, Math.min(safeEnd - 0.1, trim.loopStart))
          : safeStart;
      src.loopStart = safeLoopStart;
      src.loopEnd = safeEnd;

      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(targetMode === 'arrow' ? 1400 : 1050, t);
      flt.Q.value = targetMode === 'arrow' ? 0.9 : 0.7;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);

      let panner = null;
      if (worldPos && audio.listenerState.initialized) {
        panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 24.0;
        panner.maxDistance = 260.0;
        panner.rolloffFactor = 1.0;
        setPannerPos(panner, worldPos, t);
        src.connect(flt).connect(g).connect(panner).connect(ctx.destination);
      } else {
        src.connect(flt).connect(g).connect(ctx.destination);
      }

      src.start(t, safeStart);
      audio.fireChargeMode = targetMode;
      audio.fireChargeNode = src;
      audio.fireChargeFilter = flt;
      audio.fireChargeGain = g;
      audio.fireChargePanner = panner;
    }

    const pulse = isMaxed ? Math.sin(elapsed * 22.0) * 0.04 : 0.0;
    const targetGain =
      targetMode === 'arrow'
        ? 0.24 + ratio * 0.26 + pulse
        : 0.16 + ratio * 0.24 + pulse;
    const targetFreq =
      targetMode === 'arrow'
        ? 1450 + ratio * 4200 + (isMaxed ? Math.sin(elapsed * 22.0) * 450 : 0)
        : 980 + ratio * 3800 + (isMaxed ? Math.sin(elapsed * 20.0) * 320 : 0);
    const targetRate =
      targetMode === 'arrow'
        ? 0.92 + ratio * 0.22
        : 0.88 + ratio * 0.26;

    if (audio.fireChargeGain) audio.fireChargeGain.gain.setTargetAtTime(Math.max(0.05, targetGain), t, 0.05);
    if (audio.fireChargeFilter) audio.fireChargeFilter.frequency.setTargetAtTime(targetFreq, t, 0.05);
    if (audio.fireChargeNode) audio.fireChargeNode.playbackRate.setTargetAtTime(targetRate, t, 0.06);
    if (audio.fireChargePanner && worldPos) setPannerPos(audio.fireChargePanner, worldPos, t);
    return;
  }

  // Yedek (dosya henüz decode edilmediyse prosedürel uğultu çalışır)
  const tensionPulse = isMaxed ? Math.sin(elapsed * 26.0) * 14.0 : 0.0;
  audio.chargeOsc1.frequency.setTargetAtTime(64 + ratio * 116 + tensionPulse, t, 0.045);
  audio.chargeOsc2.frequency.setTargetAtTime(128 + ratio * 232 + tensionPulse * 1.5, t, 0.045);
  audio.chargeHumFilter.frequency.setTargetAtTime(240 + ratio * 920, t, 0.045);
  audio.chargeHumGain.gain.setTargetAtTime(0.045 + ratio * 0.072, t, 0.05);
  audio.chargeBellowFilter.frequency.setTargetAtTime(220 + ratio * 560, t, 0.045);
  audio.chargeBellowGain.gain.setTargetAtTime(0.032 + ratio * 0.062, t, 0.05);
}

export function setFireBreathAudio(active, elapsed = 0, worldPos = null) {
  if (!audio.started || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const buf = audio.fireSfxBuffers.breath;

  if (active && !audio.muted) {
    if (buf) {
      // Her F basışında baştaki dolu alev kısmından taze başlar — asla sondaki boşluğa denk gelmez!
      if (!audio.fireBreathActive || !audio.fireBreathNode) {
        const trim = FIRE_SFX_TRIM.breath;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const safeLoopStart = Math.min(trim.loopStart, Math.max(0.05, buf.duration * 0.2));
        const safeLoopEnd = Math.max(safeLoopStart + 0.8, Math.min(trim.end, buf.duration - 0.1));
        src.loopStart = safeLoopStart;
        src.loopEnd = safeLoopEnd;

        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(3600, t);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(0.38, t + 0.045);

        let panner = null;
        if (worldPos && audio.listenerState.initialized) {
          panner = ctx.createPanner();
          panner.panningModel = 'HRTF';
          panner.distanceModel = 'inverse';
          panner.refDistance = 24.0;
          panner.maxDistance = 320.0;
          panner.rolloffFactor = 1.0;
          setPannerPos(panner, worldPos, t);
          src.connect(flt).connect(env).connect(panner).connect(ctx.destination);
        } else {
          src.connect(flt).connect(env).connect(ctx.destination);
        }

        const startOffset = Math.min(trim.start, Math.max(0, safeLoopEnd - 0.5));
        src.start(t, startOffset);

        audio.fireBreathActive = true;
        audio.fireBreathNode = src;
        audio.fireBreathEnvGain = env;
        audio.fireBreathSfxFilter = flt;
        audio.fireBreathSfxPanner = panner;
      } else {
        if (audio.fireBreathSfxFilter) {
          audio.fireBreathSfxFilter.frequency.setTargetAtTime(3500 + Math.sin(elapsed * 11) * 480, t, 0.08);
        }
        if (audio.fireBreathSfxPanner && worldPos) {
          setPannerPos(audio.fireBreathSfxPanner, worldPos, t);
        }
      }
    }

    if (audio.flameFilter) {
      audio.flameFilter.frequency.setTargetAtTime(420 + Math.sin(elapsed * 14) * 90, t, 0.06);
    }
    if (audio.flameGain) {
      // Hibrit katman: gerçek SFX hazırsa prosedürel sıcak alt gövde yumuşak kalır, değilse tam yedek çalışır
      audio.flameGain.gain.setTargetAtTime(buf ? 0.03 : 0.11, t, 0.05);
    }
  } else {
    if (audio.fireBreathActive || audio.fireBreathNode) {
      stopFireBreathSfx();
    }
    if (audio.flameGain) audio.flameGain.gain.setTargetAtTime(0.0, t, 0.06);
  }
}

export function setFireCrackleAudio(level = 0, worldPos = null) {
  if (!audio.started || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const buf = audio.fireSfxBuffers.crackle;
  const clamped = audio.muted ? 0.0 : Math.max(0, Math.min(1, level));

  if (!buf || clamped <= 0.015) {
    if (audio.fireCrackleActive || audio.fireCrackleNode) {
      stopFireCrackleSfx();
    }
    return;
  }

  if (!audio.fireCrackleActive || !audio.fireCrackleNode) {
    const trim = FIRE_SFX_TRIM.crackle;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const safeStart = Math.min(trim.start, Math.max(0, buf.duration * 0.1));
    const safeEnd = Math.max(safeStart + 1.5, Math.min(trim.end, buf.duration - 0.1));
    src.loopStart = safeStart;
    src.loopEnd = safeEnd;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);

    let panner = null;
    if (worldPos && audio.listenerState.initialized) {
      panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 18.0;
      panner.maxDistance = 160.0;
      panner.rolloffFactor = 1.25;
      setPannerPos(panner, worldPos, t);
      src.connect(g).connect(panner).connect(ctx.destination);
    } else {
      src.connect(g).connect(ctx.destination);
    }

    src.start(t, safeStart);
    audio.fireCrackleActive = true;
    audio.fireCrackleNode = src;
    audio.fireCrackleSfxGain = g;
    audio.fireCrackleSfxPanner = panner;
  }

  if (audio.fireCrackleSfxGain) {
    audio.fireCrackleSfxGain.gain.setTargetAtTime(clamped * 0.3, t, 0.1);
  }
  if (audio.fireCrackleSfxPanner && worldPos) {
    setPannerPos(audio.fireCrackleSfxPanner, worldPos, t);
  }
}

export function playFireballLaunch(scale = 1.0) {
  // Yakın mesafe atışlarında çarpma patlamasıyla çakışıp ses kirliliği yaratmaması için ağızdan çıkma sesi kapalı
  void scale;
}

export function playFireArrowLaunch(ratio = 1.0, worldPos = null) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  stopFireArrowLaunch();
  const r = Math.max(0, Math.min(1, ratio));
  const trim = FIRE_SFX_TRIM.swoosh;
  const spatial = createSpatialOutput(worldPos, null, {
    refDistance: 22.0,
    maxDistance: 260.0,
    nearDelayFree: 30.0
  });
  if (!spatial || !spatial.input) return;

  const played = playSfxSample(audio.fireSfxBuffers.swoosh, {
    gain: 0.28 + r * 0.12,
    rate: (1.02 - r * 0.12 + (Math.random() - 0.5) * 0.04) * spatial.acoustics.dopplerRate,
    offset: trim.start,
    duration: Math.max(0.2, trim.end - trim.start),
    destination: spatial.input,
    startTime: spatial.startTime,
    fadeOut: 0.12
  });
  if (played) {
    audio.activeFireArrowNode = played.src;
    audio.activeFireArrowGain = played.gainNode;
  }
}

export function playRemoteFireBreathBurst(worldPos = null) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const buf = audio.fireSfxBuffers.breath;
  if (!buf) return;
  const spatial = createSpatialOutput(worldPos, null, {
    refDistance: 22.0,
    maxDistance: 240.0,
    rolloffFactor: 1.15
  });
  if (!spatial || !spatial.input) return;
  const trim = FIRE_SFX_TRIM.breath;
  const safeOffset = Math.min(trim.loopStart, Math.max(0, buf.duration - 0.9));
  playSfxSample(buf, {
    gain: 0.28,
    rate: (0.96 + Math.random() * 0.08) * spatial.acoustics.dopplerRate,
    offset: safeOffset,
    duration: 0.7,
    lowpassHz: 3400,
    destination: spatial.input,
    startTime: spatial.startTime,
    fadeOut: 0.18
  });
}

export function playFireballExplosion(scale = 1.0, worldPos = null, worldVel = null) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const clampedScale = Math.max(0.6, Math.min(2.4, scale));

  // 3D mekansal ses: çarpışma noktasından yayılım, mesafe gecikmesi (343 m/s), hava emilimi ve Doppler
  const spatial = createSpatialOutput(worldPos, worldVel, {
    refDistance: 24.0 + clampedScale * 8.0,
    maxDistance: 480.0,
    rolloffFactor: 1.05
  });
  if (!spatial || !spatial.input) return;

  const t = spatial.startTime;
  const jitter = (Math.random() - 0.5) * 0.06;
  const trim = FIRE_SFX_TRIM.explosion;
  const baseRate = Math.max(0.74, Math.min(1.16, 1.12 - clampedScale * 0.11 + jitter));

  const playedSfx = playSfxSample(audio.fireSfxBuffers.explosion, {
    gain: Math.min(0.62, 0.3 + clampedScale * 0.14),
    rate: baseRate * spatial.acoustics.dopplerRate,
    offset: trim.start,
    duration: Math.max(0.3, trim.end - trim.start),
    destination: spatial.input,
    startTime: t,
    fadeOut: 0.12
  });

  // Gerçek patlamanın altına 3D konumlu prosedürel sub-bass katmanı (SFX hazırsa destek, değilse tam yedek)
  const subMul = playedSfx ? 0.55 : 1.0;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(115 * spatial.acoustics.dopplerRate, t);
  osc.frequency.exponentialRampToValueAtTime(28, t + 0.52);

  const og = ctx.createGain();
  og.gain.setValueAtTime(0.22 * Math.min(1.4, clampedScale) * subMul, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  osc.connect(og).connect(spatial.input);
  osc.start(t);
  osc.stop(t + 0.56);

  if (!playedSfx) {
    const src = ctx.createBufferSource();
    src.buffer = audio.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(740, t);
    flt.frequency.exponentialRampToValueAtTime(110, t + 0.62);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16 * Math.min(1.4, clampedScale), t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    src.connect(flt).connect(ng).connect(spatial.input);
    src.start(t);
    src.stop(t + 0.68);
  }
}

// --- YILDIRIM EJDERHASI EFEKTLERİ ---

export function playTeslaCrackle(vol = 0.04) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'highpass';
  flt.frequency.value = 2600 + Math.random() * 1400;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
  src.connect(flt).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.05);
}

export function playLightningSpearLaunch() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(760, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.24);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.11, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.28);

  playTeslaCrackle(0.09);
}

export function playThunderStrike() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(1600, t);
  flt.frequency.exponentialRampToValueAtTime(120, t + 1.15);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.22, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
  src.connect(flt).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + 1.25);

  playTeslaCrackle(0.11);
}

export function stopLightningSpearImpact(fadeSec = 0.035, atTime = null) {
  if (audio.activeSpearImpactNode) {
    fadeAndStopNode(audio.activeSpearImpactNode, audio.activeSpearImpactGain, fadeSec, atTime);
    audio.activeSpearImpactNode = null;
    audio.activeSpearImpactGain = null;
  }
}

export function playLightningSpearImpact(worldPos = null, worldVel = null) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const buf = audio.lightningSfxBuffers.spearImpact;
  if (!buf) {
    playThunderStrike();
    return;
  }
  const spatial = createSpatialOutput(worldPos, worldVel, {
    refDistance: 26.0,
    maxDistance: 460.0,
    rolloffFactor: 1.05
  });
  if (!spatial || !spatial.input) return;

  // Birden çok atış ardışık çarparsa önceki mızrak çarpma sesini sustur, en son çarpma tam çalsın
  stopLightningSpearImpact(0.035, spatial.startTime);

  const trim = LIGHTNING_SFX_TRIM.spearImpact;
  const rateJitter = 0.96 + Math.random() * 0.09;
  const played = playSfxSample(buf, {
    gain: 0.44,
    rate: rateJitter * spatial.acoustics.dopplerRate,
    offset: trim.start,
    duration: Math.max(0.2, trim.end - trim.start),
    destination: spatial.input,
    startTime: spatial.startTime,
    fadeIn: 0.02,
    fadeInFrom: 0.35,
    fadeOut: 0.14
  });
  if (played) {
    audio.activeSpearImpactNode = played.src;
    audio.activeSpearImpactGain = played.gainNode;
    played.src.onended = () => {
      if (audio.activeSpearImpactNode === played.src) {
        audio.activeSpearImpactNode = null;
        audio.activeSpearImpactGain = null;
      }
    };
  }
}

export function playGiantSpearImpact(worldPos = null, worldVel = null) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const buf = audio.lightningSfxBuffers.giantSpearImpact;
  if (!buf) {
    playThunderStrike();
    return;
  }
  const spatial = createSpatialOutput(worldPos, worldVel, {
    refDistance: 40.0,
    maxDistance: 560.0,
    rolloffFactor: 0.95
  });
  if (!spatial || !spatial.input) return;

  const t = spatial.startTime;
  const trim = LIGHTNING_SFX_TRIM.giantSpearImpact;
  playSfxSample(buf, {
    gain: 0.62,
    rate: (0.98 + Math.random() * 0.04) * spatial.acoustics.dopplerRate,
    offset: trim.start,
    duration: Math.max(0.4, trim.end - trim.start),
    destination: spatial.input,
    startTime: t,
    fadeOut: 0.25
  });

  // Dev mızrak çarpmasını derinleştiren hafif 3D alt-bas katmanı
  const ctx = audio.ctx;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(96 * spatial.acoustics.dopplerRate, t);
  osc.frequency.exponentialRampToValueAtTime(26, t + 0.62);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.14, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
  osc.connect(og).connect(spatial.input);
  osc.start(t);
  osc.stop(t + 0.7);
}

function fadeAndStopNode(node, gainNode, fadeSec = 0.1, atTime = null) {
  if (!node || !audio.ctx) return;
  const now = audio.ctx.currentTime;
  const t = atTime !== null ? Math.max(now, atTime) : now;
  const fade = Math.max(0.02, fadeSec);
  try {
    if (gainNode) {
      gainNode.gain.cancelScheduledValues(t);
      const current = Math.max(0.0001, gainNode.gain.value || 0.0001);
      gainNode.gain.setValueAtTime(current, t);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    }
    node.stop(t + fade + 0.02);
  } catch (_) {}
}

export function stopLightningBeamChargeSfx(fadeSec = 0.1) {
  audio.lightningChargeRoarActive = false;
  if (audio.lightningChargeRoarNode) {
    fadeAndStopNode(audio.lightningChargeRoarNode, audio.lightningChargeRoarGain, fadeSec);
    audio.lightningChargeRoarNode = null;
    audio.lightningChargeRoarGain = null;
  }
}

export function startLightningBeamChargeSfx() {
  if (!audio.started || audio.muted || !audio.ctx || audio.lightningChargeRoarActive) return;
  const buf = audio.lightningSfxBuffers.beamChargeRoar;
  if (!buf) return;
  audio.lightningChargeRoarActive = true;
  const trim = LIGHTNING_SFX_TRIM.beamChargeRoar;
  const played = playSfxSample(buf, {
    gain: 0.29,
    rate: 1.0,
    offset: trim.start,
    duration: Math.max(0.3, trim.end - trim.start),
    fadeIn: 0.55,
    fadeInFrom: 0.48,
    fadeOut: 0.18
  });
  if (played) {
    audio.lightningChargeRoarNode = played.src;
    audio.lightningChargeRoarGain = played.gainNode;
    played.src.onended = () => {
      if (audio.lightningChargeRoarNode === played.src) {
        audio.lightningChargeRoarNode = null;
        audio.lightningChargeRoarGain = null;
      }
    };
  }
}

export function stopLightningBeamSfx(fadeSec = 0.08) {
  audio.lightningBeamSfxActive = false;
  if (audio.lightningBeamMainNode) {
    fadeAndStopNode(audio.lightningBeamMainNode, audio.lightningBeamMainGain, fadeSec);
    audio.lightningBeamMainNode = null;
    audio.lightningBeamMainGain = null;
  }
  if (audio.lightningBeamTailNode) {
    fadeAndStopNode(audio.lightningBeamTailNode, audio.lightningBeamTailGain, fadeSec);
    audio.lightningBeamTailNode = null;
    audio.lightningBeamTailGain = null;
  }
}

function scheduleLightningBeamChain(destination, startTime, dopplerRate = 1.0, gainScale = 1.0) {
  const mainBuf = audio.lightningSfxBuffers.beamMain;
  const tailBuf = audio.lightningSfxBuffers.beamTail;
  const mainTrim = LIGHTNING_SFX_TRIM.beamMain;
  const tailTrim = LIGHTNING_SFX_TRIM.beamTail;

  let mainPlayed = null;
  if (mainBuf) {
    mainPlayed = playSfxSample(mainBuf, {
      gain: 0.48 * gainScale,
      rate: dopplerRate,
      offset: mainTrim.start,
      duration: Math.max(0.3, mainTrim.end - mainTrim.start),
      destination,
      startTime,
      fadeIn: 0.28,
      fadeInFrom: 0.5,
      fadeOut: 0.2
    });
  }

  let tailPlayed = null;
  if (tailBuf) {
    const enterDelay = tailTrim.enterAt / Math.max(0.5, Math.min(2.0, dopplerRate));
    tailPlayed = playSfxSample(tailBuf, {
      gain: 0.46 * gainScale,
      rate: dopplerRate,
      offset: tailTrim.start,
      duration: Math.max(0.25, tailTrim.end - tailTrim.start),
      destination,
      startTime: startTime + enterDelay,
      fadeIn: 0.22,
      fadeInFrom: 0.45,
      fadeOut: 0.24
    });
  }

  return { mainPlayed, tailPlayed };
}

export function startLightningBeamSfx(worldPos = null) {
  void worldPos;
  if (!audio.started || audio.muted || !audio.ctx) return false;
  stopLightningBeamChargeSfx(0.14);
  stopLightningBeamSfx(0.05);
  if (!audio.lightningSfxBuffers.beamMain && !audio.lightningSfxBuffers.beamTail) {
    return false;
  }

  // Kendi ejderhamızın ışını 3 sn boyunca ağzımıza bağlıdır: ileri uçarken hem Doppler hızlanmasının
  // (~1.12x -> 3.02 sn'yi ~2.69 sn'ye düşürüp ~0.3 sn boşluk açması) hem sabit panner mesafe düşüşünün önüne geçilir.
  const ctx = audio.ctx;
  const { mainPlayed, tailPlayed } = scheduleLightningBeamChain(
    ctx.destination,
    ctx.currentTime,
    1.0,
    1.0
  );
  audio.lightningBeamSfxActive = !!(mainPlayed || tailPlayed);
  if (mainPlayed) {
    audio.lightningBeamMainNode = mainPlayed.src;
    audio.lightningBeamMainGain = mainPlayed.gainNode;
    mainPlayed.src.onended = () => {
      if (audio.lightningBeamMainNode === mainPlayed.src) {
        audio.lightningBeamMainNode = null;
        audio.lightningBeamMainGain = null;
      }
    };
  }
  if (tailPlayed) {
    audio.lightningBeamTailNode = tailPlayed.src;
    audio.lightningBeamTailGain = tailPlayed.gainNode;
    tailPlayed.src.onended = () => {
      if (audio.lightningBeamTailNode === tailPlayed.src) {
        audio.lightningBeamTailNode = null;
        audio.lightningBeamTailGain = null;
        audio.lightningBeamSfxActive = false;
      }
    };
  }
  return audio.lightningBeamSfxActive;
}

export function playRemoteLightningBeamBurst(worldPos = null) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  if (!audio.lightningSfxBuffers.beamMain && !audio.lightningSfxBuffers.beamTail) return;
  const spatial = createSpatialOutput(worldPos, null, {
    refDistance: 26.0,
    maxDistance: 360.0,
    rolloffFactor: 1.05
  });
  if (!spatial || !spatial.input) return;
  scheduleLightningBeamChain(spatial.input, spatial.startTime, spatial.acoustics.dopplerRate, 0.85);
}

// --- BUZ EJDERHASI EFEKTLERİ ---

// Her %25 eşikte yükselen kristal tınlama: f_k = f_0 * 2^(2*(k-1)/12)
export function playFrostChime(step) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const k = Math.max(1, Math.min(4, step));
  const f0 = 740;
  const freq = f0 * Math.pow(2, (2 * (k - 1)) / 12);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, t);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * (k === 4 ? 1.5 : 2.0), t);

  const g = ctx.createGain();
  const peak = k === 4 ? 0.11 : 0.065 + k * 0.01;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + (k === 4 ? 0.42 : 0.28));

  osc1.connect(g);
  osc2.connect(g);
  g.connect(ctx.destination);
  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + 0.45);
  osc2.stop(t + 0.45);

  // 4. mızrakta tok "buz kilitlenme" alt tonu
  if (k === 4) {
    const lockOsc = ctx.createOscillator();
    lockOsc.type = 'sine';
    lockOsc.frequency.setValueAtTime(240, t);
    lockOsc.frequency.exponentialRampToValueAtTime(140, t + 0.16);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0.11, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    lockOsc.connect(lg).connect(ctx.destination);
    lockOsc.start(t);
    lockOsc.stop(t + 0.2);
  }
}

export function playFrostSpearLaunch() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Keskin buz ıslığı
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1450, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.18);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.08, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.22);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(2800, t);
  flt.frequency.exponentialRampToValueAtTime(1100, t + 0.16);
  flt.Q.value = 3.0;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.065, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.2);
}

export function playFrostShatter() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Kısa cam/kristal kırılma tınlamaları
  const freqs = [1680, 2240, 2910];
  for (let i = 0; i < freqs.length; i++) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqs[i] + (Math.random() - 0.5) * 180, t + i * 0.014);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.048, t + i * 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.014 + 0.18);
    osc.connect(g).connect(ctx.destination);
    osc.start(t + i * 0.014);
    osc.stop(t + i * 0.014 + 0.2);
  }

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'highpass';
  flt.frequency.value = 2100;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.09, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.24);
}

export function playBlizzardBurst() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // 1) İlk buz kırılma / patlama vuruşu
  playFrostShatter();
  const thump = ctx.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(140, t);
  thump.frequency.exponentialRampToValueAtTime(34, t + 0.45);
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(0.18, t);
  tg.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
  thump.connect(tg).connect(ctx.destination);
  thump.start(t);
  thump.stop(t + 0.5);

  // 2) ~5 saniyede yavaşça sönümlenen derin fırtına uğultusu (bandpass + lowpass)
  const stormSrc = createLoopingNoise(ctx, audio.noiseBuffer);
  const stormLow = ctx.createBiquadFilter();
  stormLow.type = 'lowpass';
  stormLow.frequency.setValueAtTime(680, t);
  stormLow.frequency.exponentialRampToValueAtTime(180, t + 4.8);

  const stormBand = ctx.createBiquadFilter();
  stormBand.type = 'bandpass';
  stormBand.frequency.setValueAtTime(420, t);
  stormBand.frequency.exponentialRampToValueAtTime(210, t + 4.8);
  stormBand.Q.value = 1.2;

  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.001, t);
  sg.gain.linearRampToValueAtTime(0.13, t + 0.14);
  sg.gain.exponentialRampToValueAtTime(0.001, t + 5.0);

  stormSrc.connect(stormLow).connect(stormBand).connect(sg).connect(ctx.destination);
  stormSrc.stop(t + 5.1);
}

// --- ZEHİR EJDERHASI EFEKTLERİ ---

export function playVenomChainPop(pitchJitter = 1.0) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Domino sırasıyla kısa, boğuk gaz patlaması
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(135 * pitchJitter, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.15, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.26);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(520 * pitchJitter, t);
  flt.frequency.exponentialRampToValueAtTime(160, t + 0.25);
  flt.Q.value = 1.4;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.11, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.28);
}

export function playVenomBackfire() {
  if (!audio.started || audio.muted || !audio.ctx) return;
  // Ağızda küçük geri tepme patlaması
  playVenomChainPop(1.35);
}

export function playVenomSmokeBurst() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Tok, ıslak basınç patlaması
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(30, t + 0.48);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.21, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.52);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(760, t);
  flt.frequency.exponentialRampToValueAtTime(140, t + 0.55);
  flt.Q.value = 1.8;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.17, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.6);
}

// --- ALEV EJDERHASI 3. & 4. YETENEK SESLERİ (Meteor Yağmuru & Ateş Çemberi Kükremesi) ---
export function playMeteorVolleyLaunch() {
  // Yakın mesafe meteor yağmurunda çarpma patlamalarıyla ses kirliliği yaratmamak için ağız çıkış sesi kapalı
}

export function playFireRingRoar() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Katmanlı ejderha kükremesi (düşük testere + rezonant boğaz formu) + alev fırtınası patlaması
  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(118, t);
  osc1.frequency.exponentialRampToValueAtTime(165, t + 0.14);
  osc1.frequency.exponentialRampToValueAtTime(54, t + 0.95);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(59, t);
  osc2.frequency.exponentialRampToValueAtTime(34, t + 0.95);

  const roarFlt = ctx.createBiquadFilter();
  roarFlt.type = 'bandpass';
  roarFlt.frequency.setValueAtTime(420, t);
  roarFlt.frequency.exponentialRampToValueAtTime(980, t + 0.2);
  roarFlt.frequency.exponentialRampToValueAtTime(210, t + 0.98);
  roarFlt.Q.value = 2.4;

  const rg = ctx.createGain();
  rg.gain.setValueAtTime(0.001, t);
  rg.gain.linearRampToValueAtTime(0.24, t + 0.08);
  rg.gain.exponentialRampToValueAtTime(0.001, t + 1.02);

  osc1.connect(roarFlt);
  osc2.connect(roarFlt);
  roarFlt.connect(rg).connect(ctx.destination);
  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + 1.05);
  osc2.stop(t + 1.05);

  // Alev çemberi açılış gürlemesi
  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const nf = ctx.createBiquadFilter();
  nf.type = 'lowpass';
  nf.frequency.setValueAtTime(1150, t);
  nf.frequency.exponentialRampToValueAtTime(180, t + 0.9);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.2, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
  src.connect(nf).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.98);
}

export function playFireReject() {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(210, t);
  osc.frequency.exponentialRampToValueAtTime(120, t + 0.14);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.09, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.18);
}

// --- YILDIRIM EJDERHASI 4. YETENEK SESLERİ (Büyük Şimşek Mızrağı: Zirve Tonu, Fırlatma, Elde Patlama) ---
export function playLightningReadyChime() {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Keskin yüksek voltaj kilitlenme / zirve çınlaması (görünmez barın dolduğunu anında bildirir)
  [660, 990, 1320].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 2 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, t + idx * 0.035);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.06, t + 0.36);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t + idx * 0.035);
    g.gain.linearRampToValueAtTime(idx === 0 ? 0.13 : 0.09, t + idx * 0.035 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    osc.connect(g).connect(ctx.destination);
    osc.start(t + idx * 0.035);
    osc.stop(t + 0.5);
  });
}

export function playGiantSpearThrow() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Dev şimşek kırbacı + gök gürültüsü patlaması
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.55);
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(1600, t);
  flt.frequency.exponentialRampToValueAtTime(180, t + 0.58);
  flt.Q.value = 1.6;
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.24, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
  osc.connect(flt).connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.64);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const nf = ctx.createBiquadFilter();
  nf.type = 'highpass';
  nf.frequency.setValueAtTime(900, t);
  nf.frequency.exponentialRampToValueAtTime(180, t + 0.5);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.22, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  src.connect(nf).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.58);
}

export function playGiantSpearBackfire() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Elde boğuk kısa devre / elektrik ark patlaması
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(185, t);
  osc.frequency.exponentialRampToValueAtTime(32, t + 0.65);
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(480, t);
  flt.frequency.exponentialRampToValueAtTime(90, t + 0.65);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.24, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
  osc.connect(flt).connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.7);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const nf = ctx.createBiquadFilter();
  nf.type = 'bandpass';
  nf.frequency.setValueAtTime(1100, t);
  nf.frequency.exponentialRampToValueAtTime(220, t + 0.45);
  nf.Q.value = 3.2;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.18, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
  src.connect(nf).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.5);
}

// --- ZEHİR EJDERHASI 3. & 4. YETENEK SESLERİ (Toksik Koza & Bulaşıcı Sıvı Asit Topu) ---
export function playVenomCocoonLaunch() {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(340, t + 0.08);
  osc.frequency.exponentialRampToValueAtTime(110, t + 0.22);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.14, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.26);
}

export function playVenomAcidLaunch() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(75, t + 0.28);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.15, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.32);

  // Asit cızırtısı / buhar fırlatması
  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(1850, t);
  flt.frequency.exponentialRampToValueAtTime(920, t + 0.32);
  flt.Q.value = 2.2;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.11, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.36);
}

export function playVenomAcidPop() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Hafif sulu asit patlaması + cızırtı
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(195, t);
  osc.frequency.exponentialRampToValueAtTime(52, t + 0.24);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.16, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.28);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'highpass';
  flt.frequency.setValueAtTime(1350, t);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.12, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.38);
}

// --- BUZ EJDERHASI YENİ YETENEK SESLERİ (Buzul Kılıcı, Buz Nefesi, Yatay Buzul Hortumu) ---
export function stopFrostBladeSlash(fadeSec = 0.035, atTime = null) {
  if (audio.activeFrostBladeNode) {
    fadeAndStopNode(audio.activeFrostBladeNode, audio.activeFrostBladeGain, fadeSec, atTime);
    audio.activeFrostBladeNode = null;
    audio.activeFrostBladeGain = null;
  }
}

export function stopFrostGlacierLaunch(fadeSec = 0.08, atTime = null) {
  if (audio.activeFrostGlacierNode) {
    fadeAndStopNode(
      audio.activeFrostGlacierNode,
      audio.activeFrostGlacierLiveGain || audio.activeFrostGlacierGain,
      fadeSec,
      atTime
    );
    audio.activeFrostGlacierNode = null;
    audio.activeFrostGlacierGain = null;
    audio.activeFrostGlacierLiveGain = null;
  }
}

export function computeFrostGlacierDistanceGain(worldPos) {
  if (!worldPos) return 1.0;
  const ls = audio.listenerState;
  const dx = worldPos.x - ls.x;
  const dy = worldPos.y - ls.y;
  const dz = worldPos.z - ls.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(dist)) return 1.0;
  if (dist <= 14.0) return 1.0;
  return Math.max(0.0, 1.0 / (1.0 + Math.pow((dist - 14.0) / 55.0, 1.35)));
}

export function updateFrostGlacierAudio(active, worldPos = null, lifeFade = 1.0) {
  if (!audio.started || !audio.ctx) return;
  if (!active || audio.muted) {
    if (audio.activeFrostGlacierNode) {
      stopFrostGlacierLaunch(0.1);
    }
    return;
  }
  if (!audio.activeFrostGlacierNode || !audio.activeFrostGlacierLiveGain) return;
  const distGain = computeFrostGlacierDistanceGain(worldPos);
  const fade = Math.max(0.0, Math.min(1.0, lifeFade));
  const target = Math.max(0.0001, distGain * fade);
  audio.activeFrostGlacierLiveGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.05);
}

export function playFrostBladeSlash(comboStep = 1, worldPos = null, worldVel = null) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const buf = audio.frostSfxBuffers.bladeSlash;
  if (buf) {
    const ctx = audio.ctx;
    let destination = ctx.destination;
    let startTime = ctx.currentTime;
    let dopplerRate = 1.0;

    if (worldPos) {
      const spatial = createSpatialOutput(worldPos, worldVel, {
        refDistance: 28.0,
        maxDistance: 460.0,
        rolloffFactor: 1.05
      });
      if (!spatial || !spatial.input) return;
      destination = spatial.input;
      startTime = spatial.startTime;
      dopplerRate = spatial.acoustics.dopplerRate;
    }

    // Ardışık 3'lü kombo kesmelerde önceki kesme sesini sustur, en son saldırının sesi tam çalsın
    stopFrostBladeSlash(0.035, startTime);

    const trim = FROST_SFX_TRIM.bladeSlash;
    const isFinisher = comboStep >= 3;
    const stepRate = comboStep === 1 ? 1.0 : (comboStep === 2 ? 1.06 : 0.92);
    const played = playSfxSample(buf, {
      gain: isFinisher ? 0.54 : 0.44,
      rate: stepRate * dopplerRate,
      offset: trim.start,
      duration: Math.max(0.2, trim.end - trim.start),
      destination,
      startTime,
      fadeIn: 0.015,
      fadeInFrom: 0.35,
      fadeOut: 0.14
    });
    if (played) {
      audio.activeFrostBladeNode = played.src;
      audio.activeFrostBladeGain = played.gainNode;
      played.src.onended = () => {
        if (audio.activeFrostBladeNode === played.src) {
          audio.activeFrostBladeNode = null;
          audio.activeFrostBladeGain = null;
        }
      };
    }
    return;
  }

  if (!audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const isFinisher = comboStep >= 3;

  // Keskin buz kristali kesme + çınlama
  const baseFreq = comboStep === 1 ? 1180 : (comboStep === 2 ? 1360 : 960);
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(baseFreq, t);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, t + 0.08);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + (isFinisher ? 0.38 : 0.24));
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.001, t);
  og.gain.linearRampToValueAtTime(isFinisher ? 0.16 : 0.11, t + 0.02);
  og.gain.exponentialRampToValueAtTime(0.001, t + (isFinisher ? 0.42 : 0.26));
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.44);

  // Kristal parıltı armoniği
  const chime = ctx.createOscillator();
  chime.type = 'sine';
  chime.frequency.setValueAtTime(baseFreq * 2.1, t + 0.02);
  chime.frequency.exponentialRampToValueAtTime(baseFreq * 1.4, t + 0.26);
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.001, t + 0.02);
  cg.gain.linearRampToValueAtTime(0.075, t + 0.045);
  cg.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  chime.connect(cg).connect(ctx.destination);
  chime.start(t + 0.02);
  chime.stop(t + 0.32);

  // Soğuk hava yarma sesi
  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(2200, t);
  flt.frequency.exponentialRampToValueAtTime(620, t + (isFinisher ? 0.42 : 0.26));
  flt.Q.value = 2.6;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.linearRampToValueAtTime(isFinisher ? 0.22 : 0.15, t + 0.025);
  ng.gain.exponentialRampToValueAtTime(0.001, t + (isFinisher ? 0.44 : 0.28));
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.46);
}

export function playFrostGlacierLaunch(worldPos = null, worldVel = null) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const buf = audio.frostSfxBuffers.glacierLaunch;
  if (buf) {
    const ctx = audio.ctx;
    const trim = FROST_SFX_TRIM.glacierLaunch;

    // Uzak oyuncu efekti: 3D konumlu bağımsız oynat (yerel hortumun sesini kesmez)
    if (worldPos) {
      const spatial = createSpatialOutput(worldPos, worldVel, {
        refDistance: 42.0,
        maxDistance: 560.0,
        rolloffFactor: 0.95
      });
      if (!spatial || !spatial.input) return;
      playSfxSample(buf, {
        gain: 0.52,
        rate: 1.0 * spatial.acoustics.dopplerRate,
        offset: trim.start,
        duration: Math.max(0.5, trim.end - trim.start),
        destination: spatial.input,
        startTime: spatial.startTime,
        fadeIn: 0.12,
        fadeInFrom: 0.25,
        fadeOut: 0.55
      });
      return;
    }

    // Yerel oyuncu: Doppler yok (rate = 1.0), hortum uzaklaştıkça mesafeye bağlı azalır ve hortum bitince/çarpınca kesilir
    const startTime = ctx.currentTime;
    stopFrostGlacierLaunch(0.08, startTime);

    const liveGain = ctx.createGain();
    liveGain.gain.setValueAtTime(1.0, startTime);
    liveGain.connect(ctx.destination);

    const played = playSfxSample(buf, {
      gain: 0.54,
      rate: 1.0,
      offset: trim.start,
      duration: Math.max(0.5, trim.end - trim.start),
      destination: liveGain,
      startTime,
      fadeIn: 0.1,
      fadeInFrom: 0.25,
      fadeOut: 0.35
    });
    if (played) {
      audio.activeFrostGlacierNode = played.src;
      audio.activeFrostGlacierGain = played.gainNode;
      audio.activeFrostGlacierLiveGain = liveGain;
      played.src.onended = () => {
        if (audio.activeFrostGlacierNode === played.src) {
          audio.activeFrostGlacierNode = null;
          audio.activeFrostGlacierGain = null;
          audio.activeFrostGlacierLiveGain = null;
        }
        try { liveGain.disconnect(); } catch (_) {}
      };
    }
    return;
  }

  if (!audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Derin buzul patlaması + pompalı soğuk rüzgar çıkışı
  const sub = ctx.createOscillator();
  sub.type = 'triangle';
  sub.frequency.setValueAtTime(145, t);
  sub.frequency.exponentialRampToValueAtTime(32, t + 0.85);
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.001, t);
  sg.gain.linearRampToValueAtTime(0.28, t + 0.03);
  sg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
  sub.connect(sg).connect(ctx.destination);
  sub.start(t);
  sub.stop(t + 0.92);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(1900, t);
  flt.frequency.exponentialRampToValueAtTime(280, t + 0.95);
  flt.Q.value = 1.6;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.linearRampToValueAtTime(0.26, t + 0.04);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.98);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 1.0);
}

// --- SU EJDERHASI TEK SEFERLİK SES EFEKTLERİ ---
export function playWaterJetFire(chargeRatio = 1.0) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const p = Math.max(0.35, Math.min(1.0, chargeRatio));

  // Yüksek basınçlı ince su kırbacı / hidrolik şerit çıkışı
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(980 + p * 680, t);
  osc.frequency.exponentialRampToValueAtTime(220, t + 0.24);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.001, t);
  og.gain.linearRampToValueAtTime(0.11 + p * 0.06, t + 0.012);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.28);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(3400, t);
  flt.frequency.exponentialRampToValueAtTime(860, t + 0.3);
  flt.Q.value = 1.9;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.linearRampToValueAtTime(0.16 + p * 0.09, t + 0.015);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.35);
}

export function playWaterBubblePop(pitch = 1.0, vol = 0.09) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Sulu "bloop / pıt" kabarcık sesi
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(280 * pitch, t);
  osc.frequency.exponentialRampToValueAtTime(760 * pitch, t + 0.085);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.13);
}

export function playWaterBubbleLaunch() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Dev su kabarcığı fırlatma (derin sulu "bloop-whoosh")
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(480, t + 0.16);
  osc.frequency.exponentialRampToValueAtTime(190, t + 0.34);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.001, t);
  og.gain.linearRampToValueAtTime(0.16, t + 0.03);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.38);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(920, t);
  flt.frequency.exponentialRampToValueAtTime(340, t + 0.32);
  flt.Q.value = 1.6;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.12, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.36);
}

export function playWaterTrapHit() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Hedefi su küresine hapsetme (derin su altı kapsül kapanış sesi)
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(420, t);
  osc.frequency.exponentialRampToValueAtTime(115, t + 0.36);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.18, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.4);

  playWaterBubblePop(0.82, 0.13);
  playWaterBubblePop(1.28, 0.1);
}

export function playWaterShieldOpen() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Akıntı Küresi açılış dalgası
  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(320, t);
  flt.frequency.exponentialRampToValueAtTime(1250, t + 0.22);
  flt.frequency.exponentialRampToValueAtTime(520, t + 0.55);
  flt.Q.value = 1.4;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.linearRampToValueAtTime(0.17, t + 0.08);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.6);

  const chime = ctx.createOscillator();
  chime.type = 'sine';
  chime.frequency.setValueAtTime(520, t);
  chime.frequency.exponentialRampToValueAtTime(780, t + 0.28);
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.001, t);
  cg.gain.linearRampToValueAtTime(0.085, t + 0.05);
  cg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
  chime.connect(cg).connect(ctx.destination);
  chime.start(t);
  chime.stop(t + 0.38);
}

export function playWaterShieldAbsorb() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Saldırının su akıntısına kapılıp emilmesi (yumuşak sulu girdap yutma)
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(640, t);
  osc.frequency.exponentialRampToValueAtTime(185, t + 0.24);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.13, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.28);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(1400, t);
  flt.frequency.exponentialRampToValueAtTime(420, t + 0.28);
  flt.Q.value = 1.8;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.11, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.32);
}

export function playWaterVortexLaunch() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Çift dev yatay su hortumu okyanus dalgası + gürleyen girdap çıkışı!
  const sub = ctx.createOscillator();
  sub.type = 'triangle';
  sub.frequency.setValueAtTime(132, t);
  sub.frequency.exponentialRampToValueAtTime(34, t + 1.05);
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.001, t);
  sg.gain.linearRampToValueAtTime(0.28, t + 0.04);
  sg.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
  sub.connect(sg).connect(ctx.destination);
  sub.start(t);
  sub.stop(t + 1.12);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(1650, t);
  flt.frequency.exponentialRampToValueAtTime(260, t + 1.15);
  flt.Q.value = 1.25;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.linearRampToValueAtTime(0.27, t + 0.05);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 1.22);
}

// --- EVRENSEL SESLİ DOLUM TAKİBİ (Bar Göstergesi Olmadan Eşik & Tam Dolum Bildirimi) ---
export function playChargeMilestoneCue(element = 'fire', level = 1, isMax = false) {
  if (!audio.started || audio.muted || !audio.ctx) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    // Her elementin kendi karakteristik frekans ve dalga şekli
    const profiles = {
      fire: { type: 'triangle', base: 260, step: 110, maxBoost: 1.48 },
      frost: { type: 'sine', base: 680, step: 220, maxBoost: 1.5 },
      lightning: { type: 'sawtooth', base: 440, step: 190, maxBoost: 1.55 },
      venom: { type: 'sine', base: 210, step: 95, maxBoost: 1.42 },
      wind: { type: 'sine', base: 520, step: 170, maxBoost: 1.45 },
      water: { type: 'sine', base: 460, step: 165, maxBoost: 1.52 }
    };
    const p = profiles[element] || profiles.fire;
    const freq = p.base + level * p.step;

    const osc = ctx.createOscillator();
    osc.type = p.type;
    osc.frequency.setValueAtTime(freq * 0.88, t);
    osc.frequency.exponentialRampToValueAtTime(isMax ? freq * p.maxBoost : freq * 1.12, t + (isMax ? 0.16 : 0.10));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = element === 'lightning' ? 2400 : 1800;

    const gain = ctx.createGain();
    const peak = isMax ? 0.12 : 0.068;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isMax ? 0.34 : 0.18));

    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + (isMax ? 0.36 : 0.2));

    // %100 tam dolumda (isMax) belirgin 2. parlak harmonik kilit tonu!
    if (isMax) {
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 1.5, t + 0.055);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2.0, t + 0.22);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.001, t + 0.055);
      g2.gain.linearRampToValueAtTime(0.095, t + 0.08);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc2.connect(g2).connect(ctx.destination);
      osc2.start(t + 0.055);
      osc2.stop(t + 0.38);
    }
  } catch (e) {}
}