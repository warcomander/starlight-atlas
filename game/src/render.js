// STARLIGHT ATLAS II — canvas renderer.
// One file, one job: own the frame — clear, paint the sector, paint the
// HUD, then paint whichever full screen is active. The actual drawing lives
// in the focused painters (bg, bodies, actors, hud, screens); this file
// only decides the order and the camera. It reads the world and never
// changes it.
'use strict';

import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, CAMERA_ZOOM } from './config.js';
import { paintBackdrop, paintAnomaly } from './bg.js';
import { paintBodies } from './bodies.js';
import { paintActors } from './actors.js';
import { paintHud } from './hud.js';
import { paintTitle, paintDockMenu, paintEndScreen } from './screens.js';

export { dockMenuButtons, titleButtons, winButtons } from './screens.js';

/**
 * Camera: follow the ship, clamped to the sector. Screenshot scenes may
 * set `world.shotZoom` for a closer frame; live play always uses the
 * configured zoom.
 */
export function cameraFor(world) {
  const zoom = world.shotZoom ?? CAMERA_ZOOM;
  const vw = VIEW_W / zoom;
  const vh = VIEW_H / zoom;
  let x = world.ship.x - vw / 2;
  let y = world.ship.y - vh / 2;
  x = Math.max(0, Math.min(WORLD_W - vw, x));
  y = Math.max(0, Math.min(WORLD_H - vh, y));
  return { x, y, zoom };
}

/**
 * Draw everything. `ui` carries screen state from main.js:
 * { screen: 'title'|'play'|'win'|'lose', paused, mouseX, mouseY }
 */
export function drawGame(ctx, world, ui) {
  const cam = cameraFor(world);
  ctx.fillStyle = '#04040f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  ctx.translate(-cam.x * cam.zoom, -cam.y * cam.zoom);
  ctx.scale(cam.zoom, cam.zoom);
  paintBackdrop(ctx, world, cam);
  paintAnomaly(ctx, world);
  paintBodies(ctx, world);
  paintActors(ctx, world);
  ctx.restore();

  paintHud(ctx, world, ui);

  if (ui.screen === 'title') paintTitle(ctx, world, ui);
  if (world.ship.docked && ui.screen === 'play') paintDockMenu(ctx, world, ui);
  if (ui.screen === 'win') paintEndScreen(ctx, world, ui, true);
  if (ui.screen === 'lose') paintEndScreen(ctx, world, ui, false);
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
