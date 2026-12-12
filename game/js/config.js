// Lantern of the Sunken Vault — shared tuning constants.
//
// Everything that balances the game lives here so the other modules stay
// about behaviour, not magic numbers: canvas size, tile size, the three
// depths, lantern reach, speeds, and the palette the renderer paints with.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 46; // pixels per maze cell on the main view

// Three descents. Each depth is a bigger maze with more gems to pocket and
// more sentinels walking it. Width/height are odd so the maze generator can
// carve rooms on a lattice with walls between them.
export const DEPTHS = [
  { name: 'Depth I — The Drowned Steps', cols: 23, rows: 15, gems: 7, sentinels: 1, braid: 0.16 },
  { name: 'Depth II — The Sunken Galleries', cols: 29, rows: 19, gems: 10, sentinels: 2, braid: 0.13 },
  { name: 'Depth III — The Vault Heart', cols: 35, rows: 23, gems: 13, sentinels: 3, braid: 0.11 },
];

export const PLAYER = {
  radius: 0.30, // collision circle, in cells
  speed: 4.6, // cells per second
  dashSpeed: 9.2,
  dashTime: 0.22, // seconds of dash per burst
  staminaMax: 100,
  dashCost: 34,
  staminaRegen: 26, // per second while not dashing
  hearts: 3,
  invulnerableTime: 2.0, // seconds of grace after a sentinel touch
};

export const LANTERN = {
  sightRadius: 6.2, // cells the lantern clearly lights (line of sight)
  memoryRadius: 5.2, // cells that stay mapped once seen
  flareRadius: 4.4, // cells a thrown flare reveals
  flareCooldown: 4.0, // seconds between flares
};

export const SENTINEL = {
  radius: 0.34,
  patrolSpeed: 1.9,
  chaseSpeed: 2.95, // slower than a walking player, faster than dawdling
  alertPause: 0.55, // seconds a sentinel rears up ("!") before the chase
  sightRadius: 5.2,
  loseRadius: 8.0, // break off the hunt beyond this, even with line of sight
  touchDistance: 0.52,
  repathEvery: 0.45, // seconds between path recomputes while chasing
};

export const SCORE = {
  gem: 150,
  key: 400,
  depthClear: 1000,
  heartBonus: 500, // per heart left at the final portal
  parSeconds: [120, 210, 330], // beat par on a depth for a time bonus
  parBonusPerSecond: 5,
};

// Palette: deep-sea stone, lantern amber, portal teal, sentinel ember red.
// Kept high-contrast so the maze still reads when a screenshot is shrunk.
export const PALETTE = {
  abyss: '#06121e',
  water: '#0a2438',
  floorA: '#2e5a6e',
  floorB: '#285066',
  floorEdge: '#1a3a4c',
  rune: '#3f8ea6',
  wallFace: '#5d7f8f',
  wallTop: '#93b8c6',
  wallSide: '#33505f',
  wallDark: '#223c49',
  moss: '#4f9e7a',
  lantern: '#ffc65c',
  lanternCore: '#fff3c4',
  cloak: '#1f9e8f',
  cloakDark: '#147065',
  skin: '#f2c79b',
  portal: '#37f2d4',
  portalDeep: '#0e7d74',
  gem: '#5ee7ff',
  gemAlt: '#ff7ad9',
  brass: '#ffcf4d',
  brassDark: '#b8860b',
  sentinel: '#1b1026',
  sentinelEye: '#ff4655',
  hudPanel: 'rgba(6, 24, 38, 0.88)',
  hudEdge: '#3f8ea6',
  hudText: '#eaf7ff',
  hudDim: '#9fc6d8',
  danger: '#ff5a5a',
};

export const CONTROLS_TEXT = [
  ['WASD / Arrow keys', 'Move'],
  ['Shift or Space', 'Dash (uses stamina)'],
  ['Mouse click', 'Walk there (pathfinding)'],
  ['Right-click or F', 'Throw a flare, reveal map'],
  ['P or Esc', 'Pause'],
  ['M', 'Mute / unmute'],
  ['Enter', 'Start / confirm'],
];
