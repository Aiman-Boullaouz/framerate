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
const LOAD = 0.2;
const STRIKE = 0.06;
const RISE = 0.12;
const FLIP = 0.28;
const TOP = 1.6;
const BACK = 1.6;
const UPPER = { dmg: 14, launch: 13, knockback: 1.5, hitstopMs: 130, shake: 15, heavy: true };

export function plan(a, b, c) {
  const d = flatDir(a.pos, b.pos);
  const far = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) > REACH;
  const at = far ? b.pos.clone().addScaledVector(d, -GAP) : a.pos.clone();
  at.set(clamp(at.x, -LIM, LIM), 0, clamp(at.z, -LIM, LIM));
  const away = at.clone().addScaledVector(d, -BACK);
  away.set(clamp(away.x, -LIM, LIM), 0, clamp(away.z, -LIM, LIM));
  const yaw = yawTo(at, b.pos);
  const s = far ? DASH : 0;
  const tLoad = s + LOAD;
  const tHit = tLoad + STRIKE;
  const tTop = tHit + RISE;
  const end = tTop + FLIP;
  const f = (t, y, pose, amount, project = false, p = at) => ({ t, x: p.x, z: p.z, y, yaw, pose, amount, project });

  const frames = [{ t: 0, x: a.pos.x, z: a.pos.z, y: 0, yaw, pose: far ? 'blink' : 'uppercut', amount: far ? 1 : 0, project: !far }];
  if (far) frames.push(f(s, 0, 'blink', 1), f(s + 0.01, 0, 'uppercut', 0, true));
  frames.push(
    f(tLoad, 0, 'uppercut', 0.04), f(tHit, 0.45, 'uppercut', CONTACT.uppercut, true),
    f(tHit + 0.06, 1.25, 'uppercut', 0.88), f(tTop - 0.02, TOP, 'uppercut', 1, true),
  );
  for (const [u, k] of [[0, 0], [0.2, 0.25], [0.45, 0.55], [0.7, 0.85], [0.92, 0.97], [1, 1]]) {
    const g = Math.min(1, u / 0.92);
    frames.push(f(tTop + u * FLIP, TOP * (1 - g * g), 'flip', k, u === 0.45 || u === 1, at.clone().lerp(away, g)));
  }

  const eye = at.clone().addScaledVector(d, -3.4).addScaledVector(rightOf(yaw), 1.8).setY(0.5);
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
  for (let i = 0; i < 6; i++) {
    cues.push({
      t: tLoad + i * (tTop - tLoad) / 6,
      run: ({ a }) => {
        ghost(a, { life: 0.45 + i * 0.06, opacity: 0.5 });
        for (let j = 0; j < 2; j++) {
          const x = a.pos.x + rand(-0.6, 0.6), z = a.pos.z + rand(-0.6, 0.6);
          spawnStreak(new THREE.Vector3(x, a.pos.y, z), new THREE.Vector3(x, a.pos.y + rand(2, 4), z), { fighter: a, width: rand(0.02, 0.04), life: 0.3 });
        }
      },
    });
  }
  cues.push({ t: tHit, run: ({ c, landed }) => landed && flash(c.color, 0.25) });
  cues.push({ t: tTop + FLIP * 0.5, run: ({ a }) => ghost(a, { life: 0.35, opacity: 0.4 }) });

  return {
    duration: end,
    frames,
    strikes: [{ t: tHit, x: b.pos.x, z: b.pos.z, r: 1.6, opts: UPPER }],
    cues,
  };
}
