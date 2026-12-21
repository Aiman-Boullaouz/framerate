const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };

export default async function (t) {
  let s = await t.setup({ ...close, cpuHp: 2 });
  await t.step(2);
  await t.press('KeyE');
  await t.step(1);
  await t.cpu({ jab: true });
  s = await t.step(1);
  t.log('cpu attack', JSON.stringify(s.cpu.attack));
  s = await t.step(40);
  await t.expect.event('ko', (e) => e.loser === 'cpu', 'player jab K.O.s the CPU mid-jab');
  await t.expect.noEvent('hit', (e) => e.attacker === 'cpu', 'the CPU jab never lands after K.O.');
  t.expect.eq(s.player.hp, 100, 'player untouched');
  t.expect.eq(s.cpu.attack, null, 'CPU attack cleared');
  await t.shot('ko-mid-jab');

  s = await t.setup({ ...close, hp: 2 });
  await t.step(2);
  await t.cpu({ jab: true });
  await t.step(1);
  await t.press('KeyE');
  s = await t.step(60);
  await t.expect.event('ko', (e) => e.loser === 'player', 'CPU jab K.O.s a player who started a jab later');
  await t.expect.noEvent('hit', (e) => e.attacker === 'player', 'player jab does not land after own K.O.');
  t.expect.eq(s.player.attack, null, 'player attack cleared');
  t.expect(s.player.ko, 'player ko');
  t.log('player state', s.player.state, 'cpu pose', s.cpu.pose, 'winner', s.winner);
  await t.shot('player-koed');

  s = await t.setup({ ...close, cpuHp: 2 });
  await t.step(2);
  for (let i = 0; i < 12; i++) await t.press('KeyE');
  s = await t.step(120, 1 / 60, 'last');
  const swings = await t.events('swing');
  const ko = (await t.events('ko'))[0];
  t.log('mash swings frames', swings.map((e) => e.frame).join(','), 'ko frame', ko?.frame);
  t.expect(ko && swings.every((e) => e.frame <= ko.frame), 'no new swing starts after the K.O.');
  t.expect.eq((await t.events('hit')).length, 1, 'only one hit (no hits on a KO body)');
}
