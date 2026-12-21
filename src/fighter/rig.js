import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createFigureMaterial, setFigureTone } from '../render/figure.js';
import { createFigureMesh } from './model.js';
import { createLocomotion } from './locomotion.js';
import { buildPose, JOINTS, KO_FALL } from './poses.js';

export const POSES = [
  'idle', 'walk', 'sidestep', 'jab', 'cross', 'hook', 'elbow', 'knee', 'uppercut', 'hurt', 'launch', 'ko', 'windup', 'blink',
  'overhand', 'tornado', 'kick', 'stumble', 'dash', 'ready', 'roll', 'sideroll', 'flip', 'sweep', 'counter', 'getup', 'powerhook', 'palm', 'pinned', 'leap', 'airknee', 'airpunch',
];

export const POSE_INFO = {
  idle: 'bouncy fighting stance (amount unused)',
  walk: '-1..1 back..forward footwork shuffle',
  sidestep: '-1..1 left..right lateral shuffle',
  jab: '0 chambered .. 1 lead (left) hand snap jab extended',
  cross: '0 chambered .. 1 rear (right) hand power straight, hips turned through',
  hook: '0 arm cocked out right .. 1 horizontal right hook swung across, fist past centre',
  palm: 'progress 0..1: steps in with the lead knee up and the rear hand chambered at the hip by 0.28, planted coiled hold at 0.45, deep lunge with the right palm thrust straight at chest height (lead hand pulled to the hip) at 0.55, overshoot at 0.68',
  pinned: 'flinch depth 0..1: a static mid-flinch (head snapped back, arms flung), no idle motion; for a frozen victim',
  powerhook: 'progress 0..1: weight loads onto the rear leg with hips and shoulders coiled away by 0.35, coiled hold to 0.45, hips drive and the right hook whips through to contact at 0.6, overshoot at 0.72, settles toward stance by 1',
  elbow: '0 right elbow raised high .. 1 diagonal downward elbow chop across the body',
  knee: '0 clinch, hands reaching .. 1 right knee driven up to chest height, hands pulled down',
  uppercut: '0 crouched .. 1 rising strike extended',
  hurt: 'intensity, flails on its own over time',
  launch: 'intensity, airborne flail',
  ko: 'falls to the floor by itself',
  getup: 'progress 0..1: lying on the back, sits up, kneels, rises to stance',
  windup: 'intensity, crouched charge (trembles)',
  blink: 'dash/lunge pose (intensity)',
  overhand: 'progress 0..1: crouch by 0.15, arms overhead and back arched at 0.38 (callers do the hop height), slam lands at 0.58, landing crouch at 0.8, stance at 1',
  tornado: 'progress 0..1: crouch wind-up by 0.3, leg snaps out at 0.375, forward at 0.5 (contact), spinning at constant speed to 0.575, tucked by 0.675, lands 0.725, stance at 1; the rig applies one full 360 deg yaw by itself (callers keep facing fixed)',
  kick: 'progress 0..1: chamber, rising front kick peaks at 0.45..0.7 (the launch), retract',
  stumble: 'intensity; wobbles on its own over time (fumble / stagger)',
  dash: 'progress 0..1: 0 coiled, 0.25+ low horizontal streak lunge held to 1',
  ready: 'charge 0..1: wide low stance, lead hand aimed, rear fist cocked back; sinks, pulses and trembles harder as it rises',
  counter: '0..1 into a counter guard: low wide stance weight back, lead hand open and reaching forward, rear fist high by the face',
  roll: 'progress 0..1: forward tuck roll, full 360 deg pitch',
  sideroll: '-1..1: sign = direction (left/right), |amount| = progress of a sideways tuck roll',
  flip: 'progress 0..1: back flip, rig lifts itself ~0.35 m',
  leap: 'progress 0..1: deep squat with arms swung back at 0, legs and arms snap to full extension (push-off) at 0.3, lead knee drives up at 0.65, both knees tucked and fists chambered at 1 (callers do the height)',
  airknee: '0 airborne, arms reaching to grab, right leg cocked back .. 1 flying right knee driven to chest height, hands pulled down, left leg trailing bent (no foot planting)',
  airpunch: '0 airborne coil, legs tucked, rear fist cocked .. 1 flying right straight extended, lead knee tucked, rear leg trailing (no foot planting)',
  sweep: 'progress 0..1: drops into a crouch with the right leg tucked by 0.24, leg out at 0.3, extended right leg sweeps a full 360 deg at ankle height (forward at 0.4 = contact), tucked by 0.72, rises by 1; the rig applies the yaw itself (callers keep facing fixed)',
};

const ALIAS = { down: 'ko', fumble: 'stumble', stagger: 'stumble', recover: 'idle', guard: 'idle', quickstep: 'roll', special: 'idle' };
export const FADE = 0.08;
const RATE = {
  jab: 60, cross: 55, hook: 50, elbow: 50, knee: 50, uppercut: 45, blink: 40, hurt: 35, launch: 25, windup: 18,
  overhand: 50, tornado: 50, kick: 50, roll: 60, sideroll: 60, flip: 60, dash: 45, stumble: 30, ready: 20, counter: 40, sweep: 50, getup: 30, powerhook: 50, palm: 50, pinned: 60, leap: 50, airknee: 50, airpunch: 55,
};
const ROUGH = {
  jab: 0.8, cross: 0.9, hook: 0.9, elbow: 0.9, knee: 0.9, uppercut: 1, blink: 1, hurt: 0.6, launch: 0.8, windup: 0.5,
  overhand: 1, tornado: 1, kick: 1, roll: 1, sideroll: 1, flip: 1, dash: 1, stumble: 0.5, ready: 0.6, counter: 0.4, sweep: 1, powerhook: 1, palm: 1, pinned: 0, leap: 1, airknee: 0.9, airpunch: 0.9, ko: 0.3, walk: 0.15, sidestep: 0.2,
};
const CLAVICLE = 0.2;
const FLASH = new THREE.Color('#fff4c8');
const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const I = new THREE.Quaternion();
const eu = new THREE.Euler(0, 0, 0, 'YXZ');
const toQ = (q, a) => q.setFromEuler(eu.set(a[0], a[1], a[2], 'YXZ'));
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qh = new THREE.Quaternion(), v = new THREE.Vector3();

export function createRig({ variant = 'player' }) {
  const mat = createFigureMaterial({ tone: /cpu|p2|red/.test(variant) ? 'red' : 'blue' });
  const uni = mat.userData.uniforms ?? {};
  const baseColor = mat.color.clone();

  const root = new THREE.Group();
  const spin = new THREE.Group();
  const body = new THREE.Group();
  const { mesh, bones } = createFigureMesh(mat);
  spin.rotation.order = 'YXZ';
  root.add(spin);
  spin.add(body);
  body.add(mesh);

  const legs = {};
  for (const s of ['l', 'r']) {
    const up = bones[s + 'UpLeg'], shin = bones[s + 'Shin'], foot = bones[s + 'Foot'];
    legs[s] = { up, shin, foot, upLen: shin.position.length(), shinLen: foot.position.length() };
  }
  const legOff = { l: [], r: [] };
  for (const s of ['l', 'r']) legOff[s] = [legs[s].up.position.clone(), legs[s].shin.position.clone(), legs[s].foot.position.clone()];
  const hip0 = bones.hips.position.y;
  const foot0 = hip0 + legOff.l[0].y + legOff.l[1].y + legOff.l[2].y;

  const live = [], pool = [];
  root.traverse((o) => live.push(o));

  const cur = buildPose('idle', 1, 0, 0);
  let fade = 0;
  let name = 'idle', amount = 1, snap = true, t = 0, phase = 0, poseT = 0, koFrom = null, rough = 0, motion = 0;
  const last = new THREE.Vector3(), prev = buildPose('idle', 1, 0, 0);

  function ankleY(side, hq) {
    const [o0, o1, o2] = legOff[side];
    let y = v.copy(o0).applyQuaternion(hq).y;
    toQ(qa, cur[side + 'Leg']).premultiply(hq);
    y += v.copy(o1).applyQuaternion(qa).y;
    toQ(qb, cur[side + 'Knee']).premultiply(qa);
    return y + v.copy(o2).applyQuaternion(qb).y;
  }

  function apply() {
    toQ(qh, cur.hips);
    bones.hips.quaternion.copy(qh);
    toQ(qa, cur.spine);
    bones.spine.quaternion.slerpQuaternions(I, qa, 0.5);
    bones.chest.quaternion.copy(bones.spine.quaternion);
    toQ(qa, cur.head);
    bones.neck.quaternion.slerpQuaternions(I, qa, 0.5);
    bones.head.quaternion.copy(bones.neck.quaternion);
    for (const s of ['l', 'r']) {
      toQ(qa, cur[s + 'Sh']);
      bones[s + 'Shoulder'].quaternion.slerpQuaternions(I, qa, CLAVICLE);
      bones[s + 'UpperArm'].quaternion.slerpQuaternions(I, qa, 1 - CLAVICLE);
      toQ(bones[s + 'ForeArm'].quaternion, cur[s + 'El']);
      toQ(bones[s + 'UpLeg'].quaternion, cur[s + 'Leg']);
      toQ(bones[s + 'Shin'].quaternion, cur[s + 'Knee']);
      bones[s + 'Foot'].quaternion.identity();
      bones[s + 'Toe'].quaternion.identity();
    }
    const hy = foot0 - Math.min(ankleY('l', qh), ankleY('r', qh));
    const cy = hy + 0.05;
    spin.rotation.set(cur.spin[0], cur.spin[1], cur.spin[2]);
    spin.position.y = cy + cur.y;
    body.position.y = hy - hip0 - cy;
  }

  function blend(from, to, k) {
    cur.y = from.y + (to.y - from.y) * k;
    for (const key of JOINTS) {
      const w = key === 'spin';
      for (let i = 0; i < 3; i++) {
        const d = to[key][i] - from[key][i];
        cur[key][i] = from[key][i] + (w ? wrap(d) : d) * k;
      }
    }
  }

  function roughen(dt) {
    if (dt <= 0) return;
    let d = 0;
    for (const key of JOINTS) for (let i = 0; i < 3; i++) {
      d += Math.abs(wrap(cur[key][i] - prev[key][i]));
      prev[key][i] = cur[key][i];
    }
    const speed = last.distanceTo(root.position) / dt;
    last.copy(root.position);
    motion += (d / dt - motion) * (1 - Math.exp(-dt * 10));
    const goal = api.calm ? 0 : Math.min(1, Math.max(ROUGH[name] ?? 0, motion * 0.06 - 0.15, speed * 0.12 - 0.45));
    rough += (goal - rough) * (1 - Math.exp(-dt * (goal > rough ? 25 : 4)));
    if (uni.uRough) uni.uRough.value = rough;
    if (uni.uTime) uni.uTime.value = t;
  }

  const api = {
    root,
    bones,
    legs,
    cur,
    setPose(n, a = 1, s = false, f = false) {
      n = ALIAS[n] ?? n;
      if (!POSES.includes(n)) n = 'idle';
      if (n !== name) {
        if (f) fade = FADE;
        poseT = 0;
        koFrom = n === 'ko' ? JSON.parse(JSON.stringify(cur)) : null;
      }
      name = n;
      amount = a;
      snap = snap || s;
    },
    stash() {
      const s = { cur: structuredClone(cur), name, amount, poseT, fade, snap };
      fade = 0;
      return s;
    },
    unstash(s) {
      Object.assign(cur, s.cur);
      ({ name, amount, poseT, fade, snap } = s);
    },
    setTone(tone) {
      setFigureTone(mat, tone);
      baseColor.copy(mat.color);
    },
    setFlash(k) {
      mat.color.copy(baseColor).lerp(FLASH, k * 0.85);
      if (uni.uFlash) uni.uFlash.value = k;
    },
    update(dt) {
      t += dt;
      poseT += dt;
      if (name === 'walk' || name === 'sidestep') phase += dt * 11 * (name === 'walk' ? amount : Math.abs(amount));
      if (name === 'ko' && koFrom && !snap) {
        blend(koFrom, buildPose('ko', 1, t, phase, poseT), Math.min(1, (poseT / KO_FALL) ** 2));
      } else {
        const to = buildPose(name, amount, t, phase, poseT);
        const k = fade > 0 ? (dt ? Math.min(1, dt / fade) : 0) : snap ? 1 : 1 - Math.exp(-dt * (RATE[name] || 14));
        blend(cur, to, k);
        fade = Math.max(0, fade - dt);
      }
      cur.spin = cur.spin.map(wrap);
      snap = false;
      apply();
      roughen(dt);
      loco.update(dt, name);
    },
    snapshot() {
      let s = pool.find((p) => !p.busy);
      if (!s) {
        const r = SkeletonUtils.clone(root);
        const nodes = [];
        r.traverse((o) => nodes.push(o));
        s = { r, nodes, busy: false };
        r.addEventListener('removed', () => { s.busy = false; });
        pool.push(s);
      }
      s.busy = true;
      for (let i = 0; i < live.length; i++) {
        const a = live[i], c = s.nodes[i];
        c.position.copy(a.position);
        c.quaternion.copy(a.quaternion);
        c.scale.copy(a.scale);
        if (c.isMesh) c.material = mat;
      }
      s.r.visible = true;
      s.r.updateMatrixWorld(true);
      return s.r;
    },
  };
  const loco = createLocomotion(api);
  if (globalThis.location?.search.includes('test=1')) (globalThis.__rigs ??= {})[variant] = api;
  return api;
}
