// Game state: the run itself. Owns the maze, the player's smooth movement,
// the timer, the best times, the wisps, the fog-of-war map that fills as
// you explore, and the title / playing / paused / won screens.

import { bfsDistances, bfsPath, canPass, cellIndex, DIRS, DIFFICULTIES, generateMaze } from './maze.js';
import { mulberry32 } from './random.js';
import { sounds } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WON = 'won';

const PLAYER_SPEED = 6.8; // cells per second
const WISP_HIT_PENALTY = 5; // seconds added to the timer
const STUN_SECONDS = 0.9;

function bestKey(difficulty) {
  return `ember-labyrinth-best-${difficulty}`;
}

export function loadBest(difficulty) {
  try {
    const raw = window.localStorage.getItem(bestKey(difficulty));
    const value = raw === null ? null : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function saveBest(difficulty, seconds) {
  try {
    window.localStorage.setItem(bestKey(difficulty), String(seconds));
  } catch {
    // Private mode or no storage: the run still counts, it just is not kept.
  }
}

/** Format seconds as mm:ss.cc. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.--';
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}`;
}

export class Game {
  constructor() {
    this.screen = SCREEN_TITLE;
    this.difficulty = 'normal';
    this.seed = 7;
    this.maze = null;
    this.player = { x: 0, y: 0, px: 0, py: 0, dir: { dx: 1, dy: 0 }, moving: false };
    this.desiredDir = null;
    this.autoPath = null; // list of cells to walk, from a click
    this.time = 0;
    this.started = false;
    this.moves = 0;
    this.hasKey = false;
    this.doorOpen = false;
    this.explored = null; // Uint8Array, 1 once a cell has been seen
    this.wisps = [];
    this.stun = 0;
    this.flash = 0; // red flash after a wisp hit, seconds left
    this.best = loadBest(this.difficulty);
    this.newBest = false;
    this.winTime = null;
    this.status = 'Ember Labyrinth';
    this.rng = mulberry32(1);
    this.newMaze(this.difficulty, this.seed);
    this.screen = SCREEN_TITLE;
  }

  newMaze(difficulty, seed) {
    this.difficulty = difficulty;
    this.seed = seed;
    this.maze = generateMaze(difficulty, seed);
    this.player = { x: 0, y: 0, px: 0, py: 0, dir: { dx: 1, dy: 0 }, moving: false };
    this.desiredDir = null;
    this.autoPath = null;
    this.time = 0;
    this.started = false;
    this.moves = 0;
    this.hasKey = false;
    this.doorOpen = false;
    this.explored = new Uint8Array(this.maze.cols * this.maze.rows);
    this.stun = 0;
    this.flash = 0;
    this.best = loadBest(difficulty);
    this.newBest = false;
    this.winTime = null;
    this.rng = mulberry32(seed ^ 0x9e3779b9);
    this.wisps = this.maze.wisps.map((spawn) => ({
      x: spawn.x, y: spawn.y, px: spawn.x, py: spawn.y,
      dir: { dx: 0, dy: 0 }, lastDx: 0, lastDy: 0, progress: 0, speed: this.maze.wispSpeed,
    }));
    this.revealAround(0, 0);
    this.status = `New maze, seed ${seed}, ${DIFFICULTIES[difficulty].label}`;
  }

  /** Mark every cell within sight of (x, y) as explored (fog-of-war fill). */
  revealAround(x, y) {
    const dist = bfsDistances(this.maze, x, y);
    const sight = this.maze.sight;
    for (let i = 0; i < dist.length; i += 1) {
      if (dist[i] !== -1 && dist[i] <= sight) this.explored[i] = 1;
    }
  }

  exploredCount() {
    let n = 0;
    for (let i = 0; i < this.explored.length; i += 1) n += this.explored[i];
    return n;
  }

  startRun() {
    if (this.screen !== SCREEN_TITLE && this.screen !== SCREEN_WON) return;
    this.screen = SCREEN_PLAY;
    this.status = 'Find the ember key, open the gate, reach the golden exit.';
    sounds.unlock();
  }

  togglePause() {
    if (this.screen === SCREEN_PLAY) {
      this.screen = SCREEN_PAUSED;
      this.status = 'Paused.';
    } else if (this.screen === SCREEN_PAUSED) {
      this.screen = SCREEN_PLAY;
      this.status = 'Back in the maze.';
    }
  }

  restart() {
    this.newMaze(this.difficulty, this.seed);
    this.screen = SCREEN_PLAY;
    this.status = 'Run restarted. Same maze, same seed.';
  }

  newRandomMaze() {
    const seed = (Math.floor(Math.random() * 2147483646) + 1) >>> 0;
    this.newMaze(this.difficulty, seed);
    this.screen = SCREEN_PLAY;
    this.status = `New maze, seed ${seed}.`;
  }

  setDifficulty(difficulty) {
    if (!DIFFICULTIES[difficulty]) return;
    this.newMaze(difficulty, this.seed);
    this.screen = SCREEN_TITLE;
  }

  /** A cell the player may step into: open passage, and not a shut door. */
  passable(x, y) {
    if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) return false;
    if (this.maze.door.x === x && this.maze.door.y === y && !this.doorOpen) return false;
    return true;
  }

  tryMove(dir) {
    if (this.screen !== SCREEN_PLAY || this.stun > 0) return;
    this.autoPath = null;
    this.desiredDir = dir;
    if (!this.started) {
      this.started = true;
      this.status = 'Timer running. Find the key, then the exit.';
    }
  }

  /** Click-to-move: walk the shortest route to a reachable cell. */
  walkTo(cx, cy) {
    if (this.screen !== SCREEN_PLAY || this.stun > 0) return false;
    if (!this.passable(cx, cy)) return false;
    const blocked = this.doorOpen ? null : this.maze.door;
    const path = bfsPath(this.maze, this.player.x, this.player.y, cx, cy, blocked);
    if (path.length < 2) return false;
    this.autoPath = path.slice(1);
    if (!this.started) {
      this.started = true;
      this.status = 'Timer running. Find the key, then the exit.';
    }
    return true;
  }

  /** The next direction: queued key, then the click path, then keep going. */
  nextDirection() {
    if (this.desiredDir) {
      const dir = this.desiredDir;
      this.desiredDir = null;
      this.lastDirFresh = true;
      return dir;
    }
    this.lastDirFresh = false;
    if (this.autoPath && this.autoPath.length > 0) {
      const next = this.autoPath[0];
      return { dx: Math.sign(next.x - this.player.x), dy: Math.sign(next.y - this.player.y) };
    }
    return this.player.dir;
  }

  step(dt) {
    if (this.screen !== SCREEN_PLAY) return;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    if (this.stun > 0) {
      this.stun = Math.max(0, this.stun - dt);
      return;
    }
    if (this.started) this.time += dt;
    this.stepPlayer(dt);
    this.stepWisps(dt);
    this.checkWispHit();
  }

  stepPlayer(dt) {
    const p = this.player;
    if (!p.moving) {
      const dir = this.nextDirection();
      const nx = p.x + dir.dx;
      const ny = p.y + dir.dy;
      if (canPass(this.maze, p.x, p.y, dir) && this.passable(nx, ny)) {
        p.dir = dir;
        p.moving = true;
        p.fromX = p.x;
        p.fromY = p.y;
        p.toX = nx;
        p.toY = ny;
        p.progress = 0;
      } else if (this.autoPath && this.autoPath.length > 0) {
        // The click path hit a shut door: stop walking there.
        this.autoPath = null;
        sounds.bump();
      } else if (this.lastDirFresh) {
        // Tried to walk into a wall: a soft bump, no movement.
        sounds.bump();
      }
      return;
    }
    p.progress += (PLAYER_SPEED * dt);
    if (p.progress >= 1) {
      p.x = p.toX;
      p.y = p.toY;
      p.px = p.x;
      p.py = p.y;
      p.moving = false;
      p.progress = 0;
      this.moves += 1;
      this.revealAround(p.x, p.y);
      if (this.autoPath && this.autoPath.length > 0
        && this.autoPath[0].x === p.x && this.autoPath[0].y === p.y) {
        this.autoPath.shift();
      }
      this.onArrive(p.x, p.y);
    } else {
      p.px = p.fromX + (p.toX - p.fromX) * p.progress;
      p.py = p.fromY + (p.toY - p.fromY) * p.progress;
    }
  }

  onArrive(x, y) {
    sounds.step();
    if (!this.hasKey && x === this.maze.key.x && y === this.maze.key.y) {
      this.hasKey = true;
      this.doorOpen = true;
      sounds.door();
      this.status = 'Ember key found! The golden gate stands open — run for the exit.';
    }
    if (x === this.maze.exit.x && y === this.maze.exit.y) {
      this.winRun();
    }
  }

  winRun() {
    this.screen = SCREEN_WON;
    this.winTime = this.time;
    this.newBest = this.best === null || this.time < this.best;
    if (this.newBest) {
      this.best = this.time;
      saveBest(this.difficulty, this.time);
    }
    sounds.win();
    this.status = this.newBest
      ? `Escaped in ${formatTime(this.time)} — a new best time!`
      : `Escaped in ${formatTime(this.time)}. Best: ${formatTime(this.best)}.`;
  }

  stepWisps(dt) {
    for (const w of this.wisps) {
      if (w.progress === 0 && w.dir.dx === 0 && w.dir.dy === 0) {
        // Pick a new patrol step: a random open neighbour, never straight back
        // unless the corridor ends.
        const options = DIRS.filter((dir) => canPass(this.maze, w.x, w.y, dir));
        const forward = options.filter((dir) => !(dir.dx === -w.lastDx && dir.dy === -w.lastDy));
        const pick = (forward.length > 0 ? forward : options)[Math.floor(this.rng() * (forward.length > 0 ? forward.length : options.length))];
        if (pick) {
          w.dir = pick;
          w.lastDx = pick.dx;
          w.lastDy = pick.dy;
        }
      }
      if (w.dir.dx === 0 && w.dir.dy === 0) continue;
      w.progress += (w.speed * dt);
      if (w.progress >= 1) {
        w.x += w.dir.dx;
        w.y += w.dir.dy;
        w.px = w.x;
        w.py = w.y;
        w.progress = 0;
        w.dir = { dx: 0, dy: 0 };
      } else {
        w.px = w.x + w.dir.dx * w.progress;
        w.py = w.y + w.dir.dy * w.progress;
      }
    }
  }

  checkWispHit() {
    if (this.stun > 0) return;
    for (const w of this.wisps) {
      const dx = w.px - this.player.px;
      const dy = w.py - this.player.py;
      if (dx * dx + dy * dy < 0.36) {
        this.time += WISP_HIT_PENALTY;
        this.stun = STUN_SECONDS;
        this.flash = 0.6;
        sounds.wisp();
        this.status = `A wisp caught you! +${WISP_HIT_PENALTY}s penalty.`;
        // The wisp burns out and re-forms at the spawn farthest from the
        // player, so it can never reappear on top of you and chain-hit
        // you the moment the stun wears off.
        let far = this.maze.wisps[0];
        let farDist = -1;
        for (const spawn of this.maze.wisps) {
          const ddx = spawn.x - this.player.x;
          const ddy = spawn.y - this.player.y;
          const d = ddx * ddx + ddy * ddy;
          if (d > farDist) {
            farDist = d;
            far = spawn;
          }
        }
        w.x = far.x;
        w.y = far.y;
        w.px = far.x;
        w.py = far.y;
        w.progress = 0;
        w.dir = { dx: 0, dy: 0 };
        return;
      }
    }
  }
}
