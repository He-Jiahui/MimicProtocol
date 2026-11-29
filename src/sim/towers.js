// Mall towers of the Spindle Ward core: large mixed-use buildings whose storeys are stacked.
//
// The district keeps one walkable elevation per cell, so a tower holds its storeys as layers
// and only one of them occupies the footprint at a time: the one at the operator's height.
// A layer is authored with the ordinary toolbox on a scratch pad, kept as two small cell
// maps (occupancy and floor) and a manifest (containers, call plates, lamps, rooms), and
// stamped into the district when the operator's climb reaches it. Its geometry is authored
// again on demand and held only for the storeys next to the operator (see storeyGeometry).
//
// Circulation: two walled stair cores on opposite corners of the floor. Flight m joins
// storeys m and m + 1 in the same cells on both. Even flights rise toward the street on
// the inner side; odd flights rise toward the rear on the outer side. Continuing in either
// direction means crossing the storey. The express lift only runs from the street to the
// sky lobby half way up; above it there are stairs and the bridges. The return shaft
// serves floors the operator has reached.
//
// Dimensions given for this work: a storey is 5 m, the core towers are 100 m, a large
// building is at least 50 m. Everything else here is layout, not a balance value.

import { MAT, SUB, SURF, SHAPE_COUNT, SHAPE, NO_CUT, primR, box, boxMM, cyl, ball, light } from './emit.js';
import { furnish } from './tower-furniture.js';
import { slope } from './height.js';
import { PLANT, patch } from './planting.js';
import { lotFrame } from './scenes.js';
import { Rng } from '../core/rng.js';
import { BLOCK, NEON } from './data.js';
import { clamp } from '../core/math.js';

export const TOWER = { STOREY: 5, CORE: 100, LARGE: 50 };
// Names of the places built here.
export const MALL = { twin: 'Halyard Exchange', a: 'Halyard Exchange', b: 'Bobbin Court', bridge: 'Selvage Span', singles: ['Thimble Galleria', 'Gimbal House'] };
// Heights of the additional large buildings, tallest first (each at least TOWER.LARGE).
const SINGLE_H = [75, 60];
// Footprint and lot dimensions are tuning guesses. Allow for the light well and setbacks
// when choosing frontage so the minimum plate actually fits inside the selected lot.
const MIN_W = 36, MAX_W = 44, MIN_D = 40, MAX_D = 48;
const WELL = 8, TWIN_MARGIN = 2, STACK_MARGIN = 6, DEPTH_MARGIN = 7;
const H = TOWER.STOREY, SLAB = 0.35, CEIL = H - SLAB, CUT = 2.58;
const OPP = { 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' };
const CAP = [0.035, 0.038, 0.046], STEEL = [0.12, 0.14, 0.16], DARK = [0.05, 0.055, 0.06], BRASS = [0.45, 0.31, 0.17];
const TERRAZZO = [0.34, 0.35, 0.36], SLATE = [0.16, 0.17, 0.19], PLASTER = [0.3, 0.3, 0.31], TIMBER = [0.24, 0.17, 0.1];
const ICE = [0.55, 0.86, 1], WARM = [1, 0.74, 0.46], ROSE = [1, 0.45, 0.6], ALARM = [1, 0.25, 0.2];
// Floor texture override for a tile slab (see the plain branch of the mesh shader): the
// polished lobby terrazzo and the dark arcade slate, whichever district the tower stands in.
const FLOOR_TERRAZZO = 4, FLOOR_SLATE = 2;

// ---------------------------------------------------------------- queries
export const inFoot = (t, x, z, m = 0) => x >= t.foot[0] - m && z >= t.foot[1] - m && x < t.foot[2] + m && z < t.foot[3] + m;
export function towerAt(w, x, z) { for (const t of w.towers || []) if (inFoot(t, x, z)) return t; return null; }
export const onBridge = (t, x, z) => t.bridges.some((b) => x >= b.rect[0] && z >= b.rect[1] && x < b.rect[2] && z < b.rect[3]);
export const storeyY = (k) => k * H;
// Is a thing that stands on a tower storey on the storey now loaded? (Anything else: always.)
export const present = (w, o) => o.tower === undefined || o.tower === null || w.stacks[o.tower].layer === o.storey;
// The storey a height belongs to, by the floor at or under it.
export const storeyOf = (t, y) => clamp(Math.floor((y + 0.01) / H), 0, t.storeys);
// A body on flight m (the stair between storeys m and m + 1), landings included?
export function onFlight(t, m, x, z) {
  if (m < 0 || m >= t.storeys) return false;
  const [u, v] = t.local(x, z), c = t.cores[m % 2];
  return u >= c.u && u < c.u + 2 && v >= c.v && v < c.v + 14;
}

// ---------------------------------------------------------------- the pad
// A scratch sheet with the district's coordinates: the authoring tools write a storey here.
function padOf(w) {
  const base = w.base || w;
  if (base.pad) return base.pad;
  const S = base.size, pad = Object.create(base);
  Object.assign(pad, {
    grid: new Uint8Array(S * S), floor: new Int16Array(S * S), drop: new Uint8Array(S * S), hmark: new Uint8Array(S * S),
    surface: new Uint8Array(S * S), doorCell: new Int16Array(S * S), hasHeight: true, isPad: true,
  });
  Object.defineProperty(base, 'pad', { value: pad, enumerable: false, writable: true });
  return pad;
}
const SINK = { push() {} };
function resetPad(P, t, keep) {
  const S = P.size, [x0, z0, x1, z1] = t.foot;
  for (let z = z0; z < z1; z++) { P.grid.fill(0, z * S + x0, z * S + x1); P.floor.fill(0, z * S + x0, z * S + x1); P.hmark.fill(0, z * S + x0, z * S + x1); }
  P.keepGeometry = keep;
  P.containers = []; P.pois = []; P.windows = []; P.doors = []; P.plantPatches = [];
  P.blocks = Array.from({ length: P.n * P.n }, () => ({ lights: [], containers: [], pois: [], ped: [], vents: [], doors: [], perches: [] }));
  P.build = Array.from({ length: SHAPE_COUNT }, () => Array.from({ length: P.n * P.n }, () => (keep ? [] : SINK)));
}

// ---------------------------------------------------------------- one storey
// Tools in the tower's own frame: u from the wall that faces its twin (or its left), v
// inward from the street front. Heights are given over the storey's floor.
function kit(P, t, k) {
  const F = t.F, y = k * H, R = F.rect, at = (u, v) => { const [x, z] = F.pt(u, v); return { x, z }; };
  const fill = (u0, v0, u1, v1, c) => P.fillRect(...R(u0, v0, u1, v1), c);
  const panel = (u0, v0, u1, v1, lo, hi, mat, col, ...p) => boxMM(P, ...R(u0, v0, u1, v1), y + lo, y + hi, mat, col, ...p);
  const floor = (u0, v0, u1, v1, m) => P.setFloor(...R(u0, v0, u1, v1), m);
  // A full-height wall with the dark cap the cut-away shows where it slices it.
  const wall = (u0, v0, u1, v1, col = t.wallCol, top = CEIL) => {
    if (u1 <= u0 || v1 <= v0) return;
    fill(u0, v0, u1, v1, 1); panel(u0, v0, u1, v1, 0, top, MAT.PLAIN, col, 0, SUB.WALL);
    if (top > CUT) panel(u0 + 0.03, v0 + 0.03, u1 - 0.03, v1 - 0.03, 0, CUT, MAT.PLAIN, CAP, 0, SUB.CAP);
  };
  const low = (u0, v0, u1, v1, h, col, sub = SUB.METAL, mat = MAT.PLAIN) => { fill(u0, v0, u1, v1, 2); panel(u0, v0, u1, v1, 0, h, mat, col, 0, sub); };
  const lamp = (u, v, col, reach = 14, power = 1.7, fixture = null) => {
    const p = at(u, v); light(P, p.x, y + 3.5, p.z, col, reach, power);
    if (fixture) furnish({ P, F, y }, fixture, u, v, CEIL - (fixture === 'pendant' ? .95 : .05), 'in', col);
    else panel(u - 0.5, v - 0.5, u + 0.5, v + 0.5, CEIL - 0.12, CEIL - 0.04, MAT.EMISSIVE, col, 2.6);
  };
  // Keep flat landings and their approaches free of furniture and loot, too.
  const stairs = [k, k - 1].filter((m) => m >= 0 && m < t.storeys).map((m) => t.cores[m % 2]);
  const free = (u, v) => {
    if (stairs.some((c) => u >= c.u - (c.side < 0 ? 3 : 0) && u < c.u + (c.side > 0 ? 5 : 2) && v >= c.v && v < c.v + 14)) return false;
    const p = at(u + 0.5, v + 0.5); return P.cell(p.x, p.z) === 0 && P.floorAt(p.x, p.z) === y;
  };
  const bin = (u, v, kind, extra = {}) => {
    if (!free(u, v)) return null;
    const p = at(u + 0.5, v + 0.5);
    return P.addContainer(p.x, p.z, kind, true, { yaw: F.yawIn, tower: t.id, storey: k, level: y, span: t.h, ...extra });
  };
  return { P, t, k, y, F, R, at, fill, panel, floor, wall, low, lamp, free, bin, rng: new Rng((t.seed ^ Math.imul(k + 1, 2654435761)) >>> 0).fork('storey') };
}

// The plan every storey shares, in the tower's frame.
function plan(W, D) {
  const outerAisle = W - 7, cv = Math.floor((D - 14) / 2);
  // Leave a passage behind the front core for the Selvage Span. Both stair doors face the floor.
  const cores = [{ u: 4, v: 1, side: 1 }, { u: W - 3, v: D - 15, side: -1 }];
  const e0 = clamp(Math.floor(outerAisle / 2) - 1, 7, outerAisle - 8);
  // Extra plate width goes to the court. Keep the front-core passage; leave eight metres
  // to the rear core wall for the stair aisle.
  return { cores, shaft: { u: W - 4, v: cv - 4 }, void: [9, 8, outerAisle - 8, D - 8], e0, lobby: outerAisle - 3 };
}

// The outside face of the lobby wall and the centre of its two-metre doorway. Each
// core rises toward its corner, so the two landings open at opposite ends of its wall.
function stairDoor(c, upper) {
  return { u: c.side > 0 ? c.u + 3 : c.u - 1, v: c.v + ((c.side > 0) === upper ? 1 : 13) };
}

// A flight is drawn by its lower storey, but both layers carry identical walkable treads.
function stair(T, m, holes) {
  const { t, floor, panel } = T, c = t.cores[m % 2], { u, v, side } = c, y = m * H, inward = side < 0;
  const upper = m < T.k, roof = T.k === t.storeys;
  const door = stairDoor(c, upper), wallU = side > 0 ? u + 2 : u - 1;
  const wall = (a, b, d, e) => T.wall(a, b, d, e, t.coreCol, roof ? 3.2 : CEIL);
  // The front core has a passage behind it; the outer core backs onto the facade.
  if (side > 0) wall(u - 1, v, u, v + 14);
  wall(wallU, v, wallU + 1, door.v - 1); wall(wallU, door.v + 1, wallU + 1, v + 14);
  if (inward) wall(u - 1, v - 1, u + 2, v);
  else wall(u - 1, v + 14, u + 3, v + 15);
  floor(u, v, u + 2, v + 2, inward ? y : y + H);
  floor(u, v + 12, u + 2, v + 14, inward ? y + H : y);
  slope(T.P, ...T.R(u, v + 2, u + 2, v + 12), inward ? T.F.inward : OPP[T.F.inward], y, y + H);
  if (roof) {
    // Above the parapet the stair head still has a full enclosure under its cap.
    const parapetTop = (a, b, d, e) => panel(a, b, d, e, 1.35, 3.2, MAT.PLAIN, t.coreCol, 0, SUB.WALL);
    if (inward) { parapetTop(u + 2, v, u + 3, v + 15); parapetTop(u - 1, v + 14, u + 2, v + 15); }
    else parapetTop(u - 1, v - 1, u + 3, v);
  }
  if (upper) holes.push([u, v, u + 2, v + 14]);
  else {
    for (let j = 1; j <= 10; j++) {
      const row = v + (inward ? 1 + j : 12 - j), nose = row + (inward ? 0 : 0.9);
      panel(u, row, u + 2, row + 1, -SLAB, j * 0.5, MAT.PLAIN + NO_CUT, [0.2, 0.2, 0.21], 0, SUB.QUAY);
      panel(u + 0.1, nose, u + 1.9, nose + 0.1, j * 0.5, j * 0.5 + 0.03, MAT.EMISSIVE + NO_CUT, [0.95, 0.86, 0.68], 1.3);
    }
    // The lower layer renders the full flight, including its upper landing, even before the latch.
    const topV = inward ? v + 12 : v, railU = inward ? u + 1.85 : u + 0.15;
    panel(u, topV, u + 2, topV + 2, H - SLAB, H, MAT.PLAIN + NO_CUT, SLATE, 0, SUB.TILE, FLOOR_SLATE);
    const rail = T.at(railU, v + 7);
    primR(T.P, SHAPE.BOX, rail.x, y + 3.65, rail.z, 0.07, 0.07, Math.hypot(10, H), MAT.PLAIN, BRASS, 0, SUB.METAL, 0, 0, 0, T.F.yawIn, (inward ? -1 : 1) * Math.atan2(H, 10));
  }
  // Green at the upward door, warm at the downward door. The board is on the solid
  // part of the wall beside the opening; the inlay continues out into the lobby.
  const col = upper ? WARM : [0.55, 1, 0.7], boardV = door.v === v + 1 ? v + 2.2 : v + 10.6;
  panel(door.u - 0.07, boardV, door.u + 0.07, boardV + 1.1, 1.5, 2.5, MAT.SIGN, col, 2.6, (t.seed % 97) / 97, 2);
  panel(Math.min(door.u, door.u + 1.8 * side), door.v - 0.1, Math.max(door.u, door.u + 1.8 * side), door.v + 0.1, 0.004, 0.03, MAT.EMISSIVE, col, 1.8);
  if (!roof) T.lamp(door.u + side, door.v, col, 12);
  return door;
}

// Walls, stair cores and floor plate of storey k. roof: the deck at the top.
function skeleton(T, roof, gaps) {
  const { t, k, y, wall, floor, panel } = T, { W, D } = t;
  const tile = k === 0 || k === t.mid ? FLOOR_TERRAZZO : FLOOR_SLATE, slabCol = k === 0 || k === t.mid ? TERRAZZO : SLATE;
  floor(0, 0, W, D, y);
  // Perimeter: a parapet on the roof, full walls below. Kept a hand inside the facade plane.
  const top = roof ? 1.3 : CEIL, e = 0.08;
  const runs = (lo, hi, open) => { const out = []; let a = lo; for (const [g0, g1] of open.slice().sort((p, q) => p[0] - q[0])) { if (g0 > a) out.push([a, g0]); a = Math.max(a, g1); } if (a < hi) out.push([a, hi]); return out; };
  const per = (u0, v0, u1, v1) => {
    T.fill(u0, v0, u1, v1, 1);
    const a = Math.max(u0, e), b = Math.max(v0, e), cc = Math.min(u1, W - e), d = Math.min(v1, D - e);
    panel(a, b, cc, d, 0, top, MAT.PLAIN, roof ? STEEL : t.wallCol, 0, roof ? SUB.METAL : SUB.WALL);
    if (!roof) panel(a + 0.03, b + 0.03, cc - 0.03, d - 0.03, 0, CUT, MAT.PLAIN, CAP, 0, SUB.CAP);
    else panel(a, b, cc, d, top, top + 0.05, MAT.EMISSIVE, ICE, 1.8);
  };
  for (const [a, b] of runs(0, W, gaps.front)) per(a, 0, b, 1);
  for (const [a, b] of runs(0, W, gaps.back)) per(a, D - 1, b, D);
  for (const [a, b] of runs(1, D - 1, gaps.inner)) per(0, a, 1, b);
  per(W - 1, 1, W, D - 1);
  const holes = [], doors = [];
  for (const m of [k, k - 1]) if (m >= 0 && m < t.storeys) doors[m % 2] = stair(T, m, holes);
  if (!roof) {
    // Follow the inlay along each lobby and across the clear aisle in front of the atrium.
    const crossV = t.void[1] - 0.5, col = k <= t.mid ? ICE : WARM;
    const aisleU = (i) => doors[i].u + 1.5 * t.cores[i].side;
    const line = (a, b, c, d) => panel(a, b, c, d, 0.004, 0.028, MAT.EMISSIVE, col, 1.3);
    doors.forEach((door, i) => line(aisleU(i) - 0.06, Math.min(door.v, crossV), aisleU(i) + 0.06, Math.max(door.v, crossV)));
    line(aisleU(0), crossV - 0.06, k ? aisleU(1) : t.shaft.u - 1, crossV + 0.06);
  }
  if (T.open) holes.push(T.void);
  for (const [a, b, cc, d] of slabRects(W, D, holes)) panel(Math.max(a, e), Math.max(b, e), Math.min(cc, W - e), Math.min(d, D - e), -SLAB, 0, MAT.PLAIN + NO_CUT, slabCol, 0, SUB.TILE, tile);
  // The express shaft: a solid riser on every storey, doors only where the car stops.
  const s = t.shaft, stop = t.express.indexOf(k);
  if (!roof) {
    wall(s.u, s.v, W - 1, s.v + 3, STEEL);
    if (stop >= 0) {
      panel(s.u - 0.07, s.v + 0.4, s.u, s.v + 2.6, 0, 2.4, MAT.GLOSS, [0.2, 0.24, 0.27]);
      panel(s.u - 0.09, s.v + 1.46, s.u, s.v + 1.54, 0, 2.4, MAT.PLAIN, BRASS, 0, SUB.METAL);
      panel(s.u - 0.1, s.v + 0.3, s.u, s.v + 2.7, 2.4, 2.55, MAT.EMISSIVE, ICE, 2.6);
      // One plate a direction: up on the near side of the doors, down on the far side.
      const plates = [];
      if (stop + 1 < t.express.length) plates.push([s.v + 0.5, t.express[stop + 1]]);
      if (stop > 0) plates.push([s.v + 2.5, t.express[stop - 1]]);
      for (const [v, dest] of plates) {
        const p = T.at(s.u - 0.6, v);
        T.P.pois.push({ id: T.P.pois.length, type: 'lift', x: p.x, z: p.z, zone: T.P.zoneAt(p.x, p.z), up: dest > k, to: { x: p.x, z: p.z }, dest: dest * H, tower: t.id, storey: k, toStorey: dest, express: true });
        panel(s.u - 0.12, v - 0.14, s.u - 0.04, v + 0.14, 1.05, 1.4, MAT.EMISSIVE, dest > k ? ICE : WARM, 3);
      }
    } else panel(s.u - 0.05, s.v + 0.4, s.u, s.v + 2.6, 0, 2.4, MAT.PLAIN, DARK, 0, SUB.METAL);
  }
}
// The return car stands against the front wall. On the concourse, walk along its
// bank of call plates to pick a visited floor. Upstairs there is one street button.
function returnLift(T, climbed) {
  const { t, k, at, panel } = T, { u, v } = t.returnShaft;
  const pitch = 0.5, width = t.storeys * pitch;
  const buttonAt = floor => u + (floor - 0.5) * pitch;
  // Recess the car into the solid perimeter so the approach aisle keeps its full width.
  panel(u, 0.1, u + width, v + 0.01, 0, k === t.storeys ? 3 : CEIL, MAT.PLAIN, STEEL, 0, SUB.METAL);
  const middle = u + width / 2, landing = at(middle, v + 0.9);
  panel(middle - 1, v, middle + 1, v + 0.06, 0, 2.5, MAT.GLOSS, STEEL);
  panel(middle - 0.04, v, middle + 0.04, v + 0.08, 0, 2.5, MAT.PLAIN, BRASS);
  for (let floor = 1; floor <= (k ? 1 : t.storeys); floor++) {
    const button = buttonAt(floor), dest = k ? 0 : floor;
    const pos = k ? landing : at(button, v + 0.9);
    T.P.pois.push({ type: 'lift', ...pos, zone: T.P.zoneAt(pos.x, pos.z), tower: t.id, storey: k,
      returnLift: true, up: !k, toStorey: dest, dest: dest * H, to: k ? at(buttonAt(k), v + 0.9) : landing });
    const x = k ? middle : button, lit = k || climbed?.has(dest);
    panel(x - 0.17, v + 0.08, x + 0.17, v + 0.14, 1.12, 1.46, lit ? MAT.EMISSIVE : MAT.PLAIN, lit ? WARM : DARK, lit ? 3 : 0);
  }
}

// A shutter across the first tread, beyond the shared landing. Its collision is
// owned by the raid. Only the loaded, closed shutter needs resident geometry.
function stairGate(T, closed) {
  const { t, k, panel } = T, c = t.cores[k % 2], inward = c.side < 0;
  const u = c.u, v = c.v + (inward ? 2 : 11);
  const pos = T.at(u + 1, v + (inward ? -0.5 : 1.5));
  T.out.gateRect = T.R(u, v, u + 2, v + 1);
  T.P.pois.push({ type: 'stairGate', ...pos, zone: T.P.zoneAt(pos.x, pos.z), tower: t.id, storey: k });
  if (closed) {
    panel(u, v, u + 2, v + 1, 0.5, 2.9, MAT.PLAIN, STEEL, 0, SUB.CORRUGATED);
    panel(u, v - 0.02, u + 2, v + 1.02, 1.5, 1.64, MAT.EMISSIVE, ALARM, 2.8);
  }
}
// Rectangles covering [0, W) x [0, D) but for the holes (each hole a rectangle, disjoint).
function slabRects(W, D, holes) {
  const vs = [...new Set([0, D, ...holes.flatMap((h) => [h[1], h[3]])])].sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < vs.length; i++) {
    const v0 = vs[i], v1 = vs[i + 1], cut = holes.filter((h) => h[1] <= v0 && h[3] >= v1).sort((a, b) => a[0] - b[0]);
    let u = 0;
    for (const h of cut) { if (h[0] > u) out.push([u, v0, h[0], v1]); u = Math.max(u, h[2]); }
    if (u < W) out.push([u, v0, W, v1]);
  }
  return out;
}

// Shop or office bays down the inner wall: fins a metre thick, a counter across each mouth.
function bays(T, office, skip) {
  const { t, rng, wall, low, panel, bin } = T, last = T.room ? t.void[3] - 1 : t.D - 2, made = [];
  let streetCart = false;
  for (let v = 2; v + 4 <= last; v += 5) {
    // Shallow front bays keep the passage behind the stair core open to the span.
    const shallow = v < t.cores[0].v + 17;
    if (!shallow && v + 5 <= last && !skip.some(([s0, s1]) => v + 4 >= s0 - 1 && v + 4 < s1 + 1)) wall(1, v + 4, 5, v + 5);
    if (skip.some(([s0, s1]) => v < s1 + 1 && v + 4 > s0 - 1)) continue;
    const col = rng.pick(NEON);
    if (office && shallow) {
      panel(1, v + 1, 1.35, v + 3, 0.7, 0.78, MAT.PLAIN, TIMBER, 0, SUB.TIMBER);
      panel(1, v + 1.3, 1.12, v + 2.1, 0.8, 1.3, MAT.EMISSIVE, ICE, 1.4, rng.float());
      panel(1, v + 0.3, 1.1, v + 3.7, 2.02, 2.5, MAT.SIGN, col, 2.6, rng.float(), 0);
    } else if (office) {
      T.fill(2, v + 1, 4, v + 2, 2); furnish(T, 'desk', 3, v + 1.5);
      panel(2.3, v + 1.2, 2.9, v + 1.24, 0.76, 1.2, MAT.EMISSIVE, [0.5, 0.75, 1], 1.4, rng.float());
      T.fill(1, v + 3, 2, v + 4, 2); furnish(T, 'narrowRack', 1.5, v + 3.5, 0, 'across');
    } else {
      // The first full-depth bay on the street floor takes the directory and cart;
      // the front bays stay open behind the stair core.
      if (!shallow && T.k === 0 && !streetCart) {
        T.fill(3, v, 4, v + 3, 2);
        furnish(T, 'sign', 3.5, v + .45); furnish(T, 'cart', 3.5, v + 1.99, 0, 'across');
        streetCart = true;
      } else if (!shallow) { low(3, v, 4, v + 3, 1.0, STEEL, SUB.METAL); panel(2.94, v - 0.04, 4.06, v + 3.04, 1.0, 1.06, MAT.GLOSS, [0.05, 0.05, 0.06]); }
      // Wall shelving behind the counter and a lit fascia over the mouth of the bay.
      for (const sy of [0.7, 1.25, 1.8]) panel(1, v + 0.2, 1.3, v + 3.8, sy, sy + 0.24, MAT.EMISSIVE, col, 0.5, rng.float());
      const signU = shallow ? 1 : 4.9;
      panel(signU, v + 0.3, signU + 0.1, v + 3.7, 2.02, 2.5, MAT.SIGN, col, 2.6, rng.float(), 0);
    }
    made.push(v);
  }
  // What is worth searching: a container at the back of some bays.
  const kinds = office ? ['records', 'locker', 'tin', 'locker'] : ['till', 'locker', 'crate', 'basket', 'pantry'];
  // Tuning guess: stock half of the actual bays, after allowing for bridge and stock-room doors.
  let want = Math.ceil(made.length / 2);
  for (const v of rng.shuffle(made.slice())) { if (want <= 0) break; if (bin(1, v, rng.pick(kinds))) want--; }
  return made;
}

// Seats, planters and a vending stand on the open floor, never on an aisle.
function dress(T, spots) {
  const { t, rng, low, panel, free } = T;
  for (const [u, v] of spots) {
    // The front axis stays an open aisle on every storey, from the doors to the atrium.
    if (v < t.void[1] && u + 2 > t.e0 && u < t.e0 + 4) continue;
    if (!free(u, v) || !free(u + 1, v)) continue;
    const r = rng.float();
    if (r < 0.4) { T.fill(u, v, u + 2, v + 1, 2); furnish(T, 'sofa', u + 1, v + .5); }
    else if (r < 0.75) { low(u, v, u + 1, v + 1, 0.6, [0.2, 0.2, 0.21], SUB.PLANTER); const p = T.at(u + 0.5, v + 0.5); patch(T.P, PLANT.SHRUB, p.x, T.y + 0.6, p.z, 1.05, 0.95, rng.float() * 6.283, 0.94, 0.1); }
    else { low(u, v, u + 1, v + 1, 1.9, [0.1, 0.12, 0.14], SUB.METAL, MAT.ENAMEL); panel(u + 0.08, v + 0.92, u + 0.92, v + 1.0, 0.5, 1.7, MAT.EMISSIVE, rng.pick(NEON), 1.6, rng.float()); }
  }
}

// A kiosk island: a counter two cells long under a low lit frame, its board read from beside it.
function kiosk(T, u, v, alongU = true) {
  const { rng, low, panel, free } = T, u1 = u + (alongU ? 2 : 1), v1 = v + (alongU ? 1 : 2), col = rng.pick(NEON);
  for (let a = u; a < u1; a++) for (let b = v; b < v1; b++) if (!free(a, b)) return false;
  low(u, v, u1, v1, 1.05, [0.13, 0.15, 0.17], SUB.METAL, MAT.ENAMEL);
  panel(u - 0.04, v - 0.04, u1 + 0.04, v1 + 0.04, 1.05, 1.1, MAT.GLOSS, [0.05, 0.05, 0.06]);
  for (const [a, b] of [[u, v], [u1 - 0.08, v], [u, v1 - 0.08], [u1 - 0.08, v1 - 0.08]]) panel(a, b, a + 0.08, b + 0.08, 1.1, 2.3, MAT.PLAIN, DARK, 0, SUB.METAL);
  panel(u - 0.1, v - 0.1, u1 + 0.1, v1 + 0.1, 2.3, 2.42, MAT.PLAIN, DARK, 0, SUB.METAL);
  if (alongU) panel(u + 0.1, v - 0.12, u1 - 0.1, v - 0.08, 1.9, 2.3, MAT.SIGN, col, 2.8, rng.float(), 0);
  else panel(u - 0.12, v + 0.1, u - 0.08, v1 - 0.1, 1.9, 2.3, MAT.SIGN, col, 2.8, rng.float(), 0);
  panel(u + 0.2, v + 0.2, u1 - 0.2, v1 - 0.2, 1.1, 1.3, MAT.EMISSIVE, col, 0.7, rng.float());
  return true;
}
// A cafe table and stool share the food hall's existing one-cell stamp.
function tables(T, spots) {
  for (const [u, v] of spots) {
    if (!T.free(u, v)) continue;
    T.fill(u, v, u + 1, v + 1, 2);
    furnish(T, 'longTable', u + .275, v + .5); furnish(T, 'stool', u + .78, v + .5);
  }
}

// The balustrade round the atrium opening and the dark of the shaft below it.
function atrium(T) {
  const { fill, panel } = T, [a0, b0, a1, b1] = T.void;
  fill(a0, b0, a1, b1, 2);
  for (const [a, b, c, d] of [[a0, b0, a1, b0 + 0.08], [a0, b1 - 0.08, a1, b1], [a0, b0, a0 + 0.08, b1], [a1 - 0.08, b0, a1, b1]]) {
    panel(a, b, c, d, 0, 1.08, MAT.GLOSS, [0.1, 0.16, 0.19]); panel(a - 0.02, b - 0.02, c + 0.02, d + 0.02, 1.08, 1.14, MAT.EMISSIVE, ICE, 1.7);
  }
  panel(a0, b0, a1, b1, -H - 0.2, -H - 0.1, MAT.PLAIN + NO_CUT, [0.012, 0.014, 0.018]);
}

function concourse(T) {
  const { t, y, at, fill, panel, low, lamp } = T, { D, e0 } = t, [a0, b0, a1, b1] = t.void;
  // Street doors: four metres of open portal at the front, and at the back onto the rear court.
  for (const v of [0, D - 1]) {
    panel(e0 - 0.2, v, e0, v + 1, 0, 3.4, MAT.PLAIN, BRASS, 0, SUB.METAL); panel(e0 + 4, v, e0 + 4.2, v + 1, 0, 3.4, MAT.PLAIN, BRASS, 0, SUB.METAL);
    panel(e0 - 0.2, v, e0 + 4.2, v + 1, 3.4, CEIL, MAT.PLAIN, t.wallCol, 0, SUB.WALL); panel(e0, v + 0.4, e0 + 4, v + 0.6, 3.2, 3.36, MAT.EMISSIVE, ICE, 2.6);
  }
  bays(T, false, []);
  furnish(T, 'clock', 3.5, 1.03, 2.05);
  // The court under the atrium: a lit column with a ring seat, planters at its corners.
  const cu = Math.floor((a0 + a1) / 2), cv = Math.floor((b0 + b1) / 2), c = at(cu, cv);
  fill(cu - 1, cv - 1, cu + 1, cv + 1, 1);
  cyl(T.P, c.x, y, y + 0.46, c.z, 1.7, MAT.PLAIN, [0.14, 0.15, 0.17], 0, SUB.TILE); cyl(T.P, c.x, y + 0.46, y + CEIL, c.z, 0.36, MAT.HOLO, ICE, 3);
  cyl(T.P, c.x, y + 0.46, y + CEIL, c.z, 0.5, MAT.GLOSS, [0.06, 0.1, 0.12], 0, 1);
  for (const [du, dv] of [[-3, -5], [2, -5], [-3, 4], [2, 4]]) low(cu + du, cv + dv, cu + du + 1, cv + dv + 1, 0.6, [0.2, 0.2, 0.21], SUB.PLANTER);
  // The front aisle branches toward the stair lobby and the express lift.
  panel(e0 + 1.94, 1, e0 + 2.06, b0 - 0.5, 0.005, 0.03, MAT.EMISSIVE, ICE, 1.6);
  // The concierge desk beside the doors: where a job is taken and handed in.
  low(e0 + 5, 3, e0 + 6, 6, 1.05, [0.16, 0.17, 0.19], SUB.METAL); panel(e0 + 4.96, 2.96, e0 + 6.04, 6.04, 1.05, 1.11, MAT.GLOSS, [0.05, 0.05, 0.06]);
  panel(e0 + 5.3, 4, e0 + 5.36, 5, 1.11, 1.6, MAT.EMISSIVE, WARM, 1.6);
  T.out.desk = at(e0 + 4.5, 4.5);
  lamp(e0 + 2, 4, ICE, 16, 1.7, 'pendant'); lamp(cu, cv - 4, ICE, 15); lamp(cu, cv + 4, WARM, 15); lamp(e0 + 2, D - 4, ICE, 14);
  dress(T, [[6, b1 + 2], [a1 + 1, b1 + 3]]);
  // Kiosks on the court, off the line from the doors to the column.
  // Tuning guess: two pairs of kiosks frame the central court, with an aisle between the pairs.
  for (const u of [a0, a1 - 2]) for (const v of [b0 + 2, b1 - 3]) kiosk(T, u, v);
}

function gallery(T, mouths) {
  const { t, lamp, rng } = T, { D, e0 } = t, [a0, b0, a1, b1] = T.void, food = T.k > t.mid;
  atrium(T);
  bays(T, false, mouths);
  dress(T, [[e0 - 3, 2], [e0 + 5, 2], [a0 + 1, b0 - 3], [a0 + 4, b0 - 3], ...(T.room ? [] : [[6, D - 3], [a0 + 2, D - 3], [a1 - 1, D - 4]])]);
  const col = food ? WARM : rng.pick([ICE, ROSE, ICE]);
  // The wider floors keep a kiosk row between the atrium rail and the stair lobby.
  if (t.lobby - a1 >= 5) for (let v = b0 + 2; v + 2 <= b1 - 2; v += 6) kiosk(T, a1 + 2, v, false);
  // Above the sky lobby the galleries are a food hall: tables at both ends of the floor.
  if (food) tables(T, [[e0 - 5, 4], [e0 - 5, 6], [e0 + 6, 4], [e0 + 6, 6], ...(T.room ? [] : [[a0 + 5, D - 5], [a0 + 8, D - 3], [a1 + 2, D - 5]])]);
  lamp(e0 + 2, 4, col, 15); lamp(6.5, (b0 + b1) / 2, col, 13, 1.7, 'strip'); if (!T.room) lamp(a0 + 2, D - 4, col, 14);
}

function skylobby(T) {
  const { t, at, low, lamp, panel, bin, P, k } = T, { D, e0 } = t, [a0, b0, a1, b1] = t.void;
  // A long bar down the inner wall, seat islands on the old atrium floor under a glass lantern.
  for (let v = 3; v + 5 <= D - 3; v += 7) {
    const u = v < t.cores[0].v + 17 ? 1 : 3;
    low(u, v, u + 1, v + 5, 1.08, TIMBER, SUB.TIMBER); panel(u - 0.06, v - 0.04, u + 1.06, v + 5.04, 1.08, 1.14, MAT.GLOSS, [0.05, 0.04, 0.04]);
    panel(1, v, 1.2, v + 5, 1.4, 2.5, MAT.EMISSIVE, WARM, 1.1, T.rng.float());
  }
  // Face the chairs into the lounge with an inlaid coffee table beside each.
  for (const [u, v] of [[a0, b0 + 1], [a1 - 2, b0 + 1], [a0, b1 - 2], [a1 - 2, b1 - 2]]) {
    T.fill(u, v, u + 2, v + 1, 2);
    furnish(T, u === a0 ? 'armchair' : 'lounge', u + .44, v + .5, 0, v === b0 + 1 ? 'in' : 'out');
    furnish(T, 'inlayTable', u + 1.45, v + .5);
  }
  panel(a0, b0, a1, b1, 0.004, 0.02, MAT.GLOSS, [0.05, 0.08, 0.1], 0, 1);
  bin(1, 4, 'till'); bin(1, Math.floor(D / 2), 'pantry'); bin(1, D - 5, 'locker'); bin(a1 + 1, D - 3, 'basket');
  // A Supply Cache stands in the lounge: the climb above starts from here.
  const c = at(a0 + 0.5, (b0 + b1) / 2 + 0.5);
  if (P.zoneAt(c.x, c.z) >= 1) { P.pois.push({ id: P.pois.length, type: 'cache', x: Math.floor(c.x) + 0.5, z: Math.floor(c.z) + 0.5, zone: P.zoneAt(c.x, c.z), tower: t.id, storey: k }); P.fillRect(c.x - 0.5, c.z - 0.5, c.x + 0.5, c.z + 0.5, 2); }
  lamp(e0 + 2, 4, WARM, 16); lamp((a0 + a1) / 2, (b0 + b1) / 2, ICE, 18, 2); lamp(a0 + 2, D - 4, WARM, 14);
}

function suite(T, mouths) {
  const { t, wall, lamp, bin, panel, rng } = T, { D, e0 } = t, [a0, b0, a1, b1] = T.void, mid = Math.floor((b0 + b1) / 2);
  // Tuning guess: four suites share a party wall where the atrium was. Each has its
  // own outside door, with the desk and records at the back, away from the doorway.
  const spine = Math.floor((a0 + a1) / 2);
  wall(a0, b0, a1, b0 + 1); wall(a0, b1 - 1, a1, b1); wall(a0, mid, a1, mid + 1); wall(spine, b0 + 1, spine + 1, b1 - 1);
  for (const [v0, v1] of [[b0 + 1, mid], [mid + 1, b1 - 1]]) {
    const d = Math.floor((v0 + v1) / 2) - 1;
    for (const [side, desk] of [[a0, spine - 2], [a1 - 1, spine + 1]]) {
      wall(side, v0, side + 1, d); wall(side, d + 2, side + 1, v1);
      T.fill(desk, v0 + 1, desk + 2, v0 + 2, 2);
      // Set the case back within the old desk stamp, facing into the unit.
      furnish(T, v0 === b0 + 1 ? 'bookcase' : 'cabinet', desk + 1, v0 + 1.3 + .15 * rng.float());
      bin(desk, v1 - 1, rng.pick(['records', 'locker']));
      lamp((side + spine) / 2, (v0 + v1) / 2, WARM, 9, 1.3);
    }
  }
  bays(T, true, mouths);
  dress(T, [[e0 - 3, 2], [e0 + 5, 2], ...(T.room ? [] : [[6, D - 3], [a0 + 2, D - 3]])]);
  lamp(e0 + 2, 4, WARM, 15); lamp(6.5, mid, WARM, 13); if (!T.room) lamp(a0 + 2, D - 4, WARM, 14);
}

// A stock room across the back of the floor: one door, racking, and what was left in it.
function stockroom(T) {
  const { t, wall, lamp, bin, panel, R, at } = T, { D } = t, [a0, , , b1] = t.void;
  // Enclose the room beside the rear stair lobby; crossing the floor need not trigger it.
  const end = t.cores[1].u - 5;
  wall(end, b1, end + 1, D - 1);
  wall(1, b1, a0 + 1, b1 + 1); wall(a0 + 4, b1, end, b1 + 1);
  panel(a0 + 1, b1, a0 + 4, b1 + 1, 3, CEIL, MAT.PLAIN, t.wallCol, 0, SUB.WALL); panel(a0 + 1, b1 + 0.45, a0 + 4, b1 + 0.55, 2.86, 3, MAT.EMISSIVE, ALARM, 2.2);
  for (let u = 3; u + 4 <= end; u += 6) {
    if (u < a0 + 5 && u + 4 > a0) continue;
    T.fill(u, b1 + 3, u + 4, b1 + 4, 2);
    furnish(T, 'wideRack', u + 1.13, b1 + 3.5);
    furnish(T, 'tallRack', u + 2.83, b1 + 3.5);
    furnish(T, 'carton', u + 3.72, b1 + 3.5);
  }
  bin(1, D - 2, 'crate'); bin(end - 2, D - 2, 'locker'); bin(Math.floor(end / 2), D - 2, 'crate');
  // Tuning guess: a picking basket and a pantry bin at opposite ends of the longer rack row.
  bin(3, b1 + 2, 'basket'); bin(end - 2, b1 + 2, 'pantry');
  lamp(a0 + 2.5, b1 + 3.5, ALARM, 12, 1.2); lamp(end - 2, b1 + 3.5, ALARM, 10, 1, 'strip');
  const [x0, z0, x1, z1] = R(1, b1 + 1, end, D - 1), c = at(a0 + 2.5, b1 + 4.5);
  T.out.rooms.push({ kind: 'stock', rect: [x0, z0, x1, z1], x: c.x, z: c.z, door: at(a0 + 2.5, b1 - 1.5) });
}

function roofDeck(T) {
  const { t, at, low, panel, P, k, y, fill } = T, { D } = t, c = t.cores[(k - 1) % 2], door = stairDoor(c, true);
  // Plant along the inner parapet, cover blocks on the deck, a beacon mast at the far end.
  for (let v = 3; v + 3 <= D - 3; v += 8) { low(1, v, 3, v + 3, 1.7, [0.17, 0.18, 0.19], SUB.CORRUGATED); panel(1.2, v + 0.2, 2.8, v + 2.8, 1.7, 1.78, MAT.PLAIN, DARK, 0, SUB.BARS); }
  // One extra service housing on the clear front-right of the deck. The incoming
  // rear housing sat in the opposite-diagonal rear stair core, so it is omitted.
  low(t.W - 5, 3, t.W - 2, 5, 1.2, STEEL, SUB.CORRUGATED);
  panel(t.W - 4.8, 3.2, t.W - 2.2, 4.8, 1.2, 1.28, MAT.PLAIN, DARK, 0, SUB.BARS);
  const ax = (t.W - 4) / 2, az = D / 2, hx = ax - 4, hz = D / 2 - 3;
  for (const [du, dv] of [[-0.55, -0.6], [0.55, -0.6], [-0.55, 0.6], [0.55, 0.6]]) {
    const u = Math.round(ax + du * hx), v = Math.round(az + dv * hz);
    fill(u, v, u + 1, v + 2, 1); panel(u, v, u + 1, v + 2, 0, 2.2, MAT.PLAIN, STEEL, 0, SUB.METAL); panel(u + 0.03, v + 0.03, u + 0.97, v + 1.97, 2.2, 2.26, MAT.EMISSIVE, ICE, 1.4);
  }
  // Helipad markings under the fight: a ring of studs and a lit cross.
  const m = at(ax, az);
  for (let q = 0; q < 16; q++) { const an = q * Math.PI / 8; ball(P, m.x + Math.cos(an) * Math.min(hx, hz) * 0.8, y + 0.05, m.z + Math.sin(an) * Math.min(hx, hz) * 0.8, 0.12, MAT.EMISSIVE, WARM, 3.2); }
  panel(ax - 2.5, az - 0.12, ax + 2.5, az + 0.12, 0.004, 0.03, MAT.EMISSIVE, ICE, 1.5); panel(ax - 0.12, az - 2.5, ax + 0.12, az + 2.5, 0.004, 0.03, MAT.EMISSIVE, ICE, 1.5);
  // The roof beacon by the stair head of the exchange: sounding it wakes what roosts up here.
  // The other roofs are quiet: what the plant crews left is the reward for the climb.
  const b = at(door.u + 2.5 * c.side, door.v + 2.5 * c.side);
  const bx = Math.floor(b.x) + 0.5, bz = Math.floor(b.z) + 0.5;
  if (t.roost) {
    P.fillRect(bx - 0.5, bz - 0.5, bx + 0.5, bz + 0.5, 2);
    cyl(P, bx, y, y + 1.2, bz, 0.22, MAT.PLAIN, STEEL, 0, SUB.METAL); ball(P, bx, y + 1.4, bz, 0.26, MAT.EMISSIVE, ALARM, 5);
    P.pois.push({ id: P.pois.length, type: 'roost', x: bx, z: bz, zone: P.zoneAt(bx, bz), tower: t.id, storey: k, name: 'Roof Beacon' });
  } else { T.bin(2, 1, 'crate'); T.bin(3, D - 2, 'locker'); }
  for (const [u, v] of [[ax, az - hz * 0.7], [ax, az + hz * 0.7], [door.u + 1.5 * c.side, door.v]]) { const p = at(u, v); light(P, p.x, y + 4, p.z, ICE, 20, 1.6); }
  T.out.arena = { x: m.x, z: m.z, hx: T.F.s < 2 ? hx : hz, hz: T.F.s < 2 ? hz : hx, y, landings: [], gate: null, railY: 8 };
}

// Lay storey k of a tower on the pad and report what it holds.
function layStorey(P, t, k, state) {
  const T = kit(P, t, k), roof = k === t.storeys;
  const mouths = t.bridges.filter((b) => b.storey === k).map((b) => [b.v, b.v + b.width]);
  T.out = { rooms: [], spawns: [] };
  T.room = !roof && t.rooms.includes(k);
  // A stock room takes the back of the floor, so the opening stops a walk short of its wall.
  T.void = T.room ? [t.void[0], t.void[1], t.void[2], t.void[3] - 3] : t.void;
  const kind = roof ? 'roof' : k === 0 ? 'concourse' : k === t.mid ? 'skylobby' : k > t.mid && (k - t.mid) % 2 === 1 ? 'suite' : 'gallery';
  T.open = kind === 'gallery';
  const door = k === 0 ? [[t.e0, t.e0 + 4]] : [];
  skeleton(T, roof, { front: door, back: door, inner: mouths });
  returnLift(T, state?.climbed);
  if (t.gates.includes(k)) stairGate(T, state?.closedGate === k);
  if (roof) roofDeck(T);
  else {
    // The mouth of a bridge: three metres of the inner wall open at this storey.
    for (const [v0, v1] of mouths) {
      T.panel(0.08, v0 - 0.16, 1, v0, 0, 3.2, MAT.PLAIN, BRASS, 0, SUB.METAL); T.panel(0.08, v1, 1, v1 + 0.16, 0, 3.2, MAT.PLAIN, BRASS, 0, SUB.METAL);
      T.panel(0.3, v0, 0.5, v1, 3, 3.16, MAT.EMISSIVE, ICE, 2.8); T.lamp(3, (v0 + v1) / 2, ICE, 10, 1.4);
    }
    if (T.room) stockroom(T);
    ({ concourse, gallery, skylobby, suite })[kind](T, mouths);
    if (k === t.storeys - 1) T.bin(t.lobby - 2, t.D - 3, 'bond');
  }
  // Where a wave can come from: the stair lobby and the two ends of the floor.
  const c = t.cores[(roof ? k - 1 : k) % 2], doorAt = stairDoor(c, roof);
  for (const [u, v] of [[doorAt.u + 1.25 * c.side, doorAt.v], [t.e0 + 2, 2.5], [t.void[0] - 1.5, t.D - 2.5], [t.lobby + 1.5, t.D - 2.5]]) { const p = T.at(u, v); if (P.circleFree(p.x, p.z, 0.6)) T.out.spawns.push(p); }
  // A clear point on the front aisle: survey marks and devices stand here.
  T.out.anchor = roof ? T.at(t.W - 10.5, Math.floor(t.D / 2) + 0.5) : T.at(t.e0 + 1.5, 5.5);
  T.out.kind = kind;
  return T.out;
}

// The cell maps and manifest of every storey, made once when the district is generated.
function bakeLayers(w, t) {
  const P = padOf(w), [x0, z0, x1, z1] = t.foot, fw = x1 - x0, fd = z1 - z0, S = w.size;
  t.layers = [];
  for (let k = 0; k <= t.storeys; k++) {
    resetPad(P, t, false);
    const out = layStorey(P, t, k), grid = new Uint8Array(fw * fd), floor = new Int16Array(fw * fd);
    for (let r = 0; r < fd; r++) { grid.set(P.grid.subarray((z0 + r) * S + x0, (z0 + r) * S + x1), r * fw); floor.set(P.floor.subarray((z0 + r) * S + x0, (z0 + r) * S + x1), r * fw); }
    const lights = [];
    P.blocks.forEach((b, i) => { for (const L of b.lights) lights.push([i, L]); });
    t.layers.push({ k, y: k * H, grid, floor, containers: P.containers, pois: P.pois, lights, ...out });
  }
  t.desk = t.layers[0].desk; t.arena = t.roost ? t.layers[t.storeys].arena : null;
}

// Instances of storey k, authored again on the pad: held only while the storey is resident.
export function storeyGeometry(w, t, k, state) {
  const P = padOf(w);
  resetPad(P, t, true);
  layStorey(P, t, k, state);
  let count = 0;
  const shapes = P.build.map((perBlock) => { const flat = perBlock.flat(); count += flat.length; return new Float32Array(flat); });
  // Indoor planters ride with the storey: understory patches only (render/vegetation.js draws them).
  return { tower: t.id, storey: k, shapes, floats: count, plants: new Float32Array(P.plantPatches.flat()) };
}

// Put storey k of a tower into the district's cell maps and block lists. grid: this raid's
// own copy of the storey's occupancy, when it has changed something on it.
export function setStorey(w, t, k, grid = null) {
  const S = w.stacks[t.id], cur = t.layers[S.layer], next = t.layers[k], [x0, z0, x1, z1] = t.foot, fw = x1 - x0, size = w.size;
  const G = w.grid, F = w.ownFloor(), src = grid || next.grid;
  for (let r = 0; r < z1 - z0; r++) { G.set(src.subarray(r * fw, (r + 1) * fw), (z0 + r) * size + x0); F.set(next.floor.subarray(r * fw, (r + 1) * fw), (z0 + r) * size + x0); }
  const gone = new Set([...cur.containers, ...cur.pois, ...cur.lights.map((l) => l[1])]);
  for (const b of t.blocks) {
    const B = w.blocks[b];
    B.containers = B.containers.filter((c) => !gone.has(c)).concat(next.containers.filter((c) => c.block === b));
    B.pois = B.pois.filter((p) => !gone.has(p)).concat(next.pois.filter((p) => w.blockIndex(p.x, p.z) === b));
    B.lights = B.lights.filter((L) => !gone.has(L)).concat(next.lights.filter((l) => l[0] === b).map((l) => l[1]));
  }
  S.layer = k;
  return next;
}
// A copy of the footprint's occupancy as a raid has left it.
export function gridOf(w, t) {
  const [x0, z0, x1, z1] = t.foot, fw = x1 - x0, out = new Uint8Array(fw * (z1 - z0));
  for (let r = 0; r < z1 - z0; r++) out.set(w.grid.subarray((z0 + r) * w.size + x0, (z0 + r) * w.size + x1), r * fw);
  return out;
}
// Which storeys of a tower are resident for an operator at p: the one stood on and its
// neighbours inside, the street doors and the floor over them from close by, none beyond.
export const STREAM_NEAR = 60;   // metres from the footprint (start, a tuning guess)
export function residentStoreys(w, t, p) {
  const layer = w.stacks[t.id].layer;
  if (inFoot(t, p.x, p.z) || onBridge(t, p.x, p.z)) return [layer - 1, layer, layer + 1].filter((k) => k >= 0 && k <= t.storeys);
  return inFoot(t, p.x, p.z, STREAM_NEAR) ? [0, 1] : [];
}

// ---------------------------------------------------------------- the shell
// What stands in the district whatever storey is loaded: the facade, the plinth round the
// street floor with its doors, the crown, and the first storey's cells.
function tower(w, rng, lot, u0, v0, W, D, h, name, mirror, twin, roost = false) {
  const foot = lot.rect(u0, v0, u0 + W, v0 + D), frame = lotFrame(...foot, lot.s);
  const F = mirror ? { ...frame, pt: (u, v) => frame.pt(W - u, v), rect: (a, b, c, d) => frame.rect(W - c, b, W - a, d) } : frame;
  const N = Math.round(h / H), mid = Math.floor(N / 2), P = plan(W, D), tint = rng.range(0.85, 1.15);
  const base = rng.pick([[0.07, 0.09, 0.12], [0.1, 0.12, 0.15], [0.09, 0.1, 0.12], [0.12, 0.13, 0.15]]);
  const t = {
    id: w.towers.length, name, foot, F, W, D, h, storeys: N, mid, twin, roost, seed: rng.fork('storeys').s >>> 0,
    cores: P.cores, shaft: P.shaft, returnShaft: { u: W - 2 - N * 0.5, v: 1 }, void: P.void, e0: P.e0, lobby: P.lobby, bridges: [], rooms: [],
    // The express car stops at the street, a quarter of the way up and the sky lobby: never above it.
    express: [...new Set([0, Math.floor(mid / 2), mid])],
    col: base.map((c) => c * tint), wallCol: PLASTER.map((c) => c * rng.range(0.8, 1.05)), coreCol: [0.2, 0.21, 0.23],
    local: (x, z) => { const s = lot.s, du = s < 2 ? x - foot[0] : z - foot[1], dv = s === 0 ? z - foot[1] : s === 1 ? foot[3] - z : s === 2 ? x - foot[0] : foot[2] - x, ru = s === 1 ? W - du : du; return [mirror ? W - ru : ru, dv]; },
  };
  // Four storeys between guards is a tuning guess. Keep the lobby free for express arrivals.
  const stride = 4;
  t.gates = [];
  for (let k = rng.fork('stair gates').irange(2, stride); k < N; k += stride) t.gates.push(k === mid ? k + 1 : k);
  // Stock rooms that answer an entry with a wave: one below the sky lobby, two above it.
  const rr = rng.fork('rooms'), pickIn = (a, b) => (b >= a ? rr.irange(a, b) : -1);
  t.rooms = [pickIn(2, mid - 1), pickIn(mid + 1, mid + Math.max(1, Math.floor((N - mid) / 2)) - 1), pickIn(mid + Math.floor((N - mid) / 2), N - 2)].filter((k, i, a) => k > 0 && a.indexOf(k) === i);
  t.blocks = [...new Set([[foot[0], foot[1]], [foot[2] - 1, foot[1]], [foot[0], foot[3] - 1], [foot[2] - 1, foot[3] - 1]].map(([x, z]) => w.blockIndex(x, z)))];
  w.towers.push(t);
  return t;
}
function shell(w, rng, t, K) {
  const [x0, z0, x1, z1] = t.foot, { W, D, h, e0, F } = t, R = F.rect, seed = rng.float() * 997, lit = rng.range(0.3, 0.55), cellW = rng.range(2.6, 3.4), accent = rng.int(8);
  w.paint(x0, z0, x1, z1, SURF.FLOOR);
  // The mass above the street floor, set back a storey up so the doors read under it.
  boxMM(w, x0, z0, x1, z1, CEIL, h - 0.4, MAT.FACADE, t.col, 1, seed, lit, cellW, accent);
  // The plinth: stone round the street floor, open at both doors.
  const plinth = [0.11, 0.115, 0.125], strip = (a, b, c, d) => boxMM(w, ...R(a, b, c, d), 0, CEIL, MAT.PLAIN, plinth, 0, SUB.WALL);
  for (const [v, vv] of [[0, 0.08], [D - 0.08, D]]) { strip(0, v, e0, vv); strip(e0 + 4, v, W, vv); }
  strip(0, 0, 0.08, D); strip(W - 0.08, 0, W, D);
  for (const v of [-0.9, D + 0.1]) {
    const r = R(e0 - 1, v, e0 + 5, v + 0.8);
    boxMM(w, ...r, 3.5, 3.72, MAT.PLAIN, BRASS, 0, SUB.METAL); boxMM(w, r[0], r[1], r[2], r[3], 3.44, 3.5, MAT.EMISSIVE, ICE, 2.4);
  }
  { const r = R(e0 - 2, -0.3, e0 + 6, -0.06); boxMM(w, ...r, CEIL + 0.6, CEIL + 2.4, MAT.SIGN, NEON[accent], 4.6, rng.float(), 0); const [lx, lz] = F.pt(e0 + 2, -2.5); light(w, lx, 3.2, lz, ICE, 16, 1.5); }
  // The crown: a lit band, corner strips up the height of the tower, beacons, the stair head.
  boxMM(w, x0 - 0.05, z0 - 0.05, x1 + 0.05, z1 + 0.05, h - 1.1, h - 0.9, MAT.EMISSIVE, NEON[accent], 2.4, rng.float());
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { box(w, cx, h * 0.55, cz, 0.35, h * 0.86, 0.35, MAT.EMISSIVE, NEON[accent], 2.2, rng.float()); ball(w, cx, h + 1.5, cz, 0.3, MAT.EMISSIVE, [1, 0.1, 0.1], 6, rng.float()); cyl(w, cx, h - 0.4, h + 1.4, cz, 0.06, MAT.PLAIN, DARK); }
  { const c = t.cores[(t.storeys - 1) % 2], r = R(c.u - 1, c.v - 1, c.u + 3, c.v + 15); boxMM(w, ...r, h + 3.2, h + 3.45, MAT.PLAIN, STEEL, 0, SUB.METAL); }
  K.addSigns(w, rng.fork('signs'), x0, z0, x1, z1, 30, w.curStyle, [F.s]);
}
// Storey 0 into the district itself, and every storey's finds and call plates into its lists.
function settle(w, t) {
  bakeLayers(w, t);
  const [x0, z0, x1, z1] = t.foot, fw = x1 - x0, S = w.size, L0 = t.layers[0], P = padOf(w);
  for (let r = 0; r < z1 - z0; r++) { w.grid.set(L0.grid.subarray(r * fw, (r + 1) * fw), (z0 + r) * S + x0); w.floor.set(L0.floor.subarray(r * fw, (r + 1) * fw), (z0 + r) * S + x0); }
  w.hasHeight = true;
  // Stair marks of the street floor, for the map.
  resetPad(P, t, false); layStorey(P, t, 0);
  const M = w.hmark || (w.hmark = new Uint8Array(S * S));
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) M[z * S + x] = P.hmark[z * S + x];
  const mask = w.stackMask || (w.stackMask = new Uint8Array(S * S));
  for (let z = z0; z < z1; z++) mask.fill(1, z * S + x0, z * S + x1);
  for (const L of t.layers) { w.containers.push(...L.containers); for (const p of L.pois) { p.id = w.pois.length; w.pois.push(p); } }
  for (const [b, L] of L0.lights) w.blocks[b].lights.push(L);
}
// After the district has dropped what cannot be reached: forget those on each storey too.
export function sealTowers(w) {
  const cs = new Set(w.containers), ps = new Set(w.pois);
  for (const t of w.towers) for (const L of t.layers) { L.containers = L.containers.filter((c) => cs.has(c)); L.pois = L.pois.filter((p) => ps.has(p)); }
  w.stacks = w.towers.map(() => ({ layer: 0, geo: new Map() }));
}

// A walkable bridge between the twins at one upper storey, over the fenced light well.
function span(w, lot, t, u, v, gap, width, storey) {
  const y = storey * H, r = lot.rect(u, v, u + gap, v + width), S = w.size, mask = w.stackMask;
  w.setFloor(...r, y); w.fillRect(...r, 0); w.paint(...r, SURF.FLOOR);
  for (let z = r[1]; z < r[3]; z++) mask.fill(2, z * S + r[0], z * S + r[2]);
  const P = (a, b, c, d, lo, hi, mat, col, ...p) => boxMM(w, ...lot.rect(a, b, c, d), y + lo, y + hi, mat, col, ...p);
  P(u, v, u + gap, v + width, -0.45, 0, MAT.PLAIN + NO_CUT, SLATE, 0, SUB.TILE, FLOOR_SLATE);
  for (const side of [v, v + width]) {
    P(u, side - 0.05, u + gap, side + 0.05, 0, 1.12, MAT.GLOSS, [0.1, 0.16, 0.19]); P(u, side - 0.07, u + gap, side + 0.07, 1.12, 1.2, MAT.EMISSIVE, ICE, 1.8);
    for (let a = u + 1; a < u + gap; a += 3) P(a, side - 0.08, a + 0.12, side + 0.08, 0, 3.1, MAT.PLAIN, STEEL, 0, SUB.METAL);
  }
  P(u, v - 0.2, u + gap, v + width + 0.2, 3.1, 3.3, MAT.PLAIN, STEEL, 0, SUB.METAL);
  P(u, v + width / 2 - 0.05, u + gap, v + width / 2 + 0.05, 0.004, 0.03, MAT.EMISSIVE, ICE, 1.6);
  const [mx, mz] = lot.pt(u + gap / 2, v + width / 2);
  light(w, mx, y + 2.6, mz, ICE, 12, 1.5);
  return { storey, y, v: v - t.v0, width, rect: r, x: mx, z: mz };
}

// The twin towers of the exchange: side by side on one lot, each with the same diagonal in its own frame.
export function mallTowers(w, rng, L, K) {
  const lot = lotFrame(L.x0, L.z0, L.x1, L.z1, L.side), gap = WELL, front = 3;
  const tw = clamp(Math.floor((lot.W - gap - TWIN_MARGIN) / 2), MIN_W, MAX_W), td = clamp(lot.D - DEPTH_MARGIN, MIN_D, MAX_D), left = Math.floor((lot.W - 2 * tw - gap) / 2);
  w.paint(...lot.rect(0, 0, lot.W, lot.D), SURF.PLAZA);
  const a = tower(w, rng.fork('a'), lot, left, front, tw, td, TOWER.CORE, MALL.a, true, 1, true), b = tower(w, rng.fork('b'), lot, left + tw + gap, front, tw, td, TOWER.CORE, MALL.b, false, 0);
  a.twin = b.id; b.twin = a.id; a.v0 = b.v0 = front;
  // Two spans on storeys drawn above the sky lobby from the district's own stream.
  const pool = [];
  w.stackMask ||= new Uint8Array(w.size * w.size);
  for (let k = a.mid + 1; k <= a.storeys - 2; k++) pool.push(k);
  const picks = rng.fork('spans').shuffle(pool).slice(0, 2).sort((p, q) => p - q), vs = [front + 10, front + td - 13];
  const bridges = picks.map((storey, i) => span(w, lot, a, left + tw, vs[i], gap, 3, storey));
  a.bridges = bridges; b.bridges = bridges;
  for (const t of [a, b]) for (const br of bridges) if (t.rooms.includes(br.storey)) t.rooms = t.rooms.filter((k) => k !== br.storey);
  // The light well between them: fenced at both ends, plant on its floor. Nothing walks under a span.
  const fence = (v) => { const r = lot.rect(left + tw, v, left + tw + gap, v + 1); w.fillRect(...r, 1); boxMM(w, ...r, 0, 2.8, MAT.PLAIN, STEEL, 0, SUB.CORRUGATED); boxMM(w, r[0] + 0.03, r[1] + 0.03, r[2] - 0.03, r[3] - 0.03, 0, CUT, MAT.PLAIN, CAP, 0, SUB.CAP); };
  fence(front); fence(front + td - 1);
  for (let v = front + 3; v + 3 < front + td - 2; v += 6) { if (vs.some((b) => v < b + 4 && v + 2 > b - 1)) continue; const r = lot.rect(left + tw + 2, v, left + tw + 6, v + 2); w.fillRect(...r, 2); boxMM(w, ...r, 0, 1.6, MAT.PLAIN, [0.17, 0.18, 0.19], 0, SUB.CORRUGATED); }
  for (const t of [a, b]) { w.curStyle = L.style; shell(w, rng.fork('shell' + t.id), t, K); settle(w, t); }
  // Forecourt: a name pylon between the porticos, lamps and planted tubs clear of the doors.
  const [px, pz] = lot.pt(left + tw + gap / 2, 1.5), cx = Math.floor(px) + 0.5, cz = Math.floor(pz) + 0.5;
  w.fillRect(cx - 0.5, cz - 0.5, cx + 0.5, cz + 0.5, 1);
  box(w, cx, 3.4, cz, lot.s < 2 ? 1.2 : 0.3, 6.8, lot.s < 2 ? 0.3 : 1.2, MAT.SIGN, ICE, 4, rng.float(), 1); box(w, cx, 1.29, cz, 0.9, CUT, 0.9, MAT.PLAIN, CAP, 0, SUB.CAP); light(w, cx, 3.6, cz, ICE, 15, 1.5);
  const entry = a.F.pt(a.e0 + 2, -1.5), ea = { x: entry[0], z: entry[1] }, eb = (() => { const q = b.F.pt(b.e0 + 2, -1.5); return { x: q[0], z: q[1] }; })();
  a.entry = ea; b.entry = eb;
  for (const t of [a, b]) { w.buildings.push({ kind: 'mallTower', foot: t.foot, entry: t.entry, tower: t.id, h: t.h }); K.addPoi(w, 'scene', t.entry.x, t.entry.z, { name: t.name }); }
  return { kind: 'mall', name: MALL.twin, x: ea.x, z: ea.z, towers: [a, b], bridges, foot: [L.x0, L.z0, L.x1, L.z1] };
}

// One more large building of the core on its own lot: the same storeys, lift and stair, no span.
export function stackTower(w, rng, L, K) {
  const lot = lotFrame(L.x0, L.z0, L.x1, L.z1, L.side), front = 3, n = w.scenes.filter((s) => s.kind === 'stack').length;
  const tw = clamp(lot.W - STACK_MARGIN, MIN_W, MAX_W), td = clamp(lot.D - DEPTH_MARGIN, MIN_D, MAX_D), left = Math.floor((lot.W - tw) / 2);
  w.paint(...lot.rect(0, 0, lot.W, lot.D), SURF.PLAZA);
  const t = tower(w, rng.fork('a'), lot, left, front, tw, td, SINGLE_H[n % SINGLE_H.length], MALL.singles[n % MALL.singles.length], false, null);
  t.v0 = front; w.curStyle = L.style;
  shell(w, rng.fork('shell'), t, K); settle(w, t);
  const q = t.F.pt(t.e0 + 2, -1.5); t.entry = { x: q[0], z: q[1] };
  w.buildings.push({ kind: 'mallTower', foot: t.foot, entry: t.entry, tower: t.id, h: t.h });
  K.addPoi(w, 'scene', t.entry.x, t.entry.z, { name: t.name });
  return { kind: 'stack', name: t.name, x: t.entry.x, z: t.entry.z, towers: [t], bridges: [], foot: [L.x0, L.z0, L.x1, L.z1] };
}

// ---------------------------------------------------------------- choosing the lots
function overlapsShelter(w, b) {
  for (let x = b.x0; x < b.x1; x = (Math.floor(x / BLOCK) + 1) * BLOCK) {
    for (let z = b.z0; z < b.z1; z = (Math.floor(z / BLOCK) + 1) * BLOCK) if (w.zoneAt(x, z) < 1) return true;
  }
  return false;
}
// The exchange takes the lot that best fits two towers and a light well, toward the middle
// of the district and in Arcology Heights when there is one; two more large buildings take
// lots of their own. All of them front a real street and stand outside the Shelter.
export function pickTowerLots(w, net, bounds, hitsReserved, styleFor, taken) {
  const out = [], used = new Set(taken);
  // Lot search limits are tuning guesses; larger street blocks can retain a wider plaza.
  const stack = { kind: 'stack', w: MIN_W + STACK_MARGIN, d: MIN_D + DEPTH_MARGIN, max: 110 };
  const want = [{ kind: 'mall', w: 2 * MIN_W + WELL + TWIN_MARGIN, d: MIN_D + DEPTH_MARGIN, max: 128 }, stack, stack];
  for (const k of want) {
    let best = null, bc = Infinity;
    for (let i = 0; i < net.xs.length - 1; i++) for (let j = 0; j < net.zs.length - 1; j++) {
      if (used.has(i * 1000 + j)) continue;
      const b = bounds(i, j);
      if (!b || b.x1 >= net.canalX || hitsReserved(w, b.x0, b.z0, b.x1, b.z1)) continue;
      // A broad lot can span three zone blocks; its four corners can miss the Shelter.
      if (overlapsShelter(w, b)) continue;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, style = styleFor(cx, cz), roads = [net.h[j][i], net.h[j + 1][i], net.v[i][j], net.v[i + 1][j]];
      for (let side = 0; side < 4; side++) {
        if (roads[side] < 2) continue;
        const W = side < 2 ? b.x1 - b.x0 : b.z1 - b.z0, D = side < 2 ? b.z1 - b.z0 : b.x1 - b.x0;
        if (W < k.w || D < k.d || W > k.max || D > k.max) continue;
        // Arcology Heights first, then the other tall quarters; a snug lot near the middle.
        const sector = style === 2 ? 0 : style === 3 || style === 1 ? 60 : 400;
        if (k.kind === 'stack' && sector >= 400) continue;
        const near = out.length ? Math.abs(Math.hypot(cx - (out[0].x0 + out[0].x1) / 2, cz - (out[0].z0 + out[0].z1) / 2) - 110) * 0.25 : 0;
        // Tuning guess: give the wider exchange more preference for the district centre,
        // where there is room for a high-rise neighbourhood around it on all sides.
        const centreWeight = k.kind === 'mall' ? 0.6 : 0.2;
        const cost = sector + Math.abs(W - k.w - 6) * 0.6 + Math.abs(D - k.d - 6) * 0.6 + Math.hypot(cx - w.size * 0.42, cz - w.size * 0.36) * centreWeight - roads[side] * 4 + near;
        if (cost < bc) { bc = cost; best = { kind: k.kind, i, j, side, style, ...b }; }
      }
    }
    if (best) { used.add(best.i * 1000 + best.j); out.push(best); }
  }
  return out;
}

// The dense core: how tall a street building near the exchange stands at least. The towers
// set the centre; inside 120 m nothing of any size is under a large building's 50 m. The
// radii and the spread above the minimum are massing guesses (start values), seen only on
// the skyline: no room, stair or find inside those buildings changes with them.
export function coreHeight(w, x0, z0, x1, z1, h, seed) {
  const c = w.core;
  if (!c || Math.min(x1 - x0, z1 - z0) < 12) return h;
  const d = Math.hypot((x0 + x1) / 2 - c.x, (z0 + z1) / 2 - c.z);
  if (d > 210) return h;
  const lift = d < 120 ? TOWER.LARGE + (seed % 1) * 45 : 30 + (seed % 1) * 20;
  return Math.max(h, Math.round(lift));
}
