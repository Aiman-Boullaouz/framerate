import './menus.css';
import { lobby } from './lobby.js';
import { openPicker } from './picker.js';

const NEXT = { ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1, ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1 };
const INPUT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Enter', 'Escape']);
const stack = [];
let idleEsc = null, wired = false, el;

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
  if (NEXT[e.code] && top.el.nav) top.el.nav(e.code);
  else if (NEXT[e.code]) list[i < 0 ? 0 : (i + NEXT[e.code] + list.length) % list.length]?.focus();
  else if (e.code === 'Enter' || e.code === 'KeyE') {
    if (!e.repeat) typing ? e.target.nextElementSibling?.click() : i < 0 ? list[0]?.focus() : list[i].click();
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

export const covered = () => stack.some((s) => s.el.classList.contains('pk'));

export function closeAll() {
  while (stack.length) closeScreen(stack.at(-1).el);
}

function build() {
  el = makeScreen('mn-start', '<nav><button data-a="cpu">PLAY VS CPU</button><button data-a="practice">PRACTICE</button><button data-a="mp">MULTIPLAYER</button></nav><p class="mn-hint">↑↓ / W S &nbsp;·&nbsp; ENTER / E &nbsp;·&nbsp; ESC BACK</p>');
  el.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'cpu') openPicker({ title: 'VS CPU', label: 'START', cpu: true, done: (loadout, difficulty) => (closeAll(), menu.onPlayCPU?.({ difficulty, loadout })) });
    else if (a === 'practice') {
      closeAll();
      menu.onPractice?.();
    } else if (a === 'mp') lobby.show();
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
