// The forest round the prologue's route (DESIGN.md 7.4 Trees, 7.10, 7.12; ALLOC PR-F3; John t396u:
// nature first, very dense trees). Visual planting only: every tree and shrub stands on blocked
// ground, so the trees are the first layer of the mist wall (7.10) and a body never meets one.
//
// - A dense belt 12 m deep round the playable edge, a trunk about every 3 m (one tree per 10 m²),
//   and a thinner belt out to 30 m. Beyond 30 m the mist hides the ground and nothing is planted.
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
  dense: 12, thin: 30,          // belt depths from the playable edge (m)
  denseCell: 2.45, thinCell: 4.2, // jittered grid spacing: one trunk site per 6 m² and 18 m²
  tall: [9, 16], sapling: [4, 9],
  specimens: 20,
  margin: 0.15,                 // clearance between a crown circle and the nearest playable cell
};
// The three arches (7.4): rectangles [x0, z0, x1, z1] of playable ground a crown may close over.
export const ARCHES = {
  hollow: [141, 256, 159, 272],
  tree: [142, 193, 158, 202],
  cut: [146, 157, 154, 176],
};
// The two kept views: from a point, a bearing (radians, 0 north, +east) and a half width.
export const VIEWS = [
  { name: 'w2', x: 157, z: 222, bearing: 0.9, half: 0.2, reach: 400 },
  { name: 'pad', x: 150, z: 78, bearing: 0, half: 0.75, reach: 400 },
];

const inRect = (r, x, z) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
export function inView(x, z) {
  for (const v of VIEWS) {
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
  const S = w.size, G = w.grid, T = w.terrain;
  const stats = { trees: 0, dense: 0, thin: 0, specimens: 0, arches: 0, saplings: 0, shrubs: 0 };
  const trunks = [];   // [x, z, keep-clear radius]
  const crowded = (x, z, r) => trunks.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < (Math.max(r, t[2])) ** 2);
  // Ground that can carry a plant: blocked, not rock, not a solid, within the planted belts.
  const soil = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    if (ix < 1 || iz < 1 || ix >= S - 1 || iz >= S - 1) return false;
    const i = iz * S + ix;
    return !walk[i] && G[i] !== 0 && w.surface[i] === SURF.GRASS && near[i] <= FOREST.thin;
  };
  const tree = (x, z, h, spread, kind) => {
    plantTree(w, x, terrainAt(w, x, z), z, h, rng.float(), spread, rng.float(), 1);
    trunks.push([x, z, kind === 'saplings' ? 1.2 : 1.8]);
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

  // The belts: a jittered grid of trunk sites, each given the tallest tree its room allows.
  const site = (x, z, band) => {
    if (!soil(x, z) || crowded(x, z, 1.9)) return;
    const i = Math.floor(z) * S + Math.floor(x), d = near[i], view = inView(x, z);
    if (band === 'dense' ? d > FOREST.dense : d <= FOREST.dense) return;
    if (view) { if (rng.chance(0.5)) shrub(x, z, 0.9); return; }
    const spread = rng.chance(0.4) ? rng.range(0.31, 0.42) : rng.range(0.2, 0.29);
    const want = FOREST.tall[0] + (FOREST.tall[1] - FOREST.tall[0]) * Math.pow(rng.float(), 0.7);
    const free = room(S, walk, x, z, crownRadius(FOREST.tall[1], 0.42) + 1) - FOREST.margin;
    let h = Math.min(want, free / crownRadius(1, spread));
    if (h >= FOREST.tall[0]) return tree(x, z, h, spread, band);
    h = Math.min(want, free / crownRadius(1, 0.2));
    if (h >= FOREST.tall[0]) return tree(x, z, h, 0.2, band);
    if (h >= FOREST.sapling[0]) return tree(x, z, Math.min(h, FOREST.sapling[1]), 0.22, 'saplings');
    shrub(x, z, 1.1);
  };
  for (const [band, cell] of [['dense', FOREST.denseCell], ['thin', FOREST.thinCell]]) {
    for (let gz = 0; gz < S; gz += cell) for (let gx = 0; gx < S; gx += cell) site(gx + cell * rng.range(0.2, 0.8), gz + cell * rng.range(0.2, 0.8), band);
  }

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
