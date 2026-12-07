// Keyboard and pointer input. Held keys give a steering direction; one-shot presses
// (start, pause, restart, mute, pass, shoot) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice. The
// shoot key is also held: while it is down the shot charges, and releasing it fires.
// The mouse aims the shot and, clicked on a teammate, passes straight to them.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_PASS = 16;
export const ACTION_SHOOT = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PASS = new Set(['Space', 'KeyJ']);
const SHOOT = new Set(['KeyK', 'KeyX']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas, toField) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let shootHeld = false;
  let actions = 0;
  let aimX = null;
  let aimY = null;
  let clickPassIndex = null;
  let clickX = null;
  let clickY = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) shootHeld = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
    else if (SHOOT.has(event.code)) {
      if (shootHeld) {
        shootHeld = false;
        actions |= ACTION_SHOOT;
      }
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    up = false; down = false; left = false; right = false;
    sprint = false; shootHeld = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = toField(event.clientX, event.clientY);
    aimX = point.x;
    aimY = point.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toField(event.clientX, event.clientY);
    aimX = point.x;
    aimY = point.y;
    clickX = point.x;
    clickY = point.y;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Steering direction, normalised later by the world (-1..1 on each axis). */
    direction() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    get sprint() { return sprint; },
    get shootHeld() { return shootHeld; },
    /** The live mouse aim in field coordinates (null until the mouse moves). */
    get aim() { return aimX === null ? null : { x: aimX, y: aimY }; },
    /** The last click point, taken once (for a click-pass at a teammate). */
    takeClick() {
      if (clickX === null) return null;
      const point = { x: clickX, y: clickY };
      clickX = null; clickY = null;
      return point;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Queue a pass to a teammate by their player index (set by the click handler). */
    set clickPassIndex(index) { clickPassIndex = index; },
    get clickPassIndex() { return clickPassIndex; },
    clearClickPass() { clickPassIndex = null; },
  };
}
