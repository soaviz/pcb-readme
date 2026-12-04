// Surface finish for the immersive viewer: a sheen on the solder mask, metal on the pads, depth in the vias,
// a light on the focused part, and plated barrels between the planes of the layer stack.
//
// Decoration only. None of it carries data, and none of it states what the file does not: a board file does
// not say whether pads are gold or tin, so the metal is a sheen on the colour the drawing already uses.
// It applies in Immersive mode only. The engineering viewer, the exports and the passport are untouched.
//
// `?finish=none` turns every effect off, `?finish=gloss,metal` keeps only those. Used to measure each one.

export const FINISHES = ['gloss', 'metal', 'depth', 'lamp', 'pillars'];

export function chosenFinishes(win = globalThis) {
  try {
    const v = new URLSearchParams(win.location.search).get('finish');
    if (v !== null) return v === '' || v === 'none' ? [] : v.split(',').filter((x) => FINISHES.includes(x));
  } catch { /* no location */ }
  return [...FINISHES];
}

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

// Mix a #rrggbb colour towards white (t > 0) or black (t < 0).
export function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
const toHex = (css, fallback) => {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css || '');
  if (m) return '#' + m.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('');
  return /^#[0-9a-f]{6}$/i.test(css || '') ? css : fallback;
};

function gradient(kind, id, attrs, stops) {
  const g = el(kind, { id, ...attrs });
  for (const [offset, color, opacity = 1] of stops) g.append(el('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
  return g;
}

// Adds the gradients and the mask sheen to a freshly rendered stage drawing. The colours are read from the
// drawing itself, so the finish follows the theme.
export function applyFinish(svg, list) {
  if (!svg) return;
  svg.dataset.finish = list.join(' ');
  if (svg.querySelector('defs.finish')) return;
  const fillOf = (sel, fallback) => { const e = svg.querySelector(sel); return e ? toHex(getComputedStyle(e).fill, fallback) : fallback; };
  const pad = fillOf('.padf .pad, .padt .pad', '#e2bd62'), padb = fillOf('.padb .pad', '#a58a48'), via = fillOf('.via', pad);
  const defs = el('defs', { class: 'finish' });
  const metal = (id, c) => gradient('linearGradient', id, { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, shade(c, 0.5)], [0.38, shade(c, 0.08)], [0.62, c], [0.86, shade(c, -0.28)], [1, shade(c, 0.12)]]);
  defs.append(
    gradient('linearGradient', 'fin-gloss', { x1: 0, y1: 0, x2: 1, y2: 0.7 }, [[0, '#fff', 0], [0.16, '#fff', 0.075], [0.27, '#fff', 0.02], [0.45, '#fff', 0], [0.7, '#fff', 0.05], [0.8, '#fff', 0]]),
    metal('fin-metal', pad), metal('fin-metal-b', padb),
    // A via seen from above: the barrel wall falls away inside the ring, the ring catches light at its inner rim.
    gradient('radialGradient', 'fin-via', { cx: 0.5, cy: 0.5, r: 0.5 }, [[0, shade(via, -0.7)], [0.46, shade(via, -0.55)], [0.56, shade(via, 0.4)], [0.74, via], [1, shade(via, -0.32)]]),
    gradient('radialGradient', 'fin-hole', { cx: 0.5, cy: 0.5, r: 0.5 }, [[0, '#000'], [0.62, '#020504'], [0.86, '#0c1511'], [1, shade(via, -0.45)]]),
    gradient('radialGradient', 'fin-lamp', { cx: 0.5, cy: 0.5, r: 0.5 }, [[0, '#fff4d6', 0.16], [0.45, '#ffecbe', 0.07], [1, '#ffecbe', 0]]),
  );
  svg.insertBefore(defs, svg.firstChild);
  // The sheen lies on the mask, over the near copper and under the bare pads, as solder mask does.
  const sub = svg.querySelector('.sub');
  const side = (svg.getAttribute('class') || '').includes('side-B') ? 'B' : 'F';
  const above = svg.querySelector(`g.pad${side.toLowerCase()}`) || svg.querySelector('g.padt');
  if (sub && above) {
    const gloss = sub.cloneNode(false);
    gloss.setAttribute('class', 'fin-gloss');
    gloss.removeAttribute('pathLength');
    above.parentNode.insertBefore(gloss, above);
  }
}

// One plated barrel per via between the planes it joins, for the layer stack. Positions are fractions of the
// plane, so they follow the plane size; heights follow the separation slider through the same CSS variables.
export function viaPillars(board, planes, vb) {
  const index = new Map(planes.map((p, i) => [p.name, i]));
  const out = [];
  for (const v of board.vias) {
    const at = (v.layers && v.layers.length >= 2 ? v.layers : [planes[0].name, planes[planes.length - 1].name]).map((n) => index.get(n)).filter((i) => i !== undefined);
    const i0 = at.length >= 2 ? Math.min(...at) : 0, i1 = at.length >= 2 ? Math.max(...at) : planes.length - 1;
    if (i1 <= i0) continue;
    const e = document.createElement('i');
    e.className = 'expillar';
    e.style.setProperty('--fx', ((v.x - vb[0]) / vb[2] - 0.5).toFixed(5));
    e.style.setProperty('--fy', ((v.y - vb[1]) / vb[3] - 0.5).toFixed(5));
    e.style.setProperty('--fd', (v.size / vb[2]).toFixed(5));
    e.style.setProperty('--i0', i0); e.style.setProperty('--i1', i1);
    out.push(e);
  }
  return out;
}
