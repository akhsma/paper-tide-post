// Tiny WebAudio synth: paper-post blips, a sluice bell, a heron honk. No audio files,
// nothing loads, and the context only starts on the first user interaction.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (!ctx) {
      const Factory = window.AudioContext || window.webkitAudioContext;
      if (Factory) ctx = new Factory();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, seconds, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
    if (muted || !ensureContext()) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    get muted() { return muted; },
    unlock() { ensureContext(); },
    toggleMute() { muted = !muted; return muted; },
    step() { tone(520 + Math.random() * 60, 0.05, 'triangle', 0.015); },
    letter() { tone(880, 0.12, 'sine', 0.07); tone(1318, 0.16, 'sine', 0.06, null, 0.08); },
    bell() { tone(1568, 0.5, 'sine', 0.05); tone(2093, 0.35, 'sine', 0.03); },
    bump() { tone(300, 0.22, 'sawtooth', 0.05, 140); },
    locked() { tone(220, 0.14, 'square', 0.035); tone(196, 0.18, 'square', 0.035, null, 0.12); },
    levelDone() { [659, 880, 1108].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, null, i * 0.1)); },
    victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, null, i * 0.13)); },
    click() { tone(740, 0.06, 'triangle', 0.04); },
  };
}
