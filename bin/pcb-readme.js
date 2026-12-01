#!/usr/bin/env node
// pcb-readme CLI: board.kicad_pcb -> hardware.json, HARDWARE.md, AGENTS.md, BOARD.md, bom.csv, board.svg, card.svg
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { loadBoard, renderSVG, makeReadme, makeCard, bomCsv, makeCompare, summary, makePassport, passportJson, makeHardwareMd, makeAgentsMd, CARD_PRESETS } from '../src/index.js';

const HELP = `pcb-readme <board.kicad_pcb> [options]
pcb-readme compare <a.kicad_pcb> <b.kicad_pcb>

Options
  -o, --out <dir>     output folder (default: ./pcb-readme-out)
  --title <text>      board title (default: title block or file name)
  --link <url>        link for the "interactive view" badge
  --repo <url>        repository the board comes from (recorded in hardware.json)
  --source-url <url>  URL of the board file (recorded in hardware.json)
  --license <name>    licence of the design, as its owner states it
  --card <preset>     og | github | x | linkedin | threads (default: og)
  --theme <name>      real | layers (default: real)
  --side <F|B>        front or back view (default: F)
  --json              print the board facts as JSON and write nothing
  --stable            keep the timestamp of an existing hardware.json when the board file is unchanged,
                      so that regenerating makes no diff (used by the GitHub Action)
  --generated-at <t>  ISO 8601 time to record instead of now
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
  else if (a === '--stable') opt.stable = true;
  else if (a === '--generated-at') opt.generatedAt = argv[++i];
  else if (a === '--repo') opt.repo = argv[++i];
  else if (a === '--source-url') opt.sourceUrl = argv[++i];
  else if (a === '--license') opt.license = argv[++i];
  else if (a === '--card') opt.card = argv[++i];
  else files.push(a);
}
const read = (p, title) => loadBoard(readFileSync(p, 'utf8'), { filename: basename(p), title });

try {
  if (files[0] === 'compare') {
    if (files.length !== 3) throw new Error('compare needs two board files');
    const a = read(files[1]), b = read(files[2]);
    console.log(makeCompare(a, b, { a: basename(files[1]), b: basename(files[2]) }));
  } else if (files.length === 1) {
    const text = readFileSync(files[0], 'utf8');
    const b = loadBoard(text, { filename: basename(files[0]), title: opt.title });
    if (opt.card && !CARD_PRESETS[opt.card]) throw new Error(`unknown card preset "${opt.card}". Use one of: ${Object.keys(CARD_PRESETS).join(', ')}`);
    const sha256 = createHash('sha256').update(text).digest('hex');
    let now = opt.generatedAt;
    if (now && Number.isNaN(Date.parse(now))) throw new Error(`--generated-at needs an ISO 8601 time, got "${now}"`);
    if (!now && opt.stable) {
      // Same board file as last time: keep the recorded time, so a rerun changes nothing.
      const prev = join(resolve(opt.out), 'hardware.json');
      try { if (existsSync(prev)) { const old = JSON.parse(readFileSync(prev, 'utf8')); if (old.source && old.source.sha256 === sha256 && old.generated && old.generated.at) now = old.generated.at; } } catch { /* unreadable: write a fresh one */ }
    }
    const passport = makePassport(b, {
      now,
      titleFrom: opt.title ? 'typed by the exporter' : undefined,
      source: {
        kind: opt.sourceUrl || opt.repo ? 'url' : 'local', file: basename(files[0]), url: opt.sourceUrl, repository: opt.repo,
        license: opt.license ? { name: opt.license, statedBy: 'exporter' } : null,
        sha256, bytes: Buffer.byteLength(text),
      },
    });
    if (opt.json) { console.log(JSON.stringify({ title: b.title, ...b.stats, bom: b.bom }, null, 2)); process.exit(0); }
    const dir = resolve(opt.out);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'board.svg'), renderSVG(b, { theme: opt.theme, side: opt.side, width: 1200 }));
    writeFileSync(join(dir, 'card.svg'), makeCard(b, { theme: opt.theme, preset: opt.card }));
    writeFileSync(join(dir, 'BOARD.md'), makeReadme(b, { link: opt.link, image: 'board.svg' }));
    writeFileSync(join(dir, 'bom.csv'), bomCsv(b));
    writeFileSync(join(dir, 'hardware.json'), passportJson(passport));
    writeFileSync(join(dir, 'HARDWARE.md'), makeHardwareMd(passport));
    writeFileSync(join(dir, 'AGENTS.md'), makeAgentsMd(passport));
    console.log(`${b.title}: ${summary(b)}`);
    console.log(`Wrote hardware.json, HARDWARE.md, AGENTS.md, BOARD.md, bom.csv, board.svg and card.svg to ${dir}`);
  } else {
    console.log(HELP);
    process.exit(files.length ? 1 : 0);
  }
} catch (e) {
  console.error('pcb-readme: ' + e.message);
  process.exit(1);
}
