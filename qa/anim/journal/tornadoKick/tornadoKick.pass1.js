import * as THREE from 'three';
import { clamp, forwardOf, yawTo } from '../../core/math.js';
import { LIM, ghost } from '../kit.js';
import { spawnStreak } from '../../render/index.js';

const RANGE = 1.75;
const T_HIT = 0.2;
const DURATION = 0.6;
const SHOWN = [0.1, 0.15, 0.2, 0.26, 0.34, 0.44];
const SWEEP = [[0.12, -0.85], [0.15, 0.05], [0.2, Math.PI / 2], [0.26, Math.PI / 2 + 1.8], [0.3, Math.PI / 2 + 3], [0.34, Math.PI / 2 + 4]];
const HIT = { dmg: 6, launch: 3.5, knockback: 9, stun: 0.4, hitstopMs: 90, shake: 11, heavy: true };

const amountAt = (t) => (t <= T_HIT ? 0.5 * t / T_HIT : 0.5 + 0.5 * (t - T_HIT) / (DURATION - T_HIT));

export function plan(a, b) {
  const x = clamp(a.pos.x, -LIM, LIM), z = clamp(a.pos.z, -LIM, LIM);
  const base = yawTo(a.pos, b.pos);
  const frames = [0, ...SHOWN].map((t) => ({ t, x, z, yaw: base, pose: 'tornado', amount: amountAt(t) }));
  frames.push({ t: DURATION, x, z, yaw: base, pose: 'tornado', amount: 1, project: false });
  const cues = SWEEP.slice(1).map(([t, s], i) => ({
    t,
    run: ({ a }) => {
      ghost(a, { life: 0.3 + t, opacity: 0.45 });
      const p = forwardOf(base + SWEEP[i][1] - Math.PI / 2).multiplyScalar(RANGE), q = forwardOf(base + s - Math.PI / 2).multiplyScalar(RANGE);
      spawnStreak(new THREE.Vector3(x + p.x, 0.7, z + p.z), new THREE.Vector3(x + q.x, 0.7, z + q.z), { fighter: a, width: 0.05, life: 0.22 });
    },
  }));
  return { duration: DURATION, frames, strikes: [{ t: T_HIT, x, z, r: RANGE, opts: HIT }], cues };
}
