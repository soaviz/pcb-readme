// PerformanceManager: decides how much motion a device gets.
//   off  - the person asked for reduced motion: no animation, instant states
//   low  - low-powered device or data saver: short fades, no per-track drawing, no idle motion
//   full - everything
// `?motion=off|low|full` overrides the detection (used by the tests and for demos).

export function createPerformanceManager(win = globalThis) {
  const doc = win.document;
  const mq = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const nav = win.navigator || {};
  let forced = null;
  try { const v = new URLSearchParams(win.location.search).get('motion'); if (['off', 'low', 'full'].includes(v)) forced = v; } catch { /* no location */ }
  const lowPower = () => !!((nav.connection && nav.connection.saveData) || (nav.deviceMemory && nav.deviceMemory <= 4) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4));
  const listeners = new Set();

  const perf = {
    get tier() { return forced || (mq && mq.matches ? 'off' : lowPower() ? 'low' : 'full'); },
    get reduced() { return perf.tier === 'off'; },
    get visible() { return !doc || !doc.hidden; },
    // Drawing every track with a moving dash is the costly effect. Allow it only for boards a device can afford.
    canDrawTracks(pieces) { return perf.tier === 'full' ? pieces <= 9000 : false; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    apply(root = doc && doc.documentElement) { if (root) { root.dataset.motion = perf.tier; root.dataset.hidden = String(!perf.visible); } },
  };
  const emit = () => { perf.apply(); for (const fn of listeners) fn(perf); };
  if (mq) (mq.addEventListener ? mq.addEventListener('change', emit) : mq.addListener(emit));
  if (doc) doc.addEventListener('visibilitychange', emit);
  perf.apply();
  return perf;
}
