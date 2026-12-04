// Create: the generative and exhibition pieces, opened from here with the same board and selection.
import { makeCard } from '../../src/core.js';
import { addWords } from '../i18n.js';

addWords({
  crDna: 'Circuit DNA', crDnaHint: 'A generative portrait seeded by the file hash and shaped by its measured figures.',
  crExhibition: 'Exhibition', crExhibitionHint: 'Full-screen sequence of the studio scenes for a wall or a talk.',
  crCard: 'Hardware identity card', crCardHint: 'An SVG card with the board drawing and figures read from the file.',
  crStudio: 'All studio scenes', crStudioHint: 'Ten interactive scenes over the same board, the same selection and inspector.',
  crOpen: 'Open', crDownload: 'Download SVG',
}, {
  crDna: '서킷 DNA', crDnaHint: '파일 해시를 씨앗으로, 측정한 수치로 모양을 정하는 생성 초상.',
  crExhibition: '전시', crExhibitionHint: '벽면이나 발표용으로 스튜디오 장면을 전체 화면으로 이어 보여줍니다.',
  crCard: '하드웨어 아이덴티티 카드', crCardHint: '보드 도면과 파일에서 읽은 수치를 담은 SVG 카드.',
  crStudio: '스튜디오 전체 장면', crStudioHint: '같은 보드, 같은 선택과 인스펙터 위의 인터랙티브 장면 10개.',
  crOpen: '열기', crDownload: 'SVG 내려받기',
});

export function render({ h, button, t, openStudio, setMode, download, slug, board }) {
  const card = (id, title, hint, ...acts) => h('section', { class: 'ws-card', id }, h('h3', { text: title }), h('p', { class: 'ws-note', text: hint }), h('div', { class: 'ws-actions' }, ...acts));
  return h('div', { class: 'ws-grid2' },
    card('wsCrDna', t('crDna'), t('crDnaHint'), button(t('crOpen'), () => openStudio && openStudio('dna'), { id: 'wsCrDnaOpen' })),
    card('wsCrExh', t('crExhibition'), t('crExhibitionHint'), button(t('crOpen'), () => setMode('exhibition'), { id: 'wsCrExhOpen' })),
    card('wsCrCard', t('crCard'), t('crCardHint'), button(t('crDownload'), () => download(`${slug(board.title)}-card.svg`, makeCard(board, { preset: 'og' }), 'image/svg+xml'), { id: 'wsCrCardDl' })),
    card('wsCrStudio', t('crStudio'), t('crStudioHint'), button(t('crOpen'), () => openStudio && openStudio('constellation'), { id: 'wsCrStudioOpen' })),
  );
}
