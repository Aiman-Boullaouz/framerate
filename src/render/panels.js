import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { COLORS } from '../core/config.js';
import { on } from '../core/events.js';
import { time } from '../core/time.js';

const MAX = 4;
const EDGES = 6;
const SCALE = 0.5;
const GUTTER = 14;
const BORDER = 5;
const STAGGER = 0.05;
const SLAM = 0.09;

const FRAG = `
uniform sampler2D t0, t1, t2, t3;
uniform vec3 uE[${MAX * EDGES}];
uniform vec2 uC[${MAX}];
uniform vec4 uShow;
uniform float uGut, uBorder, uMin;
uniform vec3 uInk, uPaper;
varying vec2 vUv;
float sd(int k, vec2 p) {
  float d = -1e5;
  for (int j = 0; j < ${EDGES}; j++) { vec3 e = uE[k * ${EDGES} + j]; d = max(d, dot(e.xy, p) - e.z); }
  return d + uGut + (1. - uShow[k]) * uMin;
}
#define PANEL(k, T) { float d = sd(k, gl_FragCoord.xy); if (d < 1.) { vec3 s = mix(texture2D(T, clamp(vUv - uC[k], 0., 1.)).rgb, uInk, smoothstep(-uBorder - 1., -uBorder, d)); c = mix(s, c, smoothstep(-1., 0., d)); } }
void main() {
  vec3 c = uPaper;
  PANEL(0, t0) PANEL(1, t1) PANEL(2, t2) PANEL(3, t3)
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

const ink = new THREE.Color(COLORS.ink), paper = new THREE.Color(COLORS.paper);
const uniforms = {
  t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null },
  uE: { value: Array.from({ length: MAX * EDGES }, () => new THREE.Vector3()) },
  uC: { value: Array.from({ length: MAX }, () => new THREE.Vector2()) },
  uShow: { value: new THREE.Vector4() },
  uGut: { value: 0 }, uBorder: { value: 0 }, uMin: { value: 0 },
  uInk: { value: ink }, uPaper: { value: paper },
};
let quad = null;
const targets = [], cams = [];
const size = new THREE.Vector2();
let cur = null, start = 0, slam = 0;

export const panelsActive = () => !!cur && time.now - start < cur.duration;

export function showPanels(layout) {
  cur = { duration: Infinity, ...layout, panels: layout.panels.slice(0, MAX) };
  start = time.now;
  slam = time.real;
}

export function clearPanels() {
  cur = null;
}

const A = [[0, 0], [0.62, 0], [0.38, 1], [0, 1]], B = [[0.62, 0], [1, 0], [1, 1], [0.38, 1]];
const B1 = [[0.62, 0], [1, 0], [1, 0.42], [0.5, 0.5]], B2 = [[0.5, 0.5], [1, 0.42], [1, 1], [0.38, 1]];
const A1 = [[0, 0], [0.62, 0], [0.5, 0.5], [0, 0.58]], A2 = [[0, 0.58], [0.5, 0.5], [0.38, 1], [0, 1]];
const CRACK = [null, null, [A, B], [A, B1, B2], [A1, B1, B2, A2]];

export function crackPanels(cams, n) {
  n = Math.min(n, MAX, cams.length);
  const had = panelsActive() ? cur.n ?? 0 : 0;
  if (n < 2 || n <= had) return;
  const keep = had ? start : time.now;
  showPanels({ n, from: had, panels: CRACK[n].map((poly, k) => ({ poly, cam: cams[k] })) });
  start = keep;
}

for (const e of ['roundStart', 'comboEnd', 'ultimateEnd']) on(e, clearPanels);

function pose(k, aspect, game) {
  const cam = cams[k] ??= new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  cam.aspect = aspect;
  cur.panels[k].cam(cam, game, time.now - start);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

export function drawPanels(renderView, renderer, game) {
  if (!panelsActive()) return;
  if (!renderer) return renderView(pose(0, innerWidth / innerHeight, game), null);
  quad ??= new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: FRAG,
  }));
  const { width: W, height: H } = renderer.getDrawingBufferSize(size);
  const pr = renderer.getPixelRatio();
  const t = time.real - slam, from = cur.from ?? 0;
  for (let k = 0; k < MAX; k++) {
    const p = cur.panels[k];
    edges(k, p?.poly, W, H);
    uniforms.uShow.value.setComponent(k, !p ? 0 : k < from ? 1 : Math.min(1, Math.max(0, (t - (k - from) * STAGGER) / SLAM)) ** 0.5);
    if (!p) continue;
    targets[k] ??= new THREE.WebGLRenderTarget(1, 1);
    targets[k].setSize(Math.ceil(W * SCALE), Math.ceil(H * SCALE));
    renderView(pose(k, W / H, game), targets[k]);
    uniforms[`t${k}`].value = targets[k].texture;
  }
  uniforms.uGut.value = GUTTER * 0.5 * pr;
  uniforms.uBorder.value = BORDER * pr;
  uniforms.uMin.value = Math.min(W, H) * 0.5;
  renderer.setRenderTarget(null);
  quad.render(renderer);
}

function edges(k, poly, W, H) {
  const E = uniforms.uE.value, o = k * EDGES;
  for (let j = 0; j < EDGES; j++) E[o + j].set(0, 0, poly ? 1e5 : -1e5);
  if (!poly) return;
  const pts = poly.map(([x, y]) => [x * W, (1 - y) * H]);
  let area = 0, cx = 0, cy = 0;
  pts.forEach(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    area += x * ny - nx * y;
    cx += x;
    cy += y;
  });
  if (area < 0) pts.reverse();
  uniforms.uC.value[k].set(cx / pts.length / W - 0.5, cy / pts.length / H - 0.5);
  pts.slice(0, EDGES).forEach(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (by - ay) / l, ny = -(bx - ax) / l;
    E[o + i].set(nx, ny, nx * ax + ny * ay);
  });
}

const _a = new THREE.Vector3();
const at = (o) => o.pos ?? o;

export const faceCam = (f, { yaw = 0.4, dist = 1.7, h = 1.5, look = 1.3, fov = 40, to } = {}) => (cam) => {
  const p = at(f), y = (f.facing ?? 0) + yaw, q = at(to ?? f);
  cam.fov = fov;
  cam.position.set(p.x + Math.sin(y) * dist, (p.y ?? 0) + h, p.z + Math.cos(y) * dist);
  cam.lookAt(_a.set(q.x, (q.y ?? 0) + look, q.z));
};

export const orbitCam = (c, { r = 4.5, h = 2, yaw = 0, spin = 0.6, look = 1.1, fov = 55 } = {}) => (cam, game, t) => {
  const p = at(c), y = yaw + spin * t;
  cam.fov = fov;
  cam.position.set(p.x + Math.sin(y) * r, h, p.z + Math.cos(y) * r);
  cam.lookAt(_a.set(p.x, look, p.z));
};
