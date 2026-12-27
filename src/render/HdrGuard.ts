/**
 * A scene value with no number in it never reaches the bloom or the screen.
 *
 * The scene is drawn into a half-float picture, whose brightest value is 65504: a mirror glint brighter than that (the
 * Lune plaza's floor under its lamps, at one angle) is stored as infinity, and the bloom's blur, which weighs every
 * pixel by its neighbours, carries one such pixel into every pixel of the frame. The whole screen was black for one
 * frame (found 2026-12-27 recording the Lune vista: the same frame in every take, one pixel of 8 million).
 *
 * Both readers of the scene's picture take it through `hdrSafe`: the bloom's bright pass and the finished frame.
 */

/** The brightest a scene value may be: just under a half-float's own, so a glint that bright looks as it did. */
export const HDR_CAP = 60000;

/** A scene value made safe: past the cap it is the cap, one that is no number (or far below nothing) is dark. */
export function hdrSafe(v: number): number {
  return v < HDR_CAP ? (v > -HDR_CAP ? v : 0) : v >= HDR_CAP ? HDR_CAP : 0;
}

/** The same sum for a shader: by comparisons, which a value that is no number fails every one of. */
export const HDR_SAFE_GLSL = /* glsl */ `
  float hdrSafe(float v) { return v < ${HDR_CAP.toFixed(1)} ? (v > -${HDR_CAP.toFixed(1)} ? v : 0.0) : (v >= ${HDR_CAP.toFixed(1)} ? ${HDR_CAP.toFixed(1)} : 0.0); }
  vec3 hdrSafe(vec3 c) { return vec3(hdrSafe(c.r), hdrSafe(c.g), hdrSafe(c.b)); }
`;

function guarded(fragment: string, read: string, safe: string, what: string): string {
  const main = fragment.indexOf('void main()');
  if (main < 0 || !fragment.includes(read)) throw new Error(`HdrGuard: the ${what} shader is not the one it knows`);
  return (fragment.slice(0, main) + HDR_SAFE_GLSL + fragment.slice(main)).replace(read, `${read} ${safe}`);
}

/** The bloom's bright pass (three's LuminosityHighPassShader), reading the scene through the guard. */
export function guardHighPass(fragment: string): string {
  return guarded(fragment, 'vec4 texel = texture2D( tDiffuse, vUv );', 'texel.rgb = hdrSafe(texel.rgb);', 'bloom bright-pass');
}

/** The finished frame's pass (three's OutputShader), reading the scene through the guard before grade and tone map. */
export function guardOutput(fragment: string): string {
  return guarded(fragment, 'gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor.rgb = hdrSafe(gl_FragColor.rgb);', 'output');
}
