      break;
    }
    case 'jab': {
      const d = JAB, t = f.attack ? f.attack.t : 1;
      p.name = f.mem.combat.anim ?? 'jab';
      p.amount = t < d.s ? 0 : t < d.s + d.a ? 1 : clamp(1 - (t - d.s - d.a) / d.r, 0, 1);
      break;
    }
