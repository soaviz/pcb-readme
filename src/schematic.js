// KiCad schematic files (.kicad_sch): sheets, placed symbols and the fields a designer typed into them.
// The same rule as for boards: values are read, never inferred. A manufacturer part number is reported
// only when a field with a recognised name holds one, and the field name is reported with it.
// No DOM, no file access: callers pass the text of each file.

import { parseSexpr } from './core.js';

const kid = (l, name) => l.find((x) => Array.isArray(x) && x[0] === name);
const kids = (l, name) => l.filter((x) => Array.isArray(x) && x[0] === name);
const str = (v) => (v == null ? '' : String(v));
const natural = (a, b) => str(a).localeCompare(str(b), 'en', { numeric: true });
const base = (p) => str(p).split(/[\\/]/).pop();
const flag = (node, name, fallback) => { const k = kid(node, name); return k ? str(k[1]) !== 'no' : fallback; };

// Field names that designers use for a manufacturer part number and for the manufacturer. Compared after
// trimming, lower-casing and dropping everything but letters and digits. Distributor order codes
// (LCSC, Digi-Key, Mouser and so on) are deliberately not here: they stay ordinary fields.
export const MPN_FIELDS = ['mpn', 'mfrpn', 'mfgpn', 'mfpn', 'mfrpartnumber', 'mfgpartnumber', 'mfrpart', 'mfgpart', 'manufacturerpartnumber', 'manufacturerpartno', 'manufacturerpn', 'manufacturerpart', 'partnumber', 'mp'];
export const MANUFACTURER_FIELDS = ['manufacturer', 'manufacturername', 'mfr', 'mfg', 'mf', 'manf', 'mfrname'];
const norm = (name) => str(name).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
const STANDARD = new Set(['reference', 'value', 'footprint', 'datasheet']);
const hidden = (name) => /^ki_/i.test(name) || /^(intersheet references|sim\..*)$/i.test(name.trim());
const blank = (v) => { const t = str(v).trim(); return t === '' || t === '~'; };

// One file. Returns what that file alone says.
export function loadSchematic(text, meta = {}) {
  const root = parseSexpr(text);
  if (!root || root[0] !== 'kicad_sch') throw new Error('This is not a KiCad schematic file (.kicad_sch).');
  const s = {
    file: meta.filename || '', version: str((kid(root, 'version') || [])[1]), generator: str((kid(root, 'generator') || [])[1]),
    uuid: str((kid(root, 'uuid') || [])[1]), title: '', rev: '', date: '', company: '', comments: [],
    sheets: [], symbols: [], instanceTable: new Map(),
  };
  const tb = kid(root, 'title_block');
  if (tb) {
    for (const k of ['title', 'rev', 'date', 'company']) s[k] = str((kid(tb, k) || [])[1]);
    for (const c of kids(tb, 'comment')) if (!blank(c[2])) s.comments.push({ n: Number(c[1]), text: str(c[2]) });
  }
  const props = (node) => {
    const out = [];
    for (const p of kids(node, 'property')) if (typeof p[1] === 'string' || typeof p[1] === 'number') out.push([str(p[1]), str(p[2])]);
    return out;
  };
  for (const c of root) {
    if (!Array.isArray(c)) continue;
    if (c[0] === 'sheet') {
      const p = new Map(props(c).map(([k, v]) => [norm(k), v]));
      s.sheets.push({ name: p.get('sheetname') || '', file: p.get('sheetfile') || '', uuid: str((kid(c, 'uuid') || [])[1]), pins: kids(c, 'pin').length });
    } else if (c[0] === 'symbol' && kid(c, 'lib_id')) {
      // placed symbols only: definitions inside lib_symbols have no lib_id child and sit one level down
      const all = props(c);
      const get = (name) => { const hit = all.find(([k]) => norm(k) === name); return hit ? hit[1] : ''; };
      const fields = {};
      for (const [k, v] of all) if (!STANDARD.has(norm(k)) && !hidden(k) && !blank(v) && !(k in fields)) fields[k] = v;
      const instances = [];
      const inst = kid(c, 'instances');
      if (inst) for (const proj of kids(inst, 'project')) for (const path of kids(proj, 'path')) {
        instances.push({ project: str(proj[1]), path: str(path[1]), ref: str((kid(path, 'reference') || [])[1]), unit: Number((kid(path, 'unit') || [])[1]) || 1 });
      }
      s.symbols.push({
        libId: str(kid(c, 'lib_id')[1]), uuid: str((kid(c, 'uuid') || [])[1]), unit: Number((kid(c, 'unit') || [])[1]) || 1,
        ref: get('reference'), value: get('value'), footprint: get('footprint'), datasheet: blank(get('datasheet')) ? '' : get('datasheet'),
        inBom: flag(c, 'in_bom', true), onBoard: flag(c, 'on_board', true), dnp: flag(c, 'dnp', false),
        fields, instances,
      });
    } else if (c[0] === 'symbol_instances') {
      // KiCad 6 keeps the annotated references of the whole hierarchy in the root file
      for (const path of kids(c, 'path')) {
        const id = str(path[1]).split('/').pop();
        if (!s.instanceTable.has(id)) s.instanceTable.set(id, []);
        s.instanceTable.get(id).push({ path: str(path[1]), ref: str((kid(path, 'reference') || [])[1]), unit: Number((kid(path, 'unit') || [])[1]) || 1 });
      }
    }
  }
  return s;
}

const pick = (fields, names) => {
  for (const [k, v] of Object.entries(fields)) if (names.includes(norm(k)) && !blank(v)) return { value: v.trim(), field: k };
  return null;
};

// Several files of one project. `files` is [{ name, text }]. The root is the file no other file uses as a
// sheet; `opts.root` names it explicitly. Sheet files are matched by file name, without folders.
export function buildSchematic(files, opts = {}) {
  if (!files || !files.length) throw new Error('No schematic file was given.');
  const loaded = files.map((f) => loadSchematic(f.text, { filename: base(f.name) }));
  const byName = new Map(loaded.map((s) => [s.file.toLowerCase(), s]));
  const used = new Set();
  for (const s of loaded) for (const sh of s.sheets) used.add(base(sh.file).toLowerCase());
  const tops = loaded.filter((s) => !used.has(s.file.toLowerCase()));
  let root = opts.root ? byName.get(base(opts.root).toLowerCase()) : null;
  if (!root) root = tops.find((s) => s.symbols.length || s.sheets.length) || tops[0] || loaded[0];

  // Walk the hierarchy from the root. A file may be used by more than one sheet.
  const sheets = [{ name: '(root)', file: root.file, parent: null, found: true, symbols: root.symbols.length, root: true }];
  const reached = new Set([root.file.toLowerCase()]);
  const missing = new Set();
  const sheetNames = new Map([[root.file.toLowerCase(), new Set(['(root)'])]]);
  const walk = (s, parentName, depth) => {
    if (depth > 20) return;
    for (const sh of s.sheets) {
      const key = base(sh.file).toLowerCase();
      const child = byName.get(key);
      sheets.push({ name: sh.name, file: base(sh.file), parent: parentName, found: !!child, symbols: child ? child.symbols.length : null, root: false });
      if (!child) { missing.add(base(sh.file)); continue; }
      if (!sheetNames.has(key)) sheetNames.set(key, new Set());
      sheetNames.get(key).add(sh.name);
      if (!reached.has(key)) { reached.add(key); walk(child, sh.name, depth + 1); }
    }
  };
  walk(root, '(root)', 0);

  // References: the symbol's own instances (KiCad 7 and later), else the root's table (KiCad 6), else the field.
  const table = root.instanceTable;
  const comps = new Map();
  let power = 0, placed = 0;
  const fieldsSeen = new Map();
  for (const s of loaded) {
    if (!reached.has(s.file.toLowerCase())) continue;
    const where = [...(sheetNames.get(s.file.toLowerCase()) || [])];
    for (const sym of s.symbols) {
      placed++;
      const inst = sym.instances.length ? sym.instances : (table.get(sym.uuid) || []);
      const refs = [...new Set((inst.length ? inst.map((i) => i.ref) : [sym.ref]).filter(Boolean))];
      for (const ref of refs.length ? refs : ['']) {
        if (!ref || ref.startsWith('#')) { power++; continue; }
        for (const k of Object.keys(sym.fields)) fieldsSeen.set(k, (fieldsSeen.get(k) || 0) + 1);
        if (!comps.has(ref)) comps.set(ref, { ref, value: sym.value, footprint: sym.footprint, lib_id: sym.libId, datasheet: sym.datasheet || null, sheets: new Set(), units: new Set(), dnp: sym.dnp, in_bom: sym.inBom, on_board: sym.onBoard, fields: {} });
        const c = comps.get(ref);
        for (const w of where) c.sheets.add(w);
        c.units.add(sym.unit);
        if (!c.value && sym.value) c.value = sym.value;
        if (!c.footprint && sym.footprint) c.footprint = sym.footprint;
        if (!c.datasheet && sym.datasheet) c.datasheet = sym.datasheet;
        for (const [k, v] of Object.entries(sym.fields)) if (!(k in c.fields)) c.fields[k] = v;
      }
    }
  }
  const components = [...comps.values()].map((c) => ({
    ref: c.ref, value: c.value || null, footprint: c.footprint || null, lib_id: c.lib_id || null, datasheet: c.datasheet,
    sheets: [...c.sheets].sort(natural), units: c.units.size, dnp: c.dnp, in_bom: c.in_bom, on_board: c.on_board,
    mpn: pick(c.fields, MPN_FIELDS), manufacturer: pick(c.fields, MANUFACTURER_FIELDS), fields: c.fields,
  })).sort((a, b) => natural(a.ref, b.ref));

  return {
    root: root.file, title: root.title || null, revision: root.rev || null, date: root.date || null, company: root.company || null,
    files: loaded.map((s) => ({ file: s.file, format_version: s.version || null, generator: s.generator || null, placed_symbols: s.symbols.length, sheets: s.sheets.length, reached: reached.has(s.file.toLowerCase()) })),
    sheets, missing_files: [...missing].sort(natural),
    placed_symbols: placed, power_symbols: power, components,
    fields_seen: [...fieldsSeen.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || natural(a.name, b.name)),
    with_mpn: components.filter((c) => c.mpn).length,
  };
}

// Board against schematic, by reference. Text is compared as written: a difference is reported, not judged.
export function crossCheck(board, sch) {
  const onBoard = new Map();
  for (const fp of board.footprints) if (fp.ref && fp.pads.length) { if (!onBoard.has(fp.ref)) onBoard.set(fp.ref, fp); }
  const inSch = new Map(sch.components.filter((c) => c.on_board).map((c) => [c.ref, c]));
  const tail = (name) => str(name).split(':').pop();
  const value = [], footprint = [];
  for (const [ref, c] of inSch) {
    const fp = onBoard.get(ref);
    if (!fp) continue;
    if (c.value != null && fp.val && c.value !== fp.val) value.push({ ref, board: fp.val, schematic: c.value });
    if (c.footprint && fp.name && c.footprint !== fp.name && tail(c.footprint) !== tail(fp.name)) footprint.push({ ref, board: fp.name, schematic: c.footprint });
  }
  return {
    matched: [...inSch.keys()].filter((r) => onBoard.has(r)).length,
    on_board_not_in_schematic: [...onBoard.keys()].filter((r) => !inSch.has(r)).sort(natural),
    in_schematic_not_on_board: [...inSch.keys()].filter((r) => !onBoard.has(r)).sort(natural),
    value_differs: value.sort((a, b) => natural(a.ref, b.ref)),
    footprint_differs: footprint.sort((a, b) => natural(a.ref, b.ref)),
    basis: 'Matched by reference designator. Components the schematic marks as not on the board are left out.',
  };
}
