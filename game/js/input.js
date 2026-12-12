// Keyboard and mouse input.
//
// The game is keyboard-and-mouse by design: keys move, clicks order.
// Produces one plain input object the world reads each tick, plus discrete
// events (start, pause, mute, flare-key) delivered through callbacks, and
// mouse orders (walk-to / flare-at a cell) queued for the world. Mouse
// pixels become maze cells through the same camera math the renderer uses.

import { TILE, VIEW_W, VIEW_H } from './config.js';
import { cameraFor } from './world.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'dash', ShiftRight: 'dash', Space: 'dash',
};

export function createInput(canvas, getState, handlers) {
  const input = {
    up: false, down: false, left: false, right: false, dash: false,
    mouseX: VIEW_W / 2, mouseY: VIEW_H / 2,
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (KEYMAP[event.code]) event.preventDefault();
      return;
    }
    const action = KEYMAP[event.code];
    if (action) {
      input[action] = true;
      event.preventDefault();
      handlers.onAnyKey?.();
      return;
    }
    switch (event.code) {
      case 'Enter':
      case 'NumpadEnter':
        handlers.onConfirm?.();
        break;
      case 'KeyP':
      case 'Escape':
        handlers.onPause?.();
        break;
      case 'KeyM':
        handlers.onMute?.();
        break;
      case 'KeyF':
      case 'KeyQ': // alternate flare key for left-hand-on-WASD players
        handlers.onFlareKey?.();
        break;
      case 'KeyR':
        handlers.onRestart?.();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) input[action] = false;
  });

  // Losing focus must not leave a key stuck down.
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.dash = false;
  });

  function toViewPixels(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function toCell(event) {
    const state = getState();
    const cam = cameraFor(state);
    const p = toViewPixels(event);
    return {
      cx: Math.floor((p.x + cam.x) / TILE),
      cy: Math.floor((p.y + cam.y) / TILE),
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toViewPixels(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    handlers.onAnyKey?.(); // a click is also the audio-unlock gesture
    const state = getState();
    if (state.screen !== 'playing') {
      handlers.onConfirm?.();
      return;
    }
    const { cx, cy } = toCell(event);
    if (event.button === 2) {
      handlers.onOrder?.({ kind: 'flare', cx, cy });
    } else if (event.button === 0) {
      handlers.onOrder?.({ kind: 'walk', cx, cy });
    }
  });

  // Right-click is the flare throw, not the browser menu.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}
