import test from 'node:test';
import assert from 'node:assert/strict';
import { scores, readEdit } from '../src/vfx/library.js';
import { compose, sample, validate } from '../src/vfx/score.js';
import { Transport } from '../src/vfx/transport.js';
import { drawScore } from '../src/render/score-effects.js';
import { SKILL_KITS } from '../src/sim/skill-data.js';
import { monsterKinds } from '../src/sim/bestiary.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { castSkill } from '../src/sim/skills.js';
import { LiveScores } from '../src/ui/live-scores.js';
import { CAST } from '../src/render/cast-shapes.js';

const laser=scores.piercingLine, world=generateWorld(131,{annex:true});
const clone=structuredClone;
test('every live kit button and bestiary body has a serializable, validated score',()=>{
  for(const kit of Object.values(SKILL_KITS)) for(const {behavior,key} of kit){
    const s=scores[behavior]; assert.equal(s.template,'A'); assert.equal(s.max,key==='R');
    assert.equal(!!s.local,key==='M1');
    assert.ok(new Set(s.tracks.map(t=>t.channel)).size >= (s.local?5:8));
  }
  for(const kind of monsterKinds) assert.ok(Object.values(scores).some(s=>s.template==='B' && s.actor===kind),kind);
  for(const s of Object.values(scores)) validate(JSON.parse(JSON.stringify(s)));
});

test('authoring rejects phase leaks, invalid keys, linear residue and displaced markers',()=>{
  for(const mutate of [s=>s.tracks[0].length=s.end, s=>s.tracks[0].keys[0][1]=NaN, s=>s.tracks.find(t=>t.channel==='dust').easing='linear',
    s=>s.markers.impact++, s=>s.tracks.find(t=>t.channel==='dust').trigger='open']){
    const s=clone(scores.barrage); mutate(s); assert.throws(()=>validate(s));
  }
});

test('both editor recipes and saved score edits exclude screen filters and world holds, even at zero gain',()=>{
  for(const base of [scores.barrage,scores['mite.pounce']]) {
    const draft=compose({...base,wind:24,tail:40});
    const forbidden=['GlobalTimeScale','flash','negativeLines','radial','color','blur','distortion','vignette','zoom','invert','concentrationLines','flashHold'];
    assert.ok(draft.tracks.every(t=>!forbidden.includes(t.channel)));
    for(const channel of forbidden) {
      const edit=clone(base);
      edit.tracks.push({phase:'Impact',channel,trigger:'impact',offset:0,length:1,easing:'step',keys:[[0,0],[1,0]]});
      assert.throws(()=>readEdit(base,edit),/unknown channel/,channel);
    }
  }
});

test('Barrage keeps its three-frame contact pose as its world clock advances, then releases into its authored shake',()=>{
  const s=scores.barrage,hit=s.markers.impact;
  for(let f=0;f<3;f++){const a=sample(s,hit+f);assert.equal(a.visual,hit+f);assert.equal(a.channels.body,1);assert.equal(a.channels.glint,f===0?.97:undefined);}
  assert.equal(sample(s,hit+3).channels.shake,5.3);
  assert.ok(Math.abs(sample(s,hit+5.2).channels.shake-5.3/Math.E)<1e-8);
  assert.equal(sample(s,hit+15).channels.shake,undefined);
});

test('a late render delivers each contact once and advances overlapping casts for the full interval, including across pause',()=>{
  const t=new Transport(), sounds=[];t.start(laser,{});t.advance(10/60);t.start(scores['mite.pounce'],{});
  t.advance(3/60,c=>sounds.push(c));assert.deepEqual(t.casts.map(c=>c.frame),[13,3]);assert.deepEqual(sounds,['dive']);
  t.advance(0);assert.deepEqual(t.casts.map(c=>c.frame),[13,3]);
  t.advance(.5/60,c=>sounds.push(c));assert.deepEqual(t.casts.map(c=>c.frame),[13.5,3.5]);
  t.advance(30/60,c=>sounds.push(c));assert.deepEqual(sounds,['dive','rail']);
});

function geometry(score,frame,extra={}) {
  const calls=[]; const s={by:0,gy:()=>0};for(const method of ['sprite','ring','glow','streak','box'])s[method]=(...args)=>calls.push([method,...args]);
  drawScore(s,{score,state:sample(score,frame),anchor:{x:2,z:3,fy:.8,face:.3,...extra}});assert.equal(s.by,0);return calls;
}
test('all attack bodies have geometry on their impact frame; a reverse seek reconstructs the same residual',()=>{
  for(const s of Object.values(scores)){
    const hit=s.markers.impact;
    const isolated={...s,tracks:s.tracks.filter(tr=>tr.channel==='body')};
    const body=geometry(isolated,hit);assert.ok(body.length,s.id);
    const f=s.phases.Dissipation[0]+3, tail=geometry(s,f);geometry(s,s.end);assert.deepEqual(geometry(s,f),tail);
    for(const [, ...args] of [...body,...tail])assert.ok(args.flat().every(Number.isFinite),s.id);
  }
});

test('live accepted Piercing Line uses the real traced segments; a rejected Latchcut is silent',()=>{
  const r=new Raid({world,mode:'range',classId:'rifleman'}), p=r.player, live=new LiveScores();live.bind(r);
  const input={aimX:p.x+12,aimZ:p.z};castSkill(r,'m2',input);
  const [cast]=live.transport.casts, beams=r.events.filter(e=>e.cast==='laser');assert.equal(cast.score.id,'piercingLine');assert.deepEqual(cast.anchor.segments,beams);
  const rows=geometry(laser,laser.wind,cast.anchor);assert.ok(rows.some(r=>r[0]==='streak' && r[4]===beams.at(-1).x2 && r.at(-1)===CAST.flux));
  const blade=new Raid({world,mode:'range',classId:'blade'});live.bind(blade);assert.equal(castSkill(blade,'m2',input),false);assert.equal(live.transport.casts.length,0);assert.equal(r.onPresentation,null);
});

test('cancelled boss warnings never submit a release; a real marked blast uses the target floor',()=>{
  const r=new Raid({world,mode:'range'}),p=r.player,l=new LiveScores();l.bind(r);
  const B=r.boss={active:true,roof:true,e:{x:p.x-5,z:p.z}};
  const blast=cancel=>r.enemyBlast(p.x+3,p.z,2,.5,0,undefined,{src:B.e,encounter:B,source:'Downdraft',cancel});
  blast(()=>true).end();assert.equal(l.transport.casts.length,0);blast(()=>false).end();
  assert.equal(l.transport.casts[0].score.id,'regent.draft');assert.equal(l.transport.casts[0].anchor.x,p.x+3);
});

test('live warnings borrow the last three prep frames; the release uses the marker only after commit',()=>{
  const r=new Raid({world,mode:'range'}),live=new LiveScores();live.bind(r);
  const p=r.player, target={x:p.x+3,z:p.z+1}, a=r.enemyBlast(target.x,target.z,3,1.8,0,undefined,{source:'Shockwave',src:p});
  assert.equal(live.windups(r).length,0); a.t=a.life-2/60;
  const [prep]=live.windups(r);assert.equal(prep.score.id,'titan.wave');assert.equal(prep.state.phase,'Anticipation');assert.equal(prep.state.channels.body,undefined);
  assert.equal(live.transport.casts.length,0);a.end();live.transport.advance(1/60);
  assert.equal(live.transport.focus.state.phase,'Impact');assert.equal(live.transport.focus.anchor.x,target.x);
});

test('sustained mixed casts submit a fresh world picture on every live frame and drain without presentation debt',()=>{
  const r=new Raid({world,mode:'range'}),live=new LiveScores();live.bind(r);
  const frames=[],scene={build:(_r,_i,dt)=>[r.time,dt]}, renderer={render:picture=>frames.push(picture)}, audio={play(){}};
  const draw=()=>{const dt=1/120;r.time+=dt;live.draw(scene,renderer,r,{},dt,1,audio,{hitStop:true}); assert.deepEqual(frames.at(-1),[r.time,dt]);};
  for(let tick=0;tick<240;tick++) {
    if(tick%4===0)r.onPresentation('burstRifle',r.player);
    if(tick%7===0)r.onPresentation('threeStrike',r.player);
    if(tick%11===0)r.onPresentation('threeStrike.finisher',r.player);
    if(tick%17===0)r.onPresentation('barrage',r.player);
    draw();
  }
  const drain=2*scores.barrage.end;
  for(let tick=0;tick<drain;tick++)draw();
  assert.equal(frames.length,240+drain);assert.deepEqual(live.transport.casts,[]);assert.equal(live.transport.focus,null);
});

const basics=['threeStrike','threeStrike.finisher','seamThrust','burstRifle','tracerIndex','markerGrenade','toxicSpit'];
const lens=['radial','color','distortion','vignette','blur','zoom','negativeLines','shake'];

test('local identity survives import; composing a local recipe drops lens rows and importing one rejects them',()=>{
  assert.deepEqual(Object.values(scores).filter(s=>s.local).map(s=>s.id).sort(),[...basics].sort());
  const s=scores['threeStrike.finisher'];
  assert.equal(s.max,false);assert.equal(s.sound,'slash3');
  assert.throws(()=>readEdit(s,{...s,local:false}),/identity mismatch: local/);
  const draft=compose({...s,wind:12,tail:36});
  assert.deepEqual(draft.phases.Impact,[12,13]);
  assert.ok(draft.tracks.every(t=>!lens.includes(t.channel)));
  for(const channel of lens){
    const t={...scores.barrage.tracks.find(t=>t.channel==='shake'),offset:1,channel};
    assert.throws(()=>readEdit(s,{...s,tracks:[...s.tracks,t]}),/channel|lens/,channel);
  }
});

// The historical probe asks for a retired clock. Observe the dt actually sent
// to the scene and the picture actually submitted, including overlapping tails.
for(const id of basics) test(`10 s of ${id}: every picture advances at 60 Hz with zero score lens load`,()=>{
  const r=new Raid({world,mode:'range'}),live=new LiveScores(),dt=1/60;
  live.bind(r);let tick=0,draws=0,contacts=0;
  const scene={build(_r,_input,seconds){
    assert.equal(seconds,dt,'no world time lost');
    for(const {state} of this.scoreView.casts){
      assert.equal(state.visual,state.frame);assert.ok(!('held' in state));
      for(const ch of lens)assert.equal(state.channels[ch],undefined,ch);
      if(state.phase==='Impact'){assert.ok(state.channels.body>0);contacts++;}
    }
    return tick;
  }};
  const renderer={render(picture){assert.equal(picture,++draws);}};
  for(tick=1;tick<=600;tick++){
    if((tick-1)%15===0)r.onPresentation(id,r.player);
    live.draw(scene,renderer,r,{},dt,1,{play(){}});
  }
  assert.equal(draws,600);assert.equal(contacts,40,'one moving contact frame per cast');
});
