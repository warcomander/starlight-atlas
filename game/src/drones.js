// STARLIGHT ATLAS II — pirate drones.
// One file, one job: move the six pirate drones, let them chase, ram and
// shoot the ship, and let flares, asteroids and the ship's laser kill them.
// A drone that flies into a burning flare takes triple damage — luring one
// in is the smartest way to clear the sky.
'use strict';

import { SHIP, DRONE, FLARE } from './config.js';
import { distBetween, bearingTo, noteLog } from './util.js';
import { showBanner, hurtShip } from './missions.js';
import { burst } from './particles.js';

/** Advance every live drone by one step. `flareSys` is the burning system, if any. */
export function stepDrones(world, dt, flareSys) {
  const ship = world.ship;
  const rng = world.rng;
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    d.shootTimer -= dt;
    if (d.ramTimer > 0) d.ramTimer -= dt;
    const dShip = distBetween(d.x, d.y, ship.x, ship.y);
    const dHome = distBetween(d.x, d.y, d.homeX, d.homeY);
    const inFlare = flareSys
      && distBetween(d.x, d.y, flareSys.x, flareSys.y) < FLARE.radius;
    if (inFlare) {
      d.hull -= FLARE.droneDamage * dt;
      if (d.hull <= 0) {
        world.stats.dronesDestroyed += 1;
        burst(world, d.x, d.y, 16, ['#ff5a4e', '#ffb450', '#ffffff'], 220, 0.8, 4);
        showBanner(world, 'PIRATE DRONE DOWN — the flare got it', 3);
        noteLog(world, '☠ Drone down — burned in the flare');
        continue;
      }
    }
    // Chase the ship, but never past the leash around home.
    if (!ship.docked && dShip < DRONE.chaseRange && dHome < DRONE.leash) {
      d.state = 'chase';
      const a = bearingTo(d.x, d.y, ship.x, ship.y);
      d.angle = a;
      d.vx = Math.cos(a) * DRONE.speed;
      d.vy = Math.sin(a) * DRONE.speed;
    } else {
      d.state = 'patrol';
      const a = bearingTo(d.x, d.y, d.homeX, d.homeY);
      const home = distBetween(d.x, d.y, d.homeX, d.homeY);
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
    // Ram the ship — then bounce off, so one drone cannot chain-ram.
    if (!ship.docked && dShip < SHIP.radius + 16 && d.ramTimer <= 0) {
      hurtShip(world, SHIP.ramDamage);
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
    // Shoot the ship from range.
    if (!ship.docked && dShip < DRONE.shootRange && d.shootTimer <= 0) {
      d.shootTimer = DRONE.shotInterval;
      if (rng() < DRONE.shotHitChance) {
        hurtShip(world, DRONE.shotDamage);
        if (world.phase !== 'play') return;
      }
    }
    // Smash into asteroids: 25 damage to the drone.
    for (const a of world.asteroids) {
      if (a.mined) continue;
      if (distBetween(d.x, d.y, a.x, a.y) < a.radius + 16) {
        d.hull -= DRONE.ramAsteroidDamage;
        const dd = Math.max(1, distBetween(d.x, d.y, a.x, a.y));
        const nx = (d.x - a.x) / dd;
        const ny = (d.y - a.y) / dd;
        d.x = a.x + nx * (a.radius + 18);
        d.y = a.y + ny * (a.radius + 18);
        d.vx = nx * 100;
        d.vy = ny * 100;
        if (d.hull <= 0) {
          world.stats.dronesDestroyed += 1;
          burst(world, d.x, d.y, 16, ['#ff5a4e', '#ffb450', '#ffffff'], 220, 0.8, 4);
          showBanner(world, 'PIRATE DRONE DOWN — asteroid impact', 3);
          noteLog(world, '☠ Drone down — smashed on a rock');
        }
        break;
      }
    }
  }
}
