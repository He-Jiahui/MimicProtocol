// Check the source package's central third as well as the design shelf's wider 40% mask.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { unionArea } from '../layout-probe.js';
const root = new URL('../../skills/game-design/practice/x-content-fix-1/', import.meta.url);
for (const [name, count, ceiling] of [['settled',36,21.18], ['stress',21,25], ['extra',18,25]]) {
  const rows = JSON.parse(await readFile(new URL(`${name}.json`,root)));
  assert.equal(rows.length,count);
  for (const r of rows) {
    const tag = `${r.mode} ${r.w}×${r.h} ${r.scale}`;
    const coverage = +(100*unionArea(r.rects)/(r.w*r.h)).toFixed(2);
    assert.equal(coverage,r.coverage,tag); assert.ok(coverage<=ceiling,`${tag}: ${coverage}%`);
    assert.deepEqual([...r.collisions,...r.offscreen,...r.overlaps],[],tag);
    for (const b of r.rects) assert.ok(b.right<=.3*r.w || b.left>=.7*r.w || b.bottom<=.3*r.h || b.top>=.7*r.h,`${tag}: ${b.id} enters aim area`);
    assert.ok(r.targets.every(t=>t.hit),`${tag}: occluded control`);
  }
  console.log(`${name}: ${rows.length} rows, ${Math.min(...rows.map(r=>r.coverage))}–${Math.max(...rows.map(r=>r.coverage))}%, both centers clear`);
}
