// Autodesk Eagle board files in XML form (.brd, Eagle 6 and later) read into the same board model as KiCad
// files. The rule is the same: what the file says is read, what it leaves to the program is not invented.
// Where Eagle leaves a size to its design rules ("auto" pad and via diameters) the drawing uses a stated
// stand-in and the board lists that as a limitation.
// Not read: copper pours (the file stores their outlines, not the filled copper), text, and binary .brd
// files from Eagle 5 and earlier.

import { finishBoard, registerReader } from './core.js';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (e in ENT ? ENT[e] : m)));

// A small XML reader: elements and attributes. Text content, comments, CDATA and declarations are skipped.
export function parseXml(text) {
  const root = { tag: '#root', attrs: {}, kids: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    if (!m[2]) continue;
    const node = { tag: m[2], attrs: {}, kids: [] };
    const ar = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a;
    while ((a = ar.exec(m[3]))) node.attrs[a[1]] = unesc(a[2] ?? a[3] ?? '');
    stack[stack.length - 1].kids.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
const child = (n, tag) => (n ? n.kids.find((k) => k.tag === tag) : undefined);
const children = (n, tag) => (n ? n.kids.filter((k) => k.tag === tag) : []);
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };

// Eagle copper layers are numbered 1 (top) to 16 (bottom). Named here the way the rest of the tool names them.
export const eagleCopperName = (n) => (n === 1 ? 'F.Cu' : n === 16 ? 'B.Cu' : `In${n - 1}.Cu`);
const rotOf = (r) => { const m = /^(S?)(M?)R(-?[\d.]+)$/.exec(r || 'R0'); return m ? { mirror: m[2] === 'M', deg: num(m[3]) } : { mirror: false, deg: 0 }; };
// Stand-in diameters where the file says "let the design rules decide"
export const AUTO_VIA = (drill) => drill + 0.5;
export const AUTO_PAD = (drill) => drill * 1.6;

// A wire with a "curve" is an arc that turns by that angle, counter-clockwise in Eagle's y-up coordinates.
// Returned as start, a point half way along it, and end, already in y-down coordinates.
function arcOf(x1, y1, x2, y2, curveDeg) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  const s = (d / 2) * Math.tan((curveDeg * Math.PI) / 180 / 4);
  const mx = (x1 + x2) / 2 + (dy / d) * s, my = (y1 + y2) / 2 - (dx / d) * s;
  return { a: [x1, -y1], m: [mx, -my], b: [x2, -y2] };
}

export const isEagle = (text) => /^\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE\s+eagle[^>]*>\s*)?<eagle[\s>]/.test(text.slice(0, 600));

export function loadEagle(text, meta = {}) {
  if (!isEagle(text)) return null;
  const eagle = child(parseXml(text), 'eagle');
  const drawing = child(eagle, 'drawing'), brd = child(drawing, 'board');
  if (!brd) throw new Error('This Eagle file holds no board. A schematic (.sch) or library (.lbr) cannot be opened as a board.');
  const b = {
    title: meta.title || '', source: meta.source || '', version: '', generator: 'eagle', format: 'eagle', formatVersion: (eagle.attrs.version || ''),
    copper: [], footprints: [], segs: [], arcs: [], vias: [], g: [], texts: [], zones: [], nets: new Set(),
    properties: [], comments: [], layerInfo: [], thickness: null, netTable: false,
    eagle: { autoViaDiameters: 0, autoPadDiameters: 0, pours: 0, holes: 0 },
  };
  const layerNames = new Map(children(child(drawing, 'layers'), 'layer').map((l) => [Number(l.attrs.number), l.attrs.name || '']));

  // net of every pad, from the signals
  const padNet = new Map();
  const signals = children(child(brd, 'signals'), 'signal');
  for (const s of signals) for (const c of children(s, 'contactref')) padNet.set(`${c.attrs.element}\u0000${c.attrs.pad}`, s.attrs.name || '');

  // packages by library and name
  const packages = new Map();
  for (const lib of children(child(brd, 'libraries'), 'library')) for (const p of children(child(lib, 'packages'), 'package')) packages.set(`${lib.attrs.name}\u0000${p.attrs.name}`, p);

  const usedCopper = new Set([1, 16]);
  for (const e of children(child(brd, 'elements'), 'element')) {
    const { mirror, deg } = rotOf(e.attrs.rot);
    const pkg = packages.get(`${e.attrs.library}\u0000${e.attrs.package}`);
    const fp = {
      name: `${e.attrs.library || ''}:${e.attrs.package || ''}`, x: num(e.attrs.x), y: -num(e.attrs.y), rot: deg, side: mirror ? 'B' : 'F',
      ref: e.attrs.name || '', val: e.attrs.value || '', pads: [], g: [], texts: [], attr: [], uuid: '',
    };
    const lx = (x) => (mirror ? -x : x);   // a mirrored part is seen from the other side
    if (pkg) for (const k of pkg.kids) {
      if (k.tag === 'smd') {
        const pr = rotOf(k.attrs.rot);
        const onTop = Number(k.attrs.layer || 1) === 1;
        fp.pads.push({
          num: k.attrs.name || '', type: 'smd', shape: num(k.attrs.roundness) >= 100 ? 'oval' : num(k.attrs.roundness) > 0 ? 'roundrect' : 'rect',
          x: lx(num(k.attrs.x)), y: -num(k.attrs.y), rot: mirror ? -pr.deg : pr.deg, w: num(k.attrs.dx), h: num(k.attrs.dy), drill: 0, drill2: 0,
          front: onTop !== mirror, back: onTop === mirror, rr: num(k.attrs.roundness) > 0 ? Math.min(0.5, num(k.attrs.roundness) / 200) : 0,
          net: padNet.get(`${fp.ref}\u0000${k.attrs.name}`) || '', netRaw: null,
        });
      } else if (k.tag === 'pad') {
        const drill = num(k.attrs.drill), auto = !('diameter' in k.attrs) || num(k.attrs.diameter) === 0;
        if (auto) b.eagle.autoPadDiameters++;
        const dia = auto ? AUTO_PAD(drill) : num(k.attrs.diameter);
        const shape = k.attrs.shape === 'square' ? 'rect' : k.attrs.shape === 'long' || k.attrs.shape === 'offset' ? 'oval' : 'circle';
        const pr = rotOf(k.attrs.rot);
        fp.pads.push({
          num: k.attrs.name || '', type: 'thru_hole', shape, x: lx(num(k.attrs.x)), y: -num(k.attrs.y), rot: mirror ? -pr.deg : pr.deg,
          w: shape === 'oval' ? dia * 2 : dia, h: dia, drill, drill2: drill, front: true, back: true, rr: 0.25, sizeDefault: auto,
          net: padNet.get(`${fp.ref}\u0000${k.attrs.name}`) || '', netRaw: null,
        });
      } else if (k.tag === 'wire' && (k.attrs.layer === '21' || k.attrs.layer === '22') && !k.attrs.curve) {
        const top = k.attrs.layer === '21';
        fp.g.push({ t: 'line', a: [lx(num(k.attrs.x1)), -num(k.attrs.y1)], b: [lx(num(k.attrs.x2)), -num(k.attrs.y2)], w: num(k.attrs.width, 0.12) || 0.12, layer: top !== mirror ? 'F.SilkS' : 'B.SilkS' });
      } else if (k.tag === 'hole') b.eagle.holes++;
    }
    b.footprints.push(fp);
  }

  for (const s of signals) {
    const net = s.attrs.name || '';
    for (const k of s.kids) {
      if (k.tag === 'wire') {
        const n = Number(k.attrs.layer);
        if (!(n >= 1 && n <= 16)) continue;   // unrouted airwires (layer 19) and anything not copper
        usedCopper.add(n);
        const w = num(k.attrs.width), layer = eagleCopperName(n);
        const x1 = num(k.attrs.x1), y1 = num(k.attrs.y1), x2 = num(k.attrs.x2), y2 = num(k.attrs.y2);
        if (x1 === x2 && y1 === y2) continue;
        if (k.attrs.curve && num(k.attrs.curve)) b.arcs.push({ ...arcOf(x1, y1, x2, y2, num(k.attrs.curve)), w, layer, net, netRaw: [net], uuid: '', widthDefault: false });
        else b.segs.push({ a: [x1, -y1], b: [x2, -y2], w, layer, net, netRaw: [net], uuid: '', widthDefault: false });
      } else if (k.tag === 'via') {
        const drill = num(k.attrs.drill), auto = !('diameter' in k.attrs) || num(k.attrs.diameter) === 0;
        if (auto) b.eagle.autoViaDiameters++;
        const ext = /^(\d+)-(\d+)$/.exec(k.attrs.extent || '');
        const layers = ext ? [eagleCopperName(Number(ext[1])), eagleCopperName(Number(ext[2]))] : null;
        if (ext) { usedCopper.add(Number(ext[1])); usedCopper.add(Number(ext[2])); }
        b.vias.push({ x: num(k.attrs.x), y: -num(k.attrs.y), size: auto ? AUTO_VIA(drill) : num(k.attrs.diameter), drill, net, netRaw: [net], uuid: '', sizeDefault: auto, drillDefault: false, typeRaw: ext && (ext[1] !== '1' || ext[2] !== '16') ? `extent ${k.attrs.extent}` : '', layers });
      } else if (k.tag === 'polygon' && Number(k.attrs.layer) >= 1 && Number(k.attrs.layer) <= 16) b.eagle.pours++;
    }
    if (net) b.nets.add(net);
  }

  // outline: wires and circles on the Dimension layer (20), on the board and inside packages
  const dim = (k, place) => {
    if (k.attrs.layer !== '20') return;
    if (k.tag === 'wire') {
      const p1 = place(num(k.attrs.x1), num(k.attrs.y1)), p2 = place(num(k.attrs.x2), num(k.attrs.y2));
      if (k.attrs.curve && num(k.attrs.curve)) { const a = arcOf(p1[0], p1[1], p2[0], p2[1], num(k.attrs.curve) * place.sign); b.g.push({ t: 'arc', ...a, w: 0.1, layer: 'Edge.Cuts' }); }
      else b.g.push({ t: 'line', a: [p1[0], -p1[1]], b: [p2[0], -p2[1]], w: 0.1, layer: 'Edge.Cuts' });
    } else if (k.tag === 'circle') { const c = place(num(k.attrs.x), num(k.attrs.y)); b.g.push({ t: 'circle', c: [c[0], -c[1]], r: num(k.attrs.radius), w: 0.1, layer: 'Edge.Cuts' }); }
  };
  const plain = Object.assign((x, y) => [x, y], { sign: 1 });
  for (const k of (child(brd, 'plain') || { kids: [] }).kids) dim(k, plain);
  for (const e of children(child(brd, 'elements'), 'element')) {
    const pkg = packages.get(`${e.attrs.library}\u0000${e.attrs.package}`);
    if (!pkg || !pkg.kids.some((k) => k.attrs.layer === '20')) continue;
    const { mirror, deg } = rotOf(e.attrs.rot), t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), ex = num(e.attrs.x), ey = num(e.attrs.y);
    const place = Object.assign((x, y) => { const mx = mirror ? -x : x; return [ex + mx * c - y * s, ey + mx * s + y * c]; }, { sign: mirror ? -1 : 1 });
    for (const k of pkg.kids) dim(k, place);
  }

  b.copper = [...usedCopper].sort((x, y) => x - y).map(eagleCopperName);
  b.layerInfo = [...usedCopper].sort((x, y) => x - y).map((n) => ({ name: eagleCopperName(n), type: `Eagle layer ${n}${layerNames.get(n) ? ` "${layerNames.get(n)}"` : ''}` }));
  b.version = `eagle ${b.formatVersion}`;
  const out = finishBoard(b, meta);
  if (meta.filename && out.title === meta.filename) out.title = meta.filename.replace(/\.brd$/i, '');
  return out;
}

registerReader(loadEagle);
