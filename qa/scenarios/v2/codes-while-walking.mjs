const FREE = ['idle', 'walk'];

export default async function (t) {
  let s = await t.setup({ help: false, playerPos: [0, -2.5], cpuPos: [0, 2.5] });
  const z0 = s.player.pos.z;
  await t.down('KeyW');
  await t.step(5);
  await t.press('ArrowRight');
  s = await t.step(3);
  t.expect.eq(s.player.code.join(''), 'R', 'arrow typed while holding W (no Shift)');
  t.expect.eq(s.player.state, 'walk', 'still walking while typing');
  await t.press('ArrowRight');
  s = await t.step(3);
  await t.shot('typing-while-walking');
  t.expect(s.player.pos.z > z0 + 0.4, `player kept walking while typing (z ${z0} -> ${s.player.pos.z})`);
  await t.press('ArrowUp');
  await t.up('KeyW');
  await t.expect.event('codeFire', (e) => e.fighter === 'player' && e.combo === 'flashStep', '→→↑ fired Flash Step mid-walk');
  for (let i = 0; i < 200 && !(await t.events('comboEnd')).length; i++) await t.step(1, 1 / 60, 'none');

  s = await t.setup({ help: false, playerPos: [0, -1.5], cpuPos: [0, 1.5] });
  const x0 = s.player.pos.x;
  await t.down('KeyD');
  await t.step(3);
  await t.code('↓↓', 4);
  s = await t.state();
  t.expect(s.player.code.join('') === 'DD' && s.player.state === 'walk', `DD typed while circling (state ${s.player.state})`);
  t.expect(Math.abs(s.player.pos.x - x0) > 0.2, `player kept circling while typing (x ${x0} -> ${s.player.pos.x})`);
  await t.code('↑');
  await t.up('KeyD');
  await t.expect.event('codeFire', (e) => e.fighter === 'player' && e.combo === 'risingStar', '↓↓↑ fired Rising Star while circling');
  for (let i = 0; i < 200 && !(await t.events('comboEnd')).length; i++) await t.step(1, 1 / 60, 'none');

  s = await t.setup({ help: false, playerPos: [0, -2], cpuPos: [0, 2] });
  await t.code('→→', 3);
  await t.down('KeyA');
  await t.press('Space');
  await t.up('KeyA');
  s = await t.state();
  await t.expect.event('quickstep', (e) => e.fighter === 'player', 'typing does not stop dodging');
  t.expect.eq(s.player.code.join(''), 'RR', 'buffer survives the dodge');
  const states = { [s.frame]: s.player.state };
  await t.down('ArrowUp');
  s = await t.step(1, 1 / 60, 'none');
  await t.up('ArrowUp');
  states[s.frame] = s.player.state;
  for (let i = 0; i < 60; i++) {
    s = await t.step(1, 1 / 60, 'none');
    states[s.frame] = s.player.state;
  }
  const fire = (await t.events('codeFire')).find((e) => e.fighter === 'player');
  const dropped = (await t.events('codeClear')).find((e) => e.fighter === 'player' && e.reason === 'dropped');
  t.log('fire frame', fire?.frame, 'state before it', fire && states[fire.frame], 'dropped', !!dropped);
  t.expect(fire ? FREE.includes(states[fire.frame]) : !!dropped, 'a match during the dodge fires only once free (or is dropped after FIRE_HOLD)');
}
