import test from 'node:test';
import assert from 'node:assert/strict';
import { LANTERN, keyLightFrame } from '../src/render/scene.js';

// Where a world point lands in the shadow map, in texels.
const texelOf = (lvp, p, size) => [0, 1].map((r) => ((lvp[r] * p[0] + lvp[4 + r] * p[1] + lvp[8 + r] * p[2] + lvp[12 + r]) * 0.5 + 0.5) * size);

test('the shadow square follows the focus in whole texels, so the texel grid stays on the world', () => {
  const m = () => new Float32Array(16), size = 2048;
  for (const ext of [14, 70, 95]) {
    const P = [233.4, 6.2, 141.7];
    let first = null;
    for (let i = 0; i < 24; i++) {
      // The operator walks a diagonal in small, uneven steps.
      const fx = 230 + i * 0.37, fz = 150 - i * 0.29;
      const lvp = keyLightFrame(m(), m(), m(), fx, fz, ext, size);
      const t = texelOf(lvp, P, size), frac = t.map((v) => v - Math.floor(v));
      if (!first) { first = frac; continue; }
      for (let k = 0; k < 2; k++) {
        const d = Math.abs(frac[k] - first[k]);
        assert.ok(Math.min(d, 1 - d) < 0.02, `ext ${ext} step ${i} axis ${k}: ${frac[k]} vs ${first[k]}`);
      }
      // The focus stays within one texel of the middle of the square.
      const c = texelOf(lvp, [fx, 0, fz], size);
      assert.ok(Math.abs(c[0] - size / 2) <= 1 && Math.abs(c[1] - size / 2) <= 1);
    }
  }
});

test('the Lantern stays high in the north and is a unit direction', () => {
  assert.ok(Math.abs(Math.hypot(...LANTERN) - 1) < 1e-12);
  assert.ok(LANTERN[1] > 0.6 && LANTERN[2] < -0.5);
});
