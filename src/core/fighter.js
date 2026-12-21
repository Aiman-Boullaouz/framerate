import * as THREE from 'three';
import { emptyIntent } from './input.js';

export function createFighter({ id, name, color, spawn }) {
  const f = { id, name, color, spawn, rig: null };
  resetFighter(f);
  return f;
}

export function resetFighter(f) {
  Object.assign(f, {
    pos: new THREE.Vector3(f.spawn.x, 0, f.spawn.z),
    vel: new THREE.Vector3(),
    facing: 0,
    tilt: 0,
    hp: 100,
    maxHp: 100,
    meter: 0,
    state: 'idle',
    stateT: 0,
    stun: 0,
    attack: null,
    locked: false,
    countering: false,
    hidden: false,
    ko: false,
    flash: 0,
    pose: { name: 'idle', amount: 1, snap: true },
    intent: emptyIntent(),
    code: { buf: [], t: 0 },
    cooldowns: { overhandDrop: 0, tornadoKick: 0, flashStep: 0, risingStar: 0, phantomRush: 0, echoPincer: 0, legSweep: 0, counterFrame: 0, freezeFrame: 0 },
    mem: { combat: {}, combos: {}, ai: {} },
  });
}

const FREE = new Set(['idle', 'walk']);
export const isFree = (f) => !f.locked && !f.ko && FREE.has(f.state);
export const foeOf = (game, f) => game.fighters[game.fighters[0] === f ? 1 : 0];
export const isTyping = (f) => f.code.buf.length > 0;
