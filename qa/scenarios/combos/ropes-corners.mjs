import { ringRun } from './_ring.mjs';

export default async function (t) {
  const corner = { label: 'cpu-corner', playerPos: [4.2, 4.2], cpuPos: [5.5, 5.5] };
  await ringRun(t, { ...corner, combo: 'flashStep', shotsAt: [2, 8] });
  await ringRun(t, { ...corner, combo: 'phantomRush', shotsAt: [14, 40] });
  await ringRun(t, { ...corner, combo: 'risingStar', shotsAt: [4] });
  await ringRun(t, { ...corner, combo: 'ultimate', shotsAt: [80, 140] });
  const rope = { label: 'cpu-rope', playerPos: [0, 4.0], cpuPos: [0, 5.5] };
  await ringRun(t, { ...rope, combo: 'flashStep' });
  await ringRun(t, { ...rope, combo: 'phantomRush', shotsAt: [40] });
  await ringRun(t, { ...rope, combo: 'ultimate', shotsAt: [140] });
}
