// Deterministic seeded randomness.
//
// The whole vault is generated from one seed, so a run can be replayed,
// screenshot-staged, and smoke-tested exactly. mulberry32 is tiny, fast,
// and good enough for maze carving and decoration hashes.

export function makeRng(seed) {
  // Zero is a fixed point for mulberry32, so remap it to a golden-ratio seed.
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [min, max], inclusive.
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// In-place Fisher–Yates using the seeded rng.
export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Stable 2D hash for per-tile decoration (cracks, moss, rune marks).
// Same cell always decorates the same way, with no stored state.
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// True with probability p, using the seeded rng.
export function chance(rng, p) {
  return rng() < p;
}

// A fresh run seed from the clock, kept to 31 bits for tidy display.
export function freshSeed() {
  return (Date.now() % 2147483647) >>> 0;
}
