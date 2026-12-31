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

  // Buz Ejderhası sürekli düğümleri
  frostHumFilter: null,
  frostHumGain: null,
  frostVacuumFilter: null,
  frostVacuumGain: null,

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
  venomSmokeGain: null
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
  } catch (e) {
    // Tarayıcı ses kısıtlamalarında oyunu durdurma
  }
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
    audio.venomSmokeGain
  ];
  for (let i = 0; i < gains.length; i++) {
    if (gains[i]) {
      gains[i].gain.setTargetAtTime(0.0, t, 0.04);
    }
  }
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

export function playFireballLaunch(scale = 1.0) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(160 / Math.sqrt(scale), t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.28);

  const og = ctx.createGain();
  og.gain.setValueAtTime(0.14, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.32);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.setValueAtTime(580, t);
  flt.frequency.exponentialRampToValueAtTime(190, t + 0.32);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.11, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.36);
}

export function playFireballExplosion(scale = 1.0) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(115, t);
  osc.frequency.exponentialRampToValueAtTime(28, t + 0.52);

  const og = ctx.createGain();
  og.gain.setValueAtTime(0.2 * Math.min(1.4, scale), t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  osc.connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.56);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(740, t);
  flt.frequency.exponentialRampToValueAtTime(110, t + 0.62);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.16 * Math.min(1.4, scale), t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
  src.connect(flt).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.68);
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
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  // Derin fırlatma gümbürtüsü + havaya saçılan kor ıslığı
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(145, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.42);
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(620, t);
  flt.frequency.exponentialRampToValueAtTime(140, t + 0.45);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.18, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
  osc.connect(flt).connect(og).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.5);

  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const nf = ctx.createBiquadFilter();
  nf.type = 'bandpass';
  nf.frequency.setValueAtTime(520, t);
  nf.frequency.exponentialRampToValueAtTime(1380, t + 0.25);
  nf.Q.value = 1.2;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.14, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  src.connect(nf).connect(ng).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.4);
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
export function playFrostBladeSlash(comboStep = 1) {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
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

export function playFrostGlacierLaunch() {
  if (!audio.started || audio.muted || !audio.ctx || !audio.noiseBuffer) return;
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
      wind: { type: 'sine', base: 520, step: 170, maxBoost: 1.45 }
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