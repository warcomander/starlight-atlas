// STARLIGHT ATLAS II — the sector backdrop.
// One file, one job: paint everything behind the game — rich nebula clouds,
// a dense three-layer starfield, drifting dust, and the glowing trade
// routes between stations. It reads the world and never changes it.
// Density is the point: no frame of this game may look empty.
'use strict';

import { WORLD_W, WORLD_H, SYSTEMS } from './config.js';
import { makeRng, randRange } from './rng.js';
import { hashName } from './util.js';

// --- one seeded sky, built once ------------------------------------------------
const bgRng = makeRng(777001);
const STARS = [];
const STAR_TINTS = ['255,255,255', '190,220,255', '255,230,180', '255,200,220', '170,255,230'];
for (let i = 0; i < 600; i++) {
  STARS.push({
    x: bgRng() * WORLD_W, y: bgRng() * WORLD_H,
    r: randRange(bgRng, 0.6, 2.6),
    layer: 1 + Math.floor(bgRng() * 3),
    tw: randRange(bgRng, 0, Math.PI * 2),
    tint: STAR_TINTS[Math.floor(bgRng() * STAR_TINTS.length)],
  });
}
const DUST = [];
for (let i = 0; i < 60; i++) {
  DUST.push({
    x: bgRng() * WORLD_W, y: bgRng() * WORLD_H,
    r: randRange(bgRng, 1.5, 4),
    drift: randRange(bgRng, 2, 9),
    tint: STAR_TINTS[Math.floor(bgRng() * STAR_TINTS.length)],
  });
}
const NEBULAE = [
  { x: 500, y: 420, r: 700, c: '124, 58, 237', a: 0.30 },
  { x: 2500, y: 480, r: 640, c: '45, 212, 191', a: 0.24 },
  { x: 1500, y: 1650, r: 760, c: '219, 39, 119', a: 0.22 },
  { x: 2900, y: 1550, r: 540, c: '59, 130, 246', a: 0.26 },
  { x: 900, y: 1250, r: 480, c: '245, 158, 11', a: 0.20 },
  { x: 1900, y: 900, r: 620, c: '255, 95, 208', a: 0.18 },
  { x: 300, y: 1000, r: 460, c: '63, 224, 197', a: 0.20 },
  { x: 3150, y: 600, r: 500, c: '124, 58, 237', a: 0.22 },
  { x: 2250, y: 2050, r: 560, c: '255, 120, 80', a: 0.16 },
];

/** Paint the backdrop: nebula, parallax stars, dust, trade routes. */
export function paintBackdrop(ctx, world, cam) {
  for (const n of NEBULAE) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, `rgba(${n.c},${n.a})`);
    g.addColorStop(0.6, `rgba(${n.c},${n.a * 0.45})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  for (const s of STARS) {
    const px = s.x - cam.x * (0.25 + s.layer * 0.12);
    const py = s.y - cam.y * (0.25 + s.layer * 0.12);
    const tw = 0.55 + 0.45 * Math.sin(world.time * 1.5 + s.tw);
    ctx.fillStyle = `rgba(${s.tint},${(0.35 + 0.25 * s.layer / 3) * tw})`;
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Drifting dust motes: slow, soft, alive.
  for (let i = 0; i < DUST.length; i++) {
    const d = DUST[i];
    const px = d.x + Math.sin(world.time * 0.1 + i) * 12 - cam.x * 0.3;
    const py = d.y + Math.cos(world.time * 0.08 + i * 1.7) * 10 - cam.y * 0.3;
    const tw = 0.25 + 0.2 * Math.sin(world.time * 0.7 + i);
    ctx.fillStyle = `rgba(${d.tint},${tw})`;
    ctx.beginPath();
    ctx.arc(px, py, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Trade routes: glowing dotted lanes between stations.
  ctx.save();
  ctx.setLineDash([4, 14]);
  ctx.lineWidth = 2;
  for (let i = 0; i < world.stations.length; i++) {
    for (let j = i + 1; j < world.stations.length; j++) {
      const a = world.stations[i];
      const b = world.stations[j];
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, 'rgba(255,215,94,0.20)');
      grad.addColorStop(0.5, 'rgba(255,215,94,0.07)');
      grad.addColorStop(1, 'rgba(255,215,94,0.20)');
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The Nyx anomaly: a pulsing violet ring that doubles scan speed inside. */
export function paintAnomaly(ctx, world) {
  const an = world.anomaly;
  if (!an) return;
  const pulse = 0.5 + 0.3 * Math.sin(world.time * 2);
  const g = ctx.createRadialGradient(an.x, an.y, 0, an.x, an.y, an.radius);
  g.addColorStop(0, `rgba(255,95,208,${0.10 * pulse})`);
  g.addColorStop(0.8, `rgba(255,95,208,${0.16 * pulse})`);
  g.addColorStop(1, 'rgba(255,95,208,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(an.x, an.y, an.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,95,208,${0.55 * pulse})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(an.x, an.y, an.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ff9ae2';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NYX ANOMALY — scans 2x faster', an.x, an.y - an.radius - 12);
  ctx.textAlign = 'left';
}
