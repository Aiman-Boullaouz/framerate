async function run(t, label, endName, shots, max = 500) {
  for (let n = 1; n <= max; n++) {
    await t.step(1);
    if (shots.includes(n)) await t.shot(`${label}-f${n}`);
    if ((await t.events(endName)).length && n > Math.max(...shots)) return n;
  }
  return max;
}

export default async function (t) {
  await t.setup({ help: false, playerPos: [4.2, 4.2], cpuPos: [5.5, 5.5], meter: 100 });
  await t.code('↑↓←→↑↓');
  await run(t, 'corner-ult', 'ultimateEnd', [20, 60, 90, 130, 175]);

  await t.setup({ help: false, playerPos: [0, -1.5], cpuPos: [0, 1.5], meter: 100, cpuHp: 20 });
  await t.code('↑↓←→↑↓');
  let s;
  for (let n = 1; n < 500; n++) {
    s = await t.step(1);
    if ([185, 195, 230].includes(n)) await t.shot(`ult-ko-f${n}`);
    if (s.phase === 'ko' && s.phaseT > 1.3 && (await t.events('ultimateEnd')).length) break;
  }
  await t.step(30);
  await t.shot('ult-ko-result');

  await t.setup({ help: false, playerPos: [0, 4.0], cpuPos: [0, 5.5] });
  await t.code('↓↓↑');
  await run(t, 'rope-star', 'comboEnd', [6, 20]);
}
