// Frequently asked questions: the content in English and Korean, the markup, and the behaviour.
// The English markup is also written into index.html by scripts/build-faq.js, so the answers are readable
// before any script runs. A unit test fails if that copy is stale.
// Answers state only what the tool does on this branch. Inline marks: `code` and [text](url).

const REPO = 'https://github.com/soaviz/pcb-readme';

export const FAQ = {
  en: {
    title: 'Frequently asked questions',
    lede: 'Short answers. What the tool does not do is stated as plainly as what it does.',
    search: 'Search the questions', placeholder: 'For example: upload, licence, Altium',
    all: 'All', count: (shown, total) => (shown === total ? `${total} questions` : `${shown} of ${total} questions`),
    none: 'No question matches that. Try another word, or ask it on GitHub.',
    contactTitle: 'Still have a question?', contactText: 'Ask it in the open, where the answer helps the next person too.',
    ask: 'Ask on GitHub', source: 'Read the source',
    groups: [
      { id: 'basics', name: 'The basics', items: [
        { id: 'what', q: 'What is pcb-readme?', a: [
          'An open-source tool that reads a KiCad board file and gives you an interactive view of the board, a hardware passport (`hardware.json`), a README, an `AGENTS.md` for AI agents, a bill of materials and share cards.',
          'Every value comes from the file. Nothing is inferred, and no AI model is used.' ] },
        { id: 'free', q: 'Is it free?', a: [
          'Yes. The code is under the MIT licence. There is no account and no paid plan.' ] },
        { id: 'install', q: 'Do I need to download or install anything?', a: [
          'No. It runs in your browser: drop a file on the page. For scripts there is a command line tool that needs only Node.js 18 or later: `npx github:soaviz/pcb-readme board.kicad_pcb -o out`.' ] },
        { id: 'who', q: 'Who makes it?', a: [
          `One person, in the open. The history, the tests and the known limits are in the [repository](${REPO}).` ] },
      ] },
      { id: 'files', name: 'Files and compatibility', items: [
        { id: 'formats', q: 'Which files can it read?', a: [
          'KiCad board files (`.kicad_pcb`), and Eagle board files in XML form (`.brd`). KiCad boards from six open hardware projects, written by KiCad 5, 6, 7 and 8, have been run through every view, and so has one KiCad 9 board. For KiCad 10 only small test files have been tried.',
          'KiCad schematic files (`.kicad_sch`) can be added for sheet names and the fields typed into symbols, such as part numbers.' ] },
        { id: 'other-eda', q: 'Does it work with Altium, Eagle or EasyEDA files?', a: [
          'Eagle board files in XML form (`.brd`, Eagle 6 and later) can be opened. Parts, pads, tracks, vias, nets and the outline are read. Copper pours and text are not, and where Eagle leaves a via or pad diameter to its design rules the passport says "unknown" instead of a number.',
          'Altium and EasyEDA files are not read. If you can export your board to KiCad, that file works.' ] },
        { id: 'schematic', q: 'Does it understand my schematic?', a: [
          'It reads sheet names and symbol fields from `.kicad_sch` files. It does not read the wiring, pin names or nets of the schematic, and it never says what a part or a sheet is for.',
          'A manufacturer part number is reported only when you typed one into a field, and the field name is reported with it.' ] },
        { id: 'big', q: 'How large a board can it handle?', a: [
          'The largest board in the test suite has 418 components and about 3,800 track pieces. In our desktop browser tests it opens in under two seconds. Two of the angled scenes turn slowly on a board that size. Larger boards have not been measured.' ] },
      ] },
      { id: 'privacy', name: 'Privacy and your data', items: [
        { id: 'upload', q: 'Is my board file uploaded anywhere?', a: [
          'No. The file is parsed in your browser and stays on your device. The page has no backend to upload to, no account and no analytics.',
          'When you paste a GitHub address, your browser fetches that public file from GitHub directly.' ] },
        { id: 'training', q: 'Is my design used to train AI models?', a: [
          'No. Nothing is collected, so there is nothing to train on.',
          'The two consent boxes on the page only write your choice into the files you export. Listing a board publicly and allowing AI training are separate choices, and both are off unless you tick them.' ] },
        { id: 'ai', q: 'Does it use AI to describe my board?', a: [
          'No. The numbers and names are extracted by ordinary code, and the same file always gives the same result.',
          'The `AGENTS.md` it writes is for your own AI tools: it tells them where the facts are and what they must not assume.' ] },
        { id: 'licence', q: 'What happens to the licence of my design?', a: [
          'Nothing changes. The passport records the licence as its owner states it: from the repository, from what you type, or from the board file itself if you wrote one there. If none is found it says "not declared".' ] },
      ] },
      { id: 'results', name: 'Using the results', items: [
        { id: 'passport', q: 'What is a hardware passport?', a: [
          'Three files for your repository. `hardware.json` holds the board as data: components with positions, nets with the pads on each, layers, tracks, vias, the bill of materials and where the file came from. `HARDWARE.md` is the same for people. `AGENTS.md` gives AI agents the rules for using it.',
          'It also lists what a board file cannot tell anyone: circuit function, voltages, currents and timing.' ] },
        { id: 'edit', q: 'Can I edit the board or run a design rule check?', a: [
          'No. It is a reader. It does not change your design, check design rules or simulate anything. No view shows current, voltage, heat or timing.' ] },
        { id: 'update', q: 'How do I keep the files up to date?', a: [
          'Run the command line tool again, or let the GitHub Action do it on every push. The Action changes nothing while the board file is unchanged.' ] },
        { id: 'agents', q: 'Can an AI agent ask questions about my board?', a: [
          'Yes. `pcb-readme query` answers lookups such as "which parts share a net with U6", and `pcb-readme mcp` serves the same lookups to an agent over the Model Context Protocol. Answers are read from the passport and repeat its limits.' ] },
        { id: 'share', q: 'How do I share a board?', a: [
          'A board that lives in a public GitHub repository gets a link that opens it directly. For posts there are PNG cards sized for GitHub, X, LinkedIn and Threads.' ] },
      ] },
    ],
  },
  ko: {
    title: '자주 묻는 질문',
    lede: '짧게 답합니다. 하는 일만큼 하지 않는 일도 분명히 적었습니다.',
    search: '질문 검색', placeholder: '예: 업로드, 라이선스, Altium',
    all: '전체', count: (shown, total) => (shown === total ? `질문 ${total}개` : `질문 ${total}개 중 ${shown}개`),
    none: '맞는 질문이 없습니다. 다른 단어로 찾아보거나 GitHub에 물어보세요.',
    contactTitle: '찾는 답이 없나요?', contactText: '공개된 곳에 물어보세요. 다음 사람에게도 답이 됩니다.',
    ask: 'GitHub에 질문하기', source: '소스 보기',
    groups: [
      { id: 'basics', name: '기본', items: [
        { id: 'what', q: 'pcb-readme는 무엇인가요?', a: [
          'KiCad 보드 파일을 읽어 인터랙티브 보드 화면, 하드웨어 패스포트(`hardware.json`), README, AI 에이전트용 `AGENTS.md`, 부품 목록, 공유 카드를 만들어 주는 오픈소스 도구입니다.',
          '모든 값은 파일에서 가져옵니다. 추측하지 않고, AI 모델도 쓰지 않습니다.' ] },
        { id: 'free', q: '무료인가요?', a: [
          '네. 코드는 MIT 라이선스입니다. 계정도 유료 플랜도 없습니다.' ] },
        { id: 'install', q: '내려받거나 설치해야 하나요?', a: [
          '아니요. 브라우저에서 동작합니다. 파일을 화면에 놓으면 됩니다. 스크립트용 명령줄 도구는 Node.js 18 이상만 있으면 됩니다: `npx github:soaviz/pcb-readme board.kicad_pcb -o out`.' ] },
        { id: 'who', q: '누가 만드나요?', a: [
          `한 사람이 공개적으로 만듭니다. 변경 이력, 테스트, 알려진 한계가 모두 [저장소](${REPO})에 있습니다.` ] },
      ] },
      { id: 'files', name: '파일과 호환성', items: [
        { id: 'formats', q: '어떤 파일을 읽을 수 있나요?', a: [
          'KiCad 보드 파일(`.kicad_pcb`)과 XML 형식의 Eagle 보드 파일(`.brd`)입니다. KiCad 5, 6, 7, 8로 만든 오픈 하드웨어 프로젝트 6개의 보드와 KiCad 9 보드 1개를 모든 화면에서 확인했습니다. KiCad 10은 작은 테스트 파일만 확인했습니다.',
          'KiCad 회로도 파일(`.kicad_sch`)을 추가하면 시트 이름과 심볼에 적힌 필드(부품 번호 등)를 읽습니다.' ] },
        { id: 'other-eda', q: 'Altium, Eagle, EasyEDA 파일도 되나요?', a: [
          'XML 형식의 Eagle 보드 파일(`.brd`, Eagle 6 이상)은 열 수 있습니다. 부품, 패드, 배선, 비아, 넷, 외곽선을 읽습니다. 구리 채움과 글자는 읽지 않고, Eagle이 비아나 패드 지름을 설계 규칙에 맡긴 경우 패스포트에는 숫자 대신 "알 수 없음"으로 적습니다.',
          'Altium과 EasyEDA 파일은 읽지 않습니다. 보드를 KiCad로 내보낼 수 있다면 그 파일은 읽을 수 있습니다.' ] },
        { id: 'schematic', q: '회로도를 이해하나요?', a: [
          '`.kicad_sch` 파일에서 시트 이름과 심볼 필드를 읽습니다. 회로도의 배선, 핀 이름, 넷은 읽지 않고, 부품이나 시트의 용도를 말하지도 않습니다.',
          '제조사 부품 번호는 필드에 직접 적어 둔 경우에만 표시하고, 어느 필드에서 읽었는지 함께 적습니다.' ] },
        { id: 'big', q: '얼마나 큰 보드까지 되나요?', a: [
          '테스트에 있는 가장 큰 보드는 부품 418개, 배선 조각 약 3,800개입니다. 데스크톱 브라우저 테스트에서 2초 안에 열립니다. 기울여 보는 장면 두 개는 이 크기에서 회전이 느립니다. 더 큰 보드는 측정하지 않았습니다.' ] },
      ] },
      { id: 'privacy', name: '개인정보와 데이터', items: [
        { id: 'upload', q: '보드 파일이 어딘가로 업로드되나요?', a: [
          '아니요. 파일은 브라우저 안에서 읽고 기기 밖으로 나가지 않습니다. 이 페이지에는 파일을 받을 서버가 없고, 계정도 분석 도구도 없습니다.',
          'GitHub 주소를 붙여 넣으면 브라우저가 그 공개 파일을 GitHub에서 직접 가져옵니다.' ] },
        { id: 'training', q: '내 설계가 AI 학습에 쓰이나요?', a: [
          '아니요. 수집하는 것이 없으므로 학습에 쓸 것도 없습니다.',
          '화면의 동의 체크 두 개는 내보내는 파일에 선택을 적어 줄 뿐입니다. 공개 소개 동의와 AI 학습 동의는 서로 별개이고, 체크하기 전에는 둘 다 꺼져 있습니다.' ] },
        { id: 'ai', q: 'AI로 보드를 설명하나요?', a: [
          '아니요. 숫자와 이름은 일반 코드로 추출하고, 같은 파일은 언제나 같은 결과를 냅니다.',
          '함께 만들어지는 `AGENTS.md`는 사용자의 AI 도구를 위한 문서입니다. 사실이 어디에 있는지, 무엇을 가정하면 안 되는지 알려 줍니다.' ] },
        { id: 'licence', q: '내 설계의 라이선스는 어떻게 되나요?', a: [
          '달라지는 것이 없습니다. 패스포트는 소유자가 밝힌 라이선스를 그대로 기록합니다. 저장소에 있는 것, 직접 입력한 것, 보드 파일에 적어 둔 것 순서로 확인하고, 없으면 "선언되지 않음"이라고 적습니다.' ] },
      ] },
      { id: 'results', name: '결과 활용', items: [
        { id: 'passport', q: '하드웨어 패스포트가 무엇인가요?', a: [
          '저장소에 넣는 파일 세 개입니다. `hardware.json`은 보드를 데이터로 담습니다. 부품과 위치, 넷과 넷마다 연결된 패드, 층, 배선, 비아, 부품 목록, 파일 출처가 들어 있습니다. `HARDWARE.md`는 같은 내용을 사람이 읽는 문서로, `AGENTS.md`는 AI 에이전트가 지킬 규칙으로 정리한 것입니다.',
          '보드 파일만으로는 알 수 없는 것도 적혀 있습니다. 회로의 기능, 전압, 전류, 타이밍입니다.' ] },
        { id: 'edit', q: '보드를 수정하거나 설계 규칙 검사를 할 수 있나요?', a: [
          '아니요. 읽기 전용 도구입니다. 설계를 바꾸지 않고, 설계 규칙을 검사하지 않고, 시뮬레이션도 하지 않습니다. 전류, 전압, 열, 타이밍을 보여 주는 화면은 없습니다.' ] },
        { id: 'update', q: '파일을 최신으로 유지하려면 어떻게 하나요?', a: [
          '명령줄 도구를 다시 실행하거나, GitHub Action이 푸시마다 실행하게 하면 됩니다. 보드 파일이 그대로면 Action은 아무것도 바꾸지 않습니다.' ] },
        { id: 'agents', q: 'AI 에이전트가 내 보드에 대해 질문할 수 있나요?', a: [
          '네. `pcb-readme query`는 "U6과 넷을 공유하는 부품" 같은 조회에 답하고, `pcb-readme mcp`는 같은 조회를 Model Context Protocol로 에이전트에게 제공합니다. 답은 패스포트에서 읽고, 패스포트의 한계를 함께 알려 줍니다.' ] },
        { id: 'share', q: '보드를 어떻게 공유하나요?', a: [
          '공개 GitHub 저장소에 있는 보드는 바로 열리는 링크가 생깁니다. 게시물용으로는 GitHub, X, LinkedIn, Threads 크기에 맞춘 PNG 카드가 있습니다.' ] },
      ] },
    ],
  },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// `code` and [text](https url) only. Everything else is escaped.
export const inline = (text) => esc(text)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
const plain = (text) => text.replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

export const faqItems = (lang = 'en') => FAQ[lang].groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.id })));

// The whole section body. Uses <details>, so it opens and closes without any script.
export function renderFaq(lang = 'en') {
  const f = FAQ[lang] || FAQ.en;
  const total = faqItems(lang).length;
  const chevron = '<svg class="chev" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return [
    '<div class="faqside">',
    `<h2 id="faqTitle">${esc(f.title)}</h2>`,
    `<p class="faqlede">${esc(f.lede)}</p>`,
    `<label class="faqsearch"><span>${esc(f.search)}</span><input type="search" id="faqSearch" placeholder="${esc(f.placeholder)}" autocomplete="off" spellcheck="false"></label>`,
    `<div class="faqcats" role="group" aria-label="${esc(f.title)}">`,
    `<button type="button" class="chip" data-cat="" aria-pressed="true">${esc(f.all)}</button>`,
    ...f.groups.map((g) => `<button type="button" class="chip" data-cat="${g.id}" aria-pressed="false">${esc(g.name)}</button>`),
    '</div>',
    `<p class="faqcount" id="faqCount" role="status">${esc(f.count(total, total))}</p>`,
    `<div class="faqcontact"><h3>${esc(f.contactTitle)}</h3><p>${esc(f.contactText)}</p><p class="faqlinks"><a class="ghost" href="${REPO}/issues/new" target="_blank" rel="noopener">${esc(f.ask)}</a> <a class="ghost" href="${REPO}" target="_blank" rel="noopener">${esc(f.source)}</a></p></div>`,
    '</div>',
    '<div class="faqlist">',
    ...f.groups.map((g) => [
      `<section class="faqgroup" data-group="${g.id}" aria-labelledby="faqg-${g.id}">`,
      `<h3 id="faqg-${g.id}">${esc(g.name)}</h3>`,
      ...g.items.map((it) => `<details class="qa" id="faq-${it.id}"><summary><span>${esc(it.q)}</span>${chevron}</summary><div class="ans">${it.a.map((p) => `<p>${inline(p)}</p>`).join('')}</div></details>`),
      '</section>',
    ].join('\n')),
    `<p class="faqnone" id="faqNone" hidden>${esc(f.none)} <a href="${REPO}/issues/new" target="_blank" rel="noopener">${esc(f.ask)}</a></p>`,
    '</div>',
  ].join('\n');
}

// schema.org FAQPage for the English text, as shown on the page.
export function faqJsonLd() {
  return {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: faqItems('en').map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a.map(plain).join(' ') } })),
  };
}

// Search, category filter and links to single questions. `root` is the #faq section.
export function initFaq(root, getLang) {
  const state = { q: '', cat: '' };
  const fold = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const apply = () => {
    const f = FAQ[getLang()] || FAQ.en;
    const words = fold(state.q).split(/\s+/).filter(Boolean);
    let shown = 0, total = 0;
    for (const group of root.querySelectorAll('.faqgroup')) {
      let any = false;
      for (const d of group.querySelectorAll('details.qa')) {
        total++;
        const text = fold(d.textContent);
        const hit = (!state.cat || group.dataset.group === state.cat) && words.every((w) => text.includes(w));
        d.hidden = !hit;
        if (hit) { any = true; shown++; }
      }
      group.hidden = !any;
    }
    root.querySelector('#faqCount').textContent = f.count(shown, total);
    root.querySelector('#faqNone').hidden = shown > 0;
    for (const b of root.querySelectorAll('.chip')) b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat));
  };
  const openFromHash = () => {
    const m = /^#faq-([a-z0-9-]+)$/.exec(location.hash);
    if (!m) return;
    const d = root.querySelector(`#faq-${m[1]}`);
    if (!d) return;
    if (d.hidden) { state.q = ''; state.cat = ''; const input = root.querySelector('#faqSearch'); if (input) input.value = ''; apply(); }
    d.open = true;
    d.scrollIntoView({ block: 'start' });
  };
  root.addEventListener('input', (e) => { if (e.target.id === 'faqSearch') { state.q = e.target.value; apply(); } });
  root.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) { state.cat = chip.dataset.cat; apply(); }
  });
  // An opened question puts its address in the bar, so it can be shared. No scrolling, no history entry.
  root.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d.matches && d.matches('details.qa') && d.open) history.replaceState(null, '', location.pathname + location.search + '#' + d.id);
  }, true);
  window.addEventListener('hashchange', openFromHash);
  return {
    // Called when the language changes: new text, same filter.
    render() {
      const open = [...root.querySelectorAll('details.qa[open]')].map((d) => d.id);
      root.querySelector('.faqwrap').innerHTML = renderFaq(getLang());
      const input = root.querySelector('#faqSearch');
      input.value = state.q;
      for (const id of open) { const d = root.querySelector('#' + id); if (d) d.open = true; }
      apply();
    },
    openFromHash,
  };
}
