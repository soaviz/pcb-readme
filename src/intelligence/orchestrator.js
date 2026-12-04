// Hardware intelligence orchestrator. One object per loaded board and its companion files that builds, once and
// only when asked, everything the workspace panels share: the board model, the passport, the evidence
// registry, the knowledge graph, source coverage, analytics, the review, the comparison, the AI context and
// the query console. Panels never parse a file themselves, so every panel shows the same numbers.
// Pure JavaScript with no DOM, file system or network: it runs in the browser and in Node.
import { buildModel } from './board-adapter.js';
import { createEvidenceRegistry } from './evidence-registry.js';
import { buildKnowledgeGraph, addCopperTrace } from './knowledge-graph.js';
import { sourceCoverage } from './capabilities.js';
import { componentAnalytics, routingAnalytics, viaAnalytics, regionAnalytics } from './analytics.js';
import { createQueryDispatcher } from './query-dispatcher.js';
import { makePassport } from '../passport.js';
import { readSchematicNets, mapSchematicToBoard } from '../schematic-nets.js';
import { evaluateIntent } from '../intent/intent.js';
import { makeReview } from '../review/review.js';
import { compareCandidates, comparisonJson, candidateSource, netFigures } from '../review/compare.js';
import { buildContext } from '../agent/context.js';
import { createContextTools } from '../agent/tools.js';
import { sha256Hex } from '../hash.js';

/**
 * @param input {
 *   board, text, source { file, sha256, ... }, consent?, schematic?, schematicFiles?, schematicTexts? [{name,text}],
 *   intent?, intentText?, intentFile?, reports? [readKicadReport], candidates? [{ board, source, label }], baseline?
 * }
 */
export function createIntelligence(input) {
  if (!input || !input.board) throw new Error('The intelligence workspace needs a parsed board.');
  const cache = new Map();
  const once = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
  const board = input.board;
  const source = once('source', () => ({ kind: 'local', ...(input.source || {}), file: (input.source && input.source.file) || 'board.kicad_pcb', sha256: (input.source && input.source.sha256) || (input.text ? sha256Hex(input.text) : null) }));

  const self = {
    input, board,
    get source() { return source; },
    get wiring() { return once('wiring', () => { if (!input.schematicTexts || !input.schematicTexts.length) return null; try { return readSchematicNets(input.schematicTexts); } catch { return null; } }); },
    get wiringMapping() { return once('wiringMapping', () => (self.wiring ? mapSchematicToBoard(self.wiring, board) : null)); },
    get passport() {
      return once('passport', () => makePassport(board, { source, consent: input.consent, titleFrom: input.titleFrom, schematic: input.schematic || undefined, schematicFiles: input.schematicFiles || undefined, wiring: self.wiring || undefined, wiringMapping: self.wiringMapping || undefined, passportVersion: self.wiring ? '0.3' : '0.2' }));
    },
    get model() { return once('model', () => buildModel(board, { source })); },
    get evidence() { return once('evidence', () => createEvidenceRegistry({ passport: self.passport, model: self.model, source })); },
    get intentReport() { return once('intent', () => { if (!input.intent) return null; try { return evaluateIntent(input.intent, board, { schematic: input.schematic || null, source, intentText: input.intentText || null }); } catch { return null; } }); },
    get review() { return once('review', () => makeReview(board, { source, schematic: input.schematic || null, wiring: self.wiring, reports: input.reports || [] })); },
    get comparisonRaw() {
      return once('comparisonRaw', () => {
        if (!input.candidates || !input.candidates.length) return null;
        const first = { board, source: candidateSource(input.text || '', { file: source.file, label: source.file }), label: source.file };
        return compareCandidates([first, ...input.candidates.map((c) => ({ board: c.board, source: c.source, label: c.label }))], { baseline: input.baseline || 0 });
      });
    },
    get comparison() { return once('comparison', () => (self.comparisonRaw ? JSON.parse(comparisonJson(self.comparisonRaw)) : null)); },
    get netFigures() { return once('netFigures', () => netFigures(board)); },
    get graph() {
      return once('graph', () => buildKnowledgeGraph(self.model, self.evidence, { passport: self.passport, wiring: self.wiring, wiringMapping: self.wiringMapping, intentReport: self.intentReport, intentFile: input.intentFile, reports: input.reports || [], comparison: self.comparisonRaw, baselineIsBoard: (input.baseline || 0) === 0 }));
    },
    get coverage() { return once('coverage', () => sourceCoverage({ model: self.model, passport: self.passport, schematic: input.schematic, wiring: self.wiring, wiringMapping: self.wiringMapping, intentReport: self.intentReport, reports: input.reports || [], comparison: self.comparison })); },
    get overview() {
      return once('overview', () => {
        const p = self.passport, m = self.model;
        const f = (id, value, cls, pointer, extra = {}) => ({ id, value, cls, pointer, ...extra });
        return [
          f('components', p.components.count, 'extracted', '/components/count', { target: 'evidence' }),
          f('nets', p.nets.with_pads, 'extracted', '/nets/with_pads', { target: 'nets' }),
          f('pads', p.components.pads, 'extracted', '/components/pads', { target: 'graph' }),
          f('vias', p.vias.count, 'extracted', '/vias/count', { target: 'analytics' }),
          f('copper_layers', p.board.copper_layer_count, 'extracted', '/board/copper_layer_count', { target: 'analytics' }),
          f('routed_length', p.tracks.length_mm, 'measured', '/tracks/length_mm', { unit: 'mm', target: 'analytics', method: p.tracks.length_basis }),
          f('board_size', p.board.size_mm, 'measured', '/board/size_mm', { unit: 'mm', target: 'analytics' }),
          f('footprint_diversity', new Set(m.components.map((c) => c.footprint).filter(Boolean)).size, 'extracted', '/components/items', { target: 'analytics', method: 'Distinct footprint names.' }),
          f('placement', { front: p.components.front, back: p.components.back }, 'extracted', '/components', { target: 'analytics' }),
        ];
      });
    },
    get analytics() {
      return once('analytics', () => ({ components: componentAnalytics(self.model), routing: routingAnalytics(self.model, { netFigures: self.netFigures }), vias: viaAnalytics(self.model) }));
    },
    region: (r) => regionAnalytics(self.model, r),
    traceInGraph: (net, fromRef) => addCopperTrace(self.graph, self.model, self.evidence, net, fromRef),
    get context() {
      return once('context', () => buildContext({ passport: self.passport, board, intentReport: self.intentReport, intentFile: input.intentFile, review: self.review, comparison: self.comparison }));
    },
    get tools() {
      return once('tools', () => createContextTools({ passport: self.passport, board, schematic: input.schematic || null, wiring: self.wiring, wiringMapping: self.wiringMapping, intentReport: self.intentReport, intentFile: input.intentFile, comparison: self.comparisonRaw, reports: input.reports || [], review: self.review }));
    },
    get query() {
      return once('query', () => createQueryDispatcher(self.tools, { schematic: !!input.schematic, intent: !!self.intentReport, comparison: !!self.comparisonRaw, drc: (input.reports || []).some((r) => r.kind === 'drc'), erc: (input.reports || []).some((r) => r.kind === 'erc') }, { passport: self.passport }));
    },
  };
  return self;
}
