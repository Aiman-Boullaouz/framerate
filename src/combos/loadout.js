import { rng } from '../core/rng.js';

export const MOVES = [
  { id: 'overhandDrop', name: 'OVERHAND DROP', code: ['U', 'U'], cd: 5, color: '#3b3b40', ult: false, tier: 'quick' },
  { id: 'tornadoKick', name: 'TORNADO KICK', code: ['L', 'R'], cd: 3, color: '#3b3b40', ult: false, tier: 'quick' },
  { id: 'legSweep', name: 'LEG SWEEP', code: ['D', 'L'], cd: 3, color: '#3b3b40', ult: false, tier: 'quick' },
  { id: 'flashStep', name: 'FLASH STEP', code: ['R', 'R', 'U'], cd: 4, color: '#2f6fe0', ult: false, tier: 'mid' },
  { id: 'risingStar', name: 'RISING STAR', code: ['D', 'D', 'U'], cd: 6, color: '#e0861e', ult: false, tier: 'mid' },
  { id: 'counterFrame', name: 'COUNTER FRAME', code: ['U', 'L', 'D'], cd: 8, color: '#3b3b40', ult: false, tier: 'mid' },
  { id: 'phantomRush', name: 'PHANTOM RUSH', code: ['D', 'R', 'D', 'R'], cd: 15, color: '#7b4fd6', ult: false, tier: 'heavy' },
  { id: 'echoPincer', name: 'ECHO PINCER', code: ['L', 'D', 'R', 'U'], cd: 12, color: '#3b3b40', ult: false, tier: 'heavy' },
  { id: 'freezeFrame', name: 'FREEZE FRAME', code: ['U', 'R', 'D', 'R'], cd: 14, color: '#3ba7c9', ult: false, tier: 'heavy' },
  { id: 'ultimate', name: 'MIRAGE STORM', code: ['U', 'D', 'L', 'R', 'U', 'D'], cd: 0, color: '#d0342c', ult: true, tier: 'ult' },
  { id: 'titleDrop', name: 'TITLE DROP', code: ['D', 'U', 'R', 'L', 'D', 'U'], cd: 0, color: '#b8327a', ult: true, tier: 'ult' },
];
export const SLOTS = { quick: 2, mid: 2, heavy: 1, ult: 1 };
export const PRESET = ['overhandDrop', 'tornadoKick', 'flashStep', 'risingStar', 'phantomRush', 'ultimate'];

export const validLoadout = (ids) =>
  Array.isArray(ids) &&
  new Set(ids).size === ids.length &&
  ids.length === Object.values(SLOTS).reduce((s, n) => s + n) &&
  Object.entries(SLOTS).every(([tier, n]) => MOVES.filter((m) => m.tier === tier && ids.includes(m.id)).length === n);

export function randomLoadout() {
  return Object.entries(SLOTS).flatMap(([tier, n]) => {
    const pool = MOVES.filter((m) => m.tier === tier).map((m) => m.id);
    return Array.from({ length: n }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  });
}

export function setLoadout(f, ids) {
  f.moves = ids ? MOVES.filter((m) => ids.includes(m.id)) : MOVES;
}
