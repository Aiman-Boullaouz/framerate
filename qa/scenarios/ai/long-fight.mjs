import lib from './lib.cjs';
const { runAI } = lib;

export default async function (t) {
  for (const seed of [11, 12, 13]) {
    await t.reseed(seed);
    await t.setup({ ai: true, help: false, hp: 100000 });
    const r = await runAI(t, 60 * 70);
    t.log(`seed ${seed}: playerHp=${r.final.player.hp} cpuMeter=${r.final.cpu.meter} cpuState=${r.final.cpu.state}`);
    t.log(`  cnt ${JSON.stringify(r.cnt)}`);
    t.log(`  m ${JSON.stringify(r.m)}`);
    t.expect(r.badCount === 0, `seed ${seed}: intents valid ${r.bad.slice(0, 3).join(' | ')}`);
    t.expect(r.nan.length === 0, `seed ${seed}: no NaN ${r.nan.join(',')}`);
    t.expect(r.cnt.cpuCodeFire.length >= 3, `seed ${seed}: CPU fired ${r.cnt.cpuCodeFire.length} combos (${r.cnt.cpuCodeFire})`);
    t.expect(r.cnt.cpuUlt >= 1, `seed ${seed}: CPU fired the ultimate ${r.cnt.cpuUlt}x`);
    t.expect(r.m.maxStillRun < 240, `seed ${seed}: CPU never stands still >4s (max ${r.m.maxStillRun} frames ${JSON.stringify(r.m.maxStillAt)})`);
    t.expect(r.m.maxRopeRun < 180, `seed ${seed}: CPU not pinned on ropes (max run ${r.m.maxRopeRun})`);
    t.expect(r.m.maxFarRun < 600, `seed ${seed}: CPU doesn't stay far away (max far run ${r.m.maxFarRun})`);
    t.expect(r.final.cpu.state === "special" || (!r.final.cpu.locked && !r.final.player.locked), `seed ${seed}: nobody locked at end`);
    await t.step(1); await t.shot(`seed${seed}-end`);
  }
}
