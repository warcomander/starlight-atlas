// STARLIGHT ATLAS II — the demo autopilot.
// One file, one job: play the game well enough to prove it can be won.
// The pilot picks one job at a time — flee a close pirate, dock for fuel
// or repairs, mine a rock that is already nearby, salvage a derelict that
// is already nearby, or fly to the next unscanned planet, artifact, or the
// Meridian itself — then steers there, sidestepping asteroids on the way.
// It also fires the laser whenever a pirate sits ahead inside 360 units.
// Decisions are deterministic: same seed, same run, same win.
'use strict';

import { SHIP, SCAN, ECONOMY, AUTOPILOT, SYSTEMS } from './config.js';
import {
  nearestStation, hasUpgrade, scanRange,
} from './sector.js';
import { sellOre, refuelShip, buyUpgrade } from './economy.js';
import { distBetween, bearingTo, turnDiff } from './util.js';

function emptyControls() {
  return {
    turn: 0, thrust: false, boost: false, brake: false,
    scan: false, interact: false, interactHeld: false, fire: false,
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

/** Turn toward the nearest live pirate (within 300) so the laser can hit it. */
function faceDrone(world, ctrl) {
  const ship = world.ship;
  const { item: d, dist } = nearestOf(world.drones, ship.x, ship.y, (x) => x.hull > 0);
  if (!d || dist > 300) return;
  const want = bearingTo(ship.x, ship.y, d.x, d.y);
  const diff = turnDiff(ship.angle, want);
  if (Math.abs(diff) < 1.2) ctrl.turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
}

/** Should the pilot shoot this step? A live pirate ahead, inside range. */
function wantFire(world) {
  const ship = world.ship;
  if (ship.docked) return false;
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    const dd = distBetween(ship.x, ship.y, d.x, d.y);
    if (dd > AUTOPILOT.fireRange) continue;
    const want = bearingTo(ship.x, ship.y, d.x, d.y);
    if (Math.abs(turnDiff(ship.angle, want)) < 0.6) return true;
  }
  return false;
}

/** Controls for one step of the demo autopilot: fly, scan, mine, dock, win. */
export function autopilotControls(world) {
  const ship = world.ship;
  const ctrl = emptyControls();
  if (world.phase !== 'play') return ctrl;

  // Docked: do the station chores, then leave. Fill the tank completely —
  // one 25-fuel chunk per visit is not enough for a cross-sector flight.
  if (ship.docked) {
    sellOre(world);
    while (ship.fuel < ship.fuelMax && ship.credits >= ECONOMY.fuelPrice) refuelShip(world);
    // Buy survival first (shield halves all damage), then scan speed.
    if (ship.credits >= 130 && !hasUpgrade(world, 'shield')) buyUpgrade(world, 'shield');
    if (ship.credits >= 90 && !hasUpgrade(world, 'scanner')) buyUpgrade(world, 'scanner');
    if (ship.credits >= 100 && !hasUpgrade(world, 'engine')) buyUpgrade(world, 'engine');
    if (ship.credits >= 110 && !hasUpgrade(world, 'tank')) buyUpgrade(world, 'tank');
    if (ship.credits >= 120 && !hasUpgrade(world, 'laser')) buyUpgrade(world, 'laser');
    ctrl.interact = true; // undock
    return ctrl;
  }

  // Hurt or low on fuel: head for the station NOW, even if a pirate is
  // close. A docked ship cannot be shot, and docking repairs the hull for
  // free — fleeing the drone first has killed runs that could have docked.
  const { station: nearStation, dist: nearStationD } = nearestStation(world, ship.x, ship.y);
  if (ship.fuel < 70 || ship.hull < 65 || (ship.ore >= 80 && nearStationD < 700)) {
    const d = distBetween(ship.x, ship.y, nearStation.x, nearStation.y);
    if (d < ECONOMY.dockRadius - 8) {
      ctrl.interact = true;
      ctrl.brake = true;
      return ctrl;
    }
    const c = steerToward(world, ctrl, nearStation.x, nearStation.y);
    c.fire = wantFire(world);
    return c;
  }

  // Flee a pirate only when it is about to ram, or the hull is already
  // critical — otherwise the ship spends the whole run running away from
  // drones in Talon and never finishes a scan. It shoots back instead.
  const live = world.drones.filter((d) => d.hull > 0);
  const { item: closeDrone, dist: droneD } = nearestOf(live, ship.x, ship.y);
  if (closeDrone && (droneD < 150 || (droneD < AUTOPILOT.fleeRange && ship.hull < 50))) {
    const dx = ship.x - closeDrone.x;
    const dy = ship.y - closeDrone.y;
    const len = Math.hypot(dx, dy) || 1;
    const c = steerToward(world, ctrl, ship.x + (dx / len) * 600, ship.y + (dy / len) * 600);
    if (ship.fuel > 40) c.boost = true;
    c.fire = wantFire(world);
    return c;
  }

  // A flare on the way to the current target is a no-go system.
  const fl = world.flare;
  const flareHot = fl.state !== 'idle' && fl.systemId;

  // Pick one job, in priority order.
  let target = null;
  let job = '';
  // Docking when hurt or low on fuel is handled above, before the drone
  // flee — it must never be pre-empted by a pirate.
  if (!target && ship.credits < 100 && ship.ore < 60 && (world.stats.planetsScanned < 9 || ship.credits < 60 || ship.fuel < 70)) {
    // Mine while poor — but only a rock that is already close, never a
    // detour across the map into a belt just to mine.
    const { item: rock, dist: rockD } = nearestOf(
      world.asteroids, ship.x, ship.y, (a) => !a.mined,
    );
    if (rock && rockD < 400) { target = rock; job = 'mine'; }
  }
  if (!target) {
    // Salvage a derelict that is already close — free credits, no detour.
    // Only while the atlas is still unfinished; late in the run the scan
    // matters more than the credits.
    const { item: wreck, dist: wreckD } = nearestOf(
      world.derelicts, ship.x, ship.y, (a) => !a.salvaged,
    );
    if (wreck && wreckD < 450 && (world.stats.planetsScanned < 9 || ship.credits < 30)) { target = wreck; job = 'salvage'; }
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
    const c = steerToward(world, ctrl, target.x, target.y);
    c.fire = wantFire(world);
    return c;
  }
  if (job === 'mine') {
    const d = distBetween(ship.x, ship.y, target.x, target.y);
    if (d < ECONOMY.mineRadius - 12) {
      ctrl.interactHeld = true;
      ctrl.brake = true;
      faceDrone(world, ctrl);
      ctrl.fire = wantFire(world);
      return ctrl;
    }
    // The rock being mined is not an obstacle — steer around its neighbours.
    const c = steerToward(world, ctrl, target.x, target.y, target);
    c.fire = wantFire(world);
    return c;
  }
  if (job === 'salvage') {
    const d = distBetween(ship.x, ship.y, target.x, target.y);
    if (d < ECONOMY.mineRadius - 12) {
      ctrl.interactHeld = true;
      ctrl.brake = true;
      faceDrone(world, ctrl);
      ctrl.fire = wantFire(world);
      return ctrl;
    }
    const c = steerToward(world, ctrl, target.x, target.y);
    c.fire = wantFire(world);
    return c;
  }
  // Scan: fly into the ring, hold still, hold the scan key.
  const radius = target.radius !== undefined
    ? scanRange(world, target)
    : SCAN.artifactRadius;
  const d = distBetween(ship.x, ship.y, target.x, target.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < radius - AUTOPILOT.scanApproach) {
    // A rock drifted into the parking spot: back away from it first.
    // Only a rock close enough to actually collide matters — a wide
    // margin makes the ship orbit forever and never finish the scan.
    for (const a of world.asteroids) {
      if (a.mined) continue;
      if (distBetween(ship.x, ship.y, a.x, a.y) < a.radius + SHIP.radius + 20) {
        const c = steerToward(world, ctrl, ship.x + (ship.x - a.x), ship.y + (ship.y - a.y));
        c.fire = wantFire(world);
        return c;
      }
    }
    ctrl.scan = true;
    if (speed > 25) ctrl.brake = true;
    faceDrone(world, ctrl);
    ctrl.fire = wantFire(world);
    return ctrl;
  }
  const c = steerToward(world, ctrl, target.x, target.y);
  c.fire = wantFire(world);
  return c;
}

/**
 * Steer toward a point: turn, thrust when lined up, brake when close.
 * Sidesteps an asteroid straight ahead before it becomes a collision.
 * `ignore` is an asteroid that is the destination itself (the rock being
 * mined) — it is never dodged, only its neighbours are.
 */
function steerToward(world, ctrl, tx, ty, ignore = null) {
  const ship = world.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 40) {
    const vx = ship.vx / speed;
    const vy = ship.vy / speed;
    for (const a of world.asteroids) {
      if (a.mined || a === ignore) continue;
      const dx = a.x - ship.x;
      const dy = a.y - ship.y;
      const ahead = dx * vx + dy * vy;
      const side = Math.abs(dx * -vy + dy * vx);
      if (ahead > 0 && ahead < 400 && side < a.radius + 50) {
        if (ahead < 160) ctrl.brake = true;
        const perp = dx * -vy + dy * vx >= 0 ? 1 : -1;
        const px = ship.x + -vy * perp * 320;
        const py = ship.y + vx * perp * 320;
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
  // Near a belt, fly slow: at full speed the dodge cannot turn in time
  // and the ship ploughs through rocks. Inside the belt, slower still.
  const cap = beltSpeedCap(world);
  if (cap !== null) {
    ctrl.boost = false;
    if (speed > cap) {
      ctrl.thrust = false;
      ctrl.brake = true;
    }
  }
  return ctrl;
}

/** Speed cap near an asteroid belt, or null in open space. */
function beltSpeedCap(world) {
  const ship = world.ship;
  for (const s of SYSTEMS) {
    if (!s.belt) continue;
    const d = distBetween(ship.x, ship.y, s.x, s.y);
    if (d < s.belt.r) return 160;
    if (d < s.belt.r + 120) return 190;
  }
  return null;
}
