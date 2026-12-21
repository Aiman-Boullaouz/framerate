export default async function (t) {
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], meter: 100, help: false });
  await t.step(30);
  await t.shot('meter-full');

  await t.code('↑↓←→↑↓');
  await t.expect.event('codeFire', (e) => e.fighter === 'player' && e.combo === 'ultimate', 'typing ↑↓←→↑↓ fired the ultimate');
  await t.expect.event('ultimateStart', (e) => e.fighter === 'player', 'ultimateStart emitted');
  t.expect.eq((await t.state()).player.meter, 0, 'meter spent');

  await t.step(30);
  await t.shot('charge');
  await t.step(55);
  await t.shot('ghost-ring');
  await t.step(60);
  await t.shot('strikes');

  let s;
  for (let i = 0; i < 40 && !(await t.events('ultimateEnd')).length; i++) s = await t.step(10);
  await t.shot('after');
  await t.expect.event('ultimateEnd', null, 'the ultimate finished');
  const hits = await t.events('hit');
  t.expect(hits.length >= 5 && hits.every((e) => e.kind === 'ultimate' && e.victim === 'cpu'), `ultimate landed ${hits.length} hits on the CPU`);
  t.expect(s.cpu.hp < 70, `CPU hp dropped to ${s.cpu.hp}`);
  t.expect(!s.player.locked && !s.cpu.locked, 'both fighters unlocked afterwards');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], meter: 99, help: false });
  await t.code('↑↓←→↑↓');
  await t.step(10);
  await t.expect.noEvent('codeFire', null, 'the code does nothing at 99 meter');
  await t.expect.event('codeFail', (e) => e.fighter === 'player', 'and it counts as a wrong key');
}
