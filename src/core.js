// pcb-readme core: KiCad .kicad_pcb -> board model -> SVG, stats, BOM, README.
// Runs unchanged in the browser and in Node. No dependencies.

export const VERSION = '0.2.0';

const R = (v) => Math.round(v * 1000) / 1000;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- S-expression parser ---------- */
export function parseSexpr(src) {
  let i = 0;
  const n = src.length;
  const stack = [];
  let cur = null;
  let root = null;
  while (i < n) {
    const ch = src[i];
    if (ch === '(') {
      const l = [];
      if (cur) cur.push(l);
      stack.push(cur);
      cur = l;
      if (!root) root = l;
      i++;
    } else if (ch === ')') {
      cur = stack.pop();
      i++;
      if (!cur && root) break;
    } else if (ch === '"') {
      let j = i + 1;
      let s = '';
      let start = j;
      while (j < n && src[j] !== '"') {
        if (src[j] === '\\') {
          s += src.slice(start, j);
          j++;
          s += src[j] === 'n' ? '\n' : src[j];
          start = j + 1;
        }
        j++;
      }
      s += src.slice(start, j);
      if (cur) cur.push(s);
      i = j + 1;
    } else if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') {
      i++;
    } else {
      let j = i;
      while (j < n) {
        const c = src[j];
        if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '(' || c === ')') break;
        j++;
      }
      if (cur) cur.push(src.slice(i, j));
      i = j;
    }
  }
  return root;
}

const kid = (l, name) => {
  for (const x of l) if (Array.isArray(x) && x[0] === name) return x;
  return null;
};
const kids = (l, name) => l.filter((x) => Array.isArray(x) && x[0] === name);
const f = (x) => {
  const v = parseFloat(x);
  return Number.isFinite(v) ? v : 0;
};
const xy = (l, name) => {
  const k = kid(l, name);
  return k ? [f(k[1]), f(k[2])] : null;
};
const layerOf = (l) => {
  const k = kid(l, 'layer');
  return k ? k[1] : '';
};
function strokeW(l, def = 0.12) {
  const w = kid(l, 'width');
  if (w) return f(w[1]) || def;
  const s = kid(l, 'stroke');
  if (s) {
    const sw = kid(s, 'width');
    if (sw) return f(sw[1]) || def;
  }
  return def;
}
function isFilled(l, def = false) {
  const k = kid(l, 'fill');
  if (!k) return def;
  const v = Array.isArray(k[1]) ? k[1][1] : k[1];
  return v === 'solid' || v === 'yes';
}

/* ---------- geometry ---------- */
// Arc through three points -> centre, radius, start angle, signed sweep (y-down coordinates).
function arcGeom(a, m, b) {
  const [x1, y1] = a, [x2, y2] = m, [x3, y3] = b;
  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  if (Math.abs(d) < 1e-9) return null;
  const s1 = x1 * x1 + y1 * y1, s2 = x2 * x2 + y2 * y2, s3 = x3 * x3 + y3 * y3;
  const cx = (s1 * (y2 - y3) + s2 * (y3 - y1) + s3 * (y1 - y2)) / d;
  const cy = (s1 * (x3 - x2) + s2 * (x1 - x3) + s3 * (x2 - x1)) / d;
  const r = Math.hypot(x1 - cx, y1 - cy);
  const cw = (x2 - x1) * (y3 - y2) - (y2 - y1) * (x3 - x2) > 0;
  const a0 = Math.atan2(y1 - cy, x1 - cx);
  const a1 = Math.atan2(y3 - cy, x3 - cx);
  let sweep = a1 - a0;
  const TAU = Math.PI * 2;
  if (cw) { while (sweep <= 1e-9) sweep += TAU; } else { while (sweep >= -1e-9) sweep -= TAU; }
  return { cx, cy, r, a0, sweep, cw };
}
function arcTo(a, m, b) {
  const g = arcGeom(a, m, b);
  if (!g) return `L${R(b[0])} ${R(b[1])}`;
  return `A${R(g.r)} ${R(g.r)} 0 ${Math.abs(g.sweep) > Math.PI ? 1 : 0} ${g.cw ? 1 : 0} ${R(b[0])} ${R(b[1])}`;
}
function arcLen(a, m, b) {
  const g = arcGeom(a, m, b);
  return g ? g.r * Math.abs(g.sweep) : Math.hypot(b[0] - a[0], b[1] - a[1]);
}
function arcPoints(a, m, b, n = 12) {
  const g = arcGeom(a, m, b);
  if (!g) return [a, b];
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = g.a0 + (g.sweep * i) / n;
    pts.push([g.cx + g.r * Math.cos(t), g.cy + g.r * Math.sin(t)]);
  }
  return pts;
}
// KiCad rotates counter-clockwise on screen with Y pointing down.
function rot(p, deg) {
  if (!deg) return p;
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c];
}

/* ---------- element readers ---------- */
function gfx(l) {
  const t = l[0].replace(/^(gr|fp)_/, '');
  const layer = layerOf(l);
  const w = strokeW(l);
  if (t === 'line') {
    const a = xy(l, 'start'), b = xy(l, 'end');
    return a && b ? { t, a, b, w, layer } : null;
  }
  if (t === 'rect') {
    const a = xy(l, 'start'), b = xy(l, 'end');
    return a && b ? { t, a, b, w, layer, fill: isFilled(l) } : null;
  }
  if (t === 'circle') {
    const c = xy(l, 'center'), e = xy(l, 'end');
    return c && e ? { t, c, r: Math.hypot(e[0] - c[0], e[1] - c[1]), w, layer, fill: isFilled(l) } : null;
  }
  if (t === 'arc') {
    let a = xy(l, 'start'), m = xy(l, 'mid'), b = xy(l, 'end');
    const ang = kid(l, 'angle');
    if (!m && ang && a && b) {
      // legacy form: start = centre, end = first point, angle = clockwise sweep
      const c = a, th = (f(ang[1]) * Math.PI) / 180;
      const turn = (p, q) => [c[0] + (p[0] - c[0]) * Math.cos(q) - (p[1] - c[1]) * Math.sin(q), c[1] + (p[0] - c[0]) * Math.sin(q) + (p[1] - c[1]) * Math.cos(q)];
      a = b;
      m = turn(b, th / 2);
      b = turn(b, th);
    }
    return a && m && b ? { t, a, m, b, w, layer } : null;
  }
  if (t === 'poly') {
    const p = kid(l, 'pts');
    if (!p) return null;
    const pts = kids(p, 'xy').map((q) => [f(q[1]), f(q[2])]);
    return pts.length > 2 ? { t, pts, w, layer, fill: isFilled(l, true) } : null;
  }
  return null;
}

function textOf(l, content) {
  const at = kid(l, 'at');
  const layer = layerOf(l);
  if (!at || !layer || !content || content.includes('${')) return null;
  const eff = kid(l, 'effects');
  const hide = kid(l, 'hide');
  const hidden = l.includes('hide') || (hide && hide[1] !== 'no') || (eff && (eff.includes('hide') || kid(eff, 'hide')));
  if (hidden) return null;
  const font = eff ? kid(eff, 'font') : null;
  const size = font ? kid(font, 'size') : null;
  const just = eff ? kid(eff, 'justify') : null;
  return {
    s: content.replace(/~\{([^}]*)\}/g, '$1'), x: f(at[1]), y: f(at[2]), rot: f(at[3]), layer,
    h: size ? f(size[1]) || 1 : 1,
    mirror: !!(just && just.includes('mirror')),
    anchor: just && just.includes('left') ? 'start' : just && just.includes('right') ? 'end' : 'middle',
  };
}

function readPad(l) {
  const at = kid(l, 'at') || [];
  const size = kid(l, 'size') || [];
  const dr = kid(l, 'drill');
  let drill = 0, drill2 = 0;
  if (dr) {
    if (dr[1] === 'oval') { drill = f(dr[2]); drill2 = f(dr[3]) || drill; } else { drill = f(dr[1]); drill2 = drill; }
  }
  const cu = (kid(l, 'layers') || []).slice(1).filter((x) => /Cu$/.test(x));
  const both = cu.some((x) => x === '*.Cu' || x === 'F&B.Cu');
  const rr = kid(l, 'roundrect_rratio');
  const net = kid(l, 'net');
  return {
    num: l[1], type: l[2], shape: l[3],
    x: f(at[1]), y: f(at[2]), rot: f(at[3]), w: f(size[1]), h: f(size[2]) || f(size[1]),
    drill, drill2,
    front: both || cu.includes('F.Cu'), back: both || cu.includes('B.Cu'),
    rr: rr ? f(rr[1]) : 0.25,
    net: net ? (net[2] ?? net[1] ?? '') : '',
    netRaw: net ? net.slice(1).map(String) : null,
  };
}

// Identifier the file itself gives an object: (uuid ...) in KiCad 6 and later, (tstamp ...) before that.
const sourceId = (l) => { const u = kid(l, 'uuid') || kid(l, 'tstamp'); return u && u[1] ? String(u[1]) : null; };

function readFootprint(l) {
  const at = kid(l, 'at') || [];
  const layer = layerOf(l);
  const fp = {
    name: typeof l[1] === 'string' ? l[1] : '',
    x: f(at[1]), y: f(at[2]), rot: f(at[3]),
    side: layer.startsWith('B') ? 'B' : 'F',
    ref: '', val: '', pads: [], g: [], texts: [], attr: [],
    uuid: sourceId(l),
  };
  const pendingTexts = [];
  for (const c of l) {
    if (!Array.isArray(c)) continue;
    const k = c[0];
    if (k === 'fp_text') {
      if (c[1] === 'reference') fp.ref = c[2];
      else if (c[1] === 'value') fp.val = c[2];
      if (c[1] !== 'value') pendingTexts.push(c);
    } else if (k === 'property') {
      if (c[1] === 'Reference') fp.ref = c[2];
      else if (c[1] === 'Value') fp.val = c[2];
      if (c[1] === 'Reference') {
        const t = textOf(c, c[2]);
        if (t && /SilkS$|Silkscreen$/.test(t.layer)) { t.kind = 'reference'; fp.texts.push(t); }
      }
    } else if (k === 'pad') {
      fp.pads.push(readPad(c));
    } else if (k === 'attr') {
      fp.attr = c.slice(1);
    } else if (/^fp_(line|rect|circle|arc|poly)$/.test(k)) {
      const g = gfx(c);
      if (g) fp.g.push(g);
    }
  }
  for (const c of pendingTexts) {
    const str = String(c[2] ?? '').replace(/\$\{REFERENCE\}|%R/g, fp.ref).replace(/\$\{VALUE\}|%V/g, fp.val);
    const t = textOf(c, str);
    if (t && /SilkS$|Silkscreen$/.test(t.layer)) fp.texts.push(t);
  }
  return fp;
}

/* ---------- board model ---------- */
// Readers for other formats register here (see eagle.js). Each gets the text first and returns a board or null.
const otherReaders = [];
export function registerReader(fn) { if (!otherReaders.includes(fn)) otherReaders.push(fn); }

export function loadBoard(text, meta = {}) {
  for (const read of otherReaders) { const other = read(text, meta); if (other) return other; }
  const root = parseSexpr(text);
  if (!root || root[0] !== 'kicad_pcb') throw new Error(otherReaders.length ? 'This is not a board file this tool can read (KiCad .kicad_pcb or Eagle .brd in XML form).' : 'This is not a KiCad board file (.kicad_pcb).');
  const b = {
    title: meta.title || '', source: meta.source || '', version: (kid(root, 'version') || [])[1] || '',
    generator: (kid(root, 'generator') || [])[1] || '',
    copper: [], footprints: [], segs: [], arcs: [], vias: [], g: [], texts: [], zones: [], nets: new Set(),
  };
  // Board-level text variables: (property "NAME" "value") at the top level. A title block may refer to them as ${NAME}.
  b.properties = [];
  for (const c of root) if (Array.isArray(c) && c[0] === 'property' && typeof c[1] === 'string') b.properties.push({ name: c[1], value: String(c[2] ?? '') });
  const vars = new Map(b.properties.map((p) => [p.name.toUpperCase(), p.value]));
  // Only variables the file itself defines are filled in. Anything else stays as written.
  const fill = (v) => String(v ?? '').replace(/\$\{([^}]+)\}/g, (m, k) => (vars.has(k.toUpperCase()) ? vars.get(k.toUpperCase()) : m));
  b.comments = [];
  const tb = kid(root, 'title_block');
  if (tb) {
    const t = kid(tb, 'title');
    const title = t && t[1] ? fill(t[1]) : '';
    if (title && !b.title && !title.includes('${')) b.title = title;
    b.rev = fill((kid(tb, 'rev') || [])[1] || '');
    b.company = fill((kid(tb, 'company') || [])[1] || '');
    b.date = fill((kid(tb, 'date') || [])[1] || '');
    for (const c of tb) if (Array.isArray(c) && c[0] === 'comment' && c[2] != null && String(c[2]) !== '') b.comments.push({ n: Number(c[1]), raw: String(c[2]), text: fill(c[2]) });
  }
  const lay = kid(root, 'layers');
  b.layerInfo = [];
  if (lay) for (const e of lay.slice(1)) if (Array.isArray(e) && /\.Cu$/.test(e[1])) { b.copper.push(e[1]); b.layerInfo.push({ name: e[1], type: e[2] || '' }); }
  const gen = kid(root, 'general');
  const th = gen ? kid(gen, 'thickness') : null;
  b.thickness = th ? f(th[1]) : null;

  // Tracks and vias name their net by number (KiCad 5 to 8) or by name (newer files). Both resolve to the name.
  const netIds = new Map();
  const netRef = (l) => { const n = kid(l, 'net'); return n ? String(n[1] ?? '') : ''; };
  const netRaw = (l) => { const n = kid(l, 'net'); return n ? n.slice(1).map(String) : null; };
  for (const c of root) {
    if (!Array.isArray(c)) continue;
    const k = c[0];
    if (k === 'footprint' || k === 'module') b.footprints.push(readFootprint(c));
    else if (k === 'segment') {
      const a = xy(c, 'start'), e = xy(c, 'end');
      if (a && e) b.segs.push({ a, b: e, w: strokeW(c, 0.2), layer: layerOf(c), net: netRef(c), netRaw: netRaw(c), uuid: sourceId(c), widthDefault: !kid(c, 'width') });
    } else if (k === 'arc') {
      const a = xy(c, 'start'), m = xy(c, 'mid'), e = xy(c, 'end');
      if (a && m && e) b.arcs.push({ a, m, b: e, w: strokeW(c, 0.2), layer: layerOf(c), net: netRef(c), netRaw: netRaw(c), uuid: sourceId(c), widthDefault: !kid(c, 'width') });
    } else if (k === 'via') {
      const at = kid(c, 'at') || [];
      const vl = (kid(c, 'layers') || []).slice(1).filter((x) => typeof x === 'string');
      const vt = kid(c, 'type');
      b.vias.push({
        x: f(at[1]), y: f(at[2]), size: f((kid(c, 'size') || [])[1]) || 0.6, drill: f((kid(c, 'drill') || [])[1]) || 0.3, net: netRef(c),
        netRaw: netRaw(c), uuid: sourceId(c), sizeDefault: !kid(c, 'size'), drillDefault: !kid(c, 'drill'),
        // Raw type token as written: "blind", "micro" (KiCad <= 8 put it right after "via"), or (type ...). Absent means the file states none.
        typeRaw: typeof c[1] === 'string' ? c[1] : (vt && vt[1] ? String(vt[1]) : null),
        layers: vl.length ? vl : null,
      });
    } else if (k === 'net') {
      const name = c[2] ?? c[1];
      if (c.length > 2) netIds.set(String(c[1]), c[2]);
      if (name && name !== '0') b.nets.add(name);
    } else if (/^gr_(line|rect|circle|arc|poly)$/.test(k)) {
      const g = gfx(c);
      if (g) b.g.push(g);
    } else if (k === 'gr_text') {
      const s = c.slice(1).find((x) => typeof x === 'string' && x !== 'locked');
      const t = textOf(c, s);
      if (t && /SilkS$|Silkscreen$/.test(t.layer)) b.texts.push(t);
    } else if (k === 'zone') {
      const zl = layerOf(c);
      // Every zone the file defines, filled or not (a zone saved without a fill has no filled_polygon).
      (b.zoneDefs || (b.zoneDefs = [])).push({ layer: zl || ((kid(c, 'layers') || [])[1] ?? ''), net: String((kid(c, 'net_name') || [])[1] ?? ''), filled: kids(c, 'filled_polygon').length > 0, keepout: !!kid(c, 'keepout') });
      for (const fpoly of kids(c, 'filled_polygon')) {
        const p = kid(fpoly, 'pts');
        if (!p) continue;
        const pts = kids(p, 'xy').map((q) => [f(q[1]), f(q[2])]);
        if (pts.length > 2) b.zones.push({ layer: layerOf(fpoly) || zl, pts, net: String((kid(c, 'net_name') || [])[1] ?? '') });
      }
    }
  }
  // A lone token is a net number when the file declares numbered nets, and a literal name otherwise.
  // A number the file never declared cannot be resolved: it is kept in netRaw and flagged, never guessed.
  b.netTable = netIds.size > 0;
  const resolveNet = (o, token) => {
    if (token === '' || token == null) return '';
    if (netIds.has(token)) return netIds.get(token);
    if (b.netTable && /^\d+$/.test(token)) { o.netUnresolved = true; return ''; }
    return token;
  };
  for (const list of [b.segs, b.arcs, b.vias]) for (const s of list) s.net = resolveNet(s, s.net);
  for (const fp of b.footprints) for (const p of fp.pads) if (p.netRaw && p.netRaw.length === 1) p.net = resolveNet(p, p.netRaw[0]);
  return finishBoard(b, meta);
}

// Everything that is computed from the parsed items: outline, bounding box, statistics, bill of materials.
// Shared by every reader, so a board from another format gets exactly the same treatment.
export function finishBoard(b, meta = {}) {
  if (!b.nets.size) {
    for (const fp of b.footprints) for (const p of fp.pads) if (p.net && p.net !== '0') b.nets.add(p.net);
  }
  if (!b.copper.length) {
    const used = new Set([...b.segs, ...b.arcs].map((s) => s.layer).filter(Boolean));
    b.copper = [...used];
    if (!b.copper.length) b.copper = ['F.Cu', 'B.Cu'];
    b.layerInfo = b.copper.map((name) => ({ name, type: '' }));
  }

  // board outline: Edge.Cuts graphics, including those drawn inside footprints
  b.edges = b.g.filter((g) => g.layer === 'Edge.Cuts');
  for (const fp of b.footprints) {
    for (const g of fp.g) {
      if (g.layer !== 'Edge.Cuts') continue;
      const tp = (p) => { const q = rot(p, fp.rot); return [q[0] + fp.x, q[1] + fp.y]; };
      if (g.t === 'line' || g.t === 'rect') b.edges.push(g.t === 'line' ? { ...g, a: tp(g.a), b: tp(g.b) } : { t: 'poly', pts: [g.a, [g.b[0], g.a[1]], g.b, [g.a[0], g.b[1]]].map(tp), w: g.w, layer: g.layer });
      else if (g.t === 'arc') b.edges.push({ ...g, a: tp(g.a), m: tp(g.m), b: tp(g.b) });
      else if (g.t === 'circle') b.edges.push({ ...g, c: tp(g.c) });
      else if (g.t === 'poly') b.edges.push({ ...g, pts: g.pts.map(tp) });
    }
  }
  b.bbox = bboxOf(b);
  b.stats = statsOf(b);
  b.bom = bomOf(b);
  if (!b.title) b.title = meta.filename ? meta.filename.replace(/\.(kicad_pcb|brd)$/i, '') : 'Untitled board';
  return b;
}

function bboxOf(b) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (p) => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
  for (const g of b.edges) {
    if (g.t === 'line' || g.t === 'rect') { add(g.a); add(g.b); }
    else if (g.t === 'arc') arcPoints(g.a, g.m, g.b).forEach(add);
    else if (g.t === 'circle') { add([g.c[0] - g.r, g.c[1] - g.r]); add([g.c[0] + g.r, g.c[1] + g.r]); }
    else if (g.t === 'poly') g.pts.forEach(add);
  }
  b.hasOutline = x0 !== Infinity;
  if (!b.hasOutline) {
    for (const s of b.segs) { add(s.a); add(s.b); }
    for (const v of b.vias) add([v.x, v.y]);
    for (const fp of b.footprints) for (const p of fp.pads) { const q = rot([p.x, p.y], fp.rot); add([q[0] + fp.x, q[1] + fp.y]); }
  }
  if (x0 === Infinity) return [0, 0, 10, 10];
  return [x0, y0, x1, y1];
}

function statsOf(b) {
  let len = 0, minW = Infinity;
  b.perLayer = new Map();
  b.perWidth = new Map();
  const tally = (s, l) => {
    len += l;
    if (s.w < minW) minW = s.w;
    for (const [map, key] of [[b.perLayer, s.layer], [b.perWidth, R(s.w)]]) {
      const e = map.get(key) || { segments: 0, length: 0 };
      e.segments++; e.length += l;
      map.set(key, e);
    }
  };
  for (const s of b.segs) tally(s, Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]));
  for (const s of b.arcs) tally(s, arcLen(s.a, s.m, s.b));
  const real = b.footprints.filter((fp) => fp.pads.length && !fp.attr.includes('board_only'));
  let pads = 0, holes = 0, smd = 0, tht = 0;
  for (const fp of real) {
    let hasHole = false;
    for (const p of fp.pads) { pads++; if (p.drill) { holes++; if (p.type === 'thru_hole') hasHole = true; } }
    if (hasHole) tht++; else smd++;
  }
  const [x0, y0, x1, y1] = b.bbox;
  const w = x1 - x0, h = y1 - y0;
  return {
    width: Math.round(w * 10) / 10, height: Math.round(h * 10) / 10, area: Math.round(w * h) / 100, outline: b.hasOutline,
    layers: b.copper.length, components: real.length, smd, tht,
    front: real.filter((x) => x.side === 'F').length, back: real.filter((x) => x.side === 'B').length,
    pads, nets: b.nets.size, tracks: b.segs.length + b.arcs.length, trackLength: Math.round(len * 10) / 10,
    vias: b.vias.length, holes: holes + b.vias.length, minTrack: minW === Infinity ? 0 : R(minW),
    density: w * h > 0 ? Math.round((real.length / ((w * h) / 100)) * 10) / 10 : 0,
  };
}

const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
function bomOf(b) {
  const map = new Map();
  for (const fp of b.footprints) {
    if (!fp.pads.length || !fp.ref || /^(REF\*\*|#)/.test(fp.ref)) continue;
    if (fp.attr.includes('exclude_from_bom') || fp.attr.includes('board_only')) continue;
    const pkg = fp.name.includes(':') ? fp.name.split(':').slice(1).join(':') : fp.name;
    const key = fp.val + '\u0000' + pkg;
    if (!map.has(key)) map.set(key, { value: fp.val, package: pkg, refs: [], dnp: fp.attr.includes('dnp') });
    map.get(key).refs.push(fp.ref);
  }
  const rows = [...map.values()];
  for (const r of rows) { r.refs.sort(natural); r.qty = r.refs.length; }
  rows.sort((p, q) => natural(p.refs[0], q.refs[0]));
  return rows;
}

/* ---------- SVG renderer ---------- */
const THEMES = {
  real: { mask: '#0e4a36', edge: '#072a1f', cuf: '#23936a', cub: '#176b4e', cui: '#2c7f8f', pad: '#e2bd62', padb: '#a58a48', hole: '#07110d', silk: '#f2f5ee', silkb: '#8fa39a', zf: '#1b7c59', zb: '#1b7c59', zi: '#1b7c59' },
  layers: { mask: '#10151c', edge: '#3b4756', cuf: '#e5484d', cub: '#3e8bff', cui: '#d6a23a', pad: '#f2c14e', padb: '#6fa8ff', hole: '#05070a', silk: '#e9edf2', silkb: '#8b95a3', zf: '#e5484d', zb: '#3e8bff', zi: '#d6a23a' },
};
// Literal colours (no CSS variables) so the SVG renders the same in browsers, GitHub, rsvg and Inkscape.
export function svgCss(theme = 'real') {
  const c = THEMES[theme] || THEMES.real;
  return `.pcb .sub{fill:${c.mask};stroke:${c.edge};stroke-width:.25;stroke-linejoin:round;fill-rule:evenodd}
.pcb .ol{fill:none;stroke:${c.edge};stroke-width:.2}
.pcb .trk{fill:none;stroke-linecap:round;stroke-linejoin:round}
.pcb .fcu .trk{stroke:${c.cuf}}.pcb .bcu .trk{stroke:${c.cub}}.pcb .icu .trk{stroke:${c.cui}}
.pcb .zone{opacity:.28;stroke:none}.pcb .fcu .zone{fill:${c.zf}}.pcb .bcu .zone{fill:${c.zb}}.pcb .icu .zone{fill:${c.zi}}
.pcb .pad,.pcb .via{fill:${c.pad}}.pcb .padb .pad{fill:${c.padb}}
.pcb .hole{fill:${c.hole}}
.pcb .silk{stroke:${c.silk};fill:none;stroke-linecap:round;stroke-linejoin:round}.pcb .silk .f{fill:${c.silk}}
.pcb .silk text{fill:${c.silk};stroke:none;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-weight:600}
.pcb .silkb{stroke:${c.silkb}}.pcb .silkb .f,.pcb .silkb text{fill:${c.silkb}}
.pcb.side-F .silkb,.pcb.side-B .silkf{display:none}
.pcb.side-F .bcu,.pcb.side-F .padb,.pcb.side-B .fcu,.pcb.side-B .padf{opacity:.45}
.pcb .hit{fill:transparent;stroke:transparent;stroke-width:.15;cursor:pointer}
.pcb .hit:hover,.pcb .hit.hl{fill:rgba(255,214,102,.25);stroke:#ffd666}`;
}

function gfxSvg(g, cls = '') {
  const sw = R(Math.max(g.w, 0.05));
  const fillCls = g.fill ? ' class="f"' : '';
  if (g.t === 'line') return `<path d="M${R(g.a[0])} ${R(g.a[1])}L${R(g.b[0])} ${R(g.b[1])}" stroke-width="${sw}"/>`;
  if (g.t === 'rect') return `<rect x="${R(Math.min(g.a[0], g.b[0]))}" y="${R(Math.min(g.a[1], g.b[1]))}" width="${R(Math.abs(g.b[0] - g.a[0]))}" height="${R(Math.abs(g.b[1] - g.a[1]))}" stroke-width="${sw}"${fillCls}/>`;
  if (g.t === 'circle') return `<circle cx="${R(g.c[0])}" cy="${R(g.c[1])}" r="${R(g.r)}" stroke-width="${sw}"${fillCls}/>`;
  if (g.t === 'arc') return `<path d="M${R(g.a[0])} ${R(g.a[1])}${arcTo(g.a, g.m, g.b)}" stroke-width="${sw}"/>`;
  if (g.t === 'poly') return `<path d="M${g.pts.map((p) => R(p[0]) + ' ' + R(p[1])).join('L')}Z" stroke-width="${sw}"${fillCls}/>`;
  return '';
}
function textSvg(t, baseRot = 0) {
  const r = t.rot - baseRot;
  let tr = `translate(${R(t.x)} ${R(t.y)})`;
  if (r) tr += ` rotate(${R(-r)})`;
  if (t.mirror) tr += ' scale(-1 1)';
  return `<text transform="${tr}" font-size="${R(t.h * 1.35)}" text-anchor="${t.anchor}" dominant-baseline="central">${esc(t.s)}</text>`;
}
function padSvg(p, fpRot) {
  const r = p.rot - fpRot;
  const tr = `translate(${R(p.x)} ${R(p.y)})${r ? ` rotate(${R(-r)})` : ''}`;
  const out = [];
  if (p.type !== 'np_thru_hole' && p.w > 0) {
    const w = p.w, h = p.h;
    if (p.shape === 'circle') out.push(`<circle class="pad" r="${R(w / 2)}" transform="${tr}"/>`);
    else {
      const rx = p.shape === 'oval' ? Math.min(w, h) / 2 : p.shape === 'roundrect' ? Math.min(w, h) * p.rr : 0;
      out.push(`<rect class="pad" x="${R(-w / 2)}" y="${R(-h / 2)}" width="${R(w)}" height="${R(h)}"${rx ? ` rx="${R(rx)}"` : ''} transform="${tr}"/>`);
    }
  }
  return out.join('');
}
function holeSvg(p, fpRot) {
  if (!p.drill) return '';
  const r = p.rot - fpRot;
  const tr = `translate(${R(p.x)} ${R(p.y)})${r ? ` rotate(${R(-r)})` : ''}`;
  const a = p.drill, c = p.drill2 || p.drill;
  if (a === c) return `<circle class="hole" r="${R(a / 2)}" transform="${tr}"/>`;
  return `<rect class="hole" x="${R(-a / 2)}" y="${R(-c / 2)}" width="${R(a)}" height="${R(c)}" rx="${R(Math.min(a, c) / 2)}" transform="${tr}"/>`;
}

function outlinePath(edges) {
  const closed = [];
  const open = [];
  const P = (p) => `${R(p[0])} ${R(p[1])}`;
  for (const g of edges) {
    if (g.t === 'rect') closed.push(`M${P(g.a)}L${P([g.b[0], g.a[1]])}L${P(g.b)}L${P([g.a[0], g.b[1]])}Z`);
    else if (g.t === 'circle') closed.push(`M${R(g.c[0] - g.r)} ${R(g.c[1])}a${R(g.r)} ${R(g.r)} 0 1 0 ${R(g.r * 2)} 0a${R(g.r)} ${R(g.r)} 0 1 0 ${R(-g.r * 2)} 0Z`);
    else if (g.t === 'poly') closed.push(`M${g.pts.map(P).join('L')}Z`);
    else if (g.t === 'line' || g.t === 'arc') open.push(g);
  }
  const key = (p) => Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50);
  const map = new Map();
  open.forEach((s, i) => { for (const k of [key(s.a), key(s.b)]) { if (!map.has(k)) map.set(k, []); map.get(k).push(i); } });
  const used = new Array(open.length).fill(false);
  let allClosed = true;
  const step = (s, rev) => (s.t === 'line' ? `L${P(rev ? s.a : s.b)}` : rev ? arcTo(s.b, s.m, s.a) : arcTo(s.a, s.m, s.b));
  for (let i = 0; i < open.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const startK = key(open[i].a);
    let endK = key(open[i].b);
    let d = `M${P(open[i].a)}` + step(open[i], false);
    while (endK !== startK) {
      const j = (map.get(endK) || []).find((q) => !used[q]);
      if (j === undefined) { allClosed = false; break; }
      used[j] = true;
      const s = open[j];
      const rev = key(s.a) !== endK;
      d += step(s, rev);
      endK = rev ? key(s.a) : key(s.b);
    }
    closed.push(d + (endK === startK ? 'Z' : ''));
  }
  return { d: closed.join(''), closed: allClosed && closed.length > 0 };
}

export function renderSVG(b, o = {}) {
  const theme = o.theme === 'layers' ? 'layers' : 'real';
  const side = o.side === 'B' ? 'B' : 'F';
  const margin = o.margin ?? 2;
  const [x0, y0, x1, y1] = b.bbox;
  const vb = [x0 - margin, y0 - margin, x1 - x0 + margin * 2, y1 - y0 + margin * 2].map(R);
  const size = o.width ? ` width="${o.width}" height="${Math.round((o.width * vb[3]) / vb[2])}"` : '';
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}"${size} class="pcb theme-${theme} side-${side}" role="img" aria-label="${esc(b.title)} PCB">`];
  if (o.css !== false) out.push(`<style>${svgCss(theme)}</style>`);
  if (o.title !== false) out.push(`<title>${esc(b.title)}</title>`);
  if (side === 'B') out.push(`<g transform="matrix(-1 0 0 1 ${R(x0 + x1)} 0)">`);

  const ol = outlinePath(b.edges);
  if (ol.closed) out.push(`<path class="sub" d="${ol.d}"/>`);
  else out.push(`<rect class="sub" x="${R(x0)}" y="${R(y0)}" width="${R(x1 - x0)}" height="${R(y1 - y0)}" rx="0.6"/>${ol.d ? `<path class="ol" d="${ol.d}"/>` : ''}`);

  const zoneBudget = o.zones === false ? 0 : 400000;
  const zonePts = b.zones.reduce((a, z) => a + z.pts.length, 0);
  const cuLayer = (name) => {
    const cls = name === 'F.Cu' ? 'fcu' : name === 'B.Cu' ? 'bcu' : 'icu';
    const parts = [`<g class="lay ${cls}" data-layer="${esc(name)}">`];
    if (zonePts <= zoneBudget) for (const z of b.zones) if (z.layer === name) parts.push(`<path class="zone" d="M${z.pts.map((p) => R(p[0]) + ' ' + R(p[1])).join('L')}Z"/>`);
    const byW = new Map();
    for (const s of b.segs) if (s.layer === name) { const k = R(s.w); byW.set(k, (byW.get(k) || '') + `M${R(s.a[0])} ${R(s.a[1])}L${R(s.b[0])} ${R(s.b[1])}`); }
    for (const s of b.arcs) if (s.layer === name) { const k = R(s.w); byW.set(k, (byW.get(k) || '') + `M${R(s.a[0])} ${R(s.a[1])}${arcTo(s.a, s.m, s.b)}`); }
    for (const [w, d] of byW) parts.push(`<path class="trk" stroke-width="${w}" d="${d}"/>`);
    parts.push('</g>');
    return parts.join('');
  };
  const fpT = (fp) => `translate(${R(fp.x)} ${R(fp.y)})${fp.rot ? ` rotate(${R(-fp.rot)})` : ''}`;
  const padGroup = (which) => {
    // which: 'F' smd front, 'B' smd back, 'T' through-hole
    const cls = which === 'B' ? 'padb' : which === 'F' ? 'padf' : 'padt';
    const parts = [`<g class="lay ${cls}" data-layer="${which === 'T' ? 'TH' : which + '.Pads'}">`];
    for (const fp of b.footprints) {
      const ps = fp.pads.filter((p) => (which === 'T' ? p.front && p.back : which === 'F' ? p.front && !p.back : p.back && !p.front));
      if (ps.length) parts.push(`<g transform="${fpT(fp)}">${ps.map((p) => padSvg(p, fp.rot)).join('')}</g>`);
    }
    parts.push('</g>');
    return parts.join('');
  };
  const silk = (which) => {
    const re = which === 'F' ? /^F\.Silk/ : /^B\.Silk/;
    const parts = [`<g class="lay silk silk${which.toLowerCase()}" data-layer="${which}.Silk">`];
    for (const g of b.g) if (re.test(g.layer)) parts.push(gfxSvg(g));
    for (const fp of b.footprints) {
      const gs = fp.g.filter((g) => re.test(g.layer));
      const ts = o.refs === false ? [] : fp.texts.filter((t) => re.test(t.layer));
      if (gs.length || ts.length) parts.push(`<g transform="${fpT(fp)}">${gs.map((g) => gfxSvg(g)).join('')}${ts.map((t) => textSvg(t, fp.rot)).join('')}</g>`);
    }
    for (const t of b.texts) if (re.test(t.layer)) parts.push(textSvg(t));
    parts.push('</g>');
    return parts.join('');
  };
  const inner = b.copper.filter((n) => n !== 'F.Cu' && n !== 'B.Cu');
  const far = side === 'F' ? 'B' : 'F';
  out.push(cuLayer(far + '.Cu'), padGroup(far), silk(far));
  for (const n of inner) out.push(cuLayer(n));
  out.push(cuLayer(side + '.Cu'), padGroup(side), padGroup('T'));
  out.push(`<g class="lay vias" data-layer="Vias">${b.vias.map((v) => `<circle class="via" cx="${R(v.x)}" cy="${R(v.y)}" r="${R(v.size / 2)}"/>`).join('')}</g>`);
  const holes = [`<g class="lay holes" data-layer="Holes">`];
  for (const v of b.vias) holes.push(`<circle class="hole" cx="${R(v.x)}" cy="${R(v.y)}" r="${R(v.drill / 2)}"/>`);
  for (const fp of b.footprints) {
    const hs = fp.pads.filter((p) => p.drill);
    if (hs.length) holes.push(`<g transform="${fpT(fp)}">${hs.map((p) => holeSvg(p, fp.rot)).join('')}</g>`);
  }
  holes.push('</g>');
  out.push(holes.join(''), silk(side));

  if (o.interactive) {
    const hits = ['<g class="hits">'];
    for (let fi = 0; fi < b.footprints.length; fi++) {
      const fp = b.footprints[fi];
      if (!fp.pads.length) continue;
      let a = Infinity, c = Infinity, d = -Infinity, e = -Infinity;
      for (const p of fp.pads) {
        const m = Math.max(p.w, p.h) / 2;
        a = Math.min(a, p.x - m); c = Math.min(c, p.y - m); d = Math.max(d, p.x + m); e = Math.max(e, p.y + m);
      }
      hits.push(`<rect class="hit" data-fp="${fi}" data-ref="${esc(fp.ref)}" data-val="${esc(fp.val)}" data-pkg="${esc(fp.name)}" data-side="${fp.side}" x="${R(a - 0.2)}" y="${R(c - 0.2)}" width="${R(d - a + 0.4)}" height="${R(e - c + 0.4)}" rx=".2" transform="${fpT(fp)}"/>`);
    }
    hits.push('</g>');
    out.push(hits.join(''));
  }
  if (side === 'B') out.push('</g>');
  out.push('</svg>');
  return out.join('');
}

/* ---------- text outputs ---------- */
// A licence the designer wrote into the board file. Looks in two places only: a board text variable named
// LICENSE or LICENCE, and a title block comment that says "licence" or names a well-known open hardware or
// software licence. The text is returned as written. Nothing is normalised and no licence is guessed.
const LICENCE_WORD = /\blicen[sc]e[ds]?\b/i;
const LICENCE_NAME = /\b(CERN[- ]?OHL|CC[- ]BY|CC0|Creative Commons|TAPR|Solderpad|Apache[- ]2|GPL|MIT License|MIT Licence|BSD[- ]\d|MPL[- ]2|Unlicense|Public Domain)\b/i;
export function licenseInFile(b) {
  const prop = (b.properties || []).find((p) => /^licen[sc]e$/i.test(p.name) && p.value.trim());
  if (prop) return { text: prop.value.trim(), field: `board text variable "${prop.name}"` };
  const c = (b.comments || []).find((x) => !x.text.includes('${') && (LICENCE_WORD.test(x.text) || LICENCE_NAME.test(x.text)));
  return c ? { text: c.text.trim(), field: `title block comment ${c.n}` } : null;
}

export function summary(b, lang = 'en') {
  const s = b.stats;
  if (lang === 'ko') return `${s.layers}층, ${s.width} × ${s.height} mm 보드. 부품 ${s.components}개, 넷 ${s.nets}개, 비아 ${s.vias}개, 배선 길이 ${s.trackLength.toLocaleString('en-US')} mm.`;
  return `${s.layers}-layer board, ${s.width} × ${s.height} mm, with ${s.components} components, ${s.nets} nets, ${s.vias} vias and ${s.trackLength.toLocaleString('en-US')} mm of routed track.`;
}

export function makeReadme(b, o = {}) {
  const s = b.stats;
  const n = (v) => v.toLocaleString('en-US');
  const L = [];
  L.push(`# ${b.title}`, '');
  if (o.link) L.push(`[![Interactive board view](${o.badge || 'https://img.shields.io/badge/PCB-interactive%20view-1f8a63'})](${o.link})`, '');
  L.push(`![${b.title} PCB](${o.image || 'board.svg'})`, '', summary(b, 'en'), '');
  if (o.passportLinks) L.push('Hardware passport: [HARDWARE.md](HARDWARE.md) for people, [hardware.json](hardware.json) for tools, [AGENTS.md](AGENTS.md) for AI agents.', '');
  if (o.sourceLine) L.push(o.sourceLine, '');
  L.push('## Board facts', '', '| | |', '| --- | --- |');
  L.push(`| Size | ${s.width} × ${s.height} mm${s.outline ? '' : ' (no outline found, extents of copper)'} |`);
  L.push(`| Copper layers | ${s.layers} |`, `| Components | ${s.components} (${s.smd} SMD, ${s.tht} through-hole) |`);
  L.push(`| Placement | ${s.front} front, ${s.back} back |`, `| Nets | ${n(s.nets)} |`, `| Pads | ${n(s.pads)} |`);
  L.push(`| Track segments | ${n(s.tracks)} |`, `| Track length | ${n(s.trackLength)} mm |`, `| Vias | ${n(s.vias)} |`);
  if (s.minTrack) L.push(`| Narrowest track | ${s.minTrack} mm |`);
  L.push('', '## Bill of materials', '', '| Qty | Value | Package | References |', '| ---: | --- | --- | --- |');
  for (const r of b.bom) L.push(`| ${r.qty} | ${r.value || '-'} | ${r.package || '-'} | ${r.refs.join(', ')} |`);
  L.push('', '---', '', `Generated from the KiCad board file by [pcb-readme](${o.home || 'https://github.com/soaviz/pcb-readme'}).`, '');
  return L.join('\n');
}

export function bomCsv(b) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return ['Qty,Value,Package,References', ...b.bom.map((r) => [r.qty, q(r.value), q(r.package), q(r.refs.join(' '))].join(','))].join('\n') + '\n';
}

// Project cards. Presets follow each platform's recommended image size.
export const CARD_PRESETS = {
  og: { w: 1200, h: 630, label: 'Link preview' },
  github: { w: 1280, h: 640, label: 'GitHub social preview' },
  x: { w: 1200, h: 675, label: 'X' },
  linkedin: { w: 1200, h: 627, label: 'LinkedIn' },
  threads: { w: 1080, h: 1350, label: 'Threads' },
};
export function makeCard(b, o = {}) {
  const P = CARD_PRESETS[o.preset] || CARD_PRESETS.og;
  const { w: W, h: H } = P;
  const s = b.stats;
  const n = (v) => v.toLocaleString('en-US');
  const theme = o.theme === 'layers' ? 'layers' : 'real';
  const [x0, y0, x1, y1] = b.bbox;
  const m = 2;
  const vb = [x0 - m, y0 - m, x1 - x0 + m * 2, y1 - y0 + m * 2].map(R).join(' ');
  const inner = renderSVG(b, { theme, css: false, title: false, refs: false }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const portrait = H > W;
  const k = portrait ? W / 1080 : H / 630;
  const pad = Math.round(60 * k);
  const facts = [['SIZE', `${s.width} × ${s.height} mm`], ['LAYERS', String(s.layers)], ['PARTS', n(s.components)], ['VIAS', n(s.vias)], ['NETS', n(s.nets)], ['TRACK', `${n(s.trackLength)} mm`]];
  const cut = (t, max) => (t.length > max ? t.slice(0, max - 1) + '…' : t);
  const stat = (x, y, [label, value]) => `<text x="${x}" y="${y}" class="k">${esc(label)}</text><text x="${x}" y="${Math.round(y + 44 * k)}" class="v">${esc(value)}</text>`;
  let body;
  if (portrait) {
    const bh = Math.round(H * 0.5);
    const ty = pad + bh + Math.round(90 * k);
    const col = Math.round((W - pad * 2) / 2);
    const rows = facts.map((fct, i) => stat(pad + (i % 2) * col, ty + Math.round(70 * k) + Math.floor(i / 2) * Math.round(108 * k), fct)).join('');
    body = `<svg x="${pad}" y="${pad}" width="${W - pad * 2}" height="${bh}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" class="pcb theme-${theme} side-F">${inner}</svg>
<text x="${pad}" y="${ty}" class="t">${esc(cut(b.title, 30))}</text>${rows}`;
  } else {
    const bw = Math.round(W * 0.5);
    const tx = bw + Math.round(110 * k);
    const col = Math.round(228 * k);
    const y1s = Math.round(220 * k), dy = Math.round(100 * k);
    body = `<svg x="${pad}" y="${Math.round(70 * k)}" width="${bw}" height="${H - Math.round(160 * k)}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" class="pcb theme-${theme} side-F">${inner}</svg>
<text x="${tx}" y="${Math.round(140 * k)}" class="t">${esc(cut(b.title, Math.floor((W - tx - pad) / (30 * k))))}</text>
${stat(tx, y1s, facts[0])}${stat(tx, y1s + dy, facts[1])}${stat(tx + col, y1s + dy, facts[2])}${stat(tx, y1s + dy * 2, facts[3])}${stat(tx + col, y1s + dy * 2, facts[4])}${stat(tx, y1s + dy * 3, facts[5])}`;
  }
  const src = o.sourceLine ? `<text x="${pad}" y="${H - Math.round(50 * k)}" class="foot">${esc(cut(o.sourceLine, portrait ? 60 : 64))}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<style>${svgCss(theme)}
.bg{fill:#0b0f0d}.t{font:700 ${Math.round(54 * k)}px system-ui,-apple-system,"Segoe UI",sans-serif;fill:#f3f6f2}
.k{font:600 ${Math.round(17 * k)}px ui-monospace,SFMono-Regular,Menlo,monospace;fill:#7f9388;letter-spacing:.08em}
.v{font:700 ${Math.round(38 * k)}px system-ui,-apple-system,"Segoe UI",sans-serif;fill:#e2bd62}
.foot{font:600 ${Math.round(18 * k)}px ui-monospace,SFMono-Regular,Menlo,monospace;fill:#7f9388}</style>
<rect class="bg" width="${W}" height="${H}"/>
<rect x="${Math.round(24 * k)}" y="${Math.round(24 * k)}" width="${W - Math.round(48 * k)}" height="${H - Math.round(48 * k)}" rx="${Math.round(18 * k)}" fill="none" stroke="#1d2a24" stroke-width="2"/>
${body}
${src}<text x="${W - pad}" y="${H - Math.round(50 * k)}" text-anchor="end" class="foot">pcb-readme</text>
</svg>`;
}

/* ---------- compare two boards (two revisions, or hand-routed vs auto-routed) ---------- */
export function compareStats(a, b) {
  const rows = [
    ['vias', 'Vias', a.stats.vias, b.stats.vias, ''],
    ['trackLength', 'Track length', a.stats.trackLength, b.stats.trackLength, 'mm'],
    ['tracks', 'Track segments', a.stats.tracks, b.stats.tracks, ''],
    ['components', 'Components', a.stats.components, b.stats.components, ''],
    ['nets', 'Nets', a.stats.nets, b.stats.nets, ''],
    ['layers', 'Copper layers', a.stats.layers, b.stats.layers, ''],
  ];
  return rows.map(([key, label, va, vb, unit]) => ({
    key, label, a: va, b: vb, unit,
    delta: Math.round((vb - va) * 10) / 10,
    pct: va ? Math.round(((vb - va) / va) * 1000) / 10 : null,
  }));
}
export function makeCompare(a, b, o = {}) {
  const n = (v) => v.toLocaleString('en-US');
  const sign = (v) => (v > 0 ? '+' : '') + n(v);
  const A = o.a || a.title, B = o.b || b.title;
  const L = [`## ${A} vs ${B}`, '', `| | ${A} | ${B} | Change |`, '| --- | ---: | ---: | ---: |'];
  for (const r of compareStats(a, b)) L.push(`| ${r.label} | ${n(r.a)}${r.unit ? ' ' + r.unit : ''} | ${n(r.b)}${r.unit ? ' ' + r.unit : ''} | ${r.delta === 0 ? '0' : sign(r.delta)}${r.pct !== null && r.delta !== 0 ? ` (${sign(r.pct)}%)` : ''} |`);
  L.push('');
  return L.join('\n');
}
