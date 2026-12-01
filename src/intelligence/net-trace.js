// Net Trace: how far along the drawn tracks every part of one net lies from the pads of one component.
//
// It walks the copper the file draws for the net: track segments and arcs joined where they touch, vias
// joining the layers they span, pads joining the tracks that end on them. Then it measures the shortest way
// along those tracks from the chosen component to everything else.
//
// What this is: connectivity and track length, both read from the geometry in the file.
// Filled copper zones stored in the file join whatever lies on them; inside a zone there is no track to
// follow, so the spread is drawn in a straight line from where the light entered and no track length is
// given for anything reached that way.
//
// What this is not: a signal path. A board file states no direction, no current, no voltage and no timing,
// so none is shown. Anything the drawn copper does not reach is reported as not reached, never guessed at.
import { padPosition } from '../../viz/GeometryAdapter.js';

const R = (v) => Math.round(v * 1000) / 1000;
const pkey = (x, y) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
const END = 1e-6; // a split closer to an end than this (as a fraction) is the end itself

// Length of the circular arc through three points, as KiCad stores arcs (start, mid, end).
export function arcLength(a, m, b) {
  const ax = a[0], ay = a[1], bx = m[0], by = m[1], cx = b[0], cy = b[1];
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const chord = Math.hypot(ax - bx, ay - by) + Math.hypot(bx - cx, by - cy);
  if (Math.abs(d) < 1e-9) return chord; // the three points are in line
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy);
  const ang = (p, q) => 2 * Math.asin(Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1]) / (2 * r)));
  return r * (ang(a, m) + ang(m, b));
}

// Nearest point of segment a-b to p: [fraction along a-b, distance].
function project(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return [t, Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t))];
}

// Is the point inside the pad's copper outline? Uses the pad's own size and rotation (rounded corners are
// treated as square, a difference far below a track width).
function insidePad(pad, x, y, slack) {
  const t = (pad.rot * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  const dx = x - pad.x, dy = y - pad.y;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  if (pad.round) return Math.hypot(lx, ly) <= pad.w / 2 + slack;
  return Math.abs(lx) <= pad.w / 2 + slack && Math.abs(ly) <= pad.h / 2 + slack;
}

// A filled zone outline with a grid over its edges, so "is this point on the copper" stays fast for
// outlines of tens of thousands of points. KiCad stores holes as slits in one outline, so the even-odd
// rule gives the copper.
function polygonIndex(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const n = pts.length, N = Math.max(1, Math.min(96, Math.ceil(Math.sqrt(n / 4))));
  const cw = (x1 - x0) / N || 1, ch = (y1 - y0) / N || 1;
  const col = (x) => Math.max(0, Math.min(N - 1, Math.floor((x - x0) / cw)));
  const row = (y) => Math.max(0, Math.min(N - 1, Math.floor((y - y0) / ch)));
  const cells = Array.from({ length: N * N }, () => []);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const c0 = col(Math.min(a[0], b[0])), c1 = col(Math.max(a[0], b[0])), r0 = row(Math.min(a[1], b[1])), r1 = row(Math.max(a[1], b[1]));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells[r * N + c].push(i);
  }
  const seen = new Uint32Array(n);
  let stamp = 0;
  const inside = (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    stamp++;
    let odd = false;
    const r = row(y);
    for (let c = col(x); c < N; c++) for (const i of cells[r * N + c]) {
      if (seen[i] === stamp) continue;
      seen[i] = stamp;
      const a = pts[i], b = pts[(i + 1) % n];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd;
    }
    return odd;
  };
  const edgeWithin = (x, y, reach) => {
    if (x < x0 - reach || x > x1 + reach || y < y0 - reach || y > y1 + reach) return false;
    stamp++;
    for (let r = row(y - reach); r <= row(y + reach); r++) for (let c = col(x - reach); c <= col(x + reach); c++) for (const i of cells[r * N + c]) {
      if (seen[i] === stamp) continue;
      seen[i] = stamp;
      if (project([x, y], pts[i], pts[(i + 1) % n])[1] <= reach) return true;
    }
    return false;
  };
  // On the copper: the point is inside the outline, or the outline comes within `reach` of it.
  return { touches: (x, y, reach) => inside(x, y) || edgeWithin(x, y, reach), box: [x0, y0, x1, y1] };
}

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(d, n) {
    const a = this.a; let i = a.length; a.push([d, n]);
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

/**
 * @param board   parsed board (src/core.js)
 * @param net     net name
 * @param fromRef reference of the component to measure from; every pad it has on the net is a start
 * Pieces, vias and pads come back in the same order as netMembers() in viz/GeometryAdapter.js.
 */
export function traceNet(board, net, fromRef) {
  const layers = board.copper && board.copper.length ? board.copper : ['F.Cu', 'B.Cu'];
  const layerIndex = new Map(layers.map((n, i) => [n, i]));
  const span = (names) => {
    if (!names || names.length < 2) return layers;
    const i = names.map((n) => layerIndex.get(n)).filter((n) => n !== undefined);
    if (i.length < 2) return layers;
    return layers.slice(Math.min(...i), Math.max(...i) + 1);
  };

  const pieces = [];
  for (const s of board.segs) if (s.net === net) pieces.push({ kind: 'segment', a: s.a, b: s.b, w: s.w, layer: s.layer, uuid: s.uuid || '', length: Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), cuts: [0, 1] });
  for (const s of board.arcs) if (s.net === net) pieces.push({ kind: 'arc', a: s.a, m: s.m, b: s.b, w: s.w, layer: s.layer, uuid: s.uuid || '', length: arcLength(s.a, s.m, s.b), cuts: [0, 1] });
  const vias = board.vias.filter((v) => v.net === net).map((v) => ({ x: v.x, y: v.y, r: v.size / 2, layers: span(v.layers) }));
  const pads = [];
  for (const fp of board.footprints) for (const p of fp.pads) {
    if (p.net !== net) continue;
    const [x, y] = padPosition(fp, p);
    const on = p.front && p.back ? layers : p.back ? ['B.Cu'] : ['F.Cu'];
    // The renderer draws a pad inside its footprint with rotate(-(pad - footprint)) after rotate(-footprint),
    // so the pad's angle on the board is minus the angle written on the pad.
    pads.push({ ref: fp.ref, num: p.num, x, y, w: p.w, h: p.h, r: Math.max(p.w, p.h) / 2, rot: -(p.rot || 0), round: p.shape === 'circle', layers: on, source: fp.ref === fromRef });
  }

  const zones = (board.zones || []).filter((z) => z.net === net && z.pts && z.pts.length > 2).map((z) => ({ layer: z.layer, pts: z.pts, members: [] }));

  /* ----- nodes ----- */
  const ids = new Map(), adj = [];
  const node = (k) => { let i = ids.get(k); if (i === undefined) { i = adj.length; ids.set(k, i); adj.push([]); } return i; };
  const link = (u, v, w, piece, f0, f1) => { if (u === v && !w) return; adj[u].push({ to: v, w, piece, f0, f1 }); adj[v].push({ to: u, w, piece, f0: f1, f1: f0 }); };
  const at = (piece, f) => {
    const p = pieces[piece];
    if (f <= END) return node(`${p.layer}|${pkey(p.a[0], p.a[1])}`);
    if (f >= 1 - END) return node(`${p.layer}|${pkey(p.b[0], p.b[1])}`);
    return node(`${piece}@${Math.round(f * 1e6)}`);
  };

  // Where things touch a piece. Each entry: [piece, fraction, node of the thing that touches].
  const touches = [];
  const byLayer = new Map();
  pieces.forEach((p, i) => { (byLayer.get(p.layer) || byLayer.set(p.layer, []).get(p.layer)).push(i); });
  const box = (p, m) => [Math.min(p.a[0], p.b[0]) - m, Math.min(p.a[1], p.b[1]) - m, Math.max(p.a[0], p.b[0]) + m, Math.max(p.a[1], p.b[1]) + m];
  for (const p of pieces) p.box = box(p, p.w / 2 + 0.002);

  // Track ends that land on another track of the same layer (a T junction, or ends a hair apart).
  for (const [, list] of byLayer) {
    for (const qi of list) {
      const q = pieces[qi];
      for (const [end, f] of [[q.a, 0], [q.b, 1]]) {
        const me = at(qi, f);
        for (const pi of list) {
          if (pi === qi) continue;
          const p = pieces[pi];
          if (end[0] < p.box[0] || end[0] > p.box[2] || end[1] < p.box[1] || end[1] > p.box[3]) continue;
          if (p.kind === 'arc') {
            // Arcs join at their ends only.
            for (const [pe, pf] of [[p.a, 0], [p.b, 1]]) if (Math.hypot(end[0] - pe[0], end[1] - pe[1]) <= p.w / 2 + 0.001) touches.push([pi, pf, me]);
            continue;
          }
          const [t, d] = project(end, p.a, p.b);
          if (d <= p.w / 2 + 0.001) touches.push([pi, t, me]);
        }
      }
    }
  }

  // Vias and pads: a track joins one when its end lies on the copper, or when it runs across it.
  const things = [
    ...vias.map((v, i) => ({ id: node(`via#${i}`), x: v.x, y: v.y, layers: v.layers, hit: (x, y) => Math.hypot(x - v.x, y - v.y) <= v.r + 0.001, reach: v.r })),
    ...pads.map((p, i) => ({ id: node(`pad#${i}`), x: p.x, y: p.y, layers: p.layers, hit: (x, y) => insidePad(p, x, y, 0.001), reach: Math.hypot(p.w, p.h) / 2 })),
  ];
  for (const th of things) {
    for (const layer of th.layers) {
      for (const pi of byLayer.get(layer) || []) {
        const p = pieces[pi], m = th.reach;
        if (th.x < p.box[0] - m || th.x > p.box[2] + m || th.y < p.box[1] - m || th.y > p.box[3] + m) continue;
        let joined = false;
        for (const [e, f] of [[p.a, 0], [p.b, 1]]) if (th.hit(e[0], e[1])) { touches.push([pi, f, th.id]); joined = true; }
        if (joined || p.kind === 'arc') continue;
        const [t] = project([th.x, th.y], p.a, p.b);
        const x = p.a[0] + (p.b[0] - p.a[0]) * t, y = p.a[1] + (p.b[1] - p.a[1]) * t;
        if (th.hit(x, y)) touches.push([pi, t, th.id]);
      }
    }
  }
  // A via joins the pads it sits in, and pads of the same component position stay separate unless copper joins them.
  vias.forEach((v, vi) => pads.forEach((p, pj) => {
    if (p.layers.some((l) => v.layers.includes(l)) && insidePad(p, v.x, v.y, 0.001)) link(ids.get(`via#${vi}`), ids.get(`pad#${pj}`), 0, -1, 0, 0);
  }));

  // Filled zones: a via, a pad or a track end that lies on the fill is joined by it.
  const posOf = new Map();
  zones.forEach((z, zi) => {
    const zid = node(`zone#${zi}`), idx = polygonIndex(z.pts);
    const join = (id, x, y) => { if (!z.members.some((m) => m.id === id)) { z.members.push({ id, x, y }); posOf.set(id, [x, y]); } };
    vias.forEach((v, i) => { if (v.layers.includes(z.layer) && idx.touches(v.x, v.y, v.r)) join(ids.get(`via#${i}`), v.x, v.y); });
    pads.forEach((p, i) => { if (p.layers.includes(z.layer) && idx.touches(p.x, p.y, Math.min(p.w, p.h) / 2)) join(ids.get(`pad#${i}`), p.x, p.y); });
    for (const pi of byLayer.get(z.layer) || []) {
      const p = pieces[pi];
      if (p.box[2] < idx.box[0] || p.box[0] > idx.box[2] || p.box[3] < idx.box[1] || p.box[1] > idx.box[3]) continue;
      for (const [e, f] of [[p.a, 0], [p.b, 1]]) if (idx.touches(e[0], e[1], p.w / 2)) join(at(pi, f), e[0], e[1]);
    }
    z.id = zid;
  });
  const zoneOf = new Map(zones.map((z) => [z.id, z]));
  const zonesAt = new Map(); // node -> zones it lies on
  for (const z of zones) for (const m of z.members) (zonesAt.get(m.id) || zonesAt.set(m.id, []).get(m.id)).push({ z, x: m.x, y: m.y });

  for (const [pi, f, other] of touches) {
    const p = pieces[pi];
    const ff = f <= END ? 0 : f >= 1 - END ? 1 : f;
    if (ff > 0 && ff < 1) p.cuts.push(ff);
    link(at(pi, ff), other, 0, -1, 0, 0);
  }
  pieces.forEach((p, i) => {
    p.cuts = [...new Set(p.cuts.map((f) => Math.round(f * 1e6) / 1e6))].sort((x, y) => x - y);
    for (let k = 0; k + 1 < p.cuts.length; k++) link(at(i, p.cuts[k]), at(i, p.cuts[k + 1]), p.length * (p.cuts[k + 1] - p.cuts[k]), i, p.cuts[k], p.cuts[k + 1]);
  });

  /* ----- shortest way along the tracks ----- */
  const dist = new Array(adj.length).fill(Infinity);
  const overZone = new Array(adj.length).fill(false); // the shortest way here crosses a zone
  const entry = new Map();                              // zone node -> point where the light enters it
  const heap = new Heap();
  pads.forEach((p, i) => { if (p.source) { const n = ids.get(`pad#${i}`); dist[n] = 0; heap.push(0, n); } });
  const relax = (to, nd, zone) => { if (nd < dist[to] - 1e-12) { dist[to] = nd; overZone[to] = zone; heap.push(nd, to); return true; } return false; };
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > dist[u]) continue;
    const z = zoneOf.get(u);
    if (z) {
      const [ex, ey] = entry.get(u);
      for (const m of z.members) relax(m.id, d + Math.hypot(m.x - ex, m.y - ey), true);
      continue;
    }
    for (const e of adj[u]) relax(e.to, d + e.w, overZone[u]);
    for (const on of zonesAt.get(u) || []) if (relax(on.z.id, d, overZone[u])) entry.set(on.z.id, [on.x, on.y]);
  }

  /* ----- result ----- */
  let total = 0, reachedLength = 0, reachedPieces = 0, spanCount = 0;
  const outPieces = pieces.map((p, i) => {
    const spans = [];
    for (let k = 0; k + 1 < p.cuts.length; k++) {
      const f0 = p.cuts[k], f1 = p.cuts[k + 1], len = p.length * (f1 - f0);
      const d0 = dist[at(i, f0)], d1 = dist[at(i, f1)];
      if (d0 === Infinity && d1 === Infinity) continue;
      if (Math.abs(d0 - d1) >= len - 1e-9) {
        // The light enters at the nearer end and runs the whole stretch.
        if (d0 <= d1) spans.push({ f0, f1, start: d0, end: d0 + len });
        else spans.push({ f0: f1, f1: f0, start: d1, end: d1 + len });
      } else {
        // Reached from both ends: the two fronts meet inside the stretch.
        const x = (len + d1 - d0) / 2, fm = f0 + (f1 - f0) * (x / len);
        spans.push({ f0, f1: fm, start: d0, end: d0 + x });
        spans.push({ f0: f1, f1: fm, start: d1, end: d1 + (len - x) });
      }
    }
    const covered = spans.reduce((n, s) => n + Math.abs(s.f1 - s.f0), 0);
    const reached = covered > 1 - 1e-6;
    if (reached) { reachedPieces++; reachedLength += p.length; }
    spanCount += spans.length;
    for (const s of spans) total = Math.max(total, s.end);
    return {
      kind: p.kind, layer: p.layer, w: R(p.w), uuid: p.uuid, length: R(p.length), reached,
      spans: spans.map((s) => ({ f0: R(s.f0 * 1000) / 1000, f1: R(s.f1 * 1000) / 1000, start: R(s.start), end: R(s.end) })),
    };
  });
  const arrive = (k) => { const d = dist[ids.get(k)]; return d === Infinity ? null : R(d); };
  const crossed = (k) => overZone[ids.get(k)];
  const outVias = vias.map((v, i) => ({ x: R(v.x), y: R(v.y), r: R(v.r), at: arrive(`via#${i}`), overZone: crossed(`via#${i}`) }));
  const outPads = pads.map((p, i) => ({ ref: p.ref, num: p.num, x: R(p.x), y: R(p.y), r: R(p.r), source: p.source, at: arrive(`pad#${i}`), overZone: crossed(`pad#${i}`) }));
  for (const t of [...outVias, ...outPads]) if (t.at !== null) total = Math.max(total, t.at);
  // A zone is drawn spreading from its entry point until the light has passed its farthest corner.
  const outZones = zones.map((z) => {
    const d = dist[z.id];
    if (d === Infinity) return { layer: z.layer, at: null, entry: null, radius: 0, joins: z.members.length };
    const [ex, ey] = entry.get(z.id);
    let radius = 0;
    for (const p of z.pts) { const r = Math.hypot(p[0] - ex, p[1] - ey); if (r > radius) radius = r; }
    total = Math.max(total, d + radius);
    return { layer: z.layer, at: R(d), entry: [R(ex), R(ey)], radius: R(radius), joins: z.members.length };
  });

  let farthest = null;
  // Track length is only stated where the whole way is along tracks.
  for (const p of outPads) if (p.at !== null && !p.source && !p.overZone && (!farthest || p.at > farthest.at)) farthest = { ref: p.ref, num: p.num, at: p.at };
  const missedPads = outPads.filter((p) => p.at === null);

  return {
    net, from: fromRef || null,
    pieces: outPieces, vias: outVias, pads: outPads, zones: outZones,
    total: R(total),
    counts: {
      pieces: pieces.length, reachedPieces, spans: spanCount,
      vias: vias.length, reachedVias: outVias.filter((v) => v.at !== null).length,
      pads: pads.length, reachedPads: outPads.length - missedPads.length, sources: outPads.filter((p) => p.source).length,
      reachedLength: R(reachedLength), length: R(pieces.reduce((n, p) => n + p.length, 0)),
      zones: zones.length, reachedZones: outZones.filter((z) => z.at !== null).length,
      padsOverZone: outPads.filter((p) => p.at !== null && p.overZone).length,
    },
    farthest,
    unreached: { pads: missedPads.map((p) => ({ ref: p.ref, num: p.num })), pieces: pieces.length - reachedPieces, vias: vias.length - outVias.filter((v) => v.at !== null).length },
    limits: ['track-centre-lines', 'pad-and-via-copper-adds-no-length', 'zone-spread-is-straight-line', 'no-direction-no-current'],
  };
}
