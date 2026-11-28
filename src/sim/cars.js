// Parked cars occupy the same low cover as street props. Distinct raw grid stamps let a
// driver move only their own cover, even if a later dressing pass wrote a prop over it.
import { clamp } from '../core/math.js';
import { STEP } from './height.js';
import { SURF } from './emit.js';
import { controlHint } from '../i18n/index.js';

export const PARKED = 4, OCCUPIED = 6;
// Only the pursuit field may spread out from the driver's seat through its own bodywork.
export const DRIVER_FIELD = Uint8Array.of(1, 0, 0, 1, 0, 0, 1);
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

export function initCars(raid) {
  raid.driving = null;
  // Tipped wrecks have a short square foot collider. Their projecting bumpers still
  // obstruct a car, without changing the on-foot interaction at their searchable rear.
  raid.wreckCells = new Set();
  for (const v of raid.world.vehicles) if (v.kind === 'wreck') {
    for (const [x, z] of footprint(v)) raid.wreckCells.add(z * raid.world.size + x);
  }
  raid.cars = raid.world.vehicles.filter(v => v.cells).map((v, id) => ({ ...v, id, speed: 0 }));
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
      if (raw && !((raw === PARKED || raw === OCCUPIED) && car.cells.includes(n))) return Infinity;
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
    if (Math.abs(v.x - p.x) > 4.8 || Math.abs(v.z - p.z) > 4.8 || !v.cells.every(i => w.grid[i] === PARKED)) continue;
    const d = approach(w, v, p.x, p.z, p.r);
    if (d < best) { best = d; near = v; }
  }
  return near && { type: 'car', key: `enterCar${near.id}`, st: near, need: 0.25, label: near.kind === 'taxi' ? 'Get in taxi' : 'Get in car' };
}

function seat(raid) {
  const v = raid.driving, p = raid.player;
  p.x = v.x; p.z = v.z; p.face = Math.PI / 2 - v.yaw; p.moving = false; p.stillT = 0;
  raid.world.place(p);
}

export function useCar(raid, it) {
  const car = it.st, w = raid.world;
  if (raid.driving) {
    if (!it.exit) return;
    car.speed = 0; raid.driving = null;
    for (const i of car.cells) if (w.grid[i] === OCCUPIED) w.grid[i] = PARKED;
    Object.assign(raid.player, it.exit); w.place(raid.player);
  } else {
    raid.driving = car; seat(raid);
    for (const i of car.cells) w.grid[i] = OCCUPIED;
    raid.toast(controlHint('W/S: drive or reverse. A/D: steer. Hold E to get out.', 'Move stick: up/down to drive or reverse, left/right to steer. Hold Use to get out.'));
  }
  raid.doorVer++; // Replan walking routes when a parking space changes.
  w.meshVer = (w.meshVer || 0) + 1; // Rebuild navmesh geometry; door open/close does not.
}

// Yield before a new cover cell would displace a pedestrian or grounded enemy. The
// vehicle deals no contact damage and never reveals a disguised body.
function displacesBody(raid, x, z, cells) {
  const w = raid.world;
  for (const e of raid.enemies) {
    if (e.dead || Math.abs(e.ay ?? e.fy ?? 0) > 1.8 || Math.abs(x - e.x) > e.r + 4 || Math.abs(z - e.z) > e.r + 4) continue;
    for (const [i, j] of cells) {
      if (w.grid[j * w.size + i] === OCCUPIED) continue;
      if ((e.x - clamp(e.x, i, i + 1)) ** 2 + (e.z - clamp(e.z, j, j + 1)) ** 2 < e.r * e.r) return true;
    }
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
    const cells = footprint(v, x, z, yaw);
    const fits = cells.every(([i, j]) => {
      const n = j * w.size + i;
      return street(w, i, j) && (w.grid[n] === OCCUPIED || (!w.grid[n] && !raid.wreckCells.has(n)));
    });
    if (!fits || displacesBody(raid, x, z, cells)) { v.speed = 0; break; }
    for (const i of v.cells) if (w.grid[i] === OCCUPIED) w.grid[i] = 0;
    v.cells = cells.map(([i, j]) => j * w.size + i);
    for (const i of v.cells) w.grid[i] = OCCUPIED;
    v.x = x; v.z = z; v.yaw = yaw;
  }
  seat(raid);
}
