import test from 'node:test';
import assert from 'node:assert/strict';
import { storm, thunderDelay } from '../src/render/weather.js';
import { AudioSys } from '../src/ui/audio.js';

const look = {rain: .6, dry: false};
// An event remains identifiable between pulses and until thunder is due.
function events(seed, share) {
  const events = new Map();
  for (let t=0;t<1800;t+=.25) {
    const e=storm(t,seed,look,share,false,false);
    if (e.thunderAt !== null) events.set(e.thunderAt,e);
  }
  return [...events.values()];
}
const onset = e => e.thunderAt - thunderDelay(e.dist);

test('U6-1: a raid has a reproducible refractory storm schedule, thinned by weather',()=>{
  const full=events(3,1);
  assert.deepEqual(events(3,1),full); assert.notDeepEqual(events(4,1),full);
  let intervals=0,elapsed=0,half=0;
  for(let seed=1;seed<=20;seed++) {
    const all=events(seed,1), rare=events(seed,.5); half+=rare.length;
    assert.ok(rare.every(e=>all.some(f=>f.thunderAt===e.thunderAt)));
    assert.ok(onset(all[0])>=20); intervals+=all.length-1; elapsed+=onset(all.at(-1))-onset(all[0]);
    for(let i=1;i<all.length;i++) assert.ok(onset(all[i])-onset(all[i-1])>=45);
  }
  assert.ok(elapsed/intervals>65 && elapsed/intervals<75); assert.ok(half/intervals>.4 && half/intervals<.6);
  const t=onset(full[0])+.05;
  assert.ok(storm(t,3,look,1,false,false).env>0);
  for(const [l,w,s,c] of [[look,1,true,false],[look,1,false,true],[{...look,dry:true},1],[{rain:.599},1],[look,0]]) {
    const e=storm(t,3,l,w,s,c);assert.equal(e.env,0);assert.equal(e.thunderAt,null);
  }
});

test('U6-3: thunder distance, bearing and shelter follow the same strike',()=>{
  const strikes=events(7,1).sort((a,b)=>a.dist-b.dist);
  let prev=0;
  for (const e of strikes) {
    assert.ok(Math.abs(e.bearing)<=50*Math.PI/180 && e.dist>3600 && e.dist<=7200);
    const delay=thunderDelay(e.dist);assert.ok(delay>=.4 && delay<=3 && delay>prev);prev=delay;
  }
  const calls=[],a=new AudioSys();a.ctx={state:'running'};
  a.noise=(...args)=>calls.push(args);a.tone=()=>{};
  a.thunder(strikes[0].dist,0);a.thunder(strikes[0].dist,1);a.thunder(strikes.at(-1).dist,0);
  assert.ok(calls[1][1]<calls[0][1] && calls[1][2]<calls[0][2] && calls[2][1]<calls[0][1]);
});

test('U6-4: each event has two or three distinct, sufficiently spaced peaks',()=>{
  const counts=new Set();
  for(const e of events(8,1)) {
    const peaks=[],start=onset(e);let before=0,last=0;
    for(let i=0;i<360;i++) {
      const v=storm(start+i/240,8,look,1,false,false).env;
      assert.ok(v>=0 && v<=1);if(last>before && last>=v) peaks.push((i-1)/240);
      before=last;last=v;
    }
    assert.ok(peaks.length===2 || peaks.length===3);counts.add(peaks.length);
    for(let i=1;i<peaks.length;i++) assert.ok(peaks[i]-peaks[i-1]>=1/3);
  }
  assert.equal(counts.size,2);
});

test('U6-3: one rumble per seen flash, cancelled by suppression or a new raid',()=>{
  const a=new AudioSys(), raid={time:0}, calls=[];
  a.thunder=(...args)=>calls.push(args);
  const e=events(3,1)[0], start=onset(e), peak=storm(start+.05,3,look,1,false,false);
  const arm=()=>{raid.time=start+.05;a.stormFrame(raid,peak,false);raid.time=e.thunderAt;};
  arm();a.stormFrame(raid,null,true);a.stormFrame(raid,e,true);
  arm();a.stormFrame({...raid},e,true);assert.equal(calls.length,0);
  arm();a.stormFrame(raid,e,true);a.stormFrame(raid,e,false);
  assert.deepEqual(calls,[[e.dist,1]]);
});
