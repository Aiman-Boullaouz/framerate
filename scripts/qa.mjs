import { createServer } from 'vite';
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'qa', 'out');
const VIEWPORT = { width: 1280, height: 720 };
const TIMEOUT_MS = 180000;
const ARROW = { U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight', '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' };

const args = process.argv.slice(2);
const video = args.includes('--video');
const seedArg = args.includes('--seed') ? +args[args.indexOf('--seed') + 1] : null;
const kv = Object.fromEntries(args.filter((a) => /^\w+=/.test(a)).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const targets = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--seed' && !/^\w+=/.test(a));
if (!targets.length) targets.push('qa/scenarios');

function collect(p) {
  const abs = resolve(process.cwd(), p);
  if (!existsSync(abs)) throw new Error(`no such scenario file or dir: ${p}`);
  if (statSync(abs).isFile()) return [abs];
  return readdirSync(abs)
    .sort()
    .flatMap((n) => {
      const c = join(abs, n);
      if (statSync(c).isDirectory()) return collect(c);
      return ['.mjs', '.js'].includes(extname(n)) && !n.startsWith('_') ? [c] : [];
    });
}
const files = [...new Set(targets.flatMap(collect))];
if (!files.length) {
  console.error('no scenarios found');
  process.exit(1);
}

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  clearScreen: false,
  server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
});
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function runScenario(file) {
  const mod = await import(pathToFileURL(file).href);
  const tag = Object.entries(kv).map(([k, v]) => `${k}-${[...v].map((c) => ARROW[c]?.slice(5, 6) ?? c).join('')}`).join('_');
  const name = basename(file, extname(file)) + (tag ? '_' + tag.replace(/[^\w.-]+/g, '') : '');
  const dir = join(OUT, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const seed = seedArg ?? mod.seed ?? 1;
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    ...(video ? { recordVideo: { dir, size: VIEWPORT } } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  const checks = [];
  const shots = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`page exception: ${e.message}`));

  const ev = (fn, arg) => page.evaluate(fn, arg);
  const state = () => ev(() => window.__game.state());
  const events = (n) => ev((x) => window.__game.events(x ?? undefined), n ?? null);
  const step = (n = 1, dt = 1 / 60, render = 'each') => ev(([a, b, c]) => window.__game.step(a, b, { render: c }), [n, dt, render]);
  const check = (ok, msg) => {
    checks.push({ ok: !!ok, msg });
    console.log(`    ${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    return !!ok;
  };
  const findEvent = async (n, pred) => (await events(n)).find((e) => !pred || pred(e));
  const expect = Object.assign((cond, msg = 'expectation') => check(cond, msg), {
    eq: (a, b, msg = 'equal') => check(Object.is(a, b), `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`),
    near: (a, b, tol, msg = 'near') => check(Math.abs(a - b) <= tol, `${msg} (got ${a}, want ${b} ±${tol})`),
    event: async (n, pred, msg = `event '${n}' emitted`) => {
      const e = await findEvent(n, pred);
      check(!!e, msg);
      return e;
    },
    noEvent: async (n, pred, msg = `no '${n}' event`) => {
      const e = await findEvent(n, pred);
      check(!e, e ? `${msg} (got ${JSON.stringify(e)})` : msg);
      return !e;
    },
  });
  const down = (k) => page.keyboard.down(k);
  const up = (k) => page.keyboard.up(k);
  const keys = (k) => (Array.isArray(k) ? k : [k]);
  const t = {
    page,
    name,
    seed,
    outDir: dir,
    step,
    state,
    events,
    clearEvents: () => ev(() => window.__game.clearEvents()),
    setup: (o = {}) => ev((x) => window.__game.setup(x), o),
    cpu: (intent = {}, frames = 1) => ev(([i, f]) => window.__game.cpu(i, f), [intent, frames]),
    reseed: (n) => ev((x) => window.__game.seed(x), n),
    canvasStats: () => ev(() => window.__game.canvasStats()),
    down,
    up,
    async press(k, frames = 1) {
      for (const x of keys(k)) await down(x);
      await step(frames);
      for (const x of keys(k)) await up(x);
    },
    async hold(k, frames) {
      for (const x of keys(k)) await down(x);
      await step(frames);
      for (const x of keys(k)) await up(x);
    },
    async click(button = 'left', frames = 1) {
      await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
      await page.mouse.down({ button });
      await step(frames);
      await page.mouse.up({ button });
    },
    async code(arrows, gap = 1) {
      for (const a of [...arrows].filter((c) => c.trim())) {
        if (!ARROW[a]) throw new Error(`code(): unknown arrow '${a}' (use U D L R or ↑ ↓ ← →)`);
        await down(ARROW[a]);
        await step(1);
        await up(ARROW[a]);
        if (gap > 1) await step(gap - 1);
      }
    },
    async shot(label, { animations = 'disabled' } = {}) {
      const file = `${String(shots.length + 1).padStart(2, '0')}-${label.replace(/[^\w.-]+/g, '_')}.png`;
      await page.screenshot({ path: join(dir, file), animations });
      shots.push({ file: join(dir, file), label, state: await state() });
      return join(dir, file);
    },
    args: kv,
    async strip(label, n = 40, opts = {}) {
      const r = await ev(([a, b]) => window.__game.strip(a, b), [n, opts]);
      const out = {};
      for (const k of ['sheet', 'onion']) {
        out[k] = join(dir, `${label}-${k}.png`);
        writeFileSync(out[k], Buffer.from(r[k].split(',')[1], 'base64'));
      }
      out.motion = join(dir, `${label}-motion.json`);
      writeFileSync(out.motion, JSON.stringify({ slide: r.slide, frames: r.frames }, null, 1));
      const max = Math.max(1, ...r.frames.map((f) => f.speed));
      const bars = '▁▂▃▄▅▆▇█';
      console.log(`    strip ${label}: ${n} frames, peak ${Math.round(max)} rad/s at #${r.frames.findIndex((f) => f.speed === max)}, foot slide L ${r.slide[0]} m R ${r.slide[1]} m`);
      console.log('    speed ' + r.frames.map((f) => bars[Math.min(7, Math.floor((f.speed / max) * 8))]).join(''));
      console.log('    event ' + r.frames.map((f) => (f.ev.length ? '!' : f.frozen ? '-' : ' ')).join(''));
      for (const f of r.frames.filter((f) => f.ev.length)) console.log(`      #${f.i}: ${f.ev.join(' ')}`);
      console.log(`    ${relative(ROOT, out.sheet)}  ${relative(ROOT, out.onion)}`);
      shots.push({ file: out.sheet, label, state: await state() });
      return { ...out, ...r, sheet: out.sheet, onion: out.onion };
    },
    log: (...a) => console.log('    ', ...a),
    expect,
  };

  let thrown = null;
  let timer;
  try {
    await page.goto(`${base}?test=1&seed=${seed}`);
    await page.waitForFunction(() => window.__game, null, { timeout: 30000 });
    await step(1);
    const gl = await t.canvasStats();
    if (!(gl.mean > 120 && gl.darkFrac > 0.002 && gl.darkFrac < 0.6)) throw new Error(`WebGL canvas looks blank: ${JSON.stringify(gl)}`);
    await Promise.race([
      mod.default(t),
      new Promise((_, rej) => (timer = setTimeout(() => rej(new Error(`timed out after ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS))),
    ]);
  } catch (e) {
    thrown = e;
  }
  clearTimeout(timer);
  let finalState = null;
  let allEvents = [];
  try {
    finalState = await state();
    allEvents = await events();
  } catch {}
  if (thrown) {
    errors.push(`scenario threw: ${thrown.stack ?? thrown}`);
    try {
      await t.shot('on-error');
    } catch {}
  }
  const vid = page.video();
  await context.close();
  if (vid) renameSync(await vid.path(), join(dir, 'video.webm'));
  const pass = !errors.length && checks.every((c) => c.ok);
  writeFileSync(
    join(dir, 'result.json'),
    JSON.stringify({ scenario: relative(ROOT, file), seed, pass, errors, checks, shots, state: finalState, events: allEvents }, null, 2),
  );
  return { name, dir, pass, errors, checks, shots };
}

const results = [];
try {
  for (const f of files) {
    console.log(`\n▶ ${relative(ROOT, f)}`);
    results.push(await runScenario(f));
    const r = results.at(-1);
    for (const e of r.errors) console.log(`    ERROR ${e}`);
  }
} finally {
  await browser.close();
  await server.close();
}

console.log('\n== QA summary ==');
for (const r of results) {
  const failed = r.checks.filter((c) => !c.ok).length;
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${r.checks.length - failed}/${r.checks.length} checks, ${r.errors.length} errors, ${r.shots.length} shots)  ${relative(ROOT, r.dir)}/`);
}
const nFail = results.filter((r) => !r.pass).length;
console.log(`\n${nFail ? 'FAIL' : 'PASS'}: ${results.length - nFail} passed, ${nFail} failed`);
process.exit(nFail ? 1 : 0);
