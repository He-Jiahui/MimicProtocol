import { SENSORS, WEIGHTS, affinity, sensorScale, emptyPair, pairCost } from './accessory-data.js';
import { active, distance, legal, point } from './accessory-targets.js';
import { resolve, advanceEffects, effectEvent, scanHit, releaseRow } from './accessory-effects.js';
export { movable, stepContacts } from './accessory-targets.js';
export { buff, damageTaken, outgoing, slowFactor, mitigation, stunned } from './accessory-effects.js';

export const combatState = () => ({gateUntil:-Infinity, lastHurt:0, nearby:false, crowd:new Map(), objects:[], pending:[], healLog:[], coolantLog:[], seq:0, still:0, moved:0});
const on = (r,row) => (row.s||row.e) && !(row.lockUntil>r.time);
const factor = (r,row) => row.s ? sensorScale(row.s.n)*affinity(r.player.classId,SENSORS[row.s.id].family) : 1;
const gate = r => r.acc.gateUntil>r.time || r.acc.nearby;

export function resetPair(r,i,seconds=8) {
  const row=r.player.pairs[i]; if(!row)return;
  releaseRow(r,i);
  for(const k of Object.keys(row)) if(!['s','e','adv'].includes(k)) delete row[k];
  const {s,e,adv}=row;
  Object.assign(row,emptyPair(),{s,e,adv,lockUntil:r.time+seconds,elapsedStart:r.time+seconds});
  row.cost=pairCost(row);r.acc.pending[i]=null;
}
export function leaveFootCombat(r) {
  r.player.pairs?.forEach((row,i)=>resetPair(r,i,Math.max(0,row.lockUntil-r.time)));
  Object.assign(r.acc,combatState());
}
function ledger(r,row,amount,count) {
  const t=Math.floor(r.time), bins=row.bins??=[];
  let bin=bins.at(-1);if(!bin||bin.t!==t)bins.push(bin={t,amount:0,count:0});
  bin.amount+=amount;bin.count+=count;
}
function rates(r,row) {
  const bins=row.bins||[];while(bins.length && bins[0].t<=r.time-30)bins.shift();
  const seconds=Math.min(30,Math.max(1,r.time));
  row.pointsPerSecond=bins.reduce((n,b)=>n+b.amount,0)/seconds;
  row.firesPerMinute=bins.reduce((n,b)=>n+b.count,0)*60/seconds;
}
// The only path into a meter, including trickle and links. A merged volley carries
// the crossing event, so delayed execution never has to guess the originating target.
export function grant(r,i,amount,context={}) {
  const row=r.player.pairs[i];if(!row || !active(r)||!on(r,row)||!(amount>0))return 0;
  const n=Math.min(row.tokens,amount);if(!(n>0))return 0;
  row.tokens=Math.max(0,row.tokens-n);row.meter+=n;row.cost=pairCost(row);
  const count=Math.floor((row.meter+1e-9)/row.cost);
  row.meter=Math.max(0,row.meter-count*row.cost);row.percent=Math.min(99,Math.floor(100*row.meter/row.cost));
  ledger(r,row,n,count);
  if(count){
    const q=r.acc.pending[i]??={groups:[],drawn:0,resolved:0};
    let left=count;
    while(left>0 && q.groups.length+q.drawn<5){q.groups.push({c:context,n:1});left--;}
    if(left>0){const last=q.groups.at(-1);if(q.drawn+q.groups.length>=6 && last)last.n+=left;else q.groups.push({c:context,n:left});}
    if(row.lastFireAt!==r.time)row.lastFires=0;
    row.lastFires+=count;row.lastFireAt=r.time;
  }
  return n;
}
export function flushAccessories(r) {
  if(!active(r))return;
  // A link has one receiver, pays only 20%, and debits that receiver's tokens.
  // Resolve newly queued links after the current group without recursive event calls.
  let work;
  do {
    work=false;
    for(let i=0;i<r.acc.pending.length;i++){
      const q=r.acc.pending[i];if(!q?.groups.length)continue;
      const {c,n}=q.groups.shift();work=true;
      if(on(r,r.player.pairs[i]))resolve(r,i,c,n,q.resolved,q.drawn<6,link);
      q.drawn++;q.resolved+=n;
    }
  }while(work && active(r));
}
function link(r,from,type,spent,c) {
  const i=r.player.pairs.findIndex((row,i)=>i!==from && on(r,row) && SENSORS[row.s?.id]?.event===type);
  if(i>=0)grant(r,i,spent*.2,c);
}
function matches(type,s,c){
  if(type==='skillDamage')return c.origin?.kind==='skill' && c.origin.slot===s.slot && (s.event===type||s.id==='slip_coil');
  return s.event===type && (!s.slot||s.slot===(c.origin?.slot??c.slot));
}
export function event(r,type,ctx={}){
  if(!active(r)||!r.player.pairs)return;
  const c={...ctx,type}, p=r.player, state=r.acc;
  // Item damage, healing, shielding and kills are accounted for by the original
  // fire, exactly once (including delayed shield breaks, burns and explosives).
  if(c.origin?.kind==='item'){if(type==='skillDamage' && c.legal && c.amount>0)state.gateUntil=r.time+3;return;}
  if(type==='cast'&&(c.copy||c.origin?.copy||r.copying))return;
  if(type==='skillDamage' || type==='kill') {
    if(c.origin?.kind!=='skill'||c.origin.slot==='none'||(!c.target||(!c.legal&&!r.isTarget(c.target))))return;
    state.gateUntil=r.time+3;
  }
  if(type==='hit'||type==='hpLost'){state.lastHurt=r.time;state.gateUntil=r.time+3;}
  if(type==='scan'){
    const start=c.point??p;c.targets=(c.targets||[]).filter(e=>legal(r,start,e)).slice(0,8);
    if(!c.targets.length)return;
    const i=p.pairs.findIndex(row=>row.s?.id==='scan_comb'&&on(r,row));if(i<0)return;
    state.gateUntil=r.time+3;
    for(const e of c.targets)scanHit(r,i,e,start);
  }
  if(type==='shield' && c.amount>0)state.shatter=null;
  if(!gate(r)){
    // An out-of-combat press still restarts this slot's elapsed clock.
    if(type==='cast')for(const row of p.pairs){const s=SENSORS[row.s?.id];if(on(r,row)&&s?.scale==='elapsed'&&matches(type,s,c))row.lastCast=r.time;}
    return;
  }
  effectEvent(r,type,c,link);
  let weight=0;
  if(type==='skillDamage'){
    const victim=c.target, source=c.source || c.origin.behavior;
    const n=state.crowd.get(source)||0;state.crowd.set(source,n+1);
    const big=victim.elite||['titan','brute','matron','regent'].includes(victim.kind);
    weight=(WEIGHTS[source]??1)*([1,.5,.25][n]??0)*(big?1.5:1)*(c.copy||c.origin.copy ? .4:1);
  }
  for(let i=0;i<p.pairs.length;i++){
    const row=p.pairs[i],s=SENSORS[row.s?.id];if(!s||!on(r,row)||!matches(type,s,c))continue;
    let n=s.gain;
    if(type==='skillDamage')n=(s.dmg??s.gain)*weight;
    else if(type==='cast'&&s.scale==='elapsed'){
      const elapsed=Math.max(0,r.time-(row.lastCast??row.elapsedStart??0));row.lastCast=r.time;
      n=Math.min(s.hi,Math.max(s.lo,30*elapsed));
    }else if(type==='scan')n+=s.per*c.targets.length;
    else if(type==='hit')n+=s.per*Math.min(20,100*c.amount/p.maxHp);
    else if(s.scale==='hp')n=s.per*100*c.amount/p.maxHp;
    else if(s.scale==='distance')n=s.per*c.distance+(c.first?(s.flat??0):0);
    else if(s.scale==='time')n=s.gain*c.dt;
    else if(type==='kill'&&c.target?.elite)n*=4;
    grant(r,i,n*factor(r,row),c);
  }
}
export function updateAccessories(r,dt){
  const p=r.player,s=r.acc;if(!active(r)||!p.pairs?.some(row=>row.s||row.e))return;
  s.pending=s.pending.map(q=>q?.groups.length?{...q,drawn:0,resolved:0}:null);s.crowd.clear();s.nearby=r.enemies.some(e=>r.isHostile(e)&&!e.dummy&& !e.practiceDummy && distance(p,e)<=35&&legal(r,p,e));
  const still=!p.moving&&!p.dash;
  if(still){s.still+=dt;s.moved=0;}else{s.moved+=dt;if(s.moved>=2)s.still=0;}
  for(let i=0;i<p.pairs.length;i++){
    const row=p.pairs[i];row.cost=pairCost(row);if(!on(r,row))continue;
    const spec=SENSORS[row.s?.id],m=factor(r,row),step=Math.min(dt,Math.max(0,r.time-(row.lockUntil||0)));
    row.tokens=Math.min((spec?.burst??60)*m,row.tokens+(spec?.cap??60)*m*step);
    if(gate(r))grant(r,i,10*step,{type:'trickle'});
    if((row.nextRate??0)<=r.time){rates(r,row);row.nextRate=r.time+.1;}
  }
  if(still && (p.stillT??s.still)>=.5)event(r,'still',{dt});
  if(r.time-s.lastHurt>=3)event(r,'quiet',{dt});
  advanceEffects(r,dt,link);
}
