// STARLIGHT ATLAS — solar flares.
// One file, one job: the flare clock. Every ~45 s a random system gets a
// 3 s warning, then burns for 6 s. Ships inside the burn take a little
// damage; drones take three times as much — the arena rewards pilots who
// lure pirates into the fire.
'use strict';

import { FLARE, SYSTEMS } from './config.js';
import { systemOf } from './sector.js';
import { showBanner } from './missions.js';
import { noteLog } from './util.js';

/**
 * Advance the flare clock by one step. Returns the burning system while the
 * flare is active, otherwise null. The two generator draws (which system,
 * how long until the next one) happen in the same places as before, so
 * replays stay bit-identical.
 */
export function advanceFlare(world, dt) {
  const fl = world.flare;
  const rng = world.rng;
  fl.timer -= dt;
  if (fl.state === 'idle' && fl.timer <= 0) {
    const sys = SYSTEMS[Math.floor(rng() * SYSTEMS.length)];
    fl.state = 'warn';
    fl.systemId = sys.id;
    fl.timer = FLARE.warnTime;
    showBanner(world, `SOLAR FLARE — ${sys.name} in 3…2…1`, 3);
    noteLog(world, `⚠ Flare warning — ${sys.name}`);
  } else if (fl.state === 'warn' && fl.timer <= 0) {
    fl.state = 'active';
    fl.timer = FLARE.duration;
    noteLog(world, `☀ Flare burning — ${fl.systemId}`);
  } else if (fl.state === 'active' && fl.timer <= 0) {
    fl.state = 'idle';
    fl.systemId = null;
    fl.timer = FLARE.every + rng() * 10 - 5;
  }
  if (fl.state === 'active' && fl.systemId) return systemOf(fl.systemId);
  return null;
}
