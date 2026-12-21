const KEYS = ['U', 'D', 'L', 'R'];
const tri = (v) => (v > 0.3 ? 2 : v < -0.3 ? 0 : 1);

export function encodeIntent(i) {
  const keys = i.codeKeys.slice(0, 4);
  let b = tri(i.move.x) | (tri(i.move.z) << 2) | (i.quickstep ? 16 : 0) | (i.jab ? 32 : 0) | (keys.length << 6);
  keys.forEach((k, j) => (b |= KEYS.indexOf(k) << (9 + j * 2)));
  return b;
}

export function decodeIntent(b) {
  const x = (b & 3) - 1, z = ((b >> 2) & 3) - 1, k = x && z ? Math.SQRT1_2 : 1;
  const codeKeys = [];
  for (let j = 0; j < ((b >> 6) & 7); j++) codeKeys.push(KEYS[(b >> (9 + j * 2)) & 3]);
  return { move: { x: x * k, z: z * k }, quickstep: !!(b & 16), jab: !!(b & 32), codeKeys };
}

export function hashGame(game) {
  let h = 2166136261;
  const mix = (n) => (h = Math.imul(h ^ n, 16777619));
  const num = (v) => mix(Math.round(v * 1000));
  mix(game.frame | 0);
  for (const f of game.fighters) {
    num(f.pos.x);
    num(f.pos.y);
    num(f.pos.z);
    num(f.hp);
    num(f.meter);
    for (let i = 0; i < f.state.length; i++) mix(f.state.charCodeAt(i));
  }
  return h | 0;
}
