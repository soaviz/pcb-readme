// Engineering workspace: one loaded board seen through sections that each answer one question.
// Everything shown is read from files the person opened in this browser. Nothing is uploaded and nothing is
// written anywhere except the files the person chooses to download.
//
// Every figure carries a class: extracted (read from the file), measured (computed from drawn geometry),
// estimate (straight-line placement figure), requirement (written by the person), imported (a report made by
// another tool) or unknown (the file does not say). The classes are never mixed in one cell.
import { h, button } from '../studio/renderers/axo.js';
import { makeTranslator } from './i18n.js';

// Sections in display order. Each module exports render(ctx) -> Element.
export const TABS = [
  { id: 'explore', file: 'explore.js' },
  { id: 'understand', file: 'understand.js' },
  { id: 'intent', file: 'intent.js' },
  { id: 'compare', file: 'compare.js' },
  { id: 'review', file: 'review.js' },
  { id: 'connect', file: 'connect.js' },
  { id: 'passport', file: 'passport.js' },
];

export function badge(t, cls) {
  const key = { extracted: 'classExtracted', measured: 'classMeasured', estimate: 'classEstimate', unknown: 'classUnknown', requirement: 'classRequirement', imported: 'classImported' }[cls];
  return h('span', { class: `ws-badge ws-${cls}`, text: t(key) });
}

export function createWorkspace(api) {
  const { root, state } = api;
  const t = makeTranslator(() => state.lang);
  let active = false, tabId = TABS[0].id, renderToken = 0;
  // State that belongs to the workspace and lives as long as the loaded board.
  const ws = { boardRef: null, candidates: [], baseline: 0, overlayTo: null, cache: new Map(), intent: null, intentText: null, intentFile: null, reports: [] };

  const navList = h('ol', { class: 'ws-tabs', role: 'tablist', 'aria-orientation': 'vertical' });
  const nav = h('nav', { class: 'ws-nav', 'aria-label': t('navAria') }, navList);
  const title = h('h2', { id: 'wsTitle' }), lede = h('p', { class: 'ws-lede' });
  const panel = h('div', { id: 'wsPanel', class: 'ws-panel', role: 'tabpanel', tabindex: '-1', 'aria-labelledby': 'wsTitle' });
  root.replaceChildren(nav, h('div', { class: 'ws-main' }, h('header', { class: 'ws-head' }, title, lede), panel));
  root.classList.add('ws-workspace');

  const legend = () => h('ul', { class: 'ws-legend', 'aria-label': 'Classes' },
    ...[['extracted', 'legendExtracted'], ['measured', 'legendMeasured'], ['estimate', 'legendEstimate'], ['unknown', 'legendUnknown']].map(([c, k]) => h('li', {}, badge(t, c), h('span', { text: ' ' + t(k) }))));

  function resetIfNewBoard() {
    if (ws.boardRef === state.board) return;
    ws.boardRef = state.board; ws.candidates = []; ws.baseline = 0; ws.overlayTo = null; ws.cache.clear(); ws.intent = null; ws.intentText = null; ws.intentFile = null; ws.reports = [];
    if (api.onNewBoard) for (const fn of api.onNewBoard) fn(ws);
  }
  // Memoised per board: expensive figures are computed once.
  const memo = (key, fn) => { if (!ws.cache.has(key)) ws.cache.set(key, fn()); return ws.cache.get(key); };

  function ctx() {
    return {
      h, button, t, badge: (c) => badge(t, c), legend, state, ws, memo, board: state.board, text: state.text,
      passport: api.passport, setSchematic: api.setSchematic, download: api.download, toast: api.toast, num: api.num, slug: api.slug, setMode: api.setMode,
      lang: () => state.lang, rerender: () => open(tabId),
    };
  }

  function renderNav() {
    navList.replaceChildren(...TABS.map((tb, i) => h('li', { role: 'presentation' }, h('button', {
      type: 'button', role: 'tab', id: `wsTab-${tb.id}`, class: 'ws-tab', dataset: { tab: tb.id }, 'aria-selected': String(tb.id === tabId), tabindex: tb.id === tabId ? '0' : '-1', 'aria-controls': 'wsPanel',
      onclick: () => open(tb.id),
    }, h('span', { class: 'n', text: String(i + 1).padStart(2, '0') }), h('span', { class: 'l', text: t('tab.' + tb.id) })))));
  }
  navList.addEventListener('keydown', (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End') return;
    const btns = [...navList.querySelectorAll('button')], i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : (i + keys[e.key] + btns.length) % btns.length;
    btns[j].focus(); btns[j].click(); e.preventDefault();
  });

  async function open(id = tabId) {
    if (!state.board || !TABS.some((x) => x.id === id)) return false;
    resetIfNewBoard();
    active = true; root.hidden = false; tabId = id;
    root.lang = state.lang === 'ko' ? 'ko' : 'en';
    nav.setAttribute('aria-label', t('navAria'));
    title.textContent = t('tab.' + id); lede.textContent = t('lede.' + id);
    renderNav();
    root.dataset.tab = id; root.dataset.state = 'loading';
    const token = ++renderToken;
    try {
      const mod = await import(`./tabs/${TABS.find((x) => x.id === id).file}`);
      if (token !== renderToken) return false;
      const el = await mod.render(ctx());
      if (token !== renderToken) return false;
      panel.replaceChildren(el);
      root.dataset.state = 'ready';
    } catch (e) {
      if (token !== renderToken) return false;
      panel.replaceChildren(h('div', { class: 'ws-error', role: 'alert' }, h('strong', { text: 'This section could not be shown.' }), h('p', { text: String((e && e.message) || e) })));
      root.dataset.state = 'error';
    }
    if (api.onTab) api.onTab(id);
    return true;
  }
  function close() { if (!active) return; active = false; root.hidden = true; delete root.dataset.state; }

  return {
    open, close, ws, t,
    get active() { return active; }, get tab() { return tabId; },
    onBoard() { if (active) open(tabId); },
    onLang() { if (active) open(tabId); },
  };
}
