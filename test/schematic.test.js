import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createQuery, loadBoard, makePassport, makeHardwareMd, makeAgentsMd, passportJson, loadSchematic, buildSchematic, crossCheck, NOT_IN_BOARD_FILE } from '../src/index.js';

const fx = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const files = ['sch-root.kicad_sch', 'sch-child.kicad_sch'].map((name) => ({ name, text: fx(name) }));
const sch = buildSchematic(files);
const board = loadBoard(fx('sch-board.kicad_pcb'), { filename: 'sch-board.kicad_pcb' });
const comp = (ref) => sch.components.find((c) => c.ref === ref);

test('schematic: sheets, including one file used twice and one file that was not given', () => {
  assert.equal(sch.root, 'sch-root.kicad_sch');
  assert.deepEqual(sch.sheets.map((s) => [s.name, s.file, s.found]), [['(root)', 'sch-root.kicad_sch', true], ['Channel A', 'sch-child.kicad_sch', true], ['Channel B', 'sch-child.kicad_sch', true], ['Power', 'not-given.kicad_sch', false]]);
  assert.deepEqual(sch.missing_files, ['not-given.kicad_sch']);
  assert.equal(sch.title, 'Fixture project');
  assert.equal(sch.revision, 'C');
});

test('schematic: components come from placed symbols, grouped by reference, with every instance of a reused sheet', () => {
  assert.deepEqual(sch.components.map((c) => c.ref), ['C1', 'LOGO1', 'R1', 'R10', 'R20', 'U1']);
  assert.equal(sch.placed_symbols, 7);
  assert.equal(sch.power_symbols, 1);
  assert.equal(comp('U1').units, 2, 'two units of one part are one component');
  assert.deepEqual(comp('R10').sheets, ['Channel A', 'Channel B'], 'the sheet file is used by both sheets');
  assert.equal(comp('R20').value, '1k');
  assert.equal(comp('C1').dnp, true);
  assert.equal(comp('LOGO1').on_board, false);
  assert.equal(comp('U1').datasheet, 'https://example.org/lm358.pdf');
  assert.equal(comp('R1').datasheet, null, '"~" means no datasheet');
});

test('schematic: a part number is reported only from a recognised field, with the field name, and never from a library default', () => {
  assert.deepEqual(comp('R1').mpn, { value: 'RC0402FR-0710KL', field: 'MPN' });
  assert.deepEqual(comp('R1').manufacturer, { value: 'Yageo', field: 'Manufacturer' });
  assert.deepEqual(comp('C1').mpn, { value: 'GRM155R71C104KA88D', field: 'Mfr. Part #' });
  assert.deepEqual(comp('U1').mpn, { value: 'LM358DR', field: 'Part Number' }, 'read from the second unit');
  assert.equal(comp('LOGO1').mpn, null);
  assert.equal(comp('C1').manufacturer, null);
  assert.equal(comp('R1').fields.LCSC, 'C25744', 'a distributor code stays an ordinary field');
  assert.equal(comp('C1').fields['Digi-Key Part Number'], '490-3261-1-ND');
  assert.ok(!('ki_description' in comp('R1').fields));
  assert.ok(!JSON.stringify(sch).includes('LIBRARY-DEFAULT-MUST-NOT-BE-READ'));
  assert.equal(sch.with_mpn, 5);
  assert.deepEqual(sch.fields_seen.find((f) => f.name === 'MPN'), { name: 'MPN', count: 3 });
});

test('schematic: KiCad 6 files take their references from the table in the root file', () => {
  const v6 = buildSchematic([{ name: 'sch-v6.kicad_sch', text: fx('sch-v6.kicad_sch') }]);
  assert.deepEqual(v6.components.map((c) => [c.ref, c.value, c.mpn, c.manufacturer]), [['D7', 'RED', { value: 'LTST-C191KRKT', field: 'MP' }, { value: 'Lite-On', field: 'MF' }]]);
  assert.equal(v6.power_symbols, 1);
  assert.equal(v6.files[0].format_version, '20211123');
  assert.throws(() => loadSchematic('(kicad_pcb (version 1))'), /not a KiCad schematic/);
  assert.throws(() => buildSchematic([]), /No schematic file/);
});

test('schematic: board and schematic are compared by reference, and differences are reported as written', () => {
  const x = crossCheck(board, sch);
  assert.equal(x.matched, 4);
  assert.deepEqual(x.on_board_not_in_schematic, ['J1']);
  assert.deepEqual(x.in_schematic_not_on_board, ['R20'], 'LOGO1 is marked as not on the board, so it is not expected there');
  assert.deepEqual(x.value_differs, [{ ref: 'C1', board: '0.1u', schematic: '100n' }]);
  assert.deepEqual(x.footprint_differs, [{ ref: 'U1', board: 'MyLib:SOIC-8_custom', schematic: 'Package_SO:SOIC-8' }]);
});

// A small JSON Schema checker: enough for the keywords the passport schema uses.
function validate(schema, value, path = '$', errors = []) {
  if ('const' in schema && value !== schema.const) errors.push(`${path}: expected ${schema.const}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: not in enum`);
  if (schema.type) {
    const types = [].concat(schema.type);
    const is = (t) => (t === 'null' ? value === null : t === 'array' ? Array.isArray(value) : t === 'integer' ? Number.isInteger(value) : t === 'number' ? typeof value === 'number' : t === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value) : typeof value === t);
    if (!types.some(is)) { errors.push(`${path}: expected ${types.join(' or ')}, got ${JSON.stringify(value)}`.slice(0, 160)); return errors; }
  }
  if (value === null) return errors;
  if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: pattern`);
  if (schema.required && typeof value === 'object') for (const k of schema.required) if (!(k in value)) errors.push(`${path}: missing ${k}`);
  if (schema.properties && typeof value === 'object' && !Array.isArray(value)) for (const [k, s] of Object.entries(schema.properties)) if (k in value) validate(s, value[k], `${path}.${k}`, errors);
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object' && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (!schema.properties || !(k in schema.properties)) validate(schema.additionalProperties, v, `${path}.${k}`, errors);
  if (schema.items && Array.isArray(value)) value.forEach((v, i) => validate(schema.items, v, `${path}[${i}]`, errors));
  return errors;
}
const schema = JSON.parse(readFileSync(new URL('../schema/hardware-passport-0.2.json', import.meta.url), 'utf8'));

test('passport 0.2: with and without a schematic, the output satisfies the published schema', () => {
  const plain = makePassport(board, { source: { kind: 'local', file: 'sch-board.kicad_pcb' } });
  assert.equal(plain.schematic, null);
  assert.deepEqual(plain.not_in_this_file, NOT_IN_BOARD_FILE);
  assert.ok(!('mpns' in plain.bom[0]));
  assert.deepEqual(validate(schema, JSON.parse(passportJson(plain))), []);
  const p = makePassport(board, { source: { kind: 'local', file: 'sch-board.kicad_pcb' }, schematic: sch, schematicFiles: [{ file: 'sch-root.kicad_sch', sha256: 'a'.repeat(64), bytes: 10 }] });
  assert.deepEqual(validate(schema, JSON.parse(passportJson(p))), []);
  assert.equal(p.passport_version, '0.2');
  assert.equal(p.schematic.components.count, 6);
  assert.equal(p.schematic.files.find((f) => f.file === 'sch-root.kicad_sch').sha256, 'a'.repeat(64));
  assert.equal(p.schematic.files.find((f) => f.file === 'sch-child.kicad_sch').sha256, null);
  assert.deepEqual(p.bom.find((r) => r.refs.includes('R1')).mpns, [{ value: 'RC0402FR-0710KL', field: 'MPN', refs: ['R1'] }]);
  assert.deepEqual(p.bom.find((r) => r.refs.includes('J1')).mpns, []);
  assert.match(p.not_in_this_file[0], /its wiring, pin names and nets were not read/);
  assert.match(p.not_in_this_file[3], /reported with the name of the field/);
  assert.equal(p.not_in_this_file.length, NOT_IN_BOARD_FILE.length);
  // the checker itself must be able to fail
  assert.ok(validate(schema, { ...JSON.parse(passportJson(p)), passport_version: '0.1' }).length > 0);
  assert.ok(validate(schema, { ...JSON.parse(passportJson(p)), schematic: { root: 1 } }).length > 0);
});

test('passport 0.2: the documents for people and for agents describe the schematic and its limits', () => {
  const p = makePassport(board, { source: { kind: 'local', file: 'sch-board.kicad_pcb' }, schematic: sch });
  const md = makeHardwareMd(p);
  assert.match(md, /## Schematic/);
  assert.match(md, /\| Sheets \| \(root\), Channel A, Channel B, Power \(file not given\) \|/);
  assert.match(md, /C1: "0\.1u" on the board, "100n" in the schematic/);
  assert.match(md, /\| 1 \| 10k \| R_0402 \| RC0402FR-0710KL \| R1 \|/);
  assert.match(md, /The wiring of the schematic was not/);
  assert.match(makeAgentsMd(p), /The wiring of the schematic was not read/);
  const plain = makeHardwareMd(makePassport(board, {}));
  assert.ok(!plain.includes('## Schematic') && plain.includes('| Qty | Value | Footprint | References |'));
});

test('query: a component answer includes what the schematic says about it, when a schematic was read', () => {
  const withSch = createQuery(makePassport(board, { schematic: sch })).call('get_component', { ref: 'R1' });
  assert.deepEqual(withSch.schematic.mpn, { value: 'RC0402FR-0710KL', field: 'MPN' });
  assert.match(withSch.limits[0], /only if the designer typed one/);
  assert.equal(createQuery(makePassport(board, { schematic: sch })).call('get_component', { ref: 'J1' }).schematic, null);
  assert.ok(!('schematic' in createQuery(makePassport(board, {})).call('get_component', { ref: 'R1' })));
});
