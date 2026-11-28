// Search fixtures are drawn in the same floor-relative frame as the district furniture.
// All motion is driven by the raid's open state; a hidden Host never changes the model.
import { MAT, SHAPE, SUB } from '../sim/emit.js';

const metal = [0.21, 0.25, 0.27], iron = [0.065, 0.083, 0.095], brass = [0.65, 0.43, 0.17];
const timber = [0.34, 0.21, 0.12], ivory = [0.76, 0.77, 0.66];
const fixtures = {
  pantry(b, e) {
    // Slatted double doors, a projecting cornice and a dark shelf between the doors.
    b(0, 0.79, 0, 1.08, 1.57, 0.54, timber, MAT.PLAIN, SUB.TIMBER);
    b(0, 1.6, 0, 1.17, 0.09, 0.62, timber, MAT.PLAIN, SUB.TIMBER);
    b(0, 0.8, 0.28, 0.98, 1.32, 0.02, iron);
    for (const side of [-1, 1]) {
      const x = side * (0.25 + 0.19 * e), z = 0.3 + 0.22 * e, width = 0.47 - 0.36 * e;
      b(x, 0.81, z, width, 1.36, 0.05 + 0.4 * e, [0.44, 0.29, 0.15], MAT.PLAIN, SUB.TIMBER);
      for (const y of [0.42, 0.6, 0.78, 0.96, 1.14]) b(x, y, z + 0.035, width * 0.82, 0.024, 0.02, timber);
    }
    return 1.67;
  },
  till(b, e) {
    // Customer display above a shallow cash drawer, on a narrow counter pedestal.
    b(0, 0.42, 0, 0.83, 0.84, 0.66, timber, MAT.PLAIN, SUB.TIMBER);
    b(0, 0.91, 0.23 * e, 0.8, 0.15, 0.6, metal);
    b(0, 1.05, -0.08, 0.65, 0.16, 0.42, iron);
    b(0, 1.19, -0.22, 0.09, 0.25, 0.08, metal);
    b(0, 1.36, -0.22, 0.6, 0.2, 0.09, iron);
    b(0, 1.36, -0.165, 0.49, 0.11, 0.018, [0.26, 0.76, 0.67], MAT.EMISSIVE);
    return 1.48;
  },
  folio(b, e) {
    b(0, 0.81, 0, 0.76, 1.62, 0.68, [0.14, 0.2, 0.23], MAT.ENAMEL);
    for (const y of [0.34, 0.84, 1.34]) {
      const out = y > 1 ? e * 0.38 : 0;
      b(0, y, 0.34 + out / 2, 0.66, 0.43, 0.06 + out, metal);
      b(0, y + 0.04, 0.38 + out, 0.24, 0.055, 0.05, brass);
    }
    return 1.65;
  },
  clinic(b, e) {
    const teal = [0.07, 0.39, 0.36];
    b(0, 0.28, 0, 0.94, 0.54, 0.49, ivory, MAT.ENAMEL);
    b(0, 0.55 + 0.16 * e, -e * 0.19, 0.98, 0.09 + 0.3 * e, 0.53 - 0.4 * e, teal);
    b(0, 0.69 + 0.2 * e, -e * 0.19, 0.35, 0.065, 0.08, metal);
    for (const x of [-0.15, 0.15]) b(x, 0.64 + 0.2 * e, -e * 0.19, 0.05, 0.12, 0.08, metal);
    b(0, 0.29, 0.25, 0.35, 0.09, 0.02, teal); b(0, 0.29, 0.25, 0.09, 0.3, 0.02, teal);
    return 0.74 + 0.2 * e;
  },
  hoist(b, e) {
    for (const x of [-0.42, 0.42]) b(x, 0.08, 0, 0.18, 0.16, 0.94, iron);
    b(0, 0.53, 0, 1.17, 0.76, 0.83, [0.66, 0.27, 0.095], MAT.FREIGHT);
    for (const x of [-0.51, -0.26, 0.26, 0.51]) b(x, 0.52, 0, 0.045, 0.78, 0.88, metal);
    b(0, 0.92 + 0.16 * e, -e * 0.37, 1.23, 0.08 + 0.45 * e, 0.9 - 0.7 * e, iron);
    return 0.99;
  },
  bond(b, e) {
    b(0, 0.25, 0, 1.04, 0.46, 0.65, iron, MAT.ENAMEL);
    b(0, 0.49 + 0.17 * e, -e * 0.29, 1.08, 0.1 + 0.39 * e, 0.69 - 0.55 * e, [0.2, 0.25, 0.31]);
    for (const x of [-0.38, 0.38]) {
      b(x, 0.25, 0, 0.09, 0.49, 0.68, brass);
      b(x, 0.52 + 0.17 * e, -e * 0.29, 0.09, 0.09 + 0.39 * e, 0.71 - 0.55 * e, brass);
    }
    b(0, 0.37, 0.34, 0.23, 0.19, 0.045, e ? metal : brass);
    return 0.58;
  },
  recess(b, e) {
    // A low service plinth. Sliding the vent aside exposes the dark recess.
    b(0, 0.21, 0, 0.99, 0.42, 0.38, metal);
    b(0, 0.22, 0.2, 0.85, 0.32, 0.02, iron);
    for (const y of [0.12, 0.19, 0.26, 0.33]) b(e * 0.33, y, 0.22, 0.8 - e * 0.34, 0.035, 0.035, metal);
    return 0.45;
  },
};

export const hasFixture = (kind) => Object.hasOwn(fixtures, kind);
export function drawFixture(scene, c, e) {
  const yaw = c.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const box = (x, y, z, w, h, d, color, mat = color === brass ? MAT.GLOSS : MAT.ENAMEL, surface = SUB.METAL) =>
    scene.box(c.x + cs * x + sn * z, y, c.z - sn * x + cs * z, w, h, d, yaw, mat, color, mat === MAT.EMISSIVE ? 1.7 : 0, surface, SHAPE.BOX);
  return [c.x, fixtures[c.kind](box, e), c.z, yaw];
}
