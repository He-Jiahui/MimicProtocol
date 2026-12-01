// Canyon openness and Lantern visibility, baked once per world from its building masses
// (golden-line report step 8). Render only.
//
// The shadow map covers a square round the operator (70 m across the tactical view, 95 m over
// the shoulder); past it every surface used to see the Lantern in full, and nothing but the
// screen-space occlusion darkened a deep street. This bake gives every cell of the map, from a
// height field of the building masses:
//   r  how open the sky is from the street there: the cosine-weighted share of the sky dome
//      above the skyline round it (8 bearings), 1 in the open, low at the bottom of a canyon;
//   g  the height below which a point there is in a building's shadow from the Lantern
//      (exact for a height field, read with a soft edge in the shader);
//   b  how high the skyline round it stands above the reference height, so a point up a wall
//      sees more sky than the street below it;
//   a  the reference height: the floor, or the roof where the cell is inside a building mass.
// Heights are stored in whole metres from -16 m. The shader (canyon() in shaders.js) uses r to
// scale ambient light and the mirrored sky everywhere, and g in place of the shadow map past the
// shadow square, or everywhere when shadows are off (the low preset), with the strength the
// shadow map gives a far caster, so the two meet without a seam.
import { INST_FLOATS, MAT } from '../sim/emit.js';

export const CANYON_REACH = 150;              // metres marched toward the Lantern and round the sky
const STEPS = [2, 4, 7, 11, 16, 23, 32, 45, 62, 85, 115, 150];
const BEARINGS = 8;

// The building masses as a height field: the highest top over each cell (absolute metres), or
// -Infinity where there is none. Facade masses, and tall plain walls and sheds.
export function heightField(world, cell) {
  const S = world.size, N = Math.ceil(S / cell), H = new Float32Array(N * N).fill(-Infinity);
  const d = world.shapes[0]?.data || [];
  for (let i = 0; i < d.length; i += INST_FLOATS) {
    const mat = (d[i + 3] | 0) & 15, sx = d[i + 4], sy = d[i + 5], sz = d[i + 6];
    if (mat !== MAT.FACADE && !(mat === MAT.PLAIN && sy >= 3 && Math.min(sx, sz) >= 0.15 && sx * sz >= 4)) continue;
    const x = d[i], z = d[i + 2], top = d[i + 1] + sy / 2;
    // Yaw only: the quaternion turns about y.
    const yaw = 2 * Math.atan2(d[i + 9], d[i + 11]), c = Math.cos(yaw), s = Math.sin(yaw);
    const hx = sx / 2, hz = sz / 2, rx = Math.abs(c) * hx + Math.abs(s) * hz, rz = Math.abs(s) * hx + Math.abs(c) * hz;
    const x0 = Math.max(0, Math.floor((x - rx) / cell)), x1 = Math.min(N - 1, Math.floor((x + rx) / cell));
    const z0 = Math.max(0, Math.floor((z - rz) / cell)), z1 = Math.min(N - 1, Math.floor((z + rz) / cell));
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const px = (gx + 0.5) * cell - x, pz = (gz + 0.5) * cell - z;
      // Into the box's own frame (rotation by -yaw about y).
      const lx = c * px - s * pz, lz = s * px + c * pz;
      if (Math.abs(lx) > hx || Math.abs(lz) > hz) continue;
      const k = gz * N + gx;
      if (top > H[k]) H[k] = top;
    }
  }
  return { H, N };
}

// The baked map for a world, toward the light direction light (unit, toward the light).
export function bakeCanyon(world, light) {
  const S = world.size, cell = S <= 600 ? 2 : Math.ceil(S / 300);
  const { H, N } = heightField(world, cell);
  const data = new Uint8Array(N * N * 4);
  const lh = Math.hypot(light[0], light[2]), ldx = light[0] / lh, ldz = light[2] / lh, tanL = light[1] / lh;
  const at = (x, z) => { const gx = Math.floor(x / cell), gz = Math.floor(z / cell); return gx < 0 || gz < 0 || gx >= N || gz >= N ? -Infinity : H[gz * N + gx]; };
  const floorAt = world.hasHeight && world.floorAt ? (x, z) => world.floorAt(x, z) : () => 0;
  const dirs = Array.from({ length: BEARINGS }, (_, k) => [Math.cos((k + 0.5) * 2 * Math.PI / BEARINGS), Math.sin((k + 0.5) * 2 * Math.PI / BEARINGS)]);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
    const x = (gx + 0.5) * cell, z = (gz + 0.5) * cell, k = gz * N + gx;
    const ref = Math.max(floorAt(x, z), H[k]);
    let sky = 0, rise = 0;
    for (const [dx, dz] of dirs) {
      let tan = 0, hgt = 0;
      for (const r of STEPS) {
        const t = (at(x + dx * r, z + dz * r) - ref) / r;
        if (t > tan) { tan = t; hgt = t * r; }
      }
      sky += 1 / (1 + tan * tan);      // cos^2 of the skyline's elevation
      rise += hgt;
    }
    let top = -Infinity;
    for (let r = cell; r <= CANYON_REACH; r += cell) {
      const h = at(x + ldx * r, z + ldz * r) - r * tanL;
      if (h > top) top = h;
    }
    data[k * 4] = byte(sky / BEARINGS * 255);
    data[k * 4 + 1] = byte(Math.max(top, ref - 16) + 16);
    data[k * 4 + 2] = byte(rise / BEARINGS);
    data[k * 4 + 3] = byte(ref + 16);
  }
  return { size: N, cell, data };
}
