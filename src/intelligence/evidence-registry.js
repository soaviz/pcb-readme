// Evidence registry. One record per statement the workspace shows: which entity, which field, the value, its
// class, the file it came from (by SHA-256) and the JSON Pointer of the record in hardware.json.
//
// Every pointer is resolved against the passport it names before it is stored. A pointer that does not resolve
// is dropped (pointer: null) and the record says so; a record whose shown value differs from the value at the
// pointer is marked "differs". Nothing is marked as checked unless the value at the pointer was compared.
// SHA-256 identifies a file. It does not certify that the design in the file is correct.
// Pure JavaScript, no DOM: the browser workspace, the CLI and the tests use the same code.
import { mapEvidence, provenance } from './board-adapter.js';

export const EvidenceClass = Object.freeze({
  EXTRACTED: 'extracted',
  MEASURED: 'measured',
  ESTIMATE: 'estimate',
  REQUIREMENT: 'requirement',
  IMPORTED: 'imported',
  INTERPRETATION: 'interpretation',
  UNKNOWN: 'unknown',
});
const CLASSES = new Set(Object.values(EvidenceClass));

// board-adapter provenance() uses observed / computed / unknown. The data contract uses the classes above.
export const PROVENANCE_TO_CLASS = Object.freeze({ observed: 'extracted', computed: 'measured', unknown: 'unknown' });

const FIELD_ORDER = ['reference', 'name', 'value', 'footprint', 'side', 'position.x', 'position.y', 'position_mm', 'rotation', 'pads', 'nets', 'components', 'diameter_mm', 'drill_mm', 'net', 'layer_span', 'type', 'type_token', 'track_pieces', 'track_segments', 'track_length_mm', 'vias', 'zone_fills', 'extent', 'source_id'];

export const SHA_NOTE = 'SHA-256 identifies the exact bytes of the file. It does not certify that the design is correct.';

// RFC 6901. Returns { ok, value } and never throws.
export function resolvePointer(doc, pointer) {
  if (typeof pointer !== 'string') return { ok: false, value: undefined };
  if (pointer === '') return { ok: true, value: doc };
  if (!pointer.startsWith('/')) return { ok: false, value: undefined };
  let cur = doc;
  for (const raw of pointer.slice(1).split('/')) {
    const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, k)) return { ok: false, value: undefined };
    cur = cur[k];
  }
  return { ok: true, value: cur };
}
export const escapePointer = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');

const same = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 0.0005;
  return JSON.stringify(a) === JSON.stringify(b);
};

/**
 * @param passport  the object makePassport() returned (the exported hardware.json)
 * @param model     buildModel(board) from board-adapter.js
 * @param source    { file, sha256 } of the board file
 */
export function createEvidenceRegistry({ passport, model, source = {} } = {}) {
  if (!passport || !model) throw new Error('The evidence registry needs the passport and the board model.');
  const records = new Map();
  const byEntity = new Map();
  const map = mapEvidence(model, passport);
  const file = source.file || passport.source?.file || null;
  const sha256 = source.sha256 || passport.source?.sha256 || null;

  function add(r) {
    if (!r || typeof r.id !== 'string' || !r.id) throw new Error('An evidence record needs an id.');
    if (!CLASSES.has(r.classification)) throw new Error(`Unknown evidence class "${r.classification}".`);
    const limitations = [...(r.limitations || [])];
    let pointer = r.source?.jsonPointer ?? null, check = 'none';
    const doc = r.source?.document || 'hardware.json';
    if (pointer !== null && doc === 'hardware.json') {
      const at = resolvePointer(passport, pointer);
      if (!at.ok) { limitations.push(`The pointer ${pointer} does not resolve in hardware.json; it was removed.`); pointer = null; check = 'unresolved'; }
      else if (Object.hasOwn(r, 'expect')) check = same(at.value, r.expect) ? 'matches' : 'differs';
      else check = 'resolves';
    }
    const rec = Object.freeze({
      id: r.id, entityId: r.entityId ?? null, classification: r.classification, field: r.field ?? null,
      value: r.value === undefined ? null : r.value, unit: r.unit ?? null,
      source: Object.freeze({ document: doc, file: r.source?.file ?? file, sha256: r.source?.sha256 ?? sha256, jsonPointer: pointer }),
      pointerCheck: check, ambiguity: r.ambiguity || 'none', method: r.method ?? null,
      limitations: Object.freeze(limitations),
    });
    const seen = records.has(rec.id);
    records.set(rec.id, rec);
    if (rec.entityId && !seen) { if (!byEntity.has(rec.entityId)) byEntity.set(rec.entityId, []); byEntity.get(rec.entityId).push(rec.id); }
    return rec;
  }

  // Field pointers inside a passport component record. Values are compared with what the model shows.
  const COMPONENT_FIELDS = [
    ['reference', 'ref', (c) => c.ref], ['value', 'value', (c) => c.value], ['footprint', 'footprint', (c) => c.footprint],
    ['side', 'side', (c) => (c.side === 'B' ? 'back' : 'front')], ['position.x', 'x_mm', (c) => Math.round(c.x * 1000) / 1000, 'mm'],
    ['position.y', 'y_mm', (c) => Math.round(c.y * 1000) / 1000, 'mm'], ['rotation', 'rotation_deg', (c) => c.rot || 0, 'deg'], ['pads', 'pads', (c) => c.pads],
  ];
  const built = new Set();
  function buildFor(entityId) {
    if (built.has(entityId)) return;
    built.add(entityId);
    const e = model.get(entityId);
    if (!e) return;
    const ev = map.byEntity.get(entityId) || { pointer: null, status: 'none', note: null };
    const ambiguity = ev.status === 'ambiguous' ? 'ambiguous' : 'none';
    const recLim = ev.status === 'none' ? ['No matching record in hardware.json.'] : ev.note ? [ev.note] : [];
    if (e.kind === 'component') {
      for (const [field, key, get, unit] of COMPONENT_FIELDS) {
        const v = get(e);
        if (v === null || v === undefined || v === '') {
          add({ id: `evidence:${entityId}:${field}`, entityId, classification: 'unknown', field, value: null, source: { jsonPointer: ev.pointer ? `${ev.pointer}/${key}` : null }, method: null, ambiguity, limitations: [`The board file gives this footprint no ${field}.`, ...recLim] });
          continue;
        }
        add({ id: `evidence:${entityId}:${field}`, entityId, classification: 'extracted', field, value: v, unit: unit || null, expect: v, source: { jsonPointer: ev.pointer ? `${ev.pointer}/${key}` : null }, method: 'Read from the footprint in the board file.', ambiguity, limitations: recLim });
      }
      add({ id: `evidence:${entityId}:nets`, entityId, classification: 'extracted', field: 'nets', value: e.nets, source: { jsonPointer: '/nets/items' }, method: 'Net names on the pads of this footprint. Each net record lists its pads as REF.pad.', ambiguity: e.refStatus === 'duplicate' ? 'ambiguous' : 'none', limitations: e.refStatus === 'duplicate' ? ['Another footprint has the same reference; REF.pad entries cannot tell them apart.'] : [] });
      add({ id: `evidence:${entityId}:extent`, entityId, classification: 'measured', field: 'extent', value: [Math.round(e.box.w * 100) / 100, Math.round(e.box.h * 100) / 100], unit: 'mm', source: { document: 'board file', jsonPointer: null }, method: 'Bounding box of the pads after footprint rotation.' });
      add({ id: `evidence:${entityId}:function`, entityId, classification: 'unknown', field: 'function', value: null, source: { jsonPointer: '/not_in_this_file' }, method: null, limitations: ['What a part does is not written in a board file.'] });
      return;
    }
    // Nets, vias and layers: one record per provenance fact, pointing at the entity's record.
    for (const f of provenance(e)) {
      const cls = PROVENANCE_TO_CLASS[f.cls];
      add({ id: `evidence:${entityId}:${f.field}`, entityId, classification: cls, field: f.field, value: f.value,
        source: cls === 'extracted' ? { jsonPointer: ev.pointer } : { document: 'board file', jsonPointer: null },
        method: cls === 'measured' ? f.note : cls === 'extracted' ? 'Read from the board file.' : null,
        ambiguity: ev.status === 'aggregate' ? 'aggregate' : ambiguity,
        limitations: [...(cls === 'unknown' && f.note ? [f.note] : []), ...(ev.status === 'aggregate' && ev.note ? [ev.note] : []), ...(cls === 'extracted' ? recLim : [])] });
    }
  }

  return {
    EvidenceClass, add, map, sha256, file,
    get: (id) => records.get(id) || null,
    has: (id) => records.has(id),
    // Fields in reading order: what the file states first, then measurements, then relations and unknowns.
    forEntity(entityId) {
      buildFor(entityId);
      const rank = (r) => { const i = FIELD_ORDER.indexOf(r.field); return i < 0 ? FIELD_ORDER.length + (r.classification === 'unknown' ? 2 : 1) : i; };
      return (byEntity.get(entityId) || []).map((id) => records.get(id)).sort((a, b) => rank(a) - rank(b));
    },
    // The entity whose passport record sits at this pointer (or the nearest enclosing record).
    entityAt(pointer) {
      for (let p = pointer; p; p = p.slice(0, p.lastIndexOf('/'))) { const id = map.byPointer.get(p); if (id) return id; }
      return null;
    },
    pointerOf: (entityId) => (map.byEntity.get(entityId) || {}).pointer || null,
    statusOf: (entityId) => (map.byEntity.get(entityId) || {}).status || 'none',
    all: () => [...records.values()],
    get size() { return records.size; },
  };
}
