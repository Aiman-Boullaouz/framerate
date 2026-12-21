import * as THREE from 'three';

const TEAM = {
  blue: { body: '#3f6fd8', ink: '#0d1631', ghost: '#86a6ea', ghostInk: '#1b2f66' },
  red: { body: '#d8463c', ink: '#2c0b09', ghost: '#eb948b', ghostInk: '#5e1a15' },
  white: { body: '#e4e2dc', ink: '#141414', ghost: '#cfcdc8', ghostInk: '#2a2a2a' },
};
const team = (tone) => TEAM[tone] ?? TEAM[/red|grey|cpu|p2/.test(tone) ? 'red' : 'blue'];

const ramp = (() => {
  const n = 64, data = new Uint8Array(n);
  const s = (t, e) => Math.min(1, Math.max(0, (t - e) / 0.08 + 0.5));
  for (let i = 0; i < n; i++) { const t = i / (n - 1); data[i] = 255 * (0.55 + 0.25 * s(t, 0.42) + 0.2 * s(t, 0.7)); }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
})();

const LINE = /* glsl */`
varying vec3 vBind;
uniform vec3 uInk;
float fgL(float f, float w) { return 1.0 - smoothstep(w - 0.75, w + 0.75, abs(f) / max(fwidth(f), 1e-5)); }
float fgIn(float x, float a, float b) { return step(a, x) * step(x, b); }
`;

const DECL = LINE + /* glsl */`
uniform float uTime, uRough, uLine, uFreeze;
float fgH(float n) { return fract(sin(n) * 43758.5453); }
float fgP(float x, float k, float w) { float s = x / k; return 1.0 - smoothstep(w - 0.75, w + 0.75, abs(fract(s + 0.5) - 0.5) / max(fwidth(s), 1e-5)); }
float fgGuides(vec3 p, float w, float o) {
  float ax = abs(p.x), y = p.y, fr = step(0.0, p.z);
  float hd = step(1.565, y);
  float arm = step(0.178 - o, ax) * fgIn(y, 0.7, 1.39 + o);
  float tor = step(ax, 0.17 + o) * fgIn(y, 0.82 - o, 1.48) * (1.0 - arm);
  float leg = step(y, 0.86 + o) * step(ax, 0.2) * (1.0 - arm);
  float m = fgL(p.x, w) * step(0.83 - o, y) * (1.0 - arm);
  m = max(m, fgL(y - 1.69, w) * hd * fr);
  m = max(m, fgL(length(p.yz - vec2(1.69, -0.005)) - 0.045, w) * step(0.05, ax) * hd);
  m = max(m, fgL(y - 1.43, w) * tor * fr);
  m = max(m, fgL(y - 1.16 - 0.1 * (1.0 - ax * ax / 0.0196), w) * step(ax, 0.14 + o) * fgIn(y, 1.1, 1.3) * fr);
  m = max(m, fgL(y - 0.99, w) * tor);
  m = max(m, fgL(y - 0.84 - ax, w) * fr * step(ax, 0.15 + o) * fgIn(y, 0.82, 1.0));
  m = max(m, fgL(length(vec2(ax, y) - vec2(0.2, 1.41)) - 0.05, w) * step(1.3, y) * step(0.12, ax));
  m = max(m, fgL(length(vec2(ax, y) - vec2(0.235, 1.13)) - 0.033, w) * arm);
  m = max(m, fgL(y - 0.89, w) * arm);
  m = max(m, fgL(ax - 0.2 - 0.123 * (1.415 - y), w) * arm * fr * fgIn(y, 0.89, 1.36));
  m = max(m, fgL(length(vec2(ax, y) - vec2(0.1, 0.92)) - 0.05, w) * fr * fgIn(y, 0.84, 1.0));
  m = max(m, fgL(length(vec2(ax, y) - vec2(0.1, 0.5)) - 0.04, w) * leg);
  m = max(m, fgL(ax - 0.1, w) * leg * fr * fgIn(y, 0.12 - o, 0.84));
  m = max(m, fgL(y - 0.1, w) * leg);
  float n = fgP(y - 1.0, 0.1, w * 0.6) * tor * fgIn(y, 1.03, 1.4);
  n = max(n, fgP(y - 1.13, 0.08, w * 0.6) * arm * step(0.92, y));
  n = max(n, fgP(y - 0.1, 0.12, w * 0.6) * leg * fgIn(y, 0.15, 0.82));
  n = max(n, fgL(y - 1.5, w * 0.6) * step(ax, 0.07) * fgIn(y, 1.45, 1.56));
  return max(m, 0.45 * n);
}
float fgInk() {
  float tq = floor(uTime * 10.0);
  float rr = uRough * (1.0 - uFreeze);
  float o = 0.05 * rr;
  vec3 j = vec3(fgH(tq), fgH(tq + 3.1), fgH(tq + 7.7)) - 0.5;
  vec3 p = vBind + rr * (0.014 * j + 0.006 * sin(vBind.yzx * 37.0 + tq));
  float w = uLine * (1.0 + 0.8 * rr + 0.6 * uFreeze);
  float ink = fgGuides(p, w, o);
  if (rr > 0.02) {
    vec3 q = vBind + rr * (-0.022 * j.zxy + 0.01 * sin(vBind.zxy * 29.0 - tq * 1.3));
    ink = max(ink, 0.8 * smoothstep(0.05, 0.5, rr) * fgGuides(q, w * 0.65, o * 1.6));
  }
  return ink;
}
`;

const GHOST = LINE + /* glsl */`
float fgGhost() {
  float ax = abs(vBind.x), y = vBind.y, arm = step(0.178, ax) * fgIn(y, 0.7, 1.39);
  float m = fgL(vBind.x, 1.0) * step(0.83, y) * (1.0 - arm);
  m = max(m, fgL(y - 1.69, 1.0) * step(1.565, y));
  m = max(m, fgL(y - 1.43, 1.0) * step(ax, 0.17));
  m = max(m, fgL(y - 0.99, 1.0) * step(ax, 0.17));
  m = max(m, fgL(y - 1.13, 1.0) * arm);
  return max(m, fgL(y - 0.5, 1.0) * step(ax, 0.2));
}
`;

const uTime = { value: 0 };

function inked(mat, ink, decl, expr, extra = {}, pre = '') {
  const uniforms = { uInk: { value: new THREE.Color(ink) }, ...extra };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vBind;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    shader.fragmentShader = decl + shader.fragmentShader
      .replace('#include <opaque_fragment>', `${pre}outgoingLight = mix(outgoingLight, uInk, ${expr});\n#include <opaque_fragment>`);
  };
  return mat;
}

export const createFigureMaterial = ({ tone = 'blue' } = {}) => {
  const c = team(tone);
  return inked(new THREE.MeshToonMaterial({ color: c.body, gradientMap: ramp }), c.ink, DECL, 'fgInk()',
    { uTime, uRough: { value: 0 }, uLine: { value: 0.85 }, uFreeze: { value: 0 } },
    'outgoingLight = mix(outgoingLight, vec3(0.62 + 0.45 * dot(outgoingLight, vec3(0.3, 0.59, 0.11))), uFreeze);\n');
};

export const createFigureGhostMaterial = ({ tone = 'blue', opacity = 0.5 } = {}) => {
  const c = team(tone);
  return inked(new THREE.MeshBasicMaterial({ color: c.ghost, transparent: true, opacity, depthWrite: false }), c.ghostInk, GHOST, '0.8 * fgGhost()');
};

export const setFigureTone = (mat, tone) => {
  const c = team(tone);
  mat.color.set(c.body);
  mat.userData.uniforms.uInk.value.set(c.ink);
};
