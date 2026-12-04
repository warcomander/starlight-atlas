// STARLIGHT ATLAS — full screens.
// One file, one job: the screens that cover the whole canvas — the title
// screen, the docked station menu, and the win/lose end screens — plus the
// button layouts main.js hit-tests against. The end screens stay
// translucent on purpose: the charted sector behind them is part of the
// victory.
'use strict';

import { VIEW_W, VIEW_H, ECONOMY, UPGRADES } from './config.js';
import { chartedCount } from './sector.js';
import { roundRect } from './drawutil.js';

// --- button layouts (shared by draw + hit-test) ------------------------------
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

// --- screens -------------------------------------------------------------------
export function paintTitle(ctx, world, ui) {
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
  ctx.fillText('7 systems · 8 planets · 2 artifacts · 4 pirate drones · solar-flare arena', VIEW_W / 2, 392);
  ctx.fillText('W thrust · A/D turn · S brake · Shift boost · SPACE scan · E dock / mine · P pause · M mute', VIEW_W / 2, 420);
  ctx.fillText('Fuel is life. Solar flares hurt pirates three times more than you — lure them in.', VIEW_W / 2, 446);
  ctx.fillText('Ore sells best at Illyra Iceworks (1.25×). Docking repairs your hull for free.', VIEW_W / 2, 472);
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

export function paintDockMenu(ctx, world, ui) {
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
  ctx.fillText(`Atlas ${chartedCount(world)}/7  ·  Artifacts ${world.artifacts.filter((a) => a.scanned).length}/2`, VIEW_W / 2, 246);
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

export function paintEndScreen(ctx, world, ui, won) {
  ctx.fillStyle = won ? 'rgba(4,20,10,0.55)' : 'rgba(24,4,4,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  if (won) {
    const s = world.winStats;
    ctx.fillStyle = '#7dffa8';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('SECTOR CHARTED', VIEW_W / 2, 190);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('Meridian found — the Lost Sector is mapped!', VIEW_W / 2, 236);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`Time ${s.time}s   ·   Planets ${s.planets}/8   ·   Systems ${s.systems}/7`, VIEW_W / 2, 302);
    ctx.fillText(`Credits ${s.credits} cr   ·   Hull ${s.hull}   ·   Score ${s.score}`, VIEW_W / 2, 338);
    ctx.fillStyle = '#7fffd4';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Artifacts 2/2   ·   Drones down ${world.stats.dronesDestroyed}   ·   Ore mined ${world.stats.asteroidsMined}`, VIEW_W / 2, 376);
  } else {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('MISSION LOST', VIEW_W / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(world.loseReason, VIEW_W / 2, 240);
    ctx.fillStyle = '#bcd';
    ctx.fillText(`Atlas ${chartedCount(world)}/7  ·  Planets ${world.stats.planetsScanned}/8  ·  Time ${Math.floor(world.time)}s`, VIEW_W / 2, 300);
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
