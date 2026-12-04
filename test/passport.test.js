import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadBoard, licenseInFile, makeCard, CARD_PRESETS, makeReadme, makePassport, passportJson, makeHardwareMd, makeAgentsMd, NOT_IN_BOARD_FILE, AGENT_RULES } from '../src/index.js';

const text = readFileSync(new URL('../examples/pico-ice/pico-ice.kicad_pcb', import.meta.url), 'utf8');
const schema = JSON.parse(readFileSync(new URL('../schema/hardware-passport-0.2.json', import.meta.url), 'utf8'));
const board = loadBoard(text, { filename: 'pico-ice.kicad_pcb' });
const source = { kind: 'bundled', file: 'pico-ice.kicad_pcb', repository: 'https://github.com/tinyvision-ai-inc/pico-ice', license: { name: 'MIT', url: 'https://example.org/LICENSE' }, sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) };
const p = makePassport(board, { source, now: '2026-12-01T00:00:00.000Z' });

test('passport carries every top-level section the schema requires', () => {
  for (const key of schema.required) assert.ok(key in p, `missing ${key}`);
  assert.equal(p.passport_version, '0.2');
  assert.match(p.source.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(JSON.parse(passportJson(p)), JSON.parse(JSON.stringify(p)));
});

test('passport numbers are the numbers computed from the board file', () => {
  assert.equal(p.vias.count, board.stats.vias);
  assert.equal(p.vias.by_size.reduce((n, v) => n + v.count, 0), board.stats.vias);
  assert.equal(p.tracks.segments, board.stats.tracks);
  assert.equal(p.tracks.by_width.reduce((n, w) => n + w.segments, 0), board.stats.tracks);
  assert.equal(p.board.layers.reduce((n, l) => n + l.track_segments, 0), board.stats.tracks);
  assert.ok(Math.abs(p.board.layers.reduce((n, l) => n + l.track_length_mm, 0) - board.stats.trackLength) < 0.5);
  assert.equal(p.board.copper_layer_count, p.board.layers.length);
  assert.equal(p.components.items.length, board.stats.components);
  assert.equal(p.bom.reduce((n, r) => n + r.qty, 0), board.bom.reduce((n, r) => n + r.qty, 0));
});

test('every net pad points at a component that exists', () => {
  const refs = new Set(p.components.items.map((c) => c.ref));
  assert.ok(p.nets.items.length > 0 && p.nets.with_pads <= p.nets.declared);
  for (const net of p.nets.items) {
    assert.equal(net.pads.length, net.pad_count);
    for (const pad of net.pads) assert.ok(refs.has(pad.slice(0, pad.lastIndexOf('.'))), `${pad} has no component`);
  }
});

test('source and licence are recorded, and a missing licence is said to be missing', () => {
  assert.equal(p.source.license.name, 'MIT');
  assert.equal(p.source.license_note, null);
  const local = makePassport(board, { source: { kind: 'local', file: 'x.kicad_pcb' } });
  assert.equal(local.source.license, null);
  assert.match(local.source.license_note, /No licence was declared/);
  assert.match(makeHardwareMd(local), /not declared\. Check with the owner/);
});

test('the two consents are independent and default to not granted', () => {
  assert.equal(p.consent.public_listing, 'not_granted');
  assert.equal(p.consent.ai_training, 'not_granted');
  const a = makePassport(board, { source, consent: { publicListing: true } });
  assert.deepEqual([a.consent.public_listing, a.consent.ai_training], ['granted', 'not_granted']);
  const b = makePassport(board, { source, consent: { aiTraining: true } });
  assert.deepEqual([b.consent.public_listing, b.consent.ai_training], ['not_granted', 'granted']);
  assert.match(p.consent.note, /no collection service/);
});

test('the passport says what it cannot know and tells agents not to infer', () => {
  assert.deepEqual(p.not_in_this_file, NOT_IN_BOARD_FILE);
  assert.deepEqual(p.agent_rules, AGENT_RULES);
  assert.match(p.generated.method, /No AI model was used/);
  const agents = makeAgentsMd(p);
  assert.match(agents, /Do not infer circuit function/);
  assert.match(agents, /What you cannot know from these files/);
  for (const rule of AGENT_RULES) assert.ok(agents.includes(rule));
  // no inferred fields sneak in
  for (const banned of ['voltage_v', 'function', 'mpn', 'description_ai']) assert.ok(!passportJson(p).includes(`"${banned}"`));
});

test('HARDWARE.md and README reflect the passport', () => {
  const md = makeHardwareMd(p);
  assert.match(md, /^# Hardware passport: pico-ice/);
  assert.match(md, /\| Vias \| 189 \|/);
  assert.match(md, /\[MIT\]\(https:\/\/example\.org\/LICENSE\) \(as stated by the repository\)/);
  const readme = makeReadme(board, { passportLinks: true, sourceLine: 'Source: x.' });
  assert.match(readme, /\[hardware\.json\]\(hardware\.json\)/);
  assert.match(readme, /Source: x\./);
});

test('project cards match each platform size', () => {
  const expected = { og: [1200, 630], github: [1280, 640], x: [1200, 675], linkedin: [1200, 627], threads: [1080, 1350] };
  for (const [preset, [w, h]] of Object.entries(expected)) {
    assert.deepEqual([CARD_PRESETS[preset].w, CARD_PRESETS[preset].h], [w, h]);
    const svg = makeCard(board, { preset, sourceLine: 'tinyvision-ai-inc/pico-ice · MIT' });
    assert.ok(svg.includes(`viewBox="0 0 ${w} ${h}"`));
    assert.ok(svg.includes('tinyvision-ai-inc/pico-ice · MIT'));
    assert.ok(!svg.includes('NaN') && !svg.includes('undefined') && !svg.includes('var(--'));
  }
});

// Licence written by the designer in the board file (roadmap: read the title block licence)
const fx = (name) => loadBoard(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'), { filename: name });

test('board text variables fill the title block, and only variables the file defines', () => {
  const b = fx('licence-vars.kicad_pcb');
  assert.equal(b.title, 'Variable Board');
  assert.equal(b.rev, '7');
  assert.equal(b.company, 'Copyright 2026 Example Lab');
  assert.equal(b.date, '${DATE}', 'an undefined variable stays as written');
  assert.deepEqual(b.comments.map((c) => [c.n, c.raw, c.text]), [[1, '${LICENSE}', 'Licensed under the CERN-OHL-P v2'], [2, 'Drawn by ${AUTHOR}', 'Drawn by ${AUTHOR}']]);
});

test('a licence written in the board file is reported with where it was read', () => {
  assert.deepEqual(licenseInFile(fx('licence-vars.kicad_pcb')), { text: 'Licensed under the CERN-OHL-P v2', field: 'board text variable "LICENSE"' });
  assert.deepEqual(licenseInFile(fx('licence-comment.kicad_pcb')), { text: 'CC-BY-SA 4.0', field: 'title block comment 3' });
  assert.equal(licenseInFile(board), null, 'pico-ice writes no licence in its board file');
  assert.equal(licenseInFile(fx('named-nets.kicad_pcb')), null);
});

test('the passport uses the in-file licence only when nobody declared one, and always reports it', () => {
  const b = fx('licence-comment.kicad_pcb');
  const local = makePassport(b, { source: { kind: 'local', file: 'x.kicad_pcb' } });
  assert.deepEqual(local.source.license, { name: 'CC-BY-SA 4.0', url: null, stated_by: 'designer in the board file (title block comment 3)' });
  assert.equal(local.source.license_note, null);
  assert.deepEqual(local.source.license_in_file, { text: 'CC-BY-SA 4.0', field: 'title block comment 3' });
  const declared = makePassport(b, { source: { kind: 'local', file: 'x.kicad_pcb', license: { name: 'MIT', statedBy: 'exporter' } } });
  assert.equal(declared.source.license.name, 'MIT');
  assert.equal(declared.source.license.stated_by, 'exporter');
  assert.equal(declared.source.license_in_file.text, 'CC-BY-SA 4.0');
  assert.equal(p.source.license_in_file, null);
  assert.match(makeHardwareMd(local), /CC-BY-SA 4\.0 \(as stated by the designer in the board file \(title block comment 3\)\)/);
});
