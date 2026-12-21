import { makeScreen, openScreen, closeScreen, setIdleEsc, lobby } from './menu.js';
import { enterPractice } from '../practice.js';

let el, game;

function click(e) {
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'resume') pause.hide();
  else if (a === 'reset') {
    pause.hide();
    enterPractice(game);
  } else if (a === 'quit') {
    pause.hide();
    if (game.mode === 'practice') game.mode = 'cpu';
    pause.onQuit?.();
  } else if (a === 'forfeit') {
    pause.hide();
    pause.onForfeit?.();
  } else if (a === 'leave') {
    pause.hide();
    lobby.leave();
  }
}

export const pause = {
  onQuit: null,
  onForfeit: null,
  init(g) {
    game = g;
    if (el) return;
    el = makeScreen('mn-dim mn-pause', '<div class="mn-panel"><h2></h2><div class="mn-col"></div></div>');
    el.addEventListener('click', click);
    setIdleEsc(() => game.phase !== 'menu' && pause.show());
  },
  show() {
    const online = game.mode === 'online';
    el.querySelector('h2').textContent = online ? 'MENU' : game.mode === 'practice' ? 'PRACTICE' : 'PAUSED';
    el.querySelector('.mn-col').innerHTML = online
      ? `<button data-a="resume">BACK</button>${lobby.slot != null && lobby.match ? '<button data-a="forfeit">LEAVE MATCH (FORFEIT)</button>' : ''}<button data-a="leave">LEAVE ROOM</button>`
      : `<button data-a="resume">RESUME</button>${game.mode === 'practice' ? '<button data-a="reset">RESET</button>' : ''}<button data-a="quit">QUIT TO MENU</button>`;
    if (!online) game.paused = true;
    openScreen(el, pause.hide);
  },
  hide() {
    if (!el) return;
    closeScreen(el);
    if (game) game.paused = false;
  },
};
