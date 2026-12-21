import * as THREE from 'three';
import { emit } from '../../core/events.js';
import { clamp, rand, rightOf, yawTo } from '../../core/math.js';
import { setCinematic } from '../../combat/camera.js';
import { spawnStreak, flash } from '../../render/index.js';
import { LIM, flatDir, ghost } from '../kit.js';

const REACH = 1.6;
const GAP = 1.0;
const DASH = 0.06;
const RISE = [0.6, 1.2, 1.8, 2.4];
const RISE_DT = 0.04;
const HANG = 0.12;
const FALL = 0.17;
const KICK = { dmg: 9, launch: 12, knockback: 1.5, hitstopMs: 130, shake: 15, heavy: true };
const UPPER = { dmg: 5, launch: 13, knockback: 0.4, hitstopMs: 80, shake: 9, heavy: true };

export function plan(a, b, c) {
  const d = flatDir(a.pos, b.pos);
  const far = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) > REACH;
  const at = far ? b.pos.clone().addScaledVector(d, -GAP) : a.pos.clone();
  at.set(clamp(at.x, -LIM, LIM), 0, clamp(at.z, -LIM, LIM));
  const yaw = yawTo(at, b.pos);
  const s = far ? DASH : 0;
  const tKick = s + 0.1;
  const tTop = tKick + RISE_DT * RISE.length;
  const end = tTop + HANG + FALL;
  const f = (t, y, pose, amount = 1, project = true) => ({ t, x: at.x, z: at.z, y, yaw, pose, amount, project });

  const frames = [{ t: 0, x: a.pos.x, z: a.pos.z, y: 0, yaw, pose: far ? 'blink' : 'windup', amount: far ? 1 : 0.5, project: false }];
  if (far) frames.push(f(s, 0, 'blink', 1));
  frames.push(f(s + 0.05, 0, 'windup', 1, !far), f(tKick, 0, 'kick', 1));
  RISE.forEach((y, i) => frames.push(f(tKick + RISE_DT * (i + 1), y, 'uppercut', 0.5 + i / 6)));
  frames.push(f(tTop + HANG, RISE.at(-1), 'blink', 1, false), f(end, 0, 'blink', 1));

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
      t: tKick + i * (RISE_DT * RISE.length) / 8,
      run: ({ a }) => {
        ghost(a, { life: 0.45 + i * 0.06, opacity: 0.5 });
        for (let j = 0; j < 2; j++) {
          const x = a.pos.x + rand(-0.6, 0.6), z = a.pos.z + rand(-0.6, 0.6);
          spawnStreak(new THREE.Vector3(x, a.pos.y, z), new THREE.Vector3(x, a.pos.y + rand(2, 4), z), { fighter: a, width: rand(0.02, 0.04), life: 0.3 });
        }
      },
    });
  }
  cues.push({ t: tKick + RISE_DT * 2, run: ({ c, landed }) => landed && flash(c.color, 0.25) });

  const sx = b.pos.x, sz = b.pos.z;
  return {
    duration: end,
    frames,
    strikes: [
      { t: tKick, x: sx, z: sz, r: 1.3, opts: KICK },
      { t: tKick + RISE_DT * 2, x: sx, z: sz, r: 1.4, opts: UPPER, onHit: ({ a, b }) => { b.pos.y = Math.max(b.pos.y, a.pos.y + 0.4); } },
    ],
    cues,
  };
}
