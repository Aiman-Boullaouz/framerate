const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };

export default async function (t) {
  let s = await t.setup(close);
  await t.step(2);
  await t.press('ArrowDown');
  await t.press('KeyE');
  await t.step(2);
  await t.click('left');
  s = await t.step(20);
  t.expect.eq(s.player.code.join(''), 'D', 'still typing D');
  await t.expect.noEvent('swing', null, 'E and LMB do not punch while typing');
  t.expect.eq((await t.events('punchBlocked')).filter((e) => e.fighter === 'player').length, 2, 'punchBlocked for E and for LMB');
  t.expect.eq(s.cpu.hp, 100, 'CPU untouched');
  await t.shot('punch-blocked', { animations: 'allow' });

  s = await t.setup(close);
  await t.step(2);
  await t.press('ArrowDown');
  await t.press('KeyE');
  await t.press('ArrowLeft');
  s = await t.step(30);
  t.expect.eq(s.player.code.length, 0, 'wrong key cleared the buffer');
  await t.expect.noEvent('swing', null, 'a blocked punch is not buffered and does not fire once typing stops');

  s = await t.setup(close);
  await t.step(2);
  await t.press('ArrowDown');
  for (let i = 0; i < 120 && (await t.state()).player.code.length; i += 10) await t.step(10, 1 / 60, 'none');
  await t.press('KeyE');
  s = await t.step(20);
  await t.expect.event('swing', (e) => e.fighter === 'player', 'punch works again once the buffer has cleared');
  await t.expect.event('hit', (e) => e.attacker === 'player', 'and it lands');

  s = await t.setup(close);
  await t.step(2);
  await t.cpu({ codeKeys: ['D'] });
  await t.cpu({ jab: true });
  s = await t.step(20);
  await t.expect.event('punchBlocked', (e) => e.fighter === 'cpu', 'the CPU is blocked too while typing');
  await t.expect.noEvent('swing', (e) => e.fighter === 'cpu', 'no CPU swing while typing');
}
