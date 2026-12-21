import { on } from '../core/events.js';
import { load, save } from '../core/store.js';

export const ARROW = { U: '↑', D: '↓', L: '←', R: '→' };
export const INFO = {
  overhandDrop: 'Hop into a downward slam on their spot.',
  tornadoKick: '360° spin kick. Hits behind you, stops a nearby typer.',
  legSweep: 'Low spinning sweep up close. Knocks them flat.',
  flashStep: 'Blink behind the opponent and strike.',
  risingStar: 'Launcher into the air.',
  phantomRush: 'Multi-angle rush of afterimage strikes.',
  echoPincer: 'Afterimage + blink: two sides at once, then a launch kick.',
  counterFrame: 'Counter stance for 1 s: get hit and answer with a big counter.',
  freezeFrame: 'Close-range palm strike that freezes them for a beating.',
  ultimate: 'Locks onto them, then a ring of ghosts. Needs a full meter.',
  titleDrop: 'Launcher ult: knock them skyward and drop the title on them.',
};
const KEY = 'framerate.practiceHelp';
const CSS = `
#ui .pr-help { right: 22px; top: 128px; width: 330px; max-height: calc(100vh - 272px); overflow: auto; padding: 0 10px 6px; font-size: 12px; line-height: 1.25; text-transform: none; }
#ui .pr-help h4 { margin: 0 -10px 5px; padding: 2px 10px; font: italic 20px/1.2 var(--letter); letter-spacing: 3px; background: var(--ink); color: #fff; display: flex; justify-content: space-between; align-items: baseline; }
#ui .pr-help h4 small { font: 12px/1 var(--letter); letter-spacing: 1px; opacity: .8; }
#ui .pr-help p { margin: 0 0 5px; }
#ui .pr-help kbd { font: 12px var(--letter); padding: 0 3px; border: 2px solid var(--ink); }
#ui .pr-help table { border-collapse: collapse; width: 100%; }
#ui .pr-help td { padding: 2px 0; vertical-align: top; border-top: 2px solid #ddd; }
#ui .pr-help td:first-child { white-space: nowrap; padding-right: 8px; font: 15px/1.1 var(--letter); }
#ui .pr-help b { font: 13px/1.1 var(--letter); letter-spacing: .5px; text-transform: uppercase; margin-right: 5px; }
#ui .pr-help .ult b { color: #c42424; }
#ui .pr-hint { right: 22px; top: 128px; padding: 2px 10px; font: italic 18px/1.2 var(--letter); letter-spacing: 2px; }
#ui .pr-help.off, #ui .pr-hint.off { display: none; }
#ui.practice .help { display: none; }
`;
const CONTROLS = `<p><kbd>WASD</kbd> move <kbd>SPACE</kbd> dodge <kbd>E</kbd> punch <kbd>ARROWS</kbd> type a code: it fires on the last key, a wrong key fumbles. No K.O., no cooldowns, full meter. <kbd>ESC</kbd> reset / quit.</p>`;

let root, help, hint, list, game, open;

const row = (m) => `<tr${m.ult ? ' class="ult"' : ''}><td>${m.code.map((k) => ARROW[k]).join('')}</td><td><b>${m.name}</b>${INFO[m.id] ?? ''}</td></tr>`;

function sync() {
  const p = game.mode === 'practice' && game.phase !== 'menu';
  list.innerHTML = game.local.moves.map(row).join('');
  root.classList.toggle('practice', p);
  help.classList.toggle('off', !p || !open);
  hint.classList.toggle('off', !p || open);
}

export function initPracticeUI(g) {
  game = g;
  open = load(KEY) !== '0';
  root = document.getElementById('ui');
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  help = document.createElement('div');
  help.className = 'panel pr-help off';
  help.innerHTML = `<h4>PRACTICE <small>H HIDE</small></h4>${CONTROLS}<table></table>`;
  list = help.querySelector('table');
  hint = document.createElement('div');
  hint.className = 'panel pr-hint off';
  hint.textContent = 'H — HELP';
  root.append(help, hint);
  on('roundStart', sync);
  on('toggleHelp', () => {
    if (game.mode !== 'practice') return;
    open = !open;
    save(KEY, open ? '1' : '0');
    sync();
  });
}
