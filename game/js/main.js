// Boot and game loop for Lantern of the Sunken Vault.
//
// Wires the pieces together: state from world.js, input from input.js,
// painting from render.js, sound from audio.js. The loop uses a clamped
// fixed-step accumulator so movement speed is frame-rate independent and
// a backgrounded tab cannot teleport the player through a wall.

import { VIEW_W, VIEW_H } from './config.js';
import { createRun, startRun, update, applyOrder, throwFlare } from './world.js';
import { createInput } from './input.js';
import { draw } from './render.js';
import { initAudio, toggleMute, sfx } from './audio.js';
import { freshSeed } from './random.js';
import { shotFromUrl, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const statusLine = document.getElementById('status');
function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

const staged = shotFromUrl();
const state = createRun(staged ? staged.seed : freshSeed());
if (staged) applyShot(state, staged.shot);

function confirm() {
  initAudio();
  if (state.screen === 'title' || state.screen === 'victory' || state.screen === 'gameover') {
    if (state.screen !== 'title') state.seed = freshSeed();
    startRun(state);
    sfx.ui();
    announce('Depth one. Find the brass key, then reach the glowing portal.');
  }
}

const input = createInput(canvas, () => state, {
  onAnyKey() {
    initAudio();
  },
  onConfirm: confirm,
  onPause() {
    if (state.screen === 'playing') {
      state.screen = 'paused';
      announce('Paused.');
    } else if (state.screen === 'paused') {
      state.screen = 'playing';
      announce('Resumed.');
    }
  },
  onMute() {
    initAudio();
    announce(toggleMute() ? 'Sound muted.' : 'Sound on.');
  },
  onFlareKey() {
    initAudio();
    const p = state.player;
    throwFlare(state, p.x + Math.cos(p.facing) * 5, p.y + Math.sin(p.facing) * 5);
  },
  onRestart() {
    if (state.screen === 'paused' || state.screen === 'playing') {
      state.seed = freshSeed();
      startRun(state);
      announce('A fresh descent begins.');
    }
  },
  onOrder(order) {
    initAudio();
    applyOrder(state, order);
  },
});

// Auto-pause when the tab hides mid-run; the timer must not run unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'playing' && !staged) {
    state.screen = 'paused';
    announce('Paused.');
  }
});

const STEP = 1 / 120; // physics tick; two per 60 Hz frame
let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25; // tab was asleep; do not fast-forward
  if (!staged) {
    accumulator += dt;
    while (accumulator >= STEP) {
      update(state, STEP, input);
      accumulator -= STEP;
    }
  }
  draw(ctx, state);
}
requestAnimationFrame(frame);

// A small handle for automated smoke tests: drive the real state and
// input, then read back where the run ended up. Harmless in normal play.
window.__vault = { state, input, startRun, update, applyOrder, throwFlare, confirm };
