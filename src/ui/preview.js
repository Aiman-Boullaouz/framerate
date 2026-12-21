import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createRig } from '../fighter/rig.js';
import { createFigureGhostMaterial } from '../render/figure.js';
import { HOT } from '../render/materials.js';
import { PLANS, follow } from '../combos/index.js';
import { MOVES } from '../combos/loadout.js';
import { COLORS } from '../core/config.js';
import { rngState, seedRng } from '../core/rng.js';

const GAPS = [2.2, 1.6, 1.1], HZ = 60, LEAD = 0.5, TAIL = 0.8, GRAVITY = 23, ROAM = 1.8, HOP = 1.3;
const FOV = 30, ELEV = 0.2, AZ = 0.38, INK = 1.4, MAX_PX = 2.6e6;
const GHOSTS = 8, OPACITY = 0.5, STRIKE_BOLD = 1.25, FADE = 0.12, SPARK = 0.16, FLASH = 0.08;
const DASH = 0.22, DGAP = 0.13, PATH_W = 0.09, X_SIZE = 0.2, X_W = 0.09;
const COUNTER_AT = 0.45, COUNTER_REACH = 1.15, R = 0.45, TALL = 4, WINDOW = 0.25, CAM_HZ = 30, SMOOTH = 0.55, ZOOM = 1.6;
const THUMB_HIT = { freezeFrame: 3 };
const B0 = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const thumbs = {}, lines = {};
let g = null, cur = null, raf = 0, last = 0;

function inkHull(rig, px) {
  let skin;
  rig.root.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
  const mat = new THREE.MeshBasicMaterial({ color: COLORS.ink, side: THREE.BackSide, fog: false });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPx = px;
    s.vertexShader = 'uniform vec2 uPx;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ngl_Position.xy += normalize((modelViewMatrix * vec4(objectNormal, 0.)).xy + 1e-5) * uPx * gl_Position.w;');
  };
  const hull = new THREE.SkinnedMesh(skin.geometry, mat);
  hull.bind(skin.skeleton, skin.bindMatrix);
  hull.frustumCulled = false;
  skin.parent.add(hull);
  return skin.material.userData.uniforms;
}

function gridTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = COLORS.paper;
  x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#e4e3dc';
  for (let i = 0; i < 256; i += 64) { x.fillRect(i, 0, 3, 256); x.fillRect(0, i, 256, 3); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(15, 15);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function strokes(scene, color, max, y) {
  const geo = new THREE.BufferGeometry(), idx = new Uint16Array(max * 6);
  for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 12), 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 3;
  scene.add(m);
  return { m, mat, pos: geo.attributes.position, ts: new Float32Array(max), n: 0, max, y };
}

function quad(s, ax, az, bx, bz, w, t) {
  if (s.n >= s.max) return;
  const l = Math.hypot(bx - ax, bz - az) || 1, px = (-(bz - az) / l) * w * 0.5, pz = ((bx - ax) / l) * w * 0.5;
  s.pos.array.set([ax - px, s.y, az - pz, ax + px, s.y, az + pz, bx - px, s.y, bz - pz, bx + px, s.y, bz + pz], s.n * 12);
  s.ts[s.n++] = t;
}

function fillPath(s, frames) {
  s.n = 0;
  let phase = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    for (let u = 0; u < L - 1e-4;) {
      const dash = phase < DASH - 1e-6, e = Math.min(L, u + (dash ? DASH : DASH + DGAP) - phase);
      if (dash) quad(s, a.x + (dx * u) / L, a.z + (dz * u) / L, a.x + (dx * e) / L, a.z + (dz * e) / L, PATH_W, a.t + ((b.t - a.t) * u) / L);
      phase += e - u;
      u = e;
      if (phase >= DASH + DGAP - 1e-6) phase = 0;
    }
  }
  s.pos.needsUpdate = true;
}

function fillMarks(s, strikes) {
  s.n = 0;
  for (const k of strikes) {
    quad(s, k.x - X_SIZE, k.z - X_SIZE, k.x + X_SIZE, k.z + X_SIZE, X_W, k.t);
    quad(s, k.x - X_SIZE, k.z + X_SIZE, k.x + X_SIZE, k.z - X_SIZE, X_W, k.t);
  }
  s.pos.needsUpdate = true;
}

function showRange(s, lo, hi, op) {
  let a = 0;
  while (a < s.n && s.ts[a] < lo) a++;
  let b = a;
  while (b < s.n && s.ts[b] <= hi) b++;
  s.m.geometry.setDrawRange(a * 6, (b - a) * 6);
  s.m.visible = b > a;
  s.mat.opacity = op;
}

function star(color, k) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, r = i % 2 ? 0.38 * k : (i % 4 ? 0.8 : 1) * k;
    sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  m.renderOrder = 10;
  return m;
}

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  const c = renderer.domElement;
  c.className = 'mn-prev';
  c.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.paper);
  scene.fog = new THREE.Fog(COLORS.paper, 10, 30);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(-4, 9, 3);
  scene.add(new THREE.HemisphereLight('#ffffff', '#d8d8d8', 1.2), sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: gridTexture(renderer) }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const px = { value: new THREE.Vector2() };
  const a = createRig({ variant: 'preview' }), b = createRig({ variant: 'preview-red' }), puppet = createRig({ variant: 'preview' });
  scene.add(a.root, b.root);
  const shadowGeo = new THREE.CircleGeometry(0.42, 24);
  const shadow = () => {
    const m = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    scene.add(m);
    return m;
  };
  const ghosts = Array.from({ length: GHOSTS }, () => {
    const root = cloneSkinned(puppet.root), nodes = [], mat = createFigureGhostMaterial({ tone: 'blue', opacity: OPACITY });
    root.traverse((o) => {
      nodes.push(o);
      if (o.isMesh) { o.material = mat; o.renderOrder = 5; }
    });
    scene.add(root);
    return { root, nodes, mat, t: 0, op: 0 };
  });
  const pnodes = [];
  puppet.root.traverse((o) => pnodes.push(o));
  const spark = new THREE.Group();
  spark.add(star(COLORS.ink, 1.3), star(HOT, 1));
  scene.add(spark);
  g = {
    renderer, scene, px, a, b, puppet, pnodes, ghosts, spark,
    camera: new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 120),
    uniA: inkHull(a, px), uniB: inkHull(b, px), shA: shadow(), shB: shadow(),
    path: strokes(scene, '#2a4fa8', 400, 0.012), marks: strokes(scene, HOT, 64, 0.016),
    A: { pos: new THREE.Vector3(), facing: 0, hidden: false, pose: {} },
    w: 0, h: 0, tl: null, vPose: null,
  };
}

function plan(id, a0) {
  const m = MOVES.find((x) => x.id === id), A = g.A, B = { pos: B0.clone(), facing: Math.PI };
  A.pos.copy(a0);
  A.facing = 0;
  const s = rngState();
  let p = PLANS[id](A, B, m), jab = null;
  if (p.counter) {
    jab = a0.clone().setZ(a0.z + COUNTER_REACH);
    const c = p.counter(A, { pos: jab, facing: Math.PI }, m);
    p = {
      duration: COUNTER_AT + c.duration,
      frames: [...p.frames.filter((f) => f.t < COUNTER_AT), ...c.frames.map((f) => ({ ...f, t: f.t + COUNTER_AT }))],
      strikes: c.strikes.map((k) => ({ ...k, t: k.t + COUNTER_AT })),
    };
  }
  seedRng(s);
  return { id, frames: p.frames, strikes: [...p.strikes].sort((x, y) => x.t - y.t), duration: p.duration, jab, a0 };
}

function hitVictim(tl, v, s, A) {
  const o = s.opts ?? {}, dx = v.p.x - A.pos.x, dz = v.p.z - A.pos.z, l = Math.hypot(dx, dz) || 1;
  v.n++;
  if (o.launch) {
    v.locked = false;
    const top = Math.max(HOP, ...tl.frames.filter((f) => f.t >= s.t).map((f) => (f.y ?? 0) + 0.2));
    v.vel.set((dx / l) * (o.knockback ?? 1), Math.min(o.launch, Math.sqrt(2 * GRAVITY * top)), (dz / l) * (o.knockback ?? 1));
    v.p.y = Math.max(v.p.y, 0.01);
    v.pose = 'launch';
    v.frz = 0;
  } else {
    v.locked = true;
    v.vel.set(0, 0, 0);
    if (v.p.y > 0.05) {
      v.p.y = Math.max(v.p.y, A.pos.y + 0.1);
      v.pose = 'launch';
    } else if (tl.id === 'freezeFrame') {
      v.pose = 'pinned';
      v.amt = Math.min(1, (v.n - 1) * 0.35);
      v.frz = 1;
    } else v.pose = 'hurt';
  }
  tl.hits.push({ t: s.t, heavy: !!o.heavy, big: !!(o.heavy || o.launch), p: v.p.clone().lerp(A.pos, 0.3).setY(v.p.y + 1.25 + (A.pos.y - v.p.y) * 0.3) });
}

function simulate(tl) {
  const A = { pos: new THREE.Vector3(), facing: 0, hidden: false, pose: {} };
  const v = { p: B0.clone(), vel: new THREE.Vector3(), pose: 'idle', amt: 1, locked: false, frz: 0, n: 0 };
  const n = Math.ceil((tl.duration + TAIL) * HZ) + 1, dt = 1 / HZ;
  tl.vic = [];
  tl.hits = [];
  let si = 0;
  for (let i = 0; i < n; i++) {
    const t = i / HZ;
    if (tl.jab && t < COUNTER_AT) {
      const k = THREE.MathUtils.smoothstep(t, 0.1, COUNTER_AT);
      v.p.lerpVectors(B0, tl.jab, k);
      v.pose = 'jab';
      v.amt = k;
    } else if (tl.jab && v.pose === 'jab') v.pose = 'stumble';
    if (t >= tl.duration) v.locked = false;
    for (; si < tl.strikes.length && tl.strikes[si].t <= t; si++) {
      const s = tl.strikes[si];
      if (Math.hypot(v.p.x - s.x, v.p.z - s.z) > s.r) continue;
      follow(A, tl.frames, s.t);
      hitVictim(tl, v, s, A);
    }
    if (!v.locked && i) {
      const air = v.p.y > 0 || v.vel.y > 0;
      if (air) v.vel.y -= GRAVITY * dt;
      else v.vel.multiplyScalar(Math.exp(-7 * dt));
      v.p.addScaledVector(v.vel, dt);
      const r = Math.hypot(v.p.x - B0.x, v.p.z - B0.z);
      if (r > ROAM) {
        v.p.set(B0.x + ((v.p.x - B0.x) * ROAM) / r, v.p.y, B0.z + ((v.p.z - B0.z) * ROAM) / r);
        v.vel.x = v.vel.z = 0;
      }
      if (air && v.p.y <= 0) {
        v.p.y = 0;
        v.vel.set(0, 0, 0);
        if (v.pose === 'launch') v.pose = 'ko';
      }
    }
    tl.vic.push({ x: v.p.x, y: v.p.y, z: v.p.z, pose: v.pose, amt: v.pose === 'jab' || v.pose === 'pinned' ? v.amt : 1, frz: v.frz });
  }
}

function load(id) {
  if (lines[id]) return lines[id];
  let tl = null;
  for (const gap of GAPS) {
    const t = plan(id, B0.clone().setZ(B0.z - gap));
    simulate(t);
    if (!tl || t.hits.length > tl.hits.length) tl = t;
    if (tl.hits.length === tl.strikes.length) break;
  }
  const proj = tl.frames.filter((f) => f.project !== false && !f.hidden);
  const n = Math.min(GHOSTS, proj.length);
  tl.ghosts = Array.from({ length: n }, (_, j) => {
    const fr = proj[n === proj.length ? j : Math.round((j * (proj.length - 1)) / Math.max(1, n - 1))];
    const bold = tl.strikes.some((s) => Math.abs(s.t - fr.t) < 0.03) ? STRIKE_BOLD : 1;
    return { fr, op: Math.min(1, OPACITY * bold * (1 - (0.3 * fr.t) / Math.max(tl.duration, 1e-3))) };
  });
  const key = tl.hits[THUMB_HIT[id] ?? -1] ?? tl.hits.find((h) => h.heavy) ?? tl.hits[0];
  tl.key = key ? key.t + 0.03 : tl.duration * 0.5;
  const A = { pos: new THREE.Vector3(), facing: 0, hidden: false, pose: {} };
  tl.spots = [];
  const spot = (t, x, y, z, r = R) => {
    const pts = [];
    for (const [ox, oz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) pts.push(new THREE.Vector3(x + ox, y, z + oz), new THREE.Vector3(x + ox, y + 1.95, z + oz));
    tl.spots.push({ t, pts });
  };
  spot(-LEAD, tl.a0.x, 0, tl.a0.z);
  for (let t = 0; t <= tl.duration + TAIL; t += 1 / 30) {
    follow(A, tl.frames, t);
    if (!A.hidden) spot(t, A.pos.x, A.pos.y, A.pos.z);
  }
  tl.vic.forEach((v, i) => i % 2 || spot(i / HZ, v.x, v.y, v.z, v.pose === 'ko' ? 1.2 : R));
  tl.pts = tl.spots.flatMap((p) => p.pts);
  tl.tall = new THREE.Box3().setFromPoints(tl.pts).getSize(new THREE.Vector3()).y > TALL;
  return (lines[id] = tl);
}

const _v = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Vector3();
_v.set(-Math.cos(ELEV) * Math.cos(AZ), Math.sin(ELEV), Math.cos(ELEV) * Math.sin(AZ));
_r.crossVectors(UP, _v).normalize();
_u.crossVectors(_v, _r);

function fit(pts, aspect) {
  const ty = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * 0.84, tx = ty * aspect * 0.94;
  const c = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
  let D = 0;
  for (let k = 0; k < 4; k++) {
    D = 0;
    for (const p of pts) {
      _q.subVectors(p, c);
      const z = _q.dot(_v);
      D = Math.max(D, Math.abs(_q.dot(_r)) / tx + z, Math.abs(_q.dot(_u)) / ty + z);
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) {
      _q.subVectors(p, c);
      const d = D - _q.dot(_v), x = _q.dot(_r) / d, y = _q.dot(_u) / d;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    c.addScaledVector(_r, ((x0 + x1) / 2) * D).addScaledVector(_u, ((y0 + y1) / 2) * D);
  }
  return { c, D };
}

function aim(tl, aspect) {
  g.camera.aspect = aspect;
  g.camera.updateProjectionMatrix();
  if (!tl.tall) return (tl.track = [fit(tl.pts, aspect)]);
  const n = Math.ceil(cycle(tl) * CAM_HZ) + 1;
  const near = (t) => tl.spots.filter((p) => Math.abs(Math.max(0, t) - p.t) <= WINDOW).flatMap((p) => p.pts);
  const D = fit(near(0), aspect).D * ZOOM;
  const track = Array.from({ length: n }, (_, i) => ({ c: fit(near(i / CAM_HZ - LEAD), aspect).c, D }));
  for (const dir of [1, -1]) for (let i = dir > 0 ? 1 : n - 2; i >= 0 && i < n; i += dir) track[i].c.lerp(track[i - dir].c, SMOOTH);
  tl.track = track;
  tl.near = near;
}

function place(tl, t, exact) {
  const tr = tl.track, f = Math.max(0, Math.min(tr.length - 1, (t + LEAD) * CAM_HZ)), i = Math.floor(f), j = Math.min(tr.length - 1, i + 1), k = f - i;
  const D = tr[i].D + (tr[j].D - tr[i].D) * k;
  if (exact && tl.near) _q.copy(fit(tl.near(t), g.camera.aspect).c);
  else _q.lerpVectors(tr[i].c, tr[j].c, k);
  g.camera.position.copy(_q).addScaledVector(_v, D);
  g.camera.lookAt(_q);
  g.scene.fog.near = D + 3;
  g.scene.fog.far = D + 22;
}

function size(tl, w, h) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (g.w !== w || g.h !== h) {
    g.renderer.setSize(w, h, false);
    g.w = w;
    g.h = h;
    g.tl = null;
  }
  if (g.tl !== tl) {
    aim(tl, w / h);
    g.tl = tl;
  }
}

function hostPixels(host) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = host.clientWidth, h = host.clientHeight;
  const k = Math.min(dpr, Math.sqrt(MAX_PX / Math.max(1, w * h)));
  return [w * k, h * k, k];
}

function poseFigure(r, pos, yaw, hidden) {
  r.root.position.copy(pos);
  r.root.rotation.set(0, yaw, 0, 'YXZ');
  r.root.visible = !hidden;
}

function placeShadow(m, x, y, z, on) {
  m.visible = on;
  m.position.set(x, 0.004, z);
  m.scale.setScalar(1 / (1 + y * 0.35));
  m.material.opacity = 0.16 / (1 + y * 0.6);
}

function draw(tl, t, dt, still, all = false) {
  const { a, b, A, camera } = g;
  place(tl, t, all);
  if (t < 0) {
    A.pos.copy(tl.a0);
    A.facing = 0;
    A.hidden = false;
    a.setPose('idle', 1, still);
  } else {
    follow(A, tl.frames, t);
    a.setPose(A.pose.name, A.pose.amount, true);
  }
  poseFigure(a, A.pos, A.facing, A.hidden);
  placeShadow(g.shA, A.pos.x, A.pos.y, A.pos.z, !A.hidden);

  const v = tl.vic[Math.max(0, Math.min(tl.vic.length - 1, Math.round(t * HZ)))];
  const vp = t < 0 ? 'idle' : v.pose;
  const snap = still || (vp !== g.vPose && vp !== 'ko');
  b.setPose(vp, t < 0 ? 1 : v.amt, snap, !snap);
  g.vPose = vp;
  _q.set(v.x, v.y, v.z);
  if (t < 0) _q.copy(B0);
  poseFigure(b, _q, Math.PI, false);
  placeShadow(g.shB, _q.x, _q.y, _q.z, true);
  g.uniB.uFreeze.value = t < 0 ? 0 : v.frz;

  let spark = null;
  for (const h of tl.hits) if (t >= h.t && t < h.t + SPARK) spark = h;
  const hitAge = spark ? t - spark.t : 1;
  b.setFlash(!still && hitAge < FLASH ? 0.6 * (1 - hitAge / FLASH) : 0);
  g.spark.visible = !!spark;
  if (spark) {
    g.spark.position.copy(spark.p);
    g.spark.quaternion.copy(camera.quaternion);
    g.spark.rotateZ(spark.t * 7);
    g.spark.scale.setScalar((spark.big ? 0.48 : 0.34) * (1 - 0.45 * (hitAge / SPARK)));
  }

  a.update(still ? 0 : dt);
  b.update(still ? 0 : dt);

  const clock = all ? -1 : t;
  const shown = all ? Infinity : tl.duration * Math.min(1, (t + LEAD) / (LEAD * 0.8));
  g.ghosts.forEach((gh, j) => {
    const it = tl.ghosts[j];
    if (!it) return (gh.root.visible = false);
    if (gh.it !== it) {
      const fr = it.fr, p = g.puppet;
      p.root.position.set(fr.x, fr.y ?? 0, fr.z);
      p.root.rotation.set(fr.tilt ?? 0, fr.yaw, 0, 'YXZ');
      p.setPose(fr.pose, fr.amount ?? 1, true);
      p.update(0);
      gh.it = it;
      copyNodes(gh);
    }
    const fr = it.fr;
    const k = all ? (Math.abs(fr.t - t) < 0.06 ? 0 : Math.hypot(fr.x - A.pos.x, fr.z - A.pos.z) < 0.35 ? 0.45 : 1)
      : Math.min(Math.max(0, (shown - fr.t) / (tl.duration * 0.06 + 1e-3)), 1, Math.max(0, 1 - (t - fr.t) / FADE));
    gh.root.visible = k > 0;
    gh.mat.opacity = it.op * k;
  });
  const fade = Math.min(1, (t + LEAD) / (LEAD * 0.4));
  showRange(g.path, clock, shown, 0.55 * fade);
  showRange(g.marks, clock, shown, fade);
  g.px.value.set((2 * INK * g.k) / g.w, (2 * INK * g.k) / g.h);
  g.renderer.render(g.scene, camera);
}

function copyNodes(gh) {
  for (let i = 0; i < gh.nodes.length; i++) {
    const s = g.pnodes[i], d = gh.nodes[i];
    d.position.copy(s.position);
    d.quaternion.copy(s.quaternion);
    d.scale.copy(s.scale);
  }
}

function use(tl) {
  if (g.loaded === tl) return;
  g.loaded = tl;
  fillPath(g.path, tl.frames);
  fillMarks(g.marks, tl.strikes);
  for (const gh of g.ghosts) gh.it = null;
}

const cycle = (tl) => LEAD + tl.duration + TAIL;

export function thumb(id, w = 384, h = 216) {
  const key = `${id}:${w}x${h}`;
  if (thumbs[key]) return thumbs[key];
  if (!g) init();
  const tl = load(id);
  use(tl);
  g.k = 2;
  size(tl, w * 2, h * 2);
  draw(tl, tl.key, 0, true, true);
  thumbs[key] = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  if (cur) {
    const [cw, ch, k] = hostPixels(cur.host);
    g.k = k;
    use(cur.tl);
    size(cur.tl, cw, ch);
    draw(cur.tl, cur.u - LEAD, 0, true);
  }
  return thumbs[key];
}

function loop(now) {
  raf = 0;
  if (!cur) return;
  if (!cur.host.isConnected) return stopPreview();
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  const [w, h, k] = hostPixels(cur.host);
  if (!w || !h) {
    cur.idle += dt;
    if (cur.idle > 0.5) return stopPreview();
  } else {
    cur.idle = 0;
    cur.u += dt;
    const wrap = cur.u >= cycle(cur.tl);
    if (wrap) cur.u = 0;
    g.k = k;
    size(cur.tl, w, h);
    draw(cur.tl, cur.u - LEAD, dt, wrap);
  }
  raf = requestAnimationFrame(loop);
}

export function playPreview(host, id) {
  if (cur?.id === id && cur.host === host) return;
  if (!g) init();
  const tl = load(id);
  use(tl);
  cur = { id, host, tl, u: 0, idle: 0 };
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.appendChild(g.renderer.domElement);
  const [w, h, k] = hostPixels(host);
  if (w && h) {
    g.k = k;
    size(tl, w, h);
    draw(tl, -LEAD, 0, true);
  }
  last = performance.now();
  raf ||= requestAnimationFrame(loop);
}

export function stopPreview() {
  cur = null;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  g?.renderer.domElement.remove();
}
