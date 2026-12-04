// STARLIGHT ATLAS — mission events.
// One file, one job: everything that changes the run's fate — banners,
// hull damage, losing the ship, charting a planet or an artifact, and
// winning the sector. The log lines here are written as short human
// sentences, because the HUD paints the discovery log straight from them.
'use strict';

import { systemOf, chartedCount, hasUpgrade } from './sector.js';
import { noteLog } from './util.js';

/** Show a banner line for `seconds` more of game time. */
export function showBanner(world, text, seconds = 4) {
  world.banner = { text, until: world.time + seconds };
}

/** Hull damage (halved by the Aegis Shield); a breach loses the run. */
export function hurtShip(world, amount) {
  const ship = world.ship;
  if (hasUpgrade(world, 'shield')) amount *= 0.5;
  ship.hull -= amount;
  if (ship.hull <= 0) {
    ship.hull = 0;
    endRun(world, 'Hull breached — the KSV Lumen is lost.');
  }
}

/** The run is over, lost. Logs once, never twice. */
export function endRun(world, reason) {
  if (world.phase !== 'play') return;
  world.phase = 'lose';
  world.loseReason = reason;
  noteLog(world, `✖ Lost — ${reason}`);
}

/** The run is won. Scores from planets, credits, hull, and speed. */
export function completeRun(world) {
  if (world.phase !== 'play') return;
  const ship = world.ship;
  const time = world.time;
  const score = Math.max(0, Math.round(
    12000 + world.stats.planetsScanned * 250 + Math.floor(ship.credits) * 5
    + Math.floor(ship.hull) * 15 - Math.floor(time) * 5,
  ));
  world.phase = 'win';
  world.winStats = {
    time: Math.round(time * 10) / 10,
    planets: world.stats.planetsScanned,
    systems: chartedCount(world),
    credits: Math.floor(ship.credits),
    hull: Math.floor(ship.hull),
    score,
  };
  noteLog(world, `★ SECTOR CHARTED — score ${score}`);
}

/** A planet finished scanning: chart it, and maybe complete its system. */
export function notePlanetCharted(world, planet) {
  planet.scanned = true;
  world.stats.planetsScanned += 1;
  showBanner(world, `PLANET CHARTED: ${planet.name}`, 4);
  noteLog(world, `✓ Charted ${planet.name}`);
  if (world.planets.filter((p) => p.systemId === planet.systemId).every((p) => p.scanned)) {
    world.stats.systemsMapped = chartedCount(world);
    const sys = systemOf(planet.systemId);
    showBanner(world, `SYSTEM CHARTED: ${sys.name} (${world.stats.systemsMapped}/7)`, 5);
    noteLog(world, `✓ Mapped ${sys.name} (${world.stats.systemsMapped}/7)`);
  }
}

/** An artifact finished scanning; the second one reveals the Meridian. */
export function noteArtifactCharted(world, art) {
  art.scanned = true;
  showBanner(world, `ARTIFACT FOUND: ${art.name}`, 5);
  noteLog(world, `◆ Found ${art.name}`);
  if (world.artifacts.every((a) => a.scanned)) {
    world.meridian.revealed = true;
    showBanner(world, 'MERIDIAN LOCATED — Veyra Prime!', 6);
    noteLog(world, '★ Meridian located — Veyra Prime');
  }
}

/** The Meridian wreck itself finished scanning. */
export function noteMeridianCharted(world) {
  world.meridian.scanned = true;
  showBanner(world, 'MERIDIAN FOUND!', 5);
  noteLog(world, '★ Meridian found — the lost ship!');
}
