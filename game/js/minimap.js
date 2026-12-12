// The minimap: a chart that fills in as the lantern explores.
//
// Explored floor is drawn as pale parchment-blue, explored walls as dark
// stone, and the unvisited vault stays near-black — so progress is visible
// at a glance. The player is an amber dot, the portal a teal diamond once
// its cell is explored (or always, once the key is held: the key "knows"
// the way), the brass key a gold dot once seen, gems tiny sparks.

import { PALETTE } from './config.js';
import { WALL, cellIndex } from './maze-gen.js';

export const MINIMAP = {
  x: 1280 - 292, // top-right panel
  y: 16,
  w: 276,
  h: 276,
  pad: 12,
};

export function drawMinimap(ctx, state) {
  const { x, y, w, pad } = MINIMAP;
  // Panel height follows the maze aspect so wide depths leave no dead space.
  const h = Math.min(MINIMAP.h, 30 + pad + 18 + ((w - pad * 2) * state.rows) / state.cols);
  ctx.save();

  // Panel
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('CHART OF THE VAULT', x + pad, y + 8);
  const pct = Math.round((countExplored(state) / state.explored.length) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.lantern;
  ctx.fillText(`${pct}% mapped`, x + w - pad, y + 8);

  const mapX = x + pad;
  const mapY = y + 30;
  const mapW = w - pad * 2;
  const mapH = h - 30 - pad - 18; // bottom strip holds the legend
  const cell = Math.min(mapW / state.cols, mapH / state.rows);
  const ox = mapX + (mapW - cell * state.cols) / 2;
  const oy = mapY + (mapH - cell * state.rows) / 2;

  // Unexplored backdrop
  ctx.fillStyle = '#081826';
  ctx.fillRect(ox, oy, cell * state.cols, cell * state.rows);

  for (let cy = 0; cy < state.rows; cy++) {
    for (let cx = 0; cx < state.cols; cx++) {
      const i = cellIndex(state.cols, cx, cy);
      if (!state.explored[i]) continue;
      const isWallCell = state.grid[i] === WALL;
      ctx.fillStyle = state.visible[i]
        ? (isWallCell ? '#5d7f8f' : '#bfe6f2')
        : (isWallCell ? '#2c4656' : '#5f93a8');
      ctx.fillRect(ox + cx * cell, oy + cy * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }

  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };

  for (const gem of state.gems) {
    if (!gem.taken && state.explored[cellIndex(state.cols, gem.cx, gem.cy)]) {
      dot(gem.cx, gem.cy, gem.alt ? PALETTE.gemAlt : PALETTE.gem, Math.max(1.6, cell * 0.18));
    }
  }
  if (state.shrine.lit) dot(state.shrine.cx, state.shrine.cy, PALETTE.lantern, Math.max(2, cell * 0.24));
  if (!state.key.taken && state.explored[cellIndex(state.cols, state.key.cx, state.key.cy)]) {
    dot(state.key.cx, state.key.cy, PALETTE.brass, Math.max(2.4, cell * 0.3));
  }

  // Portal: diamond marker, pulsing; shown once explored, or always with key.
  const exitSeen = state.explored[cellIndex(state.cols, state.exit.cx, state.exit.cy)] || state.hasKey;
  if (exitSeen) {
    const ex = ox + (state.exit.cx + 0.5) * cell;
    const ey = oy + (state.exit.cy + 0.5) * cell;
    const r = Math.max(4, cell * 0.55) * (1 + 0.18 * Math.sin(state.time * 4));
    ctx.fillStyle = PALETTE.portal;
    ctx.beginPath();
    ctx.moveTo(ex, ey - r);
    ctx.lineTo(ex + r, ey);
    ctx.lineTo(ex, ey + r);
    ctx.lineTo(ex - r, ey);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#eafffb';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Sentinels only appear on the chart while the lantern can see them.
  for (const s of state.sentinels) {
    const cx = Math.floor(s.x);
    const cy = Math.floor(s.y);
    if (state.visible[cellIndex(state.cols, cx, cy)]) {
      dot(cx, cy, PALETTE.sentinelEye, Math.max(2.2, cell * 0.28));
    }
  }

  // Player: amber dot with a white core and a soft ring.
  const px = ox + state.player.x * cell;
  const py = oy + state.player.y * cell;
  ctx.strokeStyle = 'rgba(255, 198, 92, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(5, cell * 0.62), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, cell * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e1';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(1.4, cell * 0.17), 0, Math.PI * 2);
  ctx.fill();

  // Legend: you / key / portal, so the chart explains itself in a thumbnail.
  const ly = y + h - 20;
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  const legend = [
    [PALETTE.lantern, 'you'],
    [PALETTE.brass, 'key'],
    [PALETTE.portal, 'portal'],
    [PALETTE.sentinelEye, 'sentinel'],
  ];
  let lx = x + pad;
  for (const [colour, label] of legend) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(lx + 4, ly + 6, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(label, lx + 12, ly);
    lx += 16 + ctx.measureText(label).width + 12;
  }

  ctx.restore();
}

function countExplored(state) {
  let n = 0;
  for (let i = 0; i < state.explored.length; i++) if (state.explored[i]) n++;
  return n;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
