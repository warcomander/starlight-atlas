// STARLIGHT ATLAS — seeded random numbers.
// One file, one job: deterministic randomness for the world simulation.
// splitmix32: small, fast, and fully reproducible from one 32-bit seed, so a
// wintest seed always replays the same sector.
'use strict';

/** A splitmix32 generator: next() returns a float in [0, 1). */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x9e3779b9) >>> 0;
    let z = a;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    z = (z ^ (z >>> 15)) >>> 0;
    return z / 4294967296;
  };
}

/** Integer in [min, max] from a generator. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max) from a generator. */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of an array from a generator. */
export function randPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
