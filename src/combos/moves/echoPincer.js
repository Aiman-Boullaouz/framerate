import { emit } from '../../core/events.js';
import { clamp, rand, yawTo } from '../../core/math.js';
import { shake } from '../../combat/camera.js';
import { spawnHitSpark, spawnStreak, flash } from '../../render/index.js';
import { crackPanels, faceCam } from '../../render/panels.js';
import { CONTACT } from '../../fighter/poses.js';
import { LIM, BEHIND, chest, flatDir, ghost, orbit } from '../kit.js';

const BLINK = 0.1;
const BEAT = 0.32;
const HIT = BLINK + 0.06 + BEAT;
const KICK_T = HIT + 0.3;
const END = KICK_T + 0.55;
const JAB = CONTACT.jab ?? 1;
const KICK_C = CONTACT.kick ?? 1;
const REACH = 1.1;
const PINCER = { dmg: 5, noKO: true, stun: 1, knockback: 0, hitstopMs: 110, shake: 14 };
const ECHO = { dmg: 5, noKO: true, stun: 1, knockback: 0, hitstopMs: 70, shake: 10 };
const KICK = { dmg: 10, launch: 11, knockback: 3, hitstopMs: 160, shake: 22, heavy: true };

export function plan(a, b, c) {
  const e = a.pos.clone().setY(0);
  const p = b.pos.clone().setY(0);
  const d = flatDir(e, p);
  const to = p.clone().addScaledVector(d, BEHIND);
  to.x = clamp(to.x, -LIM, LIM);
  to.z = clamp(to.z, -LIM, LIM);
  const f = p.clone().addScaledVector(d, -0.9);
  const ey = yawTo(e, p);
  const by = yawTo(to, p);
  const mid = e.clone().lerp(p, 0.5);
  const at = (t, v, yaw, pose, amount = 1, project = true) => ({ t, x: v.x, z: v.z, yaw, pose, amount, project });
  let echo = null;
  const cams = [
    faceCam(e, { yaw: ey + Math.PI + 0.35, dist: 1.5, h: 1.6, look: 1.2, fov: 42, to: b }),
    faceCam(to, { yaw: by + Math.PI - 0.35, dist: 1.5, h: 1.6, look: 1.2, fov: 42, to: b }),
    faceCam(b, { yaw: 2.4, dist: 2.4, h: 0.25, look: 1.5, fov: 55 }),
  ];

  return {
    duration: END,
    frames: [
      at(0, e, ey, 'ready', 0),
      at(BLINK - 0.01, e, ey, 'ready', 1, false),
      at(BLINK, e, ey, 'blink', 1, false),
      at(BLINK + 0.03, e.clone().lerp(to, 0.5), ey, 'blink'),
      at(BLINK + 0.06, to, by, 'ready'),
      at(HIT - 0.16, to, by, 'jab', 0, false),
      at(HIT - 0.05, to, by, 'jab', JAB * 0.15, false),
      at(HIT, to, by, 'jab', JAB),
      at(HIT + 0.1, to, by, 'jab', JAB < 1 ? JAB + (1 - JAB) * 0.4 : 0.85, false),
      at(HIT + 0.1, to, by, 'kick', KICK_C * 0.1, false),
      at(KICK_T - 0.07, to, by, 'kick', KICK_C * 0.45, false),
      at(KICK_T, to, by, 'kick', KICK_C),
      at(KICK_T + 0.12, to, by, 'kick', KICK_C + (1 - KICK_C) * 0.4, false),
      at(END, to, by, 'kick', 1, false),
    ],
    strikes: [
      { t: HIT, x: p.x - d.x * 0.3, z: p.z - d.z * 0.3, r: REACH, opts: PINCER },
      { t: HIT, x: p.x + d.x * 0.3, z: p.z + d.z * 0.3, r: REACH, opts: ECHO },
      { t: KICK_T, x: p.x, z: p.z, r: REACH, opts: KICK, onHit: () => crackPanels(cams, 3) },
    ],
    cues: [
      { t: 0, run() {
        orbit(mid, 3.6 + e.distanceTo(p) * 0.6, 1.7, ey - Math.PI / 2, 0.45, 1.1);
        echo = ghost(a, { at: e, pose: 'ready', amount: 1, yaw: ey, tilt: 0, life: 3, hold: true, opacity: 0.7 });
        spawnHitSpark(chest(e), 0.3, c.color);
      } },
      { t: BLINK, run() {
        for (let i = 0; i < 6; i++) {
          const k = i / 5;
          ghost(a, { at: e.clone().lerp(to, k), yaw: ey, tilt: 0, pose: 'blink', amount: 1, life: 0.2 + k * 0.35, opacity: 0.5 });
        }
        for (let i = 0; i < 6; i++) {
          const y = rand(0.3, 1.9);
          spawnStreak(e.clone().setY(y), to.clone().setY(y), { fighter: a, width: rand(0.02, 0.05), life: 0.25 });
        }
        emit('blink', { fighter: a, from: e.clone(), to: to.clone() });
      } },
      { t: BLINK + 0.06, run() { shake(4, BEAT); } },
      { t: HIT - 0.02, run() {
        if (echo) echo.life = 0.12;
        for (let i = 0; i < 4; i++) {
          const k = i / 3;
          ghost(a, { at: e.clone().lerp(f, k), yaw: ey, tilt: 0, pose: 'dash', amount: 1, life: 0.15 + k * 0.25, opacity: 0.5 });
        }
        ghost(a, { at: f, yaw: ey, tilt: 0, pose: 'jab', amount: JAB, life: 0.5, opacity: 0.7 });
        for (let i = 0; i < 4; i++) {
          const y = rand(0.5, 1.7);
          spawnStreak(e.clone().setY(y), f.clone().setY(y), { fighter: a, width: rand(0.03, 0.06), life: 0.25 });
        }
        emit('blink', { fighter: a, from: e.clone(), to: f.clone() });
      } },
      { t: HIT + 0.01, run(ctx) {
        if (!ctx.landed) return;
        spawnHitSpark(chest(f).lerp(chest(p), 0.7), 0.8);
        flash('#fff', 0.35);
      } },
      { t: HIT + 0.02, run(ctx) { if (ctx.landed) crackPanels(cams, 2); } },
      { t: KICK_T - 0.12, run() { orbit(p, 3.0, 0.5, by + Math.PI * 0.6, 0.35, 1.8); } },
      { t: KICK_T, run() {
        for (let i = 0; i < 3; i++) ghost(a, { at: to, yaw: by, tilt: 0, pose: 'kick', amount: KICK_C * (0.6 + i * 0.2), life: 0.3 + i * 0.12, opacity: 0.5 });
      } },
    ],
  };
}
