// Every file the workspace can write, from the orchestrator that the other sections use, so the downloads
// match what is on screen. Files are built on this device and downloaded; nothing is sent anywhere.
import { passportJson, makeHardwareMd, makeAgentsMd } from '../../src/passport.js';
import { bomCsv, makeReadme } from '../../src/core.js';
import { contextMarkdown } from '../../src/agent/context.js';
import { comparisonMarkdown, comparisonJson } from '../../src/review/compare.js';
import { reviewMarkdown } from '../../src/review/review.js';
import { makeEvolutionPackage } from '../../src/intelligence/dataset.js';
import { addWords } from '../i18n.js';

addWords({
  xpFacts: 'Facts (extracted from the files)', xpAgents: 'For AI agents', xpReview: 'Review and comparison', xpPackage: 'Hardware evolution package',
  xpPackageHint: 'One JSON file with the source manifest, board metadata, comparisons, intent results, imported reports and the evidence context. Built here and downloaded only when you ask.',
  xpInclude: 'Include the original board file text', xpIncludeHint: 'Off by default. Redistribution depends on the design\'s licence; AI-training consent is separate and is not implied.',
  xpNeeds: (what) => `needs ${what}`,
}, {
  xpFacts: '사실 (파일에서 추출)', xpAgents: 'AI 에이전트용', xpReview: '검토와 비교', xpPackage: '하드웨어 진화 패키지',
  xpPackageHint: '소스 목록, 보드 메타데이터, 비교, 인텐트 결과, 가져온 리포트, 근거 컨텍스트를 담은 JSON 파일 하나. 요청할 때만 여기서 만들어 내려받습니다.',
  xpInclude: '원본 보드 파일 텍스트 포함', xpIncludeHint: '기본은 꺼져 있습니다. 재배포는 설계의 라이선스에 달려 있고, AI 학습 동의는 별개이며 이 패키지로 주어지지 않습니다.',
  xpNeeds: (what) => `${what} 필요`,
});

export function render({ h, button, t, intel, download, slug, board, ws }) {
  const I = intel(), name = slug(board.title);
  const md = 'text/markdown', js = 'application/json';
  const item = (id, file, make, mime, need) => h('li', { class: 'xp-item' }, h('code', { text: file }),
    need ? h('span', { class: 'ws-hash', text: t('xpNeeds', need) }) : button('↓', () => download(`${name}-${file}`, make(), mime), { id, class: 'ghost small', 'aria-label': `Download ${file}` }));
  const group = (title, ...items) => h('section', { class: 'ws-card' }, h('h3', { text: title }), h('ul', { class: 'xp-list' }, ...items));
  const include = h('input', { type: 'checkbox', id: 'wsXpInclude' });
  return h('div', { class: 'ws-grid2' },
    group(t('xpFacts'),
      item('wsXpHw', 'hardware.json', () => passportJson(I.passport), js),
      item('wsXpHwMd', 'HARDWARE.md', () => makeHardwareMd(I.passport), md),
      item('wsXpReadme', 'README.md', () => makeReadme(board), md),
      item('wsXpBom', 'bom.csv', () => bomCsv(board), 'text/csv')),
    group(t('xpAgents'),
      item('wsXpAgents', 'AGENTS.md', () => makeAgentsMd(I.passport), md),
      item('wsXpCtx', 'ai-context.json', () => JSON.stringify(I.context, null, 2) + '\n', js),
      item('wsXpCtxMd', 'AI_CONTEXT.md', () => contextMarkdown(I.context), md)),
    group(t('xpReview'),
      item('wsXpCmp', 'comparison.json', () => comparisonJson(I.comparisonRaw), js, I.comparisonRaw ? null : t('tab.compare')),
      item('wsXpCmpMd', 'COMPARISON.md', () => comparisonMarkdown(I.comparisonRaw), md, I.comparisonRaw ? null : t('tab.compare')),
      item('wsXpIntent', 'intent-report.json', () => JSON.stringify(I.intentReport, null, 2) + '\n', js, I.intentReport ? null : t('tab.intent')),
      item('wsXpReview', 'review.json', () => JSON.stringify(I.review, null, 2) + '\n', js),
      item('wsXpReviewMd', 'REVIEW.md', () => reviewMarkdown(I.review), md)),
    h('section', { class: 'ws-card' }, h('h3', { text: t('xpPackage') }), h('p', { class: 'ws-note', text: t('xpPackageHint') }),
      h('label', { class: 'ws-radio' }, include, h('span', { text: t('xpInclude') })), h('p', { class: 'ws-note', text: t('xpIncludeHint') }),
      h('div', { class: 'ws-actions' }, button(`${name}-evolution.json`, () => download(`${name}-evolution.json`, JSON.stringify(makeEvolutionPackage(I, { includeSource: include.checked }), null, 2) + '\n', js), { id: 'wsXpPackage' }))),
  );
}
