import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBoard, makePassport } from '../src/index.js';
import { buildModel } from '../src/intelligence/board-adapter.js';
import { createEvidenceRegistry, resolvePointer, EvidenceClass, SHA_NOTE } from '../src/intelligence/evidence-registry.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const pico = () => { const text = read('../examples/pico-ice/pico-ice.kicad_pcb'); return { text, board: loadBoard(text, { filename: 'pico-ice.kicad_pcb' }) }; };
const setup = (board, source = { file: 'b.kicad_pcb', sha256: 'a'.repeat(64) }) => {
  const passport = makePassport(board, { source });
  const model = buildModel(board, { source });
  return { passport, model, ev: createEvidenceRegistry({ passport, model, source }) };
};

test('E01 JSON Pointer resolution follows RFC 6901 and never throws', () => {
  const doc = { a: { 'b/c': [1, { '~x': 2 }] } };
  assert.deepEqual(resolvePointer(doc, '/a/b~1c/1/~0x'), { ok: true, value: 2 });
  assert.equal(resolvePointer(doc, '/a/missing').ok, false);
  assert.equal(resolvePointer(doc, 'a').ok, false, 'a pointer starts with a slash');
  assert.equal(resolvePointer(doc, '').value, doc);
  assert.equal(resolvePointer(null, '/x').ok, false);
});

test('E02 every component field points into hardware.json and matches the value there', () => {
  const { board } = pico();
  const { passport, model, ev } = setup(board);
  for (const c of model.components) {
    const recs = ev.forEntity(c.id);
    for (const r of recs.filter((x) => x.classification === 'extracted' && x.source.jsonPointer && x.source.jsonPointer.startsWith('/components/items/'))) {
      assert.equal(r.pointerCheck, 'matches', `${c.ref} ${r.field}`);
      assert.deepEqual(resolvePointer(passport, r.source.jsonPointer).value, r.value);
    }
  }
  const u1 = model.components.find((c) => c.ref === 'U1');
  const fields = ev.forEntity(u1.id).map((r) => `${r.field}:${r.classification}`);
  assert.ok(fields.includes('reference:extracted') && fields.includes('extent:measured') && fields.includes('function:unknown'), fields.join(' '));
  assert.equal(ev.forEntity(u1.id).length, new Set(ev.forEntity(u1.id).map((r) => r.id)).size, 'no record listed twice');
});

test('E03 a pointer that does not resolve is removed, and a differing value is marked, never "matches"', () => {
  const { board } = pico();
  const { ev } = setup(board);
  const bad = ev.add({ id: 'evidence:test:bad', entityId: 'component:0', classification: 'extracted', field: 'x', value: 1, source: { jsonPointer: '/components/items/99999/ref' } });
  assert.equal(bad.source.jsonPointer, null);
  assert.equal(bad.pointerCheck, 'unresolved');
  assert.match(bad.limitations.join(' '), /does not resolve/);
  const differs = ev.add({ id: 'evidence:test:differs', classification: 'extracted', field: 'count', value: 1, expect: 1, source: { jsonPointer: '/components/count' } });
  assert.equal(differs.pointerCheck, 'differs');
  assert.throws(() => ev.add({ id: 'x', classification: 'verified', source: {} }), /Unknown evidence class/);
  assert.throws(() => ev.add({ classification: 'extracted' }), /needs an id/);
});

test('E04 identical footprints are paired in file order and marked ambiguous', () => {
  const board = loadBoard(read('fixtures/rev-a.kicad_pcb'), { filename: 'rev-a.kicad_pcb' });
  const fp = board.footprints.find((f) => f.pads.length);
  board.footprints.push({ ...fp });
  const { model, ev } = setup(board);
  const twins = model.components.filter((c) => c.ref === fp.ref && c.x === fp.x && c.y === fp.y);
  assert.equal(twins.length, 2);
  for (const c of twins) {
    assert.equal(ev.statusOf(c.id), 'ambiguous');
    assert.ok(ev.forEntity(c.id).filter((r) => r.source.jsonPointer && r.source.jsonPointer.startsWith('/components/items/')).every((r) => r.ambiguity === 'ambiguous'));
  }
});

test('E05 records keep the file hash, and the hash is described as identification only', () => {
  const { board } = pico();
  const { model, ev } = setup(board);
  const r = ev.forEntity(model.nets[0].id)[0];
  assert.equal(r.source.sha256, 'a'.repeat(64));
  assert.match(SHA_NOTE, /does not certify/);
  assert.deepEqual(Object.values(EvidenceClass).sort(), ['estimate', 'extracted', 'imported', 'interpretation', 'measured', 'requirement', 'unknown']);
  const via = ev.forEntity(model.vias[0].id);
  assert.ok(via.every((x) => x.ambiguity === 'aggregate' || x.classification !== 'extracted' || x.source.jsonPointer === null || x.source.jsonPointer.startsWith('/vias')), 'vias are recorded as groups in the passport');
  assert.equal(ev.entityAt(ev.pointerOf(model.components[3].id) + '/ref'), model.components[3].id, 'a pointer inside a record finds its entity');
});
