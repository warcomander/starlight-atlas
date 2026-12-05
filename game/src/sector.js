// STARLIGHT ATLAS II — sector construction and atlas queries.
// One file, one job: build the hand-placed sector from config (only the
// asteroid belts jitter with the seed) and answer the questions the sim,
// the autopilot and the HUD all ask: what is mapped, what is near, what
// is the current objective. No drawing here.
'use strict';

import { SYSTEMS, SCAN, ECONOMY, DRONE, FLARE, WIN } from './config.js';
import { makeRng, randRange, randInt } from './rng.js';
import { distBetween } from './util.js';

/** Build every planet, station, belt, artifact, derelict, drone and the Meridian. */
export function buildSector(seed) {
  const rng = makeRng(seed);
  const planets = [];
  const stations = [];
  const asteroids = [];
  const artifacts = [];
  const derelicts = [];
  let meridian = null;
  let anomaly = null;

  for (const sys of SYSTEMS) {
    for (const p of sys.planets) {
      planets.push({
        id: p.id, name: p.name, kind: p.kind, color: p.color, radius: p.radius,
        systemId: sys.id, x: sys.x + p.dx, y: sys.y + p.dy, scanned: false,
      });
    }
    if (sys.station) {
      stations.push({
        id: sys.station.id, name: sys.station.name, systemId: sys.id,
        x: sys.x + sys.station.dx, y: sys.y + sys.station.dy, price: sys.station.price,
      });
    }
    if (sys.belt) {
      // Belt rocks live in the outer ring (0.6r-1.0r), leaving a clear core
      // around the star — and clear of every planet, station, artifact and
      // derelict, so the ship can always park and scan without a rock in
      // the way. The ship crosses the ring once on entry and once on exit.
      const clearPoints = sys.planets.map((p) => ({ x: sys.x + p.dx, y: sys.y + p.dy }));
      if (sys.station) clearPoints.push({ x: sys.x + sys.station.dx, y: sys.y + sys.station.dy });
      if (sys.artifact) clearPoints.push({ x: sys.x + sys.artifact.dx, y: sys.y + sys.artifact.dy });
      if (sys.derelict) clearPoints.push({ x: sys.x + sys.derelict.dx, y: sys.y + sys.derelict.dy });
      for (let i = 0; i < sys.belt.count; i++) {
        let placed = false;
        for (let tries = 0; tries < 8 && !placed; tries++) {
          const a = randRange(rng, 0, Math.PI * 2);
          const r = randRange(rng, sys.belt.r * 0.6, sys.belt.r);
          const x = sys.x + sys.belt.cx + Math.cos(a) * r;
          const y = sys.y + sys.belt.cy + Math.sin(a) * r;
          if (clearPoints.some((p) => distBetween(x, y, p.x, p.y) < 110)) continue;
          asteroids.push({
            x,
            y,
            radius: randRange(rng, 13, 24),
            rot: randRange(rng, 0, Math.PI * 2),
            spin: randRange(rng, -1, 1),
            ore: randInt(rng, ECONOMY.oreMin, ECONOMY.oreMax),
            mined: false,
          });
          placed = true;
        }
      }
    }
    if (sys.artifact) {
      artifacts.push({
        name: sys.artifact.name, systemId: sys.id,
        x: sys.x + sys.artifact.dx, y: sys.y + sys.artifact.dy, scanned: false,
      });
    }
    if (sys.derelict) {
      derelicts.push({
        name: sys.derelict.name, systemId: sys.id,
        x: sys.x + sys.derelict.dx, y: sys.y + sys.derelict.dy, salvaged: false,
      });
    }
    if (sys.anomaly) {
      anomaly = {
        systemId: sys.id,
        x: sys.x + sys.anomaly.dx, y: sys.y + sys.anomaly.dy,
        radius: sys.anomaly.radius,
      };
    }
    if (sys.meridian) {
      meridian = {
        name: sys.meridian.name, systemId: sys.id,
        x: sys.x + sys.meridian.dx, y: sys.y + sys.meridian.dy,
        revealed: false, scanned: false,
      };
    }
  }

  const drones = [];
  const homes = [
    ...Array.from({ length: DRONE.countTalon }, () => 'talon'),
    ...Array.from({ length: DRONE.countNyx }, () => 'nyx'),
    ...Array.from({ length: DRONE.countNerys }, () => 'nerys'),
  ];
  for (const homeId of homes) {
    const sys = SYSTEMS.find((s) => s.id === homeId);
    drones.push({
      homeId, homeX: sys.x, homeY: sys.y,
      x: sys.x + randRange(rng, -160, 160),
      y: sys.y + randRange(rng, -160, 160),
      vx: 0, vy: 0, angle: randRange(rng, 0, Math.PI * 2),
      hull: DRONE.hull, state: 'patrol', shootTimer: randRange(rng, 0, 1), ramTimer: 0,
    });
  }

  return { rng, planets, stations, asteroids, artifacts, derelicts, drones, meridian, anomaly };
}

/** Is every planet of this system scanned? */
export function systemCharted(world, systemId) {
  return world.planets
    .filter((p) => p.systemId === systemId)
    .every((p) => p.scanned);
}

/** How many of the 9 systems are fully charted? */
export function chartedCount(world) {
  return SYSTEMS.filter((s) => systemCharted(world, s.id)).length;
}

/** Are all 9 systems charted? */
export function sectorComplete(world) {
  return chartedCount(world) >= WIN.systemsToMap
    && world.artifacts.every((a) => a.scanned)
    && world.meridian && world.meridian.scanned;
}

/** The nearest station to (x, y), with its distance. */
export function nearestStation(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const st of world.stations) {
    const d = distBetween(x, y, st.x, st.y);
    if (d < bestD) { bestD = d; best = st; }
  }
  return { station: best, dist: bestD };
}

/** Scan range to a planet: its radius plus the scanner bonus. */
export function scanRange(world, planet) {
  const bonus = hasUpgrade(world, 'scanner') ? SCAN.radiusBonusUpgraded : SCAN.radiusBonus;
  return planet.radius + bonus;
}

/** Seconds of holding to finish a scan (halved inside the Nyx anomaly). */
export function scanSeconds(world) {
  let t = hasUpgrade(world, 'scanner') ? SCAN.timeUpgraded : SCAN.time;
  const an = world.anomaly;
  if (an && distBetween(world.ship.x, world.ship.y, an.x, an.y) < an.radius) {
    t *= SCAN.anomalyFactor;
  }
  return t;
}

/** Does the ship own this upgrade? */
export function hasUpgrade(world, id) {
  return world.ship.upgrades.has(id);
}

/** The one-line objective the HUD shows under the screen. */
export function objectiveLine(world) {
  const ship = world.ship;
  if (world.phase === 'win') return 'Sector charted — Meridian found!';
  if (world.phase === 'lose') return world.loseReason || 'Run over.';
  if (ship.docked) return 'Docked — refuel, sell ore, buy upgrades';
  if (world.meridian && world.meridian.revealed && !world.meridian.scanned) {
    return 'Scan the Meridian wreck in Veyra Prime — hold SPACE';
  }
  const unArt = world.artifacts.find((a) => !a.scanned);
  if (chartedCount(world) >= WIN.systemsToMap && unArt) {
    return `Find the artifact: ${unArt.name} — hold SPACE to scan`;
  }
  const un = world.planets.find((p) => !p.scanned);
  if (un) return `Scan ${un.name} — hold SPACE`;
  if (unArt) return `Find the artifact: ${unArt.name}`;
  return 'Chart the Lost Sector';
}
