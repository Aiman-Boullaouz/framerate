export default async function (t) {
  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(30);
  await t.expect.event('hit', (e) => e.kind === 'jab' && e.victim === 'cpu', 'control: a jab lands on a CPU standing still');

  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.shot('before');
  await t.cpu({ quickstep: true, move: { x: 1, z: 0 } });
  await t.step(3);
  await t.press('KeyE');
  await t.step(5);
  await t.shot('player-jab-vs-cpu-sidestep');
  await t.step(30);
  await t.expect.event('quickstep', (e) => e.fighter === 'cpu', 'CPU quickstepped sideways');
  await t.expect.event('swing', (e) => e.fighter === 'player' && e.kind === 'jab', 'E key started a jab');
  await t.expect.noEvent('hit', null, 'the jab did not connect');
  await t.expect.event('whiff', (e) => e.attacker === 'player' && e.dodged, 'the jab whiffed (dodged)');
  const s = await t.state();
  t.expect.eq(s.cpu.hp, 100, 'CPU hp untouched');

  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.down('KeyD');
  await t.press('Space');
  await t.up('KeyD');
  await t.step(2);
  await t.cpu({ jab: true });
  await t.step(5);
  await t.shot('player-quickstep-vs-cpu-jab');
  await t.step(30);
  await t.expect.event('quickstep', (e) => e.fighter === 'player' && e.dir.x > 0, 'SPACE + D quickstepped the player right');
  await t.expect.noEvent('hit', null, 'the CPU jab did not connect');
  await t.expect.event('whiff', (e) => e.attacker === 'cpu' && e.dodged, 'the CPU jab whiffed (dodged)');
}
