import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import WebSocket from 'ws';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((r) => {
  const s = createServer().listen(0, () => {
    const p = s.address().port;
    s.close(() => r(p));
  });
});
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failed++;
};

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const c = { ws, msgs: [], send: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)) };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    c.msgs.push(m);
    if (m.t === 'welcome') c.id = m.id;
    if (m.t === 'room') c.room = m;
  });
  ws.on('error', () => {});
  c.open = new Promise((r) => ws.on('open', r));
  return c;
}

try {
  await new Promise((r) => srv.stdout.once('data', r));
  const bystander = client();
  await bystander.open;

  const evil = [
    { t: 'hello', name: { toString: 1 } },
    { t: 'join', code: { toString: null, valueOf: null } },
    'x'.repeat(5000),
  ];
  for (const m of evil) {
    const e = client();
    await e.open;
    e.send(m);
    await sleep(100);
  }
  const bad = client();
  await bad.open;
  bad.ws.send(Buffer.from([0xff, 0xfe, 0xfd]), { binary: false });
  await sleep(100);
  check(srv.exitCode === null && bystander.ws.readyState === 1, 'server survives crash messages');

  const prober = client();
  await prober.open;
  for (let i = 0; i < 25; i++) prober.send({ t: 'join', code: 'ZZZZ' });
  await sleep(150);
  check(prober.ws.readyState !== 1, 'room code sweeping gets disconnected');

  const a = client(), b = client();
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create', mode: 'private' });
  await sleep(100);
  b.send({ t: 'join', code: a.room.code });
  await sleep(100);
  a.send({ t: 'ready', on: true });
  b.send({ t: 'ready', on: true });
  await sleep(100);
  const match = a.msgs.find((m) => m.t === 'match');
  check(!!match && b.msgs.some((m) => m.t === 'match'), 'private match starts');
  const delay = match.delay;
  for (let f = delay; f < delay + 4; f++) a.send({ t: 'input', f, b: 0 });
  a.send({ t: 'input', f: delay + 50, b: 0 });
  for (let i = 0; i < 1000; i++) a.send({ t: 'hash', f: 60 * (i + 100), h: 1 });
  await sleep(150);
  const got = b.msgs.filter((m) => m.t === 'input').map((m) => m.f);
  check(got.join() === [delay, delay + 1, delay + 2, delay + 3].join(), `only in-window inputs relayed (got ${got.join()})`);
  a.send({ t: 'result', match: match.id, winner: a.id });
  b.send({ t: 'result', match: match.id, winner: a.id });
  await sleep(100);
  check(b.msgs.some((m) => m.t === 'matchEnd' && m.winner === a.id), 'agreed result ends the match');
  check(bystander.ws.readyState === 1, 'bystander still connected');
} finally {
  srv.kill();
}
console.log(failed ? `FAIL: ${failed} checks failed` : 'PASS');
process.exit(failed ? 1 : 0);
