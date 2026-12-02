// Hardware Intelligence workspace: one loaded board seen through sections that each answer one question, with
// one selection and one inspector shared by every section, the studio and the board view.
// Everything shown is read from files the person opened in this browser. Nothing is uploaded and nothing is
// written anywhere except the files the person chooses to download.
//
// Every figure carries a class: extracted (read from the file), measured (computed from drawn geometry),
// estimate (straight-line placement figure), requirement (written by the person), imported (a report made by
// another tool) or unknown (the file does not say). The classes are never mixed in one cell.
import { h, button } from '../studio/renderers/axo.js';
import { makeTranslator } from './i18n.js';
import './intel-i18n.js';
import { createIntelligence } from '../src/intelligence/orchestrator.js';
import { createSelectionStore } from '../studio/state/selection-store.js';
import { createWorkspaceInspector } from './inspector.js';

// Sections in display order, grouped as the product is organised. Each module exports render(ctx) -> Element.
export const GROUPS = ['explore', 'intelligence', 'validate', 'compare', 'connect', 'create', 'export'];
export const TABS = [
  { id: 'explore', file: 'explore.js', group: 'explore' },
  { id: 'understand', file: 'understand.js', group: 'explore' },
  { id: 'overview', file: 'overview.js', group: 'intelligence' },
  { id: 'graph', file: 'graph.js', group: 'intelligence' },
  { id: 'nets', file: 'nets.js', group: 'intelligence' },
  { id: 'evidence', file: 'evidence.js', group: 'intelligence' },
  { id: 'query', file: 'query.js', group: 'intelligence' },
  { id: 'analytics', file: 'analytics.js', group: 'intelligence' },
  { id: 'intent', file: 'intent.js', group: 'validate' },
  { id: 'review', file: 'review.js', group: 'validate' },
  { id: 'compare', file: 'compare.js', group: 'compare' },
  { id: 'connect', file: 'connect.js', group: 'connect' },
  { id: 'create', file: 'create.js', group: 'create' },
  { id: 'passport', file: 'passport.js', group: 'export' },
  { id: 'exports', file: 'exports.js', group: 'export' },
];
export const DEFAULT_TAB = 'overview';

export function badge(t, cls) {
  const key = { extracted: 'classExtracted', measured: 'classMeasured', estimate: 'classEstimate', unknown: 'classUnknown', requirement: 'classRequirement', imported: 'classImported', interpretation: 'classInterpretation' }[cls];
  return h('span', { class: `ws-badge ws-${cls}`, text: t(key) });
}

export function createWorkspace(api) {
  const { root, state } = api;
  const t = makeTranslator(() => state.lang);
  let active = false, tabId = DEFAULT_TAB, renderToken = 0, tabOpts = {};
  // State that belongs to the workspace and lives as long as the loaded board.
  const ws = { boardRef: null, candidates: [], baseline: 0, overlayTo: null, cache: new Map(), intent: null, intentText: null, intentFile: null, reports: [], intel: null, intelKey: null };
  // One selection for every view. The application passes the store it shares with the studio and board view.
  const store = api.store || createSelectionStore(() => true);

  const navList = h('ol', { class: 'ws-tabs', role: 'tablist', 'aria-orientation': 'vertical' });
  const nav = h('nav', { class: 'ws-nav', 'aria-label': t('navAria') }, navList);
  const title = h('h2', { id: 'wsTitle' }), lede = h('p', { class: 'ws-lede' });
  const panel = h('div', { id: 'wsPanel', class: 'ws-panel', role: 'tabpanel', tabindex: '-1', 'aria-labelledby': 'wsTitle' });
  const inspEl = h('aside', { id: 'wsInspector', class: 'ws-inspector', 'aria-label': t('inspAria') });
  root.replaceChildren(nav, h('div', { class: 'ws-main' }, h('header', { class: 'ws-head' }, title, lede), panel), inspEl);
  root.classList.add('ws-workspace');

  const legend = () => h('ul', { class: 'ws-legend', 'aria-label': 'Classes' },
    ...[['extracted', 'legendExtracted'], ['measured', 'legendMeasured'], ['estimate', 'legendEstimate'], ['unknown', 'legendUnknown']].map(([c, k]) => h('li', {}, badge(t, c), h('span', { text: ' ' + t(k) }))));

  function resetIfNewBoard() {
    if (ws.boardRef === state.board) return;
    ws.boardRef = state.board; ws.candidates = []; ws.baseline = 0; ws.overlayTo = null; ws.cache.clear(); ws.intent = null; ws.intentText = null; ws.intentFile = null; ws.reports = []; ws.intel = null; ws.intelKey = null;
    if (api.onNewBoard) for (const fn of api.onNewBoard) fn(ws);
  }
  // Memoised per board: expensive figures are computed once.
  const memo = (key, fn) => { if (!ws.cache.has(key)) ws.cache.set(key, fn()); return ws.cache.get(key); };

  // The orchestrator for what is open now. Rebuilt only when a file is added, removed or changes.
  function intel() {
    const key = JSON.stringify([state.source && state.source.sha256, (state.schematicTexts || []).map((f) => f.name), !!state.schematic, ws.intentText || (ws.intent ? JSON.stringify(ws.intent) : null), ws.reports.map((r) => r.sha256), ws.candidates.map((c) => c.source && c.source.sha256), ws.baseline, state.consent]);
    if (ws.intel && ws.intelKey === key && ws.intel.board === state.board) return ws.intel;
    ws.intel = createIntelligence({
      board: state.board, text: state.text, source: { ...(state.source || {}), file: (state.source && state.source.file) || `${api.slug(state.board.title)}.kicad_pcb` },
      consent: state.consent, schematic: state.schematic || null, schematicFiles: state.schematicFiles || null, schematicTexts: state.schematicTexts || null,
      intent: ws.intent, intentText: ws.intentText, intentFile: ws.intentFile, reports: ws.reports, candidates: ws.candidates, baseline: ws.baseline,
    });
    ws.intelKey = key;
    const m = ws.intel.model;
    if (store.getState().boardId !== m.boardId) store.reset(m.boardId);
    return ws.intel;
  }

  const inspector = createWorkspaceInspector({ el: inspEl, t, store, badge: (c) => badge(t, c), intel: () => (state.board ? intel() : null), renderSVG: api.renderSVG,
    actions: {
      showOnBoard: (e) => { if (api.focusBoard) api.focusBoard(e); },
      openStudio: (scene, e) => { if (api.openStudio) api.openStudio(scene, e); },
      openTab: (id, o) => open(id, o),
    } });

  function ctx() {
    return {
      h, button, t, badge: (c) => badge(t, c), legend, state, ws, memo, board: state.board, text: state.text,
      passport: api.passport, setSchematic: api.setSchematic, download: api.download, toast: api.toast, num: api.num, slug: api.slug, setMode: api.setMode,
      renderSVG: api.renderSVG, intel, store, opts: tabOpts,
      select: (id, origin = 'workspace') => store.select(id, origin),
      openTab: (id, o) => open(id, o), openStudio: api.openStudio, focusBoard: api.focusBoard,
      lang: () => state.lang, rerender: () => open(tabId),
    };
  }

  function renderNav() {
    const items = [];
    let n = 0;
    for (const g of GROUPS) {
      items.push(h('li', { role: 'presentation', class: 'ws-group', dataset: { group: g }, text: t('group.' + g) }));
      for (const tb of TABS.filter((x) => x.group === g)) items.push(h('li', { role: 'presentation' }, h('button', {
        type: 'button', role: 'tab', id: `wsTab-${tb.id}`, class: 'ws-tab', dataset: { tab: tb.id, group: g }, 'aria-selected': String(tb.id === tabId), tabindex: tb.id === tabId ? '0' : '-1', 'aria-controls': 'wsPanel',
        onclick: () => open(tb.id),
      }, h('span', { class: 'n', text: String(++n).padStart(2, '0') }), h('span', { class: 'l', text: t('tab.' + tb.id) }))));
    }
    navList.replaceChildren(...items);
  }
  navList.addEventListener('keydown', (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End') return;
    const btns = [...navList.querySelectorAll('button')], i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : (i + keys[e.key] + btns.length) % btns.length;
    btns[j].focus(); btns[j].click(); e.preventDefault();
  });

  async function open(id = tabId, o = {}) {
    if (!state.board) return false;
    if (!TABS.some((x) => x.id === id)) id = DEFAULT_TAB;
    resetIfNewBoard();
    active = true; root.hidden = false; tabId = id; tabOpts = o || {};
    root.lang = state.lang === 'ko' ? 'ko' : 'en';
    nav.setAttribute('aria-label', t('navAria')); inspEl.setAttribute('aria-label', t('inspAria'));
    title.textContent = t('tab.' + id); lede.textContent = t('lede.' + id);
    renderNav();
    root.dataset.tab = id; root.dataset.state = 'loading';
    const token = ++renderToken;
    try {
      intel();
      inspector.render();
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

  // Read-only diagnostics for the browser tests.
  globalThis.pcbIntelligenceDiagnostics = () => { const i = ws.intel; return i ? { tab: tabId, selection: store.getState(), graph: i.graph.counts, evidence: i.evidence.size, boardId: i.model.boardId } : null; };

  return {
    open, close, ws, t, store, intel,
    get active() { return active; }, get tab() { return tabId; },
    onBoard() { if (active) open(tabId, tabOpts); },
    onLang() { if (active) open(tabId, tabOpts); },
  };
}
