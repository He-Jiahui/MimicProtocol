import test from 'node:test';
import assert from 'node:assert/strict';
import {scores,pickupFrames} from '../src/vfx/library.js';
import {sample,startOf} from '../src/vfx/score.js';
import {lensLoad} from '../src/vfx/transport.js';
import {measure,orderChecks} from '../skills/game-design/practice/x-esc-vfx-1/rank-matrix.mjs';
import {LiveScores} from '../src/ui/live-scores.js';
import {Raid} from '../src/sim/raid.js';
import {generateWorld} from '../src/sim/world.js';
import {startBoss} from '../src/sim/boss.js';

const all=Object.values(scores);
const caps={ 'matron.swing':6.8,'matron.slam':6.5,'matron.cyst':5.6,'matron.roar':4.9,'regent.slam':6.4,'regent.roar':4.7,offsetBreak:3.6 };
test('P12: cut the named lower events without increasing any existing phase peak',()=>{
  for(const [id,parentPx] of Object.entries(caps)){
    const {peak,loadMs}=measure(scores[id]);assert.ok(peak<parentPx/7 && peak<=1.2 && loadMs<=60,id);
    if(id==='offsetBreak') assert.ok(peak<=.8 && loadMs<=50,id);
  }
  for(const [id,px] of Object.entries({'matron.transition':5.4,'matron.frenzy':5.65,'regent.transition':5.2,'regent.gale':5.95})){
    assert.equal(scores[id].rank,4,id);assert.equal(measure(scores[id]).peak,px/7,id);
  }
  assert.deepEqual(orderChecks(all.map(measure)).filter(r=>!r.peak || !r.loadMs),[]);
});

test('VL-5: every score rests exactly by its rank deadline',()=>{
  assert.deepEqual(all.map(measure).filter(r=>r.rest>r.cap || r.atCap!==0).map(r=>[r.id,r.rest,r.cap]),[]);
});
test('P12: Plague Burst loses three quarters of a frame of its parent recovery',()=>{
  assert.equal(measure(scores.plagueBurst).rest,11.25);
});
test('P12: rank four has one declining lens accent that rests between +18 and +30',()=>{
  for(const s of all.filter(s=>s.rank===4)){
    const release=s.phases.Impact[1], {rest}=measure(s);assert.ok(rest>=18 && rest<=30,`${s.id}: +${rest}`);
    let previous=Infinity;
    for(let f=0; f<rest; f+=.25){const load=lensLoad(sample(s,release+f).channels);assert.ok(load>0 && load<=previous,`${s.id} +${f}`);previous=load;}
  }
});

test('VL-8: Barrage and Shearwake close with local smoke and a settling pose after a lens-free sustain',()=>{
  for(const [id,seconds] of [['barrage',4],['shearwake',5]]){
    const s=scores[id],release=s.phases.Impact[1],finish=s.wind-pickupFrames(s)+seconds*60;
    assert.ok(lensLoad(sample(s,release).channels)>0 && sample(s,s.wind).channels.body>0,id);
    const dust=s.tracks.filter(t=>t.channel==='dust').at(-1),start=startOf(s,dust);
    assert.ok(start>=finish-12 && start<finish,`${id}: end beat on the channel's final 200 ms`);
    assert.ok(sample(s,start).channels.dust>0 && Math.abs(sample(s,start).channels.animation)>0,id);
    assert.equal(s.tracks.filter(t=>t.channel==='hit').length,1,id);
    for(let f=release+12;f<=s.end;f+=.25) assert.equal(lensLoad(sample(s,f).channels),0,`${id} at ${f}`);
  }
});

const world=generateWorld(7,{annex:true});
const field=()=>new Raid({world,mode:'sandbox',seed:1});
const liveField=()=>{const r=field(),l=new LiveScores();l.bind(r);return {r,l};};
function draw(l,r,native){
  const scene={build(){return this.scoreView?.casts.map(c=>c.score.id)??[];}};let picture;
  l.draw(scene,{render:value=>picture=value},r,{},1/60,1,{play:cue=>native.push(cue)});return picture;
}
test('P14: both bosses keep their native victory; the first draft frame clears every score and never replays it',()=>{
  const defeat=scores['boss.defeat'];assert.equal(defeat?.rank,4);
  for(const [encounter,kind] of [['works','matron'],['finial','regent']]){
    const {r,l}=liveField(),p=r.player; startBoss(r,encounter,{x:p.x,z:p.z+6,r:12});
    const boss=r.boss.e;Object.assign(boss,{x:p.x,z:p.z+2});r.events.length=0;r.killEnemy(boss);
    assert.equal(l.transport.casts.filter(c=>c.score===defeat).length,1,kind);
    for(const s of all.filter(s=>s.id.startsWith(kind+'.'))) {
      const top=measure(defeat), other=measure(s);assert.ok(top.peak>other.peak && top.loadMs>other.loadMs,s.id);
    }
    for(const name of ['killbig','win']){const events=r.events.filter(e=>e.t==='sfx' && e.name===name);assert.equal(events.length,1);assert.ok(!l.claimed.has(events[0]));}
    assert.ok(r.events.some(e=>e.t==='banner'));
    const heard=[];
    if(encounter==='works'){
      assert.ok(r.choice);for(let f=0;f<18;f++) assert.deepEqual(draw(l,r,heard),[]);
      assert.equal(l.transport.focus,null);r.pickChoice(0);assert.ok(!draw(l,r,heard).includes('boss.defeat'));
    }else{assert.ok(!r.choice);assert.ok(draw(l,r,heard).includes('boss.defeat'));}
    assert.ok(!heard.includes('killbig') && !heard.includes('win'));
  }
});
test('P14: elite defeat is separate from a large body and its delayed affix; only a lethal fall starts operator.fall',()=>{
  for(const elite of [false,true]){
    const {r,l}=liveField(),p=r.player,e=r.spawnEnemy('brute',p.x+1,p.z);if(elite)e.elite=['blazing'];
    r.killEnemy(e);r.killEnemy(e);
    const casts=l.transport.casts.filter(c=>c.score.id==='elite.defeat');assert.equal(casts.length,Number(elite));
    if(elite){assert.equal(casts[0].rank,3);assert.notEqual(casts[0].score,scores['elite.death']);}
  }
  for(const [outcome,ending,want] of [['dead',{kind:'enemy'},1],['dead','abandon',0],['extracted',null,0],['curfew',null,0]]){
    const {r,l}=liveField();r.finish(outcome,ending);const falls=l.transport.casts.filter(c=>c.score.id==='operator.fall');
    assert.equal(falls.length,want,outcome);if(want){assert.equal(falls[0].rank,4);const heard=[];draw(l,r,heard);assert.ok(!heard.includes('lose'));}
  }
});

test('cover preserves a pending native contact voice, including one already drained before the draft',()=>{
  for(const drained of [false,true]){
    const {r,l}=liveField(),p=r.player;
    const event=r.sfx('slash',p.x,p.z);
    r.onPresentation('threeStrike',p,p,null,[event]);assert.ok(l.claimed.has(event));
    if(drained) r.events.length=0;
    r.offerChoice('Boss Cache',['sample'],()=>{});
    const next=r.sfx('rail',p.x,p.z);r.onPresentation('piercingLine',p,p,null,[next]);
    assert.ok(!l.claimed.has(next),'a cast submitted under cover leaves the native voice alone');
    const heard=[];draw(l,r,heard);draw(l,r,heard);
    assert.equal(heard.filter(c=>c==='slash').length,Number(drained));
    if(!drained) assert.ok(!l.claimed.has(event));
    r.pickChoice(0);draw(l,r,heard);assert.equal(heard.filter(c=>c==='slash').length,Number(drained));
  }
});
