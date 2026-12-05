// STARLIGHT ATLAS II — the actors: ship, drones, bolts, particles, flare.
// One file, one job: draw everything that moves or fights — the survey
// ship (big, with a long engine flame and boost speed lines), pirate
// drones, laser bolts, impact particles, and the burning solar flare.
// It reads the world and never changes it.
'use strict';

import { SYSTEMS, FLARE, SCAN } from './config.js';
import { scanRange } from './sector.js';
import { hashName } from './util.js';

/** Ship, drones, bolts, particles, flare — in draw order. */
export function paintActors(ctx, world) {
  paintFlareZone(ctx, world);
  paintBolts(ctx, world);
  paintParticles(ctx, world);
  paintDrones(ctx, world);
  paintShip(ctx, world);
}

function paintFlareZone(ctx, world) {
  const fl = world.flare;
  if (fl.state === 'idle' || !fl.systemId) return;
  const sys = SYSTEMS.find((s) => s.id === fl.systemId);
  if (!sys) return;
  if (fl.state === 'warn') {
    const pulse = 0.25 + 0.2 * Math.sin(world.time * 10);
    ctx.strokeStyle = `rgba(255, 90, 60, ${pulse})`;
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, FLARE.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  // Active: a hard burning wash, three expanding shockwave rings, sparks.
  const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, FLARE.radius);
  g.addColorStop(0, 'rgba(255,120,50,0.34)');
  g.addColorStop(0.7, 'rgba(255,90,40,0.16)');
  g.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = g;
  ctx.fillRect(sys.x - FLARE.radius, sys.y - FLARE.radius, FLARE.radius * 2, FLARE.radius * 2);
  const frac = 1 - Math.max(0, fl.timer) / FLARE.duration;
  for (let k = 0; k < 3; k++) {
    const f2 = (frac + k / 3) % 1;
    const rr = FLARE.radius * (0.3 + 0.7 * f2);
    ctx.strokeStyle = `rgba(255,170,80,${0.6 * (1 - f2)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const a = hashName(`spark${i}`) * Math.PI * 2 + world.time * (0.4 + hashName(`spd${i}`));
    const r = FLARE.radius * (0.25 + 0.7 * hashName(`rad${i}`));
    const px = sys.x + Math.cos(a) * r;
    const py = sys.y + Math.sin(a) * r;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(world.time * 3 + i));
    ctx.fillStyle = `rgba(255,200,110,${tw})`;
    ctx.beginPath();
    ctx.arc(px, py, 3 + hashName(`sz${i}`) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255, 90, 60, 0.6)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sys.x, sys.y, FLARE.radius, 0, Math.PI * 2);
  ctx.stroke();
}

function paintBolts(ctx, world) {
  for (const b of world.bolts) {
    const len = 26;
    const nx = b.vx / Math.hypot(b.vx, b.vy);
    const ny = b.vy / Math.hypot(b.vx, b.vy);
    ctx.strokeStyle = 'rgba(125,243,255,0.9)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x - nx * len, b.y - ny * len);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x - nx * len * 0.7, b.y - ny * len * 0.7);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function paintParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintDrones(ctx, world) {
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    // red menace glow
    const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, 44);
    g.addColorStop(0, 'rgba(255,60,50,0.4)');
    g.addColorStop(1, 'rgba(255,60,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
    ctx.scale(2.0, 2.0);
    ctx.fillStyle = '#ff4d42';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-11, 11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, -11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(4, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // hull bar
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(d.x - 22, d.y - 40, 44, 6);
    ctx.fillStyle = 'rgba(255,77,66,0.95)';
    ctx.fillRect(d.x - 22, d.y - 40, 44 * Math.max(0, d.hull / 30), 6);
    if (d.state === 'chase') {
      ctx.fillStyle = '#ff8a80';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PIRATE', d.x, d.y + 42);
      ctx.textAlign = 'left';
    }
  }
}

function paintShip(ctx, world) {
  const ship = world.ship;
  if (ship.docked) return;
  const speed = Math.hypot(ship.vx, ship.vy);
  const boosting = speed > 200;
  // boost speed lines: streaks past the hull
  if (boosting) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = hashName(`sl${i}`) * Math.PI * 2;
      const r0 = 60 + hashName(`slr${i}`) * 60;
      const x0 = ship.x + Math.cos(a) * r0;
      const y0 = ship.y + Math.sin(a) * r0;
      const bx = Math.cos(ship.angle);
      const by = Math.sin(ship.angle);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 - bx * 46, y0 - by * 46);
      ctx.stroke();
    }
  }
  // engine trail: a long fading comet tail behind the nose
  if (speed > 20) {
    const bx = Math.cos(ship.angle);
    const by = Math.sin(ship.angle);
    for (let i = 0; i < 5; i++) {
      const tx = ship.x - bx * (34 + i * 26);
      const ty = ship.y - by * (34 + i * 26);
      const rr = 30 - i * 5;
      const gg = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr);
      gg.addColorStop(0, `rgba(255,180,80,${0.6 - i * 0.1})`);
      gg.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(tx, ty, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    // bright flame at the stern
    const fx = ship.x - bx * 26;
    const fy = ship.y - by * 26;
    const fl = 16 + 6 * Math.sin(world.time * 30);
    ctx.fillStyle = 'rgba(255,220,120,0.95)';
    ctx.beginPath();
    ctx.moveTo(fx - bx * fl, fy - by * fl);
    ctx.lineTo(fx - by * 7, fy + bx * 7);
    ctx.lineTo(fx + by * 7, fy - bx * 7);
    ctx.closePath();
    ctx.fill();
  }
  // shield ring while the Aegis is owned
  if (ship.upgrades.has('shield')) {
    ctx.strokeStyle = 'rgba(127,220,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(2.2, 2.2);
  // swept wings
  ctx.fillStyle = '#9fc6e8';
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(-14, 16);
  ctx.lineTo(-10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(-14, -16);
  ctx.lineTo(-10, -4);
  ctx.closePath();
  ctx.fill();
  // twin engine pods
  ctx.fillStyle = '#5b7fa6';
  ctx.fillRect(-12, -13, 8, 4);
  ctx.fillRect(-12, 9, 8, 4);
  ctx.fillStyle = '#ffb450';
  ctx.fillRect(-13, -12, 2, 2);
  ctx.fillRect(-13, 10, 2, 2);
  // laser cannon barrels
  ctx.fillStyle = '#38e1ff';
  ctx.fillRect(8, -14, 8, 3);
  ctx.fillRect(8, 11, 8, 3);
  // main hull
  ctx.fillStyle = '#e8f0ff';
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, 11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // cockpit canopy
  ctx.fillStyle = '#38e1ff';
  ctx.beginPath(); ctx.arc(4, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(3, -1.5, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // mining beam: a gold lance from the nose to the rock
  if (ship.mineTarget && ship.mineProgress > 0) {
    const t = ship.mineTarget;
    ctx.strokeStyle = 'rgba(255,215,94,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`MINING ${Math.floor(ship.mineProgress * 100)}%`, t.x, t.y + t.radius + 28);
    ctx.textAlign = 'left';
  }
  // salvage beam: cyan, same idea, different job
  if (ship.salvageTarget && ship.salvageProgress > 0) {
    const t = ship.salvageTarget;
    ctx.strokeStyle = 'rgba(125,243,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.fillStyle = '#7df3ff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SALVAGING ${Math.floor(ship.salvageProgress * 100)}%`, t.x, t.y + 34);
    ctx.textAlign = 'left';
  }
  // scan ring
  if (ship.scanTarget && ship.scanProgress > 0) {
    const t = ship.scanTarget;
    const radius = t.radius !== undefined ? scanRange(world, t) : SCAN.artifactRadius;
    ctx.strokeStyle = 'rgba(127,255,212,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(t.x, t.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#7fffd4';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(t.x, t.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ship.scanProgress);
    ctx.stroke();
    ctx.fillStyle = '#7fffd4';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = t.name ? `SCANNING ${t.name.toUpperCase()} ${Math.floor(ship.scanProgress * 100)}%` : `SCANNING ${Math.floor(ship.scanProgress * 100)}%`;
    ctx.fillText(label, t.x, t.y + radius + 28);
    ctx.textAlign = 'left';
  }
  // low fuel warning
  if (ship.fuel < 25 && !ship.docked) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — find a station!', ship.x, ship.y - 52);
    ctx.textAlign = 'left';
  }
}
