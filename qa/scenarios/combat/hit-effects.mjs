const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };

export default async function (t) {
  let s = await t.setup(close);
  await t.step(2);
  await t.press('KeyE');
  const rows = [];
  for (let i = 0; i < 14; i++) {
    s = await t.step(1);
    rows.push(`${s.frame}: p=${s.player.state}/${s.player.pose} c=${s.cpu.state} stop=${s.time.stop} dt=${s.time.dt} cpuZ=${s.cpu.pos.z} stun=${s.cpu.stun}`);
    if ([3, 5, 7].includes(i)) await t.shot(`jab-f${i}`);
  }
  t.log(rows.join('\n      '));
  const hit = await t.expect.event('hit', (e) => e.kind === 'jab', 'jab hit');
  t.log('jab hit', JSON.stringify(hit));

  s = await t.setup(close);
  await t.step(2);
  await t.press('KeyE');
  await t.step(2);
  s = await t.state();
  const stops = [];
  for (let i = 0; i < 8; i++) { s = await t.step(1, 1 / 60, 'none'); stops.push(s.time.dt); }
  t.log('dt per frame around jab impact', stops.join(' '));
  t.expect(stops.filter((d) => d === 0).length >= 1, 'jab hitstop freezes sim for >= 1 frame');

  s = await t.setup({ ...close, cooldowns: { risingStar: 0 } });
  await t.step(2);
  await t.code('↓↓↑');
  const traj = [];
  let maxY = 0;
  for (let i = 0; i < 90; i++) {
    s = await t.step(1, 1 / 60, i % 10 === 9 ? 'last' : 'none');
    maxY = Math.max(maxY, s.cpu.pos.y);
    if (i % 5 === 0) traj.push(`${s.frame}: cpu ${s.cpu.state} y=${s.cpu.pos.y} locked=${s.cpu.locked} tilt=${s.cpu.tilt}`);
    if (i === 20) await t.shot('rising-star-air');
  }
  t.log(traj.join('\n      '));
  await t.expect.event('codeFire', (e) => e.combo === 'risingStar', 'Rising Star fired');
  const lands = await t.events('land');
  t.log('land events', JSON.stringify(lands));
  t.expect(maxY > 1, `CPU launched (max y ${maxY})`);
  await t.expect.event('land', (e) => e.fighter === 'cpu' && e.hard, 'CPU hard-lands after launch');
  s = await t.step(40);
  t.log('after landing cpu', s.cpu.state, s.cpu.pos, 'tilt', s.cpu.tilt);
  t.expect.eq(s.cpu.pos.y, 0, 'CPU on the floor');
  t.expect.eq(s.cpu.state, 'idle', 'CPU gets back up to idle');
  t.expect.eq(s.cpu.tilt, 0, 'tilt reset after land');
  await t.shot('after-land');
}
