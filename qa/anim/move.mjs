export default async function (t) {
  const a = t.args;
  const dist = +(a.dist ?? 1.6), n = +(a.frames ?? 40);
  await t.setup({ playerPos: [0, -dist / 2], cpuPos: [0, dist / 2], help: false, meter: 100 });
  await t.step(+(a.settle ?? 10));
  if (a.code) await t.code(a.code);
  else if (a.key) {
    const keys = a.key.split(',');
    for (const k of keys) await t.down(k);
    await t.step(1);
    for (const k of keys) await t.up(k);
  } else if (!a.pose) throw new Error('give pose=<name>, code=<arrows> or key=<KeyE[,Space]>');
  await t.strip(a.label ?? 'strip', n, {
    view: a.view ?? 'side',
    every: +(a.every ?? 1),
    pose: a.pose ?? null,
    who: a.who ?? 'player',
    cols: +(a.cols ?? 8),
  });
}
