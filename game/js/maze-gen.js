// Procedural maze generation and grid queries.
//
// Mazes are carved with a recursive-backtracker walk on an odd lattice,
// then "braided": a fraction of dead-end walls are knocked through so the
// vault has loops to escape a sentinel through instead of only cul-de-sacs.
// Everything is seeded, so depth layouts are reproducible per run seed.

import { makeRng, shuffle } from './random.js';

export const WALL = 1;
export const FLOOR = 0;

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

export function inBounds(cols, rows, x, y) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

export function isWall(grid, cols, rows, x, y) {
  if (!inBounds(cols, rows, x, y)) return true; // outside the vault is stone
  return grid[cellIndex(cols, x, y)] === WALL;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// Floor neighbours of a cell — patrol and placement helpers share this.
export function floorNeighbours(grid, cols, rows, x, y) {
  const out = [];
  for (const [dx, dy] of DIRS) {
    if (!isWall(grid, cols, rows, x + dx, y + dy)) out.push([x + dx, y + dy]);
  }
  return out;
}

// Carve one maze. Returns { grid, cols, rows } with grid a Uint8Array.
export function generateMaze(seed, cols, rows, braidChance) {
  const rng = makeRng(seed);
  const grid = new Uint8Array(cols * rows).fill(WALL);

  // Recursive backtracker, iterative so big depths cannot blow the stack.
  const stack = [[1, 1]];
  grid[cellIndex(cols, 1, 1)] = FLOOR;
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2;
      const ny = cy + dy * 2;
      if (inBounds(cols, rows, nx, ny) && grid[cellIndex(cols, nx, ny)] === WALL) {
        options.push([dx, dy, nx, ny]);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [dx, dy, nx, ny] = options[Math.floor(rng() * options.length)];
    grid[cellIndex(cols, cx + dx, cy + dy)] = FLOOR; // knock the wall between
    grid[cellIndex(cols, nx, ny)] = FLOOR;
    stack.push([nx, ny]);
  }

  // Braid: open some interior walls that join two floor cells, making loops.
  const candidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[cellIndex(cols, x, y)] !== WALL) continue;
      const horiz = grid[cellIndex(cols, x - 1, y)] === FLOOR && grid[cellIndex(cols, x + 1, y)] === FLOOR;
      const vert = grid[cellIndex(cols, x, y - 1)] === FLOOR && grid[cellIndex(cols, x, y + 1)] === FLOOR;
      if (horiz !== vert) candidates.push([x, y]); // exactly one axis: a loop, not a plaza
    }
  }
  shuffle(rng, candidates);
  const toOpen = Math.floor(candidates.length * braidChance);
  for (let i = 0; i < toOpen; i++) {
    const [x, y] = candidates[i];
    grid[cellIndex(cols, x, y)] = FLOOR;
  }

  return { grid, cols, rows };
}

// Breadth-first distances from (sx, sy) over floor cells. -1 = unreachable.
export function bfsDistances(grid, cols, rows, sx, sy) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [sx, sy];
  dist[cellIndex(cols, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    const d = dist[cellIndex(cols, x, y)];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(cols, rows, nx, ny) && grid[cellIndex(cols, nx, ny)] === FLOOR
          && dist[cellIndex(cols, nx, ny)] === -1) {
        dist[cellIndex(cols, nx, ny)] = d + 1;
        queue.push(nx, ny);
      }
    }
  }
  return dist;
}

// Shortest floor path from start to goal as [[x, y], ...] (start excluded,
// goal included), or null when the goal is walled off.
export function bfsPath(grid, cols, rows, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  if (isWall(grid, cols, rows, tx, ty)) return null;
  const cameFrom = new Int32Array(cols * rows).fill(-2);
  const queue = [sx, sy];
  cameFrom[cellIndex(cols, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(cols, rows, nx, ny) && grid[cellIndex(cols, nx, ny)] === FLOOR
          && cameFrom[cellIndex(cols, nx, ny)] === -2) {
        cameFrom[cellIndex(cols, nx, ny)] = cellIndex(cols, x, y);
        queue.push(nx, ny);
      }
    }
  }
  if (cameFrom[cellIndex(cols, tx, ty)] === -2) return null;
  const path = [];
  let cur = cellIndex(cols, tx, ty);
  while (cur !== -1) {
    path.push([cur % cols, Math.floor(cur / cols)]);
    cur = cameFrom[cur];
  }
  path.reverse();
  path.shift(); // drop the start cell; callers walk to the rest
  return path;
}

// All floor cells, optionally only those at least `minDist` steps (BFS)
// from a point — used to place the key, gems, and sentinels away from spawn.
export function floorCells(grid, cols, rows, distMap = null, minDist = 0) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (grid[cellIndex(cols, x, y)] !== FLOOR) continue;
      if (distMap && distMap[cellIndex(cols, x, y)] < minDist) continue;
      cells.push([x, y]);
    }
  }
  return cells;
}

// Line of sight between two cell centres: sample along the segment and
// fail if any intermediate sample lands inside a wall cell. Endpoints
// themselves may be walls (so a wall face can still be "seen" and mapped).
export function hasLineOfSight(grid, cols, rows, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) * 4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = Math.floor(x0 + dx * t + 0.5);
    const cy = Math.floor(y0 + dy * t + 0.5);
    if (cx === x1 && cy === y1) continue;
    if (isWall(grid, cols, rows, cx, cy)) return false;
  }
  return true;
}

// Dead-end floor cells (exactly one floor neighbour): good hiding spots
// for the brass key and gems, rewarding players who check every spur.
export function deadEnds(grid, cols, rows) {
  const ends = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[cellIndex(cols, x, y)] !== FLOOR) continue;
      if (floorNeighbours(grid, cols, rows, x, y).length === 1) ends.push([x, y]);
    }
  }
  return ends;
}
