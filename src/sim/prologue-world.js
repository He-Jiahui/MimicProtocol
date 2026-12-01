// The prologue's crash site (DESIGN.md 7.3, 7.4, 7.10): a fixed 300 m sheet, a sibling of the
// Training Annex and the Command Hub. A wooded hill south of the city. The operator starts in a
// hollow at its southern end and walks north, uphill, to an old fire-watch pad on its shoulder.
// Pure data, like the generator.
//
// The ground, the climb, the anchors every prologue system stands on, and a flat box for each solid
// piece (PR-F1's greybox), so the flow can run before the art. Since PR-F3 (John t395u, t396u) the
// hill is one rolling wooded slope rather than ramps and terraces: the floor map climbs a quarter
// metre at a time and w.terrain holds the smooth ground the renderer draws (src/sim/terrain.js);
// the forest is planted round the route (src/sim/prologue-forest.js); the trail, the rock and the
// pad have ground classes of their own; and openMistGate / breakBoulder open the route on a raid.
// Lights and the final props (PR-F4) come later and do not move an anchor.
//
// Coordinates as everywhere: +x east, +z south, so north is toward smaller z. Rectangles are
// [x0, z0, x1, z1] in cells, half open.
//
// Unlike the Annex, this world is outdoors: it never carries w.annex (which the renderer reads as
// an interior). It carries w.prologue, and every block is zone 1 (a new World is zone 0 all
// through, which un-gated checks would read as the Shelter).
//
// What the sheet starts with, and what a script changes later:
// - Everything outside the playable ground is blocked (grid 1).
// - The fallen tree's cells stay blocked for good. A roll passes under it through tree.gap.
// - The boulder's cells and the four mist gates G1 to G4 start blocked. boulder.cells and
//   gates.Gn.cells list exactly the cells each one holds shut: to open one, set those cells to 0
//   on the raid's own grid. A gate's rects bound its bank for drawing; they can hold solid cells
//   (the tail section stands inside G3), so open by cells, not by rects.
// - w.reach is the whole route with every gate open and the gap passable, because a spawn check
//   asks it where a body can ever stand.

import { Rng } from '../core/rng.js';
import { MAT, SHAPE, SUB, SURF, boxMM, cyl, primR } from './emit.js';
import { valueNoise } from '../core/math.js';
import { boxBlur, cornerHeights, distanceTo } from './terrain.js';
import { generateWorld } from './world.js';
import { prologueLook } from './look-profile.js';
import { plantForest } from './prologue-forest.js';

export const PROLOGUE_SEED = 20261201;
const SHEET_BLOCKS = 3;                   // 300 m a side

// ---- The playable ground (7.3) ----
const HOLLOW = [143, 258, 157, 270];      // 14 x 12 m, the armory section in its south end
// The trail's centre line: out of the hollow, by the three trail posts, to the glade. 5 m wide.
const TRAIL = [[150, 258], [144, 240], [157, 222], [150, 204], [150, 192]], TRAIL_HALF = 2.5;
const GLADE = [140, 174, 160, 192];       // 20 x 18 m, the first fight
const CUT = [148, 158, 152, 174];         // 4 m wide, 16 m long, between two outcrops
const CLEARING = [128, 120, 174, 158];    // 46 x 38 m
const WEST_POCKET = [112, 139, 122, 147], WEST_NECK = [122, 141, 128, 145];
const EAST_POCKET = [174, 128, 184, 136];
// East and north-east of the clearing, round the tail section: the open ground the horde crosses,
// out to the tree line it walks from, and the strip wave B takes round the clearing's north side.
const APRON = [[174, 97, 214, 128], [184, 128, 214, 136], [158, 97, 174, 110]];
const PAD_PATH = [147, 89, 153, 120];     // 6 m wide
const LZ = { x: 150, z: 78, r: 11 }, SHOULDER = 12;   // the pad, and the bald ground it lies on

// ---- The hill (7.4; John t395u, t396u): one rolling wooded slope, no steps or terraces ----
// The route climbs 9 m from the hatch to the pad. Along the trail its height follows how far north
// a point is: level where something stands or is taught, smooth rises between, never more than a
// quarter metre in a metre, so the floor map climbs a cell at a time and the drawn ground is a
// slope. Knots are [z, height] walked north; between two knots the ground eases from one to the
// other. W1, W2 and W3 stand on short landings; the trunk lies on level ground; the glade and the
// stretch behind the boulder are level, as are the clearing (6 m) and the pad (9 m).
const RISE = [[251, 0], [241.5, 1], [239.5, 1], [223.5, 2.5], [221.5, 2.5], [205, 4], [204, 4], [200.6, 4.5], [194.4, 4.5], [191.5, 5],
  [172.6, 5], [168.6, 5.5], [165.4, 5.5], [161.6, 6]];
const PATH_RISE = [[118, 6], [91, 9]];    // the path up the spur to the pad
// The bare hill under the trees: its rise to the north, from beyond the hollow to the shoulder and
// down toward the city, before the rolling ground and the hollow's rim are laid over it.
const TREND = [[300, 0.8], [272, 0.4], [246, 1.1], [222, 2.8], [200, 4.6], [176, 5.6], [150, 6.5], [122, 7.0], [96, 8.4], [80, 9.2], [62, 8.2], [36, 4.5], [0, 0.5]];const OUTCROPS = [[142, 158, 148, 174], [152, 158, 158, 174]], OUTCROP_H = 3;
const SHOULDERS = [[143, 195, 147, 199], [153, 195, 157, 199]], SHOULDER_H = 1.5;   // the rock the trunk rests on

// ---- Set pieces ----
const TREE = { x: 150, z: 197, x0: 145, x1: 155, rect: [143, 196, 157, 198], gap: { w: 1.4, h: 1.1 }, thick: 0.8, long: 11 };
const BOULDER = { x: 150, z: 173, rect: [148, 171, 152, 175], h: 3.2 };
// The armory section lies east-west across the hollow's south end: a tube 3.6 m across and 11 m
// long, torn open at both ends, its side hatch facing north.
const ARMORY = { x: 150, z: 268, walls: [[144, 266, 156, 267], [144, 269, 156, 270]], hatch: [149, 266, 151, 267], hull: [144.5, 266.2, 155.5, 269.8], h: 2.5 };
// The tail section: the cone with its fin to the north-east of the anchor, the engine to its south-west.
const TAIL = { x: 186, z: 116, cone: [187, 113, 192, 116], fin: [189, 114.3, 191.5, 114.7], engine: [182, 117, 185, 119] };
const CABINS = { west: { x: 88, z: 200 }, east: { x: 224, z: 206 } };   // open ground, in mist, never reached
// The three trail posts (W1 to W3), each a plain stake the waypoint ring stands round (7.11).
const WAYPOINTS = [[144, 240], [157, 222], [150, 204]];
const POST = { h: 1.25, r: 0.06, col: [0.2, 0.17, 0.13], band: [0.42, 0.45, 0.47] };

// ---- Mist gates (7.10): where each bank stands, and how long it takes to go ----
const GATES = {
  G1: { fade: 0, rects: [[148, 162, 152, 171]] },                                     // behind the boulder, in the cut
  G2: { fade: 2, rects: [[148, 158, 152, 162], CLEARING, WEST_POCKET, WEST_NECK, EAST_POCKET] },
  G3: { fade: 1.5, rects: APRON },                                                    // round the tail section
  G4: { fade: 3, rects: [PAD_PATH, [LZ.x - SHOULDER, LZ.z - SHOULDER, LZ.x + SHOULDER, LZ.z + SHOULDER]] },
};

const ROCK = [0.21, 0.21, 0.22], STONE = [[0.2, 0.2, 0.2], [0.17, 0.175, 0.18], [0.23, 0.22, 0.21]], HULL = [0.2, 0.22, 0.25], BARK = [0.19, 0.15, 0.11], CASE = [0.14, 0.27, 0.32], CAP = [0.07, 0.07, 0.08];
const CUT_AWAY = 2.58;                    // the tactical view slices static geometry above this

// Distance from a point to the trail's centre line.
function offTrail(x, z) {
  let best = Infinity;
  for (let i = 0; i + 1 < TRAIL.length; i++) {
    const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// Height along a knot list [[z, h], ...] walked north (z falling).
function profile(knots, z) {
  if (z >= knots[0][0]) return knots[0][1];
  for (let k = 1; k < knots.length; k++) {
    const [za, ha] = knots[k - 1], [zb, hb] = knots[k];
    if (z >= zb) return ha + (hb - ha) * ease((za - z) / (za - zb));
  }
  return knots.at(-1)[1];
}

// The floor of the walkable ground at (x, z): the pad, the path up the spur, or the trail's rise.
// North of the cut everything else is the clearing's level.
export function routeHeight(x, z) {
  if (Math.hypot(x - LZ.x, z - LZ.z) <= SHOULDER + 1) return 9;   // + 1: the corners round its rim
  if (x >= PAD_PATH[0] && x <= PAD_PATH[2] && z >= PAD_PATH[1] && z <= PAD_PATH[3]) return profile(PATH_RISE, z);   // closed, so the path's edge corners rise with it
  return profile(RISE, z);
}

// The bare hill: its rise to the north along a broad spine the route keeps to, its flanks falling
// away to the open ground east and west where the cabins lie, rolling in long swells and small
// hummocks, with a rim round the hollow the armory section fell into.
function hillside(x, z, seed) {
  const n = (f, o) => valueNoise(x * f + o, z * f - o, seed) - 0.5;
  const rim = 2.4 * Math.exp(-(((Math.hypot(x - 150, z - 264) - 13) / 6) ** 2));
  return profile(TREND, z) + (150 - x) * 0.012 - 0.03 * Math.abs(x - 150) + 3.4 * n(1 / 36, 11) + 1.3 * n(1 / 13, 37) + 0.4 * n(1 / 5, 71) + rim;
}

// Rock standing out of the hillside: a rounded hump to height h over its rectangle, steepest on
// the side that faces the route (the cut's walls, the ledges under the trunk's ends).
function rock(cellH, S, [x0, z0, x1, z1], h) {
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const u = Math.min(x + 0.5 - x0, x1 - x - 0.5) / ((x1 - x0) / 2), v = Math.min(z + 0.5 - z0, z1 - z - 0.5) / ((z1 - z0) / 2);
    cellH[z * S + x] += h * (0.75 + 0.25 * ease(Math.min(1, Math.min(u, v) * 2)));
  }
}

// The hill under the route. Walkable cells take the route's own height; the hillside round them
// carries the route's offset from the bare hill out into the trees, blurred, and lets it fade over
// about ten metres, so the trail is a way cut along a slope and the ground beyond it rolls. The
// floor map is the quantised result; w.terrain keeps it smooth for drawing (src/sim/terrain.js).
function layHill(w, walk, seed) {
  const S = w.size, n = S * S;
  const cellH = new Float32Array(n), off = new Float32Array(n), wt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    cellH[i] = hillside(x, z, seed);
    if (walk[i]) { off[i] = routeHeight(x, z) - cellH[i]; wt[i] = 1; }
  }
  for (let k = 0; k < 3; k++) { boxBlur(S, off, 4); boxBlur(S, wt, 4); }
  const { d } = distanceTo(S, walk);
  for (let i = 0; i < n; i++) {
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    if (walk[i]) cellH[i] = routeHeight(x, z);
    else cellH[i] += (wt[i] > 1e-4 ? off[i] / wt[i] : 0) * (1 - ease((d[i] - 1.5) / 9.5));
  }
  for (const r of OUTCROPS) rock(cellH, S, r, OUTCROP_H);
  for (const r of SHOULDERS) rock(cellH, S, r, SHOULDER_H);
  for (let i = 0; i < n; i++) w.setFloor(i % S, (i / S) | 0, (i % S) + 1, ((i / S) | 0) + 1, cellH[i]);
  w.hasHeight = true;
  w.terrain = { size: S, h: cornerHeights(S, cellH, walk, routeHeight), cover: new Uint8Array(n) };
  return d;
}


// The pad's four studs, set in its rim at north, east, south and west (7.11).
export function padStuds() { return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz]) => [LZ.x + dx * (LZ.r - 0.6), LZ.z + dz * (LZ.r - 0.6)]); }

// Ground classes (7.4 Ground): forest floor and the clearings are grass, which the understory
// pass tufts; the trail, the path to the pad and the hollow the armory section ploughed are
// trodden earth; the cut and the outcrops are rock; the fire-watch pad is old concrete. The open
// spaces keep a worn line where feet go: the trunk to the boulder, the cut's mouth to the path.
function paintGround(w, walk) {
  const S = w.size, F = w.surface;
  const inR = (r, x, z) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
  const worn = (x, z, half) => Math.abs(x - 150 - 1.4 * Math.sin(z * 0.11) - 0.8 * Math.sin(z * 0.27 + 1)) < half * (0.7 + 0.6 * valueNoise(x * 0.25, z * 0.25, 91));
  F.fill(SURF.GRASS);
  for (let i = 0; i < S * S; i++) {
    if (!walk[i]) continue;
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    if (Math.hypot(x - LZ.x, z - LZ.z) <= LZ.r) F[i] = SURF.PAD;
    else if (inR(CUT, x, z)) F[i] = SURF.ROCK;
    else if (inR(HOLLOW, x, z) || inR(PAD_PATH, x, z) || (z >= GLADE[3] && offTrail(x, z) <= TRAIL_HALF + 1e-9)) F[i] = SURF.TRAIL;
    else if ((inR(GLADE, x, z) || inR(CLEARING, x, z)) && worn(x, z, 1.5)) F[i] = SURF.TRAIL;
    else if (Math.hypot(x - TAIL.x, z - TAIL.z) < 5 + 2 * valueNoise(x * 0.4, z * 0.4, 93)) F[i] = SURF.TRAIL;   // ground the tail section gouged
  }
  for (const r of [...OUTCROPS, ...SHOULDERS]) w.paint(...r, SURF.ROCK);
}

// Rock dressing: weathered stones heaped along the cut's two walls and on the ledges under the
// trunk's ends, tilted and turned so they read as broken rock. Every stone stands back from the
// walkable edge by its own turned and tilted reach, so none pokes into the route.
function dressRock(w, rng) {
  const stone = (face, side, z, deep, len, y0, y1, z0 = CUT[1], z1 = CUT[3]) => {
    const yaw = rng.range(-0.3, 0.3), pitch = rng.range(-0.1, 0.1), roll = rng.range(-0.1, 0.1), tilt = ((y1 - y0) / 2 + Math.max(deep, len) / 2) * (Math.abs(pitch) + Math.abs(roll));
    const reach = (deep / 2) * Math.abs(Math.cos(yaw)) + (len / 2) * Math.abs(Math.sin(yaw)) + tilt;
    // Along the wall it stays between the cut's two ends (the clearing and the glade beyond them).
    const along = (len / 2) * Math.abs(Math.cos(yaw)) + (deep / 2) * Math.abs(Math.sin(yaw)) + tilt + 0.08;
    if (z1 - z0 < 2 * along) return;
    z = Math.min(z1 - along, Math.max(z0 + along, z));
    const x = face + side * (0.08 + reach);
    primR(w, SHAPE.BOX, x, (y0 + y1) / 2, z, deep, y1 - y0, len, MAT.PLAIN, rng.pick(STONE), 0, SUB.STONE, 0, 0, 0, yaw, pitch, roll);
  };
  for (const [face, side] of [[CUT[0], -1], [CUT[2], 1]]) {
    for (let z = CUT[1] - 1.5; z < CUT[3] + 1;) {
      const len = rng.range(1.2, 2.4), base = w.floorAt(face - side * 0.5, Math.min(CUT[3] - 0.5, Math.max(CUT[1], z))) - 0.3;
      // A big stone against the wall, a smaller one set back on it, a third behind.
      stone(face, side, z + len / 2, rng.range(1.4, 2.4), len, base, base + 0.3 + OUTCROP_H * rng.range(0.4, 1.1));
      stone(face + side * rng.range(0.3, 1.0), side, z + len * rng.range(0.3, 0.7), rng.range(1.0, 1.8), len * 0.7, base + rng.range(0.3, 0.6), base + 0.3 + OUTCROP_H * rng.range(0.5, 0.95));
      stone(face + side * rng.range(1.2, 2.2), side, z + len / 2, rng.range(1.6, 2.6), len * 0.9, base, base + 0.3 + OUTCROP_H * rng.range(0.6, 1.1));
      z += len * rng.range(0.6, 0.85);
    }
  }
  for (const r of SHOULDERS) {
    const y = w.floorAt(TREE.x, TREE.z), side = r[0] < TREE.x ? -1 : 1, face = side < 0 ? r[2] : r[0];
    for (let k = 0; k < 3; k++) stone(face + side * rng.float() * 1.2, side, r[1] + 0.9 + rng.float() * (r[3] - r[1] - 1.8), rng.range(1.0, 1.8), rng.range(1.0, 1.8), y - 0.3, y + SHOULDER_H * rng.range(0.6, 1.0), r[1], r[3]);
  }
}

// A greybox solid standing on the ground under its middle. One taller than the cut-away gets a
// cap inside it, so the tactical view shows a sliced block and not an open shell.
function solid(w, [x0, z0, x1, z1], h, col, sub, lift = 0) {
  const y = w.floorAt((x0 + x1) / 2, (z0 + z1) / 2) + lift;
  boxMM(w, x0, z0, x1, z1, y, y + h, MAT.PLAIN, col, 0, sub);
  if (!lift && h > CUT_AWAY) boxMM(w, x0 + 0.03, z0 + 0.03, x1 - 0.03, z1 - 0.03, y, y + CUT_AWAY, MAT.PLAIN, CAP, 0, SUB.CAP);
}

// The generator hands over its World class and its finalize pass, as it hands buildHub addPoi.
// Called with a seed alone, this goes through generateWorld, so either call gives the same world.
export function generatePrologue(seed = PROLOGUE_SEED, host = null) {
  if (!host) return generateWorld(seed, { prologue: true });
  const w = new host.World(seed, SHEET_BLOCKS);   // no third argument: this is not an annex
  const rng = new Rng(seed).fork('prologue');
  const S = w.size, G = w.grid;
  w.prologue = true;
  w.look = prologueLook();   // outdoors at deep night, in light rain, the city to the north (H2, PR-F2)
  w.zone.fill(1);

  // The playable ground: every cell the route ever opens, with each gate open and the boulder
  // gone. The hill is laid under it, then the sheet is blocked everywhere else.
  w.fillRect(0, 0, S, S, 1);
  for (const r of [HOLLOW, GLADE, CUT, CLEARING, WEST_POCKET, WEST_NECK, EAST_POCKET, ...APRON, PAD_PATH]) w.fillRect(...r, 0);
  for (let z = TRAIL.at(-1)[1] - 3; z < TRAIL[0][1]; z++) for (let x = 0; x < S; x++) if (offTrail(x + 0.5, z + 0.5) <= TRAIL_HALF + 1e-9) G[z * S + x] = 0;
  for (let z = LZ.z - SHOULDER; z < LZ.z + SHOULDER; z++) for (let x = LZ.x - SHOULDER; x < LZ.x + SHOULDER; x++) if (Math.hypot(x + 0.5 - LZ.x, z + 0.5 - LZ.z) <= SHOULDER) G[z * S + x] = 0;
  const walk = Uint8Array.from(G, (v) => (v === 0 ? 1 : 0));
  const near = layHill(w, walk, seed);
  paintGround(w, walk);
  // Solid pieces that never move: the armory's hull, the tail section, the two far cabins.
  for (const r of ARMORY.walls) w.fillRect(...r, 1);
  w.fillRect(...ARMORY.hatch, 0);
  const [hx0, hz0, hx1, hz1] = ARMORY.hull, [ax0, , ax1] = ARMORY.hatch;
  solid(w, [hx0, hz0, ax0, ARMORY.walls[0][3]], ARMORY.h, HULL, SUB.METAL);
  solid(w, [ax1, hz0, hx1, ARMORY.walls[0][3]], ARMORY.h, HULL, SUB.METAL);
  solid(w, [hx0, ARMORY.walls[1][1], hx1, hz1], ARMORY.h, HULL, SUB.METAL);
  for (const r of [TAIL.cone, TAIL.engine]) w.fillRect(...r, 1);
  solid(w, [TAIL.cone[0], TAIL.cone[1] + 0.2, TAIL.cone[2] - 0.5, TAIL.cone[3] - 0.2], 2.4, HULL, SUB.METAL);
  solid(w, TAIL.fin, 2.6, HULL, SUB.METAL, 2.4);                                  // the fin's tip stands 5 m up
  solid(w, [TAIL.engine[0] + 0.2, TAIL.engine[1] + 0.2, TAIL.engine[2] - 0.2, TAIL.engine[3] - 0.2], 1.6, HULL, SUB.METAL);
  for (const c of Object.values(CABINS)) solid(w, [c.x - 4.5, c.z - 1.7, c.x + 4.5, c.z + 1.7], 3.7, HULL, SUB.METAL, -0.5);

  // The pieces a script moves or passes: record the cells each holds before closing any.
  const held = (rects) => {
    const out = [];
    for (const [x0, z0, x1, z1] of rects) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = z * S + x; if (G[i] === 0 && !out.includes(i)) out.push(i); }
    return Int32Array.from(out.sort((a, b) => a - b));
  };
  const rect = ([x0, z0, x1, z1]) => ({ x0, z0, x1, z1 });
  const treeCells = held([TREE.rect]), boulderCells = held([BOULDER.rect]);
  const gates = {};
  for (const [id, g] of Object.entries(GATES)) gates[id] = { id, fade: g.fade, rects: g.rects.map(rect), cells: held(g.rects) };

  // The fallen tree: the trunk across the trail on its two rock shoulders, 1.1 m clear of the
  // ground, and a block under it on either side of the gap.
  const gap = { x: TREE.x, z: TREE.z, w: TREE.gap.w, h: TREE.gap.h, x0: TREE.x - TREE.gap.w / 2, z0: TREE.rect[1], x1: TREE.x + TREE.gap.w / 2, z1: TREE.rect[3] };
  const tz0 = TREE.z - TREE.thick / 2, tz1 = TREE.z + TREE.thick / 2;
  solid(w, [TREE.x - TREE.long / 2, tz0, TREE.x + TREE.long / 2, tz1], TREE.thick, BARK, SUB.BARK, gap.h);
  solid(w, [SHOULDERS[0][2], tz0, gap.x0, tz1], gap.h, ROCK, SUB.STONE);
  solid(w, [gap.x1, tz0, SHOULDERS[1][0], tz1], gap.h, ROCK, SUB.STONE);
  // The boulder in the mouth of the cut; the case on the trail and the flat rock beside it,
  // neither of which stops a step; the pad.
  solid(w, BOULDER.rect, BOULDER.h, ROCK, SUB.STONE);
  solid(w, [149.65, 188.8, 150.35, 189.2], 0.35, CASE, SUB.METAL);
  solid(w, [152.2, 187.4, 153.8, 188.6], 0.12, ROCK, SUB.STONE);
  // The pad itself is ground (SURF.PAD, old concrete) with four studs in its rim, set below.

  // Rock where the hill breaks through: the cut's two walls and the ledges under the trunk's ends.
  dressRock(w, rng.fork('rock'));
  // A post at each trail waypoint for its ring to stand on (7.11), and four studs in the pad's rim.
  for (const [x, z] of WAYPOINTS) {
    const y = w.floorAt(x, z);
    cyl(w, x, y, y + POST.h, z, POST.r, MAT.PLAIN, POST.col, 0, SUB.TIMBER);
    cyl(w, x, y + POST.h - 0.16, y + POST.h - 0.06, z, POST.r + 0.012, MAT.PLAIN, POST.band, 0, SUB.METAL);
  }
  for (const [x, z] of padStuds()) cyl(w, x, w.floorAt(x, z) + 0.035, w.floorAt(x, z) + 0.075, z, 0.16, MAT.PLAIN, CAP, 0, SUB.METAL);

  // Anchors (7.3) under the names of 2.3, each with the floor it stands on.
  const at = (x, z, more) => ({ x, z, y: w.floorAt(x, z), ...more });
  const hatch = at(150, 263, { face: -Math.PI / 2 });   // facing north
  w.insertion = { x: hatch.x, z: hatch.z, face: hatch.face };
  // No ordinary exit: the landing zone ends the prologue through its own interaction.
  w.extractions = [];
  w.prologueData = {
    armory: at(ARMORY.x, ARMORY.z),
    hatch,
    waypoints: WAYPOINTS.map(([x, z]) => at(x, z)),
    tree: at(TREE.x, TREE.z, { x0: TREE.x0, x1: TREE.x1, rect: rect(TREE.rect), cells: treeCells, gap }),
    box: at(150, 189),
    signal: at(153, 188),
    boulder: at(BOULDER.x, BOULDER.z, { rect: rect(BOULDER.rect), cells: boulderCells }),
    packSpawns: [at(150, 165), at(148.75, 166.5), at(151.25, 166.5), at(149.25, 168), at(150.75, 168)],
    mates: [at(150, 125), at(117, 143), at(181, 132)],
    wreck: at(TAIL.x, TAIL.z),
    hordeSpawns: { a: [at(204, 104), at(210, 116), at(206, 130), at(196, 100)], b: [at(176, 104), at(160, 102)] },
    lz: at(LZ.x, LZ.z, { r: LZ.r }),
    // An empty harness and a helmet: beside the trail between the first two posts, 2 m into the
    // trees on the left, and one set at each far cabin.
    remains: [at(142.3, 234.7), at(92, 203.5), at(220.5, 209.5)],
    wrecks: { armory: at(ARMORY.x, ARMORY.z), tail: at(TAIL.x, TAIL.z), west: at(CABINS.west.x, CABINS.west.z), east: at(CABINS.east.x, CABINS.east.z) },
    gates,
  };

  // The forest (7.4 Trees, 7.10's first layer): planted on the blocked ground round the route.
  w.forest = plantForest(w, walk, near, rng.fork('forest'));

  // Finalize with the gates open and the gap passable, so w.reach is the whole route; then close
  // what starts closed.
  for (const i of treeCells) G[i] = (i % S) + 1 > gap.x0 && i % S < gap.x1 ? 0 : 1;
  host.finalize(w, rng);
  for (const i of treeCells) G[i] = 1;
  for (const i of boulderCells) G[i] = 1;
  for (const g of Object.values(gates)) for (const i of g.cells) G[i] = 1;
  return w;
}

// ---- Mist gates and the boulder (7.10, contract H5) ----
// openMistGate(raid, id): the bank over gate id dissolves over its fade time (0, 2, 1.5 and 3 s
// for G1 to G4), and its cells are unblocked on the raid's own grid as the bank passes half its
// fade, never before. A fade of 0 clears in the frame of the call. It emits
// { t: 'prologue', what: 'gate', id } once. Cells are opened by gates[id].cells, never by filling
// rects (G3's rects hold the tail section's solid cells). opts.instant opens the gate with its bank
// already gone and its cells free at once, for a checkpoint reload or a skipped camera. A gate
// opened twice keeps its first opening. The renderer reads the fade through mistGateFade.
export function openMistGate(raid, id, opts = {}) {
  const gate = raid.world.prologueData?.gates?.[id];
  if (!gate) throw new Error('no mist gate ' + id);
  const gates = (raid.mistGates ??= {});
  if (gates[id]) return gates[id];
  const fade = opts.instant ? 0 : gate.fade;
  const s = (gates[id] = { id, at: raid.time, fade, open: false });
  const unblock = () => { s.open = true; for (const i of gate.cells) raid.world.grid[i] = 0; };
  if (fade > 0) raid.after(fade / 2, unblock);
  else unblock();
  raid.emit({ t: 'prologue', what: 'gate', id });
  return s;
}

// How far the bank over gate id has gone: 0 while shut, 1 once faded.
export function mistGateFade(raid, id) {
  const s = raid?.mistGates?.[id];
  if (!s) return 0;
  return s.fade > 0 ? Math.min(1, Math.max(0, (raid.time - s.at) / s.fade)) : 1;
}

// The boulder breaks (P-S1): its cells are unblocked on the raid's own grid at once, the same way,
// and { t: 'prologue', what: 'boulder' } is emitted once. G1 behind it is a separate gate.
export function breakBoulder(raid) {
  if (raid.boulderBroken) return false;
  raid.boulderBroken = true;
  for (const i of raid.world.prologueData.boulder.cells) raid.world.grid[i] = 0;
  raid.emit({ t: 'prologue', what: 'boulder' });
  return true;
}
