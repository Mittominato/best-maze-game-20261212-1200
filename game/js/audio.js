// Synthesised sound: no audio files, everything is Web Audio oscillators
// and filtered noise, created lazily on the first user gesture (browsers
// refuse to start an AudioContext before one). Every call is a no-op until
// then, and while muted, so game code can fire sounds unconditionally.

const MASTER_VOLUME = 0.5;

let ctx = null;
let master = null;
let muted = false;
let ambientNodes = null;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : MASTER_VOLUME;
  master.connect(ctx.destination);
  startAmbient();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
  return muted;
}

export function isMuted() {
  return muted;
}

// One enveloped oscillator note. freqEnd glides the pitch (swoops, alarms).
function tone({ freq, freqEnd = null, type = 'sine', dur = 0.2, gain = 0.2, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Filtered noise burst: dash whoosh, flare pop, stone scrape.
function noise({ dur = 0.25, gain = 0.15, from = 1200, to = 300, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

// A low, slowly breathing drone: two detuned sines through a low-pass,
// like water pressing on the vault walls. Very quiet on purpose.
function startAmbient() {
  if (!ctx || ambientNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 220;
  const a = ctx.createOscillator();
  a.type = 'sine';
  a.frequency.value = 55;
  const b = ctx.createOscillator();
  b.type = 'sine';
  b.frequency.value = 82.4; // a fifth above, slightly sour
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.016;
  lfo.connect(lfoGain).connect(gain.gain);
  a.connect(filter);
  b.connect(filter);
  filter.connect(gain).connect(master);
  a.start();
  b.start();
  lfo.start();
  ambientNodes = { a, b, lfo, gain };
}

export const sfx = {
  step() {
    // Slight pitch wander so footsteps on stone never sound looped.
    const base = 460 + Math.random() * 140;
    noise({ dur: 0.06, gain: 0.028, from: base, to: base * 0.45 });
  },
  gem(combo = 0) {
    const base = 880 * Math.pow(2, Math.min(combo, 8) / 12);
    tone({ freq: base, type: 'triangle', dur: 0.16, gain: 0.16 });
    tone({ freq: base * 1.5, type: 'sine', dur: 0.22, gain: 0.12, delay: 0.05 });
  },
  key() {
    tone({ freq: 659, type: 'triangle', dur: 0.18, gain: 0.18 });
    tone({ freq: 988, type: 'triangle', dur: 0.26, gain: 0.18, delay: 0.11 });
    tone({ freq: 1319, type: 'sine', dur: 0.4, gain: 0.14, delay: 0.22 });
  },
  shrine() {
    tone({ freq: 392, type: 'sine', dur: 0.6, gain: 0.14 });
    tone({ freq: 587, type: 'sine', dur: 0.7, gain: 0.1, delay: 0.12 });
  },
  dash() {
    noise({ dur: 0.22, gain: 0.12, from: 700, to: 2400 });
  },
  flare() {
    noise({ dur: 0.3, gain: 0.14, from: 300, to: 1800 });
    tone({ freq: 1568, type: 'sine', dur: 0.35, gain: 0.06, delay: 0.08 });
  },
  alert() {
    tone({ freq: 233, freqEnd: 466, type: 'sawtooth', dur: 0.28, gain: 0.07 });
  },
  hurt() {
    tone({ freq: 220, freqEnd: 82, type: 'square', dur: 0.32, gain: 0.16 });
    noise({ dur: 0.2, gain: 0.14, from: 900, to: 200 });
  },
  locked() {
    tone({ freq: 174, type: 'square', dur: 0.14, gain: 0.1 });
    tone({ freq: 174, type: 'square', dur: 0.14, gain: 0.1, delay: 0.17 });
  },
  portal() {
    tone({ freq: 523, type: 'sine', dur: 0.5, gain: 0.14 });
    tone({ freq: 784, type: 'sine', dur: 0.6, gain: 0.14, delay: 0.14 });
    tone({ freq: 1047, type: 'sine', dur: 0.9, gain: 0.14, delay: 0.28 });
    noise({ dur: 0.8, gain: 0.05, from: 400, to: 3200 });
  },
  victory() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', dur: 0.55, gain: 0.16, delay: i * 0.16 });
    });
  },
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', dur: 0.6, gain: 0.15, delay: i * 0.24 });
    });
  },
  ui() {
    tone({ freq: 740, type: 'sine', dur: 0.08, gain: 0.08 });
  },
};
