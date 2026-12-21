import * as THREE from 'three';
import { MOVES } from './loadout.js';
import { PLANS } from './index.js';
import { rngState, seedRng } from '../core/rng.js';

const FAR = 5.5;
const STEP = 0.1;
const LABELS = [[1.8, 'CLOSE'], [3, 'MID'], [5, 'LONG'], [Infinity, 'ARENA']];
const cache = new Map();

const dummy = (z, facing) => ({ pos: new THREE.Vector3(0, 0, z), facing, hidden: false, pose: {}, projection: {}, mem: { combos: {} }, cooldowns: {}, meter: 100 });

function planAt(c, d) {
  const a = dummy(0, 0), b = dummy(d, Math.PI);
  const p = PLANS[c.id](a, b, c);
  return { p: p.counter ? p.counter(a, b, c) : p, b, counter: !!p.counter };
}

export function moveStats(id) {
  if (cache.has(id)) return cache.get(id);
  const c = MOVES.find((m) => m.id === id), keep = rngState();
  const { p, counter } = planAt(c, 1.2);
  let reach = 0;
  for (let d = 0.6; d <= FAR; d += STEP) {
    const { p, b } = planAt(c, d);
    const s = p.strikes[0];
    if (s && Math.hypot(b.pos.x - s.x, b.pos.z - s.z) <= s.r) reach = d;
  }
  const s = {
    id,
    name: c.name,
    tier: c.tier,
    code: c.code,
    cd: c.cd,
    dmg: Math.round(p.strikes.reduce((t, k) => t + (k.opts?.dmg ?? 0), 0)),
    reach: Math.round(reach * 10) / 10,
    range: counter ? 'COUNTER' : LABELS.find(([m]) => reach < m)[1],
  };
  seedRng(keep);
  cache.set(id, s);
  return s;
}
