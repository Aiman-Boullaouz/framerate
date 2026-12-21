import { MOVES, setLoadout, randomLoadout } from './combos/loadout.js';
import { COLORS, FIGHTER } from './core/config.js';
import { on, emit } from './core/events.js';
import { createFighter, resetFighter } from './core/fighter.js';
import { emptyIntent } from './core/input.js';
import { time, tick, resetTime, SIM_DT } from './core/time.js';
import { createRig } from './fighter/rig.js';
import { updateCombat } from './combat/index.js';
import { clearCinematic } from './combat/camera.js';
import { initCombos, updateCombos } from './combos/index.js';
import { createCPU } from './ai/cpu.js';
import { practiceRound, updatePractice } from './practice.js';
import { stageTitle } from './titleShots.js';

const TITLE_SLOW = 0.12;

export function createGame(scene) {
  const half = FIGHTER.startGap / 2;
  const p1 = createFighter({ id: 'player', name: 'SCRIBBLE', color: COLORS.player, spawn: { x: 0, z: -half } });
  const p2 = createFighter({ id: 'cpu', name: 'SMUDGE', color: COLORS.cpu, spawn: { x: 0, z: half } });
  p1.controller = 'local';
  p2.controller = 'cpu';
  p2.brain = createCPU(p2, p1);
  const q = globalThis.location && new URLSearchParams(location.search);
  const menu = !!q && (q.get('test') !== '1' || q.has('title'));
  const game = { phase: menu ? 'menu' : 'intro', phaseT: 0, frame: 0, round: 0, winner: null, mode: 'cpu', paused: false, local: p1, fighters: [p1, p2] };

  for (const f of game.fighters) {
    f.moves = MOVES;
    f.rig = createRig({ variant: f.id });
    scene.add(f.rig.root);
  }
  initCombos(game);

  on('ko', ({ winner }) => {
    game.phase = 'ko';
    game.phaseT = 0;
    game.winner = winner;
  });
  on('rematch', () => {
    if (game.mode !== 'cpu' || game.phase !== 'ko' || game.phaseT <= 1) return;
    setLoadout(p2, randomLoadout());
    startRound(game);
  });
  return game;
}

export function startRound(game, phase = 'intro') {
  for (const f of game.fighters) resetFighter(f);
  resetTime();
  clearCinematic();
  game.round++;
  game.phase = phase;
  game.phaseT = 0;
  game.paused = false;
  game.winner = null;
  practiceRound(game);
  emit('roundStart', { round: game.round });
}

function syncRig(f, dt, calm) {
  const r = f.rig;
  r.calm = calm;
  r.root.position.copy(f.pos);
  r.root.rotation.set(f.tilt, f.facing, 0, 'YXZ');
  r.root.visible = !f.hidden;
  r.setPose(f.pose.name, f.pose.amount, f.pose.snap, f.pose.fade);
  f.pose.snap = f.pose.fade = false;
  r.setFlash(f.flash > 0 ? 1 : 0);
  r.update(calm ? dt * TITLE_SLOW : dt);
}

export function stepGame(game, step = SIM_DT, intents = []) {
  if (game.paused) return;
  tick(step);
  game.frame++;
  const dt = time.dt;
  game.phaseT += step;
  if (game.phase === 'intro' && game.phaseT > 1.3) {
    game.phase = 'fight';
    emit('fight');
  }
  const live = game.phase === 'fight';
  game.fighters.forEach((f, i) => {
    f.intent = !live ? emptyIntent() : f.controller === 'cpu' ? f.brain.update(dt, game) : intents[i] ?? emptyIntent();
  });
  if (game.phase === 'menu') stageTitle(game, dt);
  else {
    updateCombos(dt, game);
    updateCombat(dt, game);
    if (game.mode === 'practice') updatePractice(game, dt);
  }
  for (const f of game.fighters) syncRig(f, dt, game.phase === 'menu');
}
