async function waitFor(t, name, max = 600) {
  for (let i = 0; i < max; i++) {
    if ((await t.events(name)).length) return true;
    await t.step(1, 1 / 60, 'none');
  }
  return false;
}

export default async function (t) {
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.code('→↓');
  let s = await t.state();
  await t.expect.event('codeFail', (e) => e.fighter === 'player' && e.buffer.join('') === 'RD', 'wrong key → codeFail with RD');
  t.expect.eq(s.player.code.length, 0, 'buffer reset after wrong key');
  await t.shot('miss', { animations: 'allow' });
  await t.code('→→↑');
  await t.expect.event('codeFire', (e) => e.combo === 'flashStep', 'retyping right after a miss fires flash step');

  await t.setup({ playerPos: [0, -0.6], cpuPos: [0, 0.6], help: false });
  await t.code('↓↓');
  t.expect.eq((await t.state()).player.code.join(''), 'DD', 'buffer DD before hit');
  await t.cpu({ jab: true });
  let hit = false;
  for (let i = 0; i < 20 && !hit; i++) {
    await t.step(1);
    hit = (await t.events('hit')).some((e) => e.victim === 'player');
  }
  t.expect(hit, 'cpu jab hit the typing player');
  s = await t.state();
  t.expect.eq(s.player.code.length, 0, 'hit wiped the buffer');
  await t.expect.event('codeClear', (e) => e.fighter === 'player' && e.reason === 'hit', 'codeClear reason hit');
  await t.step(30, 1 / 60, 'none');
  await t.code('↑');
  await t.step(2);
  await t.expect.noEvent('codeFire', null, 'U after the hit does not complete rising star');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.code('→→↑');
  await t.expect.event('codeFire', (e) => e.combo === 'flashStep', 'first flash step');
  t.expect(await waitFor(t, 'comboEnd'), 'first flash step ended');
  await t.step(60, 1 / 60, 'none');
  await t.clearEvents();
  t.log('cd before repeat', (await t.state()).player.cooldowns.flashStep);
  await t.code('→→↑');
  await t.step(2);
  await t.expect.noEvent('codeFire', null, 'flash step blocked on cooldown');
  await t.expect.event('codeFail', (e) => e.fighter === 'player' && e.buffer.join('') === 'R', 'first key of a cooling combo is a miss');
  await t.shot('cooldown-card');
  let n = 0;
  while ((await t.state()).player.cooldowns.flashStep > 0 && n < 400) {
    await t.step(10, 1 / 60, 'none');
    n += 10;
  }
  t.log('frames to recover', n);
  await t.clearEvents();
  await t.code('→→↑');
  await t.expect.event('codeFire', (e) => e.combo === 'flashStep', 'flash step fires again after cooldown');
  await waitFor(t, 'comboEnd');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false, cooldowns: { phantomRush: 3 } });
  await t.code('↓→↓→');
  await t.step(2);
  await t.expect.noEvent('codeFire', null, 'phantom rush blocked on cooldown');
  await t.expect.event('codeFail', (e) => e.buffer.join('') === 'DR', 'D is accepted (rising star prefix), R then fails');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false, meter: 100 });
  await t.code('→→↑');
  t.expect(await waitFor(t, 'comboEnd'), 'flash step ends');
  t.expect.eq((await t.state()).player.meter, 100, 'meter still full after a normal combo');
  await t.step(30, 1 / 60, 'none');
  await t.clearEvents();
  await t.code('↑↓←→↑↓');
  await t.expect.event('ultimateStart', (e) => e.fighter === 'player', 'ultimate fires with full meter');
  t.expect.eq((await t.state()).player.meter, 0, 'meter emptied');
  t.expect(await waitFor(t, 'ultimateEnd'), 'ultimate ended');
  s = await t.state();
  t.expect(s.player.meter < 100, `meter not refilled by ultimate (${s.player.meter})`);
  await t.clearEvents();
  await t.step(30, 1 / 60, 'none');
  await t.code('↑↓←→↑↓');
  await t.step(2);
  await t.expect.noEvent('codeFire', null, 'second ultimate refused with empty meter');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.press('KeyE');
  await t.step(10);
  await t.press('KeyE');
  for (let i = 0; i < 30 && (await t.state()).player.state !== 'idle'; i++) await t.step(1);
  await t.code('→→↑');
  t.expect(await waitFor(t, 'comboEnd'), 'flash step after two punches ends');
  const endF = (await t.events('comboEnd'))[0]?.frame ?? 0;
  await t.step(20);
  const swings = (await t.events('swing')).filter((e) => e.fighter === 'player' && e.frame >= endF);
  t.expect.eq(swings.length, 0, 'no punch fires on its own after the combo ends');
}
