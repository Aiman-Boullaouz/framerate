# Impact frame modes for `src/render/mangafx.js`

Contents: 1. How the pass works now · 2. Three modes · 3. GLSL patch · 4. JS wiring · 5. Dormant fast-path · 6. Shader rules

Ported from the threejs-aaa-vfx-builder `ImpactPostPass` (modes "diagonal dimension-cut slash" and its radial `speedLines`), cut down to ink-only: no colour wash, chroma, shockwave refraction, heat haze, lensing or bloom.

## 1. How the pass works now

`mangaPass` is one `ShaderPass` run by `renderView()` after the ink-edge `COMPOSITE`. Its `FRAG`, in order:
1. `uInvert > 0` → the frame is redrawn as `smoothstep(.15, .85, 1. - l)`: paper turns black, ink turns white. `INVERT` holds it about 2 frames (hit/parry) or 4 (K.O.), on `time.rawDt`, so it plays during hitstop.
2. `uLines > 0` → radial lines around `uCenter` (`RADIAL_COUNT`), blended toward parallel lines along `uDir` by `uPar` (set from how much the motion direction shows on screen). Colour = `vec3(inv)`: black normally, white on an inverted frame.
3. `uBurst > 0` → a 14-spike HOT star with a white core at `uHit`, shrinking over `BURST.dur`.

`uSeed = floor(time.real * SEED_FPS)` restarts the hash 20 times a second: stepped, boiling ink, frozen when paused.

## 2. Three modes

| `uMode` | Look | Use for |
|---|---|---|
| 0 inversion (today) | whole page inverted, white focus/speed lines | parry, light heavies |
| 1 slash cut | a line through the hit point along the strike direction; one side inverted, the other plain black/white; white cut with a HOT fringe | Flash Step, Echo Pincer, Counter Frame counter: blows with a clear direction |
| 2 focus slam | inverted page plus dense radial focus lines (集中線) with a clear hole around the hit | K.O., ult finisher, Rising Star launch |

Every mode is gated by `uInvert` (1-4 frames). Never hold an impact frame longer than the hitstop: past that it reads as a glitch, not a beat.

## 3. GLSL patch

Add the uniforms and the helper next to `hash()`, and register `uMode: { value: 0 }, uAngle: { value: 0 }` in the pass's uniforms object next to `uAccent`, or `u.uMode.value` throws on the first frame:

```glsl
uniform float uMode, uAngle;
float angNoise(float a, float freq, float seed) {
  float x = (a / 6.2831853 + .5) * freq, i = floor(x), f = fract(x);
  return mix(hash(vec2(mod(i, freq), seed)), hash(vec2(mod(i + 1., freq), seed)), f * f * (3. - 2. * f));
}
```

Replace the inversion line (`c = mix(c, vec3(smoothstep(.15, .85, 1. - l)), inv);`) with:

```glsl
float paper = smoothstep(.15, .85, l);
float tone = 1. - paper;
vec2 h = (vUv - uHit) * vec2(uAspect, 1.);
float cut = 0., core = 0., focus = 0.;
if (uMode > .5 && uMode < 1.5) {
  float y = dot(h, vec2(-sin(uAngle), cos(uAngle)));
  float fy = fwidth(y);
  tone = mix(step(.5, paper), 1. - paper, step(0., y));
  cut = 1. - smoothstep(.006, .006 + fy, abs(y));
  core = 1. - smoothstep(.002, .002 + fy, abs(y));
} else if (uMode > 1.5) {
  float r = length(h);
  float n = r > 1e-4 ? clamp(angNoise(atan(h.y, h.x), 160., uSeed) * .5 + angNoise(atan(h.y, h.x), 320., uSeed + 8.) * .65, 0., 1.) : 0.;
  float k = n * n * n * smoothstep(.12, .36, r);
  float fk = fwidth(k);
  focus = smoothstep(.3 - fk, .3 + fk, k);
}
c = mix(c, vec3(tone), inv);
```

Change the speed-line colour so it contrasts with the half it lies on, then draw the new marks after the burst block:

```glsl
float lc = inv > .5 && uMode > .5 && uMode < 1.5 ? 1. - step(.5, tone) : inv;
c = mix(c, vec3(lc), lines);
// ... existing uBurst block ...
c = mix(c, vec3(1. - tone), focus * inv);
c = mix(c, uAccent, cut * inv);
c = mix(c, vec3(1.), core * inv);
```

Source changes for the manga look: the slash's two-tone `hi` colours became pure ink/paper (`step(.5, paper)`), the `1.8x` HDR cut became a white core with a HOT fringe, and the soft `pow(base, 3.)` lines became `n * n * n` thresholded with `fwidth` into crisp wedges.

## 4. JS wiring

```js
const MODE = { parry: 0, hit: 1, ko: 2 };
st.mode = 0; st.from = new THREE.Vector3();          // in the st object literal
const _u = new THREE.Vector2(), _w = new THREE.Vector2();

function impact(kind, pos, burst, from = null) {
  st.invert = Math.max(st.invert, INVERT[kind]);
  st.mode = MODE[kind];
  st.hit.copy(pos);
  if (from) st.from.copy(from); else st.from.copy(pos);
  if (burst) st.burstT = BURST.dur;
}
```

- `on('hit', ({ pos, heavy, attacker }) => ...)` passes `chest(attacker, _b)` as `from`; `ko` passes its own chest pos (mode 2 ignores the angle).
- In `updateMangaFx()`: project `st.hit` whenever `st.invert > 0 || st.burstT > 0` (today it only projects during the burst), then set `u.uMode.value = st.mode` and, for mode 1, `toUv(st.from, _u); toUv(st.hit, _w); u.uAngle.value = Math.atan2(_w.y - _u.y, (_w.x - _u.x) * st.cam.aspect);` Pre-allocated vectors only.
- If a move wants a specific mode, export `impactFrame(mode, pos, from)` from mangafx and call it from that move's `cues` at the strike `t`. Cues run in the sim step, which is fine because this only writes render state.
- Reset `st.mode = 0` in the `roundStart` handler.
- `uSeed` changes every 3 frames, so a 2-frame impact frame can boil between its frames. For a steady cut, latch the seed in `impact()`.

## 5. Dormant fast-path

`renderView()` in `src/render/index.js` does `const pass = mangafx.mangaPass` and then `renderer.setRenderTarget(pass ? rtOut : target)`, so the pass runs every frame even when `updateMangaFx()` set `enabled = false` (`ShaderPass.render` never checks `enabled`). The idle path should be `const pass = mangafx.mangaPass.enabled ? mangafx.mangaPass : null;`, so the composite draws straight to the target. Keep `enabled` derived from the uniforms, as now, so the pass can never get stuck on.

## 6. Shader rules (WebGL2, three 0.187)

- Post shaders end with `#include <colorspace_fragment>`. Into a render target (panels, `rtOut`) it leaves linear values; to the screen it encodes sRGB. So `l` and every threshold here are **linear**: sRGB mid-grey 0.5 is about 0.21 linear.
- `THREE.Color(HOT)` converts the hex to linear, and the include converts it back. Don't hand-encode colours.
- No bloom here, so one NaN doesn't blank the screen, but it still prints a black or white speck: guard `atan(0, 0)`, `normalize(0)`, divisions (`max(d, 1e-4)`), and use `x * x` instead of `pow`.
- `fwidth` across the `atan` seam spikes: clamp it, as the radial lines do (`clamp(fwidth(s), 1e-4, .06)`).
- `uCenter`/`uHit` are projected with the main camera (`st.cam`). Panel renders reuse the same uniforms with other cameras, so marks land in the wrong place inside panels: hide the post marks while `panelsActive()`, or project per `renderView(camera)` call.
- Uniform values are read at draw time, so updating `.value` objects in place is enough. Never rebuild the `ShaderPass` per event.
