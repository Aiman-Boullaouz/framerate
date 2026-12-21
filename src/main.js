import { installTestHooks } from './core/testhooks.js';
import * as THREE from 'three';
import { createKeyboard } from './core/input.js';
import { time, SIM_DT } from './core/time.js';
import { encodeIntent, decodeIntent } from './net/intent.js';
import { initRender, resizeRender, renderFrame } from './render/index.js';
import { initCamera, updateCamera } from './combat/camera.js';
import { initUI, updateUI } from './ui/index.js';
import { initTitle, updateTitle } from './ui/title.js';
import { menu, pause, lobby, covered } from './ui/menu.js';
import * as net from './net/net.js';
import { createLockstep } from './net/lockstep.js';
import { seedRng } from './core/rng.js';
import { on } from './core/events.js';
import { initAudio } from './audio/index.js';
import { createGame, startRound, stepGame } from './game.js';
import { setLoadout, randomLoadout } from './combos/loadout.js';
import { setDifficulty } from './ai/cpu.js';
import { enterPractice } from './practice.js';

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

initRender(renderer, scene, camera);
initCamera(camera);
const game = createGame(scene);
initUI(game, camera);
initTitle();
initAudio(game);
pause.init(game);
const keyboard = createKeyboard(renderer.domElement);
menu.onPlayCPU = ({ difficulty = 'normal', loadout }) => {
  online(false);
  setDifficulty(difficulty);
  setLoadout(game.fighters[0], loadout);
  seedRng((Math.random() * 2 ** 32) >>> 0);
  setLoadout(game.fighters[1], randomLoadout());
  startRound(game);
};
menu.onPractice = () => {
  online(false);
  setLoadout(game.fighters[0], null);
  enterPractice(game);
};
pause.onQuit = () => {
  startRound(game, 'menu');
  menu.show();
};

const NAMES = game.fighters.map((f) => f.name);
let ls = null, match = null, outro = 0;

function online(on) {
  game.mode = on ? 'online' : 'cpu';
  game.netWaiting = false;
  if (on) return;
  ls = match = null;
  outro = 0;
  game.spectating = false;
  game.fighters.forEach((f, i) => {
    f.controller = i ? 'cpu' : 'local';
    f.name = NAMES[i];
  });
  game.local = game.fighters[0];
}

lobby.onMatch = (m, slot) => {
  online(true);
  match = m;
  outro = 0;
  pause.hide();
  game.spectating = slot == null;
  game.fighters.forEach((f, i) => {
    f.controller = i === slot ? 'local' : 'remote';
    setLoadout(f, m.loadouts[i]);
    f.name = lobby.room?.players.find((p) => p.id === [m.p1, m.p2][i])?.name ?? NAMES[i];
  });
  game.local = game.fighters[slot ?? 0];
  seedRng(m.seed);
  startRound(game, 'intro');
  game.frame = 0;
  ls = createLockstep({ game, slot, delay: m.delay, send: net.send, step: (i) => stepGame(game, SIM_DT, i) });
};
lobby.onMatchEnd = (m) => {
  if (match && game.phase !== 'ko') {
    game.winner = game.fighters[[match.p1, match.p2].indexOf(m.winner)] ?? null;
    game.phase = 'ko';
    game.phaseT = 1;
  }
  ls = match = null;
  game.netWaiting = false;
  outro = 2.5;
};
lobby.onExit = () => {
  if (game.mode !== 'online') return;
  online(false);
  pause.hide();
  startRound(game, 'menu');
};
net.on('input', (m) => ls?.onInput(m.f, m.s, m.b));
net.on('desync', (m) => console.warn('desync at frame', m.f));
on('ko', ({ winner }) => {
  if (match && !game.spectating) net.send({ t: 'result', match: match.id, winner: winner === game.fighters[0] ? match.p1 : match.p2 });
});
pause.onForfeit = () => {
  net.send({ t: 'forfeit' });
  net.send({ t: 'ready', on: false });
};

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  resizeRender(w, h);
}
addEventListener('resize', resize);
resize();

const advance = (dt) => {
  const intent = decodeIntent(encodeIntent(keyboard.poll()));
  stepGame(game, dt, game.mode === 'online' ? [] : [intent]);
};
const draw = (real = SIM_DT) => {
  time.rawDt = real;
  updateCamera(real, game);
  test?.aim?.(camera);
  if (!covered()) {
    updateTitle(real, game);
    renderFrame(game);
  }
  updateUI(real, game);
};
const test = installTestHooks({ game, advance, draw, renderer, camera, startRound });

let last = performance.now(), acc = 0;
function frame(now) {
  const real = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (!test?.paused) {
    const t0 = time.now;
    if (ls) {
      const intent = keyboard.poll();
      if (!game.spectating) ls.pushLocal(intent);
      ls.tick(real);
      game.netWaiting = ls.waiting;
    } else for (acc = Math.min(acc + real, SIM_DT * 4); acc >= SIM_DT; acc -= SIM_DT) advance(SIM_DT);
    if (outro > 0 && (outro -= real) <= 0) {
      startRound(game, 'menu');
      menu.show();
      lobby.show();
    }
    time.dt = time.now - t0;
    draw(real);
  }
  requestAnimationFrame(frame);
}

startRound(game, game.phase);
if (game.phase === 'menu') menu.show();
requestAnimationFrame(frame);
