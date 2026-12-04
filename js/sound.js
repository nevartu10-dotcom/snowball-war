// Sound effects made with the Web Audio API (no sound files needed).
let ctx = null;
let master = null;
let muted = localStorage.getItem('sb-muted') === '1';

// Browsers (especially iPhone) only allow sound after the user has tapped something.
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }));

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m;
  localStorage.setItem('sb-muted', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.9;
}

function ready() { return ctx && ctx.state === 'running' && !muted; }

let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  return s;
}

function env(gainNode, t0, attack, peak, decay) {
  const g = gainNode.gain;
  g.setValueAtTime(0.0001, t0);
  g.exponentialRampToValueAtTime(peak, t0 + attack);
  g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

function tone(freq, t0, dur, type = 'sine', peak = 0.3, endFreq = null) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  env(g, t0, 0.01, peak, dur);
  o.connect(g).connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function burst(t0, dur, filterType, f0, f1, peak, q = 1) {
  const s = noise();
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const g = ctx.createGain();
  env(g, t0, Math.min(0.03, dur / 4), peak, dur);
  s.connect(f).connect(g).connect(master);
  s.start(t0); s.stop(t0 + dur + 0.05);
}

// Swoosh of the throw
export function playThrow() {
  if (!ready()) return;
  const t = ctx.currentTime;
  burst(t, 0.45, 'bandpass', 500, 2200, 0.5, 1.4);
  tone(220, t, 0.12, 'triangle', 0.12, 120);   // little grunt of effort
}

// Soft "poof" into the snow
export function playMiss() {
  if (!ready()) return;
  const t = ctx.currentTime;
  burst(t, 0.3, 'lowpass', 1400, 200, 0.6);
  tone(110, t, 0.18, 'sine', 0.35, 60);
}

// Splat + bright "ding" when you score a hit
export function playHit() {
  if (!ready()) return;
  const t = ctx.currentTime;
  burst(t, 0.22, 'highpass', 900, 3000, 0.55);
  burst(t, 0.3, 'lowpass', 2000, 300, 0.5);
  tone(880, t + 0.08, 0.35, 'sine', 0.25);
  tone(1320, t + 0.16, 0.45, 'sine', 0.22);
}

// Player knocked out: descending "wah-wah"
export function playOut() {
  if (!ready()) return;
  const t = ctx.currentTime + 0.35;
  [392, 349, 311].forEach((f, i) => tone(f, t + i * 0.22, 0.25, 'triangle', 0.2, f * 0.94));
}

// Short ping when it's your turn
export function playYourTurn() {
  if (!ready()) return;
  const t = ctx.currentTime;
  tone(660, t, 0.12, 'sine', 0.2);
  tone(990, t + 0.1, 0.18, 'sine', 0.2);
}

// Little fanfare for the winner screen
export function playWin() {
  if (!ready()) return;
  const t = ctx.currentTime;
  [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.13, i === 3 ? 0.6 : 0.16, 'triangle', 0.22));
}
