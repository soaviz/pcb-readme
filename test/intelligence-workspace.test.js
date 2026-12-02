import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBoard, readKicadReport, candidateSource } from '../src/index.js';
import { createIntelligence } from '../src/intelligence/orchestrator.js';
import { createGraphIndex, egoGraph, exportSubgraph, EDGE_TYPES } from '../src/intelligence/knowledge-graph.js';
import { validateArgs, createQueryDispatcher } from '../src/intelligence/query-dispatcher.js';
import { resolvePointer } from '../src/intelligence/evidence-registry.js';
import { makeEvolutionPackage } from '../src/intelligence/dataset.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const open = (path, extra = {}) => { const text = read(path); const file = path.split('/').pop(); return createIntelligence({ board: loadBoard(text, { filename: file }), text, source: { file }, ...extra }); };
const pico = () => open('../examples/pico-ice/pico-ice.kicad_pcb');
const wired = () => open('fixtures/wired-board.kicad_pcb', {
  schematicTexts: ['wired-root', 'wired-child'].map((n) => ({ name: `${n}.kicad_sch`, text: read(`fixtures/${n}.kicad_sch`) })),
  intent: JSON.parse(read('fixtures/wired-intent.json')), intentFile: 'wired-intent.json',
  reports: ['drc', 'erc'].map((k) => readKicadReport(read(`fixtures/wired-${k}.json`), { file: `wired-${k}.json` })),
});

test('IW01 the overview repeats the passport, with class and a pointer that resolves', () => {
  const I = pico();
  const byId = Object.fromEntries(I.overview.map((m) => [m.id, m]));
  assert.equal(byId.components.value, 97);
  assert.equal(byId.nets.value, I.passport.nets.with_pads);
  assert.equal(byId.routed_length.cls, 'measured');
  for (const m of I.overview) assert.equal(resolvePointer(I.passport, m.pointer).ok, true, m.pointer);
  assert.ok(!I.overview.some((m) => /score/i.test(m.id)), 'no overall score');
});

test('IW02 source coverage: loaded, not imported and unsupported are told apart', () => {
  const I = pico();
  const st = Object.fromEntries(I.coverage.map((r) => [r.id, r.status]));
  assert.equal(st.pcb_geometry, 'available');
  assert.equal(st.schematic_wiring, 'not_imported');
  assert.equal(st.drc_report, 'not_imported');
  assert.equal(st.electrical_simulation, 'unsupported');
  assert.equal(st.component_function, 'unsupported');
  const W = wired();
  const ws = Object.fromEntries(W.coverage.map((r) => [r.id, r.status]));
  assert.equal(ws.design_intent, 'available');
  assert.equal(ws.drc_report, 'available');
  assert.ok(['available', 'partial'].includes(ws.schematic_wiring));
  const named = open('fixtures/named-nets.kicad_pcb');
  assert.equal(Object.fromEntries(named.coverage.map((r) => [r.id, r.status])).unique_references, 'partial', 'duplicate references are reported');
});

test('IW03 graph identity: the same ids as the board model, scoped to one board', () => {
  const I = pico();
  for (const c of I.model.components) assert.ok(I.graph.hasNode(c.id), c.id);
  for (const n of I.model.nets) assert.ok(I.graph.hasNode(n.id), n.id);
  const other = open('../examples/pico-ice/pico-ice-rev2.kicad_pcb');
  assert.notEqual(I.model.boardId, other.model.boardId, 'two boards are two graphs');
  assert.notEqual(I.graph.getNode(`board:${I.model.boardId}`), null);
  assert.equal(I.graph.getNode(`board:${other.model.boardId}`), null);
});

test('IW04 every relation names evidence that exists; net membership is not copper', () => {
  const I = pico();
  for (const e of I.graph.getEdges()) {
    assert.ok(I.evidence.has(e.evidenceId), `${e.type} ${e.evidenceId}`);
    assert.equal(e.cls, EDGE_TYPES[e.type].cls);
  }
  const member = I.graph.getEdges().find((e) => e.type === 'MEMBER_OF_NET' && e.source.startsWith('pad:'));
  const rec = I.evidence.get(member.evidenceId);
  assert.match(rec.source.jsonPointer, /^\/nets\/items\/\d+\/pads$/);
  assert.equal(resolvePointer(I.passport, rec.source.jsonPointer).ok, true);
  assert.match(rec.limitations.join(' '), /not drawn copper|Same net name only/i);
  assert.equal(I.graph.getEdges().filter((e) => e.type === 'COPPER_CONNECTED').length, 0, 'no copper relation until a trace is asked for');
  const t = I.traceInGraph('/ICE_SCK', 'U6');
  const cu = I.graph.getEdges().filter((e) => e.type === 'COPPER_CONNECTED');
  assert.equal(cu.length, t.counts.reachedPads - 1);
  assert.ok(cu.every((e) => e.cls === 'measured' && I.evidence.get(e.evidenceId).classification === 'measured'));
});

test('IW05 graph index: endpoints and evidence are required; neighbours use adjacency', () => {
  const g = createGraphIndex();
  g.addNode({ id: 'component:0', type: 'component', label: 'U1' });
  g.addNode({ id: 'net:GND', type: 'net', label: 'GND' });
  assert.throws(() => g.addNode({ type: 'net' }), /Missing entity ID/);
  assert.throws(() => g.addNode({ id: 'x:1', type: 'voltage' }), /Unknown node type/);
  assert.throws(() => g.addEdge({ source: 'component:0', target: 'net:VCC', type: 'MEMBER_OF_NET', evidenceId: 'e' }), /Invalid graph endpoint/);
  assert.throws(() => g.addEdge({ source: 'component:0', target: 'net:GND', type: 'MEMBER_OF_NET' }), /Missing graph evidence/);
  assert.throws(() => g.addEdge({ source: 'component:0', target: 'net:GND', type: 'POWERS', evidenceId: 'e' }), /Unknown edge type/);
  g.addEdge({ source: 'component:0', target: 'net:GND', type: 'MEMBER_OF_NET', evidenceId: 'e' });
  g.addEdge({ source: 'component:0', target: 'net:GND', type: 'MEMBER_OF_NET', evidenceId: 'e' });
  assert.equal(g.neighbors('net:GND').length, 1, 'the same relation with the same evidence is kept once');
});

test('IW06 duplicate references are never joined to a schematic symbol by guess', () => {
  const I = open('fixtures/named-nets.kicad_pcb');
  assert.ok(I.model.components.some((c) => c.refStatus === 'duplicate'));
  assert.equal(I.graph.getEdges().filter((e) => e.type === 'MATCHES_SYMBOL').length, 0);
});

test('IW07 schematic, requirements and imported reports join the graph with their own classes', () => {
  const W = wired();
  const types = new Map();
  for (const e of W.graph.getEdges()) types.set(e.type, e.cls);
  assert.equal(types.get('MAPS_TO_BOARD_NET'), 'measured');
  assert.equal(types.get('SUBJECT_OF_REQUIREMENT'), 'requirement');
  assert.equal(types.get('LINKED_TO_REPORT'), 'imported');
  const req = W.graph.getNodes().filter((n) => n.type === 'requirement');
  assert.equal(req.length, W.intentReport.results.length);
  assert.ok(W.graph.getNodes().filter((n) => n.type === 'finding').every((n) => n.cls === 'imported'));
});

test('IW08 ego graph and subgraph export carry the cited evidence', () => {
  const I = pico();
  const u3 = I.model.components.find((c) => c.ref === 'U3');
  const sub = egoGraph(I.graph, u3.id, { hops: 2, maxPerNode: 10 });
  assert.equal(sub.nodes[0].id, u3.id);
  assert.ok(sub.hidden > 0, 'a large neighbourhood is capped and says so');
  const doc = exportSubgraph(sub, I.evidence, { board: I.source });
  const cited = new Set(doc.edges.map((e) => e.evidenceId));
  assert.deepEqual(new Set(doc.evidence.map((e) => e.id)), cited);
  assert.ok(doc.edges.every((e) => sub.nodes.some((n) => n.id === e.source) && sub.nodes.some((n) => n.id === e.target)));
});

test('IW09 query console: schema checks, unknown tools, missing inputs, unchanged answers', () => {
  const I = pico();
  const q = I.query;
  assert.deepEqual(validateArgs({ type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'], additionalProperties: false }, { ref: 'U1', path: '/etc/passwd' }), ['"path" is not an argument of this tool.']);
  assert.equal(validateArgs({ properties: {} }, 'alert(1)')[0], 'Arguments must be a JSON object.');
  assert.equal(validateArgs({ properties: { s: { type: 'string' } } }, { s: 'x'.repeat(3000) })[0], 'Arguments are longer than 2000 characters.');
  assert.equal(q.execute('read_file', { path: '/etc/passwd' }).status, 'error');
  assert.equal(q.execute('get_component', { ref: 7 }).status, 'invalid');
  assert.equal(q.execute('list_nets', { min_pads: 0 }).status, 'invalid');
  const un = q.execute('get_design_intent', {});
  assert.equal(un.status, 'unavailable');
  assert.match(un.error, /design-intent\.json/);
  const r = q.execute('get_component', { ref: 'U1' });
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.result, I.tools.call('get_component', { ref: 'U1' }), 'the wrapper does not change the answer');
  assert.ok(r.evidence.length && r.evidence.every((e) => !e.jsonPointer || resolvePointer(I.passport, e.jsonPointer).ok));
  assert.ok(r.limitations.length);
  assert.equal(q.execute('get_component', { ref: 'u1' }).status, 'not_found');
  const W = wired();
  assert.equal(W.query.execute('get_drc_report', {}).result.class, 'imported');
  assert.equal(createQueryDispatcher({ tools: [], call() {} }).execute('board_summary').status, 'error');
});

test('IW10 analytics keep classes apart and add up to the passport', () => {
  const I = pico();
  const A = I.analytics;
  assert.ok(Math.abs(A.routing.total.length_mm - I.passport.tracks.length_mm) < 0.1, `${A.routing.total.length_mm} vs ${I.passport.tracks.length_mm}`);
  const byWidth = A.routing.widths.items.reduce((s, w) => s + w.length_mm, 0);
  assert.ok(Math.abs(byWidth - A.routing.total.length_mm) < 0.5 || A.routing.widths.unknown_pieces > 0);
  assert.equal(A.components.sides.front + A.components.sides.back, 97);
  assert.equal(A.components.footprints.items.reduce((s, f) => s + f.count, 0), 97);
  assert.equal(A.components.placement.grid.flat().reduce((a, b) => a + b, 0), 97);
  assert.equal(A.vias.count, 189);
  assert.ok(A.routing.nets.items.every((n) => typeof n.routed_mm === 'number' && typeof n.estimate_mm === 'number'), 'routed and estimate are separate fields');
  const [x0, y0, x1, y1] = I.board.bbox;
  const all = I.region({ x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1 });
  assert.equal(all.components.count, 97);
  assert.throws(() => I.region({ x0: 1, y0: 1, x1: 1, y1: 5 }), /width and height/);
});

test('IW11 context, comparison and the evolution package come from the same orchestrator', () => {
  const text = read('../examples/pico-ice/pico-ice-rev2.kicad_pcb');
  const I = open('../examples/pico-ice/pico-ice.kicad_pcb', { candidates: [{ board: loadBoard(text, { filename: 'rev2.kicad_pcb' }), source: candidateSource(text, { file: 'rev2.kicad_pcb', label: 'Rev2' }), label: 'Rev2' }] });
  assert.equal(I.context.interpretations.length, 0);
  assert.equal(I.context.comparisons.length, 1);
  assert.ok(I.graph.getEdges().some((e) => e.type === 'CHANGED_IN_REVISION'));
  const pk = makeEvolutionPackage(I, { now: '2026-12-02T00:00:00Z' });
  assert.deepEqual(pk.original_files, [], 'the board text is left out unless asked for');
  assert.equal(pk.passport.components.count, 97);
  assert.ok(pk.rights.note.includes('separate consent'));
  assert.equal(makeEvolutionPackage(I, { includeSource: true }).original_files[0].text.length, I.input.text.length);
});

test('IW12 Eagle boards and boards without nets go through the same orchestrator', () => {
  const E = open('fixtures/eagle-mini.brd');
  assert.ok(E.graph.counts.nodes > 0);
  assert.equal(Object.fromEntries(E.coverage.map((r) => [r.id, r.status])).source_ids, 'unavailable');
  const L = open('fixtures/licence-comment.kicad_pcb');
  assert.equal(Object.fromEntries(L.coverage.map((r) => [r.id, r.status])).track_nets, 'not_applicable');
  assert.equal(L.query.execute('board_summary', {}).status, 'ok');
});
