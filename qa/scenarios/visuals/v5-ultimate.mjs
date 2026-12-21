async function run(t, tag, setupOpts) {
  await t.setup({ meter: 100, help: false, ...setupOpts });
  await t.step(5);
  await t.code('↑↓←→↑↓');
  const stats = [];
  for (let i = 0; i < 12; i++) {
    await t.step(8);
    const s = await t.canvasStats();
    stats.push([i, s.mean, s.darkFrac]);
    if ([1, 4, 6, 7, 8, 9, 10].includes(i)) await t.shot(`${tag}-${i}`);
  }
  for (let i = 0; i < 40 && !(await t.events('ultimateEnd')).length; i++) await t.step(5);
  t.log(tag, JSON.stringify(stats));
  await t.step(2);
  await t.shot(`${tag}-end`);
  await t.step(30);
  await t.shot(`${tag}-end+30`);
  t.log(tag, 'end', JSON.stringify(await t.canvasStats()));
}
export default async function (t) {
  await run(t, 'center', { playerPos: [0, -1.5], cpuPos: [0, 1.5] });
  await run(t, 'corner', { playerPos: [4.2, 4.2], cpuPos: [5.6, 5.6] });
}
