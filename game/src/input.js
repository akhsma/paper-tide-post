// Keyboard and mouse input: WASD/arrows held to glide, click a canal cell to walk there,
// space waits a beat, P/Esc pauses, R restarts, M mutes, H shows how to play.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_HELP = 16;
export const ACTION_WAIT = 32;

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
};

export function createInput(canvas, onPointer) {
  const heldStack = [];
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      if (!heldStack.includes(event.code)) heldStack.push(event.code);
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter') { event.preventDefault(); actions |= ACTION_CONFIRM | ACTION_WAIT; }
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyR') actions |= ACTION_RESTART;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyH') actions |= ACTION_HELP;
  });
  window.addEventListener('keyup', (event) => {
    const i = heldStack.indexOf(event.code);
    if (i >= 0) heldStack.splice(i, 1);
  });
  window.addEventListener('blur', () => { heldStack.length = 0; });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    onPointer(x, y);
  });

  return {
    /** Most recently pressed movement direction, or null. */
    direction() {
      const code = heldStack[heldStack.length - 1];
      return code ? KEY_DIRS[code] : null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
