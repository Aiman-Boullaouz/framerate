import * as THREE from 'three';
import { clamp, forwardOf, yawTo } from '../../core/math.js';
import { LIM, ghost } from '../kit.js';
import { spawnStreak } from '../../render/index.js';

const RANGE = 1.4;
const STEPS = 6;
const WIND = 0.06;
const STEP_T = 0.035;
const HIT_STEP = 3;
const SWEPT = 0.8;
const STEP_ANG = 1.1;
const ANKLE = 0.12;
const RECOVER = 0.22;
const HIT = { dmg: 5, launch: 3, knockback: 2, stun: 0.35, hitstopMs: 80, shake: 8, heavy: true };

export function plan(a, b) {
  const x = clamp(a.pos.x, -LIM, LIM), z = clamp(a.pos.z, -LIM, LIM);
  const base = yawTo(a.pos, b.pos);
  const at = (i) => WIND + (i - 1) * STEP_T;
  const duration = at(STEPS) + RECOVER;
  const frames = [{ t: 0, x, z, yaw: base, pose: 'sweep', amount: 0 }];
  const cues = [];
  for (let i = 1; i <= STEPS; i++) {
    const k = (i / STEPS) * SWEPT, leg = base + (i - HIT_STEP) * STEP_ANG;
    frames.push({ t: at(i), x, z, yaw: base, pose: 'sweep', amount: k });
    cues.push({
      t: at(i),
      run: ({ a }) => {
        ghost(a, { at: new THREE.Vector3(x, 0, z), yaw: base, pose: 'sweep', amount: k, life: 0.3 + k * 0.25, opacity: 0.45 });
        for (const r of [RANGE, RANGE * 0.6]) {
          const p = forwardOf(leg - STEP_ANG).multiplyScalar(r), q = forwardOf(leg).multiplyScalar(r);
          spawnStreak(new THREE.Vector3(x + p.x, ANKLE, z + p.z), new THREE.Vector3(x + q.x, ANKLE, z + q.z), { fighter: a, width: 0.05, life: 0.22 });
        }
      },
    });
  }
  frames.push({ t: duration, x, z, yaw: base, pose: 'sweep', amount: 1, project: false });
  return { duration, frames, strikes: [{ t: at(HIT_STEP), x, z, r: RANGE, opts: HIT }], cues };
}
