// The prologue's crash site (DESIGN.md 7.3, 7.4, 7.10): a fixed 300 m sheet, a sibling of the
// Training Annex and the Command Hub. A wooded hill south of the city. The operator starts in a
// hollow at its southern end and walks north, uphill, to an old fire-watch pad on its shoulder.
// Pure data, like the generator.
//
// This is the greybox: the ground, the climb, the anchors every prologue system stands on, and a
// flat box for each solid piece, so the flow can run before the art. Trees, mist banks, lights and
// the final props come later and do not move an anchor.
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
import { MAT, SUB, SURF, boxMM, cyl } from './emit.js';
import { level, slope, marks } from './height.js';
import { generateWorld } from './world.js';
import { prologueLook } from './look-profile.js';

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

// ---- The climb (7.4): 9 m over 190 m, level stretches joined by eight short ramps ----
// Seven cross the whole hillside: [z0, z1, from, to] in metres, rows z0 to z1 - 1, walked north.
// The eighth climbs the spur to the pad.
const CLIMB = [[247, 251, 0, 1], [228, 234, 1, 2.5], [210, 216, 2.5, 4], [200, 202, 4, 4.5], [192, 194, 4.5, 5], [169, 171, 5, 5.5], [160, 162, 5.5, 6]];
const KNOLL = [135, 63, 165, 96], SPUR = [143, 96, 157, 111], PAD_RAMP = [99, 111, 6, 9];
const OUTCROPS = [[142, 158, 148, 174], [152, 158, 158, 174]], OUTCROP_H = 3;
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

// ---- Mist gates (7.10): where each bank stands, and how long it takes to go ----
const GATES = {
  G1: { fade: 0, rects: [[148, 162, 152, 171]] },                                     // behind the boulder, in the cut
  G2: { fade: 2, rects: [[148, 158, 152, 162], CLEARING, WEST_POCKET, WEST_NECK, EAST_POCKET] },
  G3: { fade: 1.5, rects: APRON },                                                    // round the tail section
  G4: { fade: 3, rects: [PAD_PATH, [LZ.x - SHOULDER, LZ.z - SHOULDER, LZ.x + SHOULDER, LZ.z + SHOULDER]] },
};

const ROCK = [0.21, 0.21, 0.22], HULL = [0.2, 0.22, 0.25], BARK = [0.19, 0.15, 0.11], CASE = [0.14, 0.27, 0.32], PAD = [0.27, 0.27, 0.26], CAP = [0.07, 0.07, 0.08];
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

// Rock standing above the hillside: a level of its own, with any ramp mark under it cleared.
function rock(w, [x0, z0, x1, z1], y) {
  level(w, x0, z0, x1, z1, y);
  const M = marks(w);
  for (let z = z0; z < z1; z++) M.fill(0, z * w.size + x0, z * w.size + x1);
}

// The hill: the route's levels carried across the whole hillside, so the ground the trees will
// stand on is the ground the trail climbs, then the knoll and its spur, then the rock. The ramps
// are laid full width here; generatePrologue keeps their surface on the playable ground only.
function layHill(w) {
  const S = w.size;
  let south = S, y = 0;
  for (const [z0, z1, from, to] of CLIMB) {
    level(w, 0, z1, S, south, from);
    slope(w, 0, z0, S, z1, 'z-', from, to, 'ramp');
    south = z0; y = to;
  }
  level(w, 0, 0, S, south, y);
  const [r0, r1, from, to] = PAD_RAMP;
  level(w, ...KNOLL, to);
  level(w, SPUR[0], SPUR[1], SPUR[2], r0, to);
  slope(w, SPUR[0], r0, SPUR[2], r1, 'z-', from, to, 'ramp');
  for (const r of OUTCROPS) rock(w, r, w.floorAt(r[0], r[1]) + OUTCROP_H);
  for (const r of SHOULDERS) rock(w, r, w.floorAt(r[0], r[1]) + SHOULDER_H);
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
  layHill(w);

  // The playable ground, opened out of a sheet that is blocked everywhere else.
  w.fillRect(0, 0, S, S, 1);
  for (const r of [HOLLOW, GLADE, CUT, CLEARING, WEST_POCKET, WEST_NECK, EAST_POCKET, ...APRON, PAD_PATH]) w.fillRect(...r, 0);
  for (let z = TRAIL.at(-1)[1] - 3; z < TRAIL[0][1]; z++) for (let x = 0; x < S; x++) if (offTrail(x + 0.5, z + 0.5) <= TRAIL_HALF + 1e-9) G[z * S + x] = 0;
  for (let z = LZ.z - SHOULDER; z < LZ.z + SHOULDER; z++) for (let x = LZ.x - SHOULDER; x < LZ.x + SHOULDER; x++) if (Math.hypot(x + 0.5 - LZ.x, z + 0.5 - LZ.z) <= SHOULDER) G[z * S + x] = 0;

  // Stand-in surfaces until the trail, the rock and the pad have looks of their own: forest
  // floor everywhere, one paving class on the playable ground, another on the pad's disc.
  w.surface.fill(SURF.GRASS);
  for (let i = 0; i < S * S; i++) if (G[i] === 0) w.surface[i] = Math.hypot((i % S) + 0.5 - LZ.x, ((i / S) | 0) + 0.5 - LZ.z) <= LZ.r ? SURF.PLAZA : SURF.ALLEY;

  // A ramp is a ramp where it is walked. Beside the trail the hillside keeps the same quarter
  // metre steps as plain ground, so no smooth band runs off into the trees looking like a way.
  const M = marks(w);
  for (let i = 0; i < S * S; i++) if (G[i] !== 0) M[i] = 0;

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
  cyl(w, LZ.x, w.floorAt(LZ.x, LZ.z), w.floorAt(LZ.x, LZ.z) + 0.04, LZ.z, LZ.r, MAT.PLAIN, PAD, 0, SUB.WALL);

  // Anchors (7.3) under the names of 2.3, each with the floor it stands on.
  const at = (x, z, more) => ({ x, z, y: w.floorAt(x, z), ...more });
  const hatch = at(150, 263, { face: -Math.PI / 2 });   // facing north
  w.insertion = { x: hatch.x, z: hatch.z, face: hatch.face };
  // No ordinary exit: the landing zone ends the prologue through its own interaction.
  w.extractions = [];
  w.prologueData = {
    armory: at(ARMORY.x, ARMORY.z),
    hatch,
    waypoints: [at(144, 240), at(157, 222), at(150, 204)],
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

  // Finalize with the gates open and the gap passable, so w.reach is the whole route; then close
  // what starts closed.
  for (const i of treeCells) G[i] = (i % S) + 1 > gap.x0 && i % S < gap.x1 ? 0 : 1;
  host.finalize(w, rng);
  for (const i of treeCells) G[i] = 1;
  for (const i of boulderCells) G[i] = 1;
  for (const g of Object.values(gates)) for (const i of g.cells) G[i] = 1;
  return w;
}
