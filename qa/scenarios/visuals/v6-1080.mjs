export default async function (t) {
  await t.page.setViewportSize({ width: 1920, height: 1080 });
  await t.page.waitForTimeout(100);
  await t.setup({ help: true, meter: 100 });
  await t.step(20);
  await t.shot('1080-neutral');
  const s = await t.canvasStats();
  t.log(JSON.stringify(s));
  t.expect(s.w === 1920 && s.h === 1080, `canvas buffer ${s.w}x${s.h}`);
  await t.press('ArrowUp');
  await t.step(3);
  await t.shot('1080-code');
  await t.step(3);
  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(4);
  await t.shot('1080-hit');
}
