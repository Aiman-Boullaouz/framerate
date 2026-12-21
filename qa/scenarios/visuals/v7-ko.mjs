const hideUI = (t, on) => t.page.evaluate((on) => { document.getElementById('ui').style.visibility = on ? 'hidden' : ''; }, on);
export default async function (t) {
  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], cpuHp: 2, help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(12);
  for (const n of [20, 40, 40]) {
    await t.step(n);
    await t.shot(`ko-ui-${n}`, { animations: 'allow' });
    await hideUI(t, true);
    await t.shot(`ko-noui-${n}`, { animations: 'allow' });
    await hideUI(t, false);
    const s = await t.state();
    t.log(JSON.stringify({ phaseT: s.phaseT, cpu: s.cpu.pos, cpuState: s.cpu.state, banner: await t.page.evaluate(() => { const b = document.querySelector('#ui .banner'); const r = b.getBoundingClientRect(); return [b.className, b.textContent, getComputedStyle(b).opacity, getComputedStyle(b).transform, r.top, r.height]; }) }));
  }
}
