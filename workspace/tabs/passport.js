// Passport: the versioned facts file, as it would be exported. Read-only view; the export buttons on the
// board page and the download here produce the same bytes (src/passport.js passportJson).
import { passportJson, PASSPORT_VERSION, SCHEMA_URL } from '../../src/passport.js';

export function render({ h, button, t, passport, download, slug, board }) {
  const p = passport();
  const json = passportJson(p);
  const sections = Object.keys(p).filter((k) => k !== '$schema');
  return h('div', { class: 'ws-stack' },
    h('section', { class: 'ws-card', 'aria-labelledby': 'wsPpHead' },
      h('h3', { id: 'wsPpHead', text: t('ppVersion', p.passport_version || PASSPORT_VERSION) }),
      h('p', {}, h('span', { text: t('ppSchema') + ': ' }), h('a', { href: SCHEMA_URL.replace('https://soaviz.github.io/pcb-readme/', ''), text: SCHEMA_URL.split('/').pop() })),
      h('p', { class: 'ws-note', text: t('ppNote') }),
      h('p', { class: 'ws-sections', text: `${t('ppSections')}: ${sections.join(', ')}` }),
      h('div', { class: 'ws-actions' }, button(t('ppDownload'), () => download(`${slug(board.title)}-hardware.json`, json, 'application/json'), { id: 'wsPpDownload' }))),
    h('details', { class: 'ws-card' }, h('summary', { text: t('ppPreview') }), h('pre', { class: 'ws-pre', id: 'wsPpJson', text: json })),
  );
}
