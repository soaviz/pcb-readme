// Hardware Review: compare two or more candidate boards (revisions of one design, or alternatives).
//
// Three kinds of number, never mixed:
//   extracted  a value or a count read from the file as written
//   measured   computed from drawn geometry in the file: routed track length, board extent, filled-zone area
//   estimate   computed from where the pads are, as if routed in straight lines. A placement figure, not a route
//
// A difference between two files is reported as written. Nothing here says which candidate is better,
// why a change was made, or whether a board works. Component pairing is done only on evidence (see
// revision-diff.js matchComponents); everything else is listed as added, removed or ambiguous.
import { VERSION } from '../core.js';
import { padPosition } from '../../viz/GeometryAdapter.js';
import { trackDiff, matchComponents, alignmentOffset, arcLength, polygonArea } from '../intelligence/revision-diff.js';
import { traceNet } from '../intelligence/net-trace.js';
import { sha256Hex, byteLength } from '../hash.js';

export const COMPARISON_VERSION = '0.1';
export const COMPARISON_SCHEMA_URL = 'https://soaviz.github.io/pcb-readme/schema/hardware-comparison-0.1.json';

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true, sensitivity: 'base' });
const segLen = (s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
const padKey = (ref, num) => `${ref || '?'}.${num ?? ''}`;

export const VALUE_CLASSES = {
  extracted: 'Read from the file as written, or counted from what it contains.',
  measured: 'Computed from the drawn geometry in the file (track centre lines, outline, filled copper). Method stated per figure.',
  estimate: 'Computed from pad positions as if every connection were a straight line. A placement figure, not a routed length.',
};

// Every figure in the candidate table, with its class and how it was obtained.
export const METRICS = [
  { key: 'board_width_mm', label: 'Board width', unit: 'mm', class: 'measured', method: 'Extent of the Edge.Cuts outline; extent of copper when the file has no outline (see board_extent_basis).' },
  { key: 'board_height_mm', label: 'Board height', unit: 'mm', class: 'measured', method: 'As board_width_mm.' },
  { key: 'board_extent_basis', label: 'Extent basis', unit: '', class: 'extracted', method: 'Whether the file has an outline.' },
  { key: 'thickness_mm', label: 'Board thickness', unit: 'mm', class: 'extracted', method: 'general.thickness in the file. Null when absent.' },
  { key: 'copper_layers', label: 'Copper layers', unit: '', class: 'extracted', method: 'Copper layers declared in the layer table.' },
  { key: 'components', label: 'Components', unit: '', class: 'extracted', method: 'Footprints with pads, not marked board-only.' },
  { key: 'smd', label: 'Surface-mount', unit: '', class: 'extracted', method: 'Components without a plated through-hole pad.' },
  { key: 'through_hole', label: 'Through-hole', unit: '', class: 'extracted', method: 'Components with at least one plated through-hole pad.' },
  { key: 'back_side', label: 'On the back', unit: '', class: 'extracted', method: 'Components placed on the back layer.' },
  { key: 'pads', label: 'Pads', unit: '', class: 'extracted', method: 'Pads of the counted components.' },
  { key: 'nets_with_pads', label: 'Nets with pads', unit: '', class: 'extracted', method: 'Distinct net names on pads.' },
  { key: 'track_pieces', label: 'Track pieces', unit: '', class: 'extracted', method: 'Segments and arcs.' },
  { key: 'vias', label: 'Vias', unit: '', class: 'extracted', method: 'Via records.' },
  { key: 'routed_length_mm', label: 'Routed track length', unit: 'mm', class: 'measured', method: 'Sum of segment and arc centre-line lengths drawn in the file.' },
  { key: 'narrowest_track_mm', label: 'Narrowest track', unit: 'mm', class: 'extracted', method: 'Smallest track width in the file. Null when there are no tracks.' },
  { key: 'zone_fill_area_mm2', label: 'Filled zone area', unit: 'mm²', class: 'measured', method: 'Sum of filled-polygon areas stored in the file. Overlapping fills count twice; unfilled zones count zero.' },
  { key: 'nets_joined_by_copper', label: 'Nets joined by drawn copper', unit: '', class: 'measured', method: 'Nets with two or more pads where drawn tracks, vias, overlapping pads and stored zone fills join every pad (net-trace.js).' },
  { key: 'nets_partly_joined', label: 'Nets partly joined', unit: '', class: 'measured', method: 'Nets with copper that leaves at least one pad unjoined.' },
  { key: 'nets_without_copper', label: 'Nets with no copper', unit: '', class: 'measured', method: 'Nets with two or more pads and no track, via or zone fill of their own. Pads that overlap still count as joined.' },
  { key: 'placement_estimate_mm', label: 'Placement estimate, all nets', unit: 'mm', class: 'estimate', method: 'Sum over nets with two or more pads of the Euclidean minimum spanning tree of pad centres. Not a route.' },
  { key: 'unrouted_estimate_mm', label: 'Placement estimate, nets with no copper', unit: 'mm', class: 'estimate', method: 'The same tree length, only for nets with no copper. What is left to route, measured in straight lines. Not a route.' },
];

/* ---------- sources ---------- */

// What is known about where a candidate came from. `git` is what the caller read with git, if anything.
export function candidateSource(text, meta = {}) {
  return {
    file: meta.file || null, label: meta.label || null,
    sha256: meta.sha256 || sha256Hex(text), bytes: meta.bytes ?? byteLength(text),
    git: meta.git || null, url: meta.url || null,
  };
}

function revisionOf(board) {
  return {
    title: board.title || null, title_block_revision: board.rev || null, title_block_date: board.date || null,
    format: board.format === 'eagle' ? 'eagle' : 'kicad', format_version: board.format === 'eagle' ? board.formatVersion || null : board.version || null,
    generator: board.generator || null,
    basis: 'Title block and header of the file. A revision label is what the designer typed; it is not checked against anything.',
  };
}

/* ---------- per-net figures ---------- */

// Euclidean minimum spanning tree length over points (Prim, O(n²)).
export function mstLength(points) {
  const n = points.length;
  if (n < 2) return 0;
  const inTree = new Uint8Array(n), best = new Float64Array(n).fill(Infinity);
  best[0] = 0;
  let total = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i] < best[u])) u = i;
    inTree[u] = 1; total += best[u];
    for (let i = 0; i < n; i++) if (!inTree[i]) { const d = Math.hypot(points[i][0] - points[u][0], points[i][1] - points[u][1]); if (d < best[i]) best[i] = d; }
  }
  return total;
}

// Net Trace starts from every pad of one component. To ask "does the copper join every pad of the net" the
// start must be a single pad, so the component that owns the first pad is split in two for the call: that
// pad alone under a marker reference, and its other pads under the real one. Geometry is unchanged.
const START = '\u0000start';
function traceFromOnePad(board, net) {
  let target = null, pad = null;
  for (const fp of board.footprints) for (const p of fp.pads) if (p.net === net && (!pad || natural(padKey(fp.ref, p.num), padKey(target.ref, pad.num)) < 0)) { target = fp; pad = p; }
  const footprints = [];
  for (const fp of board.footprints) {
    if (fp !== target) { footprints.push(fp); continue; }
    footprints.push({ ...fp, ref: START, pads: [pad] }, { ...fp, pads: fp.pads.filter((p) => p !== pad) });
  }
  const t = traceNet({ ...board, footprints }, net, START);
  for (const p of t.unreached.pads) if (p.ref === START) p.ref = target.ref;
  return t;
}

// One record per net with pads: pads, drawn copper, and the straight-line placement estimate.
// `connectivity` runs Net Trace for every net with copper; it is the slow part on large boards.
export function netFigures(board, { connectivity = true } = {}) {
  const nets = new Map();
  const get = (name) => nets.get(name) || nets.set(name, { name, pads: [], points: [], refs: new Set(), pieces: 0, length: 0, vias: 0, zones: 0 }).get(name);
  for (const fp of board.footprints) for (const p of fp.pads) {
    if (!p.net || p.net === '0') continue;
    const n = get(p.net);
    n.pads.push(padKey(fp.ref, p.num)); n.points.push(padPosition(fp, p)); if (fp.ref) n.refs.add(fp.ref);
  }
  for (const s of board.segs) if (s.net && nets.has(s.net)) { const n = nets.get(s.net); n.pieces++; n.length += segLen(s); }
  for (const s of board.arcs) if (s.net && nets.has(s.net)) { const n = nets.get(s.net); n.pieces++; n.length += arcLength(s); }
  for (const v of board.vias) if (v.net && nets.has(v.net)) nets.get(v.net).vias++;
  for (const z of board.zones) if (z.net && nets.has(z.net)) nets.get(z.net).zones++;
  const out = [];
  for (const n of nets.values()) {
    const rec = {
      name: n.name, pads: n.pads.length, components: n.refs.size,
      routed: { pieces: n.pieces, length_mm: r3(n.length), vias: n.vias, zone_fills: n.zones },
      estimate: { mst_mm: r3(mstLength(n.points)) },
      copper: { status: 'not-checked', reached_pads: null },
      pad_list: n.pads.sort(natural),
    };
    if (n.pads.length < 2) rec.copper.status = 'single-pad';
    else if (connectivity) {
      const t = traceFromOnePad(board, n.name);
      const unreached = t.unreached.pads.length;
      rec.copper.reached_pads = n.pads.length - unreached;
      rec.copper.status = unreached === 0 ? 'joined' : n.pieces || n.vias || n.zones || rec.copper.reached_pads > 1 ? 'partial' : 'none';
      rec.copper.unreached = t.unreached.pads.map((p) => padKey(p.ref, p.num)).sort(natural);
    }
    out.push(rec);
  }
  return out.sort((a, b) => b.pads - a.pads || natural(a.name, b.name));
}

export function candidateMetrics(board, opts = {}) {
  const s = board.stats;
  const nets = netFigures(board, opts);
  const multi = nets.filter((n) => n.pads >= 2);
  const count = (st) => (opts.connectivity === false ? null : multi.filter((n) => n.copper.status === st).length);
  const zoneArea = board.zones.reduce((a, z) => a + polygonArea(z.pts), 0);
  const metrics = {
    board_width_mm: s.width, board_height_mm: s.height, board_extent_basis: s.outline ? 'outline' : 'copper extent (no outline)',
    thickness_mm: board.thickness ?? null, copper_layers: s.layers, components: s.components, smd: s.smd, through_hole: s.tht,
    back_side: s.back, pads: s.pads, nets_with_pads: nets.length, track_pieces: s.tracks, vias: s.vias,
    routed_length_mm: s.trackLength, narrowest_track_mm: s.tracks ? s.minTrack : null, zone_fill_area_mm2: r1(zoneArea),
    nets_joined_by_copper: count('joined'), nets_partly_joined: count('partial'),
    nets_without_copper: opts.connectivity === false ? multi.filter((n) => !n.routed.pieces && !n.routed.vias && !n.routed.zone_fills).length : count('none'),
    placement_estimate_mm: r1(multi.reduce((a, n) => a + n.estimate.mst_mm, 0)),
    unrouted_estimate_mm: r1(multi.filter((n) => !n.routed.pieces && !n.routed.vias && !n.routed.zone_fills).reduce((a, n) => a + n.estimate.mst_mm, 0)),
  };
  return { metrics, nets };
}

/* ---------- semantic diff of two boards ---------- */

function componentRecord(fp, index) {
  return { index, ref: fp.ref || null, value: fp.val || null, footprint: fp.name || null, side: fp.side === 'B' ? 'back' : 'front', x_mm: r3(fp.x), y_mm: r3(fp.y), rotation_deg: fp.rot || 0, pads: fp.pads.length };
}

export function diffBoards(before, after, { align = 'file', manual = [], connectivity = true, figuresBefore = null, figuresAfter = null } = {}) {
  const offset = alignmentOffset(before, after, align);
  const match = matchComponents(before, after, { offset, manual });
  const changed = [];
  let unchanged = 0;
  // Pad identity across the two files: a pad of a matched component keeps the AFTER reference, so a
  // renamed reference does not show up as a net change.
  const nameBefore = new Map(), nameAfter = new Map();
  for (const p of match.pairs) {
    const a = before.footprints[p.before], b = after.footprints[p.after];
    nameBefore.set(p.before, b.ref || a.ref); nameAfter.set(p.after, b.ref || a.ref);
    const c = {};
    if (a.ref !== b.ref) c.reference = { from: a.ref || null, to: b.ref || null };
    if ((a.val || '') !== (b.val || '')) c.value = { from: a.val || null, to: b.val || null };
    if ((a.name || '') !== (b.name || '')) c.footprint = { from: a.name || null, to: b.name || null };
    const d = p.delta;
    if (d && d.distanceMm > 0.0005) c.moved = { dx_mm: r3(d.dx), dy_mm: r3(d.dy), distance_mm: r3(d.distanceMm) };
    if (d && d.rotationDeg !== null && Math.abs(d.rotationDeg) > 1e-6) c.rotated = { from_deg: a.rot || 0, to_deg: b.rot || 0, delta_deg: r3(d.rotationDeg) };
    if (d && d.sideChanged) c.side = { from: a.side === 'B' ? 'back' : 'front', to: b.side === 'B' ? 'back' : 'front' };
    const padsA = new Map(a.pads.map((q) => [String(q.num), q.net || ''])), padsB = new Map(b.pads.map((q) => [String(q.num), q.net || '']));
    const padNets = [];
    for (const num of [...new Set([...padsA.keys(), ...padsB.keys()])].sort(natural)) {
      const x = padsA.has(num) ? padsA.get(num) : undefined, y = padsB.has(num) ? padsB.get(num) : undefined;
      if (x !== y) padNets.push({ pad: num, from: x === undefined ? null : x || '(no net)', to: y === undefined ? null : y || '(no net)', ...(x === undefined ? { pad_added: true } : y === undefined ? { pad_removed: true } : {}) });
    }
    if (padNets.length) c.pad_nets = padNets;
    if (Object.keys(c).length) changed.push({ ref: b.ref || a.ref || null, match: p.method, before_index: p.before, after_index: p.after, changes: c });
    else unchanged++;
  }
  const rec = (board, i) => componentRecord(board.footprints[i], i);

  // Net membership as sets of REF.pad, with matched references carried over.
  const members = (board, names) => {
    const m = new Map();
    board.footprints.forEach((fp, i) => {
      const ref = names.has(i) ? names.get(i) : fp.ref;
      for (const p of fp.pads) if (p.net && p.net !== '0') (m.get(p.net) || m.set(p.net, new Set()).get(p.net)).add(padKey(ref, p.num));
    });
    return m;
  };
  const NA = members(before, nameBefore), NB = members(after, nameAfter);
  const sig = (set) => [...set].sort(natural).join(' ');
  const netsAdded = [], netsRemoved = [], membership = [], sameName = [];
  let netsUnchanged = 0;
  for (const [name, set] of NB) {
    if (!NA.has(name)) { netsAdded.push(name); continue; }
    const old = NA.get(name);
    const joined = [...set].filter((k) => !old.has(k)).sort(natural), left = [...old].filter((k) => !set.has(k)).sort(natural);
    if (joined.length || left.length) membership.push({ name, joined, left }); else netsUnchanged++;
  }
  for (const name of NA.keys()) if (!NB.has(name)) netsRemoved.push(name);
  // A net that disappeared under one name and appeared under another with exactly the same pads.
  const bySigA = new Map(netsRemoved.map((n) => [sig(NA.get(n)), n]));
  for (const n of netsAdded) { const hit = bySigA.get(sig(NB.get(n))); if (hit) sameName.push({ before: hit, after: n, pads: NB.get(n).size }); }

  const td = trackDiff(before, after, { offset });
  const fa = figuresBefore || netFigures(before, { connectivity }), fb = figuresAfter || netFigures(after, { connectivity });
  const byName = (list) => new Map(list.map((n) => [n.name, n]));
  const ma = byName(fa), mb = byName(fb);
  const netRouting = [];
  for (const name of [...new Set([...ma.keys(), ...mb.keys()])].sort(natural)) {
    const x = ma.get(name), y = mb.get(name);
    const lx = x ? x.routed.length_mm : null, ly = y ? y.routed.length_mm : null;
    const sx = x ? x.copper.status : null, sy = y ? y.copper.status : null;
    const vx = x ? x.routed.vias : null, vy = y ? y.routed.vias : null;
    if (lx !== ly || sx !== sy || vx !== vy) {
      netRouting.push({
        name,
        routed_length_mm: { from: lx, to: ly, delta: lx !== null && ly !== null ? r3(ly - lx) : null, class: 'measured' },
        vias: { from: vx, to: vy },
        copper: { from: sx, to: sy },
        estimate_mm: { from: x ? x.estimate.mst_mm : null, to: y ? y.estimate.mst_mm : null, class: 'estimate' },
      });
    }
  }
  const viaRec = (v) => ({ x_mm: r3(v.x), y_mm: r3(v.y), diameter_mm: r3(v.size), drill_mm: r3(v.drill), net: v.net || null });

  return {
    alignment: { mode: align, offset_mm: offset.map(r3), note: align === 'file' ? 'File coordinates are compared as they are. Nothing checks that the two files share an origin.' : 'The minimum corners of the two bounding boxes were put on top of each other.' },
    components: {
      matched: match.pairs.length, unchanged, changed: changed.sort((a, b) => natural(a.ref, b.ref)),
      added: match.added.map((i) => rec(after, i)), removed: match.removed.map((i) => rec(before, i)),
      ambiguous: match.ambiguous.map((g) => ({ ref: g.ref, reason: g.reason, before: g.before.map((i) => rec(before, i)), after: g.after.map((i) => rec(after, i)) })),
      by_match: match.pairs.reduce((o, p) => ({ ...o, [p.method]: (o[p.method] || 0) + 1 }), {}),
      rule: match.method.rule,
    },
    nets: {
      unchanged: netsUnchanged, added: netsAdded.sort(natural), removed: netsRemoved.sort(natural),
      membership_changed: membership.sort((a, b) => natural(a.name, b.name)), same_pads_other_name: sameName,
      rule: 'Pads are named REF.pad. Pads of components paired across the files carry the later reference. A net in both files is compared by its set of pads.',
    },
    routing: {
      tracks: {
        unchanged: td.unchanged.length, added: td.added.length, removed: td.removed.length,
        added_length_mm: r3(td.metrics.addedLength), removed_length_mm: r3(td.metrics.removedLength),
        same_path_recut_length_mm: r3(td.metrics.samePathLength), new_copper_length_mm: r3(td.metrics.newCopperLength), gone_copper_length_mm: r3(td.metrics.goneCopperLength),
        by_layer: Object.fromEntries(Object.entries(td.metrics.byLayer).map(([k, v]) => [k, { added: v.added, removed: v.removed, added_length_mm: r3(v.addedLength), removed_length_mm: r3(v.removedLength) }])),
      },
      vias: { unchanged: td.vias.unchanged.length, added: td.vias.added.map((k) => viaRec(after.vias[k])), removed: td.vias.removed.map((k) => viaRec(before.vias[k])) },
      zones: { before_fills: td.zones.total.before.fills, after_fills: td.zones.total.after.fills, identical_fills: td.zones.total.identical, before_area_mm2: r1(td.zones.total.before.area), after_area_mm2: r1(td.zones.total.after.area) },
      nets: netRouting,
      method: td.method,
    },
    _trackDiff: td, // for the overlay; dropped from exported JSON
  };
}

/* ---------- N candidates ---------- */

// candidates: [{ board, text?, source?: {...}, label? }]. The first is the baseline unless `baseline` says otherwise.
export function compareCandidates(candidates, { baseline = 0, align = 'file', connectivity = true, now } = {}) {
  if (!Array.isArray(candidates) || candidates.length < 2) throw new Error('A comparison needs at least two boards.');
  if (baseline < 0 || baseline >= candidates.length) throw new Error(`There is no candidate ${baseline + 1} to use as the baseline.`);
  const ids = candidates.map((_, i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : ''));
  const prepared = candidates.map((c, i) => {
    const src = c.source || (c.text != null ? candidateSource(c.text, { file: c.file, label: c.label }) : { file: c.file || null, label: c.label || null, sha256: null, bytes: null, git: null, url: null });
    const m = candidateMetrics(c.board, { connectivity });
    return { id: ids[i], label: c.label || src.label || src.file || c.board.title || ids[i], board: c.board, source: src, ...m };
  });
  const base = prepared[baseline];
  const diffs = prepared.filter((_, i) => i !== baseline).map((p) => {
    const d = diffBoards(base.board, p.board, { align, connectivity, figuresBefore: base.nets, figuresAfter: p.nets });
    return { from: base.id, to: p.id, ...d };
  });
  const sameFile = [];
  for (let i = 0; i < prepared.length; i++) for (let j = i + 1; j < prepared.length; j++) if (prepared[i].source.sha256 && prepared[i].source.sha256 === prepared[j].source.sha256) sameFile.push([prepared[i].id, prepared[j].id]);
  return {
    $schema: COMPARISON_SCHEMA_URL,
    comparison_version: COMPARISON_VERSION,
    generated: { tool: 'pcb-readme', tool_version: VERSION, at: now || new Date().toISOString(), method: 'Deterministic comparison of the files. No AI model was used. Nothing here ranks the candidates.' },
    value_classes: VALUE_CLASSES,
    metric_definitions: METRICS,
    baseline: base.id,
    candidates: prepared.map((p) => ({ id: p.id, label: p.label, source: p.source, revision: revisionOf(p.board), metrics: p.metrics })),
    identical_files: sameFile,
    diffs: diffs.map(({ _trackDiff, ...rest }) => rest),
    limits: [
      'A difference is what the two files say. It is not a judgement about which candidate is better or correct.',
      'Placement estimates are straight lines between pad centres. They are not routes and they ignore layers, keep-outs and design rules.',
      'Joined by drawn copper means the copper outlines in the file touch. It is not a design rule check and says nothing about clearance, current or signal quality.',
      'Zone fills are read as stored. A board saved without refilling its zones may show nets as not joined that KiCad would join after a refill.',
      'Pads, text and graphics other than tracks, vias and zone fills are not compared geometrically.',
    ],
    _internal: { prepared, diffs }, // overlay drawing; not exported
  };
}

// The JSON document without the parts that only the drawing uses. Per-net figures are added with { nets: true }.
export function comparisonJson(doc, { nets = false } = {}) {
  const { _internal, ...rest } = doc;
  if (nets && _internal) rest.candidate_nets = Object.fromEntries(_internal.prepared.map((p) => [p.id, p.nets.map(({ pad_list, ...n }) => n)]));
  return JSON.stringify(rest, null, 2) + '\n';
}

/* ---------- Markdown ---------- */

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const fmt = (v, unit) => (v === null || v === undefined ? 'not recorded' : typeof v === 'number' ? v.toLocaleString('en-US') + (unit ? ' ' + unit : '') : cell(v));
const signed = (v) => (v > 0 ? '+' : '') + v.toLocaleString('en-US');
const list = (a, n = 12) => (a.length ? a.slice(0, n).map(cell).join(', ') + (a.length > n ? ` and ${a.length - n} more` : '') : 'none');

export function comparisonMarkdown(doc) {
  const L = [];
  const C = doc.candidates;
  L.push(`# Hardware review: ${C.map((c) => cell(c.label)).join(' · ')}`, '');
  L.push(`Generated by pcb-readme ${doc.generated.tool_version}. ${doc.generated.method} Baseline: ${doc.baseline}.`, '');
  L.push('## Candidates', '', '| | File | SHA-256 | Revision in title block | Format |', '| --- | --- | --- | --- | --- |');
  for (const c of C) L.push(`| ${c.id} | ${cell(c.source.file || c.label)}${c.source.git ? ` at \`${cell(c.source.git.ref)}\` (${cell((c.source.git.commit || '').slice(0, 12))})` : ''} | ${c.source.sha256 ? '`' + c.source.sha256.slice(0, 16) + '…`' : 'not recorded'} | ${fmt(c.revision.title_block_revision)}${c.revision.title_block_date ? ', ' + cell(c.revision.title_block_date) : ''} | ${cell(c.revision.format)} ${fmt(c.revision.format_version)} |`);
  if (doc.identical_files.length) L.push('', `Identical files: ${doc.identical_files.map((p) => p.join(' = ')).join(', ')}.`);
  L.push('', '## Figures', '', 'Class: **extracted** is read from the file, **measured** is computed from drawn geometry, **estimate** is a straight-line placement figure and not a route.', '');
  L.push(`| Figure | Class | ${C.map((c) => c.id).join(' | ')} |`, `| --- | --- | ${C.map(() => '---:').join(' | ')} |`);
  for (const m of doc.metric_definitions) L.push(`| ${m.label} | ${m.class} | ${C.map((c) => fmt(c.metrics[m.key], m.unit)).join(' | ')} |`);
  for (const d of doc.diffs) {
    const comp = d.components, nets = d.nets, rt = d.routing;
    L.push('', `## ${d.from} → ${d.to}`, '', `Alignment: ${d.alignment.mode}. ${d.alignment.note}`, '');
    L.push('### Components', '', `${comp.matched} paired (${Object.entries(comp.by_match).map(([k, v]) => `${v} by ${k}`).join(', ') || 'none'}), ${comp.unchanged} unchanged, ${comp.changed.length} changed, ${comp.added.length} added, ${comp.removed.length} removed, ${comp.ambiguous.length} not paired because the evidence is ambiguous.`, '');
    if (comp.changed.length) {
      L.push('| Component | Change |', '| --- | --- |');
      for (const ch of comp.changed.slice(0, 60)) {
        const x = ch.changes, parts = [];
        if (x.reference) parts.push(`reference ${cell(x.reference.from)} → ${cell(x.reference.to)}`);
        if (x.value) parts.push(`value "${cell(x.value.from)}" → "${cell(x.value.to)}"`);
        if (x.footprint) parts.push(`footprint ${cell(x.footprint.from)} → ${cell(x.footprint.to)}`);
        if (x.moved) parts.push(`moved ${x.moved.distance_mm} mm (dx ${signed(x.moved.dx_mm)}, dy ${signed(x.moved.dy_mm)})`);
        if (x.rotated) parts.push(`rotated ${x.rotated.from_deg}° → ${x.rotated.to_deg}°`);
        if (x.side) parts.push(`side ${x.side.from} → ${x.side.to}`);
        if (x.pad_nets) parts.push(`pad nets: ${x.pad_nets.slice(0, 6).map((p) => `${cell(p.pad)} ${cell(p.from ?? 'absent')} → ${cell(p.to ?? 'absent')}`).join('; ')}${x.pad_nets.length > 6 ? ` and ${x.pad_nets.length - 6} more` : ''}`);
        L.push(`| ${cell(ch.ref)} | ${parts.join('; ')} |`);
      }
      if (comp.changed.length > 60) L.push('', `${comp.changed.length - 60} more changed components are in the JSON.`);
    }
    if (comp.added.length) L.push('', `Added: ${list(comp.added.map((c) => `${c.ref || '(no reference)'} ${c.value || ''}`.trim()), 20)}`);
    if (comp.removed.length) L.push('', `Removed: ${list(comp.removed.map((c) => `${c.ref || '(no reference)'} ${c.value || ''}`.trim()), 20)}`);
    if (comp.ambiguous.length) L.push('', `Not paired: ${list(comp.ambiguous.map((a) => `${a.ref} (${a.reason})`), 20)}`);
    L.push('', '### Nets', '', `${nets.unchanged} nets have the same pads, ${nets.membership_changed.length} changed pads, ${nets.added.length} are new and ${nets.removed.length} are gone.`, '');
    if (nets.same_pads_other_name.length) L.push(`Same pads under another name: ${list(nets.same_pads_other_name.map((s) => `${s.before} → ${s.after}`))}.`, '');
    if (nets.membership_changed.length) {
      L.push('| Net | Pads joined | Pads left |', '| --- | --- | --- |');
      for (const m of nets.membership_changed.slice(0, 40)) L.push(`| ${cell(m.name)} | ${list(m.joined, 8)} | ${list(m.left, 8)} |`);
    }
    if (nets.added.length) L.push('', `New nets: ${list(nets.added, 20)}`);
    if (nets.removed.length) L.push('', `Gone nets: ${list(nets.removed, 20)}`);
    const t = rt.tracks;
    L.push('', '### Tracks, vias and zones', '', '| | |', '| --- | --- |');
    L.push(`| Track pieces unchanged / added / removed | ${t.unchanged} / ${t.added} / ${t.removed} |`);
    L.push(`| Added / removed length (measured) | ${t.added_length_mm} mm / ${t.removed_length_mm} mm |`);
    L.push(`| Of which only cut differently | ${t.same_path_recut_length_mm} mm |`);
    L.push(`| Vias unchanged / added / removed | ${rt.vias.unchanged} / ${rt.vias.added.length} / ${rt.vias.removed.length} |`);
    L.push(`| Zone fills before / after / identical | ${rt.zones.before_fills} / ${rt.zones.after_fills} / ${rt.zones.identical_fills} |`);
    if (rt.nets.length) {
      L.push('', 'Nets whose routing differs. Routed length is **measured** from drawn tracks; the tree length is an **estimate** from pad positions.', '');
      L.push('| Net | Routed length | Vias | Copper | Placement estimate |', '| --- | ---: | ---: | --- | ---: |');
      const ab = (v, unit) => (v === null ? 'absent' : fmt(v, unit));
      for (const n of rt.nets.slice(0, 40)) L.push(`| ${cell(n.name)} | ${ab(n.routed_length_mm.from, 'mm')} → ${ab(n.routed_length_mm.to, 'mm')} | ${ab(n.vias.from)} → ${ab(n.vias.to)} | ${ab(n.copper.from)} → ${ab(n.copper.to)} | ${ab(n.estimate_mm.from, 'mm')} → ${ab(n.estimate_mm.to, 'mm')} |`);
      if (rt.nets.length > 40) L.push('', `${rt.nets.length - 40} more nets are in the JSON.`);
    }
  }
  L.push('', '## Limits', '');
  for (const x of doc.limits) L.push(`- ${x}`);
  L.push('');
  return L.join('\n');
}
