// STARLIGHT ATLAS II — world simulation.
// One file, one job: own the world object and drive one fixed step of it.
// The rules live in the focused modules around it (sector, flares, drones,
// weapons, economy, missions, pilot); this file only assembles a fresh
// world and runs the step in the right order: flare, docking, flight,
// collisions, scanning, mining, salvage, weapons, drones, rescue, win.
// DOM-free and fully deterministic: same seed + same controls + fixed 1/60 s
// steps always replay the same run, so the headless wintest proves the game
// is winnable. Two RNG streams: `rng` for gameplay (drones, flares) and
// `fxRng` for particles, so visual effects can never disturb a replay.
'use strict';

import {
  WORLD_W, WORLD_H, SHIP, SCAN, ECONOMY, FLARE, SYSTEMS,
} from './config.js';
import { makeRng } from './rng.js';
import { buildSector, nearestStation, scanRange, scanSeconds, sectorComplete } from './sector.js';
import { advanceFlare } from './flares.js';
import { stepDrones } from './drones.js';
import { fireBolt, stepBolts } from './weapons.js';
import { stepParticles, burst } from './particles.js';
import { sellOre, refuelShip, buyUpgrade, leaveDock } from './economy.js';
import {
  showBanner, hurtShip, endRun, completeRun,
  notePlanetCharted, noteArtifactCharted, noteMeridianCharted,
} from './missions.js';
import { autopilotControls } from './pilot.js';
import { distBetween, noteLog } from './util.js';

export const DT = 1 / 60;

// ---------------------------------------------------------------- creation

/** A fresh world for `seed`. Planets are hand-placed; only asteroids vary. */
export function createWorld(seed) {
  const sector = buildSector(seed);
  const solmar = SYSTEMS[0];
  return {
    seed,
    rng: sector.rng,
    fxRng: makeRng((seed ^ 0x9e3779b9) >>> 0),
    time: 0,
    phase: 'play', // play | win | lose
    loseReason: '',
    winStats: null,
    ship: {
      x: solmar.x - 230, y: solmar.y + 130, vx: 0, vy: 0, angle: -Math.PI / 2,
      hull: SHIP.hullMax, fuel: SHIP.fuelMax, fuelMax: SHIP.fuelMax,
      credits: 50, ore: 0,
      upgrades: new Set(),
      scanTarget: null, scanProgress: 0,
      mineTarget: null, mineProgress: 0,
      salvageTarget: null, salvageProgress: 0,
      docked: null, // station id while docked
      hitCooldown: 0, driftTimer: 0, drifting: false, rescued: 0,
      fireCooldown: 0,
    },
    planets: sector.planets,
    stations: sector.stations,
    artifacts: sector.artifacts,
    asteroids: sector.asteroids,
    derelicts: sector.derelicts,
    drones: sector.drones,
    meridian: sector.meridian,
    anomaly: sector.anomaly,
    bolts: [],
    particles: [],
    flare: { state: 'idle', systemId: null, timer: FLARE.every, nextIn: FLARE.every },
    banner: { text: 'Chart the Void Sector — scan Verdant', until: 6 },
    stats: { planetsScanned: 0, systemsMapped: 0, creditsEarned: 0, dronesDestroyed: 0, asteroidsMined: 0, salvaged: 0 },
    log: [],
  };
}

// ---------------------------------------------------------------- stepping

/** One fixed step. `ctrl` is the controls object; `dt` is 1/60. */
export function stepWorld(world, ctrl, dt = DT) {
  if (world.phase !== 'play') return;
  const ship = world.ship;
  world.time += dt;
  if (ship.fireCooldown > 0) ship.fireCooldown -= dt;

  // --- the flare clock ------------------------------------------------------
  const flareSys = advanceFlare(world, dt);

  // --- docking trigger ------------------------------------------------------
  if (ctrl.interact && !ship.docked) {
    const { station, dist: d } = nearestStation(world, ship.x, ship.y);
    if (station && d < ECONOMY.dockRadius) {
      ship.docked = station.id;
      ship.vx = 0; ship.vy = 0;
      ship.hull = SHIP.hullMax; // docking repairs the hull, free
      ship.scanTarget = null;
      ship.mineTarget = null;
      ship.salvageTarget = null;
      showBanner(world, `DOCKED — ${station.name}`, 3);
      noteLog(world, `⚓ Docked — ${station.name}`);
    }
  } else if (ctrl.interact && ship.docked) {
    leaveDock(world);
  }

  // --- docked: the ship waits, the world goes on ------------------------------
  if (ship.docked) {
    ship.scanProgress = 0;
    ship.mineProgress = 0;
    ship.salvageProgress = 0;
    stepDrones(world, dt, flareSys);
    stepParticles(world, dt);
    return;
  }

  // --- steering + thrust ------------------------------------------------------
  // Engine Mk.II: +35% thrust, +40 top speed.
  const thrustAccel = ship.upgrades.has('engine') ? SHIP.thrustAccel * 1.35 : SHIP.thrustAccel;
  const maxSpeed = ship.upgrades.has('engine') ? SHIP.maxSpeed + 40 : SHIP.maxSpeed;
  ship.angle += (ctrl.turn || 0) * SHIP.turnRate * dt;
  const outOfFuel = ship.fuel <= 0;
  let accel = 0;
  if (ctrl.thrust && !outOfFuel) {
    accel = ctrl.boost ? SHIP.boostAccel : thrustAccel;
    ship.fuel -= (ctrl.boost ? SHIP.boostFuel : SHIP.thrustFuel) * dt;
    if (ship.fuel < 0) ship.fuel = 0;
  }
  ship.vx += Math.cos(ship.angle) * accel * dt;
  ship.vy += Math.sin(ship.angle) * accel * dt;
  const drag = SHIP.drag + (ctrl.brake ? SHIP.brakeDrag : 0);
  const damp = Math.max(0, 1 - drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // soft walls: bounce off the sector edge
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_W - 40) { ship.x = WORLD_W - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_H - 40) { ship.y = WORLD_H - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
  if (ship.hitCooldown > 0) ship.hitCooldown -= dt;

  // --- flare damage --------------------------------------------------------------
  if (flareSys && distBetween(ship.x, ship.y, flareSys.x, flareSys.y) < FLARE.radius) {
    hurtShip(world, FLARE.shipDamage * dt);
    if (world.phase !== 'play') return;
  }

  // --- planet + star collision (gentle bounce, no damage) ------------------------
  collideCircles(world, world.planets, (p) => p.radius + SHIP.radius);
  collideCircles(world, SYSTEMS, () => 44 + SHIP.radius);

  // --- asteroid collision -----------------------------------------------------------
  for (const a of world.asteroids) {
    if (a.mined) continue;
    const d = distBetween(ship.x, ship.y, a.x, a.y);
    const min = a.radius + SHIP.radius;
    if (d < min && ship.hitCooldown <= 0) {
      hurtShip(world, SHIP.asteroidDamage);
      ship.hitCooldown = SHIP.asteroidCooldown;
      const nx = d > 0.01 ? (ship.x - a.x) / d : 1;
      const ny = d > 0.01 ? (ship.y - a.y) / d : 0;
      ship.x = a.x + nx * (min + 2);
      ship.y = a.y + ny * (min + 2);
      ship.vx = nx * 120;
      ship.vy = ny * 120;
      showBanner(world, `ASTEROID IMPACT — hull -${SHIP.asteroidDamage}`, 3);
      if (world.phase !== 'play') return;
    }
  }

  // --- laser fire ------------------------------------------------------------------
  if (ctrl.fire) fireBolt(world);
  stepBolts(world, dt);
  if (world.phase !== 'play') return;

  // --- scanning ------------------------------------------------------------------------
  runScan(world, ctrl, dt);

  // --- mining -----------------------------------------------------------------------------
  runMine(world, ctrl, dt);

  // --- salvage -----------------------------------------------------------------------------
  runSalvage(world, ctrl, dt);

  // --- drones --------------------------------------------------------------------------------
  stepDrones(world, dt, flareSys);
  if (world.phase !== 'play') return;

  // --- particles (visual only) -------------------------------------------------------------
  stepParticles(world, dt);

  // --- stranded / rescue ---------------------------------------------------------------------
  runRescue(world, outOfFuel, dt);
  if (world.phase !== 'play') return;

  // --- win check ---------------------------------------------------------------------------------
  if (sectorComplete(world)) completeRun(world);
}

/** Push the ship out of a circle it overlaps, bouncing its velocity. */
function collideCircles(world, circles, radiusOf) {
  const ship = world.ship;
  for (const c of circles) {
    const d = distBetween(ship.x, ship.y, c.x, c.y);
    const min = radiusOf(c);
    if (d < min && d > 0.01) {
      const nx = (ship.x - c.x) / d;
      const ny = (ship.y - c.y) / d;
      ship.x = c.x + nx * min;
      ship.y = c.y + ny * min;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.4 * vn * nx;
        ship.vy -= 1.4 * vn * ny;
      }
    }
  }
}

/** Hold the scan key near a chartable target to chart it. */
function runScan(world, ctrl, dt) {
  const ship = world.ship;
  let scanTarget = null;
  let scanKind = '';
  if (ctrl.scan) {
    for (const p of world.planets) {
      if (!p.scanned && distBetween(ship.x, ship.y, p.x, p.y) < scanRange(world, p)) {
        scanTarget = p; scanKind = 'planet'; break;
      }
    }
    if (!scanTarget) {
      for (const a of world.artifacts) {
        if (!a.scanned && distBetween(ship.x, ship.y, a.x, a.y) < SCAN.artifactRadius) {
          scanTarget = a; scanKind = 'artifact'; break;
        }
      }
    }
    if (!scanTarget && world.meridian && world.meridian.revealed && !world.meridian.scanned) {
      const m = world.meridian;
      if (distBetween(ship.x, ship.y, m.x, m.y) < SCAN.meridianRadius) { scanTarget = m; scanKind = 'meridian'; }
    }
  }
  if (scanTarget) {
    if (ship.scanTarget !== scanTarget) {
      ship.scanTarget = scanTarget;
      ship.scanProgress = 0;
    }
    ship.scanProgress += dt / scanSeconds(world);
    if (ship.scanProgress >= 1) {
      ship.scanProgress = 0;
      ship.scanTarget = null;
      if (scanKind === 'planet') notePlanetCharted(world, scanTarget);
      else if (scanKind === 'artifact') noteArtifactCharted(world, scanTarget);
      else if (scanKind === 'meridian') noteMeridianCharted(world);
    }
  } else {
    ship.scanTarget = null;
    ship.scanProgress = 0;
  }
}

/** Hold the mine key near a rock to crack it open for ore. */
function runMine(world, ctrl, dt) {
  const ship = world.ship;
  let mineTarget = null;
  if (ctrl.interactHeld) {
    for (const a of world.asteroids) {
      if (!a.mined && distBetween(ship.x, ship.y, a.x, a.y) < ECONOMY.mineRadius) {
        mineTarget = a; break;
      }
    }
  }
  if (mineTarget) {
    if (ship.mineTarget !== mineTarget) {
      ship.mineTarget = mineTarget;
      ship.mineProgress = 0;
    }
    ship.mineProgress += dt / ECONOMY.mineTime;
    if (ship.mineProgress >= 1) {
      ship.mineProgress = 0;
      ship.mineTarget = null;
      mineTarget.mined = true;
      const room = ECONOMY.oreCapacity - ship.ore;
      const got = Math.min(mineTarget.ore, room);
      ship.ore += got;
      world.stats.asteroidsMined += 1;
      burst(world, mineTarget.x, mineTarget.y, 10, ['#ffd75e', '#ff9a3c', '#ffffff'], 180, 0.7, 3.5);
      showBanner(world, `ORE MINED +${got}`, 3);
      noteLog(world, `✦ Mined +${got} ore`);
    }
  } else {
    ship.mineTarget = null;
    ship.mineProgress = 0;
  }
}

/** Hold the mine key near a derelict to strip it for credits. */
function runSalvage(world, ctrl, dt) {
  const ship = world.ship;
  let target = null;
  if (ctrl.interactHeld && !ship.mineTarget) {
    for (const w of world.derelicts) {
      if (!w.salvaged && distBetween(ship.x, ship.y, w.x, w.y) < ECONOMY.mineRadius) {
        target = w; break;
      }
    }
  }
  if (target) {
    if (ship.salvageTarget !== target) {
      ship.salvageTarget = target;
      ship.salvageProgress = 0;
    }
    ship.salvageProgress += dt / ECONOMY.salvageTime;
    if (ship.salvageProgress >= 1) {
      ship.salvageProgress = 0;
      ship.salvageTarget = null;
      target.salvaged = true;
      const got = ECONOMY.salvageMin
        + Math.floor(world.rng() * (ECONOMY.salvageMax - ECONOMY.salvageMin + 1));
      ship.credits += got;
      world.stats.creditsEarned += got;
      world.stats.salvaged += 1;
      burst(world, target.x, target.y, 12, ['#7df3ff', '#ffd75e', '#ffffff'], 200, 0.8, 4);
      showBanner(world, `SALVAGED ${target.name} +${got} cr`, 3);
      noteLog(world, `⚙ Salvaged ${target.name} +${got} cr`);
    }
  } else {
    ship.salvageTarget = null;
    ship.salvageProgress = 0;
  }
}

/** Out of fuel: a rescue tow when the ship can pay, else drift and die. */
function runRescue(world, outOfFuel, dt) {
  const ship = world.ship;
  if (outOfFuel || ship.fuel <= 0) {
    if (ship.credits >= ECONOMY.rescueCost) {
      const { station } = nearestStation(world, ship.x, ship.y);
      ship.credits -= ECONOMY.rescueCost;
      ship.fuel = ECONOMY.rescueFuel;
      ship.rescued += 1;
      if (station) {
        ship.x = station.x - 120;
        ship.y = station.y + 60;
      }
      ship.vx = 0; ship.vy = 0;
      ship.drifting = false;
      ship.driftTimer = 0;
      showBanner(world, 'RESCUE DRONE — towed to station (-50 cr)', 5);
      noteLog(world, '⛑ Rescue tow — towed to station (-50 cr)');
    } else {
      const { dist: sd } = nearestStation(world, ship.x, ship.y);
      if (sd < 600) {
        ship.drifting = true;
        ship.driftTimer += dt;
        if (ship.driftTimer > 25) {
          endRun(world, 'Stranded in the dark — out of fuel, out of credits.');
          return;
        }
      } else {
        endRun(world, 'Stranded in the dark — out of fuel, out of credits.');
        return;
      }
    }
  } else {
    ship.drifting = false;
    ship.driftTimer = 0;
  }
}

// ------------------------------------------------------------------ re-exports
// The public names the browser entry, the tools, and the old single-file
// world exposed — now thin aliases over the focused modules, so nothing
// outside this folder needs to change.
export { autopilotControls };
export { sellOre as dockSellOre, refuelShip as dockRefuel, buyUpgrade as dockBuyUpgrade, leaveDock as undock };
export { chartedCount as systemsMappedCount, systemCharted as isSystemMapped, objectiveLine as currentObjective, scanRange as scanRadiusFor } from './sector.js';
