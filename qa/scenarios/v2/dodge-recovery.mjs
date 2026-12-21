const qsCount = async (t) => (await t.events('quickstep')).filter((e) => e.fighter === 'player').length;

export default async function (t) {
  let s = await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await t.down('KeyD');
  await t.press('Space');
  await t.up('KeyD');
  let qsFrames = 1;
  for (s = await t.state(); s.player.state === 'quickstep' && qsFrames < 60; qsFrames++) s = await t.step(1, 1 / 60, 'none');
  t.log('quickstep frames', qsFrames);
  t.expect.eq(s.player.state, 'recover', 'quickstep ends in recover');
  await t.press('Space');
  s = await t.state();
  t.expect.eq(await qsCount(t), 1, 'SPACE during recovery does not dodge again');
  t.expect.eq(s.player.state, 'recover', 'still recovering');
  let recFrames = 1;
  for (; s.player.state === 'recover' && recFrames < 60; recFrames++) s = await t.step(1, 1 / 60, 'none');
  t.log('recover frames', recFrames, 'then', s.player.state);
  t.expect.near(recFrames / 60, 0.2, 2.5 / 60, 'DODGE_RECOVERY is 0.2 s');
  await t.step(5, 1 / 60, 'none');
  const n = await qsCount(t);
  t.log('quicksteps after recovery without a new press', n);
  await t.press('Space');
  t.expect.eq(await qsCount(t), n + 1, 'SPACE after recovery dodges again');

  s = await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await t.press('Space');
  for (let i = 0; i < 60 && s.player.state !== 'recover'; i++) s = await t.step(1, 1 / 60, 'none');
  const p0 = s.player.pos;
  await t.down('KeyA');
  s = await t.step(10);
  await t.up('KeyA');
  t.log('state after 10 frames of A from recovery', s.player.state);
  t.expect(Math.abs(s.player.pos.x - p0.x) > 0.05, `A moves the player sideways during recovery (x ${p0.x} -> ${s.player.pos.x})`);
}
