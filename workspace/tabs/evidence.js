// Evidence explorer. Left: every entity of the board. Centre: the board drawing. Below: the record in
// hardware.json that the selected entity points to, and the records list, which selects back.
// The inspector on the right shows every evidence record of the selection. Selection is shared with the
// studio and the board view; an ambiguous or missing record is shown as such and never auto-selected.
import { resolvePointer } from '../../src/intelligence/evidence-registry.js';
import { addWords } from '../i18n.js';

addWords({
  exFilter: 'Find a component, net, via or layer', exKind: 'Kind', exAll: 'all', exRecord: 'Record in hardware.json', exRecords: 'Component records in hardware.json',
  exNoRecord: 'This entity has no single record in hardware.json.', exBoard: 'Board drawing (click a part)', exStudio: 'Open the three-pane view in the studio',
}, {
  exFilter: '부품, 넷, 비아, 레이어 찾기', exKind: '종류', exAll: '전체', exRecord: 'hardware.json 레코드', exRecords: 'hardware.json의 부품 레코드',
  exNoRecord: '이 항목에는 hardware.json의 단일 레코드가 없습니다.', exBoard: '보드 도면 (부품을 클릭)', exStudio: '스튜디오의 세 칸 보기로 열기',
});

const NS = 'http://www.w3.org/2000/svg';

export function render({ h, button, t, intel, store, select, renderSVG, openStudio }) {
  const I = intel(), m = I.model;
  const entities = [...m.components, ...m.nets, ...m.layers, ...m.vias];
  const input = h('input', { type: 'search', id: 'wsExFilter', placeholder: t('exFilter'), 'aria-label': t('exFilter'), autocomplete: 'off' });
  const kind = h('select', { id: 'wsExKind', 'aria-label': t('exKind') }, ...[['', t('exAll')], ['component', t('kind.component')], ['net', t('kind.net')], ['layer', t('kind.layer')], ['via', t('kind.via')]].map(([v, l]) => h('option', { value: v, text: l })));
  const list = h('ul', { class: 'ne-list', id: 'wsExList' });
  const boardBox = h('div', { class: 'ex-board', id: 'wsExBoard', 'aria-label': t('exBoard') });
  boardBox.innerHTML = renderSVG(I.board, { interactive: true, zones: false, title: false });
  const svg = boardBox.firstElementChild; if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); }
  const marks = document.createElementNS(NS, 'g'); marks.setAttribute('class', 'marks'); if (svg) svg.append(marks);
  const recOut = h('pre', { class: 'ws-pre', id: 'wsExRecord' });
  const recHead = h('p', { class: 'ex-ptr', id: 'wsExPointer' });

  function drawList() {
    const q = input.value.trim().toLowerCase(), k = kind.value, cur = store.getState().entityId;
    const rows = entities.filter((e) => (!k || e.kind === k) && (!q || m.label(e.id).toLowerCase().includes(q) || (e.value || '').toLowerCase().includes(q))).slice(0, 400);
    list.replaceChildren(...rows.map((e) => h('li', { 'aria-selected': String(e.id === cur), dataset: { id: e.id } }, h('button', { type: 'button', onclick: () => select(e.id, 'evidence') }, h('span', { class: 'ne-name', text: m.label(e.id) }), h('span', { class: 'ne-meta', text: `${t('kind.' + e.kind)}${e.refStatus === 'duplicate' ? ' · duplicate' : ''}` })))));
  }
  function paint() {
    const id = store.getState().entityId, e = id ? m.get(id) : null;
    if (svg) for (const x of svg.querySelectorAll('.hit.hl')) x.classList.remove('hl');
    marks.replaceChildren();
    const dot = (x, y, r, cls) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('class', cls); marks.append(c); };
    if (e && e.kind === 'component' && svg) { const hit = svg.querySelector(`.hit[data-fp="${e.index}"]`); if (hit) hit.classList.add('hl'); }
    if (e && e.kind === 'net') for (const p of e.pads) dot(p.x, p.y, 0.5, 'pad');
    if (e && e.kind === 'via') dot(e.x, e.y, Math.max(1, e.drawDiameter), 'ring');
    const ptr = e ? I.evidence.pointerOf(e.id) : null, status = e ? I.evidence.statusOf(e.id) : 'none';
    boardBox.dataset.selected = id || '';
    if (!e) { recHead.textContent = ''; recOut.textContent = ''; return; }
    if (!ptr || status === 'none') { recHead.textContent = t('exNoRecord'); recOut.textContent = ''; return; }
    const at = resolvePointer(I.passport, ptr);
    recHead.textContent = `hardware.json#${ptr} · ${t('evStatus.' + status)}`;
    recOut.textContent = at.ok ? JSON.stringify(at.value, null, 2) : '';
  }
  const records = h('ul', { class: 'ex-records', id: 'wsExRecords' }, ...(I.passport.components.items || []).slice(0, 600).map((c, k) => {
    const ptr = `/components/items/${k}`, id = I.evidence.entityAt(ptr);
    return h('li', {}, h('button', { type: 'button', class: 'linkish', dataset: { pointer: ptr }, disabled: id ? null : true, onclick: () => { if (id) select(id, 'evidence-json'); }, text: `${ptr}  ${c.ref || '(no reference)'}` }));
  }));
  if (svg) svg.addEventListener('click', (ev) => { const hit = ev.target.closest && ev.target.closest('.hit'); select(hit ? `component:${hit.dataset.fp}` : null, 'evidence-board'); });
  input.addEventListener('input', drawList); kind.addEventListener('change', drawList);
  drawList(); paint();
  // A section is told about selections only while it is on the page; it leaves once it has been replaced.
  let seen = false;
  const unsub = store.subscribe(() => { if (list.isConnected) seen = true; else { if (seen) unsub(); return; } drawList(); paint(); });
  return h('div', { class: 'ex-grid' },
    h('div', { class: 'ne-side' }, h('div', { class: 'ws-row' }, input, kind), h('div', { class: 'ws-scroll' }, list)),
    h('div', { class: 'ex-centre' }, boardBox,
      h('section', { class: 'ws-card', 'aria-labelledby': 'wsExRecH' }, h('h3', { id: 'wsExRecH', text: t('exRecord') }), recHead, recOut,
        h('div', { class: 'ws-actions' }, button(t('exStudio'), () => openStudio && openStudio('intelligence', m.get(store.getState().entityId)), { id: 'wsExStudio', class: 'ghost small' }))),
      h('details', { class: 'ws-card' }, h('summary', { text: t('exRecords') }), h('div', { class: 'ws-scroll short' }, records))),
  );
}
