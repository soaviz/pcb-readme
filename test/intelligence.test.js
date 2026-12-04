import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBoard, makePassport, passportJson } from '../src/index.js';
import { buildModel, mapEvidence, stringifyWithPointers, provenance, viaSpan } from '../src/intelligence/board-adapter.js';
import { buildTopology, neighbourhood, forceLayout } from '../src/intelligence/topology.js';
import { trackDiff, zoneDiff, polygonArea, matchComponents, placementDelta, alignmentOffset, tessellateArc, arcLength } from '../src/intelligence/revision-diff.js';
import { densityGrid, clippedLength, densityCsv } from '../src/intelligence/density.js';
import { makeDna, dnaParams, DNA_SIZES, ALGORITHM_VERSION } from '../src/intelligence/fingerprint.js';
import { padPosition } from '../viz/GeometryAdapter.js';

const fx = (name) => loadBoard(readFileSync(new URL(`fixtures/${name}.kicad_pcb`, import.meta.url), 'utf8'), { filename: `${name}.kicad_pcb` });
const sample = (name) => loadBoard(readFileSync(new URL(`../examples/pico-ice/${name}.kicad_pcb`, import.meta.url), 'utf8'), { filename: `${name}.kicad_pcb` });
const v5 = fx('legacy-v5'), named = fx('named-nets'), revA = fx('rev-a'), revB = fx('rev-b');
const pico = sample('pico-ice'), pico2 = sample('pico-ice-rev2');
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

test('F01 parser: KiCad 5 syntax keeps net names, source ids and via spans', () => {
  assert.deepEqual([...v5.nets].sort(), ['+3V3', '/SDA', 'GND']);
  assert.deepEqual(v5.segs.map((s) => s.net), ['+3V3', '+3V3', '+3V3', '/SDA', '/SDA', '/SDA']);
  assert.deepEqual(v5.segs[0].netRaw, ['2']);
  assert.equal(v5.segs[0].uuid, '5E0A1C01');
  assert.equal(v5.footprints[0].uuid, '5E0A1B2C');
  assert.equal(v5.footprints[1].pads.find((p) => p.num === '7').net, '', 'net 0 means unconnected');
  const m = buildModel(v5);
  assert.deepEqual(m.vias.map((v) => [v.typeRaw, v.span.known, v.span.from, v.span.to]), [['blind', true, 'F.Cu', 'In2.Cu'], [null, true, 'F.Cu', 'B.Cu']]);
  assert.deepEqual(m.vias[0].span.layers, ['F.Cu', 'In1.Cu', 'In2.Cu'], 'a blind via crosses only the layers between its ends');
  assert.equal(m.capabilities.viaSpans, true);
  assert.equal(m.get('component:1').unconnectedPads, 1);
  assert.deepEqual(m.limitations, []);
});

test('F01 parser: named nets, literal numeric names, defaults and unknown spans stay explicit', () => {
  assert.equal(named.netTable, false);
  assert.deepEqual([...named.nets].sort(), ['5', 'VCC'], 'a net literally called 5 is a name when the file declares no numbered nets');
  assert.equal(named.arcs[0].net, '5');
  assert.equal(named.segs[0].widthDefault, true);
  assert.equal(named.segs[1].widthDefault, false);
  const m = buildModel(named);
  assert.equal(m.components.length, 3, 'a footprint without pads is not a component');
  assert.deepEqual(m.components.map((c) => c.refStatus), ['duplicate', 'duplicate', 'missing']);
  assert.deepEqual(m.components.map((c) => c.id), ['component:0', 'component:1', 'component:2'], 'ids come from the position in the file, not the reference');
  assert.equal(m.get('component:2').ref, null);
  assert.equal(m.get('component:2').uuid, null);
  const [v0, v1] = m.vias;
  assert.deepEqual([v0.span.known, v0.span.reason, v0.diameter, v0.drill], [false, 'no-layers-token', 0.5, 0.25]);
  assert.deepEqual([v1.span.known, v1.diameter, v1.drill], [true, null, null], 'a display default is not reported as a measurement');
  assert.equal(m.capabilities.viaSpans, false);
  assert.equal(m.capabilities.someViaSpans, true);
  const codes = Object.fromEntries(m.limitations.map((l) => [l.code, l.count]));
  assert.deepEqual(codes, { 'via-span-unknown': 1, 'duplicate-references': 2, 'missing-references': 1, 'default-track-widths': 1, 'outline-approximated': 0 });
  assert.ok(provenance(m.get('via:0')).some((p) => p.field === 'layer_span' && p.cls === 'unknown'));
  assert.ok(provenance(m.get('component:2')).some((p) => p.field === 'reference' && p.cls === 'unknown'));
  assert.ok(provenance(m.get('component:0')).some((p) => p.field === 'function' && p.cls === 'unknown'));
});

test('F01 parser: an undeclared net number is flagged, never guessed', () => {
  const text = readFileSync(new URL('fixtures/legacy-v5.kicad_pcb', import.meta.url), 'utf8').replace('(layer F.Cu) (net 2) (tstamp 5E0A1C01)', '(layer F.Cu) (net 9) (tstamp 5E0A1C01)');
  const b = loadBoard(text, {});
  assert.deepEqual([b.segs[0].net, b.segs[0].netUnresolved, b.segs[0].netRaw], ['', true, ['9']]);
  assert.deepEqual(buildModel(b).limitations.find((l) => l.code === 'unresolved-net-tokens'), { code: 'unresolved-net-tokens', count: 1 });
  assert.deepEqual(viaSpan({ layers: ['F.Cu', 'X.Cu'] }, ['F.Cu', 'B.Cu']).reason, 'layer-not-in-stack');
});

test('F01 geometry: back-side and rotated pads land where the file puts them', () => {
  const tp = named.footprints[2];
  const [x, y] = padPosition(tp, tp.pads[0]);
  assert.ok(near(x, 13) && near(y, 7.5), `${x},${y}`); // (14,8) + rot180(1,0.5)
  const r1 = v5.footprints[0];
  const p = padPosition(r1, r1.pads[0]);
  assert.ok(near(p[0], 10) && near(p[1], 10.8), 'rotation 90 turns (-0.8, 0) into (0, +0.8) with Y down');
});

test('F01 evidence: every entity maps to its passport record, duplicates are marked ambiguous only when identical', () => {
  for (const b of [pico, v5, named]) {
    const m = buildModel(b), p = makePassport(b, { now: 'fixed' });
    const ev = mapEvidence(m, p);
    const s = stringifyWithPointers(p);
    assert.equal(s.text, passportJson(p), 'pointer index is built on the exact exported text');
    for (const c of m.components) {
      const e = ev.byEntity.get(c.id);
      assert.ok(e.pointer, c.id);
      const k = Number(e.pointer.split('/').pop());
      const it = p.components.items[k];
      assert.deepEqual([it.ref, it.x_mm, it.y_mm, it.pads], [c.ref, Math.round(c.x * 1000) / 1000, Math.round(c.y * 1000) / 1000, c.pads]);
      assert.equal(ev.byPointer.get(e.pointer), c.id);
      const [l0, l1] = s.ranges.get(e.pointer);
      assert.ok(l1 > l0 && s.lines[l0].trim().startsWith('{'));
    }
    for (const n of m.nets) assert.equal(p.nets.items[Number(ev.byEntity.get(n.id).pointer.split('/').pop())].name, n.name);
    for (const v of m.vias) assert.equal(ev.byEntity.get(v.id).status, 'aggregate');
  }
  const m = buildModel(named), ev = mapEvidence(m, makePassport(named, { now: 'fixed' }));
  assert.equal(ev.byEntity.get('component:0').status, 'exact', 'two parts share the reference C1 but differ in position, so each maps exactly');
  assert.notEqual(ev.byEntity.get('component:0').pointer, ev.byEntity.get('component:1').pointer);
  const twins = buildModel(revA), evt = mapEvidence(twins, makePassport(revA, { now: 'fixed' }));
  assert.equal(evt.byEntity.get('component:4').status, 'exact');
});

test('S01 topology: bipartite membership graph with independently counted edges', () => {
  for (const b of [pico, v5, named]) {
    const m = buildModel(b), t = buildTopology(m);
    const pairs = new Set(); let memberships = 0;
    b.footprints.forEach((fp, i) => fp.pads.forEach((p) => { if (p.net && p.net !== '0') { pairs.add(i + '|' + p.net); memberships++; } }));
    assert.equal(t.edges.length, pairs.size);
    assert.equal(t.counts.padMemberships, memberships);
    assert.ok(t.edges.every((e) => e.source.startsWith('component:') && e.target.startsWith('net:')), 'no component-component edge: a large net is not a clique');
    assert.equal(t.nodes.length, m.components.length + m.nets.length);
  }
  const t = buildTopology(buildModel(v5));
  assert.deepEqual([...neighbourhood(t, 'component:0', 1)].sort(), ['component:0', 'net:+3V3', 'net:/SDA']);
  assert.ok(neighbourhood(t, 'component:0', 2).has('component:1'));
  const a = forceLayout(t.nodes, t.edges, { seed: 5 }), b2 = forceLayout(t.nodes, t.edges, { seed: 5 });
  assert.deepEqual([...a.x], [...b2.x], 'layout is deterministic');
  assert.ok([...a.x, ...a.y].every(Number.isFinite));
});

test('S04 track diff: direction-independent multiset with stated tolerance', () => {
  const d = trackDiff(revA, revB);
  assert.deepEqual([d.unchanged.length, d.added.length, d.removed.length], [3, 2, 2], 'reversed segments are unchanged; only re-drawn tracks differ');
  assert.deepEqual([d.vias.unchanged.length, d.vias.added.length, d.vias.removed.length], [1, 1, 0]);
  assert.ok(near(d.metrics.before.length - d.metrics.removedLength + d.metrics.addedLength, d.metrics.after.length, 1e-9));
  assert.equal(d.method.comparesNets, true);
  const same = trackDiff(revA, revA);
  assert.deepEqual([same.added.length, same.removed.length, same.unchanged.length], [0, 0, 5]);
  const dup = { ...revA, segs: [...revA.segs, revA.segs[0]] };
  assert.equal(trackDiff(revA, dup).added.length, 1, 'a duplicated segment is one addition, not zero');
  const real = trackDiff(pico2, pico);
  assert.equal(real.unchanged.length + real.added.length, pico.segs.length + pico.arcs.length);
  assert.equal(real.unchanged.length + real.removed.length, pico2.segs.length + pico2.arcs.length);
});

test('S05 placement: evidence-based matching, rotation wrap, side change, alignment', () => {
  const m = matchComponents(revA, revB);
  const by = Object.fromEntries(m.pairs.map((p) => [p.ref, p]));
  assert.deepEqual(m.pairs.map((p) => p.method), ['uuid', 'uuid', 'uuid']);
  assert.ok(near(by.R2.delta.distanceMm, 5) && by.R2.delta.rotationDeg === 20, 'from 350 to 10 degrees is +20, not -340');
  assert.equal(by.R3.delta.sideChanged, true);
  assert.equal(by.R1.delta.distanceMm, 0);
  assert.deepEqual([m.removed, m.added], [[3], [3]], 'R4 exists only before, R5 only after');
  assert.deepEqual(m.ambiguous.map((g) => [g.ref, g.reason, g.before.length, g.after.length]), [['R9', 'duplicate-reference', 2, 2]]);
  const manual = matchComponents(revA, revB, { manual: [[4, 4]] });
  assert.ok(manual.pairs.some((p) => p.method === 'manual' && p.before === 4));
  assert.equal(placementDelta({ x: 0, y: 0, rot: 10, side: 'F' }, { x: 3, y: 4, rot: 350, side: 'F' }).rotationDeg, -20);
  assert.equal(placementDelta({ x: NaN, y: 0 }, { x: 1, y: 1 }), null);
  const shifted = { ...revA, bbox: revA.bbox.map((v, i) => v + (i % 2 ? 7 : 5)) };
  assert.deepEqual(alignmentOffset(shifted, revB, 'bbox-min'), [-5, -7]);
  assert.deepEqual(alignmentOffset(shifted, revB, 'file'), [0, 0]);
});

test('S06 circuit DNA: same input, same picture; different boards differ; metadata and sizes', () => {
  const hash = 'ab'.repeat(32);
  const a = makeDna(pico, { hash, size: 'landscape' });
  assert.equal(a, makeDna(pico, { hash, size: 'landscape' }));
  assert.notEqual(a, makeDna(pico2, { hash, size: 'landscape' }));
  assert.notEqual(a, makeDna(pico, { hash, size: 'landscape', variation: 0.5 }));
  assert.equal(makeDna(pico, { hash, variation: 0.5 }), makeDna(pico, { hash, variation: 0.5 }), 'seeded variation is reproducible');
  for (const [k, [w, h]] of Object.entries(DNA_SIZES)) assert.ok(makeDna(pico, { hash, size: k }).includes(`viewBox="0 0 ${w} ${h}"`));
  const meta = JSON.parse(a.match(/<metadata>(.*?)<\/metadata>/)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  assert.deepEqual([meta.algorithm_version, meta.source.sha256, meta.counts.layers, meta.counts.vias], [ALGORITHM_VERSION, hash, 4, pico.stats.vias]);
  assert.equal((a.match(/class="ring /g) || []).length, pico.copper.length, 'one ring per copper layer');
  assert.equal(dnaParams(v5).components.length, 2);
  assert.ok(!/NaN|undefined/.test(makeDna(named, {})));
});

test('S08 density: allocated length is conserved and lands in the right cells', () => {
  assert.ok(near(clippedLength([0, 0.5], [3, 0.5], 1, 0, 2, 1), 1));
  assert.ok(near(clippedLength([0, 0], [2, 2], 0, 0, 1, 1), Math.SQRT2));
  assert.equal(clippedLength([0, 5], [3, 5], 1, 0, 2, 1), 0);
  for (const b of [pico, v5, revA]) for (const cell of [0.5, 1, 2.5]) {
    const d = densityGrid(b, { cell });
    assert.ok(near(d.totals.allocated, d.totals.measured, 1e-6), `${cell}: ${d.totals.allocated} vs ${d.totals.measured}`);
    assert.ok(Math.abs(d.totals.measured - b.stats.trackLength) < 0.06);
  }
  const d = densityGrid(v5, { cell: 5 });
  assert.equal(d.cols * d.rows, 6 * 4);
  const cellAt = (grid, x, y) => grid[Math.floor((y - d.y0) / 5) * d.cols + Math.floor((x - d.x0) / 5)];
  assert.ok(near(cellAt(d.layers['In2.Cu'], 12, 15.1), 5) && cellAt(d.layers['In2.Cu'], 2, 2) === 0, 'the inner-layer track is counted on its own layer only');
  assert.ok(near([...d.layers['In2.Cu']].reduce((a, b) => a + b, 0), 12.7));
  assert.equal(d.method.zones, 'excluded');
  assert.ok(densityCsv(d).startsWith('col,row,x_mm,y_mm,length_mm,density_mm_per_mm2'));
  const arc = named.arcs[0], pts = tessellateArc(arc, 0.01);
  const poly = pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  assert.ok(near(arcLength(arc), Math.PI * 2, 1e-9), 'half circle of radius 2');
  assert.ok(arcLength(arc) - poly >= 0 && arcLength(arc) - poly < 0.02, 'tessellation error is bounded by the tolerance');
  const dn = densityGrid(named, { cell: 1, arcTol: 0.01 });
  assert.ok(near(dn.totals.allocated, dn.totals.measured, 1e-6) && dn.method.arc_pieces > 8);
});

// Roadmap: tracks that were only cut differently, and zone fills
const mini = (items) => loadBoard(`(kicad_pcb (version 20240108) (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 0 "") (net 1 "A") (net 2 "B") ${items})`, { filename: 'm.kicad_pcb' });
const seg = (x1, y1, x2, y2, o = {}) => `(segment (start ${x1} ${y1}) (end ${x2} ${y2}) (width ${o.w || 0.2}) (layer "${o.layer || 'F.Cu'}") (net ${o.net || 1}))`;

test('S04 a track cut into different pieces is recognised as the same copper', () => {
  const before = mini(seg(0, 0, 10, 0) + seg(0, 5, 10, 5));
  const after = mini(seg(0, 0, 4, 0) + seg(4, 0, 10, 0) + seg(0, 5, 10, 5));
  const d = trackDiff(before, after);
  assert.equal(d.unchanged.length, 1);
  assert.deepEqual([d.removed.length, d.added.length], [1, 2], 'piece counts still say what changed in the file');
  assert.deepEqual([d.resplit.removed.length, d.resplit.added.length], [1, 2]);
  assert.ok(Math.abs(d.metrics.samePathLength - 10) < 1e-9);
  assert.ok(d.metrics.newCopperLength < 1e-9 && d.metrics.goneCopperLength < 1e-9);
  assert.match(d.method.resplit, /same line, layer and width and net/);
});

test('S04 only the part that is really new or gone is counted as such', () => {
  const before = mini(seg(0, 0, 10, 0));
  const longer = trackDiff(before, mini(seg(0, 0, 4, 0) + seg(4, 0, 12, 0)));
  assert.deepEqual(longer.resplit.removed, [0], 'the old piece lies wholly under the new ones');
  assert.deepEqual(longer.resplit.added, [0], 'the piece that reaches past the old end is not just a re-cut');
  assert.ok(Math.abs(longer.metrics.newCopperLength - 2) < 1e-9 && longer.metrics.goneCopperLength < 1e-9);
  const shorter = trackDiff(before, mini(seg(0, 0, 6, 0)));
  assert.deepEqual([shorter.resplit.removed.length, shorter.resplit.added.length], [0, 1]);
  assert.ok(Math.abs(shorter.metrics.goneCopperLength - 4) < 1e-9);
  // a gap in the middle is not covered
  const gap = trackDiff(before, mini(seg(0, 0, 4, 0) + seg(6, 0, 10, 0)));
  assert.equal(gap.resplit.removed.length, 0);
  assert.ok(Math.abs(gap.metrics.goneCopperLength - 2) < 1e-9);
});

test('S04 pieces on another layer, width, net or line are never taken for a re-cut', () => {
  const before = mini(seg(0, 0, 10, 0));
  for (const other of [seg(0, 0, 4, 0, { layer: 'B.Cu' }) + seg(4, 0, 10, 0, { layer: 'B.Cu' }), seg(0, 0, 4, 0, { w: 0.3 }) + seg(4, 0, 10, 0, { w: 0.3 }), seg(0, 0, 4, 0, { net: 2 }) + seg(4, 0, 10, 0, { net: 2 }), seg(0, 0.05, 4, 0.05) + seg(4, 0.05, 10, 0.05), seg(0, 0, 4, 3) + seg(4, 3, 10, 0)]) {
    const d = trackDiff(before, mini(other));
    assert.deepEqual([d.resplit.removed.length, d.resplit.added.length], [0, 0]);
    assert.ok(Math.abs(d.metrics.goneCopperLength - 10) < 1e-9);
  }
});

test('S04 zone fills are compared by layer, net and outline, and their area is measured', () => {
  const zone = (pts, layer = 'F.Cu', net = 'GND') => `(zone (net 1) (net_name "${net}") (layer "${layer}") (filled_polygon (layer "${layer}") (pts ${pts.map(([x, y]) => `(xy ${x} ${y})`).join(' ')})))`;
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(polygonArea(sq), 100);
  assert.equal(polygonArea([[0, 0], [4, 0], [0, 3]]), 6);
  const before = mini(zone(sq) + zone(sq, 'B.Cu'));
  const after = mini(zone([[10, 10], [0, 10], [0, 0], [10, 0]]) + zone([[0, 0], [12, 0], [12, 10], [0, 10]], 'B.Cu') + zone([[20, 0], [22, 0], [22, 2], [20, 2]], 'B.Cu', 'VCC'));
  const z = zoneDiff(before, after);
  assert.equal(z.present, true);
  assert.deepEqual(z.layers['F.Cu'], { before: { fills: 1, area: 100 }, after: { fills: 1, area: 100 }, identical: 1 }, 'same outline from another start point is the same fill');
  assert.deepEqual(z.layers['B.Cu'], { before: { fills: 1, area: 100 }, after: { fills: 2, area: 124 }, identical: 0 });
  assert.deepEqual(z.total, { before: { fills: 2, area: 200 }, after: { fills: 3, area: 224 }, identical: 1 });
  assert.equal(zoneDiff(mini(''), mini('')).present, false);
  assert.equal(trackDiff(before, after).zones.total.identical, 1);
});

test('S04 on the bundled revisions the re-cut figures stay inside the piece figures', () => {
  const rev2 = pico2.board || pico2, rev3 = pico.board || pico;
  const d = trackDiff(rev2, rev3);
  assert.ok(d.resplit.removed.length <= d.removed.length && d.resplit.added.length <= d.added.length);
  assert.ok(d.metrics.newCopperLength <= d.metrics.addedLength + 1e-9 && d.metrics.goneCopperLength <= d.metrics.removedLength + 1e-9);
  assert.ok(d.metrics.samePathLength >= 0);
  for (const k of d.resplit.removed) assert.equal(d.before[k].kind, 'seg');
  assert.ok(d.zones.present);
  assert.equal(d.zones.total.before.fills, rev2.zones.length);
  assert.equal(d.zones.total.after.fills, rev3.zones.length);
});
