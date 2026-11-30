// Scene F, Circuit DNA. A reproducible picture computed from the board (src/intelligence/fingerprint.js).
// Data art: not an identifier, not a measurement.
import { makeDna, dnaParams, DNA_SIZES, ALGORITHM_VERSION, seedFromHash } from '../../src/intelligence/fingerprint.js';
import { svgToPng, h, button } from '../renderers/axo.js';

export async function mount(root, ctx) {
  const { st, board, source } = ctx;
  const state = { size: 'landscape', variation: 0 };
  ctx.setLabel(st('dnaLabel'));
  const view = h('div', { class: 'dna-view', id: 'dnaView' });
  root.append(view);
  const p = dnaParams(board);
  const svgText = () => makeDna(board, { hash: source.sha256, size: state.size, variation: state.variation, source, labels: { caption: st('scene.dna'), method: st('dnaMethod') } });
  const meta = () => JSON.parse(svgText().match(/<metadata>(.*?)<\/metadata>/)[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  const seedOut = h('p', { class: 'st-info', id: 'dnaSeed' });
  function render() {
    const text = svgText();
    view.innerHTML = text;                       // our own generator; every file string in it is escaped
    const svg = view.querySelector('svg'); svg.removeAttribute('width'); svg.removeAttribute('height');
    const m = meta();
    seedOut.textContent = st('dnaSeed', ALGORITHM_VERSION, m.seed, state.variation, source.sha256 ? st('dnaFromHash') : st('dnaFromCounts'));
    root.dataset.seed = String(m.seed); root.dataset.size = state.size; root.dataset.variation = String(state.variation); root.dataset.rings = String(p.layers.length);
    root.dataset.digest = String([...text].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7));
  }
  const sizeSel = h('select', { id: 'dnaSize', 'aria-label': st('dnaSize') }, ...Object.entries(DNA_SIZES).map(([k, [w, hh]]) => h('option', { value: k, text: `${w} × ${hh}` })));
  sizeSel.addEventListener('change', () => { state.size = sizeSel.value; render(); });
  const vary = h('input', { type: 'range', id: 'dnaVary', min: '0', max: '100', value: '0' });
  const varyOut = h('output', { text: '0' });
  vary.addEventListener('input', () => { state.variation = Number(vary.value) / 100; varyOut.textContent = String(state.variation); render(); });
  const base = () => `${ctx.slug(board.title)}-circuit-dna-${DNA_SIZES[state.size].join('x')}`;
  ctx.controls.append(
    h('div', { class: 'st-row' }, sizeSel, h('label', { class: 'st-range' }, h('span', { text: st('dnaVary') }), vary, varyOut),
      button(st('reset'), () => { state.size = 'landscape'; state.variation = 0; sizeSel.value = 'landscape'; vary.value = '0'; varyOut.textContent = '0'; render(); }, { id: 'dnaReset' }),
      button(st('exportSvg'), () => ctx.download(base() + '.svg', svgText(), 'image/svg+xml'), { id: 'dnaSvg' }),
      button(st('exportPng'), async () => { try { const [w, hh] = DNA_SIZES[state.size]; ctx.download(base() + '.png', await svgToPng(svgText(), w, hh, 1)); } catch (e) { ctx.toast(e.message, true); } }, { id: 'dnaPng' }),
      button(st('dnaMeta'), () => ctx.download(base() + '.json', JSON.stringify(meta(), null, 2) + '\n', 'application/json'), { id: 'dnaJson' })),
    seedOut,
    h('dl', { class: 'insp-facts dna-legend' }, ...[['dnaLgRings', p.layers.length], ['dnaLgSweep', p.layers.map((l) => `${l.name} ${ctx.num(Math.round(l.length * 10) / 10)} mm`).join(', ')], ['dnaLgDash', p.layers.map((l) => `${l.name} ${ctx.num(l.pieces)}`).join(', ')], ['dnaLgNodes', ctx.num(p.counts.components)], ['dnaLgPoints', ctx.num(p.counts.vias)]].flatMap(([k, v]) => [h('dt', { text: st(k) }), h('dd', { text: String(v) })])),
    h('p', { class: 'hint', text: st('dnaNote') }));
  render();
  void seedFromHash;
  return { dispose() { view.replaceChildren(); } };
}
