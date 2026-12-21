import { COLORS } from '../core/config.js';

const FOCUS = [0.62, 0.5];
const LINES = 220;
const REDRAW = 1 / 12;

const CSS = `
.tt{position:fixed;inset:0;z-index:20;pointer-events:none;overflow:hidden;transition:opacity .45s,transform .45s;font-family:"Anton","Bebas Neue",Impact,"Haettenschweiler","Arial Black",sans-serif;color:${COLORS.ink}}
.tt.off{opacity:0;transform:scale(1.08)}
.tt canvas{position:absolute;inset:0;width:100%;height:100%}
.tt-tone{position:absolute;inset:0;background:radial-gradient(circle,${COLORS.ink} 1.3px,transparent 1.8px) 0 0/7px 7px;-webkit-mask-image:radial-gradient(ellipse 75% 70% at ${FOCUS[0] * 100}% ${FOCUS[1] * 100}%,transparent 40%,#000 95%);mask-image:radial-gradient(ellipse 75% 70% at ${FOCUS[0] * 100}% ${FOCUS[1] * 100}%,transparent 40%,#000 95%);opacity:.55}
.tt-logo{position:absolute;left:3.5vw;top:12vh;transform:rotate(-7deg) skewX(-14deg);transform-origin:left top;animation:ttIn .5s cubic-bezier(.2,1.6,.4,1) both}
.tt-logo b{position:relative;display:block;font-size:clamp(60px,12vw,200px);line-height:.85;letter-spacing:-.02em;font-weight:900;-webkit-text-stroke:.09em #fff;paint-order:stroke fill;filter:drop-shadow(.05em .05em 0 ${COLORS.ink})}
.tt-slash{position:absolute;left:-8%;top:44%;width:135%;height:34%;background:${COLORS.accent};transform:rotate(-5deg);clip-path:polygon(0 62%,6% 30%,100% 0,97% 46%,100% 54%,4% 100%)}
@keyframes ttIn{from{transform:rotate(-7deg) skewX(-14deg) scale(1.6);opacity:0}}
`;

let el, canvas, ctx, acc = 0;

function resize() {
  const k = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * k;
  canvas.height = innerHeight * k;
  draw();
}

function draw() {
  const w = canvas.width, h = canvas.height;
  const fx = w * FOCUS[0], fy = h * FOCUS[1], R = Math.hypot(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  for (let i = 0; i < LINES; i++) {
    const a = Math.random() * Math.PI * 2, r0 = R * (0.22 + Math.random() * 0.25), hw = (0.002 + Math.random() ** 3 * 0.012);
    ctx.moveTo(fx + Math.cos(a) * r0, fy + Math.sin(a) * r0);
    ctx.lineTo(fx + Math.cos(a - hw) * R, fy + Math.sin(a - hw) * R);
    ctx.lineTo(fx + Math.cos(a + hw) * R, fy + Math.sin(a + hw) * R);
  }
  ctx.fill();
}

export function initTitle() {
  if (el || !globalThis.document) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  el = document.createElement('div');
  el.className = 'tt off';
  el.innerHTML = '<canvas></canvas><div class="tt-tone"></div><div class="tt-logo"><i class="tt-slash"></i><b>FRAMERATE</b></div>';
  document.body.appendChild(el);
  canvas = el.querySelector('canvas');
  ctx = canvas.getContext('2d');
  addEventListener('resize', resize);
  resize();
}

export function updateTitle(dt, game) {
  if (!el) return;
  const on = game.phase === 'menu';
  el.classList.toggle('off', !on);
  document.getElementById('ui').style.visibility = on ? 'hidden' : '';
  acc += dt;
  if (on && acc > REDRAW) {
    acc = 0;
    draw();
  }
}
