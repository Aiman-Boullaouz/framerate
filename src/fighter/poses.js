export const CONTACT = { kick: 0.5, tornado: 0.5, overhand: 0.58, sweep: 0.4, uppercut: 0.6, powerhook: 0.6, palm: 0.55 };
export const JOINTS = ['spin', 'hips', 'spine', 'head', 'lSh', 'lEl', 'rSh', 'rEl', 'lLeg', 'lKnee', 'rLeg', 'rKnee'];
export const KO_FALL = 0.22;

const TAU = Math.PI * 2;
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const ease = (k) => k * k * (3 - 2 * k);
export const EASE = {
  smooth: ease,
  linear: (k) => k,
  in: (k) => k * k * k,
  out: (k) => 1 - (1 - k) ** 3,
  snap: (k) => 1 - (1 - k) ** 5,
  back: (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2,
  hold: (k) => (k < 1 ? 0 : 1),
};

function stance(t) {
  const u = 0.5 - 0.5 * Math.cos(t * 7), g = Math.sin(t * 7 + 0.8), w = Math.sin(t * 1.7);
  return {
    y: 0.015 * u,
    spin: [0, 0, 0],
    hips: [0.04, -0.5 + 0.04 * w, 0.03 * w],
    spine: [0.2 + 0.015 * g, 0.3 - 0.03 * w, -0.04 * w],
    head: [0.05 - 0.01 * g, 0.2, 0.02 * w],
    lSh: [-1.25 + 0.04 * g, -0.2, 0.15], lEl: [-1.1, 0, 0],
    rSh: [-0.7 + 0.03 * g, 0.5, -0.35], rEl: [-2.1, 0, 0],
    lLeg: [-0.85, 0.5, 0.3], lKnee: [1.2 + (1 - u) * 0.08, 0, 0],
    rLeg: [-0.3, 0.2, -0.35], rKnee: [1.2 + (1 - u) * 0.08, 0, 0],
  };
}

function keys(p, a, ks) {
  a = clamp01(a);
  let i = 0;
  while (i < ks.length - 2 && a > ks[i + 1][0]) i++;
  const [t0, A] = ks[i], [t1, B] = ks[i + 1];
  const k = (EASE[ks[i + 1][2]] ?? ease)(clamp01((a - t0) / (t1 - t0)));
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const va = A[key] ?? p[key], vb = B[key] ?? p[key];
    p[key] = typeof va === 'number' ? va + (vb - va) * k : mix(va, vb, k);
  }
}

const strike = (p, a, A, B) => keys(p, a, [[0, A], [1, B]]);

const TUCK = {
  hips: [0, 0, 0], spine: [0.95, 0, 0], head: [0.6, 0, 0],
  lSh: [-1.3, 0, 0.25], lEl: [-1.7, 0, 0], rSh: [-1.3, 0, -0.25], rEl: [-1.7, 0, 0],
  lLeg: [-2.1, 0, 0.12], lKnee: [2.4, 0, 0], rLeg: [-2.0, 0, -0.12], rKnee: [2.4, 0, 0],
};

const CROUCH = {
  hips: [0.1, -0.2, 0], spine: [0.45, 0.1, 0], head: [-0.4, 0, 0],
  lLeg: [-1.0, 0, 0.3], lKnee: [1.6, 0, 0], rLeg: [-0.4, 0, -0.3], rKnee: [1.5, 0, 0],
};

const KO = {
  y: 0, hips: [-1.52, 0.1, 0], spine: [-0.05, 0.1, 0.1], head: [-0.25, 0.6, 0],
  lSh: [-0.3, 0, 1.9], lEl: [-0.6, 0, 0], rSh: [-2.2, 0, -0.9], rEl: [-0.25, 0, 0],
  lLeg: [-0.75, 0, 0.3], lKnee: [1.3, 0, 0], rLeg: [0, 0, -0.25], rKnee: [0.05, 0, 0],
};

const SIT = {
  y: 0, hips: [-1.2, 0.1, 0], spine: [0.95, 0.05, 0], head: [0.2, 0.2, 0],
  lSh: [-0.7, 0, 0.5], lEl: [-1.3, 0, 0], rSh: [0.6, 0, -0.4], rEl: [-0.1, 0, 0],
  lLeg: [-1.25, 0, 0.3], lKnee: [2.6, 0, 0], rLeg: [-0.35, 0, -0.25], rKnee: [0.3, 0, 0],
};

const KNEEL = {
  y: 0, hips: [-0.15, -0.3, 0], spine: [0.75, 0.25, 0], head: [-0.5, 0.1, 0],
  lSh: [-1.3, -0.1, 0.3], lEl: [-1.6, 0, 0], rSh: [-0.8, 0.4, -0.35], rEl: [-2.0, 0, 0],
  lLeg: [-1.5, 0, 0.25], lKnee: [2.2, 0, 0], rLeg: [-0.55, 0, -0.25], rKnee: [2.5, 0, 0],
};

const BRACE = {
  hips: [0.08, -0.45, 0], spine: [0.35, 0.3, 0], head: [0.05, 0.1, 0],
  lSh: [-1.45, -0.1, 0.25], lEl: [-1.9, 0, 0], rSh: [-1.0, 0.4, -0.3], rEl: [-2.2, 0, 0],
};

const RECOIL = {
  hips: [-0.12, -0.35, 0], spine: [-0.35, 0.35, 0.12], head: [-0.45, 0.25, 0.15],
  lSh: [-1.0, 0, 0.7], lEl: [-0.9, 0, 0], rSh: [-0.6, 0.2, -0.7], rEl: [-1.3, 0, 0],
};

export function buildPose(name, a, t, phase, poseT = 1) {
  const p = stance(t);
  const s = Math.sin(phase), c = Math.cos(phase);
  switch (name) {
    case 'walk': {
      const m = Math.min(1, Math.abs(a));
      p.spine[0] += 0.06 * m;
      p.lSh[0] += s * 0.06 * m; p.rSh[0] -= s * 0.04 * m;
      break;
    }
    case 'sidestep': {
      const m = Math.min(1, Math.abs(a)), d = Math.sign(a) || 1;
      p.spine[2] = -0.1 * d * m; p.head[2] = 0.06 * d * m;
      p.hips[2] = 0.05 * d * m;
      p.lSh[2] += 0.1 * m; p.rSh[2] -= 0.1 * m;
      break;
    }
    case 'jab':
      strike(p, a, {
        y: -0.02, hips: [0.08, -0.3, 0], spine: [0.25, 0.5, 0], head: [-0.05, -0.15, 0],
        lSh: [-1.0, -0.3, 0.3], lEl: [-2.15, 0, 0], rSh: [-0.7, 0.55, -0.35], rEl: [-2.2, 0, 0],
      }, {
        hips: [0.1, -0.8, 0], spine: [0.2, 0.25, 0], head: [-0.15, 0.4, 0],
        lSh: [-1.8, 0.05, 0], lEl: [-0.03, 0, 0], rSh: [-0.6, 0.65, -0.35], rEl: [-2.3, 0, 0],
        lLeg: [-0.85, 0, 0.2], lKnee: [0.9, 0, 0], rLeg: [0.45, 0, -0.26], rKnee: [0.5, 0, 0],
      });
      break;
    case 'cross':
      strike(p, a, {
        y: -0.02, hips: [0.08, -0.95, 0], spine: [0.2, -0.05, 0], head: [-0.1, 0.95, 0],
        lSh: [-1.45, -0.2, 0.15], lEl: [-0.8, 0, 0], rSh: [-0.25, 0.35, -0.3], rEl: [-2.5, 0, 0],
      }, {
        y: -0.03, hips: [0.2, 0.45, 0], spine: [0.35, 0.5, 0], head: [-0.4, -0.85, 0],
        lSh: [-0.5, 0.2, 0.3], lEl: [-2.3, 0, 0], rSh: [-2.0, -0.6, 0], rEl: [-0.02, 0, 0],
        lLeg: [-1.05, 0, 0.2], lKnee: [1.05, 0, 0], rLeg: [0.7, 0, -0.2], rKnee: [0.05, 0, 0],
      });
      break;
    case 'hook':
      strike(p, a, {
        hips: [0.05, -0.8, 0], spine: [0.15, -0.45, 0.05], head: [-0.1, 0.6, 0],
        lSh: [-1.2, -0.2, 0.2], lEl: [-1.8, 0, 0], rSh: [0, 0.55, -1.3], rEl: [-1.7, 0, 0],
        lKnee: [1.0, 0, 0], rKnee: [1.0, 0, 0],
      }, {
        hips: [0.1, 0.4, 0], spine: [0.25, 0.85, -0.12], head: [-0.2, -0.9, 0.1],
        lSh: [-0.4, 0.3, 0.6], lEl: [-2.2, 0, 0], rSh: [-0.1, 0.4, -1.45], rEl: [-1.5, 0, 0],
        lLeg: [-0.7, 0, 0.25], lKnee: [1.0, 0, 0], rLeg: [0.35, 0.6, -0.26], rKnee: [0.45, 0, 0],
      });
      break;
    case 'powerhook': {
      const load = {
        y: -0.06, hips: [0.05, -1.0, 0], spine: [0.25, -0.55, 0.12], head: [-0.1, 0.8, 0],
        lSh: [-1.4, -0.2, 0.25], lEl: [-1.6, 0, 0], rSh: [0.2, 0.5, -1.2], rEl: [-1.8, 0, 0],
        lLeg: [-0.45, 0, 0.25], lKnee: [0.7, 0, 0], rLeg: [0.35, 0, -0.3], rKnee: [1.25, 0, 0],
      };
      const hit = {
        y: 0, hips: [0.1, 0.5, 0], spine: [0.25, 0.95, -0.15], head: [-0.2, -0.95, 0.1],
        lSh: [-0.4, 0.3, 0.6], lEl: [-2.2, 0, 0], rSh: [-0.05, 0.45, -1.5], rEl: [-1.45, 0, 0],
        lLeg: [-0.8, 0, 0.25], lKnee: [0.95, 0, 0], rLeg: [0.4, 0.7, -0.26], rKnee: [0.4, 0, 0],
      };
      keys(p, a, [
        [0, {}],
        [0.35, load, 'in'],
        [0.45, { ...load, y: -0.08, hips: [0.05, -1.1, 0], spine: [0.28, -0.65, 0.14], rKnee: [1.35, 0, 0] }],
        [CONTACT.powerhook, hit, 'snap'],
        [0.72, { ...hit, hips: [0.15, 0.85, 0], spine: [0.35, 1.25, -0.2], head: [-0.25, -1.1, 0.1], lSh: [-0.2, 0.4, 0.7], rSh: [0.1, 0.2, -1.35], rEl: [-1.6, 0, 0], rLeg: [0.45, 0.9, -0.26], rKnee: [0.35, 0, 0] }, 'out'],
        [1, { hips: [0.08, 0.3, 0], spine: [0.3, 0.6, -0.05], head: [-0.2, -0.5, 0], lSh: [-1.0, 0, 0.4], lEl: [-1.9, 0, 0], rSh: [-0.7, 0.4, -0.8], rEl: [-1.9, 0, 0] }, 'out'],
      ]);
      break;
    }
    case 'elbow':
      strike(p, a, {
        y: 0.03, hips: [0, -0.8, 0], spine: [-0.05, -0.35, 0.15], head: [-0.05, 0.5, 0],
        lSh: [-1.5, -0.2, 0.3], lEl: [-0.6, 0, 0], rSh: [-2.9, 0.2, -0.9], rEl: [-2.6, 0, 0],
        lKnee: [0.6, 0, 0], rKnee: [0.6, 0, 0],
      }, {
        y: -0.06, hips: [0.1, 0.35, 0], spine: [0.4, 0.8, -0.15], head: [-0.5, -0.8, 0],
        lSh: [0.2, 0, 0.5], lEl: [-1.9, 0, 0], rSh: [-1.75, 0.2, -0.3], rEl: [-2.6, 0, 0],
        lLeg: [-1.0, 0, 0.3], lKnee: [1.4, 0, 0], rLeg: [0.45, 0.5, -0.3], rKnee: [1.0, 0, 0],
      });
      break;
    case 'knee':
      strike(p, a, {
        hips: [0.05, -0.6, 0], spine: [0.3, 0.3, 0], head: [-0.2, 0.25, 0],
        lSh: [-2.0, -0.1, 0.1], lEl: [-0.5, 0, 0], rSh: [-2.0, 0.1, -0.1], rEl: [-0.5, 0, 0],
        rLeg: [0.55, 0, -0.2], rKnee: [1.3, 0, 0],
      }, {
        y: 0.12, hips: [-0.15, 0.35, 0], spine: [0.45, -0.1, 0], head: [-0.45, -0.25, 0],
        lSh: [-0.35, 0, 0.3], lEl: [-1.9, 0, 0], rSh: [-0.35, 0, -0.3], rEl: [-1.9, 0, 0],
        lLeg: [0.2, 0, 0.1], lKnee: [0.1, 0, 0], rLeg: [-2.2, 0, -0.05], rKnee: [2.45, 0, 0],
      });
      break;
    case 'uppercut':
      keys(p, a, [
        [0, {
          y: 0, hips: [0.2, -0.55, 0], spine: [0.65, -0.45, 0.1], head: [-0.45, 0.3, 0],
          lSh: [-0.8, -0.5, 0.3], lEl: [-2.3, 0, 0], rSh: [0.75, 0.2, -0.2], rEl: [-1.3, 0, 0],
          lLeg: [-1.2, 0, 0.25], lKnee: [2.0, 0, 0], rLeg: [-0.3, 0, -0.25], rKnee: [1.8, 0, 0],
        }],
        [CONTACT.uppercut, {
          y: 0.08, hips: [0, -0.05, 0], spine: [-0.1, 0.3, 0.02], head: [-0.25, -0.15, 0],
          lSh: [0.1, -0.1, 0.5], lEl: [-1.2, 0, 0], rSh: [-2.05, 0.3, -0.05], rEl: [-0.55, 0, 0],
          lLeg: [-0.25, 0, 0.08], lKnee: [0.3, 0, 0], rLeg: [-0.85, 0, -0.08], rKnee: [1.6, 0, 0],
        }, 'linear'],
        [1, {
          y: 0.12, hips: [-0.05, 0.1, 0], spine: [-0.25, 0.45, 0], head: [-0.2, -0.3, 0],
          lSh: [0.3, 0, 0.6], lEl: [-0.8, 0, 0], rSh: [-2.8, 0.3, 0], rEl: [-0.25, 0, 0],
          lLeg: [-0.1, 0, 0.05], lKnee: [0.05, 0, 0], rLeg: [-1.2, 0, -0.05], rKnee: [1.7, 0, 0],
        }, 'out'],
      ]);
      break;
    case 'hurt': {
      keys(p, a, [[0, BRACE], [1, RECOIL, 'linear']]);
      p.lLeg[0] += 0.2 * a; p.lKnee[0] += 0.15 + 0.1 * a; p.rKnee[0] += 0.15 + 0.25 * a;
      break;
    }
    case 'launch': {
      const L = 1 - Math.exp(-poseT * 5), w = Math.sin(t * 5), u = Math.sin(t * 4 + 1);
      Object.assign(p, {
        y: 0, hips: [-1.0 * L, 0, 0], spine: [-0.5 + 0.2 * L, 0.05 * w, 0.05 * u], head: [-0.35, 0.1 * u, 0],
        lSh: [-2.0 + 0.15 * w, 0, 0.8], lEl: [-0.5, 0, 0],
        rSh: [-1.8 + 0.15 * u, 0, -0.9], rEl: [-0.6, 0, 0],
        lLeg: [-0.6 + 0.4 * L + 0.1 * u, 0, 0.25], lKnee: [1.2, 0, 0],
        rLeg: [0.1 + 0.4 * L + 0.1 * w, 0, -0.2], rKnee: [0.6, 0, 0],
      });
      break;
    }
    case 'ko':
      Object.assign(p, KO);
      break;
    case 'getup':
      keys(p, a, [[0, KO], [0.4, SIT], [0.75, KNEEL], [1, {}, 'out']]);
      break;
    case 'windup': {
      const q = Math.sin(t * 70) * 0.1 * clamp01(a) ** 2;
      const coil = { ...CROUCH, y: 0, spine: [0.5, 0, 0], lSh: [0.25, -0.2, 0.45], lEl: [-1.9, 0, 0], rSh: [0.25, 0.2, -0.45], rEl: [-1.9, 0, 0] };
      keys(p, a, [
        [0, {}],
        [0.5, coil, 'in'],
        [1, { ...coil, hips: [0.15, -0.2, 0], spine: [0.65, 0, 0], head: [-0.55, 0, 0], lSh: [0.55, -0.3, 0.6], rSh: [0.55, 0.3, -0.6], lKnee: [1.8, 0, 0], rKnee: [1.7, 0, 0] }, 'out'],
      ]);
      p.spine[2] += q;
      p.head[2] -= q * 0.6;
      p.lSh[2] += q * 1.5;
      p.rSh[2] += q * 1.5;
      break;
    }
    case 'blink':
    case 'dash': {
      const k = name === 'blink' ? 1 : ease(clamp01(a / 0.25));
      const coil = { ...CROUCH, y: 0, spine: [0.5, 0.3, 0], lSh: [0.4, 0, 0.3], lEl: [-1.0, 0, 0], rSh: [0.6, 0, -0.3], rEl: [-1.2, 0, 0] };
      const streak = {
        y: 0, hips: [0.75, 0, 0], spine: [0.45, -0.2, 0], head: [-1.0, 0.2, 0],
        lSh: [-2.7, 0.1, 0.05], lEl: [-0.05, 0, 0], rSh: [0.2, 0.2, -0.35], rEl: [-0.2, 0, 0],
        lLeg: [-1.95, 0, 0.12], lKnee: [1.5, 0, 0], rLeg: [0.45, 0, -0.1], rKnee: [0.05, 0, 0],
      };
      keys(p, k, [[0, coil], [1, streak]]);
      break;
    }
    case 'overhand': {
      const up = { lSh: [-2.95, 0, 0.15], lEl: [-0.5, 0, 0], rSh: [-2.95, 0, -0.15], rEl: [-0.5, 0, 0] };
      keys(p, a, [
        [0, {}],
        [0.15, { ...CROUCH, y: 0, lSh: [0.6, 0, 0.4], lEl: [-0.6, 0, 0], rSh: [0.6, 0, -0.4], rEl: [-0.6, 0, 0] }],
        [0.38, {
          ...up, y: 0, hips: [0, -0.1, 0], spine: [-0.4, 0, 0], head: [-0.15, 0, 0],
          lLeg: [-1.3, 0, 0.2], lKnee: [1.9, 0, 0], rLeg: [-0.5, 0, -0.15], rKnee: [1.6, 0, 0],
        }],
        [0.58, {
          y: 0, hips: [0.3, -0.1, 0], spine: [0.8, 0, 0], head: [-0.8, 0, 0],
          lSh: [-1.75, 0, 0.12], lEl: [-0.1, 0, 0], rSh: [-1.75, 0, -0.12], rEl: [-0.1, 0, 0],
          lLeg: [-1.1, 0, 0.35], lKnee: [1.4, 0, 0], rLeg: [0.1, 0, -0.35], rKnee: [1.1, 0, 0],
        }, 'linear'],
        [0.8, {
          y: 0, hips: [0.15, -0.2, 0], spine: [0.7, 0.1, 0], head: [-0.6, 0, 0],
          lSh: [-1.2, 0, 0.3], lEl: [-0.3, 0, 0], rSh: [-1.15, 0, -0.3], rEl: [-0.3, 0, 0],
          lLeg: [-0.95, 0, 0.3], lKnee: [1.3, 0, 0], rLeg: [0.05, 0, -0.3], rKnee: [1.0, 0, 0],
        }, 'out'],
        [1, {}],
      ]);
      break;
    }
    case 'tornado': {
      const kick = {
        y: 0.35, hips: [0, 0, 0.35], spine: [0.1, 0, 0.55], head: [-0.2, 0, -0.5],
        lSh: [-0.4, 0, 1.7], lEl: [-0.4, 0, 0], rSh: [-0.6, 0, -1.2], rEl: [-1.6, 0, 0],
        lLeg: [-0.5, 0, 0.1], lKnee: [1.6, 0, 0], rLeg: [0, 0, -1.65], rKnee: [0.05, 0, 0],
      };
      const wind = { ...CROUCH, y: 0, spine: [0.4, -0.8, 0], lSh: [-0.7, -0.6, 0.6], lEl: [-1.8, 0, 0], rSh: [-0.2, 0.4, -0.5], rEl: [-1.6, 0, 0] };
      const land = { ...CROUCH, y: 0, spine: [0.35, 0, 0.1], lSh: [-0.8, 0, 0.6], lEl: [-1.2, 0, 0], rSh: [-0.6, 0, -0.6], rEl: [-1.4, 0, 0] };
      const q = Math.PI / 2;
      keys(p, a, [
        [0, { spin: [0, 0, 0] }],
        [0.25, { ...wind, spin: [0, -0.4, 0] }],
        [0.3, { ...wind, spine: [0.45, -0.9, 0], spin: [0, -0.45, 0] }, 'out'],
        [0.375, { ...kick, y: 0.3, spin: [0, 0.3, 0] }, 'linear'],
        [0.5, { ...kick, spin: [0, q, 0] }, 'linear'],
        [0.575, { ...kick, spin: [0, q + 1.8, 0] }, 'linear'],
        [0.625, { ...kick, y: 0.3, rLeg: [-0.5, 0, -1.1], rKnee: [1.0, 0, 0], spin: [0, q + 3, 0] }, 'linear'],
        [0.675, { ...kick, y: 0.2, rLeg: [-0.9, 0, -0.45], rKnee: [2.1, 0, 0], spin: [0, q + 4, 0] }, 'linear'],
        [0.725, { ...land, spin: [0, q + 4.6, 0] }, 'linear'],
        [0.775, { ...land, spine: [0.3, 0, 0.05], spin: [0, TAU, 0] }, 'out'],
        [1, { spin: [0, TAU, 0] }],
      ]);
      break;
    }
    case 'kick': {
      keys(p, a, [
        [0, {}],
        [0.2, {
          y: 0, hips: [-0.05, -0.2, 0], spine: [0.3, 0.1, 0], lSh: [-0.6, 0, 0.5], rSh: [-0.4, 0, -0.5],
          lLeg: [-0.3, 0, 0.12], lKnee: [0.9, 0, 0], rLeg: [-1.5, 0, -0.05], rKnee: [2.2, 0, 0],
        }],
        [0.45, {
          y: 0.1, hips: [-0.15, -0.05, 0], spine: [-0.3, 0, 0], head: [0.2, 0, 0],
          lSh: [0.5, 0, 1.0], lEl: [-0.3, 0, 0], rSh: [0.6, 0, -1.1], rEl: [-0.3, 0, 0],
          lLeg: [0.15, 0, 0.08], lKnee: [0.1, 0, 0], rLeg: [-1.85, 0, -0.05], rKnee: [0.02, 0, 0],
        }],
        [0.7, {
          y: 0.2, hips: [-0.15, -0.05, 0], spine: [-0.5, 0, 0], head: [0.2, 0, 0],
          lSh: [0.4, 0, 1.2], lEl: [-0.3, 0, 0], rSh: [0.5, 0, -1.2], rEl: [-0.3, 0, 0],
          lLeg: [0.2, 0, 0.08], lKnee: [0.05, 0, 0], rLeg: [-2.85, 0, -0.05], rKnee: [0.1, 0, 0],
        }],
        [1, { y: 0, rLeg: [-0.9, 0, -0.1], rKnee: [1.6, 0, 0], spine: [0.1, 0.2, 0] }],
      ]);
      break;
    }
    case 'sweep': {
      const low = {
        y: 0, hips: [0.3, 0, 0.2], spine: [0.55, 0, 0.3], head: [-0.5, 0, -0.25],
        lSh: [0.15, 0, 0.75], lEl: [-0.1, 0, 0], rSh: [-0.6, 0, -0.9], rEl: [-1.2, 0, 0],
        lLeg: [-1.6, 0, 0.35], lKnee: [2.3, 0, 0], rLeg: [0, 0, -1.35], rKnee: [0.05, 0, 0],
      };
      const tuck = { rLeg: [-1.5, 0, -0.5], rKnee: [2.5, 0, 0] };
      const bent = { rLeg: [-0.7, 0, -1.1], rKnee: [2.0, 0, 0] };
      const q = Math.PI / 2;
      keys(p, a, [
        [0, { spin: [0, 0, 0] }],
        [0.2, { ...low, ...tuck, spin: [0, -0.4, 0] }],
        [0.24, { ...low, ...tuck, spin: [0, -0.45, 0] }, 'out'],
        [0.27, { ...low, ...bent, spin: [0, -0.07, 0] }, 'linear'],
        [0.3, { ...low, spin: [0, 0.31, 0] }, 'linear'],
        [0.4, { ...low, spin: [0, q, 0] }, 'linear'],
        [0.48, { ...low, spin: [0, q + 1.5, 0] }, 'linear'],
        [0.56, { ...low, spin: [0, q + 2.8, 0] }, 'linear'],
        [0.64, { ...low, spin: [0, q + 3.75, 0] }, 'linear'],
        [0.68, { ...low, ...bent, spin: [0, q + 4.05, 0] }, 'linear'],
        [0.72, { ...low, ...tuck, spin: [0, q + 4.3, 0] }, 'linear'],
        [0.8, { ...low, ...tuck, spin: [0, q + 4.6, 0] }, 'linear'],
        [1, { spin: [0, TAU, 0] }],
      ]);
      break;
    }
    case 'stumble': {
      const w = Math.sin(t * 7) * a, v = Math.sin(t * 4.5 + 1) * a;
      Object.assign(p, {
        y: 0, hips: [0.04 - 0.22 * a, -0.4 + 0.12 * v, 0.12 * w],
        spine: [0.1 - 0.25 * a + 0.06 * v, 0.25, -0.15 * w], head: [-0.05, 0.1 - 0.1 * v, 0.12 * w],
        lSh: [-1.2 + 0.3 * w, -0.1, 0.3 + 0.2 * a], lEl: [-1.5 + 0.3 * a, 0, 0],
        rSh: [-0.8 - 0.3 * w, 0.35, -0.35 - 0.2 * a], rEl: [-1.9 + 0.3 * a, 0, 0],
      });
      p.lKnee[0] += 0.1 * a; p.rKnee[0] += 0.15 * a;
      break;
    }
    case 'counter': {
      const h = (1 + Math.sin(t * 6.2)) / 2;
      keys(p, a, [[0, {}], [1, {
        y: -0.08 - 0.05 * h, hips: [0.05, -0.75, 0], spine: [-0.08 + 0.1 * h, 0.4, 0], head: [0.06 * h, 0.3, 0],
        lSh: [-1.85 + 0.14 * h, 0.15, 0.2], lEl: [-0.45 - 0.1 * h, 0, 0], rSh: [-1.3 + 0.1 * h, 0.6, -0.3], rEl: [-2.45, 0, 0],
        lLeg: [-0.55, 0, 0.45], lKnee: [1.25 + 0.25 * h, 0, 0], rLeg: [0.2, 0, -0.45], rKnee: [1.15 + 0.25 * h, 0, 0],
      }, 'out']]);
      break;
    }
    case 'palm': {
      const hold = {
        y: -0.02, hips: [0.08, -0.95, 0], spine: [0.32, -0.2, 0], head: [-0.25, 0.85, 0],
        lSh: [-1.55, 0.25, 0.1], lEl: [-0.3, 0, 0], rSh: [0.6, 0.35, -0.3], rEl: [-2.1, 0, 0],
        lLeg: [-1.05, 0.2, 0.3], lKnee: [1.45, 0, 0], rLeg: [0.25, 0, -0.3], rKnee: [1.1, 0, 0],
      };
      const hit = {
        y: -0.03, hips: [0.2, 0.5, 0], spine: [0.2, 0.45, 0], head: [-0.25, -0.75, 0],
        lSh: [0.45, 0, 0.35], lEl: [-2.0, 0, 0], rSh: [-1.7, -0.55, 0], rEl: [-0.03, 0, 0],
        lLeg: [-1.25, 0, 0.25], lKnee: [1.55, 0, 0], rLeg: [0.85, 0, -0.2], rKnee: [0.1, 0, 0],
      };
      keys(p, a, [
        [0, {}],
        [0.28, { ...hold, y: 0, hips: [0.05, -0.85, 0], spine: [0.3, -0.1, 0], head: [-0.2, 0.75, 0], lSh: [-1.65, 0.25, 0.05], lEl: [-0.25, 0, 0], rSh: [0.5, 0.3, -0.3], rEl: [-2.0, 0, 0], lLeg: [-1.35, 0.3, 0.25], lKnee: [1.7, 0, 0], rLeg: [-0.45, 0.1, -0.3], rKnee: [1.35, 0, 0] }, 'in'],
        [0.45, hold],
        [CONTACT.palm, hit, 'out'],
        [0.68, { ...hit, y: -0.04, hips: [0.22, 0.7, 0], spine: [0.25, 0.6, 0], head: [-0.3, -0.9, 0], rSh: [-1.8, -0.65, 0] }, 'out'],
        [1, { ...hit, y: -0.03, hips: [0.15, 0.45, 0], rEl: [-0.25, 0, 0] }, 'out'],
      ]);
      break;
    }
    case 'pinned': {
      const pin = {
        y: 0, spin: [0, 0, 0], hips: [-0.15, -0.35, 0.05], spine: [-0.4, 0.4, 0.15], head: [-0.55, 0.35, 0.2],
        lSh: [-0.9, 0, 0.9], lEl: [-0.7, 0, 0], rSh: [-0.5, 0.2, -0.95], rEl: [-1.1, 0, 0],
        lLeg: [-0.7, 0.5, 0.3], lKnee: [1.0, 0, 0], rLeg: [-0.1, 0.2, -0.35], rKnee: [0.9, 0, 0],
      };
      keys(p, a, [[0, pin], [1, {
        ...pin, hips: [-0.25, -0.15, 0.1], spine: [-0.6, 0.7, 0.3], head: [-0.75, 0.6, 0.35],
        lSh: [-0.6, 0, 1.25], lEl: [-0.45, 0, 0], rSh: [-0.25, 0.2, -1.3], rEl: [-0.8, 0, 0], lKnee: [1.2, 0, 0], rKnee: [1.1, 0, 0],
      }, 'linear']]);
      break;
    }
    case 'airknee':
      strike(p, a, {
        y: 0, hips: [0.05, -0.4, 0], spine: [0.15, 0.2, 0], head: [-0.15, 0.2, 0],
        lSh: [-2.0, -0.1, 0.1], lEl: [-0.5, 0, 0], rSh: [-2.0, 0.1, -0.1], rEl: [-0.5, 0, 0],
        lLeg: [-0.6, 0, 0.15], lKnee: [1.6, 0, 0], rLeg: [0.6, 0, -0.15], rKnee: [1.4, 0, 0],
      }, {
        y: 0, hips: [-0.2, 0.35, 0], spine: [0.5, -0.1, 0], head: [-0.5, -0.25, 0],
        lSh: [-0.4, 0, 0.3], lEl: [-1.9, 0, 0], rSh: [-0.4, 0, -0.3], rEl: [-1.9, 0, 0],
        lLeg: [0.35, 0, 0.1], lKnee: [1.3, 0, 0], rLeg: [-2.2, 0, -0.05], rKnee: [2.45, 0, 0],
      });
      break;
    case 'airpunch':
      strike(p, a, {
        y: 0, hips: [0.1, -0.9, 0], spine: [0.2, -0.1, 0], head: [-0.1, 0.9, 0],
        lSh: [-1.45, -0.2, 0.15], lEl: [-0.8, 0, 0], rSh: [-0.25, 0.35, -0.3], rEl: [-2.5, 0, 0],
        lLeg: [-1.4, 0, 0.2], lKnee: [2.0, 0, 0], rLeg: [-0.4, 0, -0.2], rKnee: [1.8, 0, 0],
      }, {
        y: 0, hips: [0.25, 0.45, 0], spine: [0.35, 0.5, 0], head: [-0.4, -0.85, 0],
        lSh: [-0.5, 0.2, 0.3], lEl: [-2.3, 0, 0], rSh: [-2.0, -0.6, 0], rEl: [-0.02, 0, 0],
        lLeg: [-1.5, 0, 0.2], lKnee: [2.1, 0, 0], rLeg: [0.5, 0, -0.15], rKnee: [0.6, 0, 0],
      });
      break;
    case 'leap':
      keys(p, a, [
        [0, {
          y: 0, hips: [0.3, -0.1, 0], spine: [0.6, 0, 0], head: [-0.5, 0, 0],
          lSh: [0.7, 0, 0.3], lEl: [-0.3, 0, 0], rSh: [0.7, 0, -0.3], rEl: [-0.3, 0, 0],
          lLeg: [-1.3, 0, 0.2], lKnee: [2.1, 0, 0], rLeg: [-1.1, 0, -0.2], rKnee: [2.0, 0, 0],
        }],
        [0.3, {
          y: 0, hips: [-0.05, 0, 0], spine: [-0.15, 0, 0], head: [-0.2, 0, 0],
          lSh: [-2.6, 0, 0.2], lEl: [-0.3, 0, 0], rSh: [-2.2, 0, -0.2], rEl: [-0.5, 0, 0],
          lLeg: [-0.2, 0, 0.1], lKnee: [0.2, 0, 0], rLeg: [0.15, 0, -0.1], rKnee: [0.15, 0, 0],
        }, 'snap'],
        [0.65, {
          y: 0, hips: [0, 0, 0], spine: [0.05, 0, 0], head: [-0.1, 0, 0],
          lSh: [-2.8, 0, 0.25], lEl: [-0.4, 0, 0], rSh: [-1.9, 0, -0.3], rEl: [-1.2, 0, 0],
          lLeg: [-1.7, 0, 0.15], lKnee: [2.1, 0, 0], rLeg: [0.25, 0, -0.1], rKnee: [0.6, 0, 0],
        }],
        [1, {
          y: 0, hips: [0.1, -0.3, 0], spine: [0.45, 0, 0], head: [-0.35, 0, 0],
          lSh: [-1.3, 0, 0.3], lEl: [-1.8, 0, 0], rSh: [-1.2, 0, -0.3], rEl: [-1.9, 0, 0],
          lLeg: [-1.5, 0, 0.2], lKnee: [2.2, 0, 0], rLeg: [-1.2, 0, -0.15], rKnee: [2.0, 0, 0],
        }, 'out'],
      ]);
      break;
    case 'ready': {
      const k = clamp01(a), q = Math.sin(t * 60) * 0.04 * k, h = Math.sin(t * 9) * 0.06 * k;
      Object.assign(p, {
        y: -0.03 * k, hips: [0.05, -0.45, q], spine: [0.05 + 0.1 * k + h, -0.05, q], head: [-0.2 - h, 0.5, 0],
        lSh: [-1.55, 0.3, 0.1], lEl: [-0.08, 0, q], rSh: [0.95 + 0.25 * k + h, 0.2, -0.45], rEl: [-2.2 - 0.25 * k, 0, q * 3],
        lLeg: [-0.45, 0, 0.6 + 0.1 * k], lKnee: [1.1 + 0.25 * k, 0, 0], rLeg: [-0.1, 0, -0.6 - 0.1 * k], rKnee: [0.8 + 0.25 * k, 0, 0],
      });
      break;
    }
    case 'roll':
    case 'flip':
    case 'sideroll': {
      const d = name === 'flip' ? -1 : 1, axis = name === 'sideroll' ? 2 : 0;
      const k = clamp01(name === 'sideroll' ? Math.abs(a) : a), sg = name === 'sideroll' ? (Math.sign(a) || 1) : d;
      const r = ease(clamp01((k - 0.12) / 0.76));
      const spin = [0, 0, 0];
      spin[axis] = r * TAU * sg;
      keys(p, k, [[0, {}], [0.15, TUCK], [0.85, TUCK], [1, {}]]);
      p.spin = spin;
      p.y = name === 'flip' ? 0.35 * Math.sin(Math.PI * r) : 0;
      break;
    }
  }
  return p;
}
