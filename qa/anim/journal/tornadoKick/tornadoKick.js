import * as THREE from 'three';
import { clamp, forwardOf, yawTo } from '../../core/math.js';
import { TAU, LIM, ghost } from '../kit.js';
import { spawnStreak } from '../../render/index.js';

const RANGE = 1.6;
const STEPS = 6;
const WIND = 0.05;
const STEP_T = 0.04;
const HIT_STEP = 3;
const HOP = 0.35;
const RECOVER = 0.1;
const HIT = { dmg: 6, launch: 3.5, knockback: 9, stun: 0.4, hitstopMs: 90, shake: 11, heavy: true };

export function plan(a, b) {
  const x = clamp(a.pos.x, -LIM, LIM), z = clamp(a.pos.z, -LIM, LIM);
  const base = yawTo(a.pos, b.pos);
  const at = (i) => WIND + (i - 1) * STEP_T;
  const duration = at(STEPS) + STEP_T + RECOVER;
  const frames = [{ t: 0, x, z, yaw: base, pose: 'tornado', amount: 0 }];
  const cues = [];
  for (let i = 1; i <= STEPS; i++) {
    const k = i / STEPS, yaw = base + k * TAU, y = Math.sin(k * Math.PI) * HOP;
    frames.push({ t: at(i), x, z, y, yaw: base, pose: 'tornado', amount: k });
    cues.push({
      t: at(i),
      run: ({ a }) => {
        const f = forwardOf(yaw);
        ghost(a, { at: new THREE.Vector3(x + f.x * 0.3, y, z + f.z * 0.3), yaw: base, pose: 'tornado', amount: k, life: 0.3 + k * 0.25, opacity: 0.5 });
        const p = forwardOf(yaw - TAU / STEPS).multiplyScalar(RANGE), q = f.multiplyScalar(RANGE);
        spawnStreak(new THREE.Vector3(x + p.x, 0.7, z + p.z), new THREE.Vector3(x + q.x, 0.7, z + q.z), { fighter: a, width: 0.05, life: 0.22 });
      },
    });
  }
  frames.push({ t: duration, x, z, yaw: base, pose: 'tornado', amount: 1, project: false });
  return { duration, frames, strikes: [{ t: at(HIT_STEP), x, z, r: RANGE, opts: HIT }], cues };
}
