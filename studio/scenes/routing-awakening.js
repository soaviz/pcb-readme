// Scene D, Routing Awakening.
// One file: the finished tracks are revealed in sequence. That sequence is illustrative, not recorded history.
// Two files: the exact difference between two snapshots. What happened in between is not known and not claimed.
import { trackDiff, alignmentOffset } from '../../src/intelligence/revision-diff.js';
import { splitBoardSvg, h, button } from '../renderers/axo.js';

const NS = 'http://www.w3.org/2000/svg';
const R = (v) => +v.toFixed(3);
const cls = (layer) => (layer === 'F.Cu' ? 'f' : layer === 'B.Cu' ? 'b' : 'i');
const dOf = (s, off = [0, 0]) => `M${R(s.a[0] + off[0])} ${R(s.a[1] + off[1])}` + (s.m ? `L${R(s.m[0] + off[0])} ${R(s.m[1] + off[1])}` : '') + `L${R(s.b[0] + off[0])} ${R(s.b[1] + off[1])}`;

export async function mount(root, ctx) {
  const { st, board, model } = ctx;
  const other = ctx.other();
  const compare = !!other;
  const state = { t: compare ? 1 : (ctx.perf.reduced ? 1 : 0), layer: '', net: '', align: 'file', playing: false };
  const parts = splitBoardSvg(ctx.renderSVG(board, { interactive: false, title: false, refs: false, zones: false }));
  const [x0, y0, x1, y1] = board.bbox;

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'route-svg'); svg.setAttribute('viewBox', [x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4].map(R).join(' ')); svg.setAttribute('role', 'img');
  svg.innerHTML = `<g class="pcb ctxboard">${parts.outline}${parts.groups['F.Pads'] || ''}${parts.groups.TH || ''}</g><g class="same"></g><g class="rem"></g><g class="add"></g><g class="vias"></g>`;
  root.append(h('div', { class: 'route-stage' }, svg));
  const gSame = svg.querySelector('.same'), gRem = svg.querySelector('.rem'), gAdd = svg.querySelector('.add'), gVia = svg.querySelector('.vias');
  const slider = h('input', { type: 'range', id: 'routeScrub', min: '0', max: '1000', value: String(Math.round(state.t * 1000)), 'aria-label': st('routeScrub') });
  const out = h('output', { id: 'routeOut', class: 'st-info' });
  const metrics = h('div', { class: 'tablewrap route-metrics' });
  let seqA = [], seqB = [], diff = null, loop = null;

  function build() {
    gSame.replaceChildren(); gRem.replaceChildren(); gAdd.replaceChildren(); gVia.replaceChildren();
    const want = (s) => (!state.layer || s.layer === state.layer) && (!state.net || s.net === state.net);
    const mk = (s, g, off) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls(s.layer)); p.setAttribute('d', dOf(s, off)); p.setAttribute('stroke-width', R(s.w)); g.append(p); return p; };
    if (!compare) {
      // Reveal order: copper layers from the far side to the near side, then the order the file lists the pieces.
      const order = [...board.copper].reverse();
      const pieces = [...board.segs, ...board.arcs].filter(want).map((s, i) => ({ s, i })).sort((a, b) => order.indexOf(a.s.layer) - order.indexOf(b.s.layer) || a.i - b.i);
      seqA = []; seqB = pieces.map((p) => mk(p.s, gAdd));
      ctx.setLabel(st('routeRevealLabel'));
      root.dataset.mode = 'reveal'; root.dataset.pieces = String(seqB.length);
    } else {
      const offset = alignmentOffset(other.board, board, state.align);
      diff = trackDiff(other.board, board, { offset });
      for (const k of diff.unchanged) if (want(diff.after[k])) mk(diff.after[k], gSame);
      // pieces that only changed where they were cut are drawn quieter than copper that is really new or gone
      const recutA = new Set(diff.resplit.removed), recutB = new Set(diff.resplit.added);
      const tag = (el, recut) => { if (recut) el.classList.add('recut'); return el; };
      seqA = diff.removed.filter((k) => want(diff.before[k])).map((k) => tag(mk(diff.before[k], gRem, offset), recutA.has(k)));
      seqB = diff.added.filter((k) => want(diff.after[k])).map((k) => tag(mk(diff.after[k], gAdd), recutB.has(k)));
      for (const [list, src, c, off] of [[diff.vias.removed, other.board.vias, 'vrem', offset], [diff.vias.added, board.vias, 'vadd', [0, 0]]]) for (const k of list) { const v = src[k]; const e = document.createElementNS(NS, 'circle'); e.setAttribute('class', c); e.setAttribute('cx', R(v.x + off[0])); e.setAttribute('cy', R(v.y + off[1])); e.setAttribute('r', R(v.size / 2 + 0.15)); gVia.append(e); }
      ctx.setLabel(st('routeDiffLabel'));
      root.dataset.mode = 'compare'; root.dataset.added = String(diff.added.length); root.dataset.removed = String(diff.removed.length); root.dataset.unchanged = String(diff.unchanged.length); root.dataset.recut = String(diff.resplit.removed.length + diff.resplit.added.length);
      renderMetrics(offset);
    }
    apply(true);
  }
  let shownA = -1, shownB = -1;
  function apply(force) {
    const t = state.t;
    // compare: first half takes the removed pieces away, second half brings the added pieces in
    const kA = compare ? Math.round(Math.min(1, t * 2) * seqA.length) : 0;            // removed pieces already gone
    const kB = Math.round((compare ? Math.max(0, t * 2 - 1) : t) * seqB.length);       // added / revealed pieces shown
    if (force) { shownA = 0; shownB = seqB.length; for (const e of seqA) e.style.display = ''; for (const e of seqB) e.style.display = ''; }
    for (let i = Math.min(kA, shownA); i < Math.max(kA, shownA); i++) seqA[i].style.display = i < kA ? 'none' : '';
    for (let i = Math.min(kB, shownB); i < Math.max(kB, shownB); i++) seqB[i].style.display = i < kB ? '' : 'none';
    shownA = kA; shownB = kB;
    gVia.dataset.phase = t < 0.5 ? 'before' : 'after';
    slider.value = String(Math.round(t * 1000));
    out.textContent = compare ? st('routeOutDiff', seqA.length - kA, seqA.length, kB, seqB.length) : st('routeOutReveal', kB, seqB.length);
    root.dataset.t = t.toFixed(3); root.dataset.shown = String(kB);
  }
  function renderMetrics(offset) {
    const m = diff.metrics, n = ctx.num, f = (v) => n(Math.round(v * 10) / 10);
    const row = (...c) => h('tr', {}, ...c.map((v, i) => h(i ? 'td' : 'th', { text: String(v) })));
    const body = h('tbody', {}, row(st('routePieces'), n(m.before.pieces), n(m.after.pieces)), row(st('routeLength'), f(m.before.length) + ' mm', f(m.after.length) + ' mm'), row(st('fVias'), n(m.before.vias), n(m.after.vias)));
    const body2 = h('tbody', {}, row(st('routeUnchanged'), n(diff.unchanged.length), ''), row(st('routeAdded'), n(diff.added.length), f(m.addedLength) + ' mm'), row(st('routeRemoved'), n(diff.removed.length), f(m.removedLength) + ' mm'), row(st('routeViasChanged'), `+${diff.vias.added.length}`, `-${diff.vias.removed.length}`));
    const body3 = h('tbody', { id: 'routeRecut' }, row(st('routeRecut'), st('routeRecutPieces', n(diff.resplit.removed.length), n(diff.resplit.added.length)), f(m.samePathLength) + ' mm'), row(st('routeNewCopper'), '', f(m.newCopperLength) + ' mm'), row(st('routeGoneCopper'), '', f(m.goneCopperLength) + ' mm'));
    const z = diff.zones, a1 = (v) => n(Math.round(v * 10) / 10) + ' mm²';
    const zoneTable = z.present ? h('table', { id: 'routeZones' }, h('caption', { text: st('routeZoneCap') }),
      h('thead', {}, h('tr', {}, h('th', { text: st('routeLayer') }), h('th', { text: st('before') }), h('th', { text: st('after') }), h('th', { text: st('routeZoneSame') }))),
      h('tbody', {}, ...Object.entries(z.layers).sort((x, y) => board.copper.indexOf(x[0]) - board.copper.indexOf(y[0])).map(([layer, r]) => row(layer, st('routeZoneCell', n(r.before.fills), a1(r.before.area)), st('routeZoneCell', n(r.after.fills), a1(r.after.area)), n(r.identical))))) : null;
    metrics.replaceChildren(...[h('table', {}, h('caption', { text: st('routeCap', other.title, board.title) }), h('thead', {}, h('tr', {}, h('th', {}), h('th', { text: st('before') }), h('th', { text: st('after') }))), body, body2, body3), zoneTable, z.present ? h('p', { class: 'hint', text: st('routeZoneNote') }) : null,
      h('p', { class: 'hint', text: st('routeMethod', diff.method.tolerance_mm, offset.map((v) => R(v)).join(', '), diff.method.comparesNets ? st('yes') : st('no')) })].filter(Boolean));
  }

  const stop = () => { state.playing = false; if (loop) { loop.cancel(); loop = null; } playBtn.textContent = st('play'); playBtn.setAttribute('aria-pressed', 'false'); root.dataset.playing = 'false'; };
  function play() {
    if (state.t >= 1) state.t = 0;
    state.playing = true; playBtn.textContent = st('pause'); playBtn.setAttribute('aria-pressed', 'true'); root.dataset.playing = 'true';
    const dur = compare ? 7000 : 6000;
    loop = ctx.motion.loop((dt) => { state.t = Math.min(1, state.t + dt / dur); apply(); if (state.t >= 1) stop(); });
    if (ctx.perf.reduced) { state.t = 1; apply(); stop(); } // reduced motion: jump to the end state
  }
  const playBtn = button(st('play'), () => (state.playing ? stop() : play()), { id: 'routePlay', 'aria-pressed': 'false' });
  slider.addEventListener('input', () => { stop(); state.t = Number(slider.value) / 1000; apply(); });
  const layerSel = h('select', { id: 'routeLayer', 'aria-label': st('routeLayer') }, h('option', { value: '', text: st('allLayers') }), ...board.copper.map((l) => h('option', { value: l, text: l })));
  layerSel.addEventListener('change', () => { stop(); state.layer = layerSel.value; build(); });
  const netIn = h('input', { type: 'search', id: 'routeNet', list: 'routeNets', placeholder: st('routeNet'), 'aria-label': st('routeNet'), spellcheck: 'false', disabled: !model.capabilities.trackNets });
  const netList = h('datalist', { id: 'routeNets' }, ...model.nets.filter((x) => x.tracks).map((x) => h('option', { value: x.name })));
  netIn.addEventListener('change', () => { stop(); const v = netIn.value.trim(); state.net = model.nets.some((x) => x.name === v) ? v : ''; if (v && !state.net) ctx.status(st('constNotFound', v)); build(); });
  const alignSel = h('select', { id: 'routeAlign', 'aria-label': st('alignLabel') }, h('option', { value: 'file', text: st('alignFile') }), h('option', { value: 'bbox-min', text: st('alignBox') }));
  alignSel.addEventListener('change', () => { stop(); state.align = alignSel.value; build(); });
  ctx.controls.append(...[
    h('div', { class: 'st-row' }, playBtn, button(st('reset'), () => { stop(); state.t = compare ? 0 : 0; apply(); }, { id: 'routeReset' }), h('label', { class: 'st-range wide' }, h('span', { text: compare ? st('routeScrubDiff') : st('routeScrub') }), slider), out),
    h('div', { class: 'st-row' }, layerSel, netIn, netList, compare ? alignSel : null),
    h('p', { class: 'st-info', text: compare ? st('routeHaveOther', other.title) : st('routeNeedOther') }), ctx.otherPicker(() => ctx.reopen()),
    compare ? h('ul', { class: 'st-legend' }, h('li', { class: 'lg-same', text: st('routeLgSame') }), h('li', { class: 'lg-rem', text: st('routeLgRem') }), h('li', { class: 'lg-add', text: st('routeLgAdd') }), h('li', { class: 'lg-recut', text: st('routeLgRecut') })) : null,
    compare ? metrics : h('p', { class: 'hint', text: st('routeRevealNote') })].filter(Boolean));
  if (!model.capabilities.trackNets) ctx.status(st('lim.no-track-nets', board.segs.length + board.arcs.length));
  build();
  if (!compare && !ctx.perf.reduced) play();
  if (compare && ctx.opts.tour && !ctx.perf.reduced) { state.t = 0; apply(); play(); }
  return { pause: stop, dispose: stop };
}
