// Merkezi Olay Köprüsü (Event Bus) — Harita, izler, ses ve gelecek sistemler (ör. bina yıkımı) için gevşek bağlı iletişim

const listeners = new Map();

/**
 * Belirli bir olaya dinleyici ekler ve kolay kaldırma için unsubscribe fonksiyonu döner.
 */
export function onEvent(eventName, handler) {
  if (typeof handler !== 'function') return () => {};
  if (!listeners.has(eventName)) {
    listeners.set(eventName, new Set());
  }
  const bucket = listeners.get(eventName);
  bucket.add(handler);

  return () => {
    bucket.delete(handler);
  };
}

/**
 * Belirli bir olaydan dinleyici kaldırır.
 */
export function offEvent(eventName, handler) {
  const bucket = listeners.get(eventName);
  if (bucket) bucket.delete(handler);
}

/**
 * Olayı tüm kayıtlı dinleyicilere güvenli biçimde yayınlar.
 */
export function emitEvent(eventName, payload) {
  const bucket = listeners.get(eventName);
  if (!bucket || bucket.size === 0) return;

  for (const handler of bucket) {
    try {
      handler(payload);
    } catch (err) {
      console.error(`[events] "${eventName}" dinleyicisinde hata:`, err);
    }
  }
}

/**
 * Harita değişimi veya sahne sıfırlamasında belirli bir olayın tüm dinleyicilerini temizler.
 */
export function clearEvent(eventName) {
  if (eventName) {
    listeners.delete(eventName);
  } else {
    listeners.clear();
  }
}

// --- Standart Dünya Etkileşim Olayları ---

export const WORLD_EVENTS = {
  IMPACT: 'world:impact',
  ENVIRONMENT_CHANGED: 'world:envChanged',
  DRAGON_CHANGED: 'dragon:changed',
  MAP_CHANGED: 'map:changed'
};

/**
 * Yetenek çarpma / alan patlaması / sürekli temas olayını yayınlar.
 * @param {object} impact
 * @param {{x:number, y:number, z:number}} impact.pos - Dünya koordinatı
 * @param {number} impact.radius - Etki yarıçapı
 * @param {string} impact.element - 'fire' | 'lightning' | 'frost' | 'venom' ...
 * @param {number} [impact.intensity=1.0] - Etki şiddeti (ileride bina hasarı / ekran sarsıntısı için)
 * @param {string} [impact.kind='burst'] - 'burst' | 'continuous' | 'nova' | 'chain'
 * @param {string} [impact.hitType='terrain'] - 'terrain' | 'bridge' | 'stone' | 'water' | 'air'
 * @param {boolean} [impact.onFlatSurface=false] - Düz yapay yüzey (köprü/iskele/yol)
 * @param {object|null} [impact.tracker=null] - Sürekli yetenek mesafe takipçisi
 */
export function emitWorldImpact(impact) {
  if (!impact || !impact.pos) return;
  emitEvent(WORLD_EVENTS.IMPACT, {
    intensity: 1.0,
    kind: 'burst',
    hitType: 'terrain',
    onFlatSurface: false,
    tracker: null,
    ...impact
  });
}

/**
 * Dünya çarpışma olayını dinlemek için kısayol. Unsubscribe fonksiyonu döner.
 */
export function onWorldImpact(handler) {
  return onEvent(WORLD_EVENTS.IMPACT, handler);
}