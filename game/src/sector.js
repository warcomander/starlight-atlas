// STARLIGHT ATLAS — the sector itself.
// One file, one job: build the seven-system sector from a seed, and answer
// questions about it (which systems are charted, where the nearest station
// is, what the current objective is). Planets and stations are hand-placed
// from config; only the asteroid belts jitter with the seed, and the drone
// patrol timers roll from the same generator — in the same order the
// original single-file world did, so replays stay bit-identical.
'use strict';

import { SCAN, ECONOMY, DRONE, SYSTEMS, WIN } from './config.js';
import { makeRng, randInt, randRange } from './random.js';
import { distBetween } from './util.js';

/**
 * Build every placed object of the sector for `seed`. Returns the live
 * arrays plus the generator itself (the world keeps it for flare picks and
 * drone shots, in exactly this call order).
 */
export function buildSector(seed) {
  const rng = makeRng(seed);
  const planets = [];
  const stations = [];
  const artifacts = [];
  const asteroids = [];
  let meridian = null;

  for (const sys of SYSTEMS) {
    for (const p of sys.planets) {
      planets.push({
        id: p.id, name: p.name, kind: p.kind, color: p.color, radius: p.radius,
        x: sys.x + p.dx, y: sys.y + p.dy, systemId: sys.id, scanned: false,
      });
    }
    if (sys.station) {
      stations.push({
        id: sys.id, name: sys.station.name, price: sys.station.price,
        x: sys.x + sys.station.dx, y: sys.y + sys.station.dy,
      });
    }
    if (sys.artifact) {
      artifacts.push({
        name: sys.artifact.name, systemId: sys.id,
        x: sys.x + sys.artifact.dx, y: sys.y + sys.artifact.dy, scanned: false,
      });
    }
    if (sys.meridian) {
      meridian = {
        name: sys.meridian.name, x: sys.x + sys.meridian.dx, y: sys.y + sys.meridian.dy,
        revealed: false, scanned: false,
      };
    }
    if (sys.belt) {
      for (let i = 0; i < sys.belt.count; i++) {
        const a = rng() * (Math.PI * 2);
        const r = sys.belt.r + randRange(rng, -50, 50);
        asteroids.push({
          x: sys.x + sys.belt.cx + Math.cos(a) * r,
          y: sys.y + sys.belt.cy + Math.sin(a) * r,
          radius: randRange(rng, 14, 26),
          ore: randInt(rng, ECONOMY.oreMin, ECONOMY.oreMax),
          mined: false, spin: randRange(rng, -0.4, 0.4), rot: rng() * (Math.PI * 2),
        });
      }
    }
  }

  const drones = [];
  const placeDrone = (sysId, dx, dy) => {
    const sys = SYSTEMS.find((s) => s.id === sysId);
    drones.push({
      x: sys.x + dx, y: sys.y + dy, vx: 0, vy: 0, angle: 0,
      hull: DRONE.hull, homeX: sys.x, homeY: sys.y,
      shootTimer: randRange(rng, 0.5, 2), ramTimer: 0, state: 'patrol',
    });
  };
  placeDrone('talon', -120, 40);
  placeDrone('talon', 140, -60);
  placeDrone('talon', 30, 150);
  placeDrone('nerys', -100, -80);

  return { rng, planets, stations, artifacts, asteroids, meridian, drones };
}

// ------------------------------------------------------------------ queries

/** The system definition for an id. */
export function systemOf(id) {
  return SYSTEMS.find((s) => s.id === id);
}

/** Every planet belonging to one system. */
export function planetsIn(world, systemId) {
  return world.planets.filter((p) => p.systemId === systemId);
}

/** True when every planet of a system has been charted. */
export function systemCharted(world, systemId) {
  return planetsIn(world, systemId).every((p) => p.scanned);
}

/** How many of the seven systems are fully charted. */
export function chartedCount(world) {
  return SYSTEMS.filter((s) => systemCharted(world, s.id)).length;
}

/** The closest station to a point, with its distance. */
export function nearestStation(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const st of world.stations) {
    const d = distBetween(x, y, st.x, st.y);
    if (d < bestD) { bestD = d; best = st; }
  }
  return { station: best, dist: bestD };
}

/** A station by its system id. */
export function stationOf(world, id) {
  return world.stations.find((s) => s.id === id);
}

/** True when the ship owns an upgrade. */
export function hasUpgrade(world, id) {
  return world.ship.upgrades.has(id);
}

/** Scan range around a planet (bigger with the Scanner upgrade). */
export function scanRange(world, planet) {
  const bonus = hasUpgrade(world, 'scanner') ? SCAN.radiusBonusUpgraded : SCAN.radiusBonus;
  return planet.radius + bonus;
}

/** Seconds of holding the scan key to chart one target. */
export function scanSeconds(world) {
  return hasUpgrade(world, 'scanner') ? SCAN.timeUpgraded : SCAN.time;
}

/** The objective line the HUD shows right now. */
export function objectiveLine(world) {
  const ship = world.ship;
  if (world.phase === 'win') return 'Sector charted — Meridian found!';
  if (world.phase === 'lose') return world.loseReason;
  if (ship.docked) return 'Docked — refuel, sell ore, buy upgrades';
  const open = world.planets.filter((p) => !p.scanned);
  if (open.length > 0) {
    const sys = systemOf(open[0].systemId);
    return `Scan ${open[0].name} in ${sys.name} — hold SPACE`;
  }
  const art = world.artifacts.find((a) => !a.scanned);
  if (art) {
    const sys = systemOf(art.systemId);
    return `Scan the ${art.name} in ${sys.name} — hold SPACE`;
  }
  if (world.meridian && world.meridian.revealed && !world.meridian.scanned) {
    return 'Scan the Meridian wreck in Veyra Prime — hold SPACE';
  }
  return 'Find Meridian: scan both artifacts';
}

/** The full win condition: atlas complete, artifacts found, Meridian scanned. */
export function sectorComplete(world) {
  return chartedCount(world) >= WIN.systemsToMap
    && world.artifacts.every((a) => a.scanned)
    && world.meridian && world.meridian.scanned;
}
