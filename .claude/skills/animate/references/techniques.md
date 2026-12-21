# Techniques for the code-driven rig (three 0.187, plain JS)

Apart from per-key easing, none of these are in the game yet. Each one names where it would plug in. Add one only when a strip shows the defect it fixes.

## Per-key easing (already supported)

```js
keys(p, a, [
  [0, CHAMBER],
  [0.35, COILED, 'in'],
  [0.45, COILED, 'hold'],
  [0.55, EXTENDED, 'snap'],
  [0.7, OVERSHOOT, 'back'],
  [1, GUARD, 'out'],
]);
```

The ease on a key shapes the segment that ends at that key.

## Secondary motion: spring layer (rig.js)

`blend()` is first-order, so it never overshoots. To get head, spine and forearm lag and wobble, add a second-order spring that writes to an output copy, never back into `cur`:

```js
const SEC = { head: [3.5, 0.35], spine: [5, 0.5], lEl: [6, 0.4], rEl: [6, 0.4] };
const sx = {}, sv = {};
function secondary(dt, out) {
  const h = Math.min(dt, 1 / 30);
  for (const key in SEC) {
    const [f, z] = SEC[key], w = TAU * f;
    sx[key] ??= [...cur[key]]; sv[key] ??= [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      sv[key][i] += (w * w * (cur[key][i] - sx[key][i]) - 2 * z * w * sv[key][i]) * h;
      sx[key][i] += sv[key][i] * h;
      out[key][i] = sx[key][i];
    }
  }
}
```

The tuple is `[frequency Hz, damping ratio]`: lower Hz means floppier, damping below 1 overshoots. To wire it in, change `apply()` to `apply(p = cur)` and call `secondary(dt, out); apply(out)`. When `snap` is set, reset `sx` to `cur` and `sv` to 0. It must stay deterministic: it only uses dt.

## Additive hit reaction (rig.js, after `apply()`, before `loco.update`)

A body-blow flinch layered on any pose, so you can be hit mid-jab:

```js
let hitK = 0; const ax = new THREE.Vector3(), pq = new THREE.Quaternion(), hq = new THREE.Quaternion();
api.impulse = (worldDir, k) => { ax.set(worldDir.z, 0, -worldDir.x).normalize(); hitK = k; };
hitK *= Math.exp(-dt * 12);
for (const b of [bones.spine, bones.neck]) {
  b.parent.getWorldQuaternion(pq).invert();
  hq.setFromAxisAngle(v.copy(ax).applyQuaternion(pq), hitK * 0.5);
  b.quaternion.premultiply(hq);
}
```

`premultiply` rotates in the parent frame, so first convert the world axis into that frame (the `pq` step).

## Clamped look-at (head tracks the opponent)

Run it after `apply()`, on the neck then the head, with `maxStep` around 0.4. Check which local axis is the face in `model.js` (assumed +Z):

```js
function lookAt(bone, target, maxStep) {
  bone.getWorldPosition(a); bone.getWorldQuaternion(qa);
  qb.setFromUnitVectors(b.copy(Z).applyQuaternion(qa), c.subVectors(target, a).normalize());
  qa.premultiply(qb);
  bone.parent.getWorldQuaternion(qc).invert();
  bone.quaternion.rotateTowards(qc.multiply(qa), maxStep);
}
```

## Two-bone IK for arms

`locomotion.js` already solves legs analytically (law of cosines plus `aim()`). Move that solve into a `solveTwoBone(up, mid, end, target, pole, lenA, lenB, w)` and reuse it for `UpperArm → ForeArm → Hand`. Uses: jabs that actually reach the opponent's head when progress is above about 0.6, and a parry hand that meets the incoming fist. Weight it by strike progress. Skip `CCDIKSolver`, which is overkill for 2-bone chains.

## Smears and trails (readability of fast strikes)

- **Denser afterimages**: during a strike's active window, call `spawnAfterimage(rig.snapshot(), …)` every 2 frames with falling opacity. The pool already supports this. It's the cheapest option.
- **Ink ribbon**: keep a ring buffer of the last ~8 fist or foot world positions and draw them as a tapered strip (`DynamicDrawUsage`, `frustumCulled = false`). Width at point i is `w * (1 - i/N)`, and the side is the camera's right crossed with the motion direction. Call `reset(origin)` on blink or teleport so it never stretches across the arena.
- **Vertex smear**: inject after `#include <skinning_vertex>` (not `begin_vertex`, which is still the bind pose):
  ```glsl
  float sw = 1.0 - smoothstep(0.0, uSmearR, length(transformed - uSmearP));
  transformed -= uSmearV * sw * step(dot(objectNormal, uSmearV), 0.0);
  ```
  Feed `uSmearP` (hand, mesh-local) and `uSmearV` (frame delta × gain) from JS, and zero them outside active frames. The normal/edge pass uses `overrideMaterial`, so it needs the same patch or the ink outline won't follow the smear. Use a distinct `customProgramCacheKey`.

## VFX timing helpers (ported from threejs-game-skills vfx-kit)

```js
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
const easeInCubic = (t) => t * t * t;
function pulseEnvelope(t, start, peakStart, peakEnd, end) {
  if (t <= start || t >= end) return 0;
  if (t < peakStart) return easeOutExpo((t - start) / (peakStart - start));
  if (t <= peakEnd) return 1;
  return 1 - easeInCubic((t - peakEnd) / (end - peakEnd));
}
function crossedCues(cues, prev, curr, maxStep = 0.25) {
  if (curr <= prev || curr - prev > maxStep) return [];
  return cues.filter((c) => c.t > prev && c.t <= curr);
}
```

`pulseEnvelope` drives impact-frame strength, speed-line alpha and flash from one time value, so they can be scrubbed with `step()`. `crossedCues` fires one-shots when time crosses a marker and ignores scrubs and jumps. Our move plans already have `cues`; use it where a pose-time marker should trigger SFX or VFX.

## three.js gotchas

- `toQ` uses Euler order `'YXZ'`; `bone.rotation.set` defaults to XYZ. Never mix them.
- `q.multiply(d)` applies `d` in local space; `q.premultiply(d)` applies it in the parent's space.
- Skinned meshes compute their bounds once. Keep `frustumCulled = false` on the fighter, especially with shader displacement.
- Clone rigs with `SkeletonUtils.clone`; plain `.clone()` shares the skeleton.
- `getWorldPosition` and `getWorldQuaternion` walk every parent. Write locals first, then read world values. Reuse module-level vectors; no allocation per frame.
- Displacement on a posed skinned mesh goes after `skinning_vertex`. `output_fragment` is gone; use `opaque_fragment`.
