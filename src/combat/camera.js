import * as THREE from 'three';
import { on } from '../core/events.js';
import { forwardOf, rightOf, yawTo, rand } from '../core/math.js';

const BACK = 3.0;
const SHOULDER = 1.4;
const HEIGHT = 2.0;
const FOLLOW = 6;
const SHAKE_PX = 0.007;

let cam = null;
let cinematic = null;
let cineT = 0;
let shakeAmp = 0;
let shakeRate = 7;
let snap = true;
let koYaw = null;
let cut = -1;
const pos = new THREE.Vector3();
const look = new THREE.Vector3();
const wantPos = new THREE.Vector3();
const wantLook = new THREE.Vector3();
const fw = new THREE.Vector3();
const rt = new THREE.Vector3();

on('roundStart', () => {
  snap = true;
  koYaw = null;
  shakeAmp = 0;
});

export function initCamera(camera) {
  cam = camera;
}

export function shake(strength, duration = 0.3) {
  shakeAmp = Math.min(40, shakeAmp + strength);
  shakeRate = Math.min(shakeRate, 2.1 / duration);
}

export function setCinematic(fn) {
  cinematic = fn;
  cineT = 0;
}

export function clearCinematic() {
  cinematic = null;
}

function followTarget(game) {
  if (game.phase === 'menu') {
    const s = game.titleCam;
    if (!s) return 4;
    wantPos.copy(s.pos);
    wantLook.copy(s.look);
    if (snap || s.cut !== cut) {
      cut = s.cut;
      pos.copy(wantPos);
      look.copy(wantLook);
      snap = false;
    }
    return 4;
  }
  const me = game.local ?? game.fighters[0], foe = game.fighters.find((f) => f !== me);
  const p = me.pos, c = foe.pos;
  if (game.phase === 'ko' && game.winner) {
    const loser = game.winner === me ? foe : me;
    koYaw ??= Math.atan2(pos.x - loser.pos.x, pos.z - loser.pos.z);
    const a = koYaw + game.phaseT * 0.35;
    wantPos.set(loser.pos.x + Math.sin(a) * 3.6, 1.3, loser.pos.z + Math.cos(a) * 3.6);
    wantLook.set(loser.pos.x, Math.max(0.5, loser.pos.y + 0.5), loser.pos.z);
    return 3;
  }
  const yaw = yawTo(p, c), gap = p.distanceTo(c);
  forwardOf(yaw, fw);
  rightOf(yaw, rt);
  wantPos.copy(p).addScaledVector(fw, -(BACK + gap * 0.25)).addScaledVector(rt, SHOULDER);
  wantPos.y = HEIGHT + p.y * 0.5;
  wantLook.lerpVectors(p, c, 0.65);
  wantLook.y = 1.1 + Math.max(p.y, c.y) * 0.4;
  return game.phase === 'intro' ? 2.5 : FOLLOW;
}

export function updateCamera(dt, game) {
  if (cinematic) {
    cineT += dt;
    cinematic(cam, dt, cineT, game);
    pos.copy(cam.position);
    cam.getWorldDirection(fw);
    look.copy(pos).addScaledVector(fw, 4);
  } else {
    const rate = followTarget(game);
    if (snap) {
      pos.copy(wantPos).add(fw.set(0, 2.5, 0)).addScaledVector(rt, 2);
      look.copy(wantLook);
      snap = false;
    }
    const k = 1 - Math.exp(-rate * dt);
    pos.lerp(wantPos, k);
    look.lerp(wantLook, 1 - Math.exp(-rate * 1.5 * dt));
    cam.position.copy(pos);
    cam.lookAt(look);
  }
  shakeAmp *= Math.exp(-shakeRate * dt);
  if (shakeAmp < 0.3) {
    shakeAmp = 0;
    shakeRate = 7;
  }
  if (shakeAmp > 0) {
    const a = shakeAmp * SHAKE_PX;
    cam.translateX(rand(-a, a));
    cam.translateY(rand(-a, a));
    cam.rotateZ(rand(-a, a) * 0.15);
  }
}
