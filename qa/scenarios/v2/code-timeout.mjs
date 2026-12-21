export default async function (t) {
  let s = await t.setup({ help: false });
  await t.press('ArrowRight');
  s = await t.step(80, 1 / 60, 'none');
  t.expect.eq(s.player.code.join(''), 'R', 'buffer kept at ~1.35 s');
  t.expect.near(s.player.codeT, 80 / 60, 0.05, 'code.t counts seconds since the last key');
  await t.expect.noEvent('codeClear', null, 'no codeClear yet');
  s = await t.step(20);
  t.expect.eq(s.player.code.length, 0, 'buffer cleared after CODE_TIMEOUT (1.5 s)');
  await t.expect.event('codeClear', (e) => e.fighter === 'player' && e.reason === 'timeout', 'codeClear reason timeout');
  await t.expect.noEvent('codeFail', null, 'a timeout is not a codeFail');
  await t.shot('after-timeout', { animations: 'allow' });

  s = await t.setup({ help: false });
  await t.press('ArrowRight');
  await t.step(71, 1 / 60, 'none');
  await t.press('ArrowRight');
  s = await t.step(71, 1 / 60, 'none');
  t.expect.eq(s.player.code.join(''), 'RR', 'each key restarts the timeout (2.4 s total, 1.2 s gaps)');
  await t.press('ArrowUp');
  await t.expect.event('codeFire', (e) => e.fighter === 'player' && e.combo === 'flashStep', 'slow typing still fires');

  s = await t.setup({ help: false });
  await t.cpu({ codeKeys: ['D'] });
  s = await t.step(100, 1 / 60, 'none');
  t.expect.eq(s.cpu.code.length, 0, 'CPU buffer times out too');
  await t.expect.event('codeClear', (e) => e.fighter === 'cpu' && e.reason === 'timeout', 'CPU codeClear reason timeout');
}
