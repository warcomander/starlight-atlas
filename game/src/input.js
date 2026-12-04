// STARLIGHT ATLAS — keyboard and mouse input.
// One file, one job: turn raw browser events into a plain input state the
// world and the renderer read. No game logic lives here.
'use strict';

/** Fresh input state: keys held, keys just pressed, mouse position/click. */
export function createInput() {
  return {
    keys: new Set(), // codes currently held down
    pressed: new Set(), // codes pressed since the last consume
    mouseX: 0,
    mouseY: 0,
    mouseClicked: false, // a click since the last consume
    mouseDown: false,
  };
}

/** Wire a canvas element's events into `input`. Returns an unbind function. */
export function bindInput(input, canvas) {
  const onKeyDown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(e.code);
    input.keys.add(e.code);
  };
  const onKeyUp = (e) => input.keys.delete(e.code);
  const onBlur = () => {
    input.keys.clear();
    input.mouseDown = false;
  };
  const onMouseMove = (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
  };
  const onMouseDown = (e) => {
    onMouseMove(e);
    input.mouseDown = true;
    input.mouseClicked = true;
  };
  const onMouseUp = () => {
    input.mouseDown = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
  };
}

/** True while a key (or any of the given codes) is held. */
export function keyDown(input, ...codes) {
  return codes.some((c) => input.keys.has(c));
}

/** True if a key was pressed since the last consume; consumes it. */
export function keyPressed(input, ...codes) {
  for (const c of codes) {
    if (input.pressed.has(c)) {
      input.pressed.delete(c);
      return true;
    }
  }
  return false;
}

/** True if the mouse was clicked since the last consume; consumes it. */
export function mouseClicked(input) {
  if (!input.mouseClicked) return false;
  input.mouseClicked = false;
  return true;
}

/** Clear all edge-triggered state (call once per frame after reading). */
export function endFrameInput(input) {
  input.pressed.clear();
  input.mouseClicked = false;
}
