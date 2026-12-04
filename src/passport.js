// Hardware Passport: a machine-readable description of a board (hardware.json),
// its human-readable twin (HARDWARE.md) and the rules an AI agent must follow (AGENTS.md).
// Every value comes from the board file or from what the exporter typed. Nothing is inferred.

import { VERSION, licenseInFile } from './core.js';
import { crossCheck } from './schematic.js';

// The version written by default stays 0.2, so files and scripts made with 0.2 keep working. Version 0.3 is
// written on request (passportVersion: '0.3', or --passport-version 0.3 on the command line). It only adds.
export const PASSPORT_VERSION = '0.2';
export const SCHEMA_URL = 'https://soaviz.github.io/pcb-readme/schema/hardware-passport-0.2.json';
export const PASSPORT_VERSIONS = ['0.1', '0.2', '0.3'];
export const schemaUrlFor = (v) => `https://soaviz.github.io/pcb-readme/schema/hardware-passport-${v}.json`;

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

// What a .kicad_pcb file cannot tell anyone. Shipped inside every passport so an agent sees it.
export const NOT_IN_BOARD_FILE = [
  'The schematic, and what any part of the circuit is for',
  'Pin functions and firmware behaviour',
  'Voltage, current, power and temperature ratings',
  'Manufacturer part numbers, unless the designer typed one into a value field',
  'Signal integrity, impedance, timing and EMC behaviour',
  'Whether the board passes a design rule check or has been manufactured and tested',
  'Stack-up materials and manufacturing tolerances',
];

// With a schematic the list changes in two places: the schematic was read, but only for sheets and fields.
export const NOT_IN_FILES_WITH_SCHEMATIC = [
  'What any part of the circuit is for. The schematic was read for sheet names and symbol fields only: its wiring, pin names and nets were not read',
  ...NOT_IN_BOARD_FILE.slice(1, 3),
  'Manufacturer part numbers, except where the designer typed one into a schematic field. Those are reported with the name of the field',
  ...NOT_IN_BOARD_FILE.slice(4),
];

// With the schematic wiring read (passport 0.3), the first entry says what the wiring does and does not tell.
export const NOT_IN_FILES_WITH_WIRING = [
  'What any part of the circuit is for. The schematic wiring was read as nets of pins: it says which pins are joined, not what the circuit does',
  ...NOT_IN_FILES_WITH_SCHEMATIC.slice(1),
];

export const AGENT_RULES = [
  'Treat hardware.json as the source of truth for what is on the board. Cite the field you used.',
  'Do not infer circuit function, pin functions, voltages, currents or part numbers. If a fact is not in hardware.json or in the design files, say it is not recorded and ask.',
  'A net name is a label chosen by the designer. A net called 3V3 is a net called 3V3. Its voltage is not verified by this file.',
  'A component value is the text in the value field. Do not expand it into a manufacturer part number or a datasheet claim.',
  'Do not edit .kicad_pcb or .kicad_sch files as text. Describe the change and let a person make it in KiCad.',
  'The rendered board image is a showcase picture. Do not use it to judge clearances or manufacturability.',
  'After the board file changes, regenerate hardware.json before relying on it. The sha256 in source tells you which file it describes.',
];

/**
 * @param board  model from loadBoard()
 * @param meta   { source: {kind, file, url, repository, ref, license, sha256, bytes}, description, consent: {publicListing, aiTraining}, now,
 *                passportVersion: '0.2' (default) | '0.3', wiring: readSchematicNets() result, wiringMapping: mapSchematicToBoard() result }
 */
export function makePassport(board, meta = {}) {
  const v3 = meta.passportVersion === '0.3';
  if (meta.passportVersion && !['0.2', '0.3'].includes(meta.passportVersion)) throw new Error(`This tool writes passport 0.2 or 0.3, not ${meta.passportVersion}.`);
  const s = board.stats;
  const src = meta.source || {};
  // A licence written in the board file is always reported. It becomes the stated licence only when nobody
  // declared one to the tool, and it says where it was read from.
  const inFile = licenseInFile(board);
  const lic = src.license || (inFile ? { name: inFile.text, statedBy: `designer in the board file (${inFile.field})` } : null);

  const layers = board.layerInfo.map((l) => {
    const t = board.perLayer.get(l.name) || { segments: 0, length: 0 };
    return { name: l.name, type: l.type || null, track_segments: t.segments, track_length_mm: r1(t.length), zone_fills: board.zones.filter((z) => z.layer === l.name).length };
  });

  // An Eagle via may leave its diameter to the design rules. That is reported as unknown, never as a number.
  const isEagle = board.format === 'eagle';
  const readerNotes = [];
  if (isEagle && board.eagle) {
    if (board.eagle.autoViaDiameters) readerNotes.push(`${board.eagle.autoViaDiameters} of ${board.vias.length} vias have no diameter in the file (Eagle leaves it to the design rules). Their diameter is reported as unknown.`);
    if (board.eagle.autoPadDiameters) readerNotes.push(`${board.eagle.autoPadDiameters} through-hole pads have no diameter in the file.`);
    if (board.eagle.pours) readerNotes.push(`${board.eagle.pours} copper pours were not read: the file stores their outlines, not the filled copper.`);
    readerNotes.push('Text and the schematic were not read. Pad and via positions, tracks, nets and the outline were.');
  }
  const viaSizes = new Map();
  for (const v of board.vias) {
    const key = `${isEagle && v.sizeDefault ? 'unknown' : r3(v.size)}/${r3(v.drill)}`;
    viaSizes.set(key, (viaSizes.get(key) || 0) + 1);
  }

  const items = [];
  const netPads = new Map();
  for (const fp of board.footprints) {
    if (!fp.pads.length) continue;
    items.push({
      ref: fp.ref || null, value: fp.val || null, footprint: fp.name || null, side: fp.side === 'B' ? 'back' : 'front',
      x_mm: r3(fp.x), y_mm: r3(fp.y), rotation_deg: fp.rot || 0, pads: fp.pads.length,
      through_hole: fp.pads.some((p) => p.type === 'thru_hole'),
      dnp: fp.attr.includes('dnp'), exclude_from_bom: fp.attr.includes('exclude_from_bom'),
    });
    for (const p of fp.pads) {
      if (!p.net || p.net === '0') continue;
      if (!netPads.has(p.net)) netPads.set(p.net, []);
      netPads.get(p.net).push(`${fp.ref || '?'}.${p.num}`);
    }
  }
  items.sort((a, b) => natural(a.ref, b.ref));
  const nets = [...netPads.entries()].map(([name, pads]) => ({ name, pad_count: pads.length, pads: pads.sort(natural) })).sort((a, b) => b.pad_count - a.pad_count || natural(a.name, b.name));

  // Optional: what buildSchematic() read from the project's schematic files.
  const sch = meta.schematic || null;
  const schRef = new Map((sch ? sch.components : []).map((c) => [c.ref, c]));
  const schHash = new Map((meta.schematicFiles || []).map((f) => [f.file, f]));
  const mpnsOf = (refs) => {
    const by = new Map();
    for (const ref of refs) { const c = schRef.get(ref); if (c && c.mpn) { const k = c.mpn.value + '\u0000' + c.mpn.field; if (!by.has(k)) by.set(k, { value: c.mpn.value, field: c.mpn.field, refs: [] }); by.get(k).refs.push(ref); } }
    return [...by.values()];
  };
  const consent = meta.consent || {};
  const wiring = v3 && sch && meta.wiring ? {
    rule: meta.wiring.rule, sheet_instances: meta.wiring.sheet_instances,
    nets: meta.wiring.nets.map((n) => ({ name: n.name, name_source: n.name_source, labels: n.labels, pins: n.pins, pin_names: n.pin_names })),
    not_read: meta.wiring.not_read,
    board_mapping: meta.wiringMapping ? { counts: meta.wiringMapping.counts, nets: meta.wiringMapping.nets.filter((r) => r.status !== 'same'), names: meta.wiringMapping.names, board_nets_without_schematic_pins: meta.wiringMapping.board_nets_without_schematic_pins, basis: meta.wiringMapping.basis } : { counts: { same: 0, split: 0, merged: 0, differs: 0, 'not-on-board': 0 }, nets: [], basis: 'Not compared.' },
  } : null;
  return {
    $schema: v3 ? schemaUrlFor('0.3') : SCHEMA_URL,
    passport_version: v3 ? '0.3' : PASSPORT_VERSION,
    generated: {
      tool: 'pcb-readme', tool_version: VERSION, at: meta.now || new Date().toISOString(),
      method: 'Deterministic extraction from the board file. No AI model was used and nothing was inferred.',
    },
    project: {
      title: board.title, title_from: meta.titleFrom || 'board file or file name',
      revision: board.rev || null, company: board.company || null, date: board.date || null,
      description: meta.description || null,
    },
    source: {
      kind: src.kind || 'local', file: src.file || null, url: src.url || null,
      repository: src.repository || null, ref: src.ref || null,
      license: lic ? { name: lic.name, url: lic.url || null, stated_by: lic.statedBy || 'repository' } : null,
      license_note: lic ? null : 'No licence was declared to this tool. Check with the owner before reuse.',
      license_in_file: inFile,
      sha256: src.sha256 || null, bytes: src.bytes ?? null,
      format: isEagle ? 'eagle' : 'kicad', format_version: isEagle ? board.formatVersion || null : board.version || null, reader_notes: readerNotes,
      kicad_format_version: isEagle ? null : board.version || null, kicad_generator: isEagle ? null : board.generator || null,
    },
    board: {
      size_mm: { width: s.width, height: s.height, basis: s.outline ? (isEagle ? 'outline on the Dimension layer' : 'Edge.Cuts outline') : 'extent of copper (no outline found)' },
      thickness_mm: board.thickness,
      copper_layer_count: s.layers,
      layers,
    },
    tracks: {
      segments: s.tracks, length_mm: s.trackLength, narrowest_mm: s.minTrack || null,
      by_width: [...board.perWidth.entries()].map(([w, e]) => ({ width_mm: w, segments: e.segments, length_mm: r1(e.length) })).sort((a, b) => a.width_mm - b.width_mm),
      length_basis: 'Sum of segment and arc centre-line lengths',
    },
    vias: {
      count: s.vias,
      by_size: [...viaSizes.entries()].map(([k, count]) => { const [d, h] = k.split('/'); return { diameter_mm: d === 'unknown' ? null : Number(d), drill_mm: Number(h), count }; }).sort((a, b) => b.count - a.count),
    },
    nets: { declared: s.nets, with_pads: nets.length, items: nets },
    components: { count: s.components, smd: s.smd, through_hole: s.tht, front: s.front, back: s.back, pads: s.pads, items },
    bom: board.bom.map((r) => ({ qty: r.qty, value: r.value || null, footprint: r.package || null, refs: r.refs, ...(sch ? { mpns: mpnsOf(r.refs) } : {}) })),
    schematic: sch ? {
      root: sch.root, title: sch.title, revision: sch.revision, date: sch.date, company: sch.company,
      files: sch.files.map((f) => ({ ...f, sha256: (schHash.get(f.file) || {}).sha256 || null, bytes: (schHash.get(f.file) || {}).bytes ?? null })),
      sheets: sch.sheets, missing_files: sch.missing_files,
      placed_symbols: sch.placed_symbols, power_symbols: sch.power_symbols, fields_seen: sch.fields_seen,
      components: { count: sch.components.length, with_mpn: sch.with_mpn, items: sch.components },
      cross_check: crossCheck(board, sch),
      ...(v3 ? { wiring } : {}),
    } : null,
    not_in_this_file: wiring ? NOT_IN_FILES_WITH_WIRING : sch ? NOT_IN_FILES_WITH_SCHEMATIC : NOT_IN_BOARD_FILE,
    agent_rules: AGENT_RULES,
    consent: {
      public_listing: consent.publicListing ? 'granted' : 'not_granted',
      ai_training: consent.aiTraining ? 'granted' : 'not_granted',
      declared_by: 'the person who exported this file',
      note: 'A written declaration only. pcb-readme has no collection service: nothing was uploaded or sent anywhere. The two consents are independent.',
    },
  };
}

export const passportJson = (p) => JSON.stringify(p, null, 2) + '\n';

const n = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : v);
const dash = (v) => (v === null || v === undefined || v === '' ? 'not recorded' : v);
const cell = (v) => String(v ?? '').replace(/\|/g, '\\|');

export function makeHardwareMd(p) {
  const L = [];
  const src = p.source;
  L.push(`# Hardware passport: ${p.project.title}`, '');
  L.push(`Machine-readable twin: [\`hardware.json\`](hardware.json). Every value below was extracted from the board file${p.schematic ? ' and the schematic files' : ''}. Nothing was inferred, and no AI model was used.`, '');
  L.push('## Project', '', '| | |', '| --- | --- |');
  L.push(`| Title | ${cell(p.project.title)} |`, `| Revision | ${cell(dash(p.project.revision))} |`, `| Company | ${cell(dash(p.project.company))} |`, `| Date in title block | ${cell(dash(p.project.date))} |`);
  if (p.project.description) L.push(`| Description (typed by the exporter) | ${cell(p.project.description)} |`);
  L.push('', '## Source', '', '| | |', '| --- | --- |');
  L.push(`| Board file | ${src.url ? `[${cell(src.file)}](${src.url})` : cell(dash(src.file))} |`);
  L.push(`| Repository | ${src.repository ? `<${src.repository}>` : 'not recorded'} |`);
  L.push(`| Licence | ${src.license ? (src.license.url ? `[${cell(src.license.name)}](${src.license.url})` : cell(src.license.name)) + ` (as stated by the ${src.license.stated_by})` : 'not declared. Check with the owner before reuse.'} |`);
  L.push(`| SHA-256 | ${src.sha256 ? '`' + src.sha256 + '`' : 'not recorded'} |`, src.format === 'eagle' ? `| File format | Eagle ${dash(src.format_version)} (XML) |` : `| KiCad format version | ${dash(src.kicad_format_version)} |`);
  if (src.reader_notes && src.reader_notes.length) { L.push('', 'Notes from the reader:', ''); for (const x of src.reader_notes) L.push(`- ${x}`); }
  const b = p.board;
  L.push('', '## Board', '', '| | |', '| --- | --- |');
  L.push(`| Size | ${b.size_mm.width} × ${b.size_mm.height} mm (${b.size_mm.basis}) |`, `| Thickness | ${b.thickness_mm ? b.thickness_mm + ' mm' : 'not recorded'} |`, `| Copper layers | ${b.copper_layer_count} |`);
  L.push('', '### Copper layers', '', '| Layer | Type | Track segments | Track length | Zone fills |', '| --- | --- | ---: | ---: | ---: |');
  for (const l of b.layers) L.push(`| ${l.name} | ${dash(l.type)} | ${n(l.track_segments)} | ${n(l.track_length_mm)} mm | ${n(l.zone_fills)} |`);
  L.push('', '## Tracks and vias', '', '| | |', '| --- | --- |');
  L.push(`| Track segments | ${n(p.tracks.segments)} |`, `| Track length | ${n(p.tracks.length_mm)} mm (${p.tracks.length_basis.toLowerCase()}) |`, `| Narrowest track | ${p.tracks.narrowest_mm ? p.tracks.narrowest_mm + ' mm' : 'not recorded'} |`, `| Vias | ${n(p.vias.count)} |`);
  if (p.vias.by_size.length) {
    L.push('', '| Via diameter | Drill | Count |', '| ---: | ---: | ---: |');
    for (const v of p.vias.by_size) L.push(`| ${v.diameter_mm === null ? 'not in the file' : v.diameter_mm + ' mm'} | ${v.drill_mm} mm | ${n(v.count)} |`);
  }
  L.push('', '## Nets', '', `${n(p.nets.declared)} nets are declared in the file and ${n(p.nets.with_pads)} connect at least one pad. Net names are the designer's labels. They are not verified functions.`, '');
  const top = p.nets.items.slice(0, 15);
  if (top.length) {
    L.push('| Net | Pads |', '| --- | ---: |');
    for (const t of top) L.push(`| ${cell(t.name)} | ${t.pad_count} |`);
    if (p.nets.items.length > top.length) L.push('', `The ${n(p.nets.items.length - top.length)} other nets, and every pad on each net, are in \`hardware.json\`.`);
  }
  const c = p.components;
  L.push('', '## Components', '', `${n(c.count)} components: ${n(c.smd)} surface-mount and ${n(c.through_hole)} through-hole, ${n(c.front)} on the front and ${n(c.back)} on the back, ${n(c.pads)} pads in total.`, '');
  const sch = p.schematic;
  if (sch) {
    L.push('| Qty | Value | Footprint | Part number in the schematic | References |', '| ---: | --- | --- | --- | --- |');
    for (const r of p.bom) L.push(`| ${r.qty} | ${cell(dash(r.value))} | ${cell(dash(r.footprint))} | ${cell((r.mpns || []).map((m) => m.value).join(', ') || 'none typed')} | ${cell(r.refs.join(', '))} |`);
  } else {
    L.push('| Qty | Value | Footprint | References |', '| ---: | --- | --- | --- |');
    for (const r of p.bom) L.push(`| ${r.qty} | ${cell(dash(r.value))} | ${cell(dash(r.footprint))} | ${cell(r.refs.join(', '))} |`);
  }
  if (sch) {
    const x = sch.cross_check;
    const list = (a) => (a.length ? cell(a.slice(0, 20).join(', ')) + (a.length > 20 ? ` and ${a.length - 20} more` : '') : 'none');
    L.push('', '## Schematic', '', `Read from ${sch.files.filter((f) => f.reached).length} schematic file(s), starting at \`${cell(sch.root)}\`. ${sch.wiring ? 'Sheet names, the fields typed into symbols and the wiring were read.' : 'Only sheet names and the fields typed into symbols were read. The wiring of the schematic was not.'}`, '');
    L.push('| | |', '| --- | --- |');
    L.push(`| Sheets | ${cell(sch.sheets.map((s) => s.name + (s.found ? '' : ' (file not given)')).join(', '))} |`);
    L.push(`| Placed symbols | ${n(sch.placed_symbols)}, of which ${n(sch.power_symbols)} are power or flag symbols |`, `| Components | ${n(sch.components.count)} |`);
    L.push(`| With a manufacturer part number typed in | ${n(sch.components.with_mpn)} |`);
    L.push(`| Fields the designer used | ${cell(sch.fields_seen.slice(0, 12).map((f) => `${f.name} (${f.count})`).join(', ') || 'none')} |`);
    L.push('', '### Board against schematic', '', x.basis, '', '| | |', '| --- | --- |');
    L.push(`| Matched by reference | ${n(x.matched)} |`, `| On the board, not in the schematic | ${list(x.on_board_not_in_schematic)} |`, `| In the schematic, not on the board | ${list(x.in_schematic_not_on_board)} |`);
    L.push(`| Value text differs | ${x.value_differs.length ? cell(x.value_differs.slice(0, 12).map((d) => `${d.ref}: "${d.board}" on the board, "${d.schematic}" in the schematic`).join('; ')) + (x.value_differs.length > 12 ? ` and ${x.value_differs.length - 12} more` : '') : 'none'} |`);
    L.push(`| Footprint differs | ${x.footprint_differs.length ? cell(x.footprint_differs.slice(0, 8).map((d) => d.ref).join(', ')) + (x.footprint_differs.length > 8 ? ` and ${x.footprint_differs.length - 8} more` : '') : 'none'} |`);
    L.push('', 'A difference is reported as written in the two files. It is not a judgement about which is right.');
    if (sch.wiring) {
      const w = sch.wiring, c = w.board_mapping.counts;
      L.push('', '### Schematic wiring against the board', '', w.board_mapping.basis, '', '| | |', '| --- | --- |');
      L.push(`| Schematic nets | ${n(w.nets.length)} |`, `| The same pads on one board net | ${n(c.same)} |`, `| Split over several board nets | ${n(c.split)} |`, `| Merged with another schematic net on the board | ${n(c.merged)} |`, `| Other difference | ${n(c.differs)} |`, `| No pin on the board | ${n(c['not-on-board'])} |`);
      if (w.not_read.buses) L.push('', `${n(w.not_read.buses)} buses were not read. A net carried only by a bus shows as split.`);
      L.push('', w.rule);
    }
  }
  L.push('', '## Not in this file', '', sch ? 'The board and schematic files that were read do not contain the following. Do not assume them.' : 'A board file does not contain the following. Do not assume them.', '');
  for (const x of p.not_in_this_file) L.push(`- ${x}`);
  L.push('', '## Consent declared by the exporter', '', '| | |', '| --- | --- |');
  L.push(`| Listing this board in a public gallery | ${p.consent.public_listing.replace('_', ' ')} |`, `| Use of this board's data for AI training | ${p.consent.ai_training.replace('_', ' ')} |`);
  L.push('', p.consent.note, '', '---', '', `Generated by [pcb-readme](https://github.com/soaviz/pcb-readme) ${p.generated.tool_version} on ${p.generated.at.slice(0, 10)}. Passport format ${p.passport_version}.`, '');
  return L.join('\n');
}

export function makeAgentsMd(p) {
  const L = [];
  const b = p.board, c = p.components;
  L.push('# AGENTS.md', '');
  L.push(`Instructions for AI agents working on **${p.project.title}**, a hardware project. Read this before you answer a question about the board or change anything.`, '');
  L.push('## Where the facts are', '');
  L.push('- [`hardware.json`](hardware.json): the board, extracted from the KiCad board file. Components with positions, nets with the pads on each, copper layers, tracks, vias, the bill of materials and the source of the file.');
  L.push('- [`HARDWARE.md`](HARDWARE.md): the same facts for people.');
  if (p.schematic) L.push(`- The \`schematic\` section of \`hardware.json\`: sheet names and the fields the designer typed into ${n(p.schematic.components.count)} schematic symbols, including manufacturer part numbers where a field holds one. ${p.schematic.wiring ? `The wiring was read: \`schematic.wiring.nets\` lists ${n(p.schematic.wiring.nets.length)} schematic nets as pins, and \`schematic.wiring.board_mapping\` says where they differ from the board.` : 'The wiring of the schematic was not read.'}`);
  L.push(`- Source board file: ${p.source.url ? `<${p.source.url}>` : dash(p.source.file)}${p.source.sha256 ? ` (sha256 \`${p.source.sha256.slice(0, 16)}…\`)` : ''}.`, '');
  L.push('## The board in one paragraph', '');
  L.push(`${b.copper_layer_count}-layer board, ${b.size_mm.width} × ${b.size_mm.height} mm. ${n(c.count)} components (${n(c.smd)} surface-mount, ${n(c.through_hole)} through-hole), ${n(p.nets.declared)} nets, ${n(p.vias.count)} vias, ${n(p.tracks.length_mm)} mm of routed track. These numbers were computed from the file, not estimated.`, '');
  L.push('## Rules', '');
  p.agent_rules.forEach((r, i) => L.push(`${i + 1}. ${r}`));
  L.push('', '## What you cannot know from these files', '', 'The board file does not record the following. If a task needs one of them, say so and ask for the schematic, the datasheet or the designer.', '');
  for (const x of p.not_in_this_file) L.push(`- ${x}`);
  L.push('', '## How to look something up', '');
  L.push('- Which pads share a net: `nets.items[].pads` in hardware.json, written as `REF.PAD`.');
  L.push('- Where a part sits: `components.items[]` gives `x_mm`, `y_mm`, `rotation_deg` and `side`.');
  L.push('- How many of a part: `bom[]`, grouped by value and footprint.');
  L.push('- Whether the passport is current: compare `source.sha256` with the board file.', '');
  L.push('## Licence and consent', '');
  L.push(`- Licence of the design: ${p.source.license ? `${p.source.license.name}, as stated by the ${p.source.license.stated_by}` : 'not declared. Do not assume the design may be reused'}.`);
  L.push(`- Public gallery listing: ${p.consent.public_listing.replace('_', ' ')}. Use for AI training: ${p.consent.ai_training.replace('_', ' ')}. These are two separate declarations by the exporter.`, '');
  L.push('---', '', `Generated by [pcb-readme](https://github.com/soaviz/pcb-readme) ${p.generated.tool_version}. Regenerate it when the board changes.`, '');
  return L.join('\n');
}

// Upgrades a passport read from disk to version 0.3 without the design files. Only fields that 0.2 and 0.3
// added are filled, with null or an empty value meaning "not read"; nothing is computed or guessed. The
// result says it was migrated. A 0.3 passport is returned unchanged.
export function migratePassport(p, to = '0.3') {
  if (!p || typeof p !== 'object' || !p.passport_version) throw new Error('This is not a hardware passport (no passport_version).');
  if (to !== '0.3') throw new Error('Passports can be migrated to 0.3 only.');
  const from = String(p.passport_version);
  if (from === '0.3') return p;
  if (!['0.1', '0.2'].includes(from)) throw new Error(`Unknown passport version ${from}. This tool reads ${PASSPORT_VERSIONS.join(', ')}.`);
  const out = JSON.parse(JSON.stringify(p));
  if (from === '0.1') {
    out.source = { license_in_file: null, format: 'kicad', format_version: out.source && out.source.kicad_format_version || null, reader_notes: [], ...out.source };
    if (!('schematic' in out)) out.schematic = null;
  }
  if (out.schematic && !('wiring' in out.schematic)) out.schematic.wiring = null;
  out.$schema = schemaUrlFor('0.3');
  out.passport_version = '0.3';
  out.migration = { from, to: '0.3', note: `Upgraded from ${from} by pcb-readme ${VERSION} without reading the design files. Fields added after ${from} are null where they would need those files.` };
  return out;
}
