// STARLIGHT ATLAS — synthesized sound.
// One file, one job: every sound is made with WebAudio, no audio files.
// Safe to construct headless: with no AudioContext everything is a no-op.
// All noise is seeded (no Math.random), so the audio path is deterministic.
'use strict';

import { makeRng } from './random.js';

/** Seeded noise source: one stream, so every boom and hiss replays alike. */
const noiseRng = makeRng(987654321);

/** Create the sound engine. Call `unlock()` from a user gesture once. */
export function createAudio() {
  return { ctx: null, muted: false, thrustNodes: null, lastBlip: 0 };
}

function ensure(engine) {
  if (engine.ctx) return engine.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    engine.ctx = new AC();
    return engine.ctx;
  } catch {
    return null;
  }
}

/** Resume the context after a user gesture (browsers block audio before it). */
export function unlockAudio(engine) {
  const ctx = ensure(engine);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function setMuted(engine, muted) {
  engine.muted = muted;
  if (muted) stopThrust(engine);
}

function tone(engine, freq, dur, type, vol, slideTo) {
  if (engine.muted) return;
  const ctx = ensure(engine);
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch { /* audio is decoration, never fatal */ }
}

function noise(engine, dur, vol, filterFreq) {
  if (engine.muted) return;
  const ctx = ensure(engine);
  if (!ctx) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (noiseRng() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 800;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch { /* decoration only */ }
}

export function playScanBlip(engine) {
  tone(engine, 880, 0.12, 'sine', 0.12, 1320);
}

export function playMineClink(engine) {
  tone(engine, 1240, 0.08, 'triangle', 0.12);
  setTimeout(() => tone(engine, 1560, 0.08, 'triangle', 0.1), 70);
}

export function playDock(engine) {
  tone(engine, 523, 0.15, 'sine', 0.12);
  setTimeout(() => tone(engine, 784, 0.2, 'sine', 0.12), 120);
}

export function playFlareAlarm(engine) {
  tone(engine, 440, 0.25, 'square', 0.06, 660);
  setTimeout(() => tone(engine, 440, 0.25, 'square', 0.06, 660), 300);
}

export function playExplosion(engine) {
  noise(engine, 0.5, 0.25, 500);
  tone(engine, 120, 0.4, 'sawtooth', 0.12, 40);
}

export function playWin(engine) {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => setTimeout(() => tone(engine, f, 0.35, 'triangle', 0.14), i * 160));
}

export function playLose(engine) {
  const notes = [392, 330, 262, 196];
  notes.forEach((f, i) => setTimeout(() => tone(engine, f, 0.4, 'sawtooth', 0.08), i * 200));
}

/** Looping filtered noise while thrusting; call every frame with `on`. */
export function setThrust(engine, on) {
  if (engine.muted) on = false;
  if (on && !engine.thrustNodes) {
    const ctx = ensure(engine);
    if (!ctx) return;
    try {
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = noiseRng() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const gain = ctx.createGain();
      gain.gain.value = 0.05;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      engine.thrustNodes = { src, gain };
    } catch { /* decoration only */ }
  } else if (!on && engine.thrustNodes) {
    stopThrust(engine);
  }
}

function stopThrust(engine) {
  if (!engine.thrustNodes) return;
  try {
    engine.thrustNodes.src.stop();
  } catch { /* already stopped */ }
  engine.thrustNodes = null;
}
