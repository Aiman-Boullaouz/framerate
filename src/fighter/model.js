import * as THREE from 'three';

const CELL = 0.012;
const SEAM = 0.09;
const MIN = [-0.31, -0.005, -0.14], MAX = [0.31, 1.815, 0.2];

const JOINT = {
  hips: [null, 0, 0.97, 0], spine: ['hips', 0, 1.1, 0], chest: ['spine', 0, 1.27, 0],
  neck: ['chest', 0, 1.49, 0], head: ['neck', 0, 1.6, 0.01],
  lShoulder: ['chest', 0.04, 1.43, 0], lUpperArm: ['lShoulder', 0.2, 1.415, 0], lForeArm: ['lUpperArm', 0.235, 1.13, 0], lHand: ['lForeArm', 0.265, 0.885, 0],
  lUpLeg: ['hips', 0.1, 0.92, 0], lShin: ['lUpLeg', 0.1, 0.5, 0], lFoot: ['lShin', 0.1, 0.08, 0], lToe: ['lFoot', 0.1, 0.025, 0.12],
};
for (const k of Object.keys(JOINT)) if (k[0] === 'l') {
  const [p, x, y, z] = JOINT[k];
  JOINT['r' + k.slice(1)] = [p === 'hips' || p === 'chest' ? p : 'r' + p.slice(1), -x, y, z];
}
const NAMES = Object.keys(JOINT);

const E = (x, y, z, rx, ry, rz) => ['e', x, y, z, rx, ry, rz];
const C = (ax, ay, az, bx, by, bz, ra, rb) => ['c', ax, ay, az, bx, by, bz, ra, rb];
const TORSO = [
  E(0, 0.94, -0.01, 0.13, 0.11, 0.098), E(0.058, 0.895, -0.04, 0.072, 0.075, 0.068), E(-0.058, 0.895, -0.04, 0.072, 0.075, 0.068),
  E(0, 1.1, 0, 0.122, 0.13, 0.088), E(0, 1.3, 0.005, 0.145, 0.175, 0.105),
  E(0.068, 1.33, 0.035, 0.08, 0.075, 0.07), E(-0.068, 1.33, 0.035, 0.08, 0.075, 0.07),
  C(-0.15, 1.43, -0.015, 0.15, 1.43, -0.015, 0.048, 0.048),
];
const HEAD = [C(0, 1.44, -0.005, 0, 1.61, 0.01, 0.052, 0.045), E(0, 1.7, -0.005, 0.083, 0.1, 0.097), E(0, 1.635, 0.025, 0.06, 0.065, 0.068)];
const arm = (s) => [
  E(0.2 * s, 1.405, 0, 0.052, 0.065, 0.058), C(0.2 * s, 1.41, 0, 0.235 * s, 1.13, 0, 0.05, 0.038),
  C(0.235 * s, 1.13, 0, 0.265 * s, 0.89, 0, 0.04, 0.028), E(0.243 * s, 1.06, 0.005, 0.042, 0.07, 0.044),
  E(0.275 * s, 0.81, 0.005, 0.026, 0.075, 0.045), C(0.268 * s, 0.87, 0.035, 0.272 * s, 0.81, 0.06, 0.017, 0.014),
];
const leg = (s) => [
  C(0.098 * s, 0.93, 0, 0.1 * s, 0.52, 0.005, 0.074, 0.05), E(0.1 * s, 0.75, 0.018, 0.068, 0.13, 0.07),
  E(0.1 * s, 0.5, 0.01, 0.05, 0.055, 0.05), C(0.1 * s, 0.49, 0, 0.1 * s, 0.1, 0, 0.047, 0.03),
  E(0.1 * s, 0.37, -0.018, 0.05, 0.1, 0.05), C(0.1 * s, 0.05, -0.035, 0.1 * s, 0.035, 0.15, 0.045, 0.033),
];
const GROUPS = [
  { prims: TORSO, k: 0.06, chain: ['y', ['hips', 1.04, 0.05], ['spine', 1.2, 0.06], ['chest']] },
  { prims: HEAD, k: 0.04, join: 0.04, chain: ['y', ['chest', 1.475, 0.025], ['neck', 1.585, 0.03], ['head']] },
];
for (const s of ['l', 'r']) {
  const m = s === 'l' ? 1 : -1;
  GROUPS.push({ prims: arm(m), k: 0.03, join: 'arm', chain: [[0.2 * m, 1.415, 0], ['lShoulder', 0.05], [0.235 * m, 1.13, 0], ['lUpperArm', 0.04], [0.265 * m, 0.885, 0], ['lForeArm', 0.025], [0.28 * m, 0.735, 0.005], ['lHand']], s });
  GROUPS.push({ prims: leg(m), k: 0.04, join: 0.025, chain: [[0.1 * m, 0.92, 0], ['hips', 0.06], [0.1 * m, 0.5, 0], ['lUpLeg', 0.045], [0.1 * m, 0.08, 0], ['lShin', 0.035], [0.1 * m, 0.025, 0.12], ['lFoot', 0.02], [0.1 * m, 0.03, 0.19], ['lToe']], s });
}
for (const g of GROUPS) if (g.s) g.chain = g.chain.map((c) => typeof c[0] === 'string' && c[0][0] === 'l' ? [g.s + c[0].slice(1), ...c.slice(1)] : c);

function prim(p, x, y, z) {
  if (p[0] === 'e') {
    const qx = (x - p[1]) / p[4], qy = (y - p[2]) / p[5], qz = (z - p[3]) / p[6];
    const k0 = len(qx, qy, qz), k1 = len(qx / p[4], qy / p[5], qz / p[6]);
    return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(p[4], p[5], p[6]);
  }
  const bx = p[4] - p[1], by = p[5] - p[2], bz = p[6] - p[3];
  const px = x - p[1], py = y - p[2], pz = z - p[3];
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return len(px - bx * h, py - by * h, pz - bz * h) - (p[7] + (p[8] - p[7]) * h);
}

function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

const len = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gd = new Float64Array(GROUPS.length);

function sdf(x, y, z) {
  let d = 0;
  for (let i = 0; i < GROUPS.length; i++) {
    const g = GROUPS[i];
    let v = prim(g.prims[0], x, y, z);
    for (let j = 1; j < g.prims.length; j++) v = smin(v, prim(g.prims[j], x, y, z), g.k);
    gd[i] = v;
    d = i === 0 ? v : smin(d, v, g.join === 'arm' ? 0.045 * ss(1.28, 1.4, y) : g.join);
  }
  return Math.max(d, -y);
}

function chainWeights(g, x, y, z) {
  const c = g.chain;
  let u;
  const J = [], B = [];
  if (c[0] === 'y') {
    u = y;
    for (let i = 1; i < c.length; i++) { B.push(c[i][0]); if (c[i].length > 1) J.push([c[i][1], c[i][2]]); }
  } else {
    let best = Infinity, s = 0;
    for (let i = 0; i < c.length; i += 2) {
      B.push(c[i + 1][0]);
      if (i + 2 >= c.length) break;
      const a = c[i], b = c[i + 2];
      J.push([s, c[i + 1][1]]);
      const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = len(bx, by, bz);
      const h = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (L * L)));
      const dist = len(x - a[0] - bx * h, y - a[1] - by * h, z - a[2] - bz * h);
      if (dist < best) { best = dist; u = s + h * L; }
      s += L;
    }
  }
  let j = 0;
  for (let i = 1; i < J.length; i++) if (Math.abs(u - J[i][0]) < Math.abs(u - J[j][0])) j = i;
  const t = ss(-1, 1, (u - J[j][0]) / J[j][1]);
  return [[B[j], 1 - t], [B[j + 1], t]];
}

let geometry = null;

function build() {
  const nx = Math.ceil((MAX[0] - MIN[0]) / CELL) + 1, ny = Math.ceil((MAX[1] - MIN[1]) / CELL) + 1, nz = Math.ceil((MAX[2] - MIN[2]) / CELL) + 1;
  const F = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    F[at(i, j, k)] = sdf(MIN[0] + i * CELL, MIN[1] + j * CELL, MIN[2] + k * CELL);
  }
  const cx = nx - 1, cy = ny - 1;
  const vid = new Int32Array(cx * cy * (nz - 1)).fill(-1);
  const pos = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let neg = 0;
    for (let n = 0; n < 8; n++) { v[n] = F[at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))]; if (v[n] < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of EDGES) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t;
      sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      m++;
    }
    vid[i + cx * (j + cy * k)] = pos.length / 3;
    pos.push(MIN[0] + (i + sx / m) * CELL, MIN[1] + (j + sy / m) * CELL, MIN[2] + (k + sz / m) * CELL);
  }
  const cell = (i, j, k) => vid[i + cx * (j + cy * k)];
  const quads = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < cy; j++) for (let i = 0; i < cx; i++) {
    if ((F[at(i, j, k)] < 0) !== (F[at(i + 1, j, k)] < 0)) quads.push(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < cy; j++) for (let i = 1; i < cx; i++) {
    if ((F[at(i, j, k)] < 0) !== (F[at(i, j + 1, k)] < 0)) quads.push(cell(i - 1, j, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i - 1, j, k));
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) {
    if ((F[at(i, j, k)] < 0) !== (F[at(i, j, k + 1)] < 0)) quads.push(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k));
  }

  const n = pos.length / 3, nrm = new Float32Array(n * 3), e = 1e-4;
  for (let q = 0; q < n; q++) {
    for (let it = 0; it < 3; it++) {
      const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
      const d = sdf(x, y, z);
      const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const l = len(gx, gy, gz) || 1;
      if (it === 2) { nrm[q * 3] = gx / l; nrm[q * 3 + 1] = gy / l; nrm[q * 3 + 2] = gz / l; break; }
      const s = Math.max(-CELL, Math.min(CELL, d)) / l;
      pos[q * 3] -= gx * s; pos[q * 3 + 1] -= gy * s; pos[q * 3 + 2] -= gz * s;
    }
  }

  const idx = [];
  for (let q = 0; q < quads.length; q += 4) {
    const [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]];
    const ux = pos[c * 3] - pos[a * 3], uy = pos[c * 3 + 1] - pos[a * 3 + 1], uz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const wx = pos[d * 3] - pos[b * 3], wy = pos[d * 3 + 1] - pos[b * 3 + 1], wz = pos[d * 3 + 2] - pos[b * 3 + 2];
    const dot = (uy * wz - uz * wy) * nrm[a * 3] + (uz * wx - ux * wz) * nrm[a * 3 + 1] + (ux * wy - uy * wx) * nrm[a * 3 + 2];
    if (dot > 0) idx.push(a, b, c, a, c, d); else idx.push(a, d, c, a, c, b);
  }

  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let q = 0; q < n; q++) {
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    sdf(x, y, z);
    let g = 0, h = 1;
    if (gd[h] < gd[g]) [g, h] = [h, g];
    for (let i = 2; i < GROUPS.length; i++) if (gd[i] < gd[g]) [g, h] = [i, g]; else if (gd[i] < gd[h]) h = i;
    const o = g === 0 ? h : g, band = SEAM * (GROUPS[o].join === "arm" ? ss(1.28, 1.4, y) : 1);
    const k = (g === 0 || h === 0) && band > 0 ? 0.5 * (1 - ss(0, band, gd[h] - gd[g])) : 0;
    [...chainWeights(GROUPS[g], x, y, z).map(([b, w]) => [b, w * (1 - k)]), ...chainWeights(GROUPS[h], x, y, z).map(([b, w]) => [b, w * k])]
      .forEach(([b, w], i) => { si[q * 4 + i] = NAMES.indexOf(b); sw[q * 4 + i] = w; });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

export function createFigureMesh(material) {
  geometry ??= build();
  const bones = {};
  for (const name of NAMES) {
    const [p, x, y, z] = JOINT[name], b = new THREE.Bone();
    b.name = name;
    if (p) { const q = JOINT[p]; b.position.set(x - q[1], y - q[2], z - q[3]); bones[p].add(b); } else b.position.set(x, y, z);
    bones[name] = b;
  }
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(NAMES.map((k) => bones[k])));
  return { mesh, bones };
}
