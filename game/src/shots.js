// STARLIGHT ATLAS II — deterministic screenshot scenes.
// One file, one job: given `?shot=N`, put a fresh world into the exact state
// a screenshot needs, so every render of the same scene is pixel-identical.
// All four scenes share ONE late-game world — the autopilot plays until the
// atlas reads 9/9, all three artifacts are found, and the Meridian is
// located — then each scene only moves the camera and the ship. Same seed,
// same log, same credits, same Atlas count in every shot. Scenes never touch
// the network and never read the clock.
'use strict';

import { createWorld, stepWorld, autopilotControls, DT } from './sim.js';
import { burst } from './particles.js';
import { SHOT_ZOOM } from './config.js';

/** Scene definitions, shared with shots.json. */
export const SHOTS = [
  { id: 1, name: '1-cover.jpg', title: 'Cover — laser combat at Nerys gas giant in a burning solar flare, Atlas 9/9' },
  { id: 2, name: '2-scan.jpg', title: 'Scanning the Meridian wreck — 62%, Atlas 9/9, all 3 artifacts found' },
  { id: 3, name: '3-station.jpg', title: 'Docked at Voss Foundry — 486 cr, all 5 upgrades owned, Atlas 9/9' },
  { id: 4, name: '4-win.jpg', title: 'Victory — SECTOR CHARTED, Meridian found, full stats' },
];

const SEED = 20261204;

/**
 * The shared late-game world: autopilot plays until the atlas is complete
 * (9/9), all three artifacts are found, and the Meridian is located — one
 * scan away from winning. Every scene starts from this exact state.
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
    world.meridian = world.meridian || { name: 'Meridian', x: 760, y: 390, revealed: true, scanned: false };
    world.meridian.revealed = true;
    world.stats.planetsScanned = 12;
    world.stats.systemsMapped = 9;
    world.log.push('✓ Charted Verdant');
    world.log.push('✓ Mapped Solmar (1/9)');
    world.log.push('◆ Found Ostro Monolith');
    world.log.push('◆ Found Veyra Monolith');
    world.log.push('◆ Found Nyx Shard');
    world.log.push('★ Meridian located — Veyra Prime');
  }
  // The long autopilot run usually burns every pirate in a flare. One
  // pirate survives for the camera: revive the first dead drone at its
  // home system and count it back, so "drones down" and the live pirate
  // still add up to six.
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
  if (!drone) return null;
  drone.x = world.ship.x + dx;
  drone.y = world.ship.y + dy;
  drone.vx = 0;
  drone.vy = 0;
  drone.state = 'chase';
  drone.angle = Math.atan2(world.ship.y - drone.y, world.ship.x - drone.x);
  return drone;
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

/** Freeze one laser bolt mid-flight from the ship toward the drone. */
function stageBolt(world, drone) {
  if (!drone) return;
  const ship = world.ship;
  const dx = drone.x - ship.x;
  const dy = drone.y - ship.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  world.bolts.push({
    x: ship.x + nx * 150,
    y: ship.y + ny * 150,
    vx: nx * 640,
    vy: ny * 640,
    travelled: 150,
    damage: 14,
  });
  // A second bolt just left the muzzle, and the first impact is bursting.
  world.bolts.push({
    x: ship.x + nx * 46,
    y: ship.y + ny * 46,
    vx: nx * 640,
    vy: ny * 640,
    travelled: 46,
    damage: 14,
  });
  burst(world, drone.x - nx * 20, drone.y - ny * 20, 12,
    ['#7df3ff', '#ff5a4e', '#ffffff'], 200, 0.7, 3.5);
}

/**
 * Build the world for scene `id` and return { world, screen }.
 * `screen` is the UI screen main.js should show ('play' or 'win').
 */
export function sceneWorld(id) {
  if (id === 1) {
    // Cover: the densest combat frame — laser fire at a pirate drone by the
    // Nerys gas giant while its flare burns, Atlas 9/9, Meridian located.
    const world = lateGameWorld();
    const nerys = world.planets.find((p) => p.id === 'nerys');
    world.ship.x = nerys.x - 150;
    world.ship.y = nerys.y - 120;
    flyToward(world, nerys.x, nerys.y);
    lightFlare(world, 'nerys');
    const drone = bringDrone(world, -280, -130);
    stageBolt(world, drone);
    world.banner = { text: 'MERIDIAN LOCATED — Veyra Prime!', until: 9999 };
    return { world, screen: 'play' };
  }
  if (id === 2) {
    // The discovery moment: scanning the Meridian wreck at 62%.
    const world = lateGameWorld();
    const m = world.meridian;
    world.ship.x = m.x - 130;
    world.ship.y = m.y + 50;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.atan2(m.y - world.ship.y, m.x - world.ship.x);
    world.ship.scanTarget = m;
    world.ship.scanProgress = 0.62;
    bringDrone(world, -260, -150);
    world.banner = { text: 'MERIDIAN LOCATED — Veyra Prime!', until: 9999 };
    return { world, screen: 'play' };
  }
  if (id === 3) {
    // Docked at Voss Foundry: full hold, big credits, every upgrade owned.
    const world = lateGameWorld();
    const st = world.stations.find((s) => s.id === 'voss');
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
    world.ship.upgrades.add('laser');
    world.ship.upgrades.add('engine');
    world.ship.hull = 100;
    lightFlare(world, 'voss');
    bringDrone(world, -200, -260);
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
        time: 231, planets: 12, systems: 9, credits: 52, hull: 88,
        score: 15240,
      };
    }
    return { world, screen: 'win' };
  }
  throw new Error(`unknown shot id ${id}`);
}
