// One selection for every view of the loaded board. Ids are board-scoped (see src/intelligence/board-adapter.js),
// so a selection can never leak from one board to the next: reset() must be called with the new board id.
export function createSelectionStore(exists = () => true) {
  let state = Object.freeze({ boardId: null, kind: null, entityId: null, origin: null });
  const listeners = new Set();
  function update(next) {
    if (next.boardId === state.boardId && next.kind === state.kind && next.entityId === state.entityId) return;
    state = Object.freeze(next);
    for (const fn of [...listeners]) fn(state);
  }
  return {
    getState: () => state,
    reset: (boardId) => update({ boardId, kind: null, entityId: null, origin: 'reset' }),
    // origin names the view that made the selection, so that view can skip re-rendering what it already shows.
    select(entityId, origin = null) {
      if (entityId == null) return update({ boardId: state.boardId, kind: null, entityId: null, origin });
      if (!exists(entityId)) return;
      const i = String(entityId).indexOf(':');
      update({ boardId: state.boardId, kind: i < 0 ? null : entityId.slice(0, i), entityId, origin });
    },
    clear: (origin = null) => update({ boardId: state.boardId, kind: null, entityId: null, origin }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get size() { return listeners.size; },
  };
}
