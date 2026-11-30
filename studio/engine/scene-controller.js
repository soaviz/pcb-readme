// Scene lifecycle. One heavy scene is alive at a time. Each open() gets a generation number and an AbortSignal:
// a scene that finishes loading after the person has moved on is disposed and never touches the page.
export function createSceneController({ host, load, makeContext, onState = () => {} }) {
  let gen = 0, current = null, currentId = null, abort = null, paused = false;
  const stats = { mounted: 0, disposed: 0, aborted: 0 };

  function release(inst) {
    if (!inst || inst.__disposed) return;
    inst.__disposed = true;
    try { if (inst.dispose) inst.dispose(); } catch (e) { console.warn('scene dispose failed', e); }
    stats.disposed++;
  }
  function closeCurrent() {
    if (abort) { abort.abort(); abort = null; }
    if (current) { release(current); current = null; }
    currentId = null;
  }
  async function open(id, opts = {}) {
    const my = ++gen;
    closeCurrent();
    abort = new AbortController();
    const signal = abort.signal;
    const root = document.createElement('div');
    root.className = 'scene-root'; root.dataset.scene = id;
    host.replaceChildren(root);
    onState({ id, state: 'loading' });
    try {
      const mod = await load(id);
      if (my !== gen) { stats.aborted++; return false; }
      const inst = (await mod.mount(root, makeContext(id, opts, signal), signal)) || {};
      stats.mounted++;
      if (my !== gen) { stats.aborted++; release(inst); return false; }   // a newer scene won the race
      current = inst; currentId = id; paused = false;
      onState({ id, state: 'ready' });
      return true;
    } catch (error) {
      if (my !== gen) return false;
      console.error(error);
      root.replaceChildren();
      onState({ id, state: 'error', error, root });
      return false;
    }
  }
  const call = (name) => { if (current && current[name]) { try { current[name](); } catch (e) { console.warn(`scene ${name} failed`, e); } } };
  return {
    open, close: () => { gen++; closeCurrent(); host.replaceChildren(); },
    resize: () => call('resize'),
    pause: () => { if (!paused) { paused = true; call('pause'); } },
    resume: () => { if (paused) { paused = false; call('resume'); } },
    get id() { return currentId; }, get instance() { return current; }, stats,
  };
}
