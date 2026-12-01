#!/usr/bin/env node
// pcb-readme CLI: board.kicad_pcb (or an Eagle XML .brd) -> hardware.json, HARDWARE.md, AGENTS.md, BOARD.md, bom.csv, board.svg, card.svg
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { loadBoard, renderSVG, makeReadme, makeCard, bomCsv, makeCompare, summary, makePassport, passportJson, makeHardwareMd, makeAgentsMd, CARD_PRESETS } from '../src/index.js';
import { createQuery, QUERY_TOOLS } from '../src/query.js';
import { loadSchematic, buildSchematic } from '../src/schematic.js';
import { serveMcp } from '../src/mcp.js';
import { boardSignature, buildGalaxy, galaxySvg, galaxyMarkdown } from '../src/intelligence/galaxy.js';

const HELP = `pcb-readme <board.kicad_pcb | board.brd> [options]
pcb-readme compare <a.kicad_pcb> <b.kicad_pcb>
pcb-readme query <hardware.json | board.kicad_pcb> <question> [name=value ...]
pcb-readme mcp <hardware.json | board.kicad_pcb>
pcb-readme galaxy <board> <board> [more boards ...] [-o dir]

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
  --sch <file>        root schematic (.kicad_sch). Default: the file next to the board with the same name,
                      if there is one. Sheet files it uses are read too.
  --no-sch            do not read a schematic
  --json              print the board facts as JSON and write nothing
  --stable            keep the timestamp of an existing hardware.json when the board file is unchanged,
                      so that regenerating makes no diff (used by the GitHub Action)
  --generated-at <t>  ISO 8601 time to record instead of now
  -h, --help          show this help

Board files: KiCad .kicad_pcb, and Eagle .brd in XML form (Eagle 6 and later).

Questions for "query" (answers are JSON read from the passport, nothing is inferred)
${QUERY_TOOLS.map((t) => `  ${t.name.padEnd(21)}${t.description.split('. ')[0]}`).join('\n')}
  Examples: pcb-readme query hardware.json get_component ref=U6
            pcb-readme query board.kicad_pcb connected_components ref=U6 max_net_pads=20

"galaxy" compares several boards by what their files share (same value in the same package, footprint
names, net names) and writes galaxy.md, galaxy.svg and galaxy.json when -o is given.

"mcp" serves the same questions to an AI agent as a Model Context Protocol server on stdin/stdout.`;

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
  else if (a === '--sch') opt.sch = argv[++i];
  else if (a === '--no-sch') opt.noSch = true;
  else if (a === '--stable') opt.stable = true;
  else if (a === '--generated-at') opt.generatedAt = argv[++i];
  else if (a === '--repo') opt.repo = argv[++i];
  else if (a === '--source-url') opt.sourceUrl = argv[++i];
  else if (a === '--license') opt.license = argv[++i];
  else if (a === '--card') opt.card = argv[++i];
  else files.push(a);
}
const read = (p, title) => loadBoard(readFileSync(p, 'utf8'), { filename: basename(p), title });
// The root schematic and every sheet file it reaches. A sheet file is looked for where the sheet says,
// relative to the file that uses it, and then next to that file under its bare name.
const readSchematic = (rootPath) => {
  const files = [], seen = new Set();
  const visit = (p) => {
    const abs = resolve(p);
    if (seen.has(abs)) return;
    seen.add(abs);
    const text = readFileSync(abs, 'utf8');
    files.push({ name: basename(abs), text, sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) });
    for (const sh of loadSchematic(text).sheets) {
      if (!sh.file) continue;
      const hit = [join(dirname(abs), sh.file), join(dirname(abs), basename(sh.file))].find((c) => existsSync(c));
      if (hit) visit(hit);
    }
  };
  visit(rootPath);
  return { schematic: buildSchematic(files, { root: basename(rootPath) }), schematicFiles: files.map((f) => ({ file: f.name, sha256: f.sha256, bytes: f.bytes })) };
};
const schematicFor = (boardPath) => {
  if (opt.noSch) return {};
  if (opt.sch) return readSchematic(opt.sch);
  const beside = boardPath.replace(/\.kicad_pcb$/i, '.kicad_sch');
  return /\.kicad_pcb$/i.test(boardPath) && existsSync(beside) ? readSchematic(beside) : {};
};
// A passport from either kind of file: hardware.json as it is, or a board file compiled on the spot.
const passportOf = (p) => {
  const text = readFileSync(p, 'utf8');
  if (/^\s*\{/.test(text)) return JSON.parse(text);
  return makePassport(loadBoard(text, { filename: basename(p) }), { ...schematicFor(p), source: { kind: 'local', file: basename(p), sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) } });
};

try {
  if (files[0] === 'galaxy') {
    const list = files.slice(1);
    if (list.length < 2) throw new Error('galaxy needs at least two board files');
    const seen = new Map();
    const sigs = list.map((f) => { const b = read(f); let id = basename(f).replace(/\.(kicad_pcb|brd)$/i, ''); const n = (seen.get(id) || 0) + 1; seen.set(id, n); if (n > 1) id = `${id} (${n})`; return boardSignature(b, id); });
    const g = buildGalaxy(sigs);
    if (argv.includes('-o') || argv.includes('--out')) {
      const dir = resolve(opt.out);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'galaxy.md'), galaxyMarkdown(g));
      writeFileSync(join(dir, 'galaxy.svg'), galaxySvg(g));
      writeFileSync(join(dir, 'galaxy.json'), JSON.stringify({ nodes: g.nodes, edges: g.edges, pairs: g.pairs, basis: g.basis }, null, 2) + '\n');
      console.log(`${g.nodes.length} boards, ${g.edges.length} relations. Wrote galaxy.md, galaxy.svg and galaxy.json to ${dir}`);
    } else console.log(galaxyMarkdown(g));
  } else if (files[0] === 'query') {
    if (files.length < 3) throw new Error('query needs a file and a question, for example: pcb-readme query hardware.json get_component ref=U6');
    const args = {};
    for (const a of files.slice(3)) {
      const i = a.indexOf('=');
      if (i < 1) throw new Error(`arguments are written name=value, got "${a}"`);
      const v = a.slice(i + 1);
      args[a.slice(0, i)] = /^-?\d+$/.test(v) && /(_pads|^min_|^max_)/.test(a.slice(0, i)) ? Number(v) : v;
    }
    console.log(JSON.stringify(createQuery(passportOf(files[1])).call(files[2], args), null, 2));
  } else if (files[0] === 'mcp') {
    if (files.length !== 2) throw new Error('mcp needs one file: hardware.json or a board file');
    await serveMcp(passportOf(files[1]));
  } else if (files[0] === 'compare') {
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
      now, ...schematicFor(files[0]),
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
    if (passport.schematic) console.log(`Schematic: ${passport.schematic.files.filter((f) => f.reached).length} file(s), ${passport.schematic.components.count} components, ${passport.schematic.components.with_mpn} with a part number typed in${passport.schematic.missing_files.length ? `, ${passport.schematic.missing_files.length} sheet file(s) not found` : ''}`);
    console.log(`Wrote hardware.json, HARDWARE.md, AGENTS.md, BOARD.md, bom.csv, board.svg and card.svg to ${dir}`);
  } else {
    console.log(HELP);
    process.exit(files.length ? 1 : 0);
  }
} catch (e) {
  console.error('pcb-readme: ' + e.message);
  process.exit(1);
}
