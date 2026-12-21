# Framerate (formerly Sketch Brawler)

Read `README.md` (controls, codes, tuning knobs) and `CONTRACTS.md` (module APIs, events, fighter fields) first.

Rules: never run `python`. No explanatory comments in code. Don't leave dev servers running: `npm run qa` starts and stops its own Vite.

## Testing

- `npm run build`: must pass.
- `npm run smoke`: fast node-only game-logic test (render and UI stubbed).
- `npm run qa -- <scenario-file|dir> [more paths] [--video] [--seed N] [key=value ...]`: real browser e2e test. With no path it runs every scenario under `qa/scenarios/` (subfolders included). `key=value` args reach the scenario as `t.args` and are added to its output folder name.
- `npm run anim -- pose=<name> | code=<arrows> | key=<KeyE[,Space]> [view=side|front|game] [frames=40] [every=1]`: frame strip of one move (contact sheet, onion skin, motion JSON, speed sparkline). Add `label=<name>` when several agents run it at once. Reference shots: `qa/anchors/`. Animation work follows the `animate` skill (`.claude/skills/animate/`).

### What `npm run qa` does

1. Starts Vite on a free random port (several runs can go at once), launches headless Chromium with WebGL on SwiftShader, and stops both at the end.
2. For each scenario: opens a fresh page at `/?test=1&seed=N` (1280x720), steps 1 frame and fails if the WebGL canvas looks blank, then runs the scenario.
3. A scenario FAILS on any failed `expect`, any `console.error`, any page exception, a thrown error, or after 180 s.
4. Writes `qa/out/<scenario-file-name>/`:
   - `NN-<label>.png`: screenshots from `t.shot(label)`, plus `NN-on-error.png` if the scenario threw.
   - `result.json`: `{ scenario, seed, pass, errors, checks, shots: [{file, label, state}], state (final), events (all, since the last setup) }`.
   - `video.webm` with `--video` (real-time recording, so it looks sped up/jumpy; screenshots are the reliable view).
5. Prints `ok`/`FAIL` per check, then a summary: `PASS|FAIL <name> (passed/total checks, errors, shots) qa/out/<name>/`, and a final `PASS: x passed, y failed`. Exit code 1 on any failure.

Look at the screenshots with the Read tool (they are PNGs), e.g. `Read qa/out/ultimate-full-meter/03-ghost-ring.png`. `qa/out/` is git-ignored and wiped per scenario on each run.

### Writing a scenario

Put a `.mjs` file in `qa/scenarios/` (your own subfolder is fine; files starting with `_` are shared helpers and are skipped when a folder is run). It default-exports an async function that gets the helper `t`. Optional: `export const seed = 7` (`--seed` overrides it; default 1).

```js
export default async function (t) {
  await t.setup({ playerPos: [0, -0.55], cpuPos: [0, 0.55], help: false });
  await t.cpu({ quickstep: true, move: { x: 1, z: 0 } });
  await t.step(3);
  await t.press('KeyE');
  await t.step(30);
  await t.shot('after-jab');
  await t.expect.event('whiff', (e) => e.attacker === 'player' && e.dodged);
  t.expect.eq((await t.state()).cpu.hp, 100, 'cpu untouched');
}
```

The game is paused in test mode: time moves ONLY when you step. 60 frames = 1 s at the default dt of 1/60. Rendering is about 50 ms per frame in SwiftShader, so 600 frames take about 30 s.

Helper `t` (all async unless marked):

| Call | Does |
|---|---|
| `setup(opts)` | Restarts the round (fighters, VFX, camera, combos reset), skips the intro straight to `phase: 'fight'`, turns the CPU AI off, faces the fighters at each other and clears the event log. Returns `state()`. Options: `ai` (default false; true = real CPU brain), `playerPos`, `cpuPos` (`[x, z]` or `{x, z}`; defaults: player (0, -2), CPU (0, 2)), `hp`, `meter`, `cooldowns` (player, e.g. `{ flashStep: 0 }`), `cpuHp`, `cpuMeter`, `cpuCooldowns`, `help` (false hides the controls panel, true shows it), `phase` ('fight' default; anything else leaves the round in its 1.3 s intro), `restart` (false = keep the current round and only apply the other options). |
| `step(n = 1, dt = 1/60, render = 'each')` | Advances exactly n fixed frames: real keyboard poll, game step, then render + UI. `render`: `'each'` (default; VFX and afterimages need it), `'last'`, or `'none'`. Returns `state()`. |
| `down(key)`, `up(key)` | Real Playwright key events (no stepping). Keys are `KeyboardEvent.code` names: `KeyW KeyA KeyS KeyD KeyE KeyH KeyR Space ArrowUp ArrowDown ArrowLeft ArrowRight`. |
| `press(key or [keys], frames = 1)` | Key(s) down, step `frames`, key(s) up. Punch = `press('KeyE')`. |
| `hold(key or [keys], frames)` | Same as press, for holds: `hold('KeyW', 60)`, `hold(['KeyW', 'KeyD'], 30)`. Dodge right: `down('KeyD'); press('Space'); up('KeyD')`. |
| `click('left' or 'right', frames = 1)` | Real mouse button on the canvas (LMB punch; RMB does nothing). |
| `code(arrows, gap = 1)` | Taps the real arrow keys (no modifier), one frame per key plus `gap - 1` extra frames between keys. Other held keys stay held, so `down('KeyW'); code('→→↑')` types while walking. `arrows`: `'RRU'` or `'→→↑'` (U D L R or ↑ ↓ ← →; spaces ignored). Ultimate: `code('↑↓←→↑↓')`. |
| `cpu(intent, frames = 1)` | Queues a scripted CPU intent for the next `frames` frames (and turns the AI off). `intent` is a partial Intent from CONTRACTS.md: `{ move: {x, z}, quickstep, jab, codeKeys }` (e.g. `cpu({ codeKeys: ['D'] })` types one arrow). Calls append to the queue. |
| `state()` | Snapshot: `{ frame, phase, phaseT, round, winner, ai, time: {now, real, dt, scale, stop}, player, cpu }`. Each fighter: `{ id, pos, vel, facing, tilt, hp, meter, state, stateT, stun, attack: {kind, t, hitDone} or null, locked, hidden, ko, flash, pose, cooldowns, code: [buffer], codeT (seconds since the last code key), intent }`. Numbers rounded to 3 decimals. |
| `events(name?)` | The event log since the last `setup` / `clearEvents` (ring buffer, last 2000), optionally filtered by name. Each: `{ frame, t, name, ...payload }`; fighters become `'player'`/`'cpu'`, combos become their id (`'ultimate'`, `'flashStep'`...), vectors become `{x, y, z}`. Event names and payloads: CONTRACTS.md. |
| `clearEvents()` | Empties the log. |
| `shot(label, { animations = 'disabled' })` | Screenshot to `qa/out/<scenario>/NN-label.png` and records `state()` with it. CSS animations/transitions are fast-forwarded by default (so banners like FIGHT! and the code callout are gone); pass `{ animations: 'allow' }` to catch them mid-animation. Returns the path. |
| `reseed(n)` | Reseeds `Math.random` (all gameplay, AI and VFX randomness). |
| `strip(label, frames = 40, { view = 'side', every = 1, pose, who = 'player' })` | Steps `frames` frames and writes `qa/out/<scenario>/<label>-sheet.png` (one tile per frame: pose, progress, joint speed, `STOP`, events in red), `<label>-onion.png` (all frames overlaid) and `<label>-motion.json` (per-frame joint speed, fastest joint, root speed, feet, events; `slide` = max planted-foot slide in m). `view`: `side`/`front` = fixed lab camera at the fighter's start, `game` = game camera cropped on the fighter. `pose` sweeps that pose's progress 0..1 snapped, ignoring gameplay (unknown names throw). `STOP` = frames where the sim did not advance (`frozen`). During panel cinematics every view shows the panels. Prints a speed sparkline. |
| `canvasStats()` | Renders and reads the canvas: `{ webgl, w, h, mean, darkFrac, renderer }`. |
| `expect(cond, msg)` | Soft check: logs ok/FAIL, the scenario keeps going, any FAIL fails it. Returns the bool. |
| `expect.eq(a, b, msg)`, `expect.near(a, b, tol, msg)` | Strict equality / numeric tolerance. |
| `await expect.event(name, pred?, msg)` | Some logged event `name` matches `pred(e)`. Returns the event. |
| `await expect.noEvent(name, pred?, msg)` | No logged event matches. |
| `log(...)` | Prints indented in the run output. |
| `page`, `name`, `seed`, `outDir` | The raw Playwright page and run info. Throw an Error for a hard fail. |

Determinism: same seed + same steps = identical results (AI included). Real time is not used while paused.

Examples: `qa/scenarios/_examples/jab-whiffs-vs-quickstep.mjs` and `qa/scenarios/_examples/ultimate-full-meter.mjs`. The V2 rules (typing, punch blocked, timeout, parry, dodge recovery, CPU tell, help) are in `qa/scenarios/v2/`; `parry-combo.mjs` shows how to time a dodge against a combo strike (probe run, then the same seed again).

### Test hooks in the page

`src/core/testhooks.js`, wired from `src/main.js`, active only with `?test=1` (`&seed=N` seeds `Math.random` before the game is built). It exposes `window.__game`: `paused` (true at load), `pause()`, `resume()` (back to the real-time loop), `step(n, dt, {render})`, `state()`, `seed(n)`, `setup(opts)`, `cpu(intent, frames)`, `events(name?)`, `clearEvents()`, `canvasStats()`, `strip(n, opts)` (returns the sheets as data URLs), `aim` (set by `strip` to override the camera after `updateCamera`). `window.__rigs.player` / `.cpu` are the rigs (`cur` = current joint Eulers). Same semantics as the helper above. Keyboard input is NOT faked: the keys go through the real `keydown` listeners and `keyboard.poll()`.

To look at the game by hand: `npm run dev`, open `http://localhost:5173/?test=1`, and drive `__game` from the console (stop the server afterwards).
