const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };

export default async function (t) {
  let s = await t.setup(close);
  await t.step(2);
  await t.press('KeyE');
  const traj = [];
  for (let i = 0; i < 8; i++) {
    s = await t.step(1);
    traj.push(`${s.frame}:${s.player.state}/${s.cpu.state} stop=${s.time.stop} dt=${s.time.dt} cpuStun=${s.cpu.stun} cpuVel=${s.cpu.vel.z}`);
    if (i === 3) await t.shot('jab-impact');
  }
  t.log(traj.join('\n      '));
  const hit = await t.expect.event('hit', (e) => e.kind === 'jab' && e.attacker === 'player', 'E punch connects on a standing CPU');
  t.log('jab hit', JSON.stringify(hit));
  s = await t.step(40);
  t.expect.eq(s.cpu.hp, 98, 'punch deals 2');
  t.expect.near(s.player.meter, 6.4, 0.01, 'attacker meter +6.4 (same as v1)');
  t.expect.near(s.cpu.meter, 4, 0.01, 'victim meter +4 (same as v1)');
  t.expect.eq(s.cpu.state, 'idle', 'CPU recovers to idle after hitstun');
  t.expect.eq(s.player.state, 'idle', 'player back to idle after the punch');

  s = await t.setup(close);
  await t.step(2);
  await t.press('KeyK');
  await t.press('KeyJ');
  await t.hold('KeyL', 20);
  await t.click('right');
  await t.down('ShiftLeft');
  s = await t.step(10);
  await t.up('ShiftLeft');
  await t.expect.noEvent('swing', null, 'K, J, L, RMB and SHIFT do nothing');
  t.expect(s.player.state === 'idle' && s.cpu.hp === 100, `player idle, CPU untouched (${s.player.state})`);

  for (const lead of [0, 3]) {
    s = await t.setup(close);
    await t.step(2);
    await t.cpu({ quickstep: true, move: { x: -1, z: 0 } });
    if (lead) await t.step(lead);
    await t.press('KeyE');
    s = await t.step(30);
    await t.expect.noEvent('hit', null, `punch vs left sidestep (lead ${lead}) does not land`);
    await t.expect.event('whiff', (e) => e.attacker === 'player' && e.kind === 'jab', `punch whiffs vs left sidestep (lead ${lead})`);
  }

  s = await t.setup(close);
  await t.step(2);
  await t.cpu({ quickstep: true });
  await t.step(2);
  await t.press('KeyE');
  s = await t.step(30);
  const w = await t.expect.event('whiff', (e) => e.attacker === 'player', 'punch whiffs vs a backstep');
  t.expect(w && !w.dodged, 'a backstep whiff is not flagged dodged (out of range)');

  s = await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await t.press('KeyE');
  s = await t.step(30);
  const w2 = await t.expect.event('whiff', (e) => e.attacker === 'player', 'punch at 4 m whiffs');
  t.expect(w2 && !w2.dodged, 'far whiff not dodged');
  await t.expect.event('swing', (e) => e.fighter === 'player' && e.kind === 'jab', 'swing event emitted');
}
