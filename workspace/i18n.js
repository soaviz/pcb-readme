// Words of the engineering workspace, in English and Korean. Tabs added in later versions bring their own keys.
const EN = {
  navAria: 'Workspace sections',
  'tab.explore': 'Explore', 'tab.understand': 'Understand', 'tab.intent': 'Intent', 'tab.compare': 'Compare', 'tab.review': 'Review', 'tab.connect': 'Connect', 'tab.passport': 'Passport',
  'lede.explore': 'The board as read from the file, and the ways to look at it.',
  'lede.understand': 'Every component and net, with how each figure was obtained.',
  'lede.compare': 'Two or more candidate boards side by side. Differences as the files state them, never ranked.',
  'lede.passport': 'The hardware passport: facts extracted from the file, versioned, ready for a repository.',
  'lede.connect': 'The same facts for AI agents and CI: a context file with evidence for every statement, a local MCP server, and a GitHub Action. All of it runs on your machine.',
  'lede.intent': 'Requirements you write in design-intent.json, checked against what the files say. Your requirements are kept apart from the facts.',
  'lede.review': 'File-hygiene checks made here, and reports from KiCad\'s own checkers as they were written. Not a design rule check.',
  classExtracted: 'extracted', classMeasured: 'measured', classEstimate: 'estimate', classUnknown: 'not in the file', classRequirement: 'your requirement', classImported: 'imported report',
  legendExtracted: 'read from the file', legendMeasured: 'computed from drawn geometry', legendEstimate: 'straight lines between pads, not a route', legendUnknown: 'the file does not say',
  exploreModes: 'Ways to look at this board', modeImmersive: 'Immersive', modeEngineering: 'Engineering', modeStudio: 'Studio', modeExhibition: 'Exhibition',
  exploreFacts: 'Read from the file', size: 'Size', layers: 'Copper layers', components: 'Components', nets: 'Nets with pads', vias: 'Vias', routed: 'Routed track length', source: 'Source file', sha: 'SHA-256', format: 'Format',
  notRecorded: 'not recorded', notInFile: 'Not in a board file: what a part is for, voltages, currents, pin functions and part numbers unless typed into a field.',
  filter: 'Filter', compTitle: 'Components', netTitle: 'Nets', ref: 'Reference', value: 'Value', footprint: 'Footprint', side: 'Side', pads: 'Pads', netName: 'Net',
  routedLen: 'Routed length', copper: 'Drawn copper', estimateLen: 'Placement estimate', front: 'front', back: 'back',
  'copper.joined': 'joins every pad', 'copper.partial': 'leaves pads unjoined', 'copper.none': 'no copper', 'copper.single-pad': 'one pad', 'copper.not-checked': 'not checked',
  showing: (n, all) => `${n} of ${all}`,
  cmpCandidates: 'Candidates', cmpAdd: 'Add candidate boards (.kicad_pcb, .brd)', cmpBundled: (t) => `Add ${t}`, cmpRemove: 'Remove', cmpBaseline: 'Baseline', cmpNeed: 'Add at least one more board to compare. The files stay on this device.',
  cmpFigures: 'Figures', cmpFigure: 'Figure', cmpClass: 'Class', cmpDiff: 'Differences', cmpOverlay: 'Overlay', cmpOverlayOf: 'Overlay with', cmpJson: 'comparison.json', cmpMd: 'COMPARISON.md', cmpSvg: 'Overlay (SVG)',
  cmpComponents: (d) => `${d.matched} paired, ${d.unchanged} unchanged, ${d.changed.length} changed, ${d.added.length} added, ${d.removed.length} removed, ${d.ambiguous.length} not paired (ambiguous).`,
  cmpNets: (n) => `${n.unchanged} nets with the same pads, ${n.membership_changed.length} with changed pads, ${n.added.length} new, ${n.removed.length} gone, ${n.same_pads_other_name.length} same pads under another name.`,
  cmpTracks: (t, v) => `Track pieces: ${t.unchanged} unchanged, ${t.added} added, ${t.removed} removed (${t.added_length_mm} mm added, ${t.removed_length_mm} mm removed, ${t.same_path_recut_length_mm} mm only cut differently). Vias: ${v.added.length} added, ${v.removed.length} removed.`,
  cmpChanged: 'Changed components', cmpNetRouting: 'Nets whose routing differs', change: 'Change', absent: 'absent', cmpLimits: 'Not a ranking and not a design rule check. Estimates are straight lines between pad centres.',
  cmpFailed: 'This file could not be read as a board.',
  ppVersion: (v) => `Passport format ${v}`, ppSchema: 'Schema', ppDownload: 'Download hardware.json', ppPreview: 'hardware.json',
  ppSections: 'Sections', ppNote: 'Facts only. Requirements you write, imported reports and AI interpretations are kept in separate files.',
};
const KO = {
  navAria: '워크스페이스 구역',
  'tab.explore': '탐색', 'tab.understand': '이해', 'tab.intent': '의도', 'tab.compare': '비교', 'tab.review': '검토', 'tab.connect': '연결', 'tab.passport': '패스포트',
  'lede.explore': '파일에서 읽은 보드, 그리고 보드를 보는 방법들.',
  'lede.understand': '모든 부품과 넷, 그리고 각 수치를 어떻게 얻었는지.',
  'lede.compare': '두 개 이상의 후보 보드를 나란히. 차이는 파일이 말하는 그대로이며 순위를 매기지 않습니다.',
  'lede.passport': '하드웨어 패스포트: 파일에서 추출한 사실, 버전 표기, 저장소에 넣을 준비가 된 형태.',
  'lede.connect': 'AI 에이전트와 CI가 같은 사실을 쓰도록: 모든 문장에 근거가 붙은 컨텍스트 파일, 로컬 MCP 서버, GitHub Action. 모두 사용자의 컴퓨터에서 실행됩니다.',
  'lede.intent': 'design-intent.json에 직접 쓴 요구사항을 파일 내용과 대조합니다. 요구사항은 사실과 분리해 보관합니다.',
  'lede.review': '여기서 계산한 파일 위생 검사와, KiCad 자체 검사기가 쓴 리포트를 그대로 보여줍니다. 설계 규칙 검사(DRC)가 아닙니다.',
  classExtracted: '추출', classMeasured: '측정', classEstimate: '추정', classUnknown: '파일에 없음', classRequirement: '사용자 요구사항', classImported: '가져온 리포트',
  legendExtracted: '파일에서 읽음', legendMeasured: '그려진 형상에서 계산', legendEstimate: '패드 사이 직선, 배선 아님', legendUnknown: '파일이 말하지 않음',
  exploreModes: '이 보드를 보는 방법', modeImmersive: '몰입', modeEngineering: '엔지니어링', modeStudio: '스튜디오', modeExhibition: '전시',
  exploreFacts: '파일에서 읽은 내용', size: '크기', layers: '구리 레이어', components: '부품', nets: '패드가 있는 넷', vias: '비아', routed: '배선 길이', source: '원본 파일', sha: 'SHA-256', format: '형식',
  notRecorded: '기록 없음', notInFile: '보드 파일에 없는 것: 부품의 용도, 전압, 전류, 핀 기능, 필드에 입력되지 않은 부품 번호.',
  filter: '필터', compTitle: '부품', netTitle: '넷', ref: '참조', value: '값', footprint: '풋프린트', side: '면', pads: '패드', netName: '넷',
  routedLen: '배선 길이', copper: '그려진 구리', estimateLen: '배치 추정', front: '앞면', back: '뒷면',
  'copper.joined': '모든 패드 연결', 'copper.partial': '연결 안 된 패드 있음', 'copper.none': '구리 없음', 'copper.single-pad': '패드 하나', 'copper.not-checked': '확인 안 함',
  showing: (n, all) => `${all}개 중 ${n}개`,
  cmpCandidates: '후보', cmpAdd: '후보 보드 추가 (.kicad_pcb, .brd)', cmpBundled: (t) => `${t} 추가`, cmpRemove: '제거', cmpBaseline: '기준', cmpNeed: '비교하려면 보드를 하나 이상 더 추가하세요. 파일은 이 기기 밖으로 나가지 않습니다.',
  cmpFigures: '수치', cmpFigure: '항목', cmpClass: '구분', cmpDiff: '차이', cmpOverlay: '겹쳐 보기', cmpOverlayOf: '겹쳐 볼 후보', cmpJson: 'comparison.json', cmpMd: 'COMPARISON.md', cmpSvg: '겹쳐 보기 (SVG)',
  cmpComponents: (d) => `짝지음 ${d.matched}, 변화 없음 ${d.unchanged}, 변경 ${d.changed.length}, 추가 ${d.added.length}, 제거 ${d.removed.length}, 근거 부족으로 짝짓지 않음 ${d.ambiguous.length}.`,
  cmpNets: (n) => `패드가 같은 넷 ${n.unchanged}, 패드가 바뀐 넷 ${n.membership_changed.length}, 새 넷 ${n.added.length}, 사라진 넷 ${n.removed.length}, 패드는 같고 이름만 다른 넷 ${n.same_pads_other_name.length}.`,
  cmpTracks: (t, v) => `트랙: 그대로 ${t.unchanged}, 추가 ${t.added}, 제거 ${t.removed} (추가 ${t.added_length_mm} mm, 제거 ${t.removed_length_mm} mm, 끊는 위치만 다른 구간 ${t.same_path_recut_length_mm} mm). 비아: 추가 ${v.added.length}, 제거 ${v.removed.length}.`,
  cmpChanged: '바뀐 부품', cmpNetRouting: '배선이 달라진 넷', change: '변화', absent: '없음', cmpLimits: '순위가 아니며 설계 규칙 검사도 아닙니다. 추정치는 패드 중심 사이의 직선입니다.',
  cmpFailed: '이 파일을 보드로 읽을 수 없습니다.',
  ppVersion: (v) => `패스포트 형식 ${v}`, ppSchema: '스키마', ppDownload: 'hardware.json 내려받기', ppPreview: 'hardware.json',
  ppSections: '구성', ppNote: '사실만 담습니다. 직접 쓴 요구사항, 가져온 리포트, AI 해석은 별도 파일에 둡니다.',
};
const DICTS = { en: EN, ko: KO };
export function addWords(en, ko) { Object.assign(EN, en); Object.assign(KO, ko); }
export function makeTranslator(lang) {
  return (key, ...args) => {
    const d = DICTS[lang()] || EN;
    const v = key in d ? d[key] : EN[key];
    if (v === undefined) return key;
    return typeof v === 'function' ? v(...args) : v;
  };
}
