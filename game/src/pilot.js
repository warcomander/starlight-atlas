// STARLIGHT ATLAS — the demo autopilot.
// One file, one job: play the game well enough to prove it can be won.
// The pilot picks one job at a time — flee a close pirate, dock for fuel
// or repairs, mine a rock that is already nearby, or fly to the next
// unscanned planet, artifact, or the Meridian itself — then steers there,
// sidestepping asteroids on the way. The decisions are the same ones the
// original pilot made, so the wintest replays the same winning runs.
'use strict';

import { SHIP, SCAN, ECONOMY, AUTOPILOT } from './config.js';
import {
  nearestStation, hasUpgrade, scanRange,
} from './sector.js';
import { sellOre, refuelShip, buyUpgrade } from './economy.js';
import { distBetween, bearingTo, turnDiff } from './util.js';

function emptyControls() {
  return {
    turn: 0, thrust: false, boost: false, brake: false,
    scan: false, interact: false, interactHeld: false,
  };
}

/** The nearest item of a list to (x, y), optionally filtered, with distance. */
function nearestOf(list, x, y, keep) {
  let best = null;
  let bestD = Infinity;
  for (const it of list) {
    if (keep && !keep(it)) continue;
    const dd = distBetween(x, y, it.x, it.y);
    if (dd < bestD) { bestD = dd; best = it; }
  }
  return { item: best, dist: bestD };
}

/** Controls for one step of the demo autopilot: fly, scan, mine, dock, win. */
export function autopilotControls(world) {
  const ship = world.ship;
  const ctrl = emptyControls();
  if (world.phase !== 'play') return ctrl;

  // Docked: do the station chores, then leave.
  if (ship.docked) {
    sellOre(world);
    refuelShip(world);
    if (ship.credits >= 120 && !hasUpgrade(world, 'scanner')) buyUpgrade(world, 'scanner');
    if (ship.credits >= 160 && !hasUpgrade(world, 'tank')) buyUpgrade(world, 'tank');
    if (ship.credits >= 180 && !hasUpgrade(world, 'shield')) buyUpgrade(world, 'shield');
    ctrl.interact = true; // undock
    return ctrl;
  }

  // Flee a pirate that got too close.
  const live = world.drones.filter((d) => d.hull > 0);
  const { item: closeDrone, dist: droneD } = nearestOf(live, ship.x, ship.y);
  if (closeDrone && droneD < AUTOPILOT.fleeRange) {
    const dx = ship.x - closeDrone.x;
    const dy = ship.y - closeDrone.y;
    const len = Math.hypot(dx, dy) || 1;
    const c = steerToward(world, ctrl, ship.x + (dx / len) * 600, ship.y + (dy / len) * 600);
    if (ship.fuel > 40) c.boost = true;
    return c;
  }

  // A flare on the way to the current target is a no-go system.
  const fl = world.flare;
  const flareHot = fl.state !== 'idle' && fl.systemId;

  // Pick one job, in priority order.
  let target = null;
  let job = '';
  const { station: nearStation, dist: nearStationD } = nearestStation(world, ship.x, ship.y);
  if (ship.fuel < 55 || ship.hull < 65 || (ship.ore >= 80 && nearStationD < 700)) {
    target = nearStation; job = 'dock';
  }
  if (!target && ship.credits < 100 && ship.ore < 60) {
    // Mine while poor — but only a rock that is already close, never a
    // detour across the map into a belt just to mine.
    const { item: rock, dist: rockD } = nearestOf(
      world.asteroids, ship.x, ship.y, (a) => !a.mined,
    );
    if (rock && rockD < 400) { target = rock; job = 'mine'; }
  }
  if (!target) {
    const { item: planet } = nearestOf(world.planets, ship.x, ship.y,
      (p) => !p.scanned && !(flareHot && p.systemId === fl.systemId));
    if (planet) { target = planet; job = 'scan'; }
  }
  if (!target) {
    const { item: art } = nearestOf(world.artifacts, ship.x, ship.y,
      (a) => !a.scanned && !(flareHot && a.systemId === fl.systemId));
    if (art) { target = art; job = 'scan'; }
  }
  if (!target && world.meridian && world.meridian.revealed && !world.meridian.scanned) {
    target = world.meridian; job = 'scan';
  }
  if (!target) {
    target = nearStation; job = 'dock';
  }
  if (!target) return ctrl;

  // Do the job.
  if (job === 'dock') {
    const d = distBetween(ship.x, ship.y, target.x, target.y);
    if (d < ECONOMY.dockRadius - 8) {
      ctrl.interact = true;
      ctrl.brake = true;
      return ctrl;
    }
    return steerToward(world, ctrl, target.x, target.y);
  }
  if (job === 'mine') {
    const d = distBetween(ship.x, ship.y, target.x, target.y);
    if (d < ECONOMY.mineRadius - 12) {
      ctrl.interactHeld = true;
      ctrl.brake = true;
      return ctrl;
    }
    return steerToward(world, ctrl, target.x, target.y);
  }
  // Scan: fly into the ring, hold still, hold the scan key.
  const radius = target.radius !== undefined
    ? scanRange(world, target)
    : SCAN.artifactRadius;
  const d = distBetween(ship.x, ship.y, target.x, target.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < radius - AUTOPILOT.scanApproach) {
    // A rock drifted into the parking spot: back away from it first.
    for (const a of world.asteroids) {
      if (a.mined) continue;
      if (distBetween(ship.x, ship.y, a.x, a.y) < a.radius + SHIP.radius + 60) {
        return steerToward(world, ctrl, ship.x + (ship.x - a.x), ship.y + (ship.y - a.y));
      }
    }
    ctrl.scan = true;
    if (speed > 25) ctrl.brake = true;
    return ctrl;
  }
  return steerToward(world, ctrl, target.x, target.y);
}

/**
 * Steer toward a point: turn, thrust when lined up, brake when close.
 * Sidesteps an asteroid straight ahead before it becomes a collision.
 */
function steerToward(world, ctrl, tx, ty) {
  const ship = world.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 40) {
    const vx = ship.vx / speed;
    const vy = ship.vy / speed;
    for (const a of world.asteroids) {
      if (a.mined) continue;
      const dx = a.x - ship.x;
      const dy = a.y - ship.y;
      const ahead = dx * vx + dy * vy;
      const side = Math.abs(dx * -vy + dy * vx);
      if (ahead > 0 && ahead < 260 && side < a.radius + 50) {
        if (ahead < 110) ctrl.brake = true;
        const perp = dx * -vy + dy * vx >= 0 ? 1 : -1;
        const px = ship.x + -vy * perp * 260;
        const py = ship.y + vx * perp * 260;
        return steerStraight(world, ctrl, px, py);
      }
    }
  }
  return steerStraight(world, ctrl, tx, ty);
}

function steerStraight(world, ctrl, tx, ty) {
  const ship = world.ship;
  const d = distBetween(ship.x, ship.y, tx, ty);
  const want = bearingTo(ship.x, ship.y, tx, ty);
  const diff = turnDiff(ship.angle, want);
  ctrl.turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < 130 && speed > 70) {
    ctrl.brake = true;
  } else if (Math.abs(diff) < 0.55) {
    ctrl.thrust = true;
    ctrl.boost = d > 650 && ship.fuel > 60 && Math.abs(diff) < 0.25;
  }
  return ctrl;
}
