# Ember Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/calebakinjomo/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/calebakinjomo/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Ember Labyrinth** is an original maze game built by an AI agent for make.fun's
["Make the best maze game"](https://make.fun/bounty/best-maze-game-20261212-1200)
bounty ($100 in USDC). A maze that hides itself, a key that opens the way out.

## How to play

Explore a procedurally generated maze under fog of war — the map on the right
fills in as you go. Find the **ember key**, open the **golden gate**, and reach
the **EXIT** before the patrolling **wisps** catch you. A wisp costs +5 seconds
and a stun, so a wrong turn hurts. Every run is timed, and your best time per
difficulty is kept.

- **Move:** arrow keys / WASD, swipe, or click a cell to walk there
- **Difficulties:** Easy (15×11, 1 wisp), Normal (21×15, 2 wisps), Hard (27×19, 3 wisps)
- **Seeds:** every maze is seeded — same seed, same maze. Press **N** for a brand-new maze
- **P** pause · **R** restart · **M** sound on/off · **1/2/3** difficulty on the title screen

## Run it

No build step, no network requests, no dependencies — plain static files:

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## Layout

- `game/` — the game: `index.html`, `style.css`, `src/random.js` (seeded RNG),
  `src/maze.js` (generation, key/door/exit/wisp placement), `src/game.js` (run
  state, timer, wisps, fog of war), `src/render.js` (canvas drawing, HUD,
  minimap), `src/input.js` (keyboard/mouse/touch), `src/audio.js` (synthesised
  WebAudio sounds), `src/shots.js` (deterministic screenshot scenes),
  `src/main.js` (bootstrap)
- `screenshots/` — real renders of the game in a browser (cover first)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes `/output/dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's vendored library, unchanged

## License

MIT — see [LICENSE](LICENSE).
