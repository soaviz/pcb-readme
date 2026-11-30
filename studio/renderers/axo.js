// Axonometric (orthographic orbit) projection for flat PCB layers.
// An orthographic view of a plane is an affine map, so each layer can be drawn as ordinary SVG inside one
// <g transform="matrix(...)">: arcs stay true arcs, hit testing stays native, and the picture exports as SVG.
// No WebGL is involved, so there is nothing to fall back from.
export const displayHeight = (index, count, explode, baseGap, expandedGap) =>
  (index - (count - 1) / 2) * (baseGap + Math.min(1, Math.max(0, explode)) * expandedGap);

const rad = (d) => (d * Math.PI) / 180;

// az: turn about the vertical axis (degrees). el: elevation of the eye, 90 = straight down, 0 = edge on.
// `pivot` is the board point kept at the centre.
export function createProjection({ az = -32, el = 52, pivot = [0, 0] } = {}) {
  const ca = Math.cos(rad(az)), sa = Math.sin(rad(az)), se = Math.sin(rad(el)), ce = Math.cos(rad(el));
  const project = (x, y, z = 0) => { const dx = x - pivot[0], dy = y - pivot[1]; return [dx * ca - dy * sa, (dx * sa + dy * ca) * se - z * ce]; };
  return {
    az, el, project,
    // SVG matrix for everything lying on the plane at height z.
    matrix(z = 0) {
      const a = ca, b = sa * se, c = -sa, d = ca * se;
      const e = -pivot[0] * a - pivot[1] * c, f = -pivot[0] * b - pivot[1] * d - z * ce;
      return `matrix(${[a, b, c, d, e, f].map((v) => +v.toFixed(5)).join(' ')})`;
    },
    // Larger = nearer to the eye. Used to paint far things first.
    depth: (x, y, z = 0) => ((x - pivot[0]) * sa + (y - pivot[1]) * ca) * ce + z * se,
  };
}

// Bounding rectangle, in projected units, of a board box across a range of heights.
export function projectedBounds(proj, [x0, y0, x1, y1], zs = [0]) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const z of zs) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
    const [px, py] = proj.project(x, y, z);
    a = Math.min(a, px); b = Math.min(b, py); c = Math.max(c, px); d = Math.max(d, py);
  }
  return [a, b, c - a, d - b];
}

// Splits the viewer's own SVG drawing into reusable pieces: style, outline, one markup string per layer group.
export function splitBoardSvg(svgText) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const svg = doc.documentElement;
  const style = svg.querySelector('style');
  const groups = {};
  for (const g of svg.querySelectorAll('g.lay')) groups[g.getAttribute('data-layer')] = g.outerHTML;
  const outline = [...svg.querySelectorAll('.sub, .ol')].map((e) => e.outerHTML).join('');
  const hits = [...svg.querySelectorAll('.hit')].map((e) => ({ side: e.getAttribute('data-side') === 'B' ? 'B' : 'F', html: e.outerHTML }));
  return { style: style ? style.outerHTML : '', groups, outline, hits, closedOutline: !!svg.querySelector('path.sub'), cls: svg.getAttribute('class') || 'pcb theme-real side-F' };
}

// Pointer and keyboard orbit shared by Anatomy, Universe and Via Journey. Calls `change()` after every update.
export function attachOrbit(el, view, change, { zoom = true } = {}) {
  let drag = null;
  const clampEl = (v) => Math.max(8, Math.min(90, v));
  const down = (e) => { if (e.target.closest && e.target.closest('.hit, button, a, input')) return; drag = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); };
  const move = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    view.az += dx * 0.4; view.el = clampEl(view.el + dy * 0.3);
    drag.x = e.clientX; drag.y = e.clientY; view.user = true; change();
  };
  const up = () => { drag = null; };
  const wheel = (e) => { if (!zoom) return; e.preventDefault(); view.scale = Math.max(0.4, Math.min(12, view.scale * Math.exp(-e.deltaY * 0.0015))); view.user = true; change(); };
  const key = (e) => {
    if (e.key === 'ArrowLeft') view.az -= 8; else if (e.key === 'ArrowRight') view.az += 8;
    else if (e.key === 'ArrowUp') view.el = clampEl(view.el + 6); else if (e.key === 'ArrowDown') view.el = clampEl(view.el - 6);
    else if (zoom && (e.key === '+' || e.key === '=')) view.scale = Math.min(12, view.scale * 1.25);
    else if (zoom && e.key === '-') view.scale = Math.max(0.4, view.scale / 1.25);
    else return;
    e.preventDefault(); view.user = true; change();
  };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('keydown', key);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); el.removeEventListener('keydown', key); };
}

// SVG text of the current picture to a PNG blob.
export function svgToPng(svgText, width, height, scale = 2) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(width * scale); c.height = Math.round(height * scale);
      const g = c.getContext('2d'); g.fillStyle = '#050a08'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('PNG export failed')); };
    img.src = url;
  });
}

// Text from a board file that has to go into an attribute of generated markup.
export const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Small DOM helpers shared by the scenes.
export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'dataset') Object.assign(e.dataset, v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null) e.append(c);
  return e;
};
export const button = (label, onclick, attrs = {}) => h('button', { type: 'button', class: 'ghost', text: label, onclick, ...attrs });
