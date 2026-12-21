export default async function (t) {
  await t.reseed(4);
  await t.setup({ ai: true, help: false, cpuMeter: 100 });
  let s = await t.state(), prev = s, shots = 0, prevLen = 0, typing = 0, typingMoved = 0;
  const seen = [];
  for (let i = 0; i < 60 * 30; i++) {
    s = await t.step(1, 1 / 60, 'none');
    if (s.cpu.code.length) {
      typing++;
      if (Math.hypot(s.cpu.pos.x - prev.cpu.pos.x, s.cpu.pos.z - prev.cpu.pos.z) > 1e-3) typingMoved++;
    }
    if (shots < 6 && s.cpu.code.length !== prevLen && s.cpu.code.length > 0) {
      seen.push(`f${s.frame}:${s.cpu.code.join('')}`);
      await t.step(1);
      await t.shot(`cpu-typing-${s.cpu.code.join('')}`, { animations: 'allow' });
      shots++;
    }
    prevLen = s.cpu.code.length;
    prev = s;
  }
  t.log(`cpu buffers: ${seen.join(' ')}`);
  t.log(`frames typing ${typing}, of which moving ${typingMoved}`);
  const keys = (await t.events('codeKey')).filter((e) => e.fighter === 'cpu');
  const gaps = keys.slice(1).map((e, i) => e.frame - keys[i].frame).filter((g) => g < 30);
  t.log(`cpu key gaps (frames): ${gaps.join(',')}`);
  t.expect(keys.length > 0, 'CPU typed keys');
  t.expect(gaps.every((g) => g >= 8), 'CPU types at a visible pace (>= 150 ms per key)');
  t.expect(typingMoved > 0, `CPU moves while typing (${typingMoved}/${typing} frames)`);
  const ult = await t.events('ultimateStart');
  t.expect(ult.some((e) => e.fighter === 'cpu'), 'CPU used its ultimate with a full meter');
}
