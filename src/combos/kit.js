import * as THREE from 'three';
import { ARENA, FIGHTER } from '../core/config.js';
import { emit } from '../core/events.js';
import { clamp, rand } from '../core/math.js';
import { applyHit } from '../combat/index.js';
import { setCinematic } from '../combat/camera.js';
import { spawnAfterimage, spawnStreak } from '../render/index.js';

export const TAU = Math.PI * 2;
export const LIM = ARENA.half - FIGHTER.radius;
export const BEHIND = 1.0;

export function release(b) {
  b.locked = false;
  b.hidden = false;
  b.tilt = 0;
  clampRing(b);
}

export function clampRing(f) {
  f.pos.x = clamp(f.pos.x, -LIM, LIM);
  f.pos.z = clamp(f.pos.z, -LIM, LIM);
}

export function pose(f, name, amount = 1) {
  f.pose.name = name;
  f.pose.amount = amount;
  f.pose.snap = true;
}

export const chest = (p) => new THREE.Vector3(p.x, p.y + FIGHTER.chestY, p.z);

export function flatDir(from, to) {
  const d = new THREE.Vector3(to.x - from.x, 0, to.z - from.z);
  return d.lengthSq() > 1e-6 ? d.normalize() : d.set(0, 0, 1);
}

export function ghost(f, o = {}) {
  const r = f.rig;
  if (!r) return null;
  r.root.position.copy(o.at ?? f.pos);
  r.root.rotation.set(o.tilt ?? f.tilt, o.yaw ?? f.facing, 0, 'YXZ');
  const keep = r.stash();
  r.setPose(o.pose ?? f.pose.name, o.amount ?? f.pose.amount, true);
  r.update(0);
  r.root.updateMatrixWorld(true);
  const s = r.snapshot();
  r.unstash(keep);
  s.visible = true;
  return spawnAfterimage(s, { fighter: f, life: o.life, opacity: o.opacity, hold: o.hold });
}

export function strike(a, b, c, o) {
  const run = a.mem.combos.run;
  const res = applyHit(a, b, { kind: c.ult ? 'ultimate' : 'combo', color: c.color, parryable: !run.struck, ...o });
  if (res === 'parried' || res === 'countered') return res;
  run.struck = true;
  if (o.launch || b.ko) release(b);
  else {
    b.locked = true;
    pose(b, 'hurt');
  }
  return res;
}

export function blink(a, to, n = 6) {
  const from = a.pos.clone();
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    ghost(a, { at: from.clone().lerp(to, k), pose: 'blink', amount: 1, life: 0.2 + k * 0.35, opacity: 0.5 });
  }
  for (let i = 0; i < 6; i++) {
    const y = rand(0.3, 1.9);
    spawnStreak(from.clone().setY(y), to.clone().setY(y), { fighter: a, width: rand(0.02, 0.05), life: 0.25 });
  }
  a.pos.copy(to);
  emit('blink', { fighter: a, from, to: to.clone() });
}

export function orbit(center, r, h, yaw, spin, lookY = 1.1) {
  const c = center.clone();
  setCinematic((cam, dt, t) => {
    const y = yaw + spin * t;
    cam.position.set(c.x + Math.sin(y) * r, h, c.z + Math.cos(y) * r);
    cam.lookAt(c.x, lookY, c.z);
  });
}
