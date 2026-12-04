import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { scores } from '../src/vfx/library.js';
import { sample } from '../src/vfx/score.js';
import { warnedPlayers } from '../src/vfx/warned.js';
import { createPreview, defaultPreviewMode } from '../src/ui/vfx-timeline.js';
import { LiveScores } from '../src/ui/live-scores.js';

function playback(score,mode,from=0,loop='off') {
  const preview=createPreview(score,mode,loop,from), cues=[];
  return {cues,step(frames,speed=1) {
    preview.advance(frames/60,speed,c=>cues.push(c)); return preview.frame;
  }};
}

function contact(score,mode,frames,from=0,speed=1) {
  const p=playback(score,mode,from);
  assert.ok(p.step(frames/2,speed)<score.wind);
  assert.deepEqual(p.cues,[]);
  assert.equal(p.step(frames/2,speed),score.wind);
  assert.deepEqual(p.cues,speed===1 ? [score.sound] : []);
}

test('warned player ids match literal simulation warnings; Offset Break and every template B default to Warned',()=>{
  const dir=new URL('../src/sim/',import.meta.url), ids=new Set();
  for(const f of readdirSync(dir).filter(f=>f.endsWith('.js'))) {
    for(const [,id] of readFileSync(new URL(f,dir),'utf8').matchAll(/onVfxWarning\?\.\('([^']+)'/g)) {
      if(scores[id].template==='A') ids.add(id);
    }
  }
  assert.deepEqual(warnedPlayers,[...ids].sort());
  assert.equal(defaultPreviewMode(scores.offsetBreak),'warned');
  for(const s of Object.values(scores)) assert.equal(defaultPreviewMode(s),s.template==='B' || ids.has(s.id) ? 'warned' : 'live',s.id);
});

test('Barrage contacts at 16f Authored and 1f Live on this parent; the 4f fallback uses the same preview',()=>{
  const s=scores.barrage;
  contact(s,'authored',16); contact(s,'live',1);
  const fallback={...s}; delete fallback.livePickup;
  contact(fallback,'live',4);
});

test('Warned samples fractional Anticipation like live windups, then starts the cast at wind - 1',()=>{
  const s=scores.offsetBreak, p=playback(s,'warned');
  const actor={x:0,z:0,fy:0}, area={...actor,life:s.wind/60,t:0};
  const raid={player:actor,areas:[area],enemies:[]};
  const live=new LiveScores(); live.bind(raid); raid.onVfxWarning(s.id,actor,area);
  for(const frames of [0,3.5,s.wind-3.75]) {
    area.t+=frames/60;
    const [warning]=live.windups(raid);
    assert.ok(Math.abs(warning.state.frame-p.step(frames))<1e-9);
    assert.equal(warning.state.phase,'Anticipation');
  }
  assert.equal(p.step(.25),s.wind-1);
  assert.deepEqual(p.cues,[]);
  assert.equal(p.step(4/s.wind),s.wind);
  assert.deepEqual(p.cues,[s.sound]);
});

test('from wind - 1: walker.slash takes 1f, Marker Grenade takes 0.125f shipped and 0.5f with fallback pickup',()=>{
  for(const [s,frames] of [[scores['walker.slash'],1],[scores.markerGrenade,.125]]) {
    const p=playback(s,'warned');
    assert.equal(p.step(s.wind),s.wind-1);
    assert.ok(p.step(frames/2)<s.wind); assert.deepEqual(p.cues,[]);
    assert.equal(p.step(frames/2),s.wind); assert.deepEqual(p.cues,[s.sound]);
  }
  const fallback={...scores.markerGrenade}; delete fallback.livePickup;
  contact(fallback,'live',.5,fallback.wind-1);
});

test('half and quarter speed multiply wall time by two and four, mute crossed cues and leave the score intact',()=>{
  const s=scores.barrage, before=JSON.stringify(s);
  for(const speed of [1,.5,.25]) contact(s,'live',1/speed,0,speed);
  assert.equal(JSON.stringify(s),before);
});

test('loop all carries spare time into the next warned cast; no loop stops at rest',()=>{
  const s=scores['walker.slash'], duration=s.end+1;
  const all=playback(s,'warned',0,'all'), once=playback(s,'warned');
  assert.ok(Math.abs(all.step(2*duration+1.25)-1.25)<1e-9); assert.deepEqual(all.cues,[s.sound,s.sound]);
  assert.equal(once.step(2*duration+1.25),s.end); assert.deepEqual(once.cues,[s.sound]);
});

test('phase loops exclude the next phase cue and replay the current phase cue once per lap',()=>{
  const s=scores.barrage, prep=playback(s,'live',0,'phase');
  assert.equal(prep.step(7.5),8); assert.deepEqual(prep.cues,[]);
  const impact=playback(s,'live',s.wind+1,'phase');
  const f=impact.step(8.5);
  assert.equal(sample(s,f).phase,'Impact'); assert.equal(f,16.5);
  assert.deepEqual(impact.cues,[s.sound,s.sound,s.sound]);
});


test('a no-loop tick within roundoff of the last frame still comes to rest on the next tick',()=>{
  const s=scores.barrage, p=playback(s,'authored');
  assert.ok(p.step(s.end-5e-8)<s.end);
  assert.equal(p.step(1),s.end);
});
