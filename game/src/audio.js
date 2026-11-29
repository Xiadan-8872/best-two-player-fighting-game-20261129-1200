// Ember Clash — synthesized sound effects. One job: WebAudio bleeps and thumps, no audio
// files. Every effect is a short oscillator/noise burst; the game calls these from its events.
let context = null;
let muted = false;
let noiseBuffer = null;

function audioContext() {
  if (context) return context;
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    const length = Math.floor(context.sampleRate * 0.25);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  } catch {
    context = null;
  }
  return context;
}

function tone(freqFrom, freqTo, duration, type, gainValue, delay = 0) {
  const ctx = audioContext();
  if (!ctx || muted) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), start + duration);
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // Audio is decoration: a failure here must never break the fight.
  }
}

function noise(duration, gainValue, filterFreq, delay = 0) {
  const ctx = audioContext();
  if (!ctx || muted || !noiseBuffer) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
    source.stop(start + duration + 0.02);
  } catch {
    // Audio is decoration: a failure here must never break the fight.
  }
}

export const sfx = {
  hit() {
    noise(0.09, 0.5, 1800);
    tone(180, 60, 0.1, 'square', 0.25);
  },
  block() {
    tone(520, 340, 0.07, 'triangle', 0.2);
    noise(0.05, 0.2, 3200);
  },
  jump() {
    tone(260, 520, 0.12, 'sine', 0.12);
  },
  special() {
    tone(160, 880, 0.28, 'sawtooth', 0.18);
    noise(0.25, 0.25, 2400, 0.05);
  },
  ko() {
    tone(320, 40, 0.6, 'sawtooth', 0.3);
    noise(0.5, 0.4, 900);
  },
  bell() {
    tone(1180, 1180, 0.35, 'sine', 0.25);
    tone(1568, 1568, 0.4, 'sine', 0.18, 0.05);
  },
  select() {
    tone(660, 880, 0.08, 'sine', 0.15);
  },
};

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}
