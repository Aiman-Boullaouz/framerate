import './menus.css';
import { lobby } from './lobby.js';
import { MOVES, SLOTS, PRESET, validLoadout } from '../combos/loadout.js';
import { ARROW, INFO } from './practice.js';
import { thumb, playPreview, stopPreview } from './preview.js';

const NEXT = { ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1, ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1 };
const SIDE = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const OPTS = { difficulty: ['easy', 'normal', 'hard'] };
const KEY = 'framerate.loadout';
const stored = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};
const pick = { difficulty: 'normal', loadout: validLoadout(stored()) ? stored() : [...PRESET] };
const tierOf = (id) => MOVES.find((m) => m.id === id).tier;
const INPUT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Enter', 'Escape']);
const stack = [];
let idleEsc = null, wired = false, el, setup, cfg;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const setIdleEsc = (fn) => (idleEsc = fn);

function onKey(e) {
  const top = stack.at(-1);
  if (!top) {
    if (e.code === 'Escape' && !e.repeat) idleEsc?.();
    return;
  }
  e.stopImmediatePropagation();
  const typing = e.target.tagName === 'INPUT';
  if (typing && !INPUT_KEYS.has(e.code)) return;
  const list = [...top.el.querySelectorAll('button:not([disabled]),input')].filter((b) => b.offsetParent);
  const i = list.indexOf(document.activeElement);
  if (SIDE[e.code] && document.activeElement?.step) document.activeElement.step(SIDE[e.code]);
  else if (NEXT[e.code]) list[i < 0 ? 0 : (i + NEXT[e.code] + list.length) % list.length]?.focus();
  else if (e.code === 'Enter' || e.code === 'KeyE') {
    if (!e.repeat) (typing ? e.target.nextElementSibling : list[i] ?? list[0])?.click();
  } else if (e.code === 'Escape') {
    if (!e.repeat) top.back?.();
  } else return;
  e.preventDefault();
}

export function makeScreen(cls, html) {
  if (!wired) {
    wired = true;
    addEventListener('keydown', onKey, true);
  }
  const s = document.createElement('div');
  s.className = `mn ${cls}`;
  s.hidden = true;
  s.innerHTML = html;
  s.addEventListener('mouseover', (e) => e.target.closest('button:not([disabled])')?.focus());
  document.body.appendChild(s);
  return s;
}

export function openScreen(s, back) {
  closeScreen(s);
  stack.push({ el: s, back, prev: document.activeElement });
  s.style.zIndex = 30 + stack.length;
  s.hidden = false;
  s.querySelector('button:not([disabled],[hidden])')?.focus();
}

export function closeScreen(s) {
  const i = stack.findIndex((x) => x.el === s);
  if (i < 0) return;
  const [{ prev }] = stack.splice(i, 1);
  s.hidden = true;
  const top = stack.at(-1)?.el;
  if (top && i === stack.length) (top.contains(prev) ? prev : top.querySelector('button:not([disabled])'))?.focus();
}

export function closeAll() {
  while (stack.length) closeScreen(stack.at(-1).el);
}

export const savedLoadout = () => [...pick.loadout];

function renderSetup() {
  const start = setup.querySelector('[data-a="start"]');
  setup.querySelector('h2').textContent = cfg.title;
  setup.querySelector('[data-k="difficulty"]').hidden = !cfg.cpu;
  start.textContent = cfg.label;
  start.disabled = !validLoadout(pick.loadout);
  for (const s of setup.querySelectorAll('[data-v]')) s.classList.toggle('on', pick[s.parentElement.dataset.k] === s.dataset.v);
  for (const b of setup.querySelectorAll('[data-m]')) b.classList.toggle('on', pick.loadout.includes(b.dataset.m));
  for (const t of setup.querySelectorAll('[data-t]')) {
    const n = pick.loadout.filter((id) => tierOf(id) === t.dataset.t).length;
    t.querySelector('h3 small').textContent = `PICK ${n}/${SLOTS[t.dataset.t]}`;
    t.classList.toggle('full', n === SLOTS[t.dataset.t]);
  }
}

function toggle(id) {
  const l = pick.loadout;
  if (l.includes(id)) l.splice(l.indexOf(id), 1);
  else {
    l.push(id);
    const same = l.filter((x) => tierOf(x) === tierOf(id));
    if (same.length > SLOTS[tierOf(id)]) l.splice(l.indexOf(same[0]), 1);
  }
  renderSetup();
}

function openSetup(o) {
  cfg = o;
  renderSetup();
  for (const b of setup.querySelectorAll('[data-m]')) b.querySelector('.mn-thumb').style.backgroundImage ||= `url(${thumb(b.dataset.m)})`;
  openScreen(setup, () => closeScreen(setup));
}

export function openLoadout(label, done) {
  menu.init();
  openSetup({ title: 'LOADOUT', label, done: (ids) => (closeScreen(setup), done(ids)) });
}

function build() {
  el = makeScreen('mn-start', '<nav><button data-a="cpu">PLAY VS CPU</button><button data-a="practice">PRACTICE</button><button data-a="mp">MULTIPLAYER</button></nav><p class="mn-hint">↑↓ / W S &nbsp;·&nbsp; ENTER / E &nbsp;·&nbsp; ESC BACK</p>');
  el.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'cpu') openSetup({ title: 'VS CPU', label: 'START', cpu: true, done: (loadout) => (closeAll(), menu.onPlayCPU?.({ difficulty: pick.difficulty, loadout })) });
    else if (a === 'practice') {
      closeAll();
      menu.onPractice?.();
    }
    else if (a === 'mp') lobby.show();
  });
  const row = (k, label) => `<button class="mn-opt" data-k="${k}"><b>${label}</b>${OPTS[k].map((v) => `<span data-v="${v}">${v}</span>`).join('')}</button>`;
  const tile = (m) => `<button class="mn-move" data-m="${m.id}"><i class="mn-thumb"></i><span><b>${m.name}</b><em>${m.code.map((k) => ARROW[k]).join(' ')}</em><small>${INFO[m.id] ?? ''}</small></span></button>`;
  const tiers = Object.keys(SLOTS).map((t) => `<div class="mn-tier" data-t="${t}"><h3>${t}<small></small></h3>${MOVES.filter((m) => m.tier === t).map(tile).join('')}</div>`).join('');
  setup = makeScreen('mn-dim mn-setup', `<div class="mn-panel"><h2></h2><div class="mn-load">${tiers}</div><div class="mn-foot">${row('difficulty', 'DIFFICULTY')}<button data-a="start"></button></div></div><p class="mn-hint">ARROWS / WASD MOVE &nbsp;·&nbsp; ENTER / E PICK &nbsp;·&nbsp; ←→ ON DIFFICULTY CHANGE &nbsp;·&nbsp; ESC BACK</p>`);
  setup.addEventListener('focusin', (e) => {
    const m = e.target.closest('[data-m]');
    if (m) playPreview(m.querySelector('.mn-thumb'), m.dataset.m);
    else stopPreview();
  });
  for (const b of setup.querySelectorAll('[data-k]')) {
    const o = OPTS[b.dataset.k];
    b.step = (d) => {
      pick[b.dataset.k] = o[(o.indexOf(pick[b.dataset.k]) + d + o.length) % o.length];
      renderSetup();
    };
  }
  setup.addEventListener('click', (e) => {
    const v = e.target.closest('[data-v]'), b = e.target.closest('button');
    if (b?.dataset.m) toggle(b.dataset.m);
    else if (v) {
      pick[b.dataset.k] = v.dataset.v;
      renderSetup();
    } else if (b?.step) b.step(1);
    else if (b?.dataset.a === 'start') {
      localStorage.setItem(KEY, JSON.stringify(pick.loadout));
      stopPreview();
      cfg.done(savedLoadout());
    }
  });
}

export const menu = {
  onPlayCPU: null,
  onPractice: null,
  init() {
    if (!el) build();
  },
  show() {
    menu.init();
    openScreen(el);
  },
  hide() {
    if (el) closeScreen(el);
  },
};

export { lobby };
export { pause } from './pause.js';
