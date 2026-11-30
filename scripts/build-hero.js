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
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = root + 'assets/hero/pico-ice.svg';
  writeFileSync(out, buildHero());
  console.log('wrote', out);
}
