const force = (t, name, amount = 1) => t.page.evaluate(([n, a]) => {
  for (const r of Object.values(window.__rigs)) {
    r._set ??= r.setPose;
    r.setPose = n ? () => r._set(n, a, true) : r._set;
  }
}, [name, amount]);

const hideUI = (t) => t.page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; });

const SHOTS = [
  ['idle', 1], ['walk', 1], ['sidestep', 1], ['jab', 0], ['jab', 1],
  ['roll', 0.3], ['roll', 0.6], ['sideroll', 0.5], ['flip', 0.5],
  ['overhand', 0.15], ['overhand', 0.3], ['overhand', 0.6], ['overhand', 0.9],
  ['tornado', 0.15], ['tornado', 0.25], ['tornado', 0.5], ['tornado', 0.75],
  ['kick', 0.2], ['kick', 0.55], ['stumble', 1], ['dash', 1], ['ready', 1],
  ['hurt', 1], ['launch', 1], ['hook', 1], ['uppercut', 1], ['windup', 1], ['blink', 1], ['ko', 1],
];

export default async function (t) {
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await hideUI(t);
  t.expect(await t.page.evaluate(() => !!(window.__rigs?.player && window.__rigs?.cpu)), 'test registry exposes both rigs');
  for (const [n, a] of SHOTS) {
    await force(t, n, a);
    await t.step(n === 'walk' || n === 'sidestep' ? 6 : 1);
    await t.shot(`${n}-${a}`);
  }
  await force(t, null);
  await t.setup({ playerPos: [0, -1.5], cpuPos: [0, 1.5], help: false });
  await t.down('KeyW');
  await t.step(14);
  await t.shot('play-walk');
  await t.up('KeyW');
  await t.press('KeyE');
  await t.step(4);
  await t.shot('play-jab');
  await t.step(20);
  await t.down('KeyD');
  await t.press('Space');
  await t.up('KeyD');
  await t.step(3);
  await t.shot('play-dodge');
  await t.step(30);
  await t.shot('play-settle');
}
