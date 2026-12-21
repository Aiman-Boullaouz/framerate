import * as THREE from 'three';
import { yawTo } from './core/math.js';
import { MOVES } from './combos/loadout.js';
import { PLANS } from './combos/index.js';
import { syncProjection, resetProjections } from './combos/projection.js';

const LEAD = 0.45;
const KEY = 0.3;
const HOLD = 2.3;
const SHIFT = 1.1;
const CHARGE = 0.7;

const SHOTS = [
  { blue: [-1.4, -1.3], red: [1.2, 1.1], type: [['blue', 'echoPincer', 0]], cam: [Math.PI / 2 - 0.25, 6, 2.3, 0.8], drift: 0.05 },
  { blue: [-0.6, -0.5], red: [2.0, 1.4], type: [['red', 'ultimate', 0]], cam: [Math.PI / 2 + 0.35, 7, 3.4, 0.4], drift: -0.04 },
  { blue: [-1.7, 0], red: [1.7, 0], type: [['blue', 'flashStep', 0], ['red', 'risingStar', 0.15]], cam: [Math.PI / 2, 6.2, 1.6, 0.9], drift: 0.03 },
  { blue: [-2.3, -1.1], red: [1.0, 1.0], type: [['blue', 'phantomRush', 0]], cam: [-Math.PI / 2 + 0.25, 6.6, 2.8, 0.6], drift: 0.04 },
  { blue: [-1.1, -0.5], red: [1.0, 0.6], type: [['red', 'counterFrame', 0], ['blue', 'tornadoKick', 0.45]], cam: [Math.PI / 2 - 0.45, 4, 0.5, 1.2], drift: -0.04 },
];

let k = -1, t = 0, shot = null;

function enter(game) {
  k = (k + 1) % SHOTS.length;
  t = 0;
  const s = SHOTS[k];
  const [b, r] = game.fighters;
  [[b, s.blue], [r, s.red]].forEach(([f, [x, z]]) => {
    f.pos.set(x, 0, z);
    Object.assign(f.pose, { name: 'idle', amount: 1, snap: true });
    f.tilt = 0;
    f.projection = null;
  });
  b.facing = yawTo(b.pos, r.pos);
  r.facing = yawTo(r.pos, b.pos);
  resetProjections();
  const typing = s.type.map(([who, id, delay]) => {
    const a = who === 'blue' ? b : r, o = a === b ? r : b;
    const code = MOVES.find((c) => c.id === id).code;
    const cands = MOVES.filter((c) => c.code[0] === code[0]);
    const plans = Object.fromEntries(cands.map((c) => [c.id, PLANS[c.id](a, o, c)]));
    return { a, code, cands, plans, delay, n: 0 };
  });
  const len = LEAD + Math.max(...typing.map((m) => m.delay + m.code.length * KEY)) + HOLD;
  const c = b.pos.clone().lerp(r.pos, 0.5);
  game.titleCam.cut++;
  shot = { s, typing, len, c, th: yawTo(b.pos, r.pos) };
}

function aim(cam) {
  const { s, c, th } = shot;
  const [spin, dist, h, lookY] = s.cam;
  const a = th + spin + s.drift * t;
  cam.pos.set(c.x + Math.sin(a) * dist, h, c.z + Math.cos(a) * dist);
  const fx = c.x - cam.pos.x, fz = c.z - cam.pos.z, l = Math.hypot(fx, fz);
  cam.look.set(c.x + (fz / l) * SHIFT, lookY, c.z - (fx / l) * SHIFT);
}

export function stageTitle(game, dt) {
  game.titleCam ??= { pos: new THREE.Vector3(), look: new THREE.Vector3(), cut: 0 };
  t += dt;
  if (!shot || t > shot.len) enter(game);
  for (const m of shot.typing) {
    const n = Math.max(0, Math.min(m.code.length, Math.floor((t - LEAD - m.delay) / KEY) + 1));
    if (n === m.n) continue;
    m.n = n;
    if (n) Object.assign(m.a.pose, { name: 'ready', amount: CHARGE * (n / m.code.length) });
    const cands = m.cands.filter((c) => m.code.slice(0, n).every((x, i) => c.code[i] === x));
    m.a.projection = { items: cands.map((c) => ({ combo: c, plan: m.plans[c.id], reveal: n / c.code.length })), faint: cands.length > 1 };
  }
  aim(game.titleCam);
  for (const f of game.fighters) syncProjection(f);
}
