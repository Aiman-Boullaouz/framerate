import * as THREE from 'three';
import { tap, emit } from './events.js';
import { JOINTS } from '../fighter/poses.js';
import { POSES } from '../fighter/rig.js';
import { emptyIntent } from './input.js';
import { time } from './time.js';
import { seedRng } from './rng.js';
import { setLoadout } from '../combos/loadout.js';

const params = new URLSearchParams(location.search);
export const testMode = params.get('test') === '1';

function mulberry32(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seed(n) {
  Math.random = mulberry32(n | 0);
  seedRng(n | 0);
}

if (testMode) seed(+(params.get('seed') ?? 1));

const r3 = (v) => Math.round(v * 1000) / 1000;
const vec = (v) => ({ x: r3(v.x), y: r3(v.y), z: r3(v.z) });

function plain(v, depth = 0) {
  if (v == null || typeof v !== 'object') return typeof v === 'number' ? r3(v) : v;
  if (v.isVector3) return vec(v);
  if (v.mem && v.id) return v.id;
  if (Array.isArray(v.code) && v.id) return v.id;
  if (depth > 3) return undefined;
  if (Array.isArray(v)) return v.map((x) => plain(x, depth + 1));
  const out = {};
  for (const k in v) if (typeof v[k] !== 'function' && !v[k]?.isObject3D) out[k] = plain(v[k], depth + 1);
  return out;
}

function fighterState(f) {
  return {
    id: f.id,
    pos: vec(f.pos),
    vel: vec(f.vel),
    facing: r3(f.facing),
    tilt: r3(f.tilt),
    hp: r3(f.hp),
    meter: r3(f.meter),
    state: f.state,
    stateT: r3(f.stateT),
    stun: r3(f.stun),
    attack: f.attack && { kind: f.attack.kind, t: r3(f.attack.t), hitDone: !!f.attack.hitDone },
    locked: f.locked,
    hidden: f.hidden,
    ko: f.ko,
    flash: r3(f.flash),
    pose: f.pose.name,
    cooldowns: plain(f.cooldowns),
    moves: f.moves.map((m) => m.id),
    code: [...f.code.buf],
    codeT: r3(f.code.t),
    intent: plain(f.intent),
  };
}

const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);

export function installTestHooks({ game, advance, draw, renderer, camera, startRound }) {
  if (!testMode) return null;
  const hooks = { paused: true };
  const log = [];
  let frame = 0;
  let cpuQueue = [];
  const [P0, C0] = game.fighters;
  const brain = C0.brain;
  const scripted = { update: () => Object.assign(emptyIntent(), cpuQueue.shift() ?? {}) };

  tap((name, payload) => {
    log.push({ frame, t: r3(time.now), name, ...plain(payload) });
    if (log.length > 2000) log.shift();
  });

  function state() {
    return {
      frame,
      phase: game.phase,
      phaseT: r3(game.phaseT),
      round: game.round,
      winner: game.winner?.id ?? null,
      ai: C0.brain === brain,
      time: { now: r3(time.now), real: r3(time.real), dt: r3(time.dt), scale: r3(time.scale), stop: r3(time.stop) },
      player: fighterState(P0),
      cpu: fighterState(C0),
    };
  }

  function step(n = 1, dt = 1 / 60, { render = 'each' } = {}) {
    for (let i = 0; i < n; i++) {
      advance(dt);
      frame++;
      if (render === 'each' || (render === 'last' && i === n - 1)) draw();
    }
    return state();
  }

  function place(f, p) {
    if (!p) return;
    const [x, z] = Array.isArray(p) ? p : [p.x, p.z];
    f.pos.set(x, 0, z);
  }

  function setup(o = {}) {
    if (o.restart !== false) {
      startRound(game);
      setLoadout(P0, null);
      setLoadout(C0, null);
    }
    if (o.loadout) setLoadout(P0, o.loadout);
    if (o.cpuLoadout) setLoadout(C0, o.cpuLoadout);
    C0.brain = o.ai ? brain : scripted;
    cpuQueue = [];
    place(P0, o.playerPos);
    place(C0, o.cpuPos);
    const P = P0, C = C0;
    P.facing = Math.atan2(C.pos.x - P.pos.x, C.pos.z - P.pos.z);
    C.facing = Math.atan2(P.pos.x - C.pos.x, P.pos.z - C.pos.z);
    if (o.hp != null) P.hp = o.hp;
    if (o.meter != null) P.meter = o.meter;
    if (o.cpuHp != null) C.hp = o.cpuHp;
    if (o.cpuMeter != null) C.meter = o.cpuMeter;
    if (o.cooldowns) Object.assign(P.cooldowns, o.cooldowns);
    if (o.cpuCooldowns) Object.assign(C.cooldowns, o.cpuCooldowns);
    if (o.help === false) document.querySelector('#ui .help')?.classList.add('off');
    if (o.help === true) document.querySelector('#ui .help')?.classList.remove('off');
    if ((o.phase ?? 'fight') === 'fight' && game.phase !== 'fight') {
      game.phase = 'fight';
      game.phaseT = 2;
      emit('fight');
    }
    log.length = 0;
    return state();
  }

  function cpu(intent = {}, frames = 1) {
    C0.brain = scripted;
    for (let i = 0; i < frames; i++) cpuQueue.push(intent);
  }

  function strip(n = 40, { who = 'player', view = 'side', every = 1, pose = null, tile = 240, cols = 8, dist = 4.5 } = {}) {
    if (!(n >= 1 && every >= 1)) throw new Error(`strip: frames and every must be >= 1 (got ${n}, ${every})`);
    if (!['side', 'front', 'game'].includes(view)) throw new Error(`strip: view must be side, front or game (got ${view})`);
    if (pose && !POSES.includes(pose)) throw new Error(`strip: unknown pose '${pose}' (poses: ${POSES.join(' ')})`);
    const f = who === 'cpu' ? C0 : P0, rig = f.rig, src = renderer.domElement;
    const W = src.width, H = src.height, count = Math.ceil(n / every);
    const sheet = document.createElement('canvas');
    sheet.width = cols * tile;
    sheet.height = Math.ceil(count / cols) * tile;
    const g = sheet.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, sheet.width, sheet.height);
    const onion = document.createElement('canvas');
    onion.width = onion.height = tile * 2;
    const o = onion.getContext('2d');
    o.fillStyle = '#fff';
    o.fillRect(0, 0, onion.width, onion.height);
    o.globalCompositeOperation = 'multiply';
    o.globalAlpha = Math.max(0.12, Math.min(0.5, 3 / count));
    const at = new THREE.Vector3(f.pos.x, 0.95, f.pos.z);
    const dir = view === 'front'
      ? new THREE.Vector3(Math.sin(f.facing), 0, Math.cos(f.facing))
      : new THREE.Vector3(Math.cos(f.facing), 0, -Math.sin(f.facing));
    const eye = at.clone().addScaledVector(dir, dist);
    if (view !== 'game') hooks.aim = (cam) => { cam.position.copy(eye); cam.lookAt(at); };
    const set = rig.setPose;
    let amt = 0;
    if (pose) {
      rig.setPose = () => set(pose, amt, true);
      step(1);
    }
    const prev = JSON.parse(JSON.stringify(rig.cur)), p = new THREE.Vector3(), q = new THREE.Vector3();
    const lastPos = f.pos.clone(), frames = [];
    let seen = log.length ? log[log.length - 1] : null;
    let crop = null, pending = [];
    try {
      for (let i = 0; i < n; i++) {
        amt = n > 1 ? i / (n - 1) : 1;
        step(1);
        let speed = 0, top = null, topV = 0;
        for (const k of JOINTS) {
          let jv = 0;
          for (let j = 0; j < 3; j++) {
            jv += Math.abs(wrap(rig.cur[k][j] - prev[k][j]));
            prev[k][j] = rig.cur[k][j];
          }
          speed += jv;
          if (jv > topV) { topV = jv; top = k; }
        }
        const feet = ['lFoot', 'rFoot'].map((b) => rig.bones[b].getWorldPosition(p).toArray().map(r3));
        const from = seen ? log.indexOf(seen) + 1 : 0;
        const ev = log.slice(from).map((e) => e.name);
        if (log.length) seen = log[log.length - 1];
        frames.push({
          i, frame, pose: pose ?? f.pose.name, amount: r3(pose ? amt : f.pose.amount), state: f.state, atk: f.attack ? r3(f.attack.t) : null,
          speed: r3(speed * 60), top, root: r3(f.pos.distanceTo(lastPos) * 60), stop: r3(time.stop), frozen: time.dt === 0, feet, ev,
        });
        lastPos.copy(f.pos);
        pending.push(...ev);
        if (i % every) continue;
        const shown = pending;
        pending = [];
        if (!crop || view === 'game') {
          if (view === 'game') {
            p.set(f.pos.x, 1, f.pos.z).project(camera);
            q.set(f.pos.x, 2.1, f.pos.z).project(camera);
            const s = Math.max(120, Math.abs(q.y - p.y) * H * 1.4);
            crop = [(p.x + 1) / 2 * W - s / 2, (1 - p.y) / 2 * H - s / 2, s];
          } else crop = [(W - H) / 2, 0, H];
        }
        const k = i / every, x = (k % cols) * tile, y = Math.floor(k / cols) * tile;
        g.drawImage(src, crop[0], crop[1], crop[2], crop[2], x, y, tile, tile);
        o.drawImage(src, crop[0], crop[1], crop[2], crop[2], 0, 0, tile * 2, tile * 2);
        const fr = frames[i];
        g.font = '13px monospace';
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.fillRect(x, y, tile, 17);
        g.fillStyle = '#000';
        g.fillText(`#${i} ${fr.pose} ${pose ? 'a=' + fr.amount : fr.atk != null ? 't=' + fr.atk : fr.state}`, x + 3, y + 13);
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.fillRect(x, y + tile - 18, tile, 18);
        g.fillStyle = '#000';
        g.fillText(`${Math.round(fr.speed)}r/s${fr.frozen ? ' STOP' : ''}`, x + 3, y + tile - 5);
        if (shown.length) {
          g.strokeStyle = '#e00';
          g.lineWidth = 4;
          g.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
          g.fillStyle = '#e00';
          g.fillRect(x, y + 18, tile, 17);
          g.fillStyle = '#fff';
          g.fillText(shown.join(' '), x + 3, y + 31);
        }
        g.strokeStyle = '#999';
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
      }
    } finally {
      rig.setPose = set;
      hooks.aim = null;
    }
    const slide = [0, 1].map((s) => {
      const floor = Math.min(...frames.map((fr) => fr.feet[s][1]));
      let max = 0, run = 0;
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1].feet[s], b = frames[i].feet[s];
        if (a[1] < floor + 0.02 && b[1] < floor + 0.02) {
          run += Math.hypot(b[0] - a[0], b[2] - a[2]);
          max = Math.max(max, run);
        } else run = 0;
      }
      return r3(max);
    });
    return { frames, slide, sheet: sheet.toDataURL('image/png'), onion: onion.toDataURL('image/png') };
  }

  function canvasStats() {
    draw();
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let dark = 0, sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      const l = (px[i] + px[i + 1] + px[i + 2]) / 3;
      sum += l;
      if (l < 90) dark++;
    }
    return { webgl: renderer.capabilities.isWebGL2 ? 2 : 1, w, h, mean: r3(sum / (w * h)), darkFrac: r3(dark / (w * h)), renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) };
  }

  Object.assign(hooks, {
    pause: () => { hooks.paused = true; },
    resume: () => { hooks.paused = false; },
    step,
    state,
    seed,
    setup,
    cpu,
    events: (name) => (name ? log.filter((e) => e.name === name) : [...log]),
    clearEvents: () => { log.length = 0; },
    canvasStats,
    strip,
  });
  window.__game = hooks;
  return hooks;
}
