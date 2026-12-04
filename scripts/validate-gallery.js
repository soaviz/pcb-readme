// Checks gallery/community.json. Run: node scripts/validate-gallery.js
// The rules are also what a reviewer reads before merging a listing. See docs/GALLERY.md.
import { readFileSync } from 'node:fs';

const BOARD_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/blob\/([^/]+)\/(.+\.kicad_pcb)$/;
const REPO_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;
const KEYS = ['id', 'title', 'owner', 'repository', 'board', 'license', 'consent', 'added'];

export function validateGallery(data) {
  const errors = [];
  if (!data || data.format !== 1 || !Array.isArray(data.boards)) return ['The file must be { "format": 1, "boards": [...] }.'];
  const ids = new Set();
  data.boards.forEach((b, i) => {
    const at = `boards[${i}]${b && b.id ? ` (${b.id})` : ''}`;
    const say = (m) => errors.push(`${at}: ${m}`);
    if (!b || typeof b !== 'object') return say('must be an object');
    for (const k of Object.keys(b)) if (!KEYS.includes(k) && k !== 'note') say(`unknown field "${k}"`);
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(b.id || '')) say('id must be lower-case letters, digits and hyphens');
    else if (ids.has(b.id)) say('id is used twice'); else ids.add(b.id);
    for (const k of ['title', 'owner']) if (typeof b[k] !== 'string' || !b[k].trim() || b[k].length > 80) say(`${k} must be text of 1 to 80 characters`);
    const repo = REPO_URL.exec(b.repository || ''), board = BOARD_URL.exec(b.board || '');
    if (!repo) say('repository must be https://github.com/OWNER/REPO');
    if (!board) say('board must be a github.com/OWNER/REPO/blob/REF/path.kicad_pcb link');
    if (repo && board && (repo[1] !== board[1] || repo[2] !== board[2])) say('the board file must be in the listed repository');
    if (!b.license || typeof b.license.name !== 'string' || !b.license.name.trim()) say('license.name is required: the licence as the owner states it');
    if (b.license && b.license.url != null && !/^https:\/\//.test(b.license.url)) say('license.url must be an https link');
    const c = b.consent || {};
    if (c.public_listing !== true) say('consent.public_listing must be true: the owner asks for this listing');
    if (typeof c.declared_by !== 'string' || !/^@?[A-Za-z0-9-]{1,39}$/.test(c.declared_by)) say('consent.declared_by must be the GitHub user name of the owner who asks');
    if ('ai_training' in c && c.ai_training !== 'not_requested') say('consent.ai_training cannot be given here. Listing a board never grants AI training use');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.added || '')) say('added must be a date, YYYY-MM-DD');
    if (b.note != null && (typeof b.note !== 'string' || b.note.length > 140)) say('note must be text of at most 140 characters');
  });
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = validateGallery(JSON.parse(readFileSync(new URL('../gallery/community.json', import.meta.url), 'utf8')));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('gallery/community.json is valid');
}
