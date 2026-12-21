import { register } from 'node:module';

const RENDER = `
const fx = globalThis.__fx = { ghosts: 0, sparks: 0, streaks: 0 };
const vec = (p) => { if (!p || !Number.isFinite(p.x + p.y + p.z)) throw new Error('bad vector'); };
export const initRender = () => {};
export const resizeRender = () => {};
export const renderFrame = () => {};
export function spawnAfterimage(s, o = {}) { if (!s || !s.isObject3D) throw new Error('bad snapshot'); fx.ghosts++; return { obj: s, life: o.life ?? 0.35 }; }
export function spawnHitSpark(p) { vec(p); fx.sparks++; }
export function spawnStreak(a, b) { vec(a); vec(b); fx.streaks++; }
export const flash = () => {};
export const setLetterbox = () => {};
export const setDim = () => {};
export const addOverlay = (o) => o;
`;
const UI = 'export const initUI = () => {}; export const updateUI = () => {};';
const url = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const HOOKS = `
const map = { '/src/render/index.js': ${JSON.stringify(url(RENDER))}, '/src/ui/index.js': ${JSON.stringify(url(UI))} };
export async function resolve(spec, ctx, next) {
  const r = await next(spec, ctx);
  for (const k in map) if (r.url.endsWith(k)) return { url: map[k], shortCircuit: true };
  return r;
}`;
register(url(HOOKS));

let seed = +(process.env.SEED ?? 12345);
const reseed = (n) => (seed = n);
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
globalThis.addEventListener = () => {};

const THREE = await import('three');
const { on, emit } = await import('../src/core/events.js');
const { emptyIntent } = await import('../src/core/input.js');
const { time } = await import('../src/core/time.js');
const { ARENA, FIGHTER } = await import('../src/core/config.js');
const { initCamera } = await import('../src/combat/camera.js');
const { createCPU } = await import('../src/ai/cpu.js');
const { PARRY_WINDOW } = await import('../src/combat/index.js');
const { initAudio } = await import('../src/audio/index.js');
const { createGame, startRound, stepGame } = await import('../src/game.js');

const DT = 1 / 60;
let fails = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) fails++;
};

const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 200);
initCamera(camera);
initAudio();
const game = createGame(new THREE.Scene());
const { player: P, cpu: C } = game;
const cpuBrain = game.brain;
const playerBrain = createCPU(P, C);

const counts = {};
let log = [];
for (const n of ['swing', 'hit', 'whiff', 'quickstep', 'land', 'ko', 'codeKey', 'codeFail', 'codeFire', 'codeClear', 'comboStart', 'comboEnd', 'ultimateStart', 'ultimateEnd', 'blink', 'charge', 'fight', 'roundStart', 'parry', 'punchBlocked']) {
  on(n, (p) => {
    counts[n] = (counts[n] || 0) + 1;
    log.push({ n, p });
  });
}

const finite = (f) => [f.pos.x, f.pos.y, f.pos.z, f.vel.x, f.vel.y, f.vel.z, f.facing, f.tilt, f.hp, f.meter].every(Number.isFinite);
const lim = ARENA.half - FIGHTER.radius + 1e-6;
const inRing = (f) => Math.abs(f.pos.x) <= lim && Math.abs(f.pos.z) <= lim;
let bad = null;
const watch = () => {
  for (const f of game.fighters) {
    if (!finite(f) || !finite({ ...f, pos: f.rig.root.position, vel: f.vel })) bad ??= `${f.id} non-finite at t=${time.now.toFixed(2)}`;
    if (!f.locked && !inRing(f)) bad ??= `${f.id} left the ring at t=${time.now.toFixed(2)} (${f.pos.x.toFixed(2)}, ${f.pos.z.toFixed(2)})`;
    if (f.hp < 0 || f.hp > 100 || f.meter < 0 || f.meter > 100) bad ??= `${f.id} hp/meter out of range`;
  }
};

console.log('-- AI vs AI, full loop');
startRound(game);
let rounds = 0;
const SECS = +(process.env.SECS ?? 20);
for (let t = 0; t < SECS; t += DT) {
  stepGame(game, DT, playerBrain.update(time.dt, game));
  camera.updateMatrixWorld();
  watch();
  if (game.phase === 'ko' && game.phaseT > 1.5) {
    rounds++;
    emit('rematch');
  }
}
check(!bad, bad ?? 'no NaN, both fighters stayed in the ring, hp/meter in range');
check(Number.isFinite(camera.position.x + camera.position.y + camera.position.z), 'camera position finite');
check(counts.fight >= 1, `fight started (${counts.fight})`);
check(counts.swing > 3 && counts.hit > 3, `swings ${counts.swing}, hits ${counts.hit}, whiffs ${counts.whiff ?? 0}, parries ${counts.parry ?? 0}, punches blocked ${counts.punchBlocked ?? 0}`);
check(counts.quickstep > 0, `quicksteps ${counts.quickstep}`);
check(counts.codeFire > 0 && (counts.comboEnd ?? 0) + (counts.ultimateEnd ?? 0) > 0, `codes fired ${counts.codeFire}, combos finished ${(counts.comboEnd ?? 0) + (counts.ultimateEnd ?? 0)}`);
check(__fx.ghosts > 0 && __fx.streaks > 0, `afterimages ${__fx.ghosts}, combo sparks ${__fx.sparks}, streaks ${__fx.streaks}`);
console.log(`     K.O.s ${counts.ko ?? 0}, rematches ${rounds}, round ${game.round}, hp ${P.hp.toFixed(1)}/${C.hp.toFixed(1)}`);

let cpuIntent = () => emptyIntent();
game.brain = { update: () => cpuIntent() };
const I = (o = {}) => Object.assign(emptyIntent(), o);
const at = (frames) => {
  let n = 0;
  return () => I(frames[n++] ?? {});
};
function fresh() {
  startRound(game);
  game.phase = 'fight';
  game.phaseT = 5;
  P.pos.set(0, 0, -0.55);
  C.pos.set(0, 0, 0.55);
  P.facing = 0;
  C.facing = Math.PI;
  log = [];
}
function run(sec, pIntent = () => I(), cIntent = () => I()) {
  cpuIntent = cIntent;
  for (let t = 0; t < sec; t += DT) {
    stepGame(game, DT, pIntent());
    watch();
  }
}
const got = (n, f = () => true) => log.some((e) => e.n === n && f(e.p));

console.log('-- combat');
fresh();
run(0.5, at([{ jab: true }]));
check(got('hit', (p) => p.kind === 'jab' && p.victim === C && p.dmg === 2) && C.hp === 98, 'punch hits a fighter standing still for 2');
check(Math.abs(P.meter - 6.4) < 1e-6 && Math.abs(C.meter - 4) < 1e-6, `meter: attacker ${P.meter.toFixed(1)} (+6.4), victim ${C.meter.toFixed(1)} (+4)`);

for (const lag of [1, 3, 6]) {
  fresh();
  run(0.6, at([...Array(lag).fill({}), { jab: true }]), at([{ quickstep: true, move: { x: 1, z: 0 } }]));
  check(!got('hit') && got('whiff', (p) => p.dodged), `jab ${lag} frames into a sidestep quickstep whiffs (dodged)`);
}

const FWD = { quickstep: true, move: { x: 0, z: 1 } };
fresh();
run(0.1, at([{ jab: true }]), at([{}, FWD]));
check(got('parry', (p) => p.parrier === C && p.attacker === P) && !got('hit') && P.state === 'stagger', `forward dodge inside the window parries (player ${P.state})`);
check(Math.abs(C.meter - 15) < 1e-6, `parry meter +15 (${C.meter})`);
run(2);
fresh();
run(0.6, at([...Array(8).fill({}), { jab: true }]), at([FWD]));
check(!got('parry') && got('hit', (p) => p.victim === C), 'dodge outside the window is hit normally');
fresh();
run(0.5, () => I(), at([{ quickstep: true }, ...Array(13).fill({}), { quickstep: true }]));
check(log.filter((e) => e.n === 'quickstep').length === 1, 'SPACE during DODGE_RECOVERY does not dodge');
fresh();
run(0.3, at([{ codeKeys: ['D'] }, { jab: true }]));
check(got('punchBlocked', (p) => p.fighter === P) && !got('swing'), 'punch blocked while typing');

console.log('-- codes, cooldowns, meter');
fresh();
const code = (keys, hold = 3) => {
  const frames = [];
  for (const k of keys) frames.push({ codeKeys: [k] }, ...Array(hold).fill({}));
  return at(frames);
};
run(0.3, code(['U']));
check(got('codeFail') && !got('codeFire'), 'U with an empty meter is a wrong key (ultimate not ready)');
fresh();
run(0.5, code(['D', 'R', 'U']));
check(got('codeFail', (p) => p.buffer.join('') === 'DRU') && P.code.buf.length === 0, 'D R U is a wrong key and resets the buffer');

fresh();
const hp0 = C.hp;
run(0.2, code(['R', 'R', 'U']));
check(got('codeKey', (p) => p.index === 2) && got('codeFire', (p) => p.combo.id === 'flashStep'), 'R R U fires Flash Step with 3 rising beeps');
check(P.cooldowns.flashStep > 3.5, `Flash Step cooldown set (${P.cooldowns.flashStep.toFixed(2)} s)`);
run(1.5);
check(got('comboEnd') && C.hp < hp0 && !P.locked && !C.locked && !P.hidden, `Flash Step ends, cpu hp ${C.hp.toFixed(1)}, both unlocked`);
log = [];
run(0.3, code(['R', 'R', 'U']));
check(got('codeFail') && !got('codeFire'), 'Flash Step on cooldown: R is a wrong key');
run(3.5);
check(P.cooldowns.flashStep === 0, 'Flash Step cooldown ticks down to 0');

for (const [id, keys] of [['phantomRush', ['D', 'R', 'D', 'R']], ['risingStar', ['D', 'D', 'U']]]) {
  fresh();
  run(0.3, code(keys));
  check(got('codeFire', (p) => p.combo.id === id), `${keys.join(' ')} fires ${id}`);
  run(3);
  check(got('comboEnd') && !P.locked && !C.locked && !P.hidden && P.state === 'idle' && C.hp < 100, `${id} ends cleanly (cpu hp ${C.hp.toFixed(1)}, cpu state ${C.state})`);
}

fresh();
P.meter = 100;
run(0.5, code(['U', 'D', 'L', 'R', 'U', 'D']));
check(got('ultimateStart') && P.meter === 0, 'full meter: U D L R U D fires the ultimate and empties the meter');
run(5);
check(got('ultimateEnd') && !P.locked && !C.locked && !P.hidden && C.hp < 70, `ultimate ends (cpu hp ${C.hp.toFixed(1)}, hits ${log.filter((e) => e.n === 'hit').length})`);

fresh();
run(0.1, code(['D'], 10));
check(P.code.buf.join('') === 'D', 'typed D stays in the buffer');
run(0.5, () => I(), at([{ jab: true }]));
check(got('hit', (p) => p.victim === P) && P.code.buf.length === 0 && got('codeClear', (p) => p.fighter === P && p.reason === 'hit'), 'getting hit wipes the code input (codeClear hit)');

fresh();
run(1.4, code(['R'], 0));
check(P.code.buf.join('') === 'R', 'buffer kept at 1.4 s');
run(0.2);
check(P.code.buf.length === 0 && got('codeClear', (p) => p.fighter === P && p.reason === 'timeout'), 'CODE_TIMEOUT clears the buffer after 1.5 s');

fresh();
const typing = code(['R', 'R', 'U']);
const x0 = P.pos.x;
run(0.25, () => Object.assign(typing(), { move: { x: 1, z: 0 } }));
check(got('codeFire', (p) => p.fighter === P && p.combo.id === 'flashStep') && Math.abs(P.pos.x - x0) > 0.1, 'codes fire while walking');
run(1.5);

const struck = (nth) => log.filter((e) => e.n === 'hit' && e.p.victim === C).length >= nth;
for (const [label, keys, nth] of [['Flash Step first strike', ['R', 'R', 'U'], 1], ['Phantom Rush 2nd strike', ['D', 'R', 'D', 'R'], 2]]) {
  reseed(99);
  fresh();
  cpuIntent = () => I();
  const probe = code(keys, 0);
  let h = 0;
  while (h < 300 && !struck(nth)) {
    stepGame(game, DT, probe());
    h++;
  }
  reseed(99);
  fresh();
  const typed = code(keys, 0);
  let f = 0;
  cpuIntent = () => (++f === h - 3 ? I(FWD) : I());
  for (let i = 0; i < h + 240; i++) {
    stepGame(game, DT, typed());
    watch();
  }
  const parried = got('parry', (p) => p.parrier === C);
  if (nth === 1) check(parried && got('comboEnd', (p) => p.parried) && !P.locked && !P.hidden && C.hp === 100, `${label}: a dodge inside PARRY_WINDOW (${PARRY_WINDOW} s) parries and cancels it cleanly`);
  else check(!parried && got('comboEnd', (p) => !p.parried), `${label}: a later strike can't be parried`);
}

console.log('-- AI intents');
fresh();
game.brain = cpuBrain;
const seen = new Set();
for (let t = 0; t < 12; t += DT) {
  P.hp = 100;
  stepGame(game, DT, I());
  const i = C.intent;
  for (const k of ['jab', 'quickstep']) if (i[k]) seen.add(k);
  if (i.codeKeys.length) seen.add(i.move.x || i.move.z ? 'codeKeys while moving' : 'codeKeys');
  if (Math.hypot(i.move.x, i.move.z) > 1.0001) bad ??= 'AI move longer than 1';
  if (Object.keys(i).sort().join() !== 'codeKeys,jab,move,quickstep') bad ??= `AI intent fields ${Object.keys(i)}`;
  watch();
}
check(!bad, bad ?? 'AI intents valid');
check(seen.has('jab') && seen.has('quickstep'), `AI used: ${[...seen].join(', ')}`);

console.log('-- K.O. and rematch');
game.brain = { update: () => cpuIntent() };
fresh();
C.hp = 2;
run(3, at([{ jab: true }]));
check(game.phase === 'ko' && game.winner === P && C.ko && C.state === 'ko' && C.pos.y === 0, `K.O.: phase ${game.phase}, cpu state ${C.state}`);
const r = game.round;
emit('rematch');
check(game.round === r + 1 && C.hp === 100 && !C.ko && game.phase === 'intro', 'R starts a new round');

console.log(fails ? `\n${fails} check(s) failed` : '\nall checks passed');
process.exit(fails ? 1 : 0);
