// The maze itself: seeded generation, distances, and where the key, the
// locked door, the exit and the wisps go. A maze is a grid of cells; each
// cell holds a bitmask of the walls around it (N=1, E=2, S=4, W=8).

import { mulberry32, randInt, shuffled } from './random.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

export const DIFFICULTIES = {
  easy: { label: 'Easy', cols: 15, rows: 11, wisps: 1, wispSpeed: 1.9, sight: 6 },
  normal: { label: 'Normal', cols: 21, rows: 15, wisps: 2, wispSpeed: 2.3, sight: 6 },
  hard: { label: 'Hard', cols: 27, rows: 19, wisps: 3, wispSpeed: 2.7, sight: 5 },
};

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

/** True when no wall stands between (x, y) and its neighbour in `dir`. */
export function canPass(maze, x, y, dir) {
  if (!inBounds(maze, x, y)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & dir.wall) === 0;
}

/** Breadth-first distances from (sx, sy) through open passages. `blocked` is
 * an optional cell treated as impassable (the locked door, when checking
 * that the key stays reachable without it). */
export function bfsDistances(maze, sx, sy, blocked = null) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const { x, y } = queue[head];
    const d = dist[cellIndex(maze, x, y)];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (canPass(maze, x, y, dir) && inBounds(maze, nx, ny) && dist[cellIndex(maze, nx, ny)] === -1) {
        if (blocked && nx === blocked.x && ny === blocked.y) continue;
        dist[cellIndex(maze, nx, ny)] = d + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

/** Shortest open path from (sx, sy) to (tx, ty), as a list of cells.
 * `blocked` is an optional cell treated as impassable. */
export function bfsPath(maze, sx, sy, tx, ty, blocked = null) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  prev[cellIndex(maze, sx, sy)] = cellIndex(maze, sx, sy);
  for (let head = 0; head < queue.length; head += 1) {
    const { x, y } = queue[head];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!canPass(maze, x, y, dir) || !inBounds(maze, nx, ny)) continue;
      if (blocked && nx === blocked.x && ny === blocked.y) continue;
      if (prev[cellIndex(maze, nx, ny)] !== -1) continue;
      prev[cellIndex(maze, nx, ny)] = cellIndex(maze, x, y);
      if (nx === tx && ny === ty) {
        const path = [{ x: tx, y: ty }];
        let at = cellIndex(maze, tx, ty);
        while (at !== cellIndex(maze, sx, sy)) {
          at = prev[at];
          path.unshift({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return [];
}

/**
 * Build one maze for a difficulty and seed. The exit is the cell farthest
 * from the start; the ember key sits deep in the maze, and the cell just
 * before the exit is a locked door that only the key opens, so the shortest
 * route is never just a straight dash. Wisps spawn far from the start.
 */
export function generateMaze(difficultyKey, seed) {
  const def = DIFFICULTIES[difficultyKey] ?? DIFFICULTIES.normal;
  const rng = mulberry32(seed);
  const cols = def.cols;
  const rows = def.rows;
  const walls = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);

  // Recursive backtracker: carve a perfect maze (exactly one route between
  // any two cells), then knock a few extra walls out so a wrong turn can
  // loop back instead of always dead-ending.
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = shuffled(rng, DIRS).filter((dir) => {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      return inBounds({ cols, rows }, nx, ny) && !visited[ny * cols + nx];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[0];
    const nx = cur.x + dir.dx;
    const ny = cur.y + dir.dy;
    walls[cur.y * cols + cur.x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  const loops = Math.floor((cols * rows) / 28);
  for (let i = 0; i < loops; i += 1) {
    const x = randInt(rng, 0, cols - 2);
    const y = randInt(rng, 0, rows - 1);
    if ((walls[y * cols + x] & WALL_E) !== 0) {
      walls[y * cols + x] &= ~WALL_E;
      walls[y * cols + x + 1] &= ~WALL_W;
    }
  }

  const maze = { cols, rows, walls, difficulty: difficultyKey, seed };
  const start = { x: 0, y: 0 };
  const dist = bfsDistances(maze, start.x, start.y);

  // Exit: the farthest cell from the start.
  let exit = start;
  let farthest = -1;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (dist[y * cols + x] > farthest) {
        farthest = dist[y * cols + x];
        exit = { x, y };
      }
    }
  }
  maze.exit = exit;
  maze.start = start;

  // Door: the cell on the shortest start-to-exit route that sits right
  // before the exit, so the exit is sealed until the key is found.
  const route = bfsPath(maze, start.x, start.y, exit.x, exit.y);
  maze.door = route.length >= 2 ? route[route.length - 2] : { x: exit.x, y: exit.y };
  maze.shortest = route.length - 1;

  // Key: a cell at least 55% as far out as the exit, but not the exit — and
  // reachable WITHOUT passing through the door, or the maze could deadlock.
  const distNoDoor = bfsDistances(maze, start.x, start.y, maze.door);
  const keyCandidates = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const d = distNoDoor[y * cols + x];
      if (d >= Math.floor(farthest * 0.55) && d < farthest && !(x === 0 && y === 0)) {
        keyCandidates.push({ x, y, d });
      }
    }
  }
  const key = keyCandidates.length > 0
    ? keyCandidates[Math.floor(rng() * keyCandidates.length)]
    : { x: exit.x, y: exit.y };
  maze.key = { x: key.x, y: key.y };

  // Wisps: spawn cells far from the start, spread apart.
  maze.wisps = [];
  const wispCells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const d = dist[y * cols + x];
      if (d >= Math.floor(farthest * 0.4)) wispCells.push({ x, y, d });
    }
  }
  const shuffledSpawns = shuffled(rng, wispCells);
  for (let i = 0; i < def.wisps && i < shuffledSpawns.length; i += 1) {
    maze.wisps.push({ x: shuffledSpawns[i].x, y: shuffledSpawns[i].y });
  }
  maze.wispSpeed = def.wispSpeed;
  maze.sight = def.sight;
  return maze;
}
