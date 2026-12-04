// Read-only context tools for agents, on top of the passport questions in query.js. They answer only from the
// files given when the server started; no tool takes a path, opens a file, runs a command or uses the network.
// Answers are capped in size so an agent cannot ask for an unbounded reply.
import { createQuery, QUERY_TOOLS } from '../query.js';
import { traceNet } from '../intelligence/net-trace.js';
import { buildContext } from './context.js';

export const MAX_ANSWER_CHARS = 200000;
const obj = (properties = {}, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false });

export const CONTEXT_TOOLS = [
  { name: 'trace_net', description: 'Where the drawn copper of one net reaches, measured along tracks from one component: pads reached, pads not reached, farthest pad and track length. Connectivity only: no current, voltage or direction.', inputSchema: obj({ net: { type: 'string' }, from_ref: { type: 'string', description: 'Reference of the component to start from' } }, ['net', 'from_ref']) },
  { name: 'get_schematic_context', description: 'What the schematic says about one component (fields, part number with its field name, sheets, the schematic net of each pin) or one net (its pins and labels). Needs schematic files given at start.', inputSchema: obj({ ref: { type: 'string' }, net: { type: 'string' } }) },
  { name: 'get_design_intent', description: 'The requirements a person wrote in design-intent.json and the result of checking each against the files: pass, fail, unknown or not applicable, with evidence.', inputSchema: obj() },
  { name: 'compare_candidates', description: 'Figures of every candidate board given at start (each classed extracted, measured or estimate) and the differences from the baseline. Not a ranking.', inputSchema: obj() },
  { name: 'compare_revisions', description: 'The component, net and routing differences between the baseline and one other candidate, by its id (B, C, ...).', inputSchema: obj({ to: { type: 'string' } }, ['to']) },
  { name: 'get_drc_report', description: 'The DRC report written by KiCad and given at start, as it was written, with how many of its items are in this board file. pcb-readme does not run a DRC.', inputSchema: obj() },
  { name: 'get_erc_report', description: 'The ERC report written by KiCad and given at start, as it was written. pcb-readme does not run an ERC.', inputSchema: obj() },
  { name: 'get_evidence', description: 'The value at a JSON Pointer in hardware.json, for checking a statement against its source. Example pointer: /components/items/3', inputSchema: obj({ pointer: { type: 'string' } }, ['pointer']) },
  { name: 'export_hardware_context', description: 'The whole evidence-linked context: facts, measurements, requirements, imported reports, comparisons and unknowns, each with its class and evidence.', inputSchema: obj() },
];

function atPointer(doc, pointer) {
  if (pointer === '' || pointer === '/') return doc;
  if (!pointer.startsWith('/')) throw new Error('A JSON Pointer starts with "/".');
  let cur = doc;
  for (const raw of pointer.slice(1).split('/')) {
    const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, k)) throw new Error(`Nothing at ${pointer} in hardware.json.`);
    cur = cur[k];
  }
  return cur;
}

/**
 * @param o { passport, board?, schematic?, wiring?, wiringMapping?, intentReport?, comparison? (compareCandidates result), reports? [readKicadReport], review? }
 */
export function createContextTools(o, { maxChars = MAX_ANSWER_CHARS } = {}) {
  const base = createQuery(o.passport);
  const need = (v, name) => { if (typeof v !== 'string' || !v.trim()) throw new Error(`"${name}" is required`); return v.trim(); };
  const none = (what, how) => ({ available: false, reason: `No ${what} was given when the server started.`, how_to_add: how });
  let ctxCache = null;
  const tools = {
    trace_net: ({ net, from_ref }) => {
      if (!o.board) return none('board file', 'Start the server with a .kicad_pcb or .brd file instead of hardware.json.');
      net = need(net, 'net'); from_ref = need(from_ref, 'from_ref');
      if (!o.board.footprints.some((fp) => fp.ref === from_ref && fp.pads.some((p) => p.net === net))) return { found: false, hint: `${from_ref} has no pad on ${net}, or one of them is not in the board file.` };
      const t = traceNet(o.board, net, from_ref);
      return { net, from: from_ref, class: 'measured', pads: t.counts.pads, pads_reached: t.counts.reachedPads, not_reached: t.unreached.pads.map((p) => `${p.ref}.${p.num}`), farthest_pad_along_tracks: t.farthest, track_length_mm: t.counts.length, reached_track_length_mm: t.counts.reachedLength, vias: t.counts.vias, zones: t.counts.zones, method: 'Net Trace: drawn tracks, arcs, vias, overlapping pads and stored zone fills, joined where copper outlines overlap. Distances along track centre lines.', limits: ['Connectivity as drawn. No current, voltage, direction or timing.', 'Inside a zone fill there is no track length.'] };
    },
    get_schematic_context: ({ ref, net } = {}) => {
      if (!o.schematic) return none('schematic', 'Give the root .kicad_sch with --sch, or put it next to the board with the same name.');
      if (!ref && !net) throw new Error('Give "ref" or "net".');
      const out = { class: 'extracted', basis: 'schematic files' };
      if (ref) {
        const c = o.schematic.components.find((x) => x.ref === ref);
        out.component = c || { found: false };
        if (o.wiring) out.pin_nets = o.wiring.nets.flatMap((n) => n.pins.filter((p) => p.startsWith(ref + '.')).map((p) => ({ pin: p.slice(ref.length + 1), pin_name: n.pin_names[p] || null, schematic_net: n.name, pins_on_net: n.pins.length })));
      }
      if (net) {
        if (!o.wiring) out.net = { available: false, reason: 'The schematic wiring was not read.' };
        else { const n = o.wiring.nets.find((x) => x.name === net || x.labels.includes(net)); out.net = n ? { name: n.name, named_by: n.name_source, labels: n.labels, pins: n.pins, pin_names: n.pin_names, on_board: o.wiringMapping ? (o.wiringMapping.nets.find((r) => r.schematic === n.name) || { status: 'same' }) : null } : { found: false }; }
      }
      out.limits = ['Pin names and labels are text typed by the designer. They do not state what a circuit does.'];
      return out;
    },
    get_design_intent: () => (o.intentReport ? o.intentReport : none('design-intent.json', 'Start the server with --intent design-intent.json.')),
    compare_candidates: () => { if (!o.comparison) return none('candidate board', 'Start the server with --candidate other.kicad_pcb (one or more).'); const { _internal, ...doc } = o.comparison; return { ...doc, diffs: doc.diffs.map((d) => ({ from: d.from, to: d.to, components: { matched: d.components.matched, changed: d.components.changed.length, added: d.components.added.length, removed: d.components.removed.length }, nets: { membership_changed: d.nets.membership_changed.length, added: d.nets.added, removed: d.nets.removed }, routing: d.routing.tracks })), note: 'Use compare_revisions for the full difference to one candidate.' }; },
    compare_revisions: ({ to }) => { if (!o.comparison) return none('candidate board', 'Start the server with --candidate other.kicad_pcb.'); to = need(to, 'to'); const d = o.comparison.diffs.find((x) => x.to === to); if (!d) return { found: false, hint: `Candidates: ${o.comparison.diffs.map((x) => x.to).join(', ')}` }; const { _trackDiff, ...rest } = d; return { baseline: o.comparison.baseline, ...rest, limits: o.comparison.limits }; },
    get_drc_report: () => { const r = (o.reports || []).find((x) => x.kind === 'drc'); return r ? { ...r, link_to_board: o.review ? (o.review.imported_reports.find((x) => x.sha256 === r.sha256) || {}).link_to_board : null } : none('DRC report', 'Write one with kicad-cli pcb drc --format json and start the server with --drc drc.json.'); },
    get_erc_report: () => (o.reports || []).find((x) => x.kind === 'erc') || none('ERC report', 'Write one with kicad-cli sch erc --format json and start the server with --erc erc.json.'),
    get_evidence: ({ pointer }) => ({ pointer: need(pointer, 'pointer'), value: atPointer(o.passport, pointer.trim()), source: 'hardware.json', board_sha256: o.passport.source.sha256 }),
    export_hardware_context: () => {
      if (!o.board) return none('board file', 'Start the server with a .kicad_pcb or .brd file.');
      return ctxCache || (ctxCache = buildContext({ passport: o.passport, board: o.board, intentReport: o.intentReport, intentFile: o.intentFile, review: o.review, comparison: o.comparison ? JSON.parse(JSON.stringify((({ _internal, ...d }) => d)(o.comparison))) : null }));
    },
  };
  const list = [...QUERY_TOOLS, ...CONTEXT_TOOLS];
  return {
    tools: list,
    call(name, args = {}) {
      if (Object.hasOwn(tools, name)) {
        const out = tools[name](args || {});
        const text = JSON.stringify(out);
        if (text.length > maxChars) return { truncated: true, chars: text.length, limit: maxChars, note: 'The answer is larger than this server returns in one reply. Ask a narrower question (get_evidence with a pointer, compare_revisions for one candidate).' };
        return out;
      }
      return base.call(name, args);
    },
  };
}
