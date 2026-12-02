// What a raid does with the mall towers (towers.js): which storey of each is loaded, what
// stays behind on the storeys that are not, the lift cars, the stock rooms that answer an
// entry with a wave, and where a wave can come from inside a tower.
//
// One storey of a tower is live at a time, the one at the operator's height; the street
// floor when they are elsewhere. Everything else on the footprint is set aside with its
// storey and comes back when the operator does. A body on the flight between two storeys is
// on both, so a hunter on the stair keeps coming.

import { TOWER, MALL, inFoot, onBridge, onFlight, towerAt, setStorey, gridOf, storeyGeometry, residentStoreys } from './towers.js';
import { AUTO_CAP, ZONES, MIMIC_SHARE, ENEMIES, ELITE_KINDS } from './data.js';
import { message } from '../i18n/index.js';

const H = TOWER.STOREY;
export const ELITE_CLIMB = 0.12; // extra elite pressure over the height of a core tower (tuning guess)
const guardKinds = [...ELITE_KINDS].filter(kind => !ENEMIES[kind].flier && !ENEMIES[kind].boss);
// How far past a storey's floor the climb must go before the next one loads: the change
// happens on the stair, never on a landing, and does not flicker at the half-way tread.
const LATCH = 0.6;

export function initStacks(raid) {
  raid.stacks = raid.world.towers.map(() => ({ dormant: new Map(), grids: new Map(), rooms: new Set(), climbed: new Set([0]), clearedGates: new Set(), closedGate: null }));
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

function gateLocked(raid, t, k) {
  return raid.mode === 'raid' && t.gates.includes(k) && !raid.stacks[t.id].clearedGates.has(k);
}

// Keep the shutter out of the stored floor grid. On a descent from above, let
// the operator step off this flight before closing the shutter behind them.
function setGate(raid, t, k, closed) {
  const w = raid.world, R = raid.stacks[t.id];
  const wasClosed = R.closedGate === k;
  if (wasClosed === closed) return;
  w.fillRect(...t.layers[k].gateRect, closed ? 1 : 0);
  R.closedGate = closed ? k : null;
  w.stacks[t.id].geo.delete(k);
  w.meshVer = (w.meshVer || 0) + 1; raid.doorVer++; raid.fieldT = 0;
}

export function clearStairGate(raid, guard) {
  const { tower, storey } = guard.stairGuard, t = raid.world.towers[tower];
  raid.stacks[tower].clearedGates.add(storey);
  if (raid.world.stacks[tower].layer === storey) setGate(raid, t, storey, false);
  raid.toast('The stair is clear.', '#8fffb0', 'complete');
}

// Load storey k of a tower: set aside what stands on the storey being left, stamp the new
// one, bring back what was left there before.
export function shiftStorey(raid, t, k) {
  const w = raid.world, S = w.stacks[t.id], R = raid.stacks[t.id], from = S.layer;
  if (k === from) return;
  setGate(raid, t, from, false);
  R.grids.set(from, gridOf(w, t));
  // A neighbouring storey shares one flight with this one.
  const shared = Math.abs(k - from) === 1 ? Math.min(k, from) : -1;
  const stays = (o) => {
    // Guards belong to their own storey, even when hunting on a shared flight.
    if (o.stairGuard) return o.stairGuard.tower !== t.id;
    return !inFoot(t, o.x, o.z) || (shared >= 0 && onFlight(t, shared, o.x, o.z));
  };
  const held = {};
  for (const key of ['enemies', 'pickups', 'fragments', 'areas', 'summons']) {
    const keep = [], away = [];
    for (const o of raid[key]) {
      if ((key === 'summons' && !o.post) || stays(o)) keep.push(o);
      else if (o.kind === 'double') { o.rejoin = true; keep.push(o); } // Follow the operator after landing.
      else away.push(o);
    }
    raid[key] = keep; held[key] = away;
  }
  raid.projectiles = raid.projectiles.filter((q) => !inFoot(t, q.x, q.z));
  R.dormant.set(from, held);
  setStorey(w, t, k, R.grids.get(k));
  const locked = gateLocked(raid, t, k);
  R.descendingGate = locked && from === k + 1 && onFlight(t, k, raid.player.x, raid.player.z);
  if (locked && !R.descendingGate) setGate(raid, t, k, true);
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
      if (k > S.layer && gateLocked(raid, t, S.layer) && onFlight(t, S.layer, p.x, p.z)) k = S.layer;
      while (k > 0 && f <= k - LATCH) k--;
    }
    if (k !== S.layer) { shiftStorey(raid, t, k); shifted = true; }
    if (R.descendingGate) {
      const [x0, z0, x1, z1] = t.layers[k].gateRect;
      const clear = p.x + p.r <= x0 || p.x - p.r >= x1 || p.z + p.r <= z0 || p.z - p.r >= z1;
      if (p.fy <= k * H && clear) { R.descendingGate = false; setGate(raid, t, k, gateLocked(raid, t, k)); }
    }
    if (inFoot(t, p.x, p.z) && !R.climbed.has(k)) { R.climbed.add(k); S.geo.delete(0); arrive(raid, t, k); }
    // Resident storeys: geometry is authored when one comes within a floor and dropped after.
    const want = residentStoreys(w, t, p);
    for (const key of [...S.geo.keys()]) if (!want.includes(key)) S.geo.delete(key);
    for (const key of want) if (!S.geo.has(key)) S.geo.set(key, storeyGeometry(w, t, key, R));
    if (!here || !inFoot(t, p.x, p.z) || raid.mode === 'chapter') continue;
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
  if (gateLocked(raid, t, k)) {
    // Stand on the arrival landing of the flight just climbed (opposite-diagonal cores).
    const c = t.cores[(k - 1) % 2];
    const [x, z] = t.F.pt(c.u + 1, c.v + ((k - 1) % 2 ? 13 : 1));
    const elite = raid.rollAffixes(false, { x, z }, ELITE_CLIMB * climbShare(raid.world, x, z));
    const guard = raid.spawnEnemy(raid.rSpawn.pick(guardKinds), x, z, { elite, state: 'hunt' });
    guard.stairGuard = { tower: t.id, storey: k };
    raid.aliveHostile++;
    raid.toast('Locked: eliminate the guard.', '#ffd76a', 'warning');
  }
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

// Street buttons only answer for floors visited in this tower during this raid.
export function returnLiftAvailable(raid, poi) {
  if (raid.world.stacks[poi.tower].layer !== poi.storey) return false;
  const tower = raid.world.towers[poi.tower];
  // The recovered Pilot Well handset calls the roof car before this pad has
  // ever been visited. Either carrier can take the street car down afterwards.
  if (!poi.storey && raid.chapter?.ctx.step === 6 && tower.name === MALL.b && poi.toStorey === tower.storeys) return raid.chapter.ctx.facts.supply === 'well';
  if (poi.storey === 0) return poi.toStorey > 0 && raid.stacks[poi.tower].climbed.has(poi.toStorey);
  const sealedRoof = tower.roost && poi.storey === tower.storeys && raid.boss?.roof && raid.bossArena?.sealed;
  return poi.toStorey === 0 && !sealedRoof;
}

// Both tower cars load a real floor and check its landing before moving the operator.
export function rideLift(raid, poi) {
  const w = raid.world, p = raid.player, t = w.towers[poi.tower], from = w.stacks[t.id].layer;
  if (poi.returnLift) {
    if (!returnLiftAvailable(raid, poi)) return false;
  } else if (!poi.express || from !== poi.storey || !t.express.includes(poi.toStorey) || poi.toStorey > t.mid) return false;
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
export function liftLabel(poi) {
  if (poi.dest === 0) return poi.express ? 'Ride express lift to the street' : 'Ride lift to the street';
  return message(poi.express ? 'Ride express lift to +{m} m' : 'Ride lift to +{m} m', { m: poi.dest });
}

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
