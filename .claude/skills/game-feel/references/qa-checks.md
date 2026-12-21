# Headless feel invariants

Contents: how to run · what it checks · the scenario · how to read the freeze counts

Verified on 2026-12-20: 8/8 checks pass with `code=→→↑` (1 hit, 8 frozen frames) and with
`code=↓→↓→` (5 × 5 + 10 frozen frames). The two known defects log as `KNOWN DEFECT`.

Copy the scenario below to `qa/scenarios/feel/feel-invariants.mjs` and run:

```
npm run qa -- qa/scenarios/feel/feel-invariants.mjs                 # invariants, catch-all punch
npm run qa -- qa/scenarios/feel/feel-invariants.mjs code=→→↑         # + freeze per hit of a special
npm run qa -- qa/scenarios/feel/feel-invariants.mjs strict=1         # known defects become checks
```

What it checks, against the hooks in CLAUDE.md:

1. **Freeze length**: the frames with `t.state().time.dt === 0` right after a `hit` equal
   `ceil(ms × 0.06)`. With `code=`, it logs one line per hit (`t.events('hit')`) so you can
   compare each line with current-values.md.
2. **Time restored**: after a KO (hitstop plus `slowmo(0.2, 1.8)` at the same time) and after
   any special, `time.scale === 1` and `time.stop === 0`.
3. **Shake decays**: the camera's roll (shake is the only source of roll during normal follow)
   is above 0 just after a hit and below 1e-6 after 40 frames. It is read through
   `__game.aim`, which runs after `updateCamera`. Don't combine this with `t.strip`, which
   overwrites `aim`.
4. **A late input during the freeze registers**: E pressed on a frozen frame gives a second
   `swing`. Space pressed on a frozen frame gives a `quickstep`. Both currently fail
   (current-values.md, known defects 1 and 2), so they only log unless you pass `strict=1`. Once
   they are fixed, delete the `strict` gate.

Pass looks like: `PASS feel-invariants` with every check `ok`, and log lines with the freeze
frame counts. The FAIL output names the broken invariant.

```js
const close = { help: false, playerPos: [0, -0.55], cpuPos: [0, 0.55] };
const far = { help: false, playerPos: [0, -0.8], cpuPos: [0, 0.8] };
const ALL = { overhandDrop: 0, tornadoKick: 0, legSweep: 0, flashStep: 0, risingStar: 0, counterFrame: 0, phantomRush: 0, echoPincer: 0 };
const stopFrames = (ms) => Math.ceil(ms * 0.06 - 1e-9);

async function untilFrozen(t, max = 12) {
  for (let i = 0; i < max; i++) if ((await t.step(1)).time.dt === 0) return;
  throw new Error('no hitstop after the punch: did it whiff?');
}

async function known(t, ok, msg) {
  if (t.args.strict) t.expect(ok, msg);
  else t.log(`${ok ? 'ok  ' : 'KNOWN DEFECT'} ${msg}`);
}

export default async function (t) {
  await t.setup(close);
  await t.page.evaluate(() => {
    window.__game.aim = (c) => { const q = c.quaternion; window.__roll = Math.abs(2 * (q.x * q.y + q.w * q.z)); };
  });
  const roll = () => t.page.evaluate(() => window.__roll);
  await t.step(2);
  await t.press('KeyE');
  let frozen = 0, peak = 0;
  for (let i = 0; i < 12; i++) {
    if ((await t.step(1)).time.dt === 0) frozen++;
    peak = Math.max(peak, await roll());
  }
  await t.expect.event('hit', (e) => e.kind === 'jab', 'punch lands');
  t.expect.eq(frozen, stopFrames(50), 'punch freezes ceil(JAB.stop * 0.06) frames');
  t.expect(peak > 0, `shake rolls the camera (peak ${peak.toFixed(4)})`);
  await t.step(40);
  t.expect((await roll()) < 1e-6, 'shake back to rest 40 frames after the hit');
  await t.page.evaluate(() => { window.__game.aim = null; });

  await t.setup(close);
  await t.step(2);
  await t.press('KeyE');
  await untilFrozen(t);
  await t.press('KeyE');
  await t.step(40, 1 / 60, 'none');
  await known(t, (await t.events('swing')).filter((e) => e.fighter === 'player').length === 2, 'E pressed during the freeze punches after it');

  await t.setup(close);
  await t.step(2);
  await t.press('KeyE');
  await untilFrozen(t);
  await t.press('Space');
  await t.step(30, 1 / 60, 'none');
  await known(t, (await t.events('quickstep')).some((e) => e.fighter === 'player'), 'Space pressed during the freeze dodges after it');

  await t.setup({ ...close, cpuHp: 1 });
  await t.step(2);
  await t.press('KeyE');
  let s, slow = 0;
  for (let i = 0; i < 160; i++) { s = await t.step(1, 1 / 60, 'none'); if (s.time.scale < 1) slow++; }
  await t.expect.event('ko', () => true, 'punch KOs');
  t.log(`KO slow-mo frames: ${slow}`);
  t.expect(s.time.scale === 1 && s.time.stop === 0, 'time restored after KO');

  if (!t.args.code) return;
  await t.setup({ ...far, meter: 100, cooldowns: ALL });
  await t.step(2);
  await t.code(t.args.code);
  const runs = [];
  let seen = 0, run = null;
  for (let i = 0; i < 360; i++) {
    s = await t.step(1, 1 / 60, 'none');
    const hits = (await t.events('hit')).filter((e) => e.attacker === 'player');
    if (hits.length > seen) { seen = hits.length; run = { frame: s.frame, dmg: hits.at(-1).dmg, frozen: 0 }; runs.push(run); }
    if (run && s.time.dt === 0) run.frozen++;
  }
  t.expect(runs.length > 0, `${t.args.code} lands at least one hit`);
  for (const r of runs) t.log(`hit @${r.frame} dmg ${r.dmg}: ${r.frozen} frozen frames`);
  t.expect(s.time.scale === 1 && s.time.stop === 0, 'time restored after the special');
}
```

`run.frozen` counts every `dt === 0` frame from that hit until the next hit. If two hits land
less than one freeze apart, the count belongs to the earlier hit. That is what the player sees,
so treat it as the number to tune.
