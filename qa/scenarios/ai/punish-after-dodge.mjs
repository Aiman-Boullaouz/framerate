async function trial(t, seed, gap) {
  await t.reseed(seed);
  await t.setup({ ai: true, help: false, playerPos: [0, -gap / 2], cpuPos: [0, gap / 2] });
  await t.step(2, 1 / 60, 'none');
  await t.down('KeyE'); await t.step(1, 1 / 60, 'none'); await t.up('KeyE');
  await t.step(70, 1 / 60, 'none');
  const ev = await t.events();
  const whiff = ev.find((e) => e.name === 'whiff' && e.attacker === 'player');
  const qs = ev.find((e) => e.name === 'quickstep' && e.fighter === 'cpu');
  const parry = ev.find((e) => e.name === 'parry');
  const cpuSwing = ev.find((e) => e.name === 'swing' && e.fighter === 'cpu' && whiff && e.frame >= whiff.frame);
  return { whiff: !!whiff, dodged: !!whiff?.dodged, qs: !!qs, parry: !!parry, punished: !!cpuSwing, kind: cpuSwing?.kind };
}

export default async function (t) {
  const dodge = { n: 0, punished: 0 }, plain = { n: 0, punished: 0 };
  let parries = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = await trial(t, seed, 1.2);
    if (r.parry) parries++;
    if (r.whiff && r.qs && r.dodged) { dodge.n++; if (r.punished) dodge.punished++; }
    else if (r.whiff && !r.qs) { plain.n++; if (r.punished) plain.punished++; }
  }
  for (let seed = 1; seed <= 30; seed++) {
    const r = await trial(t, 100 + seed, 2.2);
    if (r.whiff && !r.qs) { plain.n++; if (r.punished) plain.punished++; }
  }
  t.log(`jab whiffs dodged by CPU sidestep: ${dodge.n}, CPU punished ${dodge.punished}`);
  t.log(`CPU parried ${parries} of 60 close jabs`);
  t.log(`jab whiffs with CPU not quickstepping: ${plain.n}, CPU punished ${plain.punished}`);
  t.expect(plain.punished > 0, `CPU punishes whiffs when it is free (${plain.punished}/${plain.n})`);
  t.expect(dodge.n >= 5, `CPU dodged some jabs (${dodge.n})`);
  t.expect(dodge.punished > 0, `CPU punishes a jab it sidestepped (${dodge.punished}/${dodge.n})`);
}
