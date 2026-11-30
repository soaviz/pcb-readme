// CameraDirector: moves the SVG viewBox. The "camera" is the same viewBox the engineering viewer pans and
// zooms, so every move stays exact and the person can take over at any moment.
import { ease } from './MotionEngine.js';

export function createCameraDirector({ getView, setView, getHome, motion }) {
  let current = null;

  function cancel() { if (current) { current.cancel(); current = null; } }

  // Fly from the present view to `to` ([x, y, w, h]). Centre moves linearly, size moves in log space so
  // the zoom speed feels even. Resolves true when it arrives, false when interrupted.
  function flyTo(to, { duration = 900, easing = ease.inOut } = {}) {
    cancel();
    const from = [...getView()];
    const c0 = [from[0] + from[2] / 2, from[1] + from[3] / 2], c1 = [to[0] + to[2] / 2, to[1] + to[3] / 2];
    const lw = [Math.log(from[2]), Math.log(to[2])], lh = [Math.log(from[3]), Math.log(to[3])];
    const t = motion.tween({
      duration, ease: easing,
      update(k) {
        const w = Math.exp(lw[0] + (lw[1] - lw[0]) * k), h = Math.exp(lh[0] + (lh[1] - lh[0]) * k);
        const cx = c0[0] + (c1[0] - c0[0]) * k, cy = c0[1] + (c1[1] - c0[1]) * k;
        setView([cx - w / 2, cy - h / 2, w, h]);
      },
    });
    current = t;
    return t.finished.then((ok) => { if (current === t) current = null; return ok; });
  }

  const home = (o) => flyTo([...getHome()], o);

  // Slow push-in used while an exhibition caption is on screen. Decorative: it changes no data.
  function drift(amount = 0.06, duration = 6000) {
    const from = [...getView()];
    const to = [from[0] + (from[2] * amount) / 2, from[1] + (from[3] * amount) / 2, from[2] * (1 - amount), from[3] * (1 - amount)];
    return flyTo(to, { duration, easing: ease.linear });
  }

  return { flyTo, home, drift, cancel, get moving() { return !!current; } };
}
