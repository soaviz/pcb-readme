import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBoard } from '../src/index.js';
import { traceNet, arcLength, padOutline } from '../src/intelligence/net-trace.js';
import { netMembers } from '../viz/GeometryAdapter.js';
import { along, drawNetPulse, SPEED } from '../viz/net-pulse.js';

const load = (url, filename) => loadBoard(readFileSync(new URL(url, import.meta.url), 'utf8'), { filename });
const fixture = load('./fixtures/net-trace.kicad_pcb', 'net-trace.kicad_pcb');
const pico = load('../examples/pico-ice/pico-ice.kicad_pcb', 'pico-ice.kicad_pcb');
const near = (a, b, eps = 0.002) => Math.abs(a - b) <= eps;
const pad = (r, ref, num) => r.pads.filter((p) => p.ref === ref && p.num === num);

test('arc length follows the circle through start, mid and end', () => {
  assert.ok(near(arcLength([10, 6], [12, 8], [14, 6]), Math.PI * 2, 1e-9), 'half circle of radius 2');
  assert.ok(near(arcLength([0, 0], [1, 0], [3, 0]), 3, 1e-9), 'points in line give the chord');
});

test('pad outlines: circle, oval, rounded rectangle and rectangle at their angle on the board', () => {
  assert.deepEqual(padOutline({ x: 1, y: 2, w: 1.7, h: 1.7, shape: 'circle' }), { core: [[1, 2]], r: 0.85 });
  const oval = padOutline({ x: 0, y: 0, w: 2, h: 1, shape: 'oval' });
  assert.equal(oval.r, 0.5);
  assert.deepEqual(oval.core.map((p) => p.map((v) => Math.round(v * 1e9) / 1e9)), [[-0.5, 0], [0.5, 0]]);
  const rr = padOutline({ x: 0, y: 0, w: 1, h: 0.2, shape: 'roundrect', rr: 0.25 });
  assert.ok(near(rr.r, 0.05, 1e-12));
  assert.ok(rr.core.every(([x, y]) => near(Math.abs(x), 0.45, 1e-9) && near(Math.abs(y), 0.05, 1e-9)));
  const turned = padOutline({ x: 0, y: 0, w: 1, h: 0.2, rot: -90, shape: 'rect' });
  assert.ok(turned.core.every(([x, y]) => near(Math.abs(x), 0.1, 1e-9) && near(Math.abs(y), 0.5, 1e-9)), 'a quarter turn swaps width and height');
});

test('fixture with known lengths: tracks, a T junction, a via, an arc, stacked pads and a zone', () => {
  const r = traceNet(fixture, 'SIG', 'U1');
  const at = (ref, num) => pad(r, ref, num).map((p) => p.at);
  assert.deepEqual(at('U1', '1'), [0], 'the light starts on the chosen part');
  assert.deepEqual(at('R1', '1'), [9], '5 mm to the T junction, then 4 mm up the branch');
  assert.deepEqual(r.vias.map((v) => v.at), [10]);
  // F.Cu 10 mm, via, B.Cu 6 mm, then a half circle of radius 2 into the plated hole of J1.
  const j1 = 16 + 2 * Math.PI;
  assert.equal(pad(r, 'J1', '1').length, 2);
  assert.ok(pad(r, 'J1', '1').every((p) => near(p.at, j1) && !p.overZone), 'the surface pad that overlaps the plated hole joins it at no extra length');
  // A track end 0.05 mm short of the pad edge: its round end (0.125 mm) overlaps the pad, and the 0.05 mm gap counts.
  assert.ok(near(at('M1', '1')[0], 2 + 3.9 + 0.05));
  // From J1 a 6 mm track enters the fill at (21, 6); inside the fill the spread is a straight line.
  assert.ok(near(at('Q1', '1')[0], j1 + 6 + Math.hypot(7, 6)) && pad(r, 'Q1', '1')[0].overZone);
  // Q2 is a thin pad whose middle lies outside the fill; only its end overlaps the fill edge, as a thermal spoke does.
  assert.ok(near(at('Q2', '1')[0], j1 + 6 + Math.hypot(4, 2.4)) && pad(r, 'Q2', '1')[0].overZone);
  assert.deepEqual(r.farthest, { ref: 'J1', num: '1', at: Math.round(j1 * 1000) / 1000 }, 'track length is stated only where the whole way is along tracks');
  assert.ok(near(r.total, j1 + 6 + Math.hypot(9, 8)), 'the light leaves the fill at its farthest corner');
  assert.deepEqual(r.zones.map((z) => [z.layer, z.entry, z.joins]), [['F.Cu', [21, 6], 3]]);
  const t = r.pieces.find((p) => p.length === 10);
  assert.deepEqual(t.spans.map((s) => [s.f0, s.f1, s.start, s.end]), [[0, 0.2, 0, 2], [0.2, 0.5, 2, 5], [0.5, 1, 5, 10]], 'the main track is cut where the branches join it');
  const arc = r.pieces.find((p) => p.kind === 'arc');
  assert.ok(near(arc.length, 2 * Math.PI) && near(arc.spans[0].start, 16) && near(arc.spans[0].end, j1));
});

test('fixture: copper that does not touch is never joined', () => {
  const r = traceNet(fixture, 'SIG', 'U1');
  // TP1 sits on an island of the net with no copper to the rest.
  // K1 is a round pad; a track ends inside its square bounding box but 0.28 mm outside its round edge.
  assert.deepEqual(r.unreached.pads, [{ ref: 'TP1', num: '1' }, { ref: 'K1', num: '1' }]);
  assert.equal(r.unreached.pieces, 1, 'only the island track');
  assert.ok(r.pieces.find((p) => near(p.length, Math.hypot(2.2, 2.2))).reached, 'the track towards K1 is lit; K1 is not');
  // A track of another net crosses the main track; it is not part of this net and changes nothing.
  assert.equal(r.counts.pieces, fixture.segs.filter((s) => s.net === 'SIG').length + fixture.arcs.filter((s) => s.net === 'SIG').length);
  const other = traceNet(fixture, 'OTHER', 'U1');
  assert.deepEqual(other.unreached.pads, [{ ref: 'R1', num: '2' }], 'R1 pad 2 has no copper to U1 pad 2');
  assert.equal(traceNet(fixture, 'SIG', 'NOPE').counts.reachedPads, 0, 'without a start nothing is reached');
});

// The shape of the result must line up item for item with netMembers(), which the viewer draws from.
function assertMatchesMembers(board, net, r) {
  const m = netMembers(board, net);
  const tracks = [...m.segs.map((s) => ['segment', s]), ...m.arcs.map((s) => ['arc', s])];
  assert.equal(r.pieces.length, tracks.length);
  r.pieces.forEach((p, i) => {
    const [kind, s] = tracks[i];
    assert.equal(p.kind, kind); assert.equal(p.layer, s.layer); assert.equal(p.uuid, s.uuid || '');
    const len = kind === 'arc' ? arcLength(s.a, s.m, s.b) : Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    assert.ok(near(p.length, len, 0.001));
  });
  assert.equal(r.vias.length, m.vias.length);
  r.vias.forEach((v, i) => assert.ok(near(v.x, m.vias[i].x, 0.001) && near(v.y, m.vias[i].y, 0.001)));
  assert.equal(r.pads.length, m.pads.length);
  r.pads.forEach((p, i) => { assert.equal(p.ref, m.pads[i].ref); assert.equal(p.num, m.pads[i].num); assert.ok(near(p.x, m.pads[i].x, 0.001) && near(p.y, m.pads[i].y, 0.001)); });
}

// What must hold for any trace, whatever the board.
function assertInvariants(r) {
  for (const p of r.pieces) {
    let covered = 0;
    for (const s of p.spans) {
      assert.ok(s.f0 >= 0 && s.f0 <= 1 && s.f1 >= 0 && s.f1 <= 1 && s.start >= 0 && s.end >= s.start);
      assert.ok(near(s.end - s.start, Math.abs(s.f1 - s.f0) * p.length, 0.01), 'the light runs a stretch in exactly its length');
      assert.ok(s.end <= r.total + 1e-9);
      covered += Math.abs(s.f1 - s.f0);
    }
    assert.equal(p.reached, covered > 1 - 1e-3);
    if (!p.spans.length) assert.equal(p.reached, false);
  }
  for (const t of [...r.vias, ...r.pads]) if (t.at !== null) assert.ok(t.at >= 0 && t.at <= r.total + 1e-9);
  for (const p of r.pads) if (p.source) assert.equal(p.at, 0);
  const alongTracks = r.pads.filter((p) => p.at !== null && !p.source && !p.overZone);
  if (alongTracks.length) assert.equal(r.farthest.at, Math.max(...alongTracks.map((p) => p.at)));
  assert.equal(r.counts.reachedPads + r.unreached.pads.length, r.counts.pads);
  assert.equal(r.counts.pieces - r.counts.reachedPieces, r.unreached.pieces);
  assert.ok(r.limits.includes('no-direction-no-current'));
}

test('order and counts match netMembers, on the fixture and on every net of pico-ice', () => {
  assertMatchesMembers(fixture, 'SIG', traceNet(fixture, 'SIG', 'U1'));
  const nets = [...new Set(pico.footprints.flatMap((f) => f.pads.map((p) => p.net)).filter(Boolean))];
  assert.equal(nets.length, 97);
  for (const net of nets) {
    const from = pico.footprints.find((f) => f.pads.some((p) => p.net === net)).ref;
    const r = traceNet(pico, net, from);
    assertMatchesMembers(pico, net, r);
    assertInvariants(r);
  }
  assertInvariants(traceNet(fixture, 'SIG', 'U1'));
});

test('pico-ice +3V3 from U6: every piece of the net is reached along drawn copper', () => {
  const r = traceNet(pico, '+3V3', 'U6');
  assert.deepEqual([r.counts.pieces, r.counts.vias, r.counts.pads], [86, 23, 46], 'the same members the viewer lights');
  assert.deepEqual([r.counts.reachedPieces, r.counts.reachedVias, r.counts.reachedPads], [86, 23, 46]);
  assert.equal(r.counts.sources, pico.footprints.find((f) => f.ref === 'U6').pads.filter((p) => p.net === '+3V3').length);
  assert.deepEqual(r.unreached, { pads: [], pieces: 0, vias: 0 });
  assert.ok(near(r.counts.reachedLength, r.counts.length, 1e-9));
  assertInvariants(r);
  assert.ok(r.farthest && r.farthest.ref !== 'U6' && r.farthest.at > 0);
});

test('pico-ice GND from U6 reaches U3 pad 19 through the fill that touches the end of the pad', () => {
  // U3 pad 19 is 0.2 x 0.875 mm. Its middle lies outside the F.Cu ground fill; the fill reaches into its end.
  const r = traceNet(pico, 'GND', 'U6');
  const p19 = pad(r, 'U3', '19');
  assert.equal(p19.length, 1);
  assert.ok(p19[0].at !== null && p19[0].overZone);
  assert.deepEqual(r.unreached.pads, []);
  // U3's exposed pad is one 3.2 mm surface pad with nine plated holes of the same number in it; their copper
  // overlaps, so all ten light together.
  const ep = pad(r, 'U3', '57');
  assert.equal(ep.length, 10);
  assert.equal(new Set(ep.map((p) => p.at)).size, 1);
  assertInvariants(r);
});

test('net pulse draws each stretch from the end the light enters, along the real arc', () => {
  assert.deepEqual(along({ a: [0, 0], b: [10, 0] }, 0.2, 0.5), [[2, 0], [5, 0]]);
  assert.deepEqual(along({ a: [0, 0], b: [10, 0] }, 1, 0.5), [[10, 0], [5, 0]], 'backwards when the light enters at the far end');
  const arc = { a: [10, 6], m: [12, 8], b: [14, 6] };
  for (const [f0, f1, first, last] of [[0, 0.5, [10, 6], [12, 8]], [1, 0.5, [14, 6], [12, 8]], [0, 1, [10, 6], [14, 6]]]) {
    const pts = along(arc, f0, f1);
    assert.ok(pts.length > 2);
    assert.ok(near(pts[0][0], first[0], 1e-9) && near(pts[0][1], first[1], 1e-9) && near(pts.at(-1)[0], last[0], 1e-9) && near(pts.at(-1)[1], last[1], 1e-9));
    assert.ok(pts.every(([x, y]) => near(Math.hypot(x - 12, y - 6), 2, 1e-9)), 'every point on the circle');
  }
});

test('net pulse uses the trace for a net with tracks and the earlier wave for a net without', () => {
  assert.ok(SPEED > 0);
  const traced = drawNetPulse({ layer: null, board: pico, net: '+3V3', from: 'U6' });
  assert.equal(traced.mode, 'trace');
  assert.deepEqual([traced.counts.tracks, traced.counts.vias, traced.counts.pads], [86, 23, 46]);
  assert.ok(near(traced.duration, (traced.trace.total / SPEED) * 1000, 1e-6), 'one speed for every net: duration follows the distance');
  const bare = [...new Set(pico.footprints.flatMap((f) => f.pads.map((p) => p.net)).filter(Boolean))].find((n) => !netMembers(pico, n).segs.length && !netMembers(pico, n).arcs.length);
  assert.ok(bare, 'pico-ice has a net with pads and no tracks');
  const from = pico.footprints.find((f) => f.pads.some((p) => p.net === bare)).ref;
  const waved = drawNetPulse({ layer: null, board: pico, net: bare, from });
  assert.equal(waved.mode, 'wave');
  assert.equal(waved.trace, undefined);
});
