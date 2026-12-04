// Design analytics: figures computed from one board file, each with its class and method. Extracted counts,
// measured lengths and straight-line estimates are kept in separate fields and never summed together.
// Density is track length per cell; it is not heat, current or electrical risk.
import { clippedLength } from './density.js';
import { arcLength } from './net-trace.js';

const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
const segLen = (s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
const pieceLen = (s) => (s.m ? arcLength(s.a, s.m, s.b) : segLen(s));

function boardBox(model) {
  const b = model.board;
  if (b.bbox) { const [x0, y0, x1, y1] = b.bbox; return { x0, y0, x1, y1 }; }
  const xs = model.components.flatMap((c) => [c.box.x0, c.box.x1]), ys = model.components.flatMap((c) => [c.box.y0, c.box.y1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export function componentAnalytics(model, { cells = 6 } = {}) {
  const byFp = new Map();
  for (const c of model.components) { const k = c.footprint || '(none)'; if (!byFp.has(k)) byFp.set(k, []); byFp.get(k).push(c.id); }
  const footprints = [...byFp].map(([name, ids]) => ({ name, count: ids.length, ids })).sort((a, b) => b.count - a.count || natural(a.name, b.name));
  const sides = { front: model.components.filter((c) => c.side !== 'B').length, back: model.components.filter((c) => c.side === 'B').length };
  const box = boardBox(model), w = (box.x1 - box.x0) || 1, hgt = (box.y1 - box.y0) || 1;
  const cols = cells, rows = Math.max(1, Math.round(cells * hgt / w));
  const grid = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (const c of model.components) {
    const i = Math.min(cols - 1, Math.max(0, Math.floor(((c.x - box.x0) / w) * cols))), j = Math.min(rows - 1, Math.max(0, Math.floor(((c.y - box.y0) / hgt) * rows)));
    grid[j][i]++;
  }
  return {
    footprints: { cls: 'extracted', distinct: footprints.length, items: footprints, method: 'Components grouped by footprint name.' },
    sides: { cls: 'extracted', ...sides, method: 'Side of each footprint as written.' },
    placement: { cls: 'measured', cols, rows, box: { x0: r3(box.x0), y0: r3(box.y0), x1: r3(box.x1), y1: r3(box.y1) }, grid, method: 'Footprint origins counted in equal cells across the board extent.' },
  };
}

export function routingAnalytics(model, { netFigures = null } = {}) {
  const b = model.board;
  const pieces = [...b.segs, ...b.arcs];
  const total = pieces.reduce((s, p) => s + pieceLen(p), 0);
  const widths = new Map();
  let unknownWidth = 0;
  for (const p of pieces) {
    if (p.widthDefault) { unknownWidth++; continue; }
    const k = r3(p.w);
    const e = widths.get(k) || widths.set(k, { width_mm: k, pieces: 0, length_mm: 0 }).get(k);
    e.pieces++; e.length_mm += pieceLen(p);
  }
  return {
    total: { cls: 'measured', length_mm: r2(total), pieces: pieces.length, method: 'Sum of drawn track and arc centre-line lengths.' },
    layers: { cls: 'measured', items: model.layers.map((l) => ({ name: l.name, id: l.id, length_mm: l.length, pieces: l.segments, zone_fills: l.zones })), method: 'Centre-line length per copper layer.' },
    widths: { cls: 'extracted', items: [...widths.values()].map((x) => ({ ...x, length_mm: r2(x.length_mm) })).sort((a, b) => a.width_mm - b.width_mm), unknown_pieces: unknownWidth, method: 'Width token of each piece; pieces without one are counted apart.' },
    nets: netFigures ? { cls: 'measured', items: netFigures.filter((n) => n.routed.length_mm > 0).sort((a, b) => b.routed.length_mm - a.routed.length_mm).map((n) => ({ name: n.name, id: `net:${n.name}`, routed_mm: n.routed.length_mm, copper: n.copper.status, estimate_mm: n.estimate.mst_mm })), method: 'Routed length per net from drawn copper; the estimate column is a straight-line tree between pads and is not a route.' } : null,
  };
}

export function viaAnalytics(model) {
  const by = new Map();
  for (const v of model.vias) {
    const k = `${v.diameter === null ? '?' : r3(v.diameter)}/${v.drill === null ? '?' : r3(v.drill)}`;
    by.set(k, (by.get(k) || 0) + 1);
  }
  const spans = new Map();
  let unknown = 0;
  for (const v of model.vias) { if (!v.span.known) { unknown++; continue; } const k = `${v.span.from} → ${v.span.to}`; spans.set(k, (spans.get(k) || 0) + 1); }
  return {
    cls: 'extracted', count: model.vias.length,
    sizes: [...by].map(([k, count]) => { const [d, h] = k.split('/'); return { diameter_mm: d === '?' ? null : Number(d), drill_mm: h === '?' ? null : Number(h), count }; }).sort((a, b) => b.count - a.count),
    spans: [...spans].map(([span, count]) => ({ span, count })).sort((a, b) => b.count - a.count), unknown_spans: unknown,
    method: 'Size, drill and end-layer tokens of each via. A missing token is counted as unknown, not given a default.',
  };
}

// Components and drawn copper inside a rectangle the person gives, in board millimetres.
export function regionAnalytics(model, { x0, y0, x1, y1 }) {
  [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 - x0 <= 0 || y1 - y0 <= 0) throw new Error('A region needs four numbers with a width and height above zero.');
  const inside = model.components.filter((c) => c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1);
  let len = 0;
  for (const s of model.board.segs) len += clippedLength(s.a, s.b, x0, y0, x1, y1);
  const arcsTouching = model.board.arcs.filter((a) => [a.a, a.b].some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)).length;
  return {
    region: { x0, y0, x1, y1, area_mm2: r2((x1 - x0) * (y1 - y0)) },
    components: { cls: 'extracted', count: inside.length, ids: inside.map((c) => c.id), method: 'Footprint origin inside the rectangle.' },
    segment_length: { cls: 'measured', length_mm: r2(len), method: 'Straight track segments clipped to the rectangle.', limits: arcsTouching ? [`${arcsTouching} arcs have an end inside; arcs are not clipped and are not in this length.`] : [] },
    vias: { cls: 'extracted', count: model.vias.filter((v) => v.x >= x0 && v.x <= x1 && v.y >= y0 && v.y <= y1).length },
  };
}
