// STARLIGHT ATLAS II — synthesized sound, no audio files.
// One file, one job: every sound the game makes, built from WebAudio
// oscillators and filtered noise. All seeded noise; M mutes everything.
'use strict';

/** Fresh audio state; the context is created lazily on first unlock. */
export function createAudio() {
  return { ctx: null, muted: false, thrust: null, thrustGain: null };
}

function ctxOf(audio) {
  if (!audio.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
  }
  if (audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.ctx;
}

/** Unlock audio after a user gesture (browsers block sound before one). */
export function unlockAudio(audio) {
  ctxOf(audio);
}

/** Mute or unmute everything. */
export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.thrustGain) audio.thrustGain.gain.value = 0;
}

function blip(audio, freq, dur, type = 'sine', vol = 0.12) {
  if (audio.muted) return;
  const ctx = ctxOf(audio);
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + dur);
}

// Deterministic noise: a tiny seeded generator, so the audio never draws
// from the unseeded global random source. The sequence is fixed per run.
let noiseSeed = 123456789;
function noiseRand() {
  noiseSeed |= 0;
  noiseSeed = (noiseSeed + 0x6D2B79F5) | 0;
  let t = Math.imul(noiseSeed ^ (noiseSeed >>> 15), 1 | noiseSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function noiseBurst(audio, dur, vol = 0.2, freq = 800) {
  if (audio.muted) return;
  const ctx = ctxOf(audio);
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (noiseRand() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start();
}

/** Continuous thrust rumble while the engine burns. */
export function setThrust(audio, on) {
  if (audio.muted) on = false;
  const ctx = on ? ctxOf(audio) : audio.ctx;
  if (!ctx) return;
  if (on && !audio.thrust) {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = noiseRand() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
    audio.thrust = src;
    audio.thrustGain = g;
  } else if (!on && audio.thrust) {
    try { audio.thrust.stop(); } catch { /* already stopped */ }
    audio.thrust = null;
    audio.thrustGain = null;
  }
}

export function playScanBlip(audio) { blip(audio, 880, 0.12, 'sine', 0.1); }
export function playMineClink(audio) { blip(audio, 1320, 0.08, 'square', 0.07); }
export function playDock(audio) { blip(audio, 523, 0.15, 'sine', 0.12); setTimeout(() => blip(audio, 784, 0.2, 'sine', 0.12), 120); }
export function playFlareAlarm(audio) { blip(audio, 440, 0.25, 'sawtooth', 0.08); setTimeout(() => blip(audio, 440, 0.25, 'sawtooth', 0.08), 300); }
export function playExplosion(audio) { noiseBurst(audio, 0.5, 0.25, 500); }
export function playLaser(audio) { blip(audio, 1560, 0.07, 'square', 0.05); }
export function playWin(audio) {
  blip(audio, 523, 0.2, 'sine', 0.12);
  setTimeout(() => blip(audio, 659, 0.2, 'sine', 0.12), 150);
  setTimeout(() => blip(audio, 784, 0.35, 'sine', 0.12), 300);
}
export function playLose(audio) {
  blip(audio, 330, 0.3, 'sawtooth', 0.1);
  setTimeout(() => blip(audio, 220, 0.5, 'sawtooth', 0.1), 250);
}
