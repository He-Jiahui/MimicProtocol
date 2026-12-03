// Design probe for X-ITEM-RUNES-1, not game code. Replays real events through the proposed sensor table in econ.json. Usage: node charge.mjs <class> <seed> <inv|mortal>
import { Raid, stepRaid } from '../../../../src/sim/raid.js';
import { generateWorld } from '../../../../src/sim/world.js';
import { newProfile, profileStats } from '../../../../src/sim/profile.js';
import { makeBot } from '../../../../test/bot.js';
import fs from 'fs';
const [classId, seed, mortal] = [process.argv[2], +process.argv[3], process.argv[4]==='mortal'];
const D = JSON.parse(fs.readFileSync(new URL('./econ.json', import.meta.url)));
const world = generateWorld(seed), dt = 1/30;
const r = new Raid({ world, seed, classId, gear: profileStats(newProfile()) }), p = r.player, bot = makeBot();
p.invuln = !mortal;
const o0 = r.world.resolveCircle({ x: p.x, z: p.z - 60 }, p.r); Object.assign(p,{x:o0.x,z:o0.z});
// token buckets per sensor
const S=D.sensors, st={}; for(const k in S) st[k]={tok:S[k].burst,raw:0,got:0,ev:0,big:0};
let cSec=0,lastDealt=-99, raw0;
function gain(k,pts){ const s=st[k],d=S[k]; if(!d||!(pts>0))return; const aff=(D.affinity[classId]||{})[d.fam]||1; s.raw+=pts; s.ev++; pts*=aff; const g=Math.min(pts,s.tok); s.tok-=g; s.got+=g; s.big=Math.max(s.big,g); }
let crowd={}; const lastCast={}; let wasDash=false;
const ph=r.playerHit.bind(r);
r.playerHit=(e,base,type,o={})=>{const ok=!e.dead&&r.isTarget(e);const d=ph(e,base,type,o);
 if(ok&&d>0&&!o.accessory){ lastDealt=r.time; let src=o.playerSource||o.source; if(src==='Offset Break'&&o.m2===false)src='Stake pulse'; const row=D.weights[src]; if(!row){console.error('nomap',src);return d;}
  const key=src+r.time.toFixed(4); if(crowd.key!==key+'' ) { crowd[src]=crowd[src]?.t===r.time?crowd[src]:{t:r.time,n:0}; }
  const n=crowd[src].n++; const tier=e.elite||e.kind==='titan'||e.kind==='brute'||e.kind==='matron'?1.5:1; const w=tier*row[1]*[1,.5,.25][n] || 0; if(w){ const k={m1:'bore_tap',m2:'charge_tap',r:'apex_tap',s:'slip_coil'}[row[0]]; gain(k,w*(row[0]==='s'?S.slip_coil.dmg:S[k].gain)); } } return d;};
const em=r.emit.bind(r); r.emit=(ev)=>{ if(ev.t==='skill'){ const k={m1:'trigger_cam',m2:'breech_relay',r:'apex_switch',s:'slip_coil'}[ev.slot]; const el=r.time-(lastCast[k]??-30); lastCast[k]=r.time; gain(k,S[k].lo?Math.max(S[k].lo,Math.min(S[k].hi,30*el)):S[k].gain);} if(ev.t==='dodged')gain('near_miss',S.near_miss.gain); if(ev.t==='scan'){const n=r.enemies.filter(e=>r.isTarget(e)&&Math.hypot(e.x-p.x,e.z-p.z)<=35).length; gain('scan_comb',S.scan_comb.gain+Math.min(8,n)*S.scan_comb.per);} if(ev.t==='kill')gain('kill_tally',S.kill_tally.gain*(ev.elite?4:1)); if(ev.t==='heal')gain('dose_latch',S.dose_latch.gain); return em(ev); };
const dp=r.damagePlayer.bind(r); let hurt=0; r.damagePlayer=(a,x,z,o)=>{ const before=p.hp; const can=p.iframes<=0&&a>0&&!p.dead; const ok=dp(a,x,z,o); if((mortal&&ok)||(!mortal&&can)){ hurt=r.time; const pc=100*(mortal?before-p.hp:a)/p.maxHp; gain('strike_plate',S.strike_plate.gain+S.strike_plate.per*Math.min(20,pc)); } return ok;};
const he=r.heal.bind(r); r.heal=(n,s)=>{const b=p.hp; he(n,s); gain('mend_gauge',S.mend_gauge.per*100*(p.hp-b)/p.maxHp);};
const gs=r.grantShield.bind(r); r.grantShield=(...a)=>{const b=p.shield; gs(...a); gain('ward_meter',S.ward_meter.per*100*Math.max(0,p.shield-b)/p.maxHp);};
const fe=r.fireSkillEvent.bind(r); r.fireSkillEvent=(ev,at)=>{ if(ev==='shard')gain('salvage_loop',S.salvage_loop.gain); return fe(ev,at); };
const out=[]; let next=300,lk=0,lastKill=0,stall=0,hpw=p.hp,still=0;
while(!r.over&&r.time<1800&&stall<120){
 if(r.choice){ r.pickChoice(0); r.events.length=0; continue; }
 for(const k in S){const aff=(D.affinity[classId]||{})[S[k].fam]||1; st[k].tok=Math.min(S[k].burst*aff,st[k].tok+S[k].cap*aff*dt);}
 const x=p.x,z=p.z,d=!!p.dash||!!p.chain, hp0=p.hp; stepRaid(r,dt,bot(r,dt)); const m=Math.hypot(p.x-x,p.z-z);
 const cb=r.time-lastDealt<3; if(cb)cSec+=dt;
 if(cb){ if(m<1.2){ if(d||p.dash){gain('surge_rail',m*S.surge_rail.per+(wasDash?0:S.surge_rail.flat));wasDash=true;} else if(m>.005)gain('stride_counter',m*S.stride_counter.per); }
  if(!(d||p.dash))wasDash=false; still=m<0.02?still+dt:0; if(still>=0.5)gain('still_anchor',S.still_anchor.gain*dt); if(r.time-hurt>=3)gain('quiet_ear',S.quiet_ear.gain*dt); }
 if(p.hp<hp0)gain('bleed_gauge',S.bleed_gauge.per*100*(hp0-p.hp)/p.maxHp);
 if(r.kills!==lk){lk=r.kills;lastKill=r.time;} stall=Math.max(stall,r.time-lastKill); r.events.length=0;
 if(r.time>=next){ const row={min:next/60,cSec}; for(const k in st){row[k]=[+(st[k].raw/cSec).toFixed(1),+(st[k].got/cSec).toFixed(1),+st[k].big.toFixed(0)]; st[k].raw=st[k].got=st[k].ev=st[k].big=0;} out.push(row); cSec=0; next+=next===300?600:900; }
}
if(cSec>30){const row={min:+(r.time/60).toFixed(1),cSec,end:1}; for(const k in st)row[k]=[+(st[k].raw/cSec).toFixed(1),+(st[k].got/cSec).toFixed(1),+st[k].big.toFixed(0)]; out.push(row);}
console.log(JSON.stringify({classId,seed,mortal,out}));
