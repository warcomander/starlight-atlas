// STARLIGHT ATLAS II — the bodies of the sector.
// One file, one job: draw everything anchored in world space — stars with
// their planets (each kind with its own readable surface), stations,
// asteroids, artifacts, derelict wrecks, and the lost ship Meridian.
// It reads the world and never changes it.
'use strict';

import { SYSTEMS } from './config.js';
import { systemCharted } from './sector.js';
import { hashName } from './util.js';

/** Everything anchored in world space, in draw order. */
export function paintBodies(ctx, world) {
  paintSystems(ctx, world);
  paintAsteroids(ctx, world);
  paintArtifacts(ctx, world);
  paintDerelicts(ctx, world);
  paintMeridian(ctx, world);
}

function paintSystems(ctx, world) {
  for (const sys of SYSTEMS) {
    // star glow + core + cross flare
    const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, 150);
    g.addColorStop(0, sys.color);
    g.addColorStop(0.25, sys.color + '55');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sys.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sys.x - 52, sys.y); ctx.lineTo(sys.x + 52, sys.y);
    ctx.moveTo(sys.x, sys.y - 52); ctx.lineTo(sys.x, sys.y + 52);
    ctx.stroke();
    ctx.fillStyle = sys.color;
    ctx.beginPath();
    ctx.arc(sys.x, sys.y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(sys.x - 7, sys.y - 7, 9, 0, Math.PI * 2);
    ctx.fill();
    // orbit rings + name
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 1.5;
    for (const p of world.planets.filter((q) => q.systemId === sys.id)) {
      ctx.beginPath();
      ctx.arc(sys.x, sys.y, Math.hypot(p.x - sys.x, p.y - sys.y), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = systemCharted(world, sys.id) ? '#7dffa8' : '#dfe6ff';
    ctx.textAlign = 'center';
    ctx.fillText(`${sys.name}${systemCharted(world, sys.id) ? ' ✓' : ''}`, sys.x, sys.y + 70);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(190,200,230,0.85)';
    ctx.fillText(sys.blurb, sys.x, sys.y + 92);
    ctx.textAlign = 'left';
  }
  for (const p of world.planets) paintPlanet(ctx, p);
  for (const st of world.stations) {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(-30, -13, 60, 26);
    ctx.fillStyle = 'rgba(255,215,94,0.28)';
    ctx.fillRect(-30, -13, 60, 26);
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(-37, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(37, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.name, 0, -28);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`ore ${st.price.toFixed(2)}x`, 0, 34);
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
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
  ctx.stroke();
  if (p.kind === 'gas') {
    ctx.strokeStyle = 'rgba(220,200,255,0.8)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.55, r * 0.34, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.scanned) {
    ctx.strokeStyle = '#7dffa8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7dffa8';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ ' + p.name, 0, -r - 18);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = '#dfe6ff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name + ' ?', 0, -r - 18);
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
  } else if (p.kind === 'metal') {
    band('m1', 'rgba(255,215,94,0.5)', 0.15, 5);
    band('m2', 'rgba(255,215,94,0.4)', 0.5, 4);
    crater('k1');
    crater('k2');
    blob('g1', 'rgba(255,215,94,0.55)', 0.8);
  } else if (p.kind === 'shadow') {
    ctx.fillStyle = 'rgba(122,92,255,0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    band('s1', 'rgba(255,95,208,0.6)', 0.3, 4, 0.8);
    band('s2', 'rgba(255,95,208,0.5)', 0.65, 3, 0.7);
    crater('k1');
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
    // ore glint halo so belts read as treasure, not debris
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, a.radius + 8);
    g.addColorStop(0, 'rgba(255,220,150,0.22)');
    g.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, a.radius + 8, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = 'rgba(255,220,150,0.6)';
    ctx.beginPath(); ctx.arc(-a.radius * 0.3, -a.radius * 0.2, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function paintArtifacts(ctx, world) {
  for (const a of world.artifacts) {
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 2.5);
    ctx.save();
    ctx.translate(a.x, a.y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
    glow.addColorStop(0, `rgba(127,255,212,${0.25 * pulse})`);
    glow.addColorStop(1, 'rgba(127,255,212,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = a.scanned ? '#7dffa8' : `rgba(127,255,212,${pulse})`;
    ctx.fillRect(-8, -26, 16, 52);
    ctx.strokeStyle = a.scanned ? '#7dffa8' : '#7fffd4';
    ctx.lineWidth = 2;
    ctx.strokeRect(-8, -26, 16, 52);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(a.scanned ? '✓ ' + a.name : a.name + ' ?', 0, -36);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function paintDerelicts(ctx, world) {
  for (const w of world.derelicts) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(0.5);
    ctx.strokeStyle = w.salvaged ? '#5a6a7a' : '#7df3ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(-34, -12, 68, 24);
    ctx.fillStyle = w.salvaged ? 'rgba(90,106,122,0.25)' : 'rgba(125,243,255,0.2)';
    ctx.fillRect(-34, -12, 68, 24);
    // broken spine + torn panels
    ctx.strokeStyle = w.salvaged ? '#5a6a7a' : '#bfe9ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, -12); ctx.lineTo(-10, 6); ctx.lineTo(12, -8); ctx.lineTo(34, 10);
    ctx.stroke();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = w.salvaged ? '#8fa3c8' : '#7df3ff';
    ctx.fillText(w.salvaged ? `✓ ${w.name} — stripped` : `${w.name} — SALVAGE (E)`, 0, -24);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function paintMeridian(ctx, world) {
  const m = world.meridian;
  if (!m || !m.revealed) return;
  ctx.save();
  ctx.translate(m.x, m.y);
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 2);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 70);
  glow.addColorStop(0, `rgba(255,215,94,${0.28 * pulse})`);
  glow.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = m.scanned ? '#7dffa8' : '#ffd75e';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-30, -14, 60, 28);
  ctx.fillStyle = 'rgba(255,215,94,0.28)';
  ctx.fillRect(-30, -14, 60, 28);
  ctx.fillStyle = m.scanned ? '#7dffa8' : '#ffd75e';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(m.scanned ? '✓ Meridian' : 'MERIDIAN', 0, -26);
  ctx.textAlign = 'left';
  ctx.restore();
}
