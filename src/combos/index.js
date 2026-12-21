import { on, emit } from '../core/events.js';
import { isFree, foeOf } from '../core/fighter.js';
import { lerp } from '../core/math.js';
import { clearCinematic } from '../combat/camera.js';
import { setLetterbox, setDim } from '../render/index.js';
import { vulnerable } from '../combat/index.js';
import { release, clampRing, pose, strike } from './kit.js';
import { syncProjection, resetProjections } from './projection.js';
import { plan as overhandDrop } from './moves/overhandDrop.js';
import { plan as tornadoKick } from './moves/tornadoKick.js';
import { plan as flashStep } from './moves/flashStep.js';
import { plan as risingStar } from './moves/risingStar.js';
import { plan as phantomRush } from './moves/phantomRush.js';
import { plan as echoPincer } from './moves/echoPincer.js';
import { plan as ultimate } from './moves/ultimate.js';
import { plan as legSweep } from './moves/legSweep.js';
import { plan as counterFrame } from './moves/counterFrame.js';
import { plan as freezeFrame } from './moves/freezeFrame.js';
import { plan as titleDrop } from './moves/titleDrop.js';

export const PLANS = { overhandDrop, tornadoKick, flashStep, risingStar, phantomRush, echoPincer, ultimate, legSweep, counterFrame, freezeFrame, titleDrop };
const CODE_TIMEOUT = 1.5;
const FIRE_HOLD = 0.4;
const FAIL_RECOVER = 0.35;
const MISS_PLAY = 0.4;
const STUNNED = new Set(['hurt', 'down', 'stagger']);

export function initCombos(game) {
  on('counter', ({ counterer }) => {
    if (counterer.mem.combos.run) counterer.mem.combos.run.countered = true;
  });
  on('quickstep', ({ fighter }) => {
    for (const f of game.fighters) if (f.mem.combos.run?.b === fighter) f.mem.combos.run.dodged = true;
  });
  on('hit', ({ victim }) => {
    if (victim.code.buf.length) clearCode(victim, 'hit');
  });
  on('roundStart', () => {
    for (const f of game.fighters) f.projection = null;
    resetProjections();
    clearCinematic();
    setLetterbox(false);
    setDim(0);
  });
}

export function updateCombos(dt, game) {
  for (const f of game.fighters) {
    for (const k in f.cooldowns) f.cooldowns[k] = Math.max(0, f.cooldowns[k] - dt);
    const m = f.mem.combos;
    if (m.run) {
      if (f.ko) end(f);
      else step(f, dt);
    }
    if (f.code.buf.length) f.code.t += dt;
    if (m.hold) {
      if (canFire(f, game)) fire(f, m.hold, game);
      else if (f.code.t >= FIRE_HOLD) clearCode(f, 'dropped');
    } else if (f.code.buf.length && f.code.t >= CODE_TIMEOUT) clearCode(f, 'timeout');
    for (const key of f.intent.codeKeys) {
      if (f.ko || f.locked || f.state === 'fumble') break;
      const buf = [...f.code.buf, key];
      const cands = f.moves.filter((c) => ready(f, c) && buf.every((x, i) => c.code[i] === x));
      m.hold = null;
      f.code.t = 0;
      if (!cands.length) {
        f.code.buf = [];
        f.projection = null;
        emit('codeFail', { fighter: f, buffer: buf });
        if (f.state === 'idle' || f.state === 'walk') {
          f.state = 'fumble';
          f.stateT = 0;
          emit('fumble', { fighter: f });
        }
        break;
      }
      f.code.buf = buf;
      project(f, cands, foeOf(game, f));
      emit('codeKey', { fighter: f, key, index: buf.length - 1, buffer: [...buf] });
      const done = cands.find((c) => c.code.length === buf.length);
      if (!done) continue;
      if (canFire(f, game)) fire(f, done, game);
      else m.hold = done;
    }
  }
  for (const f of game.fighters) syncProjection(f);
}

const ready = (f, c) => (c.ult ? f.meter >= 100 : f.cooldowns[c.id] <= 0);
const canFire = (f, game) => isFree(f) && (!foeOf(game, f).mem.combos.run || foeOf(game, f).countering);

function project(a, cands, b) {
  const n = a.code.buf.length;
  a.projection = {
    items: cands.map((c) => ({ combo: c, plan: PLANS[c.id](a, b, c), reveal: n / c.code.length })),
    faint: cands.length > 1,
  };
}

function clearCode(f, reason) {
  f.code.buf = [];
  f.code.t = 0;
  f.mem.combos.hold = null;
  f.projection = null;
  emit('codeClear', { fighter: f, reason });
}

function fire(a, c, game) {
  const b = foeOf(game, a);
  a.code.buf = [];
  a.code.t = 0;
  a.mem.combos.hold = null;
  if (c.ult) a.meter = 0;
  else a.cooldowns[c.id] = c.cd;
  const plan = PLANS[c.id](a, b, c);
  for (const l of [plan.strikes, plan.cues]) l.sort((x, y) => x.t - y.t);
  a.projection = { items: [{ combo: c, plan, reveal: 1 }], faint: false, t: 0 };
  emit('codeFire', { fighter: a, combo: c });
  a.locked = true;
  a.countering = !!plan.counter;
  a.state = 'special';
  a.stateT = 0;
  a.attack = null;
  a.vel.set(0, 0, 0);
  const run = { a, b, c, plan, t: 0, landed: 0, struck: false, si: 0, ci: 0 };
  run.run = run;
  a.mem.combos.run = run;
  emit(c.ult ? 'ultimateStart' : 'comboStart', { fighter: a, target: b, combo: c });
  step(a, 0);
}

function step(a, dt) {
  const run = a.mem.combos.run;
  if (run.countered) {
    Object.assign(run, { plan: run.plan.counter(a, run.b, run.c), t: 0, si: 0, ci: 0, countered: false });
    a.projection = { items: [{ combo: run.c, plan: run.plan, reveal: 1 }], faint: false, t: 0 };
    dt = 0;
  }
  const { b, c, plan } = run;
  run.t += dt;
  a.projection.t = run.t;
  follow(a, plan.frames, run.t);
  for (;;) {
    const s = plan.strikes[run.si], q = plan.cues[run.ci];
    const st = s && s.t <= run.t ? s.t : Infinity, qt = q && q.t <= run.t ? q.t : Infinity;
    if (st === Infinity && qt === Infinity) break;
    if (st <= qt) {
      run.si++;
      if (b.hidden || Math.hypot(b.pos.x - s.x, b.pos.z - s.z) > s.r) {
        const dodged = !!run.dodged || b.hidden || b.state === 'quickstep';
        emit('whiff', { attacker: a, victim: b, kind: c.ult ? 'ultimate' : 'combo', dodged });
        if (!run.landed || (!b.locked && !STUNNED.has(b.state))) {
          run.miss = dodged ? 'failed' : 'missed';
          run.si = plan.strikes.length;
          run.ci = plan.cues.length;
          run.until = Math.min(plan.duration, run.t + MISS_PLAY);
        }
        continue;
      }
      const res = strike(a, b, c, s.opts);
      if (res === 'parried' || res === 'countered') return end(a, res);
      if (res !== 'hit') continue;
      run.landed++;
      s.onHit?.(run);
    } else {
      run.ci++;
      q.run(run);
    }
  }
  if (run.t >= (run.until ?? plan.duration)) end(a, run.miss ?? (plan.counter && 'failed'));
}

export function follow(a, frames, t) {
  let i = 0;
  while (i < frames.length - 1 && frames[i + 1].t <= t) i++;
  const f0 = frames[i], f1 = frames[i + 1] ?? f0;
  const k = f1 === f0 ? 0 : Math.min(1, Math.max(0, (t - f0.t) / (f1.t - f0.t)));
  a.pos.set(lerp(f0.x, f1.x, k), lerp(f0.y ?? 0, f1.y ?? 0, k), lerp(f0.z, f1.z, k));
  a.facing = lerp(f0.yaw, f1.yaw, k);
  a.hidden = !!f0.hidden;
  const amt = f0.amount ?? 1, fade = a.pose.name !== f0.pose;
  pose(a, f0.pose, f0.pose === f1.pose ? lerp(amt, f1.amount ?? 1, k) : amt);
  a.pose.fade ||= fade;
}

function end(a, why) {
  const { b, c, plan } = a.mem.combos.run;
  a.mem.combos.run = null;
  a.projection = null;
  Object.assign(a, { locked: false, hidden: false, tilt: 0, countering: false });
  a.pos.y = 0;
  a.vel.set(0, 0, 0);
  if (!a.ko && why !== 'parried' && why !== 'countered') {
    a.state = 'idle';
    a.stateT = 0;
    Object.assign(a.pose, { name: 'idle', amount: 1, snap: false, fade: true });
    if (why === 'failed') vulnerable(a, plan.recover ?? FAIL_RECOVER);
  }
  clampRing(a);
  if (!b.mem.combos.run) {
    if (b.locked) release(b);
    clearCinematic();
    setLetterbox(false);
    setDim(0);
  }
  emit(c.ult ? 'ultimateEnd' : 'comboEnd', { fighter: a, target: b, combo: c, ...(why && { [why]: true }) });
}
