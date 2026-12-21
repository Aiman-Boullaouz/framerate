const FREE = new Set(['idle', 'walk']);

async function fight(t, maxFrames) {
  const N = (n) => t.step(n, 1 / 60, 'none');
  let s = await t.state();
  const start = s.frame;
  let bad = 0, nan = 0, cycles = 0;
  const check = (s) => {
    const it = s.cpu.intent;
    if (Math.hypot(it.move.x, it.move.z) > 1.003) bad++;
    if (JSON.stringify(s).match(/NaN|null,"y"|Infinity/)) nan++;
  };
  while (s.phase === 'fight' && s.frame - start < maxFrames) {
    const p = s.player, c = s.cpu;
    const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    if (!FREE.has(p.state) || p.locked || p.code.length) { s = await N(4); check(s); continue; }
    if (d > 1.3) {
      await t.down('KeyW'); s = await N(5); await t.up('KeyW'); check(s); continue;
    }
    cycles++;
    for (let k = 0; k < 3; k++) {
      await t.down('KeyE'); s = await N(1); await t.up('KeyE'); check(s);
      s = await N(16); check(s);
      if (s.phase !== 'fight') break;
    }
    const side = cycles % 2 ? 'KeyD' : 'KeyA';
    await t.down(side); await t.down('Space'); s = await N(1); await t.up('Space'); s = await N(10); await t.up(side); check(s);
  }
  return { s, frames: s.frame - start, bad, nan };
}

export default async function (t) {
  const wins = [];
  let parries = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    await t.reseed(seed);
    await t.setup({ ai: true, help: false });
    const { s, frames, bad, nan } = await fight(t, 60 * 120);
    const ev = await t.events();
    const c = (n, f) => ev.filter((e) => e.name === n && f(e)).length;
    const pj = c('swing', (e) => e.fighter === 'player' && e.kind === 'jab');
    const info = {
      t: (frames / 60).toFixed(1), winner: s.winner, playerHp: s.player.hp, cpuHp: s.cpu.hp,
      pJab: pj,
      pJabHit: c('hit', (e) => e.attacker === 'player' && e.kind === 'jab'),
      pDodged: c('whiff', (e) => e.attacker === 'player' && e.dodged),
      cpuParry: c('parry', (e) => e.parrier === 'cpu'),
      cpuSideQs: c('quickstep', (e) => e.fighter === 'cpu' && Math.abs(e.dir.x) > 0.5),
      cpuBackQs: c('quickstep', (e) => e.fighter === 'cpu' && e.dir.z < -0.5),
      cpuHits: c('hit', (e) => e.attacker === 'cpu'),
      cpuFires: ev.filter((e) => e.name === 'codeFire' && e.fighter === 'cpu').map((e) => e.combo).join(','),
      cpuCodeKeys: c('codeKey', (e) => e.fighter === 'cpu'),
    };
    t.log(`seed ${seed}: ${JSON.stringify(info)} bad=${bad} nan=${nan}`);
    wins.push(s.winner ?? (s.cpu.hp < s.player.hp ? 'player' : 'cpu'));
    parries += info.cpuParry;
    t.expect(bad === 0 && nan === 0, `seed ${seed}: cpu intents valid, no NaN`);
    t.expect(info.pDodged > 0, `seed ${seed}: CPU sidestepped some player attacks (${info.pDodged})`);
    await t.step(1); await t.shot(`seed${seed}-end`);
  }
  const w = wins.filter((x) => x === 'player').length;
  t.log(`player wins ${w}/${wins.length}: ${wins}`);
  t.expect(w >= 3, `simple punch x3 + sidestep strategy beats the CPU (or leads on hp at time-out) in most seeds (${w}/5)`);
  t.expect(parries > 0, `CPU parried some punches (${parries} over 5 seeds)`);
}
