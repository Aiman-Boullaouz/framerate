export default async function (t) {
  await t.setup({ help: true });
  await t.step(30);
  await t.shot('neutral-help-on');
  t.log('stats', JSON.stringify(await t.canvasStats()));

  await t.press('KeyH');
  await t.step(20);
  await t.shot('help-off');
  t.expect(await t.page.evaluate(() => document.querySelector('#ui .help').classList.contains('off')), 'H hides help');
  await t.press('KeyH');
  await t.step(20);
  t.expect(await t.page.evaluate(() => !document.querySelector('#ui .help').classList.contains('off')), 'H shows help again');
  await t.press('KeyH');
  await t.step(5);

  await t.setup({ playerPos: [0, -0.5], cpuPos: [0, 0.5], help: false });
  await t.step(30);
  await t.shot('close-range');

  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.step(5);
  await t.hold('KeyA', 45);
  await t.shot('circling-left-45f');
  await t.hold('KeyD', 90);
  await t.shot('circling-right-90f');

  await t.setup({ playerPos: [0, -0.8], cpuPos: [0, 0.8], help: false });
  await t.step(3);
  await t.cpu({ move: { x: 1, z: 0 } }, 20);
  await t.press('KeyE');
  await t.step(4);
  await t.shot('punch-lunge');
  await t.step(20);
  await t.shot('after-punch');
  t.log('punch events', JSON.stringify((await t.events()).map((e) => e.name)));
}
