const dist = (s) => Math.hypot(s.player.pos.x - s.cpu.pos.x, s.player.pos.z - s.cpu.pos.z);

export default async function (t) {
  let s = await t.setup({ help: false, playerPos: [0, -1], cpuPos: [0, 1] });
  let minD = 9;
  await t.cpu({ quickstep: true, move: { x: 0, z: 1 } });
  await t.down('KeyW');
  await t.press('Space');
  for (let i = 0; i < 6; i++) { s = await t.step(3, 1 / 60, 'last'); minD = Math.min(minD, dist(s)); }
  await t.up('KeyW');
  t.log('both forward quickstep, min dist', minD);
  t.expect(minD >= 0.79, `no overlap with forward quicksteps (min ${minD})`);
  await t.shot('face-to-face');

  s = await t.setup({ help: false, playerPos: [0, -1], cpuPos: [0, 1] });
  await t.cpu({ move: { x: 1, z: 0 } }, 90);
  await t.down('KeyW');
  minD = 9;
  for (let i = 0; i < 9; i++) { s = await t.step(10, 1 / 60, 'last'); minD = Math.min(minD, dist(s)); }
  await t.up('KeyW');
  t.log('cpu circles while player presses in, min dist', minD);
  t.expect(minD >= 0.79, `no overlap when foe circles (min ${minD})`);

  s = await t.setup({ help: false, playerPos: [0, -5.0], cpuPos: [0, -4.0] });
  await t.cpu({ move: { x: 0, z: 1 } }, 60);
  await t.down('KeyW');
  minD = 9;
  for (let i = 0; i < 6; i++) { s = await t.step(10, 1 / 60, 'last'); minD = Math.min(minD, dist(s)); }
  await t.up('KeyW');
  t.log('cpu pinned at wall, pushed: min dist', minD, s.player.pos, s.cpu.pos);
  t.expect(minD >= 0.79, `no overlap when foe pinned to wall (min ${minD})`);
  t.expect(Math.abs(s.player.pos.z) <= 5.601 && Math.abs(s.cpu.pos.z) <= 5.601, 'both in ring');
  await t.shot('pinned');
}
