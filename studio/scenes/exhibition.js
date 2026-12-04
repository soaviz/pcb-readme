// Scene J, AI Hardware Exhibition. The start page of the guided tour, and its opening and closing cards.
// The tour itself (studio/engine/tour.js) drives the other scenes; this module never animates on its own.
import { h, button } from '../renderers/axo.js';

const FILES = ['hardware.json', 'HARDWARE.md', 'AGENTS.md', 'README.md', 'BOM.csv'];
const MIME = { 'hardware.json': 'application/json', 'BOM.csv': 'text/csv' };

export async function mount(root, ctx) {
  const { st, model, board } = ctx;
  const tour = ctx.tour();
  const s = board.stats, src = model.source;
  const facts = () => { const dl = h('dl', { class: 'insp-facts ex-facts' }); for (const [k, v] of [[st('fSize'), `${s.width} × ${s.height} mm`], [st('fLayers'), s.layers], [st('fComponents'), ctx.num(model.components.length)], [st('fNets'), ctx.num(model.nets.length)], [st('fVias'), ctx.num(model.vias.length)], [st('fTrack'), `${ctx.num(s.trackLength)} mm`], [st('f.repository'), src.repository ? src.repository.replace(/^https:\/\/github\.com\//, '') : st('localFile')], [st('f.license'), src.license ? src.license.name : st('unknown')], [st('f.sha256'), src.sha256 || st('unknown')]]) dl.append(h('dt', { text: k }), h('dd', { text: String(v) })); return dl; };
  if (ctx.opts.card === 'intro') {
    ctx.setLabel(st('exLabel'));
    root.append(h('div', { class: 'ex-card', id: 'exCard', dataset: { card: 'intro' } }, h('p', { class: 'insp-kind', text: st('exOnDisplay') }), h('h3', { class: 'ex-title', text: board.title }), facts()));
    return { dispose() {} };
  }
  if (ctx.opts.card === 'outro') {
    ctx.setLabel(st('exLabel'));
    root.append(h('div', { class: 'ex-card', id: 'exCard', dataset: { card: 'outro' } }, h('p', { class: 'insp-kind', text: st('exTake') }), h('h3', { class: 'ex-title', text: st('exTakeTitle') }), h('p', { class: 'st-info', text: st('exTakeNote') }),
      h('div', { class: 'st-row' }, ...FILES.map((f) => button(f, () => ctx.download(f === 'BOM.csv' ? `${ctx.slug(board.title)}-bom.csv` : f, ctx.fileText(f), MIME[f] || 'text/markdown'), { dataset: { dl: f } })))));
    return { dispose() {} };
  }
  ctx.setLabel(st('exLabel'));
  const plan = tour.plan();
  const list = h('ol', { class: 'ex-plan', id: 'exPlan' });
  for (const c of plan) list.append(h('li', { class: c.skip ? 'skip' : 'run', dataset: { chapter: c.id } }, h('b', { text: st('scene.' + (c.scene === 'exhibition' ? 'exhibition' : c.id)) + (c.id === 'intro' ? ` · ${st('exIntro')}` : c.id === 'outro' ? ` · ${st('exOutro')}` : '') }), h('span', { text: c.skip ? st('exSkipped', st(c.skip)) : st('exRuns') })));
  root.append(h('div', { class: 'ex-card', id: 'exCard', dataset: { card: 'start' } }, h('h3', { class: 'ex-title', text: board.title }), h('p', { class: 'st-info', text: st('exStartNote', plan.filter((c) => !c.skip).length, plan.length) }), list,
    h('div', { class: 'st-row' }, button(st('exStart'), () => tour.start(), { id: 'exStart', class: '' })), h('p', { class: 'hint', text: st('exSoundNote') })));
  return { dispose() {} };
}
