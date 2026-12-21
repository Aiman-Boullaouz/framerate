# Framerate

A 3D third-person fighting game drawn like a manga: two procedural construction-line mannequins (blue P1 vs red P2/CPU) fighting on an endless white page ringed by foam blocks, with screentone shading, speed lines, impact frames and panel-split cinematics. Vite + three.js, plain JavaScript.

## Run

```
npm install && npm run dev
```

- `npm run build`: production build into `dist/`.
- `npm run smoke`: headless game-logic test in node.
- `npm run smoke:server`: starts the relay on a free port, sends crash and flood messages, plays one honest private match.
- `npm run qa -- <scenario-file|dir> [--video]`: browser e2e scenarios. See `CLAUDE.md`.

## Menus

The game opens on the start screen: **PLAY VS CPU**, **PRACTICE**, **MULTIPLAYER** (lobby). Arrow keys / WASD to move, Enter or E to pick, Esc to go back; the mouse works too. `?test=1` skips the start screen (add `&title` to keep it).

PLAY VS CPU opens the full-screen **loadout picker** (dark background). A slim top bar holds **DIFFICULTY** (EASY / NORMAL / HARD) and START.

- **Loadout**: before a match you pick 6 moves: **2 quick, 2 mid, 1 heavy, 1 ult**. The moves fill the screen as an even grid of large cards, one row per tier (QUICK 3, MID 3, HEAVY 3, ULT 2): a still of the move, its name and code. Hovering or focusing a card plays the move in it. Clicking a card (or Enter / E) brings it to the foreground: a big looping preview, the code, DAMAGE, RANGE (CLOSE / MID / LONG / ARENA / COUNTER, from `src/combos/stats.js`), COOLDOWN and **EQUIP** (**UNEQUIP** if it is already in). Esc or BACK closes it.
- Your loadout sits along the bottom exactly where the HUD deck sits in a match: 6 empty dotted slots grouped QUICK / MID / HEAVY / ULT. The picker always opens empty. EQUIP drops the move into the first free slot of its tier with a soft jingle; the 6th plays the code-complete chime and moves focus to START. EQUIP into a full tier plays a soft error tick and highlights that tier's slots: click one (or arrow to it and Enter) to replace it; Esc or a click elsewhere cancels. Clicking a filled slot removes it. START is disabled until all 6 are filled.
- Arrows / WASD move focus across the grid, the top bar and the slots; Enter / E opens a card or presses the focused button; Esc closes the details, then leaves the picker.
- The last START-ed pick is saved in `localStorage` (`framerate.loadout`) for the online lobby's first loadout; the default is Overhand Drop, Tornado Kick, Flash Step, Rising Star, Phantom Rush, Mirage Storm. Only your loadout's codes work: any other code is a wrong key (fumble). The HUD shows your 6 cards grouped by tier.
- The CPU gets a random valid loadout every match (and every rematch) and only uses its own moves.

- **Easy** thinks slowly, rarely reads projections or parries, types few slow codes and fumbles often. **Normal** is the classic CPU. **Hard** reads projections, parries precisely, punishes whiffs and dodge recovery and types fast.
- **Practice** goes straight in (no picker) with **every move unlocked**. The CPU slot is a passive white DUMMY. It takes hits and launches normally but never drops below 1 HP and refills 2 s after the last hit. No K.O., no cooldowns, full meter. A help panel with the controls and the move list is on the right; H shows / hides it.

**Esc** in a match opens the pause screen: RESUME, QUIT TO MENU (practice adds RESET). Offline the game freezes while it is open.

## Multiplayer

Host with one command:

```
npm start
```

It builds `dist/` and runs `server/index.js`, which serves the game and the `/ws` relay on port 8787 (`PORT=9000 npm start` to change it). Friends on the same network open `http://<your-LAN-ip>:8787`. Across the internet, put a tunnel in front of it, e.g. `cloudflared tunnel --url http://localhost:8787` or `ngrok http 8787`, and share the URL it prints (https works; the client switches to `wss`). In dev, `npm run server` plus `npm run dev` also works: Vite proxies `/ws`.

MULTIPLAYER → enter a name → create a room and share the 4-letter code, or JOIN with one. Everyone in the room who is not fighting spectates.
- **Private room**: the first two players fight; a match starts when both are READY and rematches automatically while both stay ready. READY opens the loadout picker first (its button reads READY); LOADOUT changes it without readying. In every mode your loadout stays with you between matches (King of the Hill, tournament) until you change it.
- **King of the Hill**: the host presses START; the winner stays on, the loser goes to the back of the queue. The champion's streak is shown.
- **Tournament**: the host starts with 3–8 players; random seeding, single elimination with byes, one match at a time, champion at the end.

Online uses input-delay lockstep: both clients run the same seeded sim and only exchange inputs. The server pings every socket every 5 s and picks each match's delay from the two players' round-trip times (`DELAY` = [3, 12] frames), so normal latency costs a little input lag instead of slow motion. Every 60 frames the clients compare a state hash; a mismatch ends the match as a DRAW. A match where nobody sends input for 20 s goes to the player who is further ahead; sockets silent for 30 s are dropped. The next match in a room starts 7 s after the last one ends. Esc online does not pause: BACK, LEAVE MATCH (forfeit, stay in the room) or LEAVE ROOM.

## Team colours

P1 is blue and P2 (the CPU offline) is red, everywhere: the figures, their projections, afterimages and ghosts, typing tells and the HUD side. Hits use a hot yellow/white accent so they never read as "the red fighter". Colours: `TEAM` in `src/render/figure.js` and `src/render/index.js`, the HUD's in `src/ui/index.js`.

## Controls

| Key | Action |
|---|---|
| W / S | step in / back off (always locked on) |
| A / D | sidestep, circling the opponent |
| SPACE | dodge roll in the held direction (backflip if none). Dodge into a single strike or a special's first strike as it lands to **parry**: no damage, the attacker staggers, you gain meter. Short recovery before the next dodge. |
| E or left mouse | catch-all attack: same speed, range and 2 dmg every press, but each press throws a random jab, cross, hook, kick, elbow or knee (never the same twice in a row). A sidestep makes it whiff. Blocked while a code is half-typed. |
| ARROW KEYS | type a code while moving or dodging. It fires on an exact match. A 1.5 s pause or getting hit clears it. A **wrong key** makes you fumble (see below). |
| R | rematch after a K.O. |
| ESC | pause menu |
| H | show / hide the controls panel (the help panel in practice) |

The arrows over the CPU's head show the code it is typing.

### Projections

Every code key sketches the move's future onto the floor: faint team-tinted ghost frames, a dashed path in your team colour and hot X marks where the strikes land. While a prefix still fits several moves, all of them show faintly and narrow as you type. On the last key the fighter steps through its own projection, and each ghost dissolves as it is passed. Moves are locked to the path they projected: aimed where the target stood, never tracking, so stepping off the X marks makes them miss. The CPU reads your projection and steps out of it.

## Moves

Code length = power = telegraph. Short codes are quick and weak; long ones hit hard but are easy to read. You fight with your loadout's 6 moves (2 quick, 2 mid, 1 heavy, 1 ult; practice has them all). All moves:

| Tier | Code | Move | Cooldown | Role |
|---|---|---|---|---|
| Quick | ↑ ↑ | Overhand Drop | 5 s | Hop into a downward slam on the target's spot. |
| Quick | ← → | Tornado Kick | 3 s | 360° spinning kick with knockback. Get-off-me; hits behind you and stops a nearby typer. |
| Quick | ↓ ← | Leg Sweep | 3 s | Low spinning sweep up close that knocks them flat. Short reach. |
| Mid | → → ↑ | Flash Step | 4 s | Blink behind the opponent and strike. |
| Mid | ↓ ↓ ↑ | Rising Star | 6 s | Deep crouch, then a jumping uppercut that launches (14) and rides up with the foe, then a back flip out to a safe distance. |
| Mid | ↑ ← ↓ | Counter Frame | 8 s | 1 s counter stance; any hit on you triggers a cinematic counter (18). Nothing hits: you are left open. |
| Heavy | ↓ → ↓ → | Phantom Rush | 15 s | Multi-angle rush of afterimage strikes. |
| Heavy | ← ↓ → ↑ | Echo Pincer | 12 s | Leave an afterimage, blink behind, both strike from two sides, then a launch kick. |
| Heavy | ↑ → ↓ → | Freeze Frame | 14 s | Close-range step-in palm (the dodge point) pins the foe in a paused frame, then jab, cross, hook and a power hook that unpauses them flying. |
| Ult | ↑ ↓ ← → ↑ ↓ | Mirage Storm | full meter | Re-centres on the target as the charge ends, then a ring of ghosts (30 total). Only a well-timed dodge escapes. |
| Ult | ↓ ↑ → ← ↓ ↑ | Title Drop | full meter | Re-centres on the target, then a rising uppercut (the dodge point) launches them; leap after them for a 4-hit aerial chain, then a meteor slam drives them into an ink crater (30 total). |

Every single strike, and the first strike of every combo, can be parried.

### Fumble

A wrong code key (not the timeout) makes you fumble for 0.25 s: you walk at 40% speed and can't punch, dodge or type. A graphite scribble covers you. It is only punishable if the opponent is already next to you. The CPU punishes your fumbles and sometimes fumbles itself.

The meter fills when you deal or take damage, and on a parry.

## Layout

`src/main.js` sets up the page, wires the screens and runs the frame loop: real time is accumulated and the sim advances in fixed `SIM_DT` = 1/60 s steps (`stepGame(game, SIM_DT, intents)`, at most 4 per frame), then camera, render and UI draw once with the real frame time. `src/game.js` holds the game state (`mode`: `cpu`, `practice` or `online`; `paused`, `local`, `fighters`), the phases (menu → intro → fight → K.O.) and the step order: intents (each fighter's `controller` is `local`, `remote`, `cpu` or `dummy` (practice); CPU brains run inside the step) → combos → combat → practice upkeep → rigs. The sim uses the seeded `rng()` from `src/core/rng.js`, never `Math.random`, so the same inputs give the same fight. The modules talk through events (`src/core/events.js`); `CONTRACTS.md` lists them (V4 section; V11 at the end).

## Tuning knobs

Search each file for the name.

**Moves** (`src/combos/`)
- `loadout.js`: code, cooldown (`cd`), `tier` and display order of every move; `MOVES` (all moves), `SLOTS` (2/2/1/1), `PRESET`, `validLoadout`, `randomLoadout`, `setLoadout(fighter, ids)`.
- `index.js`: the executor. `CODE_TIMEOUT` 1.5 s, `FIRE_HOLD` 0.4 s (how long a finished code waits for you to be free).
- `moves/<id>.js`: one file per move. Each exports a pure `plan(a, b, c)` returning frames, strikes and cues (see the V4 section of `CONTRACTS.md`); damage, timing, reach and spectacle are constants at the top.
- `projection.js`: ghost opacity, faint level, future fade, path dashes and X marks.
- `kit.js`: shared helpers (`strike`, `ghost`, `blink`, `orbit`).

**Combat** (`src/combat/index.js`)
- `JAB`: punch timing (`s` 0.115 startup, `a` 0.08 active, `r` 0.155 recovery; the hit lands on the first frame at `s`, when the pose reaches its `CONTACT` amount), `strike` (the last part of `s` where the limb snaps from chamber to contact), `hold` (how long the limb stays out after a hit before blending back to guard), damage, meter, range, cone, lunge, knockback, stun, hit-pause (`stop`), shake. `BUFFER`: punch press memory.
- `PARRY_WINDOW`, `STAGGER` 0.6 s, `PARRY_METER` 15, parry slow-mo in `applyHit`.
- `FUMBLE_TIME` 0.25 s and the fumble walk speed (40%).
- `WALK` 3.2, `ACCEL`, `QS_SPEED`, `QS_TIME` (dodge), `DODGE_RECOVERY` 0.2 s, `GRAVITY` (launch heights depend on it), `GHOST_SPEED` (afterimage threshold).

**AI** (`src/ai/cpu.js`)
- `LEVELS`: one row per difficulty (easy / normal / hard): think time, projection reads, parry, dodge, punish, typing speed and rate, fumble rate, ult and Counter Frame use. `setDifficulty(level)`. `MID`: preferred range. `EDGE`: rope distance before circling away.
- `TELL_RUSH`: rush in vs. back off when you type. `DANGER`, `FAINT`, `LEAD`: how it reads and dodges your projection. `HOLD`: how long it holds a finished code.

**Fighter** (`src/fighter/`)
- `model.js`: the procedural mannequin mesh (`CELL` density, body shapes). `rig.js` `RATE`: blend speed per pose. `poses.js`: stance and every attack pose (`jab`, `cross`, `hook`, `elbow`, `knee`, `overhand`, `tornado`, `kick`, `dash`, `ready`, `stumble`...).
- `locomotion.js`: planted feet (leg IK, `STRIDE`, `LIFT`, `BOB`, step duration curve).

**Camera** (`src/combat/camera.js`): `BACK`, `SHOULDER`, `HEIGHT`, `FOLLOW`.

**Render** (`src/render/`): `BOIL_FPS`, contour wobble and thresholds, hatch layers, hit spark size, team colours for afterimages and streaks, `HOT` hit accent (`materials.js`), `MAX_GHOSTS`/`MAX_DECALS` caps.

**Practice** (`src/practice.js`): `REFILL` (dummy HP refill delay). Help panel text and move blurbs: `src/ui/practice.js`.

**UI and audio**: `src/ui/index.js` (HUD, damage chunk drain), `src/ui/menu.js` (start screen, menu keyboard), `src/ui/picker.js` + `picker.css` (loadout picker), `src/ui/preview.js` (picker card stills and hover previews: `GAP`, `HURT`, `LOOP`), `src/audio/index.js` master volume.
