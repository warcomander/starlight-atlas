// STARLIGHT ATLAS — canvas drawing helpers.
// One file, one job: the small shapes every painter reuses — rounded
// panels and resource bars. No game logic here, only pixels.
'use strict';

/** A rounded-rectangle path, ready to fill or stroke. */
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A horizontal bar: background track plus a filled fraction of it. */
export function bar(ctx, x, y, w, h, frac, fill, bg = 'rgba(255,255,255,0.14)') {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}

/** A dark glass panel with a thin cyan edge — the HUD's shared look. */
export function panel(ctx, x, y, w, h, r = 10) {
  ctx.fillStyle = 'rgba(4,6,20,0.85)';
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
