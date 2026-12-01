// Comparison of two board files. A comparison of two snapshots: it shows what differs between the files and
// says nothing about how, in what order or why the design was changed.
const R = (v, tol) => Math.round(v / tol);
const segLength = (s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);

export function arcGeometry(a, m, b) {
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-12) return null; // collinear: a straight line
  const ux = ((a[0] ** 2 + a[1] ** 2) * (m[1] - b[1]) + (m[0] ** 2 + m[1] ** 2) * (b[1] - a[1]) + (b[0] ** 2 + b[1] ** 2) * (a[1] - m[1])) / d;
  const uy = ((a[0] ** 2 + a[1] ** 2) * (b[0] - m[0]) + (m[0] ** 2 + m[1] ** 2) * (a[0] - b[0]) + (b[0] ** 2 + b[1] ** 2) * (m[0] - a[0])) / d;
  const r = Math.hypot(a[0] - ux, a[1] - uy);
  const a0 = Math.atan2(a[1] - uy, a[0] - ux), am = Math.atan2(m[1] - uy, m[0] - ux), a1 = Math.atan2(b[1] - uy, b[0] - ux);
  const norm = (t) => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = norm(am - a0) < norm(a1 - a0);
  const sweep = ccw ? norm(a1 - a0) : -norm(a0 - a1);
  return { cx: ux, cy: uy, r, a0, sweep };
}
export const arcLength = (s) => { const g = arcGeometry(s.a, s.m, s.b); return g ? Math.abs(g.sweep) * g.r : Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); };
// Points along an arc such that no chord strays more than `tol` mm from the true arc (sagitta bound).
export function tessellateArc(s, tol = 0.01) {
  const g = arcGeometry(s.a, s.m, s.b);
  if (!g) return [s.a, s.b];
  const step = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - Math.min(tol, g.r) / g.r)));
  const n = Math.max(2, Math.ceil(Math.abs(g.sweep) / (step || 0.1)));
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = g.a0 + (g.sweep * i) / n; pts.push([g.cx + g.r * Math.cos(t), g.cy + g.r * Math.sin(t)]); }
  pts[0] = s.a; pts[n] = s.b;
  return pts;
}

// One comparable key per track piece. End points are ordered, so a segment drawn A to B equals one drawn B to A.
function pieceKey(s, tol, off, useNet) {
  const p = (q) => `${R(q[0] + off[0], tol)},${R(q[1] + off[1], tol)}`;
  const a = p(s.a), b = p(s.b);
  const ends = a < b ? a + ';' + b : b + ';' + a;
  return `${s.layer}|${R(s.w, tol)}|${useNet ? s.net || '' : ''}|${s.m ? 'arc:' + p(s.m) : 'seg'}|${ends}`;
}

// Multiset difference of track pieces. `offset` is added to the BEFORE coordinates (see alignmentOffset).
// Options: tol (mm, default 1 µm), useNet ('auto' compares nets only when both files give track nets).
export function trackDiff(before, after, { tol = 0.001, offset = [0, 0], useNet = 'auto' } = {}) {
  const pieces = (b) => [...b.segs.map((s, i) => ({ ...s, kind: 'seg', i })), ...b.arcs.map((s, i) => ({ ...s, kind: 'arc', i }))];
  const A = pieces(before), B = pieces(after);
  const hasNets = (list) => list.length > 0 && list.some((s) => s.net);
  const nets = useNet === 'auto' ? hasNets(A) && hasNets(B) : !!useNet;
  const pool = new Map();
  A.forEach((s, k) => { const key = pieceKey(s, tol, offset, nets); (pool.get(key) || pool.set(key, []).get(key)).push(k); });
  const unchanged = [], added = [];
  B.forEach((s, k) => { const q = pool.get(pieceKey(s, tol, [0, 0], nets)); if (q && q.length) { q.shift(); unchanged.push(k); } else added.push(k); });
  const removed = [...pool.values()].flat().sort((x, y) => x - y);
  const len = (s) => (s.kind === 'arc' ? arcLength(s) : segLength(s));
  const sum = (list, idx) => idx.reduce((n, k) => n + len(list[k]), 0);
  const byLayer = {};
  const tally = (list, idx, field) => { for (const k of idx) { const l = list[k].layer || '?'; (byLayer[l] || (byLayer[l] = { added: 0, removed: 0, addedLength: 0, removedLength: 0 }))[field]++; byLayer[l][field + 'Length'] += len(list[k]); } };
  tally(B, added, 'added'); tally(A, removed, 'removed');

  const vkey = (v, off) => `${R(v.x + off[0], tol)},${R(v.y + off[1], tol)}|${R(v.size, tol)}|${R(v.drill, tol)}|${(v.layers || []).join('>')}`;
  const vpool = new Map();
  before.vias.forEach((v, k) => { const key = vkey(v, offset); (vpool.get(key) || vpool.set(key, []).get(key)).push(k); });
  const vAdded = [], vSame = [];
  after.vias.forEach((v, k) => { const q = vpool.get(vkey(v, [0, 0])); if (q && q.length) { q.shift(); vSame.push(k); } else vAdded.push(k); });
  const vRemoved = [...vpool.values()].flat().sort((x, y) => x - y);

  // Straight pieces that differ only in where they were cut: a removed piece that lies entirely under added
  // pieces on the same line, layer, width (and net), and the other way round. Found by projecting each
  // candidate onto the line of the piece and joining the covered intervals.
  const ctol = Math.max(tol * 2, 0.002);
  const lineKey = (s) => `${s.layer}|${R(s.w, tol)}|${nets ? s.net || '' : ''}`;
  const straight = (list, idx, off) => idx.filter((k) => list[k].kind === 'seg').map((k) => { const s = list[k]; return { k, key: lineKey(s), ax: s.a[0] + off[0], ay: s.a[1] + off[1], bx: s.b[0] + off[0], by: s.b[1] + off[1] }; });
  const covered = (mine, others) => {
    const groups = new Map();
    for (const o of others) (groups.get(o.key) || groups.set(o.key, []).get(o.key)).push(o);
    const full = [], lengths = new Map();
    for (const m of mine) {
      const L = Math.hypot(m.bx - m.ax, m.by - m.ay);
      const cand = groups.get(m.key);
      if (!cand || L < ctol) { lengths.set(m.k, 0); continue; }
      const ux = (m.bx - m.ax) / L, uy = (m.by - m.ay) / L;
      const spans = [];
      for (const o of cand) {
        const d1 = Math.abs((o.ax - m.ax) * uy - (o.ay - m.ay) * ux), d2 = Math.abs((o.bx - m.ax) * uy - (o.by - m.ay) * ux);
        if (d1 > ctol || d2 > ctol) continue; // not on the same line
        let t1 = (o.ax - m.ax) * ux + (o.ay - m.ay) * uy, t2 = (o.bx - m.ax) * ux + (o.by - m.ay) * uy;
        if (t1 > t2) [t1, t2] = [t2, t1];
        t1 = Math.max(0, t1); t2 = Math.min(L, t2);
        if (t2 - t1 > ctol) spans.push([t1, t2]);
      }
      spans.sort((x, y) => x[0] - y[0]);
      let sumLen = 0, end = -1;
      for (const [a, b] of spans) { if (b <= end) continue; sumLen += b - Math.max(a, end < 0 ? a : end); end = b; }
      lengths.set(m.k, sumLen);
      if (sumLen >= L - ctol * 2) full.push(m.k);
    }
    return { full, total: [...lengths.values()].reduce((n, v) => n + v, 0) };
  };
  const remStraight = straight(A, removed, offset), addStraight = straight(B, added, [0, 0]);
  const remCover = covered(remStraight, addStraight), addCover = covered(addStraight, remStraight);
  const resplit = { removed: remCover.full, added: addCover.full, overlapBefore: remCover.total, overlapAfter: addCover.total };

  return {
    before: A, after: B, unchanged, added, removed, resplit,
    vias: { unchanged: vSame, added: vAdded, removed: vRemoved },
    zones: zoneDiff(before, after, { tol, offset }),
    metrics: {
      before: { pieces: A.length, length: sum(A, A.map((_, k) => k)), vias: before.vias.length },
      after: { pieces: B.length, length: sum(B, B.map((_, k) => k)), vias: after.vias.length },
      addedLength: sum(B, added), removedLength: sum(A, removed), byLayer,
      // the same figures without copper that is only cut differently
      newCopperLength: Math.max(0, sum(B, added) - addCover.total), goneCopperLength: Math.max(0, sum(A, removed) - remCover.total), samePathLength: (remCover.total + addCover.total) / 2,
    },
    method: { tolerance_mm: tol, offset_mm: offset, comparesNets: nets, compares: 'segments and arcs: layer, width, end points (either order)' + (nets ? ', net' : ''), resplit: 'A straight piece counts as cut differently when pieces on the other side cover its whole length on the same line, layer and width' + (nets ? ' and net' : '') + '. Arcs are not examined for this', zones: 'Filled polygons are compared by layer, net and outline. Area is the sum of polygon areas, so overlapping fills count twice', notCompared: 'pads, text, graphics' },
  };
}

// Area of a closed polygon given as [[x, y], ...] (shoelace formula).
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}

// Zone fills of two files, per copper layer. A fill is "identical" when layer, net and every outline point agree
// (same order from any start, either direction). Fills are recomputed by KiCad whenever nearby copper moves, so
// a different outline is expected next to a change. It is reported, not interpreted.
export function zoneDiff(before, after, { tol = 0.001, offset = [0, 0] } = {}) {
  const key = (z, off) => {
    const pts = z.pts.map(([x, y]) => `${R(x + off[0], tol)},${R(y + off[1], tol)}`);
    if (pts.length > 1 && pts[0] === pts[pts.length - 1]) pts.pop();
    const canon = (list) => { let best = 0; for (let i = 1; i < list.length; i++) if (list[i] < list[best]) best = i; return list.slice(best).concat(list.slice(0, best)).join(' '); };
    const f = canon(pts), r = canon([...pts].reverse());
    return `${z.layer}|${z.net || ''}|${f < r ? f : r}`;
  };
  const layers = {};
  const row = (l) => layers[l] || (layers[l] = { before: { fills: 0, area: 0 }, after: { fills: 0, area: 0 }, identical: 0 });
  const pool = new Map();
  for (const z of before.zones) { const r = row(z.layer); r.before.fills++; r.before.area += polygonArea(z.pts); const k = key(z, offset); pool.set(k, (pool.get(k) || 0) + 1); }
  for (const z of after.zones) { const r = row(z.layer); r.after.fills++; r.after.area += polygonArea(z.pts); const k = key(z, [0, 0]); const n = pool.get(k) || 0; if (n > 0) { pool.set(k, n - 1); r.identical++; } }
  const total = { before: { fills: 0, area: 0 }, after: { fills: 0, area: 0 }, identical: 0 };
  for (const r of Object.values(layers)) { total.before.fills += r.before.fills; total.before.area += r.before.area; total.after.fills += r.after.fills; total.after.area += r.after.area; total.identical += r.identical; }
  return { layers, total, present: before.zones.length > 0 || after.zones.length > 0 };
}

// Offset to add to BEFORE coordinates. 'file': none. 'bbox-min': puts the minimum corners of the two boards'
// bounding boxes on top of each other. Neither proves the two files share an origin; the method is stated to the user.
export function alignmentOffset(before, after, mode = 'file') {
  if (mode !== 'bbox-min') return [0, 0];
  return [after.bbox[0] - before.bbox[0], after.bbox[1] - before.bbox[1]];
}

export function placementDelta(a, b) {
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return null;
  const dx = b.x - a.x, dy = b.y - a.y;
  const r = [a.rot, b.rot].every(Number.isFinite) ? (((b.rot - a.rot + 180) % 360 + 360) % 360) - 180 : null;
  return { dx, dy, distanceMm: Math.hypot(dx, dy), rotationDeg: r, sideChanged: a.side && b.side ? a.side !== b.side : null };
}

// Pairs footprints of two files. A pair is made only on evidence: the same source uuid, or a reference that is
// unique in both files with the same footprint name. Everything else is reported, never guessed.
// `manual` is a list of [beforeIndex, afterIndex] pairs chosen by the person.
export function matchComponents(before, after, { offset = [0, 0], manual = [] } = {}) {
  const list = (b) => b.footprints.map((fp, index) => ({ fp, index })).filter((e) => e.fp.pads.length);
  const A = list(before), B = list(after);
  const usedA = new Set(), usedB = new Set(), pairs = [];
  const pair = (a, b, method) => {
    usedA.add(a.index); usedB.add(b.index);
    pairs.push({ before: a.index, after: b.index, ref: b.fp.ref || a.fp.ref || null, method, delta: placementDelta({ x: a.fp.x + offset[0], y: a.fp.y + offset[1], rot: a.fp.rot || 0, side: a.fp.side }, { x: b.fp.x, y: b.fp.y, rot: b.fp.rot || 0, side: b.fp.side }) });
  };
  const byIndex = (L) => new Map(L.map((e) => [e.index, e]));
  const ia = byIndex(A), ib = byIndex(B);
  for (const [x, y] of manual) if (ia.has(x) && ib.has(y) && !usedA.has(x) && !usedB.has(y)) pair(ia.get(x), ib.get(y), 'manual');
  const group = (L, key) => { const m = new Map(); for (const e of L) { const k = key(e.fp); if (k) (m.get(k) || m.set(k, []).get(k)).push(e); } return m; };
  const ua = group(A, (f) => f.uuid), ub = group(B, (f) => f.uuid);
  for (const [k, la] of ua) { const lb = ub.get(k); if (lb && la.length === 1 && lb.length === 1 && !usedA.has(la[0].index) && !usedB.has(lb[0].index)) pair(la[0], lb[0], 'uuid'); }
  const ra = group(A.filter((e) => !usedA.has(e.index)), (f) => f.ref), rb = group(B.filter((e) => !usedB.has(e.index)), (f) => f.ref);
  const ambiguous = [];
  for (const [ref, la] of ra) {
    const lb = rb.get(ref);
    if (!lb) continue;
    if (la.length === 1 && lb.length === 1) {
      if (la[0].fp.name === lb[0].fp.name) pair(la[0], lb[0], 'reference+footprint');
      else ambiguous.push({ ref, reason: 'footprint-differs', before: [la[0].index], after: [lb[0].index] });
    } else ambiguous.push({ ref, reason: 'duplicate-reference', before: la.map((e) => e.index), after: lb.map((e) => e.index) });
  }
  const amb = new Set(ambiguous.flatMap((g) => [...g.before.map((i) => 'a' + i), ...g.after.map((i) => 'b' + i)]));
  return {
    pairs, ambiguous,
    removed: A.filter((e) => !usedA.has(e.index) && !amb.has('a' + e.index)).map((e) => e.index),
    added: B.filter((e) => !usedB.has(e.index) && !amb.has('b' + e.index)).map((e) => e.index),
    method: { offset_mm: offset, rule: 'same source uuid, or a reference unique in both files with the same footprint name' },
  };
}
