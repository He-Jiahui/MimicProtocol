// Outdoor fixtures. Dimensions are metres; none of these helpers writes occupancy.
import { MAT, SHAPE, SUB, box, cyl, prim, primR } from './emit.js';
const P = MAT.PLAIN,
  steel = [0.14, 0.16, 0.17],
  dark = [0.045, 0.052, 0.058];

export function bench(w, x, z, yaw) {
  // Both ranges use their own tight bounds from the assembled first seating bay.
  prim(w, SHAPE.BENCH_FRAME, x, 0.43, z, 1.92, 0.86, 0.67, P, dark, 0, SUB.METAL, 0, 0, 0, yaw);
  prim(
    w,
    SHAPE.BENCH_SLATS,
    x - 0.02 * Math.cos(yaw),
    0.644,
    z + 0.02 * Math.sin(yaw),
    1.46,
    0.437,
    0.66,
    P,
    [0.32, 0.22, 0.135],
    0,
    SUB.TIMBER,
    0,
    0,
    0,
    yaw
  );
}

export function capPole(w, x, z, r) {
  cyl(w, x, 2.54, 2.58, z, r, P, dark, 0, SUB.CAP);
}
export function lampBody(w, x, z, dx, dz, col) {
  const yaw = Math.atan2(dx, dz);
  cyl(w, x, 0, 7.24, z, 0.095, P, steel, 0, SUB.METAL);
  capPole(w, x, z, 0.1);
  // Lamp 02 is an iron wall bracket, not a 7 m pole. Mount the bracket and
  // its lantern on the arm so the existing light and gameplay perch stay put.
  box(w, x + dx * 0.38, 7.22, z + dz * 0.38, dx ? 0.8 : 0.09, 0.09, dz ? 0.8 : 0.09, P, steel, 0, SUB.METAL);
  prim(w, SHAPE.STREET_LAMP, x + dx * 1.25, 6.82, z + dz * 1.25, 0.48, 2.08, 1.0, P, dark, 0, SUB.METAL, 0, 0, 0, yaw);
  box(w, x + dx * 1.52, 7.17, z + dz * 1.52, 0.25, 0.32, 0.25, MAT.EMISSIVE, col, 3.4);
}
export function manhole(w, x, z) {
  prim(w, SHAPE.MANHOLE, x, 0.002, z, 0.72, 0.008, 0.72, P, steel, 0, SUB.METAL);
}
export function bin(w, x, z) {
  prim(w, SHAPE.TRASH_CAN, x, 0.45, z, 0.77, 0.9, 0.56, P, [0.22, 0.235, 0.225], 0, SUB.METAL);
}
export function flood(w, x, y, z, yaw, col) {
  prim(w, SHAPE.FLOODLIGHT, x, y, z, 0.65, 0.8, 0.47, P, steel, 0, SUB.METAL, 0, 0, 0, yaw);
  box(w, x + Math.sin(yaw) * 0.18, y - 0.075, z + Math.cos(yaw) * 0.18, 0.41, 0.25, 0.025, MAT.EMISSIVE, col, 5, 0, 0, 0, 0, yaw);
}
// Four chords of the sagging quadratic used by the pole and lantern kits.
export function wire(w, x, z, ex, ez, y, drop, width = 0.032) {
  const dx = ex - x,
    dz = ez - z,
    run = Math.hypot(dx, dz) / 4,
    yaw = Math.atan2(dx, dz);
  if (!run) return;
  const height = (t) => y - 4 * drop * t * (1 - t);
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4,
      a = height(i / 4),
      b = height((i + 1) / 4);
    primR(
      w,
      SHAPE.BOX,
      x + t * dx,
      (a + b) / 2,
      z + t * dz,
      width,
      width,
      Math.hypot(run, b - a),
      P,
      dark,
      0,
      SUB.RUBBER,
      0,
      0,
      0,
      yaw,
      -Math.atan2(b - a, run)
    );
  }
}
export function utilityPole(w, at, t, off, prev, vert, transformer) {
  const [x, z] = at(t, off);
  cyl(w, x, 0, 8.6, z, 0.13, P, [0.2, 0.185, 0.16], 0, SUB.WALL);
  capPole(w, x, z, 0.13);
  box(w, x, 8.05, z, vert ? 1.8 : 0.12, 0.13, vert ? 0.12 : 1.8, P, steel, 0, SUB.METAL);
  if (transformer) {
    const [cx, cz] = at(t, off + 0.42);
    box(w, (x + cx) / 2, 6.65, (z + cz) / 2, vert ? 0.5 : 0.14, 0.1, vert ? 0.14 : 0.5, P, steel, 0, SUB.METAL);
    cyl(w, cx, 6.6, 7.45, cz, 0.23, P, steel, 0, SUB.METAL);
    cyl(w, cx, 7.45, 7.53, cz, 0.26, P, dark, 0, SUB.METAL);
  }
  for (const o of [-0.72, 0, 0.72]) {
    const [px, pz] = at(t, off + o);
    cyl(w, px, 8.1, 8.32, pz, 0.07, P, [0.48, 0.51, 0.45], 0, SUB.TILE);
    if (prev !== null) wire(w, ...at(prev, off + o), px, pz, 8.31, 0.7 + 0.12 * Math.abs(o));
  }
}
