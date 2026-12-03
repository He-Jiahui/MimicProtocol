import { bodyEntry } from './gun.js';

export const PICKUP_REACH = 1.1;
const RESPONSE = 16; // per second: one velocity time constant is 62.5 ms

// Unit-mass pickup: constant inward field while in range, linear drag everywhere.
// Integrate both v and x for this tick's bearing; a moving operator cannot rotate the shard instantly.
export function moveMagneticPickup(world, k, p, distance, dt) {
  const xp = k.kind === 'xp', active = distance < p.magnet * (xp ? 1.3 : 1);
  const vx = k.vx || 0, vz = k.vz || 0;
  if ((!active && !vx && !vz) || dt <= 0) return;
  const speed = active ? (xp ? 16 : 9) : 0;
  const tx = speed * (p.x - k.x) / distance, tz = speed * (p.z - k.z) / distance;
  const blend = -Math.expm1(-RESPONSE * dt);
  const dx = tx * dt + (vx - tx) * blend / RESPONSE, dz = tz * dt + (vz - tz) * blend / RESPONSE;
  const entry = bodyEntry(k.x, 0, k.z, dx, 0, dz, p, PICKUP_REACH, 0, 0, 0, 1);
  const f = Math.min(1, entry), x = k.x + dx * f, z = k.z + dz * f;
  // A shard may glide along a stair, but neither force nor residual speed carries it through cover or off a drop.
  if (world.walkDrop(k.x, k.z, x, z, true) !== 0) { k.vx = k.vz = 0; return; }
  k.x = x; k.z = z;
  if (k.fy !== undefined) k.fy = world.floorAt(x, z);
  k.vx = vx + (tx - vx) * blend; k.vz = vz + (tz - vz) * blend;
  if (!active && Math.hypot(k.vx, k.vz) < 0.02) k.vx = k.vz = 0; // under 1.25 mm of travel remains
  if (active && xp && (dx * f || dz * f) && p.pairs.some(row => row.s?.id === 'salvage_loop')) p.magnetPull = true;
}
