// Screenshot scenes behind ?shot=title|play|win|hard. Each one plays the real
// rules forward from a fresh maze for a fixed number of steps, steered by a
// simple autopilot (follow the shortest route to the key, then to the exit),
// so every frame is what a real game looks like and the same seed always
// gives the same frame.

import { bfsPath } from './maze.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './game.js';

const STEP = 1 / 60;
/** How far along the key-then-exit route the play scene stops (mid-run).
 * 0.78 puts the runner past the ember key with the gate open and most of
 * the maze explored, so the cover shows the maze, the open gate and a
 * well-filled minimap instead of mostly fog. */
const PLAY_FRACTION = 0.78;
/** Hard cap on simulated seconds, so a scene always finishes. */
const SIM_LIMIT_SECONDS = 600;

/** The autopilot's next step: toward the key until it is held, then the exit. */
function autopilotDirection(game) {
  const maze = game.maze;
  const target = game.hasKey ? maze.exit : maze.key;
  const blocked = game.doorOpen ? null : maze.door;
  const path = bfsPath(maze, game.player.x, game.player.y, target.x, target.y, blocked);
  if (path.length < 2) return null;
  const next = path[1];
  return { dx: Math.sign(next.x - game.player.x), dy: Math.sign(next.y - game.player.y) };
}

/** Run the game forward with the autopilot until `stop` says to stop. */
function simulate(game, stop) {
  game.screen = SCREEN_PLAY;
  game.started = true;
  for (let step = 0; step < SIM_LIMIT_SECONDS / STEP; step += 1) {
    if (game.screen === SCREEN_WON) break;
    if (stop(game, step)) break;
    const dir = autopilotDirection(game);
    if (dir) game.tryMove(dir);
    game.step(STEP);
  }
}

/**
 * Set `game` to the named scene and return the screen to show. Any other
 * name is the title screen.
 */
export function stageShot(name, game) {
  if (name === 'play') {
    game.newMaze('normal', 7);
    const route = bfsPath(game.maze, 0, 0, game.maze.key.x, game.maze.key.y, game.maze.door)
      .concat(bfsPath(game.maze, game.maze.key.x, game.maze.key.y, game.maze.exit.x, game.maze.exit.y).slice(1));
    const stopAfter = Math.floor(route.length * PLAY_FRACTION);
    simulate(game, (g) => g.moves >= stopAfter);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'win') {
    game.newMaze('normal', 7);
    simulate(game, () => false);
    return { screen: game.screen === SCREEN_WON ? SCREEN_WON : SCREEN_PLAY };
  }
  if (name === 'hard') {
    game.newMaze('hard', 21);
    const route = bfsPath(game.maze, 0, 0, game.maze.key.x, game.maze.key.y, game.maze.door)
      .concat(bfsPath(game.maze, game.maze.key.x, game.maze.key.y, game.maze.exit.x, game.maze.exit.y).slice(1));
    const stopAfter = Math.floor(route.length * 0.55); // hard: further in, more maze visible
    simulate(game, (g) => g.moves >= stopAfter);
    return { screen: SCREEN_PLAY };
  }
  game.newMaze('normal', 7);
  game.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE };
}
