// STARLIGHT ATLAS II — banners, damage, and run endings.
// One file, one job: the small shared verbs the sim uses to talk to the
// player — show a banner, hurt the ship (shield halves it), chart a
// discovery, end the run in victory or defeat. No drawing here.
'use strict';

import { SHIP, WIN } from './config.js';
import { noteLog } from './util.js';
import { chartedCount } from './sector.js';

/** Show a centre-screen banner for `secs` seconds. */
export function showBanner(world, text, secs) {
  world.banner = { text, until: world.time + secs };
}

/** Damage the ship (halved by Aegis Shield). Ends the run at hull 0. */
export function hurtShip(world, amount) {
  const ship = world.ship;
  if (world.phase !== 'play' || ship.docked) return;
  const real = ship.upgrades.has('shield') ? amount * 0.5 : amount;
  ship.hull -= real;
  if (ship.hull <= 0) {
    ship.hull = 0;
    endRun(world, 'Hull breached — the Lumen is gone.');
  }
}

/** The run is over: lost, with a reason. */
export function endRun(world, reason) {
  if (world.phase !== 'play') return;
  world.phase = 'lose';
  world.loseReason = reason;
  noteLog(world, `✖ ${reason}`);
}

/** The run is over: won. Stats feed the victory screen. */
export function completeRun(world) {
  if (world.phase !== 'play') return;
  world.phase = 'win';
  const ship = world.ship;
  const time = Math.floor(world.time);
  const score = 10000 + world.stats.planetsScanned * 400
    + Math.floor(ship.credits) * 5 + Math.floor(ship.hull) * 10
    + world.stats.dronesDestroyed * 150;
  world.winStats = {
    time,
    planets: world.stats.planetsScanned,
    systems: chartedCount(world),
    credits: Math.floor(ship.credits),
    hull: Math.floor(ship.hull),
    score,
  };
  noteLog(world, `★ SECTOR CHARTED — score ${score}`);
}

/** A planet was fully scanned: mark it, log it, count it. */
export function notePlanetCharted(world, planet) {
  planet.scanned = true;
  world.stats.planetsScanned += 1;
  noteLog(world, `✓ Charted ${planet.name}`);
  const sys = world.planets.filter((p) => p.systemId === planet.systemId);
  if (sys.every((p) => p.scanned)) {
    world.stats.systemsMapped += 1;
    showBanner(world, `SYSTEM CHARTED: ${planet.systemId.toUpperCase()}`, 3);
    noteLog(world, `✓ Mapped ${planet.systemId} (${world.stats.systemsMapped}/${WIN.systemsToMap})`);
  }
}

/** An artifact was scanned. Finding all three reveals the Meridian. */
export function noteArtifactCharted(world, artifact) {
  artifact.scanned = true;
  showBanner(world, `ARTIFACT FOUND: ${artifact.name}`, 3);
  noteLog(world, `◆ Found ${artifact.name}`);
  if (world.artifacts.every((a) => a.scanned) && world.meridian) {
    world.meridian.revealed = true;
    showBanner(world, 'MERIDIAN LOCATED — Veyra Prime!', 4);
    noteLog(world, '★ Meridian located — Veyra Prime');
  }
}

/** The Meridian wreck was scanned: the sector is charted. */
export function noteMeridianCharted(world) {
  if (!world.meridian) return;
  world.meridian.scanned = true;
  showBanner(world, 'MERIDIAN FOUND!', 4);
  noteLog(world, '★ Meridian found — the lost ship!');
}
