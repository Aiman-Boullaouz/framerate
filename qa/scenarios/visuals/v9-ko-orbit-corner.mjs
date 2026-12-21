const hideUI = (t, on) => t.page.evaluate((on) => { document.getElementById('ui').style.visibility = on ? 'hidden' : ''; }, on);
export default async function (t) {
  await t.setup({ playerPos: [-4.4, 2.6], cpuPos: [-5.6, 2.9], cpuHp: 2, help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(12);
  for (let i = 0; i < 6; i++) {
    await t.step(90);
    await t.shot(`ko-orbit-${i}`);
  }

  await t.setup({ meter: 100, playerPos: [4.2, 4.2], cpuPos: [5.6, 5.6], help: false });
  await t.step(3);
  await t.code('↑↓←→↑↓');
  for (let i = 0; i < 300 && !(await t.events('hit')).some((e) => e.dmg === 16); i++) await t.step(1);
  await hideUI(t, true);
  for (let i = 0; i < 10; i++) {
    await t.step(5);
    const s = await t.state();
    t.log(i, 'cpu', JSON.stringify(s.cpu.pos), s.cpu.state, 'pl', JSON.stringify(s.player.pos), s.player.state, 'scale', s.time.scale);
    await t.shot(`corner-finisher-${i}`);
  }
  await hideUI(t, false);
}
