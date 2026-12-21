import * as THREE from 'three';

export const tone = { uPx: { value: 1 } };
export const HOT = '#ffd23a';

const TONE_CELL = 5.0;
const TONE_LIT = 0.82;
const TONE_DARK = 0.3;

const SCREENTONE = `
float stLum = max(dot(diffuseColor.rgb, vec3(.299, .587, .114)), 1e-3);
float stShade = dot(outgoingLight - totalEmissiveRadiance, vec3(.299, .587, .114)) / stLum;
float stD = 1. - smoothstep(${TONE_DARK.toFixed(2)}, ${TONE_LIT.toFixed(2)}, stShade);
vec2 stQ = mat2(.7071, -.7071, .7071, .7071) * (gl_FragCoord.xy / uPx) / ${TONE_CELL.toFixed(1)};
float stR = .58 * sqrt(stD) * ${TONE_CELL.toFixed(1)};
float stDot = 1. - smoothstep(stR - .7, stR + .7, length(fract(stQ) - .5) * ${TONE_CELL.toFixed(1)});
outgoingLight = mix(diffuseColor.rgb * (1. - .08 * stD) + totalEmissiveRadiance, vec3(.067), stDot * step(.02, stD));
`;

function screentone(shader) {
  shader.uniforms.uPx = tone.uPx;
  shader.fragmentShader = 'uniform float uPx;\n' +
    shader.fragmentShader.replace('#include <opaque_fragment>', SCREENTONE + '#include <opaque_fragment>');
}

export function toneMaterial(color) {
  const m = new THREE.MeshLambertMaterial({ color });
  m.onBeforeCompile = screentone;
  return m;
}

export const paperMaterial = () => toneMaterial('#ffffff');
