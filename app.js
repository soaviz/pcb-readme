import { loadBoard, renderSVG, makeReadme, makeCard, bomCsv, summary, compareStats, makeCompare } from './src/core.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const params = new URLSearchParams(location.search);

const I18N = {
  en: {
    eyebrow: 'Open source · runs in your browser',
    headline: 'Every board deserves a README.',
    lede: 'Drop a KiCad board. Get an interactive view, the board facts, a bill of materials, a README and a share card. Nothing is uploaded.',
    drop: 'Drop a .kicad_pcb file here', dropSub: 'or tap to choose one', open: 'Open',
    try: 'Try it now with a real board', tryLabel: 'No install · no sign-up', jump: 'No board at hand? Try one below ↓',
    tryLede: 'Tap a board. It opens right here, with the facts, the bill of materials and the README ready.',
    sampleDl: 'Download a sample .kicad_pcb file to test the drop zone', openCard: 'Open →', cardFacts: (l, p, v) => `${l} layers · ${p} parts · ${v} vias`,
    back: '← New board', front: 'Front', backSide: 'Back',
    real: 'Board', layersTheme: 'Layers', fit: 'Fit', copyReadme: 'Copy README.md', dlSvg: 'board.svg',
    dlCard: 'Share card (PNG)', dlBom: 'BOM.csv', copyLink: 'Copy page link', bom: 'Bill of materials',
    qty: 'Qty', value: 'Value', pkg: 'Package', refs: 'References', preview: 'README preview',
    privacy: 'Files are parsed in your browser. Nothing is uploaded or stored.',
    size: 'Size', layers: 'Copper layers', parts: 'Components', nets: 'Nets', vias: 'Vias', track: 'Track length',
    pads: 'Pads', minTrack: 'Narrowest track', density: 'Density', lines: 'lines', perCm: 'parts/cm²',
    smdTht: (a, b) => `${a} SMD · ${b} THT`, placement: 'Front / back',
    copied: 'Copied', saved: 'Saved', loading: 'Loading board…', notFound: 'No .kicad_pcb file found in that repository.',
    pick: 'This repository has several boards. Pick one:', bad: 'Could not open that board.',
    bundled: 'Bundled sample', live: 'Loaded live from GitHub. See the repository for its licence.', local: 'Local file. It never left this device.',
    layerNames: { 'F.Cu': 'Front copper', 'B.Cu': 'Back copper', inner: 'Inner copper', pads: 'Pads', vias: 'Vias', silk: 'Silkscreen' },
    change: 'Change', compareBtn: 'Compare with another board', cmpCopy: 'Copy comparison', cmpSample: 'Compare with Rev2',
    cmpLabels: { vias: 'Vias', trackLength: 'Track length', tracks: 'Track segments', components: 'Components', nets: 'Nets', layers: 'Copper layers' },
    langBtn: '한국어',
  },
  ko: {
    eyebrow: '오픈소스 · 브라우저에서 바로 실행',
    headline: '모든 보드에는 README가 필요합니다.',
    lede: 'KiCad 보드 파일을 올리면 인터랙티브 뷰, 보드 정보, BOM, README, 공유 카드가 만들어집니다. 파일은 어디에도 업로드되지 않습니다.',
    drop: '.kicad_pcb 파일을 여기에 놓으세요', dropSub: '또는 눌러서 파일 선택', open: '열기',
    try: '실제 보드로 바로 테스트', tryLabel: '설치 없음 · 가입 없음', jump: '보드 파일이 없나요? 아래에서 바로 체험 ↓',
    tryLede: '보드를 누르면 이 화면에서 바로 열립니다. 보드 정보, 부품 목록, README가 함께 준비됩니다.',
    sampleDl: '드롭 영역 테스트용 샘플 .kicad_pcb 파일 받기', openCard: '열기 →', cardFacts: (l, p, v) => `${l}층 · 부품 ${p}개 · 비아 ${v}개`,
    back: '← 새 보드', front: '앞면', backSide: '뒷면',
    real: '실물', layersTheme: '레이어', fit: '맞춤', copyReadme: 'README.md 복사', dlSvg: 'board.svg',
    dlCard: '공유 카드 (PNG)', dlBom: 'BOM.csv', copyLink: '페이지 링크 복사', bom: '부품 목록 (BOM)',
    qty: '수량', value: '값', pkg: '패키지', refs: '참조 번호', preview: 'README 미리보기',
    privacy: '파일은 브라우저 안에서만 분석됩니다. 업로드하거나 저장하지 않습니다.',
    size: '크기', layers: '구리 층', parts: '부품', nets: '넷', vias: '비아', track: '배선 길이',
    pads: '패드', minTrack: '최소 배선 폭', density: '밀도', lines: '행', perCm: '개/cm²',
    smdTht: (a, b) => `SMD ${a} · THT ${b}`, placement: '앞 / 뒤 배치',
    copied: '복사했습니다', saved: '저장했습니다', loading: '보드를 불러오는 중…', notFound: '이 저장소에서 .kicad_pcb 파일을 찾지 못했습니다.',
    pick: '보드가 여러 개 있습니다. 하나를 고르세요:', bad: '보드를 열지 못했습니다.',
    bundled: '내장 샘플', live: 'GitHub에서 실시간으로 불러왔습니다. 라이선스는 원 저장소를 확인하세요.', local: '로컬 파일입니다. 이 기기 밖으로 나가지 않았습니다.',
    layerNames: { 'F.Cu': '앞면 구리', 'B.Cu': '뒷면 구리', inner: '내층 구리', pads: '패드', vias: '비아', silk: '실크' },
    change: '변화', compareBtn: '다른 보드와 비교', cmpCopy: '비교표 복사', cmpSample: 'Rev2와 비교',
    cmpLabels: { vias: '비아', trackLength: '배선 길이', tracks: '배선 구간', components: '부품', nets: '넷', layers: '구리 층' },
    langBtn: 'English',
  },
};

const GALLERY = [
  { id: 'pico-ice', title: 'pico-ice', by: 'tinyVision.ai · MIT', note: { en: 'RP2040 + iCE40 FPGA dev board', ko: 'RP2040 + iCE40 FPGA 개발 보드' }, facts: [4, 97, 189], file: 'examples/pico-ice/pico-ice.kicad_pcb', repo: 'https://github.com/tinyvision-ai-inc/pico-ice', vs: { file: 'examples/pico-ice/pico-ice-rev2.kicad_pcb', title: 'pico-ice Rev2' } },
  { id: 'hackrf-one', title: 'HackRF One', by: 'Great Scott Gadgets', note: { en: 'Software defined radio', ko: '소프트웨어 정의 라디오' }, facts: [4, 418, 498], src: 'https://github.com/greatscottgadgets/hackrf/blob/main/hardware/hackrf-one/hackrf-one.kicad_pcb' },
  { id: 'rp2040-stamp', title: 'RP2040 Stamp', by: 'Solder Party', note: { en: '25 mm microcontroller module', ko: '25 mm 마이크로컨트롤러 모듈' }, facts: [4, 38, 81], src: 'https://github.com/solderparty/rp2040_stamp_hw/blob/main/rp2040_stamp.kicad_pcb' },
  { id: 'corne', title: 'Corne keyboard', by: 'foostan', note: { en: 'Split keyboard, panel of two halves', ko: '분리형 키보드, 좌우 패널' }, facts: [2, 178, 452], src: 'https://github.com/foostan/crkbd/blob/main/pcbs/corne-cherry/hotswap/corne-cherry.kicad_pcb' },
  { id: 'helios', title: 'Helios', by: '0xCB', note: { en: 'RP2040 controller for keyboards', ko: '키보드용 RP2040 컨트롤러' }, facts: [4, 56, 118], src: 'https://github.com/0xCB-dev/0xCB-Helios/blob/main/rev1.0/helios.kicad_pcb' },
  { id: 'rgb-oled', title: 'RGB OLED Pmod', by: 'arturo182', note: { en: 'A small 2-layer display board', ko: '작은 2층 디스플레이 보드' }, facts: [2, 12, 9], src: 'https://github.com/arturo182/pmod_rgb_oled_0.95in/blob/master/rgb_oled_0.95in.kicad_pcb' },
];

// Optional call-to-action shown with ?cta=<key>. Concept slots only: no affiliation is implied.
const CTAS = {
  modi: {
    tag: { en: 'Concept · unofficial', ko: '콘셉트 · 비공식' },
    text: { en: 'Still routing this by hand? Send the board to an AI router and compare via count and track length.', ko: '아직 손으로 배선하시나요? AI 라우터에 보드를 보내고 비아 수와 배선 길이를 비교해 보세요.' },
    label: { en: 'Route with MODI Factory →', ko: 'MODI Factory로 배선하기 →' },
    url: 'https://www.modifactory.com/',
  },
};

const state = {
  lang: params.get('lang') || ((navigator.language || 'en').toLowerCase().startsWith('ko') ? 'ko' : 'en'),
  theme: params.get('theme') === 'layers' ? 'layers' : 'real',
  side: params.get('side') === 'B' ? 'B' : 'F',
  board: null, other: null, view: 'A', sample: null, link: '', sourceNote: '', sourceUrl: '', hidden: new Set(), vb: null, vb0: null,
};
if (!I18N[state.lang]) state.lang = 'en';
const t = (k) => I18N[state.lang][k] ?? I18N.en[k] ?? k;
const cur = () => (state.view === 'B' && state.other ? state.other : state.board);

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
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
function applyLang() {
  document.documentElement.lang = state.lang;
  for (const el of $$('[data-i18n]')) { const v = t(el.dataset.i18n); if (typeof v === 'string') el.textContent = v; }
  $('#lang').textContent = t('langBtn');
  renderCards();
  if (state.board) { renderPanel(); renderLayerBar(); }
}

/* ---------- loading ---------- */
function githubTarget(input) {
  let u;
  try { u = new URL(input.trim()); } catch { return null; }
  const parts = u.pathname.split('/').filter(Boolean);
  if (u.hostname === 'raw.githubusercontent.com' && parts.length > 3) {
    return { kind: 'file', raw: u.href, owner: parts[0], repo: parts[1], page: `https://github.com/${parts[0]}/${parts[1]}/blob/${parts.slice(2).join('/')}`, name: parts.at(-1) };
  }
  if (u.hostname === 'github.com' && parts.length >= 2) {
    const [owner, repo, kind, ref, ...rest] = parts;
    if (kind === 'blob' && rest.length && /\.kicad_pcb$/i.test(rest.at(-1))) {
      return { kind: 'file', raw: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${rest.join('/')}`, owner, repo, page: u.origin + u.pathname, name: rest.at(-1) };
    }
    return { kind: 'repo', owner, repo: repo.replace(/\.git$/, ''), ref: kind === 'tree' && ref ? ref : 'HEAD' };
  }
  if (/\.kicad_pcb$/i.test(u.pathname)) return { kind: 'file', raw: u.href, page: u.href, name: parts.at(-1) };
  return null;
}

async function openUrl(input) {
  const g = githubTarget(input);
  if (!g) { toast(t('bad'), true); return; }
  toast(t('loading'));
  try {
    if (g.kind === 'repo') {
      const res = await fetch(`https://api.github.com/repos/${g.owner}/${g.repo}/git/trees/${g.ref}?recursive=1`);
      if (!res.ok) throw new Error(`GitHub ${res.status}`);
      const tree = (await res.json()).tree || [];
      const files = tree.filter((f) => /\.kicad_pcb$/i.test(f.path) && !/backup|autosave|_bak/i.test(f.path)).sort((a, b) => (b.size || 0) - (a.size || 0));
      if (!files.length) { toast(t('notFound'), true); return; }
      const ref = g.ref === 'HEAD' ? 'HEAD' : g.ref;
      const toUrl = (f) => `https://github.com/${g.owner}/${g.repo}/blob/${ref}/${f.path}`;
      if (files.length === 1) return openUrl(toUrl(files[0]));
      const ul = $('#picker');
      ul.innerHTML = '';
      const head = document.createElement('li');
      head.innerHTML = `<button type="button" disabled></button>`;
      head.firstChild.textContent = t('pick');
      ul.append(head);
      for (const f of files.slice(0, 30)) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${f.path}  ·  ${Math.round((f.size || 0) / 1024)} KB`;
        b.onclick = () => openUrl(toUrl(f));
        li.append(b);
        ul.append(li);
      }
      ul.hidden = false;
      $('#toast').hidden = true;
      return;
    }
    const res = await fetch(g.raw);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const link = `${location.origin}${location.pathname}?src=${encodeURIComponent(g.page)}`;
    show(text, { filename: g.name, link, note: t('live'), url: g.page, query: `?src=${encodeURIComponent(g.page)}` });
  } catch (e) {
    console.error(e);
    toast(`${t('bad')} (${e.message})`, true);
  }
}

async function openSample(item) {
  toast(t('loading'));
  try {
    const res = await fetch(item.file);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.sample = item;
    show(await res.text(), { sample: item, filename: item.file.split('/').pop(), link: `${location.origin}${location.pathname}?sample=${item.id}`, note: `${t('bundled')} · ${item.by}`, url: item.repo, query: `?sample=${item.id}` });
  } catch (e) { toast(`${t('bad')} (${e.message})`, true); }
}

function openFile(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => show(String(r.result), { filename: file.name, note: t('local'), query: '' });
  r.onerror = () => toast(t('bad'), true);
  r.readAsText(file);
}

function show(text, meta) {
  let board;
  try { board = loadBoard(text, { filename: meta.filename }); } catch (e) { toast(e.message, true); return; }
  state.board = board;
  state.other = null; state.view = 'A';
  state.sample = meta.sample || null;
  state.link = meta.link || '';
  state.sourceNote = meta.note || '';
  state.sourceUrl = meta.url || '';
  state.hidden.clear();
  state.vb = null;
  $('#toast').hidden = true;
  $('#hero').hidden = true; $('#try').hidden = true;
  $('#board').hidden = false;
  $('#picker').hidden = true;
  $$('[data-ab]').forEach((x) => x.classList.toggle('on', x.dataset.ab === 'A'));
  $('#title').value = board.title;
  document.title = `${board.title} · pcb-readme`;
  const keep = new URLSearchParams(meta.query || '');
  for (const k of ['cta', 'lang', 'vs']) if (params.get(k)) keep.set(k, params.get(k));
  history.replaceState(null, '', location.pathname + (keep.toString() ? '?' + keep.toString() : ''));
  mount();
  renderLayerBar();
  renderPanel();
  window.scrollTo(0, 0);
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
  for (const tr of $$('#bom tbody tr')) {
    const on = tr.dataset.refs.split(' ').some((r) => set.has(r));
    tr.classList.toggle('on', on);
    if (on && scrollRow) tr.scrollIntoView({ block: 'nearest' });
  }
}

/* ---------- side panel ---------- */
function renderPanel() {
  const b = state.board, s = b.stats;
  $('#summary').textContent = summary(b, state.lang);
  const src = $('#source');
  src.textContent = state.sourceNote + ' ';
  if (state.sourceUrl) {
    const a = document.createElement('a');
    a.href = state.sourceUrl; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = state.sourceUrl.replace(/^https:\/\/github\.com\//, '');
    src.append(a);
  }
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
    tr.onclick = () => highlight(r.refs);
    body.append(tr);
  }
  $('#bomCount').textContent = `${b.bom.length} ${t('lines')}`;
  $('#readme').textContent = readme();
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
}
const readme = () => makeReadme(state.board, { link: state.link || undefined, image: 'board.svg' });

function cardPng() {
  return new Promise((resolve, reject) => {
    const svg = makeCard(state.board, { theme: state.theme });
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 2400; c.height = 1260;
      c.getContext('2d').drawImage(img, 0, 0, 2400, 1260);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    };
    img.onerror = () => reject(new Error('PNG export failed'));
    img.src = url;
  });
}

/* ---------- try-it gallery ---------- */
function renderCards() {
  const box = $('#cards');
  box.innerHTML = '';
  for (const g of GALLERY) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'card';
    const img = document.createElement('img');
    img.className = 'shot'; img.loading = 'lazy'; img.width = 640; img.height = 420;
    img.src = `assets/thumbs/${g.id}.png`; img.alt = `${g.title} PCB`;
    const meta = document.createElement('span'); meta.className = 'meta';
    const name = document.createElement('span'); name.className = 'name'; name.textContent = g.title;
    const go = document.createElement('span'); go.className = 'go'; go.textContent = t('openCard');
    name.append(go);
    const by = document.createElement('span'); by.className = 'by'; by.textContent = `${g.note[state.lang] || g.note.en} · ${g.by}`;
    const facts = document.createElement('span'); facts.className = 'facts'; facts.textContent = t('cardFacts')(...g.facts);
    meta.append(name, by, facts);
    b.append(img, meta);
    b.onclick = () => (g.file ? openSample(g) : openUrl(g.src));
    box.append(b);
  }
}

/* ---------- wiring ---------- */
function init() {
  applyLang();
  setupViewer();
  $('#lang').onclick = () => { state.lang = state.lang === 'ko' ? 'en' : 'ko'; applyLang(); };
  $('#file').onchange = (e) => openFile(e.target.files[0]);
  const drop = $('#drop');
  for (const ev of ['dragenter', 'dragover']) addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
  for (const ev of ['dragleave', 'drop']) addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); });
  addEventListener('drop', (e) => openFile(e.dataTransfer.files[0]));
  $('#urlform').onsubmit = (e) => { e.preventDefault(); if ($('#url').value.trim()) openUrl($('#url').value); };
  $('#back').onclick = () => {
    state.board = null;
    $('#board').hidden = true; $('#hero').hidden = false; $('#try').hidden = false;
    document.title = 'pcb-readme · Every board deserves a README';
    const keep = new URLSearchParams();
    for (const k of ['cta', 'lang']) if (params.get(k)) keep.set(k, params.get(k));
    history.replaceState(null, '', location.pathname + (keep.toString() ? '?' + keep.toString() : ''));
  };
  $('#title').oninput = (e) => { state.board.title = e.target.value || 'Untitled board'; $('#readme').textContent = readme(); };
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

  if (params.get('src')) openUrl(params.get('src'));
  else if (params.get('sample')) { const g = GALLERY.find((x) => x.id === params.get('sample')); if (g) openSample(g).then(() => { if (params.get('vs') && state.board) $('#cmpSample').click(); }); }
}
init();
