// Ambient sound for the exhibition and the studio tour. Generated in the browser from three quiet oscillators:
// nothing is downloaded. It never starts by itself; start() must be called from a click on the Sound button.
export function createAmbient(win = globalThis) {
  let audio = null;
  return {
    get on() { return !!audio; },
    start() {
      const AC = win.AudioContext || win.webkitAudioContext;
      if (!AC || audio) return !!audio;
      const ctx = new AC();
      const master = ctx.createGain(); master.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      lp.connect(master); master.connect(ctx.destination);
      const oscs = [[55, 'sine', 0.5], [82.41, 'sine', 0.3], [110.4, 'triangle', 0.12]].map(([f, type, g]) => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
        const gn = ctx.createGain(); gn.gain.value = g; o.connect(gn); gn.connect(lp); o.start(); return o;
      });
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lg = ctx.createGain(); lg.gain.value = 0.015; lfo.connect(lg); lg.connect(master.gain); lfo.start();
      master.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2);
      audio = { ctx, stop() { try { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => { for (const o of [...oscs, lfo]) o.stop(); ctx.close(); }, 500); } catch { /* already closed */ } } };
      return true;
    },
    stop() { if (audio) { audio.stop(); audio = null; } },
    // Called on visibilitychange: silence while the tab is hidden.
    hidden(isHidden) { if (audio) (isHidden ? audio.ctx.suspend() : audio.ctx.resume()); },
  };
}
