# Fight camera recipes

Contents: 1 Smoothing math · 2 Lock-on yaw and side swaps · 3 Arena clamp (walls, corners, foam) · 4 Shake · 5 FOV punch · 6 Cinematic hand-off · 7 Probes (node + qa) · 8 Debugging

The probes in section 7 were run against the current code. The code in sections 2 to 5 is a design sketch: run the probes after you adapt it.

## 1. Smoothing math

`k = 1 - Math.exp(-rate * dt)` per frame (camera.js:98) and `damp(a, b, rate, dt)` in `src/core/math.js` give the same convergence at any frame rate. A fixed `lerp(a, b, 0.1)` per frame is twice as fast at 120 fps as at 60.

- Half-life = `ln 2 / rate`. `FOLLOW = 6` gives 0.12 s to halve the gap and about 0.5 s to close 95%. The look point uses `rate * 1.5` = 9.
- Steady lag behind a target moving at `v` m/s is about `v / rate`. Measured with the probe: 0.83 / 0.87 / 0.90 m at 30 / 60 / 144 fps for a 3 m/s strafe. A spread under about 10% is sampling, not a bug.
- `dt` must be the real frame time (`time.rawDt`, `draw(real)` in main.js). Sim `dt` freezes in hitstop and the camera would stop with it.
- A critically damped spring (position plus velocity) removes the speed kink when a target starts moving. Only worth it if the follow feels "rubbery on start"; the exp lerp is fine for a fighter.

## 2. Lock-on yaw and side swaps

camera.js:74-77 recomputes `yaw = yawTo(p, c)` every frame and lerps the world position (camera.js:99). When the yaw flips by more than about 90° without a cinematic (a blink behind, a dodge through), the camera travels on a straight chord across the fighters instead of around them. The probe measured a pass 0.45 m from the opponent's centre at head height.

Smooth the yaw instead of the point, and cut when the flip is too large to blend:

```js
let camYaw = null;
const YAW_RATE = 8, CUT_YAW = 1.75;

function lockYaw(p, c, dt) {
  const gap = Math.hypot(c.x - p.x, c.z - p.z);
  const target = gap < 0.2 && camYaw != null ? camYaw : yawTo(p, c);
  if (camYaw == null || Math.abs(angleDiff(camYaw, target)) > CUT_YAW) {
    camYaw = target;
    return true;
  }
  camYaw += angleDiff(camYaw, target) * (1 - Math.exp(-YAW_RATE * dt));
  return false;
}
```

`followTarget` then builds `wantPos` from `camYaw` and, when `lockYaw` returns true, copies `wantPos` into `pos` and `wantLook` into `look` (a cut). Reset `camYaw = null` on `roundStart`. Do not reuse `snap` for this: the snap branch (camera.js:94) adds the intro swoop offset (+2.5 m up, +2 m right).

The `gap < 0.2` guard covers `atan2(0, 0) = 0`: two fighters on the same spot would snap the yaw to 0.

## 3. Arena clamp (walls, corners, foam)

The arena is a known square, so no raycasts are needed. Fighters stay within `LIM = ARENA.half - FIGHTER.radius = 5.6`. Foam blocks start at `ARENA.half + FOAM_GAP = 7.1` (render/index.js:16, 147), inner faces about 6.95 to 7.45, 0.5 to 1.9 m tall, stacks up to about 2.8 m. A camera with `max(|x|, |z|) > 6.8` can end up behind a block.

Spring-arm adaptation: pull the camera toward a pivot inside the ring, and crane it up by part of the distance it lost so the shot stays readable.

```js
const CAM_LIM = 6.7, CRANE = 0.5;

function keepInArena(v, pivot) {
  let k = 1;
  for (const a of ['x', 'z']) if (Math.abs(v[a]) > CAM_LIM) k = Math.min(k, (Math.sign(v[a]) * CAM_LIM - pivot[a]) / (v[a] - pivot[a]));
  if (k >= 1) return v;
  const lost = Math.hypot(v.x - pivot.x, v.z - pivot.z) * (1 - k);
  v.x = pivot.x + (v.x - pivot.x) * k;
  v.z = pivot.z + (v.z - pivot.z) * k;
  v.y += lost * CRANE;
  return v;
}
```

- Follow: apply it to `wantPos` (pivot = the player's position) so the push-in is smoothed, and again to `pos` after the lerp, so the blend from a cinematic never passes behind a block.
- Cinematics and KO orbit: apply it to `cam.position` right after `cinematic(...)` with the look point as pivot, then call `cam.lookAt` again on that same point. Or shrink the radius in `kit.orbit` / the KO branch (camera.js:70) so `center + r` stays inside `CAM_LIM`.
- Checked with the qa probe: with the player's back to the wall at z = -5.5 the follow camera sits at z = -9.25, behind the foam, and only the opponent's head shows.

## 4. Shake

Order: follow or cinematic writes position and `lookAt`, then shake moves the camera in its local frame (camera.js:109-114). That order is right. Nothing accumulates, because the next frame rewrites the base pose. Never add shake to `wantPos` or `pos`: the smoothing would eat it and the follow would fight it.

What to change: camera.js:111-113 picks a fresh `Math.random()` every frame. That is white noise. It buzzes at the display rate, so it feels different at 60 and 144 Hz. Sample a smooth signal of real time instead:

```js
let shakeT = 0;
const wob = (t, s) => 0.6 * Math.sin(t * 70 + s) + 0.4 * Math.sin(t * 131 + s * 2.3);

shakeT += dt;
cam.translateX(a * wob(shakeT, 1));
cam.translateY(a * wob(shakeT, 7));
cam.rotateZ(a * 0.15 * wob(shakeT, 13));
```

70 and 131 rad/s are about 11 and 21 Hz, under the 30 Hz a 60 fps display can show.

Model: ours is an amplitude in prototype pixel units (`shake(strength, duration)`: jab 3, hook 7, huge 20+, capped at 40) with exponential decay at `2.1 / duration` (12% left at `duration`). The source skills use trauma in 0..1, decaying linearly at 1 to 1.5 per second, with offset = `trauma²`, so small hits barely move the camera. Switching is optional: keep the `shake(strength, duration)` signature because every caller uses it, and map `trauma = sqrt(strength / 40)`, so `a = MAX * trauma² = MAX * strength / 40`: today's amplitudes already behave like trauma², so existing shakes keep their size (game-feel uses the same mapping).

Ranges: offset at full shake 0.2 to 0.55 world units (ours: 40 × `SHAKE_PX` 0.007 = 0.28 m), roll 0.05 to 0.12 rad (ours: 0.042 rad). A "reduce camera shake" option scales `a` and drops the roll.

## 5. FOV punch

There is none yet. The main camera is fixed at 55° (main.js:25). Panel cameras set their own FOV (panels.js:128, 135).

```js
const BASE_FOV = 55;
let fovKick = 0;
export function punchFov(deg) { fovKick = Math.min(10, fovKick + deg); }

fovKick *= Math.exp(-dt / 0.2);
if (fovKick < 0.01) fovKick = 0;
if (cam.fov !== BASE_FOV + fovKick) { cam.fov = BASE_FOV + fovKick; cam.updateProjectionMatrix(); }
```

Put it at the end of `updateCamera` and reset `fovKick` on `roundStart`. Use +4 to 8° for a dash or blink and +8° for a KO; cap at 10. Without `updateProjectionMatrix()` the change does not show. A cinematic that wants another FOV must go through this too, or the next frame snaps it back. Zoom in (a negative kick) for a "focus" beat is the same code with a lower bound.

## 6. Cinematic hand-off

- Entry (`setCinematic(fn)` / `kit.orbit`) is a hard cut. The Flash Step probe measured an 8.6 m jump on the first frame. That is good: a cut should be a clear change (more than about 30° or 2 m). A small jump reads as a glitch, so either cut clearly or blend.
- The `fn(cam, dt, t, game)` must set the position AND the orientation every frame. If it skips `lookAt` for a frame, the shake's `rotateZ` and translations from the last frame stay in and pile up.
- Capture positions at cue time (`kit.orbit` clones `center`) for a locked shot. Read live `b.pos` (risingStar.js:49) for a tracking shot. `t` counts real seconds, so orbits keep spinning through slow-mo.
- Exit: `clearCinematic()` leaves `pos` at the last cinematic position, so the follow blends back at `FOLLOW` (about 0.5 s). Who clears: the combo executor on every exit (combos/index.js:190, only if the target is not running its own combo), `startRound` (game.js:63), `roundStart` in combos (combos/index.js:36).
- Panels (`showPanels`) render with their own cameras (panels.js:64-71). The main camera keeps running behind them and is what you see when they end. Shake does not reach the panels. Panel `t` is sim time (it slows in slow-mo).
- Letterbox bars cover 11% top and bottom (render/index.js:333, eased at rate 10 on real dt). Keep the subjects inside the middle 78% of the height.

## 7. Probes

Node probe: no browser, about 1 s. Run it from the project root. Pass: lag within 10% across the frame rates; side-swap closest approach ≥ 0.8 m; corner `max(|x|, |z|) ≤ 6.8`. Current code: pass / 0.45 / 9.21.

```bash
node --input-type=module -e "
import * as THREE from 'three';
import { initCamera, updateCamera } from './src/combat/camera.js';
import { emit } from './src/core/events.js';
const rig = (mp, cp) => { const cam = new THREE.PerspectiveCamera(55, 16/9, 0.1, 200); initCamera(cam); emit('roundStart', {});
  const me = { pos: new THREE.Vector3(...mp) }, foe = { pos: new THREE.Vector3(...cp) };
  return { cam, me, foe, game: { phase: 'fight', phaseT: 0, fighters: [me, foe], local: me } }; };
for (const dt of [1/30, 1/60, 1/144]) {
  const { cam, me, game } = rig([-3,0,-2], [0,0,2]);
  for (let t = 0; t < 1; t += dt) updateCamera(dt, game);
  for (let t = 0; t < 2; t += dt) { me.pos.x += 3 * dt; updateCamera(dt, game); }
  const p = cam.position.clone(); for (let i = 0; i < 2000; i++) updateCamera(dt, game);
  console.log('lag @1/' + Math.round(1/dt), p.distanceTo(cam.position).toFixed(3), 'm');
}
{ const { cam, me, foe, game } = rig([0,0,-2], [0,0,2]);
  for (let i = 0; i < 120; i++) updateCamera(1/60, game);
  me.pos.set(0,0,3); let near = 9;
  for (let i = 0; i < 60; i++) { updateCamera(1/60, game); near = Math.min(near, Math.hypot(cam.position.x - foe.pos.x, cam.position.z - foe.pos.z)); }
  console.log('side-swap closest', near.toFixed(2), 'm'); }
{ const { cam, game } = rig([5.6,0,5.6], [3.6,0,3.6]);
  for (let i = 0; i < 240; i++) updateCamera(1/60, game);
  console.log('corner max |x|,|z|', Math.max(Math.abs(cam.position.x), Math.abs(cam.position.z)).toFixed(2)); }
"
```

qa probe: save it as `qa/scenarios/visuals/v10-camera-walls.mjs` and run `npm run qa -- qa/scenarios/visuals/v10-camera-walls.mjs`. It logs the camera through `__game.aim` (called after `updateCamera`, before the render; leaving the camera untouched makes it a read hook), checks it, and takes a shot at each spot. Current code: centre 6.00 ok, back-to-corner 8.96 FAIL, back-to-wall 9.25 FAIL, side-wall 6.90 FAIL, circling 0.13 m/frame ok.

```js
const camLog = (t) => t.page.evaluate(() => { window.__cam = []; __game.aim = (c) => { __cam.push(c.position.toArray()); }; });
const camRead = (t) => t.page.evaluate(() => { const a = window.__cam; window.__cam = []; return a; });
const maxStep = (p) => Math.max(0, ...p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2])));
export default async function (t) {
  for (const [name, pl, cpu] of [['center', [0, -2], [0, 2]], ['back-to-corner', [5.4, 5.4], [3.6, 3.6]], ['back-to-wall', [0, -5.5], [0, -2.5]], ['side-wall', [-5.5, 0], [-5.5, 3]]]) {
    await t.setup({ playerPos: pl, cpuPos: cpu, help: false });
    await camLog(t);
    await t.step(60);
    const [x, , z] = (await camRead(t)).at(-1);
    const m = Math.max(Math.abs(x), Math.abs(z));
    t.expect(m <= 6.8, `${name}: camera in front of the foam (max |x|,|z| = ${m.toFixed(2)})`);
    await t.shot(name);
  }
  await t.setup({ playerPos: [0, -1.2], cpuPos: [0, 1.2], help: false });
  await t.step(40);
  await camLog(t);
  await t.hold('KeyA', 45);
  const s = maxStep(await camRead(t));
  t.expect(s < 0.25, `no jump while circling (max ${s.toFixed(3)} m/frame)`);
  await t.shot('circling');
  await t.page.evaluate(() => { __game.aim = null; });
}
```

Step 40 frames after `setup` before you log: the round-start snap swoops in from above (camera.js:94), and its first frames move about 0.3 m per frame.

For a special, log the same way around `t.code(...)`, and find `comboStart` / `blink` / `comboEnd` frames in `result.json` events. Expect one large step at the cinematic entry (a cut) and smaller steps on the way back.

## 8. Debugging

- Read numbers before pictures. The aim-hook log gives per-frame position. A spike is a cut or a slingshot. A slow walk past `CAM_LIM` is a wall problem. A distance under 0.8 m to a fighter means the camera is inside a body.
- Read the frames around events. Most camera bugs sit on `blink`, `comboEnd`, `parry`, `ko` and `roundStart`.
- Isolate in node: the node probe imports `camera.js` with a fake `game`. Script the exact fighter path that breaks and print the camera position each frame.
- Test-mode traps: `t.step(n, dt, 'none')` never calls `updateCamera`. `'last'` calls it once with 1/60 for n sim frames, so the camera lags in the shot. In test mode `draw()` always passes 1/60 (testhooks.js:103), so frame-rate checks belong in the node probe. `t.strip` sets `__game.aim = null` at the end, so it removes your log hook.
- Top-down sanity view: `__game.aim = (c) => { c.position.set(0, 22, 0.01); c.lookAt(0, 0, 0); }` shows where the fighters are while you read the logged camera position next to it.
