---
name: animate
description: Author, fix or polish character animation, moves and hit feel in Framerate (procedural mannequin poses in src/fighter/poses.js, move timing in src/combos/moves/*.js and src/combat/index.js), using a look-change-look loop with frame strips. Use for "animate", "new move", "make X feel heavier/snappier", "the kick looks floaty", pose fixes, strike timing vs the hit frame, foot sliding. Not for hitstop/shake/flash tuning (game-feel), effects (manga-vfx), camera (fight-camera), UI, menus, netcode or balance-only changes.
---

# Animate

You cannot watch the game. You CAN read a contact sheet. Every animation change goes through the loop below: look at the move, change one thing, look again, keep or throw it away.

## Where things live

| What | Where |
|---|---|
| Pose shape (joint Euler keys vs progress 0..1) | `src/fighter/poses.js`: `keys(p, a, [[t, {joint: [x,y,z]}, ease?], ...])` |
| Per-key easing | 3rd element of a key = easing INTO that key: `smooth` (default), `linear`, `in`, `out`, `snap`, `back`, `hold` (`EASE` in poses.js) |
| How fast the rig chases a pose | `RATE` in `src/fighter/rig.js` (per pose, 1/s). Even RATE 50 closes only about 56% of the gap per frame, so a 2–3 frame snap gets smeared by about a frame; `pose=` sweeps show the authored curve without it. `ROUGH` = construction-line roughness |
| Move timing (when it hits) | Specials: `frames` / `strikes` / `cues` in `src/combos/moves/*.js`. Catch-all attack: `JAB {s, a, r}` and `ANIMS` in `src/combat/index.js` |
| How the catch-all drives its pose | `case 'jab'` at `src/combat/index.js:174`: progress is 0 during startup, jumps to 1 for the active (hit) window, then ramps 1 → 0 through recovery. So the hit shows the pose's LAST key, per-key easing never plays forward, and multi-key poses (kick, knee...) play backwards in recovery. Known defect: the kick's leg only extends at frames 8–11, after its hit at frame 2. Fix the progress mapping before re-keying these poses |
| Hitstop, shake, flash | `hitstopMs` / `shake` in a move's blow opts, `JAB.stop` / `JAB.shake`, `shake()` in `src/combat/camera.js`, `flash()` / `spawnHitSpark` in `src/render/index.js` |
| Feet planting | `src/fighter/locomotion.js` (two-bone IK) |

A strike feels right only when the pose's extension frame and the gameplay hit frame agree. Check both files.

Related skills. Load them when the defect is theirs. The loop below stays the same.
- `game-feel`: hitstop, shake strength, flash, sparks, slowmo, input buffering and responsiveness.
- `manga-vfx`: impact frames, speed lines, ink splats, afterimages, smears, panel cinematics, projection visuals.
- `fight-camera`: framing, follow smoothing, shake implementation, cinematic entry and exit, cuts on teleport.

## The tool: `npm run anim`

```
npm run anim -- key=KeyE                      # catch-all attack, side view
npm run anim -- code=↓→↓→ view=game frames=60 every=2
npm run anim -- pose=tornado frames=16        # sweep a pose's progress 0..1, snapped, no gameplay
```

Args: `pose=` | `code=` | `key=` (comma list, e.g. `key=KeyD,Space`), `frames` (40), `every` (1), `view` (`side` | `front` | `game`), `dist` (1.6 m between fighters), `settle` (10 frames before the trigger), `who` (`player` | `cpu`), `label`, `cols`. Takes about 10 s. The strip starts on the frame after the trigger.

Output in `qa/out/move_<args>/`:
- `<label>-sheet.png`: one tile per frame. Header shows frame, pose and progress (`a=` in a sweep, `t=` attack time in play). Footer shows joint speed in rad/s and `STOP` during hitstop. A red border and text mark gameplay events on that frame (hit, whiff, blink...).
- `<label>-onion.png`: all frames multiplied onto one image. Shows arcs and spacing: wide gaps mean fast, bunched ghosts mean slow or held.
- `<label>-motion.json`: per frame `speed`, `top` (fastest joint), `root` (m/s), `stop`, `feet` (world xyz), `ev`; plus `slide` (max metres a foot slid while planted, [L, R]).
- The console prints a speed sparkline with event markers. Read that first, since it's free.

In your own scenarios, `await t.strip(label, frames, { view, every, pose, who })` does the same. `side` and `front` use a fixed lab camera at the fighter's start, so moves that travel more than ~2 m leave the frame. Use `view=game` for those. During panel cinematics (Phantom Rush, Echo Pincer, Counter Frame, the ultimate) the screen shows the panels whatever the view, so use `pose=` to look at those poses. `STOP` marks frames where the sim did not advance (`frozen` in the JSON). With `every` > 1, a tile also lists events from the skipped frames before it.

## The loop

**0. Brief.** For a new move, first offer the user 3 options with a recommendation (they like choosing). Then write a beat sheet in frames at 60 fps, per `references/principles.md`: anticipation, hold, strike, contact frame, follow-through, recovery, plus hitstop ms and shake. Write down `KEEP IF` / `KILL IF` before touching code, e.g. "KEEP IF the hit event is within ±1 frame of full extension and the wind-up reads in 2 tiles".

**1. Baseline.** Run `npm run anim` for the move and Read the sheet plus the onion. List concrete defects against the checklist below. Copy the strip and the files you will touch to `qa/anim/journal/<move>/` (there is no git here). Discard by undoing your own edits, not by copying a whole file back: other builders may have edited `poses.js` since.

**2. Pass = one change.** Fix the worst defect only, with one idea (several edits are fine if they serve it). Run the same command (same args, same seed), then Read the new sheet next to the previous one.

**3. Keep or discard.** Keep it if it fixed the defect without breaking another item on the checklist. Otherwise undo your edits (the journal copy shows what the code looked like). A discarded pass still counts. Append one line to `qa/anim/journal/<move>.md`: `pass N | change | evidence (strip path, numbers) | keep/discard | next`.

**4. Stop rules.**
- Default 5 passes per move. "Polish hard" means 8. The user's own limit wins.
- Stop early when a fresh look finds nothing worth changing.
- **Two discards in a row: rethink.** Pick a different defect or a simpler approach. Don't try a third variant of the same idea.
- If a different approach also fails, keep the best version and move on.

**5. Hand over.** Give the final sheet path(s), what changed, and what you'd still fix.

Optional fresh eyes, only when the user asks for a review or after a big multi-move pass: one subagent gets the beat sheet, `references/principles.md` and the strip paths. It does not get your diff or your opinion. Ask for concrete defects, not a score. One round only.

In a fan-out build, every builder that touches a move or pose runs `npm run anim` for it with `label=<builder-name>`. The label goes into the output folder name, so parallel builders don't wipe each other's strips. Its report names the strip path and one line on what the strip shows. That is the motion evidence, not a QA round.

## Checklist: reading a strip

1. **Contact sync.** The `hit` / `whiff` frame should be the frame the striking limb reaches full extension, ±1. An event on a chambered limb means the gameplay timing is ahead of the pose.
2. **Anticipation.** The wind-up moves opposite to the strike (fist back before forward, crouch before a jump) and reads in at least 2 tiles.
3. **Spacing.** The sparkline should be slow, then a 2–4 frame spike, then a decay. Flat, even speed reads as robotic. Spikes outside the strike are pops or snaps.
4. **Arcs.** In the onion, fists and feet travel curves. A straight smear or a limb that swings the long way round points to an Euler lerp problem (see the gotchas).
5. **Silhouette.** Each key tile reads as one clear shape in side view. You could name the move from its contact tile.
6. **Follow-through.** Past contact the limb overshoots and settles (`back`); head and arms arrive after the hips.
7. **Weight.** Hips lead, spine follows, limbs last. Feet stay planted on wind-up and contact.
8. **Foot slide.** `slide` stays at or under 0.03 m on grounded moves.
9. **Hit stop.** `STOP` frames appear right at contact and scale with power. The light catch-all has a short freeze or none; heavies 100–150 ms; cinematics can go longer.
10. **Power reads.** Longer codes get bigger anticipation and longer recovery (code length = power = telegraph).

## Gotchas

- `rig.js` blends Euler triples with a per-pose exponential `RATE`. A low RATE eats your easing and holds. If authored timing doesn't show in the strip, raise that pose's RATE before re-keying.
- Euler lerp: the same orientation keyed with different triples, or pitch near ±90° (order YXZ), swings the long way. Keep neighbouring keys close in angle and wrap yaw like `spin` does.
- `pose=` sweeps snap each frame (no RATE smoothing), so they show the authored curve. Real play shows what players see. Check both when timing looks off.
- `key=KeyE` throws a random animation from `ANIMS` (seeded). Use `--seed N` to get a different one; `motion.json` says which pose ran.
- Never add `Math.random` or wall-clock time in a pose: online is lockstep. Time-driven wobble uses the `t` / `poseT` the rig passes in.
- More technique (springs, look-at, IK, smears, VFX envelopes): `references/techniques.md`.
