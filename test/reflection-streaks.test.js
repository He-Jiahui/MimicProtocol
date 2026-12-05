import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bloomShader, fxShader } from '../src/render/shaders.js';

function body(shader, name) {
  const at = shader.indexOf(`fn ${name}(`);
  assert.notEqual(at, -1, name);
  return shader.slice(at, shader.indexOf('\n}', at) + 2);
}

test('the apply and debug views use one bounded, depth-aware reflection gather', () => {
  const apply = body(fxShader, 'fsApply'), gather = body(fxShader, 'gatherReflection');
  assert.match(apply, /gatherReflection\(in\.uv, in\.pos\.xy, c\.a \* FAR\)/);
  assert.doesNotMatch(apply, /auxB/);
  assert.match(gather, /F\.a\.y <= 0\.0/);
  assert.match(gather, /select\(7, 9, F\.a\.y > 1\.0\)/);
  assert.match(gather, /ign\(/);
  assert.match(gather, /streakRadius\(/);
  assert.match(gather, /streakWeight\(/);
  assert.match(gather, /capReflection\(tap\.rgb\)/);
  // Interpolating the depth together with RGB would admit the colour of an occluder.
  assert.equal(gather.match(/textureLoad\(auxB,/g)?.length, 1);
  assert.doesNotMatch(fxShader, /textureSample\w*\(auxB,/);
  assert.match(body(fxShader, 'capReflection'), /dot\(abs\(c\)/);
});

test('the trace blurs hit colour vertically with bounded radiance and hit-depth rejection', () => {
  const ssr = body(fxShader, 'fsSSR');
  assert.doesNotMatch(ssr, /vec2f\(-?ts\.x,\s*-?ts\.y\)/);
  assert.match(ssr, /streakRadius\(rough, k\)/);
  assert.match(ssr, /huv \+ vec2f\(0\.0,/);
  assert.match(ssr, /streakWeight\(/);
  assert.match(ssr, /capReflection\(/);
});

test('only the first bloom mip uses a normalized four-sample Karis average', () => {
  assert.match(body(bloomShader, 'karisTap'), /1\.0 \/ \(1\.0 \+ dot\(c,/);
  const pre = body(bloomShader, 'fsPrefilter');
  assert.equal(pre.match(/karisTap\(/g)?.length, 4);
  assert.match(pre, /sum\.rgb \/ sum\.a/);
  assert.match(body(bloomShader, 'fsDown'), /box4\(/);
});

test('normalized streak weights preserve a flat field and reject dry receivers and depth breaks', () => {
  const wgsl = body(fxShader, 'streakWeight');
  assert.match(wgsl, /mirror \* kernel \* \(1\.0 - smoothstep\(0\.0, tolerance, abs\(tapDepth - depth\)\)\)/);
  // JS mirror of the shader's compact depth kernel, including the empty-gather case.
  const normalized = (k, depth, tolerance, depths) => {
    const weights = depths.map((d, i) => {
      const t = Math.min(1, Math.abs(d - depth) / tolerance);
      return k * (1 - Math.abs(2 * i / (depths.length - 1) - 1) * 0.5) * (1 - t*t*(3 - 2*t));
    });
    const total = weights.reduce((a, b) => a + b, 0);
    return weights.map(w => total ? w / total : 0);
  };
  for (const n of [7, 9]) {
    const ds = Array.from({length:n}, (_,i) => i === 0 ? 4 : 8+i/50);
    const ws = normalized(0.18, 8, 0.5, ds);
    assert.equal(ws[0], 0);
    assert.ok(Math.abs(ws.reduce((a,b) => a+b, 0) - 1) < 1e-12);
    assert.ok(normalized(0, 8, 0.5, ds).every(w => w === 0));
    assert.ok(normalized(0.18, 18, 0.5, ds).every(w => w === 0));
  }
});
