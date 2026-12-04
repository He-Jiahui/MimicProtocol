// Touch supplies a held button. The current sight and the raid still own aim and casting.
import { CHEST, MELEE_UP } from '../sim/data.js';
import { isLocked } from '../sim/locks.js';
import { clearRoute } from '../sim/skill-movement.js';
import { grenadeSite } from '../sim/switchyard.js';

const LANE = .9, GRACE_MS = 150;

// The existing Seam Thrust can approach only its own pick, with one interval of Slip Step travel.
function thrustRange(raid, e, pick, distance, m) {
  const p = raid.player;
  if (p.webT || pick !== e.id || distance <= m.range) return m.range;
  const step = raid.skillBuild.slots.s.params, travel = m.interval * step.distance / step.duration;
  const fraction = Math.min(distance - m.range, travel) / distance;
  return clearRoute(raid.world, p, p.x + (e.x-p.x)*fraction, p.z + (e.z-p.z)*fraction, p.r)
    ? m.range + travel : m.range;
}

// No scene, raid or sight mutation. A new finger starts with no old bracket or grace.
export function sampleAutoFire(raid, sight, finger, previous, now, onScreen) {
  const p = raid.player;
  if (!finger || raid.mode === 'hub' || isLocked(raid, 'fire') || raid.driving
      || p.dead || p.air || p.hidden || p.dash || p.channel || p.chain?.target) return null;
  const old = previous?.finger === finger ? previous : null;
  const { behavior, params: m } = raid.skillBuild.slots.m1;
  const melee = behavior === 'threeStrike' || behavior === 'seamThrust';
  const projectile = !melee && behavior !== 'markerGrenade';
  const dx = sight.aimX - p.x, dz = sight.aimZ - p.z, length = Math.hypot(dx, dz);
  const ux = length ? dx / length : 0, uz = length ? dz / length : 0;
  const site = !sight.aimLine && behavior === 'markerGrenade' ? grenadeSite(raid, sight) : null;
  const floor = raid.bodyY(p);
  let held = null, nearest = null, best = Infinity;
  for (const e of raid.enemies) {
    if (!raid.isTarget(e) || (sight.aimLine && sight.aimPick !== e.id)) continue;
    const ex = e.x - p.x, ez = e.z - p.z;
    const distance = Math.hypot(ex, ez), along = ex * ux + ez * uz;
    const sticky = e === old?.target;
    const range = behavior === 'seamThrust' ? thrustRange(raid, e, sight.aimPick, distance, m) : m.range;
    // Bullet, spit and dart travel is measured along the shot. A short ground
    // distance can put a high flier well past the end of that flight.
    const reach = projectile ? Math.hypot(distance, raid.aimHeightOf(e) - (floor + CHEST)) : distance;
    if (reach > range * (sticky ? 1.1 : 1)) continue;
    let inside = reach <= range;
    if (!sight.aimLine) {
      let offset, limit, wider;
      if (site) {
        offset = Math.hypot(e.x - site[0], e.z - site[1]);
        limit = m.radius; wider = limit * 1.5;
      } else if (melee) {
        if (!length) continue;
        offset = Math.atan2(Math.abs(ex * uz - ez * ux), along);
        limit = m.halfArc; wider = limit + .2;
      } else {
        if (along <= 0) continue;
        offset = Math.abs(ex * uz - ez * ux);
        limit = m.lock ?? (e.r + LANE); wider = limit * 1.5;
      }
      if (offset > (sticky ? wider : limit)) continue;
      inside &&= offset <= limit;
    }
    if ((!raid.aloft(e) && !raid.sameLevel(p, e)) || (melee && !raid.inReachY(e, floor, MELEE_UP))) continue;
    if (!onScreen(e) || !raid.seesBody(p.x, p.z, floor + CHEST, e)) continue;
    if (sticky) held = e;
    if (inside && distance < best) { nearest = e; best = distance; }
  }
  // An outer-band hold never refills the timer. Keep its last true source separate:
  // death or disguise can invalidate grace even after a wall has removed the bracket.
  const source = nearest ?? (old?.source && raid.isTarget(old.source) ? old.source : null);
  const until = nearest ? now + GRACE_MS : old?.until;
  const target = held ?? nearest, pressed = !!source && now < until;
  return target || pressed ? { finger, target, source, until, pressed } : null;
}

// Keep the ground point intact. Set the line's slope so it crosses the held flier's
// height at the flier's depth, even if the operator projected far past it. The
// shoulder already chose a 3D point with its center ray and needs no correction.
export function flierAimY(raid, sight, e) {
  if (!e || sight.aimLine || !raid.aloft(e)) return sight.aimY;
  const p = raid.player, dx = sight.aimX - p.x, dz = sight.aimZ - p.z;
  const dot = (e.x - p.x) * dx + (e.z - p.z) * dz, chest = raid.bodyY(p) + CHEST;
  return dot > 0 ? chest + (raid.aimHeightOf(e) - chest) * (dx*dx + dz*dz) / dot : sight.aimY;
}
