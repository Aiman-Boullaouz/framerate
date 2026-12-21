const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };

export default async function (t) {
  let s = await t.setup(close);
  await t.step(2);
  await t.click('left');
  s = await t.step(30);
  await t.expect.event('swing', (e) => e.fighter === 'player' && e.kind === 'jab', 'LMB swings a punch');
  await t.expect.event('hit', (e) => e.kind === 'jab', 'LMB punch lands');

  s = await t.setup(close);
  await t.step(2);
  await t.click('right');
  s = await t.step(40);
  await t.expect.noEvent('swing', null, 'RMB does nothing');
  const cm = await t.page.evaluate(() => {
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.querySelector('canvas').dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  t.expect(cm, 'context menu suppressed on canvas');

  s = await t.setup({ ...close, help: true });
  await t.step(2);
  await t.shot('help-visible');
  const top = await t.page.evaluate(() => { const e = document.elementFromPoint(640, 360); return e.tagName + '.' + e.className; });
  t.log('element at center with help visible', top);
  await t.click('left');
  s = await t.step(30);
  await t.expect.event('swing', (e) => e.fighter === 'player', 'LMB works with the help panel visible');
  for (const [x, y] of [[100, 650], [1150, 60], [640, 700]]) {
    await t.setup({ ...close, help: true });
    await t.step(1);
    const el = await t.page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName + '.' + e.className; }, [x, y]);
    await t.page.mouse.move(x, y);
    await t.page.mouse.down({ button: 'left' });
    await t.step(1);
    await t.page.mouse.up({ button: 'left' });
    await t.step(20);
    const sw = await t.events('swing');
    t.log(`click at ${x},${y} on ${el}: swings ${sw.length}`);
    t.expect(sw.length === 1, `LMB at ${x},${y} (over ${el}) swings`);
  }

  s = await t.setup(close);
  await t.step(2);
  await t.page.mouse.move(640, 360);
  for (let i = 0; i < 10; i++) {
    await t.page.mouse.down({ button: 'left' });
    await t.step(1);
    await t.page.mouse.up({ button: 'left' });
    await t.step(2);
  }
  s = await t.step(40);
  const sw = await t.events('swing');
  t.log('mouse mash swings', sw.map((e) => `${e.frame}:${e.kind}`).join(' '), 'cpu hp', s.cpu.hp);
  t.expect(sw.length >= 2, 'mouse mash produces several punches');
  t.expect(['idle', 'walk'].includes(s.player.state), `player recovers (state ${s.player.state})`);
}
