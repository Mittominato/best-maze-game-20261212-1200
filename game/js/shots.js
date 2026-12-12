// Staged screenshot states (?shot=cover|title|deep|victory&seed=N).
//
// Each shot drives the real game code into a representative moment — a
// seeded maze, explored chart, sentinels mid-chase — then freezes the
// clock so headless renders are deterministic. Nothing here is reachable
// in normal play: without the query parameter the game boots to the title.

import { bfsPath, hasLineOfSight, floorCells } from './maze-gen.js';
import { startRun, setupDepth, revealAround, refreshVisibility } from './world.js';
import { burst, motes } from './effects.js';

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  // Per-shot default seeds, chosen so each staged moment frames well:
  // the cover's Depth I charts broadly, the deep shot's key sits centrally.
  const fallback = shot === 'cover' ? 20261212 : 20261253;
  const seed = Number(params.get('seed')) || fallback;
  return { shot, seed };
}

// Reveal the chart along a walked route, as real play would have.
function exploreRoute(state, from, to, radius = 3.4) {
  const path = bfsPath(state.grid, state.cols, state.rows, from[0], from[1], to[0], to[1]) || [];
  let [px, py] = from;
  revealAround(state, px + 0.5, py + 0.5, radius, true);
  for (const [cx, cy] of path) {
    px = cx;
    py = cy;
    revealAround(state, px + 0.5, py + 0.5, radius, true);
  }
  return path;
}

function placePlayer(state, cx, cy, facing = 0) {
  state.player.x = cx + 0.5;
  state.player.y = cy + 0.5;
  state.player.cellX = cx;
  state.player.cellY = cy;
  state.player.facing = facing;
  state.player.moving = true;
  state.player.walkCycle = 2.1;
  revealAround(state, state.player.x, state.player.y, 5.2, true);
}

// A floor cell near (cx, cy) with clear line of sight to it — for placing
// a sentinel where the screenshot can actually see it hunting.
function visibleCellNear(state, cx, cy, minDist, maxDist) {
  const options = floorCells(state.grid, state.cols, state.rows)
    .filter(([x, y]) => {
      const d = Math.hypot(x - cx, y - cy);
      return d >= minDist && d <= maxDist
        && hasLineOfSight(state.grid, state.cols, state.rows, x, y, cx, cy);
    })
    .sort((a, b) => Math.hypot(b[0] - cx, b[1] - cy) - Math.hypot(a[0] - cx, a[1] - cy));
  return options[0] || null;
}

function stageCover(state) {
  startRun(state);
  state.fx.banner = null;
  // Walked: spawn -> key -> most of the way to the portal.
  exploreRoute(state, state.start, [state.key.cx, state.key.cy]);
  const toExit = exploreRoute(state, [state.key.cx, state.key.cy], [state.exit.cx, state.exit.cy], 3.0);
  const spot = toExit[Math.floor(toExit.length * 0.62)] || [state.key.cx, state.key.cy];
  placePlayer(state, spot[0], spot[1], -0.4);
  state.hasKey = true;
  state.key.taken = true;
  state.shrine.lit = true;
  state.timer = 83.4;
  state.depthTimer = 83.4;
  state.steps = 142;
  state.score = 1450;
  state.gemsCollected = 4;
  state.gems.slice(0, 4).forEach((g) => { g.taken = true; });
  const hunter = visibleCellNear(state, spot[0], spot[1], 3, 5);
  if (hunter && state.sentinels[0]) {
    state.sentinels[0].x = hunter[0] + 0.5;
    state.sentinels[0].y = hunter[1] + 0.5;
    state.sentinels[0].mode = 'chase';
  }
  burst(state.fx, state.player.x, state.player.y, 14, '#ffc65c', 1.6, 0.9, 0.08);
  motes(state.fx, state.exit.x, state.exit.y, 16, '#37f2d4');
}

function stageTitle(state) {
  // Title over a half-charted vault: lantern lit, beacon in the distance.
  exploreRoute(state, state.start, [state.key.cx, state.key.cy], 3.6);
  exploreRoute(state, state.start, [state.exit.cx, state.exit.cy], 2.6);
  const path = bfsPath(state.grid, state.cols, state.rows,
    state.start[0], state.start[1], state.exit.cx, state.exit.cy) || [];
  const spot = path[Math.floor(path.length * 0.3)] || state.start;
  placePlayer(state, spot[0], spot[1], 0.3);
  motes(state.fx, state.exit.x, state.exit.y, 18, '#37f2d4');
  state.screen = 'title';
}

function stageDeep(state) {
  startRun(state);
  state.fx.banner = null;
  setupDepth(state, 2);
  state.gemsTotal = 30;
  // Deep in Depth III, key in sight, sentinel on the player's heels.
  exploreRoute(state, state.start, [state.key.cx, state.key.cy], 3.2);
  exploreRoute(state, state.start, [state.shrine.cx, state.shrine.cy], 3.0);
  state.shrine.lit = true;
  const nearKey = visibleCellNear(state, state.key.cx, state.key.cy, 3, 4.6)
    || [state.key.cx, state.key.cy];
  placePlayer(state, nearKey[0], nearKey[1],
    Math.atan2(state.key.y - (nearKey[1] + 0.5), state.key.x - (nearKey[0] + 0.5)));
  const hunter = visibleCellNear(state, nearKey[0], nearKey[1], 2.4, 3.8);
  if (hunter && state.sentinels[0]) {
    state.sentinels[0].x = hunter[0] + 0.5;
    state.sentinels[0].y = hunter[1] + 0.5;
    state.sentinels[0].mode = 'chase';
  }
  state.timer = 402.7;
  state.depthTimer = 168.2;
  state.steps = 511;
  state.score = 3900;
  state.hearts = 2;
  state.gemsCollected = 9;
  state.gems.slice(0, 5).forEach((g) => { g.taken = true; });
  state.player.dashTime = 0.12;
  state.player.stamina = 42;
  burst(state.fx, state.key.x, state.key.y, 12, '#ffcf4d', 1.4, 0.9, 0.08);
}

function stageVictory(state) {
  startRun(state);
  state.fx.banner = null;
  setupDepth(state, 2);
  exploreRoute(state, state.start, [state.key.cx, state.key.cy], 4.2);
  exploreRoute(state, [state.key.cx, state.key.cy], [state.exit.cx, state.exit.cy], 4.2);
  placePlayer(state, state.exit.cx, state.exit.cy, -1.2);
  state.hasKey = true;
  state.key.taken = true;
  state.timer = 536.9;
  state.steps = 688;
  state.gemsCollected = 24;
  state.gemsTotal = 30;
  state.score = 8450;
  state.hearts = 2;
  state.depthsCleared = 3;
  state.screen = 'victory';
  state.finalStats = {
    time: state.timer, steps: state.steps, gems: 24, gemsTotal: 30,
    score: state.score, hearts: 2, depths: 3, explored: 0.71,
  };
  burst(state.fx, state.exit.x, state.exit.y, 40, '#37f2d4', 2.8, 1.4, 0.1);
  motes(state.fx, state.exit.x, state.exit.y, 24, '#37f2d4');
}

export function applyShot(state, shot) {
  state.time = 12.34; // fixed animation phase for every render
  if (shot === 'cover') stageCover(state);
  else if (shot === 'title') stageTitle(state);
  else if (shot === 'deep') stageDeep(state);
  else if (shot === 'victory') stageVictory(state);
  else return false;
  refreshVisibility(state); // lantern-bright cells around the staged player
  state.message = '';
  state.messageTime = 0;
  return true;
}
