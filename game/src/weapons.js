// STARLIGHT ATLAS II — laser combat.
// One file, one job: the ship's laser. Bolts fly straight from the nose,
// die at max range, and hurt the first pirate drone they touch. A destroyed
// drone bursts into sparks and counts toward the atlas. Bolts fizzle on
// asteroids with a spark (mining stays a separate, slower job).
'use strict';

import { WEAPON, DRONE } from './config.js';
import { distBetween, noteLog } from './util.js';
import { burst, spark } from './particles.js';

/** Fire one bolt from the ship's nose, if the cooldown has cleared. */
export function fireBolt(world) {
  const ship = world.ship;
  if (ship.fireCooldown > 0 || world.phase !== 'play' || ship.docked) return;
  const dmg = ship.upgrades.has('laser') ? WEAPON.damageUpgraded : WEAPON.damage;
  const cd = ship.upgrades.has('laser') ? WEAPON.cooldownUpgraded : WEAPON.cooldown;
  ship.fireCooldown = cd;
  const nx = Math.cos(ship.angle);
  const ny = Math.sin(ship.angle);
  world.bolts.push({
    x: ship.x + nx * 30,
    y: ship.y + ny * 30,
    vx: nx * WEAPON.boltSpeed + ship.vx * 0.4,
    vy: ny * WEAPON.boltSpeed + ship.vy * 0.4,
    travelled: 0,
    damage: dmg,
  });
}

/** Advance every bolt; resolve hits against drones and asteroids. */
export function stepBolts(world, dt) {
  const bolts = world.bolts;
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.travelled += Math.hypot(b.vx, b.vy) * dt;
    let dead = b.travelled >= WEAPON.range;
    if (!dead) {
      for (const d of world.drones) {
        if (d.hull <= 0) continue;
        if (distBetween(b.x, b.y, d.x, d.y) < 16 + 6) {
          d.hull -= b.damage;
          spark(world, b.x, b.y, '#7df3ff');
          if (d.hull <= 0) {
            world.stats.dronesDestroyed += 1;
            burst(world, d.x, d.y, 16, ['#ff5a4e', '#ffb450', '#ffffff'], 220, 0.8, 4);
            noteLog(world, '☠ Drone down — laser kill');
          }
          dead = true;
          break;
        }
      }
    }
    if (!dead) {
      for (const a of world.asteroids) {
        if (a.mined) continue;
        if (distBetween(b.x, b.y, a.x, a.y) < a.radius) {
          spark(world, b.x, b.y, '#ffd75e');
          dead = true;
          break;
        }
      }
    }
    if (dead) bolts.splice(i, 1);
  }
}
