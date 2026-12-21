import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, forwardOf, yawTo } from '../../core/math.js';
import { slowmo } from '../../core/time.js';
import { shake } from '../../combat/camera.js';
import { spawnHitSpark, spawnStreak, flash, setLetterbox, setDim } from '../../render/index.js';
import { showPanels, clearPanels, faceCam, orbitCam } from '../../render/panels.js';
import { TAU, LIM, chest, ghost, orbit } from '../kit.js';

const N = 10;
const R = 1.7;
const ORDER = [0, 5, 3, 8, 1, 6, 4, 9, 2, 7];
const POSES = ['kick', 'jab', 'tornado', 'overhand', 'uppercut', 'elbow', 'knee', 'hook', 'cross', 'kick'];
const CHARGE = 0.3;
const VANISH = 0.12;
const GAP = 0.1;
const HOP = 0.02;
const HIT_R = 1.1;
const RING_HIT = { dmg: 1.8, noKO: true, noMeter: true, stun: 1, hitstopMs: 45, shake: 7 };
const FINISH = { dmg: 12, launch: 9, knockback: 12, hitstopMs: 320, shake: 34, heavy: true, noMeter: true };

const spot = (b, an, d, y = 0) => {
  const p = b.clone().addScaledVector(forwardOf(an), d);
  return new THREE.Vector3(clamp(p.x, -LIM, LIM), y, clamp(p.z, -LIM, LIM));
};

export function plan(a, b, c) {
  const tp = b.pos.clone().setY(0);
  const sp = a.pos.clone().setY(0);
  const th = yawTo(tp, sp);
  const face = yawTo(sp, tp);
  const frames = [
    { t: 0, x: sp.x, z: sp.z, yaw: face, pose: 'windup', project: false },
    { t: CHARGE, x: sp.x, z: sp.z, yaw: face, pose: 'windup', project: false },
    { t: CHARGE + VANISH, x: sp.x, z: sp.z, yaw: face, pose: 'blink', hidden: true, project: false },
  ];
  const strikes = [];
  const track = [tp];
  const cues = [
    {
      t: 0,
      run: () => {
        setLetterbox(true);
        setDim(0.55);
        orbit(tp, 4.4, 2.0, th + 0.6, 0.7, 1.1);
        slowmo(0.35, 0.9);
        emit('charge', { fighter: a, duration: 0.9 });
      },
    },
  ];
  for (let i = 0; i < 10; i++)
    cues.push({
      t: i * 0.03,
      run: () => {
        const core = chest(sp);
        for (let j = 0; j < 3; j++) {
          const p = new THREE.Vector3().randomDirection().multiplyScalar(rand(1.5, 2.8)).add(core);
          spawnStreak(p, core.clone().lerp(p, 0.25), { fighter: a, width: 0.03, life: 0.2 });
        }
        shake(2 + i * 0.6, 0.15);
      },
    });
  cues.push({
    t: CHARGE,
    run: () => {
      flash(c.color, 0.5);
      ghost(a, { at: sp, yaw: face, pose: 'windup', amount: 1, life: 0.5 });
    },
  });
  cues.push({
    t: CHARGE + VANISH,
    run: () => showPanels({
      duration: N * GAP + HOP + 0.1,
      panels: [
        { poly: [[0, 0], [0.58, 0], [0.5, 0.48], [0, 0.53]], cam: faceCam(b, { yaw: 0.5, dist: 2.0, h: 1.6, look: 1.4, fov: 38 }) },
        { poly: [[0.58, 0], [1, 0], [1, 0.43], [0.5, 0.48]], cam: faceCam(a, { yaw: -0.6, dist: 1.8, h: 1.3, look: 1.2, fov: 40 }) },
        { poly: [[0, 0.53], [0.5, 0.48], [0.4, 1], [0, 1]], cam: faceCam(b, { yaw: 2.4, dist: 2.4, h: 0.25, look: 1.5, fov: 55 }) },
        { poly: [[0.5, 0.48], [1, 0.43], [1, 1], [0.4, 1]], cam: orbitCam(tp, { r: 5.5, h: 4.5, yaw: th, spin: 1.2, look: 0.8, fov: 50 }) },
      ],
    }),
  });
  let t = CHARGE + VANISH + HOP;
  let prev = sp;
  const ringEnd = t + N * GAP;
  ORDER.forEach((k, i) => {
    const an = th + (k / N) * TAU;
    const at = spot(tp, an, R, k % 3 === 1 ? 0.6 : 0);
    const yaw = yawTo(at, tp);
    track.push(at);
    const from = prev;
    frames.push(
      { t, x: at.x, z: at.z, y: at.y, yaw, pose: POSES[i], amount: 1 },
      { t: t + GAP - HOP, x: at.x, z: at.z, y: at.y, yaw, pose: POSES[i], amount: 1, project: false },
    );
    const sk = { t, x: tp.x, z: tp.z, r: HIT_R, opts: { color: c.color, ...RING_HIT } };
    strikes.push(sk);
    track.push(sk);
    const life = ringEnd + 0.3 - t;
    cues.push(
      {
        t,
        run: (ctx) => {
          spawnHitSpark(chest(at), 0.25, c.color);
          spawnStreak(chest(from), chest(at), { fighter: a, width: 0.05, life: 0.2 });
          spawnStreak(chest(at), chest(ctx.b.pos), { fighter: a, width: 0.08, life: 0.2 });
          ghost(a, { at, yaw, pose: POSES[i], amount: 1, life, opacity: 0.6 });
          emit('blink', { fighter: a, from: from.clone(), to: at.clone() });
        },
      },
      { t: t + 0.01, run: (ctx) => ctx.landed && flash(c.color, 0.15) },
    );
    prev = at;
    t += GAP;
  });
  const fin = spot(tp, th, 0.9);
  const fy = yawTo(fin, tp);
  track.push(fin);
  const tk = ringEnd + 0.14;
  frames.push(
    { t: ringEnd, x: fin.x, z: fin.z, yaw: fy, pose: 'ready', project: false },
    { t: tk, x: fin.x, z: fin.z, yaw: fy, pose: 'kick', amount: 1 },
    { t: tk + 0.6, x: fin.x, z: fin.z, yaw: fy, pose: 'kick', amount: 1, project: false },
  );
  strikes.push({ t: tk, x: tp.x, z: tp.z, r: HIT_R, opts: { color: c.color, ...FINISH } });
  track.push(...frames.slice(3), strikes.at(-1));
  cues.push({
    t: CHARGE,
    run: (ctx) => {
      const dx = ctx.b.pos.x - tp.x, dz = ctx.b.pos.z - tp.z;
      for (const o of new Set(track)) {
        o.x = clamp(o.x + dx, -LIM, LIM);
        o.z = clamp(o.z + dz, -LIM, LIM);
      }
      ctx.a.projection.moved = (ctx.a.projection.moved ?? 0) + 1;
    },
  });
  cues.push(
    { t: ringEnd, run: () => { clearPanels(); orbit(tp, 3.0, 1.3, th + 1.1, 0.3, 1.3); } },
    {
      t: tk,
      run: () => {
        ghost(a, { at: fin, yaw: fy, pose: 'tornado', amount: 0.5, life: 0.5, opacity: 0.45 });
        flash('#fff', 1);
        ghost(a, { at: fin, yaw: fy, pose: 'kick', amount: 1, life: 0.8, opacity: 0.6 });
      },
    },
  );
  cues.sort((p, q) => p.t - q.t);
  return { duration: tk + 0.6, frames, strikes, cues };
}
