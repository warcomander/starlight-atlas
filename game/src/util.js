// STARLIGHT ATLAS — small math helpers.
// One file, one job: the pure arithmetic every other simulation module
// shares (clamping, distances, bearings, shortest turns, tiny hashes).
// Nothing here touches the world, the DOM, or any clock: same inputs always
// give the same outputs, so replays stay bit-identical.
'use strict';

export const TAU = Math.PI * 2;

/** Pin `v` into [lo, hi]. */
export function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Straight-line distance between two points. */
export function distBetween(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Bearing from (ax, ay) toward (bx, by), in radians. */
export function bearingTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Shortest signed turn from angle `from` to angle `to`, in (-PI, PI]. */
export function turnDiff(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/**
 * A tiny deterministic hash of a string into [0, 1). The renderer uses it
 * to place surface features (craters, continents, storms) on a planet: the
 * same planet always draws the same face, with no random state at all.
 */
export function hashName(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Append a human-readable line to the discovery log, keeping the last 40. */
export function noteLog(world, text) {
  world.log.push(text);
  if (world.log.length > 40) world.log.splice(0, world.log.length - 40);
}
