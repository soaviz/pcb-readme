// Review: preflight checks computed here (class "computed"/"measured"), schematic wiring set against the board,
// and reports imported from KiCad (class "imported"), side by side and never merged.
import { makeReview, reviewMarkdown } from '../../src/review/review.js';
import { readKicadReport } from '../../src/review/reports.js';
import { readSchematicNets } from '../../src/schematic-nets.js';
import { addWords } from '../i18n.js';

addWords({
  'lede.review': 'File-hygiene checks made here, and reports from KiCad\'s own checkers as they were written. Not a design rule check.',
  rvPreflight: 'Preflight (computed here)', rvImported: 'Imported reports (written by KiCad)', rvAddReport: 'Import KiCad DRC or ERC report (.json)', rvAddSch: 'Add schematic files (.kicad_sch)',
  rvNoReports: 'No report imported. Write one with kicad-cli pcb drc --format json or kicad-cli sch erc --format json. pcb-readme does not run these checks itself.',
  rvCounts: (c) => `${c.pass} pass, ${c.finding} with findings, ${c.not_applicable} not applicable.`, rvReport: (r) => `${r.counts.errors} errors, ${r.counts.warnings} warnings, ${r.counts.excluded} excluded.`,
  rvLink: (l) => `${l.items_found_in_board} of ${l.items_with_uuid} items with a uuid are in this board file.`, rvWiring: 'Schematic wiring against the board',
  rvWiringCounts: (c) => `${c.same} the same, ${c.split} split, ${c.merged} merged, ${c.differs} other difference, ${c['not-on-board']} not on the board.`,
  rvJson: 'review.json', rvMd: 'REVIEW.md', rvBad: 'This report could not be read', rvRemove: 'Remove',
}, {
  'lede.review': '여기서 계산한 파일 위생 검사와, KiCad 자체 검사기가 쓴 리포트를 그대로 보여줍니다. 설계 규칙 검사(DRC)가 아닙니다.',
  rvPreflight: '프리플라이트 (여기서 계산)', rvImported: '가져온 리포트 (KiCad가 작성)', rvAddReport: 'KiCad DRC·ERC 리포트 가져오기 (.json)', rvAddSch: '회로도 파일 추가 (.kicad_sch)',
  rvNoReports: '가져온 리포트가 없습니다. kicad-cli pcb drc --format json 또는 kicad-cli sch erc --format json으로 만드세요. pcb-readme는 이 검사를 직접 실행하지 않습니다.',
  rvCounts: (c) => `통과 ${c.pass}, 발견 사항 있음 ${c.finding}, 해당 없음 ${c.not_applicable}.`, rvReport: (r) => `오류 ${r.counts.errors}, 경고 ${r.counts.warnings}, 제외 ${r.counts.excluded}.`,
  rvLink: (l) => `uuid가 있는 항목 ${l.items_with_uuid}개 중 ${l.items_found_in_board}개가 이 보드 파일에 있습니다.`, rvWiring: '회로도 배선과 보드 비교',
  rvWiringCounts: (c) => `같음 ${c.same}, 나뉨 ${c.split}, 합쳐짐 ${c.merged}, 기타 차이 ${c.differs}, 보드에 없음 ${c['not-on-board']}.`,
  rvJson: 'review.json', rvMd: 'REVIEW.md', rvBad: '이 리포트를 읽을 수 없습니다', rvRemove: '제거',
});

export function render({ h, button, t, badge, state, ws, board, memo, download, toast, slug, rerender, setSchematic }) {
  let wiring = null;
  if (state.schematicTexts) { try { wiring = memo(`wiring:${state.schematicTexts.map((f) => f.name).join('|')}`, () => readSchematicNets(state.schematicTexts)); } catch (e) { toast(e.message, true); } }
  const review = makeReview(board, { source: { file: (state.source && state.source.file) || null, sha256: (state.source && state.source.sha256) || null }, schematic: state.schematic || null, wiring, reports: ws.reports });

  const rep = h('input', { type: 'file', id: 'wsReportFile', class: 'vh', accept: '.json,application/json', multiple: true });
  rep.addEventListener('change', async () => {
    for (const f of rep.files) { try { ws.reports.push(readKicadReport(await f.text(), { file: f.name })); } catch (e) { toast(`${t('rvBad')}: ${f.name}. ${String(e.message).split('\n')[0]}`, true); } }
    rerender();
  });
  const sch = h('input', { type: 'file', id: 'wsSchFile', class: 'vh', accept: '.kicad_sch', multiple: true });
  sch.addEventListener('change', async () => { await setSchematic([...sch.files]); });

  const checkRows = review.preflight.checks.map((c) => h('tr', { dataset: { check: c.id, status: c.status } },
    h('th', { scope: 'row', text: c.id }), h('td', { text: c.title }), h('td', { class: `ws-status-${c.status}`, text: c.status.replace('_', ' ') }),
    h('td', {}, c.items.length ? h('details', {}, h('summary', { text: `${c.count}` }), h('ul', {}, ...c.items.slice(0, 30).map((x) => h('li', { text: x })))) : '—')));
  const reports = review.imported_reports.map((r, i) => h('section', { class: 'ws-card', dataset: { report: r.kind } },
    h('h3', {}, badge('imported'), ` ${r.tool} ${r.kicad_version}`),
    h('p', { class: 'ws-diffline', text: `${r.file || ''} · ${r.date} · ${t('rvReport', r)}` }),
    r.link_to_board ? h('p', { class: 'ws-diffline', text: t('rvLink', r.link_to_board) }) : null,
    r.by_type.length ? h('table', { class: 'ws-table' }, h('tbody', {}, ...r.by_type.slice(0, 15).map((x) => h('tr', {}, h('th', { scope: 'row', text: x.type }), h('td', { class: 'num', text: String(x.count) }))))) : null,
    h('div', { class: 'ws-actions' }, button(t('rvRemove'), () => { ws.reports.splice(i, 1); rerender(); }, { class: 'ghost small' }))));
  const p12 = review.preflight.checks.find((c) => c.id === 'P12');
  const name = slug(board.title);
  return h('div', { class: 'ws-stack' },
    h('div', { class: 'ws-actions' },
      h('label', { class: 'filebtn', for: 'wsReportFile' }, rep, h('span', { text: t('rvAddReport') })),
      h('label', { class: 'filebtn', for: 'wsSchFile' }, sch, h('span', { text: t('rvAddSch') }))),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsRvPre' }, h('h3', { id: 'wsRvPre' }, t('rvPreflight'), ' ', badge('measured')),
      h('p', { class: 'ws-diffline', id: 'wsRvCounts', role: 'status', text: t('rvCounts', review.preflight.counts) }),
      h('p', { class: 'ws-note', text: review.preflight.scope }),
      h('div', { class: 'ws-scroll' }, h('table', { class: 'ws-table', id: 'wsRvChecks' }, h('tbody', {}, ...checkRows)))),
    p12 && p12.counts ? h('section', { class: 'ws-card', id: 'wsRvWiring' }, h('h3', { text: t('rvWiring') }), h('p', { class: 'ws-diffline', text: t('rvWiringCounts', p12.counts) })) : null,
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsRvImp', id: 'wsRvImported' }, h('h3', { id: 'wsRvImp' }, t('rvImported'), ' ', badge('imported')),
      reports.length ? null : h('p', { class: 'ws-note', text: t('rvNoReports') })),
    ...reports,
    h('ul', { class: 'ws-note' }, ...review.not_done.map((x) => h('li', { text: x }))),
    h('div', { class: 'ws-actions' },
      button(t('rvJson'), () => download(`${name}-review.json`, JSON.stringify(review, null, 2) + '\n', 'application/json'), { id: 'wsRvJson' }),
      button(t('rvMd'), () => download(`${name}-REVIEW.md`, reviewMarkdown(review), 'text/markdown'), { id: 'wsRvMd' })),
  );
}
