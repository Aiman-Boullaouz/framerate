---
name: manga-vfx
description: Design and implement manga-style combat VFX in Framerate (three.js 0.187 WebGL, plain JS) - impact frames, speed lines, ink splats and sparks, afterimages and smears, screen flashes, panel-split cinematics, letterbox and dim, and projection visuals - with a timing grammar, a readability budget, pooled lockstep-safe effects and frame-strip evidence. Use for "add an effect", "the hit doesn't land visually", "more impact", "speed lines", "impact frame", "panels", "splat covers the fighter", edits to src/render/mangafx.js, panels.js, index.js spawn functions or move cues. Not for pose shape or move timing (animate), hitstop, shake strength or flash timing (game-feel), camera moves (fight-camera), nor HUD, menus or netcode.
---

# Manga VFX

Effects in Framerate are ink on paper: black, white, screentone greys, one team colour (P1 blue, P2 red) for ownership, and a hot yellow/white (`HOT` in `src/render/materials.js`) reserved for hits. No glow, no bloom, no HDR. An effect is good when it reads as a bold shape in greyscale on the frame it matters, stays out of the way of the next decision, and lands on the gameplay event.

This skill owns effect design and implementation. Pose shape and move timing belong to `animate`, hitstop and shake strength to `game-feel`, camera moves to `fight-camera`. `animate`'s `references/techniques.md` already holds `pulseEnvelope`, `crossedCues`, the ink ribbon and the vertex smear. Link to them, don't copy them.

## Where things live

| Effect | Code |
|---|---|
| Post pass: impact frame (inversion), speed lines (radial or parallel), hit burst | `src/render/mangafx.js`: `FRAG`, `LINES`, `INVERT`, `BURST`, `lines()`, `impact()`, `updateMangaFx()`, event wiring in `initMangaFx()` |
| Ink edges, screen flash, dim, letterbox | `COMPOSITE` in `src/render/index.js`; `flash()`, `setDim()`, `setLetterbox()` (decay in `renderFrame`) |
| Hit spark, ink drops, floor splats, streaks | `spawnHitSpark()`, `splash()`, `burst()` + `updateDrops()`, `decal()`, `inkStreak()` / `spawnStreak()` in `src/render/index.js` |
| Afterimages | `spawnAfterimage()` (pooled `ghostMats`, `MAX_GHOSTS`), `createFigureGhostMaterial()` in `src/render/figure.js`; `ghost()` / `blink()` in `src/combos/kit.js` |
| Panel cinematics | `showPanels()`, `clearPanels()`, `faceCam()`, `orbitCam()`, `STAGGER`, `SLAM` in `src/render/panels.js` |
| Projections | `src/combos/projection.js`: `syncProjection()`, `strokeMesh()` path dashes and X marks, `OPACITY`, `FAINT`, `FADE_IN`/`FADE_OUT` |
| Screentone | `SCREENTONE` + `toneMaterial()` in `src/render/materials.js` (`onBeforeCompile`) |
| Who fires what | auto-reactions on events in `initRender()` / `initMangaFx()`; choreography in `cues` of `src/combos/moves/*.js`; quickstep/parry/heavy-hit afterimages in `src/combat/index.js` |

Event names and payloads: CONTRACTS.md (`hit`, `parry`, `ko`, `blink`, `quickstep`, `comboStart`, `ultimateStart`, `land`, `roundStart`).

## Six laws

1. **Value before colour.** Every effect must read in greyscale: ink on paper, or paper on ink during an impact frame. Team colour only says who owns it (streaks, afterimages, projections). `HOT` only on hit, parry, K.O. One HOT constant: import it from `materials.js`, never a local hex.
2. **Timing grammar.** A signature effect has five beats, not a flat loop (table below). Impacts are asymmetric: full size on the first visible frame, decay over 0.4 to 1.2 s. Never a symmetric sine fade.
3. **The hold is the climax.** Hitstop (`STOP` frames) is the manga panel. The impact frame, the burst and the biggest spark must be at their peak during the freeze, not grow after it.
4. **Readable layers.** 3 to 5 layers per signature effect, at most 2 full-screen layers stacked (impact frame, flash, dim, panels). Nothing covers the victim's silhouette for longer than the hitstop, and nothing hides the X marks, the typing tell or the next decision.
5. **Distinct marks per move family.** Do not recolour the same splat for everything. Flash Step = parallel lines + ring of streaks; Rising Star = vertical streaks; Tornado/Leg Sweep = flat ring at waist/ankle height; Overhand Drop = ground splash + decal; Mirage Storm = converging charge lines + panels. A new move gets its own shape.
6. **Pooled, deterministic, never sim-facing.** No allocation per frame; reuse materials and geometry. VFX never writes sim state and never calls `rng()`. Details below.

## Timing grammar (60 fps)

| Beat | Share | Typical | In Framerate |
|---|---|---|---|
| 1. Anticipation | 15-25% | 80-250 ms | pose wind-up, graphite projection ghosts, charge streaks converging inward (`ultimate.js` charge cue), `setDim` ramping |
| 2. Telegraph | 10-20% | while typing | projection path + HOT X marks, typing tell, `setLetterbox(true)` for the ult |
| 3. Hold + climax | 5-12% | 50-110 ms hold, 1-3 frame peak | hitstop; impact frame (`INVERT`, about 2 frames); burst at full size; speed lines snap to full |
| 4. Sustain | 30-45% | 150-500 ms | speed lines easing out, afterimages, ink drops in flight, panels |
| 5. Aftermath | 15-25% | 0.4-1.2 s | drops land as small decals, floor splat fades, ghosts dissolve, flash/dim/letterbox release |

Code length = power = telegraph: a jab compresses this to spark + drops; a 4-key heavy gets every beat; the ult stretches beats 1 and 4. Write the beat sheet in frames before touching code.

## Clocks and lockstep

- **Sim clock** `time.dt` (0 during hitstop, scaled in slow-mo): things that live in the world and should freeze with the panel: drops, sparks, afterimages, decals, projections (`renderFrame` already ticks `fx` with it).
- **Screen clock** `time.rawDt`: beats that must play through the freeze: impact frame, speed-line decay, flash, dim, letterbox, panel slam. In test mode `rawDt` is exactly 1/60 per `step()`, so strips are reproducible.
- An effect that must pop during hitstop either runs on `rawDt` or is spawned already at its peak. Don't animate its growth on `time.dt`.
- Visual randomness is `rand()` / `Math.random` (reseeded in test mode). `rng()` is the lockstep stream: one call from render code desyncs online play. Seeds for stepped noise come from `time.real` (see `uSeed`, `SEED_FPS`), never `performance.now()`.
- Move `plan()` is pure and spawns nothing. `cues` run inside the sim step: they may call VFX, but their sim side (`slowmo`, `emit`, positions) must never branch on VFX state or on `rand()`.
- Every module with effect state resets it on `roundStart` (`clearFx`, mangafx's handler, `clearPanels`).

## Recipes

Read `references/impact-pass.md` before touching `mangafx.js`: plain-GLSL ports of the ink-threshold inversion, diagonal slash cut and radial focus lines as modes of the existing pass, the JS wiring, and the dormant fast-path.

Read `references/recipes.md` for: the effect brief template, envelopes, pooled spawn pattern for `index.js`, hit-spark layering, afterimage and smear choices, panel layouts, projection visuals, and the `onBeforeCompile` / custom pass rules for three 0.187.

## Workflow

1. **Brief.** One brief per effect (template in `references/recipes.md`): trigger (event or cue `t`), beat sheet in frames, layers with their clock, colour role, which family mark, and `KEEP IF` / `KILL IF`, e.g. "KEEP IF the burst is full size on the hit tile and the victim's head is visible by the first tile after STOP".
2. **Baseline.** Run the strip for a move that fires it and Read the sheet:
   ```
   npm run anim -- code=→→↑ view=game every=2 frames=32
   npm run anim -- code=↑↓←→↑↓ view=game every=2 frames=80   # ult (the anim setup gives full meter)
   ```
   Output: `qa/out/move_<args>/strip-sheet.png` (red border + red text on event tiles, `STOP` during hitstop), `strip-onion.png`, `strip-motion.json`. For 1-2 frame effects (impact frame, panel slam) rerun with `every=1` on the same args: `every=2` can skip them. Copy the sheet and the files you will touch to `qa/anim/journal/vfx-<effect>/` (no git: that is the undo).
3. **One change per pass.** Fix the worst defect against the checklist. Same command, same seed. Read the new sheet next to the old one; keep or restore. Log `pass N | change | evidence | keep/discard` in `qa/anim/journal/vfx-<effect>.md`. Two discards in a row: change approach. Default 5 passes.
4. **Compare to anchors** (below) for look: if the new frame reads weaker than the anchor of the same beat, it is not done.
5. **Gate.** `npm run build` passes (`npm run smoke` is currently broken; skip it), and `grep -rn "rng()" src/render` prints nothing.

## Checklist: reading a VFX strip

A capture is evidence only if it shows **anticipation → impact → aftermath** for the effect. A single screenshot proves the look of one frame, never the timing: a still can't prove motion. Timing claims need a sheet.

1. Anticipation reads in 2+ tiles before the red hit tile (wind-up, ghosts, converging lines).
2. The impact frame and the full-size burst sit on the hit tile or the first `STOP` tile, not after `STOP` ends.
3. Speed lines and flash decay over several tiles; no tile pops from strong to nothing.
4. The victim's silhouette is readable again by the first tile after `STOP`. An ink blob over the body afterwards is a defect.
5. At most 2 full-screen layers on any tile. Greys still read; HOT appears only around the hit.
6. Aftermath is visible: splats on the floor, drops landing, ghosts fading, then a clean page.
7. Team colour is on the owner's marks only; nothing red/blue looks like a hit.

## Anchors (save, then compare)

Saved in `qa/anchors/` (`qa/out/` is wiped per run). The two look shots come from a scenario that is no longer in the repo, and their HUD is out of date: judge the art, not the HUD.

- `qa/anchors/heavy-impact.png`: the climax beat. Inverted page, HOT star burst, radial focus lines, fighters as paper silhouettes.
- `qa/anchors/ult-panels.png`: panel-split cinematic. Angled gutters, four camera angles, team-tinted afterimages.
- `qa/anchors/flash-step-strip.png` (`npm run anim -- code=→→↑ view=game frames=32 every=2`): the timing anchor for Flash Step. Good: blink lines, 1 inverted tile at the hit. Bad (fix, then re-anchor): the spark sits at 35% size through `STOP` and the black splat covers the victim for tiles 20-30.

There is no projection anchor yet (the old shot hid the ghosts behind the input box). Capture one by typing a heavy code with the fighters side-on.

## Gotchas

- **Effect timing looks off in game but right in the strip**: it runs on `time.dt` and froze in hitstop, or on `rawDt` and ran on through it. Pick the clock per layer on purpose.
- **Spark tiny during hitstop, big after**: growth keyed on sim life (`splash()` scale uses `(1 - k) * 6`). Spawn at peak or drive it from `rawDt`.
- **New screen effect wrong in panels**: `mangafx` projects with the main camera (`st.cam` in `toUv`), but each panel renders with its own camera. Project per `renderView` camera or switch the effect off while `panelsActive()`.
- **`mangaPass.enabled = false` still costs a pass**: `renderView` gates on `pass` (always truthy), and `ShaderPass.render` ignores `enabled`.
- **Online desync after adding an effect**: something in render called `rng()`, or a cue made sim state depend on a VFX value.
- **Speed lines from a minor event cancel the ult's**: `lines()` has one slot, last writer wins. Add a priority before adding events.
- **Hitch on the first heavy hit / GC spikes**: a spawn function creates materials or vectors (`new THREE.*` in `spawnHitSpark`, `inkStreak`, `splash`, `decal`, `burst`). Pool them like `ghostMats`.
- **Splat draws over everything**: `splash()` sprites are `depthTest: false` on `WIDE_LAYER` (skipped in panel renders). Keep them short and smaller than the victim's torso.
- **Effect missing in panel shots**: `WIDE_LAYER` is enabled only for the full-screen view in `renderView`.
- **Shader edits ignored on one material variant**: `onBeforeCompile` variants need `customProgramCacheKey()`.

## Version notes

Last verified 2026-12-20: three 0.187.0, `WebGLRenderer` only (no WebGPU/TSL, so `ShaderMaterial` and `onBeforeCompile` are fine). Post chain is hand-rolled (`FullScreenQuad` composite, then `mangaPass.render`), no `EffectComposer`.
