const handlers = {};
let ws = null;
let queue = [];

export const net = { id: null };

export function on(type, fn) {
  (handlers[type] ||= new Set()).add(fn);
  return () => handlers[type].delete(fn);
}

function emit(type, msg) {
  handlers[type]?.forEach((fn) => fn(msg));
}

export function connect() {
  if (ws) return ws;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => {
    queue.forEach((m) => ws.send(m));
    queue = [];
    emit('open');
  };
  ws.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (msg.t === 'welcome') net.id = msg.id;
    emit(msg.t, msg);
  };
  ws.onclose = () => {
    ws = null;
    queue = [];
    net.id = null;
    emit('close');
  };
  return ws;
}

export function disconnect() {
  ws?.close();
}

export function send(msg) {
  const s = JSON.stringify(msg);
  if (ws?.readyState === 1) ws.send(s);
  else if (ws) queue.push(s);
}

export const hello = (name) => send({ t: 'hello', name });
export const create = (mode) => send({ t: 'create', mode });
export const join = (code) => send({ t: 'join', code });
export const ready = (on) => send({ t: 'ready', on });
export const start = () => send({ t: 'start' });
export const input = (f, b) => send({ t: 'input', f, b });
export const hash = (f, h) => send({ t: 'hash', f, h });
export const leave = () => send({ t: 'leave' });
export const result = (match, winner) => send({ t: 'result', match, winner });
