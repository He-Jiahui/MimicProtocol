import test from 'node:test';
import assert from 'node:assert/strict';
import { applyUiScale, uiScale } from '../src/ui/ui-scale.js';

test('viewport-to-layer coordinates use the rendered zoom and preserve the saved preference', () => {
  const style = new Map();
  const root = {style: {setProperty: (key, value) => style.set(key, value), getPropertyValue: key => style.get(key)}};
  const hud = {};
  let zoom = '1.25';
  const doc = {documentElement: root, getElementById: () => hud,
    defaultView: {getComputedStyle(el) { assert.equal(el, hud); return {zoom}; }}};
  assert.equal(applyUiScale(root, 1.5), 1.5);
  assert.equal(uiScale(doc), 1.25);
  zoom = '1.5';
  assert.equal(uiScale(doc), 1.5);
  assert.equal(uiScale({documentElement: root}), 1.5);
});
