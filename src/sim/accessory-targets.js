import { advanceContact, contactMotion } from './contact-motion.js';
import { ENEMIES } from './data.js';
import { atShelter } from './shelter.js';

export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const point = (r,b) => ({x:b.x,z:b.z,fy:r.bodyY(b)});
export const sight = (r,a,b) => r.sameLevel(a,b) && r.world.hasLos(a.x,a.z,b.x,b.z,r.bodyY(a)+1,r.aimHeightOf(b));
const geometry = (r,at,e) => r.isTarget(e) && !r.humanLooking?.(e) && r.inReachY(e,r.bodyY(at)) && sight(r,at,e);
export const legal = (r,at,e) => !!e && r.enemies.includes(e) && geometry(r,at,e);
export const movable = e => !e.readerTether && !atShelter(e) && e.kind!=='titan' && !ENEMIES[e.kind]?.boss && !ENEMIES[e.kind]?.structure;
export const bodies = (r,at,rad) => r.enemies.filter(e=>distance(at,e)<=rad+(e.r||0) && geometry(r,at,e)).sort((a,b)=>distance(a,at)-distance(b,at)||a.id-b.id);
export const active = r => !r.over && !r.driving && !r.player.dead;
const rng = r => r.acc.rng ??= r.rCombat.fork('accessory direction');
export function choose(r,c,seq) {
  const p=r.player, at=c.point || (Number.isFinite(c.x+c.z)?c:p);
  let target=[c.target,c.attacker].find(e=>legal(r,p,e));
  const scanned=c.targets?.filter(e=>legal(r,p,e));
  if (!target && scanned?.length) target=scanned[seq%scanned.length];
  for (const center of at===p?[p]:[at,p]) {
    if(target)break;
    if(!sight(r,p,center))continue;
    const near=bodies(r,center,12).filter(e=>distance(e,center)<=12 && legal(r,p,e));
    const tied=near.filter(e=>Math.abs(distance(e,center)-distance(near[0],center))<1e-7);
    if(tied.length)target=tied.length===1?tied[0]:rng(r).pick(tied);
  }
  const angle=(c.type==='surge'||c.type==='walk') && Number.isFinite(c.angle)?c.angle:target?Math.atan2(target.z-p.z,target.x-p.x):rng(r).range(-Math.PI,Math.PI);
  const end=target?point(r,target):{x:p.x+Math.cos(angle)*12,z:p.z+Math.sin(angle)*12,fy:r.bodyY(p)};
  return {target,angle,end};
}
export function line(r,from,angle,length,width) {
  const dx=Math.cos(angle),dz=Math.sin(angle);
  return bodies(r,from,length).map(e=>({e,t:(e.x-from.x)*dx+(e.z-from.z)*dz,h:Math.abs((e.x-from.x)*dz-(e.z-from.z)*dx)}))
    .filter(({e,t,h})=>t>=0 && t<=length && h<=width+(e.r||0)).sort((a,b)=>a.t-b.t||a.e.id-b.e.id).map(v=>v.e);
}
export function shift(r,e,dx,dz,length,focus=null) {
  if (!legal(r,r.player,e) || !movable(e)) return;
  const d = Math.hypot(dx,dz);
  if (!d || length <= 0) return;
  const motion = contactMotion(dx/d, dz/d, length, !!focus);
  if (focus) motion.focus = {x:focus.x, z:focus.z};
  (e.contactMotions ??= []).push(motion);
}
export function stepContacts(r, e, dt) {
  if (!legal(r,r.player,e) || !movable(e)) { delete e.contactMotions; return; }
  for (const m of e.contactMotions) {
    let travel = advanceContact(m, dt);
    if (m.focus) {
      const room = (m.focus.x - e.x) * m.ux + (m.focus.z - e.z) * m.uz;
      if (travel >= room) { travel = Math.max(0, room); m.left = 0; }
    }
    const steps = Math.ceil(travel / 0.25), dx = m.ux * travel, dz = m.uz * travel;
    for (let i = 0; i < steps; i++) {
      if (!sight(r, e, { x: e.x + dx / steps, z: e.z + dz / steps }) ||
          !r.stepEnemy(e, dx / steps, dz / steps)) { m.left = 0; break; }
    }
  }
  if (e.contactMotions.some(m => !m.left)) {
    e.contactMotions = e.contactMotions.filter(m => m.left);
    if (!e.contactMotions.length) delete e.contactMotions;
  }
}
