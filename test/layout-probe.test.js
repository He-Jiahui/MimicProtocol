import test from 'node:test';
import assert from 'node:assert/strict';
import { unionArea } from '../tools/layout-probe.js';

test('HUD coverage counts nesting and partial overlap once, without charging transparent gaps', () => {
  const area = (...boxes) => unionArea(boxes.map(([left,top,right,bottom])=>({left,top,right,bottom})));
  assert.equal(area(),0);
  assert.equal(area([0,0,4,4],[1,1,3,3],[2,2,6,6],[10,10,11,11]),29);
});
