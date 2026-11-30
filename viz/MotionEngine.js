// MotionEngine: one requestAnimationFrame loop for every scripted animation.
// It stops when the tab is hidden and, under reduced motion, jumps each tween straight to its end state.

export const ease = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  linear: (t) => t,
};

export function createMotionEngine(perf, win = globalThis) {
  const doc = win.document;
  const active = new Set();
  let raf = 0, last = 0;

  const frame = (now) => {
    raf = 0;
    const dt = Math.min(64, last ? now - last : 16);
    last = now;
    for (const a of [...active]) a.step(dt);
    if (active.size && perf.visible) raf = win.requestAnimationFrame(frame);
    else last = 0;
  };
  const kick = () => { if (!raf && active.size && perf.visible) raf = win.requestAnimationFrame(frame); };
  if (doc) doc.addEventListener('visibilitychange', () => { if (perf.visible) kick(); else if (raf) { win.cancelAnimationFrame(raf); raf = 0; last = 0; } });

  // tween({ duration, ease, update(k), done() }) -> { cancel(), finish(), finished: Promise<boolean> }
  function tween({ duration = 600, ease: e = ease.inOut, update, done }) {
    let elapsed = 0, settle;
    const finished = new Promise((r) => { settle = r; });
    const end = (ok) => { if (!active.has(a)) return; active.delete(a); if (ok) { update(1); if (done) done(); } settle(ok); };
    const a = {
      step(dt) { elapsed += dt; if (elapsed >= duration) end(true); else update(e(elapsed / duration)); },
      cancel: () => end(false), finish: () => end(true), finished,
    };
    active.add(a);
    if (perf.reduced || duration <= 0) end(true); else { update(0); kick(); }
    return a;
  }

  // loop(fn(dt, total)) runs every frame until cancelled. Does nothing under reduced motion.
  function loop(fn) {
    let total = 0;
    const a = { step(dt) { total += dt; fn(dt, total); }, cancel() { active.delete(a); } };
    if (perf.reduced) return a;
    active.add(a); kick();
    return a;
  }

  // wait(ms) counts only time the tab is visible, so a sequence does not run ahead in the background.
  function wait(ms) {
    let left = ms, settle;
    const finished = new Promise((r) => { settle = r; });
    const a = { step(dt) { left -= dt; if (left <= 0) { active.delete(a); settle(true); } }, cancel() { if (active.delete(a)) settle(false); }, finished };
    active.add(a); kick();
    return a;
  }

  return { tween, loop, wait, get running() { return active.size; } };
}
