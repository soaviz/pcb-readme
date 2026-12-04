import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { loadBoard, makePassport, buildSchematic, migratePassport, makeHardwareMd, makeAgentsMd } from '../src/index.js';
import { readSchematicNets, mapSchematicToBoard, placePin } from '../src/schematic-nets.js';
import { evaluateIntent, validateIntent, compileIntent, intentTemplate, intentMarkdown, REQUIREMENT_KINDS } from '../src/intent/intent.js';
import { preflight } from '../src/review/preflight.js';
import { readKicadReport, linkReportToBoard } from '../src/review/reports.js';
import { makeReview, reviewMarkdown } from '../src/review/review.js';
import { validate } from './helpers/schema.js';

const root = new URL('../', import.meta.url);
const text = (p) => readFileSync(new URL(p, root), 'utf8');
const json = (p) => JSON.parse(text(p));
const FX = 'test/fixtures/';
const schFiles = () => ['wired-root.kicad_sch', 'wired-child.kicad_sch'].map((n) => ({ name: n, text: text(FX + n) }));
const wiredText = text(FX + 'wired-board.kicad_pcb');
const board = () => loadBoard(wiredText, { filename: 'wired-board.kicad_pcb' });
const wiring = () => readSchematicNets(schFiles(), { root: 'wired-root.kicad_sch' });
const schematic = () => buildSchematic(schFiles(), { root: 'wired-root.kicad_sch' });
const NOW = '2026-12-01T00:00:00.000Z';
const cli = (args) => spawnSync(process.execPath, [new URL('bin/pcb-readme.js', root).pathname, ...args], { encoding: 'utf8', cwd: new URL(FX, root).pathname });

test('C01 schematic wiring: eight nets with their pins and the label that names each', () => {
  const w = wiring();
  const nets = Object.fromEntries(w.nets.map((n) => [n.name ?? `(${n.pins[0]})`, [n.name_source, n.pins.join(' ')]]));
  assert.deepEqual(nets, {
    GND: ['power', 'C1.2 R3.2 R5.2 R6.2 U2.4'],
    '/MID': ['local', 'R1.2 R2.1 U2.1'],
    SDA: ['global', 'R2.2 R3.1 R4.2'],
    '/Child/IN': ['hierarchical', 'R4.1 U2.2'],
    '+3V3': ['power', 'R1.1 U2.3'],
    VDD: ['power', 'C1.1 U2.8'],
    '(R6.1)': [null, 'R6.1'],
    '/Child/MID': ['local', 'R5.1'],
  });
  assert.deepEqual(w.sheet_instances, [{ path: '/', file: 'wired-root.kicad_sch' }, { path: '/Child/', file: 'wired-child.kicad_sch' }]);
  assert.equal(w.no_connect_markers, 1);
  assert.deepEqual(w.not_read, { buses: 0, symbols_without_definition: [], symbols_without_reference: 0 });
  assert.equal(w.nets.find((n) => n.name === '/MID').pin_names['U2.1'], 'IN', 'pin names come from the symbol definition');
  assert.deepEqual(w.pins_on_more_than_one_net, []);
});

test('C02 pin placement: library Y up, rotation counter-clockwise, mirror after rotation', () => {
  const at = (a) => ['at', '10', '20', String(a)];
  assert.deepEqual(placePin(0, 3.81, at(0), null), [10, 16.19]);
  assert.deepEqual(placePin(0, 3.81, at(90), null).map((v) => +v.toFixed(3)), [6.19, 20]);
  assert.deepEqual(placePin(0, 3.81, at(180), null).map((v) => +v.toFixed(3)), [10, 23.81]);
  assert.deepEqual(placePin(0, 3.81, at(270), null).map((v) => +v.toFixed(3)), [13.81, 20]);
  assert.deepEqual(placePin(0, 3.81, at(90), 'y').map((v) => +v.toFixed(3)), [13.81, 20]);
  assert.deepEqual(placePin(2, 0, at(0), 'x').map((v) => +v.toFixed(3)), [12, 20]);
  assert.deepEqual(placePin(0, 2, at(0), 'x').map((v) => +v.toFixed(3)), [10, 22]);
});

test('C03 joining rules: PWR_FLAG joins nothing, local labels stay on their sheet, a hidden power pin is global', () => {
  const byPin = new Map(wiring().nets.flatMap((n) => n.pins.map((p) => [p, n.name])));
  assert.notEqual(byPin.get('R1.1'), byPin.get('R3.2'), 'two PWR_FLAGs on +3V3 and GND do not short them');
  assert.equal(byPin.get('R1.2'), '/MID');
  assert.equal(byPin.get('R5.1'), '/Child/MID', 'MID on the child sheet is another net');
  assert.equal(byPin.get('U2.8'), 'VDD', 'hidden power input pin joins the global label VDD');
  assert.equal(byPin.get('R3.1'), 'SDA', 'a local label and a global label of the same name on one sheet are one net');
  assert.equal(byPin.get('R4.1'), '/Child/IN', 'hierarchical label joins its sheet pin and the wire to U2 OUT');
  assert.equal(byPin.get('U2.2'), '/Child/IN');
});

test('C04 schematic against board: every net the same, then a moved pad is found as split and merged', () => {
  const m = mapSchematicToBoard(wiring(), board());
  assert.deepEqual(m.counts, { same: 8, split: 0, merged: 0, differs: 0, 'not-on-board': 0 });
  assert.deepEqual([m.names.compared, m.names.equal], [7, 7]);
  const moved = loadBoard(wiredText.replace('(pad "2" smd rect (at 0.8 0) (size 0.9 0.6) (layers "F.Cu") (net 4 "SDA")))\n  (footprint "Resistor_SMD:R_0603" (layer "F.Cu") (uuid "45000000-0000-4000-8000-000000000005")',
    '(pad "2" smd rect (at 0.8 0) (size 0.9 0.6) (layers "F.Cu") (net 2 "GND")))\n  (footprint "Resistor_SMD:R_0603" (layer "F.Cu") (uuid "45000000-0000-4000-8000-000000000005")'));
  assert.equal(moved.footprints[3].pads[1].net, 'GND', 'R4 pad 2 now on GND');
  const m2 = mapSchematicToBoard(wiring(), moved);
  assert.deepEqual(m2.counts, { same: 6, split: 1, merged: 1, differs: 0, 'not-on-board': 0 });
  assert.deepEqual(m2.nets.find((r) => r.schematic === 'SDA').board.sort(), ['GND', 'SDA']);
  assert.deepEqual(m2.nets.find((r) => r.schematic === 'GND').extra_on_board, ['R4.2']);
});

test('C05 KiCad 6 files: references from the root table, power nets named by the pin', () => {
  const sym = (ref, uuid, at, lib, value) => `(symbol (lib_id "${lib}") (at ${at}) (unit 1) (uuid "${uuid}") (property "Reference" "${ref}?" (id 0) (at 0 0 0)) (property "Value" "${value}" (id 1) (at 0 0 0)))`;
  const lib = `(lib_symbols (symbol "Device:R" (symbol "R_1_1" (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1")) (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "power:VSYS" (power) (symbol "VSYS_0_1" (pin power_in line (at 0 0 90) (length 0) hide (name "VBUS") (number "1")))))`;
  const v6 = `(kicad_sch (version 20211123) (generator eeschema) (uuid 50000000-0000-4000-8000-000000000001) ${lib}
    ${sym('R', '51000000-0000-4000-8000-000000000001', '10 10 0', 'Device:R', '1k')}
    ${sym('#PWR', '51000000-0000-4000-8000-000000000002', '10 6.19 0', 'power:VSYS', 'VSYS')}
    (symbol_instances (path "/51000000-0000-4000-8000-000000000001" (reference "R7") (unit 1)) (path "/51000000-0000-4000-8000-000000000002" (reference "#PWR07") (unit 1))))`;
  const w6 = readSchematicNets([{ name: 'v6.kicad_sch', text: v6 }]);
  const net = w6.nets.find((n) => n.pins.includes('R7.1'));
  assert.equal(net.name, 'VBUS', 'up to KiCad 7 the board takes the pin name of the power symbol');
  assert.ok(net.labels.includes('VSYS'), 'the value is kept as another label');
  const w8 = readSchematicNets([{ name: 'v8.kicad_sch', text: v6.replace('(version 20211123)', '(version 20231120)') }]);
  assert.equal(w8.nets.find((n) => n.pins.includes('R7.1')).name, 'VSYS', 'from KiCad 8 the value names the net');
});

test('C06 passport: 0.2 stays the default; 0.3 adds wiring and validates; older files migrate', () => {
  const b = board(), sch = schematic(), w = wiring();
  const p2 = makePassport(b, { schematic: sch, wiring: w, now: NOW });
  assert.equal(p2.passport_version, '0.2');
  assert.equal('wiring' in p2.schematic, false, 'nothing new appears in a 0.2 file');
  assert.deepEqual(validate(json('schema/hardware-passport-0.2.json'), p2), []);
  const p3 = makePassport(b, { schematic: sch, wiring: w, wiringMapping: mapSchematicToBoard(w, b), passportVersion: '0.3', now: NOW });
  assert.equal(p3.passport_version, '0.3');
  assert.deepEqual(validate(json('schema/hardware-passport-0.3.json'), p3), []);
  assert.equal(p3.schematic.wiring.nets.length, 8);
  assert.deepEqual(p3.schematic.wiring.board_mapping.counts, { same: 8, split: 0, merged: 0, differs: 0, 'not-on-board': 0 });
  assert.match(p3.not_in_this_file[0], /wiring was read as nets of pins/);
  assert.match(makeHardwareMd(p3), /### Schematic wiring against the board/);
  assert.match(makeAgentsMd(p3), /schematic\.wiring\.nets/);
  assert.doesNotMatch(makeAgentsMd(p2), /schematic\.wiring/);
  const m = migratePassport(p2);
  assert.deepEqual(validate(json('schema/hardware-passport-0.3.json'), m), []);
  assert.deepEqual([m.passport_version, m.migration.from, m.schematic.wiring], ['0.3', '0.2', null]);
  const old = json('docs/example/hardware.json');
  const mo = migratePassport(old);
  assert.equal(mo.migration.from, old.passport_version);
  assert.deepEqual(validate(json('schema/hardware-passport-0.3.json'), mo), []);
  assert.equal(migratePassport(p3), p3, 'a 0.3 file is returned as it is');
  assert.throws(() => makePassport(b, { passportVersion: '0.9' }), /0\.2 or 0\.3/);
  assert.throws(() => migratePassport({ passport_version: '7' }), /Unknown passport version/);
});

test('C07 design intent: pass, fail and unknown each for a stated reason', () => {
  const rep = evaluateIntent(json(FX + 'wired-intent.json'), board(), { schematic: schematic(), source: { file: 'wired-board.kicad_pcb', sha256: 'x'.repeat(64) }, now: NOW });
  const s = Object.fromEntries(rep.results.map((r) => [r.id, r.status]));
  assert.deepEqual(rep.counts, { pass: 17, fail: 4, unknown: 2, not_applicable: 0 });
  assert.equal(s.fits, 'fail', '50 × 30 board, 50 × 25 limit');
  assert.equal(s.decoupling, 'fail');
  assert.equal(rep.results.find((r) => r.id === 'decoupling').evidence[0].value, 10);
  assert.equal(s['mid-routed'], 'fail');
  assert.equal(s['sda-short'], 'unknown', 'a partly routed net cannot pass a length limit');
  assert.match(rep.results.find((r) => r.id === 'sda-short').reason, /not fully routed/);
  assert.equal(s['missing-part'], 'unknown');
  assert.equal(s.pn, 'fail', 'no part number typed in the schematic');
  assert.equal(s['u2-edge:U2:min_edge_clearance_mm'], 'pass');
  assert.equal(rep.results.find((r) => r.id === 'u2-edge:U2:min_edge_clearance_mm').evidence[0].value, 6.85);
  assert.deepEqual(rep.unmatched_constraints, ['test-points']);
  assert.ok(rep.results.every((r) => r.class === 'requirement' && r.evidence.every((e) => ['extracted', 'measured'].includes(e.class))));
  assert.deepEqual(validate(json('schema/intent-report-0.1.json'), rep), []);
  const noSch = evaluateIntent(json(FX + 'wired-intent.json'), board(), { now: NOW });
  assert.equal(noSch.results.find((r) => r.id === 'pn').status, 'unknown', 'part numbers need the schematic');
  assert.match(intentMarkdown(rep), /\| decoupling \| fail \| origin_distance_mm: 10 \(measured\)/);
});

test('C08 design intent file: structure and version are checked before anything is evaluated', () => {
  assert.deepEqual(validateIntent(json(FX + 'wired-intent.json')), []);
  const bad = { intent_version: '0.9', requirements: [{ id: 'a', kind: 'net_length_max', net: 'X' }, { id: 'a', kind: 'teleport' }], component_constraints: [{ id: 'c', match: {} }] };
  const errs = validateIntent(bad);
  assert.ok(errs.some((e) => /intent_version must be "0\.1"/.test(e)));
  assert.ok(errs.some((e) => /"max_mm" must be number/.test(e)));
  assert.ok(errs.some((e) => /id "a" is used twice/.test(e)));
  assert.ok(errs.some((e) => /unknown kind "teleport"/.test(e)));
  assert.ok(errs.some((e) => /"match" needs refs/.test(e)));
  assert.throws(() => evaluateIntent(bad, board()), /not valid/);
  const t = intentTemplate(board(), { file: 'wired-board.kicad_pcb', sha256: 'a'.repeat(64) });
  assert.deepEqual(validateIntent(t), []);
  assert.deepEqual(validate(json('schema/design-intent-0.1.json'), t), []);
  assert.deepEqual(validate(json('schema/design-intent-0.1.json'), json(FX + 'wired-intent.json')), []);
  const c = compileIntent(json(FX + 'wired-intent.json'), board());
  assert.equal(c.checks.filter((x) => x.from.constraint === 'resistors-front').length, 12, 'six resistors, two fields each');
  assert.equal(Object.keys(REQUIREMENT_KINDS).length, json('schema/design-intent-0.1.json').properties.requirements.items.properties.kind.enum.length);
  const other = evaluateIntent({ ...t, board: { file: 'x', sha256: 'a'.repeat(64) } }, board(), { source: { sha256: 'b'.repeat(64) } });
  assert.equal(other.board_matches_intent, false);
});

test('C09 preflight: file hygiene on the fixture and on a real board, never called a DRC', () => {
  const pf = preflight(board(), { schematic: schematic(), wiring: wiring() });
  const st = Object.fromEntries(pf.checks.map((c) => [c.id, c.status]));
  assert.deepEqual(st, { P01: 'pass', P02: 'pass', P03: 'pass', P04: 'pass', P05: 'pass', P06: 'finding', P07: 'finding', P08: 'not_applicable', P09: 'pass', P10: 'pass', P11: 'pass', P12: 'pass' });
  assert.deepEqual(pf.checks.find((c) => c.id === 'P06').items, ['GND (5 pads)', '/Child/IN (2 pads)', 'VDD (2 pads)']);
  assert.match(pf.scope, /Not a design rule check/);
  const named = loadBoard(text(FX + 'named-nets.kicad_pcb'));
  const pn = Object.fromEntries(preflight(named).checks.map((c) => [c.id, c]));
  assert.equal(pn.P03.status, 'finding', 'the fixture has a duplicate reference');
  assert.equal(pn.P02.status, 'finding', 'and a footprint without one');
  assert.equal(pn.P09.status, 'finding', 'and a track without a width');
  const pico = loadBoard(text('examples/pico-ice/pico-ice.kicad_pcb'));
  const pp = Object.fromEntries(preflight(pico).checks.map((c) => [c.id, c.status]));
  assert.deepEqual([pp.P01, pp.P06, pp.P07, pp.P08], ['pass', 'pass', 'pass', 'pass'], 'a finished real board: closed outline, every net joined, zones filled');
  const unfilled = loadBoard(text(FX + 'net-trace.kicad_pcb').replace(/\(filled_polygon[\s\S]*?\)\)\)\)?/, ''));
  assert.ok(unfilled.zoneDefs.length >= 1);
});

test('C10 imported reports: KiCad DRC and ERC JSON as written, linked to the board by uuid', () => {
  const drc = readKicadReport(text(FX + 'wired-drc.json'), { file: 'wired-drc.json' });
  assert.equal(drc.kind, 'drc');
  assert.equal(drc.class, 'imported');
  assert.deepEqual(drc.counts, { errors: 2, warnings: 0, excluded: 1, violations: 2, unconnected_items: 1, schematic_parity: 0 });
  assert.deepEqual(drc.ignored_checks, [{ key: 'silk_overlap', description: 'Silkscreen overlap' }]);
  const link = linkReportToBoard(drc, board());
  assert.deepEqual([link.items_with_uuid, link.items_found_in_board], [5, 4], 'one item names a uuid that is not in this board');
  assert.deepEqual(link.found.map((f) => f.ref), ['R1', 'R2', 'U2', 'R3']);
  const erc = readKicadReport(text(FX + 'wired-erc.json'));
  assert.deepEqual([erc.kind, erc.counts.errors, erc.sheets.length], ['erc', 1, 2]);
  assert.equal(linkReportToBoard(erc, board()), null);
  assert.throws(() => readKicadReport('** Drc report for board.kicad_pcb **\n'), /text report/);
  assert.throws(() => readKicadReport('{"violations": [], "unconnected_items": [], "schematic_parity": [], "source": "x", "date": "d", "kicad_version": "9.0", "coordinate_units": "furlong"}'), /coordinate_units "furlong"/);
  const bad = json(FX + 'wired-drc.json'); bad.violations[0].severity = 'catastrophic';
  assert.throws(() => readKicadReport(JSON.stringify(bad)), /severity "catastrophic"/);
  assert.throws(() => readKicadReport('{"hello": 1}'), /not a KiCad DRC or ERC report/);
});

test('C11 review document: computed and imported kept apart, schema valid', () => {
  const r = makeReview(board(), { source: { file: 'wired-board.kicad_pcb' }, schematic: schematic(), wiring: wiring(), reports: [readKicadReport(text(FX + 'wired-drc.json'))], now: NOW });
  assert.deepEqual(validate(json('schema/review-0.1.json'), r), []);
  assert.equal(r.preflight.class, 'computed');
  assert.equal(r.imported_reports[0].class, 'imported');
  assert.equal(r.imported_reports[0].link_to_board.items_found_in_board, 4);
  const md = reviewMarkdown(r);
  assert.match(md, /## Preflight \(computed by pcb-readme\)/);
  assert.match(md, /## Imported reports \(written by other tools\)/);
  assert.match(md, /runs no design rule check/);
});

test('C12 CLI: intent, preflight and passport 0.3', () => {
  const i = cli(['intent', 'wired-board.kicad_pcb', 'wired-intent.json', '--sch', 'wired-root.kicad_sch', '--json', '--generated-at', NOW]);
  assert.equal(i.status, 2, 'a failed requirement gives exit code 2');
  assert.equal(JSON.parse(i.stdout).counts.fail, 4);
  const tpl = cli(['intent', 'wired-board.kicad_pcb', '--template']);
  assert.deepEqual(validateIntent(JSON.parse(tpl.stdout)), []);
  const dir = mkdtempSync(join(tmpdir(), 'pcb-ctx-'));
  try {
    const p = cli(['preflight', 'wired-board.kicad_pcb', '--sch', 'wired-root.kicad_sch', '--drc', 'wired-drc.json', '--erc', 'wired-erc.json', '-o', dir, '--generated-at', NOW]);
    assert.equal(p.status, 0, p.stderr);
    assert.match(p.stdout, /2 report\(s\) imported/);
    assert.deepEqual(validate(json('schema/review-0.1.json'), JSON.parse(readFileSync(join(dir, 'review.json'), 'utf8'))), []);
    assert.ok(existsSync(join(dir, 'REVIEW.md')));
    const g = cli(['wired-board.kicad_pcb', '--sch', 'wired-root.kicad_sch', '--passport-version', '0.3', '-o', dir, '--generated-at', NOW]);
    assert.match(g.stdout, /Schematic wiring: 8 nets, 8 the same on the board, 0 different/);
    const hw = JSON.parse(readFileSync(join(dir, 'hardware.json'), 'utf8'));
    assert.equal(hw.passport_version, '0.3');
    assert.deepEqual(validate(json('schema/hardware-passport-0.3.json'), hw), []);
    const d = cli(['wired-board.kicad_pcb', '--sch', 'wired-root.kicad_sch', '-o', dir, '--generated-at', NOW]);
    assert.equal(JSON.parse(readFileSync(join(dir, 'hardware.json'), 'utf8')).passport_version, '0.2', 'the default output is unchanged');
    assert.equal(d.status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.match(cli(['wired-board.kicad_pcb', '--passport-version', '1.0']).stderr, /--passport-version is 0\.2 or 0\.3/);
  assert.match(cli(['preflight', 'wired-board.kicad_pcb', '--drc', 'wired-intent.json']).stderr, /not a KiCad DRC or ERC report/);
});
