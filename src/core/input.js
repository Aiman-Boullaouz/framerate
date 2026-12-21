import { emit } from './events.js';

export function emptyIntent() {
  return { move: { x: 0, z: 0 }, quickstep: false, jab: false, codeKeys: [] };
}

const CODE = { ArrowUp: 'U', ArrowLeft: 'L', ArrowDown: 'D', ArrowRight: 'R' };
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyH', 'KeyR', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createKeyboard(el) {
  const held = new Set();
  let pending = { quickstep: false, jab: false, codeKeys: [] };

  addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'KeyR') emit('rematch');
    else if (e.code === 'KeyH') emit('toggleHelp');
    else if (CODE[e.code]) pending.codeKeys.push(CODE[e.code]);
    else if (e.code === 'Space') pending.quickstep = true;
    else if (e.code === 'KeyE') pending.jab = true;
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  el.addEventListener('mousedown', (e) => {
    if (e.button === 0) pending.jab = true;
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    poll() {
      const intent = emptyIntent();
      const x = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
      const z = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
      const len = Math.hypot(x, z) || 1;
      intent.move.x = x / len;
      intent.move.z = z / len;
      intent.quickstep = pending.quickstep;
      intent.jab = pending.jab;
      intent.codeKeys = pending.codeKeys;
      pending = { quickstep: false, jab: false, codeKeys: [] };
      return intent;
    },
  };
}
