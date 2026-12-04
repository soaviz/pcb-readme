// InteractionManager: wires pointer and keyboard input to the scene. It adds to the engineering viewer's own
// handlers (pan, zoom, arrow keys, hover) and never replaces them.
//   on the board view:  .  or  ]   next component        ,  or  [   previous component
//                       Escape     release the focused component
//   mode switch:        ordinary buttons, reachable with Tab, state exposed with aria-pressed

export function createInteractionManager({ $, $$, stage, isActive, onUserView, next, prev, release, hasFocus, setMode, toggleExplode }) {
  // Any direct manipulation of the view hands control back to the person at once.
  stage.addEventListener('pointerdown', onUserView);
  stage.addEventListener('wheel', onUserView, { passive: true });
  stage.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '0'].includes(e.key)) onUserView();
    if (!isActive()) return;
    if (e.key === '.' || e.key === ']') { next(); e.preventDefault(); }
    else if (e.key === ',' || e.key === '[') { prev(); e.preventDefault(); }
    else if (e.key === 'Escape' && hasFocus()) { release(); e.preventDefault(); }
  });
  for (const b of $$('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
  const ex = $('#explode');
  if (ex) ex.addEventListener('click', toggleExplode);
  return { keys: { next: ['.', ']'], prev: [',', '['], release: ['Escape'] } };
}
