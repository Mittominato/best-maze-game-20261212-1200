// World state and rules for Lantern of the Sunken Vault.
//
// One plain state object holds the whole run; update() advances it by dt
// seconds from the current input. Rendering only reads state, input only
// writes the input object, so the rules can be smoke-tested headlessly by
// feeding synthetic input — which is exactly how the staged screenshots
// and the automated play-test drive the real game code.

import { DEPTHS, PLAYER, LANTERN, SENTINEL, SCORE, TILE, VIEW_W, VIEW_H } from './config.js';
import {
  generateMaze, bfsDistances, bfsPath, floorCells, deadEnds,
  hasLineOfSight, isWall, cellIndex,
} from './maze-gen.js';
import { makeRng, shuffle } from './random.js';
import { makeEffects, burst, motes, dashTrail, floater, showBanner, addShake, updateEffects } from './effects.js';
import { sfx } from './audio.js';

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const tenth = Math.floor((seconds - total) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${tenth}`;
}

export function createRun(seed) {
  const state = {
    seed,
    screen: 'title', // title | playing | paused | victory | gameover
    time: 0, // animation clock, always advances
    depthIndex: 0,
    timer: 0, // whole-run clock, the headline number
    depthTimer: 0,
    steps: 0, // cells entered, whole run
    score: 0,
    hearts: PLAYER.hearts,
    gemsCollected: 0,
    gemsTotal: 0,
    depthsCleared: 0,
    fx: makeEffects(),
    message: '',
    messageTime: 0,
    waypoint: null, // {path: [[x,y]...], tx, ty} from a mouse click
    flare: null, // {x, y, t} burning flare position + seconds left
    flareCooldown: 0,
    gemCombo: 0,
    comboTimer: 0,
    finalStats: null,
  };
  setupDepth(state, 0);
  return state;
}

export function startRun(state) {
  const fresh = createRun(state.seed);
  Object.assign(state, fresh);
  state.screen = 'playing';
  showBanner(state.fx, DEPTHS[0].name, 'Find the brass key. The portal is sealed without it.');
}

// Exported for shots.js staging; normal play reaches depths via clearDepth.
export function setupDepth(state, depthIndex) {
  const spec = DEPTHS[depthIndex];
  const mazeSeed = (state.seed + depthIndex * 7919) >>> 0;
  const { grid, cols, rows } = generateMaze(mazeSeed, spec.cols, spec.rows, spec.braid);
  const rng = makeRng(mazeSeed ^ 0x5f3759df);

  const start = [1, 1];
  const dist = bfsDistances(grid, cols, rows, start[0], start[1]);
  let maxDist = 0;
  let exit = start;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = dist[cellIndex(cols, x, y)];
      if (d > maxDist) {
        maxDist = d;
        exit = [x, y];
      }
    }
  }

  // The brass key hides in a dead end well away from both spawn and portal,
  // so the player must detour before the way out will open.
  const exitDist = bfsDistances(grid, cols, rows, exit[0], exit[1]);
  const keySpots = deadEnds(grid, cols, rows)
    .filter(([x, y]) => dist[cellIndex(cols, x, y)] > maxDist * 0.35
      && exitDist[cellIndex(cols, x, y)] > maxDist * 0.3)
    .sort((a, b) => (dist[cellIndex(cols, b[0], b[1])] + exitDist[cellIndex(cols, b[0], b[1])])
      - (dist[cellIndex(cols, a[0], a[1])] + exitDist[cellIndex(cols, a[0], a[1])]));
  const keyCell = keySpots.length > 0
    ? keySpots[Math.floor(rng() * Math.min(4, keySpots.length))]
    : floorCells(grid, cols, rows, dist, Math.floor(maxDist * 0.6))[0];

  // A shrine near the middle distance becomes the respawn checkpoint.
  const shrineSpots = floorCells(grid, cols, rows)
    .filter(([x, y]) => Math.abs(dist[cellIndex(cols, x, y)] - maxDist * 0.5) <= 2
      && !(x === keyCell[0] && y === keyCell[1]));
  const shrine = shrineSpots.length > 0 ? shrineSpots[Math.floor(rng() * shrineSpots.length)] : start;

  const reserved = new Set([start, exit, keyCell, shrine].map(([x, y]) => cellIndex(cols, x, y)));
  const gemSpots = shuffle(rng, floorCells(grid, cols, rows, dist, 4)
    .filter(([x, y]) => !reserved.has(cellIndex(cols, x, y))));
  const gems = gemSpots.slice(0, spec.gems).map(([x, y], i) => ({
    x: x + 0.5, y: y + 0.5, cx: x, cy: y, taken: false, alt: i % 3 === 2,
  }));

  const sentinelSpots = shuffle(rng, floorCells(grid, cols, rows, dist, 11)
    .filter(([x, y]) => !reserved.has(cellIndex(cols, x, y))));
  const sentinels = [];
  for (const [x, y] of sentinelSpots) {
    if (sentinels.length >= spec.sentinels) break;
    if (sentinels.some((s) => Math.hypot(s.x - x, s.y - y) < 7)) continue;
    sentinels.push({
      x: x + 0.5, y: y + 0.5, homeX: x + 0.5, homeY: y + 0.5,
      path: [], mode: 'patrol', repath: Math.random() * 0.4, alerted: false, wobble: rng() * 6.28,
    });
  }

  state.depthIndex = depthIndex;
  state.depthTimer = 0;
  state.floorCellsList = floorCells(grid, cols, rows); // cached for patrols
  state.grid = grid;
  state.cols = cols;
  state.rows = rows;
  state.start = start;
  state.exit = { cx: exit[0], cy: exit[1], x: exit[0] + 0.5, y: exit[1] + 0.5 };
  state.key = { cx: keyCell[0], cy: keyCell[1], x: keyCell[0] + 0.5, y: keyCell[1] + 0.5, taken: false };
  state.shrine = { cx: shrine[0], cy: shrine[1], x: shrine[0] + 0.5, y: shrine[1] + 0.5, lit: false };
  state.gems = gems;
  state.gemsTotal += gems.length;
  state.sentinels = sentinels;
  state.hasKey = false;
  state.checkpoint = { x: start[0] + 0.5, y: start[1] + 0.5 };
  state.explored = new Uint8Array(cols * rows);
  state.visible = new Uint8Array(cols * rows);
  state.waypoint = null;
  state.flare = null;
  state.flareCooldown = 0;
  state.player = {
    x: start[0] + 0.5, y: start[1] + 0.5,
    cellX: start[0], cellY: start[1],
    facing: 0, // radians, 0 = east
    moving: false,
    dashTime: 0,
    stamina: PLAYER.staminaMax,
    invulnerable: 0,
    walkCycle: 0,
  };
  revealAround(state, state.player.x, state.player.y, LANTERN.memoryRadius, true);
  refreshVisibility(state);
}

// Mark cells within radius + line of sight of a point as explored (the
// persistent map) and, when asked, currently visible (lantern-bright).
export function revealAround(state, px, py, radius, markExplored) {
  const { grid, cols, rows } = state;
  const pcx = Math.floor(px);
  const pcy = Math.floor(py);
  const r = Math.ceil(radius);
  for (let y = pcy - r; y <= pcy + r; y++) {
    for (let x = pcx - r; x <= pcx + r; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) > radius) continue;
      if (!hasLineOfSight(grid, cols, rows, pcx, pcy, x, y)) continue;
      if (markExplored) state.explored[cellIndex(cols, x, y)] = 1;
    }
  }
}

// Exported so shots.js can refresh lantern visibility after staging.
export function refreshVisibility(state) {
  const { grid, cols, rows, player } = state;
  state.visible.fill(0);
  const pcx = Math.floor(player.x);
  const pcy = Math.floor(player.y);
  const r = Math.ceil(LANTERN.sightRadius);
  for (let y = pcy - r; y <= pcy + r; y++) {
    for (let x = pcx - r; x <= pcx + r; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y) > LANTERN.sightRadius) continue;
      if (hasLineOfSight(grid, cols, rows, pcx, pcy, x, y)) {
        state.visible[cellIndex(cols, x, y)] = 1;
      }
    }
  }
  if (state.flare) {
    const fx = Math.floor(state.flare.x);
    const fy = Math.floor(state.flare.y);
    const fr = Math.ceil(LANTERN.flareRadius);
    for (let y = fy - fr; y <= fy + fr; y++) {
      for (let x = fx - fr; x <= fx + fr; x++) {
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        if (Math.hypot(x + 0.5 - state.flare.x, y + 0.5 - state.flare.y) > LANTERN.flareRadius) continue;
        if (hasLineOfSight(grid, cols, rows, fx, fy, x, y)) {
          state.visible[cellIndex(cols, x, y)] = 1;
        }
      }
    }
  }
}

export function exploredFraction(state) {
  let seen = 0;
  for (let i = 0; i < state.explored.length; i++) if (state.explored[i]) seen++;
  return seen / state.explored.length;
}

export function objectiveText(state) {
  if (state.screen === 'victory') return 'The vault is behind you.';
  if (!state.hasKey) return 'Find the brass key — the portal is sealed';
  return 'Key in hand — reach the glowing portal!';
}

// Camera in pixels: centred on the player, clamped so the maze fills the
// view where it can. Input uses the same math to turn clicks into cells.
export function cameraFor(state) {
  const worldW = state.cols * TILE;
  const worldH = state.rows * TILE;
  let camX = state.player.x * TILE - VIEW_W / 2;
  let camY = state.player.y * TILE - VIEW_H / 2;
  camX = worldW <= VIEW_W ? (worldW - VIEW_W) / 2 : Math.min(Math.max(camX, 0), worldW - VIEW_W);
  camY = worldH <= VIEW_H ? (worldH - VIEW_H) / 2 : Math.min(Math.max(camY, 0), worldH - VIEW_H);
  return { x: camX, y: camY };
}

function collides(state, x, y, radius) {
  const minX = Math.floor(x - radius);
  const maxX = Math.floor(x + radius);
  const minY = Math.floor(y - radius);
  const maxY = Math.floor(y + radius);
  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      if (!isWall(state.grid, state.cols, state.rows, cx, cy)) continue;
      const nearestX = Math.max(cx, Math.min(x, cx + 1));
      const nearestY = Math.max(cy, Math.min(y, cy + 1));
      if (Math.hypot(x - nearestX, y - nearestY) < radius) return true;
    }
  }
  return false;
}

// Move an entity by (dx, dy) cells, sliding along walls axis by axis.
function moveEntity(state, ent, dx, dy, radius) {
  if (dx !== 0 && !collides(state, ent.x + dx, ent.y, radius)) ent.x += dx;
  if (dy !== 0 && !collides(state, ent.x, ent.y + dy, radius)) ent.y += dy;
}

function setMessage(state, text, seconds = 2.6) {
  state.message = text;
  state.messageTime = seconds;
}

// Mouse orders from input.js: {kind: 'walk'|'flare', cx, cy}.
export function applyOrder(state, order) {
  if (state.screen !== 'playing') return;
  const { grid, cols, rows, player } = state;
  if (order.kind === 'walk') {
    const path = bfsPath(grid, cols, rows, Math.floor(player.x), Math.floor(player.y), order.cx, order.cy);
    if (path && path.length > 0) {
      state.waypoint = { path, tx: order.cx, ty: order.cy };
      setMessage(state, 'Walking there — any movement key takes back control.', 1.6);
    } else if (!isWall(grid, cols, rows, order.cx, order.cy)) {
      setMessage(state, 'No path leads there from here.', 1.6);
    }
  } else if (order.kind === 'flare') {
    throwFlare(state, order.cx + 0.5, order.cy + 0.5);
  }
}

export function throwFlare(state, tx, ty) {
  if (state.flareCooldown > 0 || state.screen !== 'playing') return;
  const { player } = state;
  // Flares arc at most 7 cells; clamp the landing spot into range.
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  const scale = dist > 7 ? 7 / dist : 1;
  const lx = player.x + dx * scale;
  const ly = player.y + dy * scale;
  state.flare = { x: lx, y: ly, t: 3.2 };
  state.flareCooldown = LANTERN.flareCooldown;
  revealAround(state, lx, ly, LANTERN.flareRadius, true);
  burst(state.fx, lx, ly, 22, '#ffd76a', 1.8, 0.8, 0.08);
  sfx.flare();
  setMessage(state, 'Flare away — that corner of the map is yours now.', 1.8);
}

function hurtPlayer(state) {
  const { player } = state;
  state.hearts -= 1;
  state.fx.flash = 1;
  addShake(state.fx, 9, 0.45);
  burst(state.fx, player.x, player.y, 26, '#ff5a5a', 2.6, 0.8, 0.1);
  sfx.hurt();
  state.waypoint = null;
  if (state.hearts <= 0) {
    state.screen = 'gameover';
    state.finalStats = snapshotStats(state);
    sfx.gameOver();
    return;
  }
  floater(state.fx, player.x, player.y - 0.6, 'Caught! Back to the checkpoint', '#ff8a8a');
  player.x = state.checkpoint.x;
  player.y = state.checkpoint.y;
  player.cellX = Math.floor(player.x);
  player.cellY = Math.floor(player.y);
  player.invulnerable = PLAYER.invulnerableTime;
  for (const s of state.sentinels) {
    s.x = s.homeX;
    s.y = s.homeY;
    s.path = [];
    s.mode = 'patrol';
    s.alerted = false;
  }
  revealAround(state, player.x, player.y, LANTERN.memoryRadius, true);
}

function snapshotStats(state) {
  return {
    time: state.timer,
    steps: state.steps,
    gems: state.gemsCollected,
    gemsTotal: state.gemsTotal,
    score: state.score,
    hearts: state.hearts,
    depths: state.depthsCleared,
    explored: exploredFraction(state),
  };
}

function clearDepth(state) {
  const { player } = state;
  state.depthsCleared += 1;
  let bonus = SCORE.depthClear;
  const par = SCORE.parSeconds[state.depthIndex];
  if (state.depthTimer < par) bonus += Math.floor((par - state.depthTimer) * SCORE.parBonusPerSecond);
  state.score += bonus;
  burst(state.fx, state.exit.x, state.exit.y, 60, '#37f2d4', 3.2, 1.2, 0.1);
  motes(state.fx, state.exit.x, state.exit.y, 30, '#37f2d4');
  sfx.portal();
  if (state.depthIndex >= DEPTHS.length - 1) {
    state.score += state.hearts * SCORE.heartBonus;
    state.screen = 'victory';
    state.finalStats = snapshotStats(state);
    sfx.victory();
    return;
  }
  const next = state.depthIndex + 1;
  const healed = state.hearts < PLAYER.hearts;
  if (healed) state.hearts += 1;
  setupDepth(state, next);
  showBanner(state.fx, DEPTHS[next].name,
    `Depth cleared (+${bonus})${healed ? ' · one heart restored' : ''} — find the next key.`);
  void player;
}

function updatePlayer(state, dt, input) {
  const { player } = state;
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const manual = mx !== 0 || my !== 0;
  if (manual) state.waypoint = null;

  if (!manual && state.waypoint) {
    const [wx, wy] = state.waypoint.path[0] || [state.waypoint.tx, state.waypoint.ty];
    const tx = wx + 0.5;
    const ty = wy + 0.5;
    const dx = tx - player.x;
    const dy = ty - player.y;
    if (Math.hypot(dx, dy) < 0.09) {
      state.waypoint.path.shift();
      if (state.waypoint.path.length === 0) state.waypoint = null;
    } else {
      mx = dx;
      my = dy;
    }
  }

  const length = Math.hypot(mx, my);
  player.moving = length > 0;
  const wantsDash = input.dash && player.moving;
  if (wantsDash && player.dashTime <= 0 && player.stamina >= PLAYER.dashCost) {
    player.dashTime = PLAYER.dashTime;
    player.stamina -= PLAYER.dashCost;
    sfx.dash();
  }
  if (player.dashTime > 0) player.dashTime -= dt;
  else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  if (player.invulnerable > 0) player.invulnerable -= dt;

  if (player.moving) {
    const speed = player.dashTime > 0 ? PLAYER.dashSpeed : PLAYER.speed;
    const vx = (mx / length) * speed;
    const vy = (my / length) * speed;
    player.facing = Math.atan2(vy, vx);
    moveEntity(state, player, vx * dt, vy * dt, PLAYER.radius);
    player.walkCycle += dt * (player.dashTime > 0 ? 16 : 10);
    if (player.dashTime > 0) dashTrail(state.fx, player.x, player.y);
    const cellX = Math.floor(player.x);
    const cellY = Math.floor(player.y);
    if (cellX !== player.cellX || cellY !== player.cellY) {
      player.cellX = cellX;
      player.cellY = cellY;
      state.steps += 1;
      if (state.steps % 2 === 0) sfx.step();
      revealAround(state, player.x, player.y, LANTERN.memoryRadius, true);
    }
  }
}

function updatePickups(state) {
  const { player } = state;
  for (const gem of state.gems) {
    if (gem.taken) continue;
    if (Math.hypot(gem.x - player.x, gem.y - player.y) < 0.55) {
      gem.taken = true;
      state.gemsCollected += 1;
      state.gemCombo = state.comboTimer > 0 ? state.gemCombo + 1 : 0;
      state.comboTimer = 2.5;
      state.score += SCORE.gem;
      burst(state.fx, gem.x, gem.y, 16, gem.alt ? '#ff7ad9' : '#5ee7ff', 2.0, 0.7, 0.08);
      floater(state.fx, gem.x, gem.y - 0.5, `+${SCORE.gem}`, gem.alt ? '#ff7ad9' : '#5ee7ff');
      sfx.gem(state.gemCombo);
    }
  }
  if (!state.key.taken && Math.hypot(state.key.x - player.x, state.key.y - player.y) < 0.6) {
    state.key.taken = true;
    state.hasKey = true;
    state.score += SCORE.key;
    burst(state.fx, state.key.x, state.key.y, 30, '#ffcf4d', 2.6, 0.9, 0.09);
    floater(state.fx, state.key.x, state.key.y - 0.6, 'BRASS KEY! The portal is open', '#ffcf4d');
    setMessage(state, 'Brass key in hand — follow the teal beacon to the portal!');
    sfx.key();
  }
  if (!state.shrine.lit && Math.hypot(state.shrine.x - player.x, state.shrine.y - player.y) < 0.7) {
    state.shrine.lit = true;
    state.checkpoint = { x: state.shrine.x, y: state.shrine.y };
    burst(state.fx, state.shrine.x, state.shrine.y, 24, '#ffc65c', 2.0, 1.0, 0.09);
    floater(state.fx, state.shrine.x, state.shrine.y - 0.6, 'Shrine lit — checkpoint set', '#ffc65c');
    sfx.shrine();
  }
  const atExit = Math.hypot(state.exit.x - player.x, state.exit.y - player.y) < 0.62;
  if (atExit && state.hasKey) {
    clearDepth(state);
  } else if (atExit && !state.hasKey && state.messageTime <= 0) {
    setMessage(state, 'Sealed. The portal wants the brass key first.');
    sfx.locked();
  }
}

function updateSentinels(state, dt) {
  const { grid, cols, rows, player } = state;
  for (const s of state.sentinels) {
    const distToPlayer = Math.hypot(player.x - s.x, player.y - s.y);
    const seesPlayer = distToPlayer < (s.mode === 'chase' ? SENTINEL.loseRadius : SENTINEL.sightRadius)
      && hasLineOfSight(grid, cols, rows, Math.floor(s.x), Math.floor(s.y),
        Math.floor(player.x), Math.floor(player.y));
    if (seesPlayer && s.mode === 'patrol') {
      // Fair warning: rear up with a "!" before hunting, so a corner
      // encounter is escapable instead of an instant heart loss.
      s.mode = 'alert';
      s.alertTimer = SENTINEL.alertPause;
      floater(state.fx, s.x, s.y - 0.7, '!', '#ff4655');
      sfx.alert();
    } else if (s.mode === 'alert') {
      s.alertTimer -= dt;
      if (s.alertTimer <= 0) {
        s.mode = seesPlayer ? 'chase' : 'patrol';
        s.path = [];
        s.repath = 0;
      }
    } else if (!seesPlayer && s.mode === 'chase') {
      s.mode = 'patrol';
      s.alerted = false;
      s.path = [];
    }

    s.repath -= dt;
    if (s.mode === 'chase' && s.repath <= 0) {
      s.repath = SENTINEL.repathEvery;
      s.path = bfsPath(grid, cols, rows, Math.floor(s.x), Math.floor(s.y),
        Math.floor(player.x), Math.floor(player.y)) || [];
    } else if (s.mode === 'patrol' && s.path.length === 0) {
      const spots = state.floorCellsList;
      const [tx, ty] = spots[Math.floor(Math.random() * spots.length)];
      s.path = bfsPath(grid, cols, rows, Math.floor(s.x), Math.floor(s.y), tx, ty) || [];
    }

    const speed = s.mode === 'alert' ? 0
      : s.mode === 'chase' ? SENTINEL.chaseSpeed : SENTINEL.patrolSpeed;
    let budget = speed * dt;
    while (budget > 0 && s.path.length > 0) {
      const [wx, wy] = s.path[0];
      const dx = wx + 0.5 - s.x;
      const dy = wy + 0.5 - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.05) {
        s.path.shift();
        continue;
      }
      const step = Math.min(budget, d);
      s.x += (dx / d) * step;
      s.y += (dy / d) * step;
      budget -= step;
    }
    s.wobble += dt * (s.mode === 'chase' ? 7 : 3.5);

    if (distToPlayer < SENTINEL.touchDistance && player.invulnerable <= 0
        && state.screen === 'playing') {
      hurtPlayer(state);
      return; // positions just reset; do not process the rest this tick
    }
  }
}

export function update(state, dt, input) {
  state.time += dt;
  updateEffects(state.fx, dt);
  if (state.messageTime > 0) state.messageTime -= dt;
  if (state.comboTimer > 0) state.comboTimer -= dt;
  if (state.flareCooldown > 0) state.flareCooldown -= dt;
  if (state.flare) {
    state.flare.t -= dt;
    if (Math.random() < 0.5) motes(state.fx, state.flare.x, state.flare.y, 1, '#ffd76a');
    if (state.flare.t <= 0) state.flare = null;
  }
  // Portal motes drift even on the title screen, behind the panel.
  if (Math.random() < 0.35) motes(state.fx, state.exit.x, state.exit.y, 1, '#37f2d4');

  if (state.screen !== 'playing') return;
  state.timer += dt;
  state.depthTimer += dt;
  updatePlayer(state, dt, input);
  updatePickups(state);
  if (state.screen !== 'playing') return; // depth cleared / victory mid-tick
  updateSentinels(state, dt);
  refreshVisibility(state);
}
