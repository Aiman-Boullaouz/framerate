export const CODES = { flashStep: '→→↑', phantomRush: '↓→↓→', risingStar: '↓↓↑', ultimate: '↑↓←→↑↓' };

export async function ringRun(t, { label, playerPos, cpuPos, combo, by = 'player', shotsAt = [] }) {
  const ult = combo === 'ultimate';
  await t.setup({ playerPos, cpuPos, help: false, meter: 100, cpuMeter: 100 });
  if (by === 'player') await t.code(CODES[combo]);
  else {
    const keys = [...CODES[combo]].map((c) => ({ '↑': 'U', '↓': 'D', '←': 'L', '→': 'R' })[c]);
    for (const k of keys) await t.cpu({ codeKeys: [k] });
    await t.step(keys.length, 1 / 60, 'none');
  }
  const endName = ult ? 'ultimateEnd' : 'comboEnd';
  if (!(await t.events('codeFire')).length) {
    t.expect(false, `${label}: ${combo} did not fire`);
    return null;
  }
  let worst = { v: 0 }, n = 0, s;
  const lim = 6;
  while (n < 600) {
    const shoot = shotsAt.includes(n);
    s = await t.step(1, 1 / 60, shoot ? 'each' : 'none');
    n++;
    if (shoot) await t.shot(`${label}-${combo}-f${n}`);
    for (const f of [s.player, s.cpu]) {
      const v = Math.max(Math.abs(f.pos.x), Math.abs(f.pos.z));
      if (v > worst.v) worst = { v, id: f.id, frame: n, pos: f.pos, hidden: f.hidden, locked: f.locked, state: f.state };
    }
    if ((await t.events(endName)).length) break;
  }
  for (let i = 0; i < 90; i++) {
    s = await t.step(1, 1 / 60, i === 89 ? 'each' : 'none');
    for (const f of [s.player, s.cpu]) {
      const v = Math.max(Math.abs(f.pos.x), Math.abs(f.pos.z));
      if (v > worst.v) worst = { v, id: f.id, frame: n + i, pos: f.pos, hidden: f.hidden, locked: f.locked, state: f.state, after: true };
    }
  }
  await t.shot(`${label}-${combo}-after`);
  t.log(label, combo, 'frames', n, 'worst', JSON.stringify(worst));
  t.expect(worst.v <= lim, `${label} ${combo}: nobody past the ropes (worst ${worst.id} ${worst.v.toFixed(2)} at f${worst.frame}${worst.hidden ? ' hidden' : ''})`);
  t.expect(!s.player.locked && !s.cpu.locked && s.player.state !== 'special' && s.cpu.state !== 'special', `${label} ${combo}: unlocked, no special after`);
  return { worst, s };
}
