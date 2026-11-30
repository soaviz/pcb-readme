#!/usr/bin/env node
// pcb-readme CLI: board.kicad_pcb -> board.svg, card.svg, BOARD.md, bom.csv
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { loadBoard, renderSVG, makeReadme, makeCard, bomCsv, makeCompare, summary } from '../src/core.js';

const HELP = `pcb-readme <board.kicad_pcb> [options]
pcb-readme compare <a.kicad_pcb> <b.kicad_pcb>

Options
  -o, --out <dir>     output folder (default: ./pcb-readme-out)
  --title <text>      board title (default: title block or file name)
  --link <url>        link for the "interactive view" badge
  --theme <name>      real | layers (default: real)
  --side <F|B>        front or back view (default: F)
  --json              print the board facts as JSON and write nothing
  -h, --help          show this help`;

const argv = process.argv.slice(2);
const opt = { out: 'pcb-readme-out', theme: 'real', side: 'F' };
const files = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-h' || a === '--help') { console.log(HELP); process.exit(0); }
  else if (a === '-o' || a === '--out') opt.out = argv[++i];
  else if (a === '--title') opt.title = argv[++i];
  else if (a === '--link') opt.link = argv[++i];
  else if (a === '--theme') opt.theme = argv[++i];
  else if (a === '--side') opt.side = argv[++i];
  else if (a === '--json') opt.json = true;
  else files.push(a);
}
const read = (p, title) => loadBoard(readFileSync(p, 'utf8'), { filename: basename(p), title });

try {
  if (files[0] === 'compare') {
    if (files.length !== 3) throw new Error('compare needs two board files');
    const a = read(files[1]), b = read(files[2]);
    console.log(makeCompare(a, b, { a: basename(files[1]), b: basename(files[2]) }));
  } else if (files.length === 1) {
    const b = read(files[0], opt.title);
    if (opt.json) { console.log(JSON.stringify({ title: b.title, ...b.stats, bom: b.bom }, null, 2)); process.exit(0); }
    const dir = resolve(opt.out);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'board.svg'), renderSVG(b, { theme: opt.theme, side: opt.side, width: 1200 }));
    writeFileSync(join(dir, 'card.svg'), makeCard(b, { theme: opt.theme }));
    writeFileSync(join(dir, 'BOARD.md'), makeReadme(b, { link: opt.link, image: 'board.svg' }));
    writeFileSync(join(dir, 'bom.csv'), bomCsv(b));
    console.log(`${b.title}: ${summary(b)}`);
    console.log(`Wrote board.svg, card.svg, BOARD.md and bom.csv to ${dir}`);
  } else {
    console.log(HELP);
    process.exit(files.length ? 1 : 0);
  }
} catch (e) {
  console.error('pcb-readme: ' + e.message);
  process.exit(1);
}
