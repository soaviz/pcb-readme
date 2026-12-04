// Explore: the board in a few facts read from the file, and the existing ways to look at it: the board viewer,
// the interactive studio, the exhibition and the hardware museum (the gallery of open boards).
import { addWords } from '../i18n.js';

addWords({ museum: 'Hardware museum' }, { museum: '하드웨어 박물관' });
export function render({ h, button, t, badge, state, board, num, setMode }) {
  const s = board.stats, src = state.source || {};
  const row = (label, value, cls) => h('tr', {}, h('th', { scope: 'row', text: label }), h('td', {}, value === null || value === undefined || value === '' ? h('span', { class: 'ws-unknown', text: t('notRecorded') }) : String(value)), h('td', {}, badge(cls)));
  const modes = [['immersive', 'modeImmersive'], ['engineering', 'modeEngineering'], ['studio', 'modeStudio'], ['exhibition', 'modeExhibition']];
  return h('div', { class: 'ws-grid2' },
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsExFacts' },
      h('h3', { id: 'wsExFacts', text: t('exploreFacts') }),
      h('table', { class: 'ws-table ws-kv' }, h('tbody', {},
        row(t('size'), `${s.width} × ${s.height} mm`, 'measured'),
        row(t('layers'), s.layers, 'extracted'),
        row(t('components'), num(s.components), 'extracted'),
        row(t('nets'), num(new Set(board.footprints.flatMap((fp) => fp.pads.map((p) => p.net)).filter((n) => n && n !== '0')).size), 'extracted'),
        row(t('vias'), num(s.vias), 'extracted'),
        row(t('routed'), `${num(s.trackLength)} mm`, 'measured'),
        row(t('format'), board.format === 'eagle' ? `Eagle ${board.formatVersion || ''}`.trim() : `KiCad ${board.version || ''}`.trim(), 'extracted'),
        row(t('source'), src.file || src.url || null, 'extracted'),
        row(t('sha'), src.sha256 || null, 'extracted'),
      )),
      h('p', { class: 'ws-note', text: t('notInFile') })),
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsExModes' },
      h('h3', { id: 'wsExModes', text: t('exploreModes') }),
      h('div', { class: 'ws-actions' }, ...modes.map(([m, k]) => button(t(k), () => setMode(m), { id: `wsMode-${m}` })), h('a', { class: 'ghost', id: 'wsMuseum', href: './#try', text: t('museum') }))),
  );
}
