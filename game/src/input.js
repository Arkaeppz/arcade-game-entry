// Keyboard and mouse, read once a frame. The mouse aims the sling: holding the
// button stretches the sling line from the moonlet to the cursor, releasing it
// fires the pulse. W/S or Up/Down tighten and widen the orbit. R restarts
// instantly from anywhere; P or Escape pauses; Space, Enter or a click starts.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

/** Keys that tighten the orbit (radius shrinks toward the planet). */
const TIGHTEN = new Set(['KeyW', 'ArrowUp']);
/** Keys that widen the orbit (radius grows away from the planet). */
const WIDEN = new Set(['KeyS', 'ArrowDown']);

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    /** Mouse position in logical field coordinates. */
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    /** A fire the player queued by releasing the mouse; consumed by the loop. */
    fireQueued: false,
    /** Where the mouse was when the fire was queued. */
    fireX: 0,
    fireY: 0,
    actions: 0,
    /** A refit card picked by number key (0-2), or -1 for none. */
    refitPick: -1,
  };

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = toField(event.clientX, event.clientY);
    state.mouseX = point.x;
    state.mouseY = point.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = toField(event.clientX, event.clientY);
    state.mouseX = point.x;
    state.mouseY = point.y;
    state.mouseDown = true;
    event.preventDefault();
  });

  // Release to fire: the queued shot carries the aim point at release time, so
  // the pulse answers in the same frame the loop reads it.
  window.addEventListener('mouseup', (event) => {
    if (!state.mouseDown) return;
    state.mouseDown = false;
    const point = toField(event.clientX, event.clientY);
    state.fireQueued = true;
    state.fireX = point.x;
    state.fireY = point.y;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      state.actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      state.refitPick = Number(event.code.slice(-1)) - 1;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      state.actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      state.actions |= ACTION_RESTART;
    }
    if (TIGHTEN.has(event.code) || WIDEN.has(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    state.mouseDown = false;
  });

  return {
    state,
    /** -1 tightens the orbit, +1 widens it, 0 holds it. */
    orbitDirection() {
      let direction = 0;
      for (const code of keys) {
        if (TIGHTEN.has(code)) direction -= 1;
        if (WIDEN.has(code)) direction += 1;
      }
      return direction;
    },
    /** Take the queued actions and clear them, so each press acts exactly once. */
    takeActions() {
      const actions = state.actions;
      state.actions = 0;
      return actions;
    },
    /** Take the queued fire (if any) and clear it. */
    takeFire() {
      if (!state.fireQueued) return null;
      state.fireQueued = false;
      return { x: state.fireX, y: state.fireY };
    },
    /** Take the refit card picked by number key (0-2), or -1 for none. */
    takeRefitPick() {
      const pick = state.refitPick;
      state.refitPick = -1;
      return pick;
    },
    /** Drive the input from a script (the screenshot pilot uses this). */
    drive(mouseX, mouseY, mouseDown, fire) {
      state.mouseX = mouseX;
      state.mouseY = mouseY;
      state.mouseDown = mouseDown;
      if (fire) {
        state.fireQueued = true;
        state.fireX = mouseX;
        state.fireY = mouseY;
      }
    },
    pressAction(action) {
      state.actions |= action;
    },
    holdKey(code) {
      keys.add(code);
    },
    releaseKey(code) {
      keys.delete(code);
    },
  };
}
