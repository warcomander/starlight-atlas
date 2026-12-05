// STARLIGHT ATLAS II — seeded random numbers.
// One file, one job: deterministic randomness. Every number the simulation
// draws comes from a splitmix32 stream seeded per world, so the same seed
// always replays the same run. The global unseeded random source is never
// used anywhere in the sim.
'use strict';

/** A splitmix32 generator: returns a float in [0, 1). */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x9e3779b9) | 0;
    let t = Math.imul(a ^ (a >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

/** A float in [lo, hi) from `rng`. */
export function randRange(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

/** An integer in [lo, hi] from `rng`. */
export function randInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}
