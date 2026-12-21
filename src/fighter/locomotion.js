import * as THREE from 'three';

const PLANT = new Set(['idle', 'walk', 'sidestep', 'recover', 'stumble', 'fumble', 'stagger', 'guard', 'ready', 'windup', 'jab', 'cross', 'hook', 'elbow', 'hurt']);
const STAND = { kick: 'l', knee: 'l' };
const STRIDE = 0.2, REST = 0.08, TURN = 0.6, LIFT = 0.08, SNAP = 1, BOB = 0.012, MAX_DROP = 0.3, WIDTH = 0.14;
const SHIFT = 0.035, SWAY = 0.12, ROLL = 0.4, FOLLOW = 0.5;
const BLEND_IN = 20, BLEND_OUT = 20, HOME_RATE = 3, VEL_RATE = 10;
const stepDur = (speed) => Math.min(0.16, Math.max(0.1, 0.16 - speed * 0.02));
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const smooth = (s) => s * s * (3 - 2 * s);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), m = new THREE.Matrix4();

function aim(bone, child, target) {
  bone.getWorldPosition(a);
  child.getWorldPosition(b).sub(a).normalize();
  c.copy(target).sub(a).normalize();
  qa.setFromUnitVectors(b, c);
  bone.getWorldQuaternion(qb).premultiply(qa);
  bone.parent.getWorldQuaternion(qc).invert();
  bone.quaternion.copy(qc.multiply(qb));
  bone.updateWorldMatrix(false, true);
}

export function createLocomotion(rig) {
  const { root, legs } = rig;
  const hips = rig.bones.hips, spine = rig.bones.spine;
  let mesh = null;
  root.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  root.updateWorldMatrix(true, true);
  const feet = ['l', 'r'].map((k) => {
    const L = legs[k], rest = new THREE.Quaternion(), bind = new THREE.Vector3();
    const i = mesh ? mesh.skeleton.bones.indexOf(L.foot) : -1;
    if (i >= 0) m.copy(mesh.skeleton.boneInverses[i]).invert().decompose(bind, rest, a);
    else {
      root.worldToLocal(L.foot.getWorldPosition(bind));
      L.foot.getWorldQuaternion(rest).premultiply(root.getWorldQuaternion(qa).invert());
    }
    return {
      key: k, w: 1, k: 1, pl: true, was: true, up: L.up, shin: L.shin, foot: L.foot,
      A: L.upLen ?? L.up.getWorldPosition(a).distanceTo(L.shin.getWorldPosition(b)),
      B: L.shinLen ?? L.shin.getWorldPosition(a).distanceTo(L.foot.getWorldPosition(b)),
      rest, restInv: rest.clone().invert(), ankle: Math.max(0.02, bind.y), side: Math.sign(bind.x) || (k === 'l' ? 1 : -1),
      pos: new THREE.Vector3(), from: new THREE.Vector3(), land: new THREE.Vector3(), to: new THREE.Vector3(), T: new THREE.Vector3(),
      pitch: 0, fw: 0, hx: 0, hz: 0, hy: 0, rx: 0, rz: 0, ry: 0, yaw: 0, fromYaw: 0, toYaw: 0, ty: 0, s: -1, q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
    };
  });
  const P = new THREE.Vector3(), last = new THREE.Vector3(), vel = new THREE.Vector3();
  const base = new THREE.Vector3(), written = new THREE.Vector3(NaN);
  let init = false, lastSide = 1, clock = 0;

  return {
    update(dt, name) {
      const live = dt > 0, h = Math.min(dt, 0.1);
      clock += dt;
      if (hips.position.equals(written)) hips.position.copy(base);
      else base.copy(hips.position);
      for (const f of feet) {
        f.pl = PLANT.has(name) || STAND[name] === f.key;
        if (live) f.w += ((f.pl ? 1 : 0) - f.w) * (1 - Math.exp(-h * (f.pl ? BLEND_IN : BLEND_OUT)));
        f.k = live ? f.w : f.pl ? 1 : 0;
      }
      const k = Math.max(feet[0].k, feet[1].k);
      root.updateWorldMatrix(true, true);
      root.getWorldPosition(P);
      const yaw = Math.atan2(a.copy(Z).applyQuaternion(root.getWorldQuaternion(qa)).x, a.z);
      const jump = !init || Math.hypot(P.x - last.x, P.z - last.z) > SNAP;
      if (live) {
        if (jump) vel.set(0, 0, 0);
        else vel.lerp(a.subVectors(P, last).setY(0).divideScalar(dt), 1 - Math.exp(-h * VEL_RATE));
        last.copy(P);
      }
      const speed = vel.length(), dur = stepDur(speed), thr = speed > 0.4 ? STRIDE : REST;
      const lead = speed > 1e-3 ? Math.min(dur, Math.max(thr / speed, dur) / 2) : 0;
      for (const f of feet) {
        f.foot.getWorldPosition(a).sub(P).applyAxisAngle(UP, -yaw);
        f.rx = a.x; f.rz = a.z;
        a.copy(Z).applyQuaternion(f.foot.getWorldQuaternion(qb).multiply(f.restInv));
        f.ry = wrap(Math.atan2(a.x, a.z) - yaw);
        if (!init) { f.hx = f.rx; f.hz = f.rz; f.hy = f.ry; }
        else if (live) {
          const r = 1 - Math.exp(-h * HOME_RATE);
          f.hx += (f.rx - f.hx) * r; f.hz += (f.rz - f.hz) * r; f.hy += wrap(f.ry - f.hy) * r;
        }
        const hx = live ? f.hx : f.rx, hz = live ? f.hz : f.rz;
        f.to.set(f.side * Math.max(WIDTH, hx * f.side), 0, hz).applyAxisAngle(UP, yaw).add(P).addScaledVector(vel, lead);
        f.to.y = f.ankle;
        f.toYaw = yaw + (live ? f.hy : f.ry);
      }
      if (live) {
        for (const f of feet) {
          if (!f.pl) { f.s = -1; continue; }
          if (!f.was) {
            f.foot.getWorldPosition(a);
            f.pos.set(a.x + (f.pos.x - a.x) * f.k, f.ankle, a.z + (f.pos.z - a.z) * f.k);
            f.s = -1;
          }
          if (jump || f.pos.distanceTo(f.to) > SNAP) { f.pos.copy(f.to); f.yaw = f.toYaw; f.s = -1; }
        }
        const busy = feet.find((f) => f.s >= 0);
        const move = speed > 0.15, front = move && a.subVectors(feet[0].to, feet[1].to).dot(vel) < 0 ? feet[1] : feet[0];
        const trail = move && busy === front && busy.s > FOLLOW;
        let best = null, score = -Infinity;
        if (!busy || trail || (!move && busy.s > 0.3)) for (const f of feet) {
          if (!f.pl || f.s >= 0) continue;
          const err = Math.hypot(f.pos.x - f.to.x, f.pos.z - f.to.z), turn = Math.abs(wrap(f.yaw - f.toYaw));
          const sc = Math.max(err / (trail ? REST : thr), turn / TURN) - (move && !trail && f !== front ? 0.5 : 0);
          const rank = sc + (f.side !== lastSide ? 0.05 : 0);
          if (sc > 1 && rank > score) { best = f; score = rank; }
        }
        if (best) {
          best.s = 0; best.from.copy(best.pos); best.fromYaw = best.yaw;
          lastSide = best.side;
        }
        for (const f of feet) {
          f.pitch = 0;
          if (f.s < 0) continue;
          if (f.s < 0.6) f.land.copy(f.to).addScaledVector(vel, dur * (1 - f.s));
          f.s = Math.min(1, f.s + h / dur);
          const e = smooth(f.s), dx = f.land.x - f.from.x, dz = f.land.z - f.from.z;
          f.fw = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(0.3, Math.hypot(dx, dz));
          f.pitch = ROLL * Math.sin(TAU * f.s) * f.fw;
          f.pos.lerpVectors(f.from, f.land, e);
          f.pos.y = f.ankle + Math.sin(Math.PI * f.s) * LIFT * Math.min(1, 0.3 + f.from.distanceTo(f.land) / 0.3);
          f.yaw = f.fromYaw + wrap(f.toYaw - f.fromYaw) * e;
          if (f.s >= 1) f.s = -1;
        }
        for (const f of feet) f.was = f.pl;
      }
      init = true;
      if (k < 1e-3) { written.copy(hips.position); return; }
      for (const f of feet) {
        if (live) f.T.copy(f.pos), f.ty = f.yaw;
        else if (f.pos.distanceTo(f.to) < SNAP) f.T.copy(f.pos), f.ty = f.yaw;
        else f.T.copy(f.to), f.ty = f.toYaw;
      }
      let drop = 0;
      for (const f of feet) {
        f.up.getWorldPosition(a);
        const R = (f.A + f.B) * 0.97, hd = Math.hypot(a.x - f.T.x, a.z - f.T.z);
        drop = Math.max(drop, (a.y - f.T.y - Math.sqrt(Math.max(0, R * R - hd * hd))) * f.k);
      }
      const st = feet.find((f) => f.s >= 0);
      drop = Math.min(MAX_DROP, Math.max(0, drop) + BOB * k * Math.min(1, speed / 3) * (st ? 1 - Math.sin(Math.PI * st.s) : 1));
      let sway = 0, shift = 0.6 * Math.sin(clock * 1.7) * Math.max(0, 1 - speed);
      for (const f of feet) if (f.s >= 0) {
        const w = Math.sin(Math.PI * f.s) * f.k;
        sway -= f.side * f.fw * w;
        shift -= f.side * w;
      }
      hips.getWorldPosition(a);
      a.y -= drop;
      a.x += Math.cos(yaw) * SHIFT * shift;
      a.z -= Math.sin(yaw) * SHIFT * shift;
      hips.quaternion.premultiply(qa.setFromAxisAngle(UP, sway * SWAY));
      spine.quaternion.premultiply(qa.setFromAxisAngle(UP, -sway * SWAY * 0.8));
      hips.position.copy(hips.parent.worldToLocal(a));
      hips.updateWorldMatrix(false, true);
      written.copy(hips.position);
      for (const f of feet) {
        if (f.k < 1e-3) continue;
        f.q[0].copy(f.up.quaternion); f.q[1].copy(f.shin.quaternion); f.q[2].copy(f.foot.quaternion);
        f.up.getWorldPosition(H);
        const axis = b.subVectors(f.T, H);
        const d = Math.min(Math.max(axis.length(), Math.abs(f.A - f.B) + 1e-3), (f.A + f.B) * 0.999);
        axis.normalize();
        const pole = c.set(Math.sin(f.ty), 0, Math.cos(f.ty));
        pole.addScaledVector(axis, -pole.dot(axis));
        if (pole.lengthSq() < 1e-6) pole.set(Math.sin(yaw), 0, Math.cos(yaw));
        pole.normalize();
        const x = (f.A * f.A - f.B * f.B + d * d) / (2 * d), y = Math.sqrt(Math.max(0, f.A * f.A - x * x));
        const knee = K.copy(H).addScaledVector(axis, x).addScaledVector(pole, y);
        const ankle = H.addScaledVector(axis, d);
        aim(f.up, f.shin, knee);
        aim(f.shin, f.foot, ankle);
        qa.setFromAxisAngle(UP, f.ty).multiply(qc.setFromAxisAngle(X, f.pitch)).multiply(f.rest);
        f.foot.quaternion.copy(f.shin.getWorldQuaternion(qb).invert().multiply(qa));
        if (f.k < 1) {
          f.up.quaternion.slerpQuaternions(f.q[0], qa.copy(f.up.quaternion), f.k);
          f.shin.quaternion.slerpQuaternions(f.q[1], qa.copy(f.shin.quaternion), f.k);
          f.foot.quaternion.slerpQuaternions(f.q[2], qa.copy(f.foot.quaternion), f.k);
        }
        f.up.updateWorldMatrix(false, true);
      }
    },
  };
}
