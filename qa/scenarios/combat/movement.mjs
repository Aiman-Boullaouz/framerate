const dist = (s) => Math.hypot(s.player.pos.x - s.cpu.pos.x, s.player.pos.z - s.cpu.pos.z);
const ang = (s) => Math.atan2(s.player.pos.x - s.cpu.pos.x, s.player.pos.z - s.cpu.pos.z);
const LIM = 5.6;

export default async function (t) {
  let s = await t.setup({ help: false });
  const d0 = dist(s);
  await t.hold('KeyW', 20); s = await t.state();
  t.log('W 20f dist', dist(s), 'state', s.player.state, 'pose', s.player.pose);
  t.expect(dist(s) < d0 - 0.5, `W approaches (${d0} -> ${dist(s)})`);
  t.expect.eq(s.player.state, 'walk', 'state walk while W');
  s = await t.step(20);
  const d1 = dist(s);
  await t.hold('KeyS', 20); s = await t.state();
  t.log('S 20f dist', dist(s));
  t.expect(dist(s) > d1 + 0.5, `S retreats (${d1} -> ${dist(s)})`);
  s = await t.step(20);

  const r0 = dist(s), a0 = ang(s);
  const radii = [];
  for (let i = 0; i < 6; i++) {
    await t.hold('KeyD', 10); s = await t.state();
    radii.push(dist(s));
  }
  t.log('D radii', radii.map((r) => r.toFixed(3)).join(' '), 'angle', a0, '->', ang(s));
  t.expect(radii.every((r) => Math.abs(r - r0) < 0.05), `D circles at constant radius ${r0}`);
  t.expect(Math.abs(ang(s) - a0) > 0.5, 'D moved around the foe');
  await t.shot('after-circle-right');
  s = await t.step(20);
  const a1 = ang(s), r1 = dist(s);
  await t.hold('KeyA', 60); s = await t.state();
  t.log('A radius', dist(s), 'angle', a1, '->', ang(s));
  t.expect(Math.abs(dist(s) - r1) < 0.05, 'A circles at constant radius');
  t.expect(Math.sign(ang(s) - a1) !== Math.sign(a0 - a1) || Math.abs(ang(s) - a1) > 0.5, 'A circles the other way');
  const facingErr = Math.abs(Math.atan2(s.cpu.pos.x - s.player.pos.x, s.cpu.pos.z - s.player.pos.z) - s.player.facing);
  t.expect(facingErr < 0.05 || Math.abs(facingErr - 2 * Math.PI) < 0.05, `player faces foe after circling (err ${facingErr})`);

  for (const [k, want] of [['KeyD', { x: 1, z: 0 }], ['KeyA', { x: -1, z: 0 }], ['KeyW', { x: 0, z: 1 }], ['KeyS', { x: 0, z: -1 }], [null, { x: 0, z: -1 }]]) {
    s = await t.setup({ help: false });
    const before = s;
    if (k) await t.down(k);
    await t.press('Space');
    s = await t.step(4);
    if (k) await t.up(k);
    const mid = s;
    s = await t.step(20);
    const ev = (await t.events('quickstep')).find((e) => e.fighter === 'player');
    t.expect(ev && Math.abs(ev.dir.x - want.x) < 0.01 && Math.abs(ev.dir.z - want.z) < 0.01, `quickstep ${k ?? 'neutral'} dir ${JSON.stringify(ev?.dir)}`);
    const moved = Math.hypot(s.player.pos.x - before.player.pos.x, s.player.pos.z - before.player.pos.z);
    t.log(`qs ${k ?? 'neutral'}: moved ${moved.toFixed(3)} dist ${dist(before).toFixed(3)}->${dist(s).toFixed(3)} midState ${mid.player.state} pose ${mid.player.pose}`);
    t.expect(moved > 1.0, `quickstep ${k ?? 'neutral'} moves more than 1 m (${moved.toFixed(2)})`);
    if (want.z < 0) t.expect(dist(s) > dist(before) + 1, 'backstep increases distance');
    if (want.z > 0) t.expect(dist(s) < dist(before) - 0.5, 'forward step closes distance');
    if (want.x) t.expect(Math.abs(dist(s) - dist(before)) < 0.1, 'side quickstep keeps the radius');
    if (k === 'KeyD') await t.shot('qs-right-mid');
  }

  s = await t.setup({ help: false, playerPos: [0, -4.5], cpuPos: [0, -2] });
  await t.hold('KeyS', 90); s = await t.state();
  t.log('backed into wall', s.player.pos);
  t.expect(Math.abs(s.player.pos.z) <= LIM + 1e-3 && Math.abs(s.player.pos.x) <= LIM + 1e-3, 'S does not leave the ring');
  await t.down('KeyS');
  for (let i = 0; i < 5; i++) { await t.press('Space'); s = await t.step(20); }
  await t.up('KeyS');
  t.log('backstep spam at wall', s.player.pos);
  t.expect(Math.abs(s.player.pos.z) <= LIM + 1e-3 && Math.abs(s.player.pos.x) <= LIM + 1e-3, 'backstep at wall stays in ring');
  await t.shot('pinned-at-wall');

  s = await t.setup({ help: false, playerPos: [5.3, 5.3], cpuPos: [3, 3] });
  for (const k of ['KeyS', 'KeyA', 'KeyD']) {
    await t.down(k);
    for (let i = 0; i < 3; i++) { await t.press('Space'); s = await t.step(15); }
    s = await t.step(30);
    await t.up(k);
    t.log(`corner ${k}`, s.player.pos, 'dist', dist(s));
    t.expect(Math.abs(s.player.pos.z) <= LIM + 1e-3 && Math.abs(s.player.pos.x) <= LIM + 1e-3, `corner ${k} stays in ring`);
  }
  await t.shot('corner');

  s = await t.setup({ help: false, playerPos: [0, -1], cpuPos: [0, 1] });
  let minD = 9;
  await t.cpu({ move: { x: 0, z: 1 } }, 90);
  await t.down('KeyW');
  for (let i = 0; i < 9; i++) { s = await t.step(10); minD = Math.min(minD, dist(s)); }
  await t.up('KeyW');
  t.expect(minD >= 0.79, `no overlap walking into each other (min ${minD})`);
}
