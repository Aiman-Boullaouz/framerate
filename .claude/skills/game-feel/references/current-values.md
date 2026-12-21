# Current feel values vs recommended ranges

Contents: hit table · non-hit feedback · input and responsiveness · known defects

Snapshot of the code on 2026-12-20. Re-grep before you rely on a number:
`grep -n "hitstopMs\|shake\|slowmo\|flash(" src/combos/moves/*.js src/combat/*.js`.

Conversions (see SKILL.md): frozen frames = `ceil(ms × 0.06)`; trauma ≈ `sqrt(strength / 40)`.
Recommended tiers (from animate `references/principles.md`): small 0–50 ms / trauma 0.1–0.2
(strength 0.4–1.6); medium 40–70 ms / 0.3–0.5 (3.6–10); large 100–150 ms / 0.7–1.0 (20–40).

## Hit table (blow opts → `applyHit`)

| Hit | Where | ms | frozen frames | shake | ≈ trauma | heavy | Fits tier |
|---|---|---|---|---|---|---|---|
| Catch-all punch | `JAB` combat/index.js | 50 | 3 | 3 | 0.27 | no | small ms, small-medium shake |
| Ult ring hit (each) | `RING_HIT` ultimate.js | 45 | 3 | 7 | 0.42 | no | medium |
| Phantom Rush hit (each) | `HIT` phantomRush.js | 75 | 5 | 6 | 0.39 | no | medium, ms high for a chain |
| Echo Pincer echo | `ECHO` echoPincer.js | 70 | 5 | 10 | 0.50 | no | medium |
| Rising Star upper | `UPPER` risingStar.js | 80 | 5 | 9 | 0.47 | yes | medium+ |
| Leg Sweep | `HIT` legSweep.js | 80 | 5 | 8 | 0.45 | yes | medium+ |
| Tornado Kick | `HIT` tornadoKick.js | 90 | 6 | 11 | 0.52 | yes | between medium and large |
| Overhand Drop | `HIT` overhandDrop.js | 110 | 7 | 11 | 0.52 | yes | large ms, medium shake |
| Echo Pincer pincer | `PINCER` echoPincer.js | 110 | 7 | 14 | 0.59 | no | large ms, medium shake |
| Flash Step | `HIT` flashStep.js | 120 | 8 | 12 | 0.55 | yes | large ms, medium shake |
| Rising Star kick | `KICK` risingStar.js | 130 | 8 | 15 | 0.61 | yes | large ms, shake just under |
| Phantom Rush launcher | `LAUNCH` phantomRush.js | 160 | 10 | 20 | 0.71 | yes | large |
| Echo Pincer kick | `KICK` echoPincer.js | 160 | 10 | 22 | 0.74 | yes | large |
| Counter Frame | `BLOW` counterFrame.js | 260 | 16 | 30 | 0.87 | yes | cinematic |
| Ult finisher | `FINISH` ultimate.js | 320 | 20 | 34 | 0.92 | yes | cinematic |
| No `hitstopMs` given | `applyHit` fallback | min(160, 40 + 6·dmg) | | 2 + 0.4·dmg | | | |

Reading: from 80 ms up, the freezes are a tier above the shake. If a hit "freezes but doesn't
punch", raise `shake` toward 40·trauma² for its tier before you add more ms. `heavy: true` (or
dmg ≥ 10) gives the strength-1 spark, the mangafx impact frame and speed lines, and an afterimage.
Every quick special is `heavy`, so heavy alone does not separate quick specials from heavies. Use ms
and shake for that.

## Non-hit feedback

| Event | Where | Values |
|---|---|---|
| KO | `applyHit` | `slowmo(0.2, 1.8)` + `shake(18)` + bell/boom (CONTRACTS.md still says 0.25) |
| Parry | `applyHit` | `slowmo(0.25, 0.3)`, no hitstop, spark 0.75 + burst, mangafx invert |
| Hard landing after launch | `physics()` combat/index.js | `shake(6)` (KO landing `shake(10)`), decal + burst, `thud` |
| Rope bounce | `clampRing()` | `shake(5)` when |vel| > 4.5 |
| Flash Step cue | flashStep.js | `flash(color, 0.35)` + `slowmo(0.35, 0.12)` 10 ms after the strike |
| Counter Frame cues | counterFrame.js | `slowmo(0.3, 0.5)` + `flash(color, 0.4)`; later `flash('#fff', 1)` + `shake(12, 0.3)` |
| Overhand Drop cue | overhandDrop.js | `shake(6, 0.2)` |
| Echo Pincer cues | echoPincer.js | `shake(4, BEAT)`, `flash('#fff', 0.35)` |
| Rising Star / Phantom Rush | cues | `flash(color, 0.25)` on the landed launcher |
| Ultimate | ultimate.js | charge `slowmo(0.35, 0.9)`, rising `shake(2 + i·0.6, 0.15)`, `flash(color, 0.5)`, `flash(color, 0.15)` per landed ring hit, end `flash('#fff', 1)` |

## Input and responsiveness

| Knob | Value | Guidance |
|---|---|---|
| `BUFFER` (jab press memory) | 0.2 s, sim time | 100–200 ms, and longer than the move's remaining recovery after contact |
| `JAB` s / a / r | 0.06 / 0.07 / 0.14 s | visible response within ~100 ms of the press; the pose changes on the next frame |
| `PARRY_WINDOW` | 0.15 s | |
| `DODGE_RECOVERY` | 0.2 s | |
| Dodge (`quickstep`) | no buffer | read only in `control()` when free and `dt > 0` |
| Code keys | handled at `dt = 0` too | `CODE_TIMEOUT` 1.5 s, `FIRE_HOLD` 0.4 s (combos/index.js) |
| Online input delay | 3 frames (`DELAY`, server/index.js) | adds 50 ms to every press |

## Known defects (found 2026-12-20, not fixed)

Verified with a qa probe (a scratch copy of the scenario in qa-checks.md):

1. Jab mash during the freeze is dropped. combat/index.js:23 `BUFFER = 0.2` vs about 0.203 s of
   jab left after contact (`JAB` at :25). Presses at `attack.t ≤ 0.083` gave 1 swing, presses at
   ≥ 0.117 gave 2.
2. A dodge pressed on a frozen frame is dropped. combat/index.js:222 `if (dt === 0) continue`
   runs before `control()` reads `i.quickstep` (:70). 0 `quickstep` events.
3. The KO slow-mo is overwritten. time.js:24–27 `slowmo` is last-writer-wins, and flashStep.js:58
   `slowmo(0.35, 0.12)` runs 10 ms after a strike that can KO. Result: 17 slowed frames, against
   108 for a jab KO.
4. Shake noise: camera.js:111–113 applies a uniform `rand()` every frame (static buzz), the
   amplitude is linear rather than trauma², and camera.js:38-41 keeps the slowest decay rate.
5. Target white flash: combat/index.js:215 decays `f.flash` on sim dt, so the 0.1 s set at :313
   lasts the whole freeze (26 frames on the ult finisher).
6. Hit audio: audio/index.js:61–65 `sfx.hit` has no pitch variance (machine gun on chains).
7. ultimate.js:103 passes a third arg to `spawnHitSpark(pos, strength)` (render/index.js:362),
   which ignores it. Each ring hit also gets a second spark from `on('hit')`.
