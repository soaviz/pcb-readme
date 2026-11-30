// Shared inspector: what is selected, how each fact was obtained, where it sits on the real board drawing and
// where its record is in the exported passport. Every string from the file is written with textContent.
import { provenance } from '../../src/intelligence/board-adapter.js';
import { h, button } from '../renderers/axo.js';

const NS = 'http://www.w3.org/2000/svg';

export function createInspector({ el, api }) {
  let model = null, unsub = null, locator = null, marks = null;
  const body = h('div', { class: 'insp-body' });
  const loc = h('div', { class: 'insp-locator', 'aria-label': api.st('locAria') });
  el.replaceChildren(body, loc);

  function buildLocator() {
    loc.innerHTML = api.renderSVG(model.board, { interactive: true, zones: false, refs: false, title: false });
    locator = loc.firstElementChild;
    locator.removeAttribute('width'); locator.removeAttribute('height');
    marks = document.createElementNS(NS, 'g'); marks.setAttribute('class', 'marks');
    locator.append(marks);
    locator.addEventListener('click', (e) => {
      const hit = e.target.closest && e.target.closest('.hit');
      api.store.select(hit ? `component:${hit.dataset.fp}` : null, 'locator');
    });
  }
  function mark(e) {
    for (const x of locator.querySelectorAll('.hit.hl')) x.classList.remove('hl');
    marks.replaceChildren();
    const dot = (x, y, r, cls) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('class', cls); marks.append(c); };
    if (!e) return;
    if (e.kind === 'component') { const hit = locator.querySelector(`.hit[data-fp="${e.index}"]`); if (hit) hit.classList.add('hl'); dot(e.box.cx, e.box.cy, Math.max(e.box.w, e.box.h) / 2 + 1.2, 'ring'); }
    else if (e.kind === 'net') for (const p of e.pads) dot(p.x, p.y, 0.45, 'pad');
    else if (e.kind === 'via') dot(e.x, e.y, Math.max(1, e.drawDiameter), 'ring');
  }

  function render() {
    if (!model) { body.replaceChildren(); return; }
    const s = api.store.getState();
    const e = s.entityId ? model.get(s.entityId) : null;
    const st = api.st;
    const kids = [];
    if (!e) {
      const b = model.board.stats;
      kids.push(h('p', { class: 'insp-kind', text: st('inspBoard') }), h('h3', { class: 'insp-title', text: model.board.title }));
      const dl = h('dl', { class: 'insp-facts' });
      for (const [k, v] of [[st('fSize'), `${b.width} × ${b.height} mm`], [st('fLayers'), b.layers], [st('fComponents'), api.num(model.components.length)], [st('fNets'), api.num(model.nets.length)], [st('fVias'), api.num(model.vias.length)], [st('fTrack'), `${api.num(b.trackLength)} mm`]]) dl.append(h('dt', { text: k }), h('dd', { text: String(v) }));
      kids.push(dl, h('p', { class: 'insp-sub', text: st('inspCaps') }));
      const caps = h('ul', { class: 'insp-caps' });
      for (const [k, on] of [['capNets', model.capabilities.netMembership], ['capTrackNets', model.capabilities.trackNets], ['capSpans', model.capabilities.viaSpans], ['capOutline', model.capabilities.outline], ['capIds', model.capabilities.sourceIds], ['capRevision', model.capabilities.revision]]) caps.append(h('li', { class: on ? 'yes' : 'no', text: `${on ? st('yes') : st('no')}: ${st(k)}` }));
      kids.push(caps);
      if (model.limitations.length) { kids.push(h('p', { class: 'insp-sub', text: st('inspLimits') })); const ul = h('ul', { class: 'insp-limits' }); for (const l of model.limitations) ul.append(h('li', { text: st('lim.' + l.code, l.count) })); kids.push(ul); }
      kids.push(h('p', { class: 'insp-hint', text: st('inspHint') }));
    } else {
      kids.push(h('p', { class: 'insp-kind', text: st('kind.' + e.kind) }), h('h3', { class: 'insp-title', id: 'inspTitle', text: model.label(e.id) }));
      const dl = h('dl', { class: 'insp-facts' });
      for (const f of provenance(e)) {
        const dd = h('dd', {}, h('span', { class: 'val', text: f.value === null ? st('unknown') : String(f.value) }), h('span', { class: `tag ${f.cls}`, text: st('cls.' + f.cls) }));
        if (f.note) dd.title = f.note;
        dl.append(h('dt', { text: st('f.' + f.field) }), dd);
        if (f.cls !== 'observed' && f.note) dl.append(h('dd', { class: 'note', text: f.note }));
      }
      kids.push(dl);
      const links = (title, ids) => { if (!ids.length) return; kids.push(h('p', { class: 'insp-sub', text: title })); const box = h('div', { class: 'insp-links' }); for (const id of ids.slice(0, 40)) box.append(h('button', { type: 'button', class: 'chip', text: model.label(id), onclick: () => api.store.select(id, 'inspector') })); if (ids.length > 40) box.append(h('span', { class: 'more', text: st('more', ids.length - 40) })); kids.push(box); };
      if (e.kind === 'component') links(st('inspNets'), e.nets.map((n) => `net:${n}`));
      if (e.kind === 'net') links(st('inspMembers'), [...e.components]);
      if (e.kind === 'via' && e.net) links(st('inspNet'), [`net:${e.net}`]);
      const ev = api.evidence().byEntity.get(e.id);
      const evBox = h('div', { class: 'insp-evidence' }, h('p', { class: 'insp-sub', text: st('inspEvidence') }));
      evBox.append(h('code', { text: ev && ev.pointer ? `hardware.json#${ev.pointer}` : st('evNone') }), h('span', { class: 'tag ' + (ev ? ev.status : 'none'), text: st('ev.' + (ev ? ev.status : 'none')) }));
      if (ev && ev.note) evBox.append(h('p', { class: 'note', text: ev.note }));
      if (ev && ev.pointer) evBox.append(button(st('openJson'), () => api.openScene('intelligence', { focus: e.id }), { id: 'inspOpenJson' }));
      kids.push(evBox, button(st('clearSel'), () => api.store.clear('inspector'), { id: 'inspClear' }));
    }
    body.replaceChildren(...kids);
    el.dataset.entity = e ? e.id : '';
    mark(e);
  }

  return {
    setModel(m) { model = m; if (unsub) unsub(); unsub = null; if (!m) { body.replaceChildren(); loc.replaceChildren(); return; } buildLocator(); unsub = api.store.subscribe(render); render(); },
    render,
    dispose() { if (unsub) unsub(); unsub = null; },
  };
}
