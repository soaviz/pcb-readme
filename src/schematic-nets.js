// Schematic wiring of a KiCad project (.kicad_sch, KiCad 6 and later): pins, wires, junctions, labels, power
// symbols and hierarchical sheets, joined into nets. Then the nets are set against the board's nets by the
// pads they hold. Read, never inferred: a pin that the drawing does not join to anything is reported as such.
//
// Joining rule (stated in every result):
//   - points that coincide (to 1 µm) join: wire ends, pin ends, label anchors, junctions, sheet pins
//   - a junction, a label anchor or the end of another wire lying on the inside of a wire joins it
//   - local labels join within one sheet instance, global labels and power symbols across the project,
//     a hierarchical label joins the sheet pin of the same name on its parent sheet instance
//   - buses and bus entries are not read: a net carried only by a bus is reported as split
// Pin positions come from the symbol definitions embedded in the schematic (lib_symbols), placed with the
// symbol's position, rotation and mirror.
import { parseSexpr } from './core.js';

const kid = (l, name) => l.find((x) => Array.isArray(x) && x[0] === name);
const kids = (l, name) => l.filter((x) => Array.isArray(x) && x[0] === name);
const str = (v) => (v == null ? '' : String(v));
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const natural = (a, b) => str(a).localeCompare(str(b), 'en', { numeric: true });
const base = (p) => str(p).split(/[\\/]/).pop();
const Q = (v) => Math.round(v * 1000); // 1 µm grid for coincidence
const pkey = (x, y) => `${Q(x)},${Q(y)}`;
const prop = (node, name) => { const p = kids(node, 'property').find((q) => str(q[1]).toLowerCase() === name.toLowerCase()); return p ? str(p[2]) : ''; };

export const SCHEMATIC_NET_RULE = 'Coinciding points join (wire ends, pin ends, label anchors, junctions, sheet pins). A junction, a label or another wire end on the inside of a wire joins it. Local labels join within a sheet instance, and join a global label of the same name on that instance; global labels, power symbols and hidden power input pins join across the project; a hierarchical label joins the sheet pin of the same name. Buses are not read.';

/* ---------- symbol definitions ---------- */

// Pins of every symbol definition in lib_symbols: name -> { power, pins: [{ number, name, type, x, y, unit, style }] }
function readLibSymbols(root) {
  const lib = kid(root, 'lib_symbols');
  const defs = new Map();
  if (!lib) return defs;
  for (const s of kids(lib, 'symbol')) {
    const name = str(s[1]);
    const pins = [];
    const collect = (node, unit, style) => {
      for (const p of kids(node, 'pin')) {
        const at = kid(p, 'at') || [];
        pins.push({ type: str(p[1]), number: str((kid(p, 'number') || [])[1]), name: str((kid(p, 'name') || [])[1]), x: num(at[1]), y: num(at[2]), unit, style, hidden: p.includes('hide') || !!kid(p, 'hide') });
      }
    };
    collect(s, 0, 0);
    for (const sub of kids(s, 'symbol')) {
      const m = /_(\d+)_(\d+)$/.exec(str(sub[1]));
      collect(sub, m ? Number(m[1]) : 0, m ? Number(m[2]) : 0);
    }
    defs.set(name, { power: !!kid(s, 'power'), extends: str((kid(s, 'extends') || [])[1]) || null, pins });
  }
  // A derived symbol takes its pins from the symbol it extends (same library).
  for (const [name, d] of defs) if (d.extends && !d.pins.length) {
    const lib = name.includes(':') ? name.split(':')[0] + ':' : '';
    const parent = defs.get(lib + d.extends) || defs.get(d.extends);
    if (parent) { d.pins = parent.pins; d.power = d.power || parent.power; }
  }
  return defs;
}

// Library coordinates have Y up; the sheet has Y down. Rotation is counter-clockwise on the sheet; a mirror
// is applied after the rotation. Validated against the board netlist of real projects (docs/HARDWARE_CONTEXT.md).
export function placePin(px, py, at, mirror) {
  let x = px, y = -py;
  const a = ((Math.round(num(at[3])) % 360) + 360) % 360;
  if (a === 90) [x, y] = [y, -x];
  else if (a === 180) [x, y] = [-x, -y];
  else if (a === 270) [x, y] = [-y, x];
  if (mirror === 'x') y = -y;
  else if (mirror === 'y') x = -x;
  return [num(at[1]) + x, num(at[2]) + y];
}

/* ---------- one file ---------- */

function readSheetFile(text, filename) {
  const root = parseSexpr(text);
  if (!root || root[0] !== 'kicad_sch') throw new Error(`${filename}: not a KiCad schematic file`);
  const version = Number(str((kid(root, 'version') || [])[1])) || 0;
  const defs = readLibSymbols(root);
  const f = { file: filename, version, uuid: str((kid(root, 'uuid') || [])[1]), symbols: [], wires: [], buses: 0, junctions: [], noConnects: [], labels: [], sheets: [], instanceTable: new Map(), unknownLib: new Set() };
  for (const c of root) {
    if (!Array.isArray(c)) continue;
    const k = c[0];
    if (k === 'symbol' && kid(c, 'lib_id')) {
      const libId = str(kid(c, 'lib_id')[1]);
      const libName = str((kid(c, 'lib_name') || [])[1]) || libId;
      const def = defs.get(libName) || defs.get(libId);
      if (!def) f.unknownLib.add(libId);
      const at = kid(c, 'at') || [];
      const mirror = str((kid(c, 'mirror') || [])[1]) || null;
      const unit = Number((kid(c, 'unit') || [])[1]) || 1;
      const style = Number((kid(c, 'convert') || kid(c, 'body_style') || [])[1]) || 1;
      const instances = [];
      const inst = kid(c, 'instances');
      if (inst) for (const proj of kids(inst, 'project')) for (const path of kids(proj, 'path')) instances.push({ path: str(path[1]), ref: str((kid(path, 'reference') || [])[1]) });
      const pins = def ? def.pins.filter((p) => (p.unit === 0 || p.unit === unit) && (p.style === 0 || p.style === style)).map((p) => ({ number: p.number, name: p.name, type: p.type, hidden: p.hidden, at: placePin(p.x, p.y, at, mirror) })) : [];
      f.symbols.push({ uuid: str((kid(c, 'uuid') || [])[1]), libId, ref: prop(c, 'Reference'), value: prop(c, 'Value'), unit, power: def ? def.power : false, onBoard: str((kid(c, 'on_board') || [])[1]) !== 'no', instances, pins });
    } else if (k === 'wire') {
      const pts = kids(kid(c, 'pts') || [], 'xy').map((q) => [num(q[1]), num(q[2])]);
      for (let i = 1; i < pts.length; i++) f.wires.push([pts[i - 1], pts[i]]);
    } else if (k === 'bus') f.buses++;
    else if (k === 'junction') { const at = kid(c, 'at') || []; f.junctions.push([num(at[1]), num(at[2])]); }
    else if (k === 'no_connect') { const at = kid(c, 'at') || []; f.noConnects.push([num(at[1]), num(at[2])]); }
    else if (k === 'label' || k === 'global_label' || k === 'hierarchical_label') {
      const at = kid(c, 'at') || [];
      f.labels.push({ kind: k === 'label' ? 'local' : k === 'global_label' ? 'global' : 'hierarchical', name: str(c[1]), at: [num(at[1]), num(at[2])] });
    } else if (k === 'sheet') {
      const props = new Map(kids(c, 'property').map((p) => [str(p[1]).toLowerCase().replace(/\s/g, ''), str(p[2])]));
      f.sheets.push({
        uuid: str((kid(c, 'uuid') || [])[1]), name: props.get('sheetname') || props.get('sheet name') || '', file: props.get('sheetfile') || '',
        pins: kids(c, 'pin').map((p) => { const at = kid(p, 'at') || []; return { name: str(p[1]), at: [num(at[1]), num(at[2])] }; }),
      });
    } else if (k === 'symbol_instances') {
      for (const path of kids(c, 'path')) f.instanceTable.set(str(path[1]), str((kid(path, 'reference') || [])[1]));
    }
  }
  return f;
}

/* ---------- the project ---------- */

class DSU {
  constructor() { this.p = []; }
  add() { this.p.push(this.p.length); return this.p.length - 1; }
  find(i) { while (this.p[i] !== i) { this.p[i] = this.p[this.p[i]]; i = this.p[i]; } return i; }
  union(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p[b] = a; }
}

// Distance of p from segment a-b, and whether p is strictly inside it.
function onInside(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  if (!L2) return false;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2;
  if (t <= 1e-9 || t >= 1 - 1e-9) return false;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) < 0.001;
}

/**
 * @param files [{ name, text }] every schematic file of the project
 * @param opts  { root: file name of the root sheet }
 */
export function readSchematicNets(files, opts = {}) {
  if (!files || !files.length) throw new Error('No schematic file was given.');
  const parsed = files.map((f) => readSheetFile(f.text, base(f.name)));
  const byName = new Map(parsed.map((s) => [s.file.toLowerCase(), s]));
  const used = new Set(parsed.flatMap((s) => s.sheets.map((sh) => base(sh.file).toLowerCase())));
  let root = opts.root ? byName.get(base(opts.root).toLowerCase()) : null;
  if (!root) root = parsed.find((s) => !used.has(s.file.toLowerCase()) && (s.symbols.length || s.sheets.length)) || parsed[0];

  // Sheet instances: the same file used twice is two instances with their own references and local nets.
  const instances = [];
  const walk = (file, chain, names, depth) => {
    if (depth > 20) return;
    const inst = { id: instances.length, file, chain, path: '/' + names.join('/') + (names.length ? '/' : ''), parent: null, sheetPins: [] };
    instances.push(inst);
    for (const sh of file.sheets) {
      const child = byName.get(base(sh.file).toLowerCase());
      if (!child) continue;
      const c = walk(child, [...chain, sh.uuid], [...names, sh.name], depth + 1);
      c.parent = inst; c.sheet = sh;
    }
    return inst;
  };
  walk(root, [], [], 0);

  const dsu = new DSU();
  const pins = []; // { node, inst, ref, number, name, type, power, value, hidden }
  const labelsGlobal = new Map(), notes = { unknownLib: new Set(), buses: 0, missingRefs: 0, noConnects: 0 };
  const labelNodes = []; // { node, kind, name, inst }
  const refOf = (inst, sym) => {
    if (sym.instances.length) {
      // KiCad 7 and later: the path is the root uuid followed by the sheet uuids of the instance
      const want = inst.chain.join('/');
      const hit = sym.instances.find((i) => { const segs = i.path.split('/').filter(Boolean); return segs.slice(1).join('/') === want; }) || (inst.chain.length === 0 ? sym.instances.find((i) => i.path.split('/').filter(Boolean).length <= 1) : null);
      if (hit && hit.ref) return hit.ref;
    }
    if (root.instanceTable.size) {
      // KiCad 6: the root file holds "/sheet-uuid/.../symbol-uuid"
      const r = root.instanceTable.get('/' + [...inst.chain, sym.uuid].join('/'));
      if (r) return r;
    }
    return sym.ref;
  };

  for (const inst of instances) {
    const f = inst.file;
    const points = new Map();
    const at = (p) => { const k = pkey(p[0], p[1]); let n = points.get(k); if (n === undefined) { n = dsu.add(); points.set(k, n); } return n; };
    for (const w of f.wires) dsu.union(at(w[0]), at(w[1]));
    const inside = [...f.junctions, ...f.labels.map((l) => l.at), ...f.wires.flatMap((w) => [w[0], w[1]])];
    for (const w of f.wires) for (const p of inside) if (onInside(p, w[0], w[1])) dsu.union(at(p), at(w[0]));
    for (const j of f.junctions) at(j);
    notes.buses += f.buses; notes.noConnects += f.noConnects.length;
    for (const l of f.unknownLib) notes.unknownLib.add(l);
    for (const sym of f.symbols) {
      const ref = refOf(inst, sym);
      if (!ref) notes.missingRefs++;
      for (const p of sym.pins) {
        const node = at(p.at);
        pins.push({ node, inst: inst.id, ref, number: p.number, name: p.name, type: p.type, power: sym.power, value: sym.value, hidden: p.hidden, onBoard: sym.onBoard });
        // A power input pin of a power symbol, or a hidden power input pin of any symbol, is a global net
        // (as in KiCad). Files up to KiCad 7 name it by the pin name: on two real projects the board took the
        // pin name where a power symbol's value said otherwise. From KiCad 8 (format 20231120) the value is
        // used; that is from KiCad's documentation and not yet checked against a real KiCad 8 project.
        // When the two differ, both are kept as label candidates. PWR_FLAG has a power output pin and joins nothing.
        if (p.type === 'power_in' && (sym.power || p.hidden)) {
          const name = sym.power && f.version >= 20231120 && sym.value ? sym.value : p.name;
          if (name) {
            const g = labelsGlobal.get('pwr:' + name); if (g === undefined) labelsGlobal.set('pwr:' + name, node); else dsu.union(g, node);
            labelNodes.push({ node, kind: 'power', name, inst: inst.id });
            if (sym.power && sym.value && sym.value !== name) labelNodes.push({ node, kind: 'power-value', name: sym.value, inst: inst.id });
          }
        }
      }
    }
    const local = new Map();
    for (const l of f.labels) {
      const node = at(l.at);
      labelNodes.push({ node, kind: l.kind, name: l.name, inst: inst.id });
      if (l.kind === 'local') { const n = local.get(l.name); if (n === undefined) local.set(l.name, node); else dsu.union(n, node); }
      else if (l.kind === 'global') { const g = labelsGlobal.get('gl:' + l.name); if (g === undefined) labelsGlobal.set('gl:' + l.name, node); else dsu.union(g, node); (inst.globalHere || (inst.globalHere = new Map())).set(l.name, node); }
      else (inst.hier || (inst.hier = new Map())).set(l.name, [...(inst.hier.get(l.name) || []), node]);
    }
    // A local label and a global label of the same name on one sheet instance are one net in KiCad's
    // netlists (seen on real boards, see docs/HARDWARE_CONTEXT.md).
    for (const [name, n] of local) if (inst.globalHere && inst.globalHere.has(name)) dsu.union(n, inst.globalHere.get(name));
    inst.points = points;
    inst.at = at;
  }
  // Power symbols and global labels with the same name are the same net in KiCad.
  for (const [k, n] of labelsGlobal) if (k.startsWith('pwr:')) { const g = labelsGlobal.get('gl:' + k.slice(4)); if (g !== undefined) dsu.union(g, n); }
  // Sheet pins join the hierarchical labels of the same name inside the child instance.
  for (const inst of instances) {
    if (!inst.parent || !inst.sheet) continue;
    for (const sp of inst.sheet.pins) {
      const outer = inst.parent.at(sp.at);
      labelNodes.push({ node: outer, kind: 'sheet-pin', name: sp.name, inst: inst.parent.id });
      for (const inner of (inst.hier && inst.hier.get(sp.name)) || []) dsu.union(outer, inner);
    }
  }

  // Nets: groups that hold at least one pin of a component (references starting with # are power flags).
  const groups = new Map();
  for (const p of pins) { const r = dsu.find(p.node); (groups.get(r) || groups.set(r, { pins: [], labels: [] }).get(r)).pins.push(p); }
  for (const l of labelNodes) { const g = groups.get(dsu.find(l.node)); if (g) g.labels.push(l); }
  const instPath = new Map(instances.map((i) => [i.id, i.path]));
  const rank = { power: 0, global: 1, local: 2, hierarchical: 3, 'sheet-pin': 4, 'power-value': 5 };
  const nets = [];
  for (const g of groups.values()) {
    const comp = g.pins.filter((p) => p.ref && !p.ref.startsWith('#'));
    if (!comp.length) continue;
    // Names as written on the sheet. The "driver" follows KiCad's order: power, global, local, hierarchical;
    // a label on a higher sheet wins over a lower one. It is reported as a name candidate, not as the board's name.
    const labels = [...new Map(g.labels.map((l) => [`${l.kind}|${l.name}|${l.inst}`, l])).values()];
    labels.sort((a, b) => rank[a.kind] - rank[b.kind] || instPath.get(a.inst).length - instPath.get(b.inst).length || natural(a.name, b.name));
    const d = labels[0];
    const name = !d ? null : d.kind === 'power' || d.kind === 'global' || d.kind === 'power-value' ? d.name : instPath.get(d.inst) + d.name;
    const named = (l) => (l.kind === 'local' || l.kind === 'hierarchical' || l.kind === 'sheet-pin' ? instPath.get(l.inst) + l.name : l.name);
    const members = [...new Set(comp.map((p) => `${p.ref}.${p.number}`))].sort(natural);
    nets.push({ name, name_source: d ? d.kind : null, labels: [...new Set(labels.map((l) => l.name))].sort(natural), name_candidates: [...new Set(labels.map(named))], pins: members, pin_names: Object.fromEntries(comp.map((p) => [`${p.ref}.${p.number}`, p.name]).filter(([, n]) => n && n !== '~')) });
  }
  nets.sort((a, b) => b.pins.length - a.pins.length || natural(a.name || '', b.name || '') || natural(a.pins[0], b.pins[0]));
  const pinCount = new Map();
  for (const n of nets) for (const p of n.pins) pinCount.set(p, (pinCount.get(p) || 0) + 1);
  return {
    root: root.file, files: parsed.map((s) => ({ file: s.file, format_version: s.version || null, sheets: s.sheets.length, symbols: s.symbols.length, wires: s.wires.length, labels: s.labels.length })),
    sheet_instances: instances.map((i) => ({ path: i.path, file: i.file.file })),
    nets,
    pins_on_more_than_one_net: [...pinCount.entries()].filter(([, c]) => c > 1).map(([p]) => p).sort(natural),
    not_read: { buses: notes.buses, symbols_without_definition: [...notes.unknownLib].sort(natural), symbols_without_reference: notes.missingRefs },
    no_connect_markers: notes.noConnects,
    rule: SCHEMATIC_NET_RULE,
  };
}

/* ---------- schematic against board ---------- */

// Board nets as sets of REF.pad, from the parsed board.
export function boardNetSets(board) {
  const m = new Map();
  for (const fp of board.footprints) for (const p of fp.pads) if (p.net && p.net !== '0' && fp.ref) (m.get(p.net) || m.set(p.net, new Set()).get(p.net)).add(`${fp.ref}.${p.num}`);
  return m;
}

/**
 * Sets every schematic net against the board nets by the pins it holds (pin number = pad number).
 * Only pins of components that are on the board take part, so a part marked "not on board" changes nothing.
 * status per schematic net:
 *   same         the board has one net with exactly these pads
 *   split        the pads are on more than one board net
 *   merged       one board net holds these pads and pads of other schematic nets
 *   differs      one board net holds these pads plus pads the schematic leaves unconnected, or the reverse
 *   not-on-board none of the pins is a pad on the board
 */
export function mapSchematicToBoard(sch, board) {
  const boardSets = boardNetSets(board);
  const padNet = new Map();
  for (const [n, set] of boardSets) for (const p of set) padNet.set(p, n);
  const boardPads = new Set();
  const refs = new Set();
  for (const fp of board.footprints) if (fp.ref) { refs.add(fp.ref); for (const p of fp.pads) boardPads.add(`${fp.ref}.${p.num}`); }
  const schPinNet = new Map();
  sch.nets.forEach((n, i) => { for (const p of n.pins) schPinNet.set(p, i); });
  const rows = [];
  const counts = { same: 0, split: 0, merged: 0, differs: 0, 'not-on-board': 0 };
  sch.nets.forEach((n, i) => {
    const pins = n.pins.filter((p) => boardPads.has(p));
    const missingPads = n.pins.filter((p) => refs.has(p.slice(0, p.lastIndexOf('.'))) && !boardPads.has(p));
    if (!pins.length) { counts['not-on-board']++; rows.push({ schematic: n.name, pins: n.pins.length, status: 'not-on-board', board: [], missing_pads: missingPads }); return; }
    const bnets = [...new Set(pins.map((p) => padNet.get(p) || null))];
    const unconnected = pins.filter((p) => !padNet.has(p));
    let status;
    if (bnets.length === 1 && bnets[0] !== null) {
      const set = boardSets.get(bnets[0]);
      const extra = [...set].filter((p) => !pins.includes(p));
      if (!extra.length) status = 'same';
      else status = extra.some((p) => schPinNet.has(p) && schPinNet.get(p) !== i) ? 'merged' : 'differs';
      rows.push({ schematic: n.name, pins: n.pins.length, status, board: bnets, extra_on_board: extra, missing_pads: missingPads, name_matches: n.name ? bnets[0] === n.name : null, board_name_is_a_label: n.name ? (n.name_candidates || []).includes(bnets[0]) : null });
    } else {
      status = 'split';
      rows.push({ schematic: n.name, pins: n.pins.length, status, board: bnets.filter(Boolean), unconnected_on_board: unconnected, missing_pads: missingPads });
    }
    counts[status]++;
  });
  const onBoardOnly = [...boardSets.keys()].filter((bn) => ![...boardSets.get(bn)].some((p) => schPinNet.has(p))).sort(natural);
  const named = rows.filter((r) => r.schematic && r.status === 'same');
  return {
    counts, nets: rows,
    board_nets_without_schematic_pins: onBoardOnly,
    names: { compared: named.length, equal: named.filter((r) => r.name_matches).length, board_name_is_another_label: named.filter((r) => !r.name_matches && r.board_name_is_a_label).length, differ: named.filter((r) => !r.name_matches).map((r) => ({ schematic: r.schematic, board: r.board[0], board_name_is_a_label: r.board_name_is_a_label })).slice(0, 200) },
    basis: 'Schematic pins and board pads are matched as REF.number. A net is compared by the set of pads it holds; names are compared separately and only reported.',
  };
}
