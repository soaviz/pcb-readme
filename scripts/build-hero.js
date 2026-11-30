#!/usr/bin/env node
// Builds the landing-page hero drawing from the bundled sample board, with the same parser and renderer the
// app uses. Run after changing the renderer:  node scripts/build-hero.js
// test/viz.test.js fails if assets/hero/pico-ice.svg no longer matches this output.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadBoard, renderSVG } from '../src/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
export function buildHero() {
  const board = loadBoard(readFileSync(root + 'examples/pico-ice/pico-ice.kicad_pcb', 'utf8'), { filename: 'pico-ice.kicad_pcb' });
  // No zones and no reference text keep the file small. pathLength lets CSS draw each copper path as one stroke.
  return renderSVG(board, { zones: false, refs: false, title: false, css: false })
    .replace(/class="trk"/g, 'class="trk" pathLength="1"')
    .replace(/<path class="sub"/, '<path class="sub" pathLength="1"')
    .replace(/ data-layer="[^"]*"/g, '') // the hero is a picture; only the live viewer's layers are addressable
    .replace(' role="img" aria-label="pico-ice PCB"', '') + '\n';
}
// Data for the exploded hero: the same drawing split by layer, plus the extent and pad count of every
// front-side component. All of it comes from the parser; nothing is hand-placed.
export function buildHeroData() {
  const board = loadBoard(readFileSync(root + 'examples/pico-ice/pico-ice.kicad_pcb', 'utf8'), { filename: 'pico-ice.kicad_pcb' });
  const svg = renderSVG(board, { zones: false, refs: false, title: false, css: false }).replace(/class="trk"/g, 'class="trk" pathLength="1"');
  const body = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  const first = body.indexOf('<g class="lay ');
  const groups = {};
  for (const part of body.slice(first).split(/(?=<g class="lay )/)) { const m = part.match(/^<g class="lay [^"]*" data-layer="([^"]*)"/); if (m) groups[m[1]] = part.replace(/ data-layer="[^"]*"/, ''); }   // keyed by layer here; only the live viewer's layers are addressable in the page
  const R = (v) => Math.round(v * 1000) / 1000;
  const components = [];
  for (const fp of board.footprints) {
    if (!fp.pads.length || fp.side !== 'F') continue;
    const t = (-(fp.rot || 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of fp.pads) { const x = fp.x + p.x * c - p.y * s, y = fp.y + p.x * s + p.y * c, m = Math.max(p.w, p.h) / 2; x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); }
    components.push({ ref: fp.ref, pads: fp.pads.length, box: [x0, y0, x1, y1].map(R) });
  }
  return JSON.stringify({
    source: 'examples/pico-ice/pico-ice.kicad_pcb', title: board.title, bbox: board.bbox.map(R), copper: board.copper,
    outline: body.slice(0, first).replace(/<path class="sub"/, '<path class="sub" pathLength="1"'), groups, components,
  }) + '\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = root + 'assets/hero/pico-ice.svg';
  writeFileSync(out, buildHero());
  writeFileSync(root + 'assets/hero/pico-ice.hero.json', buildHeroData());
  console.log('wrote', out, 'and pico-ice.hero.json');
}
