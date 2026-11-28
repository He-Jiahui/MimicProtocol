// What a raid does with the mall towers (towers.js): which storey of each is loaded, what
// stays behind on the storeys that are not, the express lift, the stock rooms that answer an
// entry with a wave, and where a wave can come from inside a tower.
//
// One storey of a tower is live at a time, the one at the operator's height; the street
// floor when they are elsewhere. Everything else on the footprint is set aside with its
// storey and comes back when the operator does. A body on the flight between two storeys is
// on both, so a hunter on the stair keeps coming.

import { TOWER, inFoot, onBridge, onFlight, towerAt, setStorey, gridOf, storeyGeometry, residentStoreys } from './towers.js';
import { AUTO_CAP, ZONES, MIMIC_SHARE, ENEMIES } from './data.js';
import { message } from '../i18n/index.js';

const H = TOWER.STOREY;
// How far past a storey's floor the climb must go before the next one loads: the change
// happens on the stair, never on a landing, and does not flicker at the half-way tread.
const LATCH = 0.6;

export function initStacks(raid) {
  raid.stacks = raid.world.towers.map(() => ({ dormant: new Map(), grids: new Map(), rooms: new Set(), climbed: new Set([0]) }));
}

// Mark a cell of storey k for this raid only (a device standing on it), loaded or not.
export function stackCell(raid, t, k, x, z, v) {
  const w = raid.world;
  if (w.stacks[t.id].layer === k) { w.fillRect(x - 0.5, z - 0.5, x + 0.5, z + 0.5, v); return; }
  const R = raid.stacks[t.id], [x0, z0, x1] = t.foot, fw = x1 - x0;
  let g = R.grids.get(k);
  if (!g) R.grids.set(k, g = t.layers[k].grid.slice());
  g[(Math.floor(z) - z0) * fw + Math.floor(x) - x0] = v;
}

// Load storey k of a tower: set aside what stands on the storey being left, stamp the new
// one, bring back what was left there before.
export function shiftStorey(raid, t, k) {
  const w = raid.world, S = w.stacks[t.id], R = raid.stacks[t.id], from = S.layer;
  if (k === from) return;
  R.grids.set(from, gridOf(w, t));
  // A neighbouring storey shares one flight with this one.
  const shared = Math.abs(k - from) === 1 ? Math.min(k, from) : -1;
  const stays = (o) => !inFoot(t, o.x, o.z) || (shared >= 0 && onFlight(t, shared, o.x, o.z));
  const held = {};
  for (const key of ['enemies', 'pickups', 'fragments', 'areas', 'summons']) {
    const keep = [], away = [];
    for (const o of raid[key]) ((key === 'summons' && !o.post) || stays(o) ? keep : away).push(o);
    raid[key] = keep; held[key] = away;
  }
  raid.projectiles = raid.projectiles.filter((q) => !inFoot(t, q.x, q.z));
  R.dormant.set(from, held);
  setStorey(w, t, k, R.grids.get(k));
  const back = R.dormant.get(k);
  if (back) { for (const key in back) raid[key].push(...back[key]); R.dormant.delete(k); }
  // Routes and the pursuit field are drawn for the cells now in place.
  w.meshVer = (w.meshVer || 0) + 1; raid.doorVer = (raid.doorVer || 0) + 1;
  raid.emit({ t: 'storey', tower: t.id, storey: k });
}

// Bodies set aside on storeys that are not loaded, for the tests and the debug overlay.
export const dormantCount = (raid, t) => [...raid.stacks[t.id].dormant.values()].reduce((a, h) => a + h.enemies.length, 0);

export function updateStacks(raid) {
  const w = raid.world, p = raid.player;
  if (!w.towers.length) return;
  let shifted = false;
  for (const t of w.towers) {
    const S = w.stacks[t.id], R = raid.stacks[t.id], here = inFoot(t, p.x, p.z) || onBridge(t, p.x, p.z);
    let k = 0;
    if (here) {
      const f = (p.fy ?? 0) / H;
      k = S.layer;
      while (k < t.storeys && f >= k + LATCH) k++;
      while (k > 0 && f <= k - LATCH) k--;
    }
    if (k !== S.layer) { shiftStorey(raid, t, k); shifted = true; }
    // Resident storeys: geometry is authored when one comes within a floor and dropped after.
    const want = residentStoreys(w, t, p);
    for (const key of [...S.geo.keys()]) if (!want.includes(key)) S.geo.delete(key);
    for (const key of want) if (!S.geo.has(key)) S.geo.set(key, storeyGeometry(w, t, key));
    if (!here || !inFoot(t, p.x, p.z)) continue;
    if (!R.climbed.has(k)) { R.climbed.add(k); arrive(raid, t, k); }
    // A stock room answers the first step inside it.
    for (const room of t.layers[k].rooms) {
      const [x0, z0, x1, z1] = room.rect;
      if (R.rooms.has(k) || p.x < x0 || p.z < z0 || p.x >= x1 || p.z >= z1 || Math.abs((p.fy ?? 0) - k * H) > 0.5) continue;
      R.rooms.add(k);
      ambush(raid, room);
    }
  }
  if (shifted) raid.computeField();
}

// The first time a storey is reached: the named floors say so, and most floors have tenants.
function arrive(raid, t, k) {
  if (raid.mode !== 'raid') return;
  squat(raid, t, k);
  if (k === t.mid) raid.banner(message('{tower}: SKY LOBBY', { tower: message(t.name) }), message('+{m} m. The express lift goes no higher: stairs from here.', { m: k * H }), '#7fe9ff');
  else if (k === t.storeys) raid.banner(message('{tower}: ROOF', { tower: message(t.name) }), message('+{m} m. Something roosts by the beacon.', { m: k * H }), '#ff9230');
}

// Whoever moved into a floor nobody polices: on a first visit, as often as a passer-by in the
// street below is a Mimic, a small pack is found at the far end of the floor. Its size is a
// Host container's ambush (two or three); the elite roll is the ordinary one, so it climbs
// with the storey. Nothing here is a new balance value.
function squat(raid, t, k) {
  if (k <= 0 || k >= t.storeys || k === t.mid) return;
  const w = raid.world, p = raid.player, zone = Math.max(1, w.zoneAt(p.x, p.z)), rng = raid.rSpawn;
  if (!rng.chance(MIMIC_SHARE[zone])) return;
  const n = Math.min(rng.irange(2, 3), Math.max(0, AUTO_CAP - raid.aliveHostile));
  const far = t.layers[k].spawns.slice().sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z))[0];
  if (!n || !far || Math.hypot(far.x - p.x, far.z - p.z) < 10) return;
  const walkers = ZONES[zone].mimics.filter((m) => !ENEMIES[m].flier), kinds = [];
  for (let i = 0; i < n; i++) kinds.push(rng.pick(walkers));
  raid.aliveHostile += raid.spawnPack(far.x, far.z, kinds, { state: 'revealing', spread: 3 }).length;
}

// The wave a stock room answers with: the size a sensor node's wave has, out of the racking
// and the stair. Uses the horde's own spawn path, so the active cap holds.
export const ROOM_WAVE = 6;   // the same count as OPS.SENSOR_WAVE (contracts.js); kept equal by test
function ambush(raid, room) {
  const n = Math.max(0, Math.min(ROOM_WAVE, AUTO_CAP - raid.aliveHostile));
  if (n) raid.aliveHostile += raid.spawnWave(n, { near: room, rmin: 3, rmax: 10, state: 'revealing' }).length;
  raid.banner('STOCK ROOM', 'They were nesting behind the racking.', '#ff9230');
  raid.emit({ t: 'ambush', x: room.x, z: room.z, size: n });
  raid.sfx('wave');
}

// The express car: a held call plate carries the operator to the plate's stop. It serves the
// street, a low stop and the sky lobby half way up, and nothing above it.
export function rideLift(raid, poi) {
  const w = raid.world, p = raid.player, t = w.towers[poi.tower], from = w.stacks[t.id].layer;
  if (!t.express.includes(poi.toStorey) || poi.toStorey > t.mid) return false;
  shiftStorey(raid, t, poi.toStorey);
  if (!w.circleFree(poi.to.x, poi.to.z, p.r)) { shiftStorey(raid, t, from); raid.computeField(); return false; }
  p.x = poi.to.x; p.z = poi.to.z; w.place(p);
  raid.computeField();
  return true;
}
// Stand the operator on storey k of the tower they are in (the ?storey= switch and the tests).
export function jumpStorey(raid, k) {
  const w = raid.world, p = raid.player, t = towerAt(w, p.x, p.z);
  if (!t) return false;
  shiftStorey(raid, t, Math.max(0, Math.min(t.storeys, k)));
  // Beside the storey's anchor if a device stands on it.
  const at = t.layers[w.stacks[t.id].layer].anchor, spot = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(([dx, dz]) => ({ x: at.x + dx, z: at.z + dz })).find((q) => w.circleFree(q.x, q.z, p.r)) || at;
  p.x = spot.x; p.z = spot.z; w.place(p); raid.computeField();
  return true;
}
export const liftLabel = (poi) => (poi.dest ? message('Ride express lift to +{m} m', { m: poi.dest }) : 'Ride express lift to the street');

// Where a wave can come up inside the tower the operator is in: a stair lobby or the far
// end of the floor, in walking reach and not on top of them.
export function stackSpot(raid, min = 7) {
  const w = raid.world, p = raid.player, t = towerAt(w, p.x, p.z);
  if (!t) return null;
  const c = t.layers[w.stacks[t.id].layer].spawns.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) >= min && w.circleFree(s.x, s.z, 0.6) && raid.reachesPlayer(s.x, s.z));
  return c.length ? raid.rSpawn.pick(c) : null;
}

// Where in a tower the operator stands, for the HUD: null out in the street.
export function storeyInfo(raid) {
  const w = raid.world, p = raid.player, t = w.towers.length ? towerAt(w, p.x, p.z) : null;
  if (!t) return null;
  const k = w.stacks[t.id].layer;
  return { name: t.name, storey: k, storeys: t.storeys, y: k * H, roof: k === t.storeys };
}

// How far up a tower a point is, 0 at the street to 1 at the roof of a 100 m tower. Heights
// outside a tower count the same way, so a hotel landing is a quarter of the way.
export const climbShare = (w, x, z) => Math.max(0, Math.min(1, w.floorAt(x, z) / TOWER.CORE));
