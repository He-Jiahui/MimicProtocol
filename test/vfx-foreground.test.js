import test from 'node:test';
import assert from 'node:assert/strict';
import { scores, readEdit } from '../src/vfx/library.js';
import { Transport } from '../src/vfx/transport.js';

// Both casts still draw their local geometry. Exercise both insertion orders
// so neither recency nor the old R/player bonus can decide lens ownership.
test('a finisher holds priority on contact but yields the lens after its optical tail',()=>{
  const max=scores.barrage, wall=scores['brute.wall'];
  for(const [mf,wf,winner] of [[max.wind,wall.wind,max], [max.end-5,wall.phases.Dissipation[0],wall]]) {
    for(const order of [[[max,mf],[wall,wf]],[[wall,wf],[max,mf]]]) {
      const t=new Transport();for(const [s,f] of order)t.start(s,{},s.wind,f);
      t.advance(.01/60);assert.equal(t.casts.length,2);assert.equal(t.focus.score.id,winner.id);
    }
  }
});

test('editor rejects unreachable contact, audio on a warning, and a last-frame cliff',()=>{
  const check=(base,mutate,reason)=>{const edit=structuredClone(base);mutate(edit);assert.throws(()=>readEdit(base,edit),reason);};
  check(scores.burstRifle,s=>s.tracks.find(t=>t.channel==='flash').offset=1,/start on contact/);
  check(scores.burstRifle,s=>s.tracks.find(t=>t.channel==='radial'&&t.phase==='Dissipation').offset++,/decay continuously/);
  check(scores['regent.draft'],s=>s.tracks[0].cue='boss',/cue must match/);
  check(scores.burstRifle,s=>{const t=s.tracks.find(t=>t.channel==='dust');t.keys.splice(-1,0,[t.length-1,.9]);},/rest before cutoff/);
});
