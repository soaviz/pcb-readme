// Scene I, Via Journey. Where one via sits and which copper layers it joins, as far as the file says.
// A span is drawn only when the file names both end layers. Otherwise the via is shown flat with "Unknown span".
// The spacing between layers is illustrative. Nothing electrical is simulated.
import { createProjection, projectedBounds, splitBoardSvg, attachOrbit, displayHeight, escAttr, h, button } from '../renderers/axo.js';

const NS = 'http://www.w3.org/2000/svg';
const R = (v) => +v.toFixed(3);

export async function mount(root, ctx) {
  const { st, model, store, board } = ctx;
  const layers = model.layers, vias = model.vias;
  const [x0, y0, x1, y1] = board.bbox;
  const parts = splitBoardSvg(ctx.renderSVG(board, { interactive: false, title: false, refs: false, zones: false }));
  const diag = Math.hypot(x1 - x0, y1 - y0);
  const gap = Math.min(diag * 0.3, (diag * 0.95) / Math.max(1, layers.length - 1));
  const view = { az: -32, el: 50, scale: 1, user: false };
  const known = vias.filter((v) => v.span.known).length;
  ctx.setLabel(st('viaLabel'));

  const stage = h('div', { class: 'axo-stage', tabindex: '0', role: 'group', 'aria-label': st('viaAria') });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'axo via-journey'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', st('viaImg', vias.length, known));
  const list = h('div', { class: 'tablewrap via-table' });
  root.append(stage, list); stage.append(svg);
  const summary = h('p', { class: 'st-info', id: 'viaSummary', text: vias.length ? st('viaSummary', vias.length, known, vias.length - known) : st('viaNone') });
  const info = h('p', { class: 'st-info', id: 'viaInfo' });
  const filter = h('input', { type: 'search', id: 'viaFilter', placeholder: st('viaFilter'), 'aria-label': st('viaFilter'), spellcheck: 'false' });
  ctx.controls.append(summary, h('div', { class: 'st-row' }, filter, button(st('uniPrev'), () => step(-1), { id: 'viaPrev' }), button(st('uniNext'), () => step(1), { id: 'viaNext' }), button(st('resetView'), () => { Object.assign(view, { az: -32, el: 50, scale: 1 }); apply(); }, { id: 'viaReset' })), info);

  const planeHtml = (l) => `<g class="plane" data-layer="${escAttr(l.name)}">${parts.outline}<g class="nettracks"></g><g class="rings"></g>${l.index === 0 ? `<g class="viadots">${vias.map((v) => `<circle class="viadot" data-via="${v.index}" cx="${R(v.x)}" cy="${R(v.y)}" r="${R(Math.max(0.35, v.drawDiameter / 2))}"/>`).join('')}</g>` : ''}</g>`;
  svg.innerHTML = `<g class="planes">${[...layers].reverse().map(planeHtml).join('')}</g><g class="shaft"></g><g class="plabels"></g>`;
  const planeEl = new Map([...svg.querySelectorAll('.plane')].map((g) => [g.dataset.layer, g]));
  const shaft = svg.querySelector('.shaft'), plabels = svg.querySelector('.plabels');
  const zOf = (i) => -displayHeight(i, layers.length, 1, 0, gap);
  const selected = () => { const s = store.getState(); return s.kind === 'via' ? model.get(s.entityId) : null; };

  function apply() {
    const proj = createProjection({ az: view.az, el: view.el, pivot: [(x0 + x1) / 2, (y0 + y1) / 2] });
    const zs = layers.map((_, i) => zOf(i));
    layers.forEach((l, i) => planeEl.get(l.name).setAttribute('transform', proj.matrix(zs[i])));
    const [bx, by, bw, bh] = projectedBounds(proj, [x0 - 2, y0 - 2, x1 + 2, y1 + 2], [Math.min(...zs), Math.max(...zs)]);
    const w = (bw * 1.16) / view.scale, hgt = (bh * 1.1) / view.scale;
    svg.setAttribute('viewBox', [bx + bw / 2 - w / 2, by + bh / 2 - hgt / 2, w, hgt].map(R).join(' '));
    const fs = Math.max(w, hgt) * 0.02;
    plabels.replaceChildren(...layers.map((l, i) => { const p = proj.project(x0 - 2, y1 + 2, zs[i]); const t = document.createElementNS(NS, 'text'); t.setAttribute('x', R(p[0])); t.setAttribute('y', R(p[1] + fs)); t.setAttribute('font-size', R(fs)); t.textContent = l.name; return t; }));
    const v = selected();
    shaft.replaceChildren();
    if (v && v.span.known) {
      const a = layers.findIndex((l) => l.name === v.span.from), b = layers.findIndex((l) => l.name === v.span.to);
      const p0 = proj.project(v.x, v.y, zs[a]), p1 = proj.project(v.x, v.y, zs[b]);
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', R(p0[0])); line.setAttribute('y1', R(p0[1])); line.setAttribute('x2', R(p1[0])); line.setAttribute('y2', R(p1[1]));
      line.setAttribute('stroke-width', R(Math.max(0.12, v.drawDrill * 0.5)));
      shaft.append(line);
    }
    root.dataset.az = view.az.toFixed(0);
  }

  function paint() {
    const v = selected();
    for (const g of svg.querySelectorAll('.nettracks, .rings')) g.replaceChildren();
    for (const d of svg.querySelectorAll('.viadot.on')) d.classList.remove('on');
    for (const tr of list.querySelectorAll('tr.on')) tr.classList.remove('on');
    for (const g of planeEl.values()) g.classList.remove('crossed');
    root.dataset.via = v ? String(v.index) : ''; root.dataset.span = v ? (v.span.known ? `${v.span.from}>${v.span.to}` : 'unknown') : '';
    if (!v) { info.textContent = vias.length ? st('viaPick') : ''; apply(); return; }
    const dot = svg.querySelector(`.viadot[data-via="${v.index}"]`); if (dot) dot.classList.add('on');
    const row = list.querySelector(`tr[data-via="${v.index}"]`); if (row) { row.classList.add('on'); const w = list.getBoundingClientRect(), a = row.getBoundingClientRect(); if (a.top < w.top + 30 || a.bottom > w.bottom) list.scrollTop += a.top - w.top - w.height / 2; }
    const crossed = v.span.known ? v.span.layers : [];
    let touching = 0;
    for (const l of layers) {
      const g = planeEl.get(l.name);
      if (crossed.includes(l.name)) { g.classList.add('crossed'); const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', R(v.x)); c.setAttribute('cy', R(v.y)); c.setAttribute('r', R(Math.max(0.5, v.drawDiameter / 2 + 0.25))); g.querySelector('.rings').append(c); }
      if (!v.net) continue;
      // Track pieces of the same net on this layer; those ending inside the via pad are marked as touching it.
      const reach = v.drawDiameter / 2 + 0.02;
      let d = '', dt = '';
      for (const s of board.segs) { if (s.layer !== l.name || s.net !== v.net) continue; const path = `M${R(s.a[0])} ${R(s.a[1])}L${R(s.b[0])} ${R(s.b[1])}`; const hit = Math.hypot(s.a[0] - v.x, s.a[1] - v.y) <= reach || Math.hypot(s.b[0] - v.x, s.b[1] - v.y) <= reach; if (hit) { dt += path; touching++; } else d += path; }
      const mk = (cls, data) => { if (!data) return; const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); p.setAttribute('d', data); g.querySelector('.nettracks').append(p); };
      mk('same', d); mk('touch', dt);
    }
    info.textContent = v.span.known ? st('viaInfoKnown', v.index + 1, v.net || st('unknown'), v.span.from, v.span.to, crossed.length, touching) : st('viaInfoUnknown', v.index + 1, v.net || st('unknown'));
    apply();
  }

  function renderList() {
    const q = filter.value.trim().toLowerCase();
    const rows = vias.filter((v) => !q || (v.net || '').toLowerCase().includes(q)).slice(0, 400);
    const body = h('tbody');
    for (const v of rows) body.append(h('tr', { dataset: { via: String(v.index) } }, h('td', {}, h('button', { type: 'button', class: 'chip', text: String(v.index + 1), 'aria-label': st('viaSelect', v.index + 1), onclick: () => store.select(v.id, 'via-list') })), h('td', { text: v.net || st('unknown') }), h('td', { text: v.diameter === null ? st('unknown') : String(v.diameter) }), h('td', { text: v.drill === null ? st('unknown') : String(v.drill) }), h('td', { text: v.typeRaw || '-' }), h('td', { class: v.span.known ? '' : 'unk', text: v.span.known ? `${v.span.from} → ${v.span.to}` : st('viaUnknownSpan') })));
    list.replaceChildren(h('table', {}, h('caption', { text: st('viaTableCap', rows.length, vias.length) }), h('thead', {}, h('tr', {}, h('th', { text: '#' }), h('th', { text: st('f.net') }), h('th', { text: st('f.diameter_mm') }), h('th', { text: st('f.drill_mm') }), h('th', { text: st('f.type_token') }), h('th', { text: st('f.layer_span') }))), body));
    paint();
  }
  filter.addEventListener('input', renderList);
  const step = (dir) => { if (!vias.length) return; const v = selected(); const i = v ? v.index : (dir > 0 ? -1 : 0); store.select(vias[(i + dir + vias.length) % vias.length].id, 'via-key'); };
  svg.addEventListener('click', (e) => { const d = e.target.closest && e.target.closest('.viadot'); if (d) store.select(`via:${d.dataset.via}`, 'via-scene'); });
  stage.addEventListener('keydown', (e) => { if (e.key === '.' || e.key === ']') { step(1); e.preventDefault(); } else if (e.key === ',' || e.key === '[') { step(-1); e.preventDefault(); } else if (e.key === 'Escape') store.clear('via'); });
  const detach = attachOrbit(stage, view, apply);
  const unsub = store.subscribe(paint);
  renderList();
  if (ctx.opts.tour && !selected() && vias.length) store.select(vias[0].id, 'tour');
  return { resize: apply, dispose() { unsub(); detach(); } };
}
