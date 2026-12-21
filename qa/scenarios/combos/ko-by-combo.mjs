const CODES = { flashStep: '→→↑', phantomRush: '↓→↓→', risingStar: '↓↓↑', ultimate: '↑↓←→↑↓' };
const CPU = { flashStep: 'RRU', phantomRush: 'DRDR', risingStar: 'DDU', ultimate: 'UDLRUD' };

async function koRun(t, combo, { by = 'player', hp = 5, label = combo, shots = [] } = {}) {
  const ult = combo === 'ultimate';
  if (by === 'player') await t.setup({ help: false, playerPos: [0, -1.5], cpuPos: [0, 1.5], cpuHp: hp, meter: 100 });
  else await t.setup({ help: false, playerPos: [0, -1.5], cpuPos: [0, 1.5], hp, cpuMeter: 100 });
  if (by === 'player') await t.code(CODES[combo]);
  else {
    for (const k of CPU[combo]) await t.cpu({ codeKeys: [k] });
    await t.step(CPU[combo].length);
  }
  const loser = by === 'player' ? 'cpu' : 'player';
  let s, n = 0, koFrame = null, endFrame = null;
  while (n < 900) {
    s = await t.step(1, 1 / 60, shots.includes(n) ? 'each' : 'none');
    if (shots.includes(n)) await t.shot(`${label}-f${n}`, { animations: 'allow' });
    n++;
    if (koFrame == null && (await t.events('ko')).length) koFrame = n;
    if (endFrame == null && (await t.events(ult ? 'ultimateEnd' : 'comboEnd')).length) endFrame = n;
    if (endFrame != null && koFrame != null && s.phaseT > 1.2 && s[loser].state === 'ko') break;
  }
  await t.step(1);
  await t.shot(`${label}-ko-result`);
  s = await t.state();
  t.log(label, 'koFrame', koFrame, 'endFrame', endFrame, 'phase', s.phase, 'winner', s.winner, 'loser state', s[loser].state, JSON.stringify(s[loser].pos), 'hp', s[loser].hp);
  await t.expect.event('ko', (e) => e.winner === by && e.loser === loser, `${label}: ko event (winner ${by})`);
  t.expect.eq(s.phase, 'ko', `${label}: phase ko`);
  t.expect.eq(s.winner, by, `${label}: winner`);
  t.expect.eq(s[loser].hp, 0, `${label}: loser hp 0`);
  t.expect.eq(s[loser].state, 'ko', `${label}: loser lies in ko state`);
  t.expect(!s.player.locked && !s.cpu.locked && !s.player.hidden && s[by].state !== 'special', `${label}: unlocked, visible, not special`);
  const res = await t.page.evaluate(() => document.querySelector('#ui .result')?.textContent);
  t.expect(/press r/i.test(res ?? ''), `${label}: result banner shown (${res})`);
  await t.press('KeyR');
  s = await t.step(2);
  t.expect(s.round >= 2 && s.phase === 'intro' && s.player.hp === 100 && s.cpu.hp === 100, `${label}: R starts a fresh round`);
  return { koFrame, endFrame };
}

export default async function (t) {
  await koRun(t, 'flashStep', { shots: [6] });
  await koRun(t, 'phantomRush', { hp: 12, shots: [60, 75] });
  const hits = (await t.events()).length;
  await koRun(t, 'risingStar', { shots: [10, 40] });
  await koRun(t, 'ultimate', { hp: 20, shots: [150, 175, 200] });
  await koRun(t, 'phantomRush', { by: 'cpu', hp: 12, label: 'cpu-rush-kos-player', shots: [80] });

  await t.setup({ help: false, playerPos: [0, -1.5], cpuPos: [0, 1.5], cpuHp: 20, meter: 100 });
  await t.code(CODES.ultimate);
  let s;
  for (let i = 0; i < 600; i++) {
    s = await t.step(1, 1 / 60, 'none');
    if (s.phase === 'ko' && s.phaseT > 1.05) break;
  }
  const running = !(await t.events('ultimateEnd')).length;
  t.log('ultimate still running when rematch becomes legal:', running, 'player locked', s.player.locked);
  await t.press('KeyR');
  s = await t.step(5);
  await t.shot('rematch-mid-ultimate');
  t.expect(s.phase === 'intro' && !s.player.locked && !s.cpu.locked && !s.player.hidden && s.player.state === 'idle', 'rematch mid-combo gives a clean round');
  for (let i = 0; i < 100; i++) s = await t.step(1, 1 / 60, 'none');
  s = await t.step(1);
  await t.shot('rematch-mid-ultimate-fight');
  t.log('after rematch', s.phase, JSON.stringify(s.player.pos), JSON.stringify(s.cpu.pos), s.player.state, s.cpu.state);
  const lb = await t.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}
