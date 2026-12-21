function probe([frames]) {
  const g = window.__game;
  let push = 0, pushRun = 0, maxPushRun = 0, rope = 0, ropeRun = 0, maxRopeRun = 0, at = null;
  for (let i = 0; i < frames; i++) {
    const s = g.step(1, 1 / 60, { render: 'none' });
    const c = s.cpu, it = c.intent, f = c.facing;
    const wx = Math.sin(f) * it.move.z - Math.cos(f) * it.move.x;
    const wz = Math.cos(f) * it.move.z + Math.sin(f) * it.move.x;
    const atX = Math.abs(c.pos.x) > 5.55, atZ = Math.abs(c.pos.z) > 5.55;
    const out = (atX && Math.sign(wx) === Math.sign(c.pos.x) && Math.abs(wx) > 0.3) || (atZ && Math.sign(wz) === Math.sign(c.pos.z) && Math.abs(wz) > 0.3);
    if (out && c.state === 'walk') { push++; pushRun++; if (pushRun > maxPushRun) { maxPushRun = pushRun; at = { frame: s.frame, pos: c.pos, p: s.player.pos, move: it.move }; } } else pushRun = 0;
    if (atX || atZ) { rope++; ropeRun++; maxRopeRun = Math.max(maxRopeRun, ropeRun); } else ropeRun = 0;
  }
  return { push, maxPushRun, rope, maxRopeRun, at };
}

const CASES = [
  { name: 'cpu-backed-to-rope', playerPos: [0, 4.0], cpuPos: [0, 5.5] },
  { name: 'cpu-in-corner', playerPos: [4.2, 4.2], cpuPos: [5.5, 5.5] },
  { name: 'player-in-corner', playerPos: [5.5, -5.5], cpuPos: [4.0, -4.0] },
  { name: 'side-rope', playerPos: [4.4, 0], cpuPos: [5.5, 0.5] },
];

export default async function (t) {
  for (const c of CASES) {
    for (const seed of [1, 2, 3]) {
      await t.reseed(seed);
      await t.setup({ ai: true, help: false, hp: 100000, playerPos: c.playerPos, cpuPos: c.cpuPos });
      const r = await t.page.evaluate(probe, [60 * 20]);
      t.log(`${c.name} seed ${seed}: ${JSON.stringify(r)}`);
      t.expect(r.maxPushRun < 60, `${c.name} seed ${seed}: CPU never walks into the ropes for >1 s (max ${r.maxPushRun} frames, total ${r.push})`);
      if (seed === 1) { await t.step(1); await t.shot(`${c.name}`); }
    }
  }
}
