import { clamp } from '../../core/math.js';
import { spawnStreak, flash, setFrozen } from '../../render/index.js';
import { crackPanels, clearPanels, faceCam } from '../../render/panels.js';
import { CONTACT } from '../../fighter/poses.js';
import { LIM, chest, flatDir, ghost, orbit, pose } from '../kit.js';

const STAND = 0.85;
const STEP = 0.6;
const BACK = 0.3;
const R = 0.6;
const HOLD_R = 0.9;
const PALM_T = 0.3;
const FIN_T = 1.21;
const END = 1.55;
const PALM = { dmg: 4, noKO: true, stun: 1, knockback: 0, hitstopMs: 140, shake: 10 };
const PUNCH = { dmg: 3, noKO: true, stun: 1, knockback: 0, hitstopMs: 60, shake: 5 };
const HOOK = { dmg: 4, noKO: true, stun: 1, knockback: 0, hitstopMs: 75, shake: 8 };
const FINISH = { dmg: 10, launch: 5, knockback: 13, hitstopMs: 180, shake: 24, heavy: true };
const FLURRY = [
  { t: 0.56, pose: 'jab', opts: PUNCH, pin: 0.35 },
  { t: 0.74, pose: 'cross', opts: PUNCH, pin: 0.7 },
  { t: 0.92, pose: 'hook', opts: HOOK, pin: 1 },
];
const PH = CONTACT.powerhook;

export function plan(a, b, c) {
  const e = a.pos.clone().setY(0);
  const d = flatDir(e, b.pos);
  const gap = Math.hypot(b.pos.x - e.x, b.pos.z - e.z);
  const s = e.clone().addScaledVector(d, clamp(gap - STAND, -BACK, STEP));
  s.x = clamp(s.x, -LIM, LIM);
  s.z = clamp(s.z, -LIM, LIM);
  const p = s.clone().addScaledVector(d, STAND);
  const yaw = Math.atan2(d.x, d.z);
  const mid = e.clone().lerp(s, 0.5);
  const at = (t, v, name, amount, project = false) => ({ t, x: v.x, z: v.z, yaw, pose: name, amount, project });
  const cams = [
    faceCam(p, { yaw: yaw + Math.PI + 1.3, dist: 1.8, h: 1.7, look: 1.35, fov: 42 }),
    faceCam(s, { yaw: yaw + Math.PI + 0.6, dist: 2.0, h: 1.7, look: 1.3, fov: 45, to: p }),
    faceCam(s.clone().lerp(p, 0.5), { yaw: yaw + Math.PI / 2, dist: 2.6, h: 0.4, look: 1.3, fov: 55 }),
    faceCam(p, { yaw: yaw + 0.45, dist: 1.4, h: 1.7, look: 1.4, fov: 48, to: s }),
  ];

  const frames = [
    at(0, e, 'palm', 0, true),
    at(0.05, e, 'palm', 0.12),
    at(0.13, mid, 'palm', 0.28, true),
    at(0.2, s, 'palm', 0.4),
    at(PALM_T - 0.05, s, 'palm', 0.45),
    at(PALM_T, s, 'palm', CONTACT.palm, true),
    at(PALM_T + 0.07, s, 'palm', 0.68),
  ];
  let prev = PALM_T + 0.14;
  frames.push(at(prev, s, 'palm', 0.76));
  for (const f of FLURRY) {
    frames.push(at(prev, s, f.pose, 0), at(f.t - 0.05, s, f.pose, 0.1), at(f.t, s, f.pose, 1, true), at(f.t + 0.06, s, f.pose, 0.85));
    prev = f.t + 0.06;
  }
  frames.push(
    at(prev, s, 'powerhook', 0.2),
    at(FIN_T - 0.13, s, 'powerhook', 0.35),
    at(FIN_T - 0.04, s, 'powerhook', 0.45),
    at(FIN_T, s, 'powerhook', PH, true),
    at(FIN_T + 0.08, s, 'powerhook', 0.72),
    at(END, s, 'powerhook', 1, true),
  );

  const strikes = [
    { t: PALM_T, x: p.x, z: p.z, r: R, opts: PALM, onHit: (run) => pose(run.b, 'pinned', 0) },
    ...FLURRY.map((f) => ({
      t: f.t, x: p.x, z: p.z, r: HOLD_R, opts: f.opts,
      onHit: (run) => {
        pose(run.b, 'pinned', f.pin);
        crackPanels(cams, run.landed);
      },
    })),
    { t: FIN_T, x: p.x, z: p.z, r: HOLD_R, opts: FINISH },
  ];

  const cues = [
    { t: 0.06, run: ({ a }) => {
      for (const y of [0.5, 1.0, 1.45]) spawnStreak(e.clone().setY(y), s.clone().setY(y), { fighter: a, width: 0.03, life: 0.2 });
    } },
    { t: PALM_T, run: ({ a, b, landed }) => {
      ghost(a, { at: s, yaw, pose: 'palm', amount: CONTACT.palm, life: 0.3, opacity: 0.35 });
      if (!landed) return;
      setFrozen(b, true);
      flash('#fff', 0.3);
      orbit(s.clone().lerp(p, 0.5), 3.2, 1.5, yaw + Math.PI / 2 + 0.35, 0.3, 1.2);
    } },
    ...FLURRY.map((f) => ({ t: f.t, run: ({ a }) => ghost(a, { at: s, yaw, pose: f.pose, amount: 1, life: 0.22, opacity: 0.3 }) })),
    { t: FIN_T, run: ({ a, b }) => {
      setFrozen(b, false);
      clearPanels();
      flash(c.color, 0.3);
      for (let i = 0; i < 3; i++) ghost(a, { at: s, yaw, pose: 'powerhook', amount: PH - 0.06 + i * 0.03, life: 0.25 + i * 0.1, opacity: 0.4 });
      spawnStreak(chest(p), chest(p).addScaledVector(d, 2.5), { fighter: a, width: 0.05, life: 0.3 });
    } },
  ];

  return { duration: END, frames, strikes, cues };
}
