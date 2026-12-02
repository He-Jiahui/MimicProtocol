// Run: node art-x-acc-tex/evidence/review/causal-probe.mjs
import assert from 'node:assert/strict';
import {generateWorld} from '../../../src/sim/world.js';
import {Raid} from '../../../src/sim/raid.js';
import {fuse} from '../../../src/sim/accessory-draft.js';
import {cleanDodge} from '../../../src/sim/accessory-combat.js';
import {castSkill} from '../../../src/sim/skills.js';
const world = generateWorld(192,{annex:true}); world.fillRect(45,60,159,139,0);
function room() {
  const r = new Raid({world, mode:'sandbox', classId:'toxic', seed:7});
  Object.assign(r.player, {x:100,z:100}); world.place(r.player); return r;
}
const hem = [0,1,4].map(level => {
  const r=room(), p=r.player;
  if (level) r.giveItem('salvage_hem',true,level);
  r.dropXp(107,100,1);
  r.dropPickup('med',107,100,{item:r.medkit('standard')});
  r.dropPickup('sample',107,100);
  r.dropPickup('case',107,100,{floor:1});
  const before=p.credits, count=r.pickups.length;
  r.addCredits(100); assert.equal(r.pickups.length,count);
  r.updatePickups(.4);
  const xs=Object.fromEntries(r.pickups.map(k=>[k.kind,k.x]));
  assert.deepEqual(xs,{xp:level?100.6:107,med:107,sample:107,case:107});
  return {level,credits:p.credits-before,pickupX:xs};
});
assert.deepEqual(hem.map(x=>x.credits),[100,102,108]);
const cycle = [0,4.99,5].map(afterDodge=>{
  const r=room(); r.time=1;
  for (const id of ['coolant_spine','slip_ward']) r.giveItem(id,true,4);
  assert.ok(fuse(r,'second_cycle'));cleanDodge(r);assert.ok(!(r.acc.ward>r.time));
  r.time+=afterDodge; assert.equal(r.enemies.length,0);
  castSkill(r,'m2',{aimX:110,aimZ:100,mx:0,mz:0});
  const wardSeconds=Math.max(0,(r.acc.ward||0)-r.time);
  assert.equal(wardSeconds,afterDodge<5?2:0);
  return {afterDodge,enemies:r.enemies.length,wardSeconds};
});
console.log(JSON.stringify({worldSeed:192,raidSeed:7,hem,cycle},null,2));
