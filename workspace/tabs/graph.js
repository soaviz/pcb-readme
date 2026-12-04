// Knowledge graph: the neighbourhood of one entity, laid out in rings (the centre, then one hop, then two).
// The ring positions are an arrangement for reading and say nothing about where anything sits on the board.
// Every edge is listed with its type, class and evidence record.
import { NODE_TYPES, EDGE_TYPES, egoGraph, exportSubgraph } from '../../src/intelligence/knowledge-graph.js';
import { addWords } from '../i18n.js';

addWords({
  kgSearch: 'Find an entity', kgTypes: 'Node types', kgHops: 'Reach', kgHop1: 'neighbours', kgHop2: 'two steps', kgIsolate: 'Isolate component (its pads and their nets)',
  kgExport: 'Export subgraph (JSON)', kgEdges: 'Relations of the centre', kgType: 'Relation', kgOther: 'Other end', kgEvidence: 'Evidence', kgHidden: (n) => `${n} more not drawn; use a narrower filter.`,
  kgCounts: (c) => `Graph of this board: ${c.nodes} nodes, ${c.edges} relations.`, kgNode: 'Centre', kgEdgeLegend: 'Relations', kgLayoutNote: 'Rings show distance in the graph, not position on the board.',
  'nt.board': 'board', 'nt.component': 'component', 'nt.pad': 'pad', 'nt.net': 'net', 'nt.layer': 'layer', 'nt.via': 'via', 'nt.footprint': 'footprint', 'nt.symbol': 'schematic symbol', 'nt.schematic_net': 'schematic net', 'nt.requirement': 'requirement', 'nt.finding': 'report finding', 'nt.revision': 'revision',
}, {
  kgSearch: '항목 찾기', kgTypes: '노드 종류', kgHops: '범위', kgHop1: '이웃', kgHop2: '두 단계', kgIsolate: '부품만 분리 (패드와 그 넷)',
  kgExport: '부분 그래프 내보내기 (JSON)', kgEdges: '중심의 관계', kgType: '관계', kgOther: '상대', kgEvidence: '근거', kgHidden: (n) => `${n}개는 그리지 않았습니다. 필터를 좁히세요.`,
  kgCounts: (c) => `이 보드의 그래프: 노드 ${c.nodes}개, 관계 ${c.edges}개.`, kgNode: '중심', kgEdgeLegend: '관계', kgLayoutNote: '고리는 그래프 안의 거리이며 보드 위 위치가 아닙니다.',
  'nt.board': '보드', 'nt.component': '부품', 'nt.pad': '패드', 'nt.net': '넷', 'nt.layer': '레이어', 'nt.via': '비아', 'nt.footprint': '풋프린트', 'nt.symbol': '회로도 심볼', 'nt.schematic_net': '회로도 넷', 'nt.requirement': '요구사항', 'nt.finding': '리포트 항목', 'nt.revision': '리비전',
});

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attrs = {}) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const DEFAULT_TYPES = ['component', 'pad', 'net', 'layer', 'via', 'footprint', 'symbol', 'schematic_net', 'requirement', 'finding', 'revision'];

export function render({ h, button, t, badge, intel, store, select, ws, download, slug, board }) {
  const I = intel();
  const g = I.graph;
  const view = ws.graphView || (ws.graphView = { center: null, hops: 1, types: new Set(DEFAULT_TYPES), isolate: false });
  const sel = store.getState().entityId;
  if (sel && g.hasNode(sel)) view.center = sel;
  if (!view.center || !g.hasNode(view.center)) view.center = ([...I.model.components].sort((a, b) => b.pads - a.pads)[0] || {}).id || `board:${I.model.boardId}`;

  const svgBox = h('div', { class: 'kg-canvas', id: 'wsGraph' });
  const edgeBody = h('tbody'), hidden = h('p', { class: 'ws-note' }), centreLine = h('p', { class: 'kg-centre', id: 'wsGraphCentre' });
  const evOut = h('pre', { class: 'ws-pre kg-ev', id: 'wsGraphEvidence', hidden: true });
  let sub = null;

  function centreOn(id) {
    view.center = id;
    if (I.model.has(id)) select(id, 'graph'); else draw();
  }
  function draw() {
    const types = view.isolate ? new Set(['component', 'pad', 'net']) : view.types;
    sub = egoGraph(g, view.center, { hops: view.isolate ? 2 : view.hops, types, maxPerNode: view.hops === 2 ? 16 : 48 });
    if (view.isolate) { const c = view.center; sub.nodes = sub.nodes.filter((n) => n.id === c || n.type === 'pad' && n.component === c || n.type === 'net' && sub.edges.some((e) => e.target === n.id && sub.nodes.find((p) => p.id === e.source && p.component === c))); const keep = new Set(sub.nodes.map((n) => n.id)); sub.edges = sub.edges.filter((e) => keep.has(e.source) && keep.has(e.target)); }
    const W = 720, H = 560, cx = W / 2, cy = H / 2, R = [0, 150, 255];
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('tab.graph') });
    const pos = new Map(), ringCount = new Map();
    for (const n of sub.nodes) ringCount.set(n.hop, (ringCount.get(n.hop) || 0) + 1);
    for (let hop = 0; hop <= 2; hop++) {
      const ring = sub.nodes.filter((n) => n.hop === hop).sort((a, b) => a.type.localeCompare(b.type) || String(a.label).localeCompare(String(b.label), 'en', { numeric: true }));
      ring.forEach((n, i) => { const a = (i / Math.max(1, ring.length)) * Math.PI * 2 - Math.PI / 2; pos.set(n.id, [cx + Math.cos(a) * R[hop], cy + Math.sin(a) * R[hop]]); });
    }
    const ge = svgEl('g', { class: 'kg-edges' });
    for (const e of sub.edges) { const [x1, y1] = pos.get(e.source), [x2, y2] = pos.get(e.target); ge.append(svgEl('line', { x1, y1, x2, y2, class: `kg-e kg-e-${e.type}` })); }
    const gn = svgEl('g', { class: 'kg-nodes' });
    for (const n of sub.nodes) {
      const [x, y] = pos.get(n.id);
      const node = svgEl('g', { class: `kg-n kg-${n.type}${n.id === view.center ? ' kg-centre-node' : ''}${n.id === sel ? ' kg-sel' : ''}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, tabindex: '0', role: 'button', 'data-id': n.id });
      const title = svgEl('title'); title.textContent = `${t('nt.' + n.type)}: ${n.label}`; node.append(title);
      node.append(svgEl('circle', { r: n.hop === 0 ? 11 : n.type === 'pad' ? 4.5 : 7 }));
      // Labels sit outside the ring. In a crowded ring, pads are named on hover only.
      const ringSize = ringCount.get(n.hop) || 0;
      if (n.hop === 0 || (n.type !== 'pad' || ringSize <= 24) && (n.hop < 2 || sub.nodes.length < 60)) {
        const left = x < cx - 1;
        const tx = svgEl('text', { x: n.hop === 0 ? 14 : left ? -10 : 10, y: 4, 'text-anchor': left && n.hop ? 'end' : 'start' }); tx.textContent = String(n.label).slice(0, 28); node.append(tx);
      }
      node.addEventListener('click', () => centreOn(n.id));
      node.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); centreOn(n.id); } });
      gn.append(node);
    }
    svg.append(ge, gn);
    svgBox.replaceChildren(svg);
    const c = g.getNode(view.center);
    centreLine.replaceChildren(h('span', { text: `${t('kgNode')}: ` }), h('strong', { text: c.label }), h('span', { text: ` · ${t('nt.' + c.type)}` }));
    hidden.textContent = sub.hidden ? t('kgHidden', sub.hidden) : '';
    const rows = g.edgesOf(view.center).slice(0, 400).map((e) => {
      const other = g.getNode(e.source === view.center ? e.target : e.source);
      return h('tr', { dataset: { type: e.type } },
        h('td', {}, h('code', { text: e.type })), h('td', {}, h('button', { type: 'button', class: 'linkish', onclick: () => centreOn(other.id), text: `${other.label}` }), h('span', { class: 'ws-hash', text: ` ${t('nt.' + other.type)}` })),
        h('td', {}, badge(e.cls)), h('td', {}, h('button', { type: 'button', class: 'linkish', text: e.evidenceId.replace(/^evidence:/, ''), onclick: () => { evOut.hidden = false; evOut.textContent = JSON.stringify(I.evidence.get(e.evidenceId), null, 2); } })));
    });
    edgeBody.replaceChildren(...rows);
  }

  const search = h('input', { type: 'search', id: 'wsGraphSearch', placeholder: t('kgSearch'), 'aria-label': t('kgSearch'), autocomplete: 'off', list: 'wsGraphNames' });
  const names = h('datalist', { id: 'wsGraphNames' }, ...g.getNodes().filter((n) => ['component', 'net', 'footprint', 'layer'].includes(n.type)).slice(0, 2000).map((n) => h('option', { value: n.label })));
  search.addEventListener('change', () => { const q = search.value.trim(); const n = g.getNodes().find((x) => x.label === q && x.type !== 'pad') || g.getNodes().find((x) => String(x.label).toLowerCase() === q.toLowerCase()); if (n) centreOn(n.id); });
  const present = new Set(g.getNodes().map((n) => n.type));
  const typeBoxes = h('fieldset', { class: 'kg-types' }, h('legend', { text: t('kgTypes') }), ...NODE_TYPES.filter((x) => x !== 'board' && present.has(x)).map((x) => {
    const cb = h('input', { type: 'checkbox', checked: view.types.has(x) ? '' : null, dataset: { type: x } });
    cb.checked = view.types.has(x);
    cb.addEventListener('change', () => { cb.checked ? view.types.add(x) : view.types.delete(x); draw(); });
    return h('label', { class: `kg-type kg-${x}` }, cb, h('i'), h('span', { text: t('nt.' + x) }));
  }));
  const hops = h('select', { id: 'wsGraphHops', 'aria-label': t('kgHops') }, h('option', { value: '1', text: t('kgHop1') }), h('option', { value: '2', text: t('kgHop2') }));
  hops.value = String(view.hops); hops.addEventListener('change', () => { view.hops = Number(hops.value); draw(); });
  const iso = h('input', { type: 'checkbox', id: 'wsGraphIsolate' }); iso.checked = view.isolate;
  iso.addEventListener('change', () => { view.isolate = iso.checked; draw(); });
  const edgeTypes = [...new Set(g.getEdges().map((e) => e.type))];
  const legend = h('ul', { class: 'kg-legend' }, ...edgeTypes.map((x) => h('li', {}, h('i', { class: `kg-sw kg-e-${x}` }), h('code', { text: x }), ' ', badge(EDGE_TYPES[x].cls), h('span', { class: 'ws-hash', text: ' ' + EDGE_TYPES[x].text }))));

  draw();
  // Follow selections made elsewhere while this section is shown.
  // A section is told about selections only while it is on the page; it leaves once it has been replaced.
  let seen = false;
  const unsub = store.subscribe((s) => { if (svgBox.isConnected) seen = true; else { if (seen) unsub(); return; } if (s.origin !== 'graph' && s.entityId && g.hasNode(s.entityId)) { view.center = s.entityId; draw(); } else if (s.origin === 'graph') draw(); });

  return h('div', { class: 'ws-stack' },
    h('p', { class: 'ws-count', id: 'wsGraphCounts', text: t('kgCounts', g.counts) }),
    h('div', { class: 'ws-row' }, search, names, hops, h('label', { class: 'ws-radio' }, iso, h('span', { text: t('kgIsolate') })),
      button(t('kgExport'), () => download(`${slug(board.title)}-subgraph.json`, JSON.stringify(exportSubgraph(sub, I.evidence, { board: I.source }), null, 2) + '\n', 'application/json'), { id: 'wsGraphExport', class: 'ghost small' })),
    typeBoxes,
    h('section', { class: 'ws-card kg-card' }, centreLine, svgBox, hidden, h('p', { class: 'ws-note', text: t('kgLayoutNote') })),
    h('details', { class: 'ws-card' }, h('summary', { text: t('kgEdgeLegend') }), legend),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsGraphEdgesH' }, h('h3', { id: 'wsGraphEdgesH', text: t('kgEdges') }),
      h('div', { class: 'ws-scroll short' }, h('table', { class: 'ws-table', id: 'wsGraphEdges' }, h('thead', {}, h('tr', {}, ...['kgType', 'kgOther'].map((k) => h('th', { scope: 'col', text: t(k) })), h('th', { scope: 'col', text: '' }), h('th', { scope: 'col', text: t('kgEvidence') }))), edgeBody)), evOut),
  );
}
