import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { STUDIO_TEXT, makeTranslator } from '../studio/i18n.js';
import { createSelectionStore } from '../studio/state/selection-store.js';
import { createProjection, displayHeight, projectedBounds } from '../studio/renderers/axo.js';
import { planChapters, ORDER } from '../studio/engine/tour.js';
import { loadBoard } from '../src/index.js';
import { buildModel } from '../src/intelligence/board-adapter.js';

const root = new URL('../studio/', import.meta.url);
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = new URL(f + (statSync(new URL(f, dir)).isDirectory() ? '/' : ''), dir); return p.pathname.endsWith('/') ? walk(p) : [p]; });
const sources = walk(root).filter((u) => u.pathname.endsWith('.js') && !u.pathname.endsWith('i18n.js')).map((u) => readFileSync(u, 'utf8')).join('\n');

test('F02 text: every studio string exists in English and Korean', () => {
  const used = new Set([...sources.matchAll(/\bst\('([A-Za-z0-9_.+-]+)'/g)].map((m) => m[1]).filter((k) => !k.endsWith('.')));
  for (const k of ['capNets', 'capTrackNets', 'capSpans', 'capOutline', 'capIds', 'capRevision', 'intJumpSource', 'intJumpLicence', 'intJumpHash', 'intJumpMissing', 'intJumpConsent', 'skipNoNets', 'skipNoTracks', 'skipNoOther', 'skipNoComponents', 'skipNoVias', 'alignFile', 'alignBox']) used.add(k);
  const families = {
    'scene.': ['constellation', 'anatomy', 'intelligence', 'routing', 'placement', 'dna', 'universe', 'density', 'via', 'exhibition'],
    'kind.': ['component', 'net', 'via', 'layer'], 'cls.': ['observed', 'computed', 'unknown', 'user'], 'ev.': ['exact', 'ambiguous', 'aggregate', 'none'],
    'match.': ['uuid', 'reference+footprint', 'manual'], 'amb.': ['footprint-differs', 'duplicate-reference'],
    'lim.': ['no-pad-nets', 'no-track-nets', 'via-span-unknown', 'unresolved-net-tokens', 'duplicate-references', 'missing-references', 'default-track-widths', 'outline-approximated'],
    'f.': ['reference', 'value', 'footprint', 'side', 'position_mm', 'rotation_deg', 'pads', 'nets', 'extent_mm', 'source_id', 'function', 'name', 'components', 'track_pieces', 'vias', 'voltage_or_signal', 'diameter_mm', 'drill_mm', 'net', 'type_token', 'layer_span', 'type', 'track_segments', 'track_length_mm', 'zone_fills', 'material_and_thickness', 'file', 'kicad_format_version', 'repository', 'license', 'sha256', 'bytes', 'title', 'consent_public', 'consent_training'],
  };
  families['lede.'] = families['scene.'];
  for (const [p, list] of Object.entries(families)) for (const k of list) used.add(p + k);
  assert.ok(used.size > 250, `only ${used.size} keys found`);
  const missing = [...used].filter((k) => !(k in STUDIO_TEXT.en) || !(k in STUDIO_TEXT.ko));
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.keys(STUDIO_TEXT.ko).filter((k) => !(k in STUDIO_TEXT.en)), [], 'no Korean-only keys');
  for (const k of Object.keys(STUDIO_TEXT.en)) assert.equal(typeof STUDIO_TEXT.en[k], typeof STUDIO_TEXT.ko[k], k);
  const st = makeTranslator(() => 'ko');
  assert.equal(st('scene.via'), '비아 탐험');
  assert.equal(makeTranslator(() => 'en')('lim.via-span-unknown', 1), '1 via without both end layers. Shown with "Unknown span".');
  assert.equal(st('no-such-key'), 'no-such-key');
  assert.ok(STUDIO_TEXT.en.routeRevealLabel.includes('not recorded routing history'));
});

test('F02 selection store: board-scoped, validated, silent on repeats', () => {
  const known = new Set(['component:1', 'net:GND']);
  const s = createSelectionStore((id) => known.has(id));
  const seen = [];
  const off = s.subscribe((x) => seen.push(x.entityId));
  s.reset('board-a');
  s.select('component:1', 'test');
  s.select('component:1', 'again');           // same selection: no second event
  s.select('component:99');                   // does not exist on this board: ignored
  assert.deepEqual([s.getState().entityId, s.getState().kind, s.getState().origin], ['component:1', 'component', 'test']);
  s.select('net:GND');
  s.reset('board-b');                         // a new board always clears the selection
  assert.deepEqual([s.getState().boardId, s.getState().entityId], ['board-b', null]);
  assert.deepEqual(seen, [null, 'component:1', 'net:GND', null]);
  off(); s.select('net:GND');
  assert.equal(seen.length, 4, 'unsubscribed listeners get nothing');
  assert.equal(s.size, 0);
  assert.ok(Object.isFrozen(s.getState()));
});

test('S02 projection: affine matrix agrees with point projection; display heights are symmetric', () => {
  const proj = createProjection({ az: -32, el: 52, pivot: [10, 20] });
  const m = proj.matrix(3).match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
  for (const [x, y] of [[0, 0], [10, 20], [33.3, -4], [70, 91]]) {
    const p = proj.project(x, y, 3);
    assert.ok(Math.abs(m[0] * x + m[2] * y + m[4] - p[0]) < 1e-3 && Math.abs(m[1] * x + m[3] * y + m[5] - p[1]) < 1e-3);
  }
  assert.deepEqual(proj.project(10, 20, 0).map((v) => Math.round(v * 1e6) / 1e6), [0, 0], 'the pivot stays at the origin');
  const top = createProjection({ az: 0, el: 90, pivot: [0, 0] });
  assert.deepEqual(top.project(3, 4, 99).map((v) => Math.round(v * 1e6) / 1e6), [3, 4], 'straight down, height does not move a point');
  assert.deepEqual([0, 1, 2, 3].map((i) => displayHeight(i, 4, 1, 0, 10)), [-15, -5, 5, 15]);
  assert.deepEqual([0, 1, 2].map((i) => displayHeight(i, 3, 0, 0, 10)), [-0, 0, 0].map(() => 0).map((v, i) => (i - 1) * 0), 'assembled: every layer on one plane');
  assert.equal(displayHeight(0, 2, 5, 1, 10), -5.5, 'explode is clamped to 1');
  const b = projectedBounds(top, [0, 0, 10, 5], [0]);
  assert.deepEqual(b, [0, 0, 10, 5]);
});

test('S10 chapter plan: fixed order, honest skips', () => {
  const fx = (name) => buildModel(loadBoard(readFileSync(new URL(`fixtures/${name}.kicad_pcb`, import.meta.url), 'utf8'), {}));
  const full = planChapters(fx('legacy-v5'), null);
  assert.deepEqual(full.map((c) => c.id), ORDER);
  assert.deepEqual(full.filter((c) => c.skip).map((c) => [c.id, c.skip]), [['placement', 'skipNoOther']]);
  assert.deepEqual(planChapters(fx('legacy-v5'), { board: {} }).filter((c) => c.skip), []);
  const empty = buildModel(loadBoard('(kicad_pcb (version 20221018) (layers (0 "F.Cu" signal) (31 "B.Cu" signal)))', {}));
  assert.deepEqual(planChapters(empty, null).filter((c) => c.skip).map((c) => c.id), ['constellation', 'routing', 'placement', 'universe', 'density', 'via']);
  assert.deepEqual(planChapters(empty, null).filter((c) => !c.skip).map((c) => c.id), ['intro', 'anatomy', 'intelligence', 'dna', 'outro']);
});
