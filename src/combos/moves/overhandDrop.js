import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, yawTo } from '../../core/math.js';
import { shake } from '../../combat/camera.js';
import { spawnHitSpark, spawnStreak } from '../../render/index.js';
import { LIM, chest, ghost } from '../kit.js';

const CROUCH_T = 0.1;
const HOP_N = 12;
const HOP_DT = 0.02;
const HOP_H = 1.1;
const MAX_TRAVEL = 2.6;
const GAP = 0.85;
const PEAK_K = 0.85;
const SLAM_N = 4;
const SLAM_DT = 1 / 60;
const RECOVER = 0.26;
const FOOT = 0.6;
const REACH = 1.2;
const HIT = { dmg: 8, knockback: 3, stun: 0.45, hitstopMs: 110, shake: 11, heavy: true };

export function plan(a, b) {
  const x0 = a.pos.x, z0 = a.pos.z;
  const dx = b.pos.x - x0, dz = b.pos.z - z0, dist = Math.hypot(dx, dz);
  const ux = dist > 1e-3 ? dx / dist : Math.sin(a.facing), uz = dist > 1e-3 ? dz / dist : Math.cos(a.facing);
  const go = clamp(dist - GAP, 0, MAX_TRAVEL);
  const lx = clamp(x0 + ux * go, -LIM, LIM), lz = clamp(z0 + uz * go, -LIM, LIM);
  const yaw = dist > 1e-3 ? yawTo(a.pos, b.pos) : a.facing;
  const at = (k) => ({ x: x0 + (lx - x0) * k, z: z0 + (lz - z0) * k });
  const frames = [
    { t: 0, ...at(0), y: 0, yaw, pose: 'overhand', amount: 0, project: false },
    { t: CROUCH_T, ...at(0), y: 0, yaw, pose: 'overhand', amount: 0.15 },
  ];
  const cues = [{ t: 0, run: () => emit('swing', { fighter: a, kind: 'combo' }) }];
  for (let i = 1; i <= HOP_N; i++) {
    const k = i / HOP_N, t = CROUCH_T + i * HOP_DT;
    frames.push({ t, ...at(k * PEAK_K), y: HOP_H * Math.sin(k * Math.PI / 2), yaw, pose: 'overhand', amount: 0.15 + 0.23 * k, project: i % 3 === 0 });
    if (i % 3 === 0) cues.push({ t, run: ({ a }) => ghost(a, { life: 0.3, opacity: 0.35 }) });
  }
  const tHop = CROUCH_T + HOP_N * HOP_DT;
  for (let i = 1; i <= SLAM_N; i++) {
    const k = i / SLAM_N, t = tHop + i * SLAM_DT;
    frames.push({ t, ...at(PEAK_K + (1 - PEAK_K) * k), y: HOP_H * (1 - k), yaw, pose: 'overhand', amount: 0.38 + 0.2 * k, project: i > 2 });
    cues.push({ t, run: ({ a }) => ghost(a, { life: 0.35, opacity: 0.5 }) });
  }
  const tHit = tHop + SLAM_N * SLAM_DT, duration = tHit + RECOVER;
  frames.push({ t: duration, x: lx, z: lz, y: 0, yaw, pose: 'overhand', amount: 1, project: false });
  const fx = clamp(lx + ux * FOOT, -LIM, LIM), fz = clamp(lz + uz * FOOT, -LIM, LIM);
  cues.push({
    t: tHit,
    run: ({ a }) => {
      const foot = new THREE.Vector3(fx, 0.05, fz);
      for (let i = 0; i < 10; i++) {
        const an = rand(0, Math.PI * 2), r = rand(0.5, 1.2);
        spawnStreak(foot, new THREE.Vector3(fx + Math.sin(an) * r, rand(0.05, 0.4), fz + Math.cos(an) * r), { fighter: a, width: rand(0.02, 0.05), life: 0.3 });
      }
      spawnHitSpark(foot.clone().setY(0.2), 0.4);
      shake(6, 0.2);
      emit('land', { fighter: a, hard: true, pos: a.pos.clone() });
    },
  });
  return {
    duration,
    frames,
    strikes: [{ t: tHit, x: fx, z: fz, r: REACH, opts: HIT, onHit: ({ b }) => spawnHitSpark(chest(b.pos), 0.6) }],
    cues,
  };
}
