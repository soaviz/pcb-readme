import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSexpr, loadBoard, renderSVG, makeReadme, makeCard, bomCsv, compareStats } from '../src/core.js';

const sample = new URL('../examples/pico-ice/pico-ice.kicad_pcb', import.meta.url);
const rev2 = new URL('../examples/pico-ice/pico-ice-rev2.kicad_pcb', import.meta.url);
const board = loadBoard(readFileSync(sample, 'utf8'), { filename: 'pico-ice.kicad_pcb' });

test('parses S-expressions with quoted strings and escapes', () => {
  assert.deepEqual(parseSexpr('(a "b c" (d 1.5 "q\\"x") e)'), ['a', 'b c', ['d', '1.5', 'q"x'], 'e']);
});

test('rejects files that are not KiCad boards', () => {
  assert.throws(() => loadBoard('(kicad_sch (version 1))'), /not a KiCad board/);
  assert.throws(() => loadBoard('hello'), /not a KiCad board/);
});

test('board facts match an independent count of the sample file', () => {
  // counted separately with a regex over the raw file: 1689 segments, 189 vias, 2289.4 mm
  const s = board.stats;
  assert.equal(s.tracks, 1689);
  assert.equal(s.vias, 189);
  assert.equal(s.trackLength, 2289.4);
  assert.equal(s.layers, 4);
  assert.equal(s.components, 97);
  assert.equal(s.width, 22.9);
  assert.equal(s.height, 61);
});

test('BOM groups parts by value and package', () => {
  const total = board.bom.reduce((n, r) => n + r.qty, 0);
  assert.ok(total > 0 && total <= board.stats.components);
  for (const r of board.bom) assert.equal(r.qty, r.refs.length);
  assert.match(bomCsv(board).split('\n')[0], /^Qty,Value,Package,References$/);
});

test('SVG output is self-contained and free of CSS variables', () => {
  for (const o of [{}, { side: 'B' }, { theme: 'layers', interactive: true }]) {
    const svg = renderSVG(board, o);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && svg.endsWith('</svg>'));
    assert.ok(!svg.includes('var(--') && !svg.includes('NaN') && !svg.includes('undefined'));
  }
  assert.ok(renderSVG(board, { interactive: true }).includes('class="hit"'));
});

test('a legacy arc and a three-point arc give the same outline size', () => {
  const mk = (arc) => loadBoard(`(kicad_pcb (version 1) (gr_line (start 0 0) (end 10 0) (layer Edge.Cuts) (width 0.1)) ${arc})`);
  const modern = mk('(gr_arc (start 10 0) (mid 12 2) (end 10 4) (layer Edge.Cuts) (width 0.1))');
  const legacy = mk('(gr_arc (start 10 2) (end 10 0) (angle 180) (layer Edge.Cuts) (width 0.1))');
  assert.deepEqual(modern.bbox.map((v) => Math.round(v * 100) / 100), [0, 0, 12, 4]);
  assert.deepEqual(legacy.bbox.map((v) => Math.round(v * 100) / 100), [0, 0, 12, 4]);
});

test('README and share card are generated', () => {
  const md = makeReadme(board, { link: 'https://example.com' });
  assert.match(md, /^# pico-ice/);
  assert.match(md, /\| Vias \| 189 \|/);
  assert.ok(makeCard(board).includes('viewBox="0 0 1200 630"'));
});

test('compare reports the change between two revisions', () => {
  const b2 = loadBoard(readFileSync(rev2, 'utf8'), { filename: 'pico-ice-rev2.kicad_pcb' });
  const rows = compareStats(b2, board);
  const vias = rows.find((r) => r.key === 'vias');
  assert.equal(vias.b, 189);
  assert.equal(vias.delta, vias.b - vias.a);
});

// Command line: a rerun with --stable must not change anything while the board file is the same
test('--stable keeps the recorded time for an unchanged board, and a changed board gets a new one', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync: read, writeFileSync: write, copyFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'pcb-readme-'));
  const cli = new URL('../bin/pcb-readme.js', import.meta.url).pathname;
  const boardFile = join(dir, 'b.kicad_pcb');
  copyFileSync(new URL('../examples/pico-ice/pico-ice.kicad_pcb', import.meta.url), boardFile);
  const run = (...extra) => execFileSync(process.execPath, [cli, boardFile, '-o', join(dir, 'out'), ...extra], { encoding: 'utf8' });
  run('--generated-at', '2026-01-02T03:04:05.000Z');
  const first = read(join(dir, 'out', 'hardware.json'), 'utf8');
  assert.equal(JSON.parse(first).generated.at, '2026-01-02T03:04:05.000Z');
  run('--stable');
  assert.equal(read(join(dir, 'out', 'hardware.json'), 'utf8'), first, 'unchanged board: byte-identical passport');
  write(boardFile, read(boardFile, 'utf8') + '\n');
  run('--stable');
  assert.notEqual(JSON.parse(read(join(dir, 'out', 'hardware.json'), 'utf8')).generated.at, '2026-01-02T03:04:05.000Z', 'changed board: new time');
  assert.throws(() => execFileSync(process.execPath, [cli, boardFile, '-o', join(dir, 'out'), '--generated-at', 'nope'], { stdio: 'pipe' }));
});

// Community gallery: the list that owners join by pull request
test('gallery: the committed list is valid, and the validator refuses what a listing must not contain', async () => {
  const { validateGallery } = await import('../scripts/validate-gallery.js');
  const { readFileSync: read } = await import('node:fs');
  assert.deepEqual(validateGallery(JSON.parse(read(new URL('../gallery/community.json', import.meta.url), 'utf8'))), []);
  const good = { id: 'my-board', title: 'My Board', owner: 'Me', repository: 'https://github.com/me/my-board', board: 'https://github.com/me/my-board/blob/main/hw/b.kicad_pcb', license: { name: 'CERN-OHL-P v2', url: 'https://github.com/me/my-board/blob/main/LICENSE' }, consent: { public_listing: true, declared_by: 'me' }, added: '2026-12-01' };
  const run = (b) => validateGallery({ format: 1, boards: [].concat(b) });
  assert.deepEqual(run(good), []);
  assert.deepEqual(run({ ...good, consent: { ...good.consent, ai_training: 'not_requested' } }), []);
  assert.match(run({ ...good, consent: { ...good.consent, ai_training: 'granted' } })[0], /never grants AI training/);
  assert.match(run({ ...good, consent: { public_listing: false, declared_by: 'me' } })[0], /public_listing must be true/);
  assert.match(run({ ...good, consent: { public_listing: true } })[0], /declared_by/);
  assert.match(run({ ...good, license: {} })[0], /license\.name is required/);
  assert.match(run({ ...good, board: 'https://github.com/other/repo/blob/main/b.kicad_pcb' })[0], /must be in the listed repository/);
  assert.match(run({ ...good, board: 'https://evil.example/b.kicad_pcb' })[0], /board must be a github\.com/);
  assert.match(run({ ...good, license: { name: 'MIT', url: 'javascript:alert(1)' } })[0], /https link/);
  assert.match(run({ ...good, extra: 1 })[0], /unknown field/);
  assert.match(run([good, good])[0], /id is used twice/);
  assert.match(validateGallery({ boards: [] })[0], /format/);
});
