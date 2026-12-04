import assert from 'node:assert/strict';
import test from 'node:test';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { castSkill } from '../src/sim/skills.js';
import { LiveScores } from '../src/ui/live-scores.js';
import { Scene } from '../src/render/scene.js';
import { CAST } from '../src/render/cast-shapes.js';
import { FX } from '../src/render/field-events.js';
import { drawScore } from '../src/render/score-effects.js';
import { sample } from '../src/vfx/score.js';

const w=generateWorld(192,{annex:true});
w.fillRect(88,88,120,120,0);
w.setFloor(88,88,120,120,8);
function room(){
  const r=new Raid({world:w,classId:'summoner',mode:'sandbox'}), p=r.player;
  Object.assign(p,{x:100,z:100,face:-1}); w.place(p);
  const l=new LiveScores(); l.bind(r);
  const s=new Scene({globals:new Float32Array(8192),post:new Float32Array(64),opts:{}}); s.bindRaid(r);
  return {r,p,l,s,cast:(slot,x,z)=>castSkill(r,slot,{aimX:x,aimZ:z,mx:0,mz:0})};
}
function cards(s,c,f){
  s.ns=0; s.coverage.length=0;
  drawScore(s,{...c,state:sample(c.score,f)});
  return Array.from({length:s.ns},(_,i)=>Array.from(s.sprites.slice(i*12,i*12+12)));
}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} != ${y}`);

test('a marker claims only its actual ground or intercepted burst; the gun thump, ground scar and distant blast retain their owners',()=>{
  for(const end of ['ground','air','removed','distant']){
    const {r,p,l,s,cast}=room();cast('m1',112,100);
    const lob=r.projectiles[0]; assert.equal(lob.T,.42);
    assert.equal(l.transport.casts.length,0); assert.equal(l.claimed.has(r.events.find(e=>e.name==='thump')),false);
    if(end==='removed') {r.projectiles.length=0;r.updateProjectiles(1);assert.equal(l.transport.casts.length,0);continue;}
    if(end==='air') {const e=r.spawnEnemy('dummy',106,100);e.ay=p.fy+3;}
    if(end==='distant') p.x+=55;
    r.updateProjectiles(lob.T/2);if(end!=='air'){
      assert.equal(l.transport.casts.length,0);r.updateProjectiles(lob.T/2);
    }
    const burst=r.events.find(e=>e.t==='explode'),pop=r.events.find(e=>e.name==='pop');
    assert.equal(!!burst,true);assert.equal(burst.r,3);
    assert.equal(l.claimed.has(burst),end!=='distant');assert.equal(l.claimed.has(pop),end!=='distant');
    s.handleEvents([burst],l.claimed);
    assert.equal(s.fieldFx.live.filter(e=>e.type==='blast').length,end==='distant'?1:0);
    assert.equal(s.fieldFx.marks.filter(e=>e.kind===FX.scorch).length,end==='air'?0:1);
    if(end==='distant'){assert.equal(l.transport.casts.length,0);continue;}
    const heard=[];l.transport.advance(1/60,n=>heard.push(n));
    assert.equal(l.transport.focus,null,'a local stamp cannot own the lens');
    const c=l.transport.casts[0],ground=end==='ground';assert.equal(c.score.id,'markerGrenade'); assert.equal(c.state.visual,c.frame); assert.equal(sample(c.score,c.frame+1).visual,c.state.visual+1);
    near(c.anchor.x,ground?112:106);near(c.anchor.z,100);near(c.anchor.fy,burst.y??w.floorAt(112,100));
    const teeth=cards(s,c,c.frame).filter(row=>row[7]===CAST.facet);assert.equal(teeth.length,4);
    for(const tooth of teeth)near(tooth[1],c.anchor.fy+.11);
    assert.equal(cards(s,c,c.score.end).length,0);l.transport.advance(2,n=>heard.push(n));assert.deepEqual(heard,['pop']);
  }
});

test('a paid sentry seats three feet, opens two stops along its own lane and fades without pivoting; a denied site has no stamp',()=>{
  for(const side of [-1,1]){
    const {r,p,l,s,cast}=room();p.reserve=100;
    assert.equal(cast('m2',160,100),false);assert.equal(p.reserve,100);assert.equal(l.transport.casts.length,0);
    const gun=cast('m2',100,100+side*6); assert.equal(p.reserve,60);
    const c=l.transport.casts[0],R=c.score.phases.Dissipation[0];
    assert.equal(c.anchor.face,gun.lane);assert.notEqual(c.anchor.face,p.face);assert.equal(c.anchor.halfArc,gun.shot.halfArc);
    const ring=r.events.find(e=>e.t==='ring'&&e.x===gun.x&&e.z===gun.z);assert.ok(l.claimed.has(ring));s.handleEvents([ring],l.claimed);assert.equal(s.rings.length,0);
    const bars=f=>cards(s,c,f).filter(row=>row[7]===CAST.facet);
    assert.equal(bars(c.score.wind).length,3);assert.equal(bars(R+5).length,0);
    const spread=f=>bars(f).map(row=>Math.acos(Math.max(-1,Math.min(1,row[8]*Math.cos(gun.lane)+row[10]*Math.sin(gun.lane)))));
    assert.equal(spread(R+6).length,2);assert.ok(spread(R+6)[0]<gun.shot.halfArc);
    for(const f of [R+8,R+14])for(const d of spread(f))near(d,gun.shot.halfArc);
    assert.ok(bars(R+14)[0][4]<bars(R+8)[0][4]);assert.equal(bars(R+19).length,0);assert.equal(cards(s,c,c.score.end).length,0);
  }
});
