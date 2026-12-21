import { emit } from '../../core/events.js';
import { clamp, rand, yawTo } from '../../core/math.js';
import { slowmo } from '../../core/time.js';
import { shake } from '../../combat/camera.js';
import { spawnHitSpark, spawnStreak, flash } from '../../render/index.js';
import { showPanels, clearPanels, faceCam, orbitCam } from '../../render/panels.js';
import { LIM, chest, flatDir, ghost, orbit } from '../kit.js';
import { CONTACT } from '../../fighter/poses.js';

const STANCE = 1.0;
const OPEN = 0.5;
const GUARD = 0.1;
const DASH = 0.12;
const HIT = 0.36;
const END = HIT + 0.75;
const LIFT = 0.25;
const GAP = 0.8;
const REACH = 1.3;
const BLOW = { dmg: 18, launch: 10, knockback: 7, stun: 0.6, hitstopMs: 260, shake: 30, heavy: true, parryable: false };

const at = (t, v, yaw, pose, amount = 1, project = true) => ({ t, x: v.x, z: v.z, yaw, pose, amount, project });

function counter(a, b, c) {
  const e = a.pos.clone().setY(0);
  const p = b.pos.clone().setY(0);
  const d = flatDir(e, p);
  const to = p.clone().addScaledVector(d, -GAP);
  to.x = clamp(to.x, -LIM, LIM);
  to.z = clamp(to.z, -LIM, LIM);
  const ey = yawTo(e, p), y = yawTo(to, p);
  return {
    duration: END,
    frames: [
      at(0, e, ey, 'counter'), at(DASH, to, y, 'uppercut', 0), at(HIT - 0.06, to, y, 'uppercut', 0.08),
      at(HIT, to, y, 'uppercut', CONTACT.uppercut), { ...at(HIT + 0.14, to, y, 'uppercut', 0.95), y: LIFT },
      at(HIT + 0.34, to, y, 'uppercut', 0.65, false), at(HIT + 0.36, to, y, 'counter', 1, false), at(END, to, y, 'counter', 0.3, false),
    ],
    strikes: [{ t: HIT, x: p.x, z: p.z, r: REACH, opts: BLOW }],
    cues: [
      { t: 0, run() {
        slowmo(0.3, 0.5);
        flash(c.color, 0.4);
        spawnHitSpark(chest(e), 0.5, c.color);
        ghost(a, { at: e, yaw: ey, tilt: 0, pose: 'counter', amount: 1, life: 0.6, opacity: 0.7 });
        showPanels({
          duration: HIT,
          panels: [
            { poly: [[0, 0], [0.55, 0], [0.45, 1], [0, 1]], cam: faceCam(a, { yaw: 1.4, dist: 2.3, h: 1.5, look: 1.2, fov: 42 }) },
            { poly: [[0.55, 0], [1, 0], [1, 0.5], [0.5, 0.55]], cam: faceCam(b, { yaw: -1.4, dist: 2.3, h: 1.3, look: 1.2, fov: 42 }) },
            { poly: [[0.5, 0.55], [1, 0.5], [1, 1], [0.45, 1]], cam: orbitCam(p, { r: 4, h: 0.6, yaw: ey + 1.2, spin: 0.8, look: 1.2, fov: 50 }) },
          ],
        });
      } },
      { t: DASH, run() {
        for (let i = 0; i < 5; i++) {
          const yy = rand(0.4, 1.8);
          spawnStreak(e.clone().setY(yy), to.clone().setY(yy), { fighter: a, width: rand(0.03, 0.06), life: 0.25 });
        }
        emit('blink', { fighter: a, from: e.clone(), to: to.clone() });
      } },
      { t: HIT, run(ctx) {
        clearPanels();
        orbit(p, 3.2, 0.6, y + Math.PI * 0.6, 0.35, 1.6);
        if (!ctx.landed) return;
        flash('#fff', 1);
        shake(12, 0.3);
        spawnHitSpark(chest(p), 1);
      } },
    ],
  };
}

export function plan(a) {
  const { x, z } = a.pos;
  return {
    duration: STANCE,
    frames: [{ t: 0, x, z, yaw: a.facing, pose: 'counter', amount: 0 }, { t: GUARD, x, z, yaw: a.facing, pose: 'counter' }, { t: STANCE, x, z, yaw: a.facing, pose: 'counter', project: false }],
    strikes: [],
    cues: [],
    counter,
    recover: OPEN,
  };
}
