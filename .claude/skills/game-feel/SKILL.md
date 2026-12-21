---
name: game-feel
description: >
  Framerate hit feedback: tunes hitstop (hitstop(ms), JAB.stop, a move's hitstopMs), camera
  shake (shake(strength, duration)), screen flash, hit sparks and impact frames, slow-mo, input
  buffering through freezes, and hit audio sync, with frame strips and qa checks. Use when a hit
  "doesn't land", feels laggy rather than heavy, the shake is too strong or too weak, a press during a
  hit gets eaten, KO slow-mo feels wrong, or a new event needs feedback. Not for pose shapes, move
  timing or the frame-strip polish loop (use animate), netcode, or balance-only changes.
---

# Game feel (hit feedback)

A hit should read on the contact frame and get out of the way of the next input. This skill
owns the layer on top of a correct strike: freeze, shake, flash, spark, slow-mo, sound and
input responsiveness. The strike itself (pose, contact frame, anticipation) belongs to the
`animate` skill (`.claude/skills/animate/`). Follow its "Order of attack" in
`references/principles.md`: fix steps 1–3 there first, then come here for steps 4–5. A bright
effect on a mistimed strike still feels wrong.

## Where things live, and which clock they run on

The sim clock (`time.dt`) is 0 during hitstop and scaled by slow-mo. The real clock
(`time.rawDt`) keeps running. Choosing the wrong clock causes most feel bugs here.

| Knob | Where | Clock |
|---|---|---|
| Freeze | `hitstop(ms)` in `src/core/time.js` (overlapping calls keep the max). Called once per hit from `applyHit` in `src/combat/index.js` with `opts.hitstopMs ?? min(160, 40 + dmg*6)` | sim stops; the countdown uses the fixed step |
| Slow-mo | `slowmo(scale, seconds)` in `time.js`. KO: `slowmo(0.2, 1.8)` in `applyHit`. Parry: `slowmo(0.25, 0.3)`. Moves call it from `cues` | `slowT` counts down even while frozen |
| Per-move numbers | `hitstopMs`, `shake`, `heavy` in the blow consts (`HIT`, `KICK`, `FINISH`...) at the top of `src/combos/moves/*.js`. Catch-all: `JAB.stop`, `JAB.shake` | |
| Camera shake | `shake(strength, duration = 0.3)` in `src/combat/camera.js`, applied at the end of `updateCamera` | real |
| Screen flash | `flash(color, strength)` in `src/render/index.js` (fades over 0.3 s) | real |
| Target goes white | `victim.flash = 0.1` in `applyHit`, which drives `rig.setFlash` in `src/game.js` | sim (holds through the freeze) |
| Spark, ink burst, decal | `spawnHitSpark(pos, strength)` from `on('hit')` in `src/render/index.js` (heavy ≥ 0.8 adds the HOT splash and streaks) | sim (frozen during hitstop) |
| Impact frame, speed lines | `impact()` / `lines()` in `src/render/mangafx.js`, on heavy `hit`, `parry` and `ko`; `INVERT` = 0.034 s | real |
| Afterimage | `spawnAfterimage` (heavy hits or dmg ≥ 10 in `applyHit`) | sim |
| Hit sound | `on('hit')` in `src/audio/index.js` → `sfx.hit(heavy)`, `slam`, `echo`, `boom` | WebAudio, unaffected by hitstop |
| Input buffer | `BUFFER` 0.2 s (jab) in `combat/index.js`. Codes: `CODE_TIMEOUT`, `FIRE_HOLD` in `src/combos/index.js` | sim |

Current values next to the recommended ranges, plus the unit conversions:
[references/current-values.md](references/current-values.md). Read it before changing any number.

## Conversions

- **Frozen frames** = `ceil(ms × 0.06)` at 60 fps (50 ms → 3, 120 → 8, 320 → 20). The hit frame
  itself still moves. The freeze starts on the next frame.
- **Shake is not trauma².** `shake()` adds `strength` to an amplitude (cap 40) that decays
  exponentially at `2.1 / duration` per real second. Offset = amp × 0.007 m, roll = offset × 0.15.
  To use a recommended trauma value, set `strength ≈ 40 × trauma²` (0.3 → 3.6, 0.5 → 10, 0.8 → 26).
- The tier table (small / medium / large) is in the animate skill's `references/principles.md`.
  Don't copy it. Map a move onto it with the two rules above.

## Tuning loop

1. **Find the event.** Feedback hangs off `applyHit` opts, or off `on('hit' | 'parry' | 'counter' |
   'land' | 'ko')` in render or audio (payloads: `CONTRACTS.md`). A new feedback cue goes in a
   move's `cues` or an event handler. Don't poll fighter state for it.
2. **Baseline.** `npm run anim -- key=KeyE` (catch-all) or `npm run anim -- code=→→↑ view=game
   frames=60` (special). In the sheet, the red-bordered tile is the hit. Count the `STOP` tiles
   after it (`frozen` in `motion.json`: frames where the sim did not advance). The console sparkline shows the same thing for free.
   For a move with several hits, add the freezes up: each strike freezes on its own.
3. **Pick a tier and one change.** "Heavier" means anticipation first (animate). Then raise
   `hitstopMs` and `shake` together, then add a flash or slow-mo cue. Keep one idea per pass.
   Use animate's keep/discard journal and stop rules (`qa/anim/journal/`).
4. **Re-run the same command** (same args and seed) and compare. Pass: the STOP count equals
   `ceil(ms × 0.06)`, the hit tile is on full extension (animate checklist 1), and the strip
   after the freeze shows recovery, not a second freeze.
5. **Invariants.** Run the scenario in [references/qa-checks.md](references/qa-checks.md)
   (copy it to `qa/scenarios/feel/`): time back to `scale 1` and `stop 0`, shake back to rest,
   a press during a freeze fires afterwards. Then run `npm run build` (`npm run smoke` is currently broken by an old API; skip it until it is fixed). Pass:
   `PASS` for every check except the ones listed there as known defects.
6. **Hand over.** Give the strip path and the numbers changed (ms → frames, strength → trauma).
   Ask the user to play it and report whether the hit reads, whether anything is nauseating,
   and whether mashing E or Space through a hit feels eaten.

## Rules for this game

- **Lockstep.** Online play runs the same sim on both clients. Sim code (`combat`, `combos`,
  `ai`, `core`) uses `rng()` from `src/core/rng.js` and never `Math.random`, `performance.now`
  or `Date.now`. Render and audio handlers run inside the sim's `emit`, but some are gated
  by local-only state (`own(fighter)`, audio unlocked, spectating). If one of them calls
  `rng()`, the clients drift apart. For cosmetic jitter, use `rand` from `src/core/math.js`
  (`Math.random`, seeded in test mode).
- Calling `shake`, `flash` or `spawn*` from sim code (applyHit, cues) is fine because they only
  write render state. Never read render state back into the sim.
- One freeze per contact. Light multi-hits each add their own freeze, so a long chain feels like
  stutter. Phantom Rush is 5 × 5 + 10 = 35 frozen frames (measured with `code=↓→↓→`). Keep chain
  hits ≤ 50 ms and save the big stop for the finisher.
- Keep normal freezes ≤ 150 ms (the `applyHit` fallback caps at 160). Cinematics (Counter Frame
  260, ult finisher 320) are the exception and get the letterbox or dim treatment.
- `slowmo` is last-writer-wins: it overwrites both scale and duration. Before calling it in a
  cue, skip it if the victim is `ko` or a slower slow-mo is already running
  (`time.slowT > 0 && time.slowScale < yours`).
- Inputs: a press must survive the freeze. Anything read only when `dt > 0` is lost on frozen
  frames. Express buffers in sim seconds (they then freeze with hitstop, as they should). The
  buffer must be longer than what is left of the move after contact. Online adds 3 frames of
  input delay (`DELAY` in `server/index.js`), so startup frames are worth more than you think.
- No settings or accessibility menus (CONTRACTS.md: "No menus, settings or modes"). Keep
  photosensitivity safe through the numbers instead: at most 3 big full-screen flashes per second.

## Gotchas

- **The hit feels laggy, not heavy.** Too much freeze on light or repeated hits. Check the
  frozen-frame sum over the move in the strip and cut the chain hits, not the finisher.
- **The shake buzzes like static.** `updateCamera` uses a fresh `rand()` every frame. The fix is
  smooth noise (summed sines on a real-time phase, per principles.md). It is render-only, so it
  is safe for lockstep.
- **A later small shake decays slowly.** `shake()` keeps the slowest rate (`min`) until the
  amplitude drops below 0.3. A long `duration` makes every shake after it linger.
- **The KO slow-mo is cut short.** A cue's `slowmo` after a killing strike overwrites the KO's
  `slowmo(0.2, 1.8)`. Flash Step's 0.12 s cue does this today (see current-values.md).
- **A punch mashed during the freeze is eaten.** `BUFFER` (0.2 s) is shorter than the jab's
  remaining recovery after contact (about 0.2 s), so presses from the hit frame to about 2 frames
  after the freeze expire.
- **A dodge pressed during the freeze is eaten.** `updateCombat` does `if (dt === 0) continue`
  before `control()`, and `quickstep` has no buffer.
- **The target stays white the whole freeze.** `f.flash` decays on sim `dt`, which is 0 while
  frozen. With 320 ms of hitstop that is 26 frames of white, against 1–3 recommended.
- **A big flash is gone by the time the freeze ends.** The screen flash fades on real time
  (0.3 s), so a long hitstop eats it. Put it in a cue just after the freeze, or accept it.
- **Repeated hits sound like a machine gun.** `sfx.hit` has a fixed pitch. Vary `f0` by ±6 % with
  `Math.random` (audio is local-only, so never use `rng()`).
- **Sparks sit still during hitstop.** That is intended: the fx `life` runs on `time.dt`. If
  a spark looks dead on a long freeze, use `mangafx` impact frames (real time) for the peak.
- **A strip shows no `STOP` tiles.** The strike whiffed (look for a red `whiff` tile), or the move
  passes `hitstopMs: 0`. Use `dist=` or `view=game`.
