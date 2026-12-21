import * as THREE from 'three';
import { ARENA, FIGHTER } from '../core/config.js';
import { emit } from '../core/events.js';
import { isFree, isTyping, foeOf } from '../core/fighter.js';
import { angleDiff, clamp, forwardOf, rightOf, yawTo } from '../core/math.js';
import { hitstop, slowmo } from '../core/time.js';
import { rng } from '../core/rng.js';
import { spawnAfterimage } from '../render/index.js';
import { CONTACT, KO_FALL } from '../fighter/poses.js';
import { shake } from './camera.js';

export const PARRY_WINDOW = 0.15;
const WALK = 3.2;
const ACCEL = 14;
const QS_SPEED = 10;
const QS_TIME = 0.18;
const DODGE_RECOVERY = 0.2;
export const FUMBLE_TIME = 0.25;
const FUMBLE_SLOW = 0.4;
const STUN = 1.2;
const STAGGER = 0.95 * STUN;
const GETUP = 0.3;
const FALL_SLIDE = 0.85;
const PARRY_METER = 15;
const GRAVITY = 23;
const GHOST_SPEED = 6;
const BUFFER = 0.25;
const MIN_GAP = FIGHTER.radius * 2;
const JAB = { s: 0.115, a: 0.08, r: 0.155, strike: 0.05, hold: 0.03, dmg: 1, meter: 4, range: 1.4, cone: 0.26, lunge: 1.2, kb: 1.1, stun: 0.22, stop: 50, shake: 3 };
const ANIMS = ['jab', 'cross', 'hook', 'kick', 'elbow', 'knee'];
const CHAMBER = { kick: 0.2 };
const CIRCLE = new Set(['idle', 'walk', 'quickstep', 'recover', 'fumble']);

const fw = new THREE.Vector3();
const rt = new THREE.Vector3();
const off = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function setState(f, s) {
  if (f.state !== s) {
    f.state = s;
    f.stateT = 0;
  }
}

function moveVec(f, x, z, speed, out) {
  forwardOf(f.facing, fw);
  rightOf(f.facing, rt);
  return out.set(0, 0, 0).addScaledVector(fw, z * speed).addScaledVector(rt, x * speed);
}

function startJab(f) {
  setState(f, 'jab');
  const m = f.mem.combat;
  const last = ANIMS.indexOf(m.anim);
  let i = Math.floor(rng() * (last < 0 ? ANIMS.length : ANIMS.length - 1));
  if (last >= 0 && i >= last) i++;
  const anim = (m.anim = ANIMS[i]);
  f.attack = { kind: 'jab', anim, t: 0, hitDone: false };
  f.vel.copy(forwardOf(f.facing, fw)).multiplyScalar(JAB.lunge);
  emit('swing', { fighter: f, kind: 'jab' });
}

function control(f, foe, m, dt) {
  const i = f.intent;
  if (m.buf > 0) m.buf -= dt;
  if (f.state === 'recover' && f.stateT >= (m.recoverT ?? DODGE_RECOVERY)) setState(f, 'idle');
  if (f.state === 'fumble' && f.stateT >= FUMBLE_TIME) setState(f, 'idle');
  const recover = f.state === 'recover' || f.state === 'fumble';
  if (!recover && !isFree(f)) return;
  const yaw = yawTo(f.pos, foe.pos);
  f.vel.applyAxisAngle(UP, angleDiff(f.facing, yaw));
  f.facing = yaw;
  if (!recover) {
    if (i.quickstep) {
      const x = i.move.x, z = i.move.z, len = Math.hypot(x, z);
      m.qsDir = len > 0.1 ? { x: x / len, z: z / len } : { x: 0, z: -1 };
      (m.qsFrom ??= new THREE.Vector3()).copy(f.pos);
      m.recoverT = DODGE_RECOVERY;
      m.rooted = false;
      setState(f, 'quickstep');
      emit('quickstep', { fighter: f, dir: { ...m.qsDir } });
      return;
    }
    if (m.buf > 0) {
      m.buf = 0;
      startJab(f);
      return;
    }
    setState(f, i.move.x || i.move.z ? 'walk' : 'idle');
  }
  const speed = f.state === 'fumble' ? WALK * FUMBLE_SLOW : f.state === 'recover' && m.rooted ? 0 : WALK;
  moveVec(f, i.move.x, i.move.z, speed, off);
  const k = 1 - Math.exp(-ACCEL * dt);
  f.vel.x += (off.x - f.vel.x) * k;
  f.vel.z += (off.z - f.vel.z) * k;
}

function attackStep(f, foe, dt) {
  const a = f.attack, d = JAB;
  a.t += dt;
  const dist = Math.hypot(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z);
  const ang = Math.abs(angleDiff(f.facing, yawTo(f.pos, foe.pos)));
  if (!a.hitDone && a.t >= d.s && a.t < d.s + d.a) {
    if (dist <= d.range && ang <= d.cone && foe.pos.y < 1.2 && (!foe.locked || foe.countering) && !foe.hidden && !foe.ko) {
      a.hitDone = true;
      applyHit(f, foe, { dmg: d.dmg, kind: 'jab', knockback: d.kb, stun: d.stun, hitstopMs: d.stop, shake: d.shake, parryable: true });
    }
  }
  if (!a.hitDone && a.t >= d.s + d.a) {
    a.hitDone = true;
    emit('whiff', { attacker: f, victim: foe, kind: a.kind, dodged: dist <= d.range + 0.4 && ang > d.cone });
  }
  if (f.attack && a.t >= d.s + d.a + d.r) {
    f.attack = null;
    setState(f, 'idle');
  }
}

function physics(f, foe, dt) {
  const air = f.pos.y > 0 || f.vel.y > 0;
  const circle = CIRCLE.has(f.state);
  if (f.state === 'quickstep') moveVec(f, f.mem.combat.qsDir.x, f.mem.combat.qsDir.z, QS_SPEED, f.vel);
  if (air) f.vel.y -= GRAVITY * dt;
  else if (!circle) {
    const k = Math.exp(-7 * dt);
    f.vel.x *= k;
    f.vel.z *= k;
  }
  off.set(f.pos.x - foe.pos.x, 0, f.pos.z - foe.pos.z);
  const r = off.length();
  f.pos.addScaledVector(f.vel, dt);
  if (circle && r > MIN_GAP && !air) {
    const radial = (f.vel.x * off.x + f.vel.z * off.z) / r;
    off.set(f.pos.x - foe.pos.x, 0, f.pos.z - foe.pos.z).setLength(Math.max(MIN_GAP, r + radial * dt));
    f.pos.x = foe.pos.x + off.x;
    f.pos.z = foe.pos.z + off.z;
  }
  if (!air && (f.state === 'down' || f.state === 'ko')) {
    const m = f.mem.combat, k = f.state === 'down' ? clamp((1 - f.stun / GETUP - 0.4) / 0.35, 0, 1) : 0;
    const s = Math.min(1, ((f.stateT + dt) / KO_FALL) ** 2) - k * k * (3 - 2 * k);
    f.pos.addScaledVector(forwardOf(f.facing, fw), -FALL_SLIDE * (s - (m.slid ?? 0)));
    m.slid = s;
  }
  if (air && f.pos.y <= 0) {
    f.pos.y = 0;
    f.vel.set(f.vel.x * 0.4, 0, f.vel.z * 0.4);
    const hard = f.state === 'launch';
    if (hard) {
      shake(f.ko ? 10 : 6);
      f.mem.combat.slid = 0;
      if (f.ko) setState(f, 'ko');
      else {
        setState(f, 'down');
        f.stun = 0.45 * STUN;
      }
    }
    emit('land', { fighter: f, hard, pos: f.pos.clone() });
  }
}

function writePose(f, game) {
  const p = f.pose, i = f.intent;
  p.amount = 1;
  const rooted = f.state === 'recover' && f.mem.combat.rooted;
  const st = f.state === 'recover' && !rooted ? (i.move.x || i.move.z ? 'walk' : 'idle') : f.state;
  switch (st) {
    case 'walk':
      if (Math.abs(i.move.x) > Math.abs(i.move.z)) {
        p.name = 'sidestep';
        p.amount = i.move.x;
      } else {
        p.name = 'walk';
        p.amount = i.move.z;
      }
      break;
    case 'quickstep': {
      const d = f.mem.combat.qsDir;
      const k = Math.min(1, f.stateT / QS_TIME);
      p.name = Math.abs(d.x) > Math.abs(d.z) ? 'sideroll' : d.z > 0 ? 'roll' : 'flip';
      p.amount = p.name === 'sideroll' ? Math.sign(d.x) * k : k;
      break;
    }
    case 'jab': {
      const d = JAB, t = f.attack ? f.attack.t : 1;
      p.name = f.mem.combat.anim ?? 'jab';
      const c = CONTACT[p.name] ?? 1, c0 = CHAMBER[p.name] ?? 0;
      if (t < d.s) {
        const k = clamp(1 - (d.s - t) / d.strike, 0, 1);
        p.amount = c0 + (c - c0) * k;
        p.snap = k > 0;
      } else if (c < 1 || t < d.s + (f.attack?.hitDone ? d.hold : d.a)) {
        p.amount = c + (1 - c) * clamp((t - d.s) / (d.a + d.r), 0, 1);
        p.snap = true;
      } else p.name = 'idle';
      break;
    }
    case 'fumble':
      p.name = 'stumble';
      p.amount = clamp(1 - f.stateT / FUMBLE_TIME, 0, 1);
      break;
    case 'recover':
      p.name = 'stumble';
      p.amount = clamp(1 - f.stateT / f.mem.combat.recoverT, 0, 1);
      break;
    case 'down': {
      const g = clamp(1 - f.stun / GETUP, 0, 1);
      p.name = g > 0 ? 'getup' : 'ko';
      p.amount = g;
      break;
    }
    case 'hurt':
      p.name = 'hurt';
      p.amount = Math.exp(-Math.max(0, f.stateT - 0.05) * 7);
      break;
    case 'stagger':
      p.name = 'stumble';
      p.amount = clamp(1.5 * f.stun / STAGGER, 0, 1);
      break;
    default:
      p.name = st;
  }
  if (game.phase === 'ko' && !f.ko && isFree(f)) p.name = 'uppercut';
}

function clampRing(f) {
  const lim = ARENA.half - FIGHTER.radius;
  for (const ax of ['x', 'z']) {
    if (Math.abs(f.pos[ax]) <= lim) continue;
    f.pos[ax] = clamp(f.pos[ax], -lim, lim);
    if (Math.abs(f.vel[ax]) > 4.5 && !CIRCLE.has(f.state)) {
      f.vel[ax] *= -0.35;
      shake(5);
    } else f.vel[ax] = 0;
  }
}

export function updateCombat(dt, game) {
  for (const f of game.fighters) {
    f.flash = Math.max(0, f.flash - dt);
    if (f.locked) continue;
    const foe = foeOf(game, f), m = f.mem.combat;
    if (f.intent.jab) {
      if (isTyping(f)) emit('punchBlocked', { fighter: f });
      else if (f.state !== 'fumble') m.buf = BUFFER;
    }
    if (dt === 0) continue;
    m.ghostT ??= 0;
    if (m.vuln && !f.locked) {
      if (isFree(f)) {
        setState(f, 'recover');
        f.stateT = 0;
        f.vel.set(0, 0, 0);
        m.recoverT = m.vuln;
        m.rooted = true;
      }
      m.vuln = 0;
    }
    if (f.state === 'fumble') f.attack = null;
    f.stateT += dt;
    if (f.state === 'special') setState(f, 'idle');
    if (!f.ko) control(f, foe, m, dt);
    if (f.state === 'quickstep') f.facing = yawTo(f.pos, foe.pos);
    if (f.state === 'quickstep' && f.stateT >= QS_TIME) setState(f, 'recover');
    if (f.state === 'jab' && f.attack) attackStep(f, foe, dt);
    if (f.state === 'hurt' || f.state === 'down' || f.state === 'stagger') {
      if (f.state === 'hurt') f.facing = yawTo(f.pos, foe.pos);
      f.stun -= dt;
      if (f.stun <= 0 && f.pos.y <= 0) setState(f, 'idle');
    }
    physics(f, foe, dt);
    m.ghostT -= dt;
    if (!f.hidden && f.rig && f.vel.length() > GHOST_SPEED && m.ghostT <= 0) {
      m.ghostT = 0.03;
      spawnAfterimage(f.rig.snapshot(), { fighter: f, life: 0.28, opacity: 0.45 });
    }
    writePose(f, game);
  }
  const [a, b] = game.fighters;
  if (dt > 0 && !a.locked && !b.locked && !a.hidden && !b.hidden && a.pos.y < 0.5 && b.pos.y < 0.5) {
    off.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z);
    const d = off.length();
    if (d < MIN_GAP) {
      if (d < 1e-4) off.set(0, 0, 1);
      off.setLength((MIN_GAP - d) / 2);
      a.pos.sub(off);
      b.pos.add(off);
    }
  }
  for (const f of game.fighters) if (!f.locked) clampRing(f);
}

export function vulnerable(f, t) {
  f.mem.combat.vuln = t;
}

export function applyHit(attacker, victim, opts = {}) {
  if (victim.ko) return 'ignored';
  if (victim.countering) {
    victim.countering = false;
    attacker.attack = null;
    attacker.state = 'stagger';
    attacker.stateT = 0;
    attacker.stun = STAGGER;
    emit('counter', { counterer: victim, attacker, pos: victim.pos.clone().setY(victim.pos.y + FIGHTER.chestY) });
    return 'countered';
  }
  if (opts.parryable && victim.state === 'quickstep' && victim.stateT <= PARRY_WINDOW) {
    const from = victim.mem.combat.qsFrom ?? victim.pos;
    attacker.attack = null;
    attacker.state = 'stagger';
    attacker.stateT = 0;
    attacker.stun = STAGGER;
    victim.meter = Math.min(100, victim.meter + PARRY_METER);
    slowmo(0.25, 0.3);
    if (victim.rig) {
      const ghost = victim.rig.snapshot();
      ghost.position.copy(from);
      spawnAfterimage(ghost, { fighter: victim, life: 0.6, opacity: 0.7 });
    }
    emit('parry', { parrier: victim, attacker, pos: from.clone().setY(from.y + FIGHTER.chestY) });
    return 'parried';
  }
  const kind = opts.kind ?? 'combo';
  const dmg = opts.dmg ?? 0;
  const dir = new THREE.Vector3(victim.pos.x - attacker.pos.x, 0, victim.pos.z - attacker.pos.z);
  if (dir.lengthSq() < 1e-6) forwardOf(attacker.facing, dir);
  dir.normalize();
  const pos = victim.pos.clone().addScaledVector(dir, -0.25);
  pos.y += FIGHTER.chestY;
  victim.hp = Math.max(opts.noKO ? 1 : 0, victim.hp - dmg);
  if (!opts.noMeter) {
    const md = kind === 'jab' ? JAB.meter : dmg;
    attacker.meter = Math.min(100, attacker.meter + md * 1.6);
    victim.meter = Math.min(100, victim.meter + md);
  }
  if (victim.rig && (opts.heavy || dmg >= 10)) spawnAfterimage(victim.rig.snapshot(), { fighter: victim, life: 0.4, opacity: 0.55 });
  victim.flash = 0.1;
  victim.attack = null;
  victim.stun = (opts.stun ?? 0.3) * STUN;
  victim.stateT = 0;
  victim.state = opts.launch ? 'launch' : 'hurt';
  victim.vel.copy(dir).multiplyScalar(opts.knockback ?? 1);
  if (opts.launch) {
    victim.vel.y = opts.launch;
    victim.pos.y = Math.max(victim.pos.y, 0.01);
  }
  const heavy = !!opts.heavy;
  emit('hit', { attacker, victim, kind, dmg, pos, strength: heavy ? 1 : clamp(dmg / 12, 0.25, 0.75), heavy, launch: !!opts.launch, color: opts.color ?? attacker.color });
  hitstop(opts.hitstopMs ?? Math.min(160, 40 + dmg * 6));
  shake(opts.shake ?? 2 + dmg * 0.4);
  if (victim.hp <= 0) {
    victim.ko = true;
    victim.state = 'launch';
    victim.vel.copy(dir).multiplyScalar(6);
    victim.vel.y = 8.5;
    victim.pos.y = Math.max(victim.pos.y, 0.01);
    slowmo(0.2, 1.8);
    shake(18);
    emit('ko', { winner: attacker, loser: victim, pos: pos.clone() });
  }
  return 'hit';
}
