import { contact, areaContact } from './accessory-combat.js';
import { angleDiff, dist, dist2, project } from '../core/math.js';
import { MELEE_UP, LOW_TOP } from './data.js';
import { launchBurst, advanceBurst } from './planar-motion.js';
import { arenaOutside } from './boss.js';
import { clearRoute } from './skill-movement.js';

const pink = [1, 0.35, 0.5];
const distance = (a,b) => dist(a.x,a.z,b.x,b.z);
const slashReach = e => e.r + 1.5;
const visible = (raid,p,e) => raid.world.raycast(p.x,p.z,e.x,e.z,raid.bodyY(p)+1,raid.aimHeightOf(e),true,LOW_TOP) >= 1;
function reachable(raid,p,e,k,firstView) {
  if (!raid.isTarget(e) || !raid.inReachY(e,raid.bodyY(p),MELEE_UP)) return false;
  if (firstView) {
    const [x,y,w] = project(firstView,e.x,raid.aimHeightOf(e),e.z,[]);
    if (!(w > 0 && Math.abs(x) <= 1 && Math.abs(y) <= 1)) return false;
  } else if (distance(p,e) > k.range) return false;
  return visible(raid,p,e);
}
// Use the target's front, not a return point saved at cast. Repeated visits must change footing.
function foothold(raid,p,e) {
  const r = e.r + p.r + 0.12;
  for (const off of [0, 0.75, -0.75, 1.3, -1.3]) {
    const a = e.face + off, x = e.x + Math.cos(a)*r, z = e.z + Math.sin(a)*r;
    if (dist(p.x,p.z,x,z) < p.r / 2 || !raid.sameLevel({x,z},e) || !clearRoute(raid.world,p,x,z,p.r)) continue;
    return {x,z};
  }
  return null;
}
function firstTarget(raid,p,input,k) {
  const dx = input.aimX-p.x, dz = input.aimZ-p.z, l = Math.hypot(dx,dz);
  if (!l) return null;
  const bearing = Math.atan2(dz,dx);
  const hits = raid.enemies.filter(e => {
    const x = e.x-p.x, z = e.z-p.z;
    return raid.isTarget(e) && x*dx+z*dz > 0 && Math.abs(angleDiff(bearing,Math.atan2(z,x))) <= k.halfArc;
  });
  const cursor = e => dist2(e.x,e.z,input.aimX,input.aimZ);
  const perp = e => Math.abs((e.x-p.x)*dz-(e.z-p.z)*dx)/l;
  hits.sort((a,b) => cursor(a)-cursor(b) || perp(a)-perp(b) || distance(p,a)-distance(p,b));
  return hits.find(e => reachable(raid,p,e,{...k,range:k.rangeBase??k.range},input.vp) && foothold(raid,p,e));
}
function nextTarget(raid,p,c) {
  const heading = e => Math.abs(angleDiff(p.face, Math.atan2(e.z-p.z,e.x-p.x)));
  return raid.enemies.filter(e => reachable(raid,p,e,c.k) && foothold(raid,p,e)).sort((a,b) =>
    (c.visits.get(a.id) || 0) - (c.visits.get(b.id) || 0) || Number(b.st.exposedT > 0) - Number(a.st.exposedT > 0) || distance(p,a)-distance(p,b) || heading(a)-heading(b))[0];
}
function cue(raid,c,target) {
  const p = raid.player;
  c.from = { x:p.x, z:p.z, fy:raid.bodyY(p), r:p.r };
  const site = foothold(raid,p,target);
  const dx = site.x - p.x, dz = site.z - p.z;
  c.flight = launchBurst(dx, dz, Math.hypot(dx,dz), c.k.spacing);
  c.target = target; c.lastStep = raid.time; c.due = raid.time + c.k.spacing;
  raid.emit({t:'ring', x:target.x,z:target.z,r:target.r+0.4,col:pink,life:c.k.spacing,k:3});
}
export function latchcut(raid,p,input,k) {
  if (p.chain || p.momentum < k.cost) return false;
  const target = firstTarget(raid,p,input,k);
  if (!target) return false;
  const c = p.chain = { k,ticket:raid.ticket, left: Math.floor(p.momentum/k.cost) + k.freeLandings, visits:new Map(), landings:0, echo:raid.asp.has('twinned') && p.momentum >= 100 };
  // Keep the cast frame for the first cue as the camera follows the leap.
  c.firstView = input.vp?.slice();
  cue(raid,c,target);
  raid.onVfxWarning?.('latchcut',p,c,p,()=>p.chain===c && c.target && !c.target.dead ? c.due-raid.time : 0);
}
function pulse(raid,p,k,ticket) {
  const spend=areaContact(raid,ticket,p,k.radius);
  let hit = false;
  raid.emit({t:'ring',cast:'shear',fy:raid.bodyY(p),x:p.x,z:p.z,r:k.radius,col:pink,life:0.22,k:3});
  raid.forRadius(p.x,p.z,k.radius,e => {
    if (!raid.isTarget(e) || !visible(raid,p,e)) return;
    hit = true; raid.playerHit(e,k.damage,'skill',{source:'Shearwake',direct:!!ticket,melee:true});
    if (e.dead) return;
    if (!e.st.fray) e.st.fray = { next:raid.time + k.frayBeat };
    e.st.fray.end = raid.time + k.frayTime;
  },{up:MELEE_UP});
  spend?.();
  if (hit) raid.addMomentum(k.gain);
}
export function shearwake(raid,p,_input,k) {
  p.storm = { k, next:raid.time + k.beat, end:raid.time + k.duration };
  raid.setCd('r',k.cd); raid.sfx('ult'); pulse(raid,p,k,raid.ticket);
}
function landCut(raid,p,c,e) {
  const sx=c.from.x, sz=c.from.z, base=c.k.damage + c.k.perPoint*p.momentum, exposed=e.st.exposedT>0;
  // The last two leaps are free even if momentum was gained after the cast.
  const payment = c.left > c.k.freeLandings ? Math.min(c.k.cost,p.momentum) : 0;
  p.momentum -= payment; p.momT=raid.time;
  p.face=Math.atan2(e.z-p.z,e.x-p.x); p.swingT=0.2;
  raid.emit({t:'beam',x:sx,z:sz,x2:p.x,z2:p.z,col:pink,life:0.18,w:0.22,k:4});
  raid.emit({t:'slash',x:p.x,z:p.z,r:slashReach(e),half:1.2,angle:p.face,col:pink}); const sound=raid.sfx('slash3');
  if(!c.landings) raid.onPresentation?.('latchcut',p,p,null,[sound],c);
  const crits = c.echo ? new Map() : null;
  raid.castCrits=crits;
  const spend=!c.landings && contact(raid,c.ticket,p,[e]);
  raid.playerHit(e,base,'skill',{source:'Latchcut',direct:true,melee:true,m2:true,spend:exposed?'exposed':null});
  if(spend)spend();raid.castCrits=null;
  if (exposed) {
    e.st.exposedT=0; raid.consume(e);
    if (!c.fragment && raid.skillBuild.rules.fragment === 'ahead') { c.fragment=true; raid.dropFragment(e,e.x-p.x,e.z-p.z); }
  }
  if (c.echo) raid.after(0.3,() => {
    if (!raid.isTarget(e) || p.dead) return;
    raid.copyCrits=crits; raid.copying=true;
    raid.playerHit(e,base*0.4,'skill',{source:'Latchcut',melee:true,m2:true,spend:'exposed'});
    raid.copying=false; raid.copyCrits=null;
  });
  c.visits.set(e.id,++c.landings); c.left--;
  if (payment > 0 && p.storm && raid.time < p.storm.end-1e-9) pulse(raid,p,p.storm.k);
}
export function tickBlade(raid,p) {
  const c=p.chain, s=p.storm, now=raid.time+1e-9;
  if (c && !c.target && !p.breakChain) {
    const next = nextTarget(raid,p,c);
    if (next) cue(raid,c,next); else p.chain = null;
  } else if (c?.target) {
    const e = c.target, flight = c.flight;
    const valid = raid.enemies.includes(e) && reachable(raid,c.from,e,c.landings ? c.k : {...c.k,range:c.k.rangeBase??c.k.range},c.landings ? null : c.firstView);
    // Commit each leap to its chosen footing; other forces can displace the operator.
    // Clear the whole swept body before advancing, including terrain changed since takeoff.
    let blocked = false;
    if (valid) advanceBurst(flight, raid.time - c.lastStep, (dx, dz) => {
      const x = p.x + dx, z = p.z + dz, w = raid.world, arena = raid.bossArena;
      blocked = !clearRoute(w,p,x,z,p.r) || (arena?.sealed && arenaOutside(arena,x,z,-0.6));
      if (!blocked) { p.x += dx; p.z += dz; w.resolveCircle(p,p.r); p.moving = true; }
    });
    c.lastStep = raid.time;
    if (!valid || blocked || !flight.t) {
      // A lost cue stops on legal ground. Pay only for a live body still inside the
      // slash at the resolved footprint; never snap to a fleeing body or back to takeoff.
      if (valid && !blocked && distance(p,e) <= slashReach(e) && raid.inReachY(e,raid.bodyY(p),MELEE_UP) && visible(raid,p,e)) landCut(raid,p,c,e);
      c.target = null; c.flight = null;
      if (!c.landings || !c.left) p.chain = null;
    }
  }
  if (s) {
    while (s.next < s.end-1e-9 && s.next <= now) { s.next += s.k.beat; pulse(raid,p,s.k); }
    if (now >= s.end) p.storm=null;
  }
}
export function tickFray(raid,e) {
  const f=e.st.fray, k=raid.skillBuild.slots.r.params, now=raid.time+1e-9;
  while (!e.dead && f.next <= now && f.next <= f.end+1e-9) { f.next+=k.frayBeat; raid.playerHit(e,k.frayDamage,'dot',{source:'Red Fray',melee:true}); }
  if (now >= f.end) e.st.fray=null;
}
