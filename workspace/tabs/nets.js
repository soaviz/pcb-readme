// Net explorer. Two different questions, answered apart:
//   which pads carry this net name (extracted from the file), and
//   which of them drawn copper joins, traced from one component (measured by Net Trace).
// A shared net name is not a drawn connection, and neither says anything about current or signal.
import { traceNet } from '../../src/intelligence/net-trace.js';
import { addWords } from '../i18n.js';

addWords({
  neFilter: 'Filter nets', neMembers: 'Pads with this net name', neMembersNote: 'Read from the file: these pads carry the same net name. That alone does not mean copper joins them.',
  neCopper: 'Drawn copper from one component', neCopperNote: 'Measured: drawn tracks, arcs, vias, overlapping pads and stored zone fills, joined where the copper overlaps. Connectivity only: no current, voltage or direction.',
  neFrom: 'Trace from', neTrace: 'Trace', neReached: (a, b) => `${a} of ${b} pads reached`, neNotReached: 'Not reached by drawn copper', neFarthest: 'Farthest pad along tracks', neLen: 'Track length of the net', neToGraph: 'Show the trace in the graph',
  neFigures: 'Figures', neRouted: 'Routed length', neEstimate: 'Straight-line estimate', neStatus: 'Copper status', neSchematic: 'Schematic', neSchStatus: (s) => `Schematic net with these pads: ${s}`, nePick: 'Pick a net in the list.', neAll: 'all reached',
}, {
  neFilter: '넷 필터', neMembers: '이 넷 이름을 가진 패드', neMembersNote: '파일에서 읽음: 이 패드들은 같은 넷 이름을 갖습니다. 그것만으로 구리가 잇는다는 뜻은 아닙니다.',
  neCopper: '한 부품에서 시작한 그려진 구리', neCopperNote: '측정: 그려진 트랙, 아크, 비아, 겹친 패드, 저장된 존 채움을 구리가 겹치는 곳에서 잇습니다. 연결만 봅니다. 전류, 전압, 방향은 없습니다.',
  neFrom: '시작 부품', neTrace: '추적', neReached: (a, b) => `패드 ${b}개 중 ${a}개 도달`, neNotReached: '그려진 구리가 닿지 않은 패드', neFarthest: '트랙을 따라 가장 먼 패드', neLen: '넷의 트랙 길이', neToGraph: '그래프에서 추적 보기',
  neFigures: '수치', neRouted: '배선 길이', neEstimate: '직선 추정', neStatus: '구리 상태', neSchematic: '회로도', neSchStatus: (s) => `이 패드들을 가진 회로도 넷: ${s}`, nePick: '목록에서 넷을 고르세요.', neAll: '모두 도달',
});

export function render({ h, button, t, badge, intel, store, select, num, openTab }) {
  const I = intel();
  const figs = I.netFigures;
  const byName = new Map(figs.map((n) => [n.name, n]));
  const list = h('ul', { class: 'ne-list', id: 'wsNetList', role: 'listbox', 'aria-label': t('tab.nets') });
  const detail = h('div', { class: 'ne-detail', id: 'wsNetDetail' });
  const input = h('input', { type: 'search', id: 'wsNetFilter', placeholder: t('neFilter'), 'aria-label': t('neFilter'), autocomplete: 'off' });
  const current = () => { const id = store.getState().entityId; return id && id.startsWith('net:') ? id.slice(4) : null; };

  function drawList() {
    const q = input.value.trim().toLowerCase(), cur = current();
    list.replaceChildren(...figs.filter((n) => !q || n.name.toLowerCase().includes(q)).slice(0, 500).map((n) => h('li', { role: 'option', 'aria-selected': String(n.name === cur), dataset: { net: n.name } },
      h('button', { type: 'button', onclick: () => select(`net:${n.name}`, 'nets') }, h('span', { class: 'ne-name', text: n.name }), h('span', { class: 'ne-meta', text: `${n.pads} · ${num(n.routed.length_mm)} mm` })))));
  }
  function drawDetail() {
    const name = current();
    const n = name && byName.get(name);
    if (!n) { detail.replaceChildren(h('p', { class: 'ws-note', text: t('nePick') })); return; }
    const byRef = new Map();
    for (const p of n.pad_list) { const i = p.indexOf('.'); const r = p.slice(0, i), num_ = p.slice(i + 1); if (!byRef.has(r)) byRef.set(r, []); byRef.get(r).push(num_); }
    const refs = [...byRef.keys()];
    const from = h('select', { id: 'wsNetFrom', 'aria-label': t('neFrom') }, ...refs.map((r) => h('option', { value: r, text: r })));
    const out = h('div', { id: 'wsNetTrace' });
    const run = () => {
      const r = from.value;
      const tr = traceNet(I.board, name, r);
      const nr = tr.unreached.pads.map((p) => `${p.ref}.${p.num}`);
      out.replaceChildren(
        h('p', { class: 'ws-diffline', dataset: { reached: String(tr.counts.reachedPads), pads: String(tr.counts.pads) } }, badge('measured'), ' ', t('neReached', tr.counts.reachedPads, tr.counts.pads)),
        h('table', { class: 'ws-table ws-kv' }, h('tbody', {},
          h('tr', {}, h('th', { scope: 'row', text: t('neNotReached') }), h('td', { text: nr.length ? nr.join(', ') : t('neAll') })),
          h('tr', {}, h('th', { scope: 'row', text: t('neFarthest') }), h('td', { text: tr.farthest ? `${tr.farthest.ref}.${tr.farthest.num} · ${num(tr.farthest.at)} mm` : '—' })),
          h('tr', {}, h('th', { scope: 'row', text: t('neLen') }), h('td', { text: `${num(tr.counts.length)} mm` })))),
        h('div', { class: 'ws-actions' }, button(t('neToGraph'), () => { I.traceInGraph(name, r); openTab('graph'); }, { id: 'wsNetToGraph', class: 'ghost small' })));
    };
    const wiringRow = I.wiringMapping ? I.wiringMapping.nets.find((x) => x.board && x.board.includes(name)) : null;
    detail.replaceChildren(...[
      h('h3', { class: 'ne-title', text: name }),
      h('section', { class: 'ws-card', 'aria-labelledby': 'wsNeMem' }, h('h4', { id: 'wsNeMem', text: t('neMembers') }), badge('extracted'),
        h('ul', { class: 'ne-members', id: 'wsNetMembers' }, ...refs.map((r) => h('li', {}, h('strong', { text: r }), h('span', { text: ' ' + byRef.get(r).join(', ') })))),
        h('p', { class: 'ws-note', text: t('neMembersNote') })),
      h('section', { class: 'ws-card', 'aria-labelledby': 'wsNeFig' }, h('h4', { id: 'wsNeFig', text: t('neFigures') }),
        h('table', { class: 'ws-table ws-kv' }, h('tbody', {},
          h('tr', {}, h('th', { scope: 'row' }, t('neRouted'), ' ', badge('measured')), h('td', { text: `${num(n.routed.length_mm)} mm · ${n.routed.pieces} pieces · ${n.routed.vias} vias` })),
          h('tr', {}, h('th', { scope: 'row' }, t('neStatus'), ' ', badge('measured')), h('td', { text: t('copper.' + n.copper.status) })),
          h('tr', {}, h('th', { scope: 'row' }, t('neEstimate'), ' ', badge('estimate')), h('td', { text: n.pads > 1 ? `${num(n.estimate.mst_mm)} mm` : '—' }))))),
      h('section', { class: 'ws-card', 'aria-labelledby': 'wsNeCu' }, h('h4', { id: 'wsNeCu', text: t('neCopper') }), h('p', { class: 'ws-note', text: t('neCopperNote') }),
        h('div', { class: 'ws-row' }, h('label', { class: 'ws-radio', for: 'wsNetFrom', text: t('neFrom') }), from, button(t('neTrace'), run, { id: 'wsNetRun' })), out),
      wiringRow ? h('p', { class: 'ws-note', id: 'wsNetSch', text: t('neSchStatus', `${wiringRow.schematic || '(unnamed)'} — ${wiringRow.status}`) }) : null,
    ].filter(Boolean));
    run();
  }
  input.addEventListener('input', drawList);
  drawList(); drawDetail();
  // A section is told about selections only while it is on the page; it leaves once it has been replaced.
  let seen = false;
  const unsub = store.subscribe(() => { if (list.isConnected) seen = true; else { if (seen) unsub(); return; } drawList(); drawDetail(); });
  if (!current() && figs.length) setTimeout(() => { if (!current()) select(`net:${figs[0].name}`, 'nets'); }, 0);
  return h('div', { class: 'ne-grid' }, h('div', { class: 'ne-side' }, input, h('div', { class: 'ws-scroll' }, list)), detail);
}
