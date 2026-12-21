import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { PRESET, validLoadout } from '../src/combos/loadout.js';

const PORT = Number(process.env.PORT) || 8787;
const DELAY = 3;
const NEXT_DELAY = 3000;
const CODE_LEN = 4;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MODES = ['private', 'koth', 'bracket'];
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

const http = createServer(async (req, res) => {
  try {
    const path = normalize(join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const file = path.startsWith(DIST) && extname(path) ? path : join(DIST, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found (run npm run build)');
  }
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
const rooms = new Map();
let nextId = 1;
let nextMatch = 1;

wss.on('connection', (ws) => {
  const c = { id: nextId++, name: 'Player', ws, room: null, ready: false, wins: 0, streak: 0, loadout: PRESET };
  send(c, { t: 'welcome', id: c.id });
  ws.on('message', (data) => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (m && typeof m === 'object') handle(c, m);
  });
  ws.on('close', () => leave(c));
});

http.listen(PORT, () => console.log(`Framerate server on http://localhost:${PORT} (ws /ws)`));

function handle(c, m) {
  const r = c.room;
  const s = slot(c, r);
  const int = (v) => Number.isInteger(v);
  switch (m.t) {
    case 'hello':
      c.name = String(m.name ?? '').trim().slice(0, 16) || c.name;
      if (r) sendRoom(r);
      break;
    case 'loadout':
      if (!validLoadout(m.moves)) return error(c, 'bad loadout');
      c.loadout = [...m.moves];
      break;
    case 'create':
      if (!MODES.includes(m.mode)) return error(c, 'bad mode');
      leave(c);
      joinRoom(c, makeRoom(m.mode));
      break;
    case 'join': {
      const room = rooms.get(String(m.code ?? '').trim().toUpperCase());
      if (!room) return error(c, 'no such room');
      if (room === r) return;
      leave(c);
      joinRoom(c, room);
      break;
    }
    case 'ready':
      if (!r) return;
      c.ready = !!m.on;
      sendRoom(r);
      tryNext(r);
      break;
    case 'start':
      if (!r || r.host !== c.id || r.mode === 'private' || r.state === 'running') return error(c, 'cannot start');
      start(r, c);
      break;
    case 'input':
      if (s < 0 || !int(m.f) || !int(m.b)) return;
      r.match.log.push([m.f, s, m.b]);
      broadcast(r, { t: 'input', f: m.f, s, b: m.b }, c);
      break;
    case 'hash': {
      if (s < 0 || !int(m.f) || typeof m.h !== 'number') return;
      const hashes = r.match.hashes;
      const e = hashes.get(m.f) ?? [];
      e[s] = m.h;
      hashes.set(m.f, e);
      if (e[1 - s] === undefined) return;
      hashes.delete(m.f);
      if (e[0] !== e[1]) broadcast(r, { t: 'desync', f: m.f });
      break;
    }
    case 'result': {
      if (s < 0 || m.match !== r.match.id) return;
      const res = r.match.results;
      res[s] = m.winner === r.match.p1 || m.winner === r.match.p2 ? m.winner : null;
      if (res[1 - s] === undefined) return;
      if (res[0] !== res[1]) broadcast(r, { t: 'desync', f: -1 });
      endMatch(r, res[0] === res[1] ? res[0] : null);
      break;
    }
    case 'forfeit':
      if (s >= 0) endMatch(r, s ? r.match.p1 : r.match.p2);
      break;
    case 'leave':
      leave(c);
      break;
  }
}

function makeRoom(mode) {
  let code;
  do code = Array.from({ length: CODE_LEN }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');
  while (rooms.has(code));
  const r = { code, mode, host: null, players: [], queue: [], king: null, bracket: null, match: null, cur: null, state: 'lobby', timer: null };
  rooms.set(code, r);
  return r;
}

function joinRoom(c, r) {
  Object.assign(c, { room: r, ready: false, wins: 0, streak: 0 });
  r.players.push(c);
  r.host ??= c.id;
  if (r.mode === 'koth') r.queue.push(c.id);
  sendRoom(r);
  if (r.match) {
    send(c, matchMsg(r));
    for (const [f, s, b] of r.match.log) send(c, { t: 'input', f, s, b });
  }
  tryNext(r);
}

function leave(c) {
  const r = c.room;
  if (!r) return;
  const s = slot(c, r);
  c.room = null;
  r.players = r.players.filter((p) => p !== c);
  r.queue = r.queue.filter((id) => id !== c.id);
  if (r.king === c.id) r.king = null;
  if (!r.players.length) {
    clearTimeout(r.timer);
    rooms.delete(r.code);
    return;
  }
  if (r.host === c.id) r.host = r.players[0].id;
  if (s >= 0) endMatch(r, s ? r.match.p1 : r.match.p2);
  else {
    sendRoom(r);
    tryNext(r);
  }
}

function start(r, c) {
  const ids = r.players.map((p) => p.id);
  if (r.mode === 'koth') {
    if (ids.length < 2) return error(c, 'need 2+ players');
    r.king = null;
    r.queue = ids;
  } else {
    if (ids.length < 3 || ids.length > 8) return error(c, 'need 3-8 players');
    for (let i = ids.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const size = ids.length <= 4 ? 4 : 8;
    const real = ids.length - size / 2;
    const rounds = [];
    for (let n = size / 2; n >= 1; n /= 2) rounds.push(Array.from({ length: n }, () => ({ p1: null, p2: null, winner: null, done: false })));
    rounds[0].forEach((m, i) => {
      if (i < real) [m.p1, m.p2] = [ids[2 * i], ids[2 * i + 1]];
      else m.p1 = ids[real + i];
    });
    r.bracket = { rounds, champion: null };
  }
  r.state = 'running';
  sendRoom(r);
  tryNext(r);
}

function tryNext(r) {
  if (r.match || r.timer) return;
  if (r.mode === 'private') {
    const [a, b] = r.players;
    if (a?.ready && b?.ready) startMatch(r, a.id, b.id);
  } else if (r.state === 'running' && r.mode === 'koth') {
    r.king ??= r.queue.shift() ?? null;
    if (r.king && r.queue.length) startMatch(r, r.king, r.queue.shift());
  } else if (r.state === 'running') advance(r);
}

function advance(r) {
  const R = r.bracket.rounds;
  let next = null;
  R.forEach((round, k) => round.forEach((m, i) => {
    if (m.done) return;
    if (k) {
      const a = R[k - 1][2 * i], b = R[k - 1][2 * i + 1];
      if (!a.done || !b.done) return;
      [m.p1, m.p2] = [a.winner, b.winner];
    }
    const a = present(r, m.p1), b = present(r, m.p2);
    if (a && b) {
      next ??= m;
      return;
    }
    m.winner = a ? m.p1 : b ? m.p2 : null;
    m.done = true;
  }));
  const final = R.at(-1)[0];
  if (next) {
    r.cur = next;
    return startMatch(r, next.p1, next.p2);
  }
  if (!final.done) return;
  r.bracket.champion = final.winner;
  r.state = 'done';
  sendRoom(r);
}

function startMatch(r, p1, p2) {
  const loadouts = [p1, p2].map((id) => r.players.find((p) => p.id === id).loadout);
  r.match = { id: nextMatch++, seed: (Math.random() * 2 ** 31) | 0, p1, p2, loadouts, delay: DELAY, results: [], hashes: new Map(), log: [] };
  r.state = 'running';
  broadcast(r, matchMsg(r));
  sendRoom(r);
}

function endMatch(r, winner) {
  const m = r.match;
  if (!m) return;
  r.match = null;
  const loser = winner === m.p1 ? m.p2 : winner === m.p2 ? m.p1 : null;
  const w = r.players.find((p) => p.id === winner);
  const l = r.players.find((p) => p.id === loser);
  if (w) { w.wins++; w.streak++; }
  if (l) l.streak = 0;
  if (r.mode === 'private') r.state = 'lobby';
  if (r.mode === 'koth') {
    const king = winner ?? m.p1;
    r.king = present(r, king) ? king : null;
    for (const id of [m.p1, m.p2]) if (id !== r.king && present(r, id)) r.queue.push(id);
  }
  if (r.mode === 'bracket' && winner !== null) Object.assign(r.cur, { winner, done: true });
  broadcast(r, { t: 'matchEnd', id: m.id, winner });
  sendRoom(r);
  r.timer = setTimeout(() => {
    r.timer = null;
    tryNext(r);
  }, NEXT_DELAY);
}

function slot(c, r) {
  return r?.match ? [r.match.p1, r.match.p2].indexOf(c.id) : -1;
}

function present(r, id) {
  return id !== null && r.players.some((p) => p.id === id);
}

function matchMsg(r) {
  const { id, seed, p1, p2, loadouts, delay } = r.match;
  return { t: 'match', id, seed, p1, p2, loadouts, delay, spectators: r.players.map((p) => p.id).filter((x) => x !== p1 && x !== p2) };
}

function sendRoom(r) {
  broadcast(r, {
    t: 'room', code: r.code, mode: r.mode, host: r.host, state: r.state, queue: r.queue, king: r.king, bracket: r.bracket,
    players: r.players.map(({ id, name, ready, wins, streak }) => ({ id, name, ready, wins, streak })),
    match: r.match && { id: r.match.id, p1: r.match.p1, p2: r.match.p2 },
  });
}

function broadcast(r, msg, except) {
  const data = JSON.stringify(msg);
  for (const p of r.players) if (p !== except && p.ws.readyState === 1) p.ws.send(data);
}

function send(c, msg) {
  if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg));
}

function error(c, msg) {
  send(c, { t: 'error', msg });
}
