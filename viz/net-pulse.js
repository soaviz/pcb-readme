// Net Pulse: lights the net the board file names, starting at the focused component.
//
// When the net has tracks, light runs along the drawn copper at one fixed presentation speed: every stretch of
// track is drawn from the end the light enters, at the moment the light gets there (src/intelligence/net-trace.js
// measures how far along the tracks each part lies). Pads and vias light when the light arrives. A filled zone
// spreads in a straight line from where the light entered it, because a zone has no track to follow.
// Copper the drawn tracks do not join to the component stays dim: on the net in the file, but not reached.
//
// When the net has no tracks (or the file gives its tracks no net names), the earlier wave is drawn instead:
// pieces revealed in steps away from the component.
//
// It shows connectivity as drawn. It is not an electrical simulation: no current, direction, voltage or timing.
// The speed is a presentation choice, the same for every board, and says nothing about signals.
import { netWave } from './GeometryAdapter.js';
import { traceNet } from '../src/intelligence/net-trace.js';

export const SPEED = 30;                 // millimetres of drawn copper per second of animation
const ZONE_POINTS_ANIMATED = 150000;     // above this many outline points, zones fade in instead of spreading

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const R = (v) => Math.round(v * 1000) / 1000;
const ms = (mm) => `${Math.round((mm / SPEED) * 1000)}ms`;
let uid = 0;

// Points along a track piece from fraction f0 to f1 (f1 may be smaller: the light runs backwards).
export function along(piece, f0, f1) {
  const { a, b } = piece;
  if (!piece.m) return [[a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1]];
  const m = piece.m;
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-9) return along({ a, b }, f0, f1);
  const s = (p) => p[0] * p[0] + p[1] * p[1];
  const ux = (s(a) * (m[1] - b[1]) + s(m) * (b[1] - a[1]) + s(b) * (a[1] - m[1])) / d;
  const uy = (s(a) * (b[0] - m[0]) + s(m) * (a[0] - b[0]) + s(b) * (m[0] - a[0])) / d;
  const r = Math.hypot(a[0] - ux, a[1] - uy);
  const ta = Math.atan2(a[1] - uy, a[0] - ux), tb = Math.atan2(b[1] - uy, b[0] - ux);
  const turn = (m[0] - a[0]) * (b[1] - m[1]) - (m[1] - a[1]) * (b[0] - m[0]);
  const TAU = 2 * Math.PI, mod = (v) => ((v % TAU) + TAU) % TAU;
  const sweep = turn > 0 ? mod(tb - ta) : -mod(ta - tb);
  const n = Math.max(2, Math.ceil(Math.abs(f1 - f0) * Math.abs(sweep) * 12));
  const out = [];
  for (let i = 0; i <= n; i++) { const t = ta + sweep * (f0 + ((f1 - f0) * i) / n); out.push([ux + r * Math.cos(t), uy + r * Math.sin(t)]); }
  return out;
}
const pathOf = (pts) => 'M' + pts.map((p) => `${R(p[0])} ${R(p[1])}`).join('L');

// A pad drawn with its own outline, at its angle on the board.
function padShape(p, cls) {
  if (p.shape === 'circle' || !p.w || !p.h) return el('circle', { class: cls, cx: p.x, cy: p.y, r: Math.max(0.1, (p.w || 2 * p.r) / 2) });
  const m = Math.min(p.w, p.h);
  const rx = p.shape === 'oval' ? m / 2 : p.shape === 'roundrect' ? Math.min(m / 2, m * (p.rr ?? 0.25)) : 0;
  const e = el('rect', { class: cls, x: R(-p.w / 2), y: R(-p.h / 2), width: p.w, height: p.h, transform: `translate(${p.x} ${p.y})${p.rot ? ` rotate(${p.rot})` : ''}` });
  if (rx) e.setAttribute('rx', R(rx));
  return e;
}

export function drawNetPulse({ layer, board, net, from, side = 'F', perf, motion }) {
  const wave = netWave(board, net, from);
  if (!wave.counts.tracks) return drawWave({ layer, board, net, from, side, perf, wave });
  const trace = traceNet(board, net, from);
  const result = { ...wave, mode: 'trace', trace, duration: (trace.total / SPEED) * 1000 };
  if (!layer) return result;

  const tier = perf ? perf.tier : 'full';
  const [x0, y0, x1, y1] = board.bbox;
  const veil = 400;
  const g = el('g', { class: 'netpulse', 'data-net': net, 'data-mode': 'trace', 'data-tier': tier, 'data-total': R(trace.total), 'data-speed': SPEED });
  // Drawing every stretch with a moving dash is the costly part; very large nets fade stretch by stretch instead.
  if (tier === 'full' && perf && !perf.canDrawTracks(trace.pieces.length)) g.classList.add('fade');
  g.append(el('path', { class: 'veil', d: `M${x0 - veil} ${y0 - veil}H${x1 + veil}V${y1 + veil}H${x0 - veil}Z` }));
  const near = side + '.Cu';

  // Zones under the tracks, each shown through a circle that grows from where the light entered it.
  const members = board.zones.filter((z) => z.net === net && z.pts && z.pts.length > 2);
  const spread = [];
  const reachedPoints = trace.zones.reduce((n, z, i) => n + (z.at === null ? 0 : members[i].pts.length), 0);
  const animateZones = tier === 'full' && !!motion && reachedPoints <= ZONE_POINTS_ANIMATED;
  if (reachedPoints) {
    const defs = el('defs', {});
    const zg = el('g', { class: 'npzones' });
    trace.zones.forEach((z, i) => {
      if (z.at === null) return;
      const d = `M${members[i].pts.map((p) => `${R(p[0])} ${R(p[1])}`).join('L')}Z`;
      const path = el('path', { class: 'npz' + (z.layer === near ? '' : ' far'), d });
      if (animateZones) {
        const id = `npz${++uid}`;
        const circle = el('circle', { cx: z.entry[0], cy: z.entry[1], r: 0 });
        const clip = el('clipPath', { id, clipPathUnits: 'userSpaceOnUse' });
        clip.append(circle);
        defs.append(clip);
        path.setAttribute('clip-path', `url(#${id})`);
        spread.push({ circle, at: z.at, radius: z.radius });
      } else {
        path.classList.add('timed');
        path.style.setProperty('--t0', ms(z.at));
      }
      zg.append(path);
    });
    g.append(defs, zg);
  }

  g.append(el('path', { class: 'halo', d: wave.pieces.map((p) => p.d).join('') }));
  const source = [...board.segs.filter((s) => s.net === net), ...board.arcs.filter((s) => s.net === net)];
  trace.pieces.forEach((p, i) => {
    const e = el('g', { class: 'np' + (p.layer === near ? '' : ' far') + (p.reached ? '' : ' off'), 'stroke-width': p.w });
    const geo = source[i];
    // Copper the light does not reach (an island of the net, or the part of a stretch beyond it) is drawn whole, dim.
    if (!p.reached) e.append(el('path', { class: 'rest', d: pathOf(along(geo, 0, 1)) }));
    for (const s of p.spans) {
      if (s.f0 === s.f1) continue;
      const run = el('path', { class: 'run', d: pathOf(along(geo, s.f0, s.f1)), pathLength: 1 });
      run.style.setProperty('--t0', ms(s.start));
      run.style.setProperty('--dt', ms(s.end - s.start));
      e.append(run);
    }
    g.append(e);
  });
  for (const v of trace.vias) {
    const e = el('circle', { class: 'npv' + (v.at === null ? ' off' : ''), cx: v.x, cy: v.y, r: v.r });
    if (v.at !== null) e.style.setProperty('--t0', ms(v.at));
    g.append(e);
  }
  for (const p of trace.pads) {
    const e = padShape(p, 'npp' + (p.source ? ' src' : '') + (p.at === null ? ' off' : ''));
    if (p.at !== null) e.style.setProperty('--t0', ms(p.at));
    g.append(e);
  }
  layer.replaceChildren(g);

  // Zones grow on the one animation loop, at the same speed as the light on the tracks. Under reduced motion
  // the tween ends at once and every zone is drawn whole.
  if (spread.length) {
    const set = (mm) => { for (const z of spread) z.circle.setAttribute('r', R(Math.max(0, Math.min(z.radius, mm - z.at)))); };
    let tw = null;
    tw = motion.tween({ duration: result.duration, ease: (k) => k, update: (k) => { if (!g.isConnected) { if (tw) tw.cancel(); return; } set(k * trace.total); } });
  }
  return result;
}

// The earlier reveal, for a net without tracks: each piece, via and pad appears in steps away from the component.
function drawWave({ layer, board, net, from, side, perf, wave }) {
  const result = { ...wave, mode: 'wave' };
  if (!layer) return result;
  const [x0, y0, x1, y1] = board.bbox;
  const m = 400;
  const g = el('g', { class: 'netpulse', 'data-net': net, 'data-mode': 'wave', 'data-tier': perf ? perf.tier : 'full' });
  // The reveal lasts about a second whatever the size of the net.
  const stepMs = perf && perf.tier === 'full' ? Math.max(4, Math.min(40, 900 / Math.max(1, wave.maxOrder))) : 0;
  g.style.setProperty('--np-step', `${stepMs}ms`);
  g.append(el('path', { class: 'veil', d: `M${x0 - m} ${y0 - m}H${x1 + m}V${y1 + m}H${x0 - m}Z` }));
  if (wave.pieces.length) g.append(el('path', { class: 'halo', d: wave.pieces.map((p) => p.d).join('') }));
  const near = side + '.Cu';
  for (const p of wave.pieces) {
    const e = el('path', { class: 'np' + (p.layer === near ? '' : ' far'), d: p.d, 'stroke-width': p.w });
    e.style.setProperty('--o', p.order);
    g.append(e);
  }
  for (const v of wave.vias) { const e = el('circle', { class: 'npv', cx: v.x, cy: v.y, r: v.r }); e.style.setProperty('--o', v.order); g.append(e); }
  for (const p of wave.pads) { const e = el('circle', { class: 'npp' + (p.ref === from ? ' src' : ''), cx: p.x, cy: p.y, r: Math.max(0.18, p.r) }); e.style.setProperty('--o', p.order); g.append(e); }
  layer.replaceChildren(g);
  return result;
}
