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
import { compareCandidates, comparisonJson, comparisonMarkdown, candidateSource } from '../src/review/compare.js';
import { overlayFor } from '../src/review/overlay.js';
import { readSchematicNets, mapSchematicToBoard } from '../src/schematic-nets.js';
import { evaluateIntent, intentMarkdown, intentTemplate } from '../src/intent/intent.js';
import { makeReview, reviewMarkdown } from '../src/review/review.js';
import { readKicadReport } from '../src/review/reports.js';
import { createContextTools } from '../src/agent/tools.js';
import { buildContext, contextMarkdown } from '../src/agent/context.js';
import { ADAPTERS } from '../src/adapters/registry.js';
import { exportPlacement, importPlacement } from '../src/adapters/placement.js';
import { execFileSync } from 'node:child_process';

const HELP = `pcb-readme <board.kicad_pcb | board.brd> [options]
pcb-readme compare <a.kicad_pcb> <b.kicad_pcb>
pcb-readme compare <board> <board> [more boards ...] [--json] [-o dir] [--baseline n] [--align file|bbox-min]
pcb-readme query <hardware.json | board.kicad_pcb> <question> [name=value ...]
pcb-readme mcp <hardware.json | board.kicad_pcb> [--context] [--candidate b.kicad_pcb] [--intent i.json] [--drc r.json] [--erc r.json]
pcb-readme context <board> [--candidate b.kicad_pcb] [--intent i.json] [--drc r.json] [--erc r.json] [-o dir]
pcb-readme placement export <board>
pcb-readme placement import <board> <placement.csv> [--y-axis up|down] [--origin x,y] [-o dir]
pcb-readme adapters
pcb-readme ci <board> [--base <git revision>] [--intent i.json] [--drc r.json] [--summary file] [-o dir]
pcb-readme galaxy <board> <board> [more boards ...] [-o dir]
pcb-readme intent <board> <design-intent.json> [--json] [-o dir]
pcb-readme intent <board> --template
pcb-readme preflight <board> [--drc drc.json] [--erc erc.json] [--json] [-o dir]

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
  --baseline <n>      compare: which board the others are compared with, counted from 1 (default: 1)
  --align <mode>      compare: file (default) compares coordinates as written; bbox-min puts the corners of
                      the two bounding boxes on top of each other
  --nets              compare: add per-net figures for every candidate to comparison.json
  --no-connectivity   compare, preflight: skip the check of which nets the drawn copper joins (faster on large boards)
  --passport-version  0.2 (default) or 0.3. Version 0.3 adds the schematic wiring as nets, set against the board
  --drc <file>        preflight: a DRC report written by KiCad as JSON (kicad-cli pcb drc --format json)
  --erc <file>        preflight: an ERC report written by KiCad as JSON (kicad-cli sch erc --format json)
  --template          intent: print a starting design-intent.json for the board
  --context           mcp: add the read-only context tools (trace_net, get_schematic_context, get_design_intent,
                      compare_candidates, compare_revisions, get_drc_report, get_erc_report, get_evidence,
                      export_hardware_context). On by itself when --candidate, --intent, --drc or --erc is given
  --candidate <file>  mcp, context: another board to compare with (repeat for more)
  --intent <file>     mcp, context, ci: a design-intent.json to check
  --base <revision>   ci: compare the board with its version at this git revision
  --summary <file>    ci: append the Markdown summary to this file (the Action passes $GITHUB_STEP_SUMMARY)
  --y-axis <up|down>  placement import: direction of Y in the file (down is the board's own convention)
  --origin <x,y>      placement import: where the file's 0,0 lies on the board, in mm
  -h, --help          show this help

Board files: KiCad .kicad_pcb, and Eagle .brd in XML form (Eagle 6 and later).

"compare" with two boards and no other option prints the short table it always printed. With three or more
boards, --json or -o it writes a hardware review: comparison.json, COMPARISON.md and one overlay SVG per
candidate. A board may be named path@revision to read it from git (for example board.kicad_pcb@v1.0);
the commit is recorded with the file's SHA-256.

Questions for "query" (answers are JSON read from the passport, nothing is inferred)
${QUERY_TOOLS.map((t) => `  ${t.name.padEnd(21)}${t.description.split('. ')[0]}`).join('\n')}
  Examples: pcb-readme query hardware.json get_component ref=U6
            pcb-readme query board.kicad_pcb connected_components ref=U6 max_net_pads=20

"galaxy" compares several boards by what their files share (same value in the same package, footprint
names, net names) and writes galaxy.md, galaxy.svg and galaxy.json when -o is given.

"mcp" serves the same questions to an AI agent as a Model Context Protocol server on stdin/stdout.

"intent" checks the requirements you wrote in design-intent.json against the board and writes
intent-report.json and INTENT_REPORT.md with -o. Each result is pass, fail, unknown or not applicable.

"preflight" checks that the design files are complete and consistent (outline, references, values, nets,
zone fills, board against schematic). It is not a design rule check. Reports from KiCad's own checkers are
added with --drc and --erc, as they were written. With -o it writes review.json and REVIEW.md.`;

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
  else if (a === '--baseline') opt.baseline = argv[++i];
  else if (a === '--align') opt.align = argv[++i];
  else if (a === '--nets') opt.nets = true;
  else if (a === '--no-connectivity') opt.noConnectivity = true;
  else if (a === '--passport-version') opt.passportVersion = argv[++i];
  else if (a === '--drc') (opt.drc || (opt.drc = [])).push(argv[++i]);
  else if (a === '--erc') (opt.erc || (opt.erc = [])).push(argv[++i]);
  else if (a === '--template') opt.template = true;
  else if (a === '--context') opt.context = true;
  else if (a === '--candidate') (opt.candidate || (opt.candidate = [])).push(argv[++i]);
  else if (a === '--intent') opt.intent = argv[++i];
  else if (a === '--base') opt.base = argv[++i];
  else if (a === '--summary') opt.summary = argv[++i];
  else if (a === '--y-axis') opt.yAxis = argv[++i];
  else if (a === '--origin') opt.origin = argv[++i];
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
  let wiring = null;
  try { wiring = readSchematicNets(files, { root: basename(rootPath) }); } catch (e) { console.error(`pcb-readme: the schematic wiring could not be read: ${e.message}`); }
  return { schematic: buildSchematic(files, { root: basename(rootPath) }), schematicFiles: files.map((f) => ({ file: f.name, sha256: f.sha256, bytes: f.bytes })), wiring };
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

// A board for comparison: a file on disk, or path@revision read with git. What git said is recorded.
const git = (cwd, args) => { try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }); } catch { return null; } };
function readRevision(arg) {
  if (existsSync(arg)) {
    const abs = resolve(arg), dir = dirname(abs);
    const top = (git(dir, ['rev-parse', '--show-toplevel']) || '').trim();
    let info = null;
    if (top) {
      const rel = abs.slice(top.length + 1);
      const last = (git(dir, ['log', '-1', '--format=%H %cI', '--', abs]) || '').trim().split(' ');
      const dirty = (git(dir, ['status', '--porcelain', '--', abs]) || '').trim();
      info = { ref: 'working tree', path: rel, commit: (git(dir, ['rev-parse', 'HEAD']) || '').trim() || null, last_commit_touching_file: last[0] || null, last_commit_date: last[1] || null, uncommitted_changes: dirty ? true : false };
    }
    return { text: readFileSync(arg, 'utf8'), name: basename(arg), label: basename(arg), git: info };
  }
  const m = /^(.+)@([^@]+)$/.exec(arg);
  if (!m) throw new Error(`no such file: ${arg}`);
  const [, path, ref] = m;
  const abs = resolve(path), dir = existsSync(dirname(abs)) ? dirname(abs) : process.cwd();
  const top = (git(dir, ['rev-parse', '--show-toplevel']) || '').trim();
  if (!top) throw new Error(`${path} is not in a git repository, so ${arg} cannot be read`);
  const rel = abs.slice(top.length + 1).split('\\').join('/');
  const commit = (git(top, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]) || '').trim();
  if (!commit) throw new Error(`git does not know the revision "${ref}"`);
  const text = git(top, ['show', `${commit}:${rel}`]);
  if (text === null) throw new Error(`${rel} does not exist at ${ref}`);
  const date = (git(top, ['show', '-s', '--format=%cI', commit]) || '').trim() || null;
  return { text, name: basename(path), label: `${basename(path)}@${ref}`, git: { ref, path: rel, commit, commit_date: date, uncommitted_changes: false } };
}

const boardSource = (p, text) => ({ file: basename(p), sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) });
const writeOut = (names) => { const dir = resolve(opt.out); mkdirSync(dir, { recursive: true }); for (const [n, data] of names) writeFileSync(join(dir, n), data); return dir; };
const checkTime = () => { if (opt.generatedAt && Number.isNaN(Date.parse(opt.generatedAt))) throw new Error(`--generated-at needs an ISO 8601 time, got "${opt.generatedAt}"`); return opt.generatedAt; };
const outGivenAny = argv.includes('-o') || argv.includes('--out');

// Everything the context tools and the context export may read: only files named on the command line.
function gatherContext(p) {
  const text = readFileSync(p, 'utf8');
  if (/^\s*\{/.test(text)) return { passport: JSON.parse(text) };
  const board = loadBoard(text, { filename: basename(p) });
  const sch = schematicFor(p);
  const source = boardSource(p, text);
  const wiringMapping = sch.wiring ? mapSchematicToBoard(sch.wiring, board) : null;
  const passport = makePassport(board, { ...sch, wiringMapping: wiringMapping || undefined, passportVersion: sch.wiring ? '0.3' : '0.2', source: { kind: 'local', ...source } });
  const reports = [...(opt.drc || []), ...(opt.erc || [])].map((f) => readKicadReport(readFileSync(f, 'utf8'), { file: basename(f) }));
  const review = makeReview(board, { source, schematic: sch.schematic || null, wiring: sch.wiring || null, reports });
  let intentReport = null;
  if (opt.intent) { const it = readFileSync(opt.intent, 'utf8'); intentReport = evaluateIntent(JSON.parse(it), board, { schematic: sch.schematic || null, source, intentText: it }); }
  const comparison = opt.candidate && opt.candidate.length ? compareCandidates([{ board, source: candidateSource(text, { file: basename(p), label: basename(p) }), label: basename(p) }, ...opt.candidate.map((f) => { const c = readRevision(f); return { board: loadBoard(c.text, { filename: c.name }), source: candidateSource(c.text, { file: c.name, label: c.label, git: c.git }), label: c.label }; })]) : null;
  return { passport, board, schematic: sch.schematic || null, wiring: sch.wiring || null, wiringMapping, reports, review, intentReport, intentFile: opt.intent ? basename(opt.intent) : null, comparison };
}

// What the GitHub Action runs: the comparison with a base revision, the intent check and the review, as one
// Markdown summary. Exit code 2 when a requirement fails, so a workflow can stop on it.
async function runCi(p) {
  const text = readFileSync(p, 'utf8');
  const board = loadBoard(text, { filename: basename(p) });
  const source = boardSource(p, text);
  const sch = schematicFor(p);
  const parts = [`# pcb-readme check: ${basename(p)}`, '', `SHA-256 \`${source.sha256}\`. Deterministic checks of the design files. Not a design rule check.`, ''];
  const out = [];
  let failed = 0;
  if (opt.base) {
    const before = readRevision(`${p}@${opt.base}`);
    const doc = compareCandidates([{ board: loadBoard(before.text, { filename: before.name }), source: candidateSource(before.text, { file: before.name, label: before.label, git: before.git }), label: before.label }, { board, source: candidateSource(text, { file: basename(p), label: basename(p) }), label: basename(p) }], { now: checkTime() });
    parts.push(comparisonMarkdown(doc).replace(/^# /, '## '), '');
    out.push(['comparison.json', comparisonJson(doc)], ['COMPARISON.md', comparisonMarkdown(doc)]);
  }
  if (opt.intent) {
    const it = readFileSync(opt.intent, 'utf8');
    const rep = evaluateIntent(JSON.parse(it), board, { schematic: sch.schematic || null, source, now: checkTime(), intentText: it });
    failed = rep.counts.fail;
    parts.push(intentMarkdown(rep).replace(/^# /, '## '), '');
    out.push(['intent-report.json', JSON.stringify(rep, null, 2) + '\n'], ['INTENT_REPORT.md', intentMarkdown(rep)]);
  }
  const reports = [...(opt.drc || []), ...(opt.erc || [])].map((f) => readKicadReport(readFileSync(f, 'utf8'), { file: basename(f) }));
  const rv = makeReview(board, { source, schematic: sch.schematic || null, wiring: sch.wiring || null, reports, now: checkTime() });
  parts.push(reviewMarkdown(rv).replace(/^# /, '## '));
  out.push(['review.json', JSON.stringify(rv, null, 2) + '\n'], ['REVIEW.md', reviewMarkdown(rv)]);
  const md = parts.join('\n');
  if (opt.summary) writeFileSync(opt.summary, md + '\n', { flag: 'a' });
  if (outGivenAny) { const dir = writeOut(out); console.log(`Wrote ${out.map((x) => x[0]).join(', ')} to ${dir}`); } else if (!opt.summary) process.stdout.write(md + '\n');
  if (failed) { console.error(`pcb-readme: ${failed} requirement(s) of the design intent failed`); process.exitCode = 2; }
}

try {
  if (files[0] === 'intent') {
    if (!files[1]) throw new Error('intent needs a board file, then a design-intent.json (or --template)');
    const text = readFileSync(files[1], 'utf8');
    const b = loadBoard(text, { filename: basename(files[1]) });
    if (opt.template) { console.log(JSON.stringify(intentTemplate(b, boardSource(files[1], text)), null, 2)); process.exit(0); }
    if (!files[2]) throw new Error('intent needs a design-intent.json after the board file');
    const intentText = readFileSync(files[2], 'utf8');
    let intent;
    try { intent = JSON.parse(intentText); } catch { throw new Error(`${files[2]} is not JSON`); }
    const sch = schematicFor(files[1]);
    const rep = evaluateIntent(intent, b, { schematic: sch.schematic || null, source: boardSource(files[1], text), now: checkTime(), intentText });
    if (outGivenAny) { const dir = writeOut([['intent-report.json', JSON.stringify(rep, null, 2) + '\n'], ['INTENT_REPORT.md', intentMarkdown(rep)]]); console.log(`${rep.counts.pass} pass, ${rep.counts.fail} fail, ${rep.counts.unknown} unknown. Wrote intent-report.json and INTENT_REPORT.md to ${dir}`); }
    else process.stdout.write(opt.json ? JSON.stringify(rep, null, 2) + '\n' : intentMarkdown(rep));
    if (rep.counts.fail) process.exitCode = 2;
  } else if (files[0] === 'preflight') {
    if (files.length !== 2) throw new Error('preflight needs one board file');
    const text = readFileSync(files[1], 'utf8');
    const b = loadBoard(text, { filename: basename(files[1]) });
    const sch = schematicFor(files[1]);
    const reports = [...(opt.drc || []), ...(opt.erc || [])].map((f) => readKicadReport(readFileSync(f, 'utf8'), { file: basename(f) }));
    const r = makeReview(b, { source: boardSource(files[1], text), schematic: sch.schematic || null, wiring: sch.wiring || null, reports, connectivity: !opt.noConnectivity, now: checkTime() });
    if (outGivenAny) { const dir = writeOut([['review.json', JSON.stringify(r, null, 2) + '\n'], ['REVIEW.md', reviewMarkdown(r)]]); console.log(`${r.preflight.counts.pass} checks pass, ${r.preflight.counts.finding} with findings, ${reports.length} report(s) imported. Wrote review.json and REVIEW.md to ${dir}`); }
    else process.stdout.write(opt.json ? JSON.stringify(r, null, 2) + '\n' : reviewMarkdown(r));
  } else if (files[0] === 'galaxy') {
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
    const extra = opt.context || opt.candidate || opt.intent || opt.drc || opt.erc;
    if (!extra) await serveMcp(passportOf(files[1]));
    else { const k = gatherContext(files[1]); await serveMcp(k.passport, { toolset: createContextTools(k) }); }
  } else if (files[0] === 'context') {
    if (files.length !== 2) throw new Error('context needs one board file');
    const k = gatherContext(files[1]);
    if (!k.board) throw new Error('context needs a board file (.kicad_pcb or .brd), not hardware.json');
    const ctx = buildContext({ passport: k.passport, board: k.board, intentReport: k.intentReport, intentFile: k.intentFile, review: k.review, comparison: k.comparison ? JSON.parse(comparisonJson(k.comparison)) : null, now: checkTime() });
    if (outGivenAny) { const dir = writeOut([['ai-context.json', JSON.stringify(ctx, null, 2) + '\n'], ['AI_CONTEXT.md', contextMarkdown(ctx)]]); console.log(`${ctx.facts.length} facts, ${ctx.measured.length} measured, ${ctx.requirements.length} requirements, ${ctx.imported.length} imported reports, ${ctx.unknowns.length} unknowns. Wrote ai-context.json and AI_CONTEXT.md to ${dir}`); }
    else process.stdout.write(opt.json ? JSON.stringify(ctx, null, 2) + '\n' : contextMarkdown(ctx));
  } else if (files[0] === 'adapters') {
    console.log(JSON.stringify(ADAPTERS, null, 2));
  } else if (files[0] === 'placement') {
    const sub = files[1];
    if (sub === 'export' && files.length === 3) process.stdout.write(exportPlacement(read(files[2])));
    else if (sub === 'import' && files.length === 4) {
      const text = readFileSync(files[2], 'utf8');
      const b = loadBoard(text, { filename: basename(files[2]) });
      const origin = opt.origin ? opt.origin.split(',').map(Number) : [0, 0];
      if (origin.length !== 2 || !origin.every(Number.isFinite)) throw new Error('--origin is x,y in millimetres');
      const imp = importPlacement(b, readFileSync(files[3], 'utf8'), { yAxis: opt.yAxis || 'down', origin });
      const doc = compareCandidates([{ board: b, source: candidateSource(text, { file: basename(files[2]), label: basename(files[2]) }), label: basename(files[2]) }, { board: imp.board, source: candidateSource(readFileSync(files[3], 'utf8'), { file: basename(files[3]), label: `${basename(files[2])} + ${basename(files[3])}` }), label: `${basename(files[2])} + ${basename(files[3])}` }], { now: checkTime() });
      const head = `Placement import: ${imp.applied.length} positions applied, ${imp.unknown.length} references not on the board, ${imp.unchanged.length} components not in the file, ${imp.problems.length} problems.\n${imp.note}\n`;
      if (outGivenAny) { const dir = writeOut([['comparison.json', comparisonJson(doc)], ['COMPARISON.md', head + '\n' + comparisonMarkdown(doc)], ['overlay-A-B.svg', overlayFor(doc, 'B')], ['placement-import.json', JSON.stringify({ applied: imp.applied, unknown: imp.unknown, unchanged: imp.unchanged, problems: imp.problems, note: imp.note }, null, 2) + '\n']]); console.log(head + `Wrote comparison.json, COMPARISON.md, overlay-A-B.svg and placement-import.json to ${dir}`); }
      else process.stdout.write(head + '\n' + comparisonMarkdown(doc));
    } else throw new Error('placement export <board>, or placement import <board> <placement.csv>');
  } else if (files[0] === 'ci') {
    if (files.length !== 2) throw new Error('ci needs one board file');
    await runCi(files[1]);
  } else if (files[0] === 'compare') {
    const list = files.slice(1);
    const outGiven = argv.includes('-o') || argv.includes('--out');
    const full = list.length > 2 || opt.json || outGiven || opt.baseline || opt.align || opt.nets;
    if (list.length < 2) throw new Error('compare needs at least two board files');
    if (!full) {
      // The original two-board table, unchanged.
      const a = read(list[0]), b = read(list[1]);
      console.log(makeCompare(a, b, { a: basename(list[0]), b: basename(list[1]) }));
    } else {
      if (opt.align && !['file', 'bbox-min'].includes(opt.align)) throw new Error(`--align is file or bbox-min, got "${opt.align}"`);
      const baseline = opt.baseline ? Number(opt.baseline) - 1 : 0;
      if (!Number.isInteger(baseline) || baseline < 0 || baseline >= list.length) throw new Error(`--baseline is a number from 1 to ${list.length}`);
      const now = opt.generatedAt;
      if (now && Number.isNaN(Date.parse(now))) throw new Error(`--generated-at needs an ISO 8601 time, got "${now}"`);
      const candidates = list.map((arg) => { const c = readRevision(arg); return { board: loadBoard(c.text, { filename: c.name }), source: candidateSource(c.text, { file: c.name, label: c.label, git: c.git }), label: c.label }; });
      const doc = compareCandidates(candidates, { baseline, align: opt.align || 'file', connectivity: !opt.noConnectivity, now });
      if (!outGiven) { process.stdout.write(opt.json ? comparisonJson(doc, { nets: opt.nets }) : comparisonMarkdown(doc)); }
      else {
        const dir = resolve(opt.out);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'comparison.json'), comparisonJson(doc, { nets: opt.nets }));
        writeFileSync(join(dir, 'COMPARISON.md'), comparisonMarkdown(doc));
        const svgs = doc.diffs.map((d) => { const name = `overlay-${d.from}-${d.to}.svg`; writeFileSync(join(dir, name), overlayFor(doc, d.to)); return name; });
        console.log(`${doc.candidates.length} boards compared with ${doc.baseline}. Wrote comparison.json, COMPARISON.md and ${svgs.join(', ')} to ${dir}`);
      }
    }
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
    if (opt.passportVersion && !['0.2', '0.3'].includes(opt.passportVersion)) throw new Error(`--passport-version is 0.2 or 0.3, got "${opt.passportVersion}"`);
    const schInfo = schematicFor(files[0]);
    const passport = makePassport(b, {
      now, ...schInfo,
      passportVersion: opt.passportVersion || '0.2', wiringMapping: schInfo.wiring ? mapSchematicToBoard(schInfo.wiring, b) : undefined,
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
    if (passport.schematic && passport.schematic.wiring) { const c = passport.schematic.wiring.board_mapping.counts; console.log(`Schematic wiring: ${passport.schematic.wiring.nets.length} nets, ${c.same} the same on the board, ${c.split + c.merged + c.differs} different`); }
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
