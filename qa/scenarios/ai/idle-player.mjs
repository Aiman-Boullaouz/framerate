import lib from './lib.cjs';
const { runAI } = lib;

export default async function (t) {
  const results = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    await t.reseed(seed);
    await t.setup({ ai: true, help: false });
    const r = await runAI(t, 60 * 75, { stopOnKo: true });
    results.push(r);
    t.log(`seed ${seed}: koAt=${r.m.koFrame == null ? 'none' : (r.m.koFrame / 60).toFixed(1) + 's'} winner=${r.cnt.ko} cpuHp=${r.final.cpu.hp} playerHp=${r.final.player.hp} cpuMeter=${r.final.cpu.meter}`);
    t.log(`  cnt ${JSON.stringify(r.cnt)}`);
    t.log(`  m ${JSON.stringify(r.m)}`);
    t.expect(r.badCount === 0, `seed ${seed}: intents valid (${r.badCount} bad) ${r.bad.slice(0, 3).join(' | ')}`);
    t.expect(r.nan.length === 0, `seed ${seed}: no NaN ${r.nan.join(',')}`);
    t.expect(r.m.koFrame != null && r.cnt.ko[0] === 'cpu', `seed ${seed}: idle player is K.O.'d by the CPU`);
    if (seed === 1) { await t.step(1); await t.shot('seed1-ko'); }
  }
}
