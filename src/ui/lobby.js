import * as net from '../net/net.js';
import { makeScreen, openScreen, closeScreen, closeAll, esc, menu } from './menu.js';
import { openLoadout, savedLoadout } from './picker.js';
import { load, save } from '../core/store.js';

const MODES = { private: 'PRIVATE ROOM', koth: 'KING OF THE HILL', bracket: 'TOURNAMENT' };
let el, home, roomEl, status, banner, connected = false, wired = false, left = false;

const name = () => (el.querySelector('.mn-name').value.trim() || 'FIGHTER').slice(0, 12).toUpperCase();
const who = (id) => (id == null ? 'BYE' : esc(lobby.room?.players.find((p) => p.id === id)?.name ?? id));
const say = (msg) => (status.textContent = msg ?? '');

function bracketHtml(b) {
  if (!Array.isArray(b)) return '';
  const rounds = Array.isArray(b[0]) ? b : [b];
  const match = (m) => {
    const [p1, p2, w] = Array.isArray(m) ? m : [m?.p1 ?? m?.a, m?.p2 ?? m?.b, m?.winner];
    const row = (id) => `<span class="${w != null && w === id ? 'mn-win' : ''}">${who(id)}</span>`;
    return `<div class="mn-match">${row(p1)}${row(p2)}</div>`;
  };
  return `<h3>BRACKET</h3><div class="mn-bracket">${rounds.map((r) => `<div>${r.map(match).join('')}</div>`).join('')}</div>`;
}

function render() {
  const r = lobby.room;
  home.hidden = !!r;
  roomEl.hidden = !r;
  if (!r) return;
  const focus = document.activeElement?.dataset?.a;
  const me = r.players.find((p) => p.id === lobby.id);
  const queue = (r.queue ?? []).map((q) => who(q?.id ?? q));
  const champ = r.bracket?.champion ?? r.king ?? null;
  roomEl.innerHTML = `<h2>${MODES[r.mode] ?? esc(r.mode)}</h2>
<button class="mn-big" data-a="copy">${esc(r.code)}</button><p class="mn-small">ROOM CODE · CLICK TO COPY</p>
${champ != null ? `<div class="mn-champ">${r.mode === 'koth' ? 'KING' : 'CHAMPION'}: ${who(champ)}</div>` : ''}
<table class="mn-players"><tr><th>FIGHTER</th><th></th><th>WINS</th><th>STREAK</th></tr>${r.players.map((p) => `<tr class="${p.id === lobby.id ? 'mn-me' : ''}"><td>${esc(p.name)}${p.id === r.host ? ' <i>HOST</i>' : ''}</td><td>${p.ready ? '<b class="mn-ready">READY</b>' : ''}</td><td>${p.wins ?? 0}</td><td>${p.streak ?? 0}</td></tr>`).join('')}</table>
${queue.length ? `<h3>QUEUE</h3><p class="mn-queue">${queue.join(' → ')}</p>` : ''}
${r.mode === 'bracket' ? bracketHtml(r.bracket?.rounds) : ''}
<div class="mn-row"><button data-a="ready">${me?.ready ? 'NOT READY' : 'READY'}</button><button data-a="loadout">LOADOUT</button>${r.mode !== 'private' && r.host === lobby.id ? '<button data-a="start">START</button>' : ''}<button data-a="leave">LEAVE ROOM</button></div>`;
  if (!document.activeElement?.closest('.pk')) (roomEl.querySelector(`[data-a="${focus}"]`) ?? roomEl.querySelector('[data-a=ready]')).focus();
}

function onRoom(r) {
  if (left) return;
  lobby.room = r;
  say('');
  if (el) render();
}

function onMatch(m) {
  if (left) return;
  lobby.match = m;
  lobby.slot = m.p1 === lobby.id ? 0 : m.p2 === lobby.id ? 1 : null;
  banner.innerHTML = lobby.slot == null ? `SPECTATING · ${who(m.p1)} VS ${who(m.p2)}` : '';
  banner.hidden = lobby.slot != null;
  closeAll();
  lobby.onMatch?.(m, lobby.slot);
}

function onMatchEnd(m) {
  lobby.match = null;
  banner.hidden = true;
  lobby.onMatchEnd?.(m);
}

function exit() {
  if (el.hidden) {
    menu.show();
    lobby.show();
  }
  lobby.onExit?.();
}

function reset() {
  lobby.room = lobby.match = lobby.slot = null;
  banner.hidden = true;
  render();
}

function go(msg) {
  save('framerate-name', name());
  if (!connected) {
    say('CONNECTING…');
    if (!wired) {
      wired = true;
      net.on('welcome', (m) => (lobby.id = m.id));
      net.on('room', onRoom);
      net.on('match', onMatch);
      net.on('matchEnd', onMatchEnd);
      net.on('error', (m) => say(m?.msg ?? 'ERROR'));
      net.on('close', () => {
        connected = false;
        const live = lobby.room && el.hidden;
        reset();
        if (live) exit();
        say('DISCONNECTED');
      });
    }
    net.connect();
    connected = true;
    net.send({ t: 'loadout', moves: savedLoadout() });
  }
  left = false;
  net.send({ t: 'hello', name: name() });
  say('…');
  net.send(msg);
}

function click(e) {
  const a = e.target.closest('button')?.dataset.a;
  if (!a) return;
  if (a === 'back') lobby.hide();
  else if (a === 'join') {
    const code = el.querySelector('.mn-code').value.trim().toUpperCase();
    if (code) go({ t: 'join', code });
    else say('ENTER A ROOM CODE');
  } else if (MODES[a]) go({ t: 'create', mode: a });
  else if (a === 'copy') navigator.clipboard?.writeText(lobby.room.code).then(() => say('CODE COPIED'), () => {});
  else if (a === 'ready' && lobby.room.players.find((p) => p.id === lobby.id)?.ready) net.send({ t: 'ready', on: false });
  else if (a === 'ready') openLoadout('READY', (moves) => (net.send({ t: 'loadout', moves }), net.send({ t: 'ready', on: true })));
  else if (a === 'loadout') openLoadout('SAVE', (moves) => net.send({ t: 'loadout', moves }));
  else if (a === 'start') net.send({ t: 'start' });
  else if (a === 'leave') lobby.leave();
}

function build() {
  el = makeScreen('mn-dim mn-lobby', `<div class="mn-panel"><div class="mn-home"><h2>MULTIPLAYER</h2>
<label class="mn-label">YOUR NAME <input class="mn-name" maxlength="12" spellcheck="false"></label>
<div class="mn-col"><button data-a="private">CREATE PRIVATE ROOM</button><button data-a="koth">CREATE KING OF THE HILL</button><button data-a="bracket">CREATE TOURNAMENT</button></div>
<div class="mn-row"><input class="mn-code" maxlength="8" placeholder="ROOM CODE" spellcheck="false"><button data-a="join">JOIN</button></div>
<button data-a="back">BACK</button></div><div class="mn-room"></div><p class="mn-status"></p></div>`);
  home = el.querySelector('.mn-home');
  roomEl = el.querySelector('.mn-room');
  status = el.querySelector('.mn-status');
  el.querySelector('.mn-name').value = load('framerate-name') ?? '';
  el.addEventListener('click', click);
  banner = document.createElement('div');
  banner.className = 'mn-spec';
  banner.hidden = true;
  document.body.appendChild(banner);
}

export const lobby = {
  id: null,
  room: null,
  match: null,
  slot: null,
  onMatch: null,
  onMatchEnd: null,
  onExit: null,
  init() {
    if (!el) build();
  },
  show() {
    lobby.init();
    openScreen(el, () => (lobby.room ? lobby.leave() : lobby.hide()));
    render();
  },
  hide() {
    if (!lobby.room) left = true;
    if (el) closeScreen(el);
  },
  leave() {
    left = true;
    if (connected) net.send({ t: 'leave' });
    reset();
    exit();
  },
};
