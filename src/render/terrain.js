// The drawn ground of a landscape sheet (w.terrain, src/sim/terrain.js): one smooth mesh through
// the cell corners in place of the level planes and slabs a district's height map is drawn with,
// so the prologue's hill rolls and climbs without a step or a terrace (DESIGN.md 7.4; John t395u).
// Inside the sheet the mesh is a 1 m grid; outside it widens ring by ring to 900 m, the hill
// running on and falling gently away under the mist, so no edge of the sheet is ever seen.
// Each vertex carries its position and its normal; the ground shader (vsTerrain) lights it.

import { valueNoise } from '../core/math.js';

const RINGS = [2, 5, 9, 14, 21, 30, 42, 60, 85, 120, 170, 240, 340, 480, 660, 900];
export const TERRAIN_STRIDE = 6;   // floats per vertex: position xyz, normal xyz

// The height of the ground at a mesh vertex. Off the sheet: the nearest edge corner's height,
// sinking slowly and rolling a little with distance.
function heightAt(T, x, z) {
  const S = T.size, N = S + 1;
  const cx = Math.min(S, Math.max(0, x)), cz = Math.min(S, Math.max(0, z));
  const edge = T.h[Math.round(cz) * N + Math.round(cx)];
  const out = Math.hypot(x - cx, z - cz);
  if (!out) return edge;
  const k = Math.min(1, out / 300);
  return edge - 4 * k * k + 3 * k * (valueNoise(x / 70, z / 70, 404) - 0.5);
}

export function terrainMesh(w) {
  const T = w?.terrain;
  if (!T) return null;
  const S = T.size, N = S + 1;
  const axis = [...RINGS.map((r) => -r).reverse(), ...Array.from({ length: N }, (_, i) => i), ...RINGS.map((r) => S + r)];
  const n = axis.length, verts = new Float32Array(n * n * TERRAIN_STRIDE), H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = axis[i], z = axis[j];
    H[j * n + i] = x >= 0 && z >= 0 && x <= S && z <= S ? T.h[z * N + x] : heightAt(T, x, z);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1);
    const gx = (H[j * n + i1] - H[j * n + i0]) / (axis[i1] - axis[i0]), gz = (H[j1 * n + i] - H[j0 * n + i]) / (axis[j1] - axis[j0]);
    const l = Math.hypot(gx, 1, gz), o = (j * n + i) * TERRAIN_STRIDE;
    verts[o] = axis[i]; verts[o + 1] = H[j * n + i]; verts[o + 2] = axis[j];
    verts[o + 3] = -gx / l; verts[o + 4] = 1 / l; verts[o + 5] = -gz / l;
  }
  const index = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    // Split each quad along the diagonal whose ends are closer in height, so a crest stays a crest.
    if (Math.abs(H[a] - H[d]) <= Math.abs(H[b] - H[c])) index.set([a, b, d, a, d, c], k);
    else index.set([a, b, c, b, d, c], k);
    k += 6;
  }
  return { verts, index, size: n };
}
