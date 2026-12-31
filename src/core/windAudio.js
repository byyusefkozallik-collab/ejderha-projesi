import { audio } from './audio.js';

const windNodes = {
  initialized: false,
  noiseBuffer: null,
  shieldFilter: null,
  shieldGain: null,
  waveFilter: null,
  waveGain: null,
  waveLfo: null,
  waveLfoGain: null,
  tornadoFilter: null,
  tornadoGain: null,
  tornadoLfo: null
};

// Sürekli rüzgar düğümlerini ilk kullanımda mevcut AudioContext üzerine kurar
function ensureWindNodes() {
  if (!audio.started || !audio.ctx) return false;
  if (windNodes.initialized) return true;

  try {
    const ctx = audio.ctx;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Pembe gürültü (pink noise) yaklaşımı: rüzgar uğultusu için daha yumuşak spektrum
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    }
    windNodes.noiseBuffer = buffer;

    // 1) Dalış Kalkanı Sürekli Bandpass Katmanı (400 Hz -> 1800 Hz)
    const shieldSrc = ctx.createBufferSource();
    shieldSrc.buffer = buffer;
    shieldSrc.loop = true;

    const shieldFilter = ctx.createBiquadFilter();
    shieldFilter.type = 'bandpass';
    shieldFilter.frequency.value = 420;
    shieldFilter.Q.value = 1.9;

    const shieldGain = ctx.createGain();
    shieldGain.gain.value = 0.0;

    shieldSrc.connect(shieldFilter);
    shieldFilter.connect(shieldGain);
    shieldGain.connect(ctx.destination);
    shieldSrc.start();

    // 2) Silindirik Rüzgar Dalgası LFO'lu Uğultu Katmanı
    const waveSrc = ctx.createBufferSource();
    waveSrc.buffer = buffer;
    waveSrc.loop = true;

    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = 'bandpass';
    waveFilter.frequency.value = 280;
    waveFilter.Q.value = 1.4;

    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 6.5;
    const waveLfoGain = ctx.createGain();
    waveLfoGain.gain.value = 90;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(waveFilter.frequency);

    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.0;

    waveSrc.connect(waveFilter);
    waveFilter.connect(waveGain);
    waveGain.connect(ctx.destination);
    waveSrc.start();
    waveLfo.start();

    // 3) Hortum Derin Döngüsel Rüzgar Girdabı Uğultusu (LFO modülasyonlu)
    const tornSrc = ctx.createBufferSource();
    tornSrc.buffer = buffer;
    tornSrc.loop = true;

    const tornFilter = ctx.createBiquadFilter();
    tornFilter.type = 'bandpass';
    tornFilter.frequency.value = 195;
    tornFilter.Q.value = 2.1;

    const tornLfo = ctx.createOscillator();
    tornLfo.type = 'sine';
    tornLfo.frequency.value = 3.4;
    const tornLfoGain = ctx.createGain();
    tornLfoGain.gain.value = 72;
    tornLfo.connect(tornLfoGain);
    tornLfoGain.connect(tornFilter.frequency);

    const tornGain = ctx.createGain();
    tornGain.gain.value = 0.0;

    tornSrc.connect(tornFilter);
    tornFilter.connect(tornGain);
    tornGain.connect(ctx.destination);
    tornSrc.start();
    tornLfo.start();

    windNodes.shieldFilter = shieldFilter;
    windNodes.shieldGain = shieldGain;
    windNodes.waveFilter = waveFilter;
    windNodes.waveGain = waveGain;
    windNodes.waveLfo = waveLfo;
    windNodes.waveLfoGain = waveLfoGain;
    windNodes.tornadoFilter = tornFilter;
    windNodes.tornadoGain = tornGain;
    windNodes.tornadoLfo = tornLfo;
    windNodes.initialized = true;
    return true;
  } catch (e) {
    return false;
  }
}

export function updateWindShieldAudio(active, speedNorm, diveCharge) {
  if (!ensureWindNodes()) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  if (!active || audio.muted) {
    windNodes.shieldGain.gain.setTargetAtTime(0.0, t, 0.06);
    return;
  }
  const freq = 400 + Math.min(1, speedNorm) * 900 + Math.min(1, diveCharge) * 500;
  const vol = 0.055 + Math.min(1, diveCharge) * 0.065;
  windNodes.shieldFilter.frequency.setTargetAtTime(freq, t, 0.05);
  windNodes.shieldGain.gain.setTargetAtTime(vol, t, 0.06);
}

export function updateWindWaveLoopAudio(intensity) {
  if (!ensureWindNodes()) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  if (intensity <= 0.01 || audio.muted) {
    windNodes.waveGain.gain.setTargetAtTime(0.0, t, 0.08);
    return;
  }
  windNodes.waveFilter.frequency.setTargetAtTime(220 + intensity * 240, t, 0.06);
  windNodes.waveGain.gain.setTargetAtTime(Math.min(0.11, intensity * 0.11), t, 0.06);
}

export function updateTornadoLoopAudio(intensity) {
  if (!ensureWindNodes() || !windNodes.tornadoGain) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  if (intensity <= 0.01 || audio.muted) {
    windNodes.tornadoGain.gain.setTargetAtTime(0.0, t, 0.1);
    return;
  }
  windNodes.tornadoFilter.frequency.setTargetAtTime(165 + intensity * 190, t, 0.07);
  windNodes.tornadoLfo.frequency.setTargetAtTime(2.6 + intensity * 2.2, t, 0.08);
  windNodes.tornadoGain.gain.setTargetAtTime(Math.min(0.16, intensity * 0.15), t, 0.08);
}

export function stopWindAudio() {
  if (!windNodes.initialized || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  windNodes.shieldGain.gain.setTargetAtTime(0.0, t, 0.05);
  windNodes.waveGain.gain.setTargetAtTime(0.0, t, 0.05);
  if (windNodes.tornadoGain) {
    windNodes.tornadoGain.gain.setTargetAtTime(0.0, t, 0.06);
  }
}

// 1.30x V_baz eşiği geçildiğinde kısa "whoosh-crack" hava yarılma vurgusu
export function playWindThresholdCrack() {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(520, t + 0.16);
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.2);
  } catch (e) {}
}

// F bırakıldığında kanat açma + hava patlaması ("fwump")
export function playWindFwump(power = 1.0) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 + power * 35, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.24);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, t);
    oscGain.gain.linearRampToValueAtTime(0.16 + power * 0.08, t + 0.02);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.28);

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, t);
    filter.frequency.exponentialRampToValueAtTime(210, t + 0.3);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.15, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.34);
  } catch (e) {}
}

// Hava Oku fırlatma: Kademe büyüdükçe (1 -> 2 -> 3) merkez frekans düşer ve ses dolgunlaşır
export function playWindArrowShot(tier = 1) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const baseFreq = tier === 1 ? 1450 : tier === 2 ? 980 : 620;
    const dur = tier === 1 ? 0.14 : tier === 2 ? 0.2 : 0.28;

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq, t);
    filter.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, t + dur);
    filter.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.1 + tier * 0.03, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);

    // Alt frekans vuruşu
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(tier === 1 ? 180 : tier === 2 ? 130 : 92, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + dur * 0.85);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.06 + tier * 0.035, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch (e) {}
}

// Hava Oku çarpma / basınç halkası patlaması
export function playWindArrowImpact(tier = 1) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const dur = tier === 1 ? 0.18 : tier === 2 ? 0.26 : 0.36;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tier === 1 ? 150 : tier === 2 ? 115 : 82, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + dur);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.1 + tier * 0.045, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(tier === 1 ? 900 : tier === 2 ? 640 : 420, t);
    filter.Q.value = 1.3;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.09 + tier * 0.035, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  } catch (e) {}
}

// Ok birleştirme tamamlandığında yükselen hava ıslığı + berrak kilit sesi
export function playWindMergeComplete(newTier = 2) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const targetPitch = newTier === 3 ? 660 : 520;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(targetPitch * 0.65, t);
    osc.frequency.exponentialRampToValueAtTime(targetPitch, t + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  } catch (e) {}
}

// 12 saniyede oklar rüzgara karışıp dağılırken yumuşak esinti
export function playWindDecayDisperse() {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(780, t);
    filter.frequency.exponentialRampToValueAtTime(280, t + 0.42);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.075, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.48);
  } catch (e) {}
}

// Sadece sesli reddetme efekti: kısa, boğuk hava kaçma / tok tıklama
export function playWindReject() {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.09);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.09, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 3.0;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.055, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.1);
  } catch (e) {}
}

// Dev Rüzgar Mızrağı Dikey Kesme: Rüzgarı yaran ince dal/kamçı ıslığı (bufflı) + Aşama 3 haşmetli fırtına gürlemesi!
export function playWindSlashCleave(tier = 1) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const power = tier === 3 ? 1.0 : (tier === 2 ? 0.72 : 0.48);

    // 1) Rüzgarı yaran ince dal / kamçı ıslığı (keskin yüksek-Q rezonanslı hava yırtılması)
    const whipSrc = ctx.createBufferSource();
    whipSrc.buffer = windNodes.noiseBuffer;
    const whipFlt = ctx.createBiquadFilter();
    whipFlt.type = 'bandpass';
    whipFlt.frequency.setValueAtTime(380, t);
    whipFlt.frequency.exponentialRampToValueAtTime(2850 + power * 600, t + 0.11);
    whipFlt.frequency.exponentialRampToValueAtTime(520, t + 0.34);
    whipFlt.Q.value = 5.4;

    const whipGain = ctx.createGain();
    whipGain.gain.setValueAtTime(0.001, t);
    whipGain.gain.linearRampToValueAtTime(0.22 + power * 0.14, t + 0.055);
    whipGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    whipSrc.connect(whipFlt).connect(whipGain).connect(ctx.destination);
    whipSrc.start(t);
    whipSrc.stop(t + 0.4);

    // Keskin hava yarma armonik ıslığı (ince dalın havayı kesme tınısı)
    const whistle = ctx.createOscillator();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(340, t);
    whistle.frequency.exponentialRampToValueAtTime(1480 + power * 420, t + 0.09);
    whistle.frequency.exponentialRampToValueAtTime(210, t + 0.32);
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, t);
    wGain.gain.linearRampToValueAtTime(0.09 + power * 0.08, t + 0.045);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    whistle.connect(wGain).connect(ctx.destination);
    whistle.start(t);
    whistle.stop(t + 0.36);

    // 2) Haşmetli Fırtına Kesme Gürlemesi (özellikle Aşama 3'te dev basınç + kasırga uğultusu!)
    const stormDur = 0.48 + power * 0.52;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(118, t + 0.03);
    subOsc.frequency.exponentialRampToValueAtTime(24, t + stormDur * 0.85);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, t + 0.02);
    subGain.gain.linearRampToValueAtTime(0.16 + power * 0.16, t + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + stormDur * 0.9);
    subOsc.connect(subGain).connect(ctx.destination);
    subOsc.start(t + 0.02);
    subOsc.stop(t + stormDur);

    const galeSrc = ctx.createBufferSource();
    galeSrc.buffer = windNodes.noiseBuffer;
    const galeFlt = ctx.createBiquadFilter();
    galeFlt.type = 'lowpass';
    galeFlt.frequency.setValueAtTime(1450 + power * 650, t + 0.04);
    galeFlt.frequency.exponentialRampToValueAtTime(160, t + stormDur);
    galeFlt.Q.value = 1.4;
    const galeGain = ctx.createGain();
    galeGain.gain.setValueAtTime(0.001, t + 0.03);
    galeGain.gain.linearRampToValueAtTime(0.14 + power * 0.18, t + 0.1);
    galeGain.gain.exponentialRampToValueAtTime(0.001, t + stormDur);
    galeSrc.connect(galeFlt).connect(galeGain).connect(ctx.destination);
    galeSrc.start(t + 0.03);
    galeSrc.stop(t + stormDur + 0.04);
  } catch (e) {}
}

// Hortum Varyasyonu: ~120° kavisli dönüşte keskin hava yarma + girdap başlangıç darbesi
export function playTornadoSpinWhoosh() {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(320, t);
    flt.frequency.exponentialRampToValueAtTime(1750, t + 0.24);
    flt.frequency.exponentialRampToValueAtTime(240, t + 0.68);
    flt.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

    src.connect(flt).connect(gain).connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.75);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t + 0.16);
    sub.frequency.exponentialRampToValueAtTime(42, t + 0.62);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, t + 0.14);
    sGain.gain.linearRampToValueAtTime(0.14, t + 0.24);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    sub.connect(sGain).connect(ctx.destination);
    sub.start(t + 0.14);
    sub.stop(t + 0.68);
  } catch (e) {}
}

// Yetenek 4: Basınçlı Rüzgar Topu fırlatma ("thump / air cannon whoosh")
export function playWindOrbFire(power = 1.0) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190 + power * 60, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.24);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.001, t);
    oGain.gain.linearRampToValueAtTime(0.2 + power * 0.1, t + 0.015);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(oGain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1850, t);
    flt.frequency.exponentialRampToValueAtTime(420, t + 0.26);
    flt.Q.value = 2.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime(0.18 + power * 0.08, t + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(flt).connect(nGain).connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.3);
  } catch (e) {}
}

// Yetenek 4: Basınçlı Rüzgar Topu şok dalgası patlaması (direkt, yüzey veya manuel [F] havada patlatma)
export function playWindOrbDetonate(isDirect = false, isTornadoBoost = false) {
  if (!ensureWindNodes() || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const dur = isTornadoBoost ? 0.92 : (isDirect ? 0.65 : 0.56);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(isDirect ? 155 : 128, t);
    sub.frequency.exponentialRampToValueAtTime(26, t + dur * 0.78);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, t);
    sGain.gain.linearRampToValueAtTime(isTornadoBoost ? 0.34 : 0.26, t + 0.018);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.85);
    sub.connect(sGain).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + dur);

    const src = ctx.createBufferSource();
    src.buffer = windNodes.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(isTornadoBoost ? 1400 : 1100, t);
    flt.frequency.exponentialRampToValueAtTime(160, t + dur);
    flt.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t);
    nGain.gain.linearRampToValueAtTime(isTornadoBoost ? 0.3 : 0.22, t + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(nGain).connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.04);
  } catch (e) {}
}