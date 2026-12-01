import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxShader, groundShader, skyShader, fxShader } from '../src/render/shaders.js';

test('the painted skyline is one function shared by the sky, mirrored sky and the reflection pass', () => {
  for (const s of [boxShader, groundShader, skyShader, fxShader]) assert.ok(s.includes('fn skyline('));
  assert.ok(skyShader.includes('col = skyline(dir, col, true);'), 'the sky pass paints it, with lit rooms');
  // Wet and glossy surfaces mirror it, and the reflection pass takes back exactly that sky.
  assert.ok(/fn mirroredSky\(dir: vec3f, pano: vec3f\) -> vec3f \{ return skyline\(/.test(boxShader));
  assert.ok(fxShader.includes('else { sky = skyline(R, sky, false); }'));
  assert.ok(boxShader.includes('else { sky = skyline(R, sky, false); }'));
  // Open sky above the highest crest pays only the elevation test; the Hub and annexes skip it.
  assert.ok(/if \(G\.world\.z > 0\.5 \|\| flat < 1\.0e-3 \|\| dir\.y \/ flat > SKYLINE_TAN\) \{ return over; \}/.test(skyShader));
});
