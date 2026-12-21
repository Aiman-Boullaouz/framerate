import { emptyIntent } from '../core/input.js';
import { ARENA, FIGHTER } from '../core/config.js';
import { isTyping } from '../core/fighter.js';
import { on as listen } from '../core/events.js';
import { clamp } from '../core/math.js';
import { rng } from '../core/rng.js';

const MID = 2.4;
const LEVELS = {
  easy: { think: [0.8, 1.6], decide: 0.15, panic: 0.2, parry: 0.12, parryHit: 0.1, dodge: 0.15, punish: 0.2, gap: 0.6, type: 0.1, closed: 0.3, typer: 0.15, sweep: 0.15, overhand: 0.3, fumble: 0.3, blunder: 0.5, counter: 0.03, ult: 0.04, keyGap: [0.3, 0.5] },
  normal: { think: [0.35, 0.85], decide: 0.55, panic: 0.5, parry: 0.35, parryHit: 0.25, dodge: 0.3, punish: 0.7, gap: 0.3, type: 0.25, closed: 0.4, typer: 0.6, sweep: 0.6, overhand: 0.7, fumble: 0.08, blunder: 0.15, counter: 0.4, ult: 0.5, keyGap: [0.15, 0.25] },
  hard: { think: [0.2, 0.55], decide: 0.75, panic: 0.6, parry: 0.5, parryHit: 0.45, dodge: 0.4, punish: 0.9, gap: 0.22, type: 0.4, closed: 0.55, typer: 0.7, sweep: 0.8, overhand: 0.85, fumble: 0.03, blunder: 0.1, counter: 0.5, ult: 0.7, keyGap: [0.1, 0.17] },
};
let L = LEVELS.normal;
const REACH = 1.3;
const DANGER = 0.6;
const FAINT = 0.45;
const ULT_READ = 0.45;
const LEAD = [0.02, 0.2];
const HOLD = 0.8;
const CLOSE = 2;
const STILL = 0.6;
const CIRCLING = 2;
const TORNADO_CLOSE = 0.3;
const SWEEP_DIST = 1.3;
const PRESSED = 1.2;
const MIDS = ['flashStep', 'risingStar', 'phantomRush', 'echoPincer', 'ultimate', 'titleDrop'];
const KEYS = ['U', 'D', 'L', 'R'];
const TELL_RUSH = 0.5;
const EDGE = 1.8;
const LIM = ARENA.half - FIGHTER.radius;
const STUNNED = new Set(['hurt', 'launch', 'down', 'stagger', 'ko']);
const SOFT = new Set(['recover', 'fumble', 'hurt', 'stagger', 'down']);

const rand = (a, b) => a + rng() * (b - a);
const chance = (p) => rng() < p;
const pick = (a) => a[Math.floor(rng() * a.length)];

export function createCPU(self, foe) {
  function mem() {
    const m = self.mem.ai;
    if (m.side === undefined) {
      Object.assign(m, { mode: 'neutral', t: 0, hits: 0, think: 1, side: chance(0.5) ? 1 : -1, seen: null, gap: 0, parry: null, code: null, tell: 0 });
    }
    return m;
  }
  const on = (n, fn) => listen(n, (e) => self.controller === 'cpu' && fn(e));
  const setMode = (m, mode, t, hits = 0) => Object.assign(m, { mode, t, hits });
  const ready = (id) => self.moves.find((c) => c.id === id && (c.ult ? self.meter >= 100 : self.cooldowns[id] <= 0));

  function start(m, c) {
    let code = c.code;
    if (chance(L.fumble)) {
      const pre = code.slice(0, 1 + Math.floor(rng() * (code.length - 1)));
      const bad = KEYS.filter((k) => !self.moves.some((o) => [...pre, k].every((x, j) => o.code[j] === x)));
      if (bad.length) code = [...pre, pick(bad)];
    }
    Object.assign(m, { code, idx: 0, keyT: rand(...L.keyGap) });
  }

  on('swing', ({ fighter }) => {
    if (fighter === foe && foe.pos.distanceTo(self.pos) < CLOSE) mem().pressed = PRESSED;
  });
  on('comboEnd', ({ fighter, failed }) => {
    if (fighter === foe && failed && chance(L.punish)) setMode(mem(), 'attack', 1.5, 2);
  });
  on('whiff', ({ attacker }) => {
    if (attacker === foe && chance(L.punish)) setMode(mem(), 'attack', 1.5, 1 + Math.floor(rng() * 2));
  });
  on('parry', ({ parrier }) => {
    if (parrier === self) setMode(mem(), 'attack', 1.5, 2);
  });
  on('fumble', ({ fighter }) => {
    if (fighter !== foe || isTyping(self) || foe.pos.distanceTo(self.pos) > REACH + 0.4) return;
    const m = mem();
    setMode(m, 'attack', 0.4, 1);
    m.gap = 0;
    m.code = null;
  });
  for (const name of ['codeFail', 'codeClear']) {
    on(name, ({ fighter }) => {
      if (fighter === self) mem().code = null;
    });
  }

  function steer(m, f, x, z, out) {
    const px = self.pos.x, pz = self.pos.z, pl = Math.hypot(px, pz) || 1;
    const w = clamp(1 - (LIM - Math.max(Math.abs(px), Math.abs(pz))) / EDGE, 0, 1);
    if (w > 0 && (f.rx * px + f.rz * pz) * m.side > 0) {
      m.side *= -1;
      x = Math.abs(x) * m.side;
    }
    const wx = f.rx * x + f.fx * z - (px / pl) * w * 2;
    const wz = f.rz * x + f.fz * z - (pz / pl) * w * 2;
    const ix = wx * f.rx + wz * f.rz, iz = wx * f.fx + wz * f.fz, len = Math.max(1, Math.hypot(ix, iz));
    out.move.x = ix / len;
    out.move.z = iz / len;
  }

  const exposed = () => SOFT.has(foe.state) || Math.hypot(foe.vel.x, foe.vel.z) < STILL;

  function type(m, dt, out) {
    if (!m.code || (m.keyT -= dt) > 0) return;
    if (m.idx === m.code.length - 1 && !exposed() && (m.hold = (m.hold ?? 0) + dt) < HOLD) return;
    out.codeKeys.push(m.code[m.idx++]);
    m.keyT = rand(...L.keyGap);
    m.hold = 0;
    if (m.idx >= m.code.length) m.code = null;
  }

  function watch(m, f) {
    const p = foe.projection;
    if (p === m.proj) return;
    m.proj = p;
    if (!p?.items?.length) return void (m.roll = null);
    let s = null, reveal = 0;
    for (const it of p.items) {
      reveal = Math.max(reveal, it.reveal ?? p.reveal ?? 1);
      for (const k of it.plan.strikes) {
        if (Math.hypot(k.x - self.pos.x, k.z - self.pos.z) <= k.r + DANGER && (!s || k.t < s.t)) s = k;
      }
    }
    if (!s) return;
    m.roll ??= rng();
    const lat = (s.x - self.pos.x) * f.rx + (s.z - self.pos.z) * f.rz;
    const away = Math.abs(lat) > 0.1 ? -Math.sign(lat) : m.side;
    const fired = reveal >= 1 && p.items.length === 1;
    if (m.roll < L.decide * reveal * (p.faint ? FAINT : 1) * (p.items.some((it) => it.combo.ult) ? ULT_READ : 1)) {
      m.side = away;
      if (fired) m.parry = { t: Math.max(0, s.t - rand(...LEAD)), x: away, z: 0 };
      else setMode(m, 'wait', 0.6);
    } else if (fired && chance(L.panic)) m.parry = { t: s.t + rand(0.05, 0.2), x: away, z: 0 };
  }

  function choose(dist, lat) {
    if (mem().pressed > 0 && dist < CLOSE && chance(L.counter) && ready('counterFrame')) return ready('counterFrame');
    if (dist < SWEEP_DIST && (foe.state === 'recover' || isTyping(foe)) && chance(L.sweep) && ready('legSweep')) return ready('legSweep');
    if (dist < CLOSE && (exposed() || foe.state === 'stagger') && chance(L.type * 2) && ready('freezeFrame')) return ready('freezeFrame');
    if (dist < CLOSE && chance(TORNADO_CLOSE) && ready('tornadoKick')) return ready('tornadoKick');
    if ((lat > CIRCLING || foe.state === 'quickstep') && dist < 4 && chance(L.overhand) && ready('overhandDrop')) return ready('overhandDrop');
    if (dist < 1.8 || isTyping(foe)) return null;
    const mids = MIDS.map(ready).filter(Boolean);
    const ult = mids.find((c) => c.ult);
    if (mids.length && chance((ult ? L.ult : L.type) * (exposed() ? 1 : L.closed))) return ult ?? pick(mids);
  }

  function think(m, dist, lat) {
    m.think = rand(...L.think);
    const typing = m.code || isTyping(self);
    const c = !typing && !foe.attack && choose(dist, lat);
    if (c) return start(m, c);
    if (foe.state === 'stagger') return setMode(m, 'attack', 1.5, 2);
    const r = rng();
    if (r < 0.4 && !typing) setMode(m, 'attack', 1.5, 1 + Math.floor(rng() * 3));
    else if (r < 0.55) setMode(m, 'back', rand(0.25, 0.5));
    else if (r < 0.65) setMode(m, 'step', 0);
    else m.side *= -1;
  }

  function react(m, dist) {
    if (!foe.attack || foe.attack === m.seen || dist > 2.4) return;
    m.seen = foe.attack;
    if (chance(L.parry)) m.parry = { t: chance(L.parryHit) ? 0 : rand(0.1, 0.25), x: 0, z: 1 };
    else if (chance(L.dodge)) setMode(m, 'step', 0);
  }

  return {
    update(dt, game) {
      const m = mem();
      const out = emptyIntent();
      const dx = foe.pos.x - self.pos.x, dz = foe.pos.z - self.pos.z, dist = Math.hypot(dx, dz) || 1e-3;
      const f = { fx: dx / dist, fz: dz / dist, rx: -dz / dist, rz: dx / dist };
      watch(m, f);
      if (self.locked || self.ko || foe.ko || STUNNED.has(self.state)) {
        setMode(m, 'neutral', 0);
        m.parry = null;
        return out;
      }
      m.t -= dt;
      m.gap -= dt;
      m.pressed = (m.pressed ?? 0) - dt;
      if (foe.countering && m.stance !== foe.projection) {
        m.stance = foe.projection;
        m.blunder = chance(L.blunder);
      }
      if (foe.countering && !m.blunder) {
        m.code = null;
        m.parry = null;
        setMode(m, 'wait', 0.2);
      }
      type(m, dt, out);

      if (!isTyping(foe)) m.tell = 0;
      else if (m.tell < foe.code.buf.length) {
        m.tell = foe.code.buf.length;
        const free = !m.code && !isTyping(self);
        if (free && dist < CLOSE && ready('tornadoKick') && chance(L.typer)) start(m, ready('tornadoKick'));
        else if (free && dist < SWEEP_DIST && ready('legSweep') && chance(L.sweep)) start(m, ready('legSweep'));
        else if (m.tell === 2) setMode(m, chance(TELL_RUSH) && free ? 'attack' : 'wait', 1.5, 2);
      }

      if (!m.parry) react(m, dist);
      if (m.parry && (m.parry.t -= dt) <= 0) {
        out.quickstep = true;
        out.move.x = m.parry.x;
        out.move.z = m.parry.z;
        m.parry = null;
        return out;
      }

      switch (m.mode) {
        case 'attack':
          if (dist > REACH) out.move.z = 1;
          else if (m.gap <= 0 && !isTyping(self)) {
            out.jab = true;
            m.hits--;
            m.gap = L.gap;
          }
          if (m.hits <= 0 || m.t <= 0) setMode(m, 'neutral', 0);
          return out;
        case 'back':
          steer(m, f, m.side * 0.5, -1, out);
          if (m.t <= 0) m.mode = 'neutral';
          return out;
        case 'wait':
          steer(m, f, m.side * 0.8, clamp((dist - MID - 0.8) * 1.5, -1, 1), out);
          if (m.t <= 0) m.mode = 'neutral';
          return out;
        case 'step':
          steer(m, f, m.side, 0, out);
          out.quickstep = true;
          m.mode = 'neutral';
          return out;
      }

      m.think -= dt;
      if (m.think <= 0) think(m, dist, Math.abs(foe.vel.x * f.rx + foe.vel.z * f.rz));
      if (chance(dt * 0.4)) m.side *= -1;
      steer(m, f, m.side * 0.7, clamp((dist - MID) * 1.5, -1, 1), out);
      return out;
    },
  };
}

export function setDifficulty(level) {
  L = LEVELS[level] ?? LEVELS.normal;
}
