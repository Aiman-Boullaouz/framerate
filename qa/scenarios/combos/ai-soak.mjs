export const seed = 3;
const CODES = ['→→↑', '↓→↓→', '↓↓↑', '↑↓←→↑↓'];

export default async function (t) {
  await t.setup({ ai: true, help: false, meter: 100, cpuMeter: 100, hp: 100000, cpuHp: 100000 });
  const bad = [];
  let active = 0, lastLog = 0;
  for (let i = 0; i < 2400; i++) {
    if (i % 90 === 45) {
      const s0 = await t.state();
      if (s0.player.state === 'idle' || s0.player.state === 'walk') await t.code(CODES[(i / 90 | 0) % 4]);
    }
    const s = await t.step(1, 1 / 60, 'none');
    const ev = await t.events();
    for (const e of ev.slice(lastLog)) {
      if (e.name === 'comboStart' || e.name === 'ultimateStart') active++;
      if (e.name === 'comboEnd' || e.name === 'ultimateEnd') active--;
    }
    lastLog = ev.length;
    for (const f of [s.player, s.cpu]) {
      if (f.state === 'special' && !f.locked) bad.push(`f${s.frame} ${f.id} special while unlocked`);
      if (f.locked && active <= 0) bad.push(`f${s.frame} ${f.id} locked with no combo running`);
      if (!f.locked && Math.max(Math.abs(f.pos.x), Math.abs(f.pos.z)) > 5.61) bad.push(`f${s.frame} ${f.id} out of ring ${JSON.stringify(f.pos)}`);
      if (f.hidden && active <= 0) bad.push(`f${s.frame} ${f.id} hidden with no combo`);
    }
    if (ev.length > 1500) { await t.clearEvents(); lastLog = 0; }
    if (s.phase !== 'fight') break;
  }
  const s = await t.state();
  t.log('end', s.frame, s.phase, 'hp', s.player.hp, s.cpu.hp);
  t.log('bad', bad.length, JSON.stringify(bad.slice(0, 10)));
  t.expect.eq(bad.length, 0, 'no stuck locks/special/out-of-ring during AI soak');
}
