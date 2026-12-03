// Independent settlement traces. Run from the package root; no profile or storage writes.
import { Raid } from '../../../../src/sim/raid.js';
import { generateWorld } from '../../../../src/sim/world.js';
import { gearStats, rollGear, affixRange } from '../../../../src/sim/loot.js';
import { EQUIPMENT_PASSIVES } from '../../../../src/sim/data.js';
import { Rng } from '../../../../src/core/rng.js';
import { PracticeSession, restorePracticePairs } from '../../../../src/sim/practice.js';
import { station, givePiece, swapPieces } from '../../../../src/sim/accessory-draft.js';
const world=generateWorld(192,{annex:true});
function raid(){const r=new Raid({world,mode:'sandbox',seed:311});return r;}
const pick=(r,id)=>{const i=r.choice?.ids.indexOf(id);if(!(i>=0))throw Error(`Missing ${id}`);r.pickChoice(i);};
const r=raid(),p=r.player;
givePiece(r,'burn_thread',true,4,3);givePiece(r,'bore_tap',true,4,1);givePiece(r,'needle_driver',true,3,1);
const device={state:'known',kind:'compactor'};station(r,device);pick(r,'kiln_shell');pick(r,'confirm');
console.log('reservation',JSON.stringify({uses:device.uses,links:p.links,choice:r.choice}));
r.draft('A');r.draft('B');const before={...p.items};pick(r,'kiln_shell');
console.log('spent fusion',JSON.stringify({now:r.choice.title,inventoryUnchanged:Object.keys(before).every(id=>before[id]===p.items[id])&&Object.keys(before).length===p.itemCount,count:p.itemCount,levels:Object.values(p.items).reduce((a,b)=>a+b),links:p.links,blocked:p.pairs.map(x=>x.lockUntil)}));
const refused=swapPieces(r,'e',1,0);r.pickChoice(0);const finalTotal=Object.values(p.items).reduce((a,b)=>a+b);r.pickChoice(0);
console.log('duplicate settlement',JSON.stringify({swapped:refused,totalAfterSecond:finalTotal,totalAfterRepeatedInput:Object.values(p.items).reduce((a,b)=>a+b),choice:r.choice}));
const printed={state:'known',kind:'reprinter'};station(r,printed);console.log('reprinter donor menu',r.choice.ids.join(','));pick(r,'keep');
const scope={state:'known',kind:'compactor'};r.mode='chapter';station(r,scope);r.draft('Unscripted');console.log('chapter unsolicited draft',r.choice?.title??null);r.draft('Script',1,0,1,{scripted:true});
const g=gearStats({}),v=raid();v.setGear(g);v.player.hp=Math.round(v.player.maxHp/2);let hp=v.player.hp;for(let j=0;j<3;j++){v.setGear({...g,plate_reserve:14});v.setGear(g);}
console.log('live fit cycles',JSON.stringify({start:hp,end:v.player.hp,max:v.player.maxHp}));
const rng=new Rng(311),hits=Object.fromEntries(Object.keys(EQUIPMENT_PASSIVES).map(k=>[k,0]));let outOfBounds=0;
for(let j=0;j<500;j++){const x=rollGear(rng,{rarity:3,tier:3,zone:4});for(const aff of x.affixes)if(aff.k in hits){hits[aff.k]++;const [a,b]=affixRange(aff.k,x.ilvl);if(aff.v<a||aff.v>b)outOfBounds++;}}
console.log('five gear fittings, 500 rolls at T3',JSON.stringify({hits,outOfBounds}));
const practice=new PracticeSession(),z=practice.build(world);
console.log('old practice blob',restorePracticePairs(z,{items:{cadence_spring:4},links:[]}),z.player.itemCount);
const offered=new Set();for(let page=0;page<14;page++){practice.openChest(z);for(const id of z.choice.ids)offered.add(id);z.choice=null;}
console.log('unsourced ward offered in standalone rifle chest',offered.has('ward_meter'));
