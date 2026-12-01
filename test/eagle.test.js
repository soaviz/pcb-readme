import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBoard, loadEagle, isEagle, parseXml, makePassport, passportJson, makeHardwareMd, renderSVG, AUTO_VIA, AUTO_PAD } from '../src/index.js';
import { buildModel } from '../src/intelligence/board-adapter.js';
import { trackDiff, tessellateArc } from '../src/intelligence/revision-diff.js';
import { padPosition } from '../viz/GeometryAdapter.js';
import { validate } from './helpers/schema.js';

const text = readFileSync(new URL('./fixtures/eagle-mini.brd', import.meta.url), 'utf8');
const b = loadBoard(text, { filename: 'eagle-mini.brd' });
const fp = (ref) => b.footprints.find((f) => f.ref === ref);
const near = (a, c, tol = 1e-9) => Math.abs(a - c) <= tol;
const at = (p, x, y) => assert.ok(near(p[0], x, 1e-6) && near(p[1], y, 1e-6), `${p} is not ${x},${y}`);

test('eagle: an XML board file is recognised and a KiCad file still goes to the KiCad reader', () => {
  assert.equal(isEagle(text), true);
  assert.equal(isEagle('(kicad_pcb (version 20240108))'), false);
  assert.equal(b.format, 'eagle');
  assert.equal(b.title, 'eagle-mini');
  assert.equal(b.formatVersion, '7.7.0');
  assert.equal(loadBoard('(kicad_pcb (version 20240108))', {}).format, undefined);
  assert.equal(loadEagle('(kicad_pcb)'), null);
  assert.throws(() => loadBoard('<?xml version="1.0"?><eagle version="7.7.0"><drawing><schematic/></drawing></eagle>'), /holds no board/);
  assert.throws(() => loadBoard('not a board'), /KiCad \.kicad_pcb or Eagle \.brd/);
  assert.equal(parseXml('<a x="1 &amp; 2"><!-- c --><b y=\'z\'/></a>').kids[0].attrs.x, '1 & 2');
});

test('eagle: parts, values, sides and counts come from the file', () => {
  assert.deepEqual(b.footprints.map((f) => [f.ref, f.val, f.side, f.rot, f.pads.length]), [['R1', '10k & 1%', 'F', 90, 2], ['R2', '1k', 'B', 0, 2], ['J1', 'HDR', 'F', 0, 2]]);
  assert.deepEqual(b.copper, ['F.Cu', 'B.Cu']);
  assert.match(b.layerInfo[0].type, /Eagle layer 1 "Top"/);
  assert.equal(b.stats.components, 3);
  assert.equal(b.stats.tracks, 5, 'the unrouted airwire on layer 19 is not a track');
  assert.equal(b.arcs.length, 1);
  assert.equal(b.stats.vias, 2);
  assert.deepEqual([...b.nets].sort(), ['GND', 'N$1', 'VCC']);
  assert.deepEqual([b.stats.width, b.stats.height, b.stats.outline], [30, 12, true]);
});

test('eagle: pad positions follow rotation and mirroring, with y turned downwards', () => {
  // R1 at (10, 5) turned 90 degrees counter-clockwise: pad 1 at (-0.5, 0) lands at (10, 4.5) in Eagle, so y = -4.5 here
  at(padPosition(fp('R1'), fp('R1').pads[0]), 10, -4.5);
  at(padPosition(fp('R1'), fp('R1').pads[1]), 10, -5.5);
  // R2 is on the bottom: its pad 1 is mirrored to the other side of the part, and it is a back-side pad
  at(padPosition(fp('R2'), fp('R2').pads[0]), 20.5, -5);
  assert.deepEqual([fp('R2').pads[0].front, fp('R2').pads[0].back], [false, true]);
  assert.deepEqual([fp('R1').pads[0].front, fp('R1').pads[0].back], [true, false]);
  at(padPosition(fp('J1'), fp('J1').pads[1]), 7.54, -9);
  // every track end that should sit on a pad does
  assert.ok(b.segs.some((s) => near(s.a[0], 10) && near(s.a[1], -4.5)));
  assert.ok(b.segs.some((s) => near(s.a[0], 20.5, 1e-6) && near(s.a[1], -5, 1e-6) || near(s.b[0], 20.5, 1e-6) && near(s.b[1], -5, 1e-6)));
});

test('eagle: nets come from the signals, and a curved wire is an arc of that angle', () => {
  assert.deepEqual(b.footprints.flatMap((f) => f.pads.map((p) => `${f.ref}.${p.num}=${p.net}`)), ['R1.1=VCC', 'R1.2=N$1', 'R2.1=N$1', 'R2.2=GND', 'J1.1=VCC', 'J1.2=GND']);
  assert.ok(b.segs.every((s) => s.net) && b.vias.every((v) => v.net));
  const arc = b.arcs[0];
  at(arc.a, 14, -5.5); at(arc.b, 16, -7.5);
  // a quarter turn between points 2 mm apart on each axis has radius 2: its length is pi
  const pts = tessellateArc(arc, 0.0005);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  assert.ok(Math.abs(len - Math.PI) < 0.01, `arc length ${len}`);
  // clockwise in Eagle (curve -90) from (14, 5.5) to (16, 7.5): the centre is (16, 5.5), and the middle of the arc is at 135 degrees from it
  at(arc.m, 16 - Math.SQRT2, -(5.5 + Math.SQRT2));
});

test('eagle: a size the file leaves to the design rules is reported as unknown, never as a number', () => {
  const [auto, set] = b.vias;
  assert.deepEqual([auto.sizeDefault, auto.size, auto.drill, auto.layers], [true, AUTO_VIA(0.4), 0.4, ['F.Cu', 'B.Cu']]);
  assert.deepEqual([set.sizeDefault, set.size], [false, 0.9]);
  assert.deepEqual([fp('J1').pads[0].sizeDefault, fp('J1').pads[0].w, fp('J1').pads[1].sizeDefault, fp('J1').pads[1].w], [true, AUTO_PAD(1), false, 1.8]);
  assert.deepEqual(b.eagle, { autoViaDiameters: 1, autoPadDiameters: 1, pours: 1, holes: 0 });
  const p = makePassport(b, { source: { kind: 'local', file: 'eagle-mini.brd' } });
  assert.deepEqual(p.vias.by_size.map((v) => [v.diameter_mm, v.drill_mm, v.count]).sort(), [[0.9, 0.4, 1], [null, 0.4, 1]].sort());
  assert.deepEqual([p.source.format, p.source.format_version, p.source.kicad_format_version], ['eagle', '7.7.0', null]);
  assert.equal(p.source.reader_notes.length, 4);
  assert.match(p.source.reader_notes[0], /1 of 2 vias have no diameter in the file/);
  assert.match(p.source.reader_notes[2], /1 copper pours were not read/);
  const schema = JSON.parse(readFileSync(new URL('../schema/hardware-passport-0.2.json', import.meta.url), 'utf8'));
  assert.deepEqual(validate(schema, JSON.parse(passportJson(p))), []);
  const md = makeHardwareMd(p);
  assert.match(md, /\| File format \| Eagle 7\.7\.0 \(XML\) \|/);
  assert.match(md, /\| not in the file \| 0\.4 mm \| 1 \|/);
  assert.match(md, /Notes from the reader:/);
  // a KiCad passport says so too, with no notes
  const k = makePassport(loadBoard(readFileSync(new URL('./fixtures/named-nets.kicad_pcb', import.meta.url), 'utf8'), { filename: 'n.kicad_pcb' }), {});
  assert.deepEqual([k.source.format, k.source.reader_notes], ['kicad', []]);
  assert.deepEqual(validate(schema, JSON.parse(passportJson(k))), []);
});

test('eagle: the studio model lists what the reader could not take from the file, and the rest of the tool works on it', () => {
  const m = buildModel(b, { source: {} });
  assert.deepEqual(m.limitations.map((l) => [l.code, l.count]), [['eagle-auto-via-size', 1], ['eagle-auto-pad-size', 1], ['eagle-pours-not-read', 1]]);
  assert.equal(m.capabilities.netMembership, true);
  assert.equal(m.capabilities.viaSpans, true);
  assert.equal(m.capabilities.sourceIds, false);
  const svg = renderSVG(b, { width: 600 });
  assert.ok(svg.includes('<svg') && !svg.includes('NaN') && !svg.includes('undefined'));
  const same = trackDiff(b, loadBoard(text, { filename: 'again.brd' }));
  assert.deepEqual([same.unchanged.length, same.added.length, same.removed.length], [5, 0, 0]);
});
