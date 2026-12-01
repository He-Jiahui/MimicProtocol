// A smooth ground for a sheet that is a landscape, not a district (DESIGN.md 7.4; John t395u: a
// hill with undulating ground, no steps). The floor map stays the simulation's ground: one floor
// per cell in quarter metres, walked by the usual step rule. w.terrain adds what the renderer
// draws: the height of every cell corner in metres, unquantised, so a slope is a slope and not a
// flight of quarter-metre treads. On walkable ground the two agree to within half a floor unit.
//
// w.terrain = { size, h, cover }: size the sheet's cells a side, h a Float32Array of
// (size + 1) x (size + 1) corner heights (row-major, z then x), cover a Uint8Array per cell
// (1 where loose ground cover may grow on a blocked cell: the forest floor). Pure data.

// The ground height at (x, z): bilinear over the cell's four corners; the floor elsewhere.
export function terrainAt(w, x, z) {
  const T = w.terrain;
  if (!T) return w.floorAt(x, z);
  const S = T.size, N = S + 1, H = T.h;
  const cx = Math.min(Math.max(x, 0), S - 1e-6), cz = Math.min(Math.max(z, 0), S - 1e-6);
  const x0 = Math.floor(cx), z0 = Math.floor(cz), tx = cx - x0, tz = cz - z0, o = z0 * N + x0;
  return (H[o] * (1 - tx) + H[o + 1] * tx) * (1 - tz) + (H[o + N] * (1 - tx) + H[o + N + 1] * tx) * tz;
}

// Corner heights from per-cell heights. A corner touching walkable ground takes the walkable
// ground's own height there (walkAt, when the sheet has one) or the mean of the walkable cells round
// it, so the drawn ground meets the floor a body stands on; any other corner takes the mean of its
// cells.
export function cornerHeights(S, cellH, walk, walkAt = null) {
  const N = S + 1, out = new Float32Array(N * N);
  for (let z = 0; z <= S; z++) for (let x = 0; x <= S; x++) {
    let a = 0, na = 0, b = 0, nb = 0;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const cx = x + dx, cz = z + dz;
      if (cx < 0 || cz < 0 || cx >= S || cz >= S) continue;
      const i = cz * S + cx, h = cellH[i];
      b += h; nb++;
      if (walk[i]) { a += h; na++; }
    }
    out[z * N + x] = na ? (walkAt ? walkAt(x, z) : a / na) : b / nb;
  }
  return out;
}

// Distance in metres from every cell centre to the nearest cell of a mask (0 on the mask), by a
// two-pass sweep that carries each cell's nearest mask cell (exact enough for planting and mist).
export function distanceTo(S, mask) {
  const near = new Int32Array(S * S).fill(-1), d = new Float32Array(S * S).fill(Infinity);
  for (let i = 0; i < S * S; i++) if (mask[i]) { near[i] = i; d[i] = 0; }
  const relax = (i, j) => {
    const n = near[j];
    if (n < 0) return;
    const dx = (i % S) - (n % S), dz = ((i / S) | 0) - ((n / S) | 0), e = Math.hypot(dx, dz);
    if (e < d[i]) { d[i] = e; near[i] = n; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const i = z * S + x;
      if (x > 0) relax(i, i - 1);
      if (z > 0) { relax(i, i - S); if (x > 0) relax(i, i - S - 1); if (x < S - 1) relax(i, i - S + 1); }
    }
    for (let z = S - 1; z >= 0; z--) for (let x = S - 1; x >= 0; x--) {
      const i = z * S + x;
      if (x < S - 1) relax(i, i + 1);
      if (z < S - 1) { relax(i, i + S); if (x < S - 1) relax(i, i + S + 1); if (x > 0) relax(i, i + S - 1); }
    }
  }
  return { d, near };
}

// A separable box blur of a per-cell field, in place (radius r cells, clamped at the edges).
export function boxBlur(S, f, r) {
  const tmp = new Float32Array(S * S), k = 2 * r + 1;
  for (let z = 0; z < S; z++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += f[z * S + Math.min(S - 1, Math.max(0, x))];
    for (let x = 0; x < S; x++) {
      tmp[z * S + x] = s / k;
      s += f[z * S + Math.min(S - 1, x + r + 1)] - f[z * S + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < S; x++) {
    let s = 0;
    for (let z = -r; z <= r; z++) s += tmp[Math.min(S - 1, Math.max(0, z)) * S + x];
    for (let z = 0; z < S; z++) {
      f[z * S + x] = s / k;
      s += tmp[Math.min(S - 1, z + r + 1) * S + x] - tmp[Math.max(0, z - r) * S + x];
    }
  }
  return f;
}
