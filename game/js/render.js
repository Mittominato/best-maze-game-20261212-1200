// Canvas renderer for Lantern of the Sunken Vault.
//
// Everything is drawn with paths and gradients — no image assets. The maze
// is painted cell by cell (stone walls with bevelled tops, tiled floors
// with rune marks and puddles), then fog dims explored cells and hides the
// rest, then the lantern glow, portal beacon, HUD, and screens go on top.
// Colours are deliberately bold so a shrunk screenshot still reads: amber
// lantern, teal portal, red sentinel eyes, pale chart in the corner.

import { VIEW_W, VIEW_H, TILE, PALETTE, DEPTHS, PLAYER, CONTROLS_TEXT } from './config.js';
import { WALL, cellIndex } from './maze-gen.js';
import { tileHash } from './random.js';
import { cameraFor, formatTime, objectiveText, exploredFraction } from './world.js';
import { drawMinimap, roundRect } from './minimap.js';
import { shakeOffset } from './effects.js';

export function draw(ctx, state) {
  const cam = cameraFor(state);
  const [shakeX, shakeY] = shakeOffset(state.fx, state.time);
  ctx.save();
  ctx.fillStyle = PALETTE.abyss;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);

  drawMaze(ctx, state, cam);
  drawWaypoint(ctx, state);
  drawItems(ctx, state);
  drawSentinels(ctx, state);
  drawPlayer(ctx, state);
  drawParticles(ctx, state);
  drawFog(ctx, state, cam);
  drawBeacon(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();

  drawLanternGlow(ctx, state, cam);
  drawVignette(ctx, state);

  if (state.screen === 'title') {
    drawTitle(ctx, state);
    return;
  }
  if (state.screen === 'victory' || state.screen === 'gameover') {
    drawEndScreen(ctx, state, state.screen === 'victory');
    return;
  }
  drawHud(ctx, state);
  drawMinimap(ctx, state);
  drawObjective(ctx, state);
  if (state.fx.banner) drawBanner(ctx, state);
  if (state.screen === 'paused') drawPause(ctx, state);
}

// ---- maze ---------------------------------------------------------------

function visibleCellRange(state, cam) {
  return {
    x0: Math.max(0, Math.floor(cam.x / TILE) - 1),
    y0: Math.max(0, Math.floor(cam.y / TILE) - 1),
    x1: Math.min(state.cols - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1),
    y1: Math.min(state.rows - 1, Math.ceil((cam.y + VIEW_H) / TILE) + 1),
  };
}

function drawMaze(ctx, state, cam) {
  const { x0, y0, x1, y1 } = visibleCellRange(state, cam);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const i = cellIndex(state.cols, cx, cy);
      const px = cx * TILE;
      const py = cy * TILE;
      if (!state.explored[i] && !state.visible[i]) {
        // Unexplored: deep water darkness with a hint of swell.
        ctx.fillStyle = tileHash(cx, cy, 7) > 0.5 ? '#07182a' : '#061423';
        ctx.fillRect(px, py, TILE, TILE);
        continue;
      }
      if (state.grid[i] === WALL) drawWall(ctx, state, cx, cy, px, py);
      else drawFloor(ctx, cx, cy, px, py);
    }
  }
}

function drawFloor(ctx, cx, cy, px, py) {
  ctx.fillStyle = (cx + cy) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = PALETTE.floorEdge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 0.75, py + 0.75, TILE - 1.5, TILE - 1.5);

  const h = tileHash(cx, cy, 3);
  if (h < 0.10) {
    // Faded rune ring inlaid in the stone.
    ctx.strokeStyle = 'rgba(95, 231, 255, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, TILE * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, TILE * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  } else if (h < 0.22) {
    // Puddle catching the lantern light.
    ctx.fillStyle = 'rgba(80, 170, 220, 0.35)';
    ctx.beginPath();
    ctx.ellipse(px + TILE * (0.35 + h), py + TILE * 0.62, TILE * 0.3, TILE * 0.16, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (h < 0.34) {
    // Cracked flagstone.
    ctx.strokeStyle = 'rgba(10, 30, 44, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + TILE - 10);
    ctx.lineTo(px + TILE * 0.45, py + TILE * 0.55);
    ctx.lineTo(px + TILE * 0.6, py + TILE * 0.7);
    ctx.lineTo(px + TILE - 9, py + 12);
    ctx.stroke();
  }
}

function drawWall(ctx, state, cx, cy, px, py) {
  // Stone block: dark body, lighter bevelled top, brick seams, moss.
  ctx.fillStyle = PALETTE.wallDark;
  ctx.fillRect(px, py, TILE, TILE);
  const inset = 3;
  const lift = 6; // top face sits proud, catching light from above
  ctx.fillStyle = PALETTE.wallFace;
  ctx.fillRect(px + inset, py + inset, TILE - inset * 2, TILE - inset * 2);
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(px + inset, py + inset, TILE - inset * 2, TILE * 0.34);
  ctx.fillStyle = PALETTE.wallSide;
  ctx.fillRect(px + inset, py + TILE - inset - lift, TILE - inset * 2, lift);

  ctx.strokeStyle = 'rgba(20, 44, 58, 0.65)';
  ctx.lineWidth = 1.4;
  const seamY = py + TILE * (0.45 + tileHash(cx, cy, 11) * 0.2);
  ctx.beginPath();
  ctx.moveTo(px + inset, seamY);
  ctx.lineTo(px + TILE - inset, seamY);
  ctx.stroke();
  const seamX = px + TILE * (0.3 + tileHash(cx, cy, 12) * 0.4);
  ctx.beginPath();
  ctx.moveTo(seamX, py + inset);
  ctx.lineTo(seamX, seamY);
  ctx.stroke();

  if (tileHash(cx, cy, 13) < 0.3) {
    ctx.fillStyle = 'rgba(79, 158, 122, 0.8)';
    for (let k = 0; k < 4; k++) {
      const mx = px + 7 + tileHash(cx, cy, 20 + k) * (TILE - 14);
      const my = py + 6 + tileHash(cx, cy, 30 + k) * (TILE * 0.4);
      ctx.beginPath();
      ctx.arc(mx, my, 2.6 + tileHash(cx, cy, 40 + k) * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void state;
}

// ---- items and actors ----------------------------------------------------

function cellSeen(state, cx, cy) {
  const i = cellIndex(state.cols, cx, cy);
  return state.visible[i] === 1;
}

function cellKnown(state, cx, cy) {
  const i = cellIndex(state.cols, cx, cy);
  return state.explored[i] === 1 || state.visible[i] === 1;
}

function drawItems(ctx, state) {
  const t = state.time;
  // Shrine
  if (cellKnown(state, state.shrine.cx, state.shrine.cy)) {
    const x = state.shrine.x * TILE;
    const y = state.shrine.y * TILE;
    ctx.fillStyle = '#5d7f8f';
    ctx.fillRect(x - 13, y + 6, 26, 9);
    ctx.fillRect(x - 9, y - 4, 18, 11);
    const flame = state.shrine.lit ? 1 : 0.35;
    const flicker = 1 + Math.sin(t * 9 + x) * 0.15;
    ctx.fillStyle = `rgba(255, 198, 92, ${0.85 * flame})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 12 * flicker, 6, 10 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(x, y - 10 * flicker, 3, 5.5 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Exit portal: stone arch with a swirling teal doorway.
  if (cellKnown(state, state.exit.cx, state.exit.cy) || state.hasKey) {
    drawPortal(ctx, state);
  }

  // Gems
  for (const gem of state.gems) {
    if (gem.taken || !cellSeen(state, gem.cx, gem.cy)) continue;
    const x = gem.x * TILE;
    const y = gem.y * TILE + Math.sin(t * 3 + gem.cx * 1.7 + gem.cy) * 3;
    const colour = gem.alt ? PALETTE.gemAlt : PALETTE.gem;
    ctx.save();
    ctx.shadowColor = colour;
    ctx.shadowBlur = 14;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x + 9, y - 2);
    ctx.lineTo(x, y + 14);
    ctx.lineTo(x - 9, y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x + 4.5, y - 2);
    ctx.lineTo(x, y + 3);
    ctx.lineTo(x - 4.5, y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Brass key
  if (!state.key.taken && cellSeen(state, state.key.cx, state.key.cy)) {
    const x = state.key.x * TILE;
    const y = state.key.y * TILE + Math.sin(t * 2.6) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6 + Math.sin(t * 2) * 0.12);
    ctx.shadowColor = PALETTE.brass;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-9, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(17, 0);
    ctx.stroke();
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(11, 8);
    ctx.moveTo(17, 0);
    ctx.lineTo(17, 10);
    ctx.stroke();
    ctx.restore();
  }

  // Burning flare
  if (state.flare) {
    const x = state.flare.x * TILE;
    const y = state.flare.y * TILE;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(x, y, 6 + Math.sin(t * 22) * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e1';
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPortal(ctx, state) {
  const x = state.exit.x * TILE;
  const y = state.exit.y * TILE;
  const t = state.time;
  // Stone arch
  ctx.fillStyle = '#6d8fa0';
  ctx.fillRect(x - 19, y - 20, 9, 38);
  ctx.fillRect(x + 10, y - 20, 9, 38);
  ctx.fillRect(x - 21, y - 27, 42, 11);
  ctx.fillStyle = '#8fb4c4';
  ctx.fillRect(x - 21, y - 27, 42, 4);
  // Swirling doorway
  const grad = ctx.createRadialGradient(x, y, 2, x, y, 24);
  grad.addColorStop(0, '#d8fff6');
  grad.addColorStop(0.45, PALETTE.portal);
  grad.addColorStop(1, PALETTE.portalDeep);
  ctx.save();
  ctx.shadowColor = PALETTE.portal;
  ctx.shadowBlur = 26;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y - 2, 13, 21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(234, 255, 251, 0.8)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    const a = t * 2.2 + (k * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(x, y - 2, 7 + k * 3.4, a, a + 1.9);
    ctx.stroke();
  }
  if (!state.hasKey) {
    // Sealed: crossed chains and a padlock tell the story without words.
    ctx.strokeStyle = '#2c2c34';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 18);
    ctx.lineTo(x + 14, y + 12);
    ctx.moveTo(x + 14, y - 18);
    ctx.lineTo(x - 14, y + 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.brass;
    roundRect(ctx, x - 7, y - 6, 14, 12, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 6, 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5c4300';
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWaypoint(ctx, state) {
  if (!state.waypoint) return;
  ctx.fillStyle = 'rgba(255, 198, 92, 0.55)';
  for (const [cx, cy] of state.waypoint.path) {
    ctx.beginPath();
    ctx.arc((cx + 0.5) * TILE, (cy + 0.5) * TILE, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const x = (state.waypoint.tx + 0.5) * TILE;
  const y = (state.waypoint.ty + 0.5) * TILE;
  const pulse = 1 + Math.sin(state.time * 6) * 0.2;
  ctx.strokeStyle = PALETTE.lantern;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 13 * pulse, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const x = p.x * TILE;
  const y = p.y * TILE;
  const bob = p.moving ? Math.abs(Math.sin(p.walkCycle)) * 3 : Math.sin(state.time * 2.4) * 1.2;
  if (p.invulnerable > 0 && Math.floor(state.time * 10) % 2 === 0) ctx.globalAlpha = 0.45;

  // Ground shadow + lantern pool
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak
  const sway = p.moving ? Math.sin(p.walkCycle) * 2.5 : 0;
  ctx.fillStyle = PALETTE.cloakDark;
  ctx.beginPath();
  ctx.moveTo(x - 13 + sway, y + 17);
  ctx.quadraticCurveTo(x - 15, y - 6 - bob, x, y - 15 - bob);
  ctx.quadraticCurveTo(x + 15, y - 6 - bob, x + 13 - sway, y + 17);
  ctx.quadraticCurveTo(x, y + 11, x - 13 + sway, y + 17);
  ctx.fill();
  ctx.fillStyle = PALETTE.cloak;
  ctx.beginPath();
  ctx.moveTo(x - 10 + sway, y + 15);
  ctx.quadraticCurveTo(x - 11, y - 4 - bob, x, y - 12 - bob);
  ctx.quadraticCurveTo(x + 11, y - 4 - bob, x + 10 - sway, y + 15);
  ctx.quadraticCurveTo(x, y + 9, x - 10 + sway, y + 15);
  ctx.fill();

  // Hood and face, turned toward facing
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  ctx.fillStyle = PALETTE.cloakDark;
  ctx.beginPath();
  ctx.arc(x, y - 13 - bob, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.skin;
  ctx.beginPath();
  ctx.arc(x + fx * 2.5, y - 12 - bob + fy * 2, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26303a';
  ctx.beginPath();
  ctx.arc(x + fx * 4.5 - fy * 2.6, y - 13 - bob + fy * 4.5 + fx * 2.6, 1.5, 0, Math.PI * 2);
  ctx.arc(x + fx * 4.5 + fy * 2.6, y - 13 - bob + fy * 4.5 - fx * 2.6, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Scarf knot
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(x, y - 4 - bob, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // Lantern held out toward facing
  const lx = x + fx * 17;
  const ly = y - 2 - bob + fy * 10 + Math.sin(state.time * 5) * 1.4;
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + fx * 8, y - 4 - bob);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = PALETTE.lantern;
  ctx.shadowBlur = 22;
  ctx.fillStyle = PALETTE.lanternCore;
  roundRect(ctx, lx - 5.5, ly - 7, 11, 14, 3);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 2;
  roundRect(ctx, lx - 5.5, ly - 7, 11, 14, 3);
  ctx.stroke();
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSentinels(ctx, state) {
  for (const s of state.sentinels) {
    if (!cellSeen(state, Math.floor(s.x), Math.floor(s.y))) continue;
    const x = s.x * TILE;
    const y = s.y * TILE + Math.sin(s.wobble) * 2.5;
    const chasing = s.mode === 'chase';
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (chasing) {
      ctx.save();
      ctx.shadowColor = PALETTE.sentinelEye;
      ctx.shadowBlur = 24;
      ctx.fillStyle = 'rgba(255, 70, 85, 0.16)';
      ctx.beginPath();
      ctx.arc(x, y, 26 + Math.sin(state.time * 8) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Tattered shroud
    ctx.fillStyle = PALETTE.sentinel;
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 18);
    for (let k = 0; k <= 4; k++) {
      const tx = x - 14 + k * 7;
      const ty = y + 18 - (k % 2 === 0 ? 0 : 6) + Math.sin(s.wobble + k) * 2;
      ctx.lineTo(tx, ty);
    }
    ctx.quadraticCurveTo(x + 16, y - 8, x, y - 19);
    ctx.quadraticCurveTo(x - 16, y - 8, x - 14, y + 18);
    ctx.fill();
    ctx.fillStyle = '#2c1b42';
    ctx.beginPath();
    ctx.arc(x, y - 12, 10, 0, Math.PI * 2);
    ctx.fill();
    // Ember eyes, brighter when hunting
    ctx.save();
    ctx.shadowColor = PALETTE.sentinelEye;
    ctx.shadowBlur = chasing ? 14 : 7;
    ctx.fillStyle = PALETTE.sentinelEye;
    ctx.beginPath();
    ctx.arc(x - 4, y - 13, chasing ? 2.6 : 2.1, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 13, chasing ? 2.6 : 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Claws
    ctx.strokeStyle = '#cbb8e8';
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(x + side * 13, y + 2 + k * 3);
        ctx.lineTo(x + side * (19 + k), y + 7 + k * 3.4);
        ctx.stroke();
      }
    }
  }
}

function drawParticles(ctx, state) {
  for (const p of state.fx.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x * TILE, p.y * TILE, p.size * TILE, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of state.fx.floaters) {
    const alpha = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.6)));
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4, 18, 30, 0.9)';
    ctx.strokeText(f.text, f.x * TILE, f.y * TILE);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x * TILE, f.y * TILE);
  }
  ctx.globalAlpha = 1;
}

// ---- fog, beacon, glow ----------------------------------------------------

function drawFog(ctx, state, cam) {
  const { x0, y0, x1, y1 } = visibleCellRange(state, cam);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const i = cellIndex(state.cols, cx, cy);
      if (state.visible[i]) continue;
      ctx.fillStyle = state.explored[i] ? 'rgba(4, 16, 28, 0.40)' : 'rgba(3, 10, 20, 0.90)';
      ctx.fillRect(cx * TILE, cy * TILE, TILE, TILE);
    }
  }
}

// The portal's light shaft pierces the fog — the way out is always marked,
// even before its corner of the maze is mapped. Stronger with key in hand.
function drawBeacon(ctx, state) {
  const x = state.exit.x * TILE;
  const y = state.exit.y * TILE;
  const strength = state.hasKey ? 0.5 : 0.3;
  const pulse = 0.85 + Math.sin(state.time * 3.2) * 0.15;
  const grad = ctx.createLinearGradient(x, y - TILE * 7, x, y);
  grad.addColorStop(0, 'rgba(55, 242, 212, 0)');
  grad.addColorStop(1, `rgba(55, 242, 212, ${strength * pulse})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.lineTo(x - 26, y - TILE * 7);
  ctx.lineTo(x + 26, y - TILE * 7);
  ctx.lineTo(x + 7, y);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(x, y, 2, x, y, TILE * 1.7);
  glow.addColorStop(0, `rgba(55, 242, 212, ${0.55 * pulse})`);
  glow.addColorStop(1, 'rgba(55, 242, 212, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, TILE * 1.7, 0, Math.PI * 2);
  ctx.fill();
}

function drawLanternGlow(ctx, state, cam) {
  const x = state.player.x * TILE - cam.x;
  const y = state.player.y * TILE - cam.y;
  const flicker = 1 + Math.sin(state.time * 7.3) * 0.025 + Math.sin(state.time * 13.7) * 0.018;
  const radius = TILE * 6.4 * flicker;
  const grad = ctx.createRadialGradient(x, y, 10, x, y, radius);
  grad.addColorStop(0, 'rgba(255, 214, 130, 0.40)');
  grad.addColorStop(0.45, 'rgba(255, 198, 92, 0.19)');
  grad.addColorStop(1, 'rgba(255, 198, 92, 0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grad;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  if (state.flare) {
    const fx = state.flare.x * TILE - cam.x;
    const fy = state.flare.y * TILE - cam.y;
    const fr = TILE * 4.6;
    const fgrad = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    fgrad.addColorStop(0, 'rgba(255, 215, 106, 0.4)');
    fgrad.addColorStop(1, 'rgba(255, 215, 106, 0)');
    ctx.fillStyle = fgrad;
    ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }
  ctx.restore();
}

function drawVignette(ctx, state) {
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  grad.addColorStop(0, 'rgba(2, 8, 16, 0)');
  grad.addColorStop(1, 'rgba(2, 8, 16, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.fx.flash > 0) {
    ctx.fillStyle = `rgba(255, 40, 50, ${state.fx.flash * 0.32})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

// ---- HUD ------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function drawHeart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.15, 1.15);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -2, -8, -11, -3.5, -11);
  ctx.bezierCurveTo(-1, -11, 0, -8.5, 0, -6.5);
  ctx.bezierCurveTo(0, -8.5, 1, -11, 3.5, -11);
  ctx.bezierCurveTo(8, -11, 11, -2, 0, 7);
  ctx.fillStyle = filled ? '#ff5a6e' : 'rgba(120, 140, 155, 0.35)';
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, state) {
  const x = 16;
  const y = 16;
  const w = 372;
  const h = 132;
  panel(ctx, x, y, w, h);
  ctx.textBaseline = 'top';

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(DEPTHS[state.depthIndex].name.toUpperCase(), x + 16, y + 11);

  // Timer — the headline number, big enough to read in a thumbnail.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(formatTime(state.timer), x + 14, y + 30);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('TIME', x + 17, y + 80);

  // Steps and gems beside the timer.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(String(state.steps), x + 176, y + 36);
  ctx.fillText(`${state.gemsCollected}`, x + 262, y + 36);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('STEPS', x + 178, y + 66);
  ctx.fillText('GEMS', x + 264, y + 66);
  // little gem glyph
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(x + 248, y + 40);
  ctx.lineTo(x + 255, y + 48);
  ctx.lineTo(x + 248, y + 58);
  ctx.lineTo(x + 241, y + 48);
  ctx.closePath();
  ctx.fill();

  // Hearts, key, score row
  for (let i = 0; i < PLAYER.hearts; i++) {
    drawHeart(ctx, x + 28 + i * 30, y + 112, i < state.hearts);
  }
  // Mini brass key, drawn (font glyphs for keys are unreliable).
  ctx.save();
  ctx.translate(x + 128, y + 108);
  ctx.rotate(-0.5);
  ctx.strokeStyle = state.hasKey ? PALETTE.brass : 'rgba(159, 198, 216, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-6, 0, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(11, 0);
  ctx.moveTo(7, 0);
  ctx.lineTo(7, 5);
  ctx.moveTo(11, 0);
  ctx.lineTo(11, 6);
  ctx.stroke();
  ctx.restore();
  ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = state.hasKey ? PALETTE.brass : 'rgba(159, 198, 216, 0.55)';
  ctx.fillText(state.hasKey ? 'KEY HELD' : 'no key yet', x + 146, y + 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(`SCORE ${state.score}`, x + w - 16, y + 100);
  ctx.textAlign = 'left';

  // Stamina bar under the panel
  const barW = w;
  ctx.fillStyle = 'rgba(6, 24, 38, 0.8)';
  roundRect(ctx, x, y + h + 8, barW, 14, 7);
  ctx.fill();
  const frac = state.player.stamina / PLAYER.staminaMax;
  ctx.fillStyle = frac > 0.34 ? '#57e6a9' : '#ffb84d';
  if (frac > 0.02) {
    roundRect(ctx, x + 2, y + h + 10, (barW - 4) * frac, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('DASH', x + 8, y + h + 25);
  if (state.flareCooldown > 0) {
    ctx.fillText(`FLARE ${state.flareCooldown.toFixed(1)}s`, x + 64, y + h + 25);
  } else {
    ctx.fillStyle = '#ffd76a';
    ctx.fillText('FLARE READY (right-click)', x + 64, y + h + 25);
  }
}

function drawObjective(ctx, state) {
  const text = state.messageTime > 0 ? state.message : objectiveText(state);
  ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(text).width + 44;
  const x = 16; // bottom-left, so it never covers the portal at bottom centre
  const y = VIEW_H - 56;
  panel(ctx, x, y, w, 42);
  ctx.fillStyle = state.hasKey ? PALETTE.portal : PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + 22);
  ctx.textBaseline = 'top';
}

function drawBanner(ctx, state) {
  const b = state.fx.banner;
  const alpha = Math.min(1, b.life / 0.5, (b.maxLife - b.life) / 0.3 + 0.001);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const w = 640;
  const x = (VIEW_W - w) / 2;
  const y = 108;
  panel(ctx, x, y, w, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(b.title, VIEW_W / 2, y + 14);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(b.sub, VIEW_W / 2, y + 56);
  ctx.restore();
}

// ---- screens ---------------------------------------------------------------

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(3, 12, 22, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 760;
  const h = 560;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  // Lantern emblem
  const cx = VIEW_W / 2;
  ctx.save();
  ctx.shadowColor = PALETTE.lantern;
  ctx.shadowBlur = 34;
  ctx.fillStyle = PALETTE.lanternCore;
  roundRect(ctx, cx - 17, y + 34, 34, 44, 8);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 3;
  roundRect(ctx, cx - 17, y + 34, 34, 44, 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, y + 34, 10, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(cx, y + 56, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 58px Georgia, "Times New Roman", serif';
  ctx.fillText('Lantern of the', cx, y + 96);
  ctx.fillStyle = PALETTE.lantern;
  ctx.fillText('Sunken Vault', cx, y + 158);

  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Three flooded depths. One brass key each. Sentinels in the dark.', cx, y + 236);
  ctx.fillText('Chart the maze as you go — the teal beacon marks the way out.', cx, y + 264);

  // Controls, two columns: keys right-aligned, action left-aligned.
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  const colW = 352;
  CONTROLS_TEXT.forEach(([keys, what], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const kx = cx - colW + col * colW;
    const ky = y + 312 + row * 30;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.lantern;
    ctx.fillText(keys, kx + 140, ky);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(what, kx + 154, ky);
  });

  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(55, 242, 212, ${pulse})`;
  ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to descend', cx, y + h - 58);
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(3, 12, 22, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 460;
  const h = 300;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '800 44px Georgia, serif';
  ctx.fillText('Paused', VIEW_W / 2, y + 36);
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(`Time ${formatTime(state.timer)} · Steps ${state.steps} · Gems ${state.gemsCollected}`, VIEW_W / 2, y + 108);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('P / Esc — resume', VIEW_W / 2, y + 158);
  ctx.fillText('R — restart the run', VIEW_W / 2, y + 192);
  ctx.fillText('M — mute', VIEW_W / 2, y + 226);
}

function drawEndScreen(ctx, state, won) {
  ctx.fillStyle = won ? 'rgba(3, 20, 24, 0.58)' : 'rgba(22, 6, 12, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const stats = state.finalStats || {
    time: state.timer, steps: state.steps, gems: state.gemsCollected,
    gemsTotal: state.gemsTotal, score: state.score, hearts: state.hearts,
    depths: state.depthsCleared, explored: exploredFraction(state),
  };
  const w = 620;
  const h = 520;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = won ? PALETTE.portal : '#ff8a8a';
  ctx.font = '800 52px Georgia, serif';
  ctx.fillText(won ? 'You Escaped the Vault!' : 'The Dark Claims You', VIEW_W / 2, y + 34);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(won
    ? 'Lantern still lit, pockets heavy, chart complete.'
    : `The sentinels keep Depth ${['I', 'II', 'III'][state.depthIndex]} — this time.`,
  VIEW_W / 2, y + 104);

  const rows = [
    ['Time', formatTime(stats.time)],
    ['Steps taken', String(stats.steps)],
    ['Gems pocketed', `${stats.gems} / ${stats.gemsTotal}`],
    ['Depths cleared', `${stats.depths} / 3`],
    ['Hearts left', String(stats.hearts)],
    ['Final depth mapped', `${Math.round(stats.explored * 100)}%`],
    ['Score', String(stats.score)],
  ];
  ctx.font = '700 23px "Segoe UI", system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const ry = y + 156 + i * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(label, x + 90, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = i === rows.length - 1 ? PALETTE.lantern : PALETTE.hudText;
    ctx.fillText(value, x + w - 90, ry);
  });

  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(55, 242, 212, ${pulse})`;
  ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press ENTER for a fresh descent', VIEW_W / 2, y + h - 56);
}
