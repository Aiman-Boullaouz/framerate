---
name: fight-camera
description: >
  Framerate's fight camera: the third-person lock-on follow behind the local fighter in
  src/combat/camera.js (BACK, SHOULDER, HEIGHT, FOLLOW, shake), framing both fighters,
  smoothing, sidesteps and side swaps, keeping the camera out of the foam blocks at walls and
  corners, the shake implementation, FOV punch, special-move cinematics (setCinematic, kit.orbit,
  faceCam, orbitCam, letterbox), their cuts and return blends, the KO orbit and the title camera.
  Use for "camera clips into the wall", "can't see the opponent", "camera whips after a blink",
  "shake feels buzzy", "add a camera angle to this special", camera jitter or framing bugs.
  Not for how hard or when to shake or hitstop (game-feel), impact frames, speed lines or
  panel art (manga-vfx), or pose and move timing (animate).
---

# Fight camera

The camera has one job: both fighters are readable at every moment of a fight. It sits behind the local fighter, aims past them at the opponent, follows smoothly at any frame rate, never goes behind a foam block, cuts cleanly when a special starts and eases back when it ends. You cannot watch it move. You can log its position per frame and read screenshots, so every change goes through the probes below.

## Where things live

| What | Where | Now | Recommended |
|---|---|---|---|
| Distance behind the player | `BACK` camera.js:5, plus `gap * 0.25` (camera.js:77) | 3.0 m (+0.5 to 2.8) | 2.5 to 4 m; the gap term keeps both fighters in shot when far apart |
| Lateral offset to the right | `SHOULDER` camera.js:6 | 1.4 m | 0.8 to 1.6 m; raise it at close range (see Gotchas) |
| Height | `HEIGHT` camera.js:7, plus `p.y * 0.5` | 2.0 m | 1.7 to 2.4 m |
| Follow rate (position; look ×1.5) | `FOLLOW` camera.js:8 | 6 /s (look 9) | 5 to 12; fighters 6 to 10 |
| Look point | camera.js:79-80 | 65% toward the opponent, y 1.1 | 0.6 to 0.8 toward the opponent |
| Intro / KO / title rates | camera.js:81, 72, 62 | 2.5 / 3 / 4 | slow on purpose |
| KO orbit | camera.js:66-72 | r 3.6, h 1.3, 0.35 rad/s around the loser | must stay inside 6.7 m (see walls) |
| Shake amplitude | `SHAKE_PX` camera.js:9, cap 40 | 0.007 m per unit, so 0.28 m and 0.042 rad roll at most | 0.2 to 0.55 m, roll 0.05 to 0.12 rad |
| Shake decay | `shake(strength, duration)` camera.js:38 | exp at `2.1 / duration`, off under 0.3 | ends by `duration` |
| FOV | main.js:25; panel cams panels.js:126-138 | 55° fixed; panels 36 to 55° | punch +4 to 8°, cap 10 |
| Cinematic API | `setCinematic`, `clearCinematic` camera.js:43-50; `orbit` kit.js:78 | entry cut, exit blend at `FOLLOW` | |
| Panels | `showPanels`, `faceCam`, `orbitCam` render/panels.js | own cameras, no shake | |
| Letterbox | `setLetterbox` render/index.js:427, bars render/index.js:333 | 11% top and bottom | keep subjects in the middle 78% |
| Arena | `ARENA.half` 6, fighters within 5.6 (`LIM` kit.js:10), foam from 7.1 (`FOAM_GAP` render/index.js:16) | | camera `max(|x|, |z|) ≤ 6.8` |

Draw order (main.js:116-123): the sim steps, then `updateCamera(real, game)`, then the test `aim` hook, then `renderFrame`. The camera runs on real dt, so it keeps moving through hitstop and slow-mo. Presentation uses `game.local`, never `isPlayer`.

## Workflow

1. **Name the defect in numbers.** Run the node probe and, for anything visual, the qa probe (`references/recipes.md` section 7). Write down the number you want to change: corner `max(|x|, |z|)`, closest approach to a fighter, max step per frame, lag at 30 and 144 fps.
2. **Look.** For a special: `npm run anim -- code=→→↑ view=game frames=90 every=2` (Flash Step; Echo Pincer `←↓→↑`, Rising Star `↓↓↑`, ult `↑↓←→↑↓`). Read the sheet. The entry should be one clean cut tile, and the return should ease over many tiles with no jump. `view=game` crops tightly around the fighter, so it shows angle changes and cuts, not the full framing. For framing use `t.shot` in a qa scenario (full 1280x720), at the centre, against a wall, in a corner, at close range and during a KO, the way `qa/scenarios/visuals/v1-baseline-camera.mjs` and `v9-ko-orbit-corner.mjs` do.
3. **Change one thing** in `camera.js` (or the move's cue). Keep `followTarget` pure: it builds `wantPos` / `wantLook` and returns a rate. `updateCamera` owns smoothing, clamping, shake and FOV, in that order.
4. **Re-run the same probe and the same shots**, then compare numbers and pictures with step 1. Keep the change only if the target number moved and nothing else got worse.
5. **Finish with** `npm run build`, the two existing camera scenarios, and the probe: `npm run qa -- qa/scenarios/visuals/v1-baseline-camera.mjs qa/scenarios/visuals/v9-ko-orbit-corner.mjs qa/scenarios/visuals/v10-camera-walls.mjs` (create v10 from `references/recipes.md` section 7 if it is missing). Pass = build OK, `PASS` for v1 and v9, and v10 no worse than its baseline (its 3 wall/corner checks fail on today's camera until the arena clamp lands; a task that isn't about walls only has to not add new failures), and Read the corner and wall shots: both fighters visible, no foam between the camera and them.

## Rules for a 2-fighter lock-on

- **Both fighters on screen, the opponent most readable.** The player sits off-centre to the left (`SHOULDER`) so the opponent's whole body shows. If your own fighter covers the opponent, the framing is wrong, not the art.
- **Smooth with `1 - exp(-rate * dt)` on real dt.** Never use a fixed per-frame lerp, and never use sim dt (it freezes in hitstop).
- **Smooth the angle, not only the point.** Sidesteps and circling change the lock-on yaw. Blend the yaw around the player; when it flips past about 100° (a blink behind, a pass-through), cut. A straight-line lerp chords through the fighters.
- **Cut or blend; never a small jump.** A cut is a clear change of angle (more than about 30° or 2 m). A blend runs at least about 0.3 s. Teleports outside a cinematic (`kit.blink`, `emit('blink')`) need a cut and a reset of the smoothing state; otherwise the camera slingshots across the ring.
- **Cinematics.** The cue cuts in with `setCinematic` or `orbit`, and the fn sets position AND `lookAt` every frame. The executor clears it on every exit path, and the follow eases back from the last cinematic position. Frame shots inside the letterbox's middle 78%. Panel cinematics have their own cameras: put the angle in `faceCam` / `orbitCam`, not in the main camera.
- **Walls and foam.** The ring is a known square: clamp toward a pivot inside the ring and crane up instead of raycasting (`references/recipes.md` section 3). Apply the clamp to the follow, the KO orbit and cinematic orbits alike.
- **Shake rides on top.** Follow or cinematic first, then a local offset and roll from a smooth signal of real time. Never feed shake into `wantPos` or `pos`. How hard and when is `game-feel`'s call; how it moves is this skill's.
- **FOV punch** goes at the end of `updateCamera`, decays on real dt, and calls `updateProjectionMatrix()`. Reset it on `roundStart`, like every other piece of camera state (`snap`, `koYaw`, `shakeAmp` at camera.js:26-30).

## Gotchas

- **Back to a wall or corner, the camera is behind the foam and only the opponent's head shows.** Cause: `wantPos` = player − forward × (`BACK` + gap/4) with no clamp (camera.js:77); the qa probe puts it at z = −9.25 with foam from 7.1. Fix: `keepInArena` on `wantPos` and `pos`.
- **The camera sweeps through a fighter after a side swap.** Cause: world-space lerp of position (camera.js:99) while the yaw flips. Fix: smooth the yaw, and cut past about 100°.
- **The camera spins to face +z when the fighters overlap.** Cause: `yawTo` of two equal points is `atan2(0, 0) = 0` (camera.js:74). Fix: hold the last yaw under about 0.2 m gap.
- **At close range (Flash Step ends 1 m behind the opponent) your own body hides the opponent.** Cause: a fixed `SHOULDER` at a small gap. Fix: widen the shoulder or move the look point toward the opponent as the gap shrinks below about 1.5 m.
- **Shake buzzes and feels different at 60 and 144 Hz.** Cause: a new `Math.random()` every frame (camera.js:111-113). Fix: layered sines of accumulated real time.
- **After a cinematic the camera rolls or drifts more and more.** Cause: the fn skipped `lookAt` or the position on some frames, so the last frame's shake stayed in. Fix: write both every frame.
- **A short shake lasts too long right after a long one.** Cause: `shakeRate = Math.min(...)` keeps the slowest rate until the amplitude drops under 0.3 (camera.js:38-41, 104-108). This is usually fine; know it before you tune decay.
- **A shake during panels shows nothing.** Panels render with their own cameras (panels.js:64-71), so the main-camera shake is hidden (e.g. echoPincer.js:74). Use the panel slam or a `manga-vfx` impact instead.
- **A FOV change does nothing or snaps back.** Missing `updateProjectionMatrix()`, or a cinematic set `cam.fov` and nothing restored it. Route every FOV change through one base + kick.
- **Screenshots show a lagging camera in a qa scenario.** `t.step(n, dt, 'last')` updates the camera once for n frames, and `'none'` not at all. Also, test-mode `draw()` always passes 1/60 (testhooks.js:103), so test frame-rate independence in the node probe, not in qa.
- **Your aim-hook log stops.** `t.strip` (and `npm run anim`) sets `__game.aim = null` when it ends.
- **The first frames after `setup` jump about 0.3 m per frame.** That is the round-start swoop (camera.js:94). Step 40 frames before you measure.

## References

- `references/recipes.md`: read before changing follow, walls, shake, FOV or a cinematic. It has the smoothing math, yaw smoothing with a cut, the `keepInArena` clamp, the smooth-noise shake and trauma mapping, the FOV punch, the cinematic hand-off details, the runnable node and qa probes with today's results, and debugging steps.

## Related skills

- `animate` (`.claude/skills/animate/`): pose and move timing, and the `npm run anim` frame strips this skill reuses.
- `game-feel`: hitstop, flash and shake tiers (which events shake, how hard). It calls `shake()`; this skill owns what `shake()` does.
- `manga-vfx`: impact frames, speed lines, afterimages and the panel layouts' look. This skill owns the cameras inside the panels.

## Version notes

Checked 2026-12-20 against three.js 0.187 and the current `camera.js`. Line numbers above point at that version. The probe results quoted in `references/recipes.md` (lag 0.83 / 0.87 / 0.90 m, side swap 0.45 m, corner 9.21 m, back-to-wall 9.25 m) describe the camera before any fix: re-run the probes and update them after each change.
