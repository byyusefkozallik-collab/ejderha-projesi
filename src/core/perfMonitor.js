// Hafif Performans & FPS Gözlem Katmanı (F3 ile aç/kapa)

export function createPerfMonitor(renderer) {
  const el = document.createElement('div');
  el.id = 'perf-monitor';
  el.style.cssText = [
    'position: fixed',
    'left: 14px',
    'bottom: 14px',
    'z-index: 40',
    'padding: 6px 10px',
    'border-radius: 10px',
    'background: rgba(10, 15, 24, 0.72)',
    'border: 1px solid rgba(148, 163, 184, 0.25)',
    'color: #e2e8f0',
    'font: 600 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    'letter-spacing: 0.02em',
    'pointer-events: none',
    'backdrop-filter: blur(6px)',
    'user-select: none',
    'white-space: pre'
  ].join(';');
  el.textContent = 'FPS: --';
  document.body.appendChild(el);

  let visible = true;
  let frames = 0;
  let accMs = 0;
  let lastReportTime = performance.now();

  function setVisible(v) {
    visible = Boolean(v);
    el.style.display = visible ? 'block' : 'none';
  }

  function toggle() {
    setVisible(!visible);
    return visible;
  }

  function update(dtSec) {
    if (!visible) return;
    frames++;
    accMs += dtSec * 1000;
    const now = performance.now();
    if (now - lastReportTime < 250) return;

    const elapsedMs = now - lastReportTime;
    const fps = Math.round((frames * 1000) / Math.max(1, elapsedMs));
    const avgMs = (accMs / Math.max(1, frames)).toFixed(1);
    const info = renderer && renderer.info ? renderer.info : null;
    const calls = info && info.render ? info.render.calls : 0;
    const tris = info && info.render ? info.render.triangles : 0;
    const geos = info && info.memory ? info.memory.geometries : 0;
    const texs = info && info.memory ? info.memory.textures : 0;
    const dpr = renderer ? renderer.getPixelRatio().toFixed(2) : '1.00';

    const fpsColor = fps >= 55 ? '#4ade80' : fps >= 35 ? '#facc15' : '#f87171';
    el.innerHTML =
      `<span style="color:${fpsColor}">FPS ${fps}</span> (${avgMs}ms)  ` +
      `DPR ${dpr}  DC ${calls}  TRIS ${(tris / 1000).toFixed(1)}k  ` +
      `MEM ${geos}g/${texs}t  ` +
      `<span style="opacity:0.55">[F3]</span>`;

    frames = 0;
    accMs = 0;
    lastReportTime = now;
  }

  return {
    update,
    toggle,
    setVisible,
    isVisible: () => visible
  };
}
