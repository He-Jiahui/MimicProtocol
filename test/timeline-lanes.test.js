import test from 'node:test';
import assert from 'node:assert/strict';
import { scores } from '../src/vfx/library.js';
import { startOf } from '../src/vfx/score.js';
import { frameToPixel, pixelToFrame, dragWindow } from '../src/ui/timeline-lanes.js';

for (const width of [120,400,1200]) test(`whole frames round-trip on a ${width}px lane`, () => {
  for (const {end} of Object.values(scores)) {
    for (let f=0; f<=end; f++) assert.equal(pixelToFrame(frameToPixel(f,end,width),end,width),f);
    for (let x=0; x<=width; x++) {
      const f=pixelToFrame(x,end,width), pixel=frameToPixel(f,end,width);
      assert.ok(Math.abs(pixel-x)<=width/end/2+1e-10);
      assert.equal(pixelToFrame(pixel,end,width),f);
    }
  }
});
const s=scores.barrage, packets=s.tracks.map((c,i)=>c.phase==='Dissipation' && c.channel==='body'?i:-1).filter(i=>i>=0);
test('moving or trimming past a phase edge stops at the edge', () => {
  const i=packets.at(-1), c=s.tracks[i], end=s.phases.Dissipation[1];
  assert.deepEqual(dragWindow(s,i,'move',999),{start:end-c.length,end});
  assert.deepEqual(dragWindow(s,i,'end',999),{start:startOf(s,c),end});
  const first=packets[0], start=s.phases.Dissipation[0];
  assert.deepEqual(dragWindow(s,first,'move',-999),{start,end:start+s.tracks[first].length});
});
test('a move or either trim cannot cross a same-channel neighbour', () => {
  const [prev,i,next]=packets, c=s.tracks[i], start=startOf(s,c), end=start+c.length;
  const left=startOf(s,s.tracks[prev])+s.tracks[prev].length, right=startOf(s,s.tracks[next]);
  assert.deepEqual(dragWindow(s,i,'move',-999),{start:left,end:left+c.length});
  assert.deepEqual(dragWindow(s,i,'move',999),{start:right-c.length,end:right});
  assert.deepEqual(dragWindow(s,i,'start',-999),{start:left,end});
  assert.deepEqual(dragWindow(s,i,'end',999),{start,end:right});
  assert.deepEqual(dragWindow(s,i,'start',999),{start:end-1,end});
});
