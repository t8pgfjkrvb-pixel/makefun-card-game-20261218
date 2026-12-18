// Tiny WebAudio synth: no audio files, every sound is an oscillator envelope.
let ctx = null;
let muted = false;

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
  if (muted) return;
  try {
    const c = ac();
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch { /* audio is decoration; never break the game for it */ }
}

function noise(dur, gain = 0.1, delay = 0) {
  if (muted) return;
  try {
    const c = ac();
    const t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const g = c.createGain(); g.gain.value = gain;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    src.connect(f).connect(g).connect(c.destination);
    src.start(t);
  } catch { /* see tone() */ }
}

export const sfx = {
  play:   () => { tone(520, 0.12, 'triangle', 0.14, 880); noise(0.18, 0.05); },       // card whoosh + burn crackle
  hit:    () => { tone(160, 0.16, 'sawtooth', 0.18, 60); noise(0.12, 0.12); },
  block:  () => tone(300, 0.14, 'square', 0.1, 420),
  heal:   () => { tone(660, 0.16, 'sine', 0.13); tone(990, 0.2, 'sine', 0.13, null, 0.09); },
  hurt:   () => tone(220, 0.22, 'sawtooth', 0.18, 90),
  draft:  () => { tone(784, 0.14, 'triangle', 0.15); tone(1046, 0.2, 'triangle', 0.15, null, 0.1); },
  win:    () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.16, null, i * 0.13)),
  lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, null, i * 0.16)),
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
};
