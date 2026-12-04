// Circuit DNA: a picture computed from the board. The same file, settings and algorithm version always give
// the same SVG. It is data art: not a security identifier, not a measurement, not a heat or current map.
//
// Encoding (ALGORITHM_VERSION 1):
//   rings        one per copper layer, outermost = first layer in the file
//   ring arc     sweep = that layer's track length / the longest layer's track length
//   ring dashes  dash count = that layer's track piece count (capped at 360)
//   nodes        one per component, at the angle and relative distance of its position from the board centre;
//                radius grows with its pad count
//   points       one per via, at the angle and relative distance of its position from the board centre
//   variation    optional styling only: start angle of each ring, from a generator seeded by the file hash
import { seededRandom, hashString } from './topology.js';

export const ALGORITHM_VERSION = 1;
export const DNA_SIZES = { landscape: [1920, 1080], portrait: [1080, 1350], link: [1200, 627] };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const F = (v) => (Math.round(v * 100) / 100).toString();

export const seedFromHash = (hex) => (hex && /^[0-9a-f]{8}/i.test(hex) ? parseInt(hex.slice(0, 8), 16) >>> 0 : 0);

export function dnaParams(board) {
  const [x0, y0, x1, y1] = board.bbox;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, half = Math.max(1e-6, Math.hypot(x1 - x0, y1 - y0) / 2);
  const layers = board.copper.map((name) => { const p = board.perLayer.get(name) || { segments: 0, length: 0 }; return { name, pieces: p.segments, length: p.length }; });
  const polar = (x, y) => ({ a: Math.atan2(y - cy, x - cx), r: Math.min(1, Math.hypot(x - cx, y - cy) / half) });
  return {
    layers, maxLength: Math.max(1e-6, ...layers.map((l) => l.length)),
    components: board.footprints.filter((fp) => fp.pads.length).map((fp) => ({ ...polar(fp.x, fp.y), pads: fp.pads.length })),
    vias: board.vias.map((v) => polar(v.x, v.y)),
    counts: { layers: layers.length, components: board.footprints.filter((fp) => fp.pads.length).length, vias: board.vias.length, pads: board.stats.pads },
  };
}

// o: { hash, size: 'landscape'|'portrait'|'link' or [w, h], variation: 0..1, title, source, license, labels }
export function makeDna(board, o = {}) {
  const [W, H] = Array.isArray(o.size) ? o.size : DNA_SIZES[o.size || 'landscape'];
  const variation = Math.max(0, Math.min(1, Number(o.variation) || 0));
  const p = dnaParams(board);
  const seed = seedFromHash(o.hash) || hashString(`${board.title}|${p.counts.components}|${p.counts.vias}`);
  const rnd = seededRandom(seed);
  const L = { caption: 'Circuit DNA', method: 'Computed from the board file. Data art, not a measurement.', ...(o.labels || {}) };
  const portrait = H > W;
  const cx = W / 2, cy = portrait ? H * 0.43 : H * 0.47;
  const Rmax = Math.min(W, portrait ? H * 0.72 : H * 0.8) * 0.44;
  const n = Math.max(1, p.layers.length);
  const ringGap = Math.min(Rmax * 0.16, (Rmax * 0.5) / n);
  const inner = Rmax - ringGap * n;
  const out = [];
  p.layers.forEach((l, i) => {
    const r = Rmax - i * ringGap;
    const sweep = Math.max(0.02, l.length / p.maxLength) * Math.PI * 2 * 0.999;
    const start = -Math.PI / 2 + (variation ? (rnd() - 0.5) * Math.PI * 2 * variation : 0);
    const dashes = Math.max(1, Math.min(360, l.pieces));
    const arcLen = sweep * r, dash = arcLen / dashes;
    const x0 = cx + r * Math.cos(start), y0 = cy + r * Math.sin(start), x1 = cx + r * Math.cos(start + sweep), y1 = cy + r * Math.sin(start + sweep);
    out.push(`<circle class="track" cx="${F(cx)}" cy="${F(cy)}" r="${F(r)}"/>`);
    out.push(`<path class="ring ring${i % 3}" data-layer="${esc(l.name)}" d="M${F(x0)} ${F(y0)}A${F(r)} ${F(r)} 0 ${sweep > Math.PI ? 1 : 0} 1 ${F(x1)} ${F(y1)}" stroke-dasharray="${F(dash * 0.62)} ${F(dash * 0.38)}"/>`);
  });
  const field = Math.max(20, inner - ringGap * 0.4);
  const vias = p.vias.map((v) => `<circle cx="${F(cx + Math.cos(v.a) * v.r * field)}" cy="${F(cy + Math.sin(v.a) * v.r * field)}" r="${F(Math.max(1.2, field * 0.006))}"/>`).join('');
  const maxPads = Math.max(1, ...p.components.map((c) => c.pads));
  const comps = [...p.components].sort((a, b) => b.pads - a.pads).map((c) => {
    const x = cx + Math.cos(c.a) * c.r * field, y = cy + Math.sin(c.a) * c.r * field;
    const r = Math.max(2, field * (0.012 + 0.075 * Math.sqrt(c.pads / maxPads)));
    return `<circle class="${c.pads >= maxPads * 0.3 ? 'big' : 'small'}" cx="${F(x)}" cy="${F(y)}" r="${F(r)}"/><line x1="${F(cx)}" y1="${F(cy)}" x2="${F(x)}" y2="${F(y)}"/>`;
  }).join('');
  const k = Math.min(W, H) / 1080;
  const meta = {
    generator: 'pcb-readme circuit-dna', algorithm_version: ALGORITHM_VERSION, seed, variation, size: [W, H],
    source: { title: board.title, sha256: o.hash || null, repository: (o.source && o.source.repository) || null, license: (o.source && o.source.license && o.source.license.name) || null },
    encoding: { rings: 'copper layers', ring_sweep: 'layer track length / longest layer', ring_dashes: 'layer track piece count', nodes: 'components: position angle and distance, size by pad count', points: 'vias: position angle and distance' },
    counts: p.counts, note: 'Data art. Not a security identifier, an electrical measurement, or a heat or current map.',
  };
  const credit = [board.title, meta.source.repository ? meta.source.repository.replace(/^https:\/\/github\.com\//, '') : null, meta.source.license].filter(Boolean).join(', ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(L.caption)}: ${esc(board.title)}">
<metadata>${esc(JSON.stringify(meta))}</metadata>
<style>.bg{fill:#050a08}.track{fill:none;stroke:#14201a;stroke-width:${F(1.2 * k)}}
.ring{fill:none;stroke-linecap:butt;stroke-width:${F(Math.max(3, ringGap * 0.34))}}.ring0{stroke:#23936a}.ring1{stroke:#e2bd62}.ring2{stroke:#2c7f8f}
.vias circle{fill:#eef3ee;fill-opacity:.55}
.comps line{stroke:#23936a;stroke-opacity:.16;stroke-width:${F(k)}}.comps circle{fill:#e2bd62;fill-opacity:.2;stroke:#e2bd62;stroke-width:${F(1.4 * k)}}.comps .big{fill-opacity:.42}
.t{font:500 ${F(34 * k)}px "Archivo",system-ui,-apple-system,"Segoe UI","Apple SD Gothic Neo","Malgun Gothic",sans-serif;fill:#eef3ee}
.s{font:400 ${F(19 * k)}px "Archivo",system-ui,-apple-system,"Segoe UI","Apple SD Gothic Neo","Malgun Gothic",sans-serif;fill:#93a59b}</style>
<rect class="bg" width="${W}" height="${H}"/>
<g class="rings">${out.join('')}</g>
<g class="comps">${comps}</g>
<g class="vias">${vias}</g>
<text class="t" x="${F(60 * k)}" y="${F(H - 92 * k)}">${esc(L.caption)} · ${esc(credit || board.title)}</text>
<text class="s" x="${F(60 * k)}" y="${F(H - 56 * k)}">${esc(L.method)} v${ALGORITHM_VERSION}, seed ${seed}, variation ${variation}${o.hash ? `, SHA-256 ${esc(o.hash.slice(0, 16))}` : ''}</text>
</svg>
`;
}
