import { describe, expect, it } from 'vitest';
import { LuminosityHighPassShader } from 'three/examples/jsm/shaders/LuminosityHighPassShader.js';
import { OutputShader } from 'three/examples/jsm/shaders/OutputShader.js';
import { HDR_CAP, HDR_SAFE_GLSL, guardHighPass, guardOutput, hdrSafe } from './HdrGuard';

// Found 2026-12-27 recording the Lune vista: one pixel of the plaza floor's mirror glint went past what the scene's
// half-float picture holds, and the bloom's blur carried that one pixel with no number in it into every pixel of the
// frame: the whole screen black for one frame, the same frame in every take.
describe('a scene value with no number in it never reaches the bloom or the screen', () => {
  it('a value past what the picture holds is its brightest, one that is no number is dark, every other is itself', () => {
    expect(hdrSafe(Infinity)).toBe(HDR_CAP);
    expect(hdrSafe(NaN)).toBe(0);
    expect(hdrSafe(-Infinity)).toBe(0);
    for (const v of [0, 0.4, 1.5, 900, HDR_CAP - 1, -0.25]) expect(hdrSafe(v)).toBe(v);
    expect(hdrSafe(HDR_CAP * 4)).toBe(HDR_CAP);
  });
  it('its brightest is under a half-float\'s own (65504), so a glint that bright looks as it did the frame before', () => {
    expect(HDR_CAP).toBeLessThan(65504);
    expect(HDR_CAP).toBeGreaterThan(30000);
  });
  it('the shader\'s own sum is the same one: by comparisons a value that is no number fails, with the same cap', () => {
    expect(HDR_SAFE_GLSL).toContain(HDR_CAP.toFixed(1));
    expect(HDR_SAFE_GLSL).toMatch(/float hdrSafe\(float v\)/);
    expect(HDR_SAFE_GLSL).toMatch(/vec3 hdrSafe\(vec3 c\)/);
  });
  it('the bloom takes what it glows from through it: before the brightness of a pixel is weighed', () => {
    const f = guardHighPass(LuminosityHighPassShader.fragmentShader);
    expect(f.indexOf('float hdrSafe(float v)')).toBeGreaterThan(-1);
    expect(f.indexOf('float hdrSafe(float v)')).toBeLessThan(f.indexOf('void main()'));
    const safe = f.indexOf('texel.rgb = hdrSafe(texel.rgb);');
    expect(safe).toBeGreaterThan(f.indexOf('texture2D( tDiffuse, vUv )'));
    expect(safe).toBeLessThan(f.indexOf('luminance( texel.xyz )'));
  });
  it('the finished frame takes the scene through it too: before it is graded and tone-mapped', () => {
    const f = guardOutput(OutputShader.fragmentShader);
    expect(f.indexOf('float hdrSafe(float v)')).toBeLessThan(f.indexOf('void main()'));
    const read = f.indexOf('gl_FragColor = texture2D( tDiffuse, vUv );');
    const safe = f.indexOf('gl_FragColor.rgb = hdrSafe(gl_FragColor.rgb);');
    expect(read).toBeGreaterThan(-1);
    expect(safe).toBe(read + 'gl_FragColor = texture2D( tDiffuse, vUv );'.length + 1);
  });
  it('a shader it does not know is refused, never passed on unguarded: a newer three cannot drop it unseen', () => {
    expect(() => guardHighPass('void main() { gl_FragColor = vec4(1.0); }')).toThrow();
    expect(() => guardOutput('void main() { gl_FragColor = vec4(1.0); }')).toThrow();
  });
});
