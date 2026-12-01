// EDA preflight: checks on what the design files contain, before a board is reviewed, shared or sent out.
// These are file-hygiene checks (is everything named, filled, joined and consistent between files). They are
// NOT a design rule check: nothing here measures clearances, annular rings, drill sizes or manufacturability.
// For those, import the report KiCad's own checker writes (reports.js).
//
// Each check returns status "pass", "finding" or "not_applicable", the items it found, and how it looked.
import { netFigures } from './compare.js';
import { crossCheck } from '../schematic.js';
import { mapSchematicToBoard } from '../schematic-nets.js';

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true, sensitivity: 'base' });
const LIMIT = 100;

// Whether the outline segments form closed loops: every end point is shared by an even number of ends.
function outlineOpenEnds(board) {
  const ends = new Map();
  const key = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
  const add = (p) => { const k = key(p); ends.set(k, (ends.get(k) || 0) + 1); };
  for (const g of board.edges || []) {
    if (g.t === 'line' || g.t === 'arc') { add(g.a); add(g.b); }
    // rect, circle and poly are closed by themselves
  }
  return [...ends.entries()].filter(([, n]) => n % 2).map(([k]) => k.split(',').map((v) => Number(v) / 1000));
}

export function preflight(board, { schematic = null, wiring = null, connectivity = true } = {}) {
  const checks = [];
  const add = (id, title, status, items = [], method, extra = {}) => checks.push({ id, title, status, count: items.length, items: items.slice(0, LIMIT), method, ...extra });
  const comps = board.footprints.filter((fp) => fp.pads.length);

  // P01 outline
  if (!board.hasOutline) add('P01', 'Board outline present', 'finding', ['no Edge.Cuts outline'], 'Edge.Cuts graphics, including those inside footprints.');
  else {
    const open = outlineOpenEnds(board);
    add('P01', 'Board outline present and closed', open.length ? 'finding' : 'pass', open.map((p) => `open end at ${p[0]}, ${p[1]} mm`), 'Every end of an Edge.Cuts line or arc must meet another end (1 µm).');
  }
  // P02, P03 references
  const refCount = new Map();
  for (const fp of comps) if (fp.ref) refCount.set(fp.ref, (refCount.get(fp.ref) || 0) + 1);
  add('P02', 'Every component has a reference', comps.some((fp) => !fp.ref) ? 'finding' : 'pass', comps.filter((fp) => !fp.ref).map((fp) => `${fp.name || 'footprint'} at ${fp.x}, ${fp.y} mm`), 'Footprints with pads and no reference text.');
  add('P03', 'References are unique', [...refCount.values()].some((n) => n > 1) ? 'finding' : 'pass', [...refCount.entries()].filter(([, n]) => n > 1).map(([r, n]) => `${r} (${n} times)`).sort(natural), 'Footprints with pads that share a reference.');
  add('P04', 'Every component has a value', comps.some((fp) => !fp.val) ? 'finding' : 'pass', comps.filter((fp) => !fp.val).map((fp) => fp.ref || fp.name).sort(natural), 'Footprints with pads and an empty value field.');
  // P05 net tokens
  const unresolved = [...board.segs, ...board.arcs, ...board.vias].filter((s) => s.netUnresolved).length + comps.reduce((n, fp) => n + fp.pads.filter((p) => p.netUnresolved).length, 0);
  add('P05', 'Every net number resolves to a declared net', unresolved ? 'finding' : 'pass', unresolved ? [`${unresolved} items name a net number the file does not declare`] : [], 'Net numbers on pads, tracks and vias against the net table.');
  // P06, P07 routing state, from drawn copper
  if (connectivity) {
    const nets = netFigures(board).filter((n) => n.pads >= 2);
    const none = nets.filter((n) => n.copper.status === 'none'), part = nets.filter((n) => n.copper.status === 'partial');
    add('P06', 'Every net with two or more pads has copper', none.length ? 'finding' : 'pass', none.map((n) => `${n.name} (${n.pads} pads)`), 'Nets where no track, via, zone fill or overlapping pad joins any two pads. Measured with Net Trace.', { class: 'measured' });
    add('P07', 'Drawn copper joins every pad of each net', part.length ? 'finding' : 'pass', part.map((n) => `${n.name}: ${n.copper.unreached.slice(0, 6).join(', ')}${n.copper.unreached.length > 6 ? ' …' : ''} not joined`), 'Nets with copper that leaves pads unjoined. Zone fills are read as stored.', { class: 'measured' });
  } else {
    add('P06', 'Every net with two or more pads has copper', 'not_applicable', [], 'Skipped: connectivity check turned off.');
    add('P07', 'Drawn copper joins every pad of each net', 'not_applicable', [], 'Skipped: connectivity check turned off.');
  }
  // P08 zones
  if (board.format === 'eagle') add('P08', 'Zones are filled in the file', 'not_applicable', [], 'Eagle pours are not read.');
  else {
    const defs = (board.zoneDefs || []).filter((z) => !z.keepout);
    const unfilled = defs.filter((z) => !z.filled);
    add('P08', 'Zones are filled in the file', !defs.length ? 'not_applicable' : unfilled.length ? 'finding' : 'pass', unfilled.map((z) => `${z.net || '(no net)'} on ${z.layer || '?'}`), 'Copper zones without a stored fill. Refill zones in KiCad before saving.');
  }
  // P09 defaults
  const defW = [...board.segs, ...board.arcs].filter((s) => s.widthDefault).length, defV = board.vias.filter((v) => v.sizeDefault || v.drillDefault).length;
  add('P09', 'Tracks and vias state their size', defW + defV ? 'finding' : 'pass', [...(defW ? [`${defW} tracks without a width`] : []), ...(defV ? [`${defV} vias without a size or drill`] : [])], 'Width, size and drill tokens in the file. A missing one is drawn with a default and reported as unknown elsewhere.');
  // P10 parts outside the outline extent
  if (board.hasOutline) {
    const [x0, y0, x1, y1] = board.bbox;
    const out = comps.filter((fp) => fp.x < x0 || fp.x > x1 || fp.y < y0 || fp.y > y1);
    add('P10', 'Components sit inside the board extent', out.length ? 'finding' : 'pass', out.map((fp) => `${fp.ref || fp.name} at ${fp.x}, ${fp.y} mm`).sort(natural), 'Footprint origin against the bounding box of the outline.');
  } else add('P10', 'Components sit inside the board extent', 'not_applicable', [], 'The file has no outline.');
  // P11, P12 schematic
  if (schematic) {
    const x = crossCheck(board, schematic);
    const items = [...x.on_board_not_in_schematic.map((r) => `${r} on the board, not in the schematic`), ...x.in_schematic_not_on_board.map((r) => `${r} in the schematic, not on the board`), ...x.value_differs.map((d) => `${d.ref}: value "${d.board}" on the board, "${d.schematic}" in the schematic`), ...x.footprint_differs.map((d) => `${d.ref}: footprint ${d.board} on the board, ${d.schematic} in the schematic`)];
    add('P11', 'Board and schematic agree on components', items.length ? 'finding' : 'pass', items, x.basis);
  } else add('P11', 'Board and schematic agree on components', 'not_applicable', [], 'No schematic was given.');
  if (wiring) {
    const m = mapSchematicToBoard(wiring, board);
    const bad = m.nets.filter((r) => r.status !== 'same' && r.status !== 'not-on-board');
    add('P12', 'Board nets match schematic wiring', bad.length ? 'finding' : 'pass', bad.map((r) => `${r.schematic || '(unnamed)'}: ${r.status}${r.board.length ? ' (board: ' + r.board.slice(0, 4).join(', ') + ')' : ''}`), m.basis, { counts: m.counts });
  } else add('P12', 'Board nets match schematic wiring', 'not_applicable', [], 'No schematic wiring was read.');

  const counts = { pass: 0, finding: 0, not_applicable: 0 };
  for (const c of checks) counts[c.status]++;
  return { checks, counts, scope: 'File-hygiene checks of the design files. Not a design rule check: clearances, drill sizes and manufacturability are not examined.' };
}
