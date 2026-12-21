const K = { U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' };

async function both(t, pKeys, cKeys, offset = 0, pOff = 0) {
  const n = Math.max(pKeys.length + pOff, cKeys.length + offset);
  for (let i = 0; i < n; i++) {
    const ck = i - offset >= 0 && i - offset < cKeys.length ? [cKeys[i - offset]] : [];
    await t.cpu({ codeKeys: ck });
  }
  for (let i = 0; i < n; i++) {
    const pk = pKeys[i - pOff];
    if (pk) await t.down(K[pk]);
    await t.step(1);
    if (pk) await t.up(K[pk]);
  }
}

async function finish(t, label) {
  let s;
  for (let i = 0; i < 600; i++) {
    s = await t.step(1, 1 / 60, 'none');
    const ends = [...(await t.events('comboEnd')), ...(await t.events('ultimateEnd'))];
    const starts = [...(await t.events('comboStart')), ...(await t.events('ultimateStart'))];
    if (ends.length >= starts.length && !s.player.locked && !s.cpu.locked) break;
  }
  s = await t.step(60, 1 / 60, 'last');
  await t.shot(`${label}-after`);
  const fires = await t.events('codeFire');
  t.log(label, 'fires', JSON.stringify(fires.map((e) => [e.frame, e.fighter, e.combo])));
  t.log(label, 'cooldowns p', JSON.stringify(s.player.cooldowns), 'c', JSON.stringify(s.cpu.cooldowns), 'meters', s.player.meter, s.cpu.meter);
  t.log(label, 'hp', s.player.hp, s.cpu.hp, 'states', s.player.state, s.cpu.state);
  t.expect(fires.length >= 1, `${label}: at least one combo fired`);
  t.expect(!s.player.locked && !s.cpu.locked && !s.player.hidden && !s.cpu.hidden && s.player.state !== 'special' && s.cpu.state !== 'special', `${label}: both free and visible afterwards`);
  return { s, fires };
}

export default async function (t) {
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await both(t, ['R', 'R', 'U'], ['R', 'R', 'U']);
  await finish(t, 'same-frame-flash');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await both(t, ['R', 'R', 'U'], ['R', 'R', 'U'], 0, 1);
  await finish(t, 'cpu-one-frame-earlier');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false, meter: 100, cpuMeter: 100 });
  await both(t, ['U', 'D', 'L', 'R', 'U', 'D'], ['U', 'D', 'L', 'R', 'U', 'D']);
  await t.step(20);
  await t.shot('double-ult-charge');
  await finish(t, 'same-frame-ult');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false, meter: 100 });
  await both(t, ['U', 'D', 'L', 'R', 'U', 'D'], ['D', 'D', 'U'], 2);
  await t.shot('ult-vs-star-cpu-first');
  await finish(t, 'ult-vs-star');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await both(t, ['D', 'R', 'D', 'R'], ['D', 'D', 'U'], 1);
  await finish(t, 'rush-vs-star');

  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.cpu({ codeKeys: ['D'] });
  await t.cpu({ codeKeys: ['D'] });
  await t.code('→→↑');
  for (let i = 0; i < 80 && !(await t.events('comboEnd')).length; i++) await t.step(1, 1 / 60, 'none');
  const s = await t.state();
  t.log('cpu typed DD then got comboed: state', s.cpu.state, 'buf', s.cpu.code.join(''));
  t.expect.eq(s.cpu.code.length, 0, 'cpu buffer wiped by being comboed');
  await t.expect.event('codeClear', (e) => e.fighter === 'cpu' && e.reason === 'hit', 'codeClear reason hit for the cpu');
}
