import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, forwardOf, yawTo } from '../../core/math.js';
import { setDim, spawnHitSpark, spawnStreak, flash } from '../../render/index.js';
import { showPanels, clearPanels, faceCam, orbitCam } from '../../render/panels.js';
import { LIM, chest, ghost, orbit } from '../kit.js';

const RUSH = [
  { ang: 0.6, y: 0, pose: 'jab' },
  { ang: -2.5, y: 0.7, pose: 'kick' },
  { ang: 2.0, y: 0, pose: 'tornado' },
  { ang: -1.1, y: 1.1, pose: 'overhand' },
  { ang: 3.0, y: 0.4, pose: 'kick' },
  { ang: 0, y: 0, pose: 'uppercut' },
];
const VANISH = 0.2;
const GAP = 0.14;
const HOLD = 0.1;
const END = 0.4;
const DIST = 0.9;
const LAST_DIST = 1.0;
const R = 1.0;
const HIT = { dmg: 4, noKO: true, stun: 1, hitstopMs: 75, shake: 6 };
const LAUNCH = { dmg: 9, launch: 7, knockback: 8, hitstopMs: 160, shake: 20, heavy: true };

export function plan(a, b, c) {
  const cx = clamp(b.pos.x, -LIM, LIM), cz = clamp(b.pos.z, -LIM, LIM);
  const center = new THREE.Vector3(cx, 0, cz);
  const th = yawTo(center, a.pos);
  const start = new THREE.Vector3(a.pos.x, 0, a.pos.z);
  const n = RUSH.length;
  const duration = VANISH + (n - 1) * GAP + END;
  const frames = [{ t: 0, x: start.x, z: start.z, yaw: a.facing, pose: 'blink', amount: 0, hidden: true, project: false }];
  const strikes = [];
  const cues = [{
    t: 0,
    run: ({ a }) => {
      setDim(0.35);
      orbit(center, 5, 2.8, th + 0.3, 0.9, 1.0);
      ghost(a, { at: start, life: 0.4 });
      spawnHitSpark(chest(start), 0.3, c.color);
    },
  }, {
    t: VANISH,
    run: ({ a, b }) => showPanels({
      duration: (n - 1) * GAP + 0.1,
      panels: [
        { poly: [[0, 0], [1, 0], [1, 0.4], [0, 0.55]], cam: orbitCam(center, { r: 4.2, h: 1.2, yaw: th - 0.6, spin: -0.8, fov: 50 }) },
        { poly: [[0, 0.55], [0.55, 0.4675], [0.45, 1], [0, 1]], cam: faceCam(b, { yaw: 0.4, dist: 1.5, h: 1.55, look: 1.4, fov: 36 }) },
        { poly: [[0.55, 0.4675], [1, 0.4], [1, 1], [0.45, 1]], cam: faceCam(a, { yaw: 0.8, dist: 2, h: 0.2, look: 1.3, fov: 55 }) },
      ],
    }),
  }];
  let prev = start;
  RUSH.forEach((s, i) => {
    const last = i === n - 1, t = VANISH + i * GAP;
    const f = forwardOf(th + s.ang);
    const d = last ? LAST_DIST : DIST;
    const p = new THREE.Vector3(clamp(cx + f.x * d, -LIM, LIM), s.y, clamp(cz + f.z * d, -LIM, LIM));
    const yaw = yawTo(p, center), from = prev;
    frames.push({ t, x: p.x, z: p.z, y: s.y, yaw, pose: s.pose, amount: 1 });
    frames.push({ t: last ? duration : t + HOLD, x: p.x, z: p.z, y: last ? 0 : s.y, yaw, pose: s.pose, amount: 1, project: false });
    if (!last) frames.push({ t: t + GAP - 0.01, x: p.x, z: p.z, y: s.y, yaw, pose: 'blink', amount: 1, hidden: true, project: false });
    strikes.push({ t, x: cx, z: cz, r: R, opts: last ? LAUNCH : HIT });
    cues.push({
      t,
      run: ({ a }) => {
        ghost(a, { at: p, yaw, pose: s.pose, amount: 0.4, life: 0.3, opacity: 0.3 });
        spawnStreak(chest(from), chest(p), { fighter: a, width: 0.06, life: 0.25 });
        emit('blink', { fighter: a, from: from.clone(), to: p.clone() });
        if (last) { clearPanels(); flash(c.color, 0.25); }
      },
    });
    prev = p;
  });
  return { duration, frames, strikes, cues };
}
