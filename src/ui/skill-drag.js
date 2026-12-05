import { CLASS_RESOURCE } from '../sim/skill-data.js';
import { CHEST } from '../sim/data.js';
import { isLocked } from '../sim/locks.js';
import { latchcutTarget } from '../sim/blade.js';
import { piercingContacts } from '../sim/skills.js';
import { clampAim, landing } from '../sim/skill-movement.js';
import { sentrySite, openingTargets } from '../sim/switchyard.js';
import { skillFamily, skillSlots } from './skill-families.js';
import { seekCandidates, seekTarget, clusterPoint, sentryPoint } from './skill-seek.js';

export function armSkill(action, rect, x, y, time, held, recent) {
  const age = time - recent?.liftedAt;
  const target = held ?? (age >= 0 && age <= 600 ? recent.target : null);
  return { action, startX:x, startY:y, x, y, time, cx:rect.left+rect.width/2, cy:rect.top+rect.height/2,
    radius:rect.width*1.6, aimed:false, target };
}
export function sampleSkill(g, x, y, time) {
  return { ...g, x, y, aimed:g.aimed || Math.hypot(x-g.startX,y-g.startY)>12 || time-g.time>=180 };
}
export function overCancel(g, box) {
  return g.aimed && box?.width>0 && g.x>=box.left && g.x<=box.right && g.y>=box.top && g.y<=box.bottom;
}

// Invert the two projected ground axes at the operator. Perspective depth corrects
// their apparent lengths, so a diagonal on the glass keeps its screen bearing.
function groundVector(scene, raid, dx, dy, w, h) {
  const p=raid.player, y=raid.bodyY(p)+CHEST, at=[], east=[], south=[];
  const project=(x,z,out)=>scene.toScreen(x,y,z,w,h,out);
  if (!project(p.x,p.z,at) || !project(p.x+1,p.z,east) || !project(p.x,p.z+1,south)) return null;
  const ex=(east[0]-at[0])*(east[2]??1), ey=(east[1]-at[1])*(east[2]??1);
  const sx=(south[0]-at[0])*(south[2]??1), sy=(south[1]-at[1])*(south[2]??1), det=ex*sy-ey*sx;
  if (Math.abs(det)<1e-8) return null;
  return [(dx*sy-dy*sx)/det,(dy*ex-dx*ey)/det];
}
// Latchcut's first leap can pick anywhere visible; its short authored range is for subsequent leaps.
function fanReach(raid, scene, ux, uz, w, h, fallback) {
  if (!scene.cam.vp) return fallback;
  const p=raid.player, out=[], y=raid.bodyY(p)+CHEST;
  let lo=0, hi=raid.world.size*Math.SQRT2;
  for (let i=0;i<14;i++) {
    const d=(lo+hi)/2;
    if (scene.toScreen(p.x+ux*d,y,p.z+uz*d,w,h,out) && out[0]>=0 && out[0]<=w && out[1]>=0 && out[1]<=h) lo=d;
    else hi=d;
  }
  return lo;
}

function canReachPick(behavior, body, raid, sight, params) {
  const p=raid.player, aim={aimX:body.x, aimZ:body.z, aimY:raid.aimHeightOf(body)};
  if (behavior==='latchcut') return latchcutTarget(raid,p,{...aim,vp:sight.vp},params)===body;
  if (behavior==='plagueBurst') {
    // The infection picks by X/Z, not ID. At exactly overlapping coordinates
    // the first visible host wins even if it is on another storey.
    return raid.nearestTarget(body.x,body.z,params.aimRadius,e=>e.x===body.x && e.z===body.z
      && raid.seesBody(p.x,p.z,raid.bodyY(p)+CHEST,e))===body;
  }
  if (behavior!=='piercingLine') return true;
  const x=body.x-p.x, z=body.z-p.z, d=Math.hypot(x,z);
  return d>0 && piercingContacts(raid,p,x/d,z/d,params,aim).hits.includes(body);
}

// A refused tap must not turn a simultaneous manual shot. Keep the action edge
// for the kit to adjudicate; allow cooldowns and income due on this 60 Hz step.
function unavailable(raid, action, slot, behavior, k) {
  const p=raid.player, step=1/60;
  const cell=behavior==='piercingLine' && p.cells>0 && !raid.m2Down;
  if (isLocked(raid,action) || p.dead || p.air || p.hidden || p.dash?.t>step || p.channel?.t>step
      || (p.cd[slot]>step && !cell)) return true;
  if (behavior==='latchcut') return !!p.chain || p.momentum<k.cost;
  if (behavior==='fuseTack') return !p.charges;
  if (behavior==='deploySentry') {
    const r=CLASS_RESOURCE.summoner;
    return p.reserve+step*(r.passive+p.speed*p.loadMul*r.travel)+1e-9<k.cost;
  }
  if (behavior==='switchyardFlight') return raid.time+step+1e-9<p.ultFloorUntil
    || p.radio+3*step*raid.summons.filter(s=>s.post).length+1e-9<k.launch;
  return false;
}

// Read-only projection. Only an empty target pick suppresses the input edge;
// ordinary refusals still pass through the existing cast and resource checks.
export function resolveSkill(g, raid, scene, sight, w, h) {
  const p=raid.player, slot=skillSlots[g.action], def=raid.skillBuild?.slots[slot];
  const behavior=def?.behavior ?? slot, k=def?.params ?? {}, family=skillFamily(behavior);
  if (!family || family==='manual') return null;
  if (family==='movement' || family==='self') return {family};
  const dx=g.x-g.cx, dy=g.y-g.cy, length=Math.hypot(dx,dy), reach=g.aimed?Math.min(1,length/g.radius):1;
  const vector=g.aimed && length && groundVector(scene,raid,dx,dy,w,h);
  let [ux,uz]=vector || [sight.aimX-p.x,sight.aimZ-p.z];
  if (!Math.hypot(ux,uz)) { ux=Math.cos(p.face); uz=Math.sin(p.face); }
  const l=Math.hypot(ux,uz); ux/=l; uz/=l;
  const range=behavior==='latchcut'?fanReach(raid,scene,ux,uz,w,h,k.range):k.range??k.distance;
  const distance=range*(family==='direction'?1:reach);
  const quick=!g.aimed && behavior!=='lunge'; // Lunge has its own stick-first rule in input.
  let chosen=null;
  if (quick) {
    let rows=seekCandidates(raid,scene,sight,w,h,behavior==='latchcut' && sight.vp ? Infinity : range);
    chosen=family==='ground' || behavior==='barrage'
      ? clusterPoint(rows,k.openingRadius??k.radius??k.footprint,g.target,behavior==='barrage'?k.halfArc:null)
      : seekTarget(rows,g.target);
    // These skills have a narrower physical reach than the floor projection:
    // the blade needs a landing and the beam can end in midair or at a bystander.
    while (chosen && !canReachPick(behavior,chosen,raid,sight,k)) {
      rows=rows.filter(({body})=>body!==chosen);
      chosen=seekTarget(rows,g.target);
    }
  }
  if (quick && unavailable(raid,g.action,slot,behavior,k)) return {family,empty:family==='pick' && !chosen};
  const aim={aimX:p.x+ux*distance,aimZ:p.z+uz*distance,aimY:NaN,aimPick:0};
  if (chosen) {
    aim.aimX=chosen.x; aim.aimZ=chosen.z; aim.aimY=raid.aimHeightOf(chosen);
    if (behavior==='deploySentry') [aim.aimX,aim.aimZ]=sentryPoint(p,chosen);
    if (family==='direction') {
      const dx=chosen.x-p.x,dz=chosen.z-p.z,d=Math.hypot(dx,dz);
      if (d) { ux=dx/d; uz=dz/d; }
    }
  } else if (!g.aimed && behavior === 'piercingLine' && Number.isFinite(sight.aimY)) {
    // Extending a quick tap to full range must not flatten a shoulder sight.
    const chest = raid.bodyY(p) + CHEST;
    aim.aimY = chest + raid.lineOfFire(p.x,p.z,chest,null,sight).k * range;
  }
  const ring={x:p.x,z:p.z,r:range};
  let target=null, shape, dashed=false, lit=false;
  if (family==='pick') {
    if (behavior==='latchcut') {
      target=quick ? chosen : latchcutTarget(raid,p,{...aim,vp:sight.vp},k);
      shape={...ring,angle:Math.atan2(aim.aimZ-p.z,aim.aimX-p.x),half:k.halfArc};
    } else {
      target=quick ? chosen : raid.nearestTarget(aim.aimX,aim.aimZ,k.aimRadius,e=>Math.hypot(e.x-p.x,e.z-p.z)<=range && raid.seesBody(p.x,p.z,raid.bodyY(p)+CHEST,e));
      shape={x:aim.aimX,z:aim.aimZ,r:k.aimRadius};
    }
    if (target) Object.assign(aim,{aimX:target.x,aimZ:target.z,aimY:raid.aimHeightOf(target),aimPick:target.id});
    dashed=!target;
  } else if (family==='ground') {
    let x=aim.aimX,z=aim.aimZ;
    if (behavior==='fuseTack' || behavior==='witherCloud') {
      [x,z]=landing(raid,p,...clampAim(p,aim,range));
      dashed=behavior==='fuseTack' && (!p.charges || !raid.world.circleFree(x,z,.25));
    } else if (behavior==='deploySentry') {
      const site=sentrySite(raid,aim); if(site) ({x,z}=site);
      dashed=!site || p.reserve+1e-9<k.cost;
    } else dashed=!openingTargets(raid,p,aim,k).length;
    shape={x,z,r:k.openingRadius??k.footprint??k.radius};
    dashed ||= p.cd[slot]>0 || p.dead || !!(p.air || p.hidden || p.dash || p.channel) || isLocked(raid,g.action);
  } else {
    // Tree variants retain their movement rules. Show the actual travel even
    // when it differs from the sight that was chosen for the release.
    if (behavior==='barrage') aim.skillBarrageBearing=Math.atan2(uz,ux);
    if (behavior==='chainStep') {
      aim.skillDodgeDir={mx:ux,mz:uz};
      if (raid.skillBuild.rules.backsight) { ux=-ux; uz=-uz; }
    } else if (behavior==='lunge' && raid.skillBuild.rules.crossStep && Math.hypot(sight.mx,sight.mz)>.1) {
      [ux,uz]=raid.dodgeDir(sight);
    }
    shape=behavior==='barrage'?{...ring,angle:Math.atan2(uz,ux),half:k.halfArc}
      : {x:p.x,z:p.z,lane:{x:p.x,z:p.z,ux,uz,len:range,hw:k.width??k.radius??p.r}};
    lit=behavior==='piercingLine'
      ? piercingContacts(raid,p,ux,uz,k,aim).hits.some(e=>raid.isTarget(e) && !raid.humanLooking(e))
      : raid.enemies.some(e=>{
      const x=e.x-p.x,z=e.z-p.z,along=x*ux+z*uz,side=Math.abs(x*uz-z*ux);
      return raid.isTarget(e) && along>=0 && (shape.lane ? along<=range && side<=shape.lane.hw+e.r : Math.hypot(x,z)<=range && Math.atan2(side,along)<=k.halfArc)
        && raid.sameLevel(p,e) && raid.seesBody(p.x,p.z,raid.bodyY(p)+CHEST,e);
    });
  }
  return {family, aim, target, chosen, ring, shape, dashed, lit, empty:family==='pick' && !target, noTarget:quick && family==='pick' && !target};
}
