import { on } from '../core/events.js';

let ac = null, out = null, noiseBuf = null;

const ECHO_GAP = 0.07;
const STROKES = 6;
const STROKE_SEC = [0.09, 0.16];
const JINGLE = [1, 1.47, 2.09, 2.56];
const JINGLE_HITS = [0, 0.028, 0.05, 0.083, 0.13];
let strokes = [];
const comboOf = (f) => f?.mem?.combos?.run?.c?.id;

function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor();
  comp.connect(ac.destination);
  out = ac.createGain();
  out.gain.value = 0.7;
  out.connect(comp);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  strokes = Array.from({ length: STROKES }, makeStroke);
}

function makeStroke() {
  const sr = ac.sampleRate, n = Math.floor(sr * (STROKE_SEC[0] + Math.random() * (STROKE_SEC[1] - STROKE_SEC[0])));
  const b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), rise = 0.06 + Math.random() * 0.1;
  let grain = 0.5, lp = 0, slow = 0, peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    grain += (Math.random() - grain) * 0.04;
    let x = (Math.random() * 2 - 1) * (0.25 + grain);
    if (Math.random() < 0.003) x += (Math.random() * 2 - 1) * 2.5;
    lp += (x - lp) * 0.45;
    slow += (lp - slow) * 0.06;
    d[i] = (lp - slow) * Math.min(1, t / rise) * (1 - t) ** 1.6;
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= peak;
  return b;
}

function jingle(base, v) {
  JINGLE_HITS.forEach((delay, i) => {
    const f = base * (0.97 + Math.random() * 0.06), k = v * (1 - i * 0.16);
    JINGLE.forEach((m, j) => tone('sine', f * m, 0, 0.32 - j * 0.06, (0.035 * k) / (j + 1), delay));
    noise(0.012, 0.05 * k, 'highpass', 6000, 0, 0.7, delay, 0.001);
  });
}

function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, vol, ftype, f0, f1, q = 1, delay = 0, attack = 0.005) {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = ftype; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out);
  s.start(t); s.stop(t + dur + 0.05);
}

const sfx = {
  pencil: (v = 1) => {
    if (!ac) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = strokes[Math.floor(Math.random() * strokes.length)];
    s.playbackRate.value = 0.9 + Math.random() * 0.25;
    f.type = 'peaking'; f.frequency.value = 3800; f.Q.value = 0.9; f.gain.value = 5;
    g.gain.value = 0.14 * v;
    s.connect(f); f.connect(g); g.connect(out);
    s.start();
  },
  chime: () => jingle(2900, 1),
  ding: () => jingle(2300, 0.45),
  buzz: () => { tone('sawtooth', 150, 85, 0.3, 0.2); tone('square', 158, 90, 0.3, 0.1); },
  whoosh: (p = 1) => noise(0.22, 0.4, 'bandpass', 300 * p, 3400 * p, 1.3),
  swish: () => noise(0.08, 0.15, 'highpass', 2200, 5500, 0.7),
  hit: (h) => {
    tone('sine', h ? 170 : 230, 40, h ? 0.34 : 0.14, h ? 0.9 : 0.6);
    noise(h ? 0.2 : 0.07, h ? 0.8 : 0.45, 'lowpass', h ? 2600 : 3600, 300, 0.8);
    if (h) noise(0.07, 0.45, 'highpass', 3000, 0, 1);
  },
  shing: () => { noise(0.3, 0.4, 'bandpass', 4500, 9000, 3); [1850, 2780, 4170].forEach((f, i) => tone('sine', f, f * 0.98, 0.7 - i * 0.15, 0.22 / (i + 1))); },
  nope: () => tone('sine', 170, 120, 0.05, 0.18),
  thud: (v = 1) => { tone('sine', 95, 35, 0.28, 0.7 * v); noise(0.14, 0.3 * v, 'lowpass', 800, 100, 0.7); },
  bell: () => [660, 1652, 2430].forEach((f, i) => tone('sine', f, 0, 1.8 - i * 0.4, 0.28 / (i + 1))),
  boom: () => { tone('sine', 72, 26, 1.3, 1); noise(1.1, 0.9, 'lowpass', 3200, 70, 0.7); tone('sawtooth', 55, 28, 0.7, 0.25); },
  charge: (d = 0.85) => { tone('sawtooth', 70, 760, d, 0.12); noise(d, 0.3, 'bandpass', 200, 4200, 3, 0, d * 0.7); },
  crowd: (v) => noise(1.7, 0.16 * v, 'bandpass', 750, 480, 0.6, 0, 0.25),
  hop: () => { tone('triangle', 220, 520, 0.12, 0.25); noise(0.12, 0.2, 'bandpass', 600, 2200, 1.5); },
  slam: () => { tone('sine', 120, 30, 0.45, 1); tone('square', 80, 40, 0.12, 0.2); noise(0.3, 0.9, 'lowpass', 4000, 120, 0.8); noise(0.05, 0.5, 'highpass', 2500, 0, 1); },
  tornado: () => [0, 1, 2].forEach((i) => noise(0.14, 0.32 + i * 0.08, 'bandpass', 500 + i * 400, 3800 + i * 900, 2, i * 0.08, 0.04)),
  echo: () => [1, 2].forEach((i) => { tone('sine', 300 / i, 60, 0.12, 0.35 / i, i * ECHO_GAP); noise(0.06, 0.3 / i, 'bandpass', 2400 / i, 600, 2, i * ECHO_GAP); }),
  snap: () => { noise(0.025, 0.7, 'highpass', 3500, 0, 2, 0, 0.001); noise(0.05, 0.4, 'bandpass', 1400, 700, 5, 0.012, 0.001); tone('triangle', 260, 140, 0.16, 0.2, 0.03); },
  page: () => { noise(0.42, 0.24, 'bandpass', 450, 1900, 0.8, 0, 0.14); noise(0.18, 0.08, 'highpass', 3500, 6000, 0.7, 0.12, 0.03); },
  miss: () => { tone('sine', 120, 55, 0.2, 0.4); noise(0.12, 0.22, 'lowpass', 500, 120, 0.7); },
  pause: () => { tone('sawtooth', 520, 70, 0.28, 0.16); tone('square', 1500, 0, 0.05, 0.08, 0.02); noise(0.05, 0.4, 'highpass', 3000, 0, 1); },
  unpause: () => tone('sawtooth', 90, 700, 0.18, 0.14),
  tele: () => { tone('square', 1500, 0, 0.06, 0.08); tone('square', 1500, 0, 0.06, 0.08, 0.09); },
  equip: () => [1320, 1980].forEach((f, i) => { tone('sine', f, 0, 0.26, 0.07, i * 0.07); tone('sine', f * 2, 0, 0.12, 0.02, i * 0.07); }),
  flick: () => { noise(0.025, 0.035, 'bandpass', 3200, 2400, 1.5, 0, 0.002); tone('sine', 1700, 1500, 0.035, 0.018); },
  dunk: () => { tone('sine', 150, 95, 0.13, 0.2); noise(0.04, 0.05, 'lowpass', 700, 250, 0.7); },
};

export function initAudio(game) {
  const own = (f) => f === (game.local || game.fighters[0]);
  addEventListener('keydown', unlock, true);
  addEventListener('pointerdown', unlock);
  on('codeKey', ({ fighter }) => sfx.pencil(own(fighter) ? 1 : 0.45));
  on('codeFail', ({ fighter }) => own(fighter) && sfx.buzz());
  on('codeFire', ({ fighter }) => (own(fighter) ? sfx.chime() : sfx.ding()));
  on('swing', sfx.swish);
  on('comboStart', ({ combo }) => {
    sfx.page();
    if (combo.id === 'overhandDrop') sfx.hop();
    else if (combo.id === 'tornadoKick') sfx.tornado();
  });
  on('ultimateStart', () => sfx.page());
  on('fumble', sfx.snap);
  on('hit', ({ attacker, kind, heavy, launch }) => {
    const id = comboOf(attacker);
    if (kind === 'ultimate' && heavy) { sfx.boom(); sfx.crowd(1.4); return; }
    if (id === 'titleDrop' && launch) sfx.hop();
    if (id === 'overhandDrop') { sfx.slam(); sfx.crowd(0.5); return; }
    if (id === 'echoPincer') sfx.echo();
    if (id === 'freezeFrame') { if (!attacker.mem.combos.run.landed) sfx.pause(); else if (heavy) sfx.unpause(); }
    sfx.hit(heavy);
    if (heavy) sfx.crowd(0.5);
  });
  on('parry', sfx.shing);
  on('counter', sfx.shing);
  on('punchBlocked', ({ fighter }) => own(fighter) && sfx.nope());
  on('whiff', ({ kind, dodged }) => { if (dodged) sfx.whoosh(0.5); if (kind === 'combo' || kind === 'ultimate') sfx.miss(); });
  on('quickstep', () => sfx.whoosh(1.2));
  on('blink', () => sfx.whoosh(1.5));
  on('charge', ({ duration }) => sfx.charge(duration));
  on('land', ({ hard }) => sfx.thud(hard ? 1 : 0.35));
  on('ko', () => { sfx.bell(); sfx.boom(); sfx.crowd(1.6); });
  on('roundStart', sfx.tele);
  on('fight', () => { sfx.bell(); sfx.crowd(1); });
  on('loadoutEquip', sfx.equip);
  on('loadoutComplete', sfx.chime);
  on('loadoutFull', sfx.dunk);
  on('loadoutNav', sfx.flick);
}
