// Keyboard and pointer input. Held keys give a movement direction; one-shot
// presses (start, pause, gather, swing, eat, build) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost and
// never counted twice. Pointer clicks are reported as a canvas position the
// game can act on (gather a node, pick a build, press a HUD button).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_SWING = 8;
export const ACTION_BUILD_MENU = 16;
export const ACTION_EAT_BERRY = 32;
export const ACTION_EAT_FISH = 64;
export const ACTION_CRAFT_TORCH = 128;
export const ACTION_LIGHT_TORCH = 256;
export const ACTION_MUTE = 512;
export const ACTION_BUILD_1 = 1024;
export const ACTION_BUILD_2 = 2048;
export const ACTION_BUILD_3 = 4096;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const GATHER = new Set(['KeyE']);
const BUILD_MENU = new Set(['KeyB', 'KeyQ']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let click = null;

  function press(code, repeat) {
    if (repeat) return;
    if (code === 'Space') actions |= ACTION_CONFIRM | ACTION_SWING;
    else if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (GATHER.has(code)) actions |= ACTION_GATHER;
    else if (BUILD_MENU.has(code)) actions |= ACTION_BUILD_MENU;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else if (code === 'Digit1') actions |= ACTION_EAT_BERRY | ACTION_BUILD_1;
    else if (code === 'Digit2') actions |= ACTION_EAT_FISH | ACTION_BUILD_2;
    else if (code === 'Digit3') actions |= ACTION_CRAFT_TORCH | ACTION_BUILD_3;
    else if (code === 'Digit4') actions |= ACTION_LIGHT_TORCH;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else {
      press(event.code, event.repeat);
      if (actions === 0 && !CONFIRM.has(event.code)) return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Normalised movement direction, {x, y}, each in -1..1. */
    direction() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer click in CSS pixels, or null; consumed on read. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
