import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { loadBoard, makePassport, makeCompare } from '../src/index.js';
import { sha256Hex, byteLength } from '../src/hash.js';
import { compareCandidates, comparisonJson, comparisonMarkdown, candidateMetrics, netFigures, diffBoards, mstLength, METRICS, COMPARISON_VERSION } from '../src/review/compare.js';
import { overlaySvg, overlayFor } from '../src/review/overlay.js';
import { validate } from './helpers/schema.js';

const root = new URL('../', import.meta.url);
const text = (p) => readFileSync(new URL(p, root), 'utf8');
const cand = (p, label) => { const t = text(p); return { board: loadBoard(t, { filename: p.split('/').pop() }), text: t, file: p.split('/').pop(), label }; };
const schema = JSON.parse(text('schema/hardware-comparison-0.1.json'));
const NOW = '2026-12-01T00:00:00.000Z';
const A = cand('test/fixtures/rev-a.kicad_pcb'), B = cand('test/fixtures/rev-b.kicad_pcb'), C = cand('test/fixtures/rev-c.kicad_pcb');
const cli = (args, opts = {}) => execFileSync(process.execPath, [new URL('bin/pcb-readme.js', root).pathname, ...args], { encoding: 'utf8', cwd: new URL('.', root).pathname, ...opts });

test('R01 hash: the plain JavaScript SHA-256 equals node:crypto on board files and odd input', () => {
  for (const s of ['', 'abc', 'é한글🙂', A.text, text('examples/pico-ice/pico-ice.kicad_pcb')]) {
    assert.equal(sha256Hex(s), createHash('sha256').update(s).digest('hex'));
    assert.equal(byteLength(s), Buffer.byteLength(s));
  }
  assert.equal(sha256Hex(new Uint8Array(64).fill(7)), createHash('sha256').update(Buffer.alloc(64, 7)).digest('hex'), 'a block-sized input');
});

test('R02 estimate: minimum spanning tree length of known points', () => {
  assert.equal(mstLength([]), 0);
  assert.equal(mstLength([[1, 1]]), 0);
  assert.equal(mstLength([[0, 0], [3, 4]]), 5);
  assert.equal(mstLength([[0, 0], [10, 0], [10, 1], [0, 1]]), 12, 'two long sides and one short one');
});

test('R03 three candidates: metrics are classed, routed length is the measured track length, estimates stay separate', () => {
  const doc = compareCandidates([A, B, C], { now: NOW });
  assert.equal(doc.comparison_version, COMPARISON_VERSION);
  assert.deepEqual(doc.candidates.map((c) => c.id), ['A', 'B', 'C']);
  assert.equal(doc.baseline, 'A');
  assert.deepEqual(doc.candidates.map((c) => c.source.sha256), [A, B, C].map((x) => createHash('sha256').update(x.text).digest('hex')));
  for (const m of METRICS) assert.ok(['extracted', 'measured', 'estimate'].includes(m.class), m.key);
  assert.ok(METRICS.filter((m) => m.class === 'estimate').every((m) => /not a route/i.test(m.method)), 'every estimate says it is not a route');
  const [ma, mb, mc] = doc.candidates.map((c) => c.metrics);
  assert.equal(ma.routed_length_mm, A.board.stats.trackLength);
  assert.equal(mb.vias, 2);
  assert.equal(mc.thickness_mm, 1.6);
  // C: GND lost its only track and UNROUTED never had one. SIG2 is one track from pad centre to pad centre.
  assert.equal(mc.nets_without_copper, 2);
  assert.equal(mc.nets_joined_by_copper, 1);
  assert.equal(mc.unrouted_estimate_mm, 71.5, 'GND (43.883) and UNROUTED (27.618) in straight lines');
  assert.equal(mc.routed_length_mm, 25.4, 'measured from the drawn tracks only');
  const figs = new Map(netFigures(C.board).map((n) => [n.name, n]));
  assert.deepEqual([figs.get('SIG2').copper.status, figs.get('SIG2').routed.length_mm, figs.get('SIG2').estimate.mst_mm], ['joined', 4.4, 4.4]);
  assert.deepEqual([figs.get('UNROUTED').copper.status, figs.get('UNROUTED').routed.length_mm, figs.get('UNROUTED').estimate.mst_mm], ['none', 0, 27.618]);
  assert.equal(doc.candidates[2].revision.title_block_revision, 'C');
  assert.equal(doc.candidates[0].revision.title_block_revision, null, 'no title block: null, not a guess');
});

test('R04 component-level diff: pairing on evidence, every change named, duplicates not paired', () => {
  const doc = compareCandidates([A, B, C], { now: NOW });
  const ab = doc.diffs.find((d) => d.to === 'B'), ac = doc.diffs.find((d) => d.to === 'C');
  assert.deepEqual(ab.components.changed.map((c) => [c.ref, Object.keys(c.changes).sort()]), [['R2', ['moved', 'rotated']], ['R3', ['side']]]);
  assert.deepEqual(ab.components.changed[0].changes.moved, { dx_mm: 3, dy_mm: 4, distance_mm: 5 });
  assert.equal(ab.components.changed[0].changes.rotated.delta_deg, 20);
  assert.deepEqual(ab.components.added.map((c) => c.ref), ['R5']);
  assert.deepEqual(ab.components.removed.map((c) => c.ref), ['R4']);
  assert.deepEqual(ab.components.ambiguous.map((g) => [g.ref, g.reason]), [['R9', 'duplicate-reference']]);
  assert.deepEqual(ac.components.changed.map((c) => [c.ref, c.changes]), [
    ['R1', { value: { from: '1k', to: '2k2' } }],
    ['R2', { footprint: { from: 'Resistor_SMD:R_0603', to: 'Resistor_SMD:R_0805' } }],
    ['R4', { pad_nets: [{ pad: '2', from: 'SIG', to: 'SIG2' }] }],
  ]);
  assert.deepEqual(ac.components.by_match, { uuid: 4 });
});

test('R05 net-level diff: membership by REF.pad, new nets, and routing per net with measured and estimated lengths apart', () => {
  const ac = compareCandidates([A, C], { now: NOW }).diffs[0];
  assert.deepEqual(ac.nets.added, ['SIG2', 'UNROUTED']);
  assert.deepEqual(ac.nets.membership_changed, [{ name: 'GND', joined: ['R7.2'], left: [] }, { name: 'SIG', joined: [], left: ['R4.2'] }]);
  const gnd = ac.routing.nets.find((n) => n.name === 'GND');
  assert.deepEqual(gnd.routed_length_mm, { from: 10, to: 0, delta: -10, class: 'measured' });
  assert.equal(gnd.copper.to, 'none');
  assert.equal(gnd.estimate_mm.class, 'estimate');
  const sig2 = ac.routing.nets.find((n) => n.name === 'SIG2');
  assert.deepEqual([sig2.routed_length_mm.from, sig2.routed_length_mm.to, sig2.copper.from, sig2.copper.to], [null, 4.4, null, 'joined']);
  assert.equal(ac.routing.tracks.added, 1);
  assert.equal(ac.routing.tracks.removed_length_mm, 15);
});

test('R06 tracks and vias: re-drawn copper is told apart from new copper', () => {
  const ab = compareCandidates([A, B], { now: NOW }).diffs[0];
  assert.deepEqual([ab.routing.tracks.unchanged, ab.routing.tracks.added, ab.routing.tracks.removed], [3, 2, 2]);
  assert.deepEqual(ab.routing.vias.added, [{ x_mm: 5, y_mm: 4, diameter_mm: 0.6, drill_mm: 0.3, net: 'GND' }]);
  assert.equal(ab.routing.vias.unchanged, 1);
  assert.ok(/either order/.test(ab.routing.method.compares), 'a segment drawn the other way round is the same segment');
});

test('R07 export: comparison.json matches its schema, is deterministic, and carries per-net figures on request', () => {
  const a = comparisonJson(compareCandidates([A, B, C], { now: NOW })), b = comparisonJson(compareCandidates([A, B, C], { now: NOW }));
  assert.equal(a, b, 'the same files give the same bytes');
  const doc = JSON.parse(a);
  assert.deepEqual(validate(schema, doc), []);
  assert.equal(doc._internal, undefined);
  assert.equal(JSON.stringify(doc).includes('_trackDiff'), false);
  const withNets = JSON.parse(comparisonJson(compareCandidates([A, C], { now: NOW }), { nets: true }));
  assert.deepEqual(validate(schema, withNets), []);
  assert.deepEqual(withNets.candidate_nets.B.map((n) => n.name).sort(), ['GND', 'SIG', 'SIG2', 'UNROUTED']);
});

test('R08 markdown: candidates with hashes, the class of every figure, and the limits', () => {
  const md = comparisonMarkdown(compareCandidates([A, B, C], { now: NOW }));
  assert.match(md, /^# Hardware review: rev-a\.kicad_pcb · rev-b\.kicad_pcb · rev-c\.kicad_pcb/);
  assert.match(md, /\| Routed track length \| measured \| 36 mm \| 31\.3 mm \| 25\.4 mm \|/);
  assert.match(md, /\| Placement estimate, nets with no copper \| estimate \|/);
  assert.match(md, /R1 \| value "1k" → "2k2"/);
  assert.match(md, /\| UNROUTED \| absent → 0 mm \| absent → 0 \| absent → none \| absent → 27\.618 mm \|/);
  assert.match(md, /not a judgement about which candidate is better/);
  assert.doesNotMatch(md, /better candidate|recommend|winner/i);
});

test('R09 real boards: pico-ice against its second revision, paired by uuid, renamed nets recognised', () => {
  const P = cand('examples/pico-ice/pico-ice.kicad_pcb'), Q = cand('examples/pico-ice/pico-ice-rev2.kicad_pcb');
  const doc = compareCandidates([P, Q], { now: NOW });
  const d = doc.diffs[0];
  assert.equal(d.components.matched, 96);
  assert.deepEqual(d.components.by_match, { uuid: 96 });
  assert.equal(d.components.removed.length, 1);
  assert.ok(d.nets.same_pads_other_name.some((s) => s.before === 'Net-(D2-BK)' && s.after === 'Net-(D2-Pad4)'), 'an auto-named net renamed by KiCad with the same pads');
  const pp = makePassport(P.board);
  assert.equal(doc.candidates[0].metrics.routed_length_mm, pp.tracks.length_mm, 'the same number as the passport');
  assert.equal(doc.candidates[0].metrics.vias, pp.vias.count);
  assert.equal(doc.candidates[0].metrics.nets_partly_joined + doc.candidates[0].metrics.nets_without_copper + doc.candidates[0].metrics.nets_joined_by_copper, netFigures(P.board).filter((n) => n.pads >= 2).length);
  assert.deepEqual(validate(schema, JSON.parse(comparisonJson(doc))), []);
});

test('R10 copper check: two pads of one part on one net are not joined unless copper joins them', () => {
  const mk = (track) => loadBoard(`(kicad_pcb (version 20221018) (generator "self-created-fixture")
    (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
    (net 0 "") (net 1 "A")
    (footprint "X" (layer "F.Cu") (at 10 10 0) (property "Reference" "U1")
      (pad "1" smd rect (at -2 0) (size 1 1) (layers "F.Cu") (net 1 "A"))
      (pad "2" smd rect (at 2 0) (size 1 1) (layers "F.Cu") (net 1 "A")))
    ${track ? '(segment (start 8 10) (end 12 10) (width 0.2) (layer "F.Cu") (net 1))' : ''})`);
  assert.equal(netFigures(mk(false))[0].copper.status, 'none');
  assert.deepEqual(netFigures(mk(false))[0].copper.unreached, ['U1.2']);
  assert.equal(netFigures(mk(true))[0].copper.status, 'joined');
  assert.equal(candidateMetrics(mk(false), { connectivity: false }).metrics.nets_joined_by_copper, null, 'not checked is null, not zero');
});

test('R11 overlay: earlier copper dashed, later solid, changed parts boxed, legend present', () => {
  const doc = compareCandidates([A, B], { now: NOW });
  const svg = overlayFor(doc, 'B');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.equal((svg.match(/class="ov-via-after"/g) || []).length, 1);
  assert.equal((svg.match(/class="ov-comp-before"/g) || []).length, 2, 'R2 moved, R3 changed side');
  assert.equal((svg.match(/class="ov-move"/g) || []).length, 1);
  assert.match(svg, /class="ov-before"[^>]*stroke-dasharray/);
  assert.match(svg, /only in A rev-a\.kicad_pcb/);
  assert.match(svg, /Not a design rule check/);
  assert.throws(() => overlaySvg(A.board, B.board, JSON.parse(comparisonJson(doc)).diffs[0]), /needs the diff object/);
});

test('R12 CLI: two boards print the original table; more boards or -o write a review with provenance', () => {
  const two = cli(['compare', 'test/fixtures/rev-a.kicad_pcb', 'test/fixtures/rev-b.kicad_pcb']);
  assert.equal(two, makeCompare(A.board, B.board, { a: 'rev-a.kicad_pcb', b: 'rev-b.kicad_pcb' }) + '\n', 'unchanged output for scripts that use it');
  const dir = mkdtempSync(join(tmpdir(), 'pcb-review-'));
  try {
    const out = cli(['compare', 'test/fixtures/rev-a.kicad_pcb', 'test/fixtures/rev-b.kicad_pcb', 'test/fixtures/rev-c.kicad_pcb', '-o', dir, '--generated-at', NOW, '--baseline', '2']);
    assert.match(out, /3 boards compared with B/);
    for (const f of ['comparison.json', 'COMPARISON.md', 'overlay-B-A.svg', 'overlay-B-C.svg']) assert.ok(existsSync(join(dir, f)), f);
    const doc = JSON.parse(readFileSync(join(dir, 'comparison.json'), 'utf8'));
    assert.deepEqual(validate(schema, doc), []);
    assert.equal(doc.generated.at, NOW);
    assert.equal(doc.candidates[0].source.git.path, 'test/fixtures/rev-a.kicad_pcb');
    assert.match(doc.candidates[0].source.git.commit || '', /^[0-9a-f]{40}$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const json = JSON.parse(cli(['compare', 'test/fixtures/rev-a.kicad_pcb@HEAD', 'test/fixtures/rev-b.kicad_pcb', '--json', '--no-connectivity']));
  assert.equal(json.candidates[0].source.git.ref, 'HEAD');
  assert.equal(json.candidates[0].label, 'rev-a.kicad_pcb@HEAD');
  assert.equal(json.candidates[0].metrics.nets_joined_by_copper, null);
  assert.throws(() => cli(['compare', 'test/fixtures/rev-a.kicad_pcb@no-such-revision-xyz', 'test/fixtures/rev-b.kicad_pcb', '--json'], { stdio: 'pipe' }), /does not know the revision/);
  assert.throws(() => cli(['compare', 'test/fixtures/rev-a.kicad_pcb', 'test/fixtures/rev-b.kicad_pcb', '--baseline', '3'], { stdio: 'pipe' }), /--baseline is a number from 1 to 2/);
});

test('R13 diffBoards on its own: bbox alignment is stated, and pairing by hand is honoured', () => {
  const d = diffBoards(A.board, B.board, { align: 'bbox-min', manual: [[3, 3]] });
  assert.equal(d.alignment.mode, 'bbox-min');
  assert.deepEqual(d.alignment.offset_mm, [0, 0], 'both outlines start at the origin');
  assert.ok(d.components.changed.some((c) => c.match === 'manual' && c.ref === 'R5'), 'R4 paired with R5 because the person said so');
});
