// Keyboard and pointer input: arrows / Z / X / Space / Enter on the keyboard, and the mouse on
// the canvas (move to aim, click to throw, hold to sweep). Coordinates are converted to the fixed
// 1280x720 logical frame so the layout never depends on the window's size.

import { VIEW } from './config.js';

const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

export function createInput(canvas) {
  const down = new Set();
  let pressed = [];
  const clicks = [];
  const pointer = { x: VIEW.width / 2, y: VIEW.height / 2, down: false, inside: false };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW.width / (rect.width || VIEW.width);
    const scaleY = VIEW.height / (rect.height || VIEW.height);
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  window.addEventListener('keydown', (event) => {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.push(event.code);
    down.add(event.code);
  });
  window.addEventListener('keyup', (event) => down.delete(event.code));
  window.addEventListener('blur', () => {
    down.clear();
    pointer.down = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    clicks.push({ x: p.x, y: p.y });
    canvas.setPointerCapture?.(event.pointerId);
  });
  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });

  return {
    isDown(code) {
      return down.has(code);
    },
    /** Every key pressed since the last call (presses, not holds). */
    takePressed() {
      const list = pressed;
      pressed = [];
      return list;
    },
    takeClicks() {
      const list = clicks.slice();
      clicks.length = 0;
      return list;
    },
    pointer,
  };
}
