// STARLIGHT ATLAS II — solar flares, the living arena.
// One file, one job: run the flare clock. Every ~45 s a random system is
// warned for 3 s, then burns for 6 s. Ships inside take damage; pirate
// drones inside take triple — luring one in is the smartest way to clear
// the sky. Deterministic: the system is picked from the world RNG.
'use strict';

import { FLARE, SYSTEMS } from './config.js';
import { noteLog } from './util.js';

/**
 * Advance the flare by `dt`. Returns the burning system (or null) so the
 * sim and the drones can apply damage this step.
 */
export function advanceFlare(world, dt) {
  const fl = world.flare;
  if (fl.state === 'idle') {
    fl.nextIn -= dt;
    if (fl.nextIn <= 0) {
      const pick = SYSTEMS[Math.floor(world.rng() * SYSTEMS.length)];
      fl.state = 'warn';
      fl.systemId = pick.id;
      fl.timer = FLARE.warnTime;
      fl.nextIn = FLARE.every;
      noteLog(world, `⚠ Flare warning — ${pick.name}`);
    }
    return null;
  }
  if (fl.state === 'warn') {
    fl.timer -= dt;
    if (fl.timer <= 0) {
      fl.state = 'active';
      fl.timer = FLARE.duration;
      const sys = SYSTEMS.find((s) => s.id === fl.systemId);
      noteLog(world, `☀ Flare burning — ${sys ? sys.name : fl.systemId}`);
    }
    return null;
  }
  // active
  fl.timer -= dt;
  if (fl.timer <= 0) {
    fl.state = 'idle';
    fl.systemId = null;
    fl.nextIn = FLARE.every;
    return null;
  }
  return SYSTEMS.find((s) => s.id === fl.systemId) || null;
}
