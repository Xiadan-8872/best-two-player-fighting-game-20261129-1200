// Ember Clash — keyboard input. One job: turn raw key events into per-player move intents
// and edge-triggered menu actions. No game logic lives here; the match reads intents.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

// Held keys, by KeyboardEvent.code. P1 on the left hand, P2 on the arrows + right hand.
const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  jab: 'KeyF', kick: 'KeyG', special: 'KeyH',
};
const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  jab: 'KeyJ', kick: 'KeyK', special: 'KeyL',
};
const MENU_KEYS = {
  confirm: 'Enter', pause: 'KeyP', restart: 'KeyR', mute: 'KeyM',
};

function blankIntent() {
  return { left: false, right: false, jump: false, block: false, jab: false, kick: false, special: false };
}

export function createInput() {
  const held = new Set();
  const pressed = new Set();
  let actions = 0;

  function onKeyDown(event) {
    const code = event.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(code);
    pressed.add(code);
    if (code === MENU_KEYS.confirm) actions |= ACTION_CONFIRM;
    if (code === MENU_KEYS.pause) actions |= ACTION_PAUSE;
    if (code === MENU_KEYS.restart) actions |= ACTION_RESTART;
    if (code === MENU_KEYS.mute) actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function intentFor(keys) {
    const intent = blankIntent();
    intent.left = held.has(keys.left);
    intent.right = held.has(keys.right);
    intent.jump = held.has(keys.jump);
    intent.block = held.has(keys.block);
    // Attacks are edge-triggered: a held key must not auto-repeat the move.
    intent.jab = pressed.has(keys.jab);
    intent.kick = pressed.has(keys.kick);
    intent.special = pressed.has(keys.special);
    return intent;
  }

  return {
    /** The two players' intents for this frame; attack presses are consumed. */
    readIntents() {
      const intents = { p1: intentFor(P1_KEYS), p2: intentFor(P2_KEYS) };
      pressed.clear();
      return intents;
    },
    /** Menu actions pressed since the last call (bitmask of ACTION_*). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
