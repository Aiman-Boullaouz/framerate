import * as THREE from 'three';
import { COLORS } from '../core/config.js';
import { time } from '../core/time.js';
import { createRig } from '../fighter/rig.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { addOverlay } from '../render/index.js';
import { createFigureGhostMaterial } from '../render/figure.js';

const OPACITY = 0.5;
const FAINT = 0.22;
const FAR = 0.3;
const STRIKE_BOLD = 1.25;
const ROUGH = 0.85;
const MAX_GHOSTS = 8;
const FAINT_BUDGET = 9;
const DRAW_TIME = 0.22;
const FADE_IN = 0.12;
const FADE_OUT = 0.2;
const DASH = 0.22;
const GAP = 0.13;
const PATH_W = 0.11;
const PATH_OP = 0.6;
const HOT = COLORS.hit ?? '#ff9f1a';
const PATH = { blue: '#2a4fa8', red: '#b0302a' };
const X_SIZE = 0.24;
const X_W = 0.11;
const MAX_DASH = 200;
const MAX_MARKS = 24;

const states = new Map();

function setOp(mat, v) {
  mat.opacity = v;
  const u = mat.userData.uniforms;
  if (u?.uOpacity) u.uOpacity.value = v;
}

function stateOf(f) {
  let st = states.get(f);
  if (st) return st;
  const red = /cpu|p2|red/.test(f.id);
  const variant = red ? 'cpu' : 'player';
  const saved = globalThis.__rigs?.[variant];
  const puppet = createRig({ accent: f.color, variant });
  if (saved) globalThis.__rigs[variant] = saved;
  const nodes = [];
  puppet.root.traverse((o) => nodes.push(o));
  st = { f, puppet, nodes, slots: [], p: null, tone: red ? 'red' : 'blue' };
  states.set(f, st);
  return st;
}

function makeGhost(st) {
  const root = cloneSkinned(st.puppet.root);
  const nodes = [];
  const mat = createFigureGhostMaterial({ tone: st.tone, opacity: OPACITY });
  if (mat.userData.uniforms?.uRough) mat.userData.uniforms.uRough.value = ROUGH;
  root.traverse((o) => {
    nodes.push(o);
    if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.renderOrder = 5; }
    else if (o.isLine || o.isPoints) o.visible = false;
  });
  root.visible = false;
  addOverlay(root);
  return { root, nodes, mat, t: 0, fade: 0, op: OPACITY };
}

function poseGhost(st, g, fr) {
  const r = st.puppet;
  r.root.position.set(fr.x, fr.y ?? 0, fr.z);
  r.root.rotation.set(fr.tilt ?? 0, fr.yaw, 0, 'YXZ');
  r.setPose(fr.pose, fr.amount ?? 1, true);
  r.update(0);
  for (let i = 0; i < st.nodes.length; i++) {
    const a = st.nodes[i], b = g.nodes[i];
    b.position.copy(a.position);
    b.quaternion.copy(a.quaternion);
    b.scale.copy(a.scale);
  }
}

function strokeMesh(color, max, y) {
  const pos = new Float32Array(max * 12), uv = new Float32Array(max * 8), nrm = new Float32Array(max * 12), idx = new Uint16Array(max * 6);
  for (let i = 0; i < max; i++) {
    uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, polygonOffset: true });
  mat.polygonOffsetFactor = mat.polygonOffsetUnits = -2;
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.visible = false;
  addOverlay(m);
  return { m, mat, pos, t: new Float32Array(max), n: 0, max, y };
}

function quad(s, ax, az, bx, bz, w, t) {
  if (s.n >= s.max) return;
  const l = Math.hypot(bx - ax, bz - az) || 1, px = (-(bz - az) / l) * w * 0.5, pz = ((bx - ax) / l) * w * 0.5;
  const P = s.pos, o = s.n * 12, y = s.y;
  P[o] = ax - px; P[o + 1] = y; P[o + 2] = az - pz;
  P[o + 3] = ax + px; P[o + 4] = y; P[o + 5] = az + pz;
  P[o + 6] = bx - px; P[o + 7] = y; P[o + 8] = bz - pz;
  P[o + 9] = bx + px; P[o + 10] = y; P[o + 11] = bz + pz;
  s.t[s.n++] = t;
}

function buildPath(s, frames) {
  s.n = 0;
  let phase = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    if (L < 1e-4) continue;
    let u = 0;
    while (u < L && s.n < MAX_DASH) {
      const dash = phase < DASH - 1e-6;
      const e = Math.min(L, u + (dash ? DASH : DASH + GAP) - phase);
      if (dash) quad(s, a.x + (dx * u) / L, a.z + (dz * u) / L, a.x + (dx * e) / L, a.z + (dz * e) / L,
        PATH_W, a.t + ((b.t - a.t) * u) / L);
      phase += e - u;
      u = e;
      if (phase >= DASH + GAP - 1e-6) phase = 0;
    }
  }
  s.m.geometry.attributes.position.needsUpdate = true;
}

function buildMarks(s, strikes) {
  s.n = 0;
  for (const k of strikes) {
    quad(s, k.x - X_SIZE, k.z - X_SIZE, k.x + X_SIZE, k.z + X_SIZE, X_W, k.t);
    quad(s, k.x - X_SIZE * 0.9, k.z + X_SIZE * 1.1, k.x + X_SIZE * 1.1, k.z - X_SIZE * 0.9, X_W, k.t);
  }
  s.m.geometry.attributes.position.needsUpdate = true;
}

function showRange(s, lo, hi, fade, op) {
  let a = 0;
  while (a < s.n && s.t[a] < lo) a++;
  let b = a;
  while (b < s.n && s.t[b] <= hi) b++;
  s.m.geometry.setDrawRange(a * 6, (b - a) * 6);
  s.m.visible = fade > 0 && b > a;
  s.mat.opacity = fade * op;
}

function makeSlot(st) {
  const slot = {
    combo: null, live: false, alpha: 0, shown: 0, target: 0, rate: 1, faint: false, n: 0, ghosts: [],
    path: strokeMesh(PATH[st.tone], MAX_DASH, 0.015), marks: strokeMesh(HOT, MAX_MARKS * 2, 0.02),
  };
  st.slots.push(slot);
  return slot;
}

function setup(st, slot, it, p, keep) {
  const { plan } = it;
  const faint = !!p.faint;
  slot.combo = it.combo;
  slot.live = true;
  slot.faint = faint;
  if (!keep) slot.shown = 0;
  slot.rate = Math.max(plan.duration, 0.3) / DRAW_TIME;
  const proj = plan.frames.filter((fr) => fr.project !== false && !fr.hidden);
  const reveal = it.reveal ?? p.reveal ?? 1;
  const k = Math.ceil(reveal * proj.length - 1e-6);
  slot.target = reveal >= 1 ? plan.duration : proj[k - 1]?.t ?? 0;
  const cap = faint ? Math.max(3, Math.floor(FAINT_BUDGET / p.items.length)) : MAX_GHOSTS;
  const n = Math.min(cap, proj.length);
  for (let j = 0; j < n; j++) {
    const fr = proj[n === proj.length ? j : Math.round((j * (proj.length - 1)) / Math.max(1, n - 1))];
    const g = slot.ghosts[j] ?? (slot.ghosts[j] = makeGhost(st));
    poseGhost(st, g, fr);
    if (!keep || j >= slot.n) g.fade = 0;
    g.t = fr.t;
    const bold = plan.strikes.some((s) => Math.abs(s.t - fr.t) < 0.03) ? STRIKE_BOLD : 1;
    g.op = Math.min(1, (faint ? FAINT : OPACITY) * bold * (1 - (FAR * fr.t) / Math.max(plan.duration, 1e-3)));
  }
  for (let j = n; j < slot.ghosts.length; j++) { slot.ghosts[j].fade = 0; slot.ghosts[j].root.visible = false; }
  slot.n = n;
  buildPath(slot.path, plan.frames);
  buildMarks(slot.marks, plan.strikes.length > MAX_MARKS ? plan.strikes.slice(0, MAX_MARKS) : plan.strikes);
}

function rebuild(st, p) {
  st.p = p;
  const items = p ? p.items : [];
  for (const s of st.slots) s.next = null;
  const rest = [];
  for (const it of items) {
    const s = st.slots.find((s) => s.live && !s.next && s.combo === it.combo);
    if (s) { s.next = it; s.keep = true; } else rest.push(it);
  }
  for (const it of rest) {
    const s = st.slots.find((s) => !s.next && !s.live) ?? st.slots.find((s) => !s.next) ?? makeSlot(st);
    s.next = it;
    s.keep = false;
  }
  for (const s of st.slots) {
    if (s.next) setup(st, s, s.next, p, s.keep);
    else s.live = false;
    s.next = null;
  }
}

export function syncProjection(f) {
  const p = f.projection ?? null;
  let st = states.get(f);
  if (!st) {
    if (!p) return;
    st = stateOf(f);
  }
  if (p !== st.p || p?.moved !== st.moved) { st.moved = p?.moved; rebuild(st, p); }
  const dt = time.dt;
  const clock = p && typeof p.t === 'number' ? p.t : -Infinity;
  for (const s of st.slots) {
    s.alpha = s.live ? Math.min(1, s.alpha + dt / FADE_IN) : Math.max(0, s.alpha - dt / FADE_OUT);
    s.shown = Math.min(s.target, s.shown + dt * s.rate);
    for (let j = 0; j < s.n; j++) {
      const g = s.ghosts[j];
      const on = s.live && g.t <= s.shown && g.t > clock;
      g.fade = Math.min(1, Math.max(0, g.fade + (on ? dt / FADE_IN : -dt / FADE_OUT)));
      g.root.visible = g.fade > 0;
      setOp(g.mat, g.op * g.fade);
    }
    const k = s.faint ? FAINT / OPACITY : 1;
    showRange(s.path, clock, s.shown, s.alpha, PATH_OP * k);
    showRange(s.marks, clock, s.shown, s.alpha, Math.min(1, 1.6 * k));
  }
}

export function resetProjections() {
  for (const st of states.values()) {
    st.p = null;
    for (const s of st.slots) {
      s.live = false;
      s.alpha = 0;
      s.shown = 0;
      for (const g of s.ghosts) { g.fade = 0; g.root.visible = false; }
      s.path.m.visible = s.marks.m.visible = false;
    }
  }
}
