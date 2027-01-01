import * as THREE from 'three';

// ============================================================================
// SOYUT GİRDİ KAYNAKLARI (InputSources — Klavye / Ağ / Scripted & Gelecek Botlar)
// Uçuş fiziği ve animasyon ham DOM tuşlarına (KeyW/KeyA/ShiftLeft) değil,
// bu sıfır-tahsisli (0-GC) normalleştirilmiş FlightInput sözleşmesine bakar.
// ============================================================================

export function createEmptyFlightInput() {
  return {
    isFlightInput: true,
    turn: 0,      // +1: sola, -1: sağa
    forward: 0,   // +1: ileri/tırmanış, -1: geri/dalış
    vertical: 0,  // +1: yüksel (hover), -1: alçal (hover)
    boost: false, // Shift (uçuş hızlanma / yerde koşu)
    brake: false, // Kaymada fren (S)
    accel: false  // Kaymada gaz (W)
  };
}

/**
 * Hem normalleştirilmiş FlightInput nesnelerini hem de geriye dönük uyumluluk için
 * ham klavye haritalarını ({ KeyW, KeyA, ... }) sıfır çöp toplamayla (0-GC) okur.
 */
export function normalizeFlightInput(rawInput, out = createEmptyFlightInput()) {
  if (!rawInput) {
    out.turn = 0;
    out.forward = 0;
    out.vertical = 0;
    out.boost = false;
    out.brake = false;
    out.accel = false;
    return out;
  }

  if (rawInput.isFlightInput) {
    out.turn = THREE.MathUtils.clamp(Number(rawInput.turn) || 0, -1, 1);
    out.forward = THREE.MathUtils.clamp(Number(rawInput.forward) || 0, -1, 1);
    out.vertical = THREE.MathUtils.clamp(Number(rawInput.vertical) || 0, -1, 1);
    out.boost = Boolean(rawInput.boost);
    out.brake = Boolean(rawInput.brake !== undefined ? rawInput.brake : out.forward < -0.1);
    out.accel = Boolean(rawInput.accel !== undefined ? rawInput.accel : out.forward > 0.1);
    return out;
  }

  // Ham klavye objesi uyumluluğu
  const kW = Boolean(rawInput.KeyW);
  const kS = Boolean(rawInput.KeyS);
  const kA = Boolean(rawInput.KeyA);
  const kD = Boolean(rawInput.KeyD);
  const shift = Boolean(rawInput.ShiftLeft || rawInput.ShiftRight);
  const ctrl = Boolean(rawInput.ControlLeft || rawInput.ControlRight);

  out.turn = (kA ? 1 : 0) - (kD ? 1 : 0);
  out.forward = (kW ? 1 : 0) - (kS ? 1 : 0);
  out.vertical = (shift ? 1 : 0) - (ctrl ? 1 : 0);
  out.boost = shift;
  out.brake = kS;
  out.accel = kW;
  return out;
}

/**
 * Yerel insan oyuncu klavye kaynağı (0-GC: aynı buffer'ı doldurup döndürür).
 */
export function createHumanInputSource(keysMap) {
  const buf = createEmptyFlightInput();
  return {
    kind: 'human',
    sample() {
      return normalizeFlightInput(keysMap, buf);
    }
  };
}

/**
 * Duraklatma / yeniden doğuş sırasında tüm girdileri sıfırlayan boş kaynak.
 */
export function createEmptyInputSource() {
  const buf = createEmptyFlightInput();
  return {
    kind: 'empty',
    sample() {
      return buf;
    }
  };
}

/**
 * Çok oyunculu uzak oyuncu / kayıt oynatma (replay) için ağ kaynak adaptörü.
 */
export function createNetworkInputSource() {
  const buf = createEmptyFlightInput();
  let lastSnapshot = null;
  return {
    kind: 'network',
    pushSnapshot(snap) {
      lastSnapshot = snap || null;
      if (snap && snap.inp) {
        normalizeFlightInput(snap.inp, buf);
      }
    },
    getLastSnapshot() {
      return lastSnapshot;
    },
    sample() {
      return buf;
    }
  };
}

/**
 * Programlanabilir girdi kaynağı: Gelecekteki AI bot beyinleri, sinematik sahneler
 * ve otomatik Vitest uçuş testleri ejderhayı bununla doğrudan uçurur.
 */
export function createScriptedInputSource(initial = {}) {
  const buf = createEmptyFlightInput();
  const control = {
    isFlightInput: true,
    turn: 0,
    forward: 0,
    vertical: 0,
    boost: false,
    brake: false,
    accel: false,
    ...initial
  };
  return {
    kind: 'scripted',
    setControl(patch) {
      if (!patch) return;
      if (patch.turn !== undefined) control.turn = patch.turn;
      if (patch.forward !== undefined) {
        control.forward = patch.forward;
        if (patch.brake === undefined) control.brake = patch.forward < -0.1;
        if (patch.accel === undefined) control.accel = patch.forward > 0.1;
      }
      if (patch.vertical !== undefined) control.vertical = patch.vertical;
      if (patch.boost !== undefined) control.boost = Boolean(patch.boost);
      if (patch.brake !== undefined) control.brake = Boolean(patch.brake);
      if (patch.accel !== undefined) control.accel = Boolean(patch.accel);
    },
    reset() {
      control.turn = 0;
      control.forward = 0;
      control.vertical = 0;
      control.boost = false;
      control.brake = false;
      control.accel = false;
    },
    sample() {
      return normalizeFlightInput(control, buf);
    }
  };
}
