// Scene C, Physical to Intelligence. Three linked panes: the board, what was extracted about the selected thing,
// and the exact line of the exported file where it is recorded. The JSON shown is the real export, produced by
// the same makePassport() call the download buttons use. No model writes any of it.
import { stringifyWithPointers, provenance } from '../../src/intelligence/board-adapter.js';
import { h, button } from '../renderers/axo.js';

const FILES = ['hardware.json', 'HARDWARE.md', 'AGENTS.md', 'README.md', 'BOM.csv'];
const MIME = { 'hardware.json': 'application/json', 'BOM.csv': 'text/csv' };

export async function mount(root, ctx) {
  const { st, model, store, board } = ctx;
  ctx.setLabel(st('intLabel'));
  const passport = ctx.passport();
  const doc = stringifyWithPointers(passport);
  const evidence = ctx.evidence();
  const owner = new Array(doc.lines.length).fill(null);
  for (const [pointer, id] of evidence.byPointer) { const r = doc.ranges.get(pointer); if (r) for (let l = r[0]; l <= r[1]; l++) owner[l] = id; }

  const boardPane = h('div', { class: 'int-board', 'aria-label': st('intBoard') });
  boardPane.innerHTML = ctx.renderSVG(board, { interactive: true, zones: false, title: false });
  const svg = boardPane.firstElementChild; svg.removeAttribute('width'); svg.removeAttribute('height');
  const context = h('div', { class: 'int-context', 'aria-live': 'polite' });
  const pre = h('pre', { class: 'int-json', id: 'intJson', tabindex: '0', 'aria-label': 'hardware.json' });
  const frag = document.createDocumentFragment();
  const lineEl = doc.lines.map((text, i) => { const s = document.createElement('span'); s.className = owner[i] ? 'jl own' : 'jl'; s.dataset.l = String(i); s.textContent = text + '\n'; frag.append(s); return s; });
  pre.append(frag);
  const md = h('pre', { class: 'int-md', hidden: true, tabindex: '0' });
  const pointerOut = h('p', { class: 'int-pointer', id: 'intPointer' });
  const tabs = h('div', { class: 'seg int-tabs', role: 'group', 'aria-label': st('intFiles') });
  let tab = 'hardware.json';
  const showTab = (name) => { tab = name; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.file === name)); pre.hidden = name !== 'hardware.json'; md.hidden = name === 'hardware.json'; if (name !== 'hardware.json') md.textContent = ctx.fileText(name); };
  for (const f of ['hardware.json', 'HARDWARE.md', 'AGENTS.md']) tabs.append(h('button', { type: 'button', dataset: { file: f }, text: f, 'aria-pressed': String(f === tab), onclick: () => showTab(f) }));
  const jump = (pointer) => { showTab('hardware.json'); highlight(pointer, st('ev.exact')); };
  const jumps = h('div', { class: 'st-row' }, ...[['intJumpSource', '/source'], ['intJumpLicence', '/source/license'], ['intJumpHash', '/source/sha256'], ['intJumpMissing', '/not_in_this_file'], ['intJumpConsent', '/consent']].map(([k, p]) => button(st(k), () => { store.clear('intelligence'); jump(p); }, { dataset: { pointer: p } })));
  const evidencePane = h('div', { class: 'int-evidence' }, tabs, pointerOut, pre, md);
  root.append(h('div', { class: 'int-grid' }, boardPane, context, evidencePane));

  let on = [];
  function highlight(pointer, statusText) {
    for (const e of on) e.classList.remove('on');
    on = [];
    const r = pointer != null ? doc.ranges.get(pointer) : null;
    if (!r) { pointerOut.textContent = pointer === null ? st('evNone') : st('intPick'); root.dataset.pointer = ''; return; }
    for (let l = r[0]; l <= r[1]; l++) { lineEl[l].classList.add('on'); on.push(lineEl[l]); }
    pointerOut.textContent = `hardware.json#${pointer}  ·  ${st('intLines', r[0] + 1, r[1] + 1)}  ·  ${statusText}`;
    root.dataset.pointer = pointer; root.dataset.line = String(r[0] + 1);
    const top = lineEl[r[0]].offsetTop - pre.offsetTop;
    pre.scrollTop = Math.max(0, top - 40);
  }
  function renderContext(e) {
    const kids = [];
    const group = (title, rows, cls) => { if (!rows.length) return; kids.push(h('h3', { class: 'int-h ' + cls, text: title })); const dl = h('dl', { class: 'insp-facts' }); for (const f of rows) { dl.append(h('dt', { text: st('f.' + f.field) }), h('dd', { text: f.value === null ? st('unknown') : String(f.value) })); if (f.note && cls !== 'observed') dl.append(h('dd', { class: 'note', text: f.note })); } kids.push(dl); };
    if (e) {
      const facts = provenance(e);
      kids.push(h('p', { class: 'insp-kind', text: st('kind.' + e.kind) }), h('h3', { class: 'insp-title', text: model.label(e.id) }));
      group(st('cls.observed'), facts.filter((f) => f.cls === 'observed'), 'observed');
      group(st('cls.computed'), facts.filter((f) => f.cls === 'computed'), 'computed');
      group(st('cls.unknown'), facts.filter((f) => f.cls === 'unknown'), 'unknown');
    } else {
      const s = passport.source;
      kids.push(h('p', { class: 'insp-kind', text: st('intBoardCtx') }), h('h3', { class: 'insp-title', text: passport.project.title }));
      group(st('cls.observed'), [{ field: 'file', value: s.file || st('unknown') }, { field: 'kicad_format_version', value: s.kicad_format_version || null }, { field: 'repository', value: s.repository || null }, { field: 'license', value: s.license ? `${s.license.name} (${s.license.stated_by})` : null, note: s.license_note }], 'observed');
      group(st('cls.computed'), [{ field: 'sha256', value: s.sha256 || null, note: st('intHashNote') }, { field: 'bytes', value: s.bytes }, { field: 'track_length_mm', value: passport.tracks.length_mm, note: passport.tracks.length_basis }], 'computed');
      group(st('cls.user'), [{ field: 'title', value: `${passport.project.title} (${passport.project.title_from})` }, { field: 'consent_public', value: passport.consent.public_listing }, { field: 'consent_training', value: passport.consent.ai_training }], 'user');
      kids.push(h('h3', { class: 'int-h unknown', text: st('intNotInFile') }));
      const ul = h('ul', { class: 'insp-limits' }); for (const line of passport.not_in_this_file) ul.append(h('li', { text: line })); kids.push(ul);
    }
    kids.push(jumps, h('p', { class: 'insp-sub', text: st('intExports') }), h('div', { class: 'st-row' }, ...FILES.map((f) => button(f, () => ctx.download(f === 'BOM.csv' ? `${ctx.slug(board.title)}-bom.csv` : f, ctx.fileText(f), MIME[f] || 'text/markdown'), { dataset: { dl: f } }))));
    context.replaceChildren(...kids);
  }
  function paint(s) {
    for (const x of svg.querySelectorAll('.hit.hl')) x.classList.remove('hl');
    const e = s.entityId ? model.get(s.entityId) : null;
    if (e && e.kind === 'component') { const hit = svg.querySelector(`.hit[data-fp="${e.index}"]`); if (hit) hit.classList.add('hl'); }
    renderContext(e);
    if (!e) { highlight(undefined); return; }
    const ev = evidence.byEntity.get(e.id);
    showTab('hardware.json');
    highlight(ev ? ev.pointer : null, st('ev.' + (ev ? ev.status : 'none')) + (ev && ev.note ? ` (${ev.note})` : ''));
  }
  svg.addEventListener('click', (e) => { const hit = e.target.closest && e.target.closest('.hit'); store.select(hit ? `component:${hit.dataset.fp}` : null, 'intelligence-board'); });
  pre.addEventListener('click', (e) => { const s = e.target.closest && e.target.closest('.jl'); if (!s) return; const id = owner[Number(s.dataset.l)]; if (id) store.select(id, 'intelligence-json'); else ctx.status(st('intNoEntity')); });
  const unsub = store.subscribe(paint);
  if (ctx.opts.focus && model.has(ctx.opts.focus)) store.select(ctx.opts.focus, 'intelligence');
  else if (ctx.opts.tour && !store.getState().entityId && model.components.length) store.select([...model.components].sort((a, b) => b.pads - a.pads)[0].id, 'tour');
  paint(store.getState());
  root.dataset.lines = String(doc.lines.length);
  return { dispose() { unsub(); } };
}
