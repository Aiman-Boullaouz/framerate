import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, rightOf, yawTo } from '../../core/math.js';
import { setCinematic } from '../../combat/camera.js';
import { spawnStreak, flash } from '../../render/index.js';
import { LIM, flatDir, ghost } from '../kit.js';
import { CONTACT } from '../../fighter/poses.js';

const REACH = 1.6;
const GAP = 1.0;
const DASH = 0.06;
const TOP = 2.4;
const WIND = 0.11;
const UP_T = 0.15;
const RISE_T = 0.26;
const HANG = 0.08;
const FALL = 0.24;
const LAND = 0.03;
const KICK = { dmg: 9, launch: 12, knockback: 1.5, hitstopMs: 130, shake: 15, heavy: true };
const UPPER = { dmg: 5, launch: 13, knockback: 0.4, hitstopMs: 80, shake: 9, heavy: true };

export function plan(a, b, c) {
  const d = flatDir(a.pos, b.pos);
  const far = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) > REACH;
  const at = far ? b.pos.clone().addScaledVector(d, -GAP) : a.pos.clone();
  at.set(clamp(at.x, -LIM, LIM), 0, clamp(at.z, -LIM, LIM));
  const yaw = yawTo(at, b.pos);
  const s = far ? DASH : 0;
  const tKick = s + WIND + 0.1;
  const tUp = tKick + UP_T;
  const tTop = tKick + RISE_T;
  const tFall = tTop + HANG;
  const end = tFall + FALL + LAND;
  const f = (t, y, pose, amount = 1, project = true) => ({ t, x: at.x, z: at.z, y, yaw, pose, amount, project });

  const frames = [{ t: 0, x: a.pos.x, z: a.pos.z, y: 0, yaw, pose: far ? 'blink' : 'windup', amount: 0, project: false }];
  if (far) frames.push(f(s, 0, 'blink', 1), f(s + 0.01, 0, 'windup', 0, false));
  frames.push(
    f(s + WIND, 0, 'kick', 0.2, !far), f(tKick - 0.05, 0, 'kick', 0.25), f(tKick, 0, 'kick', CONTACT.kick),
    f(tKick + 0.05, 0.25, 'kick', CONTACT.kick + 0.15), f(tKick + 0.06, 0.3, 'uppercut', 0.3),
    f(tUp, 1.3, 'uppercut', CONTACT.uppercut), f(tKick + 0.2, 2.0, 'uppercut', 0.8), f(tTop, TOP, 'uppercut', 0.9),
    f(tFall - 0.01, TOP + 0.1, 'uppercut', 1, false),
  );
  for (const k of [0, 0.25, 0.5, 0.75, 1]) frames.push(f(tFall + k * FALL, (TOP + 0.1) * (1 - k * k), k < 0.5 ? 'flip' : 'windup', k < 0.5 ? 0.15 : 0, false));
  frames.push(f(end, 0, 'windup', 0, false));

  const eye = at.clone().addScaledVector(d, -2.4).addScaledVector(rightOf(yaw), 1.3).setY(0.3);
  const look = new THREE.Vector3();
  const cues = [{
    t: 0,
    run: ({ a, b }) => {
      if (far) {
        const from = a.pos.clone();
        for (let i = 0; i < 6; i++) {
          const y = rand(0.3, 1.9);
          spawnStreak(from.clone().setY(y), at.clone().setY(y), { fighter: a, width: rand(0.02, 0.05), life: 0.25 });
        }
        emit('blink', { fighter: a, from, to: at.clone() });
      }
      setCinematic((cam) => {
        cam.position.copy(eye);
        cam.lookAt(look.set(b.pos.x, Math.max(1.1, b.pos.y + 1), b.pos.z));
      });
    },
  }];
  for (let i = 0; i < 8; i++) {
    cues.push({
      t: tKick + i * RISE_T / 8,
      run: ({ a }) => {
        ghost(a, { life: 0.45 + i * 0.06, opacity: 0.5 });
        for (let j = 0; j < 2; j++) {
          const x = a.pos.x + rand(-0.6, 0.6), z = a.pos.z + rand(-0.6, 0.6);
          spawnStreak(new THREE.Vector3(x, a.pos.y, z), new THREE.Vector3(x, a.pos.y + rand(2, 4), z), { fighter: a, width: rand(0.02, 0.04), life: 0.3 });
        }
      },
    });
  }
  cues.push({ t: tUp, run: ({ c, landed }) => landed && flash(c.color, 0.25) });

  const sx = b.pos.x, sz = b.pos.z;
  return {
    duration: end,
    frames,
    strikes: [
      { t: tKick, x: sx, z: sz, r: 1.6, opts: KICK },
      { t: tUp, x: sx, z: sz, r: 1.6, opts: UPPER, onHit: ({ a, b }) => { b.pos.y = Math.max(b.pos.y, a.pos.y + 0.4); } },
    ],
    cues,
  };
}
