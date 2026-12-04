// Overview: the board's figures with their class and passport field, and the source coverage: which inputs are
// loaded and what they contain. There is deliberately no overall score.
import { addWords } from '../i18n.js';

addWords({
  ovFigures: 'What the board file states', ovCoverage: 'Source coverage', ovCoverageHint: 'Supported inputs, whether each is loaded for this board, and what was found in it.',
  ovInput: 'Input', ovStatus: 'Status', ovDetail: 'What was found', ovStart: 'Start here',
  'ov.components': 'Components', 'ov.nets': 'Nets with pads', 'ov.pads': 'Pads', 'ov.vias': 'Vias', 'ov.copper_layers': 'Copper layers', 'ov.routed_length': 'Routed track length', 'ov.board_size': 'Board size', 'ov.footprint_diversity': 'Distinct footprints', 'ov.placement': 'Front / back',
  'cov.pcb_geometry': 'PCB geometry', 'cov.pad_nets': 'Net names on pads', 'cov.track_nets': 'Net names on tracks', 'cov.via_spans': 'Via layer spans', 'cov.source_ids': 'Source ids (uuid)', 'cov.unique_references': 'Unique references', 'cov.file_hash': 'File hash',
  'cov.schematic_fields': 'Schematic fields', 'cov.schematic_wiring': 'Schematic wiring', 'cov.design_intent': 'Design intent', 'cov.drc_report': 'DRC report (KiCad)', 'cov.erc_report': 'ERC report (KiCad)', 'cov.revisions': 'Revisions and candidates',
  'cov.component_function': 'What parts are for', 'cov.electrical_simulation': 'Electrical simulation', 'cov.manufacturability': 'Manufacturability',
  'st.available': 'available', 'st.partial': 'partial', 'st.not_imported': 'not imported', 'st.unavailable': 'not in the file', 'st.not_applicable': 'not applicable', 'st.unsupported': 'not supported',
  ovNoScore: 'No score is given: a single number would mix facts, measurements and missing data. The table says what can be analysed.',
}, {
  ovFigures: '보드 파일이 말하는 것', ovCoverage: '소스 커버리지', ovCoverageHint: '지원하는 입력, 이 보드에 불러왔는지 여부, 그 안에서 찾은 것.',
  ovInput: '입력', ovStatus: '상태', ovDetail: '찾은 것', ovStart: '여기서 시작',
  'ov.components': '부품', 'ov.nets': '패드가 있는 넷', 'ov.pads': '패드', 'ov.vias': '비아', 'ov.copper_layers': '구리 레이어', 'ov.routed_length': '배선 길이', 'ov.board_size': '보드 크기', 'ov.footprint_diversity': '서로 다른 풋프린트', 'ov.placement': '앞면 / 뒷면',
  'cov.pcb_geometry': 'PCB 형상', 'cov.pad_nets': '패드의 넷 이름', 'cov.track_nets': '트랙의 넷 이름', 'cov.via_spans': '비아 레이어 범위', 'cov.source_ids': '소스 id (uuid)', 'cov.unique_references': '참조 중복 없음', 'cov.file_hash': '파일 해시',
  'cov.schematic_fields': '회로도 필드', 'cov.schematic_wiring': '회로도 배선', 'cov.design_intent': '디자인 인텐트', 'cov.drc_report': 'DRC 리포트 (KiCad)', 'cov.erc_report': 'ERC 리포트 (KiCad)', 'cov.revisions': '리비전과 후보',
  'cov.component_function': '부품의 용도', 'cov.electrical_simulation': '전기 시뮬레이션', 'cov.manufacturability': '제조 가능성',
  'st.available': '있음', 'st.partial': '일부', 'st.not_imported': '불러오지 않음', 'st.unavailable': '파일에 없음', 'st.not_applicable': '해당 없음', 'st.unsupported': '지원 안 함',
  ovNoScore: '점수는 매기지 않습니다. 숫자 하나는 사실, 측정, 빠진 데이터를 섞게 됩니다. 표가 분석 가능한 범위를 말합니다.',
});

const COV_TARGET = { schematic_fields: 'review', schematic_wiring: 'review', design_intent: 'intent', drc_report: 'review', erc_report: 'review', revisions: 'compare', via_spans: 'analytics', pad_nets: 'nets', track_nets: 'nets' };

export function render({ h, button, t, badge, intel, num, openTab }) {
  const I = intel();
  const fmt = (m) => {
    if (m.id === 'board_size') return `${m.value.width} × ${m.value.height} mm`;
    if (m.id === 'placement') return `${num(m.value.front)} / ${num(m.value.back)}`;
    return `${num(m.value)}${m.unit ? ' ' + m.unit : ''}`;
  };
  const cards = I.overview.map((m) => h('button', { type: 'button', class: 'ov-metric', dataset: { metric: m.id }, onclick: () => openTab(m.target) },
    h('span', { class: 'ov-label', text: t('ov.' + m.id) }), h('span', { class: 'ov-value', text: fmt(m) }),
    h('span', { class: 'ov-meta' }, badge(m.cls), h('code', { text: m.pointer }))));
  const rows = I.coverage.map((r) => h('tr', { dataset: { cov: r.id, status: r.status } },
    h('th', { scope: 'row' }, COV_TARGET[r.id] ? h('button', { type: 'button', class: 'linkish', onclick: () => openTab(COV_TARGET[r.id]), text: t('cov.' + r.id) }) : t('cov.' + r.id)),
    h('td', {}, h('span', { class: `cov-st cov-${r.status}`, text: t('st.' + r.status) })), h('td', { text: r.detail }), h('td', {}, badge(r.cls))));
  return h('div', { class: 'ws-stack' },
    h('section', { 'aria-labelledby': 'wsOvFig' }, h('h3', { id: 'wsOvFig', class: 'ws-h3', text: t('ovFigures') }), h('div', { class: 'ov-grid', id: 'wsOvMetrics' }, ...cards)),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsOvCov' }, h('h3', { id: 'wsOvCov', text: t('ovCoverage') }), h('p', { class: 'ws-note', text: t('ovCoverageHint') }),
      h('div', { class: 'ws-scroll' }, h('table', { class: 'ws-table', id: 'wsCoverage' }, h('thead', {}, h('tr', {}, ...['ovInput', 'ovStatus', 'ovDetail'].map((k) => h('th', { scope: 'col', text: t(k) })), h('th', { scope: 'col' }))), h('tbody', {}, ...rows))),
      h('p', { class: 'ws-note', id: 'wsNoScore', text: t('ovNoScore') })),
    h('section', { class: 'ws-card' }, h('h3', { text: t('ovStart') }), h('div', { class: 'ws-actions' }, ...['graph', 'evidence', 'nets', 'query', 'connect'].map((id) => button(t('tab.' + id), () => openTab(id), { class: 'ghost', id: `wsOvGo-${id}` })))),
  );
}
