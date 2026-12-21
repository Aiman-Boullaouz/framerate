const pos = { help: false, playerPos: [0, -1.5], cpuPos: [0, 1.5] };

async function cpuCombo(t, keys) {
  await t.reseed(7);
  const s0 = await t.setup(pos);
  for (const k of keys) await t.cpu({ codeKeys: [k] });
  return s0.frame;
}

async function probe(t, keys, nthHit) {
  const f0 = await cpuCombo(t, keys);
  for (let i = 0; i < 400; i++) {
    await t.step(1, 1 / 60, 'none');
    const hits = (await t.events('hit')).filter((e) => e.attacker === 'cpu');
    if (hits.length >= nthHit) return hits[nthHit - 1].frame - f0 + 1;
  }
  return null;
}

async function dodgeAt(t, keys, step) {
  await cpuCombo(t, keys);
  await t.step(step - 1, 1 / 60, 'none');
  await t.down('KeyW');
  await t.press('Space');
  await t.up('KeyW');
}

export default async function (t) {
  const first = await probe(t, 'RRU', 1);
  t.expect(!!first, 'probe: CPU Flash Step first strike found');
  if (!first) return;
  t.log('Flash Step first strike on step', first);
  await dodgeAt(t, 'RRU', first - 4);
  let s, parry = null;
  for (let i = 0; i < 12 && !parry; i++) {
    s = await t.step(1);
    parry = (await t.events('parry'))[0];
  }
  await t.shot('flash-step-parried', { animations: 'allow' });
  t.expect(parry && parry.parrier === 'player' && parry.attacker === 'cpu', 'dodge inside the window parries Flash Step\'s first strike');
  await t.expect.noEvent('hit', (e) => e.victim === 'player', 'no damage from the parried strike');
  await t.expect.event('comboEnd', (e) => e.fighter === 'cpu' && e.combo === 'flashStep' && e.parried === true, 'comboEnd with parried: true');
  s = await t.step(2);
  t.expect(!s.cpu.locked && !s.cpu.hidden, `attacker unlocked and visible (locked ${s.cpu.locked}, hidden ${s.cpu.hidden})`);
  t.expect(!s.player.locked && !s.player.hidden, 'target never locked');
  t.expect(s.cpu.cooldowns.flashStep > 0, `cooldown stays spent (${s.cpu.cooldowns.flashStep})`);
  t.expect.eq(s.player.hp, 100, 'player hp untouched');
  t.log('cpu state after the parry', s.cpu.state);
  await t.step(10);
  await t.shot('flash-step-parried-10f');
  s = await t.step(60, 1 / 60, 'last');
  await t.shot('flash-step-parried-70f');
  t.expect.eq(s.time.scale, 1, 'no slow-mo left over');
  t.expect(!s.cpu.locked && !s.player.locked && s.cpu.state !== 'special', 'nobody stuck afterwards');
  await t.expect.noEvent('hit', (e) => e.victim === 'player', 'the cancelled combo never lands later');

  const pr = await probe(t, 'DRDR', 2);
  t.expect(!!pr, 'probe: CPU Phantom Rush second strike found');
  if (!pr) return;
  for (let i = 0; i < 400 && !(await t.events('comboEnd')).length; i++) await t.step(1, 1 / 60, 'none');
  const probeHits = (await t.events('hit')).filter((e) => e.attacker === 'cpu').length;
  t.log('Phantom Rush second strike on step', pr, 'hits', probeHits);
  await dodgeAt(t, 'DRDR', pr - 4);
  s = await t.state();
  t.log('player at the parry attempt', s.player.state, 'locked', s.player.locked);
  for (let i = 0; i < 400 && !(await t.events('comboEnd')).length; i++) s = await t.step(1, 1 / 60, 'none');
  await t.shot('rush-after-late-parry-attempt');
  await t.expect.noEvent('parry', null, 'a parry attempt on a later strike fails');
  await t.expect.event('comboEnd', (e) => e.fighter === 'cpu' && !e.parried, 'Phantom Rush finishes normally');
  t.expect.eq((await t.events('hit')).filter((e) => e.attacker === 'cpu').length, probeHits, 'every strike still lands');
}
