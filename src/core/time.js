export const SIM_DT = 1 / 60;
export const time = { now: 0, real: 0, dt: 0, rawDt: 0, scale: 1, stop: 0, slowT: 0, slowScale: 1 };

export function tick(simDt = SIM_DT) {
  simDt = Math.min(Math.max(simDt, 0), 0.05);
  time.rawDt = simDt;
  time.real += simDt;
  time.slowT = Math.max(0, time.slowT - simDt);
  time.scale = time.slowT > 0 ? time.slowScale : 1;
  if (time.stop > 1e-6) {
    time.stop = Math.max(0, time.stop - simDt);
    time.dt = 0;
  } else {
    time.stop = 0;
    time.dt = simDt * time.scale;
  }
  time.now += time.dt;
}

export function hitstop(ms) {
  time.stop = Math.max(time.stop, ms / 1000);
}

export function slowmo(scale, seconds) {
  time.slowScale = scale;
  time.slowT = seconds;
}

export function resetTime() {
  time.stop = 0;
  time.slowT = 0;
  time.slowScale = 1;
  time.scale = 1;
}
