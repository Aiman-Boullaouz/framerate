async function runUntilEnd(t, endName, shots = {}) {
  let s, n = 0, maxOut = 0, specialSeen = false;
  while (n < 400) {
    s = await t.step(1);
    n++;
    for (const f of [s.player, s.cpu]) maxOut = Math.max(maxOut, Math.abs(f.pos.x), Math.abs(f.pos.z));
    if (s.player.state === 'special') specialSeen = true;
    if (shots[n]) await t.shot(shots[n]);
    if ((await t.events(endName)).length) break;
  }
  return { s, n, maxOut, specialSeen };
}

export default async function (t) {
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.step(5);
  await t.code('→→↑');
  let s = await t.state();
  await t.expect.event('codeFire', (e) => e.fighter === 'player' && e.combo.id === 'flashStep' || e.combo === 'flashStep', 'flash step fired');
  await t.expect.event('comboStart', (e) => e.fighter === 'player', 'comboStart');
  t.expect(s.player.locked && !s.cpu.locked, 'attacker locked, target NOT locked before the first strike (flash step)');
  t.expect.eq(s.player.state, 'special', 'player special');
  t.expect.near(s.player.cooldowns.flashStep, 4, 0.1, 'flash step cd set');
  await t.shot('flash-blink');
  const fs = await runUntilEnd(t, 'comboEnd', { 4: 'flash-strike', 12: 'flash-after-hit' });
  s = fs.s;
  t.log('flashStep frames', fs.n, 'cpu hp', s.cpu.hp, 'maxOut', fs.maxOut);
  t.expect(!s.player.locked && !s.cpu.locked, 'both unlocked after flash step');
  t.expect(s.player.state !== 'special' && s.cpu.state !== 'special', 'no special after flash step');
  t.expect(s.cpu.hp < 100, 'flash step damaged cpu');
  await t.step(10);
  await t.shot('flash-done');
  s = await t.state();
  t.log('after flash: player', JSON.stringify(s.player.pos), s.player.state, 'cpu', JSON.stringify(s.cpu.pos), s.cpu.state);

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.step(5);
  await t.code('↓→↓→');
  await t.expect.event('codeFire', (e) => e.combo === 'phantomRush', 'phantom rush fired');
  s = await t.state();
  t.expect(s.player.locked && !s.cpu.locked, 'attacker locked, target NOT locked before the first strike (phantom rush)');
  let lockedAfterFirst = null;
  for (let i = 0; i < 120 && lockedAfterFirst === null; i++) {
    s = await t.step(1, 1 / 60, 'none');
    if ((await t.events('hit')).length) lockedAfterFirst = s.cpu.locked;
  }
  t.expect(lockedAfterFirst === true, 'target locked once the first strike lands');
  const pr = await runUntilEnd(t, 'comboEnd', { 8: 'rush-3', 18: 'rush-5', 26: 'rush-launch' });
  s = pr.s;
  const prHits = (await t.events('hit')).filter((e) => e.attacker === 'player');
  t.log('phantomRush frames', pr.n, 'hits', prHits.length, 'cpu hp', s.cpu.hp, 'maxOut', pr.maxOut);
  t.expect.eq(prHits.length, 6, 'phantom rush 6 hits');
  t.expect(!s.player.locked && !s.cpu.locked && s.player.state !== 'special', 'unlocked after phantom rush');
  t.expect(!s.player.hidden, 'player visible after rush');
  await t.step(40);
  await t.shot('rush-done');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.step(5);
  await t.code('↓↓↑');
  await t.expect.event('codeFire', (e) => e.combo === 'risingStar', 'rising star fired');
  const rs = await runUntilEnd(t, 'comboEnd', { 3: 'star-windup', 10: 'star-rise', 22: 'star-top', 34: 'star-fall' });
  s = rs.s;
  t.log('risingStar frames', rs.n, 'cpu hp', s.cpu.hp, JSON.stringify(s.cpu.pos), s.cpu.state);
  t.expect(!s.player.locked && !s.cpu.locked && s.player.state !== 'special', 'unlocked after rising star');
  t.expect.eq(s.player.pos.y, 0, 'player back on floor');
  let n = 0;
  for (s = await t.state(); n < 180 && s.cpu.state !== 'idle'; n++) s = await t.step(1, 1 / 60, 'none');
  await t.step(1);
  await t.shot('star-done');
  t.log('frames until the cpu got up', n);
  t.expect(s.cpu.state === 'idle' && s.cpu.pos.y === 0, `cpu recovered (${s.cpu.state})`);
}
