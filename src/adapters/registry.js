// EDA adapter registry. What pcb-readme can exchange with each design tool, and how sure we are.
// An adapter is listed with verification "verified" only when its formats were read in tests on files the
// tool wrote. Nothing here calls a vendor API: no API is integrated, and none is claimed.
export const ADAPTER_SCHEMA_VERSION = '0.1';

export const ADAPTERS = [
  {
    id: 'kicad', name: 'KiCad',
    import: [
      { format: '.kicad_pcb', what: 'board: footprints, pads, tracks, arcs, vias, zones, outline, nets', status: 'verified', evidence: 'KiCad 5 to 9 boards in tests and in docs/KICAD_VERSIONS.md' },
      { format: '.kicad_sch', what: 'schematic: sheets, symbol fields, wiring as nets', status: 'verified', evidence: 'Fixtures and two real projects (KiCad 6 and 7 files), docs/HARDWARE_CONTEXT.md' },
      { format: 'DRC/ERC report JSON (drc.v1, erc.v1)', what: 'imported findings', status: 'verified', evidence: 'Six reports written by KiCad 9 and 10 read locally; structure from KiCad\'s published schemas' },
      { format: 'position file CSV (Ref, Val, Package, PosX, PosY, Rot, Side)', what: 'placement result', status: 'format-documented', evidence: 'Column names as KiCad writes them; no file written by KiCad is in the tests. Axis and origin are stated by the user' },
    ],
    export: [{ format: 'hardware.json, HARDWARE.md, AGENTS.md, ai-context.json', what: 'context files', status: 'verified' }],
    authentication: 'none (local files)', api: 'none used', limitations: ['Buses in schematics are not read', '.kicad_pro and .kicad_dru are accepted by the cloud upload check but not interpreted'],
  },
  {
    id: 'eagle', name: 'Autodesk Eagle',
    import: [{ format: '.brd (XML, Eagle 6+)', what: 'board without pours and text', status: 'verified', evidence: 'test/fixtures/eagle-mini.brd, docs/EAGLE.md' }],
    export: [], authentication: 'none (local files)', api: 'none used', limitations: ['Pours and text not read', 'Design-rule sizes reported as unknown'],
  },
  {
    id: 'modi-factory', name: 'MODI Factory',
    import: [{ format: 'generic placement CSV', what: 'placement result, if the tool can export one', status: 'unverified', evidence: 'No export format of this tool has been checked. Use the generic placement import with a file the tool exports, and check the axis and origin' }],
    export: [{ format: 'design-intent.json, hardware.json', what: 'context a placement engine could read', status: 'unverified', evidence: 'No documented input format of this tool has been checked' }],
    authentication: 'not applicable', api: 'none verified; no integration exists', limitations: ['No direct integration. File-based only, and only once an export format is confirmed'],
  },
  {
    id: 'altium', name: 'Altium Designer',
    import: [], export: [], authentication: 'not applicable', api: 'none verified',
    limitations: ['Altium files are not read. Manual route: export the board in a format listed above, if the tool offers one, and check the result'],
  },
  {
    id: 'easyeda', name: 'EasyEDA',
    import: [], export: [], authentication: 'not applicable', api: 'none verified',
    limitations: ['EasyEDA files are not read. Manual route as for Altium'],
  },
  {
    id: 'generic-placement', name: 'Any placement engine (generic)',
    import: [{ format: 'CSV with Ref, X, Y, Rotation, Side (or KiCad position-file column names)', what: 'new positions applied to a copy of the board, then compared with the original', status: 'verified', evidence: 'Round trip on the bundled boards in test/adapters.test.js' }],
    export: [{ format: 'same CSV', what: 'current positions', status: 'verified', evidence: 'test/adapters.test.js' }],
    authentication: 'none (local files)', api: 'none', limitations: ['Tracks are not moved: after an import the routed figures describe the old copper, so the comparison relies on placement estimates'],
  },
];

export const getAdapter = (id) => ADAPTERS.find((a) => a.id === id) || null;

// Structure every adapter entry must have. Used by the tests so a new entry cannot skip a field.
export function validateAdapter(a) {
  const errors = [];
  for (const k of ['id', 'name', 'import', 'export', 'authentication', 'api', 'limitations']) if (!(k in a)) errors.push(`${a.id || '?'}: missing ${k}`);
  for (const io of [...(a.import || []), ...(a.export || [])]) {
    if (!['verified', 'format-documented', 'unverified'].includes(io.status)) errors.push(`${a.id}: status "${io.status}"`);
    if (io.status === 'verified' && !io.evidence && a.import.includes(io)) errors.push(`${a.id}: a verified import needs evidence`);
  }
  return errors;
}
