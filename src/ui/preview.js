import * as THREE from 'three';
import { createRig } from '../fighter/rig.js';
import { PLANS, follow } from '../combos/index.js';
import { MOVES } from '../combos/loadout.js';
import { COLORS } from '../core/config.js';
import { rngState, seedRng } from '../core/rng.js';

const W = 128, H = 80, GAP = 1.8, HURT = 0.35, LOOP = 0.6;
const thumbs = {};
let renderer, scene, camera, rigs, A, B, cur = null, last = 0;

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(2);
  renderer.setSize(W, H);
  renderer.domElement.className = 'mn-prev';
  scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.paper);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(3, 6, 2);
  scene.add(new THREE.HemisphereLight('#ffffff', '#d8d8d8', 1.2), sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshBasicMaterial({ color: '#e6e6e0' }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 60);
  rigs = [createRig({ variant: 'preview' }), createRig({ variant: 'preview-red' })];
  for (const r of rigs) scene.add(r.root);
  A = { pos: new THREE.Vector3(), facing: 0, hidden: false, pose: {}, projection: {} };
  B = { pos: new THREE.Vector3(0, 0, GAP / 2), facing: Math.PI };
}

function load(id) {
  A.pos.set(0, 0, -GAP / 2);
  A.facing = 0;
  const s = rngState();
  const plan = PLANS[id](A, B, MOVES.find((m) => m.id === id));
  seedRng(s);
  const xs = [B.pos.x, ...plan.frames.map((f) => f.x)], zs = [B.pos.z, ...plan.frames.map((f) => f.z)];
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const d = Math.max(4.4, Math.max(...xs) - Math.min(...xs) + 2.6, Math.max(...zs) - Math.min(...zs) + 2.6);
  const hits = plan.strikes.filter((s) => Math.hypot(s.x - B.pos.x, s.z - B.pos.z) <= s.r);
  return { plan, hits, cam: [cx + d * 0.95, 1.6, cz - d * 0.3, cx, 0.85, cz], t: 0 };
}

function draw(p, t, dt) {
  follow(A, p.plan.frames, t);
  const [ra, rb] = rigs;
  ra.root.position.copy(A.pos);
  ra.root.rotation.set(0, A.facing, 0, 'YXZ');
  ra.root.visible = !A.hidden;
  ra.setPose(A.pose.name, A.pose.amount, A.pose.snap, A.pose.fade && dt > 0);
  A.pose.fade = false;
  rb.root.position.copy(B.pos);
  rb.root.rotation.set(0, B.facing, 0, 'YXZ');
  rb.setPose(p.hits.some((s) => t >= s.t && t < s.t + HURT) ? 'hurt' : 'idle', 1, dt === 0, dt > 0);
  ra.update(dt);
  rb.update(dt);
  const [x, y, z, lx, ly, lz] = p.cam;
  camera.position.set(x, y, z);
  camera.lookAt(lx, ly, lz);
  renderer.render(scene, camera);
}

export function thumb(id) {
  if (thumbs[id]) return thumbs[id];
  if (!renderer) init();
  const p = load(id);
  const s = p.hits[0] ?? p.plan.strikes[0];
  draw(p, s ? s.t + 0.02 : p.plan.duration / 2, 0);
  return (thumbs[id] = renderer.domElement.toDataURL());
}

function loop(now) {
  if (!cur) return;
  if (!cur.host.isConnected || !cur.host.offsetParent) return stopPreview();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  cur.t += dt;
  if (cur.t > cur.plan.duration + LOOP) cur.t = 0;
  draw(cur, cur.t, dt);
  requestAnimationFrame(loop);
}

export function playPreview(host, id) {
  if (cur?.id === id && cur.host === host) return;
  if (!renderer) init();
  const run = !cur;
  cur = Object.assign(load(id), { id, host });
  host.appendChild(renderer.domElement);
  draw(cur, 0, 0);
  last = performance.now();
  if (run) requestAnimationFrame(loop);
}

export function stopPreview() {
  cur = null;
  renderer?.domElement.remove();
}
