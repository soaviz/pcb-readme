// Exhibition Mode: a fullscreen, self-running presentation of one board. The camera visits real places on the
// board and each caption states values the parser read from the file. Sound is off until the person turns it on.
import { renderSVG } from '../src/core.js';
import { createCameraDirector } from './CameraDirector.js';
import { tourStops, frameBox, layerPlanes } from './GeometryAdapter.js';

const R = (v) => Math.round(v * 1000) / 1000;
const HOLD = 5200;

export function openExhibition({ root, board, source, t, perf, motion, num, onClose }) {
  const q = (s) => root.querySelector(s);
  const stage = q('#exStage');
  stage.innerHTML = renderSVG(board, { theme: 'real', side: 'F', title: false });
  const svg = stage.firstElementChild;
  svg.removeAttribute('width'); svg.removeAttribute('height');
  const b0 = svg.viewBox.baseVal;
  const home = [b0.x, b0.y, b0.width, b0.height];
  let view = [...home];
  const camera = createCameraDirector({ getView: () => view, setView: (v) => { view = v; svg.setAttribute('viewBox', v.map(R).join(' ')); }, getHome: () => home, motion });

  const s = board.stats;
  const stops = tourStops(board, 3);
  const aspect = () => { const r = stage.getBoundingClientRect(); return r.height ? r.width / r.height : 1; };
  const centre = (k) => [home[0] + (home[2] * (1 - k)) / 2, home[1] + (home[3] * (1 - k)) / 2, home[2] * k, home[3] * k];
  function buildShots() {
    const repo = source && source.repository ? source.repository.replace(/^https:\/\/github\.com\//, '') : '';
    const lic = source && source.license && source.license.name;
    const layers = layerPlanes(board);
    const shots = [
      { kicker: t('exOnDisplay'), title: board.title, sub: repo ? t('exSource')(repo, lic) : t('exLocal'), view: home },
      { kicker: t('exOutline'), title: `${s.width} × ${s.height} mm`, sub: t('exArea')(s.area), view: home },
      { kicker: t('exCopper'), title: t('exLayers')(s.layers), sub: layers.map((l) => `${l.name} ${num(l.length)} mm`).join(', '), view: centre(0.62) },
      { kicker: t('exComponents'), title: t('exParts')(num(s.components)), sub: t('exPlacement')(s.smd, s.tht, s.front, s.back), view: home },
      ...stops.map((c, i) => ({
        kicker: t('exMostPads')(i + 1, stops.length), title: c.ref,
        sub: t('exPart')(c.value, c.footprint.includes(':') ? c.footprint.split(':').slice(1).join(':') : c.footprint, c.pads, c.nets.length),
        view: frameBox(c.box, { aspect: aspect(), pad: 3.4, min: 14 }),
      })),
      { kicker: t('exConnections'), title: t('exNets')(num(s.nets)), sub: t('exTracks')(num(s.vias), num(s.trackLength), s.minTrack), view: centre(0.8) },
      { kicker: t('exProvenance'), title: t('exExtracted'), sub: source && source.sha256 ? t('exHash')(source.sha256.slice(0, 16)) : t('exNoClaim'), view: home },
    ];
    return shots;
  }
  let shots = buildShots();

  let i = 0, token = 0, playing = !perf.reduced, hold = null, closed = false, audio = null, wentFull = false;

  function labels() {
    q('#exPlay').textContent = playing ? t('exPause') : t('exPlay');
    q('#exPlay').setAttribute('aria-pressed', String(playing));
    q('#exPrev').textContent = t('exPrev'); q('#exNext').textContent = t('exNext'); q('#exRestart').textContent = t('exRestart'); q('#exExit').textContent = t('exExit');
    q('#exSound').textContent = audio ? t('exSoundOn') : t('exSoundOff');
    q('#exSound').setAttribute('aria-pressed', String(!!audio));
    q('#exCount').textContent = `${i + 1} / ${shots.length}`;
    root.dataset.playing = String(playing);
  }
  function caption(sh) {
    const box = q('.excaption');
    q('#exKicker').textContent = sh.kicker; q('#exTitle').textContent = sh.title; q('#exSub').textContent = sh.sub;
    box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    root.dataset.shot = String(i);
  }
  async function show(n, { instant = false } = {}) {
    if (closed) return;
    i = (n + shots.length) % shots.length;
    const my = ++token;
    if (hold) { hold.cancel(); hold = null; }
    const sh = shots[i];
    caption(sh); labels();
    await camera.flyTo([...sh.view], { duration: instant ? 0 : 1600 });
    if (my !== token || closed || !playing) return;
    if (perf.tier === 'full') camera.drift(0.05, HOLD + 400);
    hold = motion.wait(HOLD);
    const ok = await hold.finished;
    if (ok && my === token && playing && !closed) show(i + 1);
  }
  function setPlaying(on) {
    playing = on;
    if (!on) { token++; if (hold) { hold.cancel(); hold = null; } camera.cancel(); labels(); } else show(i, { instant: true });
  }

  /* ambient sound: generated in the browser, nothing is downloaded. Starts only from the Sound button. */
  function soundOn() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC || audio) return;
    const ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    lp.connect(master); master.connect(ctx.destination);
    const oscs = [[55, 'sine', 0.5], [82.41, 'sine', 0.3], [110.4, 'triangle', 0.12]].map(([f, type, g]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const gn = ctx.createGain(); gn.gain.value = g; o.connect(gn); gn.connect(lp); o.start(); return o;
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 0.015; lfo.connect(lg); lg.connect(master.gain); lfo.start();
    master.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2);
    audio = { ctx, stop() { try { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => { for (const o of [...oscs, lfo]) o.stop(); ctx.close(); }, 500); } catch { /* already closed */ } } };
  }
  function soundOff() { if (audio) { audio.stop(); audio = null; } }
  const onVis = () => { if (audio) (document.hidden ? audio.ctx.suspend() : audio.ctx.resume()); };

  const controls = () => [...root.querySelectorAll('.exbar button')];
  function onKey(e) {
    if (e.key === 'Escape') { close(); }
    else if (e.key === ' ' || e.key === 'k') { if (e.target.tagName === 'BUTTON' && e.key === ' ') return; setPlaying(!playing); }
    else if (e.key === 'ArrowRight') show(i + 1);
    else if (e.key === 'ArrowLeft') show(i - 1);
    else if (e.key === 'r') show(0);
    else if (e.key === 'm') { audio ? soundOff() : soundOn(); labels(); }
    else if (e.key === 'Tab') {
      const c = controls(); const first = c[0], last = c[c.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      return;
    } else return;
    e.preventDefault();
  }
  const onFs = () => { if (wentFull && !document.fullscreenElement) close(); };

  function close() {
    if (closed) return;
    closed = true; token++;
    if (hold) hold.cancel();
    camera.cancel(); soundOff();
    root.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', onFs);
    document.removeEventListener('visibilitychange', onVis);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.documentElement.classList.remove('exhibiting');
    root.hidden = true;
    stage.replaceChildren();
    onClose();
  }

  q('#exPlay').onclick = () => setPlaying(!playing);
  q('#exPrev').onclick = () => show(i - 1);
  q('#exNext').onclick = () => show(i + 1);
  q('#exRestart').onclick = () => show(0);
  q('#exSound').onclick = () => { audio ? soundOff() : soundOn(); labels(); };
  q('#exExit').onclick = close;
  root.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', onFs);
  document.addEventListener('visibilitychange', onVis);

  root.hidden = false;
  document.documentElement.classList.add('exhibiting');
  if (root.requestFullscreen) root.requestFullscreen().then(() => { wentFull = true; }).catch(() => {});
  q('#exPlay').focus();
  show(0, { instant: true });

  return { close, relabel() { shots = buildShots(); caption(shots[i]); labels(); }, get index() { return i; }, get count() { return shots.length; } };
}
