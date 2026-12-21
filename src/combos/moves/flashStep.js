import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, forwardOf, yawTo } from '../../core/math.js';
import { slowmo } from '../../core/time.js';
import { rng } from '../../core/rng.js';
import { spawnStreak, flash } from '../../render/index.js';
import { TAU, LIM, BEHIND, flatDir, ghost, orbit } from '../kit.js';
import { CONTACT } from '../../fighter/poses.js';

const WIND = 0.1;
const TRAVEL = 0.11;
const ARRIVE = WIND + TRAVEL;
const HIT_T = ARRIVE + 0.12;
const DURATION = HIT_T + 0.36;
const ARC = 0.8;
const R = 1.2;
const HIT = { dmg: 11, knockback: 5, stun: 0.55, hitstopMs: 120, shake: 12, heavy: true };

export function plan(a, b, c) {
  const d = flatDir(a.pos, b.pos);
  const from = new THREE.Vector3(a.pos.x, 0, a.pos.z);
  const to = new THREE.Vector3(clamp(b.pos.x + d.x * BEHIND, -LIM, LIM), 0, clamp(b.pos.z + d.z * BEHIND, -LIM, LIM));
  const hitAt = to.clone().addScaledVector(d, -BEHIND);
  const face = yawTo(to, hitAt);
  const side = rng() < 0.5 ? 1 : -1;
  const at = (k) => from.clone().lerp(to, k).add(new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(side * ARC * Math.sin(k * Math.PI)));
  const aim = yawTo(from, b.pos);
  const frames = [
    { t: 0, x: from.x, z: from.z, yaw: aim, pose: 'dash', amount: 0 },
    { t: WIND - 0.03, x: from.x, z: from.z, yaw: aim, pose: 'dash', amount: 0 },
    { t: WIND, x: from.x, z: from.z, yaw: aim, pose: 'dash', amount: 0.25 },
  ];
  for (const k of [0.25, 0.5, 0.75]) {
    const p = at(k);
    frames.push({ t: WIND + k * TRAVEL, x: p.x, z: p.z, yaw: aim, pose: 'blink', hidden: true });
  }
  frames.push(
    { t: ARRIVE, x: to.x, z: to.z, yaw: face, pose: 'tornado', amount: CONTACT.tornado * 0.5 },
    { t: ARRIVE + 0.05, x: to.x, z: to.z, yaw: face, pose: 'tornado', amount: CONTACT.tornado * 0.6 },
    { t: HIT_T, x: to.x, z: to.z, yaw: face, pose: 'tornado', amount: CONTACT.tornado },
    { t: DURATION, x: to.x, z: to.z, yaw: face, pose: 'tornado', amount: 1, project: false },
  );

  return {
    duration: DURATION,
    frames,
    strikes: [{ t: HIT_T, x: hitAt.x, z: hitAt.z, r: R, opts: { ...HIT, color: c.color }, onHit: ({ a, b }) => { b.facing = yawTo(b.pos, a.pos); } }],
    cues: [
      { t: WIND, run: ({ a }) => {
        orbit(hitAt, 4.4, 1.6, yawTo(from, hitAt) - Math.PI / 2, 0.5, 1.2);
        for (let i = 0; i < 6; i++) ghost(a, { at: at(i / 5), pose: 'blink', amount: 1, life: 0.2 + i * 0.07, opacity: 0.5 });
        for (let i = 0; i < 6; i++) {
          const y = rand(0.3, 1.9);
          spawnStreak(from.clone().setY(y), to.clone().setY(y), { fighter: a, width: rand(0.02, 0.05), life: 0.25 });
        }
      } },
      { t: ARRIVE, run: ({ a }) => emit('blink', { fighter: a, from: from.clone(), to: to.clone() }) },
      { t: HIT_T - 0.05, run: ({ a }) => ghost(a, { life: 0.35, opacity: 0.45 }) },
      { t: HIT_T, run: ({ a }) => {
        ghost(a, { life: 0.5, opacity: 0.4 });
        for (let i = 0; i < 8; i++) {
          const p = forwardOf(face + (i * TAU) / 8).multiplyScalar(1.4), q = forwardOf(face + ((i + 1) * TAU) / 8).multiplyScalar(1.4);
          spawnStreak(new THREE.Vector3(to.x + p.x, 0.8, to.z + p.z), new THREE.Vector3(to.x + q.x, 0.8, to.z + q.z), { fighter: a, width: 0.05, life: 0.25 });
        }
      } },
      { t: HIT_T + 0.01, run: ({ landed }) => {
        if (!landed) return;
        flash(c.color, 0.35);
        slowmo(0.35, 0.12);
      } },
    ],
  };
}
