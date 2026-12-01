// Before/after overlay of two board files as one SVG. Drawn only from what the files contain: outline,
// track centre lines, vias and component pad extents. Colour is never the only signal: the earlier file is
// drawn dashed, the later one solid, and every class has its own legend entry.
import { componentBox } from '../../viz/GeometryAdapter.js';
import { tessellateArc } from '../intelligence/revision-diff.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = (v) => Math.round(v * 1000) / 1000;

export const OVERLAY_COLOURS = { same: '#5b6b63', before: '#e2bd62', after: '#4cc3ff', outlineBefore: '#e2bd62', outlineAfter: '#eef3ee', bg: '#050a08' };

function edgesPath(board, off) {
  const d = [];
  const P = (p) => `${n(p[0] + off[0])} ${n(p[1] + off[1])}`;
  for (const g of board.edges || []) {
    if (g.t === 'line') d.push(`M${P(g.a)}L${P(g.b)}`);
    else if (g.t === 'rect') d.push(`M${P(g.a)}L${P([g.b[0], g.a[1]])}L${P(g.b)}L${P([g.a[0], g.b[1]])}Z`);
    else if (g.t === 'arc') { const pts = tessellateArc(g, 0.05); d.push('M' + pts.map(P).join('L')); }
    else if (g.t === 'circle') d.push(`M${n(g.c[0] + off[0] - g.r)} ${n(g.c[1] + off[1])}a${n(g.r)} ${n(g.r)} 0 1 0 ${n(2 * g.r)} 0a${n(g.r)} ${n(g.r)} 0 1 0 ${n(-2 * g.r)} 0`);
    else if (g.t === 'poly') d.push('M' + g.pts.map(P).join('L') + 'Z');
  }
  return d.join('');
}

const piecePath = (s, off) => {
  const P = (p) => `${n(p[0] + off[0])} ${n(p[1] + off[1])}`;
  return s.kind === 'arc' ? 'M' + tessellateArc(s, 0.02).map(P).join('L') : `M${P(s.a)}L${P(s.b)}`;
};

/**
 * @param before, after  boards from loadBoard()
 * @param diff           result of diffBoards() (it carries the track comparison and the component pairs)
 * @param o              { width, labels: { before, after }, layers: [names] | null }
 */
export function overlaySvg(before, after, diff, o = {}) {
  const td = diff._trackDiff;
  if (!td) throw new Error('The overlay needs the diff object from diffBoards(), not its exported JSON.');
  const off = diff.alignment.offset_mm;
  const keep = (s) => !o.layers || o.layers.includes(s.layer);
  const bx = [Math.min(before.bbox[0] + off[0], after.bbox[0]), Math.min(before.bbox[1] + off[1], after.bbox[1]), Math.max(before.bbox[2] + off[0], after.bbox[2]), Math.max(before.bbox[3] + off[1], after.bbox[3])];
  const labels = o.labels || { before: 'before', after: 'after' };
  // The legend is four stacked lines under the board, in a size taken from the board, and the drawing is made
  // wide enough for the longest line, so a narrow board does not crush it.
  const span = Math.max(bx[2] - bx[0], bx[3] - bx[1]);
  const pad = Math.max(1, span * 0.04), fs = Math.max(0.6, span * 0.022);
  const note = `Drawn from the files. Alignment: ${diff.alignment.mode}. Not a design rule check.`;
  const texts = [`only in ${labels.before}`, `only in ${labels.after}`, 'in both', note];
  const textW = Math.max(...texts.map((x, i) => (i < 3 ? 3 * fs : 0) + x.length * fs * (i < 3 ? 0.62 : 0.5)));
  const legendH = fs * 6.4;
  const vbW = Math.max(bx[2] - bx[0] + 2 * pad, textW + 2 * pad);
  const vb = [bx[0] - pad - (vbW - (bx[2] - bx[0] + 2 * pad)) / 2, bx[1] - pad, vbW, bx[3] - bx[1] + 2 * pad + legendH];
  const W = o.width || 1200, H = Math.round((W * vb[3]) / vb[2]);
  const C = OVERLAY_COLOURS;
  const sw = Math.max(0.08, vb[2] / 600);
  const layerOf = (list, idx) => idx.filter((k) => keep(list[k]));
  const group = (list, idx, offset, colour, dash, cls) => {
    const parts = layerOf(list, idx).map((k) => { const s = list[k]; return `<path d="${piecePath(s, offset)}" stroke-width="${n(Math.max(s.w, sw))}"/>`; });
    return parts.length ? `<g class="${cls}" fill="none" stroke="${colour}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}>${parts.join('')}</g>` : '';
  };
  const same = group(td.after, td.unchanged, [0, 0], C.same, '', 'ov-same');
  const gone = group(td.before, td.removed, off, C.before, `${n(sw * 6)} ${n(sw * 4)}`, 'ov-before');
  const added = group(td.after, td.added, [0, 0], C.after, '', 'ov-after');
  const via = (v, offset, colour, dashed, cls) => `<circle class="${cls}" cx="${n(v.x + offset[0])}" cy="${n(v.y + offset[1])}" r="${n(Math.max(v.size / 2, sw * 2))}" fill="none" stroke="${colour}" stroke-width="${n(sw * 1.5)}"${dashed ? ` stroke-dasharray="${n(sw * 2)} ${n(sw * 2)}"` : ''}/>`;
  const vias = [
    ...diff.routing.vias.removed.map((v) => via({ x: v.x_mm, y: v.y_mm, size: v.diameter_mm }, off, C.before, true, 'ov-via-before')),
    ...diff.routing.vias.added.map((v) => via({ x: v.x_mm, y: v.y_mm, size: v.diameter_mm }, [0, 0], C.after, false, 'ov-via-after')),
  ].join('');
  // Components that changed: the earlier extent dashed, the later one solid, a line between their centres.
  const comps = [];
  const box = (fp, offset, colour, dashed, cls, label) => {
    const b = componentBox(fp);
    return `<rect class="${cls}" x="${n(b.x0 + offset[0])}" y="${n(b.y0 + offset[1])}" width="${n(Math.max(b.w, sw))}" height="${n(Math.max(b.h, sw))}" fill="none" stroke="${colour}" stroke-width="${n(sw * 1.2)}"${dashed ? ` stroke-dasharray="${n(sw * 3)} ${n(sw * 2)}"` : ''}>${label ? `<title>${esc(label)}</title>` : ''}</rect>`;
  };
  for (const ch of diff.components.changed) {
    if (!ch.changes.moved && !ch.changes.rotated && !ch.changes.side && !ch.changes.footprint) continue;
    const a = before.footprints[ch.before_index], b = after.footprints[ch.after_index];
    const ba = componentBox(a), bb = componentBox(b);
    comps.push(box(a, off, C.before, true, 'ov-comp-before', `${ch.ref} before`), box(b, [0, 0], C.after, false, 'ov-comp-after', `${ch.ref} after`));
    if (ch.changes.moved) comps.push(`<line class="ov-move" x1="${n(ba.cx + off[0])}" y1="${n(ba.cy + off[1])}" x2="${n(bb.cx)}" y2="${n(bb.cy)}" stroke="${C.after}" stroke-width="${n(sw)}" marker-end="url(#ov-arrow)"/>`);
  }
  for (const c of diff.components.removed) comps.push(box(before.footprints[c.index], off, C.before, true, 'ov-comp-removed', `${c.ref || '?'} removed`));
  for (const c of diff.components.added) comps.push(box(after.footprints[c.index], [0, 0], C.after, false, 'ov-comp-added', `${c.ref || '?'} added`));

  const lx = vb[0] + pad, ly0 = bx[3] + pad + fs * 1.3, step = fs * 1.45;
  const key = (i, colour, dash) => `<line x1="${n(lx)}" y1="${n(ly0 + i * step - fs * 0.35)}" x2="${n(lx + fs * 2.2)}" y2="${n(ly0 + i * step - fs * 0.35)}" stroke="${colour}" stroke-width="${n(fs * 0.25)}"${dash ? ` stroke-dasharray="${n(fs * 0.5)} ${n(fs * 0.3)}"` : ''}/><text x="${n(lx + fs * 3)}" y="${n(ly0 + i * step)}">${esc(texts[i])}</text>`;
  const legend = [
    `<g class="ov-legend" font-family="ui-monospace, Menlo, monospace" font-size="${n(fs)}" fill="${C.outlineAfter}">`,
    key(0, C.before, true), key(1, C.after, false), key(2, C.same, false),
    `<text x="${n(lx)}" y="${n(ly0 + 3 * step)}" fill="#93a59b" font-size="${n(fs * 0.8)}">${esc(note)}</text>`,
    '</g>',
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(n).join(' ')}" width="${W}" height="${H}" role="img" aria-label="${esc(`Overlay of ${labels.before} and ${labels.after}`)}">
<title>${esc(`${labels.before} → ${labels.after}`)}</title>
<defs><marker id="ov-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.after}"/></marker></defs>
<rect x="${n(vb[0])}" y="${n(vb[1])}" width="${n(vb[2])}" height="${n(vb[3])}" fill="${C.bg}"/>
<path class="ov-outline-before" d="${edgesPath(before, off)}" fill="none" stroke="${C.outlineBefore}" stroke-width="${n(sw)}" stroke-dasharray="${n(sw * 4)} ${n(sw * 3)}"/>
<path class="ov-outline-after" d="${edgesPath(after, [0, 0])}" fill="none" stroke="${C.outlineAfter}" stroke-width="${n(sw)}"/>
${same}${gone}${added}${vias}${comps.join('')}
${legend}
</svg>
`;
}

// The overlay of the baseline and one other candidate of a comparison made by compareCandidates().
export function overlayFor(doc, toId, o = {}) {
  const k = doc._internal.diffs.findIndex((d) => d.to === toId);
  if (k < 0) throw new Error(`No comparison to candidate ${toId}.`);
  const from = doc._internal.prepared.find((p) => p.id === doc.baseline), to = doc._internal.prepared.find((p) => p.id === toId);
  return overlaySvg(from.board, to.board, doc._internal.diffs[k], { labels: { before: `${from.id} ${from.label}`, after: `${to.id} ${to.label}` }, ...o });
}
