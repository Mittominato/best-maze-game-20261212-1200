# Lantern of the Sunken Vault — Maze Game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Mittominato/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Mittominato/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern of the Sunken Vault** is a complete, original top-down maze
adventure that runs offline in a desktop browser from static files — no
network request, no build step, no image or audio assets. You descend
three flooded depths with one lantern: chart the maze as you go, find each
depth's brass key, dodge the sentinels hunting in the dark, and reach the
glowing portal whose beacon pierces the fog. Every run is timed and
step-counted.

## How to play

| Control | Action |
|---|---|
| WASD / Arrow keys | Move |
| Shift or Space | Dash (uses stamina) |
| Mouse click | Walk to that spot (pathfinding) |
| Right-click or F | Throw a flare — reveals that part of the map |
| P or Esc | Pause |
| M | Mute / unmute |
| Enter | Start / confirm |

Press **ENTER** on the title screen to descend.

## The descent

- **A maze you can see** — procedurally generated stone vaults (seeded,
  so runs are reproducible), braided with loops so a chase is escapable.
  Three depths, each larger than the last: 23×15, 29×19, 35×23.
- **A way out worth finding** — each depth's portal is chained shut until
  you carry its brass key, hidden in a dead end. The portal's teal beacon
  shines through the fog, so the goal is always marked — reaching it is
  the problem.
- **A map that fills as you go** — the chart in the corner inks in every
  corridor your lantern has seen, with your position, seen gems and key,
  lit shrines, and the portal. Explored cells stay dimly visible in the
  main view; the rest is darkness.
- **A run that is timed and counted** — big timer, step counter, gem
  count, hearts, and score in the HUD; victory and game-over screens
  report time, steps, gems, depths cleared, and score.
- **Sentinels** patrol the vault and chase on sight. A touch costs a
  heart and throws you back to your checkpoint (light the shrine to move
  it). Dash, flares, and loop corridors are how you shake them.
- **Gems** hide in the spurs for score; clearing a depth under par pays a
  time bonus, and finishing with hearts to spare pays too.
- Sound is synthesised live with the Web Audio API — gem chimes that rise
  with your combo, sentinel alarms, portal swells, and a low water drone.

## How to run

Serve `game/` with any static server and open `game/index.html`, for
example:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

The game loads nothing from the network. Sound starts after the first
keypress or click.

## Screenshots

`?shot=cover`, `?shot=title`, `?shot=deep`, and `?shot=victory` stage
seeded moments through the real game code — used only to take the
screenshots in `screenshots/`. Add `&seed=N` to stage a different vault.

## Layout

- `game/js/config.js` — tuning, depths, palette
- `game/js/random.js` — seeded RNG and tile hashes
- `game/js/maze-gen.js` — maze carving, BFS paths, line of sight
- `game/js/world.js` — run state and rules (movement, sentinels, pickups)
- `game/js/input.js` — keyboard and mouse orders
- `game/js/render.js` — canvas painting, HUD, screens
- `game/js/minimap.js` — the filling chart
- `game/js/audio.js` — synthesised sound
- `game/js/effects.js` — particles, floaters, shake
- `game/js/shots.js` — staged screenshot states
- `game/js/main.js` — boot and fixed-step loop
- `main.ts` — copies `game/` + `screenshots/` to the output and writes
  `dossier.json` via the vendored make.fun library

Every run draws a fresh seed, so no two descents share a layout; the
chart, timer, and step counter make each attempt directly comparable
with the last.

MIT licensed. Built for the make.fun best-maze-game bounty.
