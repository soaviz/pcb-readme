// Reports written by KiCad's own checkers, imported as they are. pcb-readme does not run a design rule
// check or an electrical rules check; it reads the JSON report that `kicad-cli pcb drc --format json` and
// `kicad-cli sch erc --format json` write (schemas https://schemas.kicad.org/drc.v1.json and erc.v1.json),
// checks it against that published structure, and links the items it names to the loaded board by uuid.
// Every imported finding keeps the class "imported": it is the other tool's statement, not ours.
import { sha256Hex } from '../hash.js';

const UUID = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/;
const SEV = ['error', 'warning'];

function checkViolation(v, where, errors) {
  if (!v || typeof v !== 'object') { errors.push(`${where} is not an object`); return; }
  for (const k of ['type', 'description', 'severity', 'items']) if (!(k in v)) errors.push(`${where}: missing ${k}`);
  if ('severity' in v && !SEV.includes(v.severity)) errors.push(`${where}: severity "${v.severity}" is not error or warning`);
  if (Array.isArray(v.items)) v.items.forEach((it, i) => {
    if (!it || typeof it.description !== 'string' || !it.pos || !Number.isFinite(it.pos.x) || !Number.isFinite(it.pos.y)) errors.push(`${where}.items[${i}]: needs description and pos {x, y}`);
    if (it && it.uuid !== undefined && !UUID.test(String(it.uuid))) errors.push(`${where}.items[${i}]: uuid is not a uuid`);
  });
  else if ('items' in v) errors.push(`${where}: items is not a list`);
}

const norm = (v) => ({ type: v.type, severity: v.severity, description: v.description, excluded: !!v.excluded, ...(v.layer ? { layer: v.layer } : {}), items: (v.items || []).map((it) => ({ uuid: it.uuid || null, description: it.description, pos: it.pos })) });

// Reads one report. Returns { kind: 'drc' | 'erc', ... } or throws with every structural problem listed.
export function readKicadReport(text, { file = null } = {}) {
  let r;
  try { r = JSON.parse(text); } catch {
    if (/\*\* (Drc|ERC|Erc) report/i.test(text)) throw new Error('This is a text report. Write the JSON report instead: kicad-cli pcb drc --format json (or sch erc --format json).');
    throw new Error('This is not a JSON file.');
  }
  const schema = String(r && r.$schema || '');
  const kind = /drc\.v1\.json/.test(schema) || ('violations' in (r || {}) && 'unconnected_items' in (r || {})) ? 'drc' : /erc\.v1\.json/.test(schema) || Array.isArray(r && r.sheets) ? 'erc' : null;
  if (!kind) throw new Error('This JSON is not a KiCad DRC or ERC report (no drc.v1 or erc.v1 schema, no violations or sheets).');
  const errors = [];
  const required = kind === 'drc' ? ['source', 'date', 'kicad_version', 'violations', 'unconnected_items', 'schematic_parity', 'coordinate_units'] : ['source', 'date', 'kicad_version', 'sheets'];
  for (const k of required) if (!(k in r)) errors.push(`missing ${k}`);
  if (r.coordinate_units !== undefined && !['mm', 'mils', 'in'].includes(r.coordinate_units)) errors.push(`coordinate_units "${r.coordinate_units}" is not mm, mils or in`);
  const lists = kind === 'drc' ? { violations: r.violations, unconnected_items: r.unconnected_items, schematic_parity: r.schematic_parity } : null;
  if (lists) for (const [k, l] of Object.entries(lists)) { if (l !== undefined && !Array.isArray(l)) errors.push(`${k} is not a list`); else (l || []).forEach((v, i) => checkViolation(v, `${k}[${i}]`, errors)); }
  if (kind === 'erc') (Array.isArray(r.sheets) ? r.sheets : []).forEach((s, i) => { if (!s || !Array.isArray(s.violations)) errors.push(`sheets[${i}]: violations is not a list`); else s.violations.forEach((v, j) => checkViolation(v, `sheets[${i}].violations[${j}]`, errors)); });
  if (errors.length) { const e = new Error('The report does not follow KiCad\'s published structure:\n- ' + errors.slice(0, 20).join('\n- ')); e.problems = errors; throw e; }

  const out = {
    kind, tool: kind === 'drc' ? 'KiCad design rules check' : 'KiCad electrical rules check', class: 'imported',
    file, sha256: sha256Hex(text), schema: schema || null,
    kicad_version: r.kicad_version, date: r.date, source: r.source, coordinate_units: r.coordinate_units || null,
    included_severities: r.included_severities || null, ignored_checks: r.ignored_checks || [],
  };
  if (kind === 'drc') {
    out.violations = r.violations.map(norm); out.unconnected_items = r.unconnected_items.map(norm); out.schematic_parity = r.schematic_parity.map(norm);
  } else {
    out.sheets = r.sheets.map((s) => ({ path: s.path, uuid_path: s.uuid_path, violations: s.violations.map(norm) }));
  }
  const all = kind === 'drc' ? [...out.violations, ...out.unconnected_items, ...out.schematic_parity] : out.sheets.flatMap((s) => s.violations);
  const by = (sev) => all.filter((v) => v.severity === sev && !v.excluded).length;
  out.counts = { errors: by('error'), warnings: by('warning'), excluded: all.filter((v) => v.excluded).length, ...(kind === 'drc' ? { violations: out.violations.length, unconnected_items: out.unconnected_items.length, schematic_parity: out.schematic_parity.length } : { sheets: out.sheets.length }) };
  out.by_type = Object.entries(all.reduce((o, v) => ({ ...o, [v.type]: (o[v.type] || 0) + 1 }), {})).map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
  return out;
}

// Which items of a DRC report are in this board file, by uuid. This is the only evidence that a report and
// a board belong together; the report's "source" is a path on the machine that made it.
export function linkReportToBoard(report, board) {
  if (report.kind !== 'drc') return null;
  const ids = new Map();
  board.footprints.forEach((fp, i) => { if (fp.uuid) ids.set(fp.uuid.toLowerCase(), { kind: 'component', ref: fp.ref || null, index: i }); });
  board.segs.forEach((s, i) => { if (s.uuid) ids.set(s.uuid.toLowerCase(), { kind: 'track', index: i, net: s.net || null, layer: s.layer }); });
  board.arcs.forEach((s, i) => { if (s.uuid) ids.set(s.uuid.toLowerCase(), { kind: 'arc', index: i, net: s.net || null, layer: s.layer }); });
  board.vias.forEach((v, i) => { if (v.uuid) ids.set(v.uuid.toLowerCase(), { kind: 'via', index: i, net: v.net || null }); });
  const items = [...report.violations, ...report.unconnected_items, ...report.schematic_parity].flatMap((v) => v.items).filter((it) => it.uuid);
  const found = items.filter((it) => ids.has(it.uuid.toLowerCase()));
  const sourceName = String(report.source || '').split(/[\\/]/).pop();
  return {
    items_with_uuid: items.length, items_found_in_board: found.length,
    found: found.slice(0, 200).map((it) => ({ uuid: it.uuid, description: it.description, ...ids.get(it.uuid.toLowerCase()) })),
    source_file_name: sourceName || null,
    note: 'A report belongs to a board file only as far as the uuids it names are found in that file. Pad and zone uuids are not indexed; their items count as not found.',
  };
}
