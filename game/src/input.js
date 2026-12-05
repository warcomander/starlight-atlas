// STARLIGHT ATLAS II — keyboard and mouse input.
// One file, one job: turn DOM events into a plain input state the game
// loop reads once per frame. No game logic lives here.
'use strict';

/** Fresh input state: held keys, pressed-this-frame keys, mouse. */
export function createInput() {
  return {
    down: new Set(),
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mousePressed: false,
  };
}

/** Attach listeners to the window and the canvas. */
export function bindInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    input.down.add(e.code);
  });
  window.addEventListener('keyup', (e) => input.down.delete(e.code));
  window.addEventListener('blur', () => {
    input.down.clear();
    input.mouseDown = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    input.mouseY = ((e.clientY - r.top) / r.height) * 720;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    input.mousePressed = true;
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    input.mouseY = ((e.clientY - r.top) / r.height) * 720;
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
}

/** Is any of these codes held down right now? */
export function keyDown(input, ...codes) {
  return codes.some((c) => input.down.has(c));
}

/** Was any of these codes pressed since the last frame? */
export function keyPressed(input, ...codes) {
  return codes.some((c) => input.pressed.has(c));
}

/** Was the mouse clicked since the last frame? */
export function mouseClicked(input) {
  return input.mousePressed;
}

/** Was the mouse button held since the last frame? */
export function mouseHeld(input) {
  return input.mouseDown;
}

/** Clear the pressed-this-frame sets; call once per frame, after stepping. */
export function endFrameInput(input) {
  input.pressed.clear();
  input.mousePressed = false;
}
