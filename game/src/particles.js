// STARLIGHT ATLAS II — particles: sparks, explosions, engine glow.
// One file, one job: own the visual-only particle list. Particles never
// change the game — they only make hits, breaks and burns visible. They
// are spawned from the world's separate fx RNG stream, so they can never
// disturb the gameplay RNG that drives drones and flares.
'use strict';

import { randRange } from './rng.js';

/** Spawn a burst of `n` particles at (x, y). Colors cycle through `cols`. */
export function burst(world, x, y, n, cols, speed = 160, life = 0.6, size = 3) {
  const rng = world.fxRng;
  for (let i = 0; i < n; i++) {
    const a = randRange(rng, 0, Math.PI * 2);
    const sp = randRange(rng, speed * 0.3, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: randRange(rng, life * 0.5, life),
      maxLife: life,
      size: randRange(rng, size * 0.6, size * 1.4),
      color: cols[Math.floor(rng() * cols.length)],
    });
  }
  if (world.particles.length > 240) {
    world.particles.splice(0, world.particles.length - 240);
  }
}

/** A single impact spark, for bolt hits and mining ticks. */
export function spark(world, x, y, color) {
  burst(world, x, y, 4, [color, '#ffffff'], 120, 0.35, 2.5);
}

/** Advance every particle one step; dead ones leave the list. */
export function stepParticles(world, dt) {
  const ps = world.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.life -= dt;
    if (p.life <= 0) {
      ps.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
  }
}
