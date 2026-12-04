// Scene G, Circuit Universe. The assembled board as a place to move through: real copper on the ground plane,
// each component as a block over its real footprint extent. The blocks are abstract: a board file holds no
// component heights or 3D models, so their height is drawn for depth only and labelled as such.
import { createProjection, projectedBounds, splitBoardSvg, attachOrbit, planeProxies, svgToPng, h, button } from '../renderers/axo.js';

const NS = 'http://www.w3.org/2000/svg';
const HOME = { az: -28, el: 46, scale: 1 };

export async function mount(root, ctx) {
  const { st, model, store, board } = ctx;
  const parts = splitBoardSvg(ctx.renderSVG(board, { interactive: false, title: false, refs: false }));
  const [x0, y0, x1, y1] = board.bbox;
  const centre = [(x0 + x1) / 2, (y0 + y1) / 2];
  const view = { ...HOME, pivot: [...centre], side: 'F', user: false };
  ctx.setLabel(st('uniLabel'));

  const stage = h('div', { class: 'axo-stage', tabindex: '0', role: 'group', 'aria-label': st('uniAria') });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'axo universe'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', st('uniImg', model.components.length, board.title));
  const theme = parts.cls.includes('theme-layers') ? 'layers' : 'real';
  const ground = (side) => `<g class="plane pcb theme-${theme} side-${side}" data-side="${side}">${parts.outline}${(side === 'F' ? ['B.Cu', 'F.Cu', 'F.Pads', 'TH', 'Vias', 'Holes', 'F.Silk'] : ['F.Cu', 'B.Cu', 'B.Pads', 'TH', 'Vias', 'Holes', 'B.Silk']).map((n) => parts.groups[n] || '').join('')}</g>`;
  svg.innerHTML = `${parts.style}<g class="flipper">${ground('F')}${ground('B')}<g class="blocks"></g><g class="labels"></g></g><g class="dust" aria-hidden="true"></g>`;
  // While the view turns, the blocks are painted on this canvas instead of being moved as hundreds of SVG
  // polygons. Same geometry, same order, same colours. The SVG blocks return when the view rests.
  const fastCanvas = document.createElement('canvas');
  fastCanvas.className = 'blocks-canvas'; fastCanvas.setAttribute('aria-hidden', 'true'); fastCanvas.style.display = 'none';
  stage.append(svg, fastCanvas); root.append(stage);
  const flipper = svg.querySelector('.flipper'), blocksG = svg.querySelector('.blocks'), labelsG = svg.querySelector('.labels'), dustG = svg.querySelector('.dust');
  const planes = { F: svg.querySelector('.plane[data-side="F"]'), B: svg.querySelector('.plane[data-side="B"]') };

  // Height of a block: artistic, from the footprint extent, so small parts stay low. Not a measurement.
  const blockHeight = (c) => Math.max(0.35, Math.min(2.4, Math.min(c.box.w, c.box.h) * 0.45));
  const blocks = model.components.map((c) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'block'); g.dataset.id = c.id; g.dataset.side = c.side;
    g.innerHTML = '<polygon class="s"/><polygon class="s"/><polygon class="s"/><polygon class="s"/><polygon class="t"/>';
    const title = document.createElementNS(NS, 'title'); title.textContent = c.ref || `#${c.index}`; g.append(title);
    return { c, g, polys: [...g.querySelectorAll('polygon')], h: blockHeight(c) };
  });
  const big = [...model.components].sort((a, b) => b.pads - a.pads).slice(0, 14).map((c) => c.id);
  const labelEl = new Map(big.map((id) => { const t = document.createElementNS(NS, 'text'); t.textContent = model.label(id); labelsG.append(t); return [id, t]; }));

  function apply() {
    const flip = view.side === 'B';
    const proj = createProjection({ az: view.az, el: view.el, pivot: view.pivot });
    planes.F.style.display = flip ? 'none' : ''; planes.B.style.display = flip ? '' : 'none';
    planes[view.side].setAttribute('transform', proj.matrix(0));
    flipper.setAttribute('transform', flip ? 'scale(-1 1)' : '');
    const pt = (x, y, z) => { const p = proj.project(x, y, z); return `${p[0].toFixed(2)},${p[1].toFixed(2)}`; };
    const vis = blocks.filter((b) => b.c.side === view.side).map((b) => ({ b, d: proj.depth(b.c.box.cx, b.c.box.cy, 0) })).sort((a, b) => a.d - b.d);
    for (const b of blocks) if (b.c.side !== view.side && b.g.parentNode) b.g.remove();
    const fast = svg.classList.contains('moving') && !!fastCanvas.getContext;
    blocksG.style.display = fast ? 'none' : ''; labelsG.style.display = fast ? 'none' : ''; fastCanvas.style.display = fast ? '' : 'none';
    const sig = vis.map((v) => v.b.c.index).join(',');
    const reorder = sig !== lastOrder; lastOrder = sig;
    // which blocks are in the drawing, and in what order, is kept up to date even while the canvas paints them
    if (fast) { if (reorder) for (const { b } of vis) blocksG.append(b.g); }
    else for (const { b } of vis) {
      const { x0: a, y0: c, x1: d, y1: e } = b.c.box, z = b.h;
      const corners = [[a, c], [d, c], [d, e], [a, e]];
      const sides = corners.map((p, i) => { const q = corners[(i + 1) % 4]; return { pts: `${pt(p[0], p[1], 0)} ${pt(q[0], q[1], 0)} ${pt(q[0], q[1], z)} ${pt(p[0], p[1], z)}`, d: proj.depth((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0) }; }).sort((m, n) => m.d - n.d);
      sides.forEach((s, i) => b.polys[i].setAttribute('points', s.pts));
      b.polys[4].setAttribute('points', corners.map((p) => pt(p[0], p[1], z)).join(' '));
      if (reorder) blocksG.append(b.g);
    }
    for (const [id, t] of labelEl) { const c = model.get(id); const on = c.side === view.side; t.style.display = on ? '' : 'none'; if (!on) continue; const bh = blocks.find((b) => b.c === c).h; const p = proj.project(c.box.cx, c.box.cy, bh); t.setAttribute('x', ((flip ? -1 : 1) * p[0]).toFixed(2)); t.setAttribute('y', (p[1] - 0.6).toFixed(2)); t.setAttribute('transform', flip ? 'scale(-1 1)' : ''); }
    let [bx, by, bw, bh] = projectedBounds(createProjection({ az: view.az, el: view.el, pivot: centre }), [x0 - 2, y0 - 2, x1 + 2, y1 + 2], [0, 2.4]);
    const off = proj.project(centre[0], centre[1], 0);
    bx += off[0]; by += off[1];
    if (flip) bx = -(bx + bw);
    // Whole board in view at scale 1; as the camera moves in, the centre slides to the pivot (which projects to 0,0).
    const blend = Math.max(0, Math.min(1, (view.scale - 1) / 0.6));
    const cx = (bx + bw / 2) * (1 - blend), cy = (by + bh / 2) * (1 - blend);
    const w = (bw * 1.06) / view.scale, hgt = (bh * 1.06) / view.scale;
    svg.setAttribute('viewBox', [cx - w / 2, cy - hgt / 2, w, hgt].map((v) => +v.toFixed(3)).join(' '));
    labelsG.style.fontSize = `${(Math.max(w, hgt) * 0.018).toFixed(3)}px`;
    if (fast) drawFast(vis, proj, [cx - w / 2, cy - hgt / 2, w, hgt], flip);
    root.dataset.fast = String(fast);
    root.dataset.az = view.az.toFixed(0); root.dataset.scale = view.scale.toFixed(2); root.dataset.side = view.side; root.dataset.pivot = view.pivot.map((v) => v.toFixed(2)).join(',');
  }

  const COLOUR = { plain: ['#13251d', '#1b3329', '#23936a'], near: ['#173a2c', '#173a2c', '#2fbf88'], sel: ['#5a4a1c', '#8a7230', '#e2bd62'] };
  let selId = null, nearIds = new Set(), fastBox = null; // fastBox: element sizes, measured once and again after a resize
  function drawFast(vis, proj, [vx, vy, vw, vh], flip) {
    if (!fastBox) { const a = svg.getBoundingClientRect(), b = stage.getBoundingClientRect(); fastBox = { width: a.width, height: a.height, left: a.left - b.left, top: a.top - b.top, font: getComputedStyle(labelsG).fontFamily || 'sans-serif' }; }
    const r = fastBox;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (fastCanvas.width !== W || fastCanvas.height !== H) { fastCanvas.width = W; fastCanvas.height = H; }
    fastCanvas.style.left = `${r.left}px`; fastCanvas.style.top = `${r.top}px`; fastCanvas.style.width = `${r.width}px`; fastCanvas.style.height = `${r.height}px`;
    // the same mapping the SVG uses: fit the view box inside the element, centred
    const k = Math.min(W / vw, H / vh), tx = (W - vw * k) / 2 - vx * k, ty = (H - vh * k) / 2 - vy * k, sx = flip ? -1 : 1;
    const g = fastCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    g.lineJoin = 'round'; g.lineWidth = Math.max(0.5, 0.05 * k);
    const P = (x, y, z) => { const p = proj.project(x, y, z); return [sx * p[0] * k + tx, p[1] * k + ty]; };
    const poly = (pts, fill, stroke) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.stroke(); };
    for (const { b } of vis) {
      const [side, top, line] = COLOUR[b.c.id === selId ? 'sel' : nearIds.has(b.c.id) ? 'near' : 'plain'];
      const { x0: a, y0: c, x1: d, y1: e } = b.c.box, z = b.h, corners = [[a, c], [d, c], [d, e], [a, e]];
      const sides = corners.map((p, i) => { const q = corners[(i + 1) % 4]; return { pts: [P(p[0], p[1], 0), P(q[0], q[1], 0), P(q[0], q[1], z), P(p[0], p[1], z)], d: proj.depth((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0) }; }).sort((m, n) => m.d - n.d);
      for (const sd of sides) poly(sd.pts, side, line);
      poly(corners.map((p) => P(p[0], p[1], z)), top, line);
    }
    const size = Math.max(vw, vh) * 0.018 * k;
    g.font = `500 ${size.toFixed(1)}px ${r.font}`; g.textAlign = 'center'; g.lineWidth = Math.max(1, 0.25 * dpr); g.strokeStyle = '#050a08'; g.fillStyle = '#eef3ee';
    for (const [id] of labelEl) { const c = model.get(id); if (c.side !== view.side) continue; const bh = blocks.find((b) => b.c === c).h; const p = P(c.box.cx, c.box.cy, bh); g.strokeText(model.label(id), p[0], p[1] - 0.6 * k); g.fillText(model.label(id), p[0], p[1] - 0.6 * k); }
  }

  let lastOrder = '', calm = 0;
  // When the view rests, one more pass puts the SVG blocks where the canvas left off.
  const moving = () => { svg.classList.add('moving'); clearTimeout(calm); calm = setTimeout(() => { svg.classList.remove('moving'); apply(); }, 220); };
  let tween = null;
  const stop = () => { if (tween) { tween.cancel(); tween = null; } };
  function flyTo(target, duration = 800) {
    stop();
    const from = { scale: view.scale, px: view.pivot[0], py: view.pivot[1] };
    view.user = false;
    tween = ctx.motion.tween({ duration: ctx.perf.tier === 'low' ? 250 : duration, update: (k) => { if (view.user) return; view.scale = from.scale + (target.scale - from.scale) * k; view.pivot = [from.px + (target.pivot[0] - from.px) * k, from.py + (target.pivot[1] - from.py) * k]; if (k < 1) moving(); apply(); } });
  }
  function focus(c) {
    if (c.side !== view.side) view.side = c.side;
    const zoom = Math.max(1.6, Math.min(7, Math.min(x1 - x0, y1 - y0) / (Math.max(c.box.w, c.box.h) * 3.2)));
    flyTo({ scale: zoom, pivot: [c.box.cx, c.box.cy] });
  }
  const home = () => { view.side = 'F'; view.az = HOME.az; view.el = HOME.el; flyTo({ scale: 1, pivot: centre }, 600); };

  function paint(s) {
    selId = s.entityId || null;
    for (const b of blocks) b.g.classList.toggle('sel', b.c.id === s.entityId);
    const near = new Set(); const e = s.entityId ? model.get(s.entityId) : null;
    if (e && e.kind === 'net') for (const id of e.components) near.add(id);
    nearIds = near;
    for (const b of blocks) b.g.classList.toggle('near', near.has(b.c.id));
    if (e && e.kind === 'component' && s.origin !== 'universe-view') focus(e); else apply();
    info.textContent = e && e.kind === 'component' ? st('uniInfo', e.ref || `#${e.index}`, e.value || '-', e.pads, e.nets.length) : st('uniHint');
  }
  svg.addEventListener('click', (e) => { const g = e.target.closest && e.target.closest('.block'); if (g) store.select(g.dataset.id, 'universe'); });
  const step = (dir) => { const list = model.components; if (!list.length) return; const s = store.getState(); const i = list.findIndex((c) => c.id === s.entityId); store.select(list[(i + dir + list.length) % list.length].id, 'universe-key'); };
  stage.addEventListener('keydown', (e) => { if (e.key === '.' || e.key === ']') { step(1); e.preventDefault(); } else if (e.key === ',' || e.key === '[') { step(-1); e.preventDefault(); } else if (e.key === 'Escape') { store.clear('universe'); home(); } });
  const detach = attachOrbit(stage, view, () => { stop(); moving(); apply(); });

  const search = h('input', { type: 'search', id: 'uniSearch', list: 'uniOptions', placeholder: st('uniSearch'), 'aria-label': st('uniSearch'), autocomplete: 'off', spellcheck: 'false' });
  const options = h('datalist', { id: 'uniOptions' });
  for (const c of model.components) if (c.ref) options.append(h('option', { value: c.ref, label: c.value || '' }));
  const find = () => { const q = search.value.trim().toLowerCase(); if (!q) return; const c = model.components.find((x) => (x.ref || '').toLowerCase() === q) || model.components.find((x) => (x.ref || '').toLowerCase().startsWith(q)) || model.components.find((x) => (x.value || '').toLowerCase().includes(q)); if (c) store.select(c.id, 'search'); else ctx.status(st('constNotFound', search.value)); };
  search.addEventListener('change', find); search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  const dust = h('input', { type: 'checkbox', id: 'uniDust' });
  dust.addEventListener('change', () => {
    dustG.replaceChildren();
    if (!dust.checked || ctx.perf.reduced) { if (ctx.perf.reduced) dust.checked = false; return; }
    for (let i = 0; i < 26; i++) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', '0.12'); c.style.setProperty('--i', i); dustG.append(c); }
    apply();
  });
  const info = h('p', { class: 'st-info', id: 'uniInfo' });
  ctx.controls.append(
    h('div', { class: 'st-row' }, search, options, button(st('viewIso'), home, { id: 'uniHome' }), button(st('viewTop'), () => { stop(); view.az = 0; view.el = 90; apply(); }, { id: 'uniTop' }),
      button(st('uniFlip'), () => { stop(); view.side = view.side === 'F' ? 'B' : 'F'; apply(); }, { id: 'uniFlip' }), button(st('uniPrev'), () => step(-1), { id: 'uniPrev' }), button(st('uniNext'), () => step(1), { id: 'uniNext' }),
      button(st('toEngineering'), () => ctx.setMode('engineering'), { id: 'uniEngineering' }),
      button(st('exportPng'), async () => { try { const c = svg.cloneNode(true); c.classList.remove('moving', 'has-proxy'); for (const im of c.querySelectorAll('.proxy')) im.remove(); c.setAttribute('xmlns', NS); const r = svg.getBoundingClientRect(); c.setAttribute('width', Math.round(r.width)); c.setAttribute('height', Math.round(r.height)); ctx.download(`${ctx.slug(board.title)}-universe.png`, await svgToPng(c.outerHTML, r.width, r.height)); } catch (err) { ctx.toast(err.message, true); } }, { id: 'uniPng' })),
    h('label', { class: 'check' }, dust, h('span', { text: st('uniDust') })), info);

  const unsub = store.subscribe(paint);
  apply(); paint(store.getState());
  if (ctx.opts.tour && !store.getState().entityId && model.components.length) store.select([...model.components].sort((a, b) => b.pads - a.pads)[0].id, 'tour');
  let proxies = null;
  const proxyTimer = setTimeout(() => { proxies = planeProxies(svg, [planes.F, planes.B], { style: parts.style, box: [x0 - 2, y0 - 2, x1 + 2, y1 + 2] }); }, 60);
  return { resize() { fastBox = null; apply(); }, pause: stop, dispose() { stop(); clearTimeout(calm); clearTimeout(proxyTimer); if (proxies) proxies.dispose(); unsub(); detach(); dustG.replaceChildren(); } };
}
