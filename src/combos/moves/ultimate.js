import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, forwardOf, yawTo } from '../../core/math.js';
import { slowmo } from '../../core/time.js';
import { shake } from '../../combat/camera.js';
import { spawnHitSpark, spawnStreak, flash, setLetterbox, setDim } from '../../render/index.js';
import { crackPanels, clearPanels, faceCam, orbitCam } from '../../render/panels.js';
import { CONTACT } from '../../fighter/poses.js';
import { TAU, LIM, chest, ghost, orbit } from '../kit.js';

const N = 10;
const R = 1.7;
const ORDER = [0, 5, 3, 8, 1, 6, 4, 9, 2, 7];
const POSES = ['kick', 'jab', 'tornado', 'overhand', 'uppercut', 'elbow', 'knee', 'hook', 'cross', 'kick'];
const CHARGE = 0.3;
const VANISH = 0.12;
const GAP = 0.14;
const HOP = 0.02;
const ARRIVE = 0.09;
const COIL = 0.04;
const FOLLOW = 0.03;
const HOOK = CONTACT.powerhook;
const HIT_R = 1.0;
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
    { t: 0, x: sp.x, z: sp.z, yaw: face, pose: 'windup', amount: 0, project: false },
    { t: CHARGE, x: sp.x, z: sp.z, yaw: face, pose: 'windup', amount: 1, project: false },
    { t: CHARGE + VANISH, x: sp.x, z: sp.z, yaw: face, pose: POSES[0], amount: (CONTACT[POSES[0]] ?? 1) * 0.25, hidden: true, project: false },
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
  const cams = [
    faceCam(a, { yaw: -0.6, dist: 2.6, h: 1.3, look: 1.0, fov: 48 }),
    faceCam(b, { yaw: 0.5, dist: 2.0, h: 1.6, look: 1.4, fov: 38 }),
    orbitCam(tp, { r: 5.5, h: 4.5, yaw: th, spin: 1.2, look: 0.8, fov: 50 }),
    faceCam(b, { yaw: 2.4, dist: 2.4, h: 0.25, look: 1.5, fov: 55 }),
  ];
  const crack = (run) => crackPanels(cams, run.landed);
  let t = CHARGE + VANISH + HOP + ARRIVE;
  let prev = sp;
  const ringEnd = t + (N - 1) * GAP + FOLLOW + HOP;
  ORDER.forEach((k, i) => {
    const an = th + (k / N) * TAU;
    const at = spot(tp, an, R, k % 3 === 1 ? 0.6 : 0);
    const yaw = yawTo(at, tp);
    track.push(at);
    const from = prev;
    const ck = CONTACT[POSES[i]] ?? 1;
    const fr = (dt, amount, project = false) => ({ t: t + dt, x: at.x, z: at.z, y: at.y, yaw, pose: POSES[i], amount, project });
    frames.push(
      fr(-ARRIVE, ck < 1 ? ck * 0.25 : 0),
      fr(-COIL, ck < 1 ? ck * 0.5 : 0.15),
      fr(0, ck, true),
      fr(FOLLOW, ck < 1 ? ck + (1 - ck) * 0.3 : 0.85),
    );
    const sk = { t, x: tp.x, z: tp.z, r: HIT_R, opts: { color: c.color, ...RING_HIT }, onHit: crack };
    strikes.push(sk);
    track.push(sk);
    const life = ringEnd + 0.3 - t;
    cues.push(
      {
        t: t - ARRIVE,
        run: () => {
          spawnStreak(chest(from), chest(at), { fighter: a, width: 0.05, life: 0.2 });
          emit('blink', { fighter: a, from: from.clone(), to: at.clone() });
        },
      },
      {
        t,
        run: (ctx) => {
          spawnHitSpark(chest(at), 0.25, c.color);
          spawnStreak(chest(at), chest(ctx.b.pos), { fighter: a, width: 0.08, life: 0.2 });
          ghost(a, { at, yaw, pose: POSES[i], amount: ck, life, opacity: 0.6 });
        },
      },
      { t: t + 0.01, run: (ctx) => ctx.landed && flash(c.color, 0.15) },
    );
    prev = at;
    t += GAP;
  });
  const fin = spot(tp, th, 0.75);
  const fy = yawTo(fin, tp);
  track.push(fin);
  const tk = ringEnd + 0.34;
  const kf = (t, amount, project = false) => ({ t, x: fin.x, z: fin.z, yaw: fy, pose: 'powerhook', amount, project });
  frames.push(
    kf(ringEnd, 0.05),
    kf(tk - 0.1, 0.35),
    kf(tk - 0.05, 0.45),
    kf(tk, HOOK, true),
    kf(tk + 0.14, 0.72),
    kf(tk + 0.72, 1),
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
        ghost(a, { at: fin, yaw: fy, pose: 'powerhook', amount: 0.45, life: 0.5, opacity: 0.45 });
        flash('#fff', 1);
        ghost(a, { at: fin, yaw: fy, pose: 'powerhook', amount: HOOK, life: 0.8, opacity: 0.6 });
      },
    },
  );
  cues.sort((p, q) => p.t - q.t);
  return { duration: tk + 0.72, frames, strikes, cues };
}
