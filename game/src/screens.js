// STARLIGHT ATLAS II — full screens: title, dock menu, end screens.
// One file, one job: everything that covers the game — the title screen
// with the mission and the controls, the station menu with its working
// buttons, and the win/lose screens with the run stats. The button lists
// are exported so main.js can hit-test mouse clicks.
'use strict';

import { VIEW_W, VIEW_H, UPGRADES } from './config.js';
import { chartedCount } from './sector.js';

export function titleButtons() {
  return [{ id: 'launch', x: VIEW_W / 2 - 130, y: 470, w: 260, h: 56 }];
}

export function winButtons() {
  return [{ id: 'again', x: VIEW_W / 2 - 130, y: 520, w: 260, h: 56 }];
}

/** The dock menu buttons, laid out fresh on every call (same geometry). */
export function dockMenuButtons() {
  const x = VIEW_W / 2 - 190;
  const buttons = [
    { id: 'refuel', x, y: 268, w: 380, h: 44 },
    { id: 'sell', x, y: 320, w: 380, h: 44 },
  ];
  let y = 372;
  for (const up of UPGRADES) {
    buttons.push({ id: `buy:${up.id}`, x, y, w: 380, h: 40 });
    y += 48;
  }
  buttons.push({ id: 'undock', x, y: y + 4, w: 380, h: 48 });
  return buttons;
}

function button(ctx, b, label, enabled, accent) {
  ctx.fillStyle = enabled ? (accent || 'rgba(56,189,248,0.85)') : 'rgba(90,106,138,0.4)';
  ctx.strokeStyle = enabled ? '#bfe9ff' : '#5a6a7a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = enabled ? '#04101f' : '#c9d6f2';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 6);
  ctx.textAlign = 'left';
}

export function paintTitle(ctx, world, ui) {
  ctx.fillStyle = 'rgba(2,2,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STARLIGHT ATLAS II', VIEW_W / 2, 150);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Chart the Void Sector', VIEW_W / 2, 190);
  ctx.fillStyle = '#dfe6ff';
  ctx.font = '17px system-ui, sans-serif';
  const lines = [
    '9 systems · 12 planets · 4 stations · 5 upgrades · 3 artifacts',
    '6 pirate drones · laser combat · salvage · solar-flare arena',
    'Scan every world, find the artifacts, bring the lost ship Meridian home.',
  ];
  let y = 240;
  for (const line of lines) {
    ctx.fillText(line, VIEW_W / 2, y);
    y += 28;
  }
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('W thrust · A/D turn · S brake · Shift boost · SPACE scan · E dock / mine / salvage · F fire laser', VIEW_W / 2, y + 18);
  ctx.fillText('Fuel is life. Ore is money — Voss Foundry pays 1.4x. Flares burn pirates 3x faster than you.', VIEW_W / 2, y + 44);
  const b = titleButtons()[0];
  const hover = ui.mouseX >= b.x && ui.mouseX <= b.x + b.w && ui.mouseY >= b.y && ui.mouseY <= b.y + b.h;
  button(ctx, b, '▶  LAUNCH  (Enter)', true, hover ? '#4dd8ff' : undefined);
  ctx.textAlign = 'left';
}

export function paintDockMenu(ctx, world, ui) {
  const ship = world.ship;
  const st = world.stations.find((s) => s.id === ship.docked);
  if (!st) return;
  ctx.fillStyle = 'rgba(2,2,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = VIEW_W / 2 - 190;
  ctx.fillStyle = 'rgba(4,8,24,0.95)';
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 16, 108, 412, 512, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(st.name, VIEW_W / 2, 152);
  ctx.fillStyle = '#dfe6ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Hull repaired to 100 · Ore price ${st.price.toFixed(2)}x`, VIEW_W / 2, 182);
  ctx.fillText(`Credits ${Math.floor(ship.credits)} cr · Ore ${ship.ore} · Fuel ${Math.floor(ship.fuel)}/${ship.fuelMax}`, VIEW_W / 2, 206);
  ctx.fillText(`Atlas ${chartedCount(world)}/9 · Artifacts ${world.artifacts.filter((a) => a.scanned).length}/3`, VIEW_W / 2, 230);
  const buttons = dockMenuButtons();
  const hover = (id) => {
    const b = buttons.find((v) => v.id === id);
    return b && ui.mouseX >= b.x && ui.mouseX <= b.x + b.w && ui.mouseY >= b.y && ui.mouseY <= b.y + b.h;
  };
  button(ctx, buttons[0], `Refuel — 10 cr / 25 fuel ${ship.fuel >= ship.fuelMax ? '(FULL)' : ''}`, ship.fuel < ship.fuelMax && ship.credits >= 10, hover('refuel') ? '#4dd8ff' : undefined);
  button(ctx, buttons[1], `Sell ore — +${Math.floor(ship.ore * st.price)} cr`, ship.ore > 0, hover('sell') ? '#4dd8ff' : undefined);
  for (const up of UPGRADES) {
    const b = buttons.find((v) => v.id === `buy:${up.id}`);
    const owned = ship.upgrades.has(up.id);
    button(ctx, b, owned ? `${up.name} — OWNED` : `${up.name} — ${up.cost} cr`, !owned && ship.credits >= up.cost, hover(`buy:${up.id}`) ? '#4dd8ff' : undefined);
  }
  const undock = buttons[buttons.length - 1];
  button(ctx, undock, 'Undock  (E)', true, hover('undock') ? '#ffd75e' : '#ffd75e');
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('E — Undock', VIEW_W / 2, 640);
  ctx.textAlign = 'left';
}

export function paintEndScreen(ctx, world, ui, won) {
  ctx.fillStyle = won ? 'rgba(2,20,10,0.62)' : 'rgba(24,2,2,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dffa8' : '#ff8a80';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(won ? 'SECTOR CHARTED' : 'MISSION LOST', VIEW_W / 2, 210);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(won ? 'Meridian found — the Lost Sector is mapped!' : world.loseReason || '', VIEW_W / 2, 252);
  if (won && world.winStats) {
    const s = world.winStats;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`Time ${s.time}s  ·  Planets ${s.planets}/12  ·  Systems ${s.systems}/9  ·  Credits ${s.credits} cr  ·  Hull ${s.hull}  ·  Score ${s.score}`, VIEW_W / 2, 306);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Artifacts 3/3  ·  Drones down ${world.stats.dronesDestroyed}  ·  Ore mined ${world.stats.asteroidsMined}  ·  Salvaged ${world.stats.salvaged}`, VIEW_W / 2, 338);
  }
  ctx.fillStyle = '#bcd';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('STARLIGHT ATLAS II — Chart the Void Sector', VIEW_W / 2, 380);
  const b = winButtons()[0];
  const hover = ui.mouseX >= b.x && ui.mouseX <= b.x + b.w && ui.mouseY >= b.y && ui.mouseY <= b.y + b.h;
  button(ctx, b, 'PLAY AGAIN  (R)', true, hover ? '#4dd8ff' : undefined);
  ctx.textAlign = 'left';
}
