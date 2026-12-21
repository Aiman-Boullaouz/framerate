const hideUI = (t, on) => t.page.evaluate((on) => { document.getElementById('ui').style.visibility = on ? 'hidden' : ''; }, on);
export default async function (t) {
  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.step(5);
  await t.down('KeyD');
  for (const n of [10, 20, 30, 30]) {
    await t.step(n);
    await t.shot(`circle-right-${n}`);
  }
  await t.up('KeyD');
  await t.step(30);
  await t.shot('circle-right-settled');

  await t.setup({ playerPos: [0, -0.6], cpuPos: [0, 0.6], help: false });
  await t.step(5);
  await t.hold('KeyD', 30);
  await t.shot('circle-right-close-30');

  await t.setup({ playerPos: [-5.6, -4.5], cpuPos: [-1.5, -1.0], help: false });
  await t.step(45, 1 / 60, 'last');
  await t.shot('backed-off-sw');

  await t.setup({ playerPos: [-4.4, 2.6], cpuPos: [-5.6, 2.9], cpuHp: 2, help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(12);
  for (let i = 0; i < 6; i++) {
    await t.step(90, 1 / 60, 'last');
    await hideUI(t, true);
    await t.shot(`ko-orbit-${i}`);
    await hideUI(t, false);
  }

  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(4);
  await t.step(200);
  await t.shot('splat-after-3.5s-each');

  await t.setup({ meter: 100, playerPos: [4.2, 4.2], cpuPos: [5.6, 5.6], help: false });
  await t.step(3);
  await t.code('↑↓←→↑↓');
  for (let i = 0; i < 80 && !(await t.events('hit')).some((e) => e.dmg === 16); i++) await t.step(1);
  await hideUI(t, true);
  for (let i = 0; i < 8; i++) {
    await t.step(4);
    const s = await t.state();
    t.log(i, JSON.stringify(s.cpu.pos), JSON.stringify(s.player.pos), s.cpu.state, s.time.scale, s.time.stop);
    await t.shot(`corner-finisher-${i}`);
  }
  await hideUI(t, false);
}
