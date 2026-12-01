import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadBoard } from '../src/index.js';
import { boardSignature, relate, buildGalaxy, galaxyOrder, galaxySvg, galaxyMarkdown } from '../src/intelligence/galaxy.js';

const path = (rel) => new URL(rel, import.meta.url).pathname;
const load = (rel) => loadBoard(readFileSync(path(rel), 'utf8'), { filename: rel.split('/').pop() });
const rev2 = load('../examples/pico-ice/pico-ice-rev2.kicad_pcb'), rev3 = load('../examples/pico-ice/pico-ice.kicad_pcb');
const eagle = load('./fixtures/eagle-mini.brd'), sch = load('./fixtures/sch-board.kicad_pcb');
const sig = { rev2: boardSignature(rev2, 'rev2'), rev3: boardSignature(rev3, 'rev3'), eagle: boardSignature(eagle, 'eagle'), sch: boardSignature(sch, 'sch') };

test('galaxy: a signature holds the bill-of-materials lines, footprints and meaningful net names of one board', () => {
  assert.equal(sig.rev3.parts.size, rev3.bom.filter((r) => r.value).length);
  assert.equal(sig.rev3.components, rev3.stats.components);
  assert.ok(sig.rev3.nets.has('GND'));
  assert.ok(![...sig.rev3.nets].some((n) => n.startsWith('Net-(')), 'generated net names are left out');
  assert.ok(!sig.eagle.nets.has('N$1') && sig.eagle.nets.has('VCC'));
  assert.equal(sig.eagle.format, 'eagle');
});

test('galaxy: two revisions of one board share most of their lines, and every shared line exists in both', () => {
  const r = relate(sig.rev2, sig.rev3);
  assert.ok(r.sharedParts.length > 15 && r.partSimilarity > 0.5, `${r.sharedParts.length} shared, similarity ${r.partSimilarity}`);
  for (const p of r.sharedParts) {
    assert.ok(rev2.bom.some((x) => x.value === p.value && (x.package || '') === p.package && x.qty === p.qty_a));
    assert.ok(rev3.bom.some((x) => x.value === p.value && (x.package || '') === p.package && x.qty === p.qty_b));
  }
  assert.deepEqual(relate(sig.rev3, sig.rev3).partSimilarity, 1);
  const far = relate(sig.rev3, sig.eagle);
  assert.equal(far.sharedParts.length, 0);
  assert.equal(far.partSimilarity, 0);
});

test('galaxy: an edge needs a shared line, the order is computed, and the same boards give the same picture', () => {
  const g = buildGalaxy([sig.eagle, sig.rev2, sig.sch, sig.rev3]);
  assert.equal(g.pairs.length, 6);
  assert.ok(g.edges.some((e) => [e.a, e.b].sort().join() === 'rev2,rev3'));
  assert.ok(g.edges.every((e) => e.weight > 0 && g.pairs.some((p) => p.a === e.a && p.b === e.b && p.sharedParts.length === e.weight)));
  const order = galaxyOrder(g);
  assert.equal(order.length, 4);
  assert.ok(Math.abs(order.indexOf('rev2') - order.indexOf('rev3')) === 1, 'the two revisions sit next to each other');
  assert.equal(galaxySvg(g), galaxySvg(buildGalaxy([sig.rev3, sig.sch, sig.rev2, sig.eagle])), 'input order does not change the picture');
  assert.match(g.basis, /not proof of a shared design/);
  assert.throws(() => buildGalaxy([sig.rev3, sig.rev3]), /share the id/);
});

test('galaxy: the drawing and the table are safe text and say what an edge means', () => {
  const evil = { ...sig.eagle, id: 'x', title: '<script>alert(1)</script>' };
  const g = buildGalaxy([sig.rev2, sig.rev3, evil]);
  const svg = galaxySvg(g);
  assert.ok(svg.startsWith('<svg') && !svg.includes('<script>') && svg.includes('&lt;script&gt;') && !svg.includes('NaN'));
  assert.ok(svg.includes('Eagle'));
  const md = galaxyMarkdown(g);
  assert.match(md, /\| rev2|pico-ice/);
  assert.match(md, /Shared BOM lines/);
  assert.match(md, /left out/);
});

test('galaxy: the command compares boards of both formats and writes three files', () => {
  const cli = path('../bin/pcb-readme.js'), dir = mkdtempSync(join(tmpdir(), 'galaxy-'));
  const out = execFileSync(process.execPath, [cli, 'galaxy', path('../examples/pico-ice/pico-ice.kicad_pcb'), path('../examples/pico-ice/pico-ice-rev2.kicad_pcb'), path('./fixtures/eagle-mini.brd'), '-o', dir], { encoding: 'utf8' });
  assert.match(out, /3 boards, 1 relations/);
  for (const f of ['galaxy.md', 'galaxy.svg', 'galaxy.json']) assert.ok(existsSync(join(dir, f)));
  const j = JSON.parse(readFileSync(join(dir, 'galaxy.json'), 'utf8'));
  assert.deepEqual(j.nodes.map((n) => n.id), ['pico-ice', 'pico-ice-rev2', 'eagle-mini']);
  assert.match(execFileSync(process.execPath, [cli, 'galaxy', path('../examples/pico-ice/pico-ice.kicad_pcb'), path('./fixtures/eagle-mini.brd')], { encoding: 'utf8' }), /# Hardware galaxy/);
  assert.throws(() => execFileSync(process.execPath, [cli, 'galaxy', path('./fixtures/eagle-mini.brd')], { stdio: 'pipe' }));
});
