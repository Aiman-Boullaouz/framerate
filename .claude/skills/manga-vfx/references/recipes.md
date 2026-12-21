# Manga VFX recipes

Contents: 1. Effect brief · 2. Envelopes · 3. Pooled spawns · 4. Hit spark layers · 5. Speed lines, flash, dim, letterbox · 6. Afterimages and smears · 7. Panel cinematics · 8. Projection visuals · 9. Shader and pass rules

## 1. Effect brief

Write this before code and keep it in `qa/anim/journal/vfx-<effect>.md`:

```
Effect: <name>       Trigger: <event name | move cue at t=...>
Colour role: ink | team (owner) | HOT (hit only)       Family mark: <shape no other move uses>
Beats @60fps: anticipation f..f | telegraph | hold = STOP n frames, peak on frame k | sustain f..f | aftermath f..f
Layers (3-5): <what> - <function> - <clock dt|rawDt> - <life s>
Readability: victim readable by frame ..; full-screen layers on screen at once: <which, max 2>
KEEP IF ...   KILL IF ...
Strip: npm run anim -- code=<arrows> view=game every=2 frames=<n>
```

## 2. Envelopes

- `pulseEnvelope` and `crossedCues` are in `.claude/skills/animate/references/techniques.md`. Use them; don't add a second copy.
- Write intensity as a pure function of age (`k = life / max` in `addFx` updates, `st.lineT / st.lineDur` in mangafx), not as values summed frame by frame. Then `step()` scrubs reproduce it.
- Impacts snap: full on the first frame, then fall. The speed-line curve `k * t * (2 - t)` on remaining time `t` is the pattern: it starts at full and eases out. Charge-ups are the opposite (`easeInCubic` toward the release). Never `sin(pi * t)` for a hit.
- Quantise boiling ink to about 20 fps from `time.real` (`SEED_FPS`): steady 60 Hz noise reads as video noise, not drawing.

## 3. Pooled spawns

`addFx(obj, life, update, mat, list, cap)` already supports a material pool (`e.pool`, returned in `removeFx`) and caps (`MAX_GHOSTS`, `MAX_DECALS`). `spawnAfterimage` uses both. Do the same for the other spawns, which today build a new material per call:

```js
const streakMats = [];
function inkStreak(from, to, width, life, color = COLORS.ink) {
  const mat = streakMats.pop() ?? new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  mat.color.set(color);
  const m = along(new THREE.Mesh(ctx.streakGeo, mat), from, to, width);
  m.renderOrder = 4;
  const e = addFx(m, life, streakUpdate, mat);
  e.pool = streakMats;
  e.w = width;
  return e;
}
```

- Module-level scratch vectors (`_v`, `_q`, `_m`, `_s`) instead of `new THREE.Vector3()` / `.clone()` inside spawns and updates. `along()` and the heavy branch of `spawnHitSpark` allocate today.
- Update callbacks: one shared function reading per-entry fields (`e.w`), not a new closure per spawn.
- Particles: one `InstancedMesh` per family (`drops`, `MAX_DROPS`). Keep a fixed array of drop records and swap-remove instead of `splice`. Hide unused slots with a zero-scale matrix and set `needsUpdate` once per frame. Skip the upload when the list was and is empty.
- Shared textures (`ctx.splat`) and geometry (`ctx.plane`, `ctx.streakGeo`) are never disposed per effect. Only pooled materials and render targets have owners.
- Everything resets in `clearFx()` on `roundStart`. Pools survive the reset.

## 4. Hit spark layers (heavy hit today)

| Layer | Function | Clock | Life | Note |
|---|---|---|---|---|
| Impact frame | mangafx `INVERT` | rawDt | 34 ms | peak on frame 1, good |
| HOT star | mangafx `BURST` | rawDt | 0.14 s | full on frame 1, good |
| Ink splash sprite | `splash()` | dt | 0.4 s | grows from 35% only after hitstop; drawn over the victim (`depthTest: false`) |
| HOT splash sprite | `splash()` | dt | 0.35 s | same growth issue |
| Ink and HOT drops | `burst()` | dt | 0.4-0.9 s | freeze in STOP (good); large ones land as decals |
| 9 radial ink streaks | `inkStreak()` | dt | 0.24 s | |
| Floor splat | `decal()` | dt | 2.5 s | aftermath, good |
| Victim afterimage | `applyHit` in `src/combat/index.js` | dt | 0.4 s | |
| Flash | move cue `flash(c.color, ...)` | rawDt | 0.3 s | always HOT unless `'#fff'` |

That is 9 layers on one spot, against the 3-5 budget. Before adding a layer, drop or shrink one. Light hits (`strength < 0.8`) get the ink splash, drops and a small decal only. Splash sprites should be at full size on the spawn frame and gone (or below torso size) by the first frame after `STOP`.

## 5. Speed lines, flash, dim, letterbox

- Speed lines are event-driven: add a row to `LINES` (`dur`, `k` strength) and a handler in `initMangaFx()`. Pass `track` (a fighter) so the centre follows them, and `dir` for parallel lines along the motion. Radial = arrival/impact, parallel = travel.
- One line slot: a later event replaces the current lines. Give new events a priority (`k`) and skip them while a stronger set is still running, or a quickstep will cut the ult's lines.
- `flash(color, strength)`: full-screen wash in `COMPOSITE` at up to 90%, linear decay over 0.3 s on rawDt. Any colour but `'#fff'` becomes HOT. Use 0.15-0.35 for landed strikes and 1 only for finishers. A strength-1 flash plus an impact frame on the same frame is already 2 full-screen layers.
- `setDim(x)` darkens the world (damped, rawDt). `setLetterbox(on)` draws ink bars. The combo executor clears both on every exit (`src/combos/index.js`), so cues only switch them on.

## 6. Afterimages and smears

- `ghost(f, { at, pose, amount, yaw, life, opacity, hold })` in `src/combos/kit.js` poses the live rig, snapshots it and calls `spawnAfterimage`. `hold: true` keeps full opacity until the last 0.3 s: for decoys left behind (Echo Pincer). Plain fade: for trails.
- Trails: ghosts every 2-3 frames along the path with falling `opacity` (0.6 to 0.3) and rising `life`, like `flashStep.js` (6 ghosts over the blink arc). More than `MAX_GHOSTS` (16) recycles the oldest, so a 30-ghost ult ring must expect recycling.
- Team tone comes from `fighter` (`team()` in `index.js`; ghost colours in `TEAM` of `src/render/figure.js`). Never pass a colour for afterimages.
- Streaks: `spawnStreak(from, to, { fighter, width, life })` = team-coloured tapered cylinder. Several at random heights between two points = a blink; a ring of 8 around the target = a spin. The ink ribbon and the vertex smear: animate `references/techniques.md`.

## 7. Panel cinematics

```js
showPanels({ duration, panels: [{ poly: [[x, y], ...], cam: faceCam(fighter, { yaw, dist, h, look, fov }) }, ...] });
```

- At most 4 panels (`MAX`), at most 6 vertices each (`EDGES`), coordinates 0..1 with y = 0 at the top. Shared edges must use identical points, or gutters vary in width (`GUTTER` 14 px, `BORDER` 5 px).
- `duration` runs on sim time (`time.now`), so hitstop and slow-mo extend it. The slam-in (`STAGGER` 50 ms per panel, `SLAM` 90 ms) runs on `time.real`. Panels clear on `comboEnd`, `ultimateEnd` and `roundStart`; call `clearPanels()` in a cue to end earlier.
- Cameras: `faceCam` (close-up, yaw around the fighter's facing, optional `to` look target) and `orbitCam` (establishing shot that spins with `t`). `cam(cam, game, t)` runs every frame, so it may track moving fighters.
- Composition: 1 establishing (orbit, high), 1 attacker close-up, 1 victim reaction (low `h`, wide `fov`), optional 1 impact detail. Change yaw by at least 0.5 rad between neighbours. Order panels in reading order (top-left to bottom-right) to match the action order. The HUD covers the top strip, so keep faces out of the top corners.
- Panels render at `SCALE` 0.5 into 8-bit targets and skip `WIDE_LAYER` (no splash sprites). The post marks (`uCenter`, `uHit`) use the main camera (see `impact-pass.md`).

## 8. Projection visuals

`src/combos/projection.js` draws the telegraph: pooled ghosts per slot (`MAX_GHOSTS` 8, faint budget 9), strike frames at `STRIKE_BOLD`, a dashed team path (`DASH`, `GAP`, `PATH_W`, pre-allocated `strokeMesh` with `setDrawRange`) and X marks. Each part fades in over `DRAW_TIME`, and each ghost dissolves when the fighter passes it (`g.t > clock`). It runs on `time.dt`.

- Rules: a projection is beat 2 and must stay readable under everything else. No splats, decals or streaks on the X marks or the path while it is live. Faint (`FAINT` 0.22) when several prefixes still match.
- X marks are the hit accent: they should use `HOT` from `materials.js` (today a local fallback `'#ff9f1a'`).
- Ghost material: `createFigureGhostMaterial` with `uRough = ROUGH` (sketchy construction lines). Rebuilds happen only when `f.projection` identity or `.moved` changes; keep it that way.

## 9. Shader and pass rules (three 0.187, WebGL)

- `onBeforeCompile` runs once per program, before includes resolve. Inject around chunk names (`#include <opaque_fragment>`; `output_fragment` is gone). Share uniform objects across materials (`tone.uPx` pattern) so one `.value` write reaches all of them.
- Different `onBeforeCompile` output per material needs `material.customProgramCacheKey()`, or three reuses the first program.
- Skinned vertex edits go after `#include <skinning_vertex>`. The edge pass renders with `overrideMaterial = MeshNormalMaterial`, so displaced vertices need the same patch there or the ink outline won't follow.
- To see the assembled shader on a compile error: `renderer.debug.onShaderError`, not a log inside `onBeforeCompile`.
- A custom `ShaderMaterial` on an `InstancedMesh` must multiply by `instanceMatrix` itself. `MultiplyBlending` needs `premultipliedAlpha: true`.
- Full-screen passes here are `FullScreenQuad` + `ShaderMaterial` with `gl_Position = vec4(position.xy, 0., 1.)`, or a `ShaderPass` called by hand with `renderToScreen` set per call. No `EffectComposer`: resizes go through `resizeRender()` and `useBuffers()`.
- Color targets: `rtC`/`rtOut` are `HalfFloatType`. Panel targets are 8-bit with linear values, so dark gradients band there. Use `HalfFloatType` if a soft gradient matters in panels.
