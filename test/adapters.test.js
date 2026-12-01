import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadBoard } from '../src/index.js';
import { ADAPTERS, getAdapter, validateAdapter } from '../src/adapters/registry.js';
import { exportPlacement, importPlacement } from '../src/adapters/placement.js';
import { compareCandidates } from '../src/review/compare.js';

const root = new URL('../', import.meta.url);
const text = (p) => readFileSync(new URL(p, root), 'utf8');
const revC = () => loadBoard(text('test/fixtures/rev-c.kicad_pcb'));

test('E01 adapter registry: every entry complete, nothing claimed that was not checked', () => {
  for (const a of ADAPTERS) assert.deepEqual(validateAdapter(a), [], a.id);
  const modi = getAdapter('modi-factory');
  assert.ok(modi.import.every((x) => x.status === 'unverified') && modi.export.every((x) => x.status === 'unverified'));
  assert.match(modi.api, /no integration exists/);
  for (const id of ['altium', 'easyeda']) assert.deepEqual([getAdapter(id).import.length, getAdapter(id).export.length], [0, 0]);
  assert.ok(getAdapter('kicad').import.some((x) => x.status === 'verified' && /drc\.v1/.test(x.format)));
  assert.equal(getAdapter('nope'), null);
});

test('E02 placement round trip: exporting and importing the same positions changes nothing', () => {
  for (const b of [loadBoard(text('test/fixtures/wired-board.kicad_pcb')), loadBoard(text('examples/pico-ice/pico-ice.kicad_pcb'))]) {
    const imp = importPlacement(b, exportPlacement(b));
    assert.deepEqual([imp.unknown, imp.problems], [[], []]);
    const d = compareCandidates([{ board: b }, { board: imp.board }], { connectivity: false }).diffs[0];
    assert.equal(d.components.changed.length, 0);
  }
});

test('E03 placement import: moves applied to a copy, compared, routed figures flagged as old copper', () => {
  const b = revC();
  const csv = exportPlacement(b).replace(/^R2,20,10,350,top$/m, 'R2,23,14,10,top').replace(/^R7,.*$/m, 'R7,12,16,0,bottom') + 'U99,1,1,0,top\n';
  const imp = importPlacement(b, csv);
  assert.deepEqual(imp.unknown, ['U99']);
  assert.ok(imp.problems.some((p) => /R7: side changed/.test(p)));
  assert.equal(b.footprints.find((f) => f.ref === 'R2').x, 20, 'the original board is not changed');
  const d = compareCandidates([{ board: b }, { board: imp.board }]).diffs[0];
  const r2 = d.components.changed.find((c) => c.ref === 'R2');
  assert.deepEqual(r2.changes.moved, { dx_mm: 3, dy_mm: 4, distance_mm: 5 });
  assert.equal(d.routing.tracks.added + d.routing.tracks.removed, 0, 'no track moved');
  assert.match(imp.note, /use the placement estimates/);
  const dup = importPlacement(loadBoard(text('test/fixtures/rev-a.kicad_pcb')), 'Ref,X,Y\nR9,1,1\n');
  assert.match(dup.problems[0], /2 footprints with this reference; not applied/);
});

test('E04 KiCad position-file columns, Y upwards from a stated origin', () => {
  const b = revC();
  const csv = 'Ref,Val,Package,PosX,PosY,Rot,Side\n"R1","2k2","R_0603",10.0000,-10.0000,0.0000,top\n';
  const imp = importPlacement(b, csv, { yAxis: 'up', origin: [0, 0] });
  const r1 = imp.board.footprints.find((f) => f.ref === 'R1');
  assert.deepEqual([r1.x, r1.y], [10, 10]);
  const shifted = importPlacement(b, 'Ref,PosX,PosY\nR1,5,5\n', { yAxis: 'up', origin: [5, 15] });
  assert.deepEqual([shifted.board.footprints.find((f) => f.ref === 'R1').x, shifted.board.footprints.find((f) => f.ref === 'R1').y], [10, 10]);
  assert.throws(() => importPlacement(b, 'Name,Where\nR1,2\n'), /no reference column/);
  assert.throws(() => importPlacement(b, 'Ref,X,Y\n', {}), /no rows/);
});

test('E05 CLI: adapters, placement export and import with a comparison and an overlay', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pcb-place-'));
  const run = (args) => spawnSync(process.execPath, [new URL('bin/pcb-readme.js', root).pathname, ...args], { encoding: 'utf8', cwd: new URL('test/fixtures/', root).pathname });
  try {
    assert.equal(JSON.parse(run(['adapters']).stdout).length, ADAPTERS.length);
    const csv = run(['placement', 'export', 'rev-c.kicad_pcb']).stdout;
    writeFileSync(join(dir, 'p.csv'), csv.replace(/^R2,20,10,350,top$/m, 'R2,23,14,350,top'));
    const r = run(['placement', 'import', 'rev-c.kicad_pcb', join(dir, 'p.csv'), '-o', dir, '--generated-at', '2026-12-01T00:00:00.000Z']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /6 positions applied, 0 references not on the board, 1 components not in the file, 2 problems/, 'the two R9 footprints are refused, not guessed');
    assert.match(readFileSync(join(dir, 'COMPARISON.md'), 'utf8'), /R2 \| moved 5 mm/);
    assert.match(readFileSync(join(dir, 'overlay-A-B.svg'), 'utf8'), /class="ov-move"/);
    assert.match(run(['placement', 'import', 'rev-c.kicad_pcb', join(dir, 'p.csv'), '--origin', 'a,b']).stderr, /--origin is x,y/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
