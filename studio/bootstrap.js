// Circuit Awakening studio: ten scenes over one loaded board, one selection, one inspector.
// The studio reads the board the application already parsed. It adds no upload, no login and no network call.
import { buildModel, mapEvidence } from '../src/intelligence/board-adapter.js';
import { createSelectionStore } from './state/selection-store.js';
import { createSceneController } from './engine/scene-controller.js';
import { createInspector } from './ui/inspector.js';
import { makeTranslator } from './i18n.js';
import { createTour } from './engine/tour.js';
import { h, button } from './renderers/axo.js';

export const SCENES = [
  { id: 'constellation', file: 'constellation.js' }, { id: 'anatomy', file: 'anatomy.js' }, { id: 'intelligence', file: 'intelligence.js' },
  { id: 'routing', file: 'routing-awakening.js' }, { id: 'placement', file: 'placement-evolution.js' }, { id: 'dna', file: 'circuit-dna.js' },
  { id: 'universe', file: 'universe.js' }, { id: 'density', file: 'routing-density.js' }, { id: 'via', file: 'via-journey.js' }, { id: 'exhibition', file: 'exhibition.js' },
];

export function createStudio(api) {
  const { root, state } = api;
  const st = makeTranslator(() => state.lang);
  let model = null, evidence = null, active = false, sceneId = SCENES[0].id, lastOpts = {};

  /* ---------- skeleton ---------- */
  const navList = h('ol', { class: 'studio-scenes' });
  const nav = h('nav', { class: 'studio-nav', 'aria-label': st('navAria') }, navList);
  const title = h('h2', { id: 'stTitle' }), lede = h('p', { id: 'stLede', class: 'st-lede' }), label = h('p', { id: 'stLabel', class: 'st-label', hidden: true });
  const canvas = h('div', { id: 'stCanvas', class: 'studio-canvas' });
  const controls = h('div', { id: 'stControls', class: 'studio-controls' });
  const status = h('p', { id: 'stStatus', class: 'st-status', role: 'status', 'aria-live': 'polite' });
  const main = h('div', { class: 'studio-main' }, h('header', { class: 'studio-head' }, title, lede, label), canvas, controls, status);
  const inspEl = h('div', { class: 'insp' });
  const inspector = h('aside', { class: 'studio-inspector', 'aria-label': st('inspAria') }, h('details', { open: true }, h('summary', { text: st('inspAria') }), inspEl));
  root.replaceChildren(nav, main, inspector);
  root.classList.add('studio-workspace');

  // The application may pass the selection it shares with the board view and the workspace.
  const store = api.store || createSelectionStore((id) => !!model && model.has(id));
  const getEvidence = () => evidence || (evidence = mapEvidence(model, api.passport()));

  const otherBoard = () => (state.other ? { board: state.other, title: state.other.title } : null);
  // Controls that let a scene ask for the second file. The file stays in the browser, like the first one.
  function otherPicker(onChange) {
    const input = h('input', { type: 'file', accept: '.kicad_pcb,.brd', class: 'vh', id: 'stOtherFile' });
    input.addEventListener('change', () => { const f = input.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { api.setOther(String(r.result), f.name); refreshOther(); onChange(); }; r.readAsText(f); });
    const box = h('div', { class: 'st-other' }, h('label', { class: 'filebtn', for: 'stOtherFile' }, input, h('span', { text: st('otherPick') })));
    if (state.sample && state.sample.vs) box.append(button(st('otherBundled', state.sample.vs.title), async () => { const res = await fetch(state.sample.vs.file); api.setOther(await res.text(), state.sample.vs.title); refreshOther(); onChange(); }, { id: 'stOtherBundled' }));
    if (state.other) box.append(h('span', { class: 'st-otherName', text: st('otherLoaded', state.other.title) }));
    return box;
  }
  function refreshOther() { if (model) model.capabilities.revision = !!state.other; inspector_.render(); }

  const disposers = new Map();
  function makeContext(id, opts, signal) {
    controls.replaceChildren(); status.textContent = ''; label.hidden = true; label.textContent = '';
    return {
      id, opts: opts || {}, signal, model, board: model.board, source: state.source, store, st, num: api.num, slug: api.slug,
      perf: api.perf, motion: api.motion, controls, lang: () => state.lang,
      setLabel(text) { label.textContent = text || ''; label.hidden = !text; },
      status(text) { status.textContent = text || ''; },
      other: otherBoard, otherPicker, reopen: (o) => open(id, o),
      passport: api.passport, fileText: api.fileText, evidence: getEvidence,
      renderSVG: api.renderSVG, download: api.download, toast: api.toast, openScene: open,
      scenes: SCENES, controller: () => controller, setMode: api.setMode, tour: () => tour,
    };
  }
  function onState({ id, state: s, error, root: sceneRoot }) {
    root.dataset.scene = id; root.dataset.state = s;
    root.dataset.mounted = String(controller.stats.mounted); root.dataset.disposed = String(controller.stats.disposed);
    if (s === 'error') {
      status.textContent = st('sceneFailed');
      sceneRoot.append(h('div', { class: 'scene-error', role: 'alert' },
        h('strong', { text: st('sceneFailed') }), h('p', { text: String((error && error.message) || error) }),
        h('div', { class: 'actions tight' }, button(st('retry'), () => { retries++; open(id, lastOpts); }, { id: 'stRetry', class: '' }), button(st('toEngineering'), () => api.setMode('engineering'), { id: 'stToEngineering' }))));
    }
  }
  // A browser may remember that a module failed to load. A retry therefore asks for it under a fresh URL.
  let retries = 0;
  const controller = createSceneController({ host: canvas, load: (id) => import(`./scenes/${SCENES.find((s) => s.id === id).file}${retries ? `?retry=${retries}` : ''}`), makeContext, onState });
  const inspector_ = createInspector({ el: inspEl, api: { st, store, num: api.num, renderSVG: api.renderSVG, evidence: getEvidence, openScene: (id, o) => open(id, o) } });

  function renderNav() {
    navList.replaceChildren(...SCENES.map((s, i) => h('li', {}, h('button', {
      type: 'button', class: 'scene-link', dataset: { scene: s.id }, 'aria-current': s.id === sceneId ? 'true' : null,
      onclick: () => { tour.stop(false); open(s.id); },
    }, h('span', { class: 'n', text: String(i + 1).padStart(2, '0') }), h('span', { class: 'l', text: st('scene.' + s.id) })))));
  }
  navList.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const btns = [...navList.querySelectorAll('button')], i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    btns[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length].focus(); e.preventDefault();
  });

  function ensureModel() {
    const board = state.board;
    if (model && model.board === board && model.sha === state.source.sha256) return;
    model = buildModel(board, { source: state.source });
    model.sha = state.source.sha256;
    model.capabilities.revision = !!state.other;
    evidence = null;
    if (store.getState().boardId !== model.boardId) store.reset(model.boardId);
    inspector_.setModel(model);
  }
  async function open(id = sceneId, opts = {}) {
    if (!state.board || !SCENES.some((s) => s.id === id)) return false;
    active = true; root.hidden = false; sceneId = id; lastOpts = opts;
    ensureModel();
    const fi = api.focusIndex ? api.focusIndex() : null;
    if (fi !== null && !store.getState().entityId) store.select(`component:${fi}`, 'immersive');   // carry the part focused in the board view
    const ko = state.lang === 'ko';
    title.textContent = st('scene.' + id); lede.textContent = st('lede.' + id);
    root.lang = ko ? 'ko' : 'en';
    renderNav();
    api.onScene(id);
    return controller.open(id, opts);
  }
  function close() { if (!active) return; tour.stop(false); active = false; controller.close(); root.hidden = true; delete root.dataset.state; }
  const tour = createTour({ root, st, motion: api.motion, perf: api.perf, open: (id, o) => open(id, o), getModel: () => model, getOther: otherBoard, num: api.num });

  const onVis = () => { if (!active) return; document.hidden ? controller.pause() : controller.resume(); };
  document.addEventListener('visibilitychange', onVis);
  const ro = 'ResizeObserver' in globalThis ? new ResizeObserver(() => { if (active) controller.resize(); }) : null;
  if (ro) ro.observe(canvas);

  // Read-only diagnostics for the browser tests: how many scenes are alive and whether any animation is still running.
  globalThis.pcbStudioDiagnostics = () => ({ ...controller.stats, alive: controller.stats.mounted - controller.stats.disposed, animations: api.motion.running, listeners: store.size, scene: controller.id, tour: tour.active });
  return {
    open, close, store, controller, st,
    get active() { return active; }, get scene() { return sceneId; }, get model() { return model; },
    onBoard() {
      evidence = null;
      if (!active) { model = null; return; }
      if (!model || model.board !== state.board || model.sha !== state.source.sha256) { tour.stop(false); ensureModel(); open(sceneId); }
    },
    onPassportChange() { evidence = null; },
    onOther() { refreshOther(); },
    onLang() { nav.setAttribute('aria-label', st('navAria')); if (active) { open(sceneId, lastOpts); tour.relabel(); } },
    tour,
  };
}
