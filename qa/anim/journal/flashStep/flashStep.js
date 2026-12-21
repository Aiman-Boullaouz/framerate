import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, forwardOf, yawTo } from '../../core/math.js';
import { slowmo } from '../../core/time.js';
import { rng } from '../../core/rng.js';
import { spawnStreak, flash } from '../../render/index.js';
import { TAU, LIM, BEHIND, flatDir, ghost, orbit } from '../kit.js';

const BLINK_T = 0.11;
const SPIN_T = [0.11, 0.16, 0.21];
const DURATION = 0.46;
const ARC = 0.8;
const HOP = 0.2;
const R = 1.0;
const HIT = { dmg: 11, knockback: 5, stun: 0.55, hitstopMs: 120, shake: 12, heavy: true };

export function plan(a, b, c) {
  const d = flatDir(a.pos, b.pos);
  const from = new THREE.Vector3(a.pos.x, 0, a.pos.z);
  const to = new THREE.Vector3(clamp(b.pos.x + d.x * BEHIND, -LIM, LIM), 0, clamp(b.pos.z + d.z * BEHIND, -LIM, LIM));
  const hitAt = to.clone().addScaledVector(d, -BEHIND);
  const face = yawTo(to, hitAt);
  const side = rng() < 0.5 ? 1 : -1;
  const at = (k) => from.clone().lerp(to, k).add(new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(side * ARC * Math.sin(k * Math.PI)));
  const frames = [{ t: 0, x: from.x, z: from.z, yaw: yawTo(from, b.pos), pose: 'blink' }];
  for (const k of [0.25, 0.5, 0.75]) {
    const p = at(k);
    frames.push({ t: k * BLINK_T, x: p.x, z: p.z, yaw: yawTo(from, b.pos), pose: 'blink', hidden: true });
  }
  [0.15, 0.55, 1].forEach((amount, i) => frames.push({ t: SPIN_T[i], x: to.x, z: to.z, y: i === 1 ? HOP : 0, yaw: face, pose: 'tornado', amount }));
  frames.push({ t: DURATION, x: to.x, z: to.z, yaw: face, pose: 'tornado', amount: 1, project: false });

  return {
    duration: DURATION,
    frames,
    strikes: [{ t: SPIN_T[2], x: hitAt.x, z: hitAt.z, r: R, opts: { ...HIT, color: c.color }, onHit: ({ a, b }) => { b.facing = yawTo(b.pos, a.pos); } }],
    cues: [
      { t: 0, run: ({ a }) => {
        orbit(hitAt, 4.4, 1.6, yawTo(from, hitAt) - Math.PI / 2, 0.5, 1.2);
        for (let i = 0; i < 6; i++) ghost(a, { at: at(i / 5), pose: 'blink', amount: 1, life: 0.2 + i * 0.07, opacity: 0.5 });
        for (let i = 0; i < 6; i++) {
          const y = rand(0.3, 1.9);
          spawnStreak(from.clone().setY(y), to.clone().setY(y), { fighter: a, width: rand(0.02, 0.05), life: 0.25 });
        }
      } },
      { t: BLINK_T, run: ({ a }) => emit('blink', { fighter: a, from: from.clone(), to: to.clone() }) },
      { t: SPIN_T[1], run: ({ a }) => ghost(a, { life: 0.35, opacity: 0.45 }) },
      { t: SPIN_T[2], run: ({ a }) => {
        ghost(a, { life: 0.5, opacity: 0.4 });
        for (let i = 0; i < 8; i++) {
          const p = forwardOf(face + (i * TAU) / 8).multiplyScalar(1.4), q = forwardOf(face + ((i + 1) * TAU) / 8).multiplyScalar(1.4);
          spawnStreak(new THREE.Vector3(to.x + p.x, 0.8, to.z + p.z), new THREE.Vector3(to.x + q.x, 0.8, to.z + q.z), { fighter: a, width: 0.05, life: 0.25 });
        }
      } },
      { t: SPIN_T[2] + 0.01, run: ({ landed }) => {
        if (!landed) return;
        flash(c.color, 0.35);
        slowmo(0.35, 0.12);
      } },
    ],
  };
}
