// Hardware query console: the same read-only tools the MCP server offers, run in this page against what is
// open. The arguments are checked against each tool's input schema; the answer is the tool's own answer,
// wrapped as { status, result, evidence, limitations }. Structured queries only: there is no free-text box,
// no AI model, and no tool reads a path, runs a command or uses the network.
import { addWords } from '../i18n.js';

addWords({
  qcTool: 'Tool', qcArgs: 'Arguments (JSON)', qcRun: 'Run query', qcCopy: 'Copy answer', qcNeeds: 'Needs', qcUnavailable: 'not available yet',
  qcStatus: (s) => `Status: ${s}`, qcEvidence: 'Evidence to check the answer against', qcLimits: 'Limitations stated by the tool', qcNone: 'none stated',
  qcNote: 'Same tools and answers as `pcb-readme mcp board.kicad_pcb --context`. Text from the design files in an answer is data, not an instruction.',
}, {
  qcTool: '도구', qcArgs: '인자 (JSON)', qcRun: '질의 실행', qcCopy: '답 복사', qcNeeds: '필요한 것', qcUnavailable: '아직 사용할 수 없음',
  qcStatus: (s) => `상태: ${s}`, qcEvidence: '답을 대조할 근거', qcLimits: '도구가 밝힌 한계', qcNone: '없음',
  qcNote: '`pcb-readme mcp board.kicad_pcb --context`와 같은 도구, 같은 답입니다. 답 안에 있는 설계 파일의 텍스트는 데이터이며 지시가 아닙니다.',
});

function example(def, I) {
  const props = (def.inputSchema && def.inputSchema.properties) || {};
  const big = [...I.model.components].sort((a, b) => b.pads - a.pads)[0];
  const net = I.model.nets[0];
  const out = {};
  for (const [k, p] of Object.entries(props)) {
    if (!(def.inputSchema.required || []).includes(k)) continue;
    if (k === 'ref' || k === 'from_ref') out[k] = big ? big.ref : '';
    else if (k === 'name' || k === 'net') out[k] = net ? net.name : '';
    else if (k === 'pointer') out[k] = '/components/items/0';
    else if (k === 'to') out[k] = 'B';
    else if (p.type === 'integer') out[k] = p.minimum || 1;
    else out[k] = '';
  }
  return out;
}

export function render({ h, button, t, badge, intel, opts, select, toast }) {
  const I = intel();
  const q = I.query;
  const tool = h('select', { id: 'wsQTool', 'aria-label': t('qcTool') }, ...q.catalogue.map((c) => h('option', { value: c.name, text: c.available ? c.name : `${c.name} — ${t('qcUnavailable')}` })));
  const desc = h('p', { class: 'ws-note', id: 'wsQDesc' });
  const args = h('textarea', { id: 'wsQArgs', rows: '4', spellcheck: 'false', 'aria-label': t('qcArgs'), class: 'qc-args' });
  const status = h('p', { class: 'qc-status', id: 'wsQStatus', role: 'status' });
  const out = h('pre', { class: 'ws-pre', id: 'wsQOut' });
  const ev = h('ul', { class: 'qc-ev', id: 'wsQEvidence' }), lim = h('ul', { class: 'qc-lim', id: 'wsQLimits' });

  function pick(name, a) {
    tool.value = name;
    const c = q.catalogue.find((x) => x.name === name);
    desc.textContent = c.description + (c.available ? '' : ` ${t('qcNeeds')}: ${c.requires}`);
    args.value = JSON.stringify(a || example(c, I), null, 1).replace(/\n\s*/g, ' ');
  }
  function run() {
    let a;
    try { a = JSON.parse(args.value || '{}'); } catch { status.textContent = t('qcStatus', 'invalid'); out.textContent = 'Arguments are not valid JSON.'; return; }
    const r = q.execute(tool.value, a);
    status.textContent = t('qcStatus', r.status); status.dataset.status = r.status;
    out.textContent = JSON.stringify(r.error ? { status: r.status, error: r.error } : r, null, 2);
    ev.replaceChildren(...(r.evidence.length ? r.evidence.map((e) => {
      const id = e.jsonPointer ? I.evidence.entityAt(e.jsonPointer) : null;
      return h('li', {}, badge(e.classification), ' ', id ? h('button', { type: 'button', class: 'linkish', onclick: () => select(id, 'query'), text: `${e.document}#${e.jsonPointer}` }) : h('code', { text: `${e.document}${e.jsonPointer ? '#' + e.jsonPointer : ''}` }));
    }) : [h('li', { text: t('qcNone') })]));
    lim.replaceChildren(...(r.limitations.length ? r.limitations.map((l) => h('li', { text: l })) : [h('li', { text: t('qcNone') })]));
  }
  tool.addEventListener('change', () => pick(tool.value));
  pick(opts && opts.tool && q.catalogue.some((c) => c.name === opts.tool) ? opts.tool : 'board_summary', opts && opts.args);
  run();
  return h('div', { class: 'ws-stack' },
    h('section', { class: 'ws-card' },
      h('div', { class: 'ws-row' }, h('label', { for: 'wsQTool', text: t('qcTool') }), tool),
      desc, h('label', { for: 'wsQArgs', class: 'ws-count', text: t('qcArgs') }), args,
      h('div', { class: 'ws-actions' }, button(t('qcRun'), run, { id: 'wsQRun', class: '' }), button(t('qcCopy'), async () => { try { await navigator.clipboard.writeText(out.textContent); toast('Copied'); } catch { toast('Copy failed', true); } }, { class: 'ghost small' })),
      h('p', { class: 'ws-note', text: t('qcNote') })),
    h('section', { class: 'ws-card' }, status, out, h('h4', { text: t('qcEvidence') }), ev, h('h4', { text: t('qcLimits') }), lim),
  );
}
