// Layer stack: the copper layers of the board pulled apart in the order the file lists them.
// Built with CSS 3D transforms on per-layer SVGs cut from the viewer's own drawing, so it needs no WebGL
// and has nothing to fall back from. The spacing is exaggerated for reading; it is not the board thickness.
import { viaPillars } from './finish.js';

const R = (v) => Math.round(v * 1000) / 1000;
const PILLARS_WHILE_MOVING = 250;

export function openExploded({ container, svg, board, planes, t, perf, motion, num, finishes = [] }) {
  const [x0, y0, x1, y1] = board.bbox;
  const m = 2;
  const vb = [x0 - m, y0 - m, x1 - x0 + m * 2, y1 - y0 + m * 2].map(R);
  const style = svg.querySelector('style') ? svg.querySelector('style').outerHTML : '';
  const theme = (svg.getAttribute('class') || '').includes('theme-layers') ? 'layers' : 'real';
  const grab = (name) => { const g = svg.querySelector(`g.lay[data-layer="${CSS.escape(name)}"]`); if (!g) return ''; const c = g.cloneNode(true); c.removeAttribute('style'); return c.outerHTML; };
  const subs = [...svg.querySelectorAll('.sub, .ol')].map((e) => { const c = e.cloneNode(true); c.removeAttribute('pathLength'); return c.outerHTML; }).join('');
  const extra = { F: ['F.Pads', 'TH', 'Vias', 'Holes', 'F.Silk'], B: ['B.Pads', 'B.Silk'] };

  const scene = document.createElement('div');
  scene.className = 'exscene'; scene.tabIndex = 0;
  scene.setAttribute('role', 'group'); scene.setAttribute('aria-label', t('xpAria'));
  const stack = document.createElement('div');
  stack.className = 'exstack';
  scene.append(stack);

  const side = document.createElement('div');
  side.className = 'exside';
  const legend = document.createElement('ol');
  legend.className = 'exlegend';

  let solo = null;
  const els = [];
  const applySolo = () => {
    for (const p of els) { p.plane.classList.toggle('dim', solo !== null && solo !== p.name); p.btn.setAttribute('aria-pressed', String(solo === p.name)); }
  };
  planes.forEach((pl, i) => {
    const plane = document.createElement('div');
    plane.className = 'explane'; plane.dataset.layer = pl.name; plane.style.setProperty('--i', i);
    const names = [pl.name, ...(pl.outer ? extra[pl.outer] : [])];
    plane.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" class="pcb theme-${theme} side-${pl.outer === 'B' ? 'B' : 'F'}" aria-hidden="true">${style}${subs}${names.map(grab).join('')}</svg>`;
    stack.append(plane);
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'exlayer'; btn.setAttribute('aria-pressed', 'false');
    const b = document.createElement('b'); b.textContent = pl.name;
    const s = document.createElement('span'); s.textContent = t('xpLayer')(pl.type, num(pl.segments), num(pl.length), pl.zones);
    btn.append(b, s);
    btn.onclick = () => { solo = solo === pl.name ? null : pl.name; applySolo(); };
    li.append(btn); legend.append(li);
    els.push({ plane, btn, name: pl.name });
  });
  stack.style.setProperty('--mid', (planes.length - 1) / 2);
  // Plated barrels between planes. Each is its own 3D layer; past a few hundred they cost more than a frame
  // while the stack moves (measured: docs/QA_REPORT.md), so on such boards they step aside while it turns
  // and all come back when it stops. None is ever left out at rest.
  const pillars = finishes.includes('pillars') && planes.length > 1 ? viaPillars(board, planes, vb) : [];
  stack.append(...pillars);
  stack.classList.toggle('many', pillars.length > PILLARS_WHILE_MOVING);
  let still = 0;
  const moving = (ms) => { scene.classList.add('moving'); clearTimeout(still); if (ms !== undefined) still = setTimeout(() => scene.classList.remove('moving'), ms); };

  const label = document.createElement('label');
  label.className = 'exgap';
  const lt = document.createElement('span'); lt.textContent = t('xpGap');
  const range = document.createElement('input');
  range.type = 'range'; range.min = '0'; range.max = '100'; range.value = '0'; range.id = 'exGap';
  label.append(lt, range);
  const note = document.createElement('p');
  note.className = 'hint'; note.textContent = t('xpNote')(board.thickness);
  side.append(legend, label, note);
  container.replaceChildren(scene, side);

  const state = { rx: 58, rz: -32, gap: 0 };
  const apply = () => { stack.style.setProperty('--rx', state.rx + 'deg'); stack.style.setProperty('--rz', state.rz + 'deg'); stack.style.setProperty('--gap', state.gap); };
  const fit = () => {
    const r = scene.getBoundingClientRect();
    if (!r.width) return;
    const k = Math.min((r.width * 0.62) / vb[2], (r.height * 0.8) / vb[3]);
    stack.style.setProperty('--w', Math.round(vb[2] * k) + 'px'); stack.style.setProperty('--h', Math.round(vb[3] * k) + 'px');
    stack.style.setProperty('--unit', Math.max(0.5, Math.min(r.width, r.height) / (planes.length * 130)).toFixed(3) + 'px');
  };
  fit(); apply();
  const ro = 'ResizeObserver' in globalThis ? new ResizeObserver(fit) : null;
  if (ro) ro.observe(scene);

  range.oninput = () => { state.gap = +range.value; apply(); moving(250); };
  const target = 62;
  moving();
  const opening = motion.tween({ duration: perf.tier === 'low' ? 350 : 900, update: (k) => { state.gap = Math.round(target * k); range.value = String(state.gap); apply(); } });
  opening.finished.then(() => { if (!drag) moving(0); });

  let drag = null;
  scene.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; scene.setPointerCapture(e.pointerId); opening.cancel(); moving(); });
  scene.addEventListener('pointermove', (e) => {
    if (!drag) return;
    state.rz += (e.clientX - drag.x) * 0.4; state.rx = Math.max(15, Math.min(82, state.rx - (e.clientY - drag.y) * 0.3));
    drag = { x: e.clientX, y: e.clientY }; apply();
  });
  const end = () => { drag = null; moving(150); };
  scene.addEventListener('pointerup', end); scene.addEventListener('pointercancel', end);
  scene.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') state.rz -= 8; else if (e.key === 'ArrowRight') state.rz += 8;
    else if (e.key === 'ArrowUp') state.rx = Math.max(15, state.rx - 6); else if (e.key === 'ArrowDown') state.rx = Math.min(82, state.rx + 6);
    else if (e.key === '0') { state.rx = 58; state.rz = -32; }
    else return;
    e.preventDefault(); apply(); moving(250);
  });

  return { close() { clearTimeout(still); opening.cancel(); if (ro) ro.disconnect(); container.replaceChildren(); } };
}
