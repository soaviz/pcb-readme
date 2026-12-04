// Scene B, Circuit Anatomy. The copper layers of the board, pulled apart. Every plane is the viewer's own
// drawing of that layer under an orthographic (affine) transform, so the geometry is exact and exports as SVG.
import { createProjection, projectedBounds, splitBoardSvg, attachOrbit, displayHeight, planeProxies, svgToPng, escAttr, h, button } from '../renderers/axo.js';

const EXTRA = { F: ['F.Pads', 'TH', 'Vias', 'Holes', 'F.Silk'], B: ['B.Pads', 'B.Silk'] };
const HOME = { az: -32, el: 52, scale: 1 };

export async function mount(root, ctx) {
  const { st, model, store, board } = ctx;
  const parts = splitBoardSvg(ctx.renderSVG(board, { interactive: true, title: false }));
  const layers = model.layers;
  const [x0, y0, x1, y1] = board.bbox;
  const diag = Math.hypot(x1 - x0, y1 - y0);
  const gap = Math.min(diag * 0.3, (diag * 0.95) / Math.max(1, layers.length - 1));
  const view = { ...HOME, explode: ctx.perf.reduced ? 1 : 0, flip: false, user: false };
  const hidden = new Set();
  ctx.setLabel(st('anatLabel', parts.closedOutline ? st('outlineEdge') : st('outlineBox')));

  const stage = h('div', { class: 'axo-stage', tabindex: '0', role: 'group', 'aria-label': st('anatAria') });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'axo'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', st('anatImg', layers.length, board.title));
  stage.append(svg);
  root.append(stage);

  const theme = parts.cls.includes('theme-layers') ? 'layers' : 'real';
  const planeHtml = (l) => {
    const names = [l.name, ...(l.outer ? EXTRA[l.outer] : [])];
    const hits = parts.hits.filter((x) => (l.outer ? x.side === l.outer : false)).map((x) => x.html).join('');
    return `<g class="plane pcb theme-${theme} side-${l.outer === 'B' ? 'B' : 'F'}" data-layer="${escAttr(l.name)}">${parts.outline}${names.map((n) => parts.groups[n] || '').join('')}<g class="hits">${hits}</g></g>`;
  };
  svg.innerHTML = `${parts.style}<g class="flipper">${[...layers].reverse().map(planeHtml).join('')}</g>`;
  const flipper = svg.querySelector('.flipper');
  const planeEl = new Map([...svg.querySelectorAll('.plane')].map((g) => [g.dataset.layer, g]));

  let lastOrder = '', calm = 0;
  // While the view is being turned, zone fills and silkscreen are left out so each frame stays cheap. They return when it rests.
  const moving = () => { svg.classList.add('moving'); clearTimeout(calm); calm = setTimeout(() => svg.classList.remove('moving'), 220); };
  const zOf = (i) => -displayHeight(i, layers.length, view.explode, 0, gap) * (view.flip ? -1 : 1);
  function apply() {
    const proj = createProjection({ az: view.az, el: view.el, pivot: [(x0 + x1) / 2, (y0 + y1) / 2] });
    const zs = layers.map((_, i) => zOf(i));
    layers.forEach((l, i) => { const g = planeEl.get(l.name); g.setAttribute('transform', proj.matrix(zs[i])); g.style.display = hidden.has(l.name) ? 'none' : ''; });
    // paint the far plane first
    const order = layers.map((l, i) => [l, zs[i]]).sort((a, b) => a[1] - b[1]);
    const sig = order.map(([l]) => l.index).join(',');
    if (sig !== lastOrder) { lastOrder = sig; for (const [l] of order) flipper.append(planeEl.get(l.name)); }   // re-parenting is costly: only when the order changes
    flipper.setAttribute('transform', view.flip ? 'scale(-1 1)' : '');
    let [bx, by, bw, bh] = projectedBounds(proj, [x0 - 2, y0 - 2, x1 + 2, y1 + 2], [Math.min(...zs), Math.max(...zs)]);
    if (view.flip) bx = -(bx + bw);
    const cx = bx + bw / 2, cy = by + bh / 2, w = (bw * 1.08) / view.scale, hgt = (bh * 1.08) / view.scale;
    svg.setAttribute('viewBox', [cx - w / 2, cy - hgt / 2, w, hgt].map((v) => +v.toFixed(3)).join(' '));
    svg.classList.toggle('exploded', view.explode > 0.02);
    root.dataset.explode = view.explode.toFixed(2); root.dataset.az = view.az.toFixed(0); root.dataset.el = view.el.toFixed(0);
    range.value = String(Math.round(view.explode * 100));
  }

  let tween = null;
  const stop = () => { if (tween) { tween.cancel(); tween = null; } };
  const explodeTo = (target) => { stop(); const from = view.explode; tween = ctx.motion.tween({ duration: ctx.perf.tier === 'low' ? 300 : 800, update: (k) => { view.explode = from + (target - from) * k; moving(); apply(); } }); };
  const setView = (v) => { stop(); Object.assign(view, v); apply(); };

  const range = h('input', { type: 'range', id: 'anatExplode', min: '0', max: '100', value: '0', 'aria-label': st('anatSep') });
  range.addEventListener('input', () => { stop(); view.explode = Number(range.value) / 100; moving(); apply(); });

  const legend = h('ol', { class: 'layer-legend' });
  layers.forEach((l) => {
    const cb = h('input', { type: 'checkbox', checked: true, 'aria-label': st('anatShow', l.name) });
    cb.addEventListener('change', () => { cb.checked ? hidden.delete(l.name) : hidden.add(l.name); apply(); });
    legend.append(h('li', {}, cb, h('button', { type: 'button', class: 'layer-btn', dataset: { layer: l.name }, onclick: () => store.select(l.id, 'anatomy') }, h('b', { text: l.name }), h('span', { text: st('layerFacts', l.type || st('copper'), ctx.num(l.segments), ctx.num(l.length), l.zones) }))));
  });
  const exportSvg = () => { const c = svg.cloneNode(true); c.classList.remove('moving', 'has-proxy'); for (const im of c.querySelectorAll('.proxy')) im.remove(); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); const r = svg.getBoundingClientRect(); c.setAttribute('width', Math.round(r.width)); c.setAttribute('height', Math.round(r.height)); for (const x of c.querySelectorAll('.hits')) x.remove(); return { text: c.outerHTML, w: r.width, h: r.height }; };
  ctx.controls.append(
    h('div', { class: 'st-row' }, button(st('anatAssemble'), () => explodeTo(0), { id: 'anatAssemble' }), button(st('anatExplodeBtn'), () => explodeTo(1), { id: 'anatExplodeBtn' }), h('label', { class: 'st-range' }, h('span', { text: st('anatSep') }), range)),
    h('div', { class: 'st-row' }, button(st('viewIso'), () => setView({ ...HOME, flip: false }), { id: 'anatIso' }), button(st('viewTop'), () => setView({ az: 0, el: 90, flip: false }), { id: 'anatTop' }), button(st('viewBottom'), () => setView({ az: 0, el: 90, flip: true }), { id: 'anatBottom' }),
      button(st('resetView'), () => { hidden.clear(); for (const c of legend.querySelectorAll('input')) c.checked = true; setView({ ...HOME, flip: false, explode: 1 }); }, { id: 'anatReset' }),
      button(st('exportSvg'), () => ctx.download(`${ctx.slug(board.title)}-anatomy.svg`, exportSvg().text, 'image/svg+xml'), { id: 'anatSvg' }),
      button(st('exportPng'), async () => { try { const e = exportSvg(); ctx.download(`${ctx.slug(board.title)}-anatomy.png`, await svgToPng(e.text, e.w, e.h)); } catch (err) { ctx.toast(err.message, true); } }, { id: 'anatPng' })),
    legend, h('p', { class: 'hint', text: st('anatNote', board.thickness) }));

  svg.addEventListener('click', (e) => { const hit = e.target.closest && e.target.closest('.hit'); if (hit) store.select(`component:${hit.dataset.fp}`, 'anatomy'); });
  const detach = attachOrbit(stage, view, () => { stop(); moving(); apply(); });
  function paint(s) {
    for (const x of svg.querySelectorAll('.hit.hl')) x.classList.remove('hl');
    for (const g of planeEl.values()) g.classList.remove('dim');
    for (const b of legend.querySelectorAll('.layer-btn')) b.setAttribute('aria-pressed', String(s.kind === 'layer' && s.entityId === `layer:${b.dataset.layer}`));
    if (s.kind === 'component') { const e = model.get(s.entityId); const hit = e && svg.querySelector(`.hit[data-fp="${e.index}"]`); if (hit) hit.classList.add('hl'); }
    if (s.kind === 'layer') for (const [name, g] of planeEl) g.classList.toggle('dim', `layer:${name}` !== s.entityId);
  }
  const unsub = store.subscribe(paint);
  apply(); paint(store.getState());
  if (!ctx.perf.reduced) explodeTo(1);
  // Pictures of the planes for use while the view turns. Made after the first paint, one plane at a time.
  let proxies = null;
  const proxyTimer = setTimeout(() => { proxies = planeProxies(svg, [...planeEl.values()], { style: parts.style, box: [x0 - 2, y0 - 2, x1 + 2, y1 + 2] }); }, 60);
  return { resize: apply, pause: stop, dispose() { stop(); clearTimeout(calm); clearTimeout(proxyTimer); if (proxies) proxies.dispose(); unsub(); detach(); } };
}
