// Scene A, Hardware Constellation. A bipartite graph: components and nets are both nodes, and a line means
// "a pad of this part is on this net". The layout is abstract. It is not the board, and a line is not a track.
import { buildTopology, neighbourhood, forceLayout, hashString } from '../../src/intelligence/topology.js';
import { h, button, svgToPng } from '../renderers/axo.js';

const C = { void: '#050a08', edge: 'rgba(35,147,106,.30)', edgeOn: 'rgba(226,189,98,.75)', comp: '#3f6a57', net: '#5d7167', near: '#2fbf88', sel: '#e2bd62', text: '#eef3ee', dim: 'rgba(63,106,87,.28)' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function mount(root, ctx, signal) {
  const { st, model, store } = ctx;
  const topo = buildTopology(model);
  const n = topo.nodes.length;
  const maxNetDeg = Math.max(2, ...topo.nodes.filter((d) => d.kind === 'net').map((d) => d.degree));
  const state = { x: new Float32Array(n), y: new Float32Array(n), ready: false, k: 1, tx: 0, ty: 0, hops: 0, maxNet: maxNetDeg, list: false, grow: ctx.perf.reduced ? 1 : 0, simplified: false };
  ctx.setLabel(st('constLabel'));

  const canvas = h('canvas', { class: 'const-canvas', tabindex: '0', role: 'img', 'aria-label': st('constAria', topo.counts.components, topo.counts.nets, topo.counts.edges) });
  const tip = h('div', { class: 'tip', hidden: true });
  const tableWrap = h('div', { class: 'tablewrap const-table', hidden: true });
  const counts = h('p', { class: 'st-counts', id: 'constCounts' });
  root.append(canvas, tip, tableWrap);
  const g = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, alive = true, worker = null, growTween = null;

  const rOf = (d) => (d.kind === 'component' ? 3 + Math.sqrt(d.pads) * 1.15 : 2 + Math.sqrt(d.degree) * 0.9);
  const selectedId = () => { const s = store.getState(); return s.entityId && topo.index.has(s.entityId) ? s.entityId : null; };

  /* ---------- which nodes are shown ---------- */
  let visible = new Uint8Array(n).fill(1), near = new Set(), shown = { nodes: n, edges: topo.edges.length };
  function recompute() {
    const sel = selectedId();
    near = sel ? neighbourhood(topo, sel, 1) : new Set();
    const hood = sel && state.hops ? neighbourhood(topo, sel, state.hops) : null;
    let count = 0;
    topo.nodes.forEach((d, i) => {
      let on = !hood || hood.has(d.id);
      if (on && d.kind === 'net' && d.degree > state.maxNet && d.id !== sel) on = false;
      visible[i] = on ? 1 : 0; if (on) count++;
    });
    let ec = 0;
    for (const e of topo.edges) if (visible[topo.index.get(e.source)] && visible[topo.index.get(e.target)]) ec++;
    shown = { nodes: count, edges: ec };
    counts.textContent = st('constCounts', shown.nodes, n, shown.edges, topo.edges.length);
    root.dataset.shown = String(shown.nodes); root.dataset.total = String(n);
    if (state.list) renderTable();
  }

  /* ---------- drawing ---------- */
  const sx = (i) => state.tx + state.x[i] * state.k * state.grow, sy = (i) => state.ty + state.y[i] * state.k * state.grow;
  function star(x, y, r) { g.beginPath(); for (let a = 0; a < 8; a++) { const rr = a % 2 ? r * 0.42 : r, t = (a * Math.PI) / 4 - Math.PI / 2; g.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); } g.closePath(); }
  function draw() {
    raf = 0;
    if (!alive || !W) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!state.ready) { g.fillStyle = C.net; g.font = '500 14px Archivo, system-ui, sans-serif'; g.fillText(st('constWorking'), 16, 28); return; }
    const sel = selectedId();
    g.lineWidth = 1;
    g.strokeStyle = sel ? 'rgba(35,147,106,.09)' : C.edge;
    g.beginPath();
    const hot = [];
    for (const e of topo.edges) {
      const a = topo.index.get(e.source), b = topo.index.get(e.target);
      if (!visible[a] || !visible[b]) continue;
      if (sel && (e.source === sel || e.target === sel)) { hot.push([a, b]); continue; }
      g.moveTo(sx(a), sy(a)); g.lineTo(sx(b), sy(b));
    }
    g.stroke();
    if (hot.length) { g.strokeStyle = C.edgeOn; g.lineWidth = 1.4; g.beginPath(); for (const [a, b] of hot) { g.moveTo(sx(a), sy(a)); g.lineTo(sx(b), sy(b)); } g.stroke(); }
    const zoomScale = Math.max(0.7, Math.min(2.2, Math.sqrt(state.k)));
    const labels = [];
    topo.nodes.forEach((d, i) => {
      if (!visible[i]) return;
      const x = sx(i), y = sy(i);
      if (x < -30 || y < -30 || x > W + 30 || y > H + 30) return;
      const isSel = d.id === sel, isNear = !isSel && near.has(d.id);
      const r = rOf(d) * zoomScale * (isSel ? 1.35 : 1);
      g.fillStyle = isSel ? C.sel : isNear ? C.near : sel ? C.dim : d.kind === 'component' ? C.comp : C.net;
      if (d.kind === 'component') { star(x, y, r); g.fill(); } else { g.beginPath(); g.arc(x, y, r * 0.7, 0, Math.PI * 2); g.fill(); }
      if (isSel) { g.strokeStyle = C.sel; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.stroke(); }
      if (isSel || (isNear && near.size <= 60) || (!sel && state.k > 1.7 && d.kind === 'component' && shown.nodes < 400)) labels.push([d.label, x + r + 4, y + 4, isSel]);
    });
    g.font = '500 12px Archivo, system-ui, sans-serif';
    for (const [text, x, y, strong] of labels) { g.fillStyle = strong ? C.sel : C.text; g.fillText(text.length > 22 ? text.slice(0, 21) + '…' : text, x, y); }
  }
  const ask = () => { if (!raf && alive) raf = requestAnimationFrame(draw); };

  function fit() {
    // Frame the bulk of the graph (2nd to 98th percentile) so a few far islands do not shrink everything else.
    const xs = [], ys = [];
    for (let i = 0; i < n; i++) if (visible[i]) { xs.push(state.x[i]); ys.push(state.y[i]); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (arr, t) => (arr.length ? arr[Math.min(arr.length - 1, Math.max(0, Math.round(t * (arr.length - 1))))] : 0);
    const tight = xs.length > 30;
    let x0 = q(xs, tight ? 0.02 : 0), x1 = q(xs, tight ? 0.98 : 1), y0 = q(ys, tight ? 0.02 : 0), y1 = q(ys, tight ? 0.98 : 1);
    if (!xs.length) { x0 = y0 = -1; x1 = y1 = 1; }
    state.k = Math.min((W - 90) / Math.max(1, x1 - x0), (H - 90) / Math.max(1, y1 - y0), 6);
    state.tx = W / 2 - ((x0 + x1) / 2) * state.k; state.ty = H / 2 - ((y0 + y1) / 2) * state.k;
    ask();
  }
  function centreOn(id) { const i = topo.index.get(id); if (i === undefined || !state.ready) return; state.k = Math.max(state.k, 1.4); state.tx = W / 2 - state.x[i] * state.k; state.ty = H / 2 - state.y[i] * state.k; ask(); }
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const first = !W;
    W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (first && state.ready) fit(); else ask();
  }

  /* ---------- layout (worker, with a main-thread fallback) ---------- */
  const seed = hashString(model.boardId + '|' + n);
  const iterations = n <= 400 ? 260 : n <= 1200 ? 150 : 80;
  function applyLayout(x, y) {
    if (!alive || signal.aborted) return;
    state.x = x; state.y = y; state.ready = true; root.dataset.layout = 'ready';
    recompute(); fit();
    if (!ctx.perf.reduced) growTween = ctx.motion.tween({ duration: ctx.perf.tier === 'low' ? 300 : 900, update: (k) => { state.grow = k; ask(); } }); else state.grow = 1;
    const sel = selectedId();
    if (sel) centreOn(sel);
    else if (ctx.opts.tour) { const top = [...model.components].sort((a, b) => b.pads - a.pads)[0]; if (top) store.select(top.id, 'tour'); }
  }
  const plain = { nodes: topo.nodes.map((d) => ({ id: d.id })), edges: topo.edges.map((e) => ({ source: e.source, target: e.target })) };
  if (n > 3000) {
    // Too large for an interactive force layout here. Components on an outer circle, nets on an inner one.
    const x = new Float32Array(n), y = new Float32Array(n); let a = 0, b = 0; const nc = topo.counts.components || 1, nn = topo.counts.nets || 1;
    topo.nodes.forEach((d, i) => { const t = d.kind === 'component' ? (a++ / nc) : (b++ / nn), r = d.kind === 'component' ? 900 : 520; x[i] = Math.cos(t * 6.2832) * r; y[i] = Math.sin(t * 6.2832) * r; });
    state.simplified = true; ctx.status(st('constSimplified')); applyLayout(x, y);
  } else {
    const local = () => setTimeout(() => { const r = forceLayout(plain.nodes, plain.edges, { seed, iterations }); applyLayout(r.x, r.y); }, 0);
    try {
      worker = new Worker(new URL('../workers/graph.worker.js', import.meta.url), { type: 'module' });
      const job = Math.random();
      worker.onmessage = (e) => { if (e.data.job === job) applyLayout(e.data.x, e.data.y); worker.terminate(); worker = null; };
      worker.onerror = () => { if (worker) { worker.terminate(); worker = null; } root.dataset.layoutMode = 'main-thread'; local(); };
      worker.postMessage({ job, ...plain, seed, iterations });
      root.dataset.layoutMode = 'worker';
    } catch { root.dataset.layoutMode = 'main-thread'; local(); }
  }

  /* ---------- interaction ---------- */
  function nodeAt(px, py) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < n; i++) { if (!visible[i]) continue; const d = Math.hypot(sx(i) - px, sy(i) - py); const r = rOf(topo.nodes[i]) + 7; if (d < r && d < bd) { bd = d; best = i; } }
    return best;
  }
  let drag = null;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); if (growTween) growTween.finish(); });
  canvas.addEventListener('pointermove', (e) => {
    const [px, py] = local(e);
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; state.tx += dx; state.ty += dy; drag.x = e.clientX; drag.y = e.clientY; tip.hidden = true; ask(); return; }
    const i = state.ready ? nodeAt(px, py) : -1;
    if (i < 0) { tip.hidden = true; canvas.style.cursor = 'grab'; return; }
    const d = topo.nodes[i];
    tip.replaceChildren(h('b', { text: d.label }), h('span', { text: d.kind === 'component' ? st('constTipComp', d.value || '-', d.pads, d.degree) : st('constTipNet', d.pads, d.degree) }));
    tip.hidden = false; tip.style.left = Math.min(e.clientX + 14, innerWidth - 290) + 'px'; tip.style.top = e.clientY + 14 + 'px'; canvas.style.cursor = 'pointer';
  });
  canvas.addEventListener('pointerup', (e) => { const d = drag; drag = null; if (!d || d.moved || !state.ready) return; const [px, py] = local(e); const i = nodeAt(px, py); store.select(i < 0 ? null : topo.nodes[i].id, 'constellation'); });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [px, py] = local(e); const f = Math.exp(-e.deltaY * 0.0015), k2 = Math.max(0.05, Math.min(12, state.k * f)); state.tx = px - (px - state.tx) * (k2 / state.k); state.ty = py - (py - state.ty) * (k2 / state.k); state.k = k2; ask(); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = 40;
    if (e.key === 'ArrowLeft') state.tx += step; else if (e.key === 'ArrowRight') state.tx -= step; else if (e.key === 'ArrowUp') state.ty += step; else if (e.key === 'ArrowDown') state.ty -= step;
    else if (e.key === '+' || e.key === '=') { state.tx = W / 2 - (W / 2 - state.tx) * 1.25; state.ty = H / 2 - (H / 2 - state.ty) * 1.25; state.k *= 1.25; }
    else if (e.key === '-') { state.tx = W / 2 - (W / 2 - state.tx) / 1.25; state.ty = H / 2 - (H / 2 - state.ty) / 1.25; state.k /= 1.25; }
    else if (e.key === '0') return fit();
    else if (e.key === 'Escape') return store.clear('constellation');
    else return;
    e.preventDefault(); ask();
  });

  /* ---------- controls ---------- */
  const search = h('input', { type: 'search', id: 'constSearch', list: 'constOptions', placeholder: st('constSearch'), 'aria-label': st('constSearch'), autocomplete: 'off', spellcheck: 'false' });
  const options = h('datalist', { id: 'constOptions' });
  for (const d of topo.nodes) options.append(h('option', { value: d.label, label: d.kind === 'component' ? d.value : st('kind.net') }));
  const find = () => {
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    const hit = topo.nodes.find((d) => d.label.toLowerCase() === q) || topo.nodes.find((d) => d.label.toLowerCase().startsWith(q)) || topo.nodes.find((d) => d.value && d.value.toLowerCase().includes(q));
    if (hit) { store.select(hit.id, 'search'); ctx.status(st('constFound', hit.label)); } else ctx.status(st('constNotFound', search.value));
  };
  search.addEventListener('change', find);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  const hops = h('select', { id: 'constHops', 'aria-label': st('constScope') }, h('option', { value: '0', text: st('constAll') }), h('option', { value: '1', text: st('constHop1') }), h('option', { value: '2', text: st('constHop2') }));
  hops.addEventListener('change', () => { state.hops = Number(hops.value); recompute(); if (state.hops && selectedId()) fit(); else ask(); });
  const maxNet = h('input', { type: 'range', id: 'constMaxNet', min: '2', max: String(maxNetDeg), value: String(maxNetDeg) });
  const maxNetOut = h('output', { text: String(maxNetDeg) });
  maxNet.addEventListener('input', () => { state.maxNet = Number(maxNet.value); maxNetOut.textContent = maxNet.value; recompute(); ask(); });
  const listBtn = button(st('constList'), () => { state.list = !state.list; listBtn.setAttribute('aria-pressed', String(state.list)); tableWrap.hidden = !state.list; if (state.list) renderTable(); }, { id: 'constList', 'aria-pressed': 'false' });
  const legend = h('ul', { class: 'st-legend' }, h('li', { class: 'lg-comp', text: st('constLgComp') }), h('li', { class: 'lg-net', text: st('constLgNet') }), h('li', { class: 'lg-sel', text: st('constLgSel') }), h('li', { class: 'lg-near', text: st('constLgNear') }), h('li', { class: 'lg-edge', text: st('constLgEdge') }));
  ctx.controls.append(
    h('div', { class: 'st-row' }, search, options, hops, h('label', { class: 'st-range' }, h('span', { text: st('constMaxNet') }), maxNet, maxNetOut)),
    h('div', { class: 'st-row' }, button(st('fitView'), fit, { id: 'constFit' }), button(st('clearSel'), () => store.clear('constellation'), { id: 'constClear' }), listBtn,
      button(st('exportSvg'), () => ctx.download(`${ctx.slug(model.board.title)}-constellation.svg`, exportSvg(), 'image/svg+xml'), { id: 'constSvg' }),
      button(st('exportPng'), async () => { try { ctx.download(`${ctx.slug(model.board.title)}-constellation.png`, await svgToPng(exportSvg(), 1600, 1000, 1)); } catch (e) { ctx.toast(e.message, true); } }, { id: 'constPng' })),
    counts, legend);

  function renderTable() {
    const rows = topo.nodes.map((d, i) => [d, i]).filter(([, i]) => visible[i]).sort((a, b) => b[0].pads - a[0].pads).slice(0, 300);
    const body = h('tbody');
    const sel = selectedId();
    for (const [d] of rows) body.append(h('tr', { class: d.id === sel ? 'on' : null }, h('td', { text: st('kind.' + d.kind) }), h('td', {}, h('button', { type: 'button', class: 'chip', text: d.label, onclick: () => store.select(d.id, 'table') })), h('td', { text: d.value || '-' }), h('td', { text: String(d.pads) }), h('td', { text: String(d.degree) })));
    tableWrap.replaceChildren(h('table', {}, h('caption', { text: st('constTableCap', rows.length, shown.nodes) }), h('thead', {}, h('tr', {}, h('th', { text: st('colKind') }), h('th', { text: st('colName') }), h('th', { text: st('colValue') }), h('th', { text: st('colPads') }), h('th', { text: st('colLinks') }))), body));
  }

  function exportSvg() {
    const Wx = 1600, Hx = 1000;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) if (visible[i]) { x0 = Math.min(x0, state.x[i]); y0 = Math.min(y0, state.y[i]); x1 = Math.max(x1, state.x[i]); y1 = Math.max(y1, state.y[i]); }
    if (x0 === Infinity) { x0 = y0 = 0; x1 = y1 = 1; }
    const k = Math.min((Wx - 160) / Math.max(1, x1 - x0), (Hx - 220) / Math.max(1, y1 - y0));
    const px = (i) => (80 + (state.x[i] - x0) * k).toFixed(1), py = (i) => (80 + (state.y[i] - y0) * k).toFixed(1);
    const sel = selectedId();
    const out = [];
    for (const e of topo.edges) { const a = topo.index.get(e.source), b = topo.index.get(e.target); if (visible[a] && visible[b]) out.push(`<line class="${sel && (e.source === sel || e.target === sel) ? 'on' : ''}" x1="${px(a)}" y1="${py(a)}" x2="${px(b)}" y2="${py(b)}"/>`); }
    const nodes = [], labels = [];
    topo.nodes.forEach((d, i) => { if (!visible[i]) return; const cls = d.id === sel ? 'sel' : near.has(d.id) ? 'near' : d.kind; nodes.push(`<circle class="${cls}" cx="${px(i)}" cy="${py(i)}" r="${(rOf(d) * (d.kind === 'net' ? 0.7 : 1)).toFixed(1)}"><title>${esc(d.label)}</title></circle>`); if (d.id === sel || near.has(d.id) || shown.nodes <= 120) labels.push(`<text x="${(Number(px(i)) + 8).toFixed(1)}" y="${(Number(py(i)) + 4).toFixed(1)}">${esc(d.label)}</text>`); });
    const meta = { generator: 'pcb-readme constellation', board: model.board.title, sha256: model.source.sha256, repository: model.source.repository, license: model.source.license && model.source.license.name, shown, total: { nodes: n, edges: topo.edges.length }, selected: sel, meaning: 'Bipartite component-net graph from pad net tokens. Abstract layout: not board position, not routed copper.' };
    const credit = [model.board.title, model.source.repository ? model.source.repository.replace(/^https:\/\/github\.com\//, '') : null, model.source.license && model.source.license.name].filter(Boolean).join(', ');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wx} ${Hx}" width="${Wx}" height="${Hx}"><metadata>${esc(JSON.stringify(meta))}</metadata>
<style>.bg{fill:#050a08}line{stroke:#23936a;stroke-opacity:.22}line.on{stroke:#e2bd62;stroke-opacity:.8;stroke-width:1.4}.component{fill:#3f6a57}.net{fill:#5d7167}.near{fill:#2fbf88}.sel{fill:#e2bd62}text{font:500 12px Archivo,system-ui,sans-serif;fill:#eef3ee}.cap{font-size:20px}.sub{fill:#93a59b;font-size:14px}</style>
<rect class="bg" width="${Wx}" height="${Hx}"/><g>${out.join('')}</g><g>${nodes.join('')}</g><g>${labels.join('')}</g>
<text class="cap" x="80" y="${Hx - 70}">${esc(st('scene.constellation'))} · ${esc(credit)}</text>
<text class="sub" x="80" y="${Hx - 44}">${esc(st('constCounts', shown.nodes, n, shown.edges, topo.edges.length))} ${esc(st('constLabel'))}</text></svg>\n`;
  }

  const unsub = store.subscribe((s) => { recompute(); if (s.origin !== 'constellation' && s.entityId) centreOn(s.entityId); if (state.hops && s.entityId) fit(); ask(); });
  recompute();
  resize();
  return {
    resize, pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }, resume: ask,
    dispose() { alive = false; unsub(); if (raf) cancelAnimationFrame(raf); if (growTween) growTween.cancel(); if (worker) { worker.terminate(); worker = null; } },
  };
}
