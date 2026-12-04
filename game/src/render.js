// STARLIGHT ATLAS — canvas renderer.
// One file, one job: draw the sector, the ship, and the HUD. It reads the
// world and never changes it. All art is procedural: layered nebula, parallax
// starfield, planets with distinct silhouettes and colours.
'use strict';

import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, CAMERA_ZOOM, SYSTEMS, SHIP, SCAN, ECONOMY, FLARE, UPGRADES } from './config.js';
import { makeRng, randRange } from './random.js';
import { systemsMappedCount, isSystemMapped, currentObjective, scanRadiusFor } from './world.js';

// --- background: one seeded starfield + nebula, drawn every frame ----------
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

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg = 'rgba(255,255,255,0.14)') {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}

/** Camera: follow the ship, clamped to the sector. */
export function cameraFor(world) {
  const vw = VIEW_W / CAMERA_ZOOM;
  const vh = VIEW_H / CAMERA_ZOOM;
  let x = world.ship.x - vw / 2;
  let y = world.ship.y - vh / 2;
  x = Math.max(0, Math.min(WORLD_W - vw, x));
  y = Math.max(0, Math.min(WORLD_H - vh, y));
  return { x, y, zoom: CAMERA_ZOOM };
}

// --- dock menu + title buttons (shared layout for draw + hit-test) --------
export function dockMenuButtons() {
  const bw = 260;
  const bx = VIEW_W / 2 - bw / 2;
  let y = 268;
  const out = [
    { id: 'refuel', x: bx, y, w: bw, h: 40 },
    { id: 'sell', x: bx, y: y + 50, w: bw, h: 40 },
  ];
  y += 100;
  for (const up of UPGRADES) out.push({ id: `buy:${up.id}`, x: bx, y, w: bw, h: 40 }), (y += 50);
  out.push({ id: 'undock', x: bx, y: y + 6, w: bw, h: 44 });
  return out;
}

export function titleButtons() {
  return [{ id: 'launch', x: VIEW_W / 2 - 160, y: 520, w: 320, h: 56 }];
}

export function winButtons() {
  return [{ id: 'again', x: VIEW_W / 2 - 140, y: 528, w: 280, h: 52 }];
}

// --- main draw -------------------------------------------------------------
/**
 * Draw everything. `ui` carries screen state from main.js:
 * { screen: 'title'|'play'|'win'|'lose', paused, mouseX, mouseY, shotLabel }
 */
export function drawGame(ctx, world, ui) {
  const cam = cameraFor(world);
  ctx.fillStyle = '#04040f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // nebula + parallax stars, in world space
  ctx.save();
  ctx.translate(-cam.x * CAMERA_ZOOM, -cam.y * CAMERA_ZOOM);
  ctx.scale(CAMERA_ZOOM, CAMERA_ZOOM);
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

  // flare zone
  const fl = world.flare;
  if (fl.state !== 'idle' && fl.systemId) {
    const sys = SYSTEMS.find((s) => s.id === fl.systemId);
    const pulse = fl.state === 'warn' ? 0.25 + 0.2 * Math.sin(world.time * 10) : 0.4;
    ctx.strokeStyle = `rgba(255, 90, 60, ${pulse})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, FLARE.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (fl.state === 'active') {
      const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, FLARE.radius);
      g.addColorStop(0, 'rgba(255,120,50,0.16)');
      g.addColorStop(1, 'rgba(255,120,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sys.x - FLARE.radius, sys.y - FLARE.radius, FLARE.radius * 2, FLARE.radius * 2);
    }
  }

  drawSystems(ctx, world);
  drawAsteroids(ctx, world);
  drawArtifacts(ctx, world);
  drawDrones(ctx, world);
  drawShip(ctx, world);
  ctx.restore();

  drawHud(ctx, world, ui);

  if (ui.screen === 'title') drawTitle(ctx, world, ui);
  if (world.ship.docked && ui.screen === 'play') drawDockMenu(ctx, world, ui);
  if (ui.screen === 'win') drawEndScreen(ctx, world, ui, true);
  if (ui.screen === 'lose') drawEndScreen(ctx, world, ui, false);
  if (ui.paused && ui.screen === 'play') {
    ctx.fillStyle = 'rgba(2,2,12,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 8);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#bcd';
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 24);
    ctx.textAlign = 'left';
  }
}

function drawSystems(ctx, world) {
  for (const sys of SYSTEMS) {
    // star glow
    const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, 110);
    g.addColorStop(0, sys.color);
    g.addColorStop(0.25, sys.color + '55');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, 110, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = isSystemMapped(world, sys.id) ? '#7dffa8' : '#dfe6ff';
    ctx.textAlign = 'center';
    ctx.fillText(`${sys.name}${isSystemMapped(world, sys.id) ? ' ✓' : ''}`, sys.x, sys.y + 58);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(190,200,230,0.75)';
    ctx.fillText(sys.blurb, sys.x, sys.y + 78);
    ctx.textAlign = 'left';
  }
  // planets
  for (const p of world.planets) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const g = ctx.createRadialGradient(-p.radius * 0.3, -p.radius * 0.3, p.radius * 0.1, 0, 0, p.radius);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, p.color);
    g.addColorStop(1, '#0a0a18');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    // kind silhouette: gas giants get a ring, ice gets craters, ocean gets a wave band
    if (p.kind === 'gas') {
      ctx.strokeStyle = 'rgba(220,200,255,0.7)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.5, p.radius * 0.32, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'ice') {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(-12, 8, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(14, -10, 5, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'ocean') {
      ctx.strokeStyle = 'rgba(180,230,255,0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.62, 0.4, Math.PI - 0.6);
      ctx.stroke();
    } else if (p.kind === 'desert' || p.kind === 'volcanic') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.arc(8, 12, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-16, -6, 7, 0, Math.PI * 2); ctx.fill();
    }
    if (p.scanned) {
      ctx.strokeStyle = '#7dffa8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7dffa8';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓ ' + p.name, 0, -p.radius - 14);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = '#dfe6ff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.name + ' ?', 0, -p.radius - 14);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }
  // stations
  for (const st of world.stations) {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3;
    ctx.strokeRect(-24, -10, 48, 20);
    ctx.fillStyle = 'rgba(255,215,94,0.25)';
    ctx.fillRect(-24, -10, 48, 20);
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(-30, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.name, 0, -22);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function drawAsteroids(ctx, world) {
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

function drawArtifacts(ctx, world) {
  for (const a of world.artifacts) {
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 2.5);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.fillStyle = a.scanned ? '#7dffa8' : `rgba(127,255,212,${pulse})`;
    ctx.fillRect(-7, -22, 14, 44);
    ctx.strokeStyle = a.scanned ? '#7dffa8' : '#7fffd4';
    ctx.lineWidth = 2;
    ctx.strokeRect(-7, -22, 14, 44);
    ctx.font = 'bold 13px system-ui, sans-serif';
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
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.scanned ? '✓ Meridian' : 'MERIDIAN', 0, -20);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function drawDrones(ctx, world) {
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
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
    // hull pips
    ctx.fillStyle = 'rgba(255,77,66,0.9)';
    ctx.fillRect(d.x - 14, d.y - 24, 28 * Math.max(0, d.hull / 30), 3);
  }
}

function drawShip(ctx, world) {
  const ship = world.ship;
  if (ship.docked) return;
  // engine trail
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 20) {
    const tx = ship.x - Math.cos(ship.angle) * 18;
    const ty = ship.y - Math.sin(ship.angle) * 18;
    const g = ctx.createRadialGradient(tx, ty, 0, tx, ty, 34);
    g.addColorStop(0, 'rgba(255,180,80,0.7)');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tx, ty, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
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
  ctx.fillStyle = '#38e1ff';
  ctx.beginPath(); ctx.arc(2, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // scan ring
  if (ship.scanTarget && ship.scanProgress > 0) {
    const t = ship.scanTarget;
    const radius = t.radius !== undefined ? scanRadiusFor(world, t) : SCAN.artifactRadius;
    ctx.strokeStyle = 'rgba(127,255,212,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(t.x, t.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#7fffd4';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ship.scanProgress);
    ctx.stroke();
    ctx.fillStyle = '#7fffd4';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SCANNING ${Math.floor(ship.scanProgress * 100)}%`, t.x, t.y - radius - 12);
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
    ctx.fillText(`MINING ${Math.floor(ship.mineProgress * 100)}%`, t.x, t.y - t.radius - 14);
    ctx.textAlign = 'left';
  }
  // low fuel warning
  if (ship.fuel < 25 && !ship.docked) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — find a station!', ship.x, ship.y - 34);
    ctx.textAlign = 'left';
  }
}

// --- HUD -------------------------------------------------------------------
function drawHud(ctx, world, ui) {
  const ship = world.ship;
  const mapped = systemsMappedCount(world);
  // left: atlas panel
  ctx.fillStyle = 'rgba(4,6,20,0.72)';
  roundRect(ctx, 12, 12, 208, 218, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`ATLAS  ${mapped}/7`, 26, 38);
  ctx.font = '14px system-ui, sans-serif';
  let y = 62;
  for (const sys of SYSTEMS) {
    const done = isSystemMapped(world, sys.id);
    ctx.fillStyle = done ? '#7dffa8' : '#dfe6ff';
    ctx.fillText(`${done ? '✓' : '○'}  ${sys.name}`, 26, y);
    y += 22;
  }
  ctx.fillStyle = '#7fffd4';
  ctx.fillText(`◆ Artifacts ${world.artifacts.filter((a) => a.scanned).length}/2`, 26, y + 2);
  if (world.meridian && world.meridian.revealed) {
    ctx.fillStyle = '#ffd75e';
    ctx.fillText('★ Meridian located', 26, y + 24);
  }

  // right: fuel / hull / credits
  ctx.fillStyle = 'rgba(4,6,20,0.72)';
  roundRect(ctx, VIEW_W - 252, 12, 240, 108, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,255,0.45)';
  ctx.stroke();
  ctx.fillStyle = '#dfe6ff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`FUEL  ${Math.floor(ship.fuel)} / ${ship.fuelMax}`, VIEW_W - 238, 36);
  bar(ctx, VIEW_W - 238, 44, 212, 12, ship.fuel / ship.fuelMax, ship.fuel < 25 ? '#ff5a4e' : '#38bdf8');
  ctx.fillText(`HULL  ${Math.floor(ship.hull)} / 100`, VIEW_W - 238, 76);
  bar(ctx, VIEW_W - 238, 84, 212, 12, ship.hull / 100, ship.hull < 30 ? '#ff5a4e' : '#4ade80');
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`◈ ${Math.floor(ship.credits)} cr   ⬢ ${ship.ore} ore`, VIEW_W - 238, 110);

  // bottom: objective + context prompt
  const obj = currentObjective(world);
  ctx.font = 'bold 17px system-ui, sans-serif';
  const w = ctx.measureText(obj).width + 36;
  ctx.fillStyle = 'rgba(4,6,20,0.72)';
  roundRect(ctx, VIEW_W / 2 - w / 2, VIEW_H - 64, w, 40, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,255,0.45)';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(obj, VIEW_W / 2, VIEW_H - 38);
  ctx.textAlign = 'left';
  const prompt = contextPrompt(world);
  if (prompt) {
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#bcd';
    ctx.textAlign = 'center';
    ctx.fillText(prompt, VIEW_W / 2, VIEW_H - 76);
    ctx.textAlign = 'left';
  }

  // banner
  if (world.time < world.banner.until && world.banner.text) {
    ctx.font = 'bold 24px system-ui, sans-serif';
    const bw = ctx.measureText(world.banner.text).width + 44;
    ctx.fillStyle = 'rgba(4,6,20,0.78)';
    roundRect(ctx, VIEW_W / 2 - bw / 2, 92, bw, 46, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,94,0.6)';
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(world.banner.text, VIEW_W / 2, 122);
    ctx.textAlign = 'left';
  }

  drawMinimap(ctx, world);
}

function contextPrompt(world) {
  const ship = world.ship;
  if (ship.docked) return 'E — Undock';
  // nearest scannable
  for (const p of world.planets) {
    if (!p.scanned && Math.hypot(ship.x - p.x, ship.y - p.y) < scanRadiusFor(world, p)) {
      return 'SPACE — Scanning… hold to chart';
    }
  }
  for (const a of world.artifacts) {
    if (!a.scanned && Math.hypot(ship.x - a.x, ship.y - a.y) < SCAN.artifactRadius) {
      return 'SPACE — Scanning artifact…';
    }
  }
  if (world.meridian && world.meridian.revealed && !world.meridian.scanned
    && Math.hypot(ship.x - world.meridian.x, ship.y - world.meridian.y) < SCAN.meridianRadius) {
    return 'SPACE — Scanning Meridian…';
  }
  for (const a of world.asteroids) {
    if (!a.mined && Math.hypot(ship.x - a.x, ship.y - a.y) < ECONOMY.mineRadius) {
      return 'E — Hold to mine ore';
    }
  }
  for (const st of world.stations) {
    if (Math.hypot(ship.x - st.x, ship.y - st.y) < ECONOMY.dockRadius) {
      return `E — Dock at ${st.name}`;
    }
  }
  return 'W thrust · A/D turn · S brake · Shift boost · M mute · P pause';
}

function drawMinimap(ctx, world) {
  const mw = 220;
  const mh = 138;
  const mx = VIEW_W - mw - 12;
  const my = VIEW_H - mh - 12;
  const sx = mw / WORLD_W;
  const sy = mh / WORLD_H;
  ctx.fillStyle = 'rgba(4,6,20,0.72)';
  roundRect(ctx, mx, my, mw, mh, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,255,0.45)';
  ctx.stroke();
  for (const sys of SYSTEMS) {
    ctx.fillStyle = isSystemMapped(world, sys.id) ? '#7dffa8' : sys.color;
    ctx.beginPath();
    ctx.arc(mx + sys.x * sx, my + sys.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    ctx.fillStyle = '#ff4d42';
    ctx.fillRect(mx + d.x * sx - 2, my + d.y * sy - 2, 4, 4);
  }
  const fl = world.flare;
  if (fl.state !== 'idle' && fl.systemId) {
    const sys = SYSTEMS.find((s) => s.id === fl.systemId);
    ctx.strokeStyle = 'rgba(255,90,60,0.9)';
    ctx.beginPath();
    ctx.arc(mx + sys.x * sx, my + sys.y * sy, FLARE.radius * sx, 0, Math.PI * 2);
    ctx.stroke();
  }
  const ship = world.ship;
  if (!ship.docked) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(mx + ship.x * sx, my + ship.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38e1ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mx + ship.x * sx, my + ship.y * sy, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#bcd';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('SECTOR VEYRA', mx + 8, my + 14);
}

// --- screens -----------------------------------------------------------------
function drawTitle(ctx, world, ui) {
  ctx.fillStyle = 'rgba(2,2,12,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('STARLIGHT ATLAS', VIEW_W / 2, 180);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Chart the Lost Sector', VIEW_W / 2, 224);
  ctx.fillStyle = '#dfe6ff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('You are the cartographer of the KSV Lumen. Map all 7 systems of Sector Veyra,', VIEW_W / 2, 292);
  ctx.fillText('scan both ancient artifacts, and find the lost colony ship Meridian —', VIEW_W / 2, 318);
  ctx.fillText('before your fuel runs out.', VIEW_W / 2, 344);
  ctx.fillStyle = '#bcd';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('W thrust · A/D turn · S brake · Shift boost · SPACE scan · E dock / mine · P pause · M mute', VIEW_W / 2, 400);
  ctx.fillText('Fuel is life. Solar flares hurt pirates three times more than you — lure them in.', VIEW_W / 2, 426);
  ctx.fillText('Ore sells best at Illyra Iceworks (1.25×). Docking repairs your hull for free.', VIEW_W / 2, 452);
  const b = titleButtons()[0];
  const hover = ui.mouseX >= b.x && ui.mouseX <= b.x + b.w && ui.mouseY >= b.y && ui.mouseY <= b.y + b.h;
  ctx.fillStyle = hover ? '#38e1ff' : '#0e7490';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#04121a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('LAUNCH  ▶', VIEW_W / 2, b.y + 36);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('or press ENTER', VIEW_W / 2, b.y + 84);
  ctx.textAlign = 'left';
}

function drawDockMenu(ctx, world, ui) {
  const ship = world.ship;
  const st = world.stations.find((s) => s.id === ship.docked);
  ctx.fillStyle = 'rgba(2,2,12,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(6,10,28,0.96)';
  roundRect(ctx, VIEW_W / 2 - 220, 130, 440, 470, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,94,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(st ? st.name : 'Station', VIEW_W / 2, 172);
  ctx.fillStyle = '#dfe6ff';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Hull repaired to 100  ·  Ore price ${st ? st.price : 1}×`, VIEW_W / 2, 200);
  ctx.fillText(`Credits ${Math.floor(ship.credits)} cr  ·  Ore ${ship.ore}  ·  Fuel ${Math.floor(ship.fuel)}/${ship.fuelMax}`, VIEW_W / 2, 224);
  ctx.textAlign = 'left';
  const buttons = dockMenuButtons();
  const labels = {
    refuel: `Refuel — 10 cr / 25 fuel${ship.fuel >= ship.fuelMax ? ' (FULL)' : ''}`,
    sell: ship.ore > 0 ? `Sell ore — +${Math.round(ship.ore * (st ? st.price : 1))} cr` : 'Sell ore — hold empty',
  };
  for (const b of buttons) {
    const hover = ui.mouseX >= b.x && ui.mouseX <= b.x + b.w && ui.mouseY >= b.y && ui.mouseY <= b.y + b.h;
    let label = labels[b.id] || '';
    let disabled = false;
    if (b.id.startsWith('buy:')) {
      const up = UPGRADES.find((u) => `buy:${u.id}` === b.id);
      const owned = world.ship.upgrades.has(up.id);
      label = owned ? `${up.name} — OWNED` : `${up.name} — ${up.cost} cr`;
      disabled = owned || ship.credits < up.cost;
    }
    if (b.id === 'refuel') disabled = ship.fuel >= ship.fuelMax || ship.credits < ECONOMY.fuelPrice;
    if (b.id === 'sell') disabled = ship.ore <= 0;
    if (b.id === 'undock') label = 'Undock  (E)';
    ctx.fillStyle = disabled ? 'rgba(255,255,255,0.08)' : hover ? '#38e1ff' : 'rgba(56,189,248,0.25)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,212,255,0.4)';
    ctx.stroke();
    ctx.fillStyle = disabled ? '#778' : hover ? '#04121a' : '#e8f0ff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, b.x + b.w / 2, b.y + 25);
    ctx.textAlign = 'left';
  }
}

function drawEndScreen(ctx, world, ui, won) {
  ctx.fillStyle = won ? 'rgba(4,20,10,0.82)' : 'rgba(24,4,4,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  if (won) {
    const s = world.winStats;
    ctx.fillStyle = '#7dffa8';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('SECTOR CHARTED', VIEW_W / 2, 190);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Meridian found — the Lost Sector is mapped!', VIEW_W / 2, 234);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Time ${s.time}s   ·   Planets ${s.planets}/8   ·   Systems ${s.systems}/7`, VIEW_W / 2, 300);
    ctx.fillText(`Credits ${s.credits} cr   ·   Hull ${s.hull}   ·   Score ${s.score}`, VIEW_W / 2, 334);
  } else {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('MISSION LOST', VIEW_W / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(world.loseReason, VIEW_W / 2, 240);
    ctx.fillStyle = '#bcd';
    ctx.fillText(`Atlas ${systemsMappedCount(world)}/7  ·  Planets ${world.stats.planetsScanned}/8  ·  Time ${Math.floor(world.time)}s`, VIEW_W / 2, 300);
  }
  ctx.fillStyle = '#bcd';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('STARLIGHT ATLAS — Chart the Lost Sector', VIEW_W / 2, 470);
  const b = winButtons()[0];
  const hover = ui.mouseX >= b.x && ui.mouseX <= b.x + b.w && ui.mouseY >= b.y && ui.mouseY <= b.y + b.h;
  ctx.fillStyle = hover ? '#38e1ff' : '#0e7490';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#04121a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PLAY AGAIN  (R)', VIEW_W / 2, b.y + 33);
  ctx.textAlign = 'left';
}
