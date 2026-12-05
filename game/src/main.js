// STARLIGHT ATLAS II — browser entry point.
// One file, one job: own the frame loop, the screens (title / play / win /
// lose), and the mapping from keyboard+mouse to world controls. The world
// itself lives in sim.js and stays DOM-free; this file only drives it.
'use strict';

import { createWorld, stepWorld, autopilotControls, DT, dockSellOre, dockRefuel, dockBuyUpgrade, undock } from './sim.js';
import { drawGame, dockMenuButtons, titleButtons, winButtons } from './render.js';
import { createInput, bindInput, keyDown, keyPressed, mouseClicked, mouseHeld, endFrameInput } from './input.js';
import { createAudio, unlockAudio, setMuted, setThrust, playScanBlip, playMineClink, playDock, playFlareAlarm, playExplosion, playLaser, playWin, playLose } from './audio.js';
import { sceneWorld } from './shots.js';
import { ECONOMY, UPGRADES } from './config.js';

const params = new URLSearchParams(window.location.search);
const shotId = params.has('shot') ? Number(params.get('shot')) : null;
const seedParam = params.has('seed') ? Number(params.get('seed')) : 20261204;
const autoParam = params.get('autopilot') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
if (shotId !== null) {
  // Screenshots want the canvas full-bleed: hide the help bar below it and
  // let the canvas use the whole viewport height instead of shrinking.
  const help = document.getElementById('help');
  if (help) help.style.display = 'none';
  canvas.style.maxHeight = '100vh';
}
const input = createInput();
bindInput(input, canvas);
const audio = createAudio();

let world;
let screen = 'title'; // title | play | win | lose
let paused = false;
let muted = false;
let lastFlareState = 'idle';
let lastDroneCount = 0;
let prevScan = false;
let prevMine = false;
let lastBoltCount = 0;

function newGame() {
  if (shotId !== null) {
    const scene = sceneWorld(shotId);
    world = scene.world;
    screen = scene.screen;
  } else {
    world = createWorld(seedParam);
    screen = 'title';
  }
  paused = false;
  lastFlareState = world.flare.state;
  lastDroneCount = world.drones.filter((d) => d.hull > 0).length;
  lastBoltCount = world.bolts.length;
  prevScan = false;
  prevMine = false;
}

function controlsFromInput() {
  return {
    turn: (keyDown(input, 'KeyA', 'ArrowLeft') ? -1 : 0) + (keyDown(input, 'KeyD', 'ArrowRight') ? 1 : 0),
    thrust: keyDown(input, 'KeyW', 'ArrowUp'),
    boost: keyDown(input, 'ShiftLeft', 'ShiftRight'),
    brake: keyDown(input, 'KeyS', 'ArrowDown'),
    scan: keyDown(input, 'Space'),
    interact: keyPressed(input, 'KeyE'),
    interactHeld: keyDown(input, 'KeyE'),
    fire: keyDown(input, 'KeyF') || mouseHeld(input),
  };
}

function hitButton(buttons, id) {
  const b = buttons.find((x) => x.id === id);
  return b && input.mouseX >= b.x && input.mouseX <= b.x + b.w
    && input.mouseY >= b.y && input.mouseY <= b.y + b.h;
}

function stepFrame() {
  const ui = { screen, paused, mouseX: input.mouseX, mouseY: input.mouseY };

  if (screen === 'title') {
    if (keyPressed(input, 'Enter', 'Space') || (mouseClicked(input) && hitButton(titleButtons(), 'launch'))) {
      unlockAudio(audio);
      screen = 'play';
    }
    drawGame(ctx, world, ui);
    endFrameInput(input);
    return;
  }

  if (screen === 'win' || screen === 'lose') {
    if (keyPressed(input, 'KeyR', 'Enter', 'Space') || (mouseClicked(input) && hitButton(winButtons(), 'again'))) {
      newGame();
    }
    drawGame(ctx, world, ui);
    endFrameInput(input);
    return;
  }

  // play screen
  if (keyPressed(input, 'KeyP', 'Escape')) paused = !paused;
  if (keyPressed(input, 'KeyM')) {
    muted = !muted;
    setMuted(audio, muted);
  }
  if (keyPressed(input, 'KeyR')) {
    newGame();
    screen = 'play';
    drawGame(ctx, world, ui);
    endFrameInput(input);
    return;
  }

  if (shotId !== null) {
    // deterministic scene: render the frozen frame, never step the world
    drawGame(ctx, world, ui);
    endFrameInput(input);
    return;
  }

  if (!paused) {
    const ctrl = autoParam ? autopilotControls(world) : controlsFromInput();

    // dock menu clicks (mouse) — the world stays frozen while docked except drones
    if (world.ship.docked && mouseClicked(input)) {
      const buttons = dockMenuButtons();
      if (hitButton(buttons, 'refuel')) dockRefuel(world);
      else if (hitButton(buttons, 'sell')) dockSellOre(world);
      else if (hitButton(buttons, 'undock')) undock(world);
      else {
        for (const up of UPGRADES) {
          if (hitButton(buttons, `buy:${up.id}`)) dockBuyUpgrade(world, up.id);
        }
      }
    }

    const wasDocked = !!world.ship.docked;
    const prevPhase = world.phase;
    const prevBolts = world.bolts.length;
    stepWorld(world, ctrl, DT);
    if (!wasDocked && world.ship.docked) playDock(audio);
    if (world.phase === 'win' && prevPhase !== 'win') {
      playWin(audio);
      screen = 'win';
    } else if (world.phase === 'lose' && prevPhase !== 'lose') {
      playLose(audio);
      screen = 'lose';
    }
    // one-shot sounds on state changes
    if (world.ship.scanTarget && !prevScan) playScanBlip(audio);
    if (world.ship.mineTarget && !prevMine) playMineClink(audio);
    if (world.flare.state === 'warn' && lastFlareState !== 'warn') playFlareAlarm(audio);
    const alive = world.drones.filter((d) => d.hull > 0).length;
    if (alive < lastDroneCount) playExplosion(audio);
    if (world.bolts.length > prevBolts) playLaser(audio);
    prevScan = !!world.ship.scanTarget;
    prevMine = !!world.ship.mineTarget;
    lastFlareState = world.flare.state;
    lastDroneCount = alive;
    lastBoltCount = world.bolts.length;
    setThrust(audio, ctrl.thrust && !world.ship.docked);
  } else {
    setThrust(audio, false);
  }

  drawGame(ctx, world, ui);
  endFrameInput(input);
}

newGame();
if (shotId !== null) {
  // screenshots: one settled frame is enough; keep painting so fonts settle
  stepFrame();
  requestAnimationFrame(() => stepFrame());
} else {
  let acc = 0;
  let last = performance.now();
  const loop = (now) => {
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= DT * 1000) {
      stepFrame();
      acc -= DT * 1000;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
