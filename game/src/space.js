// STARLIGHT ATLAS — the sector painter.
// One file, one job: draw everything that lives in world space — nebula and
// parallax stars, the burning flare, stars with their planets (each kind
// with its own readable surface: continents, bands, craters, lava cracks),
// stations, asteroids, artifacts, pirate drones, and the ship itself,
// drawn big enough that its silhouette reads at contact-sheet size.
// It reads the world and never changes it.
'use strict';

import { WORLD_W, WORLD_H, SYSTEMS, SHIP, SCAN, FLARE } from './config.js';
import { makeRng, randRange } from './random.js';
import { systemCharted, scanRange } from './sector.js';
import { hashName } from './util.js';

// --- backdrop: one seeded starfield + nebula, drawn every frame --------------
const bgRng = makeRng(424242);
const STARS = [];
for (let i = 0; i < 260; i++) {
  STARS.push({
    x: bgRng() * WORLD_W, y: bgRng() * WORLD_H,
    r: randRange(bgRng, 0.6, 2.1), layer: 1 + Math.floor(bgRng() * 3),
    tw: randRange(bgRng, 0, Math.PI * 2),
  });
}
const NEBULAE = [
  { x: 500, y: 400, r: 620, c: 'rgba(124, 58, 237, 0.20)' },
  { x: 2400, y: 500, r: 560, c: 'rgba(45, 212, 191, 0.14)' },
  { x: 1500, y: 1600, r: 700, c: 'rgba(219, 39, 119, 0.13)' },
  { x: 2800, y: 1500, r: 480, c: 'rgba(59, 130, 246, 0.15)' },
  { x: 900, y: 1200, r: 420, c: 'rgba(245, 158, 11, 0.10)' },
];

/** Everything in world space, in draw order. `cam` is {x, y, zoom}. */
export function paintSpace(ctx, world, cam) {
  paintBackdrop(ctx, world, cam);
  paintFlareZone(ctx, world);
  paintSystems(ctx, world);
  paintAsteroids(ctx, world);
  paintArtifacts(ctx, world);
  paintDrones(ctx, world);
  paintShip(ctx, world);
}

function paintBackdrop(ctx, world, cam) {
  for (const n of NEBULAE) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  for (const s of STARS) {
    const px = s.x - cam.x * (0.25 + s.layer * 0.12);
    const py = s.y - cam.y * (0.25 + s.layer * 0.12);
    const tw = 0.55 + 0.45 * Math.sin(world.time * 1.5 + s.tw);
    ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.25 * s.layer / 3) * tw})`;
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintFlareZone(ctx, world) {
  const fl = world.flare;
  if (fl.state === 'idle' || !fl.systemId) return;
  const sys = SYSTEMS.find((s) => s.id === fl.systemId);
  if (!sys) return;
  if (fl.state === 'warn') {
    const pulse = 0.25 + 0.2 * Math.sin(world.time * 10);
    ctx.strokeStyle = `rgba(255, 90, 60, ${pulse})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, FLARE.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  // Active: a burning wash, two expanding shockwave rings, and sparks.
  const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, FLARE.radius);
  g.addColorStop(0, 'rgba(255,120,50,0.22)');
  g.addColorStop(0.7, 'rgba(255,90,40,0.10)');
  g.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = g;
  ctx.fillRect(sys.x - FLARE.radius, sys.y - FLARE.radius, FLARE.radius * 2, FLARE.radius * 2);
  const frac = 1 - Math.max(0, fl.timer) / FLARE.duration;
  for (let k = 0; k < 2; k++) {
    const f2 = (frac + k * 0.5) % 1;
    const rr = FLARE.radius * (0.35 + 0.65 * f2);
    ctx.strokeStyle = `rgba(255,170,80,${0.55 * (1 - f2)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = hashName(`spark${i}`) * Math.PI * 2 + world.time * (0.4 + hashName(`spd${i}`));
    const r = FLARE.radius * (0.25 + 0.7 * hashName(`rad${i}`));
    const px = sys.x + Math.cos(a) * r;
    const py = sys.y + Math.sin(a) * r;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(world.time * 3 + i));
    ctx.fillStyle = `rgba(255,200,110,${tw})`;
    ctx.beginPath();
    ctx.arc(px, py, 2.5 + hashName(`sz${i}`) * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255, 90, 60, 0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sys.x, sys.y, FLARE.radius, 0, Math.PI * 2);
  ctx.stroke();
}

function paintSystems(ctx, world) {
  for (const sys of SYSTEMS) {
    // star glow + core + cross flare
    const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, 130);
    g.addColorStop(0, sys.color);
    g.addColorStop(0.25, sys.color + '55');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sys.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sys.x - 44, sys.y); ctx.lineTo(sys.x + 44, sys.y);
    ctx.moveTo(sys.x, sys.y - 44); ctx.lineTo(sys.x, sys.y + 44);
    ctx.stroke();
    ctx.fillStyle = sys.color;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(sys.x - 6, sys.y - 6, 8, 0, Math.PI * 2);
    ctx.fill();
    // orbit rings + name
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    for (const p of world.planets.filter((q) => q.systemId === sys.id)) {
      ctx.beginPath();
      ctx.arc(sys.x, sys.y, Math.hypot(p.x - sys.x, p.y - sys.y), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = systemCharted(world, sys.id) ? '#7dffa8' : '#dfe6ff';
    ctx.textAlign = 'center';
    ctx.fillText(`${sys.name}${systemCharted(world, sys.id) ? ' ✓' : ''}`, sys.x, sys.y + 62);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(190,200,230,0.8)';
    ctx.fillText(sys.blurb, sys.x, sys.y + 83);
    ctx.textAlign = 'left';
  }
  for (const p of world.planets) paintPlanet(ctx, p);
  for (const st of world.stations) {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -11, 52, 22);
    ctx.fillStyle = 'rgba(255,215,94,0.25)';
    ctx.fillRect(-26, -11, 52, 22);
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(-32, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(32, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.name, 0, -24);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

/** One planet: shaded sphere, a surface that reads as a place, a label. */
function paintPlanet(ctx, p) {
  const sys = SYSTEMS.find((s) => s.id === p.systemId);
  const r = p.radius;
  ctx.save();
  ctx.translate(p.x, p.y);
  // lit side faces the star
  const lx = sys ? (sys.x - p.x) / Math.max(1, Math.hypot(sys.x - p.x, sys.y - p.y)) : -0.7;
  const ly = sys ? (sys.y - p.y) / Math.max(1, Math.hypot(sys.x - p.x, sys.y - p.y)) : -0.7;
  const g = ctx.createRadialGradient(lx * r * 0.45, ly * r * 0.45, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, p.color);
  g.addColorStop(1, '#0a0a18');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  // surface detail, clipped to the disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  paintSurface(ctx, p, r);
  // night side: darkness creeping in from the far edge
  const dark = ctx.createLinearGradient(lx * r, ly * r, -lx * r, -ly * r);
  dark.addColorStop(0, 'rgba(2,2,12,0)');
  dark.addColorStop(0.55, 'rgba(2,2,12,0.08)');
  dark.addColorStop(1, 'rgba(2,2,12,0.55)');
  ctx.fillStyle = dark;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
  // atmosphere rim
  ctx.strokeStyle = p.color + '88';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  if (p.kind === 'gas') {
    ctx.strokeStyle = 'rgba(220,200,255,0.75)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.55, r * 0.34, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.scanned) {
    ctx.strokeStyle = '#7dffa8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7dffa8';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ ' + p.name, 0, -r - 16);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = '#dfe6ff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name + ' ?', 0, -r - 16);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

/** Kind-specific terrain inside the clipped planet disc. */
function paintSurface(ctx, p, r) {
  const h = (k) => hashName(`${p.id}:${k}`);
  const blob = (k, col, alpha = 0.8) => {
    const a = h(`${k}a`) * Math.PI * 2;
    const d = h(`${k}d`) * r * 0.55;
    const br = r * (0.22 + h(`${k}r`) * 0.2);
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  const band = (k, col, yFrac, thick, alpha = 0.55) => {
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.55 + h(`${k}r`) * 0.35), Math.PI * (0.15 + yFrac * 0.2), Math.PI * (0.85 - yFrac * 0.1));
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const crater = (k) => {
    const a = h(`${k}a`) * Math.PI * 2;
    const d = h(`${k}d`) * r * 0.6;
    const cr = r * (0.12 + h(`${k}r`) * 0.1);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d - cr * 0.3, Math.sin(a) * d - cr * 0.3, cr * 0.45, 0, Math.PI * 2);
    ctx.fill();
  };
  if (p.kind === 'garden') {
    blob('c1', '#1f7a33');
    blob('c2', '#2a9c46');
    blob('c3', '#17632a');
    band('w1', 'rgba(255,255,255,0.75)', 0.2, 4, 0.7);
    band('w2', 'rgba(255,255,255,0.6)', 0.6, 3, 0.6);
  } else if (p.kind === 'desert') {
    band('d1', 'rgba(120,60,20,0.5)', 0.1, 7);
    band('d2', 'rgba(255,220,150,0.45)', 0.45, 5);
    band('d3', 'rgba(120,60,20,0.45)', 0.7, 6);
    crater('k1');
    crater('k2');
  } else if (p.kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.72, r * 0.7, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,180,230,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.1); ctx.lineTo(r * 0.1, r * 0.35); ctx.lineTo(r * 0.6, r * 0.1);
    ctx.stroke();
    crater('k1');
    crater('k2');
  } else if (p.kind === 'gas') {
    band('b1', 'rgba(255,255,255,0.4)', 0.05, 9);
    band('b2', 'rgba(60,20,90,0.45)', 0.3, 8);
    band('b3', 'rgba(255,255,255,0.35)', 0.55, 7);
    band('b4', 'rgba(60,20,90,0.4)', 0.8, 8);
    ctx.fillStyle = 'rgba(255,120,80,0.75)';
    ctx.beginPath();
    ctx.ellipse(r * 0.25, r * 0.3, r * 0.28, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'moon') {
    crater('k1'); crater('k2'); crater('k3'); crater('k4');
  } else if (p.kind === 'volcanic') {
    blob('v1', 'rgba(0,0,0,0.35)', 0.9);
    ctx.strokeStyle = 'rgba(255,120,40,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.2); ctx.lineTo(-r * 0.1, r * 0.1); ctx.lineTo(r * 0.4, -r * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.1, r * 0.55); ctx.lineTo(r * 0.5, r * 0.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,180,60,0.9)';
    ctx.beginPath(); ctx.arc(-r * 0.1, r * 0.1, r * 0.12, 0, Math.PI * 2); ctx.fill();
  } else if (p.kind === 'ocean') {
    band('w1', 'rgba(180,230,255,0.7)', 0.25, 5, 0.8);
    band('w2', 'rgba(180,230,255,0.6)', 0.6, 4, 0.7);
    blob('i1', '#2a9c46', 0.9);
    blob('i2', '#1f7a33', 0.9);
  } else { // rock
    crater('k1'); crater('k2'); crater('k3');
    blob('d1', 'rgba(0,0,0,0.25)', 0.8);
  }
}

function paintAsteroids(ctx, world) {
  for (const a of world.asteroids) {
    if (a.mined) continue;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot + world.time * a.spin * 0.2);
    ctx.fillStyle = '#8d7d6b';
    ctx.strokeStyle = '#5d5347';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const rr = a.radius * (0.8 + 0.25 * Math.sin(i * 2.7 + a.rot));
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,150,0.5)';
    ctx.beginPath(); ctx.arc(-a.radius * 0.3, -a.radius * 0.2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function paintArtifacts(ctx, world) {
  for (const a of world.artifacts) {
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 2.5);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.fillStyle = a.scanned ? '#7dffa8' : `rgba(127,255,212,${pulse})`;
    ctx.fillRect(-7, -22, 14, 44);
    ctx.strokeStyle = a.scanned ? '#7dffa8' : '#7fffd4';
    ctx.lineWidth = 2;
    ctx.strokeRect(-7, -22, 14, 44);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(a.scanned ? '✓ ' + a.name : a.name + ' ?', 0, -30);
    ctx.textAlign = 'left';
    ctx.restore();
  }
  const m = world.meridian;
  if (m && m.revealed) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = m.scanned ? '#7dffa8' : '#ffd75e';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -12, 52, 24);
    ctx.fillStyle = 'rgba(255,215,94,0.25)';
    ctx.fillRect(-26, -12, 52, 24);
    ctx.fillStyle = m.scanned ? '#7dffa8' : '#ffd75e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.scanned ? '✓ Meridian' : 'MERIDIAN', 0, -22);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function paintDrones(ctx, world) {
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    // red menace glow
    const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, 34);
    g.addColorStop(0, 'rgba(255,60,50,0.35)');
    g.addColorStop(1, 'rgba(255,60,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
    ctx.scale(1.5, 1.5);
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
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(d.x - 20, d.y - 32, 40, 5);
    ctx.fillStyle = 'rgba(255,77,66,0.95)';
    ctx.fillRect(d.x - 20, d.y - 32, 40 * Math.max(0, d.hull / 30), 5);
    if (d.state === 'chase') {
      ctx.fillStyle = '#ff8a80';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PIRATE', d.x, d.y + 34);
      ctx.textAlign = 'left';
    }
  }
}

function paintShip(ctx, world) {
  const ship = world.ship;
  if (ship.docked) return;
  const speed = Math.hypot(ship.vx, ship.vy);
  // engine trail: a fading comet tail behind the nose
  if (speed > 20) {
    const bx = Math.cos(ship.angle);
    const by = Math.sin(ship.angle);
    for (let i = 0; i < 3; i++) {
      const tx = ship.x - bx * (26 + i * 22);
      const ty = ship.y - by * (26 + i * 22);
      const rr = 26 - i * 7;
      const gg = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr);
      gg.addColorStop(0, `rgba(255,180,80,${0.55 - i * 0.15})`);
      gg.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(tx, ty, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.6, 1.6);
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
  // scan ring
  if (ship.scanTarget && ship.scanProgress > 0) {
    const t = ship.scanTarget;
    const radius = t.radius !== undefined ? scanRange(world, t) : SCAN.artifactRadius;
    ctx.strokeStyle = 'rgba(127,255,212,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(t.x, t.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#7fffd4';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ship.scanProgress);
    ctx.stroke();
    ctx.fillStyle = '#7fffd4';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = t.name ? `SCANNING ${t.name.toUpperCase()} ${Math.floor(ship.scanProgress * 100)}%` : `SCANNING ${Math.floor(ship.scanProgress * 100)}%`;
    ctx.fillText(label, t.x, t.y + radius + 26);
    ctx.textAlign = 'left';
  }
  // mine ring
  if (ship.mineTarget && ship.mineProgress > 0) {
    const t = ship.mineTarget;
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ship.mineProgress);
    ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`MINING ${Math.floor(ship.mineProgress * 100)}%`, t.x, t.y + t.radius + 26);
    ctx.textAlign = 'left';
  }
  // low fuel warning
  if (ship.fuel < 25 && !ship.docked) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — find a station!', ship.x, ship.y - 40);
    ctx.textAlign = 'left';
  }
}
