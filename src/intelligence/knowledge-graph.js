// Hardware knowledge graph for one loaded board. Built on the board model (board-adapter.js) and its entity
// ids, so a selection made here is the same selection in the studio and the board view.
//
// Only relations that a file states are added, and every edge names the evidence record it rests on:
//   MEMBER_OF_NET      a pad's net token names the net (same net name; says nothing about drawn copper)
//   COPPER_CONNECTED   drawn copper joins two pads (measured by Net Trace, added on request per net)
//   MATCHES_SYMBOL     a schematic symbol has the same reference as one footprint
//   MAPS_TO_BOARD_NET  a schematic net holds exactly the pads of a board net
//   SUBJECT_OF_REQUIREMENT  a requirement in design-intent.json names the entity
// No edge claims electrical behaviour. Ids are scoped to this board: the same reference on two boards is two
// entities, and the multi-board Galaxy (galaxy.js) is a separate graph.
import { traceNet } from './net-trace.js';

export const NODE_TYPES = ['board', 'component', 'pad', 'net', 'layer', 'via', 'footprint', 'symbol', 'schematic_net', 'requirement', 'finding', 'revision'];
export const EDGE_TYPES = {
  HAS_COMPONENT: { cls: 'extracted', text: 'The footprint is in the board file.' },
  HAS_PAD: { cls: 'extracted', text: 'The pad belongs to the footprint.' },
  MEMBER_OF_NET: { cls: 'extracted', text: 'The pad carries this net name. Same net name only, not drawn copper.' },
  COPPER_CONNECTED: { cls: 'measured', text: 'Drawn copper joins the pad to the start of the trace (Net Trace).' },
  ON_LAYER: { cls: 'extracted', text: 'The pad has copper on this outer layer.' },
  SPANS_LAYER: { cls: 'extracted', text: 'The via joins this copper layer, as its end layers state.' },
  USES_FOOTPRINT: { cls: 'extracted', text: 'The component uses this footprint name.' },
  MATCHES_SYMBOL: { cls: 'extracted', text: 'A schematic symbol has the same reference as exactly one footprint.' },
  MAPS_TO_BOARD_NET: { cls: 'measured', text: 'The schematic net holds the same set of pads as the board net.' },
  SUBJECT_OF_REQUIREMENT: { cls: 'requirement', text: 'A requirement written by a person names this entity.' },
  LINKED_TO_REPORT: { cls: 'imported', text: 'A KiCad report names this item by uuid.' },
  CHANGED_IN_REVISION: { cls: 'measured', text: 'The comparison found a difference for this component in that candidate.' },
};

// Graph index with adjacency lists: neighbours() does not scan every edge.
export function createGraphIndex() {
  const nodes = new Map(), edges = new Map(), adj = new Map();
  return {
    addNode(node) {
      if (!node || !node.id) throw new Error('Missing entity ID');
      if (!NODE_TYPES.includes(node.type)) throw new Error(`Unknown node type "${node.type}"`);
      nodes.set(node.id, { ...node });
      if (!adj.has(node.id)) adj.set(node.id, new Set());
    },
    addEdge(edge) {
      if (!nodes.has(edge.source) || !nodes.has(edge.target)) throw new Error('Invalid graph endpoint');
      if (!EDGE_TYPES[edge.type]) throw new Error(`Unknown edge type "${edge.type}"`);
      if (!edge.evidenceId) throw new Error('Missing graph evidence');
      const key = JSON.stringify([edge.source, edge.type, edge.target, edge.evidenceId]);
      if (edges.has(key)) return;
      edges.set(key, { key, cls: EDGE_TYPES[edge.type].cls, ...edge });
      adj.get(edge.source).add(key); adj.get(edge.target).add(key);
    },
    getNode: (id) => nodes.get(id) ?? null,
    hasNode: (id) => nodes.has(id),
    getNodes: () => [...nodes.values()],
    getEdges: () => [...edges.values()],
    edgesOf: (id) => [...(adj.get(id) || [])].map((k) => edges.get(k)),
    neighbors(id) { return this.edgesOf(id); },
    get counts() { return { nodes: nodes.size, edges: edges.size }; },
  };
}

/**
 * @param model      buildModel(board)
 * @param evidence   createEvidenceRegistry(...) — relation evidence is added to it
 * @param o          { passport, wiring, wiringMapping, intentReport, reports, comparison, baselineIsBoard }
 */
export function buildKnowledgeGraph(model, evidence, o = {}) {
  const g = createGraphIndex();
  const board = model.board;
  const copper = board.copper || [];
  const ev = (rec) => (evidence.has(rec.id) ? evidence.get(rec.id) : evidence.add(rec)).id;
  const passport = o.passport || null;
  const netIndex = new Map((passport?.nets?.items || []).map((n, k) => [n.name, k]));

  const boardId = `board:${model.boardId}`;
  g.addNode({ id: boardId, type: 'board', label: board.title || 'board', cls: 'extracted' });
  for (const l of model.layers) if (l.copper !== false) g.addNode({ id: l.id, type: 'layer', label: l.name, cls: 'extracted' });
  for (const n of model.nets) g.addNode({ id: n.id, type: 'net', label: n.name, cls: 'extracted', pads: n.pads.length });

  const fpSeen = new Set();
  for (const c of model.components) {
    g.addNode({ id: c.id, type: 'component', label: c.ref || `#${c.index}`, cls: 'extracted', refStatus: c.refStatus, value: c.value, side: c.side });
    g.addEdge({ source: boardId, type: 'HAS_COMPONENT', target: c.id, evidenceId: ev({ id: `evidence:${c.id}:in-board`, entityId: c.id, classification: 'extracted', field: 'in_board', value: true, source: { jsonPointer: evidence.pointerOf(c.id) }, method: 'Footprint read from the board file.', ambiguity: evidence.statusOf(c.id) === 'ambiguous' ? 'ambiguous' : 'none' }) });
    if (c.footprint) {
      const fid = `footprint:${c.footprint}`;
      if (!fpSeen.has(fid)) { fpSeen.add(fid); g.addNode({ id: fid, type: 'footprint', label: c.footprint, cls: 'extracted' }); }
      g.addEdge({ source: c.id, type: 'USES_FOOTPRINT', target: fid, evidenceId: ev({ id: `evidence:${c.id}:footprint`, entityId: c.id, classification: 'extracted', field: 'footprint', value: c.footprint, expect: c.footprint, source: { jsonPointer: evidence.pointerOf(c.id) ? `${evidence.pointerOf(c.id)}/footprint` : null }, method: 'Read from the footprint in the board file.' }) });
    }
    const fp = board.footprints[c.index];
    fp.pads.forEach((p, j) => {
      const pid = `pad:${c.index}:${j}`;
      g.addNode({ id: pid, type: 'pad', label: `${c.ref || '#' + c.index}.${p.num ?? j}`, cls: 'extracted', component: c.id, number: p.num ?? null });
      g.addEdge({ source: c.id, type: 'HAS_PAD', target: pid, evidenceId: ev({ id: `evidence:${pid}:owner`, entityId: pid, classification: 'extracted', field: 'owner', value: c.ref, source: { document: 'board file', jsonPointer: null }, method: 'The pad is written inside the footprint.' }) });
      if (p.front || p.back) {
        const top = copper[0], bottom = copper[copper.length - 1];
        const on = [p.front && top, p.back && copper.length > 1 && bottom].filter((l) => l && g.hasNode(`layer:${l}`));
        if (on.length) {
          const eid = ev({ id: `evidence:${pid}:layers`, entityId: pid, classification: 'extracted', field: 'layers', value: on, source: { document: 'board file', jsonPointer: null }, method: 'The pad layers token.', limitations: ['Inner-layer copper of through-hole pads is not recorded per layer.'] });
          for (const l of on) g.addEdge({ source: pid, type: 'ON_LAYER', target: `layer:${l}`, evidenceId: eid });
        }
      }
      if (p.net && p.net !== '0' && g.hasNode(`net:${p.net}`)) {
        const k = netIndex.get(p.net);
        g.addEdge({ source: pid, type: 'MEMBER_OF_NET', target: `net:${p.net}`, evidenceId: ev({ id: `evidence:net:${p.net}:pads`, entityId: `net:${p.net}`, classification: 'extracted', field: 'pads', value: model.get(`net:${p.net}`).pads.length, source: { jsonPointer: k === undefined ? null : `/nets/items/${k}/pads` }, method: 'Pads whose net token names this net.', limitations: ['Same net name only. Whether drawn copper joins them is a separate, measured question (Net Trace).'] }) });
      }
    });
  }
  for (const v of model.vias) {
    g.addNode({ id: v.id, type: 'via', label: `via ${v.index + 1}`, cls: 'extracted', net: v.net });
    if (v.span.known) for (const l of v.span.layers) if (g.hasNode(`layer:${l}`)) g.addEdge({ source: v.id, type: 'SPANS_LAYER', target: `layer:${l}`, evidenceId: ev({ id: `evidence:${v.id}:span`, entityId: v.id, classification: 'extracted', field: 'layer_span', value: v.span.layers, source: { document: 'board file', jsonPointer: null }, method: 'The via layers token names both end layers; the layers between them follow the stack order.' }) });
    if (v.net && g.hasNode(`net:${v.net}`)) g.addEdge({ source: v.id, type: 'MEMBER_OF_NET', target: `net:${v.net}`, evidenceId: ev({ id: `evidence:${v.id}:net`, entityId: v.id, classification: 'extracted', field: 'net', value: v.net, source: { document: 'board file', jsonPointer: null }, method: 'The via net token.' }) });
  }

  // Schematic symbols, matched by reference only when the reference is unique on both sides.
  const symbols = passport?.schematic?.components?.items || [];
  if (symbols.length) {
    const byRef = new Map();
    for (const c of model.components) if (c.ref) byRef.set(c.ref, (byRef.get(c.ref) || []).concat(c));
    const symCount = new Map();
    for (const s of symbols) symCount.set(s.ref, (symCount.get(s.ref) || 0) + 1);
    symbols.forEach((s, k) => {
      const sid = `symbol:${s.ref}${symCount.get(s.ref) > 1 ? '#' + k : ''}`;
      g.addNode({ id: sid, type: 'symbol', label: s.ref, cls: 'extracted', value: s.value ?? null });
      const fps = byRef.get(s.ref) || [];
      if (fps.length === 1 && symCount.get(s.ref) === 1) g.addEdge({ source: fps[0].id, type: 'MATCHES_SYMBOL', target: sid, evidenceId: ev({ id: `evidence:${sid}:match`, entityId: sid, classification: 'extracted', field: 'reference', value: s.ref, expect: s.ref, source: { jsonPointer: `/schematic/components/items/${k}/ref` }, method: 'Same reference text in the schematic and the board file.' }) });
    });
  }
  if (o.wiring && o.wiringMapping) {
    o.wiring.nets.forEach((n, i) => {
      const sid = `schematic_net:${n.name || '#' + i}`;
      g.addNode({ id: sid, type: 'schematic_net', label: n.name || `unnamed ${i + 1}`, cls: 'extracted', pins: n.pins.length });
      const row = o.wiringMapping.nets[i];
      if (row && row.status === 'same' && g.hasNode(`net:${row.board[0]}`)) g.addEdge({ source: sid, type: 'MAPS_TO_BOARD_NET', target: `net:${row.board[0]}`, evidenceId: ev({ id: `evidence:${sid}:mapping`, entityId: sid, classification: 'measured', field: 'board_net', value: row.board[0], source: { document: 'schematic files', jsonPointer: null }, method: o.wiringMapping.basis }) });
    });
  }
  if (o.intentReport) {
    for (const r of o.intentReport.results) {
      const rid = `requirement:${r.id}`;
      g.addNode({ id: rid, type: 'requirement', label: r.id, cls: 'requirement', status: r.status, kind: r.kind });
      const p = r.params || {};
      const refs = [p.ref, p.a, p.b, ...(p.refs || [])].filter((x) => typeof x === 'string');
      const nets = [p.net, ...(p.nets || [])].filter((x) => typeof x === 'string');
      const eid = ev({ id: `evidence:${rid}`, entityId: rid, classification: 'requirement', field: r.kind, value: r.status, source: { document: 'design-intent.json', file: o.intentFile || null, sha256: o.intentReport.intent?.sha256 || null, jsonPointer: null }, method: 'Written by a person and checked against the files.', limitations: r.reason ? [r.reason] : [] });
      for (const ref of refs) for (const c of model.components.filter((x) => x.ref === ref)) g.addEdge({ source: c.id, type: 'SUBJECT_OF_REQUIREMENT', target: rid, evidenceId: eid });
      for (const net of nets) if (g.hasNode(`net:${net}`)) g.addEdge({ source: `net:${net}`, type: 'SUBJECT_OF_REQUIREMENT', target: rid, evidenceId: eid });
    }
  }
  for (const rep of o.reports || []) {
    if (rep.kind !== 'drc') continue;
    const uuids = new Map();
    model.components.forEach((c) => { if (c.uuid) uuids.set(c.uuid.toLowerCase(), c.id); });
    model.vias.forEach((v) => { if (v.uuid) uuids.set(v.uuid.toLowerCase(), v.id); });
    [...rep.violations, ...rep.unconnected_items, ...rep.schematic_parity].forEach((v, i) => {
      const hits = (v.items || []).map((it) => it.uuid && uuids.get(it.uuid.toLowerCase())).filter(Boolean);
      if (!hits.length) return;
      const fid = `finding:drc:${rep.sha256.slice(0, 8)}:${i}`;
      g.addNode({ id: fid, type: 'finding', label: v.type, cls: 'imported', severity: v.severity, description: v.description });
      const eid = ev({ id: `evidence:${fid}`, entityId: fid, classification: 'imported', field: v.type, value: v.severity, source: { document: 'DRC report', file: rep.file, sha256: rep.sha256, jsonPointer: null }, method: `Written by ${rep.tool} ${rep.kicad_version}. Not confirmed by pcb-readme.` });
      for (const id of new Set(hits)) g.addEdge({ source: id, type: 'LINKED_TO_REPORT', target: fid, evidenceId: eid });
    });
  }
  // Revisions: only when the comparison's baseline is this board, so component indexes refer to it.
  if (o.comparison && o.baselineIsBoard) {
    for (const d of o.comparison.diffs) {
      const rid = `revision:${d.to}`;
      g.addNode({ id: rid, type: 'revision', label: `${d.to}`, cls: 'measured' });
      const eid = ev({ id: `evidence:${rid}`, entityId: rid, classification: 'measured', field: 'diff', value: { changed: d.components.changed.length, removed: d.components.removed.length }, source: { document: 'comparison.json', jsonPointer: null }, method: 'Component pairing by uuid, then reference and footprint (compare.js).' });
      for (const c of d.components.changed) if (c.before_index !== undefined && g.hasNode(`component:${c.before_index}`)) g.addEdge({ source: `component:${c.before_index}`, type: 'CHANGED_IN_REVISION', target: rid, evidenceId: eid, changes: Object.keys(c.changes) });
    }
  }
  return g;
}

// Adds COPPER_CONNECTED edges for one net, measured along drawn copper from one component. Returns the trace.
export function addCopperTrace(g, model, evidence, netName, fromRef) {
  const t = traceNet(model.board, netName, fromRef);
  const start = model.components.find((c) => c.ref === fromRef && c.nets.includes(netName));
  if (!start) return t;
  const eid = evidence.add({ id: `evidence:net:${netName}:trace:${fromRef}`, entityId: `net:${netName}`, classification: 'measured', field: 'copper_reach', value: { pads: t.counts.pads, reached: t.counts.reachedPads }, unit: null, source: { document: 'board file', jsonPointer: null }, method: 'Net Trace: drawn tracks, arcs, vias, overlapping pads and stored zone fills, joined where copper outlines overlap.', limitations: ['Connectivity as drawn. No current, voltage, direction or timing.'] }).id;
  const padOf = new Map();
  model.components.forEach((c) => { const fp = model.board.footprints[c.index]; fp.pads.forEach((p, j) => { if (p.net === netName) padOf.set(`${c.ref}.${p.num}`, `pad:${c.index}:${j}`); }); });
  const unreached = new Set(t.unreached.pads.map((p) => `${p.ref}.${p.num}`));
  const startPad = [...padOf.entries()].find(([k]) => k.startsWith(fromRef + '.'));
  if (!startPad) return t;
  for (const [k, pid] of padOf) if (pid !== startPad[1] && !unreached.has(k) && g.hasNode(pid)) g.addEdge({ source: startPad[1], type: 'COPPER_CONNECTED', target: pid, evidenceId: eid });
  return t;
}

// The part of the graph around one node, for display and export. Capped so a large net does not flood the view.
export function egoGraph(g, id, { hops = 1, types = null, maxPerNode = 40 } = {}) {
  if (!g.hasNode(id)) return { center: id, nodes: [], edges: [], hidden: 0 };
  const keep = (n) => !types || types.has(n.type) || n.id === id;
  const nodes = new Map([[id, { ...g.getNode(id), hop: 0 }]]), edges = new Map();
  let frontier = [id], hidden = 0;
  for (let h = 1; h <= hops; h++) {
    const next = [];
    for (const nid of frontier) {
      let shown = 0;
      for (const e of g.edgesOf(nid)) {
        const other = e.source === nid ? e.target : e.source;
        const on = g.getNode(other);
        if (!keep(on)) continue;
        if (!nodes.has(other)) {
          if (shown >= maxPerNode) { hidden++; continue; }
          nodes.set(other, { ...on, hop: h }); next.push(other); shown++;
        }
        edges.set(e.key, e);
      }
    }
    frontier = next;
  }
  return { center: id, nodes: [...nodes.values()], edges: [...edges.values()].filter((e) => nodes.has(e.source) && nodes.has(e.target)), hidden };
}

// Subgraph with the evidence records its edges cite, ready to save as JSON.
export function exportSubgraph(sub, evidence, meta = {}) {
  const ids = [...new Set(sub.edges.map((e) => e.evidenceId))];
  return {
    kind: 'pcb-readme knowledge subgraph', version: '0.1', board: meta.board || null, center: sub.center,
    note: 'Every edge names the evidence record it rests on. Ids are scoped to this board file.',
    nodes: sub.nodes.map(({ hop, ...n }) => n), edges: sub.edges.map(({ key, ...e }) => e),
    evidence: ids.map((x) => evidence.get(x)).filter(Boolean),
  };
}
