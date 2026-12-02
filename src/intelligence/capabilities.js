// Source coverage: which inputs pcb-readme can read, which of them are loaded for this board, and what the
// loaded files actually contain. This replaces any overall "score": it says what can be analysed and what not.
export const COVERAGE_STATUS = ['available', 'partial', 'not_imported', 'unavailable', 'not_applicable', 'unsupported'];

/**
 * @param o { model, passport, schematic, wiring, wiringMapping, intentReport, reports, comparison }
 */
export function sourceCoverage(o) {
  const { model } = o;
  const b = model.board, cap = model.capabilities;
  const rows = [];
  const row = (id, status, detail, cls = 'extracted') => rows.push({ id, status, detail, cls });
  const tracks = b.segs.length + b.arcs.length;
  row('pcb_geometry', cap.outline ? 'available' : 'partial', cap.outline ? `${model.components.length} components, ${tracks} track pieces, ${b.vias.length} vias, board outline drawn.` : 'No board outline in the file; the extent is taken from the drawn items.');
  row('pad_nets', cap.netMembership ? 'available' : 'unavailable', cap.netMembership ? `${model.nets.length} nets named on pads.` : 'Pads carry no net names.');
  row('track_nets', !tracks ? 'not_applicable' : cap.trackNets ? 'available' : 'unavailable', !tracks ? 'No tracks are drawn.' : cap.trackNets ? 'Tracks name their nets.' : 'Tracks carry no net names.');
  const known = model.vias.filter((v) => v.span.known).length;
  row('via_spans', !b.vias.length ? 'not_applicable' : known === b.vias.length ? 'available' : known ? 'partial' : 'unavailable', b.vias.length ? `${known} of ${b.vias.length} vias name both end layers.` : 'No vias.');
  const withUuid = model.components.filter((c) => c.uuid).length;
  row('source_ids', withUuid === model.components.length && withUuid ? 'available' : withUuid ? 'partial' : 'unavailable', `${withUuid} of ${model.components.length} footprints have a uuid.`);
  const dup = model.components.filter((c) => c.refStatus === 'duplicate').length;
  row('unique_references', dup ? 'partial' : 'available', dup ? `${dup} footprints share a reference with another.` : 'Every reference is unique.');
  row('file_hash', o.passport?.source?.sha256 ? 'available' : 'partial', o.passport?.source?.sha256 ? 'SHA-256 of the board file. It identifies the bytes; it does not certify the design.' : 'The SHA-256 is still being computed or could not be computed.', 'measured');
  row('schematic_fields', o.schematic ? 'available' : 'not_imported', o.schematic ? `${o.schematic.components.length} schematic symbols read for fields and sheets.` : 'Add the .kicad_sch files to read symbol fields.');
  if (o.wiring) {
    const c = o.wiringMapping ? o.wiringMapping.counts : null;
    row('schematic_wiring', c && (c.split || c.merged || c.differs) ? 'partial' : 'available', c ? `${o.wiring.nets.length} schematic nets: ${c.same} the same on the board, ${c.split} split, ${c.merged} merged, ${c.differs} differ, ${c['not-on-board']} not on the board. Buses are not read.` : `${o.wiring.nets.length} schematic nets read.`);
  } else row('schematic_wiring', 'not_imported', o.schematic ? 'Symbol fields were read; the wiring needs every sheet file of the project.' : 'Add the .kicad_sch files to read the wiring.');
  row('design_intent', o.intentReport ? 'available' : 'not_imported', o.intentReport ? `${o.intentReport.results.length} requirements checked.` : 'Write or load design-intent.json.', 'requirement');
  for (const kind of ['drc', 'erc']) {
    const r = (o.reports || []).find((x) => x.kind === kind);
    row(`${kind}_report`, r ? 'available' : 'not_imported', r ? `${r.tool} ${r.kicad_version}: ${r.counts.errors} errors, ${r.counts.warnings} warnings, as written by KiCad.` : `Write one with kicad-cli (${kind === 'drc' ? 'pcb drc' : 'sch erc'} --format json) and import it. pcb-readme does not run a ${kind.toUpperCase()}.`, 'imported');
  }
  row('revisions', o.comparison ? 'available' : 'not_imported', o.comparison ? `${o.comparison.candidates.length} candidates compared.` : 'Add another revision or candidate board to compare.', 'measured');
  row('component_function', 'unsupported', 'What a part is for is not written in these files.', 'unknown');
  row('electrical_simulation', 'unsupported', 'No voltage, current, signal integrity or thermal analysis is made.', 'unknown');
  row('manufacturability', 'unsupported', 'No fabrication or assembly readiness is judged. Imported KiCad reports are shown as written.', 'unknown');
  return rows;
}
