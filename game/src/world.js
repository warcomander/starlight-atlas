// STARLIGHT ATLAS — world simulation.
// One file, one job: the whole game state and its rules. DOM-free and fully
// deterministic: same seed + same controls + fixed 1/60 s steps always replay
// the same run, so the headless wintest proves the game is winnable.
// The browser (main.js) and the autopilot both drive it through one controls
// object: { turn (-1..1), thrust, boost, brake, scan, interact, interactHeld }.
'use strict';

import {
  WORLD_W, WORLD_H, SHIP, SCAN, ECONOMY, DRONE, FLARE, UPGRADES, SYSTEMS, WIN, AUTOPILOT,
} from './config.js';
import { makeRng, randInt, randRange } from './random.js';

export const DT = 1 / 60;

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Shortest signed turn from `from` to `to`, in (-PI, PI]. */
export function angleDiff(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

// ---------------------------------------------------------------- creation

/** A fresh world for `seed`. Planets are hand-placed; only asteroids vary. */
export function createWorld(seed) {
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
        const a = rng() * TAU;
        const r = sys.belt.r + randRange(rng, -50, 50);
        asteroids.push({
          x: sys.x + sys.belt.cx + Math.cos(a) * r,
          y: sys.y + sys.belt.cy + Math.sin(a) * r,
          radius: randRange(rng, 14, 26),
          ore: randInt(rng, ECONOMY.oreMin, ECONOMY.oreMax),
          mined: false, spin: randRange(rng, -0.4, 0.4), rot: rng() * TAU,
        });
      }
    }
  }

  const drones = [];
  const spawnDrone = (sysId, dx, dy) => {
    const sys = SYSTEMS.find((s) => s.id === sysId);
    drones.push({
      x: sys.x + dx, y: sys.y + dy, vx: 0, vy: 0, angle: 0,
      hull: DRONE.hull, homeX: sys.x, homeY: sys.y,
      shootTimer: randRange(rng, 0.5, 2), ramTimer: 0, state: 'patrol',
    });
  };
  spawnDrone('talon', -120, 40);
  spawnDrone('talon', 140, -60);
  spawnDrone('talon', 30, 150);
  spawnDrone('nerys', -100, -80);

  const solmar = SYSTEMS[0];
  return {
    seed,
    rng,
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
      docked: null, // station id while docked
      hitCooldown: 0, driftTimer: 0, drifting: false, rescued: 0,
    },
    planets,
    stations,
    artifacts,
    asteroids,
    drones,
    meridian,
    flare: { state: 'idle', systemId: null, timer: FLARE.every, nextIn: FLARE.every },
    banner: { text: 'Chart the Lost Sector — scan Verdant', until: 6 },
    stats: { planetsScanned: 0, systemsMapped: 0, creditsEarned: 0, dronesDestroyed: 0, asteroidsMined: 0 },
    log: [],
  };
}

// ---------------------------------------------------------------- queries

export function systemById(id) {
  return SYSTEMS.find((s) => s.id === id);
}

export function planetsOf(world, systemId) {
  return world.planets.filter((p) => p.systemId === systemId);
}

export function isSystemMapped(world, systemId) {
  return planetsOf(world, systemId).every((p) => p.scanned);
}

export function systemsMappedCount(world) {
  return SYSTEMS.filter((s) => isSystemMapped(world, s.id)).length;
}

export function nearestStation(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const st of world.stations) {
    const d = dist(x, y, st.x, st.y);
    if (d < bestD) { bestD = d; best = st; }
  }
  return { station: best, dist: bestD };
}

export function stationById(world, id) {
  return world.stations.find((s) => s.id === id);
}

export function hasUpgrade(world, id) {
  return world.ship.upgrades.has(id);
}

export function scanRadiusFor(world, planet) {
  const bonus = hasUpgrade(world, 'scanner') ? SCAN.radiusBonusUpgraded : SCAN.radiusBonus;
  return planet.radius + bonus;
}

export function scanTimeFor(world) {
  return hasUpgrade(world, 'scanner') ? SCAN.timeUpgraded : SCAN.time;
}

/** The objective line the HUD shows right now. */
export function currentObjective(world) {
  const ship = world.ship;
  if (world.phase === 'win') return 'Sector charted — Meridian found!';
  if (world.phase === 'lose') return world.loseReason;
  if (ship.docked) return 'Docked — refuel, sell ore, buy upgrades';
  const unscanned = world.planets.filter((p) => !p.scanned);
  if (unscanned.length > 0) {
    const next = unscanned[0];
    const sys = systemById(next.systemId);
    return `Scan ${next.name} in ${sys.name} — hold SPACE`;
  }
  const art = world.artifacts.find((a) => !a.scanned);
  if (art) {
    const sys = systemById(art.systemId);
    return `Scan the ${art.name} in ${sys.name} — hold SPACE`;
  }
  if (world.meridian && world.meridian.revealed && !world.meridian.scanned) {
    return 'Scan the Meridian wreck in Veyra Prime — hold SPACE';
  }
  return 'Find Meridian: scan both artifacts';
}

function setBanner(world, text, seconds = 4) {
  world.banner = { text, until: world.time + seconds };
}

function damageShip(world, amount) {
  const ship = world.ship;
  if (hasUpgrade(world, 'shield')) amount *= 0.5;
  ship.hull -= amount;
  if (ship.hull <= 0) {
    ship.hull = 0;
    lose(world, 'Hull breached — the KSV Lumen is lost.');
  }
}

function lose(world, reason) {
  if (world.phase !== 'play') return;
  world.phase = 'lose';
  world.loseReason = reason;
  world.log.push(`lose: ${reason}`);
}

function win(world) {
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
    systems: systemsMappedCount(world),
    credits: Math.floor(ship.credits),
    hull: Math.floor(ship.hull),
    score,
  };
  world.log.push(`win: score ${score}`);
}

function onPlanetScanned(world, planet) {
  planet.scanned = true;
  world.stats.planetsScanned += 1;
  setBanner(world, `PLANET CHARTED: ${planet.name}`, 4);
  world.log.push(`scan planet ${planet.id}`);
  if (isSystemMapped(world, planet.systemId)) {
    world.stats.systemsMapped = systemsMappedCount(world);
    const sys = systemById(planet.systemId);
    setBanner(world, `SYSTEM CHARTED: ${sys.name} (${world.stats.systemsMapped}/7)`, 5);
    world.log.push(`map system ${planet.systemId}`);
  }
}

function onArtifactScanned(world, art) {
  art.scanned = true;
  setBanner(world, `ARTIFACT FOUND: ${art.name}`, 5);
  world.log.push(`scan artifact ${art.name}`);
  if (world.artifacts.every((a) => a.scanned)) {
    world.meridian.revealed = true;
    setBanner(world, 'MERIDIAN LOCATED — Veyra Prime!', 6);
    world.log.push('meridian revealed');
  }
}

// ---------------------------------------------------------------- docking

/** Sell all ore at the docked station's price. Returns credits gained. */
export function dockSellOre(world) {
  const ship = world.ship;
  if (!ship.docked) return 0;
  const st = stationById(world, ship.docked);
  if (!st || ship.ore <= 0) return 0;
  const gained = Math.round(ship.ore * st.price);
  ship.credits += gained;
  world.stats.creditsEarned += gained;
  ship.ore = 0;
  world.log.push(`sell ore +${gained}cr @${st.name}`);
  return gained;
}

/** Buy fuel in 25-unit chunks until full or broke. Returns fuel bought. */
export function dockRefuel(world) {
  const ship = world.ship;
  if (!ship.docked) return 0;
  let bought = 0;
  while (ship.fuel < ship.fuelMax && ship.credits >= ECONOMY.fuelPrice) {
    const chunk = Math.min(ECONOMY.fuelChunk, ship.fuelMax - ship.fuel);
    ship.credits -= ECONOMY.fuelPrice;
    ship.fuel += chunk;
    bought += chunk;
  }
  if (bought > 0) world.log.push(`refuel +${bought}`);
  return bought;
}

/** Buy one upgrade by id. Returns true when bought. */
export function dockBuyUpgrade(world, id) {
  const ship = world.ship;
  if (!ship.docked) return false;
  const up = UPGRADES.find((u) => u.id === id);
  if (!up || ship.upgrades.has(id) || ship.credits < up.cost) return false;
  ship.credits -= up.cost;
  ship.upgrades.add(id);
  if (id === 'tank') {
    ship.fuelMax = 150;
    ship.fuel = Math.min(ship.fuel + 50, 150);
  }
  world.log.push(`buy ${id}`);
  return true;
}

/** Leave the docked station. */
export function undock(world) {
  world.ship.docked = null;
  world.ship.scanTarget = null;
  world.ship.mineTarget = null;
}

// ---------------------------------------------------------------- stepping

/** One fixed step. `ctrl` is the controls object; `dt` is 1/60. */
export function stepWorld(world, ctrl, dt = DT) {
  if (world.phase !== 'play') return;
  const ship = world.ship;
  world.time += dt;
  const rng = world.rng;

  // --- solar flare schedule ---------------------------------------------
  const fl = world.flare;
  fl.timer -= dt;
  if (fl.state === 'idle' && fl.timer <= 0) {
    const sys = SYSTEMS[Math.floor(rng() * SYSTEMS.length)];
    fl.state = 'warn';
    fl.systemId = sys.id;
    fl.timer = FLARE.warnTime;
    setBanner(world, `SOLAR FLARE — ${sys.name} in 3…2…1`, 3);
    world.log.push(`flare warn ${sys.id}`);
  } else if (fl.state === 'warn' && fl.timer <= 0) {
    fl.state = 'active';
    fl.timer = FLARE.duration;
    world.log.push(`flare active ${fl.systemId}`);
  } else if (fl.state === 'active' && fl.timer <= 0) {
    fl.state = 'idle';
    fl.systemId = null;
    fl.timer = FLARE.every + rng() * 10 - 5;
  }
  const flareSys = fl.state === 'active' && fl.systemId ? systemById(fl.systemId) : null;

  // --- docking trigger ----------------------------------------------------
  if (ctrl.interact && !ship.docked) {
    const { station, dist: d } = nearestStation(world, ship.x, ship.y);
    if (station && d < ECONOMY.dockRadius) {
      ship.docked = station.id;
      ship.vx = 0; ship.vy = 0;
      ship.hull = SHIP.hullMax; // docking repairs the hull, free
      ship.scanTarget = null;
      ship.mineTarget = null;
      setBanner(world, `DOCKED — ${station.name}`, 3);
      world.log.push(`dock ${station.id}`);
    }
  } else if (ctrl.interact && ship.docked) {
    undock(world);
  }

  // --- docked: the ship waits, the world goes on --------------------------
  if (ship.docked) {
    ship.scanProgress = 0;
    ship.mineProgress = 0;
    stepDrones(world, dt, flareSys);
    return;
  }

  // --- steering + thrust --------------------------------------------------
  ship.angle += (ctrl.turn || 0) * SHIP.turnRate * dt;
  const outOfFuel = ship.fuel <= 0;
  let accel = 0;
  if (ctrl.thrust && !outOfFuel) {
    accel = ctrl.boost ? SHIP.boostAccel : SHIP.thrustAccel;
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
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // soft walls: bounce off the sector edge
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_W - 40) { ship.x = WORLD_W - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_H - 40) { ship.y = WORLD_H - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
  if (ship.hitCooldown > 0) ship.hitCooldown -= dt;

  // --- flare damage --------------------------------------------------------
  if (flareSys && dist(ship.x, ship.y, flareSys.x, flareSys.y) < FLARE.radius) {
    damageShip(world, FLARE.shipDamage * dt);
    if (world.phase !== 'play') return;
  }

  // --- planet + star collision (gentle bounce, no damage) -----------------
  for (const p of world.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y);
    const min = p.radius + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = (ship.x - p.x) / d;
      const ny = (ship.y - p.y) / d;
      ship.x = p.x + nx * min;
      ship.y = p.y + ny * min;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.4 * vn * nx;
        ship.vy -= 1.4 * vn * ny;
      }
    }
  }
  for (const sys of SYSTEMS) {
    const d = dist(ship.x, ship.y, sys.x, sys.y);
    const min = 44 + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = (ship.x - sys.x) / d;
      const ny = (ship.y - sys.y) / d;
      ship.x = sys.x + nx * min;
      ship.y = sys.y + ny * min;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.4 * vn * nx;
        ship.vy -= 1.4 * vn * ny;
      }
    }
  }

  // --- asteroid collision ---------------------------------------------------
  for (const a of world.asteroids) {
    if (a.mined) continue;
    const d = dist(ship.x, ship.y, a.x, a.y);
    const min = a.radius + SHIP.radius;
    if (d < min && ship.hitCooldown <= 0) {
      damageShip(world, SHIP.asteroidDamage);
      ship.hitCooldown = SHIP.asteroidCooldown;
      const nx = d > 0.01 ? (ship.x - a.x) / d : 1;
      const ny = d > 0.01 ? (ship.y - a.y) / d : 0;
      ship.x = a.x + nx * (min + 2);
      ship.y = a.y + ny * (min + 2);
      ship.vx = nx * 120;
      ship.vy = ny * 120;
      setBanner(world, 'ASTEROID IMPACT — hull -10', 3);
      if (world.phase !== 'play') return;
    }
  }

  // --- scanning --------------------------------------------------------------
  let scanTarget = null;
  let scanKind = '';
  if (ctrl.scan) {
    for (const p of world.planets) {
      if (!p.scanned && dist(ship.x, ship.y, p.x, p.y) < scanRadiusFor(world, p)) {
        scanTarget = p; scanKind = 'planet'; break;
      }
    }
    if (!scanTarget) {
      for (const a of world.artifacts) {
        if (!a.scanned && dist(ship.x, ship.y, a.x, a.y) < SCAN.artifactRadius) {
          scanTarget = a; scanKind = 'artifact'; break;
        }
      }
    }
    if (!scanTarget && world.meridian && world.meridian.revealed && !world.meridian.scanned) {
      const m = world.meridian;
      if (dist(ship.x, ship.y, m.x, m.y) < SCAN.meridianRadius) { scanTarget = m; scanKind = 'meridian'; }
    }
  }
  if (scanTarget) {
    if (ship.scanTarget !== scanTarget) {
      ship.scanTarget = scanTarget;
      ship.scanProgress = 0;
    }
    ship.scanProgress += dt / scanTimeFor(world);
    if (ship.scanProgress >= 1) {
      ship.scanProgress = 0;
      ship.scanTarget = null;
      if (scanKind === 'planet') onPlanetScanned(world, scanTarget);
      else if (scanKind === 'artifact') onArtifactScanned(world, scanTarget);
      else if (scanKind === 'meridian') {
        scanTarget.scanned = true;
        setBanner(world, 'MERIDIAN FOUND!', 5);
        world.log.push('scan meridian');
      }
    }
  } else {
    ship.scanTarget = null;
    ship.scanProgress = 0;
  }

  // --- mining ------------------------------------------------------------------
  let mineTarget = null;
  if (ctrl.interactHeld) {
    for (const a of world.asteroids) {
      if (!a.mined && dist(ship.x, ship.y, a.x, a.y) < ECONOMY.mineRadius) {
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
      setBanner(world, `ORE MINED +${got}`, 3);
      world.log.push(`mine +${got} ore`);
    }
  } else {
    ship.mineTarget = null;
    ship.mineProgress = 0;
  }

  // --- drones --------------------------------------------------------------------
  stepDrones(world, dt, flareSys);
  if (world.phase !== 'play') return;

  // --- stranded / rescue -----------------------------------------------------------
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
      setBanner(world, 'RESCUE DRONE — towed to station (-50 cr)', 5);
      world.log.push('rescue');
    } else {
      const { dist: sd } = nearestStation(world, ship.x, ship.y);
      if (sd < 600) {
        ship.drifting = true;
        ship.driftTimer += dt;
        if (ship.driftTimer > 25) {
          lose(world, 'Stranded in the dark — out of fuel, out of credits.');
          return;
        }
      } else {
        lose(world, 'Stranded in the dark — out of fuel, out of credits.');
        return;
      }
    }
  } else {
    ship.drifting = false;
    ship.driftTimer = 0;
  }

  // --- win check ---------------------------------------------------------------------
  if (systemsMappedCount(world) >= WIN.systemsToMap
    && world.artifacts.every((a) => a.scanned)
    && world.meridian && world.meridian.scanned) {
    win(world);
  }
}

function stepDrones(world, dt, flareSys) {
  const ship = world.ship;
  const rng = world.rng;
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    d.shootTimer -= dt;
    if (d.ramTimer > 0) d.ramTimer -= dt;
    const dShip = dist(d.x, d.y, ship.x, ship.y);
    const dHome = dist(d.x, d.y, d.homeX, d.homeY);
    const inFlare = flareSys
      && dist(d.x, d.y, flareSys.x, flareSys.y) < FLARE.radius;
    if (inFlare) {
      d.hull -= FLARE.droneDamage * dt;
      if (d.hull <= 0) {
        world.stats.dronesDestroyed += 1;
        setBanner(world, 'PIRATE DRONE DOWN — the flare got it', 3);
        world.log.push('drone killed by flare');
        continue;
      }
    }
    // chase the ship, but never past the leash
    if (!ship.docked && dShip < DRONE.chaseRange && dHome < DRONE.leash) {
      d.state = 'chase';
      const a = angleTo(d.x, d.y, ship.x, ship.y);
      d.angle = a;
      d.vx = Math.cos(a) * DRONE.speed;
      d.vy = Math.sin(a) * DRONE.speed;
    } else {
      d.state = 'patrol';
      const a = angleTo(d.x, d.y, d.homeX, d.homeY);
      const home = dist(d.x, d.y, d.homeX, d.homeY);
      if (home > 60) {
        d.angle = a;
        d.vx = Math.cos(a) * DRONE.speed * 0.45;
        d.vy = Math.sin(a) * DRONE.speed * 0.45;
      } else {
        d.vx *= 0.95;
        d.vy *= 0.95;
        d.angle += dt * 0.5;
      }
    }
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    // ram the ship — and bounce off it, so one drone cannot chain-ram
    if (!ship.docked && dShip < SHIP.radius + 16 && d.ramTimer <= 0) {
      damageShip(world, SHIP.ramDamage);
      d.ramTimer = SHIP.ramCooldown;
      const nx = dShip > 0.01 ? (ship.x - d.x) / dShip : 1;
      const ny = dShip > 0.01 ? (ship.y - d.y) / dShip : 0;
      ship.vx += nx * 140;
      ship.vy += ny * 140;
      d.vx = -nx * 170;
      d.vy = -ny * 170;
      d.x -= nx * 30;
      d.y -= ny * 30;
      if (world.phase !== 'play') return;
    }
    // shoot the ship
    if (!ship.docked && dShip < DRONE.shootRange && d.shootTimer <= 0) {
      d.shootTimer = DRONE.shotInterval;
      if (rng() < DRONE.shotHitChance) {
        damageShip(world, DRONE.shotDamage);
        if (world.phase !== 'play') return;
      }
    }
    // smash into asteroids: 25 damage to both
    for (const a of world.asteroids) {
      if (a.mined) continue;
      if (dist(d.x, d.y, a.x, a.y) < a.radius + 16) {
        d.hull -= DRONE.ramAsteroidDamage;
        const nx = (d.x - a.x) / Math.max(1, dist(d.x, d.y, a.x, a.y));
        const ny = (d.y - a.y) / Math.max(1, dist(d.x, d.y, a.x, a.y));
        d.x = a.x + nx * (a.radius + 18);
        d.y = a.y + ny * (a.radius + 18);
        d.vx = nx * 100;
        d.vy = ny * 100;
        if (d.hull <= 0) {
          world.stats.dronesDestroyed += 1;
          setBanner(world, 'PIRATE DRONE DOWN — asteroid impact', 3);
          world.log.push('drone killed by asteroid');
        }
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- autopilot

/** Controls for one step of the demo autopilot: fly, scan, mine, dock, win. */
export function autopilotControls(world) {
  const ship = world.ship;
  const ctrl = {
    turn: 0, thrust: false, boost: false, brake: false,
    scan: false, interact: false, interactHeld: false,
  };
  if (world.phase !== 'play') return ctrl;

  // docked: do the station chores, then leave
  if (ship.docked) {
    dockSellOre(world);
    dockRefuel(world);
    if (ship.credits >= 120 && !hasUpgrade(world, 'scanner')) dockBuyUpgrade(world, 'scanner');
    if (ship.credits >= 160 && !hasUpgrade(world, 'tank')) dockBuyUpgrade(world, 'tank');
    if (ship.credits >= 180 && !hasUpgrade(world, 'shield')) dockBuyUpgrade(world, 'shield');
    ctrl.interact = true; // undock
    return ctrl;
  }

  // flee a close drone
  let nearestDrone = null;
  let nearestDroneD = Infinity;
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    const dd = dist(ship.x, ship.y, d.x, d.y);
    if (dd < nearestDroneD) { nearestDroneD = dd; nearestDrone = d; }
  }
  if (nearestDrone && nearestDroneD < AUTOPILOT.fleeRange) {
    // flee AWAY from the drone: a far point, or the ship brakes on arrival
    const dx = ship.x - nearestDrone.x;
    const dy = ship.y - nearestDrone.y;
    const len = Math.hypot(dx, dy) || 1;
    const c = steerTo(world, ctrl, ship.x + (dx / len) * 600, ship.y + (dy / len) * 600, 0);
    if (ship.fuel > 40) c.boost = true;
    return c;
  }

  // avoid an incoming flare on the way to the current target
  const fl = world.flare;
  const flareDanger = fl.state !== 'idle' && fl.systemId;

  // pick a target, in priority order
  let target = null;
  let mode = '';
  // dock early: for fuel, for hull repair (free at a station), or to cash in ore
  const { station: nearStation, dist: nearStationD } = nearestStation(world, ship.x, ship.y);
  if (ship.fuel < 55 || ship.hull < 65 || (ship.ore >= 80 && nearStationD < 700)) {
    target = nearStation; mode = 'dock';
  }
  if (!target) {
    // mine while poor, but only when a rock is already close: never detour
    // across the map into a belt just to mine
    const oreValue = ship.ore;
    if (ship.credits < 100 && oreValue < 60) {
      let best = null;
      let bestD = Infinity;
      for (const a of world.asteroids) {
        if (a.mined) continue;
        const dd = dist(ship.x, ship.y, a.x, a.y);
        if (dd < bestD) { bestD = dd; best = a; }
      }
      if (best && bestD < 400) { target = best; mode = 'mine'; }
    }
  }
  if (!target) {
    let best = null;
    let bestD = Infinity;
    for (const p of world.planets) {
      if (p.scanned) continue;
      if (flareDanger && p.systemId === fl.systemId) continue;
      const dd = dist(ship.x, ship.y, p.x, p.y);
      if (dd < bestD) { bestD = dd; best = p; }
    }
    if (best) { target = best; mode = 'scan'; }
  }
  if (!target) {
    let best = null;
    let bestD = Infinity;
    for (const a of world.artifacts) {
      if (a.scanned) continue;
      if (flareDanger && a.systemId === fl.systemId) continue;
      const dd = dist(ship.x, ship.y, a.x, a.y);
      if (dd < bestD) { bestD = dd; best = a; }
    }
    if (best) { target = best; mode = 'scan'; }
  }
  if (!target && world.meridian && world.meridian.revealed && !world.meridian.scanned) {
    target = world.meridian; mode = 'scan';
  }
  if (!target) {
    const { station } = nearestStation(world, ship.x, ship.y);
    target = station; mode = 'dock';
  }
  if (!target) return ctrl;

  // act on the target
  if (mode === 'dock') {
    const d = dist(ship.x, ship.y, target.x, target.y);
    if (d < ECONOMY.dockRadius - 8) {
      ctrl.interact = true;
      ctrl.brake = true;
      return ctrl;
    }
    return steerTo(world, ctrl, target.x, target.y, 0);
  }
  if (mode === 'mine') {
    const d = dist(ship.x, ship.y, target.x, target.y);
    if (d < ECONOMY.mineRadius - 12) {
      ctrl.interactHeld = true;
      ctrl.brake = true;
      return ctrl;
    }
    return steerTo(world, ctrl, target.x, target.y, 0);
  }
  // scan: fly into the scan ring, hold still, hold SPACE
  const radius = target.radius !== undefined
    ? scanRadiusFor(world, target)
    : SCAN.artifactRadius;
  const d = dist(ship.x, ship.y, target.x, target.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < radius - AUTOPILOT.scanApproach) {
    // a rock drifted into the parking spot: back away from it first
    for (const a of world.asteroids) {
      if (a.mined) continue;
      if (dist(ship.x, ship.y, a.x, a.y) < a.radius + SHIP.radius + 60) {
        return steerTo(world, ctrl, ship.x + (ship.x - a.x), ship.y + (ship.y - a.y), 0);
      }
    }
    ctrl.scan = true;
    if (speed > 25) ctrl.brake = true;
    return ctrl;
  }
  return steerTo(world, ctrl, target.x, target.y, 0);
}

/** Steer toward a point: turn, thrust when lined up, brake when close. */
function steerTo(world, ctrl, tx, ty, _unused) {
  const ship = world.ship;
  // asteroid ahead? sidestep it early, and brake when one is very close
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
        return steerRaw(world, ctrl, px, py);
      }
    }
  }
  return steerRaw(world, ctrl, tx, ty);
}

function steerRaw(world, ctrl, tx, ty) {
  const ship = world.ship;
  const d = dist(ship.x, ship.y, tx, ty);
  const want = angleTo(ship.x, ship.y, tx, ty);
  const diff = angleDiff(ship.angle, want);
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
