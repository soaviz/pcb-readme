// Design Intent Compiler. A person writes what the board must satisfy in design-intent.json. This module
// checks that file (structure, version, every reference to a part or a net), compiles it into a list of
// checks, and evaluates each check against the facts read from the board file (and the schematic, if given).
//
// The intent file holds requirements. It is never mixed with the passport, which holds facts. A result
// is "pass" or "fail" only when the files give enough to decide; otherwise it is "unknown", with the reason.
// Nothing here is a design rule check, a simulation or an electrical analysis.
import { VERSION } from '../core.js';
import { componentBox, padPosition } from '../../viz/GeometryAdapter.js';
import { netFigures } from '../review/compare.js';
import { tessellateArc } from '../intelligence/revision-diff.js';
import { sha256Hex } from '../hash.js';

export const INTENT_VERSION = '0.1';
export const INTENT_SCHEMA_URL = 'https://soaviz.github.io/pcb-readme/schema/design-intent-0.1.json';
export const INTENT_REPORT_VERSION = '0.1';

const r3 = (v) => Math.round(v * 1000) / 1000;
const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true, sensitivity: 'base' });

// Every requirement kind: the fields it needs, and what it checks. Used for validation and documentation.
export const REQUIREMENT_KINDS = {
  component_present: { needs: { ref: 'string' }, text: 'A component with this reference is on the board.' },
  component_side: { needs: { ref: 'string', side: ['front', 'back'] }, text: 'The component is on this side.' },
  component_rotation: { needs: { ref: 'string', allowed_deg: 'number[]' }, text: 'The footprint rotation is one of these angles.' },
  component_in_region: { needs: { ref: 'string', region: 'region' }, text: 'The footprint origin lies inside the rectangle.' },
  edge_clearance_min: { needs: { ref: 'string', min_mm: 'number' }, text: 'The pads of the component keep at least this distance from the board outline.' },
  distance_max: { needs: { a: 'string', b: 'string', max_mm: 'number' }, text: 'The footprint origins of two components are at most this far apart.' },
  distance_min: { needs: { a: 'string', b: 'string', min_mm: 'number' }, text: 'The footprint origins of two components are at least this far apart.' },
  net_routed: { needs: { net: 'string' }, text: 'Drawn copper joins every pad of the net.' },
  net_length_max: { needs: { net: 'string', max_mm: 'number' }, text: 'The routed track length of the net is at most this.' },
  net_length_match: { needs: { nets: 'string[]', tolerance_mm: 'number' }, text: 'The routed track lengths of these nets differ by at most the tolerance.' },
  net_width_min: { needs: { net: 'string', min_mm: 'number' }, text: 'Every track of the net is at least this wide.' },
  net_vias_max: { needs: { net: 'string', max: 'number' }, text: 'The net has at most this many vias.' },
  net_layers: { needs: { net: 'string', allowed: 'string[]' }, text: 'Every track of the net is on one of these copper layers.' },
  pads_on_net: { needs: { net: 'string', pads: 'string[]' }, text: 'These pads (REF.pad) are on the net.' },
  board_size_max: { needs: { width_mm: 'number', height_mm: 'number' }, text: 'The board extent fits in this width and height.' },
  copper_layers: { needs: { count: 'number' }, text: 'The board has exactly this many copper layers.' },
  part_number_present: { needs: { refs: 'string[]' }, text: 'A manufacturer part number is typed into a schematic field of each component.' },
};
// Fields a component constraint may set; each becomes one check per matched component.
export const CONSTRAINT_FIELDS = { side: 'component_side', rotation_deg: 'component_rotation', region: 'component_in_region', min_edge_clearance_mm: 'edge_clearance_min' };

/* ---------- validation ---------- */

function typeOk(v, t) {
  if (Array.isArray(t)) return t.includes(v);
  if (t === 'string') return typeof v === 'string' && v.length > 0;
  if (t === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (t === 'string[]') return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x);
  if (t === 'number[]') return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
  if (t === 'region') return v && typeof v === 'object' && ['x_mm', 'y_mm'].every((k) => Array.isArray(v[k]) && v[k].length === 2 && v[k].every(Number.isFinite) && v[k][0] <= v[k][1]);
  return false;
}

// Structure of the file, independent of any board. Returns a list of problems (empty when valid).
export function validateIntent(intent) {
  const errors = [];
  if (!intent || typeof intent !== 'object' || Array.isArray(intent)) return ['The design intent must be a JSON object.'];
  if (intent.intent_version !== INTENT_VERSION) errors.push(`intent_version must be "${INTENT_VERSION}" (this tool reads version ${INTENT_VERSION}), got ${JSON.stringify(intent.intent_version)}.`);
  const reqs = intent.requirements ?? [];
  const cons = intent.component_constraints ?? [];
  if (!Array.isArray(reqs)) errors.push('requirements must be a list.');
  if (!Array.isArray(cons)) errors.push('component_constraints must be a list.');
  const ids = new Set();
  const seeId = (id, where) => { if (typeof id !== 'string' || !id) errors.push(`${where}: every entry needs an id.`); else if (ids.has(id)) errors.push(`${where}: the id "${id}" is used twice.`); else ids.add(id); };
  if (Array.isArray(reqs)) reqs.forEach((r, i) => {
    const where = `requirements[${i}]`;
    if (!r || typeof r !== 'object') { errors.push(`${where} must be an object.`); return; }
    seeId(r.id, where);
    const k = REQUIREMENT_KINDS[r.kind];
    if (!k) { errors.push(`${where}: unknown kind ${JSON.stringify(r.kind)}. Known kinds: ${Object.keys(REQUIREMENT_KINDS).join(', ')}.`); return; }
    for (const [field, t] of Object.entries(k.needs)) if (!typeOk(r[field], t)) errors.push(`${where} (${r.kind}): "${field}" must be ${Array.isArray(t) ? 'one of ' + t.join(', ') : t}.`);
  });
  if (Array.isArray(cons)) cons.forEach((c, i) => {
    const where = `component_constraints[${i}]`;
    if (!c || typeof c !== 'object') { errors.push(`${where} must be an object.`); return; }
    seeId(c.id, where);
    const m = c.match;
    if (!m || typeof m !== 'object' || !['refs', 'ref_prefix', 'footprint', 'value'].some((k) => k in m)) errors.push(`${where}: "match" needs refs, ref_prefix, footprint or value.`);
    else {
      if ('refs' in m && !typeOk(m.refs, 'string[]')) errors.push(`${where}: match.refs must be a list of references.`);
      for (const k of ['ref_prefix', 'footprint', 'value']) if (k in m && !typeOk(m[k], 'string')) errors.push(`${where}: match.${k} must be text.`);
    }
    const set = Object.keys(CONSTRAINT_FIELDS).filter((k) => k in c);
    if (!set.length) errors.push(`${where}: set at least one of ${Object.keys(CONSTRAINT_FIELDS).join(', ')}.`);
    if ('side' in c && !typeOk(c.side, ['front', 'back'])) errors.push(`${where}: side must be front or back.`);
    if ('rotation_deg' in c && !typeOk(c.rotation_deg, 'number[]')) errors.push(`${where}: rotation_deg must be a list of angles.`);
    if ('region' in c && !typeOk(c.region, 'region')) errors.push(`${where}: region needs x_mm and y_mm as [min, max].`);
    if ('min_edge_clearance_mm' in c && !typeOk(c.min_edge_clearance_mm, 'number')) errors.push(`${where}: min_edge_clearance_mm must be a number.`);
  });
  return errors;
}

/* ---------- compile ---------- */

function matchComponents(board, m) {
  const out = [];
  for (const fp of board.footprints) {
    if (!fp.pads.length || !fp.ref) continue;
    if (m.refs && !m.refs.includes(fp.ref)) continue;
    if (m.ref_prefix && !(fp.ref.startsWith(m.ref_prefix) && /^\d/.test(fp.ref.slice(m.ref_prefix.length)))) continue;
    if (m.footprint && !String(fp.name || '').toLowerCase().includes(m.footprint.toLowerCase())) continue;
    if (m.value && String(fp.val || '') !== m.value) continue;
    out.push(fp.ref);
  }
  return [...new Set(out)].sort(natural);
}

// The intent as a flat list of checks. Component constraints expand into one check per matched component.
export function compileIntent(intent, board) {
  const errors = validateIntent(intent);
  if (errors.length) { const e = new Error('The design intent file is not valid:\n- ' + errors.join('\n- ')); e.problems = errors; throw e; }
  const checks = [];
  for (const r of intent.requirements || []) checks.push({ id: r.id, kind: r.kind, from: { requirement: r.id }, params: r, note: r.note || null });
  const unmatched = [];
  for (const c of intent.component_constraints || []) {
    const refs = matchComponents(board, c.match);
    if (!refs.length) unmatched.push(c.id);
    for (const ref of refs) for (const [field, kind] of Object.entries(CONSTRAINT_FIELDS)) {
      if (!(field in c)) continue;
      const params = { ref, ...(kind === 'component_side' ? { side: c.side } : kind === 'component_rotation' ? { allowed_deg: c.rotation_deg } : kind === 'component_in_region' ? { region: c.region } : { min_mm: c.min_edge_clearance_mm }) };
      checks.push({ id: `${c.id}:${ref}:${field}`, kind, from: { constraint: c.id, match: c.match }, params, note: c.note || null });
    }
  }
  return { checks, unmatched_constraints: unmatched };
}

/* ---------- evaluate ---------- */

// Outline as segments (arcs and circles cut into short chords). Empty when the file has no outline.
function outlineSegments(board) {
  const segs = [];
  for (const g of board.edges || []) {
    if (g.t === 'line') segs.push([g.a, g.b]);
    else if (g.t === 'rect') { const p = [g.a, [g.b[0], g.a[1]], g.b, [g.a[0], g.b[1]]]; for (let i = 0; i < 4; i++) segs.push([p[i], p[(i + 1) % 4]]); }
    else if (g.t === 'arc') { const pts = tessellateArc(g, 0.005); for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]); }
    else if (g.t === 'circle') { const n = 180; for (let i = 0; i < n; i++) { const a0 = (2 * Math.PI * i) / n, a1 = (2 * Math.PI * (i + 1)) / n; segs.push([[g.c[0] + g.r * Math.cos(a0), g.c[1] + g.r * Math.sin(a0)], [g.c[0] + g.r * Math.cos(a1), g.c[1] + g.r * Math.sin(a1)]]); } }
    else if (g.t === 'poly') for (let i = 0; i < g.pts.length; i++) segs.push([g.pts[i], g.pts[(i + 1) % g.pts.length]]);
  }
  return segs;
}
const pointSeg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
};
// Smallest distance from the copper of any pad (as a rotated rectangle's corners and edge midpoints, or the
// circle of a round pad) to the outline. Pad copper only: courtyards and silkscreen are not read.
function edgeClearance(fp, segs) {
  let best = Infinity;
  for (const p of fp.pads) {
    const [cx, cy] = padPosition(fp, p);
    if (p.shape === 'circle') { for (const [a, b] of segs) best = Math.min(best, pointSeg([cx, cy], a, b) - p.w / 2); continue; }
    const t = (-((fp.rot || 0) + (p.rot || 0)) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    const hw = p.w / 2, hh = p.h / 2;
    const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh], [0, -hh], [hw, 0], [0, hh], [-hw, 0]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
    for (const q of pts) for (const [a, b] of segs) best = Math.min(best, pointSeg(q, a, b));
  }
  return best;
}

export function evaluateIntent(intent, board, { schematic = null, source = null, now, intentText = null } = {}) {
  const { checks, unmatched_constraints } = compileIntent(intent, board);
  const byRef = new Map();
  for (const fp of board.footprints) if (fp.ref && fp.pads.length) (byRef.get(fp.ref) || byRef.set(fp.ref, []).get(fp.ref)).push(fp);
  let figs = null;
  const nets = () => figs || (figs = new Map(netFigures(board).map((n) => [n.name, n])));
  const tracksOf = (net) => [...board.segs, ...board.arcs].filter((s) => s.net === net);
  const segs = outlineSegments(board);
  const sch = schematic ? new Map(schematic.components.map((c) => [c.ref, c])) : null;

  const ex = (what, value, extra = {}) => ({ what, value, class: 'extracted', ...extra });
  const me = (what, value, method) => ({ what, value, class: 'measured', method });
  const one = (ref) => {
    const list = byRef.get(ref);
    if (!list) return { err: { status: 'unknown', reason: `No component ${ref} is in the board file.` } };
    if (list.length > 1) return { err: { status: 'unknown', reason: `${list.length} components share the reference ${ref}.` } };
    return { fp: list[0] };
  };
  const netRec = (name) => nets().get(name) || null;

  const evaluate = (c) => {
    const p = c.params;
    switch (c.kind) {
      case 'component_present': { const l = byRef.get(p.ref); return l ? { status: 'pass', evidence: [ex('components with this reference', l.length)] } : { status: 'fail', reason: `No component ${p.ref} is in the board file.`, evidence: [ex('components with this reference', 0)] }; }
      case 'component_side': { const { fp, err } = one(p.ref); if (err) return err; const side = fp.side === 'B' ? 'back' : 'front'; return { status: side === p.side ? 'pass' : 'fail', evidence: [ex('side', side)] }; }
      case 'component_rotation': { const { fp, err } = one(p.ref); if (err) return err; const r = (((fp.rot || 0) % 360) + 360) % 360; return { status: p.allowed_deg.some((a) => Math.abs((((a % 360) + 360) % 360) - r) < 1e-6) ? 'pass' : 'fail', evidence: [ex('rotation_deg', fp.rot || 0)] }; }
      case 'component_in_region': { const { fp, err } = one(p.ref); if (err) return err; const inside = fp.x >= p.region.x_mm[0] && fp.x <= p.region.x_mm[1] && fp.y >= p.region.y_mm[0] && fp.y <= p.region.y_mm[1]; return { status: inside ? 'pass' : 'fail', evidence: [ex('origin_mm', [r3(fp.x), r3(fp.y)])] }; }
      case 'edge_clearance_min': {
        const { fp, err } = one(p.ref); if (err) return err;
        if (!segs.length) return { status: 'unknown', reason: 'The board file has no outline (Edge.Cuts).' };
        const d = edgeClearance(fp, segs);
        return { status: d >= p.min_mm - 1e-9 ? 'pass' : 'fail', evidence: [me('pad_to_outline_mm', r3(d), 'Smallest distance from pad copper (rectangle corners and edge midpoints, or circle) to the outline. Courtyard and silkscreen are not read.')] };
      }
      case 'distance_max': case 'distance_min': {
        const A = one(p.a), B = one(p.b);
        if (A.err) return A.err; if (B.err) return B.err;
        const d = Math.hypot(A.fp.x - B.fp.x, A.fp.y - B.fp.y);
        const ok = c.kind === 'distance_max' ? d <= p.max_mm + 1e-9 : d >= p.min_mm - 1e-9;
        return { status: ok ? 'pass' : 'fail', evidence: [me('origin_distance_mm', r3(d), 'Straight line between footprint origins as written in the file.')] };
      }
      case 'net_routed': {
        const n = netRec(p.net); if (!n) return { status: 'unknown', reason: `No net ${p.net} with pads is in the board file.` };
        if (n.pads < 2) return { status: 'not_applicable', reason: 'The net has one pad.' };
        return { status: n.copper.status === 'joined' ? 'pass' : 'fail', evidence: [me('copper', n.copper.status, 'Net Trace from one pad over drawn tracks, vias, pads and stored zone fills.'), me('pads_reached', `${n.copper.reached_pads} of ${n.pads}`, 'As above.')] };
      }
      case 'net_length_max': {
        const n = netRec(p.net); if (!n) return { status: 'unknown', reason: `No net ${p.net} with pads is in the board file.` };
        const ev = [me('routed_length_mm', n.routed.length_mm, 'Sum of segment and arc centre lines of the net.'), me('copper', n.copper.status, 'Net Trace.')];
        if (n.routed.length_mm > p.max_mm) return { status: 'fail', evidence: ev };
        if (n.copper.status !== 'joined') return { status: 'unknown', reason: 'The net is not fully routed, so its final length is not in the file yet.', evidence: ev };
        if (n.routed.zone_fills) return { status: 'unknown', reason: 'Part of the net runs through a zone fill, which has no track length.', evidence: ev };
        return { status: 'pass', evidence: ev };
      }
      case 'net_length_match': {
        const recs = p.nets.map((name) => [name, netRec(name)]);
        const missing = recs.filter(([, n]) => !n).map(([k]) => k);
        if (missing.length) return { status: 'unknown', reason: `Not in the board file: ${missing.join(', ')}.` };
        const ev = recs.map(([name, n]) => me(`routed_length_mm ${name}`, n.routed.length_mm, 'Sum of segment and arc centre lines of the net.'));
        if (recs.some(([, n]) => n.copper.status !== 'joined' || n.routed.zone_fills)) return { status: 'unknown', reason: 'Not every net is fully routed by tracks, so the lengths cannot be compared yet.', evidence: ev };
        const L = recs.map(([, n]) => n.routed.length_mm), spread = Math.max(...L) - Math.min(...L);
        return { status: spread <= p.tolerance_mm + 1e-9 ? 'pass' : 'fail', evidence: [...ev, me('spread_mm', r3(spread), 'Longest minus shortest.')] };
      }
      case 'net_width_min': {
        const t = tracksOf(p.net); if (!t.length) return { status: 'unknown', reason: `The net ${p.net} has no tracks in the file.` };
        if (t.some((s) => s.widthDefault)) return { status: 'unknown', reason: 'Some tracks of the net have no width in the file.' };
        const w = Math.min(...t.map((s) => s.w));
        return { status: w >= p.min_mm - 1e-9 ? 'pass' : 'fail', evidence: [ex('narrowest_track_mm', r3(w)), ex('tracks', t.length)] };
      }
      case 'net_vias_max': { const n = netRec(p.net); if (!n) return { status: 'unknown', reason: `No net ${p.net} with pads is in the board file.` }; return { status: n.routed.vias <= p.max ? 'pass' : 'fail', evidence: [ex('vias', n.routed.vias)] }; }
      case 'net_layers': {
        const t = tracksOf(p.net); if (!t.length) return { status: 'unknown', reason: `The net ${p.net} has no tracks in the file.` };
        const off = [...new Set(t.map((s) => s.layer).filter((l) => !p.allowed.includes(l)))].sort();
        return { status: off.length ? 'fail' : 'pass', evidence: [ex('layers_used', [...new Set(t.map((s) => s.layer))].sort()), ...(off.length ? [ex('not_allowed', off)] : [])] };
      }
      case 'pads_on_net': {
        const n = netRec(p.net);
        const have = new Set(n ? n.pad_list : []);
        const missing = p.pads.filter((x) => !have.has(x));
        return { status: missing.length ? 'fail' : 'pass', evidence: [ex('pads_on_net', n ? n.pads : 0), ...(missing.length ? [ex('missing', missing)] : [])] };
      }
      case 'board_size_max': {
        const s = board.stats; const ok = s.width <= p.width_mm + 1e-9 && s.height <= p.height_mm + 1e-9;
        return { status: ok ? 'pass' : 'fail', evidence: [me('extent_mm', [s.width, s.height], s.outline ? 'Extent of the Edge.Cuts outline.' : 'Extent of copper: the file has no outline.')] };
      }
      case 'copper_layers': return { status: board.stats.layers === p.count ? 'pass' : 'fail', evidence: [ex('copper_layers', board.stats.layers)] };
      case 'part_number_present': {
        if (!sch) return { status: 'unknown', reason: 'No schematic was given. Part numbers are read from schematic fields only.' };
        const missing = p.refs.filter((r) => !(sch.get(r) && sch.get(r).mpn));
        return { status: missing.length ? 'fail' : 'pass', evidence: [ex('with_part_number', p.refs.length - missing.length), ...(missing.length ? [ex('without', missing)] : [])] };
      }
      default: return { status: 'unknown', reason: 'Unknown kind.' };
    }
  };

  const results = checks.map((c) => {
    const r = evaluate(c);
    return { id: c.id, kind: c.kind, from: c.from, params: Object.fromEntries(Object.entries(c.params).filter(([k]) => !['id', 'kind', 'note'].includes(k))), status: r.status, reason: r.reason || null, evidence: r.evidence || [], note: c.note, class: 'requirement' };
  });
  const counts = { pass: 0, fail: 0, unknown: 0, not_applicable: 0 };
  for (const r of results) counts[r.status]++;
  return {
    $schema: 'https://soaviz.github.io/pcb-readme/schema/intent-report-0.1.json',
    intent_report_version: INTENT_REPORT_VERSION,
    generated: { tool: 'pcb-readme', tool_version: VERSION, at: now || new Date().toISOString(), method: 'Each requirement written by a person was checked against values read or measured from the files. No AI model was used.' },
    intent: { title: intent.title || null, intent_version: intent.intent_version, sha256: sha256Hex(intentText ?? JSON.stringify(intent)), written_for: intent.board || null },
    board: source || null,
    board_matches_intent: intent.board && intent.board.sha256 && source && source.sha256 ? intent.board.sha256 === source.sha256 : null,
    schematic_read: !!schematic,
    counts, results, unmatched_constraints,
    limits: [
      'A pass means the files satisfy the requirement as written. It does not mean the board works.',
      'Unknown means the files do not hold enough to decide. It is not a pass.',
      'Distances are between footprint origins or pad copper as written. Courtyards, silkscreen and 3D models are not read.',
      'This is not a design rule check: clearances between copper are not checked.',
    ],
  };
}

/* ---------- Markdown ---------- */

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
export function intentMarkdown(rep) {
  const L = [`# Design intent: ${cell(rep.intent.title || 'untitled')}`, ''];
  L.push(`Generated by pcb-readme ${rep.generated.tool_version}. ${rep.generated.method}`, '');
  L.push(`${rep.counts.pass} pass, ${rep.counts.fail} fail, ${rep.counts.unknown} unknown, ${rep.counts.not_applicable} not applicable.${rep.board_matches_intent === false ? ' The intent was written for another version of the board file (SHA-256 differs).' : ''}`, '');
  L.push('| Check | Status | Evidence | Reason |', '| --- | --- | --- | --- |');
  for (const r of rep.results) L.push(`| ${cell(r.id)} | ${r.status} | ${cell(r.evidence.map((e) => `${e.what}: ${Array.isArray(e.value) ? e.value.join(', ') : e.value} (${e.class})`).join('; '))} | ${cell(r.reason || '')} |`);
  if (rep.unmatched_constraints.length) L.push('', `Component constraints that matched no component: ${rep.unmatched_constraints.map(cell).join(', ')}.`);
  L.push('', '## Limits', '');
  for (const x of rep.limits) L.push(`- ${x}`);
  L.push('');
  return L.join('\n');
}

// A starting file for a board: the structure, two example constraints written against real parts of this
// board, no invented values. The person fills in the numbers.
export function intentTemplate(board, source = {}) {
  const refs = board.footprints.filter((f) => f.ref && f.pads.length).map((f) => f.ref).sort(natural);
  const conn = refs.find((r) => /^J\d/.test(r)) || refs[0] || 'J1';
  return {
    $schema: INTENT_SCHEMA_URL,
    intent_version: INTENT_VERSION,
    title: `${board.title} design intent`,
    board: { file: source.file || null, sha256: source.sha256 || null },
    requirements: [
      { id: 'layers', kind: 'copper_layers', count: board.stats.layers, note: 'Example: the number in this file. Change it to what the design must have.' },
      { id: `${conn}-present`, kind: 'component_present', ref: conn },
    ],
    component_constraints: [
      { id: 'connectors', match: { ref_prefix: 'J' }, side: 'front', note: 'Example: connectors on the front. Delete it if it does not apply.' },
    ],
  };
}
