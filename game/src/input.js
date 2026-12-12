// Input: keyboard (arrows / WASD), mouse click-to-move, and touch swipe.
// The game reads a desired direction each frame; a click or tap asks the
// game to walk a path to a cell instead, and any keypress cancels that walk.

export const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

/**
 * Attach listeners to `canvas`. `hooks` is what the game does with input:
 * onDirection(dir), onAction(code), onCellClick(cell), onSwipe(dir).
 */
export function attachInput(canvas, hooks) {
  let touchStart = null;

  function keyDown(event) {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      hooks.onDirection(dir);
      return;
    }
    hooks.onAction(event.code);
  }
  window.addEventListener('keydown', keyDown);

  function cellFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      px: (event.clientX - rect.left) * scaleX,
      py: (event.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const { px, py } = cellFromEvent(event);
    const hit = hooks.onPointer(px, py);
    if (hit === 'cell') {
      touchStart = { x: event.clientX, y: event.clientY, moved: false };
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!touchStart) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    if (Math.abs(dx) + Math.abs(dy) > 28) {
      touchStart.moved = true;
      const dir = Math.abs(dx) > Math.abs(dy)
        ? { dx: Math.sign(dx), dy: 0 }
        : { dx: 0, dy: Math.sign(dy) };
      hooks.onDirection(dir);
      touchStart = { x: event.clientX, y: event.clientY, moved: true };
    }
  });

  canvas.addEventListener('pointerup', () => {
    touchStart = null;
  });
}
