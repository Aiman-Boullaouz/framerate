# Sketch Brawler: module contracts

Vite + three.js, plain JS ES modules. `npm run dev` / `npm run build`. Reference feel and numbers: `../prototypes/burst-brawler.html`. HUD vibe: `../prototypes/flipbook-hero.html`.

Rules: no `python`, no long-running dev server (verify with `npm run build`), no explanatory comments in code, no new runtime dependencies (three's own `three/addons/...` are fine). No menus, settings or modes. No "freeze on failure", no "24 frames" rules.

## Ownership

| Path | Owner | Public entry (others import only these) |
|---|---|---|
| `index.html`, `src/main.js`, `src/core/*` | scaffold / integrator | everything in `src/core/*` |
| `src/fighter/*` | rig agent | `src/fighter/rig.js` |
| `src/render/*` | render agent | `src/render/index.js`, `src/render/materials.js` |
| `src/combat/*` | combat agent | `src/combat/index.js`, `src/combat/camera.js` |
| `src/combos/*` | combos agent | `src/combos/index.js`, `src/combos/loadout.js` |
| `src/ai/*` | AI agent | `src/ai/cpu.js` |
| `src/ui/*` | UI agent | `src/ui/index.js` |
| `src/audio/*` | audio agent | `src/audio/index.js` |

Edit only your own folder. Add any private files you want inside it. Keep every public export name and signature below exactly; you may add optional params at the end. If you need something from core that doesn't exist, write it in your own folder and tell the integrator.

## World conventions

- Units are meters and seconds. Y is up. The floor is y = 0.
- The ring is the square `|x| <= ARENA.half`, `|z| <= ARENA.half` (`ARENA.half = 6`). Posts are at the corners. Fighters are clamped to `ARENA.half - FIGHTER.radius`. All decor (foam blocks etc.) sits OUTSIDE the ring and has no collision.
- Yaw `facing` in radians: forward = `(sin yaw, 0, cos yaw)`. Use `src/core/math.js`: `forwardOf(yaw, out?)`, `rightOf(yaw, out?)` (the fighter's own right = screen right from behind), `yawTo(fromVec, toVec)`, `angleDiff(a, b)` (signed, -PI..PI), `clamp`, `lerp`, `damp(a, b, rate, dt)`, `rand(a, b)`.
- The rig is built facing +Z with its origin at the feet. `main` writes `root.position = f.pos` and `root.rotation.set(f.tilt, f.facing, 0, 'YXZ')` every frame. Positive tilt pitches forward; negative pitches back (airborne spin when launched).
- `src/core/config.js`: `ARENA {half:6}`, `FIGHTER {height:1.8, radius:0.4, chestY:1.3, headY:1.6, startGap:4}`, `COLORS {paper:'#f4f1ea', ink:'#16161b', pencil:'#9a978f', player:'#2f6fe0' (blue pencil), cpu:'#d0342c' (red pencil)}`.
- Player spawns at (0, 0, -2) and the CPU at (0, 0, +2).

## Main loop (src/main.js)

```
tick(rawDt)                      time.dt = scaled sim dt (0 during hitstop); time.rawDt = real dt
phase: 'intro' (1.3 s) -> emit('fight') -> 'fight' -> on 'ko' -> 'ko' -> R (after 1 s) -> startRound()
player.intent = keyboard.poll()          (emptyIntent() unless phase === 'fight')
cpu.intent    = brain.update(dt, game)   (emptyIntent() unless phase === 'fight')
updateCombos(dt, game)
updateCombat(dt, game)
syncRig(f, dt) for both              root pos/rot/visible <- fighter; rig.setPose(pose.name, pose.amount, pose.snap); rig.setFlash(f.flash>0?1:0); rig.update(dt)
updateCamera(time.rawDt, game)
renderFrame(game)
updateUI(time.rawDt, game)
```

Use `dt` (sim time) for gameplay, animation, particles and afterimages so hitstop freezes them and slow-mo slows them. Use `time.rawDt` for the camera, the UI and screen flashes.

`game = { phase:'intro'|'fight'|'ko', phaseT (real seconds in phase), round, winner: Fighter|null, player, cpu, fighters:[player, cpu] }`

`startRound()` resets both fighters (`resetFighter`), calls `resetTime()` and `clearCinematic()`, and then emits `roundStart`. Every module that keeps its own state (running combos, VFX, camera, AI timers, UI banners) must reset it on `roundStart`.

## src/core/events.js

`on(name, fn) -> off()`, `emit(name, payload = {})`. Synchronous. UI, audio and render react to events. Nobody calls UI or audio directly.

| Event | Emitted by | Payload |
|---|---|---|
| `roundStart` | main | `{ round }` |
| `fight` | main (control enabled, "FIGHT!") | `{}` |
| `rematch` | input (R key; main acts only in 'ko') | `{}` |
| `toggleHelp` | input (H key) | `{}` |
| `swing` | combat (attack starts) | `{ fighter, kind: 'jab'|'hook' }` |
| `hit` | combat `applyHit` (all damage) | `{ attacker, victim, kind: 'jab'|'hook'|'combo'|'ultimate', dmg, pos: Vector3, strength: 0..1, heavy: bool, launch: bool, color }` |
| `guardHit` | combat `applyHit` | `{ attacker, victim, kind, dmg, pos: Vector3 }` |
| `whiff` | combat (an active window ends with no contact) | `{ attacker, victim, kind, dodged: bool }` (dodged = the victim was in reach but off the line, i.e. sidestepped) |
| `quickstep` | combat | `{ fighter, dir: {x, z} }` (intent space) |
| `land` | combat (lands from the air) | `{ fighter, hard: bool, pos: Vector3 }` |
| `ko` | combat `applyHit` | `{ winner, loser, pos: Vector3 }` |
| `codeKey` | combos (accepted arrow) | `{ fighter, key: 'U'|'D'|'L'|'R', index, buffer: [...] }` (index 0-based, for the rising beep) |
| `codeFail` | combos (wrong key; buffer reset) | `{ fighter, buffer: [...] }` (includes the wrong key) |
| `codeFire` | combos (exact match) | `{ fighter, combo }` (combo = a LOADOUT entry) |
| `comboStart` / `comboEnd` | combos (non-ultimate) | `{ fighter, target, combo }` |
| `ultimateStart` / `ultimateEnd` | combos (the ultimate only, instead of comboStart/End) | `{ fighter, target, combo }` |
| `blink` | combos (teleport/dash inside choreography) | `{ fighter, from: Vector3, to: Vector3, color }` |
| `charge` | combos (ultimate charge-up) | `{ fighter, duration }` |

Payload vectors are fresh copies; listeners may keep them. Audio and UI should usually react only when `fighter.isPlayer` for code events (the CPU may also type codes).

## src/core/time.js

`time = { now, real, dt, rawDt, scale, stop, slowT, slowScale }` (read only outside core).
- `tick(rawDt)`: main only. rawDt is clamped to 0.05. `dt = 0` while hitstop is active, else `rawDt * scale`.
- `hitstop(ms)`: freezes sim time; overlapping calls keep the max.
- `slowmo(scale, seconds)`: slow-mo for `seconds` of real time (e.g. KO: `slowmo(0.25, 1.8)`).
- `resetTime()`: main only.

## Intent (src/core/input.js)

Both the keyboard and the CPU produce one each frame. Combat and combos read only `fighter.intent`, never raw keys.

```
{ move: {x, z},       x: +1 = own right (D), -1 = left (A); z: +1 = toward foe (W), -1 = away (S); length <= 1
  quickstep: bool,    edge (SPACE); the direction comes from move (zero = backstep)
  jab: bool,          edge (J / left mouse)
  hook: bool,         edge (K / right mouse)
  guard: bool,        held (L)
  codeMode: bool,     held (SHIFT); when true move = 0 and jab/hook/quickstep/guard = false
  codeKeys: ['U'|'D'|'L'|'R', ...] }   arrows pressed this frame, in order (W=U A=L S=D D=R); only in codeMode
```

`emptyIntent()` returns a neutral intent. `createKeyboard(canvasEl) -> { poll() -> Intent }` (edges are consumed by poll; R emits `rematch`, H emits `toggleHelp`; key repeat is ignored; the context menu is suppressed on the canvas).

## Fighter (src/core/fighter.js)

`createFighter({ id, name, isPlayer, color, spawn:{x,z} })`, `resetFighter(f)`, `isFree(f)` (= `!locked && !ko && state in idle|walk|guard|code`), `foeOf(game, f)`.

| Field | Meaning | Written by |
|---|---|---|
| `id` 'player'/'cpu', `name`, `isPlayer`, `color` | identity; color = accent for afterimages/UI | core |
| `rig` | rig instance | main |
| `pos: Vector3`, `vel: Vector3` | y = height above floor | combat (combos while `locked`) |
| `facing` (yaw), `tilt` (pitch) | see world conventions | combat (combos while `locked`) |
| `hp`, `maxHp` (100) | | combat `applyHit` only |
| `meter` 0..100 | +dmg*1.6 for the attacker, +dmg for the victim, inside `applyHit` | applyHit; combos sets 0 on ultimate |
| `state` | `idle walk guard code quickstep jab hook hurt launch down ko special` | combat; combos sets/clears `special` |
| `stateT` | seconds in state | whoever sets state |
| `stun` | seconds of hitstun left | combat |
| `attack` | `null` or `{ kind, t, hitDone, ... }` | combat (combos may null it to cancel) |
| `locked` | a combo owns this fighter: combat skips intent, state machine, physics, facing and clamping for it, and its own jab/hook can't hit a locked or hidden fighter | combos |
| `hidden` | rig invisible; untouchable by normal attacks | combos |
| `ko` | true after KO | combat |
| `flash` | seconds of hit flash left (combat decrements it for every fighter) | applyHit |
| `pose: { name, amount, snap }` | requested rig pose (snap = jump with no blend; main clears it after use) | combat; combos while locked |
| `intent` | this frame's Intent | main |
| `code: { buf: [] }` | typed arrows | combos |
| `cooldowns: { flashStep, phantomRush, risingStar }` | seconds left | combos |
| `mem: { combat:{}, combos:{}, ai:{} }` | private scratch per module (reset each round) | each its own key only |

## Rig (src/fighter/rig.js)

`createRig({ accent, variant: 'player'|'cpu' }) -> { root, setPose(name, amount = 1, snap = false), setFlash(k), update(dt), snapshot() }`
- `root: THREE.Object3D`, a direct child of the scene, origin at the feet, facing +Z, about 1.8 m tall.
- `POSES = ['idle','walk','sidestep','guard','jab','hook','uppercut','hurt','launch','ko','windup','blink']` (exported).
  - `amount` means: attacks (`jab`, `hook`, `uppercut`) 0 = chambered/wound up, 1 = fully extended. For `walk` it's -1..1 (back..forward), for `sidestep` -1..1 (left..right). Elsewhere it's the intensity (use 1). `ko` lies on the floor by itself. `blink` = the dash/lunge pose. `windup` = crouched charge.
- The rig blends toward the requested pose inside `update(dt)` (fast: about 15–50/s) and runs its own idle bob and walk cycle. With `snap`, it jumps there immediately.
- `setFlash(k)`: 0..1 hit flash (e.g. ink-invert or a pulse).
- `snapshot()`: returns a NEW static `THREE.Object3D` showing the current pose with the root's transform baked in (`root.clone(true)` of the posed hierarchy works because root is a scene child). It shares geometry and material with the live rig, so the receiver must swap materials and must NOT dispose the geometry.
- Use materials only from `src/render/materials.js` so the render agent controls the look. The designs must be original ink-sketch boxers: paper-white bodies, bold contours, gloves. Player accent: blue pencil. CPU accent: red pencil.

## Render (src/render/index.js, src/render/materials.js)

- `initRender(renderer, scene, camera)`: lights, the arena (paper-white floor, faint grid, ink posts and ropes, a few grey foam blocks outside the ring), and the sketch post-process (ink contours from depth/normal edges, hatching in shadows, paper grain, line boil at ~10–12 fps).
- `resizeRender(w, h)`: main calls it after `renderer.setSize`.
- `renderFrame(game)`: updates the VFX (sim `time.dt`; flash/letterbox on `time.rawDt`) and draws the frame through the post-process. It may read fighters (e.g. blob shadows).
- `spawnAfterimage(snapshot, { color = COLORS.player, life = 0.35, opacity = 0.6, hold = false } = {}) -> handle { obj, life }`: adds the snapshot, re-materials it as a translucent ink/pencil ghost, and fades it over `life` seconds of sim time. `hold` = full opacity until the last 0.3 s. Setting `handle.life` shortens or extends it. You can move `snapshot.position` before spawning.
- `spawnHitSpark(pos, strength 0..1, color = COLORS.ink)`: ink splat burst; strength >= 0.8 is big.
- `spawnStreak(from, to, { color, width, life })`: an ink speed line in world space.
- `flash(color = '#fff', strength = 1)`: a full-screen flash that decays in about 0.3 s.
- `setLetterbox(on)`, `setDim(amount 0..1)`: the cinematic bars and the scene darken.
- Auto-reactions inside render (others must not duplicate them): `hit` -> spawnHitSpark(pos, strength, color), plus a flash if heavy; `guardHit` -> a small grey spark; `land` (hard) -> a floor ink splat/dust; `ko` -> a big flash; `roundStart` -> clear all VFX.
- Afterimages and streaks are NOT automatic: the module that moves the fighter calls them (combat for quickstep trails, combos for choreography).
- `materials.js`: `paperMaterial()`, `inkMaterial()`, `accentMaterial(color)`; each returns a new material.

## Combat (src/combat/index.js)

- `updateCombat(dt, game)`: for each fighter not locked, it reads `f.intent`; does movement relative to the foe (W toward, S away, A/D circle around the foe at a constant radius), auto-faces the foe, handles quickstep (a burst in the held direction, about 0.18 s, with afterimages, `quickstep` event and a short cooldown), guard, attack state machines, hitstun, launch/down physics, landing (`land`), pushing fighters apart, and ring clamping. In code mode the fighter stands still with `state = 'code'`. It decrements `flash` for all fighters and writes `pose` for unlocked fighters.
- Jab: fast (prototype numbers: startup 0.06 s, active 0.07 s, recovery 0.14 s, dmg 4). Its facing is frozen at the start and it hits only inside a narrow cone (about ±15°), range about 1.4 m. A sidestep makes it whiff.
- Hook: slower (startup 0.16 s, active 0.08 s, recovery 0.26 s, dmg 9). It turns to track the target during startup and has a wide arc (about ±70°), range about 1.5 m. It beats sidesteps.
- Guard (only when it faces the attacker): chip damage of 15 %, `guardHit`.
- `applyHit(attacker, victim, opts) -> 'hit'|'blocked'|'ignored'` is the ONLY way to deal damage (combos use it too). opts: `{ dmg, kind = 'combo', unblockable, knockback (m/s, away from attacker), launch (upward m/s), stun (s), hitstopMs, shake, heavy, color, noKO, noMeter }`. It applies hp, meter, flash, state hurt/launch, velocity, hitstop and shake; emits `hit` or `guardHit`; and at hp 0 sets `ko`, emits `ko` and starts the KO slow-mo. The victim's velocity and state are written even if it's locked; they take effect when unlocked. `'ignored'` = the victim is already KO.

## Camera (src/combat/camera.js)

- `initCamera(camera)`, `updateCamera(realDt, game)`: third person over the player's right shoulder, auto lock-on to the CPU, smooth follow; no mouse-look.
- `shake(strength, duration = 0.3)`: strength is roughly in prototype pixel units (3 = jab, 7 = hook, 20+ = huge).
- `setCinematic(fn)`: each frame calls `fn(camera, realDt, t, game)` instead of the follow, where t = seconds since set. `fn` sets the camera position and lookAt itself. Shake still applies on top.
- `clearCinematic()`: blends back to follow.

## Combos (src/combos/index.js, src/combos/loadout.js)

- `initCombos(game)`, `updateCombos(dt, game)`. Import what you need directly: `applyHit` from combat, `shake`/`setCinematic`/`clearCinematic` from the camera, spawn*/flash/setLetterbox/setDim from render, `time`/`hitstop`/`slowmo`, and `on`/`emit`.
- `LOADOUT` (exported, read by the UI): `{ id, name, code: [...], cd, color, ult }`:
  - `flashStep` 'FLASH STEP' R R U, cd 4, '#2f6fe0'
  - `phantomRush` 'PHANTOM RUSH' D R D R, cd 9, '#7b4fd6'
  - `risingStar` 'RISING STAR' D D U, cd 6, '#e0861e'
  - `ultimate` 'MIRAGE STORM' U D L R U D, ult, needs `meter >= 100`, '#d0342c'
- Code input, for any fighter with `intent.codeMode && isFree(f)`: each `codeKeys` entry is appended to `f.code.buf`. If no READY combo starts with the buffer, emit `codeFail` and clear it. Otherwise emit `codeKey`, and when one matches exactly, fire it at once (`codeFire`). The buffer clears when codeMode is released and on any `hit` to that fighter (getting hit wipes the input). Ready = cooldown <= 0, or for the ultimate, meter >= 100. Cooldowns tick by `dt`.
- Running a combo: set `a.locked = true`, `a.state = 'special'`, `a.attack = null`; cancel the foe's attack. Lock the target too whenever you need to place it yourself. Drive positions, facing, pose (`snap` for teleports) and `hidden` directly; deal damage only through `applyHit(..., { unblockable: true, kind: 'combo' | 'ultimate' })`. Choreography runs on sim `dt` (prototype generators yielding seconds are fine). At the end, restore `locked=false`, `hidden=false`, `state='idle'`, `tilt=0` on whatever you touched, and clamp into the ring. Abort on `roundStart` or if the attacker is KO'd.
- Choreography reference: the prototype's `flashStep`, `phantomRush`, `risingStar` and `ultimate` generators (blink behind and hook, unblockable; 5 hits from alternating sides then a launcher; crouch, uppercut launch and ride up with ghosts; charge, ring of 10 ghost strikers, finisher). Re-stage them in 3D with afterimages, streaks, letterbox, dim, cinematic camera, hitstop and shake.

## AI (src/ai/cpu.js)

`createCPU(self, foe) -> { update(dt, game) -> Intent }`. It reads fighter fields only and never mutates them (private memory in `self.mem.ai`). It should approach, jab/hook, guard sometimes, sidestep linear jabs, punish whiffs, and back off. It's beatable. It may type codes through `codeMode`/`codeKeys` (optional). It's only called during the 'fight' phase.

## UI (src/ui/index.js)

`initUI(game, camera)`, `updateUI(realDt, game)`. An HTML/CSS overlay inside `#ui` (pointer-events none). Inject its own CSS (`import './ui.css'` works). Pencil-on-paper sticky-note look. It shows: HP bars with names, the meter (ULTIMATE READY), the combo cards from `LOADOUT` with cooldowns and arrows, the code-entry strip while `state === 'code'` (from `fighter.code.buf`), and a MISS shake on `codeFail`. It also shows the combo name callout on `codeFire`, ROUND/FIGHT banners (`roundStart`/`fight`), K.O. / YOU WIN / YOU LOSE / PRESS R on `ko`, optional DODGE text on `whiff` with `dodged`, and the controls panel toggled by `toggleHelp` (visible at start). The camera is passed so it can project world positions (e.g. damage numbers).

## Audio (src/audio/index.js)

`initAudio()` only. It creates and resumes the AudioContext on the first keydown/pointerdown itself and subscribes to events: codeKey (rising beep by index), codeFail (buzz), codeFire (confirm), swing (swish/whoosh), hit (by strength/heavy; boom when kind 'ultimate' and heavy), guardHit (block), whiff, quickstep (whoosh), blink (whoosh), charge, land (thud), ko (bell + boom), roundStart, fight (bell). WebAudio synth only, no files (prototype `sfx`).

---

# V2 CONTRACT (overrides anything above that conflicts)

User play-test redesign. Controls: WASD move (relative to foe), SPACE dodge (quickstep), E / LMB punch (`jab`), ARROW KEYS type codes at any time (no modifier), R rematch, H help. REMOVED entirely: hook, guard, J/K/L, RMB, SHIFT code mode, the `code` and `guard` fighter states, the `guardHit` event. Delete their code paths; no dead code.

## Already done (core, by the orchestrator)
- `core/input.js` Intent is now `{ move:{x,z}, quickstep, jab, codeKeys:['U'|'D'|'L'|'R'] }`. Arrows → codeKeys, E/LMB → jab. No codeMode/hook/guard.
- `core/fighter.js`: `code: { buf: [], t: 0 }` (`t` = seconds since last code key; owned by combos). `FREE = idle|walk`. New export `isTyping(f) = f.code.buf.length > 0`.

## Rules and ownership
- **Typing (combos/*)**: any fighter, any state except ko/locked, appends intent.codeKeys to `code.buf` using the existing prefix matching against READY combos (ult needs meter >= 100). Wrong key → `codeFail` + reset. Clear after `CODE_TIMEOUT = 1.5` s with no key → emit `codeClear {fighter, reason:'timeout'}`. Being hit clears it → `codeClear {fighter, reason:'hit'}`. Exact match while `isFree` → fire (`codeFire`). Exact match while not free → hold the fire up to `FIRE_HOLD = 0.4` s and fire as soon as free, else drop it (`codeClear reason:'dropped'`). Typing never stops movement or dodging.
- **Combo targets (combos/*)**: a combo must NOT lock its target before its FIRST strike resolves (the target must be able to dodge/parry it). Lock the target only after the first strike lands. Every first strike calls `applyHit(..., { parryable: true })`. If it returns `'parried'`: cancel the combo/ultimate immediately and cleanly (attacker unlocked and visible, clear any cinematic/letterbox/slowmo the combo started, emit `comboEnd`/`ultimateEnd` with `parried: true`); cooldown and meter stay spent. Later strikes are never parryable.
- **Combat (combat/*)**:
  - Punch only (`jab`): dmg **2**. Punch input is ignored while `isTyping(f)`, and emits `punchBlocked {fighter}` (UI/audio give a tiny "nope").
  - Meter: keep ultimate charge frequency about the same as v1 despite the lower punch damage (punch meter gain per hit equals v1's: attacker +6.4, victim +4; combos keep dmg×1.6 / dmg×1).
  - Dodge recovery: after a quickstep ends, `DODGE_RECOVERY = 0.2` s during which the fighter can't dodge again and is hittable normally (state `recover`, can walk).
  - **Parry** lives only in `applyHit(attacker, victim, opts)`: if the hit is parryable (all punches; combos pass `parryable:true` on first strikes) and `victim.state === 'quickstep' && victim.stateT <= PARRY_WINDOW` (`PARRY_WINDOW = 0.15`, top-level export const): no damage; return `'parried'`; attacker → state `stagger` for 0.6 s (hittable, can't act; use the `hurt` pose), victim meter +15, `slowmo(0.25, 0.3)`, spawn an afterimage at the victim's dodge origin (store it when the quickstep starts) and emit `parry { parrier, attacker, pos }`. applyHit returns `'hit' | 'parried' | 'ignored'` (no more 'blocked').
- **AI (ai/*)**: no hook/guard/codeMode. Types codes while moving (150-250 ms per key). Sometimes attempts parries on the player's punches and on the first strike of the player's specials (~25-35% success when it tries). Reads the player's tell (`isTyping(game.player)` and `game.player.code.buf`): with 2+ keys typed it either rushes in to punch-interrupt or backs off and waits to parry. Fix v1 bugs: (1) its whiff-punish mode was wiped during its own quickstep, so it never punished a dodged punch; (2) it backs into the ropes/corners — range keeping must circle away from the ring edge.
- **UI (ui/*)**: overhead **typing tell** for each fighter (mainly the CPU; the player's own may be hidden if cluttered): a small ink arrow strip projected from 3D above the head showing `code.buf`, each slot lighting up as typed; flash on `codeFire`, scribble-out on `codeFail`/`codeClear`. Player's HUD code box now shows whenever the player is typing (no Shift). A "PARRY!" ink stamp on `parry`. Help panel and cards updated to the new controls (arrow glyphs for codes). Remove guard/hook text.
- **Audio (audio/*)**: CPU code-key tick with a distinct timbre from the player's beeps; parry "shing"; `punchBlocked` tiny dull tick (player only); remove guard sounds.
- **Render (render/*)**: on `parry`, an ink burst where the afterimage "takes" the hit (afterimage spawn itself is done by combat). Remove guardHit reaction.

## New/changed events
`parry {parrier, attacker, pos}`, `codeClear {fighter, reason:'timeout'|'hit'|'dropped'}`, `punchBlocked {fighter}`, `comboEnd`/`ultimateEnd` gain `parried?: true`. Removed: `guardHit`. `swing`/`whiff`/`hit` kind is `'jab'|'combo'|'ultimate'`.

---

# V3 CONTRACT (overrides anything above that conflicts)

Spec: the v3 spec (kept outside the repo). Testing is SHELVED for this run: no QA scenarios, no smoke updates. Just make it work and `npm run build` pass.

## Already done (by the orchestrator)
- `combos/kit.js`: shared combo helpers moved out of combos/index.js: `TAU, LIM, BEHIND, release, clampRing, pose(f,name,amount), chest(pos), flatDir(from,to), ghost(f,{at,pose,amount,yaw,tilt,color,life,opacity,hold}), strike(a,b,c,opts)` (first strike of a combo is automatically `parryable`; returns `'parried'` → the move must `return 'parried'`), `blink(a,to,color,n)`, `orbit(center,r,h,yaw,spin,lookY)`. `ghost` and `blink` now pass `fighter` to `spawnAfterimage`/`spawnStreak`.
- Each new move is a generator in its own file: `combos/moves/{overhandDrop,tornadoKick,echoPincer,cleanLine}.js`, signature `export function* id(a, b, c)` (a = attacker, b = target, c = LOADOUT entry). Yield = seconds to wait. Same runner as the existing moves in combos/index.js (read flashStep/risingStar there as reference). Import helpers from `../kit.js`, plus whatever core/combat/render modules you need.
- `combos/loadout.js`: 6 specials + 2 ults (`ultimate` = Mirage Storm, `cleanLine` = Clean Line), in display order.
- `core/fighter.js`: cooldowns for all 6 specials; `f.ultPick` ('ultimate' | 'cleanLine', persists across resetFighter). `combos/index.js` `ready()` only allows the picked ult.

## Poses (rig is being rebuilt in parallel, src/fighter/*)
New pose names (amount 0..1 = progress): `overhand` (hop + overhead slam), `tornado` (360° spinning kick, yaw done inside the rig), `kick` (launching kick), `stumble` (fumble wobble), `dash` (low forward lunge), `ready` (charged windup crouch). Existing names keep working. `hook` may disappear: do not use it in new code.

## Graphite
Afterimages, streaks and ghost trails are graphite pencil, not coloured. `spawnAfterimage(snapshot, opts)` / `spawnStreak(from,to,opts)` accept `opts.fighter`; render picks the pencil grade: player = soft dark 6B, CPU = hard light 2H. Render IGNORES `opts.color` for afterimages and streaks. Hit sparks stay ink.

## Fumble
Wrong code key (not timeout) → combos emits `fumble {fighter}` (in addition to `codeFail`) and sets `f.state = 'fumble'`, `f.stateT = 0`. Combat owns the state: lasts `FUMBLE_TIME = 0.25` s, walk at 40% speed, no punch, no dodge, pose `stumble`, then back to idle. Combos ignores code keys while `f.state === 'fumble'`. Fumble is hittable normally.

## Ult pick phase
`game.phase` gains `'pick'` before `'intro'` on every round start/rematch: the UI shows two sticky-note cards (Mirage Storm / Clean Line); ←/→ choose, Enter or E (or click) confirm; sets `game.player.ultPick`; CPU picks randomly; then the intro runs. Emit `ultPick {fighter, id}`. Owned by the UI agent together with `src/game.js` phase flow (keep `?test=1` able to skip it).

## New events
`fumble {fighter}`, `ultPick {fighter, id}`. Moves may emit existing ones (`blink`, `hit` via applyHit, etc.).

---

# V4 CONTRACT: PROJECTED MOVES (overrides anything above that conflicts)

User request: every code keystroke PROJECTS graphite frames of the move's future action out onto the map; on completion the fighter STEPS THROUGH the projection. Decisions: moves are LOCKED to the projected path (they can miss if the target leaves it); ambiguous prefixes project ALL candidate moves faintly, narrowing as keys rule them out. Testing is shelved: no QA scenarios/smoke updates; just `npm run build`.

## Move = plan (data), not a generator
Each move file `src/combos/moves/<id>.js` exports `plan(a, b, c)` (a attacker, b target, c LOADOUT entry). It is PURE: reads positions/facing, never mutates fighters, never spawns VFX. Returns:
```
{
  duration,                                   // seconds of sim time
  frames: [{ t, x, z, y = 0, yaw, pose, amount = 1, hidden = false, project = true }],
  strikes: [{ t, x, z, r, opts, onHit?(ctx) }],
  cues: [{ t, run(ctx) }],
}
```
- `frames`: attacker keyframes, absolute world coords, `t` seconds from move start, sorted. Executor interpolates x/z/y/yaw linearly between frames; pose = the frame's pose, amount interpolated when consecutive frames share a pose. `project: false` = not drawn in the projection (use for in-betweens); keep ~4-12 projected frames per move so it reads.
- `strikes`: at time `t`, the hit lands only if the target's flat distance to (x,z) <= r and the target is not hidden. First strike is parryable (V2 rules). Hit → `applyHit(a, b, {kind, parryable, ...opts})`; 'parried' → the move ends (clean cancel). Landed → target locked (released on launch/KO/end), then `onHit(ctx)` may reposition/launch the target. Miss → emit `whiff {attacker, victim, kind:'combo'|'ultimate', dodged:true}`; the move KEEPS playing through its frames (it is locked to its path).
- `cues`: arbitrary presentation at time t: camera cinematics (`orbit`, `setCinematic`), letterbox/dim/slowmo/flash/shake, extra ghosts/streaks, emits. ctx = `{ a, b, c, plan, t, landed (count of landed strikes), run }`. Executor clears letterbox/dim/cinematic on every exit.
- Plans aim at the target's position AT PLAN TIME and never track afterwards.

## Executor + typing (src/combos/index.js, kit.js)
- On every accepted code key: candidates = READY combos matching the buffer prefix. For each candidate compute `plan(a, b, c)` from current positions and publish `a.projection = { items: [{ combo, plan }], reveal: buf.length / combo.code.length per item, faint: items.length > 1 }` (null when buffer clears). Re-planned only on keystrokes (frames stay put in the world between keys).
- On fire (exact match): re-plan from current positions, the projection is fully revealed for that one plan, and the fighter executes it: attacker locked, follows frames exactly ("steps through" the projection: each projected ghost fades as the fighter passes its time t).
- Generators and the old in-file choreography (RUSH, ULT_*, flashStep etc.) are removed from index.js.

## Projection visuals (src/combos/projection.js + render)
- `syncProjection(f)` called each frame by the executor: draws/updates graphite "construction pencil" ghosts for `f.projection` items (pose + position + yaw from each projected frame, revealed in time order up to `reveal`), a dashed graphite path through them, and small ink X marks at strike points. Faint (low opacity) when `faint`. Uses rig snapshots via the existing ghost/afterimage path with `hold` (or its own pool). Player = 6B, CPU = 2H pencil grade. Must be cheap: rebuild only when `f.projection` object identity changes.
- During execution: ghosts dissolve as the fighter reaches each frame time.

## Basic attack = catch-all
E/LMB attack keeps one set of frame data (dmg 2, same startup/active/recovery/range) but each press picks a random animation from `jab, cross, hook, kick, elbow, knee` (no immediate repeat). `f.attack.anim` holds the pick; pose name = the anim.

## Rig
Adds poses `cross`, `elbow`, `knee` and a real `hook` (horizontal swing, replacing the backfist), each amount 0..1 = chambered..extended, matching the attack's timing. Also improve `tornado` around 0.75 (leg reads sideways, not toward camera) and make `ready` read as a charged stance, not a plain crouch.

## AI
Reads `game.player.projection`: if any strike point of any projected plan is within reach of the CPU, it steps/dodges perpendicular out of the path (more decisively when not faint / near completion). Also plays its own moves normally (they now project too).

## Cooldowns
Heavy: Phantom Rush 15 s, Echo Pincer 14 s.

---

# V5 CONTRACT: "FRAMERATE" ART PASS (overrides anything above that conflicts)

The game is now named **Framerate**. Gameplay is unchanged (V4). Testing is shelved: no QA scenarios/smoke updates; keep `npm run build` passing. Reference images (kept outside the repo): a smooth featureless mannequin, a construction-line figure drawing, and a head with cross-contour guidelines.

## Direction (user decisions)
- **Fighters**: solid, smooth 3D human mannequins that look like DRAWINGS because their construction guidelines are still on them: centre line, cross-contour lines wrapping the head/torso/limbs, joint circles, ribcage/pelvis shapes. Player = WHITE figure, CPU = GREY figure. Guidelines are **clean while standing and loosen into rough, overshooting, multiplied sketch strokes during fast moves and projections** (uniform `uRough` 0..1).
- **Everything else = manga**, not arts-and-crafts: no sticky notes, notebook paper, pencil-graphite crafts vibe. Bold black ink, white page, **screentone (halftone dot) shading** instead of crosshatch/paper grain, **speed lines + impact frames** (1-frame inverted black/white flash on heavy hits), **panel-split cinematics** for the ult and big combos (screen cut into angled manga panels showing different camera angles at once).
- **Palette**: black, white, greys + ONE red accent (`COLORS.accent`) used only for hits, the ult and danger cues (e.g. strike X marks). `src/core/config.js` COLORS already updated (paper, ink, tone, accent, player white, cpu grey).
- **Arena**: boxing ring REMOVED (ropes, posts, ring floor). Endless white page with a faint perspective grid fading to the horizon; the grey foam blocks form a rough perimeter ring at the ARENA limit (ARENA.half = 6 stays the movement clamp; blocks sit just outside it).
- **Projections**: darker and easier to read than now (manga ink silhouettes with screentone, bold path, red strike X).
- **HUD**: manga panel borders: thick black-bordered boxes, bold condensed lettering, inked health bars with screentone fill, move cards as small panels. Typing tell, PARRY stamp, FIGHT!/K.O. banners in the same manga lettering.
- **Title screen**: manga-cover style: the two figures in a dramatic pose, big FRAMERATE logo, "press any key". Shown on first load only (not on rematch); `?test=1` skips it.

## Shared stubs already in place (by the orchestrator)
- `public/models/Xbot.glb`: three.js's free skinned mannequin (Mixamo skeleton `mixamorig:*`, 67 joints, meshes `Mesh`+`Mesh.001`, also has idle/walk/run clips). Served at `/models/Xbot.glb`.
- `src/fighter/rig.js` exports `loadFighterAssets(): Promise` (stub); `src/main.js` already does `await loadFighterAssets()` before creating the game.
- `src/render/figure.js` (stub): `createFigureMaterial({ tone: 'white'|'grey' })` → material for the live figure (must support SkinnedMesh and expose `uniforms.uRough`, `uniforms.uTime` via `material.userData.uniforms`), `createFigureGhostMaterial({ tone, opacity })` → material for afterimages/projection ghosts (skinned-safe, transparent).
- `src/render/mangafx.js` (stub): `initMangaFx(renderer, scene, camera)`, `updateMangaFx(dt)`; speed lines + impact frames, driven by events (`blink`, `quickstep`, `comboStart`, `ultimateStart`, heavy `hit`, `parry`, `ko`).
- `src/render/panels.js` (stub): `showPanels(layout)`, `clearPanels()`, `panelsActive()`, `drawPanels(renderView)`. `render/index.js` must export `renderView(camera, target)` (renders the scene with the full post chain into a render target, or the screen when target is null) and its `renderFrame` must delegate to `drawPanels(renderView)` while `panelsActive()`.

## Rig API (unchanged signature)
`createRig({ variant: 'player'|'cpu' })` → `{ root, setPose, setFlash, update, snapshot }`, `POSES`, `POSE_INFO`, plus `loadFighterAssets()`. All existing pose names keep working (map the procedural joint rotations onto the Mixamo bones). `snapshot()` returns a static posed copy for afterimages/projections: must be CHEAP (pooled `SkeletonUtils.clone`s whose bones get the pose copied, or equivalent); the receiver swaps materials to `createFigureGhostMaterial` and never disposes shared geometry. The rig drives its own material's `uRough` from motion (fast poses/quickstep/specials → rough; idle → clean).

---

# V6 CONTRACT: CUSTOM MANNEQUIN, PLANTED FEET, MENUS, ONLINE MULTIPLAYER (overrides anything above that conflicts)

User requests (2026-12-20, working autonomously while the user is away; no questions back):
1. The Xbot figures are "terrible": DO NOT use any prebuilt model. Design our own procedural mannequin that matches the V5 art direction: a solid, smooth, anatomical, featureless human figure (egg head, neck, ribcage, waist, pelvis, tapered limbs, simple mitten hands, simple feet) that looks like a figure drawing because its construction guidelines are on it (V5 rules: clean at rest, rough while moving fast; player white, CPU grey). Delete `public/models/Xbot.glb` and all loading of it.
2. Walking is broken: "they drag their feet and float around". Feet must PLANT most of the time: no foot sliding while standing, stepping or strafing.
3. If a combo's strike is dodged (whiff), the move FAILS: its animation is cut short (short stumble/recovery), it doesn't keep playing its path.
4. Projections must be FAINTER in colour than now (still readable).
5. Start screen: Play vs CPU, How to Play, Multiplayer. Pause screen (Esc): pause/resume, leave the game.
6. Online multiplayer: private room/arena, King of the Hill, bracket tournament.

User later added items 7-8 below (team colours, HUD readability).
Testing is still mostly shelved: keep `npm run build` passing. The integrators do ONE minimal sanity run each (described below), no QA rounds.

## Fighter model and skeleton (src/fighter/*)
- `src/fighter/model.js`: builds ONE smooth `THREE.SkinnedMesh` per fighter procedurally (lathe/tube profiles merged, skin weights blended across joints so elbows/knees/shoulders/hips bend smoothly; no visible primitive seams). Total ~1.8 m.
- Skeleton bone names (exact): `hips, spine, chest, neck, head, lShoulder, lUpperArm, lForeArm, lHand, rShoulder, rUpperArm, rForeArm, rHand, lUpLeg, lShin, lFoot, lToe, rUpLeg, rShin, rFoot, rToe`. `rig.bones` is a map name → Bone. `rig.legs = { l: { up, shin, foot, upLen, shinLen }, r: {...} }`.
- Bind pose: standing, arms down, legs straight, facing +Z, feet on y=0 at the root origin. The existing pose library (`poses.js`, joints hips/spine/head/lSh/lEl/rSh/rEl/lLeg/lKnee/rLeg/rKnee + y/yaw) must keep driving it with the same meaning as the procedural rig had before the Xbot swap (read poses.js and the current mapping code in rig.js).
- Materials: `createFigureMaterial` / `createFigureGhostMaterial` from `src/render/figure.js` (the model agent owns figure.js in this run and re-tunes its guideline placement for the new proportions; guidelines computed from the bind-pose position).
- `snapshot()` stays pooled and cheap.

## Locomotion (src/fighter/locomotion.js)
`createLocomotion(rig)` → `{ update(dt, poseName) }`, called by `rig.update(dt)` AFTER the pose blend. While `poseName` is one of `idle, walk, sidestep, recover, stumble` (or any non-attack ground pose), it overrides the legs with 2-bone IK toward PLANTED world-space foot targets: each foot stays fixed in the world until its hip-relative offset exceeds a stride threshold (or the body turns), then steps along an arc to a new target ahead in the movement direction; alternate feet, never both in the air; step speed scales with root velocity (derived from the root's world position delta, no API change); hips bob/lower slightly with stride. For attacks/specials/airborne poses it blends out (pose library drives the legs) and blends back in, re-planting where the feet are. Knees bend forward (pole vector). The walk/sidestep pose's own leg swing is replaced by this.

## Determinism (needed for lockstep online)
- `src/core/rng.js`: `rng()` (seeded mulberry32), `seedRng(n)`. ALL simulation code (combat, combos incl. moves and kit, ai, game.js) uses `rng()` instead of `Math.random`. Purely visual code (render, mangafx, panels, projection visuals, ui, audio, rig jitter) keeps `Math.random` and must not change sim state.
- Fixed timestep: the sim always advances in exact steps of `SIM_DT = 1/60` (`stepGame(game, SIM_DT, intents)`); `src/main.js` accumulates real time and runs N fixed steps per rAF, then renders once. `time.js`: hitstop and slowmo are counted in sim time (no wall-clock), so two clients stay identical. Camera/UI/render use the real frame dt.
- `isPlayer` must NOT influence simulation logic. Presentation (camera, HUD sides, own code box, own-only sounds, tells) uses `game.local` (the fighter this client controls/views; offline = fighters[0]).
- Intents: `stepGame(game, dt, intents)` where `intents = [intentP1, intentP2]` (index = `game.fighters` index; P1 = fighters[0] spawns at z = -2, P2 = fighters[1] at z = +2). Each fighter has `f.controller = 'local' | 'remote' | 'cpu'`; for 'cpu' the game runs the CPU brain inside the step (deterministic via rng).
- `src/net/intent.js`: `encodeIntent(intent) → int` / `decodeIntent(int) → intent` (bits: move x -1/0/1, move z -1/0/1, quickstep, jab, up to 4 code keys this frame with 2 bits each + count). `hashGame(game) → int` (positions to 3 decimals, hp, meter, states, frame).

## Online architecture: input-delay lockstep over a relay server
- `server/index.js` (Node, `ws` dependency): serves `dist/` statically and WebSockets at `/ws` on `PORT` (default 8787). `npm run server`. Vite dev proxies `/ws` → `ws://localhost:8787` (`vite.config.js`). `npm start` = build + server (one command to host; mention tunnels in README for playing across the internet).
- Protocol (JSON messages `{ t: type, ... }`):
  - client→server: `hello {name}`, `create {mode: 'private'|'koth'|'bracket'}`, `join {code}`, `ready {on}`, `start` (host only; bracket/koth), `input {f, b}` (frame, encoded intent), `hash {f, h}`, `leave`, `result {match, winner}`.
  - server→client: `welcome {id}`, `room {code, mode, host, players:[{id,name,ready,wins,streak}], queue, bracket, match, state}`, `match {id, seed, p1, p2, delay, spectators}` (p1/p2 player ids; everyone in the room receives it; non-players spectate), `input {f, s, b}` (s = slot 0/1, relayed to the opponent and spectators), `matchEnd {id, winner}`, `desync {f}`, `error {msg}`.
- Modes:
  - **private**: room code; the first 2 joiners fight in an endless rematch loop (a match starts when both are ready); anyone else who joins spectates.
  - **koth** (King of the Hill): winner stays, loser goes to the back of the queue, next challenger in; show the champion's streak; spectators = queue.
  - **bracket**: host starts with 3–8 players; random seeding, single elimination with byes; matches run one at a time, others spectate; bracket tree shown between matches; champion screen at the end.
  - Match result: both players send `result`; the server accepts it when they agree (or when one player leaves = forfeit). A hash mismatch ends the match with `winner: null`. The server only relays input frames in order and at most `delay + 2` ahead of the opponent, and hashes only on multiples of 60. `delay` per match comes from the players' ping round-trip (3..12 frames). LEAVE MATCH also sends `ready {on:false}`.
- Client `src/net/`:
  - `net.js`: `connect()`, `send(msg)`, event emitter (`on('room'|'match'|'input'|'matchEnd'|'desync'|'error'|'close', fn)`), reconnect is not required.
  - `lockstep.js`: `createLockstep({ game, slot (0|1|null for spectator), delay (frames, default 3), send })` → `{ pushLocal(intent) , onInput(f, s, b), tick(realDt) → steps, frame }`. Local inputs are scheduled at `frame + delay`, sent immediately; a sim step runs only when both slots' inputs for that frame exist (otherwise it stalls and shows "waiting…"); a 60-frame hash goes to the server. Spectators only consume relayed inputs (they may lag behind by a buffer).
- Online matches: seed with `seedRng(seed)` and `startRound` deterministically; no ult pick screen online (only one ult anyway); K.O. → both send `result`; rematch/next match driven by the server.

## Screens (src/ui/)
- **Start screen** (replaces the "press any key" step of the title screen; keep the manga-cover look of `title.js`): PLAY VS CPU, HOW TO PLAY, MULTIPLAYER. Arrow keys/WASD + Enter/E or mouse.
- **How to Play**: controls, the code/projection/parry/fumble rules, the full move list with codes (from LOADOUT), manga panel layout; Esc/back.
- **Multiplayer lobby**: name entry; buttons CREATE PRIVATE ROOM / CREATE KING OF THE HILL / CREATE TOURNAMENT; JOIN with a room code; room view: code (big, copyable), mode, player list with ready/wins/streak, queue (KOTH), bracket tree (bracket), host START; "spectating" banner when not fighting; leave room.
- **Pause screen** (Esc): offline: RESUME, HOW TO PLAY, QUIT TO MENU (sim pauses). Online: the sim does NOT pause; the overlay offers BACK and LEAVE MATCH (forfeit) / LEAVE ROOM.
- Phases in `game.js`: `'menu'` (start screen, no sim), `'pick'`, `'intro'`, `'fight'`, `'ko'`; plus `game.paused` (offline only) and `game.mode = 'cpu' | 'online'`.
- Style: manga (V5): black/white/grey + one red accent, thick panel borders, bold condensed lettering.

## Added 2026-12-20 (same sprint)
7. **Red vs blue is back**: white-vs-grey figures were too hard to track. Player = BLUE figure, CPU/P2 = RED figure (keep the drawn construction guidelines on top; the body colour is a clear, saturated-but-not-neon blue/red, shaded with the same soft tones). Projections, afterimages, ghosts, typing tells and HUD sides use the owner's team colour (faint/tinted, still darker-ink-readable). This REPLACES the V5 "B&W + one red accent" rule: palette is now black/white/grey + team blue + team red; reserve an extra hot accent (e.g. yellow/white flash) for hits so hit red doesn't read as "the red fighter". Online: P1 = blue, P2 = red, regardless of who is local.
8. **HUD readability pass, "dial the manga back a bit"**: the HUD is hard to read against the white background. Keep the manga flavour (panel borders, bold condensed lettering) but: solid opaque panel backgrounds (white panels with thick dark borders, or dark panels with light text) so nothing floats over the white page; higher contrast text; fewer screentone fills inside bars (solid team-coloured health bars with a clear damage chunk); a subtle drop shadow or dark outline on all HUD elements; larger code arrows; less visual noise (fewer speed-line bursts on HUD elements). Same applies to the start/pause/lobby/how-to-play screens.

## V7: three new moves, decoy projections

- New loadout entries (stubs in `src/combos/moves/`): `legSweep` ↓← quick cd 4, `mirrorFeint` ↑←↓ mid cd 7, `counterFrame` ↑→↓← heavy cd 14. Codes stay prefix-free.
- A plan may return `decoy: { duration, frames, strikes }`. Projections (typing and fired) and the CPU's projection reading use `plan.decoy ?? plan`; the executor always runs the real plan.
- Tuning: punch damage 1, parry stagger 0.95 s, Mirage Storm ring 1.8 x10 + finish 12, and the storm re-centres on the target at the end of its charge (`CHARGE`).
- Counter Frame: while its stance runs, `f.countering` is true; `applyHit` on a countering victim does no damage, staggers the attacker, emits `counter { counterer, attacker }` and returns `'countered'` (handled like `'parried'`). A special may be fired into a foe whose running move is the stance.

## V8: practice, CPU difficulty, minimal ruleset

- `main.js` (wired): `menu.onPlayCPU({ difficulty, ruleset })` → `online(false)`, `setRuleset(ruleset)`, `setDifficulty(difficulty)`, `startRound(game)`. `menu.onPractice({ ruleset })` → `online(false)`, `setRuleset(ruleset)`, `enterPractice(game)`. Going online always calls `setRuleset('full')`. `online(false)` resets `game.mode = 'cpu'` and controllers.
- `src/ai/cpu.js`: `export function setDifficulty(level)`, level `'easy' | 'normal' | 'hard'`; normal = current behaviour.
- `src/combos/loadout.js`: `export function setRuleset(name)`, `'full' | 'minimal'`. `LOADOUT` stays the same exported array, mutated in place, so every importer sees the active set. Entries get a `tier` field ('quick' | 'mid' | 'heavy' | 'ult'); UI groups by `tier`, never by code length. Minimal set: Overhand Drop ↑↑, Tornado Kick ←→, Flash Step →→, Rising Star ↓↑, Mirage Storm ↑↓↑↓ (ult). Prefix-free. Same ids and plans as full. Emits `loadoutChange { ruleset }` so the HUD and How-to rebuild.
- `src/practice.js`: `export function enterPractice(game)` sets `game.mode = 'practice'` and starts a round. Practice: CPU slot is a passive white dummy, no K.O., no cooldowns, full meter, help panel toggled with H.

## V9

- Mirror Feint removed (and the `plan.decoy` projection hook with it). Counter Frame is now a mid move: ↑←↓, cooldown 8.

## V10

- A special that misses with no dodge (`whiff.dodged` false: the target never quickstepped during the move and isn't hidden) ends with `comboEnd { missed: true }` and no vulnerable window. Only a dodged miss (`failed: true`) gives the 0.35 s open window. Counter Frame's empty stance still leaves you open.
- All hitstun is 1.2x: `STUN` in src/combat/index.js scales every `applyHit` stun, the parry/counter stagger and the hard-landing knockdown.
- Animation rehab: `rig.setPose(name, amount, snap, fade)` crossfades over `FADE` (0.08 s) when `fade` is set and the pose name changes; specials set it on every pose-name change (`follow()`) and on end. `rig.stash()/unstash()` keep afterimage ghosts from clobbering the live pose. `CONTACT` (src/fighter/poses.js) = each multi-key pose's full-extension amount; play strikes at it. A whiffed special stops its strikes and cues and plays its frames out for up to `MISS_PLAY` 0.4 s. The whole-body `tilt` is no longer set (launch leans through the hips); new `getup` pose for the end of `down`. Attacks run ~1.3–1.5x slower (JAB 0.35 s total).
- Freeze Frame (↑→↓→, heavy): new poses `palm` (step-in palm thrust, `CONTACT.palm` 0.55) and `pinned` (static mid-flinch, amount = flinch depth, no idle motion). `setFrozen(fighter, on)` in src/render/index.js greys the figure and stills its guide lines (figure material `uFreeze`) and shows a paused-frame bracket sprite (full-screen view only); it clears itself on `comboEnd`/`ultimateEnd`/`roundStart`.

## V11: per-fighter loadouts (replaces the V8 ruleset and the V3 ult pick)

- `src/combos/loadout.js`: `MOVES` (every move, display order, `tier` 'quick' | 'mid' | 'heavy' | 'ult'; was `FULL`), `SLOTS = { quick: 2, mid: 2, heavy: 1, ult: 1 }`, `PRESET` (default ids), `validLoadout(ids)` (exactly 2/2/1/1 known, unique ids), `randomLoadout()` (uses the sim `rng()`), `setLoadout(f, ids)` sets `f.moves` (MOVES entries filtered by `ids`, always in MOVES order; `null` = all moves). Removed: `LOADOUT`, `MINIMAL`, `setRuleset`, the `loadoutChange` event, `f.ultPick`, the `'pick'` phase and the `ultPick` / `ultPickMove` events. Every code in MOVES stays prefix-free, so any subset is.
- `f.moves` is the only move list: code entry and candidate filtering, projections, `ready()` (ult = in `f.moves` and `meter >= 100`), HUD cards (rebuilt when `game.local.moves` changes), practice help and the CPU all read it. `createGame` starts both fighters with all moves.
- Offline: `menu.onPlayCPU({ difficulty, loadout })` sets the player's loadout and a `randomLoadout()` for the CPU (re-rolled on every rematch). `menu.onPractice()` (no picker) gives the player all moves.
- Online protocol: client→server `loadout { moves: [ids] }` (sent after `hello` from the saved pick, and from the picker on READY / LOADOUT; the server keeps it per connection, so it persists across KOTH / tournament matches; invalid → `error 'bad loadout'`, default `PRESET`). `match` gains `loadouts: [p1Ids, p2Ids]`; every client (players and spectators) calls `setLoadout(fighters[i], m.loadouts[i])` before `seedRng` / `startRound`, so the sims stay identical.
- Picker: `src/ui/picker.js` full-screen screen. `openPicker({ title, label, cpu, done })` (VS CPU: `done(ids, difficulty)`; `cpu` shows the difficulty row), `openLoadout(label, done)` (lobby: `done(ids)`, no difficulty), `savedLoadout()` = the last START-ed pick, `localStorage['framerate.loadout']`. Slots start empty every time. Menu screens may set `el.nav(code)` to take over arrow / WASD focus moves (`src/ui/menu.js` `onKey`). Picker events (UI only, never from the sim): `loadoutEquip { id, count }` (a move went into a slot, `count` < 6), `loadoutComplete { ids }` (the 6th slot filled; sent instead of `loadoutEquip`), `loadoutFull { id, tier }` (EQUIP into a full tier, replace flow starts), `loadoutNav { id }` (arrow / WASD moved focus; `id` = move card or undefined). Arrows never leave the grid for the header unless focus is already there. Audio: soft equip jingle, the code-complete chime, a soft low error tick, a faint paper flick on nav. `src/ui/preview.js`: card stills (`thumb(id)`, rendered once at the first landing strike and cached as data URLs) and hover/focus previews (`playPreview(host, id)`, `stopPreview()`), on its own small WebGL renderer with two preview rigs driven by `PLANS[id]` frames through the exported `follow()`; no strikes, cues or events, the sim `rng` state is saved and restored around `plan()`.
- Test hooks: `setup()` with a restart gives both fighters all moves; options `loadout` / `cpuLoadout` (arrays of ids) set them. `state()` fighters gain `moves` (ids).

## Title Drop (ult ↓↑→←↓↑, `titleDrop`)

- New poses (no foot planting, for airborne use): `leap` (progress 0..1: squat, push-off at 0.3, knee drive 0.65, tuck at 1; callers do the height), `airknee` and `airpunch` (0 chambered .. 1 contact). Grounded strike poses (`jab`, `cross`, `elbow`, `knee`, `hurt`...) are IK-planted to the floor by locomotion, so don't use them above y = 0.
- `spawnCrater(pos, size = 3)` in src/render/index.js: pooled floor ink crater (jagged rim, radial cracks, screentone bowl, 4 s) plus an expanding shock ring and a debris burst. Render-only, uses `Math.random`.
- The aerial victim is held by the strike lock: aerial hits have no `launch`, `onHit` sets `b.pos.y` and the `launch` pose; the slam's `launch` is negative (drives them down) and its `onHit` forces `vel = (0, -16, 0)` so a K.O. drops into the crater too.
