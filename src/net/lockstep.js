import { encodeIntent, decodeIntent, hashGame } from './intent.js';
import { emptyIntent } from '../core/input.js';

const SIM_DT = 1 / 60;
const MAX_STEPS = 4;
const HASH_EVERY = 60;
const SPECTATE_BUFFER = 8;

function merge(a, b) {
  if (!a) return b;
  return {
    ...b,
    quickstep: a.quickstep || b.quickstep,
    jab: a.jab || b.jab,
    codeKeys: [...(a.codeKeys || []), ...(b.codeKeys || [])].slice(0, 4),
  };
}

export function createLockstep({ game, slot = null, delay = 3, send, step }) {
  const inputs = [new Map(), new Map()];
  for (let f = 0; f < delay; f++) inputs[0].set(f, 0), inputs[1].set(f, 0);
  let acc = 0;
  let next = delay;
  let pending = null;
  let buffering = slot == null;

  const ls = { frame: 0, waiting: false, pushLocal, onInput, tick };

  function pushLocal(intent) {
    pending = merge(pending, intent);
  }

  function onInput(f, s, b) {
    if (f >= ls.frame) inputs[s].set(f, b);
  }

  function schedule() {
    while (slot != null && next <= ls.frame + delay) {
      const b = encodeIntent(pending || emptyIntent());
      inputs[slot].set(next, b);
      send({ t: 'input', f: next, b });
      next++;
      if (pending) pending = { ...pending, quickstep: false, jab: false, codeKeys: [] };
    }
  }

  function ready(f) {
    return inputs[0].has(f) && inputs[1].has(f);
  }

  function tick(realDt) {
    acc = Math.min(acc + realDt, MAX_STEPS * SIM_DT);
    let steps = 0;
    while (acc >= SIM_DT && steps < MAX_STEPS) {
      schedule();
      const f = ls.frame;
      if (buffering && ready(f + SPECTATE_BUFFER)) buffering = false;
      if (buffering || !ready(f)) {
        buffering ||= slot == null;
        break;
      }
      step([decodeIntent(inputs[0].get(f)), decodeIntent(inputs[1].get(f))]);
      inputs[0].delete(f);
      inputs[1].delete(f);
      ls.frame = f + 1;
      if (slot != null || !ready(f + 2 * SPECTATE_BUFFER)) acc -= SIM_DT;
      steps++;
      if (ls.frame % HASH_EVERY === 0) send({ t: 'hash', f: ls.frame, h: hashGame(game) });
    }
    ls.waiting = steps === 0 && acc >= SIM_DT;
    return steps;
  }

  return ls;
}
