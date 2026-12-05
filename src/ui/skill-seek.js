import { CHEST } from '../sim/data.js';

const CONE = 35 * Math.PI / 180, EPS = 1e-9;

// Take a fresh snapshot on release resolution. All distances are planar metres;
// the shoulder restriction is a circle in CSS pixels, including its vertical axis.
export function seekCandidates(raid, scene, sight, w, h, range) {
  const p = raid.player, chest = raid.bodyY(p) + CHEST, screen = [], rows = [];
  const dx = sight.aimX - p.x, dz = sight.aimZ - p.z;
  const bearing = dx || dz ? Math.atan2(dz, dx) : p.face;
  for (const body of raid.enemies) {
    const x = body.x - p.x, z = body.z - p.z, distance = Math.hypot(x, z);
    if (distance > range + EPS || !raid.isTarget(body) || !(raid.aloft(body) || raid.sameLevel(p, body))) continue;
    if (!scene.toScreen(body.x, raid.aimHeightOf(body), body.z, w, h, screen)
        || screen[0] < 0 || screen[0] >= w || screen[1] < 0 || screen[1] >= h) continue;
    const centre = sight.aimLine && sight.aimPick === body.id;
    if (sight.aimLine && !centre && Math.hypot(screen[0]-w/2, screen[1]-h/2) > .12*w) continue;
    if (!raid.seesBody(p.x, p.z, chest, body)) continue;
    const heading = Math.atan2(z, x), angle = Math.acos(Math.min(1, Math.max(-1, Math.cos(heading-bearing))));
    rows.push({body, distance, heading, angle, centre});
  }
  return rows;
}

function compare(a, b) { return Math.abs(a-b) <= EPS ? 0 : a-b; }
function tier(row, held) { return row.centre ? 0 : row.body === held ? 1 : row.angle <= CONE + EPS ? 2 : 3; }
export function seekTarget(rows, held) {
  let best;
  for (const row of rows) {
    if (!best || (tier(row,held)-tier(best,held) || compare(row.distance,best.distance)
        || compare(row.angle,best.angle) || row.body.id-best.body.id) < 0) best=row;
  }
  return best?.body ?? null;
}

// Score a cast centred on each eligible body. Barrage covers a fan rather than a disk.
export function clusterPoint(rows, radius, held, halfArc) {
  let best, high = 0;
  for (const row of rows) {
    if (row.centre) return row.body;
    const n = rows.reduce((sum, other) => sum + (halfArc != null
      ? Math.cos(other.heading-row.heading) >= Math.cos(halfArc)-EPS
      : Math.hypot(other.body.x-row.body.x, other.body.z-row.body.z) <= radius+EPS), 0);
    if (n > high || n === high && (Number(best.body===held)-Number(row.body===held)
        || compare(row.angle,best.angle) || compare(row.distance,best.distance) || row.body.id-best.body.id) < 0) {
      best=row; high=n;
    }
  }
  return best?.body ?? null;
}

export function sentryPoint(p, body) {
  const x=body.x-p.x, z=body.z-p.z, d=Math.hypot(x,z), step=Math.max(3,d/2);
  return [p.x+step*(d ? x/d : Math.cos(p.face)), p.z+step*(d ? z/d : Math.sin(p.face))];
}
