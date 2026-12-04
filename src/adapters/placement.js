// Generic placement exchange with any placement engine, through a CSV file. Export the current positions,
// let another tool (or a person) produce new ones, import them onto a copy of the board, then compare the two
// candidates with the ordinary comparison. Nothing is routed and no track is moved.
//
// Columns are found by name, case-insensitive: Ref | Reference | Designator; X | PosX | Mid X; Y | PosY | Mid Y;
// Rotation | Rot; Side | Layer (top/front/F, bottom/back/B). Coordinates in millimetres. The Y axis and origin
// of the file are stated by the caller: KiCad position files, for example, measure Y upwards from an origin
// the designer chose, while the board file measures Y downwards.

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true, sensitivity: 'base' });

function parseCsv(text) {
  const rows = [];
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const cells = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { cells.push(cur); cur = ''; } else cur += c;
    }
    cells.push(cur);
    rows.push(cells.map((x) => x.trim()));
  }
  return rows;
}

const COLS = { ref: ['ref', 'reference', 'designator'], x: ['x', 'posx', 'midx', 'mid x'], y: ['y', 'posy', 'midy', 'mid y'], rot: ['rotation', 'rot'], side: ['side', 'layer'] };

export function exportPlacement(board) {
  const L = ['Ref,X,Y,Rotation,Side'];
  for (const fp of board.footprints.filter((f) => f.pads.length && f.ref).sort((a, b) => natural(a.ref, b.ref))) L.push(`${fp.ref},${fp.x},${fp.y},${fp.rot || 0},${fp.side === 'B' ? 'bottom' : 'top'}`);
  return L.join('\n') + '\n';
}

/**
 * @param board   parsed board (not changed)
 * @param csv     placement file text
 * @param o       { yAxis: 'down' (board convention, default) | 'up', origin: [x, y] in board mm (default [0, 0]) }
 * @returns { board: a copy with new positions, applied: [...], unknown: [refs not on the board], unchanged: [refs not in the file], problems: [] }
 */
export function importPlacement(board, csv, { yAxis = 'down', origin = [0, 0] } = {}) {
  if (!['up', 'down'].includes(yAxis)) throw new Error('yAxis is up or down');
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new Error('The placement file has no rows.');
  const head = rows[0].map((h) => h.toLowerCase().replace(/[^a-z ]/g, '').trim());
  const col = Object.fromEntries(Object.entries(COLS).map(([k, names]) => [k, head.findIndex((h) => names.includes(h))]));
  for (const k of ['ref', 'x', 'y']) if (col[k] < 0) throw new Error(`The placement file has no ${k === 'ref' ? 'reference' : k.toUpperCase()} column. Found: ${rows[0].join(', ')}`);
  const byRef = new Map();
  board.footprints.forEach((fp, i) => { if (fp.ref && fp.pads.length) (byRef.get(fp.ref) || byRef.set(fp.ref, []).get(fp.ref)).push(i); });
  const copy = { ...board, footprints: board.footprints.map((fp) => ({ ...fp })) };
  const applied = [], unknown = [], problems = [], seen = new Set();
  for (const r of rows.slice(1)) {
    const ref = r[col.ref];
    const x = Number(r[col.x]), y = Number(r[col.y]);
    if (!ref) continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) { problems.push(`${ref}: position is not a number`); continue; }
    const idx = byRef.get(ref);
    if (!idx) { unknown.push(ref); continue; }
    if (idx.length > 1) { problems.push(`${ref}: the board has ${idx.length} footprints with this reference; not applied`); continue; }
    if (seen.has(ref)) { problems.push(`${ref}: listed twice; the first row was used`); continue; }
    seen.add(ref);
    const fp = copy.footprints[idx[0]];
    const nx = origin[0] + x, ny = yAxis === 'up' ? origin[1] - y : origin[1] + y;
    const rot = col.rot >= 0 && r[col.rot] !== '' ? Number(r[col.rot]) : fp.rot;
    const sideCell = col.side >= 0 ? String(r[col.side]).toLowerCase() : '';
    const side = /^(bottom|back|b|b\.cu)$/.test(sideCell) ? 'B' : /^(top|front|f|f\.cu)$/.test(sideCell) ? 'F' : fp.side;
    if (!Number.isFinite(rot)) { problems.push(`${ref}: rotation is not a number`); continue; }
    if (side !== fp.side) problems.push(`${ref}: side changed in the file; pads keep their copper layers in this copy`);
    copy.footprints[idx[0]] = { ...fp, x: nx, y: ny, rot, side };
    applied.push(ref);
  }
  const unchanged = [...byRef.keys()].filter((r) => !seen.has(r)).sort(natural);
  copy.title = `${board.title} (placement imported)`;
  return { board: copy, applied: applied.sort(natural), unknown: unknown.sort(natural), unchanged, problems, note: 'Positions from the file were applied to a copy. Tracks, vias and zones are those of the original file and were not moved, so routed figures of this copy describe old copper; use the placement estimates.' };
}
