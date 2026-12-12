// Rendering: everything the player sees, on one canvas. Bold palette — deep
// indigo night, warm amber walls, a teal runner, a golden exit — so the game
// reads instantly even shrunk to a contact sheet. The fog-of-war overlay is
// drawn per cell: unexplored cells stay almost black, explored ones dim,
// cells near the player are fully lit.

import { WALL_E, WALL_N, WALL_S, WALL_W, cellIndex, DIRS, canPass, inBounds } from './maze.js';
import { DIFFICULTIES } from './maze.js';
import { SCREEN_PAUSED, SCREEN_TITLE, SCREEN_WON, formatTime } from './game.js';
import { isMuted } from './audio.js';

const W = 1280;
const H = 800;
const HUD_H = 64;
const PANEL_X = 960;
const PANEL_W = 296;
const MAZE_X0 = 24;
const MAZE_Y0 = 76;
const MAZE_W = 912;
const MAZE_H = 700;

const COLORS = {
  bg: '#0b0e22',
  bg2: '#11142e',
  floor: '#1b2044',
  floorAlt: '#171b3a',
  wall: '#ffb454',
  wallEdge: '#ff8c1a',
  // Unexplored walls stay dim but visible: the maze's shape reads faintly
  // through the fog (a screenshot shows a maze, not a black field) while
  // the key, door, exit and wisps stay hidden until explored.
  wallDark: '#5b628f',
  player: '#2de1c2',
  playerDark: '#0e8f7d',
  exit: '#ffd166',
  exitCore: '#fff3c4',
  key: '#ffd166',
  door: '#ffb454',
  wisp: '#ff5d8f',
  wispCore: '#ffc2d4',
  text: '#f2f4ff',
  muted: '#9aa3c7',
  panel: '#141836',
  panelEdge: '#2a2f55',
  danger: '#ff5d5d',
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Where the maze sits on the canvas for this game's size. */
export function mazeLayout(game) {
  const cell = Math.floor(Math.min(MAZE_W / game.maze.cols, MAZE_H / game.maze.rows));
  const w = cell * game.maze.cols;
  const h = cell * game.maze.rows;
  return {
    cell,
    x: MAZE_X0 + Math.floor((MAZE_W - w) / 2),
    y: MAZE_Y0 + Math.floor((MAZE_H - h) / 2),
    w,
    h,
  };
}

/** Which maze cell a canvas point falls in, or null. */
export function cellAtPoint(game, px, py) {
  const layout = mazeLayout(game);
  const cx = Math.floor((px - layout.x) / layout.cell);
  const cy = Math.floor((py - layout.y) / layout.cell);
  if (cx < 0 || cy < 0 || cx >= game.maze.cols || cy >= game.maze.rows) return null;
  return { x: cx, y: cy };
}

/** Whether a canvas point falls on a title-screen difficulty button. */
export function titleButtonAt(game, px, py) {
  if (game.screen !== SCREEN_TITLE) return null;
  const buttons = titleButtons();
  for (const b of buttons) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.difficulty;
  }
  return null;
}

function titleButtons() {
  const keys = ['easy', 'normal', 'hard'];
  const bw = 170;
  const bh = 54;
  const gap = 24;
  const total = bw * 3 + gap * 2;
  const x0 = (W - total) / 2;
  const y = 470;
  return keys.map((difficulty, i) => ({
    difficulty,
    x: x0 + i * (bw + gap),
    y,
    w: bw,
    h: bh,
  }));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function draw(game, now) {
    drawBackground();
    drawHud(game);
    drawMaze(game, now);
    drawPanel(game);
    if (game.screen === SCREEN_TITLE) drawTitle(game, now);
    if (game.screen === SCREEN_PAUSED) drawPaused();
    if (game.screen === SCREEN_WON) drawWon(game);
    if (game.flash > 0) {
      ctx.fillStyle = `rgba(255, 60, 60, ${(game.flash * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, COLORS.bg2);
    grad.addColorStop(1, COLORS.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  function drawHud(game) {
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(0, 0, W, HUD_H);
    ctx.fillStyle = COLORS.panelEdge;
    ctx.fillRect(0, HUD_H - 2, W, 2);

    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.exit;
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER LABYRINTH', 24, HUD_H / 2 + 1);

    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(`${DIFFICULTIES[game.difficulty].label}  ·  seed ${game.seed}`, 300, HUD_H / 2 + 1);

    // Timer: the run's headline number.
    ctx.textAlign = 'center';
    ctx.fillStyle = game.started ? COLORS.text : COLORS.muted;
    ctx.font = '800 34px ui-monospace, monospace';
    ctx.fillText(formatTime(game.time), 640, HUD_H / 2 + 1);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('TIME', 640, HUD_H / 2 - 24);

    ctx.textAlign = 'right';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`Best ${formatTime(game.best)}`, 900, HUD_H / 2 - 11);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`Moves ${game.moves}   ${game.hasKey ? 'Key ✓' : 'Key ✗'}`, 900, HUD_H / 2 + 13);

    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(isMuted() ? 'M: sound off' : 'M: sound on', 1130, HUD_H / 2 + 1);
  }

  function drawMaze(game, now) {
    const maze = game.maze;
    const layout = mazeLayout(game);
    const { cell } = layout;

    // Floor.
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? COLORS.floor : COLORS.floorAlt;
        ctx.fillRect(layout.x + x * cell, layout.y + y * cell, cell, cell);
      }
    }

    // Exit beacon: a soft golden glow even through the fog, so the goal is
    // always findable — the maze stays hidden, the destination does not.
    const exit = maze.exit;
    const ecx = layout.x + (exit.x + 0.5) * cell;
    const ecy = layout.y + (exit.y + 0.5) * cell;
    const beacon = ctx.createRadialGradient(ecx, ecy, 2, ecx, ecy, cell * 2.6);
    beacon.addColorStop(0, 'rgba(255, 209, 102, 0.30)');
    beacon.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = beacon;
    ctx.fillRect(ecx - cell * 2.6, ecy - cell * 2.6, cell * 5.2, cell * 5.2);

    // Walls: warm amber, drawn with a glow on lit cells.
    ctx.lineCap = 'round';
    const wallW = Math.max(3, Math.round(cell * 0.14));
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const walls = maze.walls[cellIndex(maze, x, y)];
        const explored = game.explored[cellIndex(maze, x, y)] === 1;
        const px = layout.x + x * cell;
        const py = layout.y + y * cell;
        ctx.strokeStyle = explored ? COLORS.wall : COLORS.wallDark;
        ctx.lineWidth = wallW;
        ctx.shadowColor = explored ? 'rgba(255, 140, 26, 0.55)' : 'transparent';
        ctx.shadowBlur = explored ? 7 : 0;
        if ((walls & WALL_N) !== 0) line(px, py, px + cell, py);
        if ((walls & WALL_W) !== 0) line(px, py, px, py + cell);
        if (x === maze.cols - 1 && (walls & WALL_E) !== 0) line(px + cell, py, px + cell, py + cell);
        if (y === maze.rows - 1 && (walls & WALL_S) !== 0) line(px, py + cell, px + cell, py + cell);
      }
    }
    ctx.shadowBlur = 0;

    drawDoor(game, layout, now);
    drawKey(game, layout, now);
    drawExit(game, layout, now);
    drawWisps(game, layout, now);
    drawPlayer(game, layout, now);
    drawFog(game, layout);
    drawMazeBorder(layout);
  }

  function line(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawDoor(game, layout, now) {
    const maze = game.maze;
    const door = maze.door;
    if (game.explored[cellIndex(maze, door.x, door.y)] !== 1 && game.screen !== SCREEN_TITLE) return;
    const { cell } = layout;
    const cx = layout.x + (door.x + 0.5) * cell;
    const cy = layout.y + (door.y + 0.5) * cell;
    if (game.doorOpen) {
      // Open gate: two pushed-aside bars, faint.
      ctx.fillStyle = 'rgba(255, 180, 84, 0.35)';
      ctx.fillRect(cx - cell * 0.42, cy - cell * 0.42, cell * 0.1, cell * 0.84);
      ctx.fillRect(cx + cell * 0.32, cy - cell * 0.42, cell * 0.1, cell * 0.84);
      return;
    }
    const pulse = 0.75 + Math.sin(now / 300) * 0.25;
    ctx.save();
    ctx.shadowColor = `rgba(255, 140, 26, ${pulse.toFixed(2)})`;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.door;
    for (let i = -1; i <= 1; i += 1) {
      ctx.fillRect(cx + i * cell * 0.22 - cell * 0.05, cy - cell * 0.42, cell * 0.1, cell * 0.84);
    }
    ctx.fillRect(cx - cell * 0.42, cy - cell * 0.06, cell * 0.84, cell * 0.12);
    ctx.restore();
    // Lock.
    ctx.fillStyle = '#7a4a00';
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.exit;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawKey(game, layout, now) {
    if (game.hasKey) return;
    const maze = game.maze;
    const key = maze.key;
    if (game.explored[cellIndex(maze, key.x, key.y)] !== 1) return;
    const { cell } = layout;
    const bob = Math.sin(now / 350) * cell * 0.05;
    const cx = layout.x + (key.x + 0.5) * cell;
    const cy = layout.y + (key.y + 0.5) * cell + bob;
    ctx.save();
    ctx.shadowColor = 'rgba(255, 209, 102, 0.9)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = COLORS.key;
    ctx.fillStyle = COLORS.key;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.beginPath();
    ctx.arc(cx - cell * 0.14, cy, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.02, cy);
    ctx.lineTo(cx + cell * 0.3, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + cell * 0.18, cy);
    ctx.lineTo(cx + cell * 0.18, cy + cell * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + cell * 0.3, cy);
    ctx.lineTo(cx + cell * 0.3, cy + cell * 0.12);
    ctx.stroke();
    ctx.restore();
  }

  function drawExit(game, layout, now) {
    const maze = game.maze;
    const { cell } = layout;
    const cx = layout.x + (maze.exit.x + 0.5) * cell;
    const cy = layout.y + (maze.exit.y + 0.5) * cell;
    const pulse = 1 + Math.sin(now / 280) * 0.12;
    ctx.save();
    ctx.shadowColor = 'rgba(255, 209, 102, 0.95)';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = COLORS.exit;
    ctx.lineWidth = Math.max(2.5, cell * 0.1);
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.34 - i * 0.09) * pulse, 0, Math.PI * 2);
      ctx.globalAlpha = 1 - i * 0.3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.exitCore;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.1 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = COLORS.exit;
    ctx.font = `800 ${Math.max(11, Math.round(cell * 0.32))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', cx, cy + cell * 0.62);
  }

  function drawWisps(game, layout, now) {
    const { cell } = layout;
    for (const w of game.wisps) {
      const cx = layout.x + (w.px + 0.5) * cell;
      const cy = layout.y + (w.py + 0.5) * cell;
      const flicker = 0.85 + Math.sin(now / 130 + w.x * 7 + w.y * 3) * 0.15;
      ctx.save();
      ctx.shadowColor = 'rgba(255, 93, 143, 0.9)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = COLORS.wisp;
      ctx.globalAlpha = flicker;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.wispCore;
      ctx.beginPath();
      ctx.arc(cx, cy - cell * 0.05, cell * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer(game, layout, now) {
    const { cell } = layout;
    const p = game.player;
    const cx = layout.x + (p.px + 0.5) * cell;
    const cy = layout.y + (p.py + 0.5) * cell;
    const breathe = 1 + Math.sin(now / 240) * 0.06;
    ctx.save();
    ctx.shadowColor = 'rgba(45, 225, 194, 0.95)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.3 * breathe, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.playerDark;
    ctx.beginPath();
    ctx.arc(cx + p.dir.dx * cell * 0.1, cy + p.dir.dy * cell * 0.1, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFog(game, layout) {
    const maze = game.maze;
    const { cell } = layout;
    // Lit cells: within sight of the player, by open passages.
    const lit = new Uint8Array(maze.cols * maze.rows);
    const dist = litDistances(game);
    for (let i = 0; i < dist.length; i += 1) {
      if (dist[i] !== -1 && dist[i] <= maze.sight) lit[i] = 1;
    }
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const i = cellIndex(maze, x, y);
        if (lit[i] === 1) continue;
        const explored = game.explored[i] === 1;
        ctx.fillStyle = explored ? 'rgba(11, 14, 34, 0.5)' : 'rgba(11, 14, 34, 0.8)';
        ctx.fillRect(layout.x + x * cell, layout.y + y * cell, cell, cell);
      }
    }
    // Soft light pool around the player.
    const p = game.player;
    const cx = layout.x + (p.px + 0.5) * cell;
    const cy = layout.y + (p.py + 0.5) * cell;
    const glow = ctx.createRadialGradient(cx, cy, cell * 0.5, cx, cy, cell * (maze.sight + 0.5));
    glow.addColorStop(0, 'rgba(255, 220, 150, 0.07)');
    glow.addColorStop(1, 'rgba(255, 220, 150, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell * (maze.sight + 0.5), cy - cell * (maze.sight + 0.5), cell * (maze.sight + 0.5) * 2, cell * (maze.sight + 0.5) * 2);
  }

  function litDistances(game) {
    // Reuse the maze module's BFS through an inline import-free walk: the
    // distances are recomputed here from the player's cell each frame.
    const maze = game.maze;
    const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
    const queue = [{ x: game.player.x, y: game.player.y }];
    dist[cellIndex(maze, game.player.x, game.player.y)] = 0;
    for (let head = 0; head < queue.length; head += 1) {
      const { x, y } = queue[head];
      const d = dist[cellIndex(maze, x, y)];
      if (d >= maze.sight) continue;
      for (const dir of DIRS) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (canPass(maze, x, y, dir) && inBounds(maze, nx, ny) && dist[cellIndex(maze, nx, ny)] === -1) {
          dist[cellIndex(maze, nx, ny)] = d + 1;
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return dist;
  }

  function drawMazeBorder(layout) {
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(layout.x - 1, layout.y - 1, layout.w + 2, layout.h + 2);
  }

  function drawPanel(game) {
    const maze = game.maze;
    const x = PANEL_X;
    const y = MAZE_Y0;
    const w = PANEL_W;
    const h = MAZE_H;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let cy = y + 30;
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('MAP — fills as you explore', x + 18, cy);
    cy += 26;

    // Minimap: one small square per cell; explored cells glow, the rest
    // stay dark. Player dot, exit star, key and door marks.
    const mapCell = Math.floor(Math.min((w - 36) / maze.cols, 300 / maze.rows));
    const mapW = mapCell * maze.cols;
    const mapH = mapCell * maze.rows;
    const mapX = x + Math.floor((w - mapW) / 2);
    const mapY = cy;
    for (let my = 0; my < maze.rows; my += 1) {
      for (let mx = 0; mx < maze.cols; mx += 1) {
        const explored = game.explored[cellIndex(maze, mx, my)] === 1;
        ctx.fillStyle = explored ? '#3d4472' : '#0d1026';
        ctx.fillRect(mapX + mx * mapCell, mapY + my * mapCell, mapCell - 1, mapCell - 1);
      }
    }
    const total = maze.cols * maze.rows;
    const pct = Math.round((game.exploredCount() / total) * 100);
    ctx.fillStyle = COLORS.exit;
    ctx.beginPath();
    ctx.arc(mapX + (maze.exit.x + 0.5) * mapCell, mapY + (maze.exit.y + 0.5) * mapCell, Math.max(3, mapCell * 0.5), 0, Math.PI * 2);
    ctx.fill();
    if (!game.hasKey) {
      ctx.fillStyle = COLORS.key;
      ctx.fillRect(mapX + maze.key.x * mapCell + 1, mapY + maze.key.y * mapCell + 1, mapCell - 2, mapCell - 2);
    }
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(mapX + (game.player.px + 0.5) * mapCell, mapY + (game.player.py + 0.5) * mapCell, Math.max(3.5, mapCell * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(mapX - 1, mapY - 1, mapW + 2, mapH + 2);
    cy = mapY + mapH + 24;

    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`Explored ${pct}%  ·  shortest route ${maze.shortest} steps`, x + 18, cy);
    cy += 30;

    ctx.fillStyle = COLORS.text;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('HOW TO PLAY', x + 18, cy);
    cy += 26;
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 14px system-ui, sans-serif';
    const lines = [
      'Move: arrows / WASD, swipe,',
      'or click a cell to walk there',
      'Find the ember key — it opens',
      'the golden gate',
      'Reach the EXIT before the',
      'wisps catch you',
      'A wisp costs +5s and a stun —',
      'wrong turns hurt',
      'P pause · R restart · N new maze',
      'M sound · 1 / 2 / 3 difficulty',
    ];
    for (const lineText of lines) {
      ctx.fillText(lineText, x + 18, cy);
      cy += 22;
    }
    cy += 12;
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('LEGEND', x + 18, cy);
    cy += 26;
    ctx.font = '600 14px system-ui, sans-serif';
    const legend = [
      [COLORS.player, 'You — the ember runner'],
      [COLORS.exit, 'Exit — the golden portal'],
      [COLORS.key, 'Ember key — opens the gate'],
      [COLORS.door, 'Locked gate — needs the key'],
      [COLORS.wisp, 'Wisp — touch it and lose 5s'],
    ];
    for (const [color, label] of legend) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + 24, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(label, x + 38, cy);
      cy += 24;
    }
  }

  function dimOverlay() {
    ctx.fillStyle = 'rgba(7, 9, 22, 0.72)';
    ctx.fillRect(0, 0, W, H);
  }

  function panelBox(cx, cy, w, h) {
    ctx.fillStyle = 'rgba(20, 24, 54, 0.97)';
    roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawTitle(game, now) {
    dimOverlay();
    const cx = W / 2;
    panelBox(cx, 400, 760, 560);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.exit;
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText('EMBER LABYRINTH', cx, 208);
    ctx.fillStyle = COLORS.text;
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('A maze that hides itself. A key that opens the way out.', cx, 258);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Explore — the map fills as you go. Outrun the wisps.', cx, 288);
    ctx.fillText('Find the ember key, open the golden gate, reach the EXIT.', cx, 314);

    ctx.fillStyle = COLORS.text;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('CHOOSE YOUR MAZE  (press 1 / 2 / 3 or click)', cx, 368);
    for (const b of titleButtons()) {
      const selected = game.difficulty === b.difficulty;
      ctx.fillStyle = selected ? COLORS.wall : COLORS.panel;
      roundRect(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? COLORS.exit : COLORS.panelEdge;
      ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.stroke();
      ctx.fillStyle = selected ? '#241a05' : COLORS.text;
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.fillText(DIFFICULTIES[b.difficulty].label, b.x + b.w / 2, b.y + b.h / 2 - 10);
      ctx.fillStyle = selected ? '#5a430f' : COLORS.muted;
      ctx.font = '600 12px system-ui, sans-serif';
      const def = DIFFICULTIES[b.difficulty];
      ctx.fillText(`${def.cols}×${def.rows} · ${def.wisps} wisp${def.wisps > 1 ? 's' : ''}`, b.x + b.w / 2, b.y + b.h / 2 + 13);
    }

    ctx.fillStyle = COLORS.text;
    ctx.font = '700 22px system-ui, sans-serif';
    const pulse = 0.7 + Math.sin(now / 400) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press ENTER or click to start', cx, 570);
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD to move · click a cell to walk there · P pause · N new maze', cx, 606);
    ctx.fillText(`Best on ${DIFFICULTIES[game.difficulty].label}: ${formatTime(game.best)}`, cx, 632);
  }

  function drawPaused() {
    dimOverlay();
    panelBox(W / 2, H / 2, 420, 190);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2 - 34);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('Press P or Esc to keep running', W / 2, H / 2 + 18);
    ctx.fillText('R restarts this maze', W / 2, H / 2 + 46);
  }

  function drawWon(game) {
    dimOverlay();
    panelBox(W / 2, H / 2, 620, 330);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.exit;
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText('ESCAPED!', W / 2, H / 2 - 104);
    ctx.fillStyle = COLORS.text;
    ctx.font = '700 30px ui-monospace, monospace';
    ctx.fillText(`Time  ${formatTime(game.winTime)}`, W / 2, H / 2 - 42);
    ctx.fillStyle = game.newBest ? COLORS.exit : COLORS.muted;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(game.newBest ? '★ New best time! ★' : `Best on ${DIFFICULTIES[game.difficulty].label}: ${formatTime(game.best)}`, W / 2, H / 2 + 2);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(`Moves ${game.moves}  ·  ${DIFFICULTIES[game.difficulty].label} maze  ·  seed ${game.seed}`, W / 2, H / 2 + 40);
    ctx.fillStyle = COLORS.text;
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText('R — run it again   ·   N — a brand-new maze', W / 2, H / 2 + 92);
  }

  return { draw };
}
