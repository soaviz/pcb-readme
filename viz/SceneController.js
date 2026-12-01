// SceneController: the one object app.js talks to. It owns the immersive behaviour on top of the existing
// SVG viewer: the Circuit Awakening sequence, Component Focus, Net Pulse, the layer stack, the identity card
// and the exhibition. The engineering viewer keeps working with none of this loaded or running.
import { createPerformanceManager } from './PerformanceManager.js';
import { createMotionEngine } from './MotionEngine.js';
import { createCameraDirector } from './CameraDirector.js';
import { createInteractionManager } from './InteractionManager.js';
import { components, frameBox, layerPlanes } from './GeometryAdapter.js';
import { makeIdentityCard, IDENTITY_SIZE } from './identity-card.js';
import { applyFinish, chosenFinishes } from './finish.js';

const NS = 'http://www.w3.org/2000/svg';
const MODES = ['immersive', 'engineering', 'studio', 'workspace'];
const R = (v) => Math.round(v * 1000) / 1000;

export function createScene(api) {
  const { $, $$, state, t } = api;
  const perf = createPerformanceManager();
  const motion = createMotionEngine(perf);
  const finishes = chosenFinishes();
  const camera = createCameraDirector({ getView: api.view.get, setView: api.view.set, getHome: api.view.home, motion });

  let current = null;            // board the overlays were built for
  let comps = [], byRef = new Map();
  let focusRef = null, focusComp = null, netName = null, showAllNets = false;
  let awake = null;              // running awakening: { timers: [], svg }
  let exploded = null, exhibit = null, idUrl = null, idTimer = 0;

  const immersive = () => state.mode === 'immersive';
  const board = () => api.cur();
  const interactive = () => immersive() && state.view === 'A' && !exploded;
  const mirrorSum = () => (state.side === 'B' ? board().bbox[0] + board().bbox[2] : null);
  const svgEl = () => $('#stage svg');
  const aspect = () => { const r = $('#stage').getBoundingClientRect(); return r.height ? r.width / r.height : 1; };
  const frame = (box, pad, min = 14) => frameBox(box, { aspect: aspect(), pad, min, mirrorSum: mirrorSum() });

  /* ---------- overlay layer inside the stage SVG ---------- */
  function vizLayer() {
    const svg = svgEl();
    if (!svg) return null;
    let g = svg.querySelector('g.viz');
    if (!g) {
      g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'viz');
      const hits = svg.querySelector('g.hits');
      (hits ? hits.parentNode : svg).insertBefore(g, hits || null); // under the hit targets, so parts stay clickable
    }
    return g;
  }
  const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  function clearViz() { const g = svgEl() && svgEl().querySelector('g.viz'); if (g) g.replaceChildren(); }

  const holeOf = (c, p = 0.6) => `M${R(c.box.x0 - p)} ${R(c.box.y0 - p)}H${R(c.box.x1 + p)}V${R(c.box.y1 + p)}H${R(c.box.x0 - p)}Z`;
  function drawSpot(c) {
    const g = vizLayer();
    if (!g) return;
    g.replaceChildren();
    const [x0, y0, x1, y1] = board().bbox;
    const m = 400;
    const hole = holeOf(c);
    g.append(
      el('path', { class: 'spot', d: `M${R(x0 - m)} ${R(y0 - m)}H${R(x1 + m)}V${R(y1 + m)}H${R(x0 - m)}Z${hole}` }),
      // A pool of light on the part (surface finish, decoration only; hidden unless the finish includes it).
      el('circle', { class: 'lamp', cx: R(c.box.cx), cy: R(c.box.cy), r: R(Math.max(c.box.w, c.box.h) * 0.95 + 1.5) }),
      el('path', { class: 'ring', d: hole }),
    );
  }

  /* ---------- Circuit Awakening ---------- */
  function finishAwaken() {
    if (!awake) return;
    for (const w of awake.timers) w.cancel();
    const svg = awake.svg;
    svg.classList.remove('awaken', 'draw');
    for (const e of svg.querySelectorAll('[pathLength]')) e.removeAttribute('pathLength');
    for (const g of svg.querySelectorAll('g.lay')) g.style.removeProperty('--d');
    awake = null;
    setReadout(t('rdReady'));
    $('#stage').dataset.awake = 'done';
  }
  function setReadout(text) { const r = $('#readout'); if (r) r.textContent = text || ''; }

  function awaken() {
    finishAwaken();
    const svg = svgEl();
    const b = board();
    const stage = $('#stage');
    if (!svg || !b) return;
    if (perf.reduced) { stage.dataset.awake = 'done'; setReadout(t('rdReady')); return; }
    stage.dataset.awake = 'running';
    const draw = perf.canDrawTracks(b.segs.length + b.arcs.length);
    const fast = perf.tier === 'low';
    const step = fast ? 140 : 260, base = fast ? 200 : 450;
    // Copper appears from the far side of the stack to the near side, the order the layers are stacked in the file.
    const order = state.side === 'B' ? [...b.copper] : [...b.copper].reverse();
    const layers = layerPlanes(b);
    const timers = [];
    const at = (ms, fn) => { const w = motion.wait(ms); w.finished.then((ok) => { if (ok && awake && awake.svg === svg) fn(); }); timers.push(w); };
    order.forEach((name, i) => {
      const g = svg.querySelector(`g.lay[data-layer="${CSS.escape(name)}"]`);
      if (g) g.style.setProperty('--d', `${base + i * step}ms`);
      const l = layers.find((x) => x.name === name);
      at(base + i * step, () => setReadout(t('rdLayer')(name, l ? l.segments : 0)));
    });
    const copperEnd = base + order.length * step + (draw ? 700 : 300);
    svg.style.setProperty('--pads', `${copperEnd}ms`);
    svg.style.setProperty('--silk', `${copperEnd + 400}ms`);
    if (draw) for (const e of svg.querySelectorAll('path.sub, .lay .trk')) e.setAttribute('pathLength', '1');
    svg.classList.toggle('draw', draw);
    svg.classList.add('awaken');
    awake = { svg, timers };
    setReadout(t('rdOutline')(b.stats.width, b.stats.height));
    at(copperEnd, () => setReadout(t('rdParts')(b.stats.components, b.stats.pads, b.stats.vias)));
    at(copperEnd + 400, () => setReadout(t('rdSilk')));
    at(copperEnd + 900, finishAwaken);
  }

  /* ---------- Component Focus ---------- */
  function renderFocus() {
    const box = $('#focus');
    const c = focusComp;
    box.hidden = !c;
    if (!c) { box.replaceChildren(); return; }
    const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const head = h('div', 'fhead');
    const close = h('button', 'ghost fclose', t('fRelease'));
    close.type = 'button'; close.onclick = () => release();
    head.append(h('strong', 'fref', c.ref), h('span', 'fside', c.side === 'B' ? t('fBack') : t('fFront')), close);
    const facts = h('dl', 'ffacts');
    const pkg = c.footprint.includes(':') ? c.footprint.split(':').slice(1).join(':') : c.footprint;
    for (const [k, v] of [[t('fValue'), c.value || '-'], [t('fPackage'), pkg || '-'], [t('fPads'), String(c.pads)], [t('fNets'), String(c.nets.length)]]) facts.append(h('dt', '', k), h('dd', '', v));
    const nets = h('div', 'fnets');
    nets.setAttribute('role', 'group'); nets.setAttribute('aria-label', t('fNetsLabel'));
    const limit = showAllNets ? c.nets.length : 10;
    for (const name of c.nets.slice(0, limit)) {
      const b = h('button', 'net', name);
      b.type = 'button'; b.dataset.net = name; b.setAttribute('aria-pressed', String(name === netName));
      b.onclick = () => showNet(name === netName ? null : name);
      nets.append(b);
    }
    if (c.nets.length > limit) { const more = h('button', 'net more', t('fMore')(c.nets.length - limit)); more.type = 'button'; more.onclick = () => { showAllNets = true; renderFocus(); }; nets.append(more); }
    const info = h('p', 'fnetinfo'); info.id = 'netInfo';
    info.textContent = c.nets.length ? t('fPick') : t('fNoNets');
    const nav = h('div', 'fnav');
    const prev = h('button', 'ghost', t('fPrev')); prev.type = 'button'; prev.onclick = () => step(-1);
    const next = h('button', 'ghost', t('fNext')); next.type = 'button'; next.onclick = () => step(1);
    nav.append(prev, next, h('span', 'fcount', `${comps.indexOf(c) + 1} / ${comps.length}`));
    box.replaceChildren(head, facts, nets, info, h('p', 'fnote', t('fNote')), nav);
  }

  // `index` (position of the footprint in the file) picks the exact part when several share a reference.
  function focus(ref, { fly = true, scroll = false, index = null } = {}) {
    const c = (index !== null && comps.find((x) => x.index === index)) || byRef.get(ref);
    if (!c || !interactive()) return;
    finishAwaken();
    if (c !== focusComp) showAllNets = false;
    focusRef = c.ref; focusComp = c; netName = null;
    if (api.onFocus) api.onFocus(c.index);
    api.highlight([ref]);
    drawSpot(c);
    renderFocus();
    $('#stage').dataset.focus = ref;
    setReadout('');
    if (scroll) $('#stage').scrollIntoView({ block: 'nearest', behavior: perf.reduced ? 'auto' : 'smooth' });
    if (fly) camera.flyTo(frame(c.box, 3.2), { duration: 850 });
  }
  // keepSelection: the shared selection survives (used when the person moves on to the studio with a part in focus).
  function release({ fly = true, keepSelection = false } = {}) {
    if (!focusRef) return;
    focusRef = null; focusComp = null; netName = null;
    if (api.onFocus && !keepSelection) api.onFocus(null);
    clearViz();
    renderFocus();
    api.highlight([]);
    delete $('#stage').dataset.focus;
    if (immersive() && !exploded) setReadout(t('rdReady'));
    if (fly) camera.home({ duration: 700 });
  }
  function step(dir) {
    if (!comps.length || !interactive()) return;
    const i = focusComp ? comps.indexOf(focusComp) : (dir > 0 ? -1 : 0);
    const next = comps[(i + dir + comps.length) % comps.length];
    focus(next.ref, { index: next.index });
  }

  /* ---------- Net Pulse (lazy) ---------- */
  async function showNet(name) {
    const c = focusComp;
    if (!c) return;
    netName = name;
    for (const b of $$('#focus .net[data-net]')) b.setAttribute('aria-pressed', String(b.dataset.net === name));
    if (!name) { drawSpot(c); $('#netInfo').textContent = t('fPick'); setReadout(''); camera.flyTo(frame(c.box, 3.2), { duration: 700 }); return; }
    const mod = await import('./net-pulse.js');
    if (netName !== name || focusComp !== c) return;
    const wave = mod.drawNetPulse({ layer: vizLayer(), board: board(), net: name, from: c.ref, side: state.side, perf, motion });
    vizLayer().append(el('path', { class: 'ring', d: holeOf(c) }));
    const missed = wave.trace ? wave.trace.unreached.pads.length : 0;
    $('#netInfo').textContent = t('fNetInfo')(name, wave.counts) + (missed ? ' ' + t('fNetMissed')(missed, c.ref) : '');
    setReadout(t('npNote'));
    if (wave.box) {
      const b = wave.box, cb = c.box;
      const u = { x0: Math.min(b.x0, cb.x0), y0: Math.min(b.y0, cb.y0), x1: Math.max(b.x1, cb.x1), y1: Math.max(b.y1, cb.y1) };
      const box = { ...u, cx: (u.x0 + u.x1) / 2, cy: (u.y0 + u.y1) / 2, w: u.x1 - u.x0, h: u.y1 - u.y0 };
      camera.flyTo(frame(box, 1.3), { duration: 900 });
    }
  }

  /* ---------- layer stack (lazy) ---------- */
  async function toggleExplode(force) {
    const on = force ?? !exploded;
    const btn = $('#explode');
    if (!on) {
      if (exploded) { exploded.close(); exploded = null; }
      $('#exploded').hidden = true; $('#stage').hidden = false; $('#layers').hidden = false;
      btn.setAttribute('aria-pressed', 'false');
      return;
    }
    if (exploded || !svgEl()) return;
    finishAwaken(); release({ fly: false }); camera.cancel();
    api.view.set([...api.view.home()]);
    const mod = await import('./exploded.js');
    if (exploded || !immersive()) return;
    exploded = mod.openExploded({ container: $('#exploded'), svg: svgEl(), board: board(), planes: layerPlanes(board()), t, perf, motion, num: api.num, finishes });
    $('#exploded').hidden = false; $('#stage').hidden = true; $('#layers').hidden = true;
    btn.setAttribute('aria-pressed', 'true');
    setReadout('');
  }

  /* ---------- exhibition (lazy) ---------- */
  async function openExhibition() {
    if (exhibit || !state.board) return;
    finishAwaken(); camera.cancel();
    const opener = $('[data-mode="exhibition"]'); // Safari does not focus a clicked button, so name it
    const mod = await import('./exhibition.js');
    if (exhibit) return;
    exhibit = mod.openExhibition({
      root: $('#exhibit'), board: state.board, source: state.source, t, perf, motion, num: api.num, lang: () => state.lang,
      onClose: () => { exhibit = null; for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)); setTimeout(() => { if (opener && !exhibit) opener.focus(); }, 80); }, // after the browser has left fullscreen
    });
    for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === 'exhibition'));
  }

  /* ---------- Hardware Identity Card ---------- */
  function identitySvg() {
    return makeIdentityCard(state.board, { source: state.source, sha256: state.source.sha256, labels: t('idLabels') });
  }
  function refreshIdentity() {
    clearTimeout(idTimer);
    idTimer = setTimeout(() => {
      const img = $('#idCard');
      if (!img || !state.board) return;
      const url = URL.createObjectURL(new Blob([identitySvg()], { type: 'image/svg+xml' }));
      img.onload = () => { if (idUrl && idUrl !== url) URL.revokeObjectURL(idUrl); idUrl = url; };
      img.src = url;
      img.alt = t('idAlt')(state.board.title);
    }, 60);
  }
  function identityPng() {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([identitySvg()], { type: 'image/svg+xml' }));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = IDENTITY_SIZE.w * 2; c.height = IDENTITY_SIZE.h * 2;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
      };
      img.onerror = () => reject(new Error('PNG export failed'));
      img.src = url;
    });
  }

  /* ---------- modes ---------- */
  function applyMode() {
    const sec = $('#board');
    for (const m of MODES) sec.classList.toggle('mode-' + m, state.mode === m);
    for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === (exhibit ? 'exhibition' : state.mode)));
    $('#explode').hidden = !immersive();
    if (api.onStudio) api.onStudio(state.mode === 'studio');
    if (api.onWorkspace) api.onWorkspace(state.mode === 'workspace');
  }
  function setMode(mode) {
    if (mode === 'exhibition') { openExhibition(); return; }
    if (!MODES.includes(mode) || mode === state.mode) { applyMode(); return; }
    state.mode = mode;
    if (mode !== 'studio' && mode !== 'workspace') { try { localStorage.setItem('pcb-readme:mode', mode); } catch { /* storage is optional */ } }
    toggleExplode(false);
    if (mode !== 'immersive') { finishAwaken(); release({ fly: false, keepSelection: mode === 'studio' }); camera.cancel(); setReadout(''); }
    applyMode();
    if (mode === 'immersive' && state.board) awaken();
  }

  /* ---------- hooks called by app.js ---------- */
  function onMount() {
    const b = board();
    applyFinish(svgEl(), finishes);
    if (awake) { for (const w of awake.timers) w.cancel(); awake = null; } // the SVG was replaced; nothing left to animate
    if (b !== current) {
      current = b; comps = b ? components(b) : []; byRef = new Map(comps.map((c) => [c.ref, c]));
      focusRef = null; focusComp = null; netName = null; renderFocus();
      delete $('#stage').dataset.focus;
    }
    if (exploded) { toggleExplode(false); }
    if (focusComp && interactive()) { drawSpot(focusComp); api.highlight([focusRef]); if (netName) showNet(netName); }
    else if (focusRef) { focusRef = null; focusComp = null; netName = null; renderFocus(); }
    if (!awake && $('#stage').dataset.awake !== 'done') $('#stage').dataset.awake = 'done';
  }
  function onBoard() {
    camera.cancel();
    applyMode();
    refreshIdentity();
    if (immersive()) awaken(); else setReadout('');
  }
  function onPick(ref, o) {
    if (!interactive()) return;
    if (ref) focus(ref, o); else release();
  }
  function onLeave() {
    finishAwaken(); camera.cancel(); toggleExplode(false);
    if (exhibit) exhibit.close();
    focusRef = null; focusComp = null; netName = null; current = null; renderFocus(); setReadout('');
  }
  function onLang() {
    if (!state.board) return;
    renderFocus();
    if (focusRef && netName) showNet(netName);
    if (!awake) setReadout(immersive() && !exploded ? t('rdReady') : '');
    refreshIdentity();
    if (exploded) { toggleExplode(false); toggleExplode(true); }
    if (exhibit) exhibit.relabel();
  }

  const interaction = createInteractionManager({
    $, $$, stage: $('#stage'),
    isActive: interactive,
    onUserView: () => { camera.cancel(); finishAwaken(); },
    next: () => step(1), prev: () => step(-1), release: () => release(),
    hasFocus: () => !!focusRef,
    setMode, toggleExplode: () => toggleExplode(),
  });

  $('#idPng').onclick = async () => { try { api.download(`${api.slug(state.board.title)}-identity.png`, await identityPng()); } catch (e) { api.toast(e.message, true); } };
  $('#idSvg').onclick = () => api.download(`${api.slug(state.board.title)}-identity.svg`, identitySvg(), 'image/svg+xml');
  perf.onChange(() => { if (perf.reduced) finishAwaken(); });
  applyMode();

  return { get focusIndex() { return focusComp ? focusComp.index : null; }, perf, motion, camera, interaction, onMount, onBoard, onPick, onLeave, onLang, setMode, focus, release, refreshIdentity, awaken, finishAwaken };
}
