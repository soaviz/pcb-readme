// Hardware intelligence adapter. Turns the parsed board (src/core.js) into the runtime model the studio scenes
// share: board-scoped entity ids, capabilities, limitations and provenance. Pure JavaScript, no DOM.
//
// Ids are scoped to one loaded board: `component:<index in board.footprints>`, `net:<name>`, `via:<index>`,
// `layer:<name>`. They are not stable across files. Matching two revisions is a separate step (revision-diff.js).
// Every value is either read from the file ("observed") or calculated from such values ("computed", with the
// method stated). Nothing here guesses a missing value.
import { componentBox, padPosition, layerPlanes } from '../../viz/GeometryAdapter.js';

const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
export const entityId = (kind, key) => `${kind}:${key}`;
export const parseId = (id) => { const i = String(id).indexOf(':'); return i < 0 ? { kind: null, key: id } : { kind: id.slice(0, i), key: id.slice(i + 1) }; };

// Which copper layers a via joins, only when the file names both ends and both are copper layers of this board.
export function viaSpan(via, copper) {
  if (!via.layers || via.layers.length < 2) return { known: false, reason: 'no-layers-token' };
  const a = copper.indexOf(via.layers[0]), b = copper.indexOf(via.layers[via.layers.length - 1]);
  if (a < 0 || b < 0) return { known: false, reason: 'layer-not-in-stack', tokens: via.layers };
  const lo = Math.min(a, b), hi = Math.max(a, b);
  return { known: true, from: copper[lo], to: copper[hi], layers: copper.slice(lo, hi + 1) };
}

export function buildModel(board, meta = {}) {
  const src = meta.source || {};
  const refCount = new Map();
  for (const fp of board.footprints) if (fp.pads.length && fp.ref) refCount.set(fp.ref, (refCount.get(fp.ref) || 0) + 1);

  const components = [];
  const nets = new Map();
  let unresolvedPads = 0;
  board.footprints.forEach((fp, index) => {
    if (!fp.pads.length) return;
    const id = entityId('component', index);
    const padNets = new Set();
    fp.pads.forEach((p, padIndex) => {
      if (p.netUnresolved) unresolvedPads++;
      if (!p.net || p.net === '0') return;
      padNets.add(p.net);
      let n = nets.get(p.net);
      if (!n) nets.set(p.net, n = { id: entityId('net', p.net), kind: 'net', name: p.net, pads: [], components: new Set(), tracks: 0, vias: 0 });
      const [x, y] = padPosition(fp, p);
      n.pads.push({ component: id, padIndex, number: p.num ?? null, x, y });
      n.components.add(id);
    });
    components.push({
      id, kind: 'component', index, ref: fp.ref || null, value: fp.val || null, footprint: fp.name || null,
      refStatus: !fp.ref ? 'missing' : refCount.get(fp.ref) > 1 ? 'duplicate' : 'unique',
      side: fp.side === 'B' ? 'B' : 'F', x: fp.x, y: fp.y, rot: fp.rot || 0, pads: fp.pads.length,
      unconnectedPads: fp.pads.filter((p) => !p.net || p.net === '0').length,
      nets: [...padNets].sort(natural), box: componentBox(fp), uuid: fp.uuid || null, boardOnly: fp.attr.includes('board_only'),
    });
  });

  const tracks = [...board.segs, ...board.arcs];
  let trackNets = 0, unresolvedTracks = 0, defaultWidths = 0;
  for (const s of tracks) {
    if (s.netUnresolved) unresolvedTracks++;
    if (s.widthDefault) defaultWidths++;
    if (!s.net) continue;
    trackNets++;
    const n = nets.get(s.net);
    if (n) n.tracks++;
  }
  const vias = board.vias.map((v, index) => {
    const n = v.net ? nets.get(v.net) : null;
    if (n) n.vias++;
    return {
      id: entityId('via', index), kind: 'via', index, x: v.x, y: v.y,
      diameter: v.sizeDefault ? null : v.size, drill: v.drillDefault ? null : v.drill, // a display default is not a measurement
      drawDiameter: v.size, drawDrill: v.drill, net: v.net || null, netUnresolved: !!v.netUnresolved,
      typeRaw: v.typeRaw || null, span: viaSpan(v, board.copper), uuid: v.uuid || null,
    };
  });
  const layers = layerPlanes(board).map((l) => ({ ...l, id: entityId('layer', l.name), kind: 'layer' }));
  const netList = [...nets.values()].sort((a, b) => b.pads.length - a.pads.length || natural(a.name, b.name));

  const knownSpans = vias.filter((v) => v.span.known).length;
  const capabilities = {
    netMembership: netList.length > 0,                         // pads name their nets
    trackNets: tracks.length > 0 && trackNets > 0,             // tracks name their nets
    viaSpans: vias.length > 0 && knownSpans === vias.length,   // every via states both end layers
    someViaSpans: knownSpans > 0,
    sourceIds: components.some((c) => c.uuid),
    outline: !!board.hasOutline,
    revision: false,                                           // set by the studio when a second board is loaded
  };
  const limitations = [];
  const lim = (code, count) => { if (count) limitations.push({ code, count }); };
  if (!capabilities.netMembership) limitations.push({ code: 'no-pad-nets', count: 0 });
  if (tracks.length && !capabilities.trackNets) limitations.push({ code: 'no-track-nets', count: tracks.length });
  lim('via-span-unknown', vias.length - knownSpans);
  lim('unresolved-net-tokens', unresolvedPads + unresolvedTracks + vias.filter((v) => v.netUnresolved).length);
  lim('duplicate-references', components.filter((c) => c.refStatus === 'duplicate').length);
  lim('missing-references', components.filter((c) => c.refStatus === 'missing').length);
  lim('default-track-widths', defaultWidths);
  if (!capabilities.outline) limitations.push({ code: 'outline-approximated', count: 0 });
  // readers for other formats say what they could not take from the file
  if (board.eagle) { lim('eagle-auto-via-size', board.eagle.autoViaDiameters); lim('eagle-auto-pad-size', board.eagle.autoPadDiameters); lim('eagle-pours-not-read', board.eagle.pours); }

  const byId = new Map();
  for (const list of [components, netList, vias, layers]) for (const e of list) byId.set(e.id, e);

  return {
    board, boardId: meta.boardId || `board-${src.sha256 ? src.sha256.slice(0, 12) : 'local'}-${board.footprints.length}-${tracks.length}`,
    source: { sha256: src.sha256 || null, filename: src.file || null, repository: src.repository || null, license: src.license || null, kind: src.kind || 'local' },
    components, nets: netList, vias, layers, capabilities, limitations,
    get: (id) => byId.get(id) || null,
    has: (id) => byId.has(id),
    label(id) {
      const e = byId.get(id);
      if (!e) return '';
      return e.kind === 'component' ? (e.ref || `#${e.index}`) : e.kind === 'net' ? e.name : e.kind === 'via' ? `via ${e.index + 1}` : e.name;
    },
  };
}

// How each fact about an entity was obtained. Used by the inspector and the Intelligence scene.
export function provenance(entity) {
  if (!entity) return [];
  const o = (field, value, note) => ({ field, value, cls: 'observed', note: note || null });
  const c = (field, value, method) => ({ field, value, cls: 'computed', note: method });
  const u = (field, why) => ({ field, value: null, cls: 'unknown', note: why });
  if (entity.kind === 'component') {
    return [
      entity.ref ? o('reference', entity.ref, entity.refStatus === 'duplicate' ? 'This reference appears on more than one footprint in the file.' : null) : u('reference', 'The footprint has no reference text.'),
      entity.value ? o('value', entity.value) : u('value', 'No value text on the footprint.'),
      o('footprint', entity.footprint), o('side', entity.side === 'B' ? 'back' : 'front'),
      o('position_mm', `${entity.x}, ${entity.y}`), o('rotation_deg', entity.rot), o('pads', entity.pads),
      c('nets', entity.nets.length, 'Count of distinct net names on the pads.'),
      c('extent_mm', `${entity.box.w.toFixed(2)} × ${entity.box.h.toFixed(2)}`, 'Bounding box of the pads after footprint rotation.'),
      entity.uuid ? o('source_id', entity.uuid) : u('source_id', 'The file gives this footprint no uuid or tstamp.'),
      u('function', 'What a part does is not written in a board file.'),
    ];
  }
  if (entity.kind === 'net') {
    return [o('name', entity.name), c('pads', entity.pads.length, 'Pads whose net token names this net.'), c('components', entity.components.size, 'Distinct footprints owning those pads.'),
      c('track_pieces', entity.tracks, 'Segments and arcs whose net token names this net.'), c('vias', entity.vias, 'Vias whose net token names this net.'),
      u('voltage_or_signal', 'A board file states no voltage, current or signal behaviour.')];
  }
  if (entity.kind === 'via') {
    return [o('position_mm', `${entity.x}, ${entity.y}`),
      entity.diameter === null ? u('diameter_mm', 'No size token; drawn with a display default.') : o('diameter_mm', entity.diameter),
      entity.drill === null ? u('drill_mm', 'No drill token; drawn with a display default.') : o('drill_mm', entity.drill),
      entity.net ? o('net', entity.net) : u('net', entity.netUnresolved ? 'The net number is not declared in the file.' : 'No net token.'),
      entity.typeRaw ? o('type_token', entity.typeRaw) : u('type_token', 'The file writes no type token for this via.'),
      entity.span.known ? o('layer_span', `${entity.span.from} to ${entity.span.to}`) : u('layer_span', 'The file does not name both end layers.'),
      entity.uuid ? o('source_id', entity.uuid) : u('source_id', 'No uuid or tstamp.')];
  }
  if (entity.kind === 'layer') {
    return [o('name', entity.name), entity.type ? o('type', entity.type) : u('type', 'No type in the layers table.'),
      c('track_segments', entity.segments, 'Count of segments and arcs on this layer.'), c('track_length_mm', entity.length, 'Sum of centre-line lengths.'),
      c('zone_fills', entity.zones, 'Count of filled polygons on this layer.'), u('material_and_thickness', 'Stack-up materials are not read.')];
  }
  return [];
}

/* ---------- evidence: entity <-> JSON Pointer in the exported passport ---------- */
const round3 = (v) => Math.round(v * 1000) / 1000;

// Maps entities to the JSON Pointer of their record in `passport` (the object makePassport returns).
// status: exact | ambiguous (identical records, order assumed) | aggregate (recorded as a group) | none
export function mapEvidence(model, passport) {
  const out = new Map(), back = new Map();
  const set = (id, pointer, status, note) => { out.set(id, { pointer, status, note: note || null }); if (status !== 'aggregate' && !back.has(pointer)) back.set(pointer, id); };
  const sig = (ref, footprint, side, x, y, rot, pads) => JSON.stringify([ref || null, footprint || null, side, round3(x), round3(y), rot || 0, pads]);
  const queues = new Map();
  for (const c of model.components) {
    const k = sig(c.ref, c.footprint, c.side === 'B' ? 'back' : 'front', c.x, c.y, c.rot, c.pads);
    (queues.get(k) || queues.set(k, []).get(k)).push(c);
  }
  (passport.components?.items || []).forEach((it, k) => {
    const q = queues.get(sig(it.ref, it.footprint, it.side, it.x_mm, it.y_mm, it.rotation_deg, it.pads));
    if (!q || !q.length) return;
    const twins = q.length > 1 || q.twins;
    q.twins = twins;
    const c = q.shift();
    set(c.id, `/components/items/${k}`, twins ? 'ambiguous' : 'exact', twins ? 'Several footprints have identical records; they are paired in file order.' : null);
  });
  for (const c of model.components) if (!out.has(c.id)) out.set(c.id, { pointer: null, status: 'none', note: 'No matching record in the passport.' });
  const netIndex = new Map((passport.nets?.items || []).map((n, k) => [n.name, k]));
  for (const n of model.nets) netIndex.has(n.name) ? set(n.id, `/nets/items/${netIndex.get(n.name)}`, 'exact') : out.set(n.id, { pointer: null, status: 'none', note: null });
  const layerIndex = new Map((passport.board?.layers || []).map((l, k) => [l.name, k]));
  for (const l of model.layers) layerIndex.has(l.name) ? set(l.id, `/board/layers/${layerIndex.get(l.name)}`, 'exact') : out.set(l.id, { pointer: null, status: 'none', note: null });
  const sizes = passport.vias?.by_size || [];
  for (const v of model.vias) {
    const k = sizes.findIndex((s) => s.diameter_mm === round3(v.drawDiameter) && s.drill_mm === round3(v.drawDrill));
    out.set(v.id, k < 0 ? { pointer: '/vias', status: 'aggregate', note: 'The passport records vias as counts.' } : { pointer: `/vias/by_size/${k}`, status: 'aggregate', note: 'The passport records vias by size, not one by one.' });
  }
  return { byEntity: out, byPointer: back };
}

// Same text as JSON.stringify(value, null, 2), plus the line range of every object, array and member.
export function stringifyWithPointers(value) {
  const lines = [];
  const ranges = new Map();
  let cur = '';
  const esc = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
  const flush = () => { lines.push(cur); cur = ''; };
  const write = (v, pointer, indent) => {
    const start = lines.length;
    if (v === null || typeof v !== 'object') { cur += JSON.stringify(v === undefined ? null : v); ranges.set(pointer, [start, start]); return; }
    const isArr = Array.isArray(v);
    const keys = isArr ? v.map((_, i) => i) : Object.keys(v).filter((k) => v[k] !== undefined && typeof v[k] !== 'function');
    if (!keys.length) { cur += isArr ? '[]' : '{}'; ranges.set(pointer, [start, start]); return; }
    cur += isArr ? '[' : '{'; flush();
    keys.forEach((k, i) => {
      cur = indent + '  ' + (isArr ? '' : JSON.stringify(k) + ': ');
      write(v[k], `${pointer}/${esc(k)}`, indent + '  ');
      if (i < keys.length - 1) cur += ',';
      flush();
    });
    cur = indent + (isArr ? ']' : '}');
    ranges.set(pointer, [start, lines.length]);
  };
  write(value, '', '');
  flush();
  return { text: lines.join('\n') + '\n', lines, ranges };
}
