import * as THREE from 'three';
import { clamp, forwardOf, yawTo } from '../../core/math.js';
import { LIM, ghost } from '../kit.js';
import { spawnStreak } from '../../render/index.js';

const RANGE = 1.5;
const T_HIT = 0.2;
const DURATION = 0.65;
const SHOWN = [0.1, 0.15, 0.2, 0.26, 0.32, 0.38, 0.44];
const SWEEP = [[0.12, -0.45], [0.15, 0.31], [0.2, Math.PI / 2], [0.26, Math.PI / 2 + 1.5], [0.32, Math.PI / 2 + 2.8], [0.38, Math.PI / 2 + 3.75]];
const ANKLE = 0.12;
const HIT = { dmg: 5, launch: 3, knockback: 2, stun: 0.35, hitstopMs: 80, shake: 8, heavy: true };

const amountAt = (t) => (t <= T_HIT ? 0.4 * t / T_HIT : 0.4 + 0.6 * (t - T_HIT) / (DURATION - T_HIT));

export function plan(a, b) {
  const x = clamp(a.pos.x, -LIM, LIM), z = clamp(a.pos.z, -LIM, LIM);
  const base = yawTo(a.pos, b.pos);
  const frames = [0, ...SHOWN].map((t) => ({ t, x, z, yaw: base, pose: 'sweep', amount: amountAt(t) }));
  frames.push({ t: DURATION, x, z, yaw: base, pose: 'sweep', amount: 1, project: false });
  const cues = SWEEP.slice(1).map(([t, s], i) => ({
    t,
    run: ({ a }) => {
      ghost(a, { life: 0.3 + t, opacity: 0.45 });
      const from = base + SWEEP[i][1] - Math.PI / 2, to = base + s - Math.PI / 2;
      for (const r of [RANGE, RANGE * 0.6]) {
        const p = forwardOf(from).multiplyScalar(r), q = forwardOf(to).multiplyScalar(r);
        spawnStreak(new THREE.Vector3(x + p.x, ANKLE, z + p.z), new THREE.Vector3(x + q.x, ANKLE, z + q.z), { fighter: a, width: 0.05, life: 0.22 });
      }
    },
  }));
  return { duration: DURATION, frames, strikes: [{ t: T_HIT, x, z, r: RANGE, opts: HIT }], cues };
}
