// Visual planting only. The city authors the occupied cells; loose ground cover never does.
import { TAU, valueNoise } from '../core/math.js';
import { Rng } from '../core/rng.js';
import { MAT, SUB, SURF, box } from './emit.js';
import { terrainAt } from './terrain.js';

// Every plant is a set of textured cards drawn by render/vegetation.js: a tree is one upright
// billboard that turns to the viewer under two canopy layers, a shrub or a tuft is three crossed
// cards that lean apart. PATCH_FLOATS per instance: root xyz, turn, card width and height, kind,
// tone, wind exposure (0 indoors .. 1 in the open) and the card variant of the kind.
export const PLANT = { TREE: 0, SHRUB: 1, GRASS: 2 };
export const PATCH_CELL = 40,
  PATCH_FLOATS = 12;
// Each tree card: its width for its height, then the radius its crown shelters and the height
// under it, both in tree heights. TREE_FILL is how much of the card's height the tree fills.
const TREE_CARDS = [{ aspect: 0.705, crown: 0.36, clear: 0.42 }, { aspect: 0.952, crown: 0.44, clear: 0.34 }];
const TREE_FILL = 0.98;
// The radius of the crown circle plantTree records for a tree of height h and that spread.
export const crownRadius = (h, spread = 0.3) => h * TREE_CARDS[spread >= 0.3 ? 1 : 0].crown;

// Position is the root, on its support. Grass about as tall as it is wide, or taller, is drawn
// with the seeding-blade card instead of the tuft.
export function patch(w, kind, x, y, z, width, height, turn, tone = 1, sway = 1, card = 0) {
  (w.plantPatches ??= []).push([x, y, z, turn, width, height, kind, tone, sway, card, 0, 0]);
}

// A whole tree on one billboard: slender (card 0) below a spread of 0.3, broad (card 1) from there.
export function plantTree(w, x, y, z, h, seed, spread = 0.3, twist = 0, sway = 1) {
  const card = spread >= 0.3 ? 1 : 0,
    form = TREE_CARDS[card],
    tall = h / TREE_FILL;
  patch(w, PLANT.TREE, x, y - 0.02, z, tall * form.aspect, tall, twist * TAU, 0.86 + seed * 0.28, sway, card);
  (w.treeCrowns ??= []).push({ x, z, y: y + h * form.clear, r: h * form.crown });
}

// Small exposed beds sit inside the existing tree cell / pier footprint; adjacent paving stays intact.
export function treeBed(w, x, y, z, size = 0.96) {
  box(w, x, y + 0.025, z, size, 0.05, size, MAT.PLAIN, [0.2, 0.19, 0.18], 0, SUB.PLANTER);
  // A recessed mulch tray with real kerbs catches a thin wet highlight at grazing angles.
  const rim=[.25,.235,.205], half=size*.5-.026;
  for(const k of [-1,1]) {
    box(w,x+k*half,y+.052,z,.052,.09,size,MAT.PLAIN,rim,0,SUB.WALL);
    box(w,x,y+.052,z+k*half,size-.104,.09,.052,MAT.PLAIN,rim,0,SUB.WALL);
  }
  for (const side of [-1, 1])
    patch(
      w,
      PLANT.GRASS,
      x + side * size * 0.34,
      y + 0.05,
      z + side * size * 0.33,
      size * 0.25,
      size * 0.22,
      side * 2.2,
      0.91
    );
}

export function finishPlanting(w) {
  const r = new Rng(w.seed).fork('park understory');
  // A landscape sheet (w.terrain, src/sim/terrain.js) tufts its forest floor too: blocked grass
  // the sheet marks as cover, at the height of the drawn ground rather than the floor's terraces.
  const T = w.terrain,
    open = (ix, iz) => w.cell(ix, iz) === 0 || !!(T && ix >= 0 && iz >= 0 && ix < w.size && iz < w.size && T.cover[iz * w.size + ix]);
  const tuft = (x, z, width) => {
    const y = T ? terrainAt(w, x, z) : w.floorAt(x, z),
      pad = width * 0.60;
    // The entire footprint must stay on free soil at one level, clear of path edges and pond banks.
    for (let iz = Math.floor(z - pad); iz <= Math.floor(z + pad); iz++) {
      for (let ix = Math.floor(x - pad); ix <= Math.floor(x + pad); ix++) {
        if (w.surf(ix, iz) !== SURF.GRASS || (!T && w.floorAt(ix, iz) !== y) || !open(ix, iz)) return;
      }
    }
    if (w.parkPonds?.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + pad)) return;
    patch(w, PLANT.GRASS, x, y, z, width, r.range(0.22, 0.49) * 1.3, r.float() * TAU, r.range(0.81, 1.2));
  };
  if (!w.annex)
    for (let z = 0; z < w.size; z += 2)
      for (let x = 0; x < w.size; x += 2) {
        if (w.surf(x, z) !== SURF.GRASS || (T && !open(x, z))) continue;
        const cover = valueNoise(x * 0.15, z * 0.15, w.seed);
        if (r.float() > 0.24 + cover * 0.88) continue;
        const px = x + r.range(0.14, 1.86),
          pz = z + r.range(0.14, 1.86);
        tuft(px, pz, r.range(0.65, 1.35));
        if (cover > 0.42) tuft(px + r.range(-0.65, 0.65), pz + r.range(-0.65, 0.65), r.range(0.41, 0.76));
        if (cover > 0.64) tuft(px + r.range(-0.8, 0.8), pz + r.range(-0.8, 0.8), r.range(0.46, 0.89));
      }
  const patches = w.plantPatches || [],
    n = Math.ceil(w.size / PATCH_CELL),
    cells = n * n;
  const bin = (p) => (p[6] === PLANT.TREE ? 0 : cells) + Math.floor(p[2] / PATCH_CELL) * n + Math.floor(p[0] / PATCH_CELL);
  // Prefix ranges make a row of adjacent cells one draw. Keep trees separate for longer sightlines.
  const starts = new Uint32Array(cells * 2 + 1),
    data = new Float32Array(patches.length * PATCH_FLOATS);
  for (const p of patches) starts[bin(p) + 1]++;
  for (let i = 1; i < starts.length; i++) starts[i] += starts[i - 1];
  const cursor = starts.slice();
  for (const p of patches) data.set(p, cursor[bin(p)]++ * PATCH_FLOATS);
  w.planting = { n, starts, data };
  delete w.plantPatches;
}
