// Synthesised sound: every effect is a small WebAudio oscillator phrase, so
// the game needs no audio files. Nothing here runs until the first user
// gesture creates the AudioContext, and M mutes everything.

let context = null;
let muted = false;

function audio() {
  if (muted) return null;
  try {
    if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** One tone: frequency, length in seconds, waveform, volume. */
function tone(freq, seconds, type = 'sine', volume = 0.12, when = 0) {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

/** A tone that slides from one frequency to another. */
function slide(fromFreq, toFreq, seconds, type = 'sine', volume = 0.12) {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromFreq, start);
  osc.frequency.exponentialRampToValueAtTime(toFreq, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export const sounds = {
  /** Warm the context on the first gesture so later effects play at once. */
  unlock() {
    audio();
  },
  step() {
    tone(340, 0.05, 'triangle', 0.03);
  },
  bump() {
    tone(140, 0.07, 'square', 0.04);
  },
  key() {
    tone(660, 0.12, 'sine', 0.12);
    tone(990, 0.18, 'sine', 0.1, 0.09);
  },
  door() {
    slide(180, 520, 0.35, 'sawtooth', 0.05);
    tone(880, 0.2, 'sine', 0.08, 0.3);
  },
  wisp() {
    slide(520, 90, 0.4, 'sawtooth', 0.1);
  },
  win() {
    [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.28, 'sine', 0.12, i * 0.11));
  },
};

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}
