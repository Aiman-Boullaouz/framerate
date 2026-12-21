import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, forwardOf, rightOf, yawTo } from '../../core/math.js';
import { slowmo, hitstop, SIM_DT } from '../../core/time.js';
import { shake, setCinematic } from '../../combat/camera.js';
import { spawnStreak, flash, setLetterbox, setDim, spawnCrater } from '../../render/index.js';
import { crackPanels, clearPanels, faceCam, orbitCam } from '../../render/panels.js';
import { CONTACT } from '../../fighter/poses.js';
import { TAU, LIM, chest, ghost, orbit } from '../kit.js';

const GRAVITY = 23;
const CHARGE = 0.3;
const DASH = 0.1;
const COIL = 0.1;
const UPPER = 0.06;
const TL = CHARGE + DASH + COIL + UPPER;
const TAKEOFF = TL + 0.4;
const A1 = TL + 0.66;
const GAP = 0.21;
const ARRIVE = 0.12;
const SLAM_AT = A1 + 3 * GAP + 0.34;
const LAUNCH = 12;
const DROP = 16;
const CAM_LIM = 6.8;
const AIR = [
  { pose: 'airknee', d: 0.55, an: 0, lift: 0.1 },
  { pose: 'airpunch', d: 0.8, an: 0.7, lift: 0.1 },
  { pose: 'uppercut', d: 0.55, an: -0.7, lift: 0.1 },
  { pose: 'tornado', d: 0.95, an: 0, lift: 0.3 },
];
const HIT_R = 1.0;
const LAUNCHER = { dmg: 3, launch: LAUNCH, knockback: 0, noKO: true, noMeter: true, hitstopMs: 90, shake: 12 };
const AIR_HIT = { dmg: 2.75, knockback: 0, noKO: true, noMeter: true, stun: 1, hitstopMs: 55, shake: 8 };
const SLAM = { dmg: 16, launch: -DROP, knockback: 0, hitstopMs: 200, shake: 30, heavy: true, noMeter: true };

function rise(v, t) {
  let y = 0.01;
  for (let i = Math.round(t / SIM_DT); i > 0; i--) {
    v -= GRAVITY * SIM_DT;
    y += v * SIM_DT;
  }
  return y;
}

function fall(y, v) {
  let n = 0;
  for (; y > 0; n++) {
    v -= GRAVITY * SIM_DT;
    y += v * SIM_DT;
  }
  return n * SIM_DT;
}

const toCentre = (s, m) => (s.x * m.x + s.z * m.z > 0 ? s.negate() : s);
const inRing = (p) => p.set(clamp(p.x, -CAM_LIM, CAM_LIM), p.y, clamp(p.z, -CAM_LIM, CAM_LIM));

function riseCam(a, b) {
  const m = new THREE.Vector3(), s = new THREE.Vector3();
  return (cam) => {
    m.set((a.pos.x + b.pos.x) / 2, 0, (a.pos.z + b.pos.z) / 2);
    toCentre(rightOf(yawTo(a.pos, b.pos), s), m);
    const lo = Math.min(a.pos.y, b.pos.y), hi = Math.max(a.pos.y, b.pos.y);
    inRing(cam.position.copy(m).addScaledVector(s, 4.6 + (hi - lo) * 0.5).setY(0.5 + lo * 0.6));
    cam.lookAt(m.x, (lo + hi) / 2 + 1.1, m.z);
  };
}

function slamCam(b, at, th, top) {
  const s = toCentre(rightOf(th), at.clone());
  const hi = new THREE.Vector3(), lo = new THREE.Vector3();
  return (cam) => {
    hi.copy(at).addScaledVector(s, 4.4).setY(top + 1.6);
    lo.copy(at).addScaledVector(s, 3.2).setY(2.1);
    const k = clamp(1 - b.pos.y / top, 0, 1);
    inRing(cam.position.lerpVectors(hi, lo, k * k * (3 - 2 * k)));
    cam.lookAt(at.x, Math.max(0.4, b.pos.y + 1.1 - 0.4 * k), at.z);
  };
}

export function plan(a, b, c) {
  const T = b.pos.clone().setY(0);
  const sp = a.pos.clone().setY(0);
  const th = yawTo(T, sp);
  const face = yawTo(sp, T);
  const spot = (an, d, y = 0) => {
    const p = T.clone().addScaledVector(forwardOf(th + an), d);
    return new THREE.Vector3(clamp(p.x, -LIM, LIM), y, clamp(p.z, -LIM, LIM));
  };
  const fr = (t, p, pose, amount, project = false) => ({ t, x: p.x, z: p.z, y: p.y, yaw: yawTo(p, T), pose, amount, project });

  const h = [rise(LAUNCH, A1 - TL)];
  AIR.forEach((s, i) => h.push(h[i] + s.lift));
  const top = h[AIR.length];
  const LAND = SLAM_AT + fall(top, -DROP);
  const END = LAND + 0.6;

  const at0 = spot(0, 0.85);
  const frames = [
    { t: 0, x: sp.x, z: sp.z, yaw: face, pose: 'windup', amount: 0, project: false },
    { t: CHARGE - 0.02, x: sp.x, z: sp.z, yaw: face, pose: 'windup', amount: 1, project: false },
    { t: CHARGE, x: sp.x, z: sp.z, yaw: face, pose: 'uppercut', amount: 0, hidden: true, project: false },
    fr(TL - UPPER - COIL, at0, 'uppercut', 0, true),
    fr(TL - UPPER, at0, 'uppercut', 0.08),
    fr(TL, at0, 'uppercut', CONTACT.uppercut, true),
    fr(TL + 0.06, at0.clone().setY(0.25), 'uppercut', 0.85),
    fr(TL + 0.14, at0.clone().setY(0.3), 'uppercut', 1),
    fr(TAKEOFF - 0.12, at0, 'leap', 0),
    fr(TAKEOFF - 0.04, at0, 'leap', 0.05),
    fr(TAKEOFF, at0, 'leap', 0.3, true),
  ];
  const air = [];
  const spots = AIR.map((s, i) => spot(s.an, s.d, h[i]));
  const k1 = spots[0];
  air.push(
    fr(TAKEOFF + 0.08, at0.clone().lerp(k1, 0.6).setY(h[0] * 0.6), 'leap', 0.65, true),
    fr(A1 - ARRIVE - 0.02, k1.clone().setY(h[0] - 0.1), 'leap', 1),
  );
  const strikes = [{ t: TL, x: T.x, z: T.z, r: HIT_R, opts: { color: c.color, ...LAUNCHER } }];
  const tail = [];
  const cams = [
    riseCam(a, b),
    faceCam(b, { yaw: 1.9, dist: 2.8, h: -0.6, look: 1.0, fov: 50 }),
    faceCam(a, { yaw: -0.8, dist: 2.2, h: 2.2, look: 1.0, fov: 46 }),
    orbitCam(T, { r: 2.4, h: h[0] + 4.5, yaw: th, spin: 0.9, look: h[0] + 1, fov: 50 }),
  ];
  AIR.forEach((s, i) => {
    const t = A1 + i * GAP, p = spots[i], ck = CONTACT[s.pose] ?? 1;
    air.push(
      fr(t - ARRIVE, p, s.pose, ck < 1 ? ck * 0.25 : 0),
      fr(t - 0.045, p, s.pose, ck < 1 ? ck * 0.5 : 0.15),
      fr(t, p, s.pose, ck, true),
      fr(t + 0.05, p, s.pose, ck < 1 ? ck + (1 - ck) * 0.3 : 0.85),
    );
    const y = h[i] + s.lift;
    strikes.push({
      t, x: T.x, z: T.z, r: HIT_R, opts: { color: c.color, ...AIR_HIT },
      onHit: (run) => {
        run.b.pos.y = y;
        run.b.pose.name = 'launch';
        crackPanels(cams, run.landed);
      },
    });
    tail.push(
      { t, run: (ctx) => { ghost(a, { at: p, yaw: yawTo(p, T), pose: s.pose, amount: ck, life: 0.5, opacity: 0.55 }); flash(ctx.c.color, 0.15); } },
    );
  });
  const above = spot(0, 0.65, top + 0.9);
  const slamAt = spot(0, 0.65, top + 0.5);
  const ground = spot(0, 0.65);
  air.push(
    fr(A1 + 3 * GAP + 0.1, spots[3].clone().lerp(above, 0.3), 'overhand', 0.12),
    fr(SLAM_AT - 0.11, above, 'overhand', 0.38, true),
    fr(SLAM_AT - 0.06, above.clone().setY(top + 0.85), 'overhand', 0.42),
    fr(SLAM_AT, slamAt, 'overhand', CONTACT.overhand, true),
    fr(LAND - 0.03, ground.clone().setY(0.25), 'overhand', 0.7),
    fr(LAND + 0.04, ground, 'overhand', 0.8, true),
    fr(LAND + 0.35, ground, 'overhand', 0.84),
    fr(END, ground, 'overhand', 1),
  );
  frames.push(...air);
  strikes.push({
    t: SLAM_AT, x: T.x, z: T.z, r: HIT_R, opts: { color: c.color, ...SLAM },
    onHit: (run) => run.b.vel.set(0, -DROP, 0),
  });

  const shift = (list, dx, dz) => {
    for (const o of new Set(list)) {
      o.x = clamp(o.x + dx, -LIM, LIM);
      o.z = clamp(o.z + dz, -LIM, LIM);
    }
  };
  const later = [T, at0, ...spots, above, slamAt, ground, ...frames.slice(3), ...strikes];
  const airborne = [T, ...spots, above, slamAt, ground, ...air, ...strikes.slice(1)];
  strikes[0].onHit = (run) => {
    shift(airborne, run.b.pos.x - strikes[0].x, run.b.pos.z - strikes[0].z);
    run.a.projection.moved = (run.a.projection.moved ?? 0) + 1;
  };

  const cues = [
    {
      t: 0,
      run: () => {
        setLetterbox(true);
        setDim(0.55);
        orbit(T, 4.4, 2.0, th + 0.6, 0.7, 1.1);
        slowmo(0.35, 0.9);
        emit('charge', { fighter: a, duration: 0.9 });
      },
    },
  ];
  for (let i = 0; i < 10; i++)
    cues.push({
      t: i * 0.028,
      run: () => {
        const core = chest(sp);
        for (let j = 0; j < 3; j++) {
          const an = rand(0, TAU), r = rand(0.9, 1.6);
          const p = new THREE.Vector3(sp.x + Math.sin(an) * r, 0.05, sp.z + Math.cos(an) * r);
          spawnStreak(p, p.clone().lerp(core, 0.4), { fighter: a, width: 0.03, life: 0.2 });
        }
        shake(2 + i * 0.6, 0.15);
      },
    });
  cues.push(
    {
      t: CHARGE,
      run: (ctx) => {
        shift(later, ctx.b.pos.x - T.x, ctx.b.pos.z - T.z);
        ctx.a.projection.moved = (ctx.a.projection.moved ?? 0) + 1;
        flash(c.color, 0.5);
        ghost(a, { at: sp, yaw: face, pose: 'windup', amount: 1, life: 0.5 });
        spawnStreak(chest(sp), chest(at0), { fighter: a, width: 0.06, life: 0.25 });
        emit('blink', { fighter: a, from: sp.clone(), to: at0.clone() });
        setCinematic(riseCam(ctx.a, ctx.b));
      },
    },
    {
      t: TL,
      run: (ctx) => {
        if (!ctx.landed) return;
        flash(c.color, 0.3);
        for (let i = 0; i < 6; i++) {
          const x = T.x + rand(-0.5, 0.5), z = T.z + rand(-0.5, 0.5);
          spawnStreak(new THREE.Vector3(x, 0.2, z), new THREE.Vector3(x, rand(3, 5), z), { fighter: a, width: rand(0.02, 0.05), life: 0.35 });
        }
        ghost(a, { at: at0, yaw: yawTo(at0, T), pose: 'uppercut', amount: CONTACT.uppercut, life: 0.6, opacity: 0.6 });
      },
    },
  );
  for (let i = 0; i < 4; i++)
    cues.push({
      t: TAKEOFF + i * 0.03,
      run: (ctx) => {
        if (i === 0) emit('blink', { fighter: a, from: at0.clone(), to: k1.clone() });
        ghost(ctx.a, { life: 0.35 + i * 0.06, opacity: 0.5 });
        const x = ctx.a.pos.x, z = ctx.a.pos.z;
        spawnStreak(new THREE.Vector3(x, ctx.a.pos.y, z), new THREE.Vector3(x, ctx.a.pos.y + rand(1.5, 3), z), { fighter: a, width: rand(0.02, 0.04), life: 0.3 });
      },
    });
  cues.push(
    ...tail,
    {
      t: A1 + 3 * GAP + 0.1,
      run: (ctx) => {
        clearPanels();
        setCinematic(slamCam(ctx.b, T, th, top));
      },
    },
    {
      t: SLAM_AT,
      run: (ctx) => {
        flash('#fff', 1);
        ghost(a, { at: above, yaw: yawTo(above, T), pose: 'overhand', amount: 0.38, life: 0.5, opacity: 0.45 });
        ghost(a, { at: slamAt, yaw: yawTo(slamAt, T), pose: 'overhand', amount: CONTACT.overhand, life: 0.8, opacity: 0.6 });
        for (let i = 0; i < 7; i++) {
          const x = T.x + rand(-0.45, 0.45), z = T.z + rand(-0.45, 0.45);
          spawnStreak(new THREE.Vector3(x, top + rand(1.5, 2.5), z), new THREE.Vector3(x, 0.1, z), { fighter: ctx.a, width: rand(0.03, 0.06), life: 0.4 });
        }
      },
    },
    {
      t: LAND + SIM_DT,
      run: () => {
        spawnCrater(T, 3.4);
        shake(30, 0.6);
        hitstop(130);
      },
    },
  );
  cues.sort((p, q) => p.t - q.t);
  return { duration: END, frames, strikes, cues };
}
