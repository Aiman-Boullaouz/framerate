export default async function (t) {
  let s = await t.setup({ help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55], cpuHp: 2 });
  await t.step(2);
  await t.press('KeyE');
  s = await t.step(125);
  let n = 0;
  for (let i = 0; i < 30 && n < 7; i++) {
    const prev = s;
    s = await t.step(1);
    if (s.cpu.pos.y < 0.6 || n > 0) {
      t.log(`${s.frame}: state=${s.cpu.state} pose=${s.cpu.pose} y=${s.cpu.pos.y} tilt=${s.cpu.tilt}`);
      await t.shot(`f${s.frame}-${s.cpu.state}-tilt${s.cpu.tilt}`, { animations: 'allow' });
      n++;
    }
  }
}
