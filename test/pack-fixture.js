import assert from 'node:assert/strict';
import { occupancy } from '../src/sim/pack.js';

// Fill the remaining grid cells and quick slots with single-cell cargo.
export function fillCargo(raid, makeItem) {
  const { pack, inv } = raid.player;
  const cells = occupancy(pack, inv).reduce((free, used) => free + 1 - used, 0);
  const count = cells + raid.quickSlots().filter(slot => !slot).length;
  return Array.from({ length: count }, (_, i) => {
    const item = makeItem(i);
    assert.ok(raid.addInv(item));
    return item;
  });
}
