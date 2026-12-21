import { ringRun } from './_ring.mjs';

export default async function (t) {
  const back = { label: 'player-cornered', playerPos: [-5.5, -5.5], cpuPos: [-4.3, -4.3] };
  await ringRun(t, { ...back, combo: 'flashStep', shotsAt: [8] });
  await ringRun(t, { ...back, combo: 'phantomRush' });
  await ringRun(t, { ...back, combo: 'ultimate' });
  const cpuAtk = { label: 'cpu-attacks-cornered', playerPos: [5.5, -5.5], cpuPos: [4.2, -4.2] };
  await ringRun(t, { ...cpuAtk, combo: 'flashStep', by: 'cpu', shotsAt: [4] });
  await ringRun(t, { ...cpuAtk, combo: 'phantomRush', by: 'cpu', shotsAt: [30] });
  await ringRun(t, { ...cpuAtk, combo: 'risingStar', by: 'cpu' });
  await ringRun(t, { ...cpuAtk, combo: 'ultimate', by: 'cpu', shotsAt: [100] });
}
