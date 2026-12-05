// STARLIGHT ATLAS II — small shared helpers.
// One file, one job: geometry and text helpers used by the sim and the
// renderer. Pure functions only — nothing here reads the clock or the DOM.
'use strict';

/** Euclidean distance between two points. */
export function distBetween(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/** Bearing from (x1, y1) to (x2, y2), in radians. */
export function bearingTo(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

/** Shortest signed turn from angle `a` to angle `b`, in [-PI, PI]. */
export function turnDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Clamp `v` into [lo, hi]. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * A stable 0..1 hash of a short string, for placing deterministic details
 * (craters, sparks, surface blobs) without spending RNG draws.
 */
export function hashName(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Append a line to the discovery log (newest last, capped at 6). */
export function noteLog(world, text) {
  world.log.push(text);
  while (world.log.length > 6) world.log.shift();
}
