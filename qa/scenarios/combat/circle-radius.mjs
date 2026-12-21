const dist = (s) => Math.hypot(s.player.pos.x - s.cpu.pos.x, s.player.pos.z - s.cpu.pos.z);

export default async function (t) {
  for (const [r, key] of [[1.2, 'KeyD'], [1.2, 'KeyA'], [2.5, 'KeyD'], [4, 'KeyD']]) {
    let s = await t.setup({ help: false, playerPos: [0, -r / 2], cpuPos: [0, r / 2] });
    const r0 = dist(s);
    await t.down(key);
    const rs = [];
    for (let i = 0; i < 4; i++) { s = await t.step(15, 1 / 60, 'last'); rs.push(dist(s).toFixed(3)); }
    await t.up(key);
    t.log(`${key} from r=${r0}: radius each 0.25 s: ${rs.join(' ')}`);
    t.expect(Math.abs(dist(s) - r0) < 0.05, `${key} for 1 s keeps radius ${r0} (got ${dist(s).toFixed(3)})`);
    if (r === 1.2 && key === 'KeyD') await t.shot('after-1s-circle-close');
  }
  let s = await t.setup({ help: false, playerPos: [0, -0.6], cpuPos: [0, 0.6] });
  await t.down('KeyD');
  s = await t.step(120, 1 / 60, 'last');
  await t.up('KeyD');
  t.log('D for 2 s from 1.2 m: radius', dist(s));
  t.expect(dist(s) < 1.4 + 0.1, `after 2 s of D the player is still in jab range (${dist(s).toFixed(3)})`);
  await t.shot('after-2s-circle-close');
}
