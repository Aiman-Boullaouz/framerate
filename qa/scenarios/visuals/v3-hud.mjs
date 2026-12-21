const q = (t, fn) => t.page.evaluate(fn);
export default async function (t) {
  await t.setup({ phase: 'intro', help: false });
  await t.step(10);
  await t.shot('round-banner', { animations: 'allow' });
  await t.step(75);
  await t.shot('fight-banner', { animations: 'allow' });
  t.expect.eq((await t.state()).phase, 'fight', 'intro went to fight');
  await t.step(80);
  await t.shot('fight-banner-gone', { animations: 'allow' });
  t.log('banner', await q(t, () => { const b = document.querySelector('#ui .banner'); return b.className + ' op=' + getComputedStyle(b).opacity; }));

  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(5);
  await t.shot('bar-just-hit', { animations: 'allow' });
  const w1 = await q(t, () => [...document.querySelectorAll('#ui .plate.right .bar i')].map((e) => e.style.width));
  await t.step(60);
  await t.shot('bar-drained', { animations: 'allow' });
  const w2 = await q(t, () => [...document.querySelectorAll('#ui .plate.right .bar i')].map((e) => e.style.width));
  t.log('cpu bar widths chunk/fill', JSON.stringify(w1), JSON.stringify(w2), 'hp', (await t.state()).cpu.hp);
  t.expect(w2[0] === w2[1], 'chunk drained to fill');

  await t.setup({ meter: 100, help: false });
  await t.step(10);
  await t.shot('meter-full-glow', { animations: 'allow' });
  t.expect(await q(t, () => document.querySelector('#ui .meter').classList.contains('ready')), 'meter has ready class');
  await t.setup({ meter: 60, help: false });
  await t.step(5);
  t.expect(await q(t, () => !document.querySelector('#ui .meter').classList.contains('ready')), 'meter not ready at 60 after a restart');
  await t.shot('meter-60');

  await t.setup({ help: false });
  await t.step(3);
  t.expect(await q(t, () => !document.querySelector('#ui .codebox').classList.contains('on')), 'codebox hidden when not typing');
  await t.press('ArrowRight');
  await t.step(2);
  await t.press('ArrowRight');
  await t.step(2);
  await t.shot('typed-RR');
  t.expect(await q(t, () => document.querySelector('#ui .codebox').classList.contains('on')), 'codebox shows while typing (no Shift)');
  await t.press('ArrowLeft');
  await t.step(3);
  await t.shot('typed-miss', { animations: 'allow' });
  await t.step(60);
  t.expect(await q(t, () => !document.querySelector('#ui .codebox').classList.contains('on')), 'codebox hides after a miss');
  await t.press('ArrowDown');
  await t.step(150);
  t.expect(await q(t, () => !document.querySelector('#ui .codebox').classList.contains('on')), 'codebox hides after the code timeout');

  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.code('RRU');
  await t.step(60);
  await t.shot('flashstep-cooldown-1s');
  const cd1 = await q(t, () => [...document.querySelectorAll('#ui .card')].map((c) => c.querySelector('.cd').style.height + ' ' + c.querySelector('em').textContent + ' ' + c.className));
  t.log('cards', JSON.stringify(cd1));
  await t.step(200, 1 / 60, 'last');
  await t.shot('flashstep-cooldown-ready');
  const cd2 = await q(t, () => [...document.querySelectorAll('#ui .card')].map((c) => c.querySelector('.cd').style.height + ' ' + c.querySelector('em').textContent + ' ' + c.className));
  t.log('cards', JSON.stringify(cd2));

  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], cpuHp: 2, help: false });
  await t.step(2);
  await t.press('KeyE');
  await t.step(12);
  await t.shot('ko-banner', { animations: 'allow' });
  await t.step(100);
  await t.shot('ko-result', { animations: 'allow' });
  const s = await t.state();
  t.expect.eq(s.phase, 'ko', 'ko phase');
  await t.press('KeyR');
  await t.step(10);
  await t.shot('after-rematch', { animations: 'allow' });
  t.log('after rematch', JSON.stringify(await q(t, () => ({ banner: document.querySelector('#ui .banner').className, result: document.querySelector('#ui .result').className }))), (await t.state()).phase);
}
