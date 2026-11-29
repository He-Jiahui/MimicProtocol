// Zone 0 is one city block. Ordinary hunter steps are shorter than a block, but a
// diagonal step can still clip its corner with both endpoints on hostile ground.
import { BLOCK } from './data.js';
import { angleDiff, clamp } from '../core/math.js';

// Also test the whole sight line when the operator exits on the opposite side.
export function crossesShelter(raid, x, z, tx, tz) {
  if (raid.mode !== 'raid') return false;
  const w = raid.world;
  if (w.zoneAt(tx, tz) === 0) return true;
  if (w.blockIndex(x, z) === w.blockIndex(tx, tz)) return false;
  const i = w.zone.indexOf(0);
  if (i < 0) return false;
  const x0 = i % w.n * BLOCK, z0 = Math.floor(i / w.n) * BLOCK;
  if (Math.max(x, tx) < x0 || Math.min(x, tx) >= x0 + BLOCK ||
      Math.max(z, tz) < z0 || Math.min(z, tz) >= z0 + BLOCK) return false;
  if (x === tx || z === tz) return true;
  const a = (x0 - x) / (tx - x), b = (x0 + BLOCK - x) / (tx - x);
  const c = (z0 - z) / (tz - z), d = (z0 + BLOCK - z) / (tz - z);
  return Math.max(0, Math.min(a, b), Math.min(c, d)) < Math.min(1, Math.max(a, b), Math.max(c, d));
}

export const atShelter = e => e.mode === 'shelterWait' || e.mode === 'shelterApproach';
// Build a hunter-only flow field on demand. Civilians and spawns still use the
// normal field. A 100 m block can also put the far entrance outside the usual
// 80 m search radius, so keep both ends in the window on the return trip.
export function shelterField(raid, side) {
  const w = raid.world, p = raid.player, px = Math.floor(p.x), pz = Math.floor(p.z);
  let x0 = px - side / 2, z0 = pz - side / 2;
  for (const e of raid.enemies) {
    if (e.dead || !(atShelter(e) || e.shelterReturn) || Math.hypot(e.x - px, e.z - pz) > 150) continue;
    x0 = clamp(x0, Math.floor(e.x) + 5 - side, Math.floor(e.x) - 5);
    z0 = clamp(z0, Math.floor(e.z) + 5 - side, Math.floor(e.z) - 5);
  }
  const i = w.zone.indexOf(0);
  if (i < 0) return null;
  const x = i % w.n * BLOCK - x0, z = Math.floor(i / w.n) * BLOCK - z0;
  const left = Math.max(0, x), right = Math.min(side, x + BLOCK);
  const top = Math.max(0, z), bottom = Math.min(side, z + BLOCK);
  const mask = left < right && top < bottom && w.zoneAt(p.x, p.z) !== 0;
  if (!mask && x0 === raid.fieldX0 && z0 === raid.fieldZ0) return null;
  const cells = raid.shelterCells ??= new Uint16Array(side * side);
  cells.fill(65535);
  const paintBlock = value => { for (let row = top; row < bottom; row++) cells.fill(value, row * side + left, row * side + right); };
  if (mask) paintBlock(0); // already visited: the search cannot enter from the street
  raid.floodField(cells, x0, z0, px, pz);
  if (mask) paintBlock(65535); // unreachable to anyone following the resulting field
  return { cells, x0, z0 };
}

// Exceptional placement (e.g. a hunter revealed inside). Search the four outside
// strips for the nearest legal footing, including clearance for this particular body.
function putOutside(w, e) {
  const x0 = Math.floor(e.x / BLOCK) * BLOCK, z0 = Math.floor(e.z / BLOCK) * BLOCK;
  const r = e.r * 0.8, pad = e.r + 0.05;
  let best = Infinity, x, z;
  function consider(tx, tz) {
    const d = (e.x - tx) ** 2 + (e.z - tz) ** 2;
    if (d >= best || tx < 0 || tz < 0 || tx >= w.size || tz >= w.size ||
        w.zoneAt(tx, tz) === 0 || !w.circleFree(tx, tz, r)) return;
    best = d; x = tx; z = tz;
  }
  for (let depth = pad; depth < BLOCK && best === Infinity; depth++) {
    for (let s = 0.5; s < BLOCK; s++) {
      consider(x0 + s, z0 - depth); consider(x0 + s, z0 + BLOCK + depth);
      consider(x0 - depth, z0 + s); consider(x0 + BLOCK + depth, z0 + s);
    }
  }
  if (best === Infinity) return false;
  e.x = x; e.z = z; w.place(e);
  if (e.flier) e.ay = Math.max(e.ay, e.fy + 1);
  return true;
}

// Own pursuit only while the operator is sheltered. A parked hunter never
// asks the movement or attack brain to take another step against the line.
export function shelterPursuit(raid, e, dt, d) {
  if (raid.mode !== 'raid') return false;
  const w = raid.world, p = raid.player;
  const inside = w.zoneAt(e.x, e.z) === 0;
  const pursuing = atShelter(e);
  if (!inside && w.zoneAt(p.x, p.z) !== 0) {
    if (pursuing) { e.shelterReturn = true; e.mode = e.flier ? 'takeoff' : 'approach'; }
    if (e.shelterReturn && d <= 150 && crossesShelter(raid, e.x, e.z, p.x, p.z)) {
      raid.chaseDir(e);
      if (e.flier) { e.face = Math.atan2(raid.dirZ, raid.dirX); raid.moveFlier(e, raid.dirX, raid.dirZ, e.speed, dt); }
      else raid.moveEnemy(e, raid.dirX, raid.dirZ, e.speed, dt);
      return true;
    }
    if (e.shelterReturn && (d <= 62 || d > 150)) e.shelterReturn = false;
    return false;
  }
  // Unengaged distant contacts keep their existing recycle rules; roosts stay put.
  if (!inside && !pursuing && e.state !== 'boss' && d > (e.group || e.elite || e.kind === 'titan' ? 130 : 62)) return false;
  if (e.mode === 'perch' && !inside) return true;
  if (inside) {
    if (e.age < e.shelterRetryAt) return true;
    if (!putOutside(w, e)) { e.shelterRetryAt = e.age + 1; return true; }
  }
  if (inside || !pursuing) {
    if (e.windupT > 0 || e.dive) raid.cancelTele(e);
    e.windupT = e.modeT = 0; e.winded = false;
    if (e.flier) e.vuln = 0;
    e.leap = e.charge = e.pending = e.dive = e.perch = e.postTarget = null;
    e.mode = inside ? 'shelterWait' : 'shelterApproach';
  }
  e.farT = e.kx = e.kz = 0;
  const x0 = Math.floor(p.x / BLOCK) * BLOCK, z0 = Math.floor(p.z / BLOCK) * BLOCK;
  const gap = Math.hypot(e.x - clamp(e.x, x0, x0 + BLOCK), e.z - clamp(e.z, z0, z0 + BLOCK));
  if (e.flier) { e.flap = (e.flap || 0) + dt; e.ay = Math.max(e.ay, w.floorAt(e.x, e.z) + 1); }
  if (e.stunT > 0) { e.stunT -= dt; return true; }
  if (gap <= e.r + 0.1) e.mode = 'shelterWait';
  if (e.mode !== 'shelterWait') {
    const speed = Math.min(e.speed, (gap - e.r) / dt);
    if (e.flier) {
      const dx = p.x - e.x, dz = p.z - e.z, l = Math.hypot(dx, dz);
      raid.moveFlier(e, dx / l, dz / l, speed, dt);
    } else {
      raid.chaseDir(e); raid.moveEnemy(e, raid.dirX, raid.dirZ, speed, dt);
    }
  }
  e.face += angleDiff(e.face, Math.atan2(p.z - e.z, p.x - e.x)) * Math.min(1, dt * 10);
  return true;
}
