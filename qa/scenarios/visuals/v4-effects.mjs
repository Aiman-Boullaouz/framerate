export default async function (t) {
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.step(3);
  await t.down('KeyD');
  await t.press('Space');
  await t.step(4);
  await t.up('KeyD');
  await t.shot('quickstep-ghosts');
  await t.step(40);
  await t.shot('quickstep-ghosts-faded');

  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(4);
  await t.shot('punch-splat');
  t.log('hits', JSON.stringify(await t.events('hit')));
  await t.step(60);
  await t.shot('splat-1s');
  await t.step(150, 1 / 60, 'last');
  await t.shot('splat-3.5s');

  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.code('RRU');
  await t.step(4);
  await t.shot('flashstep-blink');
  await t.step(8);
  await t.shot('flashstep-hit');
  await t.step(40);
  await t.shot('flashstep-after');
  t.log('cs', JSON.stringify(await t.canvasStats()));

  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.code('DRDR');
  await t.step(20);
  await t.shot('rush-mid');
  await t.step(30);
  await t.shot('rush-late');
  for (let i = 0; i < 20 && !(await t.events('comboEnd')).length; i++) await t.step(5);
  await t.step(2);
  await t.shot('rush-end');
  t.log('cs', JSON.stringify(await t.canvasStats()));

  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.code('DDU');
  await t.step(10);
  await t.shot('rising-launch');
  await t.step(15);
  await t.shot('rising-up');
  for (let i = 0; i < 20 && !(await t.events('comboEnd')).length; i++) await t.step(5);
  await t.step(20);
  await t.shot('rising-end');
  t.log('rs end state', JSON.stringify((await t.state()).cpu.pos), (await t.state()).cpu.state);
}
