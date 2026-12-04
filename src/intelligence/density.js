// Routing density: track centre-line length inside each grid cell divided by the cell area (mm per mm²).
// A measure of how much track is drawn where. It is not a thermal, current, voltage, EMC or risk analysis.
import { tessellateArc } from './revision-diff.js';

// Length of the part of segment p0-p1 that lies inside the axis-aligned rectangle (Liang-Barsky clipping).
export function clippedLength(p0, p1, x0, y0, x1, y1) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  let t0 = 0, t1 = 1;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  if (clip(-dx, p0[0] - x0) && clip(dx, x1 - p0[0]) && clip(-dy, p0[1] - y0) && clip(dy, y1 - p0[1])) return Math.max(0, t1 - t0) * Math.hypot(dx, dy);
  return 0;
}

// Options: cell (mm), layers (names, default all copper), arcTol (mm; chord error bound for arcs).
// Cells cover the bounding box of the board. Cells that reach past the outline are not corrected.
// Zone fills are not counted: they are areas, not tracks.
export function densityGrid(board, { cell = 1, layers = null, arcTol = 0.01 } = {}) {
  const [bx0, by0, bx1, by1] = board.bbox;
  const cols = Math.max(1, Math.ceil((bx1 - bx0) / cell - 1e-9)), rows = Math.max(1, Math.ceil((by1 - by0) / cell - 1e-9));
  const want = new Set(layers || board.copper);
  const grids = {}, measured = {}, allocated = {}, outside = {};
  for (const name of board.copper) if (want.has(name)) { grids[name] = new Float64Array(cols * rows); measured[name] = 0; allocated[name] = 0; outside[name] = 0; }
  const add = (name, p0, p1) => {
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    measured[name] += len;
    if (!len) return;
    const g = grids[name];
    const c0 = Math.max(0, Math.floor((Math.min(p0[0], p1[0]) - bx0) / cell)), c1 = Math.min(cols - 1, Math.floor((Math.max(p0[0], p1[0]) - bx0) / cell));
    const r0 = Math.max(0, Math.floor((Math.min(p0[1], p1[1]) - by0) / cell)), r1 = Math.min(rows - 1, Math.floor((Math.max(p0[1], p1[1]) - by0) / cell));
    let got = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      // Half-open cells would double count nothing but lose nothing either: a segment lying exactly on a shared
      // edge is given to the lower cell only.
      const x0 = bx0 + c * cell, y0 = by0 + r * cell;
      let l = clippedLength(p0, p1, x0, y0, x0 + cell, y0 + cell);
      if (l > 0 && ((p0[0] === p1[0] && p0[0] === x0 && c > c0) || (p0[1] === p1[1] && p0[1] === y0 && r > r0))) l = 0;
      if (l > 0) { g[r * cols + c] += l; got += l; }
    }
    allocated[name] += got;
    outside[name] += Math.max(0, len - got);
  };
  let unsupported = 0;
  for (const s of board.segs) { if (grids[s.layer]) add(s.layer, s.a, s.b); else if (!board.copper.includes(s.layer)) unsupported++; }
  let arcPieces = 0;
  for (const s of board.arcs) {
    if (!grids[s.layer]) { if (!board.copper.includes(s.layer)) unsupported++; continue; }
    const pts = tessellateArc(s, arcTol);
    arcPieces += pts.length - 1;
    for (let i = 1; i < pts.length; i++) add(s.layer, pts[i - 1], pts[i]);
  }
  const total = new Float64Array(cols * rows);
  for (const name in grids) { const g = grids[name]; for (let i = 0; i < g.length; i++) total[i] += g[i]; }
  const area = cell * cell;
  let max = 0;
  for (let i = 0; i < total.length; i++) if (total[i] / area > max) max = total[i] / area;
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  return {
    x0: bx0, y0: by0, cols, rows, cell, area, unit: 'mm/mm²', layers: grids, total, max,
    measured, allocated, outside,
    totals: { measured: sum(measured), allocated: sum(allocated), outside: sum(outside) },
    method: { cell_mm: cell, arc_tolerance_mm: arcTol, arc_pieces: arcPieces, zones: 'excluded', coverage: 'bounding box of the board', unsupported_pieces: unsupported },
  };
}

export function densityCsv(d, layer = null) {
  const g = layer ? d.layers[layer] : d.total;
  const rows = ['col,row,x_mm,y_mm,length_mm,density_mm_per_mm2'];
  for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
    const v = g[r * d.cols + c];
    if (v > 0) rows.push([c, r, (d.x0 + c * d.cell).toFixed(3), (d.y0 + r * d.cell).toFixed(3), v.toFixed(4), (v / d.area).toFixed(4)].join(','));
  }
  return rows.join('\n') + '\n';
}
