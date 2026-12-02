// Hardware evolution package: a local JSON file the person asks for, bundling the source manifest, the board
// metadata, revision comparisons, the design-intent result, imported reports and the evidence context.
// It is built on this device and only downloaded. Including the original board text is a separate choice,
// off by default. Permission to redistribute the design and consent to AI training are different questions:
// this package records neither as granted; it repeats what the passport's consent block says.
export const DATASET_VERSION = '0.1';

export function makeEvolutionPackage(I, { includeSource = false, now } = {}) {
  const p = I.passport;
  return {
    kind: 'pcb-readme hardware evolution package', package_version: DATASET_VERSION,
    generated: { at: now || new Date().toISOString(), tool: 'pcb-readme', method: 'Assembled on this device from the files that were open. No upload, no AI model.' },
    rights: {
      licence_of_design: p.source.license || null,
      consent: p.consent || null,
      note: 'Redistribution of a design depends on its licence. Use for AI training is a separate consent, recorded in the passport and never implied by this package.',
    },
    sources: I.context.sources,
    board: { title: p.project.title, revision: p.project.revision, size_mm: p.board.size_mm, copper_layers: p.board.copper_layer_count, components: p.components.count, nets: p.nets.with_pads, vias: p.vias.count },
    passport: p,
    comparison: I.comparison || null,
    design_intent: I.intentReport || null,
    imported_reports: (I.review.imported_reports || []),
    context: I.context,
    original_files: includeSource && I.input.text ? [{ role: 'board', file: I.source.file, sha256: I.source.sha256, text: I.input.text }] : [],
  };
}
