async function cpuKey(t, k, label) {
  await t.cpu({ codeKeys: [k] });
  const s = await t.step(12);
  await t.shot(label, { animations: 'allow' });
  return s;
}

export default async function (t) {
  await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await t.step(5);
  await t.shot('no-tell');
  let s = await cpuKey(t, 'D', 'tell-D');
  t.expect.eq(s.cpu.code.join(''), 'D', 'CPU buffer D');
  s = await cpuKey(t, 'R', 'tell-DR');
  s = await cpuKey(t, 'D', 'tell-DRD');
  t.expect.eq(s.cpu.code.join(''), 'DRD', 'CPU buffer DRD');
  await t.cpu({ codeKeys: ['R'] });
  await t.step(2);
  await t.shot('tell-fire', { animations: 'allow' });
  await t.expect.event('codeFire', (e) => e.fighter === 'cpu' && e.combo === 'phantomRush', 'CPU fired Phantom Rush');
  for (let i = 0; i < 300 && !(await t.events('comboEnd')).length; i++) await t.step(1, 1 / 60, 'none');

  await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await cpuKey(t, 'R', 'tell-R');
  await t.cpu({ codeKeys: ['L'] });
  await t.step(3);
  await t.shot('tell-fail', { animations: 'allow' });
  await t.expect.event('codeFail', (e) => e.fighter === 'cpu', 'CPU wrong key');

  await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await cpuKey(t, 'D', 'tell-D-before-timeout');
  await t.step(85, 1 / 60, 'none');
  await t.step(1);
  await t.shot('tell-timeout', { animations: 'allow' });
  await t.expect.event('codeClear', (e) => e.fighter === 'cpu' && e.reason === 'timeout', 'CPU buffer timed out');
  await t.step(40);
  await t.shot('tell-gone');

  await t.setup({ help: false, playerPos: [0, -1.2], cpuPos: [0, 1.2] });
  await t.cpu({ move: { x: 1, z: 0 }, codeKeys: ['D'] });
  await t.cpu({ move: { x: 1, z: 0 } }, 10);
  await t.cpu({ move: { x: 1, z: 0 }, codeKeys: ['D'] });
  await t.cpu({ move: { x: 1, z: 0 } }, 10);
  s = await t.step(22);
  await t.shot('tell-while-circling', { animations: 'allow' });
  t.expect.eq(s.cpu.code.join(''), 'DD', 'CPU typed DD while circling');
  t.expect.eq(s.cpu.state, 'walk', 'CPU walks while typing');
}
