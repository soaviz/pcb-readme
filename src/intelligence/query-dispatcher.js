// Structured query console behind the workspace. It calls the same read-only tools as the MCP server
// (query.js and agent/tools.js), checks the arguments against each tool's input schema first, and wraps the
// answer as { status, result, evidence, limitations } without changing the tool's own answer.
// No eval, no Function, no file path, no command: a query names a tool from a fixed list and passes JSON.
const MAX_ARG_CHARS = 2000;

// What each context tool needs before it can answer. Tools not listed need only the board.
export const TOOL_REQUIRES = {
  get_schematic_context: { input: 'schematic', how: 'Add the .kicad_sch files (Validate → Preflight, or the passport panel).' },
  get_design_intent: { input: 'intent', how: 'Load or write design-intent.json in Validate → Design intent.' },
  compare_candidates: { input: 'comparison', how: 'Add a candidate board in Compare.' },
  compare_revisions: { input: 'comparison', how: 'Add a candidate board in Compare.' },
  get_drc_report: { input: 'drc', how: 'Import a KiCad DRC JSON report in Validate → Imported reports.' },
  get_erc_report: { input: 'erc', how: 'Import a KiCad ERC JSON report in Validate → Imported reports.' },
};

export function validateArgs(schema, args) {
  const errors = [];
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return ['Arguments must be a JSON object.'];
  if (JSON.stringify(args).length > MAX_ARG_CHARS) return [`Arguments are longer than ${MAX_ARG_CHARS} characters.`];
  const props = (schema && schema.properties) || {};
  for (const k of (schema && schema.required) || []) if (!(k in args) || args[k] === '' || args[k] === null) errors.push(`"${k}" is required.`);
  for (const [k, v] of Object.entries(args)) {
    const p = props[k];
    if (!p) { if (schema && schema.additionalProperties === false) errors.push(`"${k}" is not an argument of this tool.`); continue; }
    if (p.enum && !p.enum.includes(v)) errors.push(`"${k}" must be one of ${p.enum.join(', ')}.`);
    else if (p.type === 'string' && typeof v !== 'string') errors.push(`"${k}" must be text.`);
    else if (p.type === 'integer' && !Number.isInteger(v)) errors.push(`"${k}" must be a whole number.`);
    else if (p.type === 'integer' && p.minimum !== undefined && v < p.minimum) errors.push(`"${k}" must be at least ${p.minimum}.`);
  }
  return errors;
}

// Evidence pointers an answer can be checked against, derived from what the tool returned.
function evidenceOf(name, args, result, passport) {
  const out = [];
  const comps = passport?.components?.items || [], nets = passport?.nets?.items || [];
  if (name === 'get_component' && result && result.found) comps.forEach((c, i) => { if (c.ref === args.ref) out.push({ document: 'hardware.json', jsonPointer: `/components/items/${i}`, classification: 'extracted' }); });
  if ((name === 'get_net' && result && result.found !== false) || name === 'get_schematic_context' && args.net) { const i = nets.findIndex((n) => n.name === (args.name || args.net)); if (i >= 0) out.push({ document: 'hardware.json', jsonPointer: `/nets/items/${i}`, classification: 'extracted' }); }
  if (name === 'get_evidence' && result) out.push({ document: 'hardware.json', jsonPointer: result.pointer, classification: 'extracted' });
  if (name === 'trace_net' && result && result.class) out.push({ document: 'board file', jsonPointer: null, classification: result.class, method: result.method });
  if (result && typeof result.basis === 'string') for (const f of result.basis.split(/,\s*/)) if (/^[a-z_.]+$/.test(f)) out.push({ document: 'hardware.json', jsonPointer: '/' + f.replace(/\./g, '/'), classification: 'extracted' });
  return out;
}

/**
 * @param tools     createContextTools(...) result: { tools: [...definitions], call(name, args) }
 * @param available { schematic, intent, comparison, drc, erc } booleans
 */
export function createQueryDispatcher(tools, available = {}, { passport = null } = {}) {
  const defs = new Map(tools.tools.map((t) => [t.name, t]));
  const catalogue = tools.tools.map((t) => {
    const need = TOOL_REQUIRES[t.name];
    const ok = !need || !!available[need.input];
    return { name: t.name, description: t.description, inputSchema: t.inputSchema, available: ok, requires: ok ? null : need.how };
  });
  return {
    catalogue,
    execute(toolName, args = {}) {
      const def = defs.get(toolName);
      if (!def) return { status: 'error', error: 'Unsupported query', result: null, evidence: [], limitations: [] };
      const errors = validateArgs(def.inputSchema, args);
      if (errors.length) return { status: 'invalid', error: errors.join(' '), result: null, evidence: [], limitations: [] };
      const entry = catalogue.find((c) => c.name === toolName);
      if (!entry.available) return { status: 'unavailable', error: entry.requires, result: null, evidence: [], limitations: [] };
      let result;
      try { result = tools.call(toolName, args); } catch (e) { return { status: 'error', error: String(e.message || e), result: null, evidence: [], limitations: [] }; }
      const limitations = [...(result && Array.isArray(result.limits) ? result.limits : []), ...(result && Array.isArray(result.limitations) ? result.limitations : [])];
      const status = result && result.truncated ? 'truncated' : result && (result.found === false || result.available === false) ? 'not_found' : 'ok';
      return { status, result, evidence: evidenceOf(toolName, args, result, passport), limitations };
    },
  };
}
