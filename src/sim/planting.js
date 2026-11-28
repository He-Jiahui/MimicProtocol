// Visual planting only. The city authors the occupied cells; loose ground cover never does.
import { TAU, valueNoise } from '../core/math.js';
import { Rng } from '../core/rng.js';
import { MAT, SHAPE, SUB, SURF, box, primR } from './emit.js';

export const PLANT = { LEAF: 0, SHRUB: 1, GRASS: 2 };
export const PATCH_CELL = 40,
  PATCH_FLOATS = 8;

// Position is the root of a spray, on its support. Both planes use the same instance.
export function patch(w, kind, x, y, z, width, height, turn, tone = 1) {
  (w.plantPatches ??= []).push([x, y, z, turn, width, height, kind, tone]);
}

// A short, tapered piece of solid bark between two joints; the trunk flares at the foot.
function limb(w, a, b, foot, tip, bark) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2];
  primR(
    w,
    SHAPE.CYL,
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
    foot,
    Math.hypot(dx, dy, dz) + tip * 0.16,
    foot,
    MAT.PLAIN + 32,
    bark,
    0,
    SUB.BARK,
    0,
    1,
    tip / foot,
    Math.atan2(dx, dz),
    Math.atan2(Math.hypot(dx, dz), dy)
  );
}

export function plantTree(w, x, y, z, h, seed, spread = 0.3, twist = 0, fork = 0.47) {
  const r = new Rng(seed * 0xffffffff),
    a = twist * TAU;
  const bark = [0.13, 0.091, 0.063].map((v) => v * (0.85 + seed * 0.3));
  const base = [x, y, z],
    knee = [x + Math.cos(a) * h * 0.021, y + h * 0.16, z + Math.sin(a) * h * 0.021];
  const joint = [x + Math.cos(a + 0.4) * h * 0.047, y + h * fork, z + Math.sin(a + 0.4) * h * 0.047];
  // Shallow root buttresses flare into the bed, distinct from the straight upper bark.
  for (let j=0;j<4;j++) {
    const turn=a+j*1.57+.17*Math.sin(j*3+a), reach=Math.min(.39,h*.069);
    limb(w,[x+Math.cos(turn)*reach,y+.018,z+Math.sin(turn)*reach],
      [x+Math.cos(turn)*h*.017,y+h*.084,z+Math.sin(turn)*h*.017],h*.018,h*.039,bark);
  }
  limb(w, base, knee, h * 0.078, h * 0.052, bark);
  limb(w, knee, joint, h * 0.054, h * 0.039, bark);
  const spray = (b, width, height, angle) => patch(w, PLANT.LEAF, ...b, width, height, angle, r.range(0.78, 1.18));
  const leader = [joint[0] + Math.cos(a + 0.9) * h * 0.085, y + h * 0.79, joint[2] + Math.sin(a + 0.9) * h * 0.085];
  limb(w, joint, leader, h * 0.041, h * 0.013, bark);
  spray(leader, h * spread * 1.5, h * 0.27, a);
  for (let j = 0; j < 4; j++) {
    const t = a + j * 2.4 + r.range(-0.22, 0.22),
      reach = h * spread * r.range(0.81, 1.12);
    const f = j / 5,
      start = joint.map((v, k) => v + (leader[k] - v) * f);
    const elbow = [start[0] + Math.cos(t) * reach * 0.55, start[1] + h * 0.115, start[2] + Math.sin(t) * reach * 0.55];
    limb(w, start, elbow, h * 0.03, h * 0.019, bark);
    // A subordinate lateral hangs below each fork. It carries a shorter spray, so
    // the four boughs overlap without filling the gaps with solid canopy geometry.
    const lowTurn=t+1.17;
    const spur=[elbow[0]+Math.cos(lowTurn)*reach*.49,elbow[1]+h*(.025+.017*Math.cos(t)),elbow[2]+Math.sin(lowTurn)*reach*.49];
    limb(w,elbow,spur,h*.016,h*.005,bark);
    patch(w,PLANT.LEAF,...spur,reach*1.02,h*.19,lowTurn,.83+.13*Math.sin(t));
    for (const side of [-1, 1]) {
      const heading = t + side * r.range(0.38, 0.88),
        b = [
          elbow[0] + Math.cos(heading) * reach * 0.58,
          elbow[1] + h * r.range(0.085, 0.16),
          elbow[2] + Math.sin(heading) * reach * 0.58,
        ];
      limb(w, elbow, b, h * 0.02, h * 0.008, bark);
      spray(b, reach * r.range(1.22, 1.6), h * r.range(0.24, 0.33), heading);
    }
  }
  (w.treeCrowns ??= []).push({ x: joint[0], z: joint[2], y: y + h * 0.63, r: h * spread * 1.18 });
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
  const tuft = (x, z, width) => {
    const y = w.floorAt(x, z),
      pad = width * 0.60;
    // The entire footprint must stay on free soil at one level, clear of path edges and pond banks.
    for (let iz = Math.floor(z - pad); iz <= Math.floor(z + pad); iz++) {
      for (let ix = Math.floor(x - pad); ix <= Math.floor(x + pad); ix++) {
        if (w.surf(ix, iz) !== SURF.GRASS || w.floorAt(ix, iz) !== y || w.cell(ix, iz) !== 0) return;
      }
    }
    if (w.parkPonds?.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + pad)) return;
    patch(w, PLANT.GRASS, x, y, z, width, r.range(0.22, 0.49), r.float() * TAU, r.range(0.81, 1.2));
  };
  if (!w.annex)
    for (let z = 0; z < w.size; z += 2)
      for (let x = 0; x < w.size; x += 2) {
        if (w.surf(x, z) !== SURF.GRASS) continue;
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
  const bin = (p) => (p[6] === PLANT.LEAF ? 0 : cells) + Math.floor(p[2] / PATCH_CELL) * n + Math.floor(p[0] / PATCH_CELL);
  // Prefix ranges make a row of adjacent cells one draw. Keep crowns separate for longer sightlines.
  const starts = new Uint32Array(cells * 2 + 1),
    data = new Float32Array(patches.length * PATCH_FLOATS);
  for (const p of patches) starts[bin(p) + 1]++;
  for (let i = 1; i < starts.length; i++) starts[i] += starts[i - 1];
  const cursor = starts.slice();
  for (const p of patches) data.set(p, cursor[bin(p)]++ * PATCH_FLOATS);
  w.planting = { n, starts, data };
  delete w.plantPatches;
}
