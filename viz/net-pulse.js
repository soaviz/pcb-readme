// Net Pulse: lights every track piece, via and pad that the board file assigns to one net, starting at the
// focused component and spreading outwards along the drawn copper.
// It shows connectivity as drawn. It is not an electrical simulation: no current, direction, voltage or timing.
import { netWave } from './GeometryAdapter.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

export function drawNetPulse({ layer, board, net, from, side = 'F', perf }) {
  const wave = netWave(board, net, from);
  if (!layer) return wave;
  const [x0, y0, x1, y1] = board.bbox;
  const m = 400;
  const g = el('g', { class: 'netpulse', 'data-net': net, 'data-tier': perf ? perf.tier : 'full' });
  // The reveal lasts about a second whatever the size of the net.
  const stepMs = perf && perf.tier === 'full' ? Math.max(4, Math.min(40, 900 / Math.max(1, wave.maxOrder))) : 0;
  g.style.setProperty('--np-step', `${stepMs}ms`);
  g.append(el('path', { class: 'veil', d: `M${x0 - m} ${y0 - m}H${x1 + m}V${y1 + m}H${x0 - m}Z` }));
  if (wave.pieces.length) g.append(el('path', { class: 'halo', d: wave.pieces.map((p) => p.d).join('') }));
  const near = side + '.Cu';
  for (const p of wave.pieces) {
    const e = el('path', { class: 'np' + (p.layer === near ? '' : ' far'), d: p.d, 'stroke-width': p.w });
    e.style.setProperty('--o', p.order);
    g.append(e);
  }
  for (const v of wave.vias) { const e = el('circle', { class: 'npv', cx: v.x, cy: v.y, r: v.r }); e.style.setProperty('--o', v.order); g.append(e); }
  for (const p of wave.pads) { const e = el('circle', { class: 'npp' + (p.ref === from ? ' src' : ''), cx: p.x, cy: p.y, r: Math.max(0.18, p.r) }); e.style.setProperty('--o', p.order); g.append(e); }
  layer.replaceChildren(g);
  return wave;
}
