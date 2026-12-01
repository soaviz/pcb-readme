import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBoard } from '../src/index.js';
import { components, componentBox, padPosition, netWave, netMembers, layerPlanes, frameBox, tourStops } from '../viz/GeometryAdapter.js';
import { makeIdentityCard, hashBits, IDENTITY_SIZE } from '../viz/identity-card.js';
import { createMotionEngine } from '../viz/MotionEngine.js';
import { createPerformanceManager } from '../viz/PerformanceManager.js';
import { createCameraDirector } from '../viz/CameraDirector.js';
import { buildHero, buildHeroData } from '../scripts/build-hero.js';
import { liftOf, blockHeight, isConnectorRef } from '../viz/hero.js';

const root = new URL('..', import.meta.url);
const board = loadBoard(readFileSync(new URL('examples/pico-ice/pico-ice.kicad_pcb', root), 'utf8'), { filename: 'pico-ice.kicad_pcb' });
const HASH = '71471afa7c6aea83338bfd1e36d463f3a8ef0a5c6cce87795d70bea1a53675b8';

test('tracks and vias carry the net name the file gives them', () => {
  assert.ok(board.segs.every((s) => s.net === '' || board.nets.has(s.net)));
  assert.ok(board.vias.every((v) => v.net === '' || board.nets.has(v.net)));
  assert.equal(board.segs.filter((s) => s.net === '+3V3').length, 86);
  assert.equal(board.vias.filter((v) => v.net).length, board.vias.length);
});

test('component geometry follows the footprint position and rotation', () => {
  const list = components(board);
  assert.equal(list.length, board.stats.components);
  const u6 = list.find((c) => c.ref === 'U6');
  assert.ok(Math.abs(u6.box.cx - u6.fp.x) < 0.01 && Math.abs(u6.box.cy - u6.fp.y) < 0.01);
  assert.ok(Math.abs(u6.box.w - u6.box.h) < 0.01, 'a square QFN stays square after rotation');
  assert.equal(u6.pads, 65);
  const refs = list.map((c) => c.ref);
  assert.ok(refs.indexOf('C2') < refs.indexOf('C10'), 'natural order');
  const fp = { x: 10, y: 20, rot: 90, pads: [{ x: 1, y: 0, w: 0.2, h: 0.2 }] };
  const [x, y] = padPosition(fp, fp.pads[0]);
  assert.ok(Math.abs(x - 10) < 1e-9 && Math.abs(y - 19) < 1e-9, 'KiCad rotation is counter-clockwise with Y down');
  assert.ok(componentBox(fp).w > 0);
});

test('net pulse geometry contains exactly the members of the net', () => {
  const w = netWave(board, '+3V3', 'U6');
  const m = netMembers(board, '+3V3');
  assert.equal(w.counts.tracks, m.segs.length + m.arcs.length);
  assert.equal(w.counts.vias, m.vias.length);
  assert.equal(w.counts.pads, m.pads.length);
  assert.ok(w.counts.reached > 0 && w.counts.reached <= w.counts.tracks);
  assert.ok(w.pieces.every((p) => Number.isInteger(p.order) && p.order >= 0 && p.order <= w.maxOrder));
  assert.ok(w.pads.some((p) => p.ref === 'U6' && p.order === 0), 'the reveal starts at the focused component');
  assert.ok(w.box.w > 0 && w.box.h > 0);
  const none = netWave(board, 'no-such-net', 'U6');
  assert.equal(none.counts.tracks + none.counts.vias + none.counts.pads, 0);
  assert.equal(none.box, null);
});

test('layer planes list the copper layers in file order with measured totals', () => {
  const planes = layerPlanes(board);
  assert.deepEqual(planes.map((p) => p.name), ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu']);
  assert.equal(planes.reduce((n, p) => n + p.segments, 0), board.stats.tracks);
  assert.ok(Math.abs(planes.reduce((n, p) => n + p.length, 0) - board.stats.trackLength) < 0.5);
  assert.deepEqual([planes[0].outer, planes[1].outer, planes[3].outer], ['F', null, 'B']);
});

test('camera framing matches the viewer aspect and mirrors for the back side', () => {
  const box = { x0: 10, y0: 10, x1: 14, y1: 12, cx: 12, cy: 11, w: 4, h: 2 };
  const v = frameBox(box, { aspect: 2, pad: 2, min: 1 });
  assert.ok(Math.abs(v[2] / v[3] - 2) < 1e-9);
  assert.ok(Math.abs(v[0] + v[2] / 2 - 12) < 1e-9 && Math.abs(v[1] + v[3] / 2 - 11) < 1e-9);
  const m = frameBox(box, { aspect: 2, pad: 2, min: 1, mirrorSum: 100 });
  assert.ok(Math.abs(m[0] + m[2] / 2 - 88) < 1e-9);
  assert.deepEqual(tourStops(board, 3).map((c) => c.ref), ['U3', 'U6', 'J2']);
});

test('identity card states only values read from the file', () => {
  const svg = makeIdentityCard(board, { source: { repository: 'https://github.com/tinyvision-ai-inc/pico-ice', license: { name: 'MIT' } }, sha256: HASH, date: '2026-12-01' });
  assert.ok(svg.startsWith('<svg') && svg.includes(`viewBox="0 0 ${IDENTITY_SIZE.w} ${IDENTITY_SIZE.h}"`));
  for (const s of ['pico-ice', '22.9 × 61', '>189<', '2,289.4', 'tinyvision-ai-inc/pico-ice', 'MIT', HASH, '2026-12-01']) assert.ok(svg.includes(s), s);
  assert.ok(!/undefined|NaN/.test(svg));
  const bits = hashBits(HASH);
  assert.equal(bits.length, 256);
  assert.equal(bits.slice(0, 8).join(''), '01110001', '0x71');
  const barWidth = [...svg.matchAll(/<rect x="[\d.]+" y="506" width="([\d.]+)"/g)].reduce((n, m) => n + Number(m[1]) + 0.6, 0);
  const mod = (IDENTITY_SIZE.w - 88) / 256;
  assert.ok(Math.abs(barWidth / mod - bits.filter(Boolean).length) < 0.5, 'bar strip encodes the set bits of the hash');
  const plain = makeIdentityCard(board, { source: { kind: 'local' }, date: '2026-12-01' });
  assert.ok(plain.includes('Local file') && plain.includes('not declared') && plain.includes('File hash not available') && !plain.includes('class="bars"'));
});

test('the hero drawing is the renderer output for the bundled board', () => {
  assert.equal(readFileSync(new URL('assets/hero/pico-ice.svg', root), 'utf8'), buildHero());
});

test('the exploded hero data is generated from the bundled board, and its rules are monotonic', () => {
  const text = readFileSync(new URL('assets/hero/pico-ice.hero.json', root), 'utf8');
  assert.equal(text, buildHeroData(), 'assets/hero/pico-ice.hero.json is stale: run node scripts/build-hero.js');
  const d = JSON.parse(text);
  assert.deepEqual(d.copper, board.copper);
  assert.equal(d.components.length, board.footprints.filter((fp) => fp.pads.length && fp.side === 'F').length);
  const u6 = d.components.find((c) => c.ref === 'U6');
  assert.ok(Math.abs((u6.box[0] + u6.box[2]) / 2 - 71.3232) < 0.01 && u6.pads === 65);
  for (const name of board.copper) assert.ok(d.groups[name] && d.groups[name].startsWith('<g class="lay '), name);
  assert.ok(liftOf(70) > liftOf(8) && liftOf(8) > liftOf(2) && liftOf(10000) === 16, 'more pads rise higher, with a ceiling');
  assert.ok(blockHeight([0, 0, 7, 7]) > blockHeight([0, 0, 1, 0.5]) && blockHeight([0, 0, 100, 100]) === 2.4);
  assert.deepEqual(['J1', 'J12', 'U1', 'JP1', ''].map(isConnectorRef), [true, true, false, false, false]);
});

test('motion honours reduced motion, device tier and a hidden tab', async () => {
  const fake = (o = {}) => ({ matchMedia: () => ({ matches: !!o.reduce, addEventListener() {} }), navigator: { hardwareConcurrency: o.cores ?? 8 }, location: { search: o.search || '' } });
  assert.equal(createPerformanceManager(fake({ reduce: true })).tier, 'off');
  assert.equal(createPerformanceManager(fake({ cores: 2 })).tier, 'low');
  assert.equal(createPerformanceManager(fake()).tier, 'full');
  assert.equal(createPerformanceManager(fake({ reduce: true, search: '?motion=full' })).tier, 'full');
  assert.equal(createPerformanceManager(fake({ cores: 2 })).canDrawTracks(100), false);

  let frames = 0;
  const win = { requestAnimationFrame: () => { frames++; return 1; }, cancelAnimationFrame() {} };
  const reduced = createMotionEngine({ reduced: true, visible: true }, win);
  const seen = [];
  const ok = await reduced.tween({ duration: 1000, update: (k) => seen.push(k) }).finished;
  assert.deepEqual([ok, seen, frames], [true, [1], 0], 'reduced motion jumps to the end state without a frame');

  const hidden = createMotionEngine({ reduced: false, visible: false }, win);
  hidden.tween({ duration: 1000, update() {} });
  assert.equal(frames, 0, 'no frame is requested while the tab is hidden');

  let view = [0, 0, 100, 50];
  const cam = createCameraDirector({ getView: () => view, setView: (v) => { view = v; }, getHome: () => [0, 0, 100, 50], motion: reduced });
  assert.equal(await cam.flyTo([10, 10, 20, 10]), true);
  assert.deepEqual(view.map((v) => Math.round(v * 1e6) / 1e6), [10, 10, 20, 10]);
});

// FAQ: the copy in index.html is generated from faq.js, and both languages carry the same questions
test('FAQ: index.html holds the current English text, and English and Korean have the same questions', async () => {
  const { FAQ, faqItems, renderFaq, faqJsonLd, inline } = await import('../faq.js');
  const { withFaq } = await import('../scripts/build-faq.js');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(withFaq(html), html, 'run: node scripts/build-faq.js');
  const en = faqItems('en'), ko = faqItems('ko');
  assert.deepEqual(en.map((i) => [i.group, i.id]), ko.map((i) => [i.group, i.id]));
  assert.equal(new Set(en.map((i) => i.id)).size, en.length, 'question ids are unique');
  assert.ok(en.length >= 12);
  for (const lang of ['en', 'ko']) for (const it of faqItems(lang)) { assert.ok(it.q.trim() && it.a.length && it.a.every((p) => p.trim()), `${lang} ${it.id}`); }
  for (const it of ko) assert.match(it.q + it.a.join(''), /[가-힣]/, `${it.id} is translated`);
  assert.deepEqual(FAQ.en.groups.map((g) => g.id), FAQ.ko.groups.map((g) => g.id));
  // every question is in the markup, as a <details> that works without script
  const body = renderFaq('en');
  for (const it of en) assert.ok(body.includes(`<details class="qa" id="faq-${it.id}">`));
  assert.equal(faqJsonLd().mainEntity.length, en.length);
  // inline marks are the only markup that survives
  assert.equal(inline('a <b> `x<y` [t](https://example.org/a) [bad](javascript:alert(1))'), 'a &lt;b&gt; <code>x&lt;y</code> <a href="https://example.org/a" target="_blank" rel="noopener">t</a> [bad](javascript:alert(1))');
});

test('surface finish: effects follow ?finish=, colours stay those of the drawing', async () => {
  const { chosenFinishes, shade, FINISHES } = await import('../viz/finish.js');
  const at = (search) => chosenFinishes({ location: { search } });
  assert.deepEqual(at(''), FINISHES, 'every effect by default');
  assert.deepEqual(at('?finish=none'), []);
  assert.deepEqual(at('?finish=gloss,lamp,bogus'), ['gloss', 'lamp'], 'unknown names are ignored');
  assert.equal(shade('#e2bd62', 0), '#e2bd62');
  assert.equal(shade('#e2bd62', 1), '#ffffff');
  assert.equal(shade('#e2bd62', -1), '#000000');
  assert.equal(shade('#808080', 0.5), '#c0c0c0');
});
