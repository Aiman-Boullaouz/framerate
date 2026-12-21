import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FIGHTER } from '../core/config.js';
import { on } from '../core/events.js';
import { time } from '../core/time.js';
import { HOT } from './materials.js';

const RADIAL_COUNT = 90;
const PARALLEL_DENSITY = 140;
const SEED_FPS = 20;
const INVERT = { hit: 0.034, parry: 0.034, ko: 0.07 };
const BURST = { dur: 0.14, size: 0.16 };
const LINES = {
  blink: { dur: 0.28, k: 1 },
  quickstep: { dur: 0.22, k: 0.7 },
  comboStart: { dur: 0.4, k: 0.9 },
  ultimateStart: { dur: 0.6, k: 1 },
  parry: { dur: 0.3, k: 1 },
  hit: { dur: 0.2, k: 0.8 },
  ko: { dur: 0.6, k: 1 },
};

const FRAG = `
uniform sampler2D tDiffuse;
uniform vec2 uCenter, uDir, uHit;
uniform float uAspect, uLines, uPar, uInvert, uBurst, uSeed;
uniform vec3 uAccent;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float inv = step(.001, uInvert);
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(c, vec3(smoothstep(.15, .85, 1. - l)), inv);
  vec2 q = (vUv - uCenter) * vec2(uAspect, 1.);
  float lines = 0.;
  if (uLines > 0.) {
    float r = length(q);
    float s = atan(q.y, q.x) / 6.2831853 * ${RADIAL_COUNT}.;
    float id = floor(s), f = fract(s), fw = clamp(fwidth(s), 1e-4, .06);
    float r0 = mix(1.2, .2, uLines) + .25 * hash(vec2(id + 7., uSeed));
    float th = (.08 + .4 * pow(hash(vec2(id, uSeed)), 2.)) * clamp((r - r0) / .4, 0., 1.) * .5;
    float rad = step(.35, hash(vec2(id + 3., uSeed))) * (1. - smoothstep(th - fw, th + fw, abs(f - .5)));
    vec2 n = vec2(-uDir.y, uDir.x);
    float a = dot(q, n) * ${PARALLEL_DENSITY}.;
    float lid = floor(a);
    float along = -dot(q, uDir);
    float off = .06 + .5 * hash(vec2(lid + 11., uSeed));
    float len = (.15 + .6 * hash(vec2(lid, uSeed + 5.))) * uLines;
    float seg = step(off, along) * step(along, off + len);
    float pth = (.1 + .25 * hash(vec2(lid + 2., uSeed))) * clamp((along - off) / max(len, 1e-3), .3, 1.);
    float afw = fwidth(a);
    float par = step(.5, hash(vec2(lid + 3., uSeed))) * seg * (1. - smoothstep(pth - afw, pth + afw, abs(fract(a) - .5)));
    lines = mix(rad, par, uPar);
  }
  c = mix(c, vec3(inv), lines);
  if (uBurst > 0.) {
    vec2 h = (vUv - uHit) * vec2(uAspect, 1.);
    float s = atan(h.y, h.x) / 6.2831853 * 14.;
    float spike = 1. - abs(fract(s) - .5) * 2.;
    float R = ${BURST.size} * (.5 + .5 * uBurst) * (.3 + .7 * spike * (.4 + .6 * hash(vec2(floor(s), uSeed))));
    float rh = length(h);
    float m = step(rh, R);
    c = mix(c, uAccent, m);
    c = mix(c, vec3(1.), m * step(rh, R * .35 + .01));
  }
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

export const mangaPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uDir: { value: new THREE.Vector2(1, 0) },
    uHit: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: 1 },
    uLines: { value: 0 },
    uPar: { value: 0 },
    uInvert: { value: 0 },
    uBurst: { value: 0 },
    uSeed: { value: 0 },
    uAccent: { value: new THREE.Color(HOT) },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: FRAG,
});
mangaPass.enabled = false;

const st = { cam: null, lineT: 0, lineDur: 1, k: 0, at: new THREE.Vector3(), track: null, dir: new THREE.Vector3(), invert: 0, burstT: 0, hit: new THREE.Vector3() };
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

function chest(f, out) {
  return out.copy(f.pos).setY(f.pos.y + FIGHTER.chestY);
}

function lines(kind, at, track = null, dir = null) {
  const L = LINES[kind];
  st.lineT = st.lineDur = L.dur;
  st.k = L.k;
  st.at.copy(at);
  st.track = track;
  if (dir) st.dir.copy(dir).setY(0);
  else st.dir.set(0, 0, 0);
}

function impact(kind, pos, burst) {
  st.invert = Math.max(st.invert, INVERT[kind]);
  if (!burst) return;
  st.burstT = BURST.dur;
  st.hit.copy(pos);
}

function toUv(p, out) {
  _a.copy(p).project(st.cam);
  return out.set(_a.z > 1 ? 0.5 : _a.x * 0.5 + 0.5, _a.z > 1 ? 0.5 : _a.y * 0.5 + 0.5);
}

export function initMangaFx(renderer, scene, camera) {
  st.cam = camera;
  on('blink', ({ fighter, from, to }) => lines('blink', chest({ pos: to }, _b), fighter, _a.subVectors(to, from)));
  on('quickstep', ({ fighter, dir }) => lines('quickstep', chest(fighter, _b), fighter, _a.set(dir.x, 0, dir.z)));
  on('comboStart', ({ fighter, target }) => lines('comboStart', chest(fighter, _b), fighter, _a.subVectors(target.pos, fighter.pos)));
  on('ultimateStart', ({ fighter, target }) => lines('ultimateStart', chest(fighter, _b), fighter, _a.subVectors(target.pos, fighter.pos)));
  on('parry', ({ pos }) => {
    lines('parry', pos);
    impact('parry', pos, false);
  });
  on('hit', ({ pos, heavy }) => {
    if (!heavy) return;
    lines('hit', pos);
    impact('hit', pos, true);
  });
  on('ko', ({ pos }) => {
    _b.copy(pos).setY(pos.y + FIGHTER.chestY);
    lines('ko', _b);
    impact('ko', _b, true);
  });
  on('roundStart', () => {
    st.lineT = st.invert = st.burstT = 0;
  });
}

export function updateMangaFx() {
  if (!st.cam) return;
  const dt = time.rawDt;
  st.lineT = Math.max(0, st.lineT - dt);
  st.burstT = Math.max(0, st.burstT - dt);
  const u = mangaPass.uniforms;
  u.uInvert.value = st.invert;
  st.invert = Math.max(0, st.invert - dt);
  u.uAspect.value = st.cam.aspect;
  u.uSeed.value = Math.floor(time.real * SEED_FPS);
  const t = st.lineT / st.lineDur;
  u.uLines.value = st.k * t * (2 - t);
  u.uBurst.value = st.burstT / BURST.dur;
  if (st.track) chest(st.track, st.at);
  toUv(st.at, u.uCenter.value);
  if (st.dir.lengthSq() > 1e-6) {
    const c = u.uCenter.value, d = toUv(_b.copy(st.at).add(st.dir.normalize()), u.uDir.value);
    d.sub(c).multiply({ x: st.cam.aspect, y: 1 });
    const len = d.length();
    u.uPar.value = Math.min(1, len * 6);
    if (len > 1e-4) d.divideScalar(len);
  } else u.uPar.value = 0;
  if (st.burstT > 0) toUv(st.hit, u.uHit.value);
  mangaPass.enabled = u.uLines.value > 0 || u.uInvert.value > 0 || u.uBurst.value > 0;
}
