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
  assert.match(apply, /gatherReflection\(in\.uv, in\.pos\.xy, c\.a \* FAR, c\.rgb, occ\)/);
  assert.doesNotMatch(apply, /auxB/);
  assert.match(gather, /F\.a\.y <= 0\.0/);
  assert.match(gather, /select\(7, 9, F\.a\.y > 1\.0\)/);
  assert.match(gather, /ign\(/);
  assert.match(gather, /streakRadius\(s\.b, k\) \* smoothstep\(0\.035, 0\.10, k\)/,
    'weak mirror receivers have a zero-length footprint; only wet mirrors stretch');
  assert.match(gather, /streakWeight\(/);
  assert.match(gather, /capReflection\(tap\.rgb\)/);
  // Each filtered colour fetch is paired with its four original depths before interpolation.
  assert.equal(gather.match(/textureLoad\(auxB,/g)?.length, 1);
  assert.equal(gather.match(/textureGather\(3, auxB,/g)?.length, 1);
  assert.equal(gather.match(/textureSampleLevel\(auxB,/g)?.length, 1);
  assert.match(gather, /i < count \/ 2/);
  assert.match(gather, /max\(max\(errors\.x, errors\.y\), max\(errors\.z, errors\.w\)\)/);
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
  const gather = body(fxShader, 'gatherReflection');
  assert.match(gather, /sum \/ max\(weights, 0\.000001\)/);
  assert.match(gather, /1\.0 - 0\.5 \* abs\(t\)/);
  // One local sample and a bilinear footprint at each stratum. A rejected corner
  // invalidates that whole colour sample, even if its interpolated depth agrees.
  const normalized = (mirror, depth, localDepth, footprints, phase) => {
    const weight = (kernel, error) => {
      const t = Math.min(1, error / (0.18 + 0.045 * depth));
      return mirror * kernel * (1 - t * t * (3 - 2 * t));
    };
    const weights = [weight(0.04, Math.abs(localDepth - depth)), ...footprints.map((ds, i) => {
      const t = 2 * (i + 0.5 + phase) / footprints.length - 1;
      return weight(1 - 0.5 * Math.abs(t), Math.max(...ds.map(d => Math.abs(d - depth))));
    })];
    const total = weights.reduce((a, b) => a + b, 0);
    return weights.map(w => w / Math.max(total, 0.000001));
  };
  for (const fetchBudget of [7, 9]) {
    const ds = Array.from({ length: (fetchBudget - 1) / 2 }, () => [8, 8.05, 8.01, 7.96]);
    ds[0] = [6, 10, 6, 10]; // The mean is the receiver depth; none of the donors match.
    for (const phase of [-0.02, 0, 0.02]) {
      const ws = normalized(0.18, 8, 8, ds, phase);
      assert.equal(ws[1], 0);
      assert.ok(Math.abs(ws.reduce((a, b) => a + b, 0) - 1) < 1e-12);
      assert.ok(normalized(0, 8, 8, ds, phase).every(w => w === 0));
      assert.ok(normalized(0.18, 18, 8, ds, phase).every(w => w === 0));
    }
  }
});

test('cross-streak AA requires a live streak and three compatible glossy receivers', () => {
  const gather = body(fxShader, 'gatherReflection');
  assert.match(gather, /!floorFacing \|\| !continuous[\s\S]*return local[\s\S]*crossStreak\(/);
  const cross = body(fxShader, 'crossStreak');
  // Ultra AO can make occ negative, including -3/7 where the SSR scale vanishes.
  assert.match(cross, /occ <= 0\.0[\s\S]*return resolved;[\s\S]*occ \/ mix\(/);
  assert.match(cross, /smoothstep\(0\.0, 0\.002, length\(resolved\)\)/);
  assert.match(cross, /vec2i\(1, 0\)/);
  assert.match(cross, /min\(glossyMirror\(left\), glossyMirror\(right\)\)/);
  assert.match(cross, /sum\.rgb \/ sum\.a/);
  const gloss = body(fxShader, 'glossyMirror');
  assert.match(gloss, /octDec\(s\.rg\)\.y/);
  assert.match(gloss, /smoothstep\(0\.035, 0\.10, s\.a \* s\.a\)/);
  assert.match(gloss, /1\.0 - smoothstep\(0\.06, 0\.18, s\.b\)/);
  assert.match(body(fxShader, 'reflectionTap'), /capReflection\(/);
});
