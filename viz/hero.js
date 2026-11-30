// Landing hero: the bundled sample board, drawn by the app's own renderer (see scripts/build-hero.js), wakes up
// behind the headline. It loads after the page is usable and never delays the upload, URL or gallery actions.
export async function initHero({ el, section, perf, src }) {
  if (!el) return false;
  try {
    const res = await fetch(src);
    if (!res.ok) return false;
    el.innerHTML = await res.text();
  } catch { return false; }
  const svg = el.firstElementChild;
  if (!svg) return false;
  svg.removeAttribute('role'); svg.removeAttribute('aria-label');
  const fast = perf.tier !== 'full';
  [...svg.querySelectorAll('g.lay.bcu, g.lay.icu, g.lay.fcu')].forEach((g, i, all) => {
    g.style.setProperty('--d', `${(fast ? 150 : 500) + i * (fast ? 120 : 420)}ms`);
    if (i === all.length - 1) svg.style.setProperty('--pads', `${(fast ? 300 : 1300) + i * (fast ? 120 : 420)}ms`);
  });
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('awake')));

  // Subtle parallax: decorative, pointer-driven, only on devices that can afford it.
  if (perf.tier === 'full' && globalThis.matchMedia && matchMedia('(pointer: fine)').matches && section) {
    let raf = 0, px = 0, py = 0;
    const apply = () => { raf = 0; el.style.setProperty('--px', px.toFixed(3)); el.style.setProperty('--py', py.toFixed(3)); el.style.setProperty('--sy', String(Math.min(1, scrollY / innerHeight).toFixed(3))); };
    const ask = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(apply); };
    section.addEventListener('pointermove', (e) => { const r = section.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; ask(); });
    addEventListener('scroll', () => { if (!section.hidden) ask(); }, { passive: true });
  }
  return true;
}
