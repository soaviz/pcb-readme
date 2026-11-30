// GeometryAdapter: turns the parsed board model (src/core.js) into the shapes the visual layer needs.
// Pure functions, no DOM, no dependency. Everything returned here comes from the board file.
// Nothing is inferred: no voltage, no current direction, no signal timing, no component function.

const R = (v) => Math.round(v * 1000) / 1000;
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

// KiCad stores pad positions relative to the footprint. The renderer places a footprint with
// translate(x y) rotate(-rot), so the same transform is applied here.
export function padPosition(fp, pad) {
  const t = (-(fp.rot || 0) * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  return [fp.x + pad.x * c - pad.y * s, fp.y + pad.x * s + pad.y * c];
}

// Bounding box of a component in board millimetres, from its pads.
export function componentBox(fp) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of fp.pads) {
    const [x, y] = padPosition(fp, p);
    const m = Math.max(p.w, p.h) / 2;
    x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m);
  }
  if (x0 === Infinity) { x0 = x1 = fp.x; y0 = y1 = fp.y; }
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

// Components that have pads, in natural reference order (C1, C2, C10 ...).
export function components(board) {
  const out = [];
  for (let index = 0; index < board.footprints.length; index++) {
    const fp = board.footprints[index];
    if (!fp.pads.length || !fp.ref) continue;
    const nets = [...new Set(fp.pads.map((p) => p.net).filter((n) => n && n !== '0'))].sort(natural);
    out.push({
      ref: fp.ref, value: fp.val || '', footprint: fp.name || '', side: fp.side === 'B' ? 'B' : 'F',
      pads: fp.pads.length, unconnected: fp.pads.filter((p) => !p.net).length, nets, box: componentBox(fp), fp, index,
    });
  }
  return out.sort((a, b) => natural(a.ref, b.ref));
}

// The components with the most pads. Used to choose where an automatic tour stops; a count, not a judgement.
export function tourStops(board, n = 3) {
  return components(board).sort((a, b) => b.pads - a.pads || natural(a.ref, b.ref)).slice(0, n);
}

// Everything the board file attaches to one net.
export function netMembers(board, net) {
  const segs = board.segs.filter((s) => s.net === net);
  const arcs = board.arcs.filter((s) => s.net === net);
  const vias = board.vias.filter((v) => v.net === net);
  const pads = [];
  for (const fp of board.footprints) {
    for (const p of fp.pads) {
      if (p.net !== net) continue;
      const [x, y] = padPosition(fp, p);
      pads.push({ ref: fp.ref, num: p.num, x, y, r: Math.max(p.w, p.h) / 2 });
    }
  }
  return { segs, arcs, vias, pads };
}

const key = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;

// Net Pulse geometry. Each track piece, via and pad of the net gets an `order`: how many track pieces
// away it is from the chosen component, walking along drawn copper. It is a distance along the drawing,
// used only to stagger a reveal. It is not a signal path and says nothing about current or timing.
export function netWave(board, net, fromRef) {
  const m = netMembers(board, net);
  const pieces = [
    ...m.segs.map((s) => ({ a: s.a, b: s.b, w: s.w, layer: s.layer, d: `M${R(s.a[0])} ${R(s.a[1])}L${R(s.b[0])} ${R(s.b[1])}` })),
    ...m.arcs.map((s) => ({ a: s.a, b: s.b, w: s.w, layer: s.layer, d: `M${R(s.a[0])} ${R(s.a[1])}L${R(s.m[0])} ${R(s.m[1])}L${R(s.b[0])} ${R(s.b[1])}` })),
  ];
  const at = new Map(); // point -> pieces touching it
  for (const p of pieces) for (const e of [p.a, p.b]) { const k = key(e); (at.get(k) || at.set(k, []).get(k)).push(p); }

  const dist = new Map();
  let frontier = [];
  const starts = m.pads.filter((p) => p.ref === fromRef);
  for (const pad of starts) {
    let best = null, bestD = Infinity;
    for (const p of pieces) for (const e of [p.a, p.b]) {
      const d = Math.hypot(e[0] - pad.x, e[1] - pad.y);
      if (d <= pad.r + 0.05) { const k = key(e); if (!dist.has(k)) { dist.set(k, 0); frontier.push(k); } }
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best && !frontier.length) { const k = key(best); dist.set(k, 0); frontier.push(k); }
  }
  let depth = 0;
  while (frontier.length) {
    const next = [];
    for (const k of frontier) for (const p of at.get(k) || []) {
      if (p.order !== undefined) continue;
      p.order = depth;
      for (const e of [p.a, p.b]) { const k2 = key(e); if (!dist.has(k2)) { dist.set(k2, depth + 1); next.push(k2); } }
    }
    frontier = next; depth++;
  }
  const maxOrder = Math.max(0, ...pieces.map((p) => p.order ?? 0));
  const tail = starts.length ? maxOrder + 1 : 0;
  let reached = 0;
  for (const p of pieces) { if (p.order === undefined) p.order = tail; else reached++; }
  const orderAt = (x, y) => { const d = dist.get(key([x, y])); return d === undefined ? tail : Math.min(d, tail); };

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const p of pieces) { grow(p.a[0], p.a[1]); grow(p.b[0], p.b[1]); }
  for (const v of m.vias) grow(v.x, v.y, v.size / 2);
  for (const p of m.pads) grow(p.x, p.y, p.r);

  return {
    net, from: fromRef || null,
    pieces: pieces.map((p) => ({ d: p.d, w: R(p.w), layer: p.layer, order: p.order })),
    vias: m.vias.map((v) => ({ x: R(v.x), y: R(v.y), r: R(v.size / 2), order: orderAt(v.x, v.y) })),
    pads: m.pads.map((p) => ({ x: R(p.x), y: R(p.y), r: R(p.r), ref: p.ref, num: p.num, order: p.ref === fromRef ? 0 : tail })),
    maxOrder: tail,
    counts: { tracks: pieces.length, reached, vias: m.vias.length, pads: m.pads.length, components: new Set(m.pads.map((p) => p.ref)).size },
    box: x0 === Infinity ? null : { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 },
  };
}

// Copper layers in stack order with the track totals the parser measured on each.
export function layerPlanes(board) {
  return board.copper.map((name, i) => {
    const info = (board.layerInfo || []).find((l) => l.name === name) || {};
    const per = (board.perLayer && board.perLayer.get(name)) || { segments: 0, length: 0 };
    return {
      name, type: info.type || '', index: i, outer: name === 'F.Cu' ? 'F' : name === 'B.Cu' ? 'B' : null,
      segments: per.segments, length: Math.round(per.length * 10) / 10,
      zones: board.zones.filter((z) => z.layer === name).length,
    };
  });
}

// A viewBox that frames `box` with breathing room. `aspect` is the width / height of the element that shows
// the drawing, so the framed area fills it. `mirrorSum` is x0 + x1 of the board when the back side is shown
// (the renderer mirrors it).
export function frameBox(box, { aspect = 1, pad = 2.2, min = 8, mirrorSum = null } = {}) {
  let w = Math.max(box.w * pad, min), h = Math.max(box.h * pad, min);
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  const cx = mirrorSum === null ? box.cx : mirrorSum - box.cx;
  return [cx - w / 2, box.cy - h / 2, w, h];
}
