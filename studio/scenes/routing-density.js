// Scene H, Routing Density. Track centre-line length inside each grid cell divided by the cell area (mm/mm²),
// per copper layer. It shows where tracks are drawn densely. It is not a thermal, current, voltage or EMC map.
import { densityGrid, densityCsv } from '../../src/intelligence/density.js';
import { splitBoardSvg, h, button } from '../renderers/axo.js';

const STOPS = [[5, 10, 8], [14, 74, 54], [35, 147, 106], [226, 189, 98], [255, 240, 196]];
function colour(t) { const x = Math.max(0, Math.min(1, t)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i; return STOPS[i].map((c, k) => Math.round(c + (STOPS[i + 1][k] - c) * f)); }

export async function mount(root, ctx) {
  const { st, board } = ctx;
  const state = { cell: board.stats.width * board.stats.height > 6000 ? 2 : 1, layer: '', cur: null };
  ctx.setLabel(st('densLabel'));
  const parts = splitBoardSvg(ctx.renderSVG(board, { interactive: false, title: false, refs: false, zones: false }));
  const [x0, y0, x1, y1] = board.bbox;
  const canvas = h('canvas', { class: 'dens-canvas', tabindex: '0', role: 'img' });
  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  overlay.setAttribute('class', 'dens-overlay'); overlay.setAttribute('preserveAspectRatio', 'none');
  const wrap = h('div', { class: 'dens-wrap' }, canvas, overlay);
  root.append(h('div', { class: 'route-stage' }, wrap));
  const readout = h('p', { class: 'st-info', id: 'densReadout', text: st('densHover') });
  const conserve = h('p', { class: 'hint', id: 'densConserve' });
  const scale = h('div', { class: 'dens-scale' });
  let d = null, grid = null, max = 0;

  function compute() {
    d = densityGrid(board, { cell: state.cell });
    grid = state.layer ? d.layers[state.layer] : d.total;
    max = 0; for (let i = 0; i < grid.length; i++) if (grid[i] / d.area > max) max = grid[i] / d.area;
    canvas.width = d.cols; canvas.height = d.rows;
    const g = canvas.getContext('2d'), img = g.createImageData(d.cols, d.rows);
    for (let i = 0; i < grid.length; i++) { const c = colour(max ? grid[i] / d.area / max : 0); img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const gw = d.cols * d.cell, gh = d.rows * d.cell;
    wrap.style.aspectRatio = `${gw} / ${gh}`;
    overlay.setAttribute('viewBox', `${x0} ${y0} ${gw} ${gh}`);
    overlay.innerHTML = `<g class="dens-outline">${parts.outline}</g><rect class="cur" width="${d.cell}" height="${d.cell}" visibility="hidden"/>`;
    canvas.setAttribute('aria-label', st('densImg', d.cols, d.rows, d.cell, max.toFixed(2)));
    const layerSum = state.layer ? d.allocated[state.layer] : d.totals.allocated, measured = state.layer ? d.measured[state.layer] : d.totals.measured;
    conserve.textContent = st('densConserve', layerSum.toFixed(3), measured.toFixed(3), Math.abs(layerSum - measured).toExponential(1), d.method.arc_tolerance_mm, d.method.arc_pieces);
    scale.replaceChildren(h('span', { text: '0' }), h('i', {}), h('span', { text: `${max.toFixed(2)} ${d.unit}` }));
    Object.assign(root.dataset, { cols: String(d.cols), rows: String(d.rows), cell: String(d.cell), max: max.toFixed(4), allocated: layerSum.toFixed(4), measured: measured.toFixed(4), layer: state.layer || 'all' });
    state.cur = null; readout.textContent = st('densHover');
  }
  function show(c, r) {
    if (c < 0 || r < 0 || c >= d.cols || r >= d.rows) return;
    state.cur = [c, r];
    const v = grid[r * d.cols + c];
    const cur = overlay.querySelector('.cur'); cur.setAttribute('x', x0 + c * d.cell); cur.setAttribute('y', y0 + r * d.cell); cur.setAttribute('visibility', 'visible');
    readout.textContent = st('densCell', c, r, (x0 + c * d.cell).toFixed(1), (y0 + r * d.cell).toFixed(1), v.toFixed(3), (v / d.area).toFixed(3));
    root.dataset.cur = `${c},${r}`; root.dataset.curLength = v.toFixed(4);
  }
  const at = (e) => { const b = canvas.getBoundingClientRect(); return [Math.floor(((e.clientX - b.left) / b.width) * d.cols), Math.floor(((e.clientY - b.top) / b.height) * d.rows)]; };
  canvas.addEventListener('pointermove', (e) => show(...at(e)));
  canvas.addEventListener('click', (e) => show(...at(e)));
  canvas.addEventListener('keydown', (e) => { const [c, r] = state.cur || [0, 0]; const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); show(Math.max(0, Math.min(d.cols - 1, c + m[0])), Math.max(0, Math.min(d.rows - 1, r + m[1]))); });

  const layerSel = h('select', { id: 'densLayer', 'aria-label': st('routeLayer') }, h('option', { value: '', text: st('allLayers') }), ...board.copper.map((l) => h('option', { value: l, text: l })));
  layerSel.addEventListener('change', () => { state.layer = layerSel.value; compute(); });
  const cellSel = h('select', { id: 'densCell', 'aria-label': st('densCellSize') }, ...[0.5, 1, 2, 5].map((c) => h('option', { value: String(c), text: `${c} mm`, selected: c === state.cell })));
  cellSel.addEventListener('change', () => { state.cell = Number(cellSel.value); compute(); });
  const png = () => new Promise((res) => { const k = Math.max(1, Math.round(1200 / d.cols)); const c = document.createElement('canvas'); c.width = d.cols * k; c.height = d.rows * k; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(canvas, 0, 0, c.width, c.height); c.toBlob(res, 'image/png'); });
  ctx.controls.append(
    h('div', { class: 'st-row' }, layerSel, h('label', { class: 'st-range' }, h('span', { text: st('densCellSize') }), cellSel),
      button(st('densCsv'), () => ctx.download(`${ctx.slug(board.title)}-density-${state.layer || 'all'}-${state.cell}mm.csv`, densityCsv(d, state.layer || null), 'text/csv'), { id: 'densCsv' }),
      button(st('exportPng'), async () => ctx.download(`${ctx.slug(board.title)}-density.png`, await png()), { id: 'densPng' })),
    h('div', { class: 'st-row' }, h('span', { class: 'st-info', text: st('densLegend') }), scale), readout, conserve, h('p', { class: 'hint', text: st('densNote') }));
  compute();
  return { dispose() {} };
}
