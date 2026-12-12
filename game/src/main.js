// Bootstrap: wire the canvas, the input and the game loop together, then
// run. URL parameters: ?seed=, ?difficulty=easy|normal|hard, and
// ?shot=title|play|win|hard for the deterministic screenshot scenes.

import { Game, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON, loadBest, saveBest } from './game.js';
import { DIFFICULTIES } from './maze.js';
import { attachInput } from './input.js';
import { createRenderer, cellAtPoint, titleButtonAt } from './render.js';
import { stageShot } from './shots.js';
import { setMuted, isMuted, sounds } from './audio.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const game = new Game();
const renderer = createRenderer(canvas);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const difficultyParam = params.get('difficulty');

if (difficultyParam && DIFFICULTIES[difficultyParam]) {
  game.setDifficulty(difficultyParam);
}
if (Number.isFinite(seedParam) && seedParam > 0) {
  game.newMaze(game.difficulty, Math.floor(seedParam));
}

// Screenshot scenes preset a best time so the HUD shows a real one.
if (shotName) {
  saveBest('normal', 74.32);
  saveBest('hard', 148.9);
  stageShot(shotName, game);
  game.best = loadBest(game.difficulty);
}

function announce() {
  statusEl.textContent = game.status;
}

attachInput(canvas, {
  onDirection(dir) {
    if (game.screen === SCREEN_TITLE) {
      game.startRun();
      announce();
      return;
    }
    game.tryMove(dir);
    announce();
  },
  onAction(code) {
    if (code === 'Enter' || code === 'Space') {
      if (game.screen === SCREEN_TITLE || game.screen === SCREEN_WON) {
        if (game.screen === SCREEN_WON) game.restart();
        else game.startRun();
        announce();
      }
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      game.togglePause();
      announce();
      return;
    }
    if (code === 'KeyR') {
      if (game.screen !== SCREEN_TITLE) {
        game.restart();
        announce();
      }
      return;
    }
    if (code === 'KeyN') {
      if (game.screen !== SCREEN_TITLE) {
        game.newRandomMaze();
        announce();
      }
      return;
    }
    if (code === 'KeyM') {
      setMuted(!isMuted());
      announce();
      return;
    }
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      if (game.screen === SCREEN_TITLE) {
        game.setDifficulty(['easy', 'normal', 'hard'][Number(code.slice(-1)) - 1]);
        announce();
      }
    }
  },
  onPointer(px, py) {
    sounds.unlock();
    if (game.screen === SCREEN_TITLE) {
      const difficulty = titleButtonAt(game, px, py);
      if (difficulty) {
        game.setDifficulty(difficulty);
        announce();
        return 'button';
      }
      game.startRun();
      announce();
      return 'button';
    }
    if (game.screen === SCREEN_WON) {
      game.restart();
      announce();
      return 'button';
    }
    if (game.screen === SCREEN_PLAY) {
      const cell = cellAtPoint(game, px, py);
      if (cell && game.walkTo(cell.x, cell.y)) {
        announce();
        return 'cell';
      }
      return 'cell';
    }
    return null;
  },
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.step(dt);
  renderer.draw(game, now);
  requestAnimationFrame(frame);
}
renderer.draw(game, performance.now());
requestAnimationFrame(frame);

// For the screenshot driver and for debugging in the console.
window.__game = game;
