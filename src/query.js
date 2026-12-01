// Questions an agent may ask of a hardware passport. Pure functions over hardware.json: no file access, no
// network, no model. Every answer names the passport fields it was read from and repeats the limits that
// apply, so that an agent cannot mistake a lookup for an analysis.

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true });
const has = (text, part) => String(text ?? '').toLowerCase().includes(String(part).toLowerCase());

export const QUERY_TOOLS = [
  { name: 'board_summary', description: 'Size, layers, counts, licence and source of the board, as recorded in the passport.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'get_component', description: 'One component by reference (for example U6): value, footprint, position, side, and the nets its pads are on.', inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Reference designator, for example U6' } }, required: ['ref'], additionalProperties: false } },
  { name: 'get_net', description: 'One net by name: every pad on it, grouped by component.', inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'Net name exactly as in the passport, for example GND or /SPI_CLK' } }, required: ['name'], additionalProperties: false } },
  { name: 'connected_components', description: 'Components that share a net with the given component, per net. Nets with more pads than max_net_pads are listed by name and size only.', inputSchema: { type: 'object', properties: { ref: { type: 'string' }, max_net_pads: { type: 'integer', minimum: 2, description: 'Default 12' } }, required: ['ref'], additionalProperties: false } },
  { name: 'find_components', description: 'Components filtered by value, footprint, reference prefix or side. Text filters match a part of the text, ignoring case.', inputSchema: { type: 'object', properties: { value: { type: 'string' }, footprint: { type: 'string' }, ref_prefix: { type: 'string' }, side: { enum: ['front', 'back'] } }, additionalProperties: false } },
  { name: 'list_nets', description: 'Net names with their pad counts, largest first. Optional filters: a part of the name, a minimum pad count.', inputSchema: { type: 'object', properties: { contains: { type: 'string' }, min_pads: { type: 'integer', minimum: 1 } }, additionalProperties: false } },
  { name: 'bom', description: 'Bill of materials grouped by value and footprint, as in the passport.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'limits', description: 'What this passport cannot tell you and the rules an agent must follow when using it. Read this before drawing conclusions.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
];

const CONNECTIVITY_NOTE = 'A shared net means the pads carry the same net name in the board file. It says nothing about signal direction, voltage, current or what the circuit does.';

export function createQuery(passport) {
  if (!passport || !passport.components || !passport.nets) throw new Error('This is not a hardware passport (hardware.json).');
  const items = passport.components.items || [];
  const nets = passport.nets.items || [];
  const sch = passport.schematic || null;
  const refCount = new Map();
  for (const c of items) if (c.ref) refCount.set(c.ref, (refCount.get(c.ref) || 0) + 1);
  // pad lists are written as "REF.pad"; a pad number may itself contain a dot, the reference may not end in one
  const split = (pad) => { const i = pad.indexOf('.'); return i < 0 ? [pad, ''] : [pad.slice(0, i), pad.slice(i + 1)]; };
  const netsOf = (ref) => {
    const out = [];
    for (const n of nets) {
      const pads = n.pads.filter((p) => split(p)[0] === ref).map((p) => split(p)[1]);
      if (pads.length) out.push({ net: n.name, pads: pads.sort(natural), net_pad_count: n.pad_count });
    }
    return out.sort((a, b) => natural(a.net, b.net));
  };
  const need = (v, name) => { if (typeof v !== 'string' || !v.trim()) throw new Error(`"${name}" is required`); return v.trim(); };
  const component = (ref) => {
    const found = items.filter((c) => c.ref === ref);
    if (!found.length) {
      const near = items.filter((c) => c.ref && c.ref.toLowerCase() === ref.toLowerCase()).map((c) => c.ref);
      return { found: false, ref, hint: near.length ? `References are case sensitive. Did you mean ${[...new Set(near)].join(', ')}?` : 'No component with this reference is in the passport.' };
    }
    return found;
  };

  const tools = {
    board_summary: () => ({
      title: passport.project.title, revision: passport.project.revision, company: passport.project.company,
      size_mm: passport.board.size_mm, thickness_mm: passport.board.thickness_mm, copper_layers: passport.board.layers.map((l) => l.name),
      components: passport.components.count, smd: passport.components.smd, through_hole: passport.components.through_hole,
      nets_with_pads: passport.nets.with_pads, vias: passport.vias.count, track_length_mm: passport.tracks.length_mm, narrowest_track_mm: passport.tracks.narrowest_mm,
      licence: passport.source.license ? `${passport.source.license.name} (as stated by the ${passport.source.license.stated_by})` : 'not declared',
      source: passport.source.url || passport.source.repository || passport.source.file,
      basis: 'project, board, components, nets, vias, tracks, source',
    }),
    get_component: ({ ref }) => {
      ref = need(ref, 'ref');
      const c = component(ref);
      if (!Array.isArray(c)) return c;
      return {
        found: true, ref, matches: c.length,
        ...(c.length > 1 ? { warning: `${c.length} components share the reference ${ref}. The nets below are the union of all of them.` } : {}),
        components: c, nets: netsOf(ref),
        ...(sch ? { schematic: sch.components.items.find((x) => x.ref === ref) || null } : {}),
        basis: sch ? 'components.items, nets.items, schematic.components.items' : 'components.items, nets.items',
        limits: [sch ? 'The function of the part and its pin names were not read. A part number is present only if the designer typed one into a schematic field.' : 'The function of the part, its pin names and its manufacturer part number are not in a board file.'],
      };
    },
    get_net: ({ name }) => {
      name = need(name, 'name');
      const n = nets.find((x) => x.name === name);
      if (!n) {
        const near = nets.filter((x) => has(x.name, name)).slice(0, 8).map((x) => x.name);
        return { found: false, name, hint: near.length ? `No net has exactly this name. Names containing it: ${near.join(', ')}` : 'No net with pads has this name. Nets without pads are not listed in the passport.' };
      }
      const by = new Map();
      for (const p of n.pads) { const [r, num] = split(p); if (!by.has(r)) by.set(r, []); by.get(r).push(num); }
      return {
        found: true, name: n.name, pad_count: n.pad_count,
        components: [...by.entries()].map(([ref, pads]) => ({ ref, pads: pads.sort(natural), value: (items.find((c) => c.ref === ref) || {}).value ?? null })).sort((a, b) => natural(a.ref, b.ref)),
        basis: 'nets.items', limits: [CONNECTIVITY_NOTE],
      };
    },
    connected_components: ({ ref, max_net_pads = 12 }) => {
      ref = need(ref, 'ref');
      const c = component(ref);
      if (!Array.isArray(c)) return c;
      const shared = [], large = [];
      for (const own of netsOf(ref)) {
        const n = nets.find((x) => x.name === own.net);
        if (n.pad_count > max_net_pads) { large.push({ net: n.name, pad_count: n.pad_count }); continue; }
        const others = [...new Set(n.pads.map((p) => split(p)[0]).filter((r) => r !== ref))].sort(natural);
        shared.push({ net: n.name, own_pads: own.pads, components: others });
      }
      return {
        found: true, ref, ...(c.length > 1 ? { warning: `${c.length} components share the reference ${ref}.` } : {}),
        shared_nets: shared, nets_not_expanded: large, max_net_pads,
        basis: 'nets.items', limits: [CONNECTIVITY_NOTE, 'Large nets such as ground and power are not expanded. Use get_net to list one.'],
      };
    },
    find_components: ({ value, footprint, ref_prefix, side } = {}) => {
      if (value == null && footprint == null && ref_prefix == null && side == null) throw new Error('Give at least one of: value, footprint, ref_prefix, side');
      const out = items.filter((c) => (value == null || has(c.value, value)) && (footprint == null || has(c.footprint, footprint))
        && (ref_prefix == null || String(c.ref || '').startsWith(ref_prefix)) && (side == null || c.side === side));
      return { count: out.length, components: out, basis: 'components.items', limits: ['Values and footprint names are text typed by the designer. Equal text does not prove equal parts.'] };
    },
    list_nets: ({ contains, min_pads = 1 } = {}) => {
      const out = nets.filter((n) => n.pad_count >= min_pads && (contains == null || has(n.name, contains))).map((n) => ({ name: n.name, pad_count: n.pad_count }));
      return { count: out.length, declared_in_file: passport.nets.declared, nets: out, basis: 'nets.items', limits: ['Only nets with at least one pad are listed.'] };
    },
    bom: () => ({ lines: passport.bom.length, items: passport.bom, basis: 'bom', limits: ['Grouped by value and footprint text. No manufacturer part numbers: a board file does not hold them.'] }),
    limits: () => ({
      not_in_this_file: passport.not_in_this_file, agent_rules: passport.agent_rules,
      method: passport.generated.method, passport_version: passport.passport_version,
      licence: passport.source.license ? { name: passport.source.license.name, stated_by: passport.source.license.stated_by } : { name: null, note: passport.source.license_note },
    }),
  };

  return {
    tools: QUERY_TOOLS,
    call(name, args = {}) {
      if (!Object.hasOwn(tools, name)) throw new Error(`Unknown question "${name}". Use one of: ${QUERY_TOOLS.map((t) => t.name).join(', ')}`);
      return tools[name](args || {});
    },
  };
}
