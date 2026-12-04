// Connect: how agents and CI reach the same facts, and the evidence-linked context for this board, built here
// from everything opened in the workspace. Nothing is sent anywhere; every command runs on the person's machine.
import { buildContext, contextMarkdown } from '../../src/agent/context.js';
import { evaluateIntent } from '../../src/intent/intent.js';
import { makeReview } from '../../src/review/review.js';
import { readSchematicNets, mapSchematicToBoard } from '../../src/schematic-nets.js';
import { compareCandidates, comparisonJson, candidateSource } from '../../src/review/compare.js';
import { makePassport } from '../../src/passport.js';
import { sha256Hex } from '../../src/hash.js';
import { addWords } from '../i18n.js';

addWords({
  'lede.connect': 'The same facts for AI agents and CI: a context file with evidence for every statement, a local MCP server, and a GitHub Action. All of it runs on your machine.',
  cnLocal: 'Local mode. Your files stay on your device: this page has no server to send them to.',
  cnContext: 'Context for agents', cnContextHint: 'Built from what is open in this workspace: the board, schematic files, the design intent, imported reports and candidates. Every statement says its class and where it comes from.',
  cnJson: 'ai-context.json', cnMd: 'AI_CONTEXT.md', cnCounts: (c) => `${c.facts.length} facts, ${c.measured.length} measured or estimated, ${c.requirements.length} requirements, ${c.imported.length} imported, ${c.comparisons.length} comparisons, ${c.unknowns.length} unknowns, ${c.interpretations.length} interpretations.`,
  cnMcp: 'Local MCP server (read-only)', cnMcpHint: 'Add to your agent\'s MCP configuration. The context tools answer only from the files named here.',
  cnCli: 'Command line', cnAction: 'GitHub Action', cnActionHint: 'Regenerates the passport on every push. With check: true it adds the comparison with the pull request base, the intent check and the review to the job summary.',
  cnCopy: 'Copy',
}, {
  'lede.connect': 'AI 에이전트와 CI가 같은 사실을 쓰도록: 모든 문장에 근거가 붙은 컨텍스트 파일, 로컬 MCP 서버, GitHub Action. 모두 사용자의 컴퓨터에서 실행됩니다.',
  cnLocal: '로컬 모드. 파일은 이 기기에만 있습니다. 이 페이지에는 파일을 보낼 서버가 없습니다.',
  cnContext: '에이전트용 컨텍스트', cnContextHint: '이 워크스페이스에 열린 보드, 회로도, 디자인 인텐트, 가져온 리포트, 후보로 만듭니다. 모든 문장에 구분과 출처가 붙습니다.',
  cnJson: 'ai-context.json', cnMd: 'AI_CONTEXT.md', cnCounts: (c) => `사실 ${c.facts.length}, 측정·추정 ${c.measured.length}, 요구사항 ${c.requirements.length}, 가져온 리포트 ${c.imported.length}, 비교 ${c.comparisons.length}, 모름 ${c.unknowns.length}, 해석 ${c.interpretations.length}.`,
  cnMcp: '로컬 MCP 서버 (읽기 전용)', cnMcpHint: '에이전트의 MCP 설정에 추가하세요. 컨텍스트 도구는 여기 적힌 파일만으로 답합니다.',
  cnCli: '명령줄', cnAction: 'GitHub Action', cnActionHint: '푸시마다 패스포트를 다시 만듭니다. check: true를 주면 PR 기준 리비전과의 비교, 인텐트 검사, 검토 결과를 작업 요약에 추가합니다.',
  cnCopy: '복사',
});

export function render({ h, button, t, state, ws, board, text, memo, download, toast, slug }) {
  const file = (state.source && state.source.file) || `${slug(board.title)}.kicad_pcb`;
  const source = { kind: 'local', ...(state.source || {}), file, sha256: (state.source && state.source.sha256) || sha256Hex(text || '') };
  let wiring = null, wiringMapping = null;
  if (state.schematicTexts) { try { wiring = memo(`wiring:${state.schematicTexts.map((f) => f.name).join('|')}`, () => readSchematicNets(state.schematicTexts)); wiringMapping = mapSchematicToBoard(wiring, board); } catch { wiring = null; } }
  const passport = makePassport(board, { source, consent: state.consent, schematic: state.schematic || undefined, schematicFiles: state.schematicFiles || undefined, wiring: wiring || undefined, wiringMapping: wiringMapping || undefined, passportVersion: wiring ? '0.3' : '0.2' });
  let intentReport = null;
  if (ws.intent) { try { intentReport = evaluateIntent(ws.intent, board, { schematic: state.schematic || null, source, intentText: ws.intentText }); } catch { intentReport = null; } }
  const review = makeReview(board, { source, schematic: state.schematic || null, wiring, reports: ws.reports });
  const comparison = ws.candidates.length ? JSON.parse(comparisonJson(compareCandidates([{ board, source: candidateSource(text || '', { file, label: file }), label: file }, ...ws.candidates.map((c) => ({ board: c.board, source: c.source, label: c.label }))]))) : null;
  const ctx = buildContext({ passport, board, intentReport, intentFile: ws.intentFile, review, comparison });
  const name = slug(board.title);

  const extra = [ws.intentFile ? `--intent ${ws.intentFile}` : '', ...ws.reports.map((r) => `--${r.kind} ${r.file || r.kind + '.json'}`), ...ws.candidates.map((c) => `--candidate ${c.file}`)].filter(Boolean).join(' ');
  const mcp = JSON.stringify({ mcpServers: { [name]: { command: 'npx', args: ['github:soaviz/pcb-readme', 'mcp', `/path/to/${file}`, '--context', ...extra.split(' ').filter(Boolean)] } } }, null, 2);
  const cliText = [`npx github:soaviz/pcb-readme ${file} -o hardware${wiring ? ' --passport-version 0.3' : ''}`, `npx github:soaviz/pcb-readme context ${file}${extra ? ' ' + extra : ''} -o context`, `npx github:soaviz/pcb-readme preflight ${file}${ws.reports.length ? ' ' + ws.reports.map((r) => `--${r.kind} ${r.file}`).join(' ') : ''}`].join('\n');
  const action = ['- uses: actions/checkout@v4', '  with:', '    fetch-depth: 0', '- uses: soaviz/pcb-readme@main', '  with:', `    board: ${file}`, '    check: true', '    compare-base: ${{ github.event.pull_request.base.sha }}', ws.intentFile ? `    intent: ${ws.intentFile}` : null].filter(Boolean).join('\n');
  const snippet = (id, title, hint, body) => h('section', { class: 'ws-card', 'aria-labelledby': id }, h('h3', { id, text: title }), hint ? h('p', { class: 'ws-note', text: hint }) : null,
    h('pre', { class: 'ws-pre', text: body }), h('div', { class: 'ws-actions' }, button(t('cnCopy'), async () => { try { await navigator.clipboard.writeText(body); toast('Copied'); } catch { toast('Copy failed', true); } }, { class: 'ghost small' })));

  return h('div', { class: 'ws-stack' },
    h('p', { class: 'ws-local', id: 'wsLocalMode', role: 'note', text: t('cnLocal') }),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsCnCtx' }, h('h3', { id: 'wsCnCtx', text: t('cnContext') }), h('p', { class: 'ws-note', text: t('cnContextHint') }),
      h('p', { class: 'ws-diffline', id: 'wsCnCounts', text: t('cnCounts', ctx) }),
      h('div', { class: 'ws-actions' },
        button(t('cnJson'), () => download(`${name}-ai-context.json`, JSON.stringify(ctx, null, 2) + '\n', 'application/json'), { id: 'wsCnJson' }),
        button(t('cnMd'), () => download(`${name}-AI_CONTEXT.md`, contextMarkdown(ctx), 'text/markdown'), { id: 'wsCnMd' }))),
    snippet('wsCnMcp', t('cnMcp'), t('cnMcpHint'), mcp),
    snippet('wsCnCli', t('cnCli'), null, cliText),
    snippet('wsCnAction', t('cnAction'), t('cnActionHint'), action),
  );
}
