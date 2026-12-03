import { leaveFootCombat } from './accessory-combat.js';
// Parked cars occupy the same low cover as street props. Distinct raw grid stamps let a
// driver move only their own cover, even if a later dressing pass wrote a prop over it.
import { Rng } from '../core/rng.js';
import { clamp } from '../core/math.js';
import { buildCarRoads, joinLane, advancePose, dispatchCar, circulatingLanes } from './car-route.js';
import { STEP } from './height.js';
import { crossesShelter } from './shelter.js';
import { SURF } from './emit.js';
import { controlHint } from '../i18n/index.js';

export const PARKED = 4, OCCUPIED = 6, TRAFFIC = 8, CRUSHABLE = 10, SMALL_DRESS = 12;
// Pursuit may spread out from the driver's seat, but never through NPC traffic.
export const DRIVER_FIELD = Uint8Array.of(1, 0, 0, 1, 0, 0, 1);
// Starting tuning guesses for passenger cars and kerb fixtures.
export const CAR_HP = 1000, CAR_TOP = 17, CAR_REVERSE = 6;
const PROP_HP = 24, BLAST_RADIUS = 5.5, BLAST_DAMAGE = 240, OPERATOR_BLAST_SHARE = 0.45;
const ACCEL = 7, BRAKE = 14, DRAG = 5, AXLE = 2.65;

// Separating axes of the car and a one-metre square. Testing the full area catches a
// post midway along a sill as well as a corner; grazing a grid line costs no extra cell.
export function footprint(car, x = car.x, z = car.z, yaw = car.yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw), a = car.W / 2, b = car.L / 2;
  const hx = Math.abs(c) * a + Math.abs(s) * b, hz = Math.abs(s) * a + Math.abs(c) * b;
  const pad = (Math.abs(c) + Math.abs(s)) / 2 - 1e-8, cells = [];
  for (let j = Math.floor(z - hz + 1e-8); j < Math.ceil(z + hz - 1e-8); j++) {
    for (let i = Math.floor(x - hx + 1e-8); i < Math.ceil(x + hx - 1e-8); i++) {
      const dx = i + 0.5 - x, dz = j + 0.5 - z;
      if (Math.abs(c * dx - s * dz) < a + pad && Math.abs(s * dx + c * dz) < b + pad) cells.push([i, j]);
    }
  }
  return cells;
}

function street(w, x, z) {
  if (x < 0 || z < 0 || x >= w.size || z >= w.size || w.zoneAt(x, z) === 0 || w.fl(x, z) !== 0) return false;
  const surface = w.surf(x, z);
  return surface !== SURF.WATER && surface !== SURF.FLOOR && !w.doorCell[z * w.size + x];
}

// Called only for passenger vehicles without reserved cargo. Keep their positions in the
// generated district, but all motion and subsequent grid writes belong to the raid overlay.
export function parkStreetCar(w, car) {
  if (car.kind !== 'car' && car.kind !== 'taxi') return false;
  const cells = footprint(car);
  if (!cells.every(([x, z]) => street(w, x, z) && !w.cell(x, z))) return false;
  car.cells = cells.map(([x, z]) => z * w.size + x);
  for (const i of car.cells) w.grid[i] = PARKED;
  w.vehicles.push(car);
  return true;
}

// Give a roadside fixture one HP pool across its stamped cells. A later wall, job
// or container stamp supersedes it and will survive the fixture being crushed.
export function tagRoadProp(w, parts, x0, z0, x1, z1, small = false) {
  const prop = { parts, cells: [], small: small && Math.ceil(x1) - Math.floor(x0) === 1 && Math.ceil(z1) - Math.floor(z0) === 1 };
  for (let z = Math.floor(z0); z < Math.ceil(z1); z++) for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
    const n = z * w.size + x;
    prop.cells.push(n); w.roadProps.set(n, prop); w.grid[n] = CRUSHABLE;
  }
}

// The index maps a moving cover cell back to its owner for bullets and bumpers.
function clearCover(raid, v) {
  for (const n of v.cells) if (raid.carAt.get(n) === v) {
    if (raid.world.grid[n] === v.stamp) raid.world.grid[n] = raid.underCar.get(n) || 0;
    raid.underCar.delete(n); raid.carAt.delete(n);
  }
}
function stamp(raid, v, cells, raw) {
  clearCover(raid, v);
  v.cells = cells; v.stamp = raw;
  for (const n of cells) {
    if (raid.world.grid[n]) raid.underCar.set(n, raid.world.grid[n]);
    raid.world.grid[n] = raw; raid.carAt.set(n, v);
  }
}
function parkingChanged(raid) {
  raid.doorVer++;
  raid.world.meshVer = (raid.world.meshVer || 0) + 1;
}

const districtRoads = new WeakMap();
export function initCars(raid) {
  const w = raid.world, rng = new Rng(raid.seed ^ w.seed).fork('passenger traffic');
  raid.underCar = new Map(); raid.trafficTrip = null; raid.trafficTargetKey = null;
  raid.driving = null; raid.carAt = new Map(); raid.traffic = [];
  raid.propHp = new Map(); w.crushedParts = []; w.trafficLanes = null; w.trafficVer = 0;
  // Tipped wrecks have a shorter collider on foot than their projecting bumpers.
  raid.wreckCells = new Set();
  for (const v of w.vehicles) if (v.kind === 'wreck') {
    for (const [x, z] of footprint(v)) raid.wreckCells.add(z * w.size + x);
  }
  raid.cars = w.vehicles.filter(v => v.cells).map((v, id) => ({ ...v, id, speed: 0, hp: CAR_HP, stamp: PARKED }));
  for (const v of raid.cars) for (const n of v.cells) if (w.grid[n] === PARKED) raid.carAt.set(n, v);
  if (raid.mode !== 'raid') return;
  // A missing bay car leaves an empty stall. Neither it nor any lot car joins a lane.
  raid.cars = raid.cars.filter(v => {
    if (!v.carpark || !rng.chance(0.15)) return true;
    clearCover(raid, v); return false;
  });
  const road = rng.shuffle(raid.cars.filter(v => v.segment));
  if (!road.length) return;
  let roads = districtRoads.get(w.roadSegments);
  if (!roads) {
    const lanes = buildCarRoads(w.roadSegments);
    roads = { lanes, mask: walkingLaneMask(w, lanes) };
    districtRoads.set(w.roadSegments, roads);
  }
  const lanes = raid.carRoads = roads.lanes;
  w.trafficLanes = roads.mask;
  raid.crossings = new Map(); raid.circulating = null;
  raid.trafficRng = rng.fork('junctions'); raid.roadClear = new Map();
  for (const v of road) {
    if (raid.traffic.length >= Math.round(road.length * 0.75)) break;
    if (!v.cells.every(n => w.grid[n] === PARKED)) continue;
    const { vert, c } = v.segment, side = Math.sign((vert ? v.x : v.z) - c) || 1;
    const dir = vert ? side : -side, lane = lanes.get(v.segment)[dir], start = lane.nodes[0];
    // Move off the kerb into its lane. Try a nearby gap without spawning past the junction.
    for (const offset of [0, 6, -6, 12, -12]) {
      const x = vert ? start.x : v.x + offset, z = vert ? v.z + offset : start.z;
      if ((x - start.x) * lane.dx + (z - start.z) * lane.dz < 0) continue;
      const edge = joinLane(lane, x, z);
      if (!edge) continue;
      const cells = laneCells(raid, v, x, z, start.yaw);
      if (!cells) continue;
      stamp(raid, v, cells, TRAFFIC);
      Object.assign(v, { x, z, yaw: start.yaw, edge, point: 0, speed: rng.range(3.5, 5.5), wait: 0 });
      raid.traffic.push(v);
      break;
    }
  }
}

function walkingLaneMask(w, lanes) {
  // The walking guide partitions every active carriageway ahead of time. A turn can now
  // occupy both orientations at an intersection, even when no car spawned on its exit lane.
  const mask = new Uint8Array(w.grid.length);
  for (const pair of lanes.values()) for (const lane of Object.values(pair)) {
    const { vert, a, b } = lane.segment, first = lane.nodes[0], center = vert ? first.x : first.z;
    for (let k = a; k < b; k++) for (let j = Math.floor(center - 1); j < Math.ceil(center + 1); j++) {
      mask[vert ? k * w.size + j : j * w.size + k] |= vert ? 2 : 1;
    }
    // Pad sampled turns for the corners swept between samples. This mask partitions the
    // walking mesh only; collision and the live grid still use the exact passenger hull.
    for (const edge of lane.nodes.at(-1).links) for (const pose of edge.points) {
      for (const [i, j] of footprint({ W: 3, L: 5.3 }, pose.x, pose.z, pose.yaw)) mask[j * w.size + i] = 3;
    }
  }
  return mask;
}

// The road planner uses the larger passenger body so a route also fits a taxi.
const TRAFFIC_HULL = { W: 2, L: 4.3 };
function soft(w, n, raw) {
  return raw === SMALL_DRESS || (raw === CRUSHABLE && w.roadProps.get(n)?.small);
}
function laneCell(raid, i, j, car, planning) {
  const w = raid.world, n = j * w.size + i, s = w.surf(i, j);
  if (!(s === SURF.ROAD || s === SURF.ALLEY || (s >= SURF.XWALK_X && s <= SURF.LANE_Z)) ||
      !street(w, i, j) || raid.wreckCells.has(n)) return false;
  const raw = w.grid[n];
  if (!raw || soft(w, n, raw)) return true;
  if (planning && (raw === TRAFFIC || raw === OCCUPIED)) return true;
  return car && raw === car.stamp && raid.carAt.get(n) === car;
}
function laneCells(raid, v, x, z, yaw) {
  const cells = [];
  for (const [i, j] of footprint(v, x, z, yaw)) {
    if (!laneCell(raid, i, j, v, false)) return null;
    cells.push(j * raid.world.size + i);
  }
  return cells;
}

function straightClear(raid, a, b) {
  const hull = { W: TRAFFIC_HULL.W, L: TRAFFIC_HULL.L + Math.hypot(b.x - a.x, b.z - a.z) };
  return footprint(hull, (a.x + b.x) / 2, (a.z + b.z) / 2, b.yaw).every(([i, j]) => laneCell(raid, i, j, null, true));
}

// Test the swept straight rectangle, or the sequence of rotated footprints around a corner.
// Parked cars count as obstructions; moving traffic and bodies are checked live before entry.
function clearEdge(raid, edge, currentCar) {
  const cache = raid.roadClear;
  if (!currentCar && cache.has(edge)) return cache.get(edge);
  const a = currentCar || edge.from, b = edge.to;
  const clear = (hull, x, z, yaw) => footprint(hull, x, z, yaw).every(([i, j]) => laneCell(raid, i, j, null, true));
  const ok = edge.junction ? edge.points.slice(currentCar?.point || 0).every(p => clear(TRAFFIC_HULL, p.x, p.z, p.yaw)) :
    straightClear(raid, a, b);
  if (!currentCar) cache.set(edge, ok);
  return ok;
}

function touches(body, cells, size, pad = 0) {
  if (!body || body.dead || Math.abs(body.ay ?? body.fy ?? 0) > 1.8) return false;
  for (const n of cells) {
    const i = n % size, j = Math.floor(n / size);
    if ((body.x - clamp(body.x, i, i + 1)) ** 2 + (body.z - clamp(body.z, j, j + 1)) ** 2 < (body.r + pad) ** 2) return true;
  }
  return false;
}
// Distance to the near side of the oriented passenger body, for radial and melee reach.
export function hullDistance(v, x, z) {
  const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - v.W / 2), Math.max(0, Math.abs(dx * s + dz * c) - v.L / 2));
}
function bodyInWay(raid, cells, x, z, car = null) {
  return raid.enemies.find(e => !e.untargetable && Math.abs(x - e.x) < 4 + e.r && Math.abs(z - e.z) < 4 + e.r && touches(e, cells, raid.world.size) &&
    // Let a driver retreat from an existing overlap, still checking all other bodies.
    !(car?.contacts.has(e) && touches(e, car.cells, raid.world.size) && (x - car.x) * (e.x - car.x) + (z - car.z) * (e.z - car.z) < 0));
}

function nextEdge(raid, v) {
  const job = raid.trafficTrip;
  if (job?.car === v) return job.path[job.next] || null; // wait at the roadside destination
  const links = v.node.links;
  if (!links[0]?.junction) return links[0];
  const exits = links.filter(e => clearEdge(raid, e));
  // Prefer an open through route to a blind alley or a lane cut off by a wreck.
  raid.circulating ||= circulatingLanes(raid.carRoads, e => clearEdge(raid, e));
  const loops = exits.filter(e => raid.circulating.has(e.to.lane));
  if (loops.length) return raid.trafficRng.pick(loops);
  const through = exits.filter(e => {
    const nodes = e.to.lane.nodes;
    return nodes.at(-1).links.length && nodes.slice(0, -1).every(n => clearEdge(raid, n.links[0]));
  });
  return raid.trafficRng.pick(through.length ? through : exits);
}

export function updateTraffic(raid, dt) {
  if (!raid.traffic.length) return;
  const w = raid.world, p = raid.player, target = raid.route?.target;
  if (raid.roadVer !== w.meshVer) { raid.roadClear.clear(); raid.circulating = null; raid.roadVer = w.meshVer; raid.trafficTargetKey = null; }
  // Only one NPC is dispatched; the rest continue circulating when a pin is selected.
  const key = target ? `${target.key}:${Math.round(target.x)},${Math.round(target.z)}` : '';
  if (key !== raid.trafficTargetKey || (raid.trafficTrip && (raid.trafficTrip.car.stamp !== TRAFFIC || !raid.trafficTrip.car.hp))) {
    raid.trafficTargetKey = key;
    raid.trafficTrip = target ? dispatchCar(raid.traffic.filter(c => c.hp && c.stamp === TRAFFIC && c !== raid.driving),
      target, (e, car) => clearEdge(raid, e, car)) : null;
  }
  for (const v of raid.traffic) {
    if (v === raid.driving || v.stamp !== TRAFFIC || !v.hp) continue;
    v.wait = Math.max(0, v.wait - dt);
    if (v.wait > 0) continue;
    let left = v.speed * dt;
    while (left > 1e-8) {
      if (!v.edge) {
        const edge = nextEdge(raid, v);
        if (!edge) { v.wait = 0.4; break; }
        const j = edge.junction;
        // Admit one car per junction, only once there is space to clear the crossing.
        const owner = j && raid.crossings.get(j);
        if (j && ((owner?.hp && owner.stamp === TRAFFIC) ||
            !edge.points.every(p => laneCells(raid, v, p.x, p.z, p.yaw)))) { v.wait = 0.25; break; }
        if (j) raid.crossings.set(j, v);
        if (raid.trafficTrip?.car === v) raid.trafficTrip.next++;
        v.edge = edge; v.point = 0;
      }
      const edge = v.edge, pose = advancePose(v, edge.points[v.point], Math.min(0.45, left));
      const { x, z, yaw } = pose, cells = laneCells(raid, v, x, z, yaw);
      if (!cells || (!raid.driving && touches(p, cells, w.size))) {
        v.wait = 0.25; break;
      }
      const body = pose.travel > 0 && bodyInWay(raid, cells, x, z);
      if (body) {
        // A stopped bumper cannot deliver fresh impacts to the same pinned body.
        if (!raid.isTarget(body) || v.blockedBody === body || v.speed < 2) v.wait = 0.25;
        else if (!ramBody(raid, v, body, cells, v.speed, (x - v.x) / pose.travel, (z - v.z) / pose.travel)) {
          v.blockedBody = body; v.wait = 0.25;
        }
        break; // recheck the footprint next tick, including other bodies and a possible wreck
      }
      v.blockedBody = null;
      if (cells.length !== v.cells.length || cells.some((n, i) => n !== v.cells[i])) {
        stamp(raid, v, cells, TRAFFIC); w.trafficVer++;
      }
      v.x = x; v.z = z; v.yaw = yaw; left -= pose.travel;
      if (pose.arrived && ++v.point === edge.points.length) {
        v.node = edge.to; v.segment = v.node.lane.segment; v.edge = null;
        if (edge.junction) raid.crossings.delete(edge.junction);
      }
    }
  }
}

// Short, level walk between a door sill and an operator. Ignore only this car's own
// occupied cells, never an adjacent prop, even when squeezed between two parked cars.
function approach(w, car, x, z, r) {
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw), dx = x - car.x, dz = z - car.z;
  const side = clamp(dx * c - dz * s, -car.W / 2, car.W / 2), along = clamp(dx * s + dz * c, -car.L / 2, car.L / 2);
  const ex = car.x + c * side + s * along, ez = car.z - s * side + c * along;
  const d = Math.hypot(x - ex, z - ez);
  if (d > 2.2 || !w.circleFree(x, z, r) || !w.walkLine(x, z, ex, ez)) return Infinity;
  const steps = Math.max(1, Math.ceil(d / 0.18));
  for (let k = 0; k <= steps; k++) {
    const px = x + (ex - x) * k / steps, pz = z + (ez - z) * k / steps;
    for (let j = Math.floor(pz - r); j <= Math.floor(pz + r); j++) for (let i = Math.floor(px - r); i <= Math.floor(px + r); i++) {
      if ((px - clamp(px, i, i + 1)) ** 2 + (pz - clamp(pz, j, j + 1)) ** 2 >= r * r) continue;
      const n = j * w.size + i, raw = w.grid[n];
      if (i < 0 || j < 0 || i >= w.size || j >= w.size || w.surf(i, j) === SURF.WATER || Math.abs(w.fl(i, j)) > STEP) return Infinity;
      if (raw && !(raw === car.stamp && car.cells.includes(n))) return Infinity;
    }
  }
  return d;
}

// Check every cell bordering the parked footprint, preferring the driver's door. An
// empty cell across a wall or a drop is not an exit; a lone opening beside a bumper is.
export function exitCell(raid, car) {
  const w = raid.world, p = raid.player;
  const doorX = car.x + Math.cos(car.yaw) * car.W / 2, doorZ = car.z - Math.sin(car.yaw) * car.W / 2;
  let best = null, nearest = Infinity;
  for (const n of car.cells) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const x = n % w.size + dx + 0.5, z = Math.floor(n / w.size) + dz + 0.5;
    const d = (x - doorX) ** 2 + (z - doorZ) ** 2;
    if (d >= nearest || w.cell(x, z) || approach(w, car, x, z, p.r) === Infinity) continue;
    if (raid.enemies.some(e => !e.dead && Math.abs(e.ay ?? e.fy ?? 0) < 1.8 && Math.hypot(x - e.x, z - e.z) < p.r + e.r)) continue;
    best = { x, z }; nearest = d;
  }
  return best;
}

export function carInteract(raid) {
  if (raid.mode !== 'raid') return null;
  const w = raid.world, p = raid.player, car = raid.driving;
  if (car) {
    const exit = exitCell(raid, car);
    return { type: 'car', key: 'leaveCar', st: car, need: 0.25, ok: !!exit, exit,
      label: exit ? 'Get out' : 'Boxed in: no safe exit' };
  }
  if (p.dash || p.channel || p.invuln || raid.bossArena?.sealed) return null;
  let near = null, best = Infinity;
  for (const v of raid.cars) {
    if (!v.hp || Math.abs(v.x - p.x) > 4.8 || Math.abs(v.z - p.z) > 4.8 || !v.cells.every(i => w.grid[i] === v.stamp)) continue;
    const d = approach(w, v, p.x, p.z, p.r);
    if (d < best) { best = d; near = v; }
  }
  if (near?.stamp === TRAFFIC) return { type: 'car', key: `stopCar${near.id}`, st: near, stop: true, need: 0.25, label: near.kind === 'taxi' ? 'Stop taxi' : 'Stop car' };
  return near && { type: 'car', key: `enterCar${near.id}`, st: near, need: 0.25, label: near.kind === 'taxi' ? 'Get in taxi' : 'Get in car' };
}

function seat(raid) {
  const v = raid.driving, p = raid.player;
  p.x = v.x; p.z = v.z; p.face = Math.PI / 2 - v.yaw; p.moving = false; p.stillT = 0;
  raid.world.place(p);
}

export function useCar(raid, it) {
  const car = it.st, w = raid.world;
  if (!car.hp) return;
  if (raid.driving) {
    if (!it.exit || raid.driving !== car) return;
    car.speed = 0; car.autodrive = false; car.contacts.clear(); raid.driving = null;
    stamp(raid, car, car.cells, PARKED);
    Object.assign(raid.player, it.exit); w.place(raid.player);
  } else if (car.stamp === TRAFFIC) {
    if (!it.stop) return;
    car.speed = 0; stamp(raid, car, car.cells, PARKED);
    raid.toast('Vehicle stopped. Use again to get in.');
  } else {
    if (it.stop || car.speed || car.stamp !== PARKED) return;
    leaveFootCombat(raid);raid.driving = car; car.contacts = new Set(); seat(raid);
    stamp(raid, car, car.cells, OCCUPIED);
    raid.toast(controlHint('W/S: drive or reverse. A/D: steer. Press E to get out.', 'Move stick: up/down to drive or reverse, left/right to steer. Tap Use to get out.'));
  }
  parkingChanged(raid);
}

// A single explosion chain uses the seat state at impact, even if it destroys that seat.
export function damageCar(raid, car, amount, { driverProtected = !!raid.driving, playerSource, trigger } = {}) {
  if (!car.hp || !(amount > 0)) return;
  if (playerSource && car !== raid.driving) raid.meter?.record(raid.time, 'dealt', playerSource, Math.min(car.hp, amount));
  car.hp = Math.max(0, car.hp - amount);
  if (car.hp) return;
  const { x, z } = car, p = raid.player, damage = BLAST_DAMAGE;
  if (raid.driving === car) { seat(raid); car.autodrive = false; raid.driving = null; }
  clearCover(raid, car); car.cells = []; car.speed = 0;
  parkingChanged(raid);
  raid.emit({ t: 'explode', x, z, r: BLAST_RADIUS, col: [1, 0.44, 0.13], shake: 0.2 });
  raid.sfx('blast', x, z); raid.toast('Vehicle destroyed: explosion!', '#ff985d');
  const blast = 'Vehicle explosion';
  const cause = trigger ? `${blast} (${trigger})` : blast;
  raid.forRadius(x, z, BLAST_RADIUS, e => raid.damageEnemy(e, damage, { carBlast: true, playerSource: playerSource && blast, fx: x, fz: z }));
  for (let i = raid.summons.length - 1; i >= 0; i--) {
    const s = raid.summons[i];
    if (Math.hypot(s.x - x, s.z - z) > BLAST_RADIUS || !raid.sameLevel(car, s, 2.5)) continue;
    if (s.post) raid.damagePost(s, damage); else raid.removeSummon(s); // temporary summons have no HP
  }
  if (!driverProtected && Math.hypot(p.x - x, p.z - z) <= BLAST_RADIUS + p.r * 0.5 && raid.sameLevel(car, p, 2.5)) raid.damagePlayer(p.maxHp * OPERATOR_BLAST_SHARE, x, z, { area: true, source: cause, vehicleBlast: true });
  for (const other of raid.cars) if (other.hp && Math.hypot(other.x - x, other.z - z) <= BLAST_RADIUS) damageCar(raid, other, damage, { driverProtected, playerSource: playerSource && blast, trigger });
}

// First stamped passenger body met by a round, clipped to both roof height and prior cover.
export function shotCar(raid, pr, nx, ny, nz, far) {
  const w = raid.world, dx = nx - pr.x, dz = nz - pr.z, dy = ny - pr.y;
  let i = Math.floor(pr.x), j = Math.floor(pr.z), t = 0;
  const sx = Math.sign(dx), sz = Math.sign(dz), tx = dx ? 1 / Math.abs(dx) : Infinity, tz = dz ? 1 / Math.abs(dz) : Infinity;
  let vx = dx ? (i + (dx > 0 ? 1 : 0) - pr.x) / dx : Infinity, vz = dz ? (j + (dz > 0 ? 1 : 0) - pr.z) / dz : Infinity;
  while (t <= far && i >= 0 && j >= 0 && i < w.size && j < w.size) {
    const n = j * w.size + i, car = raid.carAt.get(n), end = Math.min(far, vx, vz);
    if (car && w.grid[n] === car.stamp) {
      const roof = car.kind === 'taxi' ? 1.61 : 1.43;
      const enter = Math.max(t, dy < 0 ? (roof - pr.y) / dy : dy > 0 ? -pr.y / dy : t), y = pr.y + dy * enter;
      if (enter <= end && y >= -1e-7 && y <= roof + 1e-7) return { car, t: enter };
    }
    t = Math.min(vx, vz);
    if (vx === t) { vx += tx; i += sx; }
    if (vz === t) { vz += tz; j += sz; }
  }
  return null;
}

// Keep the whole body outside the Shelter. Use the same boundary as pursuit, including
// its segment check, so a diagonal deflection cannot cut across the block's corner.
function pushClear(raid, e, x, z) {
  const w = raid.world, r = e.r;
  return w.circleFree(x, z, r) && w.walkLine(e.x, e.z, x, z) && !crossesShelter(raid, e.x, e.z, x, z) &&
    w.zoneAt(x - r, z - r) !== 0 && w.zoneAt(x + r, z - r) !== 0 &&
    w.zoneAt(x - r, z + r) !== 0 && w.zoneAt(x + r, z + r) !== 0;
}

// A crawl or an accidental pedestrian hit only deflects sideways if it clears the bumper.
function shove(raid, v, e, cells) {
  if (!e.speed) return false; // anchored enemies keep their ground
  const w = raid.world, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  const near = (e.x - v.x) * c - (e.z - v.z) * s >= 0 ? 1 : -1;
  for (const side of [near, -near]) for (let d = 0.2; d <= v.W + e.r + 1; d += 0.2) {
    const x = e.x + c * d * side, z = e.z - s * d * side;
    if (!pushClear(raid, e, x, z)) break;
    if (!touches({ ...e, x, z }, cells, w.size)) { e.x = x; e.z = z; w.place(e); return true; }
  }
  return false;
}

function damageRoadProp(raid, prop, hit, x, z) {
  const w = raid.world, before = raid.propHp.get(prop) ?? PROP_HP, hp = before - hit;
  raid.meter?.record(raid.time, 'dealt', 'Vehicle ram', Math.min(before, hit));
  if (hp > 0) { raid.propHp.set(prop, hp); return false; }
  raid.propHp.delete(prop); w.crushedParts.push(prop.parts);
  for (const n of prop.cells) if (w.grid[n] === CRUSHABLE && w.roadProps.get(n) === prop) w.grid[n] = 0;
  parkingChanged(raid); raid.sfx('break', x, z);
  return true;
}
const ramDamage = closing => 28 * Math.min(1, closing / CAR_TOP);

// Tuning guess: a survivor travels 0.24 m per m/s of closing speed (4.08 m at top
// speed). Resolve short axis steps separately so a wall only absorbs its normal component.
function ramBody(raid, v, e, cells, closing, dx, dz) {
  const hit = v === raid.driving ? 8 + 20 * Math.min(1, closing / CAR_TOP) : ramDamage(closing);
  const playerSource = v === raid.driving ? 'Vehicle ram' : undefined;
  raid.damageEnemy(e, hit, { playerSource, ram: true, fx: v.x, fz: v.z });
  if (!e.dead && raid.humanLooking(e)) shove(raid, v, e, cells); // keep the pedestrian sidestep
  else if (!e.dead && e.speed && closing > 0) {
    const distance = 0.24 * Math.min(closing, CAR_TOP), steps = Math.ceil(distance / 0.16);
    const sx = dx * distance / steps, sz = dz * distance / steps;
    for (let i = 0; i < steps; i++) {
      const x = e.x, z = e.z;
      if (sx && pushClear(raid, e, x + sx, z)) e.x += sx;
      if (sz && pushClear(raid, e, e.x, z + sz)) e.z += sz;
      if (x === e.x && z === e.z) break;
    }
    raid.world.place(e);
  }
  damageCar(raid, v, hit * 0.5, { playerSource });
  return e.dead || !touches(e, cells, raid.world.size);
}

function stopAtObstacle(raid, v) {
  v.speed = 0;
  if (v.autodrive) { v.autodrive = false; raid.toast('Autodrive stopped: vehicle path blocked.'); }
}

export function drive(raid, dt, input) {
  const v = raid.driving, w = raid.world;
  const throttle = clamp(input.throttle || 0, -1, 1), steer = clamp(input.steer || 0, -1, 1);
  const target = throttle * (throttle < 0 ? CAR_REVERSE : CAR_TOP);
  const change = (!throttle ? DRAG : v.speed * throttle < 0 ? BRAKE : ACCEL) * dt;
  v.speed += clamp(target - v.speed, -change, change);
  const travel = v.speed * dt;
  const turn = -travel / AXLE * steer * 0.48 / (1 + 0.012 * v.speed ** 2);
  // Remember a continuous bumper contact. The swept candidate can occupy one more
  // grid cell than the last legal pose, so release only after a full cell of clearance.
  for (const e of v.contacts) if (!touches(e, v.cells, w.size, 1)) v.contacts.delete(e);
  if (!travel) {
    for (const e of raid.enemies) {
      if (e.untargetable || Math.abs(v.x - e.x) > 4 + e.r || Math.abs(v.z - e.z) > 4 + e.r ||
          v.contacts.has(e) || !touches(e, v.cells, w.size)) continue;
      v.contacts.add(e); ramBody(raid, v, e, v.cells, 0, 0, 0);
      if (!v.hp) break;
    }
    if (raid.driving) seat(raid);
    return;
  }
  // Bound corner travel, including rotation, and stop on the last legal pose.
  const steps = Math.ceil((Math.abs(travel) + Math.hypot(v.L, v.W) / 2 * Math.abs(turn)) / 0.16);
  for (let k = 0; k < steps; k++) {
    const mid = v.yaw + turn / steps / 2, yaw = v.yaw + turn / steps;
    const x = v.x + Math.sin(mid) * travel / steps, z = v.z + Math.cos(mid) * travel / steps;
    const cells = [], props = new Set(); let solid = false, other = null, brushed;
    for (const [i, j] of footprint(v, x, z, yaw)) {
      const n = j * w.size + i, raw = w.grid[n]; cells.push(n);
      if (!street(w, i, j) || raid.wreckCells.has(n)) { solid = true; break; }
      if (!raw) continue;
      const owner = raid.carAt.get(n);
      if (owner && owner.stamp === raw) { if (owner !== v) other = owner; }
      else if (soft(w, n, raw)) {
        // A tagged small fixture owns one cell. This is first contact: once covered,
        // the bumper sees its own stamp until it has fully passed the fixture.
        if (raw === CRUSHABLE && Math.abs(v.speed) >= 2) (brushed ||= []).push(w.roadProps.get(n));
      }
      else if (raw === CRUSHABLE) props.add(w.roadProps.get(n));
      else { solid = true; break; }
    }
    if (solid) {
      stopAtObstacle(raid, v);
      break;
    }
    const body = !other && !props.size && bodyInWay(raid, cells, x, z, v);
    if (other || props.size || body) {
      // Relative velocity along the bumper: a head-on hit costs more than a following tap.
      const closing = Math.abs(v.speed - (other && !other.wait ? other.speed * Math.cos(v.yaw - other.yaw) : 0));
      let cleared = false;
      if (body || closing >= 2) {
        seat(raid); // blast and knockback use the last legal pose, even on a long frame
        if (body) {
          if (!v.contacts.has(body)) {
            v.contacts.add(body);
            cleared = ramBody(raid, v, body, cells, closing, Math.sin(mid) * Math.sign(travel), Math.cos(mid) * Math.sign(travel));
            if (cleared) v.contacts.delete(body);
          }
        } else {
          const hit = ramDamage(closing);
          if (other) { damageCar(raid, other, hit, { playerSource: 'Vehicle ram' }); cleared = !other.hp; }
          else {
            cleared = true;
            for (const prop of props) if (!damageRoadProp(raid, prop, hit, x, z)) cleared = false;
          }
          damageCar(raid, v, hit * 0.5, { playerSource: 'Vehicle ram' });
        }
      }
      if (v.autodrive && !cleared) stopAtObstacle(raid, v);
      else if (v.hp) v.speed *= cleared ? 0.7 : -0.32;
      break;
    }
    if (brushed) {
      const hit = ramDamage(Math.abs(v.speed));
      for (const prop of brushed) damageRoadProp(raid, prop, hit, x, z);
      damageCar(raid, v, hit * 0.5, { playerSource: 'Vehicle ram' });
      if (!v.hp) break;
    }
    stamp(raid, v, cells, OCCUPIED);
    v.x = x; v.z = z; v.yaw = yaw;
  }
  if (raid.driving) seat(raid);
}
