// Compare: the loaded board and any number of other candidate boards, read in this browser.
// Built on src/review/compare.js (figures and differences) and src/review/overlay.js (the drawing).
import { loadBoard } from '../../src/index.js';
import { compareCandidates, comparisonJson, comparisonMarkdown, candidateSource } from '../../src/review/compare.js';
import { overlayFor } from '../../src/review/overlay.js';

let seq = 0;
export function addCandidate(ws, text, file) {
  const board = loadBoard(text, { filename: file });
  ws.candidates.push({ key: ++seq, text, file, label: file, board, source: candidateSource(text, { file, label: file }) });
}

export function render({ h, button, t, badge, state, ws, board, text, download, toast, num, slug, rerender }) {
  const all = [{ key: 0, text, file: (state.source && state.source.file) || board.title, label: (state.source && state.source.file) || board.title, board, source: candidateSource(text || '', { file: (state.source && state.source.file) || null, label: board.title, url: (state.source && state.source.url) || null }) }, ...ws.candidates];
  if (ws.baseline >= all.length) ws.baseline = 0;

  const input = h('input', { type: 'file', id: 'wsCmpFile', class: 'vh', accept: '.kicad_pcb,.brd', multiple: true });
  input.addEventListener('change', async () => {
    for (const f of input.files) {
      try { addCandidate(ws, await f.text(), f.name); } catch { toast(`${f.name}: ${t('cmpFailed')}`, true); }
    }
    rerender();
  });
  const adders = h('div', { class: 'ws-actions' }, h('label', { class: 'filebtn', for: 'wsCmpFile' }, input, h('span', { text: t('cmpAdd') })));
  const vs = state.sample && state.sample.vs;
  if (vs && !ws.candidates.some((c) => c.file === vs.title)) {
    adders.append(button(t('cmpBundled', vs.title), async () => {
      try { const res = await fetch(vs.file); if (!res.ok) throw new Error(res.status); addCandidate(ws, await res.text(), vs.title); rerender(); } catch { toast(t('cmpFailed'), true); }
    }, { id: 'wsCmpBundled' }));
  }

  const list = h('ol', { class: 'ws-cands', id: 'wsCands' }, ...all.map((c, i) => h('li', {},
    h('label', { class: 'ws-radio' }, h('input', { type: 'radio', name: 'wsBaseline', value: String(i), checked: i === ws.baseline, onchange: () => { ws.baseline = i; ws.overlayTo = null; rerender(); } }), h('span', { text: t('cmpBaseline') })),
    h('b', { text: String.fromCharCode(65 + i) }), h('span', { class: 'ws-cand-name', text: c.label }),
    h('code', { class: 'ws-hash', title: c.source.sha256, text: c.source.sha256.slice(0, 12) + '…' }),
    i > 0 ? button(t('cmpRemove'), () => { ws.candidates = ws.candidates.filter((x) => x.key !== c.key); if (ws.baseline >= ws.candidates.length + 1) ws.baseline = 0; ws.overlayTo = null; rerender(); }, { class: 'ghost small' }) : null)));

  const out = h('div', { class: 'ws-stack' },
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsCmpCands' }, h('h3', { id: 'wsCmpCands', text: t('cmpCandidates') }), list, adders));
  if (all.length < 2) { out.append(h('p', { class: 'ws-note', id: 'wsCmpNeed', text: t('cmpNeed') })); return out; }

  const doc = compareCandidates(all.map((c) => ({ board: c.board, source: c.source, label: c.label })), { baseline: ws.baseline });
  const C = doc.candidates;
  // figures
  const fmt = (v, unit) => (v === null || v === undefined ? t('notRecorded') : typeof v === 'number' ? num(v) + (unit ? ' ' + unit : '') : String(v));
  const figTable = h('table', { class: 'ws-table', id: 'wsCmpFigures' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: t('cmpFigure') }), h('th', { scope: 'col', text: t('cmpClass') }), ...C.map((c) => h('th', { scope: 'col', class: 'num', title: c.label, text: c.id })))),
    h('tbody', {}, ...doc.metric_definitions.map((m) => h('tr', { dataset: { metric: m.key } }, h('th', { scope: 'row', title: m.method, text: m.label }), h('td', {}, badge(m.class)), ...C.map((c) => h('td', { class: 'num', text: fmt(c.metrics[m.key], m.unit) }))))));

  // differences, one block per non-baseline candidate
  const diffs = doc.diffs.map((d) => {
    const changed = d.components.changed.slice(0, 50).map((ch) => {
      const x = ch.changes, parts = [];
      if (x.reference) parts.push(`${x.reference.from} → ${x.reference.to}`);
      if (x.value) parts.push(`"${x.value.from ?? ''}" → "${x.value.to ?? ''}"`);
      if (x.footprint) parts.push(`${x.footprint.from} → ${x.footprint.to}`);
      if (x.moved) parts.push(`Δ ${x.moved.distance_mm} mm`);
      if (x.rotated) parts.push(`${x.rotated.from_deg}° → ${x.rotated.to_deg}°`);
      if (x.side) parts.push(`${x.side.from} → ${x.side.to}`);
      if (x.pad_nets) parts.push(x.pad_nets.slice(0, 4).map((p) => `${p.pad}: ${p.from ?? t('absent')} → ${p.to ?? t('absent')}`).join('; ') + (x.pad_nets.length > 4 ? ' …' : ''));
      return h('tr', {}, h('th', { scope: 'row', text: ch.ref || '?' }), h('td', { text: parts.join(' · ') }));
    });
    const ab = (v, unit) => (v === null ? t('absent') : fmt(v, unit));
    const netRows = d.routing.nets.slice(0, 50).map((n) => h('tr', {}, h('th', { scope: 'row', text: n.name }),
      h('td', { class: 'num', text: `${ab(n.routed_length_mm.from, 'mm')} → ${ab(n.routed_length_mm.to, 'mm')}` }),
      h('td', { text: `${n.copper.from ? t('copper.' + n.copper.from) : t('absent')} → ${n.copper.to ? t('copper.' + n.copper.to) : t('absent')}` }),
      h('td', { class: 'num', text: `${ab(n.estimate_mm.from, 'mm')} → ${ab(n.estimate_mm.to, 'mm')}` })));
    return h('section', { class: 'ws-card ws-diff', dataset: { diff: `${d.from}-${d.to}` }, 'aria-label': `${d.from} → ${d.to}` },
      h('h3', { text: `${d.from} → ${d.to}` }),
      h('p', { class: 'ws-diffline', dataset: { part: 'components' }, text: t('cmpComponents', d.components) }),
      h('p', { class: 'ws-diffline', dataset: { part: 'nets' }, text: t('cmpNets', d.nets) }),
      h('p', { class: 'ws-diffline', dataset: { part: 'tracks' }, text: t('cmpTracks', d.routing.tracks, d.routing.vias) }),
      changed.length ? h('details', { open: true }, h('summary', { text: `${t('cmpChanged')} (${d.components.changed.length})` }), h('div', { class: 'ws-scroll short' }, h('table', { class: 'ws-table' }, h('tbody', {}, ...changed)))) : null,
      netRows.length ? h('details', {}, h('summary', { text: `${t('cmpNetRouting')} (${d.routing.nets.length})` }),
        h('div', { class: 'ws-scroll short' }, h('table', { class: 'ws-table' }, h('thead', {}, h('tr', {}, h('th', { text: t('netName') }), h('th', {}, t('routedLen'), ' ', badge('measured')), h('th', {}, t('copper'), ' ', badge('measured')), h('th', {}, t('estimateLen'), ' ', badge('estimate')))), h('tbody', {}, ...netRows)))) : null);
  });

  // overlay of the baseline with one other candidate
  const others = doc.diffs.map((d) => d.to);
  if (!others.includes(ws.overlayTo)) ws.overlayTo = others[0];
  const sel = h('select', { id: 'wsOverlaySel', 'aria-label': t('cmpOverlayOf'), onchange: (e) => { ws.overlayTo = e.target.value; rerender(); } }, ...others.map((id) => h('option', { value: id, selected: id === ws.overlayTo, text: `${doc.baseline} → ${id}` })));
  const svg = overlayFor(doc, ws.overlayTo, { width: 900 });
  const fig = h('figure', { class: 'ws-overlay', id: 'wsOverlay' });
  fig.innerHTML = svg; // generated here from parsed numbers; every text in it is escaped by overlaySvg
  const name = slug(board.title);
  const exportsRow = h('div', { class: 'ws-actions', id: 'wsCmpExports' },
    button(t('cmpJson'), () => download(`${name}-comparison.json`, comparisonJson(doc), 'application/json'), { id: 'wsCmpJson' }),
    button(t('cmpMd'), () => download(`${name}-COMPARISON.md`, comparisonMarkdown(doc), 'text/markdown'), { id: 'wsCmpMd' }),
    button(t('cmpSvg'), () => download(`${name}-overlay-${doc.baseline}-${ws.overlayTo}.svg`, svg, 'image/svg+xml'), { id: 'wsCmpSvg' }));

  out.append(
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsCmpFig' }, h('h3', { id: 'wsCmpFig', text: t('cmpFigures') }), h('div', { class: 'ws-scroll' }, figTable)),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsCmpOv' }, h('h3', { id: 'wsCmpOv', text: t('cmpOverlay') }), h('div', { class: 'ws-row' }, sel), fig),
    ...diffs,
    h('p', { class: 'ws-note', text: t('cmpLimits') }),
    exportsRow,
  );
  return out;
}
