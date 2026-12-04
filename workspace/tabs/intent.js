// Intent: requirements the person wrote (design-intent.json), checked against the board. Requirements are
// class "requirement"; the evidence for each result keeps its own class (extracted or measured).
import { evaluateIntent, intentMarkdown, intentTemplate } from '../../src/intent/intent.js';
import { sha256Hex } from '../../src/hash.js';
import { addWords } from '../i18n.js';

addWords({
  'lede.intent': 'Requirements you write in design-intent.json, checked against what the files say. Your requirements are kept apart from the facts.',
  intLoad: 'Open design-intent.json', intTemplate: 'Download a starting file', intNone: 'No design intent loaded. Write requirements in design-intent.json, or download a starting file made for this board.',
  intBad: 'The design intent file is not valid', intCounts: (c) => `${c.pass} pass, ${c.fail} fail, ${c.unknown} unknown, ${c.not_applicable} not applicable.`,
  intCheck: 'Check', intStatus: 'Status', intEvidence: 'Evidence', intReason: 'Reason', intOther: 'This intent was written for another version of the board file (SHA-256 differs).',
  intSch: 'Part-number requirements use the schematic. Add schematic files in the Review section.', intUnmatched: (l) => `Constraints that matched no component: ${l}.`,
  'st.pass': 'pass', 'st.fail': 'fail', 'st.unknown': 'unknown', 'st.not_applicable': 'not applicable', intJson: 'intent-report.json', intMd: 'INTENT_REPORT.md',
}, {
  'lede.intent': 'design-intent.json에 직접 쓴 요구사항을 파일 내용과 대조합니다. 요구사항은 사실과 분리해 보관합니다.',
  intLoad: 'design-intent.json 열기', intTemplate: '시작 파일 내려받기', intNone: '불러온 디자인 인텐트가 없습니다. design-intent.json에 요구사항을 쓰거나 이 보드용 시작 파일을 내려받으세요.',
  intBad: '디자인 인텐트 파일이 올바르지 않습니다', intCounts: (c) => `통과 ${c.pass}, 실패 ${c.fail}, 판단 불가 ${c.unknown}, 해당 없음 ${c.not_applicable}.`,
  intCheck: '검사', intStatus: '결과', intEvidence: '근거', intReason: '이유', intOther: '이 인텐트는 다른 버전의 보드 파일을 대상으로 작성되었습니다 (SHA-256 불일치).',
  intSch: '부품 번호 요구사항은 회로도를 사용합니다. 검토 구역에서 회로도 파일을 추가하세요.', intUnmatched: (l) => `일치하는 부품이 없는 제약: ${l}.`,
  'st.pass': '통과', 'st.fail': '실패', 'st.unknown': '판단 불가', 'st.not_applicable': '해당 없음', intJson: 'intent-report.json', intMd: 'INTENT_REPORT.md',
});

export function render({ h, button, t, badge, state, ws, board, text, download, toast, slug, rerender }) {
  const source = { file: (state.source && state.source.file) || null, sha256: state.source && state.source.sha256 ? state.source.sha256 : sha256Hex(text || '') };
  const input = h('input', { type: 'file', id: 'wsIntentFile', class: 'vh', accept: '.json,application/json' });
  input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    const raw = await f.text();
    try { ws.intent = JSON.parse(raw); ws.intentText = raw; ws.intentFile = f.name; } catch { toast(`${f.name}: not JSON`, true); return; }
    rerender();
  });
  const name = slug(board.title);
  const top = h('section', { class: 'ws-card', 'aria-labelledby': 'wsIntHead' }, h('h3', { id: 'wsIntHead', text: ws.intentFile || 'design-intent.json' }),
    h('div', { class: 'ws-actions' },
      h('label', { class: 'filebtn', for: 'wsIntentFile' }, input, h('span', { text: t('intLoad') })),
      button(t('intTemplate'), () => download(`${name}-design-intent.json`, JSON.stringify(intentTemplate(board, source), null, 2) + '\n', 'application/json'), { id: 'wsIntTemplate' })));
  const out = h('div', { class: 'ws-stack' }, top);
  if (!ws.intent) { top.append(h('p', { class: 'ws-note', id: 'wsIntNone', text: t('intNone') })); return out; }

  let rep;
  try { rep = evaluateIntent(ws.intent, board, { schematic: state.schematic || null, source, intentText: ws.intentText }); } catch (e) {
    out.append(h('section', { class: 'ws-card ws-error', role: 'alert', id: 'wsIntErrors' }, h('strong', { text: t('intBad') }), h('ul', {}, ...(e.problems || [e.message]).map((p) => h('li', { text: p })))));
    return out;
  }
  const rows = rep.results.map((r) => h('tr', { dataset: { check: r.id, status: r.status } },
    h('th', { scope: 'row', text: r.id }), h('td', { class: `ws-status-${r.status}`, text: t('st.' + r.status) }),
    h('td', {}, ...r.evidence.flatMap((e, i) => [i ? h('br') : null, `${e.what}: ${Array.isArray(e.value) ? e.value.join(', ') : e.value} `, badge(e.class)])),
    h('td', { text: r.reason || '' })));
  out.append(...[
    h('p', { class: 'ws-diffline', id: 'wsIntCounts', role: 'status' }, badge('requirement'), ' ', t('intCounts', rep.counts)),
    rep.board_matches_intent === false ? h('p', { class: 'ws-note', text: t('intOther') }) : null,
    !state.schematic && rep.results.some((r) => r.kind === 'part_number_present') ? h('p', { class: 'ws-note', text: t('intSch') }) : null,
    rep.unmatched_constraints.length ? h('p', { class: 'ws-note', text: t('intUnmatched', rep.unmatched_constraints.join(', ')) }) : null,
    h('section', { class: 'ws-card' }, h('div', { class: 'ws-scroll' }, h('table', { class: 'ws-table', id: 'wsIntTable' },
      h('thead', {}, h('tr', {}, h('th', { text: t('intCheck') }), h('th', { text: t('intStatus') }), h('th', { text: t('intEvidence') }), h('th', { text: t('intReason') }))), h('tbody', {}, ...rows)))),
    h('ul', { class: 'ws-note' }, ...rep.limits.map((l) => h('li', { text: l }))),
    h('div', { class: 'ws-actions' },
      button(t('intJson'), () => download(`${name}-intent-report.json`, JSON.stringify(rep, null, 2) + '\n', 'application/json'), { id: 'wsIntJson' }),
      button(t('intMd'), () => download(`${name}-INTENT_REPORT.md`, intentMarkdown(rep), 'text/markdown'), { id: 'wsIntMd' })),
  ].filter(Boolean));
  return out;
}
