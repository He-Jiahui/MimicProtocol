// Compare identical live, seeded casts against a read-only reference checkout.
// Run from the candidate checkout: node tools/compare-vfx-combat.mjs <reference-dir>
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
if(!process.argv[2]) throw Error('Pass the reference checkout as the first argument');
const pick=(o,keys)=>keys.map(k=>o[k]??null);
async function capture(dir){
  const load=n=>import(pathToFileURL(resolve(dir,'src',n+'.js')).href);
  const [{Raid,stepRaid},{generateWorld},{castSkill},{LiveScores}]=await Promise.all([
    load('sim/raid'),load('sim/world'),load('sim/skills'),load('ui/live-scores')]);
  const w=generateWorld(7,{annex:true});w.fillRect(41,61,159,139,0);
  const out=[];
  for(const actor of ['blade','seamwright','rifleman','surveyor','summoner','toxic']) for(const slot of ['m1','m2','s','r']){
    const r=new Raid({world:w,seed:3,mode:'sandbox',classId:actor}),p=r.player,live=new LiveScores();live.bind(r);
    Object.assign(p,{x:60,z:100,face:0,crit:0,momentum:100,charges:3,cells:6,radio:100,reserve:100,deathMarks:2});w.place(p);
    const e=r.spawnEnemy('dummy',65,100);e.hp=e.maxHp=10000;e.st.offsetMark=true;p.readerMarks=[e];
    const input={aimX:e.x,aimZ:e.z,aimY:1.3,mx:0,mz:0};
    const ok=castSkill(r,slot,input)!==false, hash=createHash('sha256');
    for(let i=0;i<120;i++){
      stepRaid(r,1/60,input);live.transport.advance(1/60);
      hash.update(JSON.stringify([r.time,pick(p,['x','z','fy','hp','iframes','cd','combo','charges','momentum','radio','reserve','cells','deathMarks']),
        r.enemies.map(e=>pick(e,['id','x','z','hp','dead','windupT'])),r.projectiles.map(e=>pick(e,['id','x','y','z','life','dmg','r'])),
        r.areas.map(e=>pick(e,['kind','x','z','r','life','t'])),r.summons.map(e=>pick(e,['id','x','z','hp'])),
        r.events.map(e=>pick(e,['t','name','x','y','z','x2','z2','r','amount','source'])),r.rCombat.s]));r.events.length=0;
    }
    out.push({actor,slot,ok,damage:10000-e.hp,sha256:hash.digest('hex')});
  }
  return out;
}
const baseline=await capture(process.argv[2]),candidate=await capture('.');assert.deepEqual(candidate,baseline);
console.log(JSON.stringify({framesPerCast:120,hz:60,matched:candidate.length,casts:candidate},null,2));
