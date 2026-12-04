// Live figures for the four intelligence sections of the landing page. Computed in this browser from the
// bundled pico-ice board (and its Rev2 for the comparison), with the same orchestrator the workspace uses.
// Nothing here is a screenshot or a prepared number: if the files cannot be read, the sections say so.
import { loadBoard } from './src/core.js';
import { createIntelligence } from './src/intelligence/orchestrator.js';
import { candidateSource } from './src/review/compare.js';
import { CONTEXT_TOOLS } from './src/agent/tools.js';
import { QUERY_TOOLS } from './src/query.js';

const W = {
  en: {
    graph: (g, c) => `Live: ${g.nodes.toLocaleString('en-US')} nodes and ${g.edges.toLocaleString('en-US')} relations; ${c.ref} has ${c.n} relations.`,
    evidence: (r) => `Live: ${r.ref} → hardware.json#${r.ptr}, value at pointer ${r.check === 'matches' ? 'matches' : r.check}.`,
    compare: (d) => `Live: Rev3 against Rev2: ${d.matched} parts paired, ${d.changed} changed, ${d.added} added, ${d.removed} removed; ${d.nets} nets with different pads.`,
    connect: (c, n) => `Live: ${c.facts.length} facts, ${c.measured.length} measured or estimated, ${c.unknowns.length} unknowns, ${c.interpretations.length} AI interpretations; ${n} read-only MCP tools.`,
    failed: 'The bundled board could not be read here.', working: 'Computing…',
  },
  ko: {
    graph: (g, c) => `실시간: 노드 ${g.nodes.toLocaleString('en-US')}개, 관계 ${g.edges.toLocaleString('en-US')}개. ${c.ref}의 관계 ${c.n}개.`,
    evidence: (r) => `실시간: ${r.ref} → hardware.json#${r.ptr}, 포인터 값 ${r.check === 'matches' ? '일치' : r.check}.`,
    compare: (d) => `실시간: Rev3와 Rev2 비교: 짝지은 부품 ${d.matched}, 변경 ${d.changed}, 추가 ${d.added}, 제거 ${d.removed}. 패드가 바뀐 넷 ${d.nets}.`,
    connect: (c, n) => `실시간: 사실 ${c.facts.length}, 측정·추정 ${c.measured.length}, 모름 ${c.unknowns.length}, AI 해석 ${c.interpretations.length}. 읽기 전용 MCP 도구 ${n}개.`,
    failed: '내장 보드를 여기서 읽지 못했습니다.', working: '계산 중…',
  },
};

export function mountLandingIntel({ file, vs, lang }) {
  const el = (id) => document.getElementById(id);
  let data = null, failed = false;
  const words = () => W[lang()] || W.en;
  function render() {
    const w = words();
    const set = (id, text, state) => { const e = el(id); if (e) { e.textContent = text; e.dataset.state = state; } };
    if (failed) { for (const id of ['intelLiveGraph', 'intelLiveEvidence', 'intelLiveCompare', 'intelLiveConnect']) set(id, w.failed, 'failed'); return; }
    if (!data) { for (const id of ['intelLiveGraph', 'intelLiveEvidence', 'intelLiveCompare', 'intelLiveConnect']) set(id, w.working, 'working'); return; }
    set('intelLiveGraph', w.graph(data.graph, data.centre), 'live');
    set('intelLiveEvidence', w.evidence(data.evidence), 'live');
    if (data.diff) set('intelLiveCompare', w.compare(data.diff), 'live');
    set('intelLiveConnect', w.connect(data.context, QUERY_TOOLS.length + CONTEXT_TOOLS.length), 'live');
  }
  (async () => {
    render();
    try {
      const [a, b] = await Promise.all([file, vs].map(async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(String(r.status)); return r.text(); }));
      const board = loadBoard(a, { filename: file.split('/').pop() }), other = loadBoard(b, { filename: vs.split('/').pop() });
      const I = createIntelligence({ board, text: a, source: { kind: 'bundled', file: file.split('/').pop() }, candidates: [{ board: other, source: candidateSource(b, { file: vs.split('/').pop(), label: 'Rev2' }), label: 'Rev2' }] });
      const big = [...I.model.components].sort((x, y) => y.pads - x.pads)[0];
      const refRec = I.evidence.forEntity(big.id).find((r) => r.field === 'reference');
      const d = I.comparisonRaw.diffs[0];
      data = {
        graph: I.graph.counts, centre: { ref: big.ref, n: I.graph.edgesOf(big.id).length },
        evidence: { ref: big.ref, ptr: refRec.source.jsonPointer, check: refRec.pointerCheck },
        diff: { matched: d.components.matched, changed: d.components.changed.length, added: d.components.added.length, removed: d.components.removed.length, nets: d.nets.membership_changed.length },
        context: I.context,
      };
    } catch { failed = true; }
    render();
  })();
  return { render };
}
