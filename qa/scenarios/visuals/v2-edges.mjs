const CASES = [
  ['rope-back-south', [0, -5.6], [0, -3.4]],
  ['rope-back-west', [-5.6, 0], [-3.4, 0]],
  ['corner-sw', [-5.6, -5.6], [-4.0, -4.0]],
  ['foam-west-north', [-5.6, 1.9], [-3.4, 2.4]],
  ['foam-east', [5.6, 5.6], [3.0, 5.2]],
  ['foam-east-b', [5.6, 2.2], [2.6, 1.7]],
  ['cpu-on-rope', [0, 3.6], [0, 5.6]],
  ['far-apart', [-5, -5], [5, 5]],
];
export default async function (t) {
  for (const [label, p, c] of CASES) {
    await t.setup({ playerPos: p, cpuPos: c, help: false });
    await t.step(45, 1 / 60, 'last');
    await t.shot(label);
    const s = await t.canvasStats();
    t.log(label, JSON.stringify(s));
  }
}
