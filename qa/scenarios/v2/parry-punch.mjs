const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };
const PARRY_WINDOW = 0.15;

async function forwardDodge(t) {
  await t.down('KeyW');
  await t.press('Space');
  await t.up('KeyW');
}

async function untilFree(t, who, max = 150) {
  let s = await t.state();
  for (let i = 0; i < max && !['idle', 'walk'].includes(s[who].state); i++) s = await t.step(1, 1 / 60, 'none');
  return s;
}

export default async function (t) {
  let s = await t.setup(close);
  await t.step(2);
  await t.cpu({ jab: true });
  await t.step(1);
  await forwardDodge(t);
  let parry = null;
  for (let i = 0; i < 10 && !parry; i++) {
    s = await t.step(1);
    parry = (await t.events('parry'))[0];
  }
  await t.shot('parry-moment', { animations: 'allow' });
  t.expect(parry && parry.parrier === 'player' && parry.attacker === 'cpu', 'dodge inside the window parries the CPU punch');
  t.expect(parry && Number.isFinite(parry.pos?.x), 'parry event has a pos');
  await t.expect.noEvent('hit', null, 'the parried punch does no damage');
  t.expect.eq(s.player.hp, 100, 'player hp untouched');
  t.expect.eq(s.cpu.state, 'stagger', 'attacker staggers');
  t.expect.eq(s.cpu.attack, null, 'attacker punch cancelled');
  t.expect.near(s.player.meter, 15, 0.01, 'parrier meter +15');
  t.expect.eq((await t.step(1)).time.scale, 0.25, 'parry slow-mo 0.25');
  await t.step(5);
  await t.shot('parry-afterimage');
  s = await untilFree(t, 'player');
  t.log('cpu state when the player can act again', s.cpu.state);
  await t.press('KeyE');
  await t.step(6);
  await t.expect.event('hit', (e) => e.attacker === 'player' && e.victim === 'cpu', 'the parrier gets a free punish');

  s = await t.setup(close);
  await t.step(2);
  await forwardDodge(t);
  await t.step(7);
  await t.cpu({ jab: true });
  const rows = {};
  for (let i = 0; i < 20; i++) {
    s = await t.step(1);
    rows[s.frame] = s.player;
  }
  const hit = (await t.events('hit')).find((e) => e.victim === 'player');
  const before = hit && rows[hit.frame];
  t.log('player at the step before the hit', before && `${before.state} stateT=${before.stateT}`);
  t.expect(before && !(before.state === 'quickstep' && before.stateT + 1 / 60 <= PARRY_WINDOW), 'test setup: the punch lands after the parry window');
  await t.expect.noEvent('parry', null, 'a dodge just outside the window does not parry');
  t.expect(hit?.attacker === 'cpu', 'the CPU punch hits normally');
  t.expect.eq(s.player.hp, 99, 'player took the punch damage');
  await t.shot('late-dodge-hit');

  s = await t.setup(close);
  await t.step(2);
  await t.press('KeyE');
  await t.cpu({ quickstep: true, move: { x: 0, z: 1 } });
  s = await t.step(8);
  await t.expect.event('parry', (e) => e.parrier === 'cpu' && e.attacker === 'player', 'CPU forward dodge parries the player punch');
  t.expect.eq(s.player.state, 'stagger', 'player staggers');
  t.expect.near(s.cpu.meter, 15, 0.01, 'CPU meter +15');
  await t.clearEvents();
  await t.press('KeyE');
  s = await t.step(15);
  t.log('player state after pressing E in stagger', s.player.state);
  await t.expect.noEvent('swing', (e) => e.fighter === 'player', 'staggered player cannot punch');
  s = await untilFree(t, 'player');
  t.expect(['idle', 'walk'].includes(s.player.state), 'stagger ends');
  await t.step(30, 1 / 60, 'none');
  t.expect.eq((await t.state()).time.scale, 1, 'slow-mo over');
}
