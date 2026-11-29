// Exterior-only adaptations of the MIT building generators listed in assets/CREDITS.md.
// All variation is drawn from a dressing fork. Shell footprints, floors and doors are inputs.
import { MAT, SHAPE, STYLE, SURF, SUB, box, prim } from './emit.js';
import { PLANT, patch } from './planting.js';
const { BOX, CAPSULE, CYL } = SHAPE,
  P = MAT.PLAIN,
  steel = [0.15, 0.17, 0.19],
  stone = [0.24, 0.23, 0.225],
  pipe = [0.08, 0.085, 0.09];
const gold = [0.86, 0.53, 0.26],
  mint = [0.34, 0.82, 0.78];

// Shop bays alternate a narrow pier and a framed vitrine. Shutter, cage and
// awning are separate choices, as in the tenement generator's ground-storey grid.
export function bayDetail(r, put, t, k, width, style, shell, density) {
  if (style === STYLE.DOCK || !r.chance(0.52)) return;
  const span = Math.min(2.8, width - 0.34);
  if (k % 2 === 0) put(BOX, t - width * 0.43, 0.1, 1.28, 0.15, 2.56, 0.2, P, stone, 0, SUB.WALL);
  if (shell) return; // Retain the real panes of enterable street rooms.
  put(BOX, t, 0.12, 2.42, span, 0.13, 0.25, P, steel, 0, SUB.METAL);
  if (density.shutter && r.chance(density.shutter)) {
    const height = r.range(0.48, 1.6);
    put(BOX, t, 0.095, 2.34 - height / 2, span - 0.12, height, 0.14, P, [0.21, 0.23, 0.235], 0, SUB.CORRUGATED);
    put(BOX, t, 0.16, 2.34 - height, span - 0.06, 0.07, 0.08, P, pipe, 0, SUB.METAL);
  } else {
    for (const d of [-1, 1]) put(BOX, t + d * span * 0.48, 0.105, 1.35, 0.07, 2.04, 0.17, P, steel, 0, SUB.METAL);
    put(BOX, t, 0.15, 0.34, span, 0.13, 0.28, P, stone, 0, SUB.TILE);
  }
}

// Three bent glass letters on one board, in the source font's 4 x 6 units.
const tea = [
  [
    [0, 6],
    [4, 6]
  ],
  [
    [2, 6],
    [2, 0]
  ],
  [
    [9, 6],
    [5, 6],
    [5, 0],
    [9, 0]
  ],
  [
    [5, 3],
    [8, 3]
  ],
  [
    [10, 0],
    [10, 4],
    [12, 6],
    [14, 4],
    [14, 0]
  ],
  [
    [10, 2.6],
    [14, 2.6]
  ]
];
export function frontageAccent(w, r, F, put, style, doors, shell) {
  for (const d of doors) {
    if (shell) {
      put(BOX, d.c, 0.5, 2.5, 3.14, 0.14, 1.05, P, steel, 0, SUB.METAL);
      for (const q of [-0.92, 0.92]) put(CYL, d.c + q, 0.74, 2.42, 0.14, 0.035, 0.14, MAT.EMISSIVE, [0.95, 0.82, 0.62], 2.2);
    }
    if (style === STYLE.CORPORATE || style === STYLE.ARCOLOGY) {
      for (const q of [-1.6, 1.6]) put(CYL, d.c + q, 0.19, 1.18, 0.19, 2.36, 0.19, P, stone, 0, SUB.WALL);
    }
  }
  if (style !== STYLE.NEON || F.len < 8 || !r.chance(0.32)) return;
  const [x, z] = F.P(F.mid, 0),
    block = w.blocks[w.blockIndex(x, z)];
  if (block.tubeSign) return;
  const t = F.lo + 2;
  if (doors.some((d) => Math.abs(d.c - t) < 2.6)) return;
  block.tubeSign = true;
  put(BOX, t, 0.27, 2.18, 1.6, 0.76, 0.08, P, pipe, 0, SUB.METAL);
  for (const line of tea)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = line[i - 1],
        [c, d] = line[i],
        direction = F.flip ? -1 : 1;
      put(
        CAPSULE,
        t + direction * ((a + c) / 2 - 7) * 0.092,
        0.331,
        1.91 + (b + d) * 0.046,
        0.082,
        Math.hypot(c - a, d - b) * 0.092 + 0.03,
        0.082,
        MAT.EMISSIVE,
        mint,
        3.3,
        0,
        0,
        0,
        0,
        0,
        -direction * Math.atan2(c - a, d - b)
      );
    }
}

export function wallIvy(put, t, top, r) {
  // Stems stay in the wall plane. At the end of a runner the short branches
  // turn down; pairs of tapered leaves sit just clear of the masonry.
  let y = top;
  for (let i = 0; i < 5; i++) {
    const rise = r.range(-0.17, 0.12),
      next = t + 0.27;
    put(CAPSULE, (t + next) / 2, 0.115, y + rise / 2, 0.046, 0.32, 0.046, P, [0.08, 0.12, 0.055], 0, 0, 0, 0, 0, 0, -Math.atan2(0.27, rise));
    const drop = r.range(0.15, 0.46);
    put(CAPSULE, next, 0.12, y + rise - drop / 2, 0.034, drop, 0.034, P, [0.09, 0.12, 0.06]);
    for (const d of [-1, 1])
      put(
        CAPSULE,
        next + d * 0.065,
        0.15,
        y + rise - drop + (d + 1) * 0.065,
        0.26,
        0.23,
        0.083,
        MAT.FOLIAGE,
        [0.105, 0.21, 0.09],
        0,
        0,
        0,
        0,
        0,
        0,
        d * 0.75
      );
    t = next;
    y += rise;
  }
}

export function upperBays(w, r, foot, h, style, sides, seed, lit, cellW, accent, col) {
  if (h < 11 || !sides.length || style > STYLE.NEON) return;
  const [x0, z0, x1, z1] = foot,
    s = r.pick(sides),
    across = s < 2,
    out = s === 0 || s === 2 ? -1 : 1;
  const face = [z0, z1, x0, x1][s],
    lo = across ? x0 : z0,
    hi = across ? x1 : z1;
  const place = (shape, t, y, o, width, height, depth, mat, ink, em = 0, p0 = 0, p1 = 0, p2 = 0, p3 = 0, turn = 0) =>
    prim(
      w,
      shape,
      across ? t : face + out * o,
      y,
      across ? face + out * o : t,
      width,
      height,
      depth,
      mat,
      ink,
      em,
      p0,
      p1,
      p2,
      p3,
      (across ? 0 : Math.PI / 2) + turn
    );
  const pods = style === STYLE.NEON && r.chance(0.19);
  for (let k = 1; k < Math.min(6, h / 3.3 - 1); k++) {
    const t = lo + (hi - lo) * (k % 2 ? 0.32 : 0.68),
      y = k * 3.3 + 1.4,
      depth = r.range(0.48, 0.94);
    if (pods) {
      place(CAPSULE, t, y, 0.35, 5.0, 2.48, 3.6, P, stone, 0, SUB.WALL);
      place(SHAPE.SPHERE, t, y, 1.17, 1.21, 1.18, 0.16, MAT.ENAMEL, [0.43, 0.49, 0.47]);
      place(SHAPE.SPHERE, t, y, 1.24, 0.99, 0.95, 0.12, MAT.GLOSS, [0.045, 0.105, 0.12], 0, 1);
    } else {
      place(BOX, t, y, 0.14, Math.min(cellW * 1.55, (hi - lo) * 0.46), 2.42, depth * 2, MAT.FACADE, col, 1, seed, lit, cellW, accent);
      if (r.chance(style === STYLE.NEON ? 0.38 : 0.26)) place(BOX, t, y - 0.34, depth + 0.17, cellW * 1.28, 1.05, 0.07, P, pipe, 0, SUB.BARS);
      if (r.chance(0.36)) place(BOX, t, y + 1.22, depth * 0.55, cellW * 1.62, 0.12, depth + 1, P, steel, 0, SUB.METAL);
    }
  }
  // A corner oriel and parapet on an old-town corner lot.
  const corner = sides.find((side) => side < 2 !== across);
  if (style === STYLE.OLDTOWN && corner !== undefined) {
    const end = corner === 0 || corner === 2 ? lo + 0.85 : hi - 0.85;
    place(CYL, end, (h * 0.925 + 3.3) / 2, 0.05, 2.1, h * 0.925 - 3.3, 2.1, MAT.FACADE, col, 1, seed, lit, cellW, accent);
    place(CYL, end, h * 0.925 + 0.24, 0.05, 2.24, 0.48, 2.24, P, stone, 0, SUB.WALL);
  }
}

export function dormers(w, x, z, width, depth, y, rise) {
  const longX = width >= depth,
    yaw = longX ? 0 : Math.PI / 2;
  for (const f of [-0.25, 0.25]) {
    const dx = longX ? width * f : width * 0.32,
      dz = longX ? depth * 0.32 : depth * f;
    prim(w, BOX, x + dx, y + rise * 0.56, z + dz, 1.75, rise * 0.52, 1.6, P, stone, 0, SUB.WALL, 0, 0, 0, yaw);
    prim(w, BOX, x + dx, y + rise * 0.84, z + dz, 2, 0.15, 1.86, P, pipe, 0, SUB.ROOFTILE, 0, 0, 0, yaw);
    prim(
      w,
      BOX,
      x + dx + (longX ? 0 : 0.82),
      y + rise * 0.59,
      z + dz + (longX ? 0.82 : 0),
      1.14,
      rise * 0.28,
      0.06,
      MAT.GLOSS,
      [0.08, 0.12, 0.14],
      0,
      1,
      0,
      0,
      0,
      yaw
    );
  }
  box(w, x, y + 0.23, z, width + 0.4, 0.46, depth + 0.4, P, pipe, 0, SUB.ROOFTILE);
}

export function crown(w, r, x0, z0, x1, z1, h, base, col, seed, lit, cellW, accent) {
  if (h < 34) return;
  const x = (x0 + x1) / 2,
    z = (z0 + z1) / 2,
    bw = x1 - x0,
    bd = z1 - z0,
    style = r.int(4),
    ink = style % 2 ? mint : gold;
  const mass = (cx, cy, cz, sx, sy, sz) => box(w, cx, cy, cz, sx, sy, sz, MAT.FACADE, col, 1, seed, lit, cellW, accent);
  const ledges = w.curStyle === STYLE.CORPORATE || w.curStyle === STYLE.ARCOLOGY;
  for (let y = base + 9.9; ledges && y < h - 1; y += 13.2) {
    box(w, x, y, z, bw + 0.3, 0.23, bd + 0.3, P, steel, 0, SUB.METAL);
    box(w, x, y + 0.15, z1 + 0.13, bw - 0.4, 0.09, 0.06, MAT.EMISSIVE, ink, 1.45);
  }
  if (style === 0) {
    // Stepped mechanical penthouse with a lantern cap.
    mass(x, h + 1.7, z, bw * 0.65, 3.4, bd * 0.64);
    mass(x, h + 4.25, z, bw * 0.48, 1.7, bd * 0.47);
    box(w, x, h + 5.16, z, bw * 0.5, 0.13, bd * 0.49, MAT.EMISSIVE, ink, 1.6);
  } else if (style === 1) {
    // Bundled shafts with unequal roof lines.
    for (const [a, b, k] of [
      [-0.23, -0.18, 4],
      [0.2, -0.16, 7],
      [0.16, 0.2, 3]
    ])
      mass(x + a * bw, h + k / 2, z + b * bd, bw * 0.35, k, bd * 0.36);
  } else if (style === 2) {
    // A split slab leaves sky visible through the slot.
    for (const side of [-1, 1]) mass(x + side * bw * 0.22, h + 2.8, z, bw * 0.16, 5.6, bd * 0.53);
    box(w, x, h + 5.85, z, bw * 0.6, 0.5, bd * 0.53, P, steel, 0, SUB.METAL);
  } else {
    // Vertical fins support the halo at the top of a setback.
    const toe = Math.max(base, 3.3);
    for (const d of [-0.38, 0.38]) {
      box(w, x + bw * d, (h + toe) / 2 + 1, z1, 0.43, h - toe + 2, 0.65, P, steel, 0, SUB.METAL);
      box(w, x + bw * d, (h + toe) / 2 + 1, z1 + 0.34, 0.1, h - toe + 2, 0.04, MAT.EMISSIVE, ink, 1.65);
    }
    for (const side of [-1, 1]) {
      box(w, x, h + 2, z + side * bd * 0.48, bw * 0.78, 0.18, 0.16, MAT.EMISSIVE, ink, 2);
      box(w, x + side * bw * 0.38, h + 2, z, 0.16, 0.18, bd * 0.96, MAT.EMISSIVE, ink, 2);
    }
  }
  if (base > 0 && bw > 8 && bd > 8) {
    box(w, x, base + 0.19, z0 - 0.7, 3.2, 0.38, 0.85, P, stone, 0, SUB.PLANTER);
    patch(w, PLANT.SHRUB, x, base + 0.38, z0 - 0.7, 2.2, 0.75, seed, 0.92, 0.65);
  }
}

// Link only parallel, overlapping faces of solid shells. Sealed glazing identifies
// an overhead service passage; there is no floor stamp, door, or traversal edge.
export function overheadPassages(w, r) {
  const shells = r.shuffle(w.buildings.filter((b) => b.kind === 'shell' && b.h >= 20)),
    used = new Set();
  for (const a of shells) {
    if (used.has(a)) continue;
    for (const b of shells) {
      if (a === b || used.has(b)) continue;
      let linked = false;
      for (const axis of [0, 1]) {
        const other = 1 - axis,
          A = a.foot,
          B = b.foot,
          gap = B[axis] - A[axis + 2];
        // A tall, wide podium may step in up to five metres at this height.
        const inset = (f, h) => (h > 26 && Math.min(f[2] - f[0], f[3] - f[1]) > 18 ? 5.2 : 0.2);
        const da = inset(A, a.h),
          db = inset(B, b.h);
        const lo = Math.max(A[other] + da, B[other] + db),
          hi = Math.min(A[other + 2] - da, B[other + 2] - db);
        if (gap < 4 || gap > 24 || hi - lo < 3.2) continue;
        const mid = (lo + hi) / 2,
          start = A[axis + 2],
          y = Math.min(r.pick([16.5, 19.8]), Math.min(a.h, b.h) - 3.3);
        const at = (t) => (axis ? [mid, t] : [t, mid]);
        let clear = true;
        for (let t = start + 0.5; t < B[axis]; t++) {
          const [x, z] = at(t);
          if (w.cell(x, z) === 1 || w.surf(x, z) === SURF.WATER || Math.abs(z - w.net.railZ) < 6) clear = false;
        }
        if (!clear) continue;
        const [x, z] = at(start + (gap + db - da) / 2),
          length = gap + da + db;
        const slab = (cy, thick, width, mat, color, sub) => box(w, x, cy, z, axis ? width : length, thick, axis ? length : width, mat, color, 0, sub);
        slab(y, 0.23, 2.35, P, steel, SUB.METAL);
        slab(y + 1.2, 2.2, 2.14, MAT.GLOSS, [0.06, 0.11, 0.13], 1);
        slab(y + 2.38, 0.2, 2.35, P, steel, SUB.METAL);
        for (let d = -gap / 2; d <= gap / 2; d += 3)
          box(w, x + (axis ? 0 : d), y + 1.2, z + (axis ? d : 0), axis ? 2.2 : 0.09, 2.3, axis ? 0.09 : 2.2, P, steel, 0, SUB.METAL);
        used.add(a);
        used.add(b);
        linked = true;
        break;
      }
      if (linked) break;
    }
  }
}
