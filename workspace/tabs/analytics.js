// Design analytics: component, routing, via and spatial figures in one place, each with its class and method.
// Selecting a row selects that entity everywhere (inspector, studio, board view).
import { densityGrid } from '../../src/intelligence/density.js';
import { addWords } from '../i18n.js';

addWords({
  anComponents: 'Components', anFootprints: 'Count by footprint', anSides: 'Front and back', anPlacement: 'Where footprint origins sit (count per cell)',
  anRouting: 'Routing', anTotal: 'Total routed length', anLayers: 'Length per copper layer', anWidths: 'Track width distribution', anUnknownWidth: (n) => `${n} pieces have no width token and are not counted.`,
  anNets: 'Routed length per net', anVias: 'Vias', anSizes: 'Diameter and drill', anSpans: 'Layer spans', anUnknownSpans: (n) => `${n} vias do not name both end layers.`,
  anDensity: 'Track length per area', anDensityNote: 'Drawn track length in each cell, all copper layers. It is not heat, current or electrical risk.',
  anRegion: 'Your region (mm)', anRegionRun: 'Measure region', anCount: 'Count', anLength: 'Length', anWidth: 'Width', anLayer: 'Layer', anNet: 'Net', anMethod: 'Method',
}, {
  anComponents: '부품', anFootprints: '풋프린트별 개수', anSides: '앞면과 뒷면', anPlacement: '풋프린트 원점 위치 (칸당 개수)',
  anRouting: '배선', anTotal: '전체 배선 길이', anLayers: '구리 레이어별 길이', anWidths: '트랙 폭 분포', anUnknownWidth: (n) => `폭 토큰이 없는 ${n}개 조각은 세지 않았습니다.`,
  anNets: '넷별 배선 길이', anVias: '비아', anSizes: '지름과 드릴', anSpans: '레이어 범위', anUnknownSpans: (n) => `양 끝 레이어를 밝히지 않은 비아 ${n}개.`,
  anDensity: '면적당 배선 길이', anDensityNote: '각 칸에 그려진 트랙 길이(모든 구리 레이어). 열, 전류, 전기적 위험도가 아닙니다.',
  anRegion: '직접 지정한 영역 (mm)', anRegionRun: '영역 측정', anCount: '개수', anLength: '길이', anWidth: '폭', anLayer: '레이어', anNet: '넷', anMethod: '방법',
});

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attrs = {}) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

function gridSvg(grid, label, fmt) {
  const rows = grid.length, cols = grid[0].length, max = Math.max(1e-9, ...grid.flat());
  const s = 24, svg = svgEl('svg', { viewBox: `0 0 ${cols * s} ${rows * s}`, class: 'an-grid', role: 'img', 'aria-label': label });
  grid.forEach((row, j) => row.forEach((v, i) => {
    const r = svgEl('rect', { x: i * s, y: j * s, width: s - 1, height: s - 1, class: 'an-cell', 'fill-opacity': String(0.06 + 0.9 * (v / max)) });
    const tt = svgEl('title'); tt.textContent = fmt(v); r.append(tt); svg.append(r);
  }));
  return svg;
}

export function render({ h, button, t, badge, intel, select, num, memo }) {
  const I = intel(), A = I.analytics;
  const table = (id, cols, rows) => h('div', { class: 'ws-scroll short' }, h('table', { class: 'ws-table', id }, h('thead', {}, h('tr', {}, ...cols.map((c) => h('th', { scope: 'col', text: c })))), h('tbody', {}, ...rows)));
  const tr = (cells, onclick, data) => h('tr', { class: onclick ? 'an-pick' : null, dataset: data || {}, tabindex: onclick ? '0' : null, onclick, onkeydown: onclick ? (e) => { if (e.key === 'Enter') onclick(); } : null }, ...cells.map((c) => h('td', {}, c)));
  const cA = A.components, rA = A.routing, vA = A.vias;
  const dens = memo('analytics:density', () => { const [x0, , x1] = I.board.bbox; const cell = Math.max(1, Math.round(((x1 - x0) / 20) * 10) / 10); const d = densityGrid(I.board, { cell }); const g = []; for (let r = 0; r < d.rows; r++) g.push(Array.from(d.total.slice(r * d.cols, (r + 1) * d.cols))); return { grid: g, cell }; });
  const [bx0, by0, bx1, by1] = I.board.bbox;
  const inputs = ['x0', 'y0', 'x1', 'y1'].map((k, i) => h('input', { type: 'number', step: '0.1', id: `wsRg-${k}`, 'aria-label': k, value: String(Math.round([bx0, by0, (bx0 + bx1) / 2, (by0 + by1) / 2][i] * 10) / 10), class: 'an-num' }));
  const regionOut = h('div', { id: 'wsRegionOut' });
  const runRegion = () => {
    try {
      const [x0, y0, x1, y1] = inputs.map((x) => Number(x.value));
      const r = I.region({ x0, y0, x1, y1 });
      regionOut.replaceChildren(h('table', { class: 'ws-table ws-kv' }, h('tbody', {},
        h('tr', {}, h('th', { scope: 'row' }, t('anComponents'), ' ', badge('extracted')), h('td', { text: String(r.components.count) })),
        h('tr', {}, h('th', { scope: 'row' }, t('anLength'), ' ', badge('measured')), h('td', { text: `${num(r.segment_length.length_mm)} mm` })),
        h('tr', {}, h('th', { scope: 'row' }, t('anVias'), ' ', badge('extracted')), h('td', { text: String(r.vias.count) })))),
      ...r.segment_length.limits.map((l) => h('p', { class: 'ws-note', text: l })), h('p', { class: 'ws-note', text: r.segment_length.method }));
    } catch (e) { regionOut.replaceChildren(h('p', { class: 'ws-unknown', text: e.message })); }
  };
  runRegion();
  return h('div', { class: 'ws-stack' },
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsAnC' }, h('h3', { id: 'wsAnC', text: t('anComponents') }),
      h('div', { class: 'ws-grid2' },
        h('div', {}, h('h4', {}, t('anFootprints'), ' ', badge(cA.footprints.cls)), table('wsAnFootprints', [t('footprint'), t('anCount')], cA.footprints.items.slice(0, 40).map((f) => tr([f.name, String(f.count)], () => select(f.ids[0], 'analytics'), { footprint: f.name })))),
        h('div', {}, h('h4', {}, t('anSides'), ' ', badge(cA.sides.cls)), h('p', { class: 'ws-diffline', id: 'wsAnSides', text: `${t('front')} ${cA.sides.front} · ${t('back')} ${cA.sides.back}` }),
          h('h4', {}, t('anPlacement'), ' ', badge(cA.placement.cls)), gridSvg(cA.placement.grid, t('anPlacement'), (v) => `${v}`), h('p', { class: 'ws-note', text: cA.placement.method })))),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsAnR' }, h('h3', { id: 'wsAnR', text: t('anRouting') }),
      h('p', { class: 'ws-diffline', id: 'wsAnTotal' }, badge(rA.total.cls), ` ${t('anTotal')}: ${num(rA.total.length_mm)} mm · ${rA.total.pieces} pieces`),
      h('div', { class: 'ws-grid2' },
        h('div', {}, h('h4', {}, t('anLayers'), ' ', badge(rA.layers.cls)), table('wsAnLayers', [t('anLayer'), t('anLength')], rA.layers.items.map((l) => tr([l.name, `${num(l.length_mm)} mm`], () => select(l.id, 'analytics'))))),
        h('div', {}, h('h4', {}, t('anWidths'), ' ', badge(rA.widths.cls)), table('wsAnWidths', [t('anWidth'), t('anCount'), t('anLength')], rA.widths.items.map((w) => tr([`${w.width_mm} mm`, String(w.pieces), `${num(w.length_mm)} mm`]))), rA.widths.unknown_pieces ? h('p', { class: 'ws-note', text: t('anUnknownWidth', rA.widths.unknown_pieces) }) : null)),
      rA.nets ? h('div', {}, h('h4', {}, t('anNets'), ' ', badge('measured'), ' / ', badge('estimate')), table('wsAnNets', [t('anNet'), `${t('routedLen')} (measured)`, t('copper'), `${t('estimateLen')} (estimate)`], rA.nets.items.slice(0, 60).map((n) => tr([n.name, `${num(n.routed_mm)} mm`, t('copper.' + n.copper), `${num(n.estimate_mm)} mm`], () => select(n.id, 'analytics'), { net: n.name }))), h('p', { class: 'ws-note', text: rA.nets.method })) : null),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsAnV' }, h('h3', { id: 'wsAnV' }, t('anVias'), ` (${vA.count}) `, badge(vA.cls)),
      h('div', { class: 'ws-grid2' },
        table('wsAnViaSizes', [t('anSizes'), t('anCount')], vA.sizes.map((s) => tr([`${s.diameter_mm ?? t('notRecorded')} / ${s.drill_mm ?? t('notRecorded')} mm`, String(s.count)]))),
        h('div', {}, table('wsAnViaSpans', [t('anSpans'), t('anCount')], vA.spans.map((s) => tr([s.span, String(s.count)]))), vA.unknown_spans ? h('p', { class: 'ws-note', text: t('anUnknownSpans', vA.unknown_spans) }) : null)),
      h('p', { class: 'ws-note', text: vA.method })),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsAnD' }, h('h3', { id: 'wsAnD' }, t('anDensity'), ' ', badge('measured')), gridSvg(dens.grid, t('anDensity'), (v) => `${num(Math.round(v * 10) / 10)} mm in ${dens.cell} × ${dens.cell} mm`), h('p', { class: 'ws-note', text: t('anDensityNote') })),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsAnRg' }, h('h3', { id: 'wsAnRg', text: t('anRegion') }), h('div', { class: 'ws-row' }, ...inputs, button(t('anRegionRun'), runRegion, { id: 'wsRegionRun', class: 'ghost small' })), regionOut),
  );
}
