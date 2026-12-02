// The forest round the prologue's route (DESIGN.md 7.4 Trees, 7.10, 7.12; ALLOC PR-F3; John t396u:
// nature first, very dense trees). Visual planting only: every tree and shrub stands on blocked
// ground, so the trees are the first layer of the mist wall (7.10) and a body never meets one.
//
// - A dense belt 12 m deep round the playable edge, a trunk about every 3 m (one tree per 10 m²),
//   and a thinner belt out to 30 m (7.4). Since X-HILL-1 (John t408u: from the air the forest read
//   as sparse rectangular clumps in bare ground) the forest goes on past 30 m over the whole hill,
//   to a ragged margin near the sheet's edge, round two open meadows where the cabins lie (7.3:
//   "more open ground") and the long-lens sight lines of P-C2 to them.
// - No grid: trunks are scattered at random with a spacing that changes from stand to stand
//   (thickets, open old stands), so neither the belts nor the canopy repeat. Stands differ in age
//   (young growth, saplings and low crowns; old stands, the tallest trees) and in their mix of the
//   two tree cards, so the crown is a broken lid that rises and falls with the ground under it.
// - Each tree's tone carries the ground's shape: lighter on crests and on slopes that face the
//   Lantern in the north, darker in hollows, so the relief reads from a high camera.
// - 20 specimen trees round the teammates' clearing, broad and tall, just outside its rim.
// - The crown rule (7.4): no crown circle (w.treeCrowns) overlaps a playable cell, so the tactical
//   view never loses the operator under leaves, except three authored arches: trees whose crowns
//   close over the hollow, the fallen tree and the rock cut. Near the edge, where a 9 m tree's
//   crown would reach the route, saplings and brush stand instead; the narrow strip between the
//   pad path and the east ground (x 153 to 158) gets saplings only.
// - Brush in front of the trunks all along the edge, so no gap between them looks walkable.
// - Two views are kept open: from W2, the trail post at the gap in the trees, toward the city
//   (7.3), and north off the pad's bald shoulder. Brush only there, and the mist thins (render).
// Trees stand 9 to 16 m tall; saplings 4 to 9 m. Heights are taken from the drawn ground.

import { Rng } from '../core/rng.js';
import { valueNoise } from '../core/math.js';
import { PLANT, crownRadius, patch, plantTree } from './planting.js';
import { SURF } from './emit.js';
import { terrainAt } from './terrain.js';

export const FOREST = {
  dense: 12, thin: 30,          // belt depths from the playable edge (m); past thin is the outer forest
  // Least spacing between trunks, from the thickest stand to the most open: in the dense belt, the
  // thin belt and the outer forest (random scatter, never a grid).
  space: { dense: [1.6, 2.5], thin: [2.0, 3.2], outer: [2.0, 3.5] },
  tall: [9, 16], sapling: [4, 9],
  specimens: 20,
  margin: 0.15,                 // least clearance between a crown circle and the nearest playable cell
  edge: [4, 40],                // the ragged margin left bare inside the sheet's edge (m, least to most)
};
// The two cabin sections lie in more open ground (7.3): meadows round them, ragged at the rim, a
// tree here and there. P-C2's long-lens cuts look at each from about 60 m (render/prologue-shots.js
// CUTS: the eye, its height over the ground, and the cabin it looks at): within SIGHT_REACH of
// those lines only brush and low growth stand, every top a metre under the line.
export const MEADOWS = [{ x: 88, z: 200, r: 19 }, { x: 224, z: 206, r: 18 }];
export const SIGHTS = [{ eye: [24, 6, 214], at: [88, 1.2, 200] }, { eye: [221, 5.2, 266], at: [224, 1.2, 206] }];
// The clearance under a line grows with distance from the eye (1 m, plus 6 cm a metre), so low
// growth near the lens stays in the bottom of a 0.3 rad frame.
export const SIGHT_REACH = 8.5, SIGHT_CLEAR = 1, SIGHT_FALL = 0.06;
// The three arches (7.4): rectangles [x0, z0, x1, z1] of playable ground a crown may close over.
export const ARCHES = {
  hollow: [141, 256, 159, 272],
  tree: [142, 193, 158, 202],
  cut: [146, 157, 154, 176],
};
// The two kept views: from a point, a bearing (radians, 0 north, +east) and a half width.
// eye: the height a viewer's eye stands at there. Brush and low growth may stand in a view, as long
// as its top stays under the line from that eye to the city (VIEW_DIP below the level, 1.2 m clear).
export const VIEWS = [
  { name: 'w2', x: 157, z: 222, bearing: 0.9, half: 0.2, reach: 400, eye: 4.1 },
  { name: 'pad', x: 150, z: 78, bearing: 0, half: 0.75, reach: 400, eye: 10.6 },
];
const VIEW_DIP = 0.02, VIEW_CLEAR = 1.2;

const inRect = (r, x, z) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
const segDist = (x, z, [ax, az, bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
// How far (x, z) lies inside a meadow's ragged rim (> 0 inside), and from the nearest sight line.
export function inMeadow(x, z, seed = 0) {
  let best = -Infinity;
  for (const m of MEADOWS) best = Math.max(best, m.r * (0.75 + 0.5 * valueNoise(x / 13 + 5, z / 13 - 3, seed + 41)) - Math.hypot(x - m.x, z - m.z));
  return best;
}
export const sightDist = (x, z) => Math.min(...SIGHTS.map((s) => segDist(x, z, [s.eye[0], s.eye[2], s.at[0], s.at[2]])));
// The highest a plant's top may stand at (x, z) near a sight line (Infinity away from them).
export function sightCap(w, x, z) {
  let cap = Infinity;
  for (const { eye, at } of SIGHTS) {
    const dx = at[0] - eye[0], dz = at[2] - eye[2];
    if (segDist(x, z, [eye[0], eye[2], at[0], at[2]]) > SIGHT_REACH) continue;
    const t = Math.max(0, Math.min(1, ((x - eye[0]) * dx + (z - eye[2]) * dz) / (dx * dx + dz * dz)));
    const ye = terrainAt(w, eye[0], eye[2]) + eye[1], ya = terrainAt(w, at[0], at[2]) + at[1];
    cap = Math.min(cap, ye + (ya - ye) * t - SIGHT_CLEAR - SIGHT_FALL * t * Math.hypot(dx, dz));
  }
  return cap;
}
// The highest a plant's top may stand at (x, z) in a kept view (Infinity outside them).
export function viewCap(x, z) {
  let cap = Infinity;
  for (const v of VIEWS) if (inView(x, z, v)) cap = Math.min(cap, v.eye - VIEW_CLEAR - VIEW_DIP * Math.hypot(x - v.x, z - v.z));
  return cap;
}
export function inView(x, z, only = null) {
  for (const v of only ? [only] : VIEWS) {
    const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz);
    if (d > v.reach || d < 1) continue;
    let a = Math.atan2(dx, -dz) - v.bearing;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(a) < v.half) return v.name;
  }
  return null;
}

// Every playable cell a circle overlaps (cell squares, half open).
export function cellsUnder(S, walk, x, z, r) {
  const out = [];
  for (let iz = Math.floor(z - r); iz <= Math.floor(z + r); iz++) for (let ix = Math.floor(x - r); ix <= Math.floor(x + r); ix++) {
    if (ix < 0 || iz < 0 || ix >= S || iz >= S || !walk[iz * S + ix]) continue;
    const dx = Math.max(ix - x, 0, x - ix - 1), dz = Math.max(iz - z, 0, z - iz - 1);
    if (dx * dx + dz * dz < r * r) out.push(iz * S + ix);
  }
  return out;
}
// How far a crown centred at (x, z) may reach before it touches a playable cell (search to cap).
function room(S, walk, x, z, cap) {
  let best = cap;
  for (let iz = Math.floor(z - cap); iz <= Math.floor(z + cap); iz++) for (let ix = Math.floor(x - cap); ix <= Math.floor(x + cap); ix++) {
    if (ix < 0 || iz < 0 || ix >= S || iz >= S || !walk[iz * S + ix]) continue;
    const dx = Math.max(ix - x, 0, x - ix - 1), dz = Math.max(iz - z, 0, z - iz - 1);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}

export function plantForest(w, walk, near, rng = new Rng(w.seed).fork('forest')) {
  const S = w.size, G = w.grid, T = w.terrain, seed = w.seed | 0;
  const stats = { trees: 0, dense: 0, thin: 0, outer: 0, specimens: 0, arches: 0, saplings: 0, shrubs: 0, meadow: 0 };
  // Trunks so far, in a hash of 4 m cells: [x, z, keep-clear radius].
  const HC = 4, HN = Math.ceil(S / HC), hash = Array.from({ length: HN * HN }, () => []);
  const crowded = (x, z, r) => {
    const cx = Math.floor(x / HC), cz = Math.floor(z / HC), k = Math.ceil((r + 2) / HC);
    for (let j = Math.max(0, cz - k); j <= Math.min(HN - 1, cz + k); j++) for (let i = Math.max(0, cx - k); i <= Math.min(HN - 1, cx + k); i++)
      for (const t of hash[j * HN + i]) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < Math.max(r, t[2]) ** 2) return true;
    return false;
  };
  // Ground that can carry a plant: blocked, not rock, not a solid, in the belts or inside the ragged
  // margin the outer forest keeps from the sheet's edge.
  const margin = (x, z) => Math.min(x, z, S - x, S - z) - (FOREST.edge[0] + (FOREST.edge[1] - FOREST.edge[0]) * (0.65 * valueNoise(x / 47 + 7, z / 47 - 2, seed + 17) + 0.35 * valueNoise(x / 13 - 4, z / 13 + 6, seed + 19)));
  const soil = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    if (ix < 1 || iz < 1 || ix >= S - 1 || iz >= S - 1) return false;
    const i = iz * S + ix;
    return !walk[i] && G[i] !== 0 && w.surface[i] === SURF.GRASS && (near[i] <= FOREST.thin || margin(x, z) > 0);
  };
  // The ground's shape round a point, for the canopy's tone: crest (+) or hollow (-) against the
  // ground 12 m round, and how squarely the slope faces the Lantern in the north.
  const shape = (x, z) => {
    const y = terrainAt(w, x, z);
    let ring = 0;
    for (let k = 0; k < 8; k++) ring += terrainAt(w, x + 12 * Math.cos(k * 0.785), z + 12 * Math.sin(k * 0.785));
    const gx = terrainAt(w, x + 2, z) - terrainAt(w, x - 2, z), gz = terrainAt(w, x, z + 2) - terrainAt(w, x, z - 2);
    return { crest: y - ring / 8, north: gz / 4 - Math.abs(gx) / 16 };
  };
  // plantTree's tone runs 0.86 to 1.14 over a seed of 0 to 1; the canopy's shading takes it a
  // little past either end (0.72 to 1.28).
  const toneAt = (x, z) => {
    const s = shape(x, z);
    return Math.min(1.5, Math.max(-0.5, 0.5 + 0.3 * (rng.float() - 0.5) + 0.4 * s.crest + 2.4 * s.north));
  };
  const hold = (x, z, r) => hash[Math.min(HN - 1, Math.floor(z / HC)) * HN + Math.min(HN - 1, Math.floor(x / HC))].push([x, z, r]);
  const tree = (x, z, h, spread, kind) => {
    plantTree(w, x, terrainAt(w, x, z), z, h, toneAt(x, z), spread, rng.float(), 1);
    // The hill's slope under the tree, over 12 m, in the patch's two spare floats: the canopy layers
    // turn with it (render/vegetation.js), so a crown on a slope facing the Lantern lights up.
    const p = w.plantPatches.at(-1);
    p[10] = (terrainAt(w, x + 6, z) - terrainAt(w, x - 6, z)) / 12;
    p[11] = (terrainAt(w, x, z + 6) - terrainAt(w, x, z - 6)) / 12;
    hold(x, z, kind === 'saplings' ? 1.2 : 1.8);
    stats.trees++; stats[kind]++;
  };
  const shrub = (x, z, big = 1) => {
    patch(w, PLANT.SHRUB, x, terrainAt(w, x, z), z, rng.range(1.2, 2.2) * big, rng.range(0.85, 1.7) * big, rng.float() * 6.283, rng.range(0.6, 0.84), 0.8);
    stats.shrubs++;
  };

  // The arches: trees whose crowns close over the hollow, the fallen tree and the cut. Each crown
  // may reach over its own arch's ground and no other playable cell.
  const arch = (x, z, h, spread, zone) => {
    const r = crownRadius(h, spread);
    const over = cellsUnder(S, walk, x, z, r);
    if (!over.every((i) => inRect(zone, (i % S) + 0.5, ((i / S) | 0) + 0.5))) throw new Error('arch crown at ' + x + ', ' + z + ' leaves its arch');
    tree(x, z, h, spread, 'arches');
  };
  arch(140.5, 263, 14, 0.36, ARCHES.hollow); arch(160, 266.5, 15, 0.38, ARCHES.hollow); arch(151, 274.5, 13, 0.34, ARCHES.hollow);
  arch(143, 197.5, 11.3, 0.32, ARCHES.tree); arch(157, 197.5, 11.3, 0.32, ARCHES.tree);
  arch(144.5, 164, 12, 0.3, ARCHES.cut); arch(155.5, 166, 12.5, 0.32, ARCHES.cut);

  // Specimen trees round the clearing: broad and tall, each set back from the rim just far enough
  // that its crown clears it, spaced round the clearing at the first fit along each bearing.
  const CX = 151, CZ = 139, tries = 96;
  for (let k = 0; k < tries && stats.specimens < FOREST.specimens; k++) {
    const a = ((k * 37) % tries / tries) * Math.PI * 2;
    const h = rng.range(13.5, 16), spread = rng.range(0.34, 0.42), r = crownRadius(h, spread) + FOREST.margin;
    for (let t = 16; t < 48; t += 0.5) {
      const x = CX + Math.sin(a) * t, z = CZ - Math.cos(a) * t;
      if (!soil(x, z) || inView(x, z) || near[Math.floor(z) * S + Math.floor(x)] > FOREST.dense + 2) continue;
      if (room(S, walk, x, z, r + 0.5) >= r) { if (!crowded(x, z, 5.5)) tree(x, z, h, spread, 'specimens'); break; }
    }
  }

  // Stands: slow fields over the hill. age: young growth (0) to old trees (1); mix: how many broad
  // crowns among the slender; thick: how close the trunks stand. Each varies over 15 to 40 m, so
  // the forest changes from one stand to the next and never repeats in rows.
  const field = (x, z, f, o) => valueNoise(x / f + o, z / f - o, seed + 101 + o);
  const age = (x, z) => Math.min(1, Math.max(0, 1.5 * (0.65 * field(x, z, 38, 3) + 0.35 * field(x, z, 14, 9)) - 0.25));
  // The sites: dense random darts over the whole sheet, in random order, each kept only if no trunk
  // stands within the spacing its stand asks for, and given the tallest tree its room allows.
  const site = (x, z) => {
    if (!soil(x, z)) return;
    const i = Math.floor(z) * S + Math.floor(x), d = near[i];
    const band = d <= FOREST.dense ? 'dense' : d <= FOREST.thin ? 'thin' : 'outer';
    const [s0, s1] = FOREST.space[band], a = age(x, z);
    const space = s0 + (s1 - s0) * (0.55 * field(x, z, 17, 5) + 0.45 * a);
    if (crowded(x, z, space)) return;
    hold(x, z, 0);   // a site taken by brush or left open still holds its room
    const meadow = inMeadow(x, z, seed);
    // A kept view or a camera's sight line: brush, and low growth wherever its top stays under the
    // eye's line (to the city, or to the cabin).
    const cap = Math.min(viewCap(x, z), sightCap(w, x, z)) - terrainAt(w, x, z);
    if (cap < Infinity) {
      const low = Math.min(FOREST.sapling[1], cap * 0.98, rng.range(FOREST.sapling[0], 8)), r = crownRadius(low, 0.22);
      if (low >= FOREST.sapling[0] && room(S, walk, x, z, r + 1) - FOREST.margin >= r && rng.chance(0.7)) return tree(x, z, low, 0.22, 'saplings');
      if (cap > 2 && rng.chance(0.6)) shrub(x, z, 0.9);
      return;
    }
    // A meadow: open grass where P-C2's survivors come out of the cabins (nothing there before
    // X-HILL-1), brush and the odd young tree toward its ragged rim.
    if (meadow > 0 && !rng.chance(0.12 * Math.max(0, 1 - meadow / 6))) { if (meadow < 7 && rng.chance(0.45)) { shrub(x, z, rng.range(0.8, 1.25)); stats.meadow++; } return; }
    const broad = rng.chance(0.12 + 0.7 * field(x, z, 23, 13));
    const spread = broad ? rng.range(0.31, 0.42) : rng.range(0.2, 0.29);
    // Young stands carry saplings and low trees, old stands the tallest; a few stand out above all.
    let want = a < 0.22 && band !== 'dense' ? FOREST.sapling[0] + 1.5 + rng.float() * 5
      : FOREST.tall[0] + (FOREST.tall[1] - FOREST.tall[0]) * Math.min(1, Math.max(0, 0.15 + 0.75 * a + 0.35 * (rng.float() - 0.5)));
    if (rng.chance(0.05)) want = Math.min(FOREST.tall[1], want + 3);
    // Crowns stand back from the route by a clearance that wanders, so the edge of the canopy
    // over a clearing is ragged, not a row of crowns on a ruled line.
    const clear = FOREST.margin + 3 * field(x, z, 6, 21) ** 2;
    const free = room(S, walk, x, z, crownRadius(FOREST.tall[1], 0.42) + 3) - clear;
    let h = Math.min(want, free / crownRadius(1, spread));
    if (want >= FOREST.tall[0] && h >= FOREST.tall[0]) return tree(x, z, h, spread, band);
    h = Math.min(want, free / crownRadius(1, 0.2));
    if (want >= FOREST.tall[0] && h >= FOREST.tall[0]) return tree(x, z, h, 0.2, band);
    if (h >= FOREST.sapling[0]) return tree(x, z, Math.min(h, FOREST.sapling[1]), 0.22, 'saplings');
    shrub(x, z, 1.1);
  };
  const darts = [];
  for (let z = 1; z < S - 1; z += 1.1) for (let x = 1; x < S - 1; x += 1.1) darts.push([x + rng.float() * 1.1, z + rng.float() * 1.1]);
  // Nearest the route first, so the belts take their room before the outer forest.
  rng.shuffle(darts);
  const ring = (p) => Math.min(2, Math.floor(near[Math.floor(p[1]) * S + Math.floor(p[0])] / FOREST.dense));
  darts.sort((a, b) => ring(a) - ring(b));
  for (const [x, z] of darts) site(Math.min(S - 1.01, x), Math.min(S - 1.01, z));

  // Brush along the whole edge, in front of the trunks: two loose rows on the blocked side.
  for (let i = 0; i < S * S; i++) {
    if (walk[i] || near[i] > 1.01) continue;
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    if (w.surface[i] !== SURF.GRASS || G[i] === 0) continue;
    if (rng.chance(0.85)) shrub(x + rng.range(-0.35, 0.35), z + rng.range(-0.35, 0.35), 1);
  }
  for (let i = 0; i < S * S; i++) {
    const d = near[i];
    if (walk[i] || d < 1.9 || d > 3.6) continue;
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    if (soil(x, z) && rng.chance(0.3 + 0.25 * valueNoise(x * 0.2, z * 0.2, w.seed))) shrub(x + rng.range(-0.4, 0.4), z + rng.range(-0.4, 0.4), 1.15);
  }
  // Undergrowth scattered under the trees out to the thin belt.
  for (let i = 0; i < S * S; i++) {
    const d = near[i];
    if (walk[i] || d < 3.6 || d > FOREST.thin) continue;
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    if (soil(x, z) && rng.chance(d < FOREST.dense ? 0.04 : 0.016)) shrub(x + rng.range(-0.4, 0.4), z + rng.range(-0.4, 0.4), rng.range(0.8, 1.3));
  }

  // The forest floor the understory pass may tuft: blocked grass within the belts.
  if (T) for (let i = 0; i < S * S; i++) T.cover[i] = !walk[i] && w.surface[i] === SURF.GRASS && near[i] <= FOREST.thin ? 1 : 0;
  return stats;
}
