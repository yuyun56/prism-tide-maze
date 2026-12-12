// input.js — keyboard, mouse and touch, translated into game intents:
// move(direction), dash(), pulse(), pause(), restart(), mute(), confirm().

import { DIRS } from './maze-generator.js';

const KEY_DIRECTIONS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export function dirByName(name) {
  return DIRS.find((d) => d.name === name);
}

/**
 * Wire all input. `handlers` supplies the intents; `board` is the canvas,
 * `playerScreenPos()` returns the player's pixel position on it so a click
 * steps toward the clicked side.
 */
export function attachInput(board, handlers, playerScreenPos) {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    if (event.repeat && !KEY_DIRECTIONS[event.code]) return;
    const dirName = KEY_DIRECTIONS[event.code];
    if (dirName) {
      event.preventDefault();
      held.add(dirName);
      handlers.move(dirByName(dirName));
      return;
    }
    switch (event.code) {
      case 'ShiftLeft': case 'ShiftRight': case 'Space':
        event.preventDefault();
        handlers.dash();
        break;
      case 'KeyE': case 'KeyQ': handlers.pulse(); break;
      case 'KeyP': case 'Escape': handlers.pause(); break;
      case 'KeyR': handlers.restart(); break;
      case 'KeyM': handlers.mute(); break;
      case 'Enter': handlers.confirm(); break;
    }
  });

  window.addEventListener('keyup', (event) => {
    const dirName = KEY_DIRECTIONS[event.code];
    if (dirName) held.delete(dirName);
  });

  // Holding a direction keeps walking: poll the held set each frame tick.
  const holdTimer = setInterval(() => {
    if (held.size === 0) return;
    const last = [...held].pop();
    handlers.holdMove(dirByName(last));
  }, 90);

  // Click / tap: step toward the dominant axis from the player.
  let pointerStart = null;
  board.addEventListener('pointerdown', (event) => {
    pointerStart = { x: event.clientX, y: event.clientY, at: performance.now() };
    handlers.unlockAudio();
  });
  board.addEventListener('pointerup', (event) => {
    if (!pointerStart) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.hypot(dx, dy) > 26) {
      // Swipe.
      const name = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
      handlers.move(dirByName(name));
      return;
    }
    const rect = board.getBoundingClientRect();
    const clickX = (event.clientX - rect.left) * (board.width / rect.width);
    const clickY = (event.clientY - rect.top) * (board.height / rect.height);
    const player = playerScreenPos();
    const ddx = clickX - player.x, ddy = clickY - player.y;
    if (Math.hypot(ddx, ddy) < 14) return;
    const name = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'east' : 'west') : (ddy > 0 ? 'south' : 'north');
    handlers.move(dirByName(name));
  });

  return () => clearInterval(holdTimer);
}
