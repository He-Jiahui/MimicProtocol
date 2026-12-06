import test from 'node:test';
import assert from 'node:assert/strict';
import { compositeShader } from '../src/render/shaders.js';

const fragment = compositeShader.slice(compositeShader.indexOf('@fragment')).replace(/\s+/g, ' ');

test('U7-1: fade grain in the dark, then encode once and dither display RGB', () => {
  assert.ok(fragment.includes('let grainLuma = dot(col, vec3f(0.2126, 0.7152, 0.0722));'));
  assert.ok(fragment.includes([
    'col += (g - 0.5) * 0.014 * smoothstep(0.0, 0.18, grainLuma);',
    'let encoded = pow(max(col, vec3f(0.0)), vec3f(1.0 / 2.2));',
    'return vec4f(encoded + displayDither(vec2u(in.pos.xy)), 1.0);',
  ].join(' ')));
  assert.equal(fragment.match(/\bpow\(/g)?.length, 1);
});

test('U7-1: triangular dither stays within 1.5 display codes for every input', () => {
  assert.ok(compositeShader.includes('return (f32(h & 65535u) - f32(h >> 16u)) / (65536.0 * 255.0);'));
  // Every pair of 16-bit halves reduces to one of these differences, exactly in f32.
  // A difference d occurs in 65536 - |d| pairs, giving a symmetric triangular PDF.
  let peak = 0;
  for (let d = -65535; d <= 65535; d++) {
    const noise = Math.fround(d / (65536 * 255));
    assert.ok(Math.abs(noise) <= 1.5 / 255);
    peak = Math.max(peak, Math.abs(noise));
  }
  assert.ok(peak * 255 > 0.99 && peak * 255 <= 1);
});
