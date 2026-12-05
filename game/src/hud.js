// STARLIGHT ATLAS II — the HUD.
// One file, one job: every number the player reads — atlas progress, fuel
// and hull, credits and ore, the discovery log, the objective line, the
// minimap, and the threat readout. Panels are near-opaque so the text
// never drowns in the sector behind it. No game logic lives here.
'use strict';

import { SYSTEMS, VIEW_W, VIEW_H, UPGRADES, WORLD_W, WORLD_H } from './config.js';
import { chartedCount, objectiveLine, systemCharted } from './sector.js';
import { distBetween } from './util.js';

const PANEL = 'rgba(4,8,24,0.88)';
const EDGE = 'rgba(127,180,255,0.35)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

/** The whole HUD, in screen space. */
export function paintHud(ctx, world, ui) {
  const ship = world.ship;
  const mapped = chartedCount(world);

  // --- left: the atlas -------------------------------------------------------
  panel(ctx, 14, 12, 218, 262);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`ATLAS ${mapped}/9`, 28, 40);
  ctx.font = '15px system-ui, sans-serif';
  let y = 64;
  for (const sys of SYSTEMS) {
    const done = systemCharted(world, sys.id);
    ctx.fillStyle = done ? '#7dffa8' : '#dfe6ff';
    ctx.fillText(`${done ? '✓' : '·'} ${sys.name}`, 28, y);
    y += 22;
  }
  ctx.fillStyle = '#7fffd4';
  ctx.fillText(`◆ Artifacts ${world.artifacts.filter((a) => a.scanned).length}/3`, 28, y + 2);
  const mer = world.meridian;
  ctx.fillStyle = mer && mer.revealed ? '#ffd75e' : '#8fa3c8';
  ctx.fillText(mer && mer.scanned ? '★ Meridian found' : mer && mer.revealed ? '★ Meridian located' : '★ Meridian ???', 28, y + 24);
  ctx.fillStyle = '#ff8a80';
  ctx.fillText(`☠ Drones down ${world.stats.dronesDestroyed}`, 28, y + 46);
  ctx.fillStyle = '#bcd';
  ctx.fillText(`◷ ${fmtTime(world.time)} · ore mined ${world.stats.asteroidsMined}`, 28, y + 68);

  // --- right top: ship status --------------------------------------------------
  panel(ctx, VIEW_W - 232, 12, 218, 128);
  bar(ctx, VIEW_W - 218, 34, 190, 16, ship.fuel / ship.fuelMax, '#38bdf8', `FUEL ${Math.floor(ship.fuel)} / ${ship.fuelMax}`);
  bar(ctx, VIEW_W - 218, 66, 190, 16, ship.hull / 100, '#4ade80', `HULL ${Math.floor(ship.hull)} / 100`);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`◆ ${Math.floor(ship.credits)} cr   ⬢ ${ship.ore} ore`, VIEW_W - 218, 108);
  ctx.fillStyle = ship.upgrades.has('laser') ? '#38e1ff' : '#8fa3c8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(ship.upgrades.has('laser') ? 'LASER Mk.II — F / click to fire' : 'LASER — F / click to fire', VIEW_W - 218, 130);

  // --- right middle: discovery log ----------------------------------------------
  panel(ctx, VIEW_W - 232, 152, 218, 158);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', VIEW_W - 218, 176);
  ctx.font = '13.5px system-ui, sans-serif';
  let ly = 198;
  const lines = world.log.length ? world.log : ['— No discoveries yet —'];
  for (const line of lines.slice(-6)) {
    ctx.fillStyle = line.startsWith('✓') || line.startsWith('★') ? '#7dffa8'
      : line.startsWith('☠') ? '#ff8a80'
      : line.startsWith('⚠') || line.startsWith('☀') ? '#ffb450' : '#c9d6f2';
    ctx.fillText(trunc(line, 34), VIEW_W - 218, ly);
    ly += 19;
  }

  // --- bottom centre: objective + context prompt ----------------------------------
  const obj = objectiveLine(world);
  ctx.font = 'bold 18px system-ui, sans-serif';
  const ow = ctx.measureText(obj).width + 32;
  panel(ctx, (VIEW_W - ow) / 2, VIEW_H - 78, ow, 38);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(obj, VIEW_W / 2, VIEW_H - 52);
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#8fa3c8';
  ctx.textAlign = 'center';
  ctx.fillText('W thrust · A/D turn · S brake · Shift boost · SPACE scan · E dock / mine / salvage · F fire laser · M mute · P pause', VIEW_W / 2, VIEW_H - 12);
  ctx.textAlign = 'left';

  // --- banner -----------------------------------------------------------------------
  if (world.banner.text && world.time < world.banner.until) {
    ctx.font = 'bold 24px system-ui, sans-serif';
    const bw = ctx.measureText(world.banner.text).width + 36;
    panel(ctx, (VIEW_W - bw) / 2, 96, bw, 44);
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(world.banner.text, VIEW_W / 2, 126);
    ctx.textAlign = 'left';
  }

  // --- minimap -------------------------------------------------------------------------
  const mw = 178;
  const mh = 116;
  const mx = VIEW_W - mw - 14;
  const my = VIEW_H - mh - 14;
  panel(ctx, mx, my, mw, mh);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('SECTOR VEYRA', mx + 8, my + 15);
  const sx = (mw - 16) / WORLD_W;
  const sy = (mh - 26) / WORLD_H;
  for (const sys of SYSTEMS) {
    ctx.fillStyle = systemCharted(world, sys.id) ? '#7dffa8' : sys.color;
    ctx.beginPath();
    ctx.arc(mx + 8 + sys.x * sx, my + 20 + sys.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of world.drones) {
    if (d.hull <= 0) continue;
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(mx + 8 + d.x * sx, my + 20 + d.y * sy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // threat readout under the minimap title
  const near = world.drones.filter((d) => d.hull > 0
    && distBetween(d.x, d.y, ship.x, ship.y) < 400).length;
  ctx.fillStyle = near > 0 ? '#ff8a80' : '#7dffa8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(near > 0 ? `⚠ ${near} PIRATE${near > 1 ? 'S' : ''} NEAR` : '✓ SKY CLEAR', mx + 8, my + mh - 8);
  // the ship, ringed
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx + 8 + ship.x * sx, my + 20 + ship.y * sy, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(mx + 8 + ship.x * sx, my + 20 + ship.y * sy, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 4, y + h - 4);
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function trunc(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
