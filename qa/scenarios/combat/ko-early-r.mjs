export default async function (t) {
  let s = await t.setup({ help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55], cpuHp: 2 });
  const r0 = s.round;
  await t.step(2);
  await t.press('KeyE');
  s = await t.step(20, 1 / 60, 'none');
  t.expect.eq(s.phase, 'ko', 'KO');
  await t.press('KeyR');
  s = await t.state();
  t.expect.eq(s.phase, 'ko', 'R within the first second is ignored');
  t.expect.eq(s.round, r0, 'still the same round');
  s = await t.step(60, 1 / 60, 'none');
  await t.down('KeyR');
  s = await t.step(1, 1 / 60, 'none');
  await t.up('KeyR');
  t.expect.eq(s.round, r0 + 1, 'R after 1 s rematches');
}
