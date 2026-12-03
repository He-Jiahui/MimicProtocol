// Design probe for X-ITEM-RUNES-1, not game code. Scripted bot, tip 756d4bc1. Usage: node rates.mjs <class> <seed> <inv|mortal>
import { Raid, stepRaid } from '../../../../src/sim/raid.js';
import { generateWorld } from '../../../../src/sim/world.js';
import { newProfile, profileStats } from '../../../../src/sim/profile.js';
import { makeBot } from '../../../../test/bot.js';
const [classId, seed, mortal] = [process.argv[2], +process.argv[3], process.argv[4]==='mortal'];
const SLOT = {'Burst Rifle':'m1','Suppression burst':'m2','Piercing Line':'m2','Line Discharge':'m2','Suppressive Barrage':'r','Three-Strike Combo':'m1','Lunge Dash':'s','Latchcut':'m2','Shearwake':'r','Red Fray':'r','Marker Grenade':'m1','Deploy Sentry':'m2','Switchyard Flight':'r','Toxic Spit':'m1','Venom':'m1','Wither Cloud':'m2','Venom rupture':'m2','Plague Burst':'r','Plague death cloud':'r','Seam Thrust':'m1','Fuse Tack':'m2','Fuse Tack link':'m2','Pattern Double thrust':'r','Pattern Double trap':'r','Tracer Index':'m1','Offset Break':'m2','Datum Stake burn':'r'};
const world = generateWorld(seed), dt = 1/30;
const r = new Raid({ world, seed, classId, gear: profileStats(newProfile()) }), p = r.player, bot = makeBot();
p.invuln = !mortal;
const o0 = r.world.resolveCircle({ x: p.x, z: p.z - 60 }, p.r); Object.assign(p,{x:o0.x,z:o0.z});
const blank=()=>({inst:{},steps:{},bodies:{},dmg:{},cast:{},acc:0,taken:0,hits:0,walk:0,dash:0,clean:0,scan:0,heal:0,kills:0,spawnHp:0,spawnN:0,spawnDmg:0,still:0,eng:0});
let b=blank(); const out=[]; let hpSeen=new Set(), stepKey={};
const ph=r.playerHit.bind(r);
r.playerHit=(e,base,type,o={})=>{const ok=!e.dead&&r.isTarget(e);const before=e.hp;const d=ph(e,base,type,o);
 const real=Math.max(0,Math.min(before,d)); 
 if(ok&&d>0){ if(o.accessory) b.acc+=real; else { let s=SLOT[o.playerSource]||SLOT[o.source]||('?'+(o.source)); if(o.source==='Offset Break'&&o.m2===false) s='r';
  b.inst[s]=(b.inst[s]||0)+1; b.dmg[s]=(b.dmg[s]||0)+real; const k=s+r.time.toFixed(4); if(stepKey[s]!==k){stepKey[s]=k;b.steps[s]=(b.steps[s]||0)+1;} } } return d;};
const em=r.emit.bind(r); r.emit=(ev)=>{ if(ev.t==='skill')b.cast[ev.slot]=(b.cast[ev.slot]||0)+1; if(ev.t==='dodged')b.clean++; if(ev.t==='scan')b.scan++; if(ev.t==='kill')b.kills++; return em(ev); };
const dp=r.damagePlayer.bind(r); r.damagePlayer=(a,...x)=>{ if(!mortal&&p.iframes<=0&&a>0){b.hits++;b.taken+=a;} const ok=dp(a,...x); if(mortal&&ok){b.hits++;b.taken+=a;} return ok;};
const se=r.spawnEnemy.bind(r); r.spawnEnemy=(k,...x)=>{const e=se(k,...x); if(e.isMimic&&e.state==='revealing'){b.spawnHp+=e.maxHp;b.spawnN++;b.spawnDmg+=e.dmg;} return e;};
let next=60,lastKill=0,lk=0,stall=0,drafts=0;
while(!r.over&&r.time<1800&&stall<120){
 if(r.choice){ if(r.choice.draft)drafts++; r.pickChoice(0); r.events.length=0; continue; }
 const x=p.x,z=p.z,d=!!p.dash; stepRaid(r,dt,bot(r,dt)); const m=Math.hypot(p.x-x,p.z-z); if(d||p.dash)b.dash+=m; else if(m<1)b.walk+=m; if(m<0.005)b.still+=dt;
 if(r.aliveHostile>0&&r.acc.prime>r.time)b.eng+=dt;
 if(r.kills!==lk){lk=r.kills;lastKill=r.time;} stall=Math.max(stall,r.time-lastKill);
 r.events.length=0;
 if(r.time>=next){ out.push({min:next/60,level:p.level,maxHp:p.maxHp,zone:r.zone,heat:+(r.pressT/60).toFixed(1),drafts,alive:r.aliveHostile,...b}); b=blank(); next+=60; }
}
console.log(JSON.stringify({classId,seed,mortal,time:Math.round(r.time),dead:p.dead,stall:Math.round(stall),drafts,kills:r.kills,out}));
