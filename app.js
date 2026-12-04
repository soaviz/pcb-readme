import { createScene } from './viz/SceneController.js';
import { initHero } from './viz/hero.js';
import { createStudio } from './studio/bootstrap.js';
import { createWorkspace } from './workspace/workspace.js';
import { createSelectionStore } from './studio/state/selection-store.js';
import { buildModel } from './src/intelligence/board-adapter.js';
import { initFaq } from './faq.js';
import { buildSchematic, crossCheck, loadBoard, licenseInFile, renderSVG, makeReadme, makeCard, bomCsv, summary, compareStats, makeCompare, CARD_PRESETS, makePassport, passportJson, makeHardwareMd, makeAgentsMd } from './src/index.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const params = new URLSearchParams(location.search);

const I18N = {
  en: {
    eyebrow: 'Open source hardware context compiler · runs in your browser',
    lede: 'Drop a KiCad board. Get an interactive view, a hardware passport (hardware.json), a README, an AGENTS.md for AI agents, a bill of materials and share cards. Every value is extracted from the file, never guessed. Nothing is uploaded.',
    retry: 'Try again', errSample: 'Open the bundled sample instead', errTitle: 'The board could not be loaded.',
    errTimeout: 'The request timed out.', errNotFound: 'The file was not found (HTTP 404). Check the URL and that the repository is public.',
    errRate: 'GitHub refused the request (rate limit or access). Wait a minute and try again.', errNetwork: 'The network request failed. Check your connection.',
    licNote: 'Each board belongs to its authors. Licences are shown as stated in each repository. Only pico-ice is stored here; the others are fetched from their own repositories when you open them.',
    licLabel: 'Licence', repoLabel: 'Source', licUnknown: 'Licence not declared to this tool. Check with the owner before reuse.',
    statusLabel: 'Honest status', statusTitle: 'What works today, and what does not exist yet', worksTitle: 'Works today', roadTitle: 'Roadmap · not built',
    works: ['Interactive board view: pan, zoom, front and back, layers, part lookup', 'Board facts computed from the file: size, layers, parts, nets, pads, vias, track length', 'hardware.json passport with components, nets and pads, layers, vias, tracks and the source of the file', 'Exports: README.md, HARDWARE.md, AGENTS.md, BOM.csv, board.svg, all as one zip', 'Project cards sized for GitHub, X, LinkedIn and Threads', 'Loading from a GitHub repository or file URL, with error message and retry', 'Immersive view, exhibition mode and a hardware identity card', 'Studio: ten scenes over one board, with one shared selection', 'Comparison of two revisions on the board: tracks, re-cut tracks, zone fills and moved parts', 'Schematic files: sheet names and the fields typed into symbols, including part numbers', 'Eagle board files in XML form', 'Command line: the same files, questions for agents (query and an MCP server), and a galaxy of several boards', 'A GitHub Action that regenerates the files on every push'],
    road: ['A collection service or public gallery backend. Consent is only recorded in your exported file today.', 'Schematic wiring: circuit function, pin names and schematic nets', 'Altium and EasyEDA import', 'Design rule check, simulation or any electrical analysis', 'Any AI-generated description. Nothing in this tool is written by a model.', 'A web view for the galaxy of several boards'],
    ppTitle: 'Hardware passport', ppHint: 'Files for your repository. Extracted from the board file. No AI model is used and nothing is inferred.', dlZip: 'Download all (.zip)',
    cardsTitle: 'Project cards', cardsHint: 'PNG images sized for each platform.',
    consentTitle: 'Consent declaration', consentHint: 'Two separate choices. Tick them only for a board you own.',
    schAdd: 'Add schematic files (.kicad_sch)', schClear: 'Remove schematic',
    schHint: 'Optional. Sheet names and the fields typed into symbols, such as part numbers, are added to the passport. The files stay on this device.',
    schRead: (files, comps, mpn, matched, unmatched, missing) => `Schematic read: ${files} file${files === 1 ? '' : 's'}, ${comps} components, ${mpn} with a part number typed in. ${matched} match the board by reference, ${unmatched} do not.${missing.length ? ` Sheet files not given: ${missing.join(', ')}.` : ''} Wiring in the schematic is not read.`,
    comTitle: 'Listed by their owners', comHint: "These owners asked for their boards to be shown here. Each file is fetched from the owner's repository when you open it. A listing gives no consent for AI training.", comOpen: (title) => `Open ${title}`,
    navFaq: 'FAQ',
    cPublic: 'This board may be listed in a public gallery.', cTrain: "This board's data may be used to train AI models.",
    consentWarn: 'Nothing is sent. There is no collection service. Your choices are only written into the hardware.json and HARDWARE.md that you export.',
    preview: 'File preview',
    intelTitle: 'Hardware intelligence, from the file outward', intelLede: 'Four parts of the Intelligence workspace. The figures below are computed in your browser from the bundled pico-ice board when this section comes into view.',
    intelGraphK: 'Understand', intelGraphT: 'Hardware knowledge graph', intelGraphP: 'Components, pads, nets, layers and vias as one graph. Every relation names its evidence; a shared net name is never shown as drawn copper.',
    intelEvK: 'Trace', intelEvT: 'Evidence explorer', intelEvP: 'Pick a part on the board and see each fact, its class and the exact record in hardware.json, checked against the value there.',
    intelCmpK: 'Compare', intelCmpT: 'Design intelligence', intelCmpP: 'Two or more revisions side by side: parts moved, nets changed, copper added. Measured and estimated figures stay apart, and nothing is ranked.',
    intelCnK: 'Connect', intelCnT: 'AI agent context', intelCnP: 'ai-context.json and read-only MCP tools give agents the same facts, each with its class and evidence, and a list of what is not known.',
    intelOpen: 'Open in the workspace',
    overline: 'Open-source hardware intelligence', headline: 'Hardware, decoded.', sub: 'Explore, analyze and transform hardware design data into evidence-linked context for humans and AI agents.',
    heroHint: 'Scroll to take the board apart', heroToggle: 'Take apart / assemble', heroReset: 'Reset view', heroRange: 'Explode',
    heroLbComponents: 'Components, lifted by pad count', heroLbCopper: 'Copper layers, in file order', heroLbLeads: 'Lines mark where each part sits',
    drop: 'Upload KiCad PCB', dropSub: 'or drop a .kicad_pcb or Eagle .brd file anywhere on this page', open: 'Open',
    explore: 'Explore hardware', openIntel: 'Open Intelligence Workspace', viewGh: 'View on GitHub', urlLabel: 'Paste GitHub URL',
    plate: (g, l, p, v) => `On display: ${g.title} by ${g.by}. ${g.license.name} licence. ${l} copper layers, ${p} components and ${v} vias, drawn from the board file.`,
    try: 'Digital hardware museum', jump: '',
    tryLede: 'Six open hardware boards, each drawn from its own design file. Open one and it wakes up right here.',
    sampleDl: 'Download a sample .kicad_pcb file to test the upload', openCard: 'Open exhibit', cardFacts: (l, p, v) => `${l} copper layers, ${p} components, ${v} vias`,
    modeImmersive: 'Immersive', modeEngineering: 'Engineering', modeExhibition: 'Exhibition', modeStudio: 'Studio', modeWorkspace: 'Intelligence', explode: 'Pull layers apart',
    keys: 'Keys on the board view: arrows pan, + and - zoom, 0 fits, period and comma step through components, Escape releases.',
    rdOutline: (w, h) => `Outline, ${w} × ${h} mm`, rdLayer: (name, n) => `${name}, ${pl(n, 'track segment')}`, rdParts: (c, p, v) => `${pl(c, 'component')}, ${pl(p, 'pad')}, ${pl(v, 'via')}`, rdSilk: 'Silkscreen', rdReady: 'Select a component to focus on it.',
    fFront: 'Front side', fBack: 'Back side', fRelease: 'Release', fValue: 'Value', fPackage: 'Footprint', fPads: 'Pads', fNets: 'Nets', fNetsLabel: 'Nets on this component',
    fMore: (n) => `${n} more`, fPick: 'Choose a net to see everything the file connects to it.', fNoNets: 'No pad of this component is assigned to a net.',
    fNetInfo: (name, c) => `${name}: ${pl(c.tracks, 'track segment')}, ${pl(c.vias, 'via')} and ${pl(c.pads, 'pad')} on ${pl(c.components, 'component')}. Connectivity as drawn in the file. This is not an electrical simulation.`,
    fNetMissed: (n, ref) => `${pl(n, 'pad')} on this net ${n === 1 ? 'is' : 'are'} not joined to ${ref} by copper drawn in the file, and stay${n === 1 ? 's' : ''} dim.`,
    npNote: 'Connectivity, not current direction or magnitude',
    fNote: 'What this part does is not written in a board file, so it is not shown.', fPrev: 'Previous', fNext: 'Next',
    idTitle: 'Hardware identity card', idHint: 'Every field is read from the board file. The bar strip is the SHA-256 of the file.', idPng: 'Identity card (PNG)', idSvg: 'Identity card (SVG)',
    idAlt: (title) => `Hardware identity card of ${title}`,
    idLabels: { heading: 'Hardware identity', size: 'Size', layers: 'Copper layers', parts: 'Components', nets: 'Nets', vias: 'Vias', track: 'Track length', source: 'Source', licence: 'Licence', local: 'Local file', notDeclared: 'not declared', hash: 'SHA-256 of the board file', noHash: 'File hash not available in this browser context', footer: (d) => `Read from the board file on ${d}. No value is inferred.` },
    xpAria: 'Layer stack. Drag or use the arrow keys to turn it.', xpGap: 'Separation',
    xpLayer: (type, segs, len, zones) => `${type || 'copper'}, ${pl(segs, 'track segment')}, ${len} mm${zones ? `, ${zones} filled ${zones === 1 ? 'zone' : 'zones'}` : ''}`,
    xpNote: (th) => `Copper layers in the order the file lists them. The spacing is exaggerated for reading${th ? `; the file gives a board thickness of ${th} mm` : ''}.`,
    exOnDisplay: 'On display', exSource: (repo, lic) => `${repo}${lic ? `. Licence: ${lic}` : ''}`, exLocal: 'A local file. It never left this device.',
    exOutline: 'Outline', exArea: (a) => `${a} cm² inside the bounding box`, exCopper: 'Copper', exLayers: (n) => pl(n, 'copper layer'),
    exComponents: 'Components', exParts: (n) => pl(n, 'component'), exPlacement: (smd, tht, f, b) => `${smd} surface-mount and ${tht} through-hole. ${f} on the front, ${b} on the back.`,
    exMostPads: (i, n) => `Most pads, ${i} of ${n}`, exPart: (val, pkg, pads, nets) => `${val || 'No value'}, ${pkg}. ${pl(pads, 'pad')} on ${pl(nets, 'net')}.`,
    exConnections: 'Connections', exNets: (n) => pl(n, 'net'), exTracks: (v, len, min) => `${pl(v, 'via')} and ${len} mm of track${min ? `. Narrowest track ${min} mm` : ''}.`,
    exProvenance: 'Provenance', exExtracted: 'Read from the file. Nothing inferred.', exHash: (h) => `SHA-256 begins ${h}. No circuit function, voltage or signal is claimed.`, exNoClaim: 'No circuit function, voltage or signal is claimed.',
    exPlay: 'Play', exPause: 'Pause', exPrev: 'Previous', exNext: 'Next', exRestart: 'Restart', exExit: 'Exit', exSoundOn: 'Sound is on', exSoundOff: 'Sound is off',
    back: '← New board', front: 'Front', backSide: 'Back',
    real: 'Board', layersTheme: 'Layers', fit: 'Fit', copyReadme: 'Copy README.md', dlSvg: 'board.svg',
    dlCard: 'Share card (PNG)', dlBom: 'BOM.csv', copyLink: 'Copy page link', bom: 'Bill of materials',
    qty: 'Qty', value: 'Value', pkg: 'Package', refs: 'References',
    privacy: 'Files are parsed in your browser. Nothing is uploaded or stored.',
    size: 'Size', layers: 'Copper layers', parts: 'Components', nets: 'Nets', vias: 'Vias', track: 'Track length',
    pads: 'Pads', minTrack: 'Narrowest track', density: 'Density', lines: 'lines', perCm: 'parts/cm²',
    smdTht: (a, b) => `${a} SMD · ${b} THT`, placement: 'Front / back',
    copied: 'Copied', saved: 'Saved', loading: 'Loading board…', notFound: 'No .kicad_pcb file found in that repository.',
    pick: 'This repository has several boards. Pick one:', bad: 'Could not open that board.',
    bundled: 'Bundled sample.', liveShort: 'Loaded live.', local: 'Local file. It never left this device.',
    layerNames: { 'F.Cu': 'Front copper', 'B.Cu': 'Back copper', inner: 'Inner copper', pads: 'Pads', vias: 'Vias', silk: 'Silkscreen' },
    change: 'Change', compareBtn: 'Compare with another board', cmpCopy: 'Copy comparison', cmpSample: 'Compare with Rev2',
    cmpLabels: { vias: 'Vias', trackLength: 'Track length', tracks: 'Track segments', components: 'Components', nets: 'Nets', layers: 'Copper layers' },
    langBtn: '한국어',
  },
  ko: {
    eyebrow: '오픈소스 하드웨어 컨텍스트 컴파일러 · 브라우저에서 바로 실행',
    lede: 'KiCad 보드 파일을 올리면 인터랙티브 뷰, 하드웨어 패스포트(hardware.json), README, AI 에이전트용 AGENTS.md, BOM, 공유 카드가 만들어집니다. 모든 값은 파일에서 추출하며 추측하지 않습니다. 파일은 어디에도 업로드되지 않습니다.',
    retry: '다시 시도', errSample: '내장 샘플 열기', errTitle: '보드를 불러오지 못했습니다.',
    errTimeout: '요청 시간이 초과됐습니다.', errNotFound: '파일을 찾지 못했습니다 (HTTP 404). 주소와 저장소 공개 여부를 확인하세요.',
    errRate: 'GitHub가 요청을 거부했습니다 (요청 한도 또는 접근 권한). 1분 뒤 다시 시도하세요.', errNetwork: '네트워크 요청이 실패했습니다. 연결 상태를 확인하세요.',
    licNote: '각 보드의 권리는 원작자에게 있습니다. 라이선스는 각 저장소에 적힌 대로 표시합니다. pico-ice만 이 저장소에 들어 있고, 나머지는 열 때 원 저장소에서 불러옵니다.',
    licLabel: '라이선스', repoLabel: '출처', licUnknown: '이 도구에 라이선스가 선언되지 않았습니다. 재사용 전에 소유자에게 확인하세요.',
    statusLabel: '있는 그대로의 상태', statusTitle: '지금 되는 것과 아직 없는 것', worksTitle: '지금 작동합니다', roadTitle: '로드맵 · 아직 만들지 않음',
    works: ['인터랙티브 보드 화면: 이동, 확대, 앞면과 뒷면, 층, 부품 찾기', '파일에서 계산한 보드 정보: 크기, 층, 부품, 넷, 패드, 비아, 배선 길이', '부품, 넷과 패드, 층, 비아, 배선, 파일 출처를 담은 hardware.json 패스포트', '내보내기: README.md, HARDWARE.md, AGENTS.md, BOM.csv, board.svg, 한 번에 zip으로', 'GitHub, X, LinkedIn, Threads 크기에 맞춘 프로젝트 카드', 'GitHub 저장소나 파일 주소에서 불러오기, 실패 시 이유와 재시도', '이머시브 화면, 전시 모드, 하드웨어 아이덴티티 카드', '스튜디오: 한 보드를 보는 열 가지 장면, 선택은 하나로 공유', '두 리비전을 보드 위에서 비교: 배선, 다르게 나뉜 배선, 채움 영역, 이동한 부품', '회로도 파일: 시트 이름과 심볼에 적힌 필드(부품 번호 포함)', 'XML 형식의 Eagle 보드 파일', '명령줄: 같은 파일 생성, 에이전트용 질의(query와 MCP 서버), 여러 보드의 갤럭시', '푸시할 때마다 파일을 다시 만드는 GitHub Action'],
    road: ['수집 서비스와 공개 갤러리 백엔드. 지금은 동의가 내보낸 파일에만 기록됩니다.', '회로도의 배선: 회로 기능, 핀 이름, 회로도 넷', 'Altium, EasyEDA 가져오기', '설계 규칙 검사, 시뮬레이션, 전기적 분석', 'AI가 쓴 설명. 이 도구의 어떤 내용도 모델이 쓰지 않습니다.', '여러 보드의 갤럭시를 보는 웹 화면'],
    ppTitle: '하드웨어 패스포트', ppHint: '저장소에 넣을 파일입니다. 보드 파일에서 추출합니다. AI 모델을 쓰지 않고 아무것도 추론하지 않습니다.', dlZip: '모두 받기 (.zip)',
    cardsTitle: '프로젝트 카드', cardsHint: '플랫폼별 크기에 맞춘 PNG 이미지입니다.',
    consentTitle: '동의 선언', consentHint: '서로 독립된 두 가지 선택입니다. 본인 소유 보드에만 체크하세요.',
    schAdd: '회로도 파일 추가 (.kicad_sch)', schClear: '회로도 제거',
    schHint: '선택 사항입니다. 시트 이름과 심볼에 적힌 필드(부품 번호 등)가 패스포트에 추가됩니다. 파일은 이 기기 밖으로 나가지 않습니다.',
    schRead: (files, comps, mpn, matched, unmatched, missing) => `회로도 읽음: 파일 ${files}개, 부품 ${comps}개, 부품 번호가 적힌 것 ${mpn}개. 참조 번호로 보드와 일치 ${matched}개, 불일치 ${unmatched}개.${missing.length ? ` 받지 못한 시트 파일: ${missing.join(', ')}.` : ''} 회로도의 배선은 읽지 않습니다.`,
    comTitle: '소유자가 직접 등록한 보드', comHint: '소유자가 여기에 보여 달라고 요청한 보드입니다. 파일은 열 때 소유자의 저장소에서 가져옵니다. 등록은 AI 학습 동의가 아닙니다.', comOpen: (title) => `${title} 열기`,
    navFaq: 'FAQ',
    cPublic: '이 보드를 공개 갤러리에 소개해도 좋습니다.', cTrain: '이 보드의 데이터를 AI 학습에 사용해도 좋습니다.',
    consentWarn: '아무것도 전송되지 않습니다. 수집 서비스가 없습니다. 선택 내용은 직접 내보내는 hardware.json과 HARDWARE.md에만 기록됩니다.',
    preview: '파일 미리보기',
    intelTitle: '파일에서 시작하는 하드웨어 인텔리전스', intelLede: '인텔리전스 워크스페이스의 네 부분. 아래 수치는 이 구역이 보일 때 내장된 pico-ice 보드로 브라우저에서 직접 계산합니다.',
    intelGraphK: '이해', intelGraphT: '하드웨어 지식 그래프', intelGraphP: '부품, 패드, 넷, 레이어, 비아를 하나의 그래프로. 모든 관계에 근거가 붙고, 같은 넷 이름을 그려진 구리로 표시하지 않습니다.',
    intelEvK: '추적', intelEvT: '근거 탐색기', intelEvP: '보드에서 부품을 고르면 각 사실, 그 구분, hardware.json의 정확한 레코드를 그 값과 대조해 보여줍니다.',
    intelCmpK: '비교', intelCmpT: '설계 인텔리전스', intelCmpP: '두 개 이상의 리비전을 나란히: 옮겨진 부품, 바뀐 넷, 추가된 구리. 측정과 추정은 섞지 않고 순위도 매기지 않습니다.',
    intelCnK: '연결', intelCnT: 'AI 에이전트 컨텍스트', intelCnP: 'ai-context.json과 읽기 전용 MCP 도구가 같은 사실을 구분과 근거, 그리고 모르는 것의 목록과 함께 에이전트에 줍니다.',
    intelOpen: '워크스페이스에서 열기',
    overline: '오픈소스 하드웨어 인텔리전스', headline: '하드웨어를, 해독하다.', sub: '하드웨어 설계 데이터를 탐색하고 분석해, 사람과 AI 에이전트가 쓰는 근거 연결 컨텍스트로 바꿉니다.',
    heroHint: '스크롤하면 보드가 분해됩니다', heroToggle: '분해 / 조립', heroReset: '보기 초기화', heroRange: '분해',
    heroLbComponents: '부품: 패드 수에 따라 올라갑니다', heroLbCopper: '구리 층: 파일에 적힌 순서', heroLbLeads: '선: 각 부품이 놓이는 자리',
    drop: 'KiCad PCB 올리기', dropSub: '또는 .kicad_pcb, Eagle .brd 파일을 이 화면 아무 곳에나 놓으세요', open: '열기',
    explore: '하드웨어 둘러보기', openIntel: '인텔리전스 워크스페이스 열기', viewGh: 'GitHub에서 보기', urlLabel: 'GitHub 주소 붙여넣기',
    plate: (g, l, p, v) => `전시 중: ${g.by}의 ${g.title}. ${g.license.name} 라이선스. 구리 ${l}층, 부품 ${p}개, 비아 ${v}개. 보드 파일에서 그렸습니다.`,
    try: '디지털 하드웨어 뮤지엄', jump: '',
    tryLede: '오픈 하드웨어 보드 여섯 점입니다. 모두 각자의 설계 파일에서 그렸습니다. 하나를 열면 이 화면에서 바로 깨어납니다.',
    sampleDl: '업로드 테스트용 샘플 .kicad_pcb 파일 받기', openCard: '전시 열기', cardFacts: (l, p, v) => `구리 ${l}층, 부품 ${p}개, 비아 ${v}개`,
    modeImmersive: '몰입', modeEngineering: '엔지니어링', modeExhibition: '전시', modeStudio: '스튜디오', modeWorkspace: '인텔리전스', explode: '레이어 분리',
    keys: '보드 화면 단축키: 방향키 이동, +와 - 확대·축소, 0 전체 보기, 마침표와 쉼표로 부품 이동, Esc로 선택 해제.',
    rdOutline: (w, h) => `외곽선, ${w} × ${h} mm`, rdLayer: (name, n) => `${name}, 배선 구간 ${n}개`, rdParts: (c, p, v) => `부품 ${c}개, 패드 ${p}개, 비아 ${v}개`, rdSilk: '실크스크린', rdReady: '부품을 선택하면 가까이 보여 줍니다.',
    fFront: '앞면', fBack: '뒷면', fRelease: '선택 해제', fValue: '값', fPackage: '풋프린트', fPads: '패드', fNets: '넷', fNetsLabel: '이 부품에 연결된 넷',
    fMore: (n) => `${n}개 더`, fPick: '넷을 고르면 파일에서 그 넷에 연결된 모든 것을 보여 줍니다.', fNoNets: '이 부품의 패드는 어떤 넷에도 지정되어 있지 않습니다.',
    fNetInfo: (name, c) => `${name}: 배선 구간 ${c.tracks}개, 비아 ${c.vias}개, 부품 ${c.components}개의 패드 ${c.pads}개. 파일에 그려진 연결만 보여 줍니다. 전기적 시뮬레이션이 아닙니다.`,
    fNetMissed: (n, ref) => `이 넷의 패드 ${n}개는 파일에 그려진 구리로 ${ref}와 이어져 있지 않아 흐리게 남습니다.`,
    npNote: '연결 표시입니다. 전류의 방향이나 크기가 아닙니다',
    fNote: '이 부품의 기능은 보드 파일에 적혀 있지 않아 표시하지 않습니다.', fPrev: '이전', fNext: '다음',
    idTitle: '하드웨어 아이덴티티 카드', idHint: '모든 항목은 보드 파일에서 읽었습니다. 아래 막대는 파일의 SHA-256입니다.', idPng: '아이덴티티 카드 (PNG)', idSvg: '아이덴티티 카드 (SVG)',
    idAlt: (title) => `${title} 하드웨어 아이덴티티 카드`,
    idLabels: { heading: '하드웨어 아이덴티티', size: '크기', layers: '구리 층', parts: '부품', nets: '넷', vias: '비아', track: '배선 길이', source: '출처', licence: '라이선스', local: '로컬 파일', notDeclared: '선언되지 않음', hash: '보드 파일의 SHA-256', noHash: '이 브라우저 환경에서는 파일 해시를 계산할 수 없습니다', footer: (d) => `${d}에 보드 파일에서 읽었습니다. 추론한 값은 없습니다.` },
    xpAria: '레이어 스택. 드래그하거나 방향키로 돌릴 수 있습니다.', xpGap: '간격',
    xpLayer: (type, segs, len, zones) => `${type || '구리'}, 배선 구간 ${segs}개, ${len} mm${zones ? `, 채움 영역 ${zones}개` : ''}`,
    xpNote: (th) => `파일에 적힌 순서대로 놓은 구리 층입니다. 보기 쉽게 간격을 과장했습니다${th ? `. 파일에 적힌 보드 두께는 ${th} mm입니다` : ''}.`,
    exOnDisplay: '전시 중', exSource: (repo, lic) => `${repo}${lic ? `. 라이선스: ${lic}` : ''}`, exLocal: '로컬 파일입니다. 이 기기 밖으로 나가지 않았습니다.',
    exOutline: '외곽', exArea: (a) => `경계 상자 기준 ${a} cm²`, exCopper: '구리', exLayers: (n) => `구리 ${n}층`,
    exComponents: '부품', exParts: (n) => `부품 ${n}개`, exPlacement: (smd, tht, f, b) => `표면실장 ${smd}개, 스루홀 ${tht}개. 앞면 ${f}개, 뒷면 ${b}개.`,
    exMostPads: (i, n) => `패드가 많은 부품 ${i}/${n}`, exPart: (val, pkg, pads, nets) => `${val || '값 없음'}, ${pkg}. 패드 ${pads}개, 넷 ${nets}개.`,
    exConnections: '연결', exNets: (n) => `넷 ${n}개`, exTracks: (v, len, min) => `비아 ${v}개, 배선 ${len} mm${min ? `. 가장 가는 배선 ${min} mm` : ''}.`,
    exProvenance: '출처', exExtracted: '파일에서 읽었습니다. 추론은 없습니다.', exHash: (h) => `SHA-256 앞부분 ${h}. 회로 기능, 전압, 신호에 대해서는 아무것도 주장하지 않습니다.`, exNoClaim: '회로 기능, 전압, 신호에 대해서는 아무것도 주장하지 않습니다.',
    exPlay: '재생', exPause: '일시정지', exPrev: '이전', exNext: '다음', exRestart: '처음부터', exExit: '나가기', exSoundOn: '소리 켜짐', exSoundOff: '소리 꺼짐',
    back: '← 새 보드', front: '앞면', backSide: '뒷면',
    real: '실물', layersTheme: '레이어', fit: '맞춤', copyReadme: 'README.md 복사', dlSvg: 'board.svg',
    dlCard: '공유 카드 (PNG)', dlBom: 'BOM.csv', copyLink: '페이지 링크 복사', bom: '부품 목록 (BOM)',
    qty: '수량', value: '값', pkg: '패키지', refs: '참조 번호',
    privacy: '파일은 브라우저 안에서만 분석됩니다. 업로드하거나 저장하지 않습니다.',
    size: '크기', layers: '구리 층', parts: '부품', nets: '넷', vias: '비아', track: '배선 길이',
    pads: '패드', minTrack: '최소 배선 폭', density: '밀도', lines: '행', perCm: '개/cm²',
    smdTht: (a, b) => `SMD ${a} · THT ${b}`, placement: '앞 / 뒤 배치',
    copied: '복사했습니다', saved: '저장했습니다', loading: '보드를 불러오는 중…', notFound: '이 저장소에서 .kicad_pcb 파일을 찾지 못했습니다.',
    pick: '보드가 여러 개 있습니다. 하나를 고르세요:', bad: '보드를 열지 못했습니다.',
    bundled: '내장 샘플.', liveShort: '실시간으로 불러왔습니다.', local: '로컬 파일입니다. 이 기기 밖으로 나가지 않았습니다.',
    layerNames: { 'F.Cu': '앞면 구리', 'B.Cu': '뒷면 구리', inner: '내층 구리', pads: '패드', vias: '비아', silk: '실크' },
    change: '변화', compareBtn: '다른 보드와 비교', cmpCopy: '비교표 복사', cmpSample: 'Rev2와 비교',
    cmpLabels: { vias: '비아', trackLength: '배선 길이', tracks: '배선 구간', components: '부품', nets: '넷', layers: '구리 층' },
    langBtn: 'English',
  },
};

// English count with the right singular or plural noun: pl(1, 'via') -> '1 via'.
const pl = (n, word, many = word + 's') => `${n} ${String(n) === '1' ? word : many}`;
const GH = 'https://github.com/';
const GALLERY = [
  { id: 'pico-ice', title: 'pico-ice', by: 'tinyVision.ai', note: { en: 'RP2040 + iCE40 FPGA dev board', ko: 'RP2040 + iCE40 FPGA 개발 보드' }, facts: [4, 97, 189],
    file: 'examples/pico-ice/pico-ice.kicad_pcb', repo: GH + 'tinyvision-ai-inc/pico-ice', src: GH + 'tinyvision-ai-inc/pico-ice/blob/main/Board/Rev3/pico-ice.kicad_pcb',
    license: { name: 'MIT', url: GH + 'tinyvision-ai-inc/pico-ice/blob/main/LICENSE' }, vs: { file: 'examples/pico-ice/pico-ice-rev2.kicad_pcb', title: 'pico-ice Rev2' } },
  { id: 'hackrf-one', title: 'HackRF One', by: 'Great Scott Gadgets', note: { en: 'Software defined radio', ko: '소프트웨어 정의 라디오' }, facts: [4, 418, 498],
    repo: GH + 'greatscottgadgets/hackrf', src: GH + 'greatscottgadgets/hackrf/blob/main/hardware/hackrf-one/hackrf-one.kicad_pcb',
    license: { name: 'CERN-OHL-P v2 (stated in the board file)', url: GH + 'greatscottgadgets/hackrf/blob/main/hardware/hackrf-one/hackrf-one.kicad_pcb' } },
  { id: 'rp2040-stamp', title: 'RP2040 Stamp', by: 'Solder Party', note: { en: '25 mm microcontroller module', ko: '25 mm 마이크로컨트롤러 모듈' }, facts: [4, 38, 81],
    repo: GH + 'solderparty/rp2040_stamp_hw', src: GH + 'solderparty/rp2040_stamp_hw/blob/main/rp2040_stamp.kicad_pcb',
    license: { name: 'CERN OHL v1.2', url: GH + 'solderparty/rp2040_stamp_hw/blob/main/LICENSE.md' } },
  { id: 'corne', title: 'Corne keyboard', by: 'foostan', note: { en: 'Split keyboard, panel of two halves', ko: '분리형 키보드, 좌우 패널' }, facts: [2, 178, 452],
    repo: GH + 'foostan/crkbd', src: GH + 'foostan/crkbd/blob/main/pcbs/corne-cherry/hotswap/corne-cherry.kicad_pcb',
    license: { name: 'MIT and CC BY 4.0 (two licence files)', url: GH + 'foostan/crkbd' } },
  { id: 'helios', title: 'Helios', by: '0xCB', note: { en: 'RP2040 controller for keyboards', ko: '키보드용 RP2040 컨트롤러' }, facts: [4, 56, 118],
    repo: GH + '0xCB-dev/0xCB-Helios', src: GH + '0xCB-dev/0xCB-Helios/blob/main/rev1.0/helios.kicad_pcb',
    license: { name: 'CERN-OHL-S v2', url: GH + '0xCB-dev/0xCB-Helios/blob/main/LICENSE.svg' } },
  { id: 'rgb-oled', title: 'RGB OLED Pmod', by: 'arturo182', note: { en: 'A small 2-layer display board', ko: '작은 2층 디스플레이 보드' }, facts: [2, 12, 9],
    repo: GH + 'arturo182/pmod_rgb_oled_0.95in', src: GH + 'arturo182/pmod_rgb_oled_0.95in/blob/master/rgb_oled_0.95in.kicad_pcb',
    license: { name: 'CERN OHL v1.2', url: GH + 'arturo182/pmod_rgb_oled_0.95in/blob/master/LICENSE' } },
];

// Optional call-to-action slot. Empty in the public build. A local, uncommitted cta.local.js can
// fill it for a private demo; it is only requested when the URL carries ?cta=<key>.
let CTAS = {};

const state = {
  lang: params.get('lang') || ((navigator.language || 'en').toLowerCase().startsWith('ko') ? 'ko' : 'en'),
  theme: params.get('theme') === 'layers' ? 'layers' : 'real',
  side: params.get('side') === 'B' ? 'B' : 'F',
  mode: (() => { const m = params.get('mode'); if (m === 'engineering' || m === 'immersive' || m === 'studio' || m === 'workspace') return m; try { return localStorage.getItem('pcb-readme:mode') === 'engineering' ? 'engineering' : 'immersive'; } catch { return 'immersive'; } })(),
  board: null, other: null, view: 'A', sample: null, link: '', source: { kind: 'local' }, consent: { publicListing: false, aiTraining: false }, retry: null, titleEdited: false, hidden: new Set(), vb: null, vb0: null,
};
if (!I18N[state.lang]) state.lang = 'en';
const t = (k) => I18N[state.lang][k] ?? I18N.en[k] ?? k;
const cur = () => (state.view === 'B' && state.other ? state.other : state.board);
let scene = null, studio = null, workspace = null, landingIntel = null;
// One selection shared by the board view, the studio and the workspace. Entity ids are scoped to the loaded
// board (component:<index>, net:<name>, ...), so a selection is checked against that board before it is kept.
let shared = { board: null, model: null };
const sharedModel = () => { if (shared.board !== state.board) shared = { board: state.board, model: state.board ? buildModel(state.board, { source: state.source }) : null }; return shared.model; };
const selection = createSelectionStore((id) => !!state.board && sharedModel().has(id));

/* ---------- small helpers ---------- */
let toastTimer;
function toast(msg, err = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('err', err);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, err ? 5000 : 1800);
}
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  // Keep the blob URL alive well past the click. Revoking it after 2 s could cancel a download that a busy
  // browser had not started yet.
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(t('saved'));
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(t('copied'));
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board';
const num = (v) => v.toLocaleString('en-US');

/* ---------- i18n ---------- */
let faq = { render() {}, openFromHash() {} };
function applyLang() {
  document.documentElement.lang = state.lang;
  for (const el of $$('[data-i18n]')) { const v = t(el.dataset.i18n); if (typeof v === 'string') el.textContent = v; }
  $('#lang').textContent = t('langBtn');
  renderCards();
  renderCommunity();
  renderStatus();
  renderPlate();
  faq.render();
  if (state.board) { renderPanel(); renderLayerBar(); showSchematic(); }
  if (scene) scene.onLang();
  if (studio) studio.onLang();
  if (workspace) workspace.onLang();
  if (landingIntel) landingIntel.render();
}

/* ---------- loading ---------- */
function githubTarget(input) {
  let u;
  try { u = new URL(input.trim()); } catch { return null; }
  const parts = u.pathname.split('/').filter(Boolean);
  if (u.hostname === 'raw.githubusercontent.com' && parts.length > 3) {
    return { kind: 'file', raw: u.href, owner: parts[0], repo: parts[1], ref: parts[2], page: `https://github.com/${parts[0]}/${parts[1]}/blob/${parts.slice(2).join('/')}`, name: parts.at(-1) };
  }
  if (u.hostname === 'github.com' && parts.length >= 2) {
    const [owner, repo, kind, ref, ...rest] = parts;
    if (kind === 'blob' && rest.length && /\.kicad_pcb$/i.test(rest.at(-1))) {
      return { kind: 'file', raw: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${rest.join('/')}`, owner, repo, ref, page: u.origin + u.pathname, name: rest.at(-1) };
    }
    return { kind: 'repo', owner, repo: repo.replace(/\.git$/, ''), ref: kind === 'tree' && ref ? ref : 'HEAD' };
  }
  if (/\.kicad_pcb$/i.test(u.pathname)) return { kind: 'file', raw: u.href, page: u.href, name: parts.at(-1) };
  return null;
}

async function fetchOk(url, ms = 25000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
    return res;
  } catch (e) {
    if (e.name === 'AbortError') { const x = new Error('timeout'); x.timeout = true; throw x; }
    throw e;
  } finally { clearTimeout(timer); }
}
function explain(e) {
  if (e.timeout) return t('errTimeout');
  if (e.status === 404) return t('errNotFound');
  if (e.status === 403 || e.status === 429) return t('errRate');
  if (e.status) return `HTTP ${e.status}.`;
  return t('errNetwork');
}
function showError(e, what, retry) {
  state.retry = retry;
  $('#errTitle').textContent = t('errTitle');
  $('#errDetail').textContent = `${explain(e)} ${what}`;
  $('#error').hidden = false;
  $('#toast').hidden = true;
  if (!$('#hero').hidden) $('#error').scrollIntoView({ block: 'center' });
}
const clearError = () => { $('#error').hidden = true; state.retry = null; };

// Licence as GitHub reports it for the repository. Best effort: a failure just means "not declared".
async function repoLicense(owner, repo) {
  try {
    const j = await (await fetchOk(`https://api.github.com/repos/${owner}/${repo}/license`, 8000)).json();
    const id = j.license && j.license.spdx_id;
    if (!id || id === 'NOASSERTION') return j.html_url ? { name: 'See the licence file', url: j.html_url, statedBy: 'repository' } : null;
    return { name: id, url: j.html_url || null, statedBy: 'repository (GitHub licence detection)' };
  } catch { return null; }
}

async function openUrl(input, known = {}) {
  const g = githubTarget(input);
  if (!g) { toast(t('bad'), true); return; }
  clearError();
  toast(t('loading'));
  const retry = () => openUrl(input, known);
  try {
    if (g.kind === 'repo') {
      const res = await fetchOk(`https://api.github.com/repos/${g.owner}/${g.repo}/git/trees/${g.ref}?recursive=1`);
      const tree = (await res.json()).tree || [];
      const files = tree.filter((f) => /\.kicad_pcb$/i.test(f.path) && !/backup|autosave|_bak/i.test(f.path)).sort((a, b) => (b.size || 0) - (a.size || 0));
      if (!files.length) { toast(t('notFound'), true); return; }
      const toUrl = (f) => `https://github.com/${g.owner}/${g.repo}/blob/${g.ref}/${f.path}`;
      if (files.length === 1) return openUrl(toUrl(files[0]), known);
      const ul = $('#picker');
      ul.innerHTML = '';
      const head = document.createElement('li');
      const hb = document.createElement('button'); hb.type = 'button'; hb.disabled = true; hb.textContent = t('pick');
      head.append(hb); ul.append(head);
      for (const f of files.slice(0, 30)) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${f.path}  ·  ${Math.round((f.size || 0) / 1024)} KB`;
        b.onclick = () => openUrl(toUrl(f), known);
        li.append(b);
        ul.append(li);
      }
      ul.hidden = false;
      $('#toast').hidden = true;
      return;
    }
    const text = await (await fetchOk(g.raw)).text();
    let license = known.license || null;
    if (!license && g.owner) license = await repoLicense(g.owner, g.repo);
    const query = known.id ? `?board=${known.id}` : `?src=${encodeURIComponent(g.page)}`;
    await show(text, {
      filename: g.name, link: `${location.origin}${location.pathname}${query}`, query, title: known.title,
      source: { kind: g.owner ? 'github' : 'url', file: g.name, url: g.page, repository: g.owner ? `https://github.com/${g.owner}/${g.repo}` : null, ref: g.ref || null, license: license && { statedBy: 'repository', ...license } },
    });
  } catch (e) {
    console.error(e);
    showError(e, g.raw || `github.com/${g.owner}/${g.repo}`, retry);
  }
}

async function openSample(item) {
  clearError();
  toast(t('loading'));
  try {
    const text = await (await fetchOk(item.file)).text();
    await show(text, {
      sample: item, filename: item.file.split('/').pop(), link: `${location.origin}${location.pathname}?sample=${item.id}`, query: `?sample=${item.id}`,
      source: { kind: 'bundled', file: item.file.split('/').pop(), url: item.src, repository: item.repo, ref: 'main', license: { statedBy: 'repository', ...item.license } },
    });
  } catch (e) { console.error(e); showError(e, item.file, () => openSample(item)); }
}
const openGallery = (g) => (g.file ? openSample(g) : openUrl(g.src, g));

function openFile(file) {
  if (!file) return;
  clearError();
  const r = new FileReader();
  r.onload = () => show(String(r.result), { filename: file.name, query: '', source: { kind: 'local', file: file.name, license: null } });
  r.onerror = () => toast(t('bad'), true);
  r.readAsText(file);
}

async function sha256(text) {
  if (!globalThis.crypto || !crypto.subtle) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function show(text, meta) {
  let board;
  try { board = loadBoard(text, { filename: meta.filename }); } catch (e) { toast(e.message, true); return; }
  if (meta.title) board.title = meta.title;
  state.board = board;
  state.text = text;
  state.other = null; state.view = 'A';
  state.sample = meta.sample || null;
  state.link = meta.link || '';
  state.source = { ...meta.source, bytes: new Blob([text]).size, sha256: null };
  // A licence the designer wrote in the board file is shown when nobody else declared one. The passport says where it came from.
  const inFile = licenseInFile(board);
  if (!state.source.license && inFile) state.source.license = { name: inFile.text, statedBy: `designer in the board file (${inFile.field})` };
  state.consent = { publicListing: false, aiTraining: false };
  state.schematic = null; state.schematicFiles = null; state.schematicTexts = null; showSchematic();
  state.titleEdited = false;
  $('#cPublic').checked = false; $('#cTrain').checked = false;
  state.hidden.clear();
  state.vb = null;
  $('#toast').hidden = true;
  $('#hero').hidden = true; $('#try').hidden = true; $('#status').hidden = true; $('#faq').hidden = true; $('#intel').hidden = true;
  $('#board').hidden = false;
  $('#picker').hidden = true;
  $$('[data-ab]').forEach((x) => x.classList.toggle('on', x.dataset.ab === 'A'));
  $('#title').value = board.title;
  document.title = `${board.title} · pcb-readme`;
  const keep = new URLSearchParams(meta.query || '');
  for (const k of ['cta', 'lang', 'vs', 'scene', 'tab']) if (params.get(k)) keep.set(k, params.get(k));
  if (state.mode === 'studio' || state.mode === 'workspace') keep.set('mode', state.mode);
  history.replaceState(null, '', location.pathname + (keep.toString() ? '?' + keep.toString() : ''));
  mount();
  renderLayerBar();
  renderPanel();
  window.scrollTo(0, 0);
  selection.reset(null);
  scene.onBoard();
  studio.onBoard();
  workspace.onBoard();
  try { const h = await sha256(text); if (state.board === board) { state.source.sha256 = h; refreshPreview(); scene.refreshIdentity(); studio.onBoard(); workspace.onBoard(); } } catch { /* hash is optional */ }
}

/* ---------- viewer ---------- */
function mount() {
  const stage = $('#stage');
  stage.innerHTML = renderSVG(cur(), { theme: state.theme, side: state.side, interactive: state.view === 'A' });
  const svg = stage.firstElementChild;
  svg.removeAttribute('width'); svg.removeAttribute('height');
  const b = svg.viewBox.baseVal;
  state.vb0 = [b.x, b.y, b.width, b.height];
  if (!state.vb) state.vb = [...state.vb0];
  applyView();
  applyHidden();
  if (scene) scene.onMount();
}
function applyView() {
  const svg = $('#stage svg');
  if (svg) svg.setAttribute('viewBox', state.vb.map((v) => +v.toFixed(3)).join(' '));
}
const LAYER_GROUPS = {
  'F.Cu': ['F.Cu'], 'B.Cu': ['B.Cu'], pads: ['F.Pads', 'B.Pads', 'TH'], vias: ['Vias', 'Holes'], silk: ['F.Silk', 'B.Silk'],
};
function applyHidden() {
  const svg = $('#stage svg');
  if (!svg) return;
  const inner = cur().copper.filter((n) => n !== 'F.Cu' && n !== 'B.Cu');
  for (const g of $$('g.lay', svg)) {
    const name = g.dataset.layer;
    let key = Object.keys(LAYER_GROUPS).find((k) => LAYER_GROUPS[k].includes(name));
    if (!key && inner.includes(name)) key = 'inner';
    g.style.display = key && state.hidden.has(key) ? 'none' : '';
  }
}
function renderLayerBar() {
  const bar = $('#layers');
  bar.innerHTML = '';
  const keys = ['F.Cu', 'B.Cu'];
  if (state.board.copper.some((n) => n !== 'F.Cu' && n !== 'B.Cu')) keys.push('inner');
  keys.push('pads', 'vias', 'silk');
  for (const k of keys) {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !state.hidden.has(k);
    cb.onchange = () => { cb.checked ? state.hidden.delete(k) : state.hidden.add(k); applyHidden(); };
    label.append(cb, document.createTextNode(t('layerNames')[k]));
    bar.append(label);
  }
}

function svgPoint(evt) {
  const svg = $('#stage svg');
  const r = svg.getBoundingClientRect();
  const [x, y, w, h] = state.vb;
  // viewBox is fitted with preserveAspectRatio xMidYMid meet
  const s = Math.min(r.width / w, r.height / h);
  const ox = r.left + (r.width - w * s) / 2, oy = r.top + (r.height - h * s) / 2;
  return { x: x + (evt.clientX - ox) / s, y: y + (evt.clientY - oy) / s, s };
}
function zoomAt(evt, factor) {
  const p = svgPoint(evt);
  const [x, y, w, h] = state.vb;
  const min = state.vb0[2] / 200, max = state.vb0[2] * 3;
  const nw = Math.min(max, Math.max(min, w * factor));
  const k = nw / w;
  state.vb = [p.x - (p.x - x) * k, p.y - (p.y - y) * k, nw, h * k];
  applyView();
}
function setupViewer() {
  const stage = $('#stage');
  const tip = $('#tip');
  const pointers = new Map();
  let last = null, pinch = 0, moved = false;
  stage.addEventListener('wheel', (e) => { if (!state.board) return; e.preventDefault(); zoomAt(e, Math.exp(e.deltaY * 0.0015)); }, { passive: false });
  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    last = { x: e.clientX, y: e.clientY };
    moved = false;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
  });
  stage.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, e);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch) zoomAt({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }, pinch / d);
        pinch = d;
        moved = true;
      } else if (last) {
        const { s } = svgPoint(e);
        const dx = e.clientX - last.x, dy = e.clientY - last.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
        state.vb[0] -= dx / s; state.vb[1] -= dy / s;
        last = { x: e.clientX, y: e.clientY };
        applyView();
      }
      tip.hidden = true;
      return;
    }
    const hit = e.target.closest && e.target.closest('.hit');
    if (hit && hit.dataset.ref) {
      tip.innerHTML = '';
      const b = document.createElement('b'); b.textContent = hit.dataset.ref;
      const v = document.createElement('span'); v.textContent = hit.dataset.val || '';
      const p = document.createElement('span'); p.textContent = hit.dataset.pkg || '';
      tip.append(b, v, p);
      tip.hidden = false;
      tip.style.left = Math.min(e.clientX + 14, innerWidth - 290) + 'px';
      tip.style.top = e.clientY + 14 + 'px';
    } else tip.hidden = true;
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (!pointers.size) last = null; else { const p = [...pointers.values()][0]; last = { x: p.clientX, y: p.clientY }; }
    if (!moved) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const hit = el && el.closest && el.closest('.hit');
      highlight(hit ? [hit.dataset.ref] : [], true);
      scene.onPick(hit ? hit.dataset.ref : null, hit ? { index: Number(hit.dataset.fp) } : undefined);
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('pointerleave', () => { tip.hidden = true; });
  stage.addEventListener('keydown', (e) => {
    const step = state.vb[2] * 0.1;
    if (e.key === '+' || e.key === '=') zoomAt(centre(), 0.8);
    else if (e.key === '-') zoomAt(centre(), 1.25);
    else if (e.key === 'ArrowLeft') state.vb[0] -= step;
    else if (e.key === 'ArrowRight') state.vb[0] += step;
    else if (e.key === 'ArrowUp') state.vb[1] -= step;
    else if (e.key === 'ArrowDown') state.vb[1] += step;
    else if (e.key === '0') state.vb = [...state.vb0];
    else return;
    e.preventDefault();
    applyView();
  });
  const centre = () => { const r = stage.getBoundingClientRect(); return { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; };
}
function highlight(refs, scrollRow = false) {
  const set = new Set(refs);
  for (const h of $$('#stage .hit')) h.classList.toggle('hl', set.has(h.dataset.ref));
  let scrolled = false;
  for (const tr of $$('#bom tbody tr')) {
    const on = tr.dataset.refs.split(' ').some((r) => set.has(r));
    tr.classList.toggle('on', on);
    if (on && scrollRow && !scrolled) {
      // Scroll inside the table only, so picking a part never moves the page away from the board.
      const wrap = tr.closest('.tablewrap');
      const a = tr.getBoundingClientRect(), w = wrap.getBoundingClientRect();
      if (a.top < w.top + 34 || a.bottom > w.bottom) wrap.scrollTop += a.top - w.top - w.height / 2;
      scrolled = true;
    }
  }
}

/* ---------- side panel ---------- */
function renderPanel() {
  const b = state.board, s = b.stats;
  $('#summary').textContent = summary(b, state.lang);
  const src = $('#source');
  const so = state.source;
  src.textContent = '';
  src.append(document.createTextNode((so.kind === 'bundled' ? t('bundled') : so.kind === 'local' ? t('local') : t('liveShort')) + ' '));
  if (so.repository || so.url) {
    const a = document.createElement('a');
    a.href = so.url || so.repository; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = (so.repository || so.url).replace(/^https:\/\/github\.com\//, '');
    src.append(document.createTextNode(`${t('repoLabel')}: `), a, document.createTextNode(' · '));
  }
  if (so.license) {
    src.append(document.createTextNode(`${t('licLabel')}: `));
    if (so.license.url) { const l = document.createElement('a'); l.href = so.license.url; l.target = '_blank'; l.rel = 'noopener'; l.textContent = so.license.name; src.append(l); } else src.append(document.createTextNode(so.license.name));
  } else src.append(document.createTextNode(t('licUnknown')));
  const tiles = [
    [t('size'), `${s.width} × ${s.height}`, 'mm'],
    [t('layers'), s.layers, ''],
    [t('parts'), num(s.components), t('smdTht')(s.smd, s.tht)],
    [t('placement'), `${s.front} / ${s.back}`, ''],
    [t('nets'), num(s.nets), ''],
    [t('pads'), num(s.pads), ''],
    [t('vias'), num(s.vias), '', true],
    [t('track'), num(s.trackLength), 'mm', true],
    [t('minTrack'), s.minTrack || '-', s.minTrack ? 'mm' : ''],
  ];
  const box = $('#stats');
  box.innerHTML = '';
  for (const [k, v, unit, key] of tiles) {
    const d = document.createElement('div');
    d.className = 'stat' + (key ? ' key' : '');
    const kk = document.createElement('div'); kk.className = 'k'; kk.textContent = k;
    const vv = document.createElement('div'); vv.className = 'v'; vv.textContent = v + ' ';
    if (unit) { const sm = document.createElement('small'); sm.textContent = unit; vv.append(sm); }
    d.append(kk, vv);
    box.append(d);
  }
  const body = $('#bom tbody');
  body.innerHTML = '';
  for (const r of b.bom) {
    const tr = document.createElement('tr');
    tr.dataset.refs = r.refs.join(' ');
    for (const v of [r.qty, r.value || '-', r.package || '-', r.refs.join(', ')]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
    tr.onmouseenter = () => highlight(r.refs);
    tr.onclick = () => { highlight(r.refs); scene.onPick(r.refs[0], { scroll: true }); };
    body.append(tr);
  }
  $('#bomCount').textContent = `${b.bom.length} ${t('lines')}`;
  refreshPreview();
  $('#copyLink').hidden = !state.link;
  renderCompare();

  const cta = CTAS[params.get('cta')];
  const box2 = $('#cta');
  box2.hidden = !cta;
  if (cta) {
    box2.innerHTML = '';
    const tag = document.createElement('div'); tag.className = 'tag'; tag.textContent = cta.tag[state.lang] || cta.tag.en;
    const p = document.createElement('p'); p.textContent = cta.text[state.lang] || cta.text.en;
    const a = document.createElement('a'); a.href = cta.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = cta.label[state.lang] || cta.label.en;
    box2.append(tag, p, a);
  }
}
function renderCompare() {
  const has = !!state.other;
  $('#cmpWrap').hidden = !has; $('#ab').hidden = !has; $('#cmpCopy').hidden = !has;
  const sb = $('#cmpSample');
  sb.hidden = has || !(state.sample && state.sample.vs);
  sb.textContent = t('cmpSample');
  if (!has) return;
  $('#cmpA').textContent = 'A · ' + state.board.title;
  $('#cmpB').textContent = 'B · ' + state.other.title;
  const body = $('#cmp tbody');
  body.innerHTML = '';
  for (const r of compareStats(state.board, state.other)) {
    const tr = document.createElement('tr');
    const d = r.delta === 0 ? '0' : `${r.delta > 0 ? '+' : ''}${num(r.delta)}${r.pct !== null ? ` (${r.pct > 0 ? '+' : ''}${r.pct}%)` : ''}`;
    const cells = [t('cmpLabels')[r.key], num(r.a) + (r.unit ? ' ' + r.unit : ''), num(r.b) + (r.unit ? ' ' + r.unit : ''), d];
    cells.forEach((v, i) => { const td = document.createElement('td'); td.textContent = v; if (i === 3 && r.delta && (r.key === 'vias' || r.key === 'trackLength')) td.className = r.delta < 0 ? 'down' : 'up'; tr.append(td); });
    body.append(tr);
  }
}
function setOther(text, title) {
  try { state.other = loadBoard(text, { filename: title }); } catch (e) { toast(e.message, true); return; }
  if (title && !/\.kicad_pcb$/i.test(title)) state.other.title = title;
  if (state.other.title === state.board.title) state.other.title += ' (B)';
  renderCompare();
  if (studio) studio.onOther();
}
const repoSlug = () => (state.source.repository || '').replace(/^https:\/\/github\.com\//, '');
function sourceLine() {
  const so = state.source;
  if (!so.repository && !so.url) return '';
  const where = so.repository ? `[${repoSlug()}](${so.repository})` : `<${so.url}>`;
  return `Source: ${where}. Licence: ${so.license ? `${so.license.name}, as stated by the ${so.license.statedBy || 'repository'}` : 'not declared'}.`;
}
const readme = () => makeReadme(state.board, { link: state.link || undefined, image: 'board.svg', passportLinks: true, sourceLine: sourceLine() });
const passport = () => makePassport(state.board, { source: state.source, consent: state.consent, titleFrom: state.titleEdited ? 'typed by the exporter' : undefined, schematic: state.schematic || undefined, schematicFiles: state.schematicFiles || undefined });
function fileText(name) {
  if (name === 'README.md') return readme();
  if (name === 'BOM.csv') return bomCsv(state.board);
  const p = passport();
  if (name === 'hardware.json') return passportJson(p);
  if (name === 'HARDWARE.md') return makeHardwareMd(p);
  if (name === 'AGENTS.md') return makeAgentsMd(p);
  return '';
}
const MIME = { 'hardware.json': 'application/json', 'BOM.csv': 'text/csv' };
// Schematic files picked on the passport panel or in the workspace. Read on this device only.
async function setSchematic(picked) {
  if (!picked.length || !state.board) return;
  try {
    const files = await Promise.all(picked.map(async (f) => ({ name: f.name, text: await f.text() })));
    state.schematic = buildSchematic(files);
    state.schematicTexts = files;
    state.schematicFiles = await Promise.all(files.map(async (f) => ({ file: f.name, bytes: new Blob([f.text]).size, sha256: await sha256(f.text).catch(() => null) })));
  } catch (err) { state.schematic = null; state.schematicFiles = null; state.schematicTexts = null; toast(err.message, true); }
  showSchematic(); refreshPreview(); studio.onPassportChange(); if (workspace) workspace.onBoard();
}
// One line under the passport buttons: what the schematic added, in counts read from it.
function showSchematic() {
  const info = $('#schInfo'), sch = state.schematic;
  if (!info) return;
  $('#schClear').hidden = !sch;
  info.classList.toggle('on', !!sch);
  if (!sch || !state.board) { info.textContent = t('schHint'); return; }
  const x = crossCheck(state.board, sch);
  info.textContent = t('schRead')(sch.files.filter((f) => f.reached).length, sch.components.length, sch.with_mpn, x.matched, x.on_board_not_in_schematic.length + x.in_schematic_not_on_board.length, sch.missing_files);
}

function refreshPreview() {
  if (state.board) $('#readme').textContent = fileText($('#previewSel').value);
}

function cardPng(preset = 'og') {
  return new Promise((resolve, reject) => {
    const P = CARD_PRESETS[preset] || CARD_PRESETS.og;
    const so = state.source;
    const line = so.repository ? `${repoSlug()}${so.license ? ' · ' + so.license.name : ''}` : '';
    const svg = makeCard(state.board, { theme: state.theme, preset, sourceLine: line });
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const scale = preset === 'github' ? 1 : 2; // GitHub asks for a social preview under 1 MB
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = P.w * scale; c.height = P.h * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    };
    img.onerror = () => reject(new Error('PNG export failed'));
    img.src = url;
  });
}

// Minimal ZIP writer (stored, no compression) so "Download all" needs no dependency.
const CRC = (() => { const tb = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tb[i] = c >>> 0; } return tb; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function makeZip(files) {
  const enc = new TextEncoder();
  const parts = []; const central = []; let offset = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const csize = central.reduce((n, p) => n + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
const EXPORTS = ['hardware.json', 'HARDWARE.md', 'AGENTS.md', 'README.md', 'BOM.csv'];

function renderStatus() {
  for (const [id, key] of [['#worksList', 'works'], ['#roadList', 'road']]) {
    const ul = $(id);
    ul.innerHTML = '';
    for (const line of t(key)) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
  }
}

/* ---------- museum gallery ---------- */
function renderPlate() {
  const g = GALLERY[0];
  const p = $('#heroPlate');
  p.textContent = t('plate')(g, ...g.facts) + ' ';
  const a = document.createElement('a');
  a.href = g.repo; a.target = '_blank'; a.rel = 'noopener'; a.textContent = g.repo.replace(GH, '');
  p.append(a);
}
// Boards listed by their owners: gallery/community.json, changed only by pull request (docs/GALLERY.md).
// Shown only when the list has entries. Text from the file is written with textContent, links are checked.
let community = [];
async function loadCommunity() {
  try {
    const data = await (await fetch('gallery/community.json', { cache: 'no-cache' })).json();
    const ok = (b) => b && typeof b.title === 'string' && typeof b.owner === 'string' && /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[^/]+\/.+\.kicad_pcb$/.test(b.board || '') && b.consent && b.consent.public_listing === true && b.license && typeof b.license.name === 'string';
    community = data && data.format === 1 && Array.isArray(data.boards) ? data.boards.filter(ok) : [];
  } catch { community = []; }
  renderCommunity();
}
function renderCommunity() {
  const box = $('#community'), list = $('#comList');
  if (!box) return;
  box.hidden = !community.length;
  list.replaceChildren(...community.map((b) => {
    const li = document.createElement('li');
    const open = document.createElement('button'); open.type = 'button'; open.className = 'ghost'; open.textContent = t('comOpen')(b.title);
    open.onclick = () => openUrl(b.board, { license: { name: b.license.name, url: /^https:\/\//.test(b.license.url || '') ? b.license.url : null, statedBy: 'owner in the gallery listing' } });
    const name = document.createElement('b'); name.textContent = b.title;
    const meta = document.createElement('span'); meta.textContent = ` · ${b.owner} · ${b.license.name}${b.note ? ` · ${b.note}` : ''}`;
    li.append(name, meta, open);
    return li;
  }));
}

function renderCards() {
  const box = $('#cards');
  box.innerHTML = '';
  for (const g of GALLERY) {
    const card = document.createElement('article'); card.className = 'card'; card.dataset.id = g.id;
    const fig = document.createElement('div'); fig.className = 'fig';
    const img = document.createElement('img');
    img.className = 'shot'; img.loading = 'lazy'; img.width = 640; img.height = 420;
    img.src = `assets/thumbs/${g.id}.png`; img.alt = `${g.title} PCB`;
    fig.append(img);
    fig.onclick = () => openGallery(g);
    const plate = document.createElement('div'); plate.className = 'meta';
    const name = document.createElement('h3'); name.className = 'name'; name.textContent = g.title;
    const by = document.createElement('p'); by.className = 'by'; by.textContent = g.by;
    const note = document.createElement('p'); note.className = 'note'; note.textContent = g.note[state.lang] || g.note.en;
    const facts = document.createElement('p'); facts.className = 'facts'; facts.textContent = t('cardFacts')(...g.facts);
    const lic = document.createElement('p'); lic.className = 'lic';
    const ra = document.createElement('a'); ra.href = g.repo; ra.target = '_blank'; ra.rel = 'noopener'; ra.textContent = g.repo.replace(GH, '');
    const la = document.createElement('a'); la.href = g.license.url; la.target = '_blank'; la.rel = 'noopener'; la.textContent = g.license.name;
    lic.append(document.createTextNode(`${t('repoLabel')}: `), ra, document.createElement('br'), document.createTextNode(`${t('licLabel')}: `), la);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cardopen ghost'; b.textContent = t('openCard');
    b.setAttribute('aria-label', `${t('openCard')}: ${g.title}`);
    b.onclick = () => openGallery(g);
    plate.append(name, by, note, facts, lic, b);
    card.append(fig, plate);
    box.append(card);
  }
}

/* ---------- wiring ---------- */
function init() {
  setupViewer();
  scene = createScene({
    $, $$, state, t, cur, highlight, download, toast, num, slug,
    view: { get: () => state.vb, set: (vb) => { state.vb = vb; applyView(); }, home: () => state.vb0 },
    onFocus: (index) => { if (state.board) selection.select(index === null ? null : `component:${index}`, 'immersive'); },
    onStudio: (on) => { if (!studio) return; if (on && state.board) { if (!studio.active) studio.open(studioScene); } else studio.close(); },
    onWorkspace: (on) => { if (!workspace) return; if (on && state.board) { if (!workspace.active) workspace.open(workspaceTab); } else workspace.close(); },
  });
  let workspaceTab = params.get('tab') || undefined;
  let studioScene = params.get('scene') || undefined;
  const setUrl = (k, v) => { const q = new URLSearchParams(location.search); if (v) q.set(k, v); else q.delete(k); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '')); };
  studio = createStudio({
    root: $('#studio'), state, num, slug, perf: scene.perf, motion: scene.motion, renderSVG, download, toast, passport, fileText, setOther, store: selection,
    setMode: (m) => scene.setMode(m), focusIndex: () => scene.focusIndex,
    onScene: (id) => { studioScene = id; setUrl('scene', id); setUrl('mode', 'studio'); },
  });
  workspace = createWorkspace({
    root: $('#workspace'), state, num, slug, download, toast, passport, setSchematic, renderSVG, store: selection,
    setMode: (m) => scene.setMode(m),
    // From the workspace to the board view (Immersive, where a part can be focused), on the exact footprint.
    focusBoard: (e) => { scene.setMode('immersive'); scene.focus(e.ref, { index: e.index, scroll: true }); },
    openStudio: (id, e) => { if (e) selection.select(e.id, 'workspace'); studioScene = id; if (state.mode === 'studio') studio.open(id); else scene.setMode('studio'); },
    onTab: (id) => { workspaceTab = id; setUrl('tab', id); setUrl('mode', 'workspace'); },
  });
  for (const b of $$('[data-mode]')) b.addEventListener('click', () => {
    const m = b.dataset.mode;
    if (m === 'exhibition') return;
    if (m !== 'studio') setUrl('scene', null);
    if (m !== 'workspace') setUrl('tab', null);
    if (m !== 'studio' && m !== 'workspace') setUrl('mode', null);
  });
  loadCommunity();
  faq = initFaq($('#faq'), () => state.lang);
  applyLang();
  faq.openFromHash();
  // The four intelligence sections compute their figures from the bundled sample only once they are seen.
  if ('IntersectionObserver' in globalThis) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); import('./landing-intel.js').then((m) => { landingIntel = m.mountLandingIntel({ file: GALLERY[0].file, vs: GALLERY[0].vs.file, lang: () => state.lang }); }).catch(() => {}); } }, { rootMargin: '200px' }); io.observe($('#intel')); }
  initHero({ el: $('#heroBoard'), section: $('#hero'), perf: scene.perf, dataSrc: 'assets/hero/pico-ice.hero.json', fallbackSrc: 'assets/hero/pico-ice.svg', ui: { range: $('#heroRange'), toggle: $('#heroToggle'), reset: $('#heroReset') } });
  $('#explore').onclick = () => openSample(GALLERY[0]);
  $('#lang').onclick = () => { state.lang = state.lang === 'ko' ? 'en' : 'ko'; applyLang(); };
  $('#file').onchange = (e) => openFile(e.target.files[0]);
  const drop = $('#drop');
  for (const ev of ['dragenter', 'dragover']) addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
  for (const ev of ['dragleave', 'drop']) addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); });
  addEventListener('drop', (e) => openFile(e.dataTransfer.files[0]));
  $('#urlform').onsubmit = (e) => { e.preventDefault(); if ($('#url').value.trim()) openUrl($('#url').value); };
  // The questions live on the landing page. From a board, go back there first; the link then jumps as usual.
  $('#navFaq').onclick = () => { if (!$('#board').hidden) $('#back').click(); };
  $('#back').onclick = () => {
    studio.close();
    workspace.close();
    scene.onLeave();
    state.board = null;
    $('#board').hidden = true; $('#hero').hidden = false; $('#try').hidden = false; $('#status').hidden = false; $('#faq').hidden = false; $('#intel').hidden = false;
    clearError();
    document.title = 'pcb-readme · Hardware context compiler for KiCad boards';
    const keep = new URLSearchParams();
    for (const k of ['cta', 'lang']) if (params.get(k)) keep.set(k, params.get(k));
    history.replaceState(null, '', location.pathname + (keep.toString() ? '?' + keep.toString() : ''));
  };
  $('#title').oninput = (e) => { state.board.title = e.target.value || 'Untitled board'; state.titleEdited = true; refreshPreview(); scene.refreshIdentity(); studio.onPassportChange(); };
  for (const b of $$('[data-side]')) b.onclick = () => { state.side = b.dataset.side; $$('[data-side]').forEach((x) => x.classList.toggle('on', x === b)); state.vb = null; mount(); };
  for (const b of $$('[data-theme]')) b.onclick = () => { state.theme = b.dataset.theme; $$('[data-theme]').forEach((x) => x.classList.toggle('on', x === b)); mount(); };
  $$('[data-side]').forEach((x) => x.classList.toggle('on', x.dataset.side === state.side));
  $$('[data-theme]').forEach((x) => x.classList.toggle('on', x.dataset.theme === state.theme));
  $('#file2').onchange = (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => setOther(String(r.result), f.name); r.readAsText(f); };
  $('#cmpSample').onclick = async () => { const v = state.sample.vs; const res = await fetch(v.file); setOther(await res.text(), v.title); };
  $('#cmpCopy').onclick = () => copy(makeCompare(state.board, state.other));
  for (const b of $$('[data-ab]')) b.onclick = () => { state.view = b.dataset.ab; $$('[data-ab]').forEach((x) => x.classList.toggle('on', x === b)); mount(); };
  $('#fit').onclick = () => { state.vb = [...state.vb0]; applyView(); };
  $('#copyReadme').onclick = () => copy(readme());
  $('#dlSvg').onclick = () => download('board.svg', renderSVG(state.board, { theme: state.theme, side: state.side, width: 1200 }), 'image/svg+xml');
  $('#dlBom').onclick = () => download(`${slug(state.board.title)}-bom.csv`, bomCsv(state.board), 'text/csv');
  $('#dlCard').onclick = async () => { try { download(`${slug(state.board.title)}-card.png`, await cardPng()); } catch (e) { toast(e.message, true); } };
  $('#copyLink').onclick = () => copy(state.link);
  for (const b of $$('[data-export]')) b.onclick = () => download(b.dataset.export === 'BOM.csv' ? `${slug(state.board.title)}-bom.csv` : b.dataset.export, fileText(b.dataset.export), MIME[b.dataset.export] || 'text/markdown');
  $('#dlZip').onclick = () => download(`${slug(state.board.title)}-hardware-passport.zip`, makeZip([...EXPORTS.map((n) => ({ name: n, data: fileText(n) })), { name: 'board.svg', data: renderSVG(state.board, { theme: state.theme, width: 1200 }) }]));
  for (const b of $$('[data-card]')) b.onclick = async () => { try { download(`${slug(state.board.title)}-${b.dataset.card}.png`, await cardPng(b.dataset.card)); } catch (e) { toast(e.message, true); } };
  // Schematic files are optional and read on this device only.
  $('#schFile').onchange = async (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    await setSchematic(picked);
  };
  $('#schClear').onclick = () => { state.schematic = null; state.schematicFiles = null; state.schematicTexts = null; showSchematic(); refreshPreview(); studio.onPassportChange(); workspace.onBoard(); };
  $('#cPublic').onchange = (e) => { state.consent.publicListing = e.target.checked; refreshPreview(); studio.onPassportChange(); };
  $('#cTrain').onchange = (e) => { state.consent.aiTraining = e.target.checked; refreshPreview(); studio.onPassportChange(); };
  $('#previewSel').onchange = refreshPreview;
  $('#previewSel').onclick = (e) => e.stopPropagation();
  $('#retry').onclick = () => { const r = state.retry; if (r) r(); };
  $('#errSample').onclick = () => openSample(GALLERY[0]);

  if (params.get('cta')) import('./cta.local.js').then((m) => { CTAS = m.default || {}; if (state.board) renderPanel(); }).catch(() => {});
  if (params.get('src')) openUrl(params.get('src'));
  else if (params.get('board')) { const g = GALLERY.find((x) => x.id === params.get('board')); if (g) openGallery(g); }
  else if (params.get('sample')) { const g = GALLERY.find((x) => x.id === params.get('sample')); if (g) openSample(g).then(() => { if (params.get('vs') && state.board) $('#cmpSample').click(); }); }
}
init();
