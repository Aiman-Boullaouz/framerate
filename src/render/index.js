import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ARENA, COLORS, FIGHTER } from '../core/config.js';
import { on } from '../core/events.js';
import { time } from '../core/time.js';
import { clamp, damp, rand } from '../core/math.js';
import { tone, paperMaterial, toneMaterial, HOT } from './materials.js';
import { createFigureGhostMaterial } from './figure.js';
import { panelsActive, drawPanels } from './panels.js';
import * as mangafx from './mangafx.js';

const FX_LAYER = 1, WIDE_LAYER = 2;
const MAX_DROPS = 256;
const INK_PX = 1.6;
const FOG_NEAR = 14, FOG_FAR = 52;
const FOAM_GAP = 1.1;
const MAX_GHOSTS = 16, MAX_DECALS = 24;
const TEAM = { blue: '#1f55c4', red: '#c42424', white: '#444' };
const team = (f) => f?.tone ?? (f && f.spawn && f.spawn.z > 0 ? 'red' : 'blue');

let ctx = null;
const fx = [], ghosts = [], decals = [], ghostMats = { blue: [], red: [], white: [] };
const scr = { flash: 0, flashColor: new THREE.Color('#fff'), bars: 0, barsOn: false, dim: 0, dimT: 0 };
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);

const COMPOSITE = `
#include <packing>
uniform sampler2D tColor, tNormal, tDepth;
uniform vec2 uRes;
uniform float uPx, uNear, uFar, uFlash, uDim, uBars;
uniform vec3 uInk, uFlashColor;
varying vec2 vUv;
float lin(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).xyz * 2. - 1.; }
float edge(vec2 uv, float r) {
  vec2 dx = vec2(r / uRes.x, 0.), dy = vec2(0., r / uRes.y);
  float dc = lin(uv);
  float de = abs(lin(uv - dx) + lin(uv + dx) + lin(uv - dy) + lin(uv + dy) - 4. * dc) / dc;
  vec3 nc = nrm(uv);
  float ne = max(max(1. - dot(nc, nrm(uv - dx)), 1. - dot(nc, nrm(uv + dx))), max(1. - dot(nc, nrm(uv - dy)), 1. - dot(nc, nrm(uv + dy))));
  return max(smoothstep(.06, .16, de), smoothstep(.2, .45, ne)) * (1. - smoothstep(20., 50., dc));
}
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  c = mix(c, uInk, edge(vUv, uPx * ${INK_PX.toFixed(2)}));
  c = mix(c, c * .12, uDim * .75);
  c = mix(c, uFlashColor, clamp(uFlash, 0., 1.) * .9);
  c = mix(c, uInk, step(vUv.y, uBars) + step(1. - uBars, vUv.y));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

export function initRender(renderer, scene, camera) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const { rtC, rtN, rtOut } = buffers();
  const uniforms = {
    tColor: { value: rtC.texture }, tNormal: { value: rtN.texture }, tDepth: { value: rtN.depthTexture },
    uRes: { value: new THREE.Vector2(1, 1) }, uPx: tone.uPx,
    uNear: { value: 0.1 }, uFar: { value: 200 }, uFlash: { value: 0 }, uDim: { value: 0 }, uBars: { value: 0 },
    uInk: { value: new THREE.Color(COLORS.ink) }, uFlashColor: { value: scr.flashColor },
  };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: COMPOSITE,
  }));

  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial(), MAX_DROPS);
  drops.frustumCulled = false;
  drops.layers.set(FX_LAYER);
  for (let i = 0; i < MAX_DROPS; i++) drops.setColorAt(i, scr.flashColor);
  scene.add(drops);

  ctx = {
    renderer, scene, camera, rtC, rtN, rtOut, uniforms, quad, splat: splatTexture(), drops,
    dropList: [], normalMat: new THREE.MeshNormalMaterial(), background: new THREE.Color(COLORS.paper),
    plane: new THREE.PlaneGeometry(1, 1), streakGeo: new THREE.CylinderGeometry(1, 0, 1, 6),
  };

  scene.background = ctx.background;
  scene.fog = new THREE.Fog(COLORS.paper, FOG_NEAR, FOG_FAR);
  buildArena(scene);
  on('hit', ({ pos, strength = 0.5, heavy }) => {
    spawnHitSpark(pos, heavy ? 1 : Math.min(strength, 0.75));
  });
  on('parry', ({ pos }) => {
    const p = new THREE.Vector3(pos.x, Math.max(pos.y, FIGHTER.chestY), pos.z);
    spawnHitSpark(p, 0.75);
    burst(p, 24, 7, COLORS.ink, 0.5);
  });
  on('land', ({ hard, pos }) => {
    if (!hard) return;
    decal(pos, 1.6, 3);
    burst(pos, 14, 4, COLORS.ink, 0.6);
  });
  on('roundStart', clearFx);
  mangafx.initMangaFx(renderer, scene, camera);
}

function buffers() {
  return {
    rtC: new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }),
    rtN: new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) }),
    rtOut: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
  };
}

function useBuffers(target) {
  const b = target ? (ctx.small ??= buffers()) : ctx;
  const w = target ? target.width : ctx.rtC.width, h = target ? target.height : ctx.rtC.height;
  if (b.rtC.width !== w || b.rtC.height !== h) for (const rt of [b.rtC, b.rtN, b.rtOut]) rt.setSize(w, h);
  const u = ctx.uniforms;
  u.tColor.value = b.rtC.texture;
  u.tNormal.value = b.rtN.texture;
  u.tDepth.value = b.rtN.depthTexture;
  u.uRes.value.set(w, h);
  tone.uPx.value = ctx.pr * w / ctx.rtC.width;
  return b;
}

function buildArena(scene) {
  const hemi = new THREE.HemisphereLight('#ffffff', '#d8d8d8', 1.2);
  const sun = new THREE.DirectionalLight('#ffffff', 2.0);
  sun.position.set(4, 9, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun);

  const floorMat = paperMaterial();
  floorMat.color.set(COLORS.paper);
  floorMat.map = gridTexture();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  let seed = 11;
  const r = (a, b) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const blocks = [];
  const L = ARENA.half + FOAM_GAP;
  for (let side = 0; side < 4; side++) {
    for (let t = -L - 0.6; t < L + 0.6;) {
      const w = r(1.1, 2.4), d = r(0.9, 1.7), h = r(0.5, 1.9), off = L + d / 2 + r(-0.15, 0.35);
      const c = t + w / 2;
      const x = side % 2 ? off * (side === 1 ? 1 : -1) : c, z = side % 2 ? c : off * (side === 0 ? -1 : 1);
      const ry = (side % 2 ? Math.PI / 2 : 0) + r(-0.22, 0.22);
      blocks.push([x, h / 2, z, w, h, d, ry]);
      if (r(0, 1) < 0.22) { const h2 = r(0.4, 0.9); blocks.push([x + r(-0.2, 0.2), h + h2 / 2, z + r(-0.2, 0.2), w * 0.6, h2, d * 0.7, ry + r(-0.5, 0.5)]); }
      t += w * r(0.72, 0.9);
    }
  }
  const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), toneMaterial('#c9c9c9'), blocks.length);
  blocks.forEach(([x, y, z, w, h, d, ry], i) => {
    foam.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, ry), _s.set(w, h, d)));
  });
  foam.castShadow = foam.receiveShadow = true;
  scene.add(foam);
}

function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#f1f1f1';
  for (let i = 0; i < 256; i += 64) { g.fillRect(i, 0, 2, 256); g.fillRect(0, i, 256, 2); }
  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, 3, 256);
  g.fillRect(0, 0, 256, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(50, 50);
  t.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy();
  return t;
}

function splatTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = g.strokeStyle = '#fff';
  const blob = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  blob(64, 64, 24);
  for (let i = 0; i < 16; i++) {
    const a = rand(0, Math.PI * 2), d = rand(18, 56), r = rand(2, 9);
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    g.lineWidth = r * 0.9;
    g.beginPath(); g.moveTo(64, 64); g.lineTo(x, y); g.stroke();
    blob(x, y, r);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addFx(obj, life, update, mat = obj.material, list = null, cap = 0) {
  obj.traverse((o) => o.layers.set(FX_LAYER));
  ctx.scene.add(obj);
  const e = { obj, life, max: life, update, mat, list };
  fx.push(e);
  if (list) { list.push(e); if (list.length > cap) removeFx(list[0]); }
  return e;
}

function removeFx(e) {
  ctx.scene.remove(e.obj);
  if (e.pool) e.pool.push(e.mat);
  else e.mat.dispose();
  if (e.list) e.list.splice(e.list.indexOf(e), 1);
  const i = fx.indexOf(e);
  if (i >= 0) fx.splice(i, 1);
}

function clearFx() {
  while (fx.length) removeFx(fx[fx.length - 1]);
  ctx.dropList.length = 0;
  scr.flash = scr.dim = scr.dimT = scr.bars = 0;
  scr.barsOn = false;
}

function decal(pos, size, life, color = COLORS.ink) {
  const mat = new THREE.MeshBasicMaterial({
    map: ctx.splat, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(ctx.plane, mat);
  m.position.set(pos.x, 0.01, pos.z);
  m.rotation.set(-Math.PI / 2, 0, rand(0, Math.PI * 2));
  m.scale.setScalar(size);
  addFx(m, life, (e, k) => { mat.opacity = Math.min(1, k * 3) * 0.9; }, mat, decals, MAX_DECALS);
}

function burst(pos, n, speed, color, lift = 1) {
  const c = new THREE.Color(color), ink = new THREE.Color(COLORS.ink);
  for (let i = 0; i < n && ctx.dropList.length < MAX_DROPS; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1) * lift, rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1.2));
    ctx.dropList.push({ p: new THREE.Vector3(pos.x, pos.y, pos.z), v, s: rand(0.025, 0.07), life: rand(0.4, 0.9), c: i % 3 ? ink : c });
  }
}

const MAX_CRATERS = 3;
const craters = [], craterMats = [], ringMats = [];
const crater = { tex: null, ring: null };

function craterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const at = (a, r) => [128 + Math.cos(a) * r, 128 + Math.sin(a) * r];
  const jag = (n, lo, hi) => {
    g.beginPath();
    for (let i = 0; i < n; i++) g.lineTo(...at((i / n) * Math.PI * 2, i % 2 ? rand(lo, (lo + hi) / 2) : rand((lo + hi) / 2, hi)));
    g.closePath();
    g.fill();
  };
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + rand(-0.2, 0.2), r0 = rand(55, 70), r1 = rand(92, 124), k = rand(-0.14, 0.14);
    g.lineWidth = rand(2.5, 6);
    g.beginPath();
    g.moveTo(...at(a, r0));
    g.lineTo(...at(a + k, (r0 + r1) / 2));
    g.lineTo(...at(a - k * 0.5, r1));
    g.stroke();
  }
  jag(36, 60, 84);
  g.globalCompositeOperation = 'destination-out';
  jag(24, 40, 50);
  g.globalCompositeOperation = 'source-over';
  for (let y = 4; y < 252; y += 7) {
    for (let x = 4 + ((y / 7) % 2) * 3.5; x < 252; x += 7) {
      const d = Math.hypot(x - 128, y - 128);
      if (d > 42) continue;
      g.beginPath();
      g.arc(x, y, 0.8 + 2 * (d / 42) ** 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function craterUpdate(e, k) {
  e.mat.opacity = Math.min(1, k * 4);
}

function ringUpdate(e, k) {
  e.obj.scale.setScalar(e.size * (0.4 + 0.9 * (1 - k ** 3)));
  e.mat.opacity = k * 0.85;
}

export function spawnCrater(pos, size = 3) {
  crater.tex ??= craterTexture();
  crater.ring ??= new THREE.RingGeometry(0.92, 1, 48);
  const mat = craterMats.pop() ?? new THREE.MeshBasicMaterial({
    map: crater.tex, color: COLORS.ink, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  });
  const m = new THREE.Mesh(ctx.plane, mat);
  m.position.set(pos.x, 0.012, pos.z);
  m.rotation.set(-Math.PI / 2, 0, rand(0, Math.PI * 2));
  m.scale.setScalar(size);
  const ce = addFx(m, 4, craterUpdate, mat, craters, MAX_CRATERS);
  ce.pool = craterMats;
  craterUpdate(ce, 1);
  const rm = ringMats.pop() ?? new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const r = new THREE.Mesh(crater.ring, rm);
  r.position.set(pos.x, 0.03, pos.z);
  r.rotation.x = -Math.PI / 2;
  const e = addFx(r, 0.45, ringUpdate, rm);
  e.pool = ringMats;
  e.size = size;
  ringUpdate(e, 1);
  burst(_v.set(pos.x, 0.05, pos.z), 36, 7, COLORS.ink, 1.6);
}

export function resizeRender(w, h) {
  const pr = ctx.renderer.getPixelRatio();
  for (const rt of [ctx.rtC, ctx.rtN, ctx.rtOut]) rt.setSize(w * pr, h * pr);
  ctx.pr = pr;
}

function updateDrops(dt) {
  const { drops, dropList } = ctx;
  for (let i = dropList.length - 1; i >= 0; i--) {
    const d = dropList[i];
    d.life -= dt;
    d.v.y -= 14 * dt;
    d.p.addScaledVector(d.v, dt);
    if (d.p.y < 0.02 && d.v.y < 0) {
      if (d.s > 0.05) decal(d.p, d.s * 6, 2);
      d.life = 0;
    }
    if (d.life <= 0) dropList.splice(i, 1);
  }
  for (let i = 0; i < MAX_DROPS; i++) {
    const d = dropList[i];
    if (!d) { _m.makeScale(0, 0, 0); drops.setMatrixAt(i, _m); continue; }
    const sp = d.v.length();
    _q.setFromUnitVectors(FWD, _v.copy(d.v).divideScalar(sp || 1));
    _s.set(d.s, d.s, d.s * (1 + sp * 0.12));
    drops.setMatrixAt(i, _m.compose(d.p, _q, _s));
    drops.setColorAt(i, d.c);
  }
  drops.instanceMatrix.needsUpdate = true;
  drops.instanceColor.needsUpdate = true;
}

export function renderView(camera, target = null) {
  const { renderer, scene, uniforms, quad } = ctx;
  const { rtC, rtN, rtOut } = useBuffers(target);
  const pass = mangafx.mangaPass;
  uniforms.uNear.value = camera.near;
  uniforms.uFar.value = camera.far;

  const layers = camera.layers.mask;
  camera.layers.set(0);
  scene.background = null;
  scene.overrideMaterial = ctx.normalMat;
  renderer.setRenderTarget(rtN);
  renderer.render(scene, camera);

  camera.layers.enable(FX_LAYER);
  if (!target) camera.layers.enable(WIDE_LAYER);
  scene.background = ctx.background;
  scene.overrideMaterial = null;
  renderer.setRenderTarget(rtC);
  renderer.render(scene, camera);
  camera.layers.mask = layers | (1 << FX_LAYER);

  renderer.setRenderTarget(pass ? rtOut : target);
  quad.render(renderer);
  if (pass) {
    pass.renderToScreen = !target;
    pass.render(renderer, target, rtOut, time.rawDt, false);
  }
}

export function renderFrame(game) {
  const { renderer, scene, camera } = ctx;
  const dt = time.dt, rdt = time.rawDt;

  for (const f of game.fighters) {
    const root = f.rig && f.rig.root;
    if (root && !root.userData.sk) {
      root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      root.userData.sk = true;
    }
  }

  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i];
    e.life -= dt;
    if (e.life <= 0) { removeFx(e); continue; }
    e.max = Math.max(e.max, e.life);
    e.update(e, e.life / e.max, dt);
  }
  updateDrops(dt);

  scr.flash = Math.max(0, scr.flash - rdt / 0.3);
  scr.bars = damp(scr.bars, scr.barsOn ? 0.11 : 0, 10, rdt);
  scr.dim = damp(scr.dim, scr.dimT, 6, rdt);
  ctx.uniforms.uFlash.value = scr.flash;
  ctx.uniforms.uBars.value = scr.bars;
  ctx.uniforms.uDim.value = scr.dim;
  mangafx.updateMangaFx(rdt);

  renderer.shadowMap.needsUpdate = true;
  if (panelsActive()) drawPanels(renderView, renderer, game);
  else renderView(camera, null);
}

export function spawnAfterimage(snapshot, { fighter, life = 0.35, opacity = 0.6, hold = false } = {}) {
  const tn = team(fighter), pool = ghostMats[tn];
  const mat = pool.pop() ?? createFigureGhostMaterial({ tone: tn, opacity });
  const u = mat.userData.uniforms;
  snapshot.traverse((o) => {
    if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.renderOrder = 5; }
    else if (o.isLine || o.isPoints) o.visible = false;
  });
  const e = addFx(snapshot, life, (e) => {
    const a = opacity * (hold ? Math.min(1, e.life / 0.3) : e.life / e.max);
    mat.opacity = a;
    if (u && u.uOpacity) u.uOpacity.value = a;
  }, mat, ghosts, MAX_GHOSTS);
  e.pool = pool;
  return e;
}

export function spawnHitSpark(pos, strength = 0.5) {
  strength = clamp(strength, 0, 1);
  const heavy = strength >= 0.8;
  const size = 0.5 + strength * 1.1;
  splash(pos, size, 0.2 + strength * 0.2, COLORS.ink, 10);
  if (heavy) splash(pos, size * 1.5, 0.35, HOT, 9);
  burst(pos, 8 + Math.round(strength * 22), 4 + strength * 6, heavy ? HOT : COLORS.ink);
  if (strength >= 0.4) decal(pos, 0.5 + strength, 2.5);
  if (heavy) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rand(-0.25, 0.25);
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.8, Math.sin(a) * 0.6).normalize();
      const from = _v.set(pos.x, pos.y, pos.z).addScaledVector(dir, 0.35).clone();
      inkStreak(from, from.clone().addScaledVector(dir, rand(1.2, 2.2)), 0.05, 0.24);
    }
  }
}

function splash(pos, size, life, color, order) {
  const mat = new THREE.SpriteMaterial({ map: ctx.splat, color, transparent: true, depthTest: false, rotation: rand(0, Math.PI * 2) });
  const sp = new THREE.Sprite(mat);
  sp.position.set(pos.x, pos.y, pos.z);
  sp.renderOrder = order;
  sp.layers.set(WIDE_LAYER);
  ctx.scene.add(sp);
  fx.push({ obj: sp, life, max: life, mat, update: (e, k) => {
    sp.scale.setScalar(size * (0.35 + 0.65 * Math.min(1, (1 - k) * 6)));
    mat.opacity = Math.min(1, k * 2.5);
  } });
}

function along(m, from, to, width) {
  const a = new THREE.Vector3(from.x, from.y, from.z), b = new THREE.Vector3(to.x, to.y, to.z);
  const len = a.distanceTo(b) || 0.001;
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, b.sub(a).divideScalar(len));
  m.scale.set(width, len, width);
  return m;
}

function inkStreak(from, to, width, life, color = COLORS.ink) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
  const m = along(new THREE.Mesh(ctx.streakGeo, mat), from, to, width);
  m.renderOrder = 4;
  return addFx(m, life, (e, k) => {
    m.scale.x = m.scale.z = width * (0.3 + 0.7 * k);
    mat.opacity = Math.min(1, k * 2);
  });
}

export function spawnStreak(from, to, { fighter, width = 0.04, life = 0.25 } = {}) {
  return inkStreak(from, to, width * 1.8, life, fighter ? TEAM[team(fighter)] : COLORS.ink);
}

export function addOverlay(obj) {
  obj.traverse((o) => o.layers.set(FX_LAYER));
  ctx.scene.add(obj);
  return obj;
}

const frozen = { sprite: null, f: null };

function freezeTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.globalAlpha = 0.14;
  for (let y = 8; y < 376; y += 10) g.fillRect(14, y, 228, 2);
  g.globalAlpha = 1;
  const L = 64, W = 12;
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [256, 0, -1, 1], [0, 384, 1, -1], [256, 384, -1, -1]]) {
    g.fillRect(sx > 0 ? x : x - L, sy > 0 ? y : y - W, L, W);
    g.fillRect(sx > 0 ? x : x - W, sy > 0 ? y : y - L, W, L);
  }
  g.fillRect(190, 28, 14, 42);
  g.fillRect(214, 28, 14, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function setFrozen(f, on) {
  f?.rig?.root.traverse((o) => {
    const u = o.material?.userData?.uniforms?.uFreeze;
    if (u) u.value = on ? 1 : 0;
  });
  if (!on) {
    if (frozen.f === f) frozen.f = null;
    if (frozen.sprite && !frozen.f) frozen.sprite.visible = false;
    return;
  }
  frozen.sprite ??= addOverlay(new THREE.Sprite(new THREE.SpriteMaterial({ map: freezeTexture(), color: COLORS.ink, transparent: true, depthTest: false, depthWrite: false })));
  frozen.f = f;
  frozen.sprite.layers.set(WIDE_LAYER);
  frozen.sprite.renderOrder = 6;
  frozen.sprite.position.set(f.pos.x, f.pos.y + 0.95, f.pos.z);
  frozen.sprite.scale.set(1.5, 2.25, 1);
  frozen.sprite.visible = true;
}

for (const e of ['roundStart', 'comboEnd', 'ultimateEnd']) on(e, () => frozen.f && setFrozen(frozen.f, false));

export function flash(color = '#fff', strength = 1) {
  if (strength >= scr.flash) scr.flashColor.set(color === '#fff' ? color : HOT);
  scr.flash = Math.max(scr.flash, strength);
}

export function setLetterbox(on) {
  scr.barsOn = !!on;
}

export function setDim(amount) {
  scr.dimT = clamp(amount, 0, 1);
}
