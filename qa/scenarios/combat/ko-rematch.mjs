const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };

export default async function (t) {
  let s = await t.setup({ ...close, cpuHp: 2, meter: 40, cpuMeter: 30, cooldowns: { flashStep: 3 } });
  const r0 = s.round;
  await t.step(2);
  await t.press('KeyE');
  const rows = [];
  for (let i = 0; i < 6; i++) {
    s = await t.step(1);
    rows.push(`${s.frame}: phase=${s.phase} scale=${s.time.scale} dt=${s.time.dt} stop=${s.time.stop} cpu=${s.cpu.state} y=${s.cpu.pos.y} ko=${s.cpu.ko}`);
  }
  await t.shot('ko-impact', { animations: 'allow' });
  const ko = await t.expect.event('ko', (e) => e.winner === 'player' && e.loser === 'cpu', 'jab K.O.s the CPU at hp 2');
  t.expect.eq(s.phase, 'ko', 'phase ko');
  t.expect.eq(s.time.scale, 0.2, 'K.O. slow-mo scale 0.2');
  let landed = null;
  for (let i = 0; i < 200 && !landed; i++) {
    s = await t.step(1, 1 / 60, i % 10 === 0 ? 'last' : 'none');
    if (i % 10 === 0) rows.push(`${s.frame}: phase=${s.phase} phaseT=${s.phaseT} scale=${s.time.scale} cpu=${s.cpu.state} y=${s.cpu.pos.y} pose=${s.cpu.pose} p.pose=${s.player.pose}`);
    if (i === 25) await t.shot('ko-slowmo-air', { animations: 'allow' });
    if (!landed && s.cpu.state === 'ko') landed = s.frame;
  }
  t.log(rows.join('\n      '));
  t.log('landed frame', landed);
  t.expect(landed !== null, 'K.O.ed CPU lands in state ko');
  await t.expect.event('land', (e) => e.fighter === 'cpu' && e.hard, 'hard land');

  s = await t.state();
  t.log('phaseT before early R', s.phaseT);
  if (s.phaseT > 1) t.log('NOTE: phaseT already > 1');
  s = await t.step(20, 1 / 60, 'last');
  await t.shot('ko-banner', { animations: 'allow' });
  s = await t.step(60, 1 / 60, 'last');
  t.expect.eq(s.time.scale, 1, 'slow-mo over after ~1.8 s');
  await t.shot('ko-settled');
  t.log('cpu pos at ko', s.cpu.pos, 'player pose', s.player.pose);
  await t.press('KeyR');
  s = await t.state();
  t.log('after R', s.phase, s.round, s.player.hp, s.cpu.hp, s.player.pos, s.cpu.pos);
  t.expect.eq(s.phase, 'intro', 'R rematch goes to intro');
  await t.expect.event('roundStart', (e) => e.round === r0 + 1, 'roundStart next round');
  t.expect.eq(s.cpu.hp, 100, 'CPU hp reset');
  t.expect.eq(s.player.hp, 100, 'player hp reset');
  t.expect.eq(s.player.meter, 0, 'player meter reset');
  t.expect.eq(s.cpu.meter, 0, 'cpu meter reset');
  t.expect.eq(s.player.cooldowns.flashStep, 0, 'cooldowns reset');
  t.expect(!s.cpu.ko && s.cpu.state === 'idle' && s.cpu.tilt === 0, 'CPU no longer KO');
  t.expect.eq(s.cpu.pos.z, 2, 'CPU back at spawn');
  t.expect.eq(s.player.pos.z, -2, 'player back at spawn');
  t.expect.eq(s.winner, null, 'winner cleared');
  t.expect(s.time.scale === 1 && s.time.stop <= 0, 'time scale and hitstop reset');
  s = await t.step(3);
  await t.shot('rematch-intro', { animations: 'allow' });
  s = await t.step(80, 1 / 60, 'last');
  t.expect.eq(s.phase, 'fight', 'fight phase after intro');
  await t.expect.event('fight', null, 'fight event after rematch');
  await t.shot('rematch-fight');
  s = await t.state();
  const z0 = s.player.pos.z;
  await t.hold('KeyW', 20);
  s = await t.state();
  t.expect(s.player.pos.z > z0 + 0.5, 'player can move after rematch');
  await t.press('KeyR');
  s = await t.state();
  t.expect.eq(s.round, r0 + 1, 'R during fight does nothing');
}
