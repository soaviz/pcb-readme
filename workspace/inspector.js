// Shared inspector of the Intelligence workspace. Shows what is selected in any view (workspace, studio, board
// view): where it sits on the drawing, every evidence record about it with its class, the JSON Pointer into
// hardware.json and whether the value there was compared, and what the files do not say.
// Every string from a design file is written with textContent; no file text is parsed as markup.
import { h, button } from '../studio/renderers/axo.js';

const NS = 'http://www.w3.org/2000/svg';
const show = (v) => (v === null || v === undefined ? null : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function createWorkspaceInspector({ el, t, store, badge, intel, renderSVG, actions }) {
  let locBoard = null, locator = null, marks = null;
  const loc = h('div', { class: 'wsi-locator', 'aria-hidden': 'true' });
  const body = h('div', { class: 'wsi-body', 'aria-live': 'polite' });
  el.replaceChildren(h('h3', { class: 'wsi-h', text: t('inspAria') }), loc, body);

  function ensureLocator(board) {
    if (locBoard === board) return;
    locBoard = board;
    loc.innerHTML = renderSVG(board, { interactive: true, zones: false, refs: false, title: false });
    locator = loc.firstElementChild;
    if (!locator) return;
    locator.removeAttribute('width'); locator.removeAttribute('height');
    marks = document.createElementNS(NS, 'g'); marks.setAttribute('class', 'marks'); locator.append(marks);
    locator.addEventListener('click', (e) => { const hit = e.target.closest && e.target.closest('.hit'); store.select(hit ? `component:${hit.dataset.fp}` : null, 'inspector'); });
  }
  function mark(e) {
    if (!locator) return;
    for (const x of locator.querySelectorAll('.hit.hl')) x.classList.remove('hl');
    marks.replaceChildren();
    const dot = (x, y, r, cls) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('class', cls); marks.append(c); };
    if (!e) return;
    if (e.kind === 'component') { const hit = locator.querySelector(`.hit[data-fp="${e.index}"]`); if (hit) hit.classList.add('hl'); dot(e.box.cx, e.box.cy, Math.max(e.box.w, e.box.h) / 2 + 1.2, 'ring'); }
    else if (e.kind === 'net') for (const p of e.pads) dot(p.x, p.y, 0.5, 'pad');
    else if (e.kind === 'via') dot(e.x, e.y, Math.max(1, e.drawDiameter), 'ring');
  }

  function render() {
    const I = intel();
    if (!I) { body.replaceChildren(); return; }
    ensureLocator(I.board);
    const s = store.getState();
    const e = s.entityId ? I.model.get(s.entityId) : null;
    mark(e);
    el.dataset.entity = e ? e.id : '';
    if (!e) {
      const src = I.source;
      body.replaceChildren(
        h('p', { class: 'wsi-hint', text: t('inspHint') }),
        h('dl', { class: 'wsi-src' }, h('dt', { text: t('source') }), h('dd', { text: src.file || t('notRecorded') }), h('dt', { text: 'SHA-256' }), h('dd', { class: 'wsi-sha', text: src.sha256 || t('notRecorded') })),
        h('p', { class: 'ws-note', text: t('shaNote') }));
      return;
    }
    const recs = I.evidence.forEntity(e.id);
    const status = I.evidence.statusOf(e.id);
    const rows = recs.map((r) => h('li', { class: 'wsi-rec', dataset: { cls: r.classification, field: r.field || '' } },
      h('div', { class: 'wsi-rec-head' }, h('span', { class: 'wsi-field', text: t('f.' + r.field) === 'f.' + r.field ? r.field : t('f.' + r.field) }), badge(r.classification)),
      h('div', { class: 'wsi-val' }, show(r.value) === null ? h('span', { class: 'ws-unknown', text: t('notRecorded') }) : show(r.value) + (r.unit ? ' ' + r.unit : '')),
      r.source.jsonPointer ? h('code', { class: 'wsi-ptr', title: t('ptrCheck.' + r.pointerCheck), text: `${r.source.document}#${r.source.jsonPointer}` }) : h('span', { class: 'wsi-ptr none', text: r.source.document }),
      r.source.jsonPointer ? h('span', { class: `wsi-check wsi-${r.pointerCheck}`, text: t('ptrCheck.' + r.pointerCheck) }) : null,
      r.method ? h('p', { class: 'wsi-method', text: r.method }) : null,
      ...r.limitations.map((l) => h('p', { class: 'wsi-lim', text: l })),
      r.ambiguity !== 'none' ? h('p', { class: 'wsi-amb', text: t('amb.' + r.ambiguity) }) : null));
    const acts = [
      e.kind === 'component' ? button(t('actBoard'), () => actions.showOnBoard(e), { id: 'wsiBoard', class: 'ghost small' }) : null,
      button(t('actStudio'), () => actions.openStudio('intelligence', e), { id: 'wsiStudio', class: 'ghost small' }),
      button(t('actGraph'), () => actions.openTab('graph'), { id: 'wsiGraph', class: 'ghost small' }),
      e.kind === 'net' ? button(t('actNet'), () => actions.openTab('nets'), { id: 'wsiNet', class: 'ghost small' }) : null,
      e.kind === 'component' || e.kind === 'net' ? button(t('actQuery'), () => actions.openTab('query', { tool: e.kind === 'component' ? 'get_component' : 'get_net', args: e.kind === 'component' ? { ref: e.ref || '' } : { name: e.name } }), { id: 'wsiQuery', class: 'ghost small' }) : null,
    ].filter(Boolean);
    body.replaceChildren(
      h('p', { class: 'wsi-kind', text: t('kind.' + e.kind) }),
      h('p', { class: 'wsi-title', id: 'wsiTitle', text: I.model.label(e.id) }),
      h('p', { class: `wsi-status wsi-${status}`, id: 'wsiStatus', text: t('evStatus.' + status) }),
      h('div', { class: 'ws-actions' }, ...acts),
      h('ul', { class: 'wsi-recs', id: 'wsiRecords' }, ...rows),
      h('dl', { class: 'wsi-src' }, h('dt', { text: t('source') }), h('dd', { text: I.source.file || t('notRecorded') }), h('dt', { text: 'SHA-256' }), h('dd', { class: 'wsi-sha', text: I.source.sha256 || t('notRecorded') })),
      h('p', { class: 'ws-note', text: t('shaNote') }),
    );
  }
  store.subscribe(() => { if (!el.closest('[hidden]')) render(); });
  return { render };
}
