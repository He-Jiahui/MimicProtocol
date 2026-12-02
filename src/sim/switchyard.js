import { contact } from './accessory-combat.js';
import { angleDiff, dist, TAU } from '../core/math.js';
import { CHEST, LOW_TOP } from './data.js';
import { CLASS_RESOURCE } from './skill-data.js';
import { clampAim, landing, dodge, clearRoute, lobHeight } from './skill-movement.js';

const R = CLASS_RESOURCE.summoner, gold = [1, 0.8, 0.3];
const distance = (a, b) => dist(a.x, a.z, b.x, b.z);
const posts = (raid) => raid.summons.filter(s => s.post && s.hp > 0 && s.t > 0);
const spatial = (raid, a, b) => Math.hypot(a.x - b.x, raid.bodyY(a) - raid.bodyY(b), a.z - b.z);
const signal = (raid, gun) => Math.max(0, Math.min(3, (30 - spatial(raid, raid.player, gun)) / 8));
export function signalLinks(raid) {
  return posts(raid).map(gun => signal(raid, gun)).filter(Boolean).sort((a, b) => b - a);
}
// Both terms run until their post expires. While they overlap, discount half the weaker one.
function signalIncome(raid, seconds) {
  let total = 0, sharedTime = seconds, weaker = Infinity, count = 0;
  for (const gun of raid.summons) {
    if (!gun.post || gun.hp <= 0 || gun.t <= 0) continue;
    const rate = signal(raid, gun), life = Math.min(seconds, gun.t);
    total += rate * life; count++;
    weaker = Math.min(weaker, rate); sharedTime = Math.min(sharedTime, life);
  }
  return total - (count === 2 ? 0.5 * weaker * sharedTime : 0);
}
export function gainReserve(p, n) { p.reserve = Math.min(R.reserveMax, p.reserve + n); }
export function fieldIncome(raid, dt, walked) {
  const p = raid.player;
  gainReserve(p, dt * R.passive + walked * R.travel);
  p.radio = Math.min(R.radioMax, p.radio + signalIncome(raid, dt));
}
// Slide a fan across sorted bearings, repeating the circle so a group can straddle ±π.
// Center the fan on its outermost targets; equally populated groups favor the shorter turn.
export function sentryFacing(bearings, halfArc, previous) {
  if (!bearings.length) return previous;
  const sorted = bearings.slice().sort((a, b) => a - b);
  const circle = sorted.concat(sorted.map(a => a + TAU));
  let facing = previous, bestCount = 0, bestTurn = Infinity;
  for (let left = 0, right = 0; left < sorted.length; left++) {
    while (right < left + sorted.length && circle[right] - circle[left] <= 2 * halfArc) right++;
    const count = right - left, center = (circle[left] + circle[right - 1]) / 2;
    const turn = Math.abs(angleDiff(previous, center));
    if (count > bestCount || (count === bestCount && turn < bestTurn)) {
      bestCount = count; bestTurn = turn; facing = center;
    }
  }
  return facing;
}
// Preview and cast resolve the same footprint; list order is construction order, including rebuilds.
export function sentrySite(raid, input) {
  const p = raid.player, k = raid.skillBuild.slots.m2.params, guns = posts(raid), w = raid.world;
  let x = input.aimX, z = input.aimZ;
  if (!Number.isFinite(x + z) || dist(p.x, p.z, x, z) > k.range + 1e-9 || w.cell(x,z) !== 0) return null;
  const byDistance = guns.map(gun => ({ gun, d: dist(x, z, gun.x, gun.z) })).sort((a, b) => a.d - b.d);
  const footprint = byDistance.find(({ gun, d }) => d <= k.footprint && raid.sameLevel(gun, { x, z }));
  let outgoing = null;
  if (footprint) {
    outgoing = footprint.gun;
    ({ x, z } = outgoing);
  } else if (guns.length >= k.capacity) {
    outgoing = guns[0];
    if (raid.skillBuild.rules.swap === 'near') outgoing = byDistance[0].gun;
    if (raid.skillBuild.rules.swap === 'far') outgoing = byDistance.find(g => g.d === byDistance.at(-1).d).gun;
  }
  if (dist(p.x,p.z,x,z) > k.range + 1e-9 || !clearRoute(w, p, x, z, p.r)) return null;
  return { x, z, outgoing };
}
export function deploySentry(raid, p, input, k) {
  if (raid.copying) return false; // A Twinned post echoes a shot from the paid gun.
  const site = sentrySite(raid, input);
  if (!site || p.reserve + 1e-9 < k.cost) return false;
  if (site.outgoing) raid.removeSummon(site.outgoing);
  // Post along the operator's aim until the first target is acquired.
  const lane = dist(p.x, p.z, site.x, site.z) > 1e-6 ? Math.atan2(site.z - p.z, site.x - p.x) : p.face;
  const gun = raid.addSummon('sentry', site.x, site.z, k.duration, k, { post: true, lane });
  p.reserve = Math.max(0, p.reserve - k.cost);
  raid.emit({ t: 'ring', x: gun.x, z: gun.z, r: 1.5, col: gold, k: 3 });
  raid.sfx('deploy'); raid.setCd('m2', k.cd);
  return gun;
}
export function tacticalHop(raid, p, input, k) {
  const boost = () => {
    for (const gun of posts(raid)) if (spatial(raid, gun, p) <= k.buffRange) {
      gun.buffT = k.buffTime; gun.buffSpeed = k.buffSpeed;
      raid.emit({ t: 'ring', x: gun.x, z: gun.z, r: 1.6, col: gold, k: 3 });
    }
  };
  const parting = raid.skillBuild.rules.parting;
  if (parting) boost();
  dodge(raid, input, k, () => {
    if (!parting) boost();
    if (activeWing(raid)) raid.wing.cueUntil = raid.time + k.buffTime;
  });
}
export function activeWing(raid, at = raid.time) { return raid.wing && at < raid.wing.end - 1e-9 ? raid.wing : null; }
export function aircraft(wing, i, at) {
  const a = (at - wing.start) * 2 * Math.PI / wing.k.duration + i * 2 * Math.PI / wing.k.count;
  return { x: wing.x + Math.cos(a) * wing.k.circuit, z: wing.z + Math.sin(a) * wing.k.circuit, face: a + Math.PI / 2 };
}
function bombTargets(raid, x, z, radius) {
  const w = raid.world, y = w.floorAt(x, z), found = [];
  raid.forRadius(x, z, radius, e => {
    if (raid.isTarget(e) && !raid.aloft(e) && (!e.flier || e.mode === 'grounded') && raid.sameLevel({x, z, fy:y}, e) && w.raycast(x,z,e.x,e.z,y + 0.2,raid.aimHeightOf(e),true,LOW_TOP) >= 1) found.push(e);
  });
  return found;
}
function explode(raid, x, z, radius, damage, targets = bombTargets(raid,x,z,radius), shake = 0.2, direct=false) {
  for (const e of targets) raid.playerHit(e, damage, 'skill', { source: 'Switchyard Flight', direct, spend: 'mark', fx: x, fz: z });
  raid.emit({ t: 'explode', cast: 'airstrike', x, z, r: radius, col: gold, shake }); raid.sfx('blast',x,z);
}
function buyPass(raid, price) {
  raid.player.radio = Math.max(0, raid.player.radio - price); gainReserve(raid.player, R.refund); raid.payoff('bomb');
}
export function switchyardFlight(raid, p, input, k) {
  const x = input.aimX, z = input.aimZ, w = raid.world;
  if (activeWing(raid) || p.cd.r > 0 || raid.time + 1e-9 < p.ultFloorUntil || p.radio + 1e-9 < k.launch || !Number.isFinite(x + z) || dist(x,z,p.x,p.z) > k.range + 1e-9 || w.cell(x,z) !== 0 ||
      w.raycast(p.x,p.z,x,z,raid.bodyY(p) + CHEST,w.floorAt(x,z) + 0.1,true,LOW_TOP) < 1) return false;
  const targets = bombTargets(raid,x,z,k.openingRadius);
  if (!targets.length) return false;
  buyPass(raid, k.launch);
  raid.wing = { x, z, k, start: raid.time, end: raid.time + k.duration, last: raid.time, passes: 1, cueUntil: -Infinity,
    nextFree: raid.time + k.freeBeat, drops: 0, freeK: { ...k, damage: k.freeDamage, radius: k.freeRadius } };
  const spend=contact(raid,raid.ticket,{x,z},targets);
  explode(raid,x,z,k.openingRadius,k.opening,targets,.2,true);spend?.(); raid.sfx('ult'); raid.setCd('r',k.cd);
}
export function dropReady(raid, x, z, wing, at = raid.time) {
  return !!wing && activeWing(raid, at) === wing && wing.passes < 8 && at + 1e-9 >= wing.last + wing.k.beat && raid.player.radio + signalIncome(raid, Math.max(0, at - raid.time)) + 1e-9 >= wing.k.bomb && distance(wing,{x,z}) <= wing.k.area && raid.world.cell(x,z) === 0;
}
export function grenadeSite(raid, input) {
  const k = raid.skillBuild.slots.m1.params, p = raid.player;
  return landing(raid,p,...clampAim(p,input,k.range));
}
// Forecast only the present arc. Moving bodies, lost signal or an earlier release can still
// change the result before impact. A known airborne interception cannot advertise a paid pass.
export function grenadePreview(raid, input) {
  const p = raid.player, k = raid.skillBuild.slots.m1.params, wing = activeWing(raid);
  const [x, z] = grenadeSite(raid, input);
  let paid = dropReady(raid, x, z, wing, raid.time + k.flight);
  if (paid) {
    const dx = x - p.x, dz = z - p.z, len2 = dx * dx + dz * dz;
    for (const e of raid.enemies) {
      if (e.dead || e.untargetable || !raid.aloft(e)) continue;
      const t = len2 ? Math.max(0, Math.min(1, ((e.x-p.x)*dx + (e.z-p.z)*dz) / len2)) : 0;
      if (dist(p.x + dx*t, p.z + dz*t, e.x, e.z) > e.r + 0.35) continue;
      const y = lobHeight(raid.bodyY(p) + 1.3, raid.world.floorAt(x,z) + 0.1, k.rise, t);
      const [low, high] = raid.bodySpan(e);
      if (low <= y && y <= high) { paid = false; break; }
    }
  }
  return { x, z, paid, radius: paid ? wing.k.radius : k.radius };
}
export function markerGrenade(raid, p, input, k) {
  const ticket=raid.ticket; p.cd.m1 = k.interval;
  const [tx,tz] = grenadeSite(raid,input), wing = activeWing(raid), a = Math.atan2(tz-p.z,tx-p.x), ink = raid.skillBuild.rules.ink;
  raid.lob(p.x,p.z,tx,tz,k.flight,gold,(x,z,y) => {
    const air = y === undefined ? null : { y: y - 0.5 }, near = [];
    const burst = { t:'explode', x,z,y,r:k.radius,col:gold,shake:0.08 };
    raid.emit(burst);
    const pop = raid.sfx('pop',x,z);
    // The shell is the live wind-up; only its actual endpoint owns the stamp.
    raid.onPresentation?.('markerGrenade',null,{x,z,ay:y,face:a},null,[burst,pop]);
    raid.noise(x,z,k.noise);
    let struck = null, sd = Infinity;
    raid.forRadius(x,z,0.2,e => { const d = dist(e.x,e.z,x,z); if (d < sd) { sd = d; struck = e; } },air);
    const candidates=[];raid.forRadius(x,z,k.radius,e=>candidates.push(e),air);
    const spend=contact(raid,ticket,{x,z},candidates);
    if (ink === 'pin' && raid.inkHost) raid.inkHost.st.markT = 0;
    raid.forRadius(x,z,k.radius,e => {
      const valid = raid.isTarget(e);
      raid.playerHit(e,k.damage,'ballistic',{ source: 'Marker Grenade', direct:true, aimed: false, area: true, fx:x, fz:z });
      const side = Math.abs((e.z-z)*Math.cos(a) - (e.x-x)*Math.sin(a));
      if (valid && raid.isTarget(e) && (ink !== 'fork' || (side >= k.radius / 3 && side <= k.radius * 2 / 3))) near.push(e);
    },air);
    spend?.();
    near.sort((a,b) => distance(a,{x,z}) - distance(b,{x,z}));
    for (const e of near.slice(0,ink === 'pin' ? 1 : k.targets)) {
      e.st.markT = ink === 'pin' ? Infinity : k.brandTime;
      if (ink === 'pin') raid.inkHost = e;
    }
    if (y !== undefined || !dropReady(raid,x,z,wing)) return;
    const r = wing.k, origin = aircraft(wing, wing.passes % r.count, raid.time);
    buyPass(raid,r.bomb); wing.passes++; wing.last = raid.time;
    const fall = raid.time < wing.cueUntil ? r.quickFall : r.fall;
    (raid.bombs ??= []).push({ x,z, origin, start:raid.time, end:raid.time + fall, k:r, fy:raid.world.floorAt(wing.x,wing.z) });
  }, k.rise, 'marker');
  raid.sfx('thump');
}
// Once called, the wing bombs random walkable ground inside its area every freeBeat seconds until
// it leaves. These drops are free: no Radio, no Reserve refund, no payoff and no paid pass. Only a
// grenade that designates a site (markerGrenade above) buys a pass. A drop that finds no
// walkable ground in six tries is skipped; the next beat tries again.
function freeDrop(raid, wing) {
  const k = wing.k, rng = raid.rCombat;
  wing.nextFree += k.freeBeat;
  for (let tries = 0; tries < 6; tries++) {
    const a = rng.range(0, 2 * Math.PI), d = k.area * Math.sqrt(rng.range(0, 1));
    const x = wing.x + Math.cos(a) * d, z = wing.z + Math.sin(a) * d;
    if (raid.world.cell(x,z) !== 0) continue;
    const origin = aircraft(wing, wing.drops++ % k.count, raid.time);
    (raid.bombs ??= []).push({ x,z, origin, start:raid.time, end:raid.time + k.fall, k:wing.freeK, fy:raid.world.floorAt(wing.x,wing.z), free:true });
    return;
  }
}
export function tickFlight(raid) {
  const wing = activeWing(raid);
  if (!wing) raid.wing = null;
  else while (raid.time + 1e-9 >= wing.nextFree) freeDrop(raid, wing);
  for (let i = (raid.bombs?.length || 0) - 1; i >= 0; i--) {
    const b = raid.bombs[i];
    if (raid.time + 1e-9 < b.end) continue;
    raid.bombs.splice(i,1); explode(raid,b.x,b.z,b.k.radius,b.k.damage,undefined,b.free ? 0.08 : 0.2);
  }
}
