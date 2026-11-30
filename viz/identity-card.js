// Hardware Identity Card: one SVG, the proportions of an ID card, filled only with values read from the board file.
// The bar strip at the bottom is the SHA-256 of the file, one bar per set bit. It is data, not decoration.
import { renderSVG, svgCss, VERSION } from '../src/core.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cut = (t, max) => (t.length > max ? t.slice(0, max - 1) + '…' : t);
const n = (v) => Number(v).toLocaleString('en-US');

export const IDENTITY_LABELS = {
  heading: 'Hardware identity', size: 'Size', layers: 'Copper layers', parts: 'Components', nets: 'Nets', vias: 'Vias', track: 'Track length',
  source: 'Source', licence: 'Licence', local: 'Local file', notDeclared: 'not declared',
  hash: 'SHA-256 of the board file', noHash: 'File hash not available in this browser context',
  footer: (date) => `Read from the board file on ${date}. No value is inferred.`,
};

export const IDENTITY_SIZE = { w: 1012, h: 638 };

// Bits of the hash, most significant first. 64 hex characters give 256 modules.
export function hashBits(hex) {
  const bits = [];
  for (const ch of String(hex || '').toLowerCase()) {
    const v = parseInt(ch, 16);
    if (Number.isNaN(v)) return [];
    for (let i = 3; i >= 0; i--) bits.push((v >> i) & 1);
  }
  return bits;
}

export function makeIdentityCard(board, o = {}) {
  const L = { ...IDENTITY_LABELS, ...(o.labels || {}) };
  const { w: W, h: H } = IDENTITY_SIZE;
  const s = board.stats;
  const so = o.source || {};
  const d = new Date();
  const date = o.date || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // the reader's local date
  const [x0, y0, x1, y1] = board.bbox;
  const m = 1.5;
  const vb = [x0 - m, y0 - m, x1 - x0 + m * 2, y1 - y0 + m * 2].map((v) => Math.round(v * 1000) / 1000).join(' ');
  const inner = renderSVG(board, { theme: 'real', css: false, title: false, refs: false, zones: false }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

  const pad = 44, boardW = 300, top = 44, stripY = 506;
  const tx = pad + boardW + 48;
  const field = (x, y, label, value, unit = '') => `<text x="${x}" y="${y}" class="k">${esc(label)}</text><text x="${x}" y="${y + 40}" class="v">${esc(value)}${unit ? `<tspan class="u" dx="6">${esc(unit)}</tspan>` : ''}</text>`;
  const col = 196, r1 = 196, r2 = 286;
  const repo = so.repository ? so.repository.replace(/^https:\/\/github\.com\//, '') : so.url || '';
  const sourceText = repo ? cut(repo, 46) : L.local;
  const licText = so.license && so.license.name ? cut(so.license.name, 46) : L.notDeclared;

  const bits = hashBits(o.sha256);
  const mod = (W - pad * 2) / 256;
  let bars = '';
  if (bits.length === 256) {
    let run = 0;
    for (let i = 0; i <= 256; i++) {
      if (bits[i]) run++;
      else if (run) { bars += `<rect x="${(pad + (i - run) * mod).toFixed(2)}" y="${stripY}" width="${(run * mod - 0.6).toFixed(2)}" height="46"/>`; run = 0; }
    }
  }
  const hashLine = bits.length === 256
    ? `<g class="bars">${bars}</g><text x="${pad}" y="${stripY + 70}" class="h">${esc(L.hash)}  ${esc(o.sha256)}</text>`
    : `<text x="${pad}" y="${stripY + 30}" class="h">${esc(L.noHash)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(L.heading)}: ${esc(board.title)}">
<style>${svgCss('real')}
.idbg{fill:#050a08}.idpanel{fill:#111815;stroke:#23936a;stroke-opacity:.55;stroke-width:1.5}.well{fill:#050a08}
.hd{font:600 17px "Archivo",system-ui,-apple-system,"Segoe UI","Apple SD Gothic Neo","Malgun Gothic",sans-serif;fill:#23936a;letter-spacing:.02em}
.ver{font:500 15px "Archivo",system-ui,-apple-system,"Segoe UI",sans-serif;fill:#8fa398}
.t{font:600 44px "Archivo",system-ui,-apple-system,"Segoe UI","Apple SD Gothic Neo","Malgun Gothic",sans-serif;fill:#eef3ee;letter-spacing:-.01em}
.k{font:500 15px "Archivo",system-ui,-apple-system,"Segoe UI","Apple SD Gothic Neo","Malgun Gothic",sans-serif;fill:#8fa398}
.v{font:600 30px "Archivo",system-ui,-apple-system,"Segoe UI",sans-serif;fill:#e2bd62;font-variant-numeric:tabular-nums}
.u{font-size:16px;font-weight:500;fill:#8fa398}
.s{font:500 16px "Archivo",system-ui,-apple-system,"Segoe UI","Apple SD Gothic Neo","Malgun Gothic",sans-serif;fill:#eef3ee}
.s .k2{fill:#8fa398}
.h{font:500 12.5px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:#8fa398}
.bars rect{fill:#e2bd62}.rule{stroke:#1f2b25;stroke-width:1}</style>
<rect class="idbg" width="${W}" height="${H}"/>
<rect class="idpanel" x="14" y="14" width="${W - 28}" height="${H - 28}" rx="34"/>
<rect class="well" x="${pad}" y="${top}" width="${boardW}" height="${stripY - top - 30}" rx="14"/>
<svg x="${pad + 14}" y="${top + 14}" width="${boardW - 28}" height="${stripY - top - 58}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" class="pcb theme-real side-F">${inner}</svg>
<text x="${tx}" y="${top + 22}" class="hd">${esc(L.heading)}</text>
<text x="${W - pad}" y="${top + 22}" class="ver" text-anchor="end">pcb-readme ${VERSION}</text>
<text x="${tx}" y="${top + 92}" class="t">${esc(cut(board.title, 22))}</text>
<line class="rule" x1="${tx}" y1="${top + 118}" x2="${W - pad}" y2="${top + 118}"/>
${field(tx, r1, L.size, `${s.width} × ${s.height}`, 'mm')}${field(tx + col, r1, L.layers, String(s.layers))}${field(tx + col * 2, r1, L.parts, n(s.components))}
${field(tx, r2, L.nets, n(s.nets))}${field(tx + col, r2, L.vias, n(s.vias))}${field(tx + col * 2, r2, L.track, n(s.trackLength), 'mm')}
<line class="rule" x1="${tx}" y1="${r2 + 66}" x2="${W - pad}" y2="${r2 + 66}"/>
<text x="${tx}" y="${r2 + 98}" class="s"><tspan class="k2">${esc(L.source)}  </tspan>${esc(sourceText)}</text>
<text x="${tx}" y="${r2 + 126}" class="s"><tspan class="k2">${esc(L.licence)}  </tspan>${esc(licText)}</text>
<text x="${tx}" y="${r2 + 160}" class="h">${esc(L.footer(date))}</text>
${hashLine}
</svg>`;
}
