    case 'windup': {
      const q = Math.sin(t * 70) * 0.03 * a;
      Object.assign(p, CROUCH, {
        y: 0, spine: [0.5, 0, q], lSh: [0.25, -0.2, 0.45], lEl: [-1.9, 0, 0], rSh: [0.25, 0.2, -0.45], rEl: [-1.9, 0, 0],
      });
      break;
    }
    case 'blink':
    case 'dash': {
      const k = name === 'blink' ? 1 : ease(clamp01(a / 0.25));
      const coil = { ...CROUCH, y: 0, spine: [0.5, 0.3, 0], lSh: [0.4, 0, 0.3], lEl: [-1.0, 0, 0], rSh: [0.6, 0, -0.3], rEl: [-1.2, 0, 0] };
      const streak = {
        y: -0.05, hips: [0.75, 0, 0], spine: [0.45, -0.2, 0], head: [-1.0, 0.2, 0],
        lSh: [-2.7, 0.1, 0.05], lEl: [-0.05, 0, 0], rSh: [0.2, 0.2, -0.35], rEl: [-0.2, 0, 0],
        lLeg: [-1.95, 0, 0.12], lKnee: [1.5, 0, 0], rLeg: [0.45, 0, -0.1], rKnee: [0.05, 0, 0],
      };
      keys(p, k, [[0, coil], [1, streak]]);
      break;
    }
