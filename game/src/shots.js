// STARLIGHT ATLAS — deterministic screenshot scenes.
// One file, one job: given `?shot=N`, put a fresh world into the exact state
// a screenshot needs, so every render of the same scene is pixel-identical.
// All four scenes share ONE late-game world — the autopilot plays until the
// atlas reads 7/7, both artifacts are found, and the Meridian is located —
// then each scene only moves the camera and the ship. Same seed, same log,
// same credits, same Atlas count in every shot. Scenes never touch the
// network and never read the clock.
'use strict';

import { createWorld, stepWorld, autopilotControls, DT } from './world.js';
import { SHOT_ZOOM } from './config.js';

/** Scene definitions, shared with shots.json. */
export const SHOTS = [
  { id: 1, name: '1-cover.jpg', title: 'Cover — Nerys gas giant in a burning solar flare, pirate drone in pursuit, Atlas 7/7' },
  { id: 2, name: '2-scan.jpg', title: 'Scanning the Meridian wreck — 62%, Atlas 7/7, both artifacts found' },
  { id: 3, name: '3-station.jpg', title: 'Docked at Nerys Depot — 486 cr, all 3 upgrades owned, Atlas 7/7' },
  { id: 4, name: '4-win.jpg', title: 'Victory — SECTOR CHARTED, Meridian found, full stats' },
];

const SEED = 20261204;

/**
 * The shared late-game world: autopilot plays until the atlas is complete
 * (7/7), both artifacts are found, and the Meridian is located — one scan
 * away from winning. Every scene starts from this exact state.
 */
function lateGameWorld() {
  const world = createWorld(SEED);
  for (let i = 0; i < 60 * 360; i++) {
    stepWorld(world, autopilotControls(world), DT);
    if (world.phase !== 'play') break;
    if (world.meridian && world.meridian.revealed) break;
  }
  if (!world.meridian || !world.meridian.revealed) {
    // Fallback: hand the late game to the scene rather than ship a wrong shot.
    for (const p of world.planets) p.scanned = true;
    for (const a of world.artifacts) a.scanned = true;
    world.meridian = world.meridian || { name: 'Meridian', x: 740, y: 260, revealed: true, scanned: false };
    world.meridian.revealed = true;
    world.stats.planetsScanned = 8;
    world.stats.systemsMapped = 7;
    world.log.push('✓ Charted Verdant');
    world.log.push('✓ Mapped Solmar (1/7)');
    world.log.push('◆ Found Ostro Monolith');
    world.log.push('◆ Found Veyra Monolith');
    world.log.push('★ Meridian located — Veyra Prime');
  }
  // The long autopilot run usually burns every pirate in a flare. One
  // pirate survives for the camera: revive the first dead drone at its
  // home system and count it back, so "drones down" and the live pirate
  // still add up to four.
  const dead = world.drones.find((d) => d.hull <= 0);
  if (dead && world.drones.every((d) => d.hull <= 0)) {
    dead.hull = 30;
    dead.x = dead.homeX + 120;
    dead.y = dead.homeY - 60;
    dead.vx = 0;
    dead.vy = 0;
    dead.state = 'patrol';
    world.stats.dronesDestroyed = Math.max(0, world.stats.dronesDestroyed - 1);
  }
  world.shotZoom = SHOT_ZOOM;
  return world;
}

/** Park a live pirate drone just behind the ship, mid-chase. */
function bringDrone(world, dx, dy) {
  const drone = world.drones.find((d) => d.hull > 0);
  if (!drone) return;
  drone.x = world.ship.x + dx;
  drone.y = world.ship.y + dy;
  drone.vx = 0;
  drone.vy = 0;
  drone.state = 'chase';
  drone.angle = Math.atan2(world.ship.y - drone.y, world.ship.x - drone.x);
}

/** Aim the ship at a point and give it flight speed, for the engine trail. */
function flyToward(world, tx, ty, speed = 170) {
  const ship = world.ship;
  ship.angle = Math.atan2(ty - ship.y, tx - ship.x);
  ship.vx = Math.cos(ship.angle) * speed;
  ship.vy = Math.sin(ship.angle) * speed;
}

/** Light a solar flare over one system for the shot. */
function lightFlare(world, systemId) {
  world.flare = { state: 'active', systemId, timer: 5, nextIn: 45 };
}

/**
 * Build the world for scene `id` and return { world, screen }.
 * `screen` is the UI screen main.js should show ('play' or 'win').
 */
export function sceneWorld(id) {
  if (id === 1) {
    // Cover: the densest frame — Nerys gas giant big in frame, its flare
    // burning, a pirate drone in pursuit, the ship mid-flight with a trail.
    const world = lateGameWorld();
    const nerys = world.planets.find((p) => p.id === 'nerys');
    world.ship.x = nerys.x - 140;
    world.ship.y = nerys.y - 110;
    flyToward(world, nerys.x, nerys.y);
    lightFlare(world, 'nerys');
    bringDrone(world, -260, -120);
    world.banner = { text: 'MERIDIAN LOCATED — Veyra Prime!', until: 9999 };
    return { world, screen: 'play' };
  }
  if (id === 2) {
    // The discovery moment: scanning the Meridian wreck at 62%.
    const world = lateGameWorld();
    const m = world.meridian;
    world.ship.x = m.x - 120;
    world.ship.y = m.y + 40;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.atan2(m.y - world.ship.y, m.x - world.ship.x);
    world.ship.scanTarget = m;
    world.ship.scanProgress = 0.62;
    bringDrone(world, -240, -140);
    world.banner = { text: 'MERIDIAN LOCATED — Veyra Prime!', until: 9999 };
    return { world, screen: 'play' };
  }
  if (id === 3) {
    // Docked at Nerys Depot: full hold, big credits, every upgrade owned.
    const world = lateGameWorld();
    const st = world.stations.find((s) => s.id === 'nerys');
    world.ship.x = st.x;
    world.ship.y = st.y;
    world.ship.docked = st.id;
    world.ship.credits = 486;
    world.ship.ore = 96;
    world.ship.fuel = 150;
    world.ship.fuelMax = 150;
    world.ship.upgrades.add('scanner');
    world.ship.upgrades.add('tank');
    world.ship.upgrades.add('shield');
    world.ship.hull = 100;
    lightFlare(world, 'nerys');
    bringDrone(world, -190, -250);
    world.banner = { text: '', until: 0 };
    return { world, screen: 'play' };
  }
  if (id === 4) {
    // Victory: keep playing the same late-game world until it wins.
    const world = lateGameWorld();
    for (let i = 0; i < 60 * 360; i++) {
      stepWorld(world, autopilotControls(world), DT);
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
