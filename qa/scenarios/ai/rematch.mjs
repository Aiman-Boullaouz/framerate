const N = (t, n, r = 'none') => t.step(n, 1 / 60, r);

async function untilKO(t, max) {
  let s = await t.state();
  for (let i = 0; i < max && s.phase !== 'ko'; i += 30) s = await N(t, 30);
  return s;
}

function checkFresh(t, s, tag) {
  const c = s.cpu;
  t.expect.eq(c.hp, 100, `${tag}: cpu hp 100`);
  t.expect.eq(c.meter, 0, `${tag}: cpu meter 0`);
  t.expect(c.state === 'idle' && !c.locked && !c.hidden && !c.ko && !c.attack, `${tag}: cpu idle/unlocked/visible/not ko (${c.state} locked=${c.locked} hidden=${c.hidden})`);
  t.expect(c.cooldowns.flashStep === 0 && c.cooldowns.phantomRush === 0 && c.cooldowns.risingStar === 0, `${tag}: cpu cooldowns 0 ${JSON.stringify(c.cooldowns)}`);
  t.expect(c.code.length === 0, `${tag}: cpu code buffer empty`);
  t.expect(Math.abs(c.pos.x) < 1e-3 && Math.abs(c.pos.z - 2) < 1e-3 && c.pos.y === 0, `${tag}: cpu at spawn ${JSON.stringify(c.pos)}`);
  t.expect(c.tilt === 0, `${tag}: cpu tilt 0`);
}

export default async function (t) {
  await t.reseed(3);
  await t.setup({ ai: true, help: false });
  let s = await untilKO(t, 60 * 60);
  t.expect.eq(s.winner, 'cpu', 'idle player loses');
  s = await N(t, 70, 'each');
  await t.shot('ko-screen');
  const round = s.round;
  await t.down('KeyR'); s = await N(t, 1, 'each'); await t.up('KeyR');
  t.expect.eq(s.round, round + 1, 'R started a new round');
  t.expect.eq(s.phase, 'intro', 'new round is in its intro');
  checkFresh(t, s, 'after R');
  await t.shot('rematch-intro');
  let moved = false;
  for (let i = 0; i < 85; i++) {
    s = await N(t, 1);
    if (s.phase === 'intro') {
      const it = s.cpu.intent;
      if (it.move.x || it.move.z || it.jab || it.quickstep || it.codeKeys.length) moved = true;
    }
  }
  t.expect(!moved, 'CPU intent is empty during the intro');
  t.expect.eq(s.phase, 'fight', 'fight phase after intro');
  const p0 = s.cpu.pos;
  s = await N(t, 120);
  await N(t, 1, 'each');
  await t.shot('rematch-fighting');
  const ev = await t.events();
  t.expect(Math.hypot(s.cpu.pos.x - p0.x, s.cpu.pos.z - p0.z) > 0.3 || ev.some((e) => e.name === 'swing' && e.fighter === 'cpu'), 'CPU acts in the new round');
  s = await untilKO(t, 60 * 60);
  t.expect.eq(s.winner, 'cpu', 'CPU wins round 2 against idle player too');

  await t.reseed(5);
  await t.setup({ ai: true, help: false, hp: 4, cpuMeter: 100, playerPos: [0, -1.5], cpuPos: [0, 1.5] });
  for (const k of ['U', 'D', 'L', 'R', 'U', 'D']) await t.cpu({ codeKeys: [k] }, 1);
  s = await N(t, 10);
  await t.expect.event('ultimateStart', (e) => e.fighter === 'cpu', 'CPU ultimate started');
  await t.setup({ restart: false, ai: true });
  s = await untilKO(t, 600);
  t.expect.eq(s.winner, 'cpu', 'CPU ultimate KOs the player');
  s = await N(t, 65);
  t.log(`at R: cpu state=${s.cpu.state} locked=${s.cpu.locked} hidden=${s.cpu.hidden} player locked=${s.player.locked} hidden=${s.player.hidden}`);
  await t.down('KeyR'); s = await N(t, 1, 'each'); await t.up('KeyR');
  t.expect.eq(s.phase, 'intro', 'R mid-ultimate restarts');
  checkFresh(t, s, 'R mid-ultimate');
  t.expect(!s.player.hidden && !s.player.locked && s.player.hp === 100, 'player reset too');
  s = await N(t, 200);
  await N(t, 1, 'each');
  await t.shot('after-mid-ult-rematch');
  const late = (await t.events()).filter((e) => ['ultimateEnd', 'hit', 'blink'].includes(e.name) && e.frame > s.frame - 200);
  t.log(`late events after rematch: ${late.map((e) => e.name + ':' + (e.attacker ?? e.fighter)).join(',')}`);
  t.expect(!late.some((e) => e.name === 'hit' && e.kind === 'ultimate'), 'no ultimate hits leak into the new round');
  t.expect(s.cpu.state === "special" || (!s.cpu.locked && !s.player.locked), "nobody stuck locked in the new round");
}
