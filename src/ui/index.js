import * as THREE from 'three';
import { on } from '../core/events.js';
import { FIGHTER } from '../core/config.js';
import { isTyping } from '../core/fighter.js';
import './ui.css';

const ARROW = { U: '↑', D: '↓', L: '←', R: '→' };
const TIERS = ['quick', 'mid', 'heavy', 'ult'];
const arrows = (c) => c.code.map((k) => ARROW[k]).join(' ');
const HELP = `<b>FRAMERATE</b>
WASD  move (locked on)
A / D  circle around them
SPACE  dodge (just in time = PARRY!)
E / LMB  punch
← ↑ → ↓  type a code, any time
can't punch while typing
watch their head: that's their code
R  rematch &nbsp; H  hide this`;
const TEAM = ['#2a62d8', '#d8352a'];
const me = (g) => g.local || g.fighters[0];
const teamOf = (g, f) => (g.mode === 'practice' && f !== g.local ? '#9a9a9a' : TEAM[Math.max(0, g.fighters.indexOf(f))]);
const TELL_Y = FIGHTER.height + 0.45;
const TELL_FIRE = 0.6, TELL_FAIL = 0.5;
const TURN = { U: 0, R: 90, D: 180, L: 270 };
const BOLD = (k) => `<svg viewBox="0 0 24 24" style="rotate:${TURN[k]}deg"><path d="M12 2 L22 13 H16 V22 H8 V13 H2 Z"/></svg>`;
const SCRIB = '<svg class="scrib" viewBox="0 0 100 20" preserveAspectRatio="none"><path pathLength="1" d="M2 18 L98 2"/></svg>';

let camera, root, net, deck, deckOf, call, banner, result, codebox, keys, meter, meterLabel;
let sides = [];
let cards = [];
let tells = [];
let nums = [];
let shownKeys = '', failBuf = [], failT = 0, ready = false;
const v = new THREE.Vector3();

function div(parent, cls, html = '') {
  const e = document.createElement('div');
  e.className = cls;
  e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

function restart(e, cls) {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}

function plate(side) {
  const p = div(root, `panel plate ${side}`, '<b></b><div class="bar"><i class="chunk"></i><i class="fill"></i></div>');
  sides.push({ p, name: p.firstChild, chunk: p.querySelector('.chunk'), fill: p.querySelector('.fill'), f: null, shown: 0, hold: 0 });
  return p;
}
const sideOf = (f) => sides.find((s) => s.f === f);

function pop(pos, text, cls, color, dy = 0, rise = 0.9) {
  const e = div(root, `num ${cls}`, `<span>${text}</span>`);
  if (color) e.style.color = color;
  nums.push({ e, pos, t: 0, dy, rise });
}

function showBanner(text, cls) {
  banner.textContent = text;
  banner.className = 'banner';
  restart(banner, cls);
}

export function initUI(game, cam) {
  camera = cam;
  root = document.getElementById('ui');
  root.innerHTML = '';
  sides = [];

  const p1 = plate('left');
  plate('right');
  net = div(root, 'net', '<span class="panel spec">SPECTATING</span><span class="panel wait">WAITING FOR OPPONENT…</span>');
  meter = div(p1, 'meter', '<i></i>');
  meterLabel = div(p1, 'meter-label');

  deck = div(root, 'deck');
  codebox = div(root, 'panel codebox', '<small>INPUT</small><div class="keys"></div><em>MISS!</em>');
  keys = codebox.querySelector('.keys');
  call = div(root, 'callout');
  banner = div(root, 'banner');
  result = div(root, 'result');
  const help = div(root, 'panel help', HELP.replace(/\n/g, '<br>'));
  tells = TEAM.map((c, i) => {
    const e = div(root, 'panel tell', `<div class="keys"></div>${SCRIB}`);
    e.style.setProperty('--team', c);
    return { i, f: null, e, keys: e.firstChild, mode: '', t: 0, last: [], sig: '' };
  });
  const endTell = (f, mode, t, buf) => {
    const k = tells[game.fighters.indexOf(f)];
    if (!k) return;
    if (buf.length) k.last = buf.slice();
    if (!k.last.length || (mode === 'fail' && k.mode === 'fire')) return;
    k.mode = mode;
    k.t = t;
  };

  on('toggleHelp', () => help.classList.toggle('off'));
  on('roundStart', () => {
    for (const n of nums) n.e.remove();
    nums = [];
    failT = 0;
    for (const k of tells) { k.mode = ''; k.t = 0; k.last = []; }
    for (const s of sides) if (s.f) s.shown = s.f.hp;
    call.className = 'callout';
    result.className = 'result';
    banner.className = 'banner';
  });
  on('fumble', ({ fighter }) => pop(fighter.pos, 'FUMBLE!', 'fumble', null, FIGHTER.height + 0.3, 0.15));
  on('fight', () => showBanner('FIGHT!', 'go'));
  on('ko', () => showBanner('K.O.', 'stay'));
  on('hit', ({ victim, dmg, pos, heavy }) => {
    const s = sideOf(victim);
    if (s) { s.hold = 0.5; restart(s.p, 'hurt'); }
    pop(pos, Math.max(1, Math.round(dmg)), heavy ? 'heavy' : '');
  });
  on('parry', ({ pos }) => pop(pos, 'PARRY!', 'parry'));
  on('counter', ({ pos }) => pop(pos, 'COUNTER!', 'parry'));
  on('punchBlocked', ({ fighter }) => fighter === me(game) && restart(codebox, 'shake'));
  on('codeClear', ({ fighter }) => endTell(fighter, 'fail', TELL_FAIL, []));
  on('whiff', ({ victim, dodged }) => dodged && pop(victim.pos.clone().setY(FIGHTER.headY), 'DODGE!', 'dodge'));
  on('codeFail', ({ fighter, buffer }) => {
    endTell(fighter, 'fail', TELL_FAIL, buffer);
    if (fighter !== me(game)) return;
    failBuf = buffer;
    failT = 0.4;
    restart(codebox, 'shake');
  });
  on('codeFire', ({ fighter, combo }) => {
    endTell(fighter, 'fire', TELL_FIRE, combo.code);
    call.textContent = combo.name;
    call.style.color = teamOf(game, fighter);
    call.className = `callout${combo.ult ? ' big' : ''}`;
    restart(call, 'go');
    const card = fighter === me(game) && cards.find((k) => k.c.id === combo.id);
    if (card) restart(card.card, 'fired');
  });
}

function build(moves) {
  deckOf = moves;
  deck.innerHTML = '';
  deck.style.zoom = moves.length > 6 ? 0.88 : '';
  const rows = {};
  for (const t of TIERS) if (moves.some((c) => c.tier === t)) rows[t] = div(div(deck, 'grp', `<small>${t.toUpperCase()}</small>`), 'row');
  cards = moves.map((c) => {
    const card = div(rows[c.tier], `panel card${c.ult ? ' ult' : ''}`, `<b>${c.name}</b><div class="code">${c.code.map((k) => `<span>${ARROW[k]}</span>`).join('')}</div><div class="cd"></div><em></em>`);
    return { c, card, arrows: [...card.querySelectorAll('.code span')], cd: card.querySelector('.cd'), time: card.querySelector('em') };
  });
  ready = null;
}

export function updateUI(dt, game) {
  const p = me(game);
  if (p.moves !== deckOf) build(p.moves);
  const order = [p, game.fighters.find((f) => f !== p)];
  for (let i = 0; i < 2; i++) {
    const b = sides[i], f = order[i];
    if (!f) continue;
    if (b.f !== f) {
      b.f = f;
      b.shown = f.hp;
      b.p.style.setProperty('--c', teamOf(game, f));
      if (!i) root.style.setProperty('--me', teamOf(game, f));
    }
    if (b.name.textContent !== f.name) b.name.textContent = f.name;
    if (f.hp >= b.shown) b.shown = f.hp;
    else if (b.hold > 0) b.hold -= dt;
    else b.shown = Math.max(f.hp, b.shown - 45 * dt);
    b.fill.style.width = `${(f.hp / f.maxHp) * 100}%`;
    b.chunk.style.width = `${(b.shown / f.maxHp) * 100}%`;
  }

  net.classList.toggle('spectating', !!game.spectating);
  net.classList.toggle('waiting', !!game.netWaiting);
  meter.firstChild.style.width = `${p.meter}%`;
  if ((p.meter >= 100) !== ready) {
    ready = p.meter >= 100;
    meter.classList.toggle('ready', ready);
    meterLabel.classList.toggle('ready', ready);
    meterLabel.textContent = ready ? `ULTIMATE READY  ${p.moves.filter((c) => c.ult).map(arrows).join('  /  ')}` : '';
  }

  const buf = p.code.buf;
  for (const k of cards) {
    const left = k.c.ult ? Math.max(0, 100 - p.meter) : p.cooldowns[k.c.id] || 0;
    k.cd.style.height = `${Math.min(1, left / (k.c.ult ? 100 : k.c.cd)) * 100}%`;
    k.time.textContent = left <= 0 ? '' : k.c.ult ? `${p.meter | 0}%` : `${left.toFixed(1)}s`;
    k.card.classList.toggle('ready', left <= 0);
    const match = buf.length <= k.c.code.length && buf.every((key, j) => key === k.c.code[j]);
    k.arrows.forEach((a, j) => a.classList.toggle('hot', match && j < buf.length));
  }

  failT = Math.max(0, failT - dt);
  const shown = failT > 0 ? failBuf : buf;
  const sig = (failT > 0 ? 'x' : '') + shown.join('');
  if (sig !== shownKeys) {
    shownKeys = sig;
    keys.innerHTML = shown.map((k) => `<span>${ARROW[k]}</span>`).join('') + (failT > 0 ? '' : '<span class="slot">_</span>');
  }
  codebox.classList.toggle('on', !game.spectating && (isTyping(p) || failT > 0));
  codebox.classList.toggle('fail', failT > 0);

  if (game.phase === 'ko' && game.phaseT > 1 && !result.classList.contains('on')) {
    const head = !game.winner ? 'DRAW' : game.spectating ? `${game.winner.name} WINS` : game.winner === p ? 'YOU WIN!' : 'YOU LOSE';
    result.innerHTML = head + (game.mode === 'online' ? '' : '<small>press R for a rematch</small>');
    result.classList.add('on');
  }

  const w = innerWidth, h = innerHeight;
  for (const k of tells) {
    k.f = game.fighters[k.i];
    if (!k.f) continue;
    k.t -= dt;
    if (k.f === p && !game.spectating) k.mode = '';
    else if (k.t <= 0) k.mode = isTyping(k.f) ? 'type' : '';
    if (k.mode === 'type') k.last = k.f.code.buf.slice();
    const sig = k.mode + k.last.join('');
    if (sig !== k.sig) {
      k.sig = sig;
      k.e.className = `panel tell ${k.mode}`;
      k.keys.innerHTML = k.last.map(BOLD).join('') + (k.mode === 'type' ? '<i class="slot"></i>' : '');
    }
    if (!k.mode) continue;
    v.copy(k.f.pos);
    v.y += TELL_Y;
    v.project(camera);
    const x = Math.min(w - 110, Math.max(110, ((v.x + 1) / 2) * w));
    const y = v.z > 1 ? 150 : Math.min(h - 250, Math.max(150, ((1 - v.y) / 2) * h));
    k.e.style.transform = `translate(${x}px,${y}px)`;
  }
  nums = nums.filter((n) => {
    n.t += dt;
    if (n.t > 0.9) { n.e.remove(); return false; }
    v.copy(n.pos);
    v.y += n.dy + n.t * n.rise;
    v.project(camera);
    n.e.style.display = v.z > 1 ? 'none' : '';
    n.e.style.transform = `translate(${((v.x + 1) / 2) * w}px,${((1 - v.y) / 2) * h}px)`;
    return true;
  });
}
