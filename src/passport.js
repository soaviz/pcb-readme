// Hardware Passport: a machine-readable description of a board (hardware.json),
// its human-readable twin (HARDWARE.md) and the rules an AI agent must follow (AGENTS.md).
// Every value comes from the board file or from what the exporter typed. Nothing is inferred.

import { VERSION, licenseInFile } from './core.js';

export const PASSPORT_VERSION = '0.1';
export const SCHEMA_URL = 'https://soaviz.github.io/pcb-readme/schema/hardware-passport-0.1.json';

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
 * @param meta   { source: {kind, file, url, repository, ref, license, sha256, bytes}, description, consent: {publicListing, aiTraining}, now }
 */
export function makePassport(board, meta = {}) {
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

  const viaSizes = new Map();
  for (const v of board.vias) {
    const key = `${r3(v.size)}/${r3(v.drill)}`;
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

  const consent = meta.consent || {};
  return {
    $schema: SCHEMA_URL,
    passport_version: PASSPORT_VERSION,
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
      kicad_format_version: board.version || null, kicad_generator: board.generator || null,
    },
    board: {
      size_mm: { width: s.width, height: s.height, basis: s.outline ? 'Edge.Cuts outline' : 'extent of copper (no outline found)' },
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
      by_size: [...viaSizes.entries()].map(([k, count]) => { const [d, h] = k.split('/').map(Number); return { diameter_mm: d, drill_mm: h, count }; }).sort((a, b) => b.count - a.count),
    },
    nets: { declared: s.nets, with_pads: nets.length, items: nets },
    components: { count: s.components, smd: s.smd, through_hole: s.tht, front: s.front, back: s.back, pads: s.pads, items },
    bom: board.bom.map((r) => ({ qty: r.qty, value: r.value || null, footprint: r.package || null, refs: r.refs })),
    not_in_this_file: NOT_IN_BOARD_FILE,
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
  L.push('Machine-readable twin: [`hardware.json`](hardware.json). Every value below was extracted from the board file. Nothing was inferred, and no AI model was used.', '');
  L.push('## Project', '', '| | |', '| --- | --- |');
  L.push(`| Title | ${cell(p.project.title)} |`, `| Revision | ${cell(dash(p.project.revision))} |`, `| Company | ${cell(dash(p.project.company))} |`, `| Date in title block | ${cell(dash(p.project.date))} |`);
  if (p.project.description) L.push(`| Description (typed by the exporter) | ${cell(p.project.description)} |`);
  L.push('', '## Source', '', '| | |', '| --- | --- |');
  L.push(`| Board file | ${src.url ? `[${cell(src.file)}](${src.url})` : cell(dash(src.file))} |`);
  L.push(`| Repository | ${src.repository ? `<${src.repository}>` : 'not recorded'} |`);
  L.push(`| Licence | ${src.license ? (src.license.url ? `[${cell(src.license.name)}](${src.license.url})` : cell(src.license.name)) + ` (as stated by the ${src.license.stated_by})` : 'not declared. Check with the owner before reuse.'} |`);
  L.push(`| SHA-256 | ${src.sha256 ? '`' + src.sha256 + '`' : 'not recorded'} |`, `| KiCad format version | ${dash(src.kicad_format_version)} |`);
  const b = p.board;
  L.push('', '## Board', '', '| | |', '| --- | --- |');
  L.push(`| Size | ${b.size_mm.width} × ${b.size_mm.height} mm (${b.size_mm.basis}) |`, `| Thickness | ${b.thickness_mm ? b.thickness_mm + ' mm' : 'not recorded'} |`, `| Copper layers | ${b.copper_layer_count} |`);
  L.push('', '### Copper layers', '', '| Layer | Type | Track segments | Track length | Zone fills |', '| --- | --- | ---: | ---: | ---: |');
  for (const l of b.layers) L.push(`| ${l.name} | ${dash(l.type)} | ${n(l.track_segments)} | ${n(l.track_length_mm)} mm | ${n(l.zone_fills)} |`);
  L.push('', '## Tracks and vias', '', '| | |', '| --- | --- |');
  L.push(`| Track segments | ${n(p.tracks.segments)} |`, `| Track length | ${n(p.tracks.length_mm)} mm (${p.tracks.length_basis.toLowerCase()}) |`, `| Narrowest track | ${p.tracks.narrowest_mm ? p.tracks.narrowest_mm + ' mm' : 'not recorded'} |`, `| Vias | ${n(p.vias.count)} |`);
  if (p.vias.by_size.length) {
    L.push('', '| Via diameter | Drill | Count |', '| ---: | ---: | ---: |');
    for (const v of p.vias.by_size) L.push(`| ${v.diameter_mm} mm | ${v.drill_mm} mm | ${n(v.count)} |`);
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
  L.push('| Qty | Value | Footprint | References |', '| ---: | --- | --- | --- |');
  for (const r of p.bom) L.push(`| ${r.qty} | ${cell(dash(r.value))} | ${cell(dash(r.footprint))} | ${cell(r.refs.join(', '))} |`);
  L.push('', '## Not in this file', '', 'A board file does not contain the following. Do not assume them.', '');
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
