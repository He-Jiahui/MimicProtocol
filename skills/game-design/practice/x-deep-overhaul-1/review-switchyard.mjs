// Fresh consumer probe. Run with Node from any working directory; no profile is written.
import assert from 'node:assert/strict';
import { Raid } from '../../../../src/sim/raid.js';
import { generateWorld } from '../../../../src/sim/world.js';
import { castSkill } from '../../../../src/sim/skills.js';
import { LiveScores } from '../../../../src/ui/live-scores.js';
import { Scene } from '../../../../src/render/scene.js';
import { CAST } from '../../../../src/render/cast-shapes.js';
import { FX } from '../../../../src/render/field-events.js';
import { drawScore, writeScorePost } from '../../../../src/render/score-effects.js';
import { scores } from '../../../../src/vfx/library.js';
import { sample } from '../../../../src/vfx/score.js';

const w=generateWorld(193,{annex:true}); w.fillRect(75,75,170,130,0); w.setFloor(75,75,170,130,6);
function run(distance, absentScore=false, air=false) {
  const r=new Raid({world:w,mode:'sandbox',classId:'summoner'}),p=r.player;
  Object.assign(p,{x:100,z:100});w.place(p);
  const l=new LiveScores(); l.bind(r);
  const s=new Scene({globals:new Float32Array(8192),post:new Float32Array(64),opts:{},canvas:{clientWidth:800,clientHeight:600}});s.bindRaid(r);
  Object.assign(s.opts,{shake:0,distort:false,steady:true});s.cam.vp[15]=1;
  const base=scores.markerGrenade;
  try {
    if(absentScore) delete scores.markerGrenade;
    if(air){const e=r.spawnEnemy('dummy',106,100);e.ay=p.fy+3;}
    castSkill(r,'m1',{aimX:112,aimZ:100});assert.equal(l.transport.casts.length,0);
    if(!air)p.x=112+distance;
    const shell=r.projectiles[0];r.updateProjectiles(shell.T/2);r.updateProjectiles(shell.T/2);
    const burst=r.events.find(e=>e.t==='explode'),pop=r.events.find(e=>e.t==='sfx'&&e.name==='pop');
    s.handleEvents([burst],l.claimed);
    const c=l.transport.casts[0],heard=[];let teeth=0,post=null,rest=null;
    const scars=s.fieldFx.marks.filter(e=>e.kind===FX.scorch).length;
    const blast=s.fieldFx.live.filter(e=>e.type==='blast').length;
    if(c){
      // Remove camera shake, distortion and repeated hold submissions. Observe the
      // surviving object geometry and actual uniform values, not the sheet keys.
      l.transport.advance(1/60,n=>heard.push(n),false);
      const release={...c,state:sample(c.score,c.score.phases.Dissipation[0])};
      s.ns=0;drawScore(s,release);teeth=Array.from({length:s.ns},(_,i)=>s.sprites[i*12+7]).filter(k=>k===CAST.facet).length;
      writeScorePost(s,release);post={shake:Array.from(s.r.post.slice(40,42)),distort:s.r.post[35],radial:+s.r.post[34].toFixed(2)};
      // Exercise the live pause consumer, then run 60 active frames looking for a replay.
      s.scoreView=l.transport;l.clear(s,{});l.transport.advance(1,n=>heard.push(n),false);writeScorePost(s,l.transport.focus);
      rest={casts:l.transport.casts.length,view:s.scoreView,activity:Array.from(s.r.post.slice(34,42)).some(Boolean)};
    }
    const scored=!absentScore&&(air||distance<=38);
    assert.equal(!!c,scored);assert.equal(l.claimed.has(pop),scored);assert.equal(blast,scored?0:1);assert.equal(scars,air?0:1);
    if(scored){assert.equal(teeth,4);assert.deepEqual(post,{shake:[0,0],distort:0,radial:.1});assert.deepEqual(heard,['pop']);assert.deepEqual(rest,{casts:0,view:null,activity:false});}
    const marked=r.enemies.filter(e=>e.st.markT>0).length;assert.equal(marked,air?1:0);
    return {distance:air?'air contact':distance,absentScore,scored,blast,scars,marked,teeth,post,heard,rest};
  }finally{scores.markerGrenade=base;}
}
console.log(JSON.stringify({probes:[run(37.99),run(38),run(38.01),run(3,true),run(0,false,true)]},null,2));
