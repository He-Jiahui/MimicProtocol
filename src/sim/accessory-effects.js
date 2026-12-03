import { EFFECTORS, STOCK, ADVANCED, sensorScale, effectorScale, pairCost } from './accessory-data.js';
import { KAPPA, F_EXP } from './accessory-growth.js';
import { active, bodies, choose, distance, legal, line, movable, point, shift, sight } from './accessory-targets.js';
import { ENEMIES } from './data.js';

const fx = row => row.fx ??= {marks:new Map()};
const power = (r,row) => {
  const p=r.player, setup=r.mode==='range' && r.practice?.setup;
  const m=setup?{hpMul:.78*setup.level,dmgMul:.72*setup.strength}:r.scaleAt('walker',p.x,p.z);
  const E=row.e?effectorScale(row.e.n):.5;
  return {E,F:Math.min(8,(m.hpMul/.78)**F_EXP),G:Math.min(4,(m.dmgMul/.72)**.65),duration:1+Math.min(.5,Math.max(0,E-1)*.25)};
};
const marks = (r,e,field) => {
  if(!e||!r.isTarget(e))return 0;
  let n=0;for(const row of r.player.pairs||[]) {const m=row.fx?.marks.get(e);if(m?.[field]>r.time)n=Math.max(n,m[field+'Value']??1);}
  return n;
};
export const damageTaken=(r,e)=>1+.06*marks(r,e,'break');
export const outgoing=(r,e)=>1-.12*marks(r,e,'weak');
export const slowFactor=(r,e)=>1-marks(r,e,'slow');
export const buff=(r,id)=>r.player.pairs?.some(row=>row.e?.id===id && row.fx?.until>r.time)?({cadence_spring:.10,crit_lattice:.08,cloak_film:.25}[id]??0):0;
export const mitigation=r=>Math.min(.75,(r.player.dr||0)+buff(r,'cloak_film'));
const itemOrigin=(i,id)=>({kind:'item',slot:'none',castId:0,behavior:id,pair:i});
function hit(r,e,amount,i,id,from,receipt,dot=false) {
  if(!(amount>0)||!active(r)||!legal(r,from,e))return;
  r.playerHit(e,amount,dot?'dot':'skill',{source:(EFFECTORS[id]||STOCK[id]||ADVANCED[id]||{name:'Scan Comb'}).name,origin:itemOrigin(i,id),noCrit:true,noProc:true,accessory:true,fx:from.x,fz:from.z});
  if(e.dead && receipt?.spent>0){receipt.link(r,i,'kill',receipt.spent,{type:'kill',point:point(r,e)});receipt.spent=0;}
}
export function scanHit(r,i,e,from){const row=r.player.pairs[i];hit(r,e,30*sensorScale(row.s.n)*power(r,row).F,i,'scan_comb',from,null);}
function area(r,at,rad,max,each,i,id,receipt){
  for(const e of bodies(r,at,rad).slice(0,max))hit(r,e,each,i,id,at,receipt);
}
function setMark(r,i,e,key,value,seconds,from=r.player){
  if(!legal(r,from,e))return;
  const map=fx(r.player.pairs[i]).marks;let m=map.get(e);if(!m)map.set(e,m={});
  m[key]=r.time+seconds;m[key+'Value']=value;
}
function putBreak(r,i,e,amount,duration,from=r.player){if(e)setMark(r,i,e,'break',Math.min(3,marks(r,e,'break')+amount),8*duration,from);}
function canStore(r){return r.acc.objects.length<24;}
function push(r,obj){if(!canStore(r))return false;r.acc.objects.push(obj);return true;}
function allowed(log,time,max){while(log.length && time-log[0].time>=1-1e-9)log.shift();return Math.max(0,max-log.reduce((n,x)=>n+x.amount,0));}
function stopShield(r,row){
  if(!row.fx?.shield)return;
  r.player.shield=Math.max(0,r.player.shield-Math.min(row.fx.shield,r.player.shield));row.fx.shield=0;
}
export function releaseRow(r,i){
  const row=r.player.pairs[i];stopShield(r,row);if(r.acc.shatter?.i===i)r.acc.shatter=null;
  r.acc.objects=r.acc.objects.filter(o=>o.i!==i);delete row.fx;
}
// Overflow from a ten-fire pool is lost; work above the 24-live-object limit is
// delivered immediately. Every stored pool and deferred projectile belongs to a row.
function pool(r,i,kind,owner,budget,perFire,t,receipt,props={}){
  let obj=r.acc.objects.find(o=>o.i===i && o.kind===kind && o.owner===owner);
  if(!obj){obj={i,kind,owner,remaining:0,credit:0,accepted:0,from:point(r,r.player),next:r.time,last:r.time,receipt,...props};if(!push(r,obj))return null;}
  const added=Math.min(budget,Math.max(0,perFire*10-obj.remaining));
  obj.remaining+=added;obj.credit+=receipt.spent*(added/budget);obj.until=r.time+t;obj.receipt=receipt;
  obj.accepted=added/budget;obj.cap=perFire*10;Object.assign(obj,props);r.player.pairs[i].saturated=obj.remaining>=perFire*10-1e-7;
  return obj;
}
function poolReceipt(obj,share){const spent=obj.credit*share;obj.credit-=spent;return {link:obj.receipt.link,spent};}
function visual(r,i,id,spec,from,aim,angle,n,extra={}){
  const cue={t:'itemFire',pair:i,id,shape:spec.shape,cost:spec.cost,advanced:r.player.pairs[i].adv,x:aim.x,z:aim.z,fy:r.bodyY(aim),fromX:from.x,fromZ:from.z,dx:Math.cos(angle),dz:Math.sin(angle),count:n,...extra};
  r.emit(cue);return cue;
}
export function resolve(r,i,c,count,seq,draw,link){
  const row=r.player.pairs[i], id=row.e?.id??'stock_needle',spec=EFFECTORS[id]??STOCK.stock_needle, p=r.player;
  const {E,F,G,duration}=power(r,row), v=spec.cost*KAPPA*E*F, total=v*count, adv=row.adv;
  const receipt={link,spent:pairCost(row)*count}, own=fx(row), self=spec.target==='self'||spec.target==='attackers'||spec.target==='player';
  const {target:t,angle,end}=self?{target:null,angle:c.angle??p.face??0,end:point(r,p)}:choose(r,c,seq);
  const eventSite=c.point && c.type!=='cast' && sight(r,p,c.point);
  const at=id==='frost_vent' && eventSite ? c.point : end;
  const center=(t||c.point)?at:end;
  const cue=draw && visual(r,i,id,spec,p,self?p:center,angle,count);
  const direct=(e,amount,from=p)=>hit(r,e,amount,i,id,from,receipt);
  const splash=(at,rad,max,each)=>area(r,at,rad,max,each,i,id,receipt);
  switch(id){
    case 'stock_needle':case 'needle_driver': direct(t||line(r,p,angle,14,.10)[0],total);break;
    case 'arc_splitter': {
      const first=t||line(r,p,angle,14,.1)[0];if(!first)break;
      const seen=new Set([first]);let from=point(r,first);if(cue)cue.path=adv==='cage_current'?[from]:[point(r,p),from];direct(first,.7*total);
      for(let k=0;k<3;k++){const next=bodies(r,from,7).find(e=>!seen.has(e));if(!next)break;seen.add(next);const nextFrom=point(r,next);if(cue)cue.path.push(nextFrom);direct(next,.4*total,from);from=nextFrom;}
      if(adv==='cage_current'){if(cue)cue.path.push(point(r,p));for(const e of bodies(r,p,4))shift(r,e,e.x-p.x,e.z-p.z,4);}
      break;
    }
    case 'splash_jacket': if(sight(r,p,center))splash(center,2.5,4,.50*total);break;
    case 'burn_thread': if(t && !pool(r,i,'burn',t,total*1.30,v*1.30,4,receipt,{from:point(r,p)}))direct(t,total*1.30);break;
    case 'pellet_fan': for(let k=0;k<7;k++)direct(line(r,p,angle+(k-3)*Math.PI/27,14,.12)[0],total*.20);break;
    case 'frag_lobber': {
      if(!sight(r,p,center))break;
      const obj={i,kind:'lob',from:point(r,p),at:point(r,center),until:r.time+.45,total,receipt,grid:adv==='residual_grid'};
      if(!push(r,obj))splash(center,2.5,5,.40*total);break;
    }
    case 'pulse_ring': {const radius=adv==='banked_pulse'?5+Math.min(3,100*(c.amount||0)/p.maxHp):5;if(cue)cue.radius=radius;splash(p,radius,6,.33*total);break;}
    case 'orbit_saws': {
      const thrown=adv==='orrery'&&c.type==='surge';if(cue)cue.thrown=thrown;
      if(!pool(r,i,'orbit',p,1.60*total,v*1.60,5,receipt,thrown?{thrown:r.time,angle}:{}))splash(p,3,1,total*1.6);break;
    }
    case 'seeker_rack': {
      const targets=bodies(r,p,12);if(t&&targets.includes(t))targets.unshift(...targets.splice(targets.indexOf(t),1));
      if(t&&!targets.includes(t))targets.unshift(t);
      for(let k=0;k<3 && targets.length;k++){
        const e=targets[k%targets.length],obj={i,kind:'seeker',target:e,from:point(r,p),at:point(r,p),remaining:total*.40,until:r.time+1.5,receipt};
        if(!push(r,obj))direct(e,obj.remaining);
      }break;
    }
    case 'shock_lance': {
      const length=14+(adv==='clear_band'?Math.min(12,4*r.acc.still):0);if(cue)cue.length=length;
      line(r,p,angle,length,.45).slice(0,3).forEach((e,j)=>direct(e,total*(j ? .5 : 1)));break;
    }
    case 'plate_cutter':putBreak(r,i,t,count,duration);break;
    case 'weak_signal':if(t)setMark(r,i,t,'weak',1,4*duration);break;
    case 'frost_vent': {
      const sites=adv==='cold_bus' && c.targets?.length?c.targets.filter(e=>legal(r,p,e)):[center];if(cue)cue.sites=sites.map(site=>point(r,site));
      for(const site of sites)if(sight(r,p,site))for(const e of bodies(r,site,4.5))setMark(r,i,e,'slow',.35,2*duration,site);break;
    }
    case 'stall_pin': if(t && !(t.runePinUntil>r.time)){
      if(ENEMIES[t.kind]?.boss||t.kind==='titan')setMark(r,i,t,'slow',.20,.6*duration);
      else {setMark(r,i,t,'stun',1,.6*duration);}
      t.runePinUntil=r.time+4;
    }break;
    case 'drag_hook': if(sight(r,p,center))for(const e of bodies(r,center,6).filter(movable).slice(0,3)){
      if(adv==='tow_line')shift(r,e,Math.cos(angle),Math.sin(angle),4);
      else shift(r,e,center.x-e.x,center.z-e.z,Math.min(4,distance(center,e)),center);
    }break;
    case 'mend_draw': {
      const doubled=adv==='last_call' && p.hp<p.maxHp*.30 && !(own.lastCall>r.time);
      if(doubled)own.lastCall=r.time+8;
      const amount=Math.min(p.maxHp*.01*E*G*(count+Number(doubled)),allowed(r.acc.healLog,r.time,p.maxHp*.06));
      if(amount<=0)break;const before=p.hp;r.heal(amount,spec.name,itemOrigin(i,id));const gain=p.hp-before;
      if(gain>0){r.acc.healLog.push({amount:gain,time:r.time});link(r,i,'heal',receipt.spent,{type:'heal',amount:gain,point:point(r,p)});}break;
    }
    case 'ward_cell': {
      const before=p.shield;r.grantShield(p.maxHp*.018*E*G*count,5*duration,p.maxHp*.40,itemOrigin(i,id));const gain=p.shield-before;
      if(gain>0){own.shield=(own.shield||0)+gain;own.shieldUntil=r.time+5*duration;
        r.acc.shatter=adv==='shatter_veil'?{i,until:own.shieldUntil,amount:total,receipt:{link,spent:0}}:null;
        link(r,i,'shield',receipt.spent,{type:'shield',amount:gain,point:point(r,p)});}break;
    }
    case 'thorn_shell': {
      const obj=pool(r,i,'thorn',p,total,v,6,receipt);if(obj)obj.strikes=Math.min(40,(obj.strikes||0)+4*count);else if(c.attacker)direct(c.attacker,total);break;
    }
    case 'cloak_film':case 'cadence_spring':case 'crit_lattice': own.until=r.time+(id==='cloak_film'?1.5:4)*duration;break;
    case 'coolant_spine': {
      const slot=['m1','m2','s','r'].sort((a,b)=>p.cd[b]-p.cd[a])[0];const n=Math.min(p.cd[slot],.4*count,allowed(r.acc.coolantLog,r.time,1));
      if(n>0){p.cd[slot]-=n;r.acc.coolantLog.push({amount:n,time:r.time});}break;
    }
  }
}
export const stunned=(r,e)=>marks(r,e,'stun')>0;
export function effectEvent(r,type,c,link){
  const p=r.player;
  if(type==='hit' && c.shieldLost>0){let lost=c.shieldLost;for(const row of p.pairs){if(!row.fx?.shield)continue;const take=Math.min(lost,row.fx.shield);row.fx.shield-=take;lost-=take;}}
  if(type==='hit' && legal(r,p,c.attacker))for(const obj of r.acc.objects){
    if(obj.kind!=='thorn'||obj.until<=r.time||!(obj.strikes>0))continue;
    const damage=obj.remaining*.35;obj.remaining-=damage;obj.strikes--;
    hit(r,c.attacker,damage,obj.i,'thorn_shell',p,poolReceipt(obj,.35));
  }
  if(type==='shieldBreak'){
    const q=r.acc.shatter;r.acc.shatter=null;
    if(q?.until>r.time)area(r,p,5,4,q.amount*.5,q.i,'shatter_veil',q.receipt);
    for(const row of p.pairs)if(row.fx)row.fx.shield=0;
  }
  if(type==='shield' && c.amount>0)r.acc.shatter=null;
  for(let i=0;i<p.pairs.length;i++){
    const row=p.pairs[i];if(row.lockUntil>r.time)continue;
    if(row.adv==='second_cycle' && type==='cast' && (c.origin?.slot??c.slot)==='r')for(const slot of ['m1','m2','s'])p.cd[slot]*=.75;
    if(row.adv==='open_interval' && type==='surge' && c.origin?.slot==='s' && c.distance>0){
      const a=c.angle??Math.atan2(c.dz,c.dx);if(!Number.isFinite(a))continue;
      const from=c.start??{x:p.x-Math.cos(a)*c.distance,z:p.z-Math.sin(a)*c.distance,fy:r.bodyY(p)};
      const rowfx=fx(row);if(c.first||!rowfx.crossed)rowfx.crossed=new Set();
      for(const e of line(r,from,a,c.distance+p.r,p.r))if(!rowfx.crossed.has(e.id)){rowfx.crossed.add(e.id);putBreak(r,i,e,1,power(r,row).duration,from);}
    }
  }
}
export function advanceEffects(r,dt,link){
  const p=r.player, state=r.acc;
  for(const row of p.pairs){
    const f=row.fx;if(!f)continue;
    if(f.shield && (!p.shield||f.shieldUntil<=r.time))stopShield(r,row);
    if(f.marks.size)for(const [e,m] of f.marks)if(e.dead||!Object.keys(m).some(k=>!k.endsWith('Value')&&m[k]>r.time))f.marks.delete(e);
    row.saturated=false;
  }
  // Iterate a snapshot: a grenade may create a field and a dead burn may transfer.
  for(const obj of [...state.objects]){
    const {i,kind}=obj,row=p.pairs[i];let done=false;
    if(kind==='lob'){
      if(r.time<obj.until)continue;done=true;
      if(sight(r,obj.from,obj.at)){
        const reserve=obj.grid ? .25 : 0;area(r,obj.at,2.5,5,.40*obj.total*(1-reserve),i,'frag_lobber',obj.receipt);
        if(obj.grid){Object.assign(obj,{kind:'field',until:r.time+2,next:r.time+.5,remaining:obj.total*reserve*2,steps:4});done=false;}
      }
    }else if(kind==='field'){
      if(r.time>=obj.next && obj.steps>0){const each=obj.remaining/obj.steps;obj.remaining-=each;obj.steps--;obj.next+=.5;
        const targets=bodies(r,obj.at,2.5).slice(0,5);for(const e of targets)hit(r,e,each/targets.length,i,'frag_lobber',obj.at,obj.receipt,true);}
      done=!obj.steps || r.time>obj.until+.5;
    }else if(kind==='seeker'){
      let t=obj.target;if(!legal(r,obj.at,t))t=bodies(r,obj.at,12)[0];
      if(!t || r.time>=obj.until)done=true;
      else {obj.target=t;const d=distance(obj.at,t),move=35*dt;
        if(d<=move+(t.r||0)){hit(r,t,obj.remaining,i,'seeker_rack',obj.at,obj.receipt);done=true;}
        else{obj.at.x+=(t.x-obj.at.x)/d*move;obj.at.z+=(t.z-obj.at.z)/d*move;}}
    }else if(kind==='thorn'){done=r.time>=obj.until||!obj.strikes||obj.remaining<1e-5;}
    else if(kind==='burn'||kind==='orbit'){
      if(kind==='burn'&&obj.owner.dead&&row.adv==='kiln_shell'){
        const next=bodies(r,obj.owner,7).find(e=>legal(r,obj.from,e));if(next)obj.owner=next;
      }
      if(kind==='burn'&&!legal(r,obj.from,obj.owner))done=true;
      if(!done && (r.time>=obj.next || r.time>=obj.until)){
        const elapsed=Math.max(0,r.time-obj.last);obj.next=r.time+(kind==='orbit'?.5:.25);obj.last=r.time;
        const share=r.time>=obj.until?1:1-2**(-elapsed);const amount=obj.remaining*share;obj.remaining-=amount;
        const receipt=poolReceipt(obj,share);
        if(kind==='burn')hit(r,obj.owner,amount,i,'burn_thread',obj.from,receipt,true);
        else {const travel=obj.thrown===undefined?0:Math.max(0,1-Math.abs(2*(r.time-obj.thrown)-1))*5;
          const site={x:p.x+Math.cos(obj.angle||0)*travel,z:p.z+Math.sin(obj.angle||0)*travel,fy:r.bodyY(p)};
          if(sight(r,p,site)){const targets=bodies(r,site,3).slice(0,3);for(const e of targets)hit(r,e,amount/targets.length,i,'orbit_saws',site,receipt,true);}}
      }
      done ||= r.time>=obj.until||obj.remaining<1e-5;
    }
    if(done)state.objects.splice(state.objects.indexOf(obj),1);
    else if(obj.cap && obj.remaining>=obj.cap-1e-7)row.saturated=true;
  }
}
