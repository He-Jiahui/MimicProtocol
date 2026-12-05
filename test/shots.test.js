import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { setup } from '../tools/shots-setup.mjs';
import { pngLuma } from '../tools/shots-luma.mjs';

for (const nested of [false, true]) {
  test(`capture setup keeps the ${nested ? 'nested' : 'direct'} canvas path visible and hides overlays`, () => {
    function element(id, parentElement) {
      const el = { id, parentElement, children: [], style: {} };
      parentElement?.children.push(el);
      return el;
    }
    const html = element('html'), body = element('body', html);
    const field = element('fieldTouchLayer', body), container = nested ? element('inner', field) : field;
    html.style.visibility = 'hidden';
    const gpu = element('gpu', container), hud = element('hud', body), controls = element('controls', container);
    const document = { body, getElementById: id => id === 'gpu' ? gpu : null };
    const raid = { player: {}, world: {} }, scene = { opts: {}, cam: {} };
    runInNewContext(setup({}), { document, window: { __game: { raid, scene } } });
    for (let el = gpu; el; el = el.parentElement) assert.notEqual(el.style.visibility, 'hidden', el.id);
    for (const el of [hud, controls]) assert.equal(el.style.visibility, 'hidden', el.id);
  });
}

test('PNG luma uses display RGB and nearest-rank percentiles, including all-black frames', () => {
  const pixels = new Uint8Array(400);
  assert.deepEqual(pngLuma(pixels), { mean: 0, p01: 0, p99: 0 });
  for (let i = 1; i < 99; i++) pixels.set([0, 255, 0, 255], 4 * i);
  pixels.fill(255, 396);
  assert.deepEqual(pngLuma(pixels), { mean: 180.91, p01: 0, p99: 182 });
});
