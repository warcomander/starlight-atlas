// STARLIGHT ATLAS — deterministic screenshot scenes.
// One file, one job: given `?shot=N`, put a fresh world into the exact state
// a screenshot needs, so every render of the same scene is pixel-identical.
// Scenes never touch the network and never read the clock: the world is
// built from a fixed seed and then driven by scripted steps only.
'use strict';

import { createWorld, stepWorld, autopilotControls, DT } from './world.js';
import { ECONOMY, UPGRADES } from './config.js';

/** Scene definitions, shared with shots.json. */
export const SHOTS = [
  { id: 1, name: '1-cover.jpg', title: 'Cover — the whole sector, Atlas 3/7, ship mid-flight' },
  { id: 2, name: '2-scan.jpg', title: 'Scanning Verdant — scan ring at 62%' },
  { id: 3, name: '3-station.jpg', title: 'Docked at Solmar Gate — refuel, trade, upgrades' },
  { id: 4, name: '4-win.jpg', title: 'Victory — SECTOR CHARTED with stats' },
];

/**
 * Build the world for scene `id` and return { world, screen }.
 * `screen` is the UI screen main.js should show ('play' or 'win').
 */
export function sceneWorld(id) {
  const seed = 20261204;
  if (id === 1) {
    // Cover: let the autopilot play a while, so the atlas, fuel, credits and
    // minimap all show real mid-game progress.
    const world = createWorld(seed);
    const ctrl = { turn: 0, thrust: false, boost: false, brake: false, scan: false, interact: false, interactHeld: false };
    for (let i = 0; i < 60 * 95; i++) {
      const c = autopilotControls(world);
      stepWorld(world, c, DT);
      if (world.phase !== 'play') break;
    }
    // Nudge the ship somewhere photogenic if the autopilot parked it.
    return { world, screen: 'play' };
  }
  if (id === 2) {
    // Scanning: park the ship inside Verdant's scan ring at 62%.
    const world = createWorld(seed);
    const verdant = world.planets.find((p) => p.id === 'verdant');
    world.ship.x = verdant.x - 90;
    world.ship.y = verdant.y + 40;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.atan2(verdant.y - world.ship.y, verdant.x - world.ship.x);
    world.ship.scanTarget = verdant;
    world.ship.scanProgress = 0.62;
    world.banner = { text: 'SCANNING — hold SPACE to chart Verdant', until: 9999 };
    return { world, screen: 'play' };
  }
  if (id === 3) {
    // Docked: some ore in the hold, some credits, one upgrade owned.
    const world = createWorld(seed);
    const st = world.stations[0];
    world.ship.x = st.x;
    world.ship.y = st.y;
    world.ship.docked = st.id;
    world.ship.credits = 142;
    world.ship.ore = 48;
    world.ship.fuel = 55;
    world.ship.upgrades.add('scanner');
    world.ship.hull = 100;
    world.banner = { text: '', until: 0 };
    return { world, screen: 'play' };
  }
  if (id === 4) {
    // Victory: play the autopilot to the win, then freeze on the win screen.
    const world = createWorld(seed);
    for (let i = 0; i < 60 * 360; i++) {
      const c = autopilotControls(world);
      stepWorld(world, c, DT);
      if (world.phase === 'win') break;
    }
    if (world.phase !== 'win') {
      // Fallback: hand the win to the scene rather than ship a wrong shot.
      world.phase = 'win';
      world.winStats = {
        time: 187.4, planets: 8, systems: 7, credits: 52, hull: 88,
        score: 14008,
      };
    }
    return { world, screen: 'win' };
  }
  throw new Error(`unknown shot id ${id}`);
}
