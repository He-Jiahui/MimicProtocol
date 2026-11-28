// Parked cars occupy the same low cover as street props. Distinct raw grid stamps let a
// driver move only their own cover, even if a later dressing pass wrote a prop over it.
import { Rng } from '../core/rng.js';
import { clamp } from '../core/math.js';
import { STEP } from './height.js';
import { SURF } from './emit.js';
import { controlHint } from '../i18n/index.js';

export const PARKED = 4, OCCUPIED = 6, TRAFFIC = 8, CRUSHABLE = 10;
// Pursuit may spread out from the driver's seat, but never through NPC traffic.
export const DRIVER_FIELD = Uint8Array.of(1, 0, 0, 1, 0, 0, 1);
// Starting tuning guesses for passenger cars and kerb fixtures.
const CAR_HP = 80, PROP_HP = 24, BLAST_RADIUS = 5.5, BLAST_SHARE = 0.45;
const TOP = 17, REVERSE = 6, ACCEL = 7, BRAKE = 14, DRAG = 5, AXLE = 2.65;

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
export function tagRoadProp(w, parts, x0, z0, x1, z1) {
  const prop = { parts, cells: [] };
  for (let z = Math.floor(z0); z < Math.ceil(z1); z++) for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
    const n = z * w.size + x;
    prop.cells.push(n); w.roadProps.set(n, prop); w.grid[n] = CRUSHABLE;
  }
}

// The index maps a moving cover cell back to its owner for bullets and bumpers.
function clearCover(raid, v) {
  for (const n of v.cells) if (raid.carAt.get(n) === v) {
    if (raid.world.grid[n] === v.stamp) raid.world.grid[n] = 0;
    raid.carAt.delete(n);
  }
}
function stamp(raid, v, cells, raw) {
  clearCover(raid, v);
  v.cells = cells; v.stamp = raw;
  for (const n of cells) { raid.world.grid[n] = raw; raid.carAt.set(n, v); }
}
function parkingChanged(raid) {
  raid.doorVer++;
  raid.world.meshVer = (raid.world.meshVer || 0) + 1;
}

export function initCars(raid) {
  const w = raid.world, rng = new Rng(raid.seed ^ w.seed).fork('passenger traffic');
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
  for (const v of road) {
    if (raid.traffic.length >= Math.round(road.length * 0.75)) break;
    if (!v.cells.every(n => w.grid[n] === PARKED)) continue;
    const { vert, c, half } = v.segment, side = Math.sign((vert ? v.x : v.z) - c) || 1;
    // Move off the kerb, inside the carriageway. Try a nearby gap on this segment if needed.
    const lane = c + side * Math.max(0, Math.min(half - 1, half * 0.35));
    const dir = vert ? side : -side, yaw = vert ? (dir > 0 ? 0 : Math.PI) : dir * Math.PI / 2;
    for (const offset of [0, 6, -6, 12, -12]) {
      const x = vert ? lane : v.x + offset, z = vert ? v.z + offset : lane;
      const cells = laneCells(raid, v, x, z, yaw);
      if (!cells) continue;
      stamp(raid, v, cells, TRAFFIC);
      Object.assign(v, { x, z, yaw, dir, speed: rng.range(3.5, 5.5), wait: 0 });
      raid.traffic.push(v);
      // Split just the moving lanes into short cross sections for the walking guide.
      // A crossing has both directions, so its shared cells are individually traversable.
      const lanes = w.trafficLanes || (w.trafficLanes = new Uint8Array(w.grid.length));
      const { a, b } = v.segment;
      for (let k = a; k < b; k++) for (let j = Math.floor(lane - v.W / 2 + 1e-8); j < Math.ceil(lane + v.W / 2 - 1e-8); j++) {
        lanes[vert ? k * w.size + j : j * w.size + k] |= vert ? 2 : 1;
      }
      break;
    }
  }
}

function laneCells(raid, v, x, z, yaw) {
  const w = raid.world, { vert, a, b } = v.segment, at = vert ? z : x;
  if (at - v.L / 2 < a || at + v.L / 2 > b) return null;
  const cells = [];
  for (const [i, j] of footprint(v, x, z, yaw)) {
    const n = j * w.size + i, s = w.surf(i, j);
    if (!(s === SURF.ROAD || s === SURF.ALLEY || (s >= SURF.XWALK_X && s <= SURF.LANE_Z)) || !street(w, i, j)
        || raid.wreckCells.has(n) || (w.grid[n] && !(raid.carAt.get(n) === v && w.grid[n] === v.stamp))) return null;
    cells.push(n);
  }
  return cells;
}

function touches(body, cells, size) {
  if (!body || body.dead || Math.abs(body.ay ?? body.fy ?? 0) > 1.8) return false;
  for (const n of cells) {
    const i = n % size, j = Math.floor(n / size);
    if ((body.x - clamp(body.x, i, i + 1)) ** 2 + (body.z - clamp(body.z, j, j + 1)) ** 2 < body.r ** 2) return true;
  }
  return false;
}
function bodyInWay(raid, cells, x, z) {
  return raid.enemies.find(e => !e.untargetable && Math.abs(x - e.x) < 4 + e.r && Math.abs(z - e.z) < 4 + e.r && touches(e, cells, raid.world.size));
}

export function updateTraffic(raid, dt) {
  const w = raid.world, p = raid.player;
  for (const v of raid.traffic) {
    if (v.stamp !== TRAFFIC || !v.hp) continue;
    v.wait = Math.max(0, v.wait - dt);
    if (v.wait > 0) continue;
    const vert = v.segment.vert, at = vert ? v.z : v.x, half = v.L / 2;
    let pos = at, left = v.speed * dt;
    while (left > 0) {
      const delta = Math.min(0.8, left), next = pos + v.dir * delta; left -= delta;
      // Only a bumper crossing a grid line can claim new cover. Interpolate freely in between.
      if (Math.floor(next - half + 1e-8) !== Math.floor(pos - half + 1e-8) || Math.ceil(next + half - 1e-8) !== Math.ceil(pos + half - 1e-8)) {
        const x = vert ? v.x : next, z = vert ? next : v.z, cells = laneCells(raid, v, x, z, v.yaw);
        if (!cells) {
          v.dir *= -1; v.yaw = vert ? (v.dir > 0 ? 0 : Math.PI) : v.dir * Math.PI / 2;
          v.wait = 0.6; break;
        }
        if ((!raid.driving && Math.abs(p.x - x) < 4 && Math.abs(p.z - z) < 4 && touches(p, cells, w.size)) || bodyInWay(raid, cells, x, z)) {
          v.wait = 0.25; break;
        }
        stamp(raid, v, cells, TRAFFIC); w.trafficVer++;
      }
      pos = next;
    }
    if (vert) v.z = pos; else v.x = pos;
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
    car.speed = 0; raid.driving = null;
    stamp(raid, car, car.cells, PARKED);
    Object.assign(raid.player, it.exit); w.place(raid.player);
  } else if (car.stamp === TRAFFIC) {
    if (!it.stop) return;
    car.speed = 0; stamp(raid, car, car.cells, PARKED);
    raid.toast('Vehicle stopped. Use again to get in.');
  } else {
    if (it.stop || car.speed || car.stamp !== PARKED) return;
    raid.driving = car; seat(raid);
    stamp(raid, car, car.cells, OCCUPIED);
    raid.toast(controlHint('W/S: drive or reverse. A/D: steer. Hold E to get out.', 'Move stick: up/down to drive or reverse, left/right to steer. Hold Use to get out.'));
  }
  parkingChanged(raid);
}

export function damageCar(raid, car, amount) {
  if (!car.hp || !(amount > 0)) return;
  car.hp = Math.max(0, car.hp - amount);
  if (car.hp) return;
  const { x, z } = car, p = raid.player, damage = p.maxHp * BLAST_SHARE;
  if (raid.driving === car) { seat(raid); raid.driving = null; }
  clearCover(raid, car); car.cells = []; car.speed = 0;
  parkingChanged(raid);
  raid.emit({ t: 'explode', x, z, r: BLAST_RADIUS, col: [1, 0.44, 0.13], shake: 0.2 });
  raid.sfx('blast', x, z); raid.toast('Vehicle destroyed: explosion!', '#ff985d');
  raid.forRadius(x, z, BLAST_RADIUS, e => raid.damageEnemy(e, damage, { carBlast: true, fx: x, fz: z }));
  for (let i = raid.summons.length - 1; i >= 0; i--) {
    const s = raid.summons[i];
    if (Math.hypot(s.x - x, s.z - z) > BLAST_RADIUS || !raid.sameLevel(car, s, 2.5)) continue;
    if (s.post) raid.damagePost(s, damage); else raid.removeSummon(s); // temporary summons have no HP
  }
  if (Math.hypot(p.x - x, p.z - z) <= BLAST_RADIUS + p.r * 0.5 && raid.sameLevel(car, p, 2.5)) raid.damagePlayer(damage, x, z, { area: true });
  for (const other of raid.cars) if (other.hp && Math.hypot(other.x - x, other.z - z) <= BLAST_RADIUS) damageCar(raid, other, damage);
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

// Deflect a surviving pedestrian sideways if the whole short shove is clear. A wall
// behind them still wins; never resolve a ram by teleporting a body through cover.
function shove(raid, v, e, cells) {
  if (!e.speed) return false; // anchored enemies keep their ground
  const w = raid.world, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  const near = (e.x - v.x) * c - (e.z - v.z) * s >= 0 ? 1 : -1;
  for (const side of [near, -near]) for (let d = 0.2; d <= v.W + e.r + 1; d += 0.2) {
    const x = e.x + c * d * side, z = e.z - s * d * side;
    if (!w.circleFree(x, z, e.r) || !w.walkLine(e.x, e.z, x, z)) break;
    if (!touches({ ...e, x, z }, cells, w.size)) { e.x = x; e.z = z; w.place(e); return true; }
  }
  return false;
}

export function drive(raid, dt, input) {
  const v = raid.driving, w = raid.world;
  const throttle = clamp(input.throttle || 0, -1, 1), steer = clamp(input.steer || 0, -1, 1);
  const target = throttle * (throttle < 0 ? REVERSE : TOP);
  const change = (!throttle ? DRAG : v.speed * throttle < 0 ? BRAKE : ACCEL) * dt;
  v.speed += clamp(target - v.speed, -change, change);
  const travel = v.speed * dt;
  const turn = -travel / AXLE * steer * 0.48 / (1 + 0.012 * v.speed ** 2);
  // Bound corner travel, including rotation. Stop on the last legal pose, not at the start
  // of the frame, so reversing away from a kerb never requires an unsticking teleport.
  const steps = Math.ceil((Math.abs(travel) + Math.hypot(v.L, v.W) / 2 * Math.abs(turn)) / 0.16);
  for (let k = 0; k < steps; k++) {
    const mid = v.yaw + turn / steps / 2, yaw = v.yaw + turn / steps;
    const x = v.x + Math.sin(mid) * travel / steps, z = v.z + Math.cos(mid) * travel / steps;
    const cells = [], props = new Set(); let solid = false, other = null;
    for (const [i, j] of footprint(v, x, z, yaw)) {
      const n = j * w.size + i, raw = w.grid[n]; cells.push(n);
      if (!street(w, i, j) || raid.wreckCells.has(n)) { solid = true; break; }
      if (!raw) continue;
      const owner = raid.carAt.get(n);
      if (owner && owner.stamp === raw) { if (owner !== v) other = owner; }
      else if (raw === CRUSHABLE) props.add(w.roadProps.get(n));
      else { solid = true; break; }
    }
    if (solid) { v.speed = 0; break; }
    const body = !other && !props.size && bodyInWay(raid, cells, x, z);
    if (other || props.size || body) {
      // Relative velocity along the bumper: a head-on hit costs more than a following tap.
      const closing = Math.abs(v.speed - (other && !other.wait ? other.speed * Math.cos(v.yaw - other.yaw) : 0));
      const hit = 28 * Math.min(1, closing / TOP);
      let cleared = false;
      if (closing >= 2) {
        seat(raid); // blast and knockback use the last legal pose, even on a long frame
        if (other) { damageCar(raid, other, hit); cleared = !other.hp; }
        else if (body) { raid.damageEnemy(body, hit, { ram: true, fx: v.x, fz: v.z }); cleared = body.dead || shove(raid, v, body, cells); }
        else {
          cleared = true;
          for (const prop of props) {
            const hp = (raid.propHp.get(prop) ?? PROP_HP) - hit;
            if (hp > 0) { raid.propHp.set(prop, hp); cleared = false; continue; }
            raid.propHp.delete(prop); w.crushedParts.push(prop.parts);
            for (const n of prop.cells) if (w.grid[n] === CRUSHABLE && w.roadProps.get(n) === prop) w.grid[n] = 0;
            parkingChanged(raid); raid.sfx('break', x, z);
          }
        }
        damageCar(raid, v, hit * 0.5);
      } else if (body) cleared = shove(raid, v, body, cells);
      if (v.hp) v.speed *= cleared ? 0.7 : -0.32;
      break;
    }
    stamp(raid, v, cells, OCCUPIED);
    v.x = x; v.z = z; v.yaw = yaw;
  }
  if (raid.driving) seat(raid);
}
