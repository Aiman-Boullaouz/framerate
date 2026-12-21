import { on } from './core/events.js';
import { startRound } from './game.js';
import { initPracticeUI } from './ui/practice.js';

const REFILL = 2;
let G = null, saved = null;

export function enterPractice(game) {
  game.mode = 'practice';
  if (!G) {
    on('hit', ({ victim }) => {
      if (G.mode !== 'practice') return;
      if (victim.hp <= 0) victim.hp = 1;
      victim.mem.practice = { t: 0 };
    });
    initPracticeUI(game);
  }
  G = game;
  startRound(game, 'fight');
}

export function practiceRound(game) {
  const d = game.fighters[1], p = game.mode === 'practice';
  if (p === (d.tone === 'white')) return;
  if (p) saved = { name: d.name, controller: d.controller };
  if (p || d.controller === 'dummy') d.controller = p ? 'dummy' : saved.controller;
  if (p || d.name === 'DUMMY') d.name = p ? 'DUMMY' : saved.name;
  d.tone = p ? 'white' : undefined;
  d.rig.setTone(p ? 'white' : 'red');
}

export function updatePractice(game, dt) {
  for (const f of game.fighters) {
    if (!f.mem.combos.run) {
      for (const k in f.cooldowns) f.cooldowns[k] = 0;
      f.meter = 100;
    }
    const p = (f.mem.practice ??= { t: 0 });
    p.t += dt;
    if (p.t > REFILL && f.hp < f.maxHp && !f.locked) f.hp = f.maxHp;
  }
}
