// Scene E, Placement Evolution. Where the footprints of two files differ. A pair is made only on evidence
// (same source id, or a reference unique in both files with the same footprint). The straight path drawn between
// two positions is for reading only: it is not placement history, and a move is not evidence of improvement.
import { matchComponents, alignmentOffset } from '../../src/intelligence/revision-diff.js';
import { componentBox } from '../../viz/GeometryAdapter.js';
import { splitBoardSvg, h, button } from '../renderers/axo.js';

const NS = 'http://www.w3.org/2000/svg';
const R = (v) => +v.toFixed(3);
const MOVED = 0.001; // mm; smaller differences are treated as the same position

export async function mount(root, ctx) {
  const { st, board, store } = ctx;
  const other = ctx.other();
  ctx.setLabel(st('placeLabel'));
  if (!other) {
    root.append(h('div', { class: 'scene-need' }, h('strong', { text: st('placeNeedTitle') }), h('p', { text: st('placeNeed') }), ctx.otherPicker(() => ctx.reopen())));
    root.dataset.mode = 'need-other';
    return { dispose() {} };
  }
  const before = other.board;
  const state = { t: 1, align: 'file', manual: [], playing: false };
  const parts = splitBoardSvg(ctx.renderSVG(board, { interactive: false, title: false, refs: false, zones: false }));
  const [x0, y0, x1, y1] = board.bbox;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'place-svg'); svg.setAttribute('role', 'img');
  root.append(h('div', { class: 'route-stage' }, svg));
  const table = h('div', { class: 'tablewrap place-table' });
  const summary = h('p', { class: 'st-info', id: 'placeSummary' });
  const lists = h('div', { class: 'place-lists' });
  const slider = h('input', { type: 'range', id: 'placeScrub', min: '0', max: '1000', value: '1000', 'aria-label': st('placeScrub') });
  let match = null, movers = [], loop = null;
  const boxOf = (b, i, off = [0, 0]) => { const k = componentBox(b.footprints[i]); return { x: k.x0 + off[0], y: k.y0 + off[1], w: k.w, h: k.h, cx: k.cx + off[0], cy: k.cy + off[1] }; };
  const name = (b, i) => b.footprints[i].ref || `#${i}`;

  function build() {
    const offset = alignmentOffset(before, board, state.align);
    match = matchComponents(before, board, { offset, manual: state.manual });
    const bb = [Math.min(x0, before.bbox[0] + offset[0]), Math.min(y0, before.bbox[1] + offset[1]), Math.max(x1, before.bbox[2] + offset[0]), Math.max(y1, before.bbox[3] + offset[1])];
    svg.setAttribute('viewBox', [bb[0] - 3, bb[1] - 3, bb[2] - bb[0] + 6, bb[3] - bb[1] + 6].map(R).join(' '));
    svg.innerHTML = `<defs><marker id="arr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z"/></marker></defs><g class="pcb ctxboard">${parts.outline}</g><g class="still"></g><g class="ghost"></g><g class="vec"></g><g class="now"></g><g class="gone"></g><g class="new"></g>`;
    const G = (c) => svg.querySelector('.' + c);
    const rect = (g, k, c, id) => { const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', R(k.x)); r.setAttribute('y', R(k.y)); r.setAttribute('width', R(Math.max(0.3, k.w))); r.setAttribute('height', R(Math.max(0.3, k.h))); r.setAttribute('class', c); if (id) r.dataset.id = id; g.append(r); return r; };
    movers = [];
    for (const p of match.pairs) {
      const a = boxOf(before, p.before, offset), b = boxOf(board, p.after);
      const changed = p.delta.distanceMm > MOVED || (p.delta.rotationDeg || 0) !== 0 || p.delta.sideChanged;
      if (!changed) { rect(G('still'), b, 'still', `component:${p.after}`); continue; }
      rect(G('ghost'), a, 'ghost');
      if (p.delta.distanceMm > MOVED) { const l = document.createElementNS(NS, 'line'); l.setAttribute('x1', R(a.cx)); l.setAttribute('y1', R(a.cy)); l.setAttribute('x2', R(b.cx)); l.setAttribute('y2', R(b.cy)); l.setAttribute('marker-end', 'url(#arr)'); G('vec').append(l); }
      movers.push({ el: rect(G('now'), b, 'now' + (p.delta.sideChanged ? ' side' : ''), `component:${p.after}`), a, b });
    }
    for (const i of match.removed) rect(G('gone'), boxOf(before, i, offset), 'gone');
    for (const i of match.added) rect(G('new'), boxOf(board, i), 'new', `component:${i}`);
    const moved = match.pairs.filter((p) => p.delta.distanceMm > MOVED), rotated = match.pairs.filter((p) => (p.delta.rotationDeg || 0) !== 0), sides = match.pairs.filter((p) => p.delta.sideChanged);
    summary.textContent = st('placeSummary', match.pairs.length, moved.length, rotated.length, sides.length, match.added.length, match.removed.length, match.ambiguous.length);
    Object.assign(root.dataset, { mode: 'compare', pairs: String(match.pairs.length), moved: String(moved.length), rotated: String(rotated.length), sides: String(sides.length), added: String(match.added.length), removed: String(match.removed.length), ambiguous: String(match.ambiguous.length), offset: offset.map(R).join(',') });

    const rows = match.pairs.filter((p) => p.delta.distanceMm > MOVED || (p.delta.rotationDeg || 0) !== 0 || p.delta.sideChanged).sort((p, q) => q.delta.distanceMm - p.delta.distanceMm);
    const body = h('tbody');
    for (const p of rows) body.append(h('tr', { dataset: { id: `component:${p.after}` } }, h('td', {}, h('button', { type: 'button', class: 'chip', text: p.ref || `#${p.after}`, onclick: () => store.select(`component:${p.after}`, 'placement') })), h('td', { text: st('match.' + p.method) }), h('td', { text: p.delta.distanceMm.toFixed(3) }), h('td', { text: p.delta.rotationDeg === null ? '-' : `${p.delta.rotationDeg > 0 ? '+' : ''}${p.delta.rotationDeg}°` }), h('td', { text: p.delta.sideChanged ? st('yes') : st('no') })));
    table.replaceChildren(h('table', {}, h('caption', { text: st('placeCap', rows.length, other.title, board.title) }), h('thead', {}, h('tr', {}, h('th', { text: st('f.reference') }), h('th', { text: st('placeMatchedBy') }), h('th', { text: st('placeDist') }), h('th', { text: st('placeRot') }), h('th', { text: st('placeSide') }))), body));

    const kids = [h('p', { class: 'hint', text: st('placeMethod', offset.map(R).join(', '), st(state.align === 'file' ? 'alignFile' : 'alignBox')) })];
    const line = (title, items) => { if (items.length) kids.push(h('p', { class: 'st-info' }, h('b', { text: title + ' ' }), items.slice(0, 30).join(', ') + (items.length > 30 ? ' …' : ''))); };
    line(st('placeOnlyBefore'), match.removed.map((i) => name(before, i)));
    line(st('placeOnlyAfter'), match.added.map((i) => name(board, i)));
    line(st('placeAmbiguous'), match.ambiguous.map((g) => `${g.ref} (${st('amb.' + g.reason)}, ${g.before.length}:${g.after.length})`));
    const openA = [...match.removed, ...match.ambiguous.flatMap((g) => g.before)], openB = [...match.added, ...match.ambiguous.flatMap((g) => g.after)];
    if (openA.length && openB.length) {
      const sa = h('select', { id: 'placeManA', 'aria-label': st('before') }, ...openA.map((i) => h('option', { value: String(i), text: `${name(before, i)} · #${i}` })));
      const sb = h('select', { id: 'placeManB', 'aria-label': st('after') }, ...openB.map((i) => h('option', { value: String(i), text: `${name(board, i)} · #${i}` })));
      kids.push(h('div', { class: 'st-row' }, h('span', { text: st('placeManual') }), sa, sb, button(st('placeMatch'), () => { state.manual.push([Number(sa.value), Number(sb.value)]); build(); }, { id: 'placeMatch' })));
    }
    lists.replaceChildren(...kids);
    apply();
  }
  function apply() {
    const t = state.t;
    for (const m of movers) { m.el.setAttribute('x', R(m.a.x + (m.b.x - m.a.x) * t)); m.el.setAttribute('y', R(m.a.y + (m.b.y - m.a.y) * t)); }
    slider.value = String(Math.round(t * 1000)); root.dataset.t = t.toFixed(3);
  }
  const stop = () => { state.playing = false; if (loop) { loop.cancel(); loop = null; } playBtn.textContent = st('play'); playBtn.setAttribute('aria-pressed', 'false'); };
  const play = () => { state.t = 0; state.playing = true; playBtn.textContent = st('pause'); playBtn.setAttribute('aria-pressed', 'true'); loop = ctx.motion.loop((dt) => { state.t = Math.min(1, state.t + dt / 3500); apply(); if (state.t >= 1) stop(); }); if (ctx.perf.reduced) { state.t = 1; apply(); stop(); } };
  const playBtn = button(st('play'), () => (state.playing ? stop() : play()), { id: 'placePlay', 'aria-pressed': 'false' });
  slider.addEventListener('input', () => { stop(); state.t = Number(slider.value) / 1000; apply(); });
  const alignSel = h('select', { id: 'placeAlign', 'aria-label': st('alignLabel') }, h('option', { value: 'file', text: st('alignFile') }), h('option', { value: 'bbox-min', text: st('alignBox') }));
  alignSel.addEventListener('change', () => { stop(); state.align = alignSel.value; build(); });
  svg.addEventListener('click', (e) => { const r = e.target.closest && e.target.closest('rect[data-id]'); if (r) store.select(r.dataset.id, 'placement'); });
  const paint = (s) => { for (const r of svg.querySelectorAll('rect.sel')) r.classList.remove('sel'); for (const tr of table.querySelectorAll('tr.on')) tr.classList.remove('on'); if (s.kind !== 'component') return; for (const r of svg.querySelectorAll(`rect[data-id="${s.entityId}"]`)) r.classList.add('sel'); const tr = table.querySelector(`tr[data-id="${s.entityId}"]`); if (tr) tr.classList.add('on'); };
  const unsub = store.subscribe(paint);
  ctx.controls.append(summary, h('div', { class: 'st-row' }, playBtn, h('label', { class: 'st-range wide' }, h('span', { text: st('placeScrub') }), slider), alignSel),
    h('ul', { class: 'st-legend' }, h('li', { class: 'lg-ghost', text: st('placeLgBefore') }), h('li', { class: 'lg-now', text: st('placeLgAfter') }), h('li', { class: 'lg-new', text: st('placeLgNew') }), h('li', { class: 'lg-gone', text: st('placeLgGone') })),
    ctx.otherPicker(() => ctx.reopen()), lists, table);
  build(); paint(store.getState());
  if (ctx.opts.tour && !ctx.perf.reduced) play();
  return { pause: stop, dispose() { stop(); unsub(); } };
}
