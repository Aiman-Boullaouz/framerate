import './picker.css';
import { makeScreen, openScreen, closeScreen } from './menu.js';
import { MOVES, SLOTS, PRESET, validLoadout } from '../combos/loadout.js';
import { moveStats } from '../combos/stats.js';
import { ARROW } from './practice.js';
import { thumb, playPreview, stopPreview } from './preview.js';
import { emit } from '../core/events.js';
import { load, save } from '../core/store.js';

const KEY = 'framerate.loadout';
const DIFFS = ['easy', 'normal', 'hard'];
const TOTAL = Object.values(SLOTS).reduce((s, n) => s + n);
const DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const byId = Object.fromEntries(MOVES.map((m) => [m.id, m]));
const keys = (m) => `<span class="pk-code">${m.code.map((k) => `<span>${ARROW[k]}</span>`).join('')}</span>`;
const stored = () => {
  try {
    return JSON.parse(load(KEY));
  } catch {
    return null;
  }
};
export const savedLoadout = () => (validLoadout(stored()) ? stored() : [...PRESET]);

let el, detail, equipBtn, cfg, slots, shown = null, replacing = false, difficulty = 'normal';
const equipped = () => Object.values(slots).flat().filter(Boolean);
const slotEl = (t, i) => el.querySelector(`[data-s="${t}"][data-i="${i}"]`);
const cardEl = (id) => el.querySelector(`[data-m="${id}"]`);

function render() {
  const n = equipped().length;
  el.classList.toggle('replacing', replacing);
  for (const b of el.querySelectorAll('[data-d]')) b.classList.toggle('on', b.dataset.d === difficulty);
  el.querySelector('.pk-start').disabled = n < TOTAL;
  el.querySelector('.pk-status').innerHTML = n < TOTAL ? `EQUIP 6 MOVES · <b>${n}/${TOTAL}</b>` : '<b>LOADOUT COMPLETE</b>';
  for (const c of el.querySelectorAll('[data-m]')) c.classList.toggle('on', equipped().includes(c.dataset.m));
  for (const t of el.querySelectorAll('.pk-tier')) t.lastChild.textContent = `${slots[t.dataset.t].filter(Boolean).length}/${SLOTS[t.dataset.t]}`;
  for (const s of el.querySelectorAll('[data-s]')) {
    const pick = replacing && s.dataset.s === byId[shown].tier;
    s.classList.toggle('pick', pick);
    s.disabled = !slots[s.dataset.s][s.dataset.i];
  }
  const on = shown && equipped().includes(shown);
  equipBtn.textContent = on ? 'UNEQUIP' : 'EQUIP';
  equipBtn.classList.toggle('un', !!on);
  detail.querySelector('.pk-full').textContent = replacing ? `${byId[shown].tier} IS FULL · PICK A SLOT BELOW TO REPLACE` : '';
}

function put(t, i, id) {
  slots[t][i] = id;
  const s = slotEl(t, i);
  s.innerHTML = id ? `<b>${byId[id].name}</b>${keys(byId[id])}` : '';
  s.classList.toggle('filled', !!id);
  s.classList.remove('drop');
  if (id) {
    void s.offsetWidth;
    s.classList.add('drop');
  }
}

function placed(id) {
  const n = equipped().length;
  emit(n === TOTAL ? 'loadoutComplete' : 'loadoutEquip', n === TOTAL ? { ids: equipped() } : { id, count: n });
  closeDetail(n === TOTAL ? el.querySelector('.pk-start') : null);
}

function equip(id) {
  const t = byId[id].tier, row = slots[t];
  if (row.includes(id)) {
    put(t, row.indexOf(id), null);
    return closeDetail();
  }
  if (!row.includes(null)) {
    replacing = true;
    emit('loadoutFull', { id, tier: t });
    render();
    return el.querySelector('.pk-slot.pick').focus();
  }
  put(t, row.indexOf(null), id);
  placed(id);
}

function openDetail(id) {
  const m = byId[id], s = moveStats(id);
  shown = id;
  detail.querySelector('.pk-tag').textContent = m.tier;
  detail.querySelector('h4').textContent = m.name;
  detail.querySelector('.pk-keys').innerHTML = keys(m);
  detail.querySelector('[data-f=dmg]').textContent = s.dmg;
  detail.querySelector('[data-f=range]').textContent = s.range;
  detail.querySelector('[data-f=cd]').textContent = m.ult ? 'FULL METER' : `${s.cd} S`;
  detail.hidden = false;
  render();
  playPreview(detail.querySelector('.pk-big'), id);
  equipBtn.focus();
}

function closeDetail(focus) {
  const id = shown;
  shown = null;
  replacing = false;
  detail.hidden = true;
  render();
  (focus ?? cardEl(id)).focus();
}

function cancelReplace() {
  replacing = false;
  render();
  equipBtn.focus();
}

function back() {
  if (replacing) cancelReplace();
  else if (shown) closeDetail();
  else {
    stopPreview();
    closeScreen(el);
  }
}

function scope() {
  if (replacing) return [...el.querySelectorAll('.pk-slot.pick')];
  if (shown) return [...detail.querySelectorAll('button')];
  const head = el.querySelector('header'), inHead = head.contains(document.activeElement);
  return [...el.querySelectorAll('button:not([disabled])')].filter((b) => b.offsetParent && !detail.contains(b) && (inHead || !head.contains(b)));
}

function nav(code) {
  const [dx, dy] = DIR[code], list = scope(), cur = document.activeElement;
  if (!list.includes(cur)) return list[0]?.focus();
  const mid = (b) => {
    const r = b.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const [cx, cy] = mid(cur);
  let best = null, score = Infinity;
  for (const b of list) {
    const [x, y] = mid(b), along = (x - cx) * dx + (y - cy) * dy, off = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx);
    if (dx && Math.abs(y - cy) > cur.offsetHeight / 2) continue;
    if (along > 1 && along + off * 2 < score) (score = along + off * 2), (best = b);
  }
  if (!best) return;
  best.focus();
  emit('loadoutNav', { id: best.dataset.m });
}

function click(e) {
  const b = e.target.closest('button');
  if (replacing) {
    if (!b?.classList.contains('pick')) return cancelReplace();
    put(b.dataset.s, +b.dataset.i, shown);
    return placed(shown);
  }
  if (!b) {
    if (shown && !e.target.closest('.pk-panel, footer')) closeDetail();
    return;
  }
  const a = b.dataset.a;
  if (b.dataset.m) openDetail(b.dataset.m);
  else if (b.dataset.d) {
    difficulty = b.dataset.d;
    render();
  } else if (b.dataset.s) {
    const id = slots[b.dataset.s][b.dataset.i];
    put(b.dataset.s, +b.dataset.i, null);
    render();
    (shown ? equipBtn : cardEl(id)).focus();
  } else if (a === 'equip') equip(shown);
  else if (a === 'close') closeDetail();
  else if (a === 'start') {
    save(KEY, JSON.stringify(equipped()));
    stopPreview();
    cfg.done(equipped(), difficulty);
  }
}

function build() {
  const card = (m, i) => `<button class="pk-card" data-m="${m.id}"${m.ult ? ' style="grid-column:span 3"' : ''}><i class="pk-thumb"></i><b>${m.name}</b>${keys(m)}<em>EQUIPPED</em></button>`;
  const rows = Object.keys(SLOTS).map((t) => `<h3 class="pk-tier" data-t="${t}">${t}<small></small></h3>${MOVES.filter((m) => m.tier === t).map(card).join('')}`).join('');
  const deck = Object.entries(SLOTS).map(([t, n]) => `<div class="pk-grp"><small>${t}</small><div>${Array.from({ length: n }, (_, i) => `<button class="pk-slot${t === 'ult' ? ' ult' : ''}" data-s="${t}" data-i="${i}" disabled></button>`).join('')}</div></div>`).join('');
  el = makeScreen('pk', `<header><h2></h2><div class="pk-diff"><b>DIFFICULTY</b>${DIFFS.map((d) => `<button data-d="${d}">${d}</button>`).join('')}</div><p class="pk-status"></p><button class="pk-start" data-a="start"></button></header>
<div class="pk-grid">${rows}</div>
<div class="pk-detail" hidden><div class="pk-panel"><div class="pk-big"></div><div class="pk-info"><small class="pk-tag"></small><h4></h4><div class="pk-keys"></div><dl><dt>DAMAGE</dt><dd data-f="dmg"></dd><dt>RANGE</dt><dd data-f="range"></dd><dt>COOLDOWN</dt><dd data-f="cd"></dd></dl><p class="pk-full"></p><button data-a="equip"></button><button data-a="close">BACK</button></div></div></div>
<footer><div class="pk-deck">${deck}</div><p class="pk-hint">ARROWS / WASD MOVE · ENTER / E DETAILS · CLICK A SLOT TO REMOVE IT · ESC BACK</p></footer>`);
  detail = el.querySelector('.pk-detail');
  equipBtn = el.querySelector('[data-a=equip]');
  el.nav = nav;
  el.addEventListener('click', click);
  el.addEventListener('focusin', (e) => {
    if (shown) return;
    const c = e.target.closest('[data-m]');
    if (c) playPreview(c.querySelector('.pk-thumb'), c.dataset.m);
    else stopPreview();
  });
}

export function openPicker(o) {
  if (!el) build();
  cfg = o;
  shown = null;
  replacing = false;
  detail.hidden = true;
  slots = Object.fromEntries(Object.entries(SLOTS).map(([t, n]) => [t, Array(n).fill(null)]));
  for (const s of el.querySelectorAll('[data-s]')) put(s.dataset.s, +s.dataset.i, null);
  el.querySelector('h2').textContent = o.title;
  el.querySelector('.pk-diff').hidden = !o.cpu;
  el.querySelector('.pk-start').textContent = o.label;
  const todo = [...el.querySelectorAll('[data-m]')].filter((c) => !c.firstChild.style.backgroundImage);
  const fill = () => {
    const c = todo.shift();
    if (!c) return;
    c.firstChild.style.backgroundImage = `url(${thumb(c.dataset.m)})`;
    requestAnimationFrame(fill);
  };
  requestAnimationFrame(fill);
  render();
  openScreen(el, back);
  el.querySelector('[data-m]').focus();
}

export const openLoadout = (label, done) => openPicker({ title: 'LOADOUT', label, done: (ids) => (closeScreen(el), done(ids)) });
