// Understand: every component and every net, with the class of each figure. Net figures come from
// src/review/compare.js netFigures: routed length is measured from drawn tracks, the tree length is an estimate.
import { netFigures } from '../../src/review/compare.js';

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true, sensitivity: 'base' });
const LIMIT = 400;

export function render({ h, t, badge, legend, board, memo, num }) {
  const nets = memo('netFigures', () => netFigures(board));
  const comps = board.footprints.filter((fp) => fp.pads.length).map((fp) => ({ ref: fp.ref || '', value: fp.val || '', footprint: fp.name || '', side: fp.side === 'B' ? t('back') : t('front'), pads: fp.pads.length, nets: new Set(fp.pads.map((p) => p.net).filter((n) => n && n !== '0')).size })).sort((a, b) => natural(a.ref, b.ref));

  const head = (cols) => h('thead', {}, h('tr', {}, ...cols.map(([label, cls]) => h('th', { scope: 'col' }, label, cls ? ' ' : '', cls ? badge(cls) : null))));
  const cell = (v, cls) => h('td', { class: cls || null }, v === null || v === undefined ? h('span', { class: 'ws-unknown', text: t('notRecorded') }) : String(v));

  const compBody = h('tbody'), netBody = h('tbody');
  const compCount = h('p', { class: 'ws-count', role: 'status' }), netCount = h('p', { class: 'ws-count', role: 'status' });
  const draw = (q) => {
    const has = (s) => String(s).toLowerCase().includes(q);
    const cs = comps.filter((c) => !q || has(c.ref) || has(c.value) || has(c.footprint));
    compBody.replaceChildren(...cs.slice(0, LIMIT).map((c) => h('tr', {}, cell(c.ref || null), cell(c.value || null), cell(c.footprint || null), cell(c.side), cell(c.pads, 'num'), cell(c.nets, 'num'))));
    compCount.textContent = t('showing', Math.min(cs.length, LIMIT), comps.length);
    const ns = nets.filter((n) => !q || has(n.name));
    netBody.replaceChildren(...ns.slice(0, LIMIT).map((n) => h('tr', { dataset: { net: n.name } }, cell(n.name), cell(n.pads, 'num'), cell(`${num(n.routed.length_mm)} mm`, 'num'), cell(t('copper.' + n.copper.status)), cell(n.pads > 1 ? `${num(n.estimate.mst_mm)} mm` : '—', 'num'))));
    netCount.textContent = t('showing', Math.min(ns.length, LIMIT), nets.length);
  };
  const input = h('input', { type: 'search', id: 'wsFilter', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('filter'), placeholder: t('filter') });
  input.addEventListener('input', () => draw(input.value.trim().toLowerCase()));
  draw('');
  return h('div', { class: 'ws-stack' },
    legend(),
    h('div', { class: 'ws-row' }, input),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsUnComp' }, h('h3', { id: 'wsUnComp', text: t('compTitle') }), compCount,
      h('div', { class: 'ws-scroll' }, h('table', { class: 'ws-table', id: 'wsComps' }, head([[t('ref'), 'extracted'], [t('value'), 'extracted'], [t('footprint'), 'extracted'], [t('side'), 'extracted'], [t('pads'), 'extracted'], [t('nets'), 'extracted']]), compBody))),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsUnNets' }, h('h3', { id: 'wsUnNets', text: t('netTitle') }), netCount,
      h('div', { class: 'ws-scroll' }, h('table', { class: 'ws-table', id: 'wsNets' }, head([[t('netName'), 'extracted'], [t('pads'), 'extracted'], [t('routedLen'), 'measured'], [t('copper'), 'measured'], [t('estimateLen'), 'estimate']]), netBody))),
  );
}
