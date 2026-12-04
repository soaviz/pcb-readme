// Connect: how agents and CI reach the same facts, and the evidence-linked context for this board, built here
// from everything opened in the workspace. Nothing is sent anywhere; every command runs on the person's machine.
import { contextMarkdown } from '../../src/agent/context.js';
import { CONTEXT_TOOLS } from '../../src/agent/tools.js';
import { QUERY_TOOLS } from '../../src/query.js';
import { addWords } from '../i18n.js';

addWords({
  'lede.connect': 'The same facts for AI agents and CI: a context file with evidence for every statement, a local MCP server, and a GitHub Action. All of it runs on your machine.',
  cnLocal: 'Local mode. Your files stay on your device: this page has no server to send them to.',
  cnContext: 'Context for agents', cnContextHint: 'Built from what is open in this workspace: the board, schematic files, the design intent, imported reports and candidates. Every statement says its class and where it comes from.',
  cnJson: 'ai-context.json', cnMd: 'AI_CONTEXT.md', cnCounts: (c) => `${c.facts.length} facts, ${c.measured.length} measured or estimated, ${c.requirements.length} requirements, ${c.imported.length} imported, ${c.comparisons.length} comparisons, ${c.unknowns.length} unknowns, ${c.interpretations.length} interpretations.`,
  cnMcp: 'Local MCP server (read-only)', cnMcpHint: 'Add to your agent\'s MCP configuration. The context tools answer only from the files named here.',
  cnCli: 'Command line', cnAction: 'GitHub Action', cnActionHint: 'Regenerates the passport on every push. With check: true it adds the comparison with the pull request base, the intent check and the review to the job summary.',
  cnCopy: 'Copy',
  cnStatus: 'What is verified', cnStVersion: 'Version: the context tools, ci and the Action check step are on main since 4 December 2026, but not in a tagged release yet. The commands below run a local checkout of main.',
  cnStServer: 'Server: answers MCP initialize, tools/list and tools/call over stdio; covered by pcb-readme\'s own tests.',
  cnStClient: 'Client connection: not tested with a specific MCP client. Connection not tested.',
  cnStBrowser: 'This page does not start the server. You run it on your machine; it reads only the files named in the command.',
  cnTools: (n) => `MCP tool directory (${n} read-only tools)`, cnToolsNote: 'Read-only. No tool takes a path, opens a file, runs a command or uses the network. Try them in Intelligence → Query console.',
}, {
  'lede.connect': 'AI 에이전트와 CI가 같은 사실을 쓰도록: 모든 문장에 근거가 붙은 컨텍스트 파일, 로컬 MCP 서버, GitHub Action. 모두 사용자의 컴퓨터에서 실행됩니다.',
  cnLocal: '로컬 모드. 파일은 이 기기에만 있습니다. 이 페이지에는 파일을 보낼 서버가 없습니다.',
  cnContext: '에이전트용 컨텍스트', cnContextHint: '이 워크스페이스에 열린 보드, 회로도, 디자인 인텐트, 가져온 리포트, 후보로 만듭니다. 모든 문장에 구분과 출처가 붙습니다.',
  cnJson: 'ai-context.json', cnMd: 'AI_CONTEXT.md', cnCounts: (c) => `사실 ${c.facts.length}, 측정·추정 ${c.measured.length}, 요구사항 ${c.requirements.length}, 가져온 리포트 ${c.imported.length}, 비교 ${c.comparisons.length}, 모름 ${c.unknowns.length}, 해석 ${c.interpretations.length}.`,
  cnMcp: '로컬 MCP 서버 (읽기 전용)', cnMcpHint: '에이전트의 MCP 설정에 추가하세요. 컨텍스트 도구는 여기 적힌 파일만으로 답합니다.',
  cnCli: '명령줄', cnAction: 'GitHub Action', cnActionHint: '푸시마다 패스포트를 다시 만듭니다. check: true를 주면 PR 기준 리비전과의 비교, 인텐트 검사, 검토 결과를 작업 요약에 추가합니다.',
  cnCopy: '복사',
  cnStatus: '검증된 범위', cnStVersion: '버전: 컨텍스트 도구, ci, Action 검사 단계는 2026년 12월 4일부터 main에 있지만, 태그가 붙은 릴리스에는 아직 없습니다. 아래 명령은 main의 로컬 체크아웃을 실행합니다.',
  cnStServer: '서버: stdio로 MCP initialize, tools/list, tools/call에 응답합니다. pcb-readme 자체 테스트로 확인합니다.',
  cnStClient: '클라이언트 연결: 특정 MCP 클라이언트로는 시험하지 않았습니다. 연결 미검증.',
  cnStBrowser: '이 페이지는 서버를 실행하지 않습니다. 사용자의 컴퓨터에서 실행하며, 명령에 적힌 파일만 읽습니다.',
  cnTools: (n) => `MCP 도구 목록 (읽기 전용 ${n}개)`, cnToolsNote: '읽기 전용. 경로를 받거나 파일을 열거나 명령을 실행하거나 네트워크를 쓰는 도구는 없습니다. 인텔리전스 → 질의 콘솔에서 시험해 보세요.',
});

export function render({ h, button, t, state, ws, board, intel, download, toast, slug }) {
  const I = intel();
  const file = I.source.file;
  const wiring = I.wiring;
  const ctx = I.context;
  const name = slug(board.title);

  const extra = [ws.intentFile ? `--intent ${ws.intentFile}` : '', ...ws.reports.map((r) => `--${r.kind} ${r.file || r.kind + '.json'}`), ...ws.candidates.map((c) => `--candidate ${c.file}`)].filter(Boolean).join(' ');
  // The context tools are on main but in no tagged release, so the setup runs a local checkout rather than a version name.
  const mcp = JSON.stringify({ mcpServers: { [name]: { command: 'node', args: ['/path/to/pcb-readme/bin/pcb-readme.js', 'mcp', `/path/to/${file}`, '--context', ...extra.split(' ').filter(Boolean)] } } }, null, 2);
  const cli = 'node /path/to/pcb-readme/bin/pcb-readme.js';
  const cliText = [`${cli} ${file} -o hardware${wiring ? ' --passport-version 0.3' : ''}`, `${cli} context ${file}${extra ? ' ' + extra : ''} -o context`, `${cli} preflight ${file}${ws.reports.length ? ' ' + ws.reports.map((r) => `--${r.kind} ${r.file}`).join(' ') : ''}`].join('\n');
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
    h('section', { class: 'ws-card', id: 'wsCnStatus', 'aria-labelledby': 'wsCnStatusH' }, h('h3', { id: 'wsCnStatusH', text: t('cnStatus') }),
      h('ul', { class: 'qc-lim' }, ...['cnStVersion', 'cnStServer', 'cnStClient', 'cnStBrowser'].map((k) => h('li', { dataset: { status: k }, text: t(k) })))),
    snippet('wsCnMcp', t('cnMcp'), t('cnMcpHint'), mcp),
    h('details', { class: 'ws-card', id: 'wsCnTools' }, h('summary', { text: t('cnTools', QUERY_TOOLS.length + CONTEXT_TOOLS.length) }),
      h('ul', { class: 'xp-list' }, ...[...QUERY_TOOLS, ...CONTEXT_TOOLS].map((x) => h('li', {}, h('code', { text: x.name }), h('span', { class: 'ws-hash', text: ' ' + x.description })))),
      h('p', { class: 'ws-note', text: t('cnToolsNote') })),
    snippet('wsCnCli', t('cnCli'), null, cliText),
    snippet('wsCnAction', t('cnAction'), t('cnActionHint'), action),
  );
}
