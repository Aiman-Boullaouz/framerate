export default async function (t) {
  let s = await t.setup({ help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55], cpuHp: 2 });
  await t.step(2);
  await t.press('KeyE');
  let landed = null;
  for (let i = 0; i < 170; i++) {
    s = await t.step(1);
    if ([30, 80, 125].includes(i)) await t.shot(`ko-f${i}`, { animations: 'allow' });
    if (!landed && s.cpu.state === 'ko') { landed = s.frame; await t.shot('ko-land'); }
  }
  const ko = (await t.events('ko'))[0];
  t.log('ko frame', ko?.frame, 'land frame', landed, 'slowmo ends ~', ko && ko.frame + 108);
  t.expect(landed !== null, 'K.O. body lands');
  await t.shot('ko-end');
}
