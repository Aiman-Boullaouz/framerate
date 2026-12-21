# Timing and feel numbers

These are starting points to tune by eye in the strip, not rules. At 60 fps, 1 frame = 16.7 ms and 3 frames = 50 ms.

## Beat sheet for a strike

| Beat | Share of move | Frames (light / heavy) | Ease INTO the beat's last key |
|---|---|---|---|
| Anticipation (wind-up, opposite direction) | 15–25% | 3–5 / 8–15 | `in` (slow start, speeding up) |
| Hold (coiled, nearly still) | 5–12% | 0–2 / 3–7 (50–110 ms) | `hold` or repeat the key |
| Strike | 2–4 frames | 2–3 / 3–4 | `snap` or `out` (fast start, arrives hard) |
| Contact = hit event | 1 frame | on the full-extension frame, ±1 | |
| Follow-through (overshoot past contact) | | 2–4 / 4–8 | `back` |
| Recovery (settle to guard) | 15–25% | 6–10 / 15–30 | `out` |

Rules:
- Impacts snap open in 30–70 ms and decay unevenly over 400–1200 ms. Never use a symmetric ease (smoothstep / sine) into a contact frame, because it slows the limb right as it should land.
- Ease `in` only for anticipation, `out` for settling, `back` for pops and overshoot.
- "A longer wind-up can help more than a brighter effect." When the user says "heavier", try more anticipation and a longer hold first, then more hitstop and shake, then VFX.
- Hits and jumps break into a pose instantly, with no waiting for the current pose to finish.

## Feel tiers per hit

| Tier | Example | Hitstop | Shake (trauma 0–1) | Extras |
|---|---|---|---|---|
| Small | catch-all punch, chip | 0–50 ms | 0.1–0.2 | tick SFX, 1–3 frame white flash on the target |
| Medium | quick and mid specials | 40–70 ms | 0.3–0.5 | flash, spark |
| Large | heavies, launcher, ult finisher | 100–150 ms | 0.7–1.0 | flash, impact frame, zoom or FOV punch +4–8° |

- Hitstop: the sim stops completely (`time.dt = 0` in `src/core/time.js`); camera, shake, screen flash and UI keep running on real time. Keep normal freezes ≤ 150 ms; cinematics are the exception. Use one stop per impact; overlapping stops share one deadline. No hitstop on minor events, or the game feels laggy instead of weighty.
- Shake: offset = max × trauma², with trauma decaying linearly about 1.0–1.5 per second. Squaring keeps light hits subtle and heavies violent. Drive the offset with summed sines seeded per shake (e.g. `0.6*sin(t*11+s) + 0.4*sin(t*23+2s)`), not a fresh random every frame, which buzzes like static. Max roll is about 0.05–0.12 rad. Apply shake last, on top of follow.
- Flash: the hit target goes white for 1–3 frames, then tweens back. At most 3 big full-screen flashes per second.
- Squash and stretch on a visual-only pivot, never on `f.pos`: about 1.15 stretch on take-off and 0.9 squash on landing. Return over about 180 ms with `back`, keeping volume by scaling the other axes by `1/sqrt(s)`.
- Effect envelopes (impact frame, speed lines, flash): an attack → hold → decay function of time (see `pulseEnvelope` in techniques.md), so they stay in sync under `step()` and hitstop.

## Order of attack when something "feels off"

1. Is the input read on the right frame? Is the hit event on the extension frame? (Strip check 1.)
2. Spacing and easing of the pose (sparkline shape).
3. Anticipation and hold length.
4. Hitstop and shake tier.
5. VFX and sound sync to the hit frame.

Fix in this order. A bright effect on a mistimed strike still feels wrong.
