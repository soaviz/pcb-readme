// Guided exhibition: walks through the scenes that can run for the loaded board, in a fixed order, and says
// plainly which ones it skips and why. It drives the same scene controller as manual navigation, so there is
// one animation loop and one active scene at a time. Sound is off until the person turns it on.
import { createAmbient } from '../../viz/ambient.js';
import { densityGrid } from '../../src/intelligence/density.js';
import { trackDiff } from '../../src/intelligence/revision-diff.js';
import { h, button } from '../renderers/axo.js';

const HOLD = 6500;
export const ORDER = ['intro', 'anatomy', 'constellation', 'intelligence', 'routing', 'placement', 'dna', 'universe', 'density', 'via', 'outro'];

// Which chapters can run for this board. A skipped chapter carries the reason shown to the person.
export function planChapters(model, other) {
  const c = model.capabilities, b = model.board;
  const tracks = b.segs.length + b.arcs.length;
  const reason = { constellation: c.netMembership ? null : 'skipNoNets', routing: tracks ? null : 'skipNoTracks', placement: other ? null : 'skipNoOther', universe: model.components.length ? null : 'skipNoComponents', density: tracks ? null : 'skipNoTracks', via: model.vias.length ? null : 'skipNoVias' };
  return ORDER.map((id) => ({ id, scene: id === 'intro' || id === 'outro' ? 'exhibition' : id, opts: id === 'intro' || id === 'outro' ? { card: id } : {}, skip: reason[id] || null }));
}

export function createTour({ root, st, motion, perf, open, getModel, getOther, num }) {
  const ambient = createAmbient();
  let chapters = [], i = 0, token = 0, playing = false, hold = null, active = false, speed = 1;
  const kicker = h('p', { class: 'tour-kicker', id: 'tourKicker' }), caption = h('p', { class: 'tour-caption', id: 'tourCaption', 'aria-live': 'polite' }), count = h('span', { class: 'excount', id: 'tourCount' });
  const playBtn = button('', () => setPlaying(!playing), { id: 'tourPlay', class: '' });
  const soundBtn = button('', () => { ambient.on ? ambient.stop() : ambient.start(); labels(); }, { id: 'tourSound', 'aria-pressed': 'false' });
  const speedSel = h('select', { id: 'tourSpeed' }, ...[0.5, 1, 2].map((v) => h('option', { value: String(v), text: `${v}×`, selected: v === 1 })));
  speedSel.addEventListener('change', () => { speed = Number(speedSel.value); if (playing) show(i, true); });
  const prevBtn = button('', () => step(-1), { id: 'tourPrev' }), nextBtn = button('', () => step(1), { id: 'tourNext' }), restartBtn = button('', () => show(first()), { id: 'tourRestart' }), exitBtn = button('', () => stop(), { id: 'tourExit' });
  const bar = h('div', { class: 'st-tour', id: 'stTour', hidden: true, role: 'region' }, h('div', { class: 'tour-text' }, kicker, caption), h('div', { class: 'tour-ctl' }, playBtn, prevBtn, nextBtn, restartBtn, count, speedSel, soundBtn, exitBtn));
  root.append(bar);

  const runnable = () => chapters.map((c, k) => (c.skip ? -1 : k)).filter((k) => k >= 0);
  const first = () => runnable()[0] ?? 0;
  function labels() {
    playBtn.textContent = playing ? st('pause') : st('play'); playBtn.setAttribute('aria-pressed', String(playing));
    prevBtn.textContent = st('tourPrev'); nextBtn.textContent = st('tourNext'); restartBtn.textContent = st('tourRestart'); exitBtn.textContent = st('tourExit');
    soundBtn.textContent = ambient.on ? st('soundOn') : st('soundOff'); soundBtn.setAttribute('aria-pressed', String(ambient.on));
    speedSel.setAttribute('aria-label', st('tourSpeed')); bar.setAttribute('aria-label', st('scene.exhibition'));
    const run = runnable();
    count.textContent = `${run.indexOf(i) + 1} / ${run.length}`;
    root.dataset.tour = active ? (playing ? 'playing' : 'paused') : ''; root.dataset.chapter = active ? chapters[i].id : '';
  }
  function captionFor(id) {
    const m = getModel(), b = m.board, s = b.stats, other = getOther();
    if (id === 'intro') return st('tour.intro', b.title, m.source.repository ? m.source.repository.replace(/^https:\/\/github\.com\//, '') : st('localFile'));
    if (id === 'anatomy') return st('tour.anatomy', s.layers, num(s.trackLength));
    if (id === 'constellation') return st('tour.constellation', num(m.components.length), num(m.nets.length));
    if (id === 'intelligence') return st('tour.intelligence', m.source.sha256 ? m.source.sha256.slice(0, 12) : st('unknown'));
    if (id === 'routing') { if (!other) return st('tour.routingReveal', num(s.tracks)); const d = trackDiff(other.board, b); return st('tour.routingDiff', num(d.added.length), num(d.removed.length), num(d.unchanged.length)); }
    if (id === 'placement') return st('tour.placement', other.title, b.title);
    if (id === 'dna') return st('tour.dna', s.layers, num(m.components.length), num(m.vias.length));
    if (id === 'universe') return st('tour.universe', num(m.components.length));
    if (id === 'density') return st('tour.density', densityGrid(b, { cell: 1 }).max.toFixed(2));
    if (id === 'via') return st('tour.via', num(m.vias.length), num(m.vias.filter((v) => v.span.known).length));
    return st('tour.outro');
  }
  async function show(k, keepScene = false) {
    if (!active) return;
    i = k;
    const my = ++token;
    if (hold) { hold.cancel(); hold = null; }
    const ch = chapters[i];
    kicker.textContent = st('scene.' + (ch.scene === 'exhibition' ? 'exhibition' : ch.id)); caption.textContent = captionFor(ch.id);
    labels();
    if (!keepScene) await open(ch.scene, { ...ch.opts, tour: true });
    if (my !== token || !active || !playing) return;
    hold = motion.wait(HOLD / speed);
    const ok = await hold.finished;
    if (!ok || my !== token || !active || !playing) return;
    const run = runnable(), at = run.indexOf(i);
    if (at === run.length - 1) { playing = false; labels(); } else show(run[at + 1]);   // stop on the last chapter
  }
  function step(dir) { const run = runnable(), at = run.indexOf(i); show(run[(at + dir + run.length) % run.length]); }
  function setPlaying(on) { playing = on; if (!on) { token++; if (hold) { hold.cancel(); hold = null; } labels(); } else show(i, true); }
  const onKey = (e) => { if (!active || e.key !== 'Escape' || e.defaultPrevented) return; stop(); };
  const onVis = () => ambient.hidden(document.hidden);

  function start() {
    chapters = planChapters(getModel(), getOther());
    active = true; playing = !perf.reduced; bar.hidden = false;
    root.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onVis);
    // If the run was left before the request resolved, do not stay in fullscreen.
    if (root.requestFullscreen) root.requestFullscreen().then(() => { if (!active && document.fullscreenElement === root) document.exitFullscreen().catch(() => {}); }).catch(() => {});
    show(first());
    playBtn.focus();
  }
  // leave(false): the person navigated away by hand; do not reopen the start page.
  function stop(reopen = true) {
    if (!active) return;
    active = false; playing = false; token++;
    if (hold) { hold.cancel(); hold = null; }
    ambient.stop(); bar.hidden = true;
    root.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis);
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    labels();
    if (reopen) open('exhibition');
  }
  return { start, stop, get active() { return active; }, get playing() { return playing; }, relabel: () => { if (active) { caption.textContent = captionFor(chapters[i].id); labels(); } }, plan: () => planChapters(getModel(), getOther()) };
}
