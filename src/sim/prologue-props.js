// The prologue's set pieces (DESIGN.md 7.6, 2.3, 2.10 decision 5; ALLOC PR-F4): the wrecks, the
// fallen tree, the trail posts, the remains, the pad's paint and the fire-lookout frame, in the
// game's flat-shaded vocabulary of boxes, cylinders and spheres (src/sim/emit.js), as the survey
// vessel in src/sim/districts.js is built. Pure data: no DOM, no GPU.
//
// What never changes is written into the sheet's static instances here (dressSetPieces). What a
// prologue event changes (the case and its strobe, the signal point, the boulder and its seven
// pieces, the tail's fin, the teammates, the helicopter) is drawn each frame by
// src/render/prologue-props.js from the part lists and poses below, so the drawing and the tests
// read the same numbers.
//
// Every piece is laid out round an H1 anchor (w.prologueData, src/sim/prologue-world.js) and
// stands on the drawn ground (terrainAt) where that ground is not a flat. No anchor moves.
//
// Two sim helpers sit beside the H5 helpers of prologue-world.js: blowWreck(raid) is the third
// rescue's blast (the 'wreck' event and its explosion on one frame), and BOULDER_BLAST is the
// explosion breakBoulder emits with its 'boulder' event.

import { MAT, SHAPE, SUB } from './emit.js';
import { terrainAt } from './terrain.js';

const { BOX, SPHERE, CYL } = SHAPE;
const P = MAT.PLAIN, E = MAT.EMISSIVE, GLOSS = MAT.GLOSS;

// ---- Colour (7.5): cold is the forest, warm is the wreckage, cyan is Command, green is the way
// out, magenta is them. ----
export const COL = {
  hull: [0.15, 0.165, 0.18], hull2: [0.12, 0.13, 0.145], scorch: [0.055, 0.05, 0.048], rib: [0.22, 0.23, 0.24], deck: [0.09, 0.095, 0.1],
  bark: [0.19, 0.15, 0.11], splinter: [0.46, 0.38, 0.27], stone: [[0.2, 0.2, 0.2], [0.17, 0.175, 0.18], [0.23, 0.22, 0.21]], boulder: [[0.15, 0.15, 0.155], [0.13, 0.13, 0.135], [0.17, 0.165, 0.16]],
  case: [0.14, 0.27, 0.32], stencil: [0.62, 0.66, 0.64], steel: [0.13, 0.14, 0.155], timber: [0.24, 0.19, 0.14], band: [0.82, 0.86, 0.88],
  paint: [0.44, 0.44, 0.41], mark: [0.66, 0.62, 0.52], webbing: [0.09, 0.09, 0.08], buckle: [0.42, 0.42, 0.4], armour: [0.19, 0.22, 0.26], visor: [0.053, 0.095, 0.115],
  rifle: [0.06, 0.065, 0.07], seat: [0.16, 0.17, 0.2], ember: [1.0, 0.42, 0.12], gapLight: [0.72, 0.84, 0.9],
  cyan: [0.45, 0.9, 1.0], signal: [0.72, 0.95, 1.0], amber: [1.0, 0.62, 0.16], fire: [1.0, 0.52, 0.18], green: [0.2, 1.0, 0.45], flood: [0.86, 0.92, 1.0],
};

// ---- Quaternions [x, y, z, w], as the instance data carries them ----
export const Q0 = [0, 0, 0, 1];
export const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
export function qRot(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}
// Yaw about Y, then pitch about local X, then roll about local Z (the order of emit.js primR).
export const qYPR = (yaw = 0, pitch = 0, roll = 0) => qMul(qMul(qAxis(0, 1, 0, yaw), qAxis(1, 0, 0, pitch)), qAxis(0, 0, 1, roll));
// The rotation taking +Y to the unit direction d.
export function qFromY(d) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1, x = d[0] / l, y = d[1] / l, z = d[2] / l;
  if (y < -0.99999) return [1, 0, 0, 0];
  const ax = z, az = -x, al = Math.hypot(ax, az);
  if (al < 1e-9) return Q0;
  return qAxis(ax / al, 0, az / al, Math.acos(Math.max(-1, Math.min(1, y))));
}
const ALONG_X = qAxis(0, 0, 1, -Math.PI / 2), ALONG_Z = qAxis(1, 0, 0, Math.PI / 2);

// ---- Parts: { s: shape, p: [x, y, z], k: [sx, sy, sz], q, m: material, c: colour, e: emission, u: sub } ----
export const part = (s, p, k, c, o = {}) => ({ s, p, k, q: o.q || Q0, m: o.m ?? P, c, e: o.e || 0, u: o.u ?? SUB.METAL });
// A cylinder (or another shape stretched along Y) from a to b.
export function rod(a, b, r, c, o = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]);
  return part(o.s ?? CYL, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [r * 2, l, r * 2], c, { ...o, q: qFromY(d) });
}
// Place parts at a pose { x, y, z, q } through a sink (shape, x, y, z, sx, sy, sz, q, mat, col, emis, sub).
export function place(sink, parts, pose) {
  const q = pose.q || Q0;
  for (const t of parts) {
    const v = qRot(q, t.p);
    sink(t.s, pose.x + v[0], pose.y + v[1], pose.z + v[2], t.k[0], t.k[1], t.k[2], qMul(q, t.q), t.m, t.c, t.e, t.u);
  }
}
// The sheet's static instances, with the cut-away flag (+16) every static carries (emit.js prim).
export const staticSink = (w) => (s, x, y, z, sx, sy, sz, q, m, c, e, u) =>
  w.build[s][w.blockIndex(x, z)].push(x, y, z, m + 16, sx, sy, sz, e, q[0], q[1], q[2], q[3], c[0], c[1], c[2], 1, u, 0, 0, 0);

const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---- A torn fuselage tube along local X: plates round the axis, each its own length so the ends
// are ragged, a frame rib near each end and a few skin petals bent out where it tore. o.gap(theta)
// lists the [x0, x1] spans a plate at angle theta leaves open (a hatch). theta runs from +Y toward
// +Z, so -PI/2 is the north side of a tube lying east-west. ----
export function tube(rng, o) {
  const { len, r, n = 14, thick = 0.07, col = COL.hull, jag = 0.8, ends = 3 } = o, out = [], half = len / 2, wid = (2 * Math.PI * r / n) * 1.07;
  for (let k = 0; k < n; k++) {
    const th = ((2 * k + 1) * Math.PI) / n, q = qAxis(1, 0, 0, th), y = (r - thick / 2) * Math.cos(th), z = (r - thick / 2) * Math.sin(th);
    let x0 = -half + rng.float() * jag * (ends & 1 ? 1 : 0.15), x1 = half - rng.float() * jag * (ends & 2 ? 1 : 0.15);
    const spans = [];
    let from = x0;
    for (const [g0, g1] of (o.gap ? o.gap(th) : []).sort((a, b) => a[0] - b[0])) { if (g0 > from) spans.push([from, Math.min(g0, x1)]); from = Math.max(from, g1); }
    if (from < x1) spans.push([from, x1]);
    const c = rng.float() < 0.25 ? COL.scorch : rng.float() < 0.5 ? col : mix(col, COL.hull2, 0.6);
    for (const [a, b] of spans) if (b - a > 0.05) out.push(part(BOX, [(a + b) / 2, y, z], [b - a, thick, wid], c, { q }));
  }
  for (const end of [-1, 1]) {
    const x = end * (half - jag - 0.25);
    for (let k = 0; k < n; k += 1) {
      const th = ((2 * k + 1) * Math.PI) / n;
      if (o.gap && o.gap(th).some(([g0, g1]) => x > g0 && x < g1)) continue;
      out.push(part(BOX, [x, (r - 0.16) * Math.cos(th), (r - 0.16) * Math.sin(th)], [0.12, 0.16, wid], COL.rib, { q: qAxis(1, 0, 0, th) }));
    }
    if (!(ends & (end < 0 ? 1 : 2))) continue;
    for (let k = 0; k < 4; k++) {
      const th = rng.float() * Math.PI * 2, bend = end * (0.35 + rng.float() * 0.5), l = 0.6 + rng.float() * 0.6;
      const q = qMul(qAxis(1, 0, 0, th), qAxis(0, 0, 1, bend));
      out.push(part(BOX, [end * (half + l * 0.3), (r + 0.1) * Math.cos(th), (r + 0.1) * Math.sin(th)], [l, 0.05, 0.5 + rng.float() * 0.4], COL.scorch, { q }));
    }
  }
  return out;
}

// The Dawn Squad mark: a half disc over a bar, flat paint, centred at c on a face whose outward
// normal is -Z of the frame it is placed in (size: the disc's radius).
export function squadMark(c, size = 0.4, col = COL.mark) {
  const out = [], n = 8, w = (2 * size) / n;
  for (let i = 0; i < n; i++) {
    const x = -size + (i + 0.5) * w, h = Math.sqrt(Math.max(0, size * size - x * x));
    out.push(part(BOX, [c[0] + x, c[1] + h / 2, c[2]], [w * 1.02, h, 0.012], col));
  }
  out.push(part(BOX, [c[0], c[1] - 0.06 - size * 0.18, c[2]], [size * 2, size * 0.3, 0.012], col));
  return out;
}

// ---- The armory section (7.6): a fuselage tube 3.6 m across and 11 m long, torn open at both ends,
// lying tilted in the hollow under the hole in the canopy, its side hatch open to the north.
// Weapon racks along the south wall, spilled cases, one working cyan work light, the mark. ----
export const ARMORY_TUBE = { len: 11, r: 1.8, n: 18, lift: 1.5, roll: 0.2, sink: 0.045, hatch: [-1, 1], light: [2.5, 1.35, 0.25] };
export function armoryParts(rng) {
  const A = ARMORY_TUBE, out = tube(rng, { len: A.len, r: A.r, n: A.n, gap: (th) => {
    const a = Math.atan2(Math.sin(th), Math.cos(th));
    return Math.abs(a + Math.PI / 2) < 0.62 ? [A.hatch] : [];
  } });
  const deckY = -1.45;
  out.push(part(BOX, [0, deckY, 0], [A.len - 1.2, 0.06, 2.1], COL.deck));
  // The hatch's door, swung out on its east hinge, and its frame.
  const hinge = [A.hatch[1], -0.15, -A.r - 0.03], open = -1.9;
  out.push(part(BOX, [hinge[0] - Math.cos(open), hinge[1], hinge[2] + Math.sin(open)], [2.0, 2.3, 0.06], COL.hull, { q: qAxis(0, 1, 0, open) }));
  for (const x of A.hatch) out.push(part(BOX, [x, -0.2, -A.r + 0.02], [0.12, 2.5, 0.14], COL.rib));
  out.push(part(BOX, [0, 1.05, -A.r + 0.22], [2.2, 0.12, 0.16], COL.rib));
  // Weapon racks on the south wall: a back plate, two rails and the rifles still in them.
  for (const [x, full] of [[-3.4, 5], [-0.6, 3], [2.4, 4]]) {
    out.push(part(BOX, [x, -0.45, 1.36], [2.2, 1.5, 0.05], COL.steel));
    for (const y of [-0.95, 0.05]) out.push(part(BOX, [x, y, 1.27], [2.2, 0.06, 0.14], COL.rib));
    for (let i = 0; i < full; i++) out.push(part(BOX, [x - 0.8 + i * 0.4, -0.45, 1.22], [0.07, 1.05, 0.14], COL.rifle, { q: qAxis(0, 0, 1, (rng.float() - 0.5) * 0.12) }));
  }
  // Rifles and cases spilled on the deck and out of the torn ends.
  for (let i = 0; i < 4; i++) out.push(part(BOX, [-4 + i * 2.3 + rng.float(), deckY + 0.06, 0.3 + rng.float() * 0.6], [1.05, 0.07, 0.14], COL.rifle, { q: qAxis(0, 1, 0, (rng.float() - 0.5) * 0.9) }));
  for (const [x, y, z] of [[-2.2, deckY + 0.2, -0.3], [0.9, deckY + 0.2, 0.55], [3.6, deckY + 0.2, -0.2], [-6.4, -1.32, 0.4], [6.3, -1.3, -0.5], [-5.9, -1.3, -0.9]]) {
    const q = qYPR(rng.float() * 3, (rng.float() - 0.5) * 0.3, rng.float() < 0.4 ? 1.57 : 0);
    out.push(part(BOX, [x, y, z], [0.62, 0.32, 0.42], COL.case, { q }));
    out.push(part(BOX, [x, y, z], [0.64, 0.05, 0.44], COL.rib, { q }));
  }
  // The work light under the roof (its point light is drawn with the frame's lights).
  out.push(part(BOX, A.light, [0.55, 0.08, 0.24], COL.cyan, { m: E, e: 4 }));
  out.push(part(BOX, [A.light[0], A.light[1] + 0.07, A.light[2]], [0.62, 0.06, 0.3], COL.steel));
  // The Dawn Squad mark on the hull west of the hatch, facing north.
  out.push(...squadMark([-3.2, -0.05, -A.r - 0.012], 0.42));
  return out;
}
export function armoryPose(D) { return { x: D.armory.x, y: D.armory.y + ARMORY_TUBE.lift, z: D.armory.z, q: qMul(qAxis(0, 0, 1, ARMORY_TUBE.sink), qAxis(1, 0, 0, ARMORY_TUBE.roll)) }; }

// ---- The tail section (7.6): the cone, the fin (5 m tall) and one engine, on the clearing's
// north-east rim, laid out round the wreck anchor as PR-F1's cells hold it (the cone over
// x +1..+6, z -3..0; the engine over x -4..-1, z +1..+3). The fin is drawn by the renderer
// because it folds at the third rescue. ----
export const TAIL_SECTION = { axisZ: -1.5, cone: [[1.0, 2.6, 1.45], [2.6, 4.0, 1.15], [4.0, 5.2, 0.85], [5.2, 6.0, 0.55]], axisY: [1.4, 1.75],
  hinge: [4.25, 2.3, -1.5], finTop: 5.0, engine: [-2.5, 0.75, 2.0], fires: [[1.2, 1.6, -1.5], [-2.5, 1.4, 2.0], [-0.4, 0.5, 0.3]] };
export function tailParts(rng) {
  const T = TAIL_SECTION, out = [], ay = (x) => T.axisY[0] + (T.axisY[1] - T.axisY[0]) * (x - 1) / 5;
  for (const [x0, x1, r] of T.cone) out.push(rod([x0, ay(x0), T.axisZ], [x1, ay(x1), T.axisZ], r, rng.float() < 0.4 ? COL.scorch : COL.hull));
  out.push(part(SPHERE, [6.0, ay(6), T.axisZ], [1.1, 1.1, 1.1], COL.hull));
  for (let k = 0; k < 6; k++) {
    const th = (k / 6) * Math.PI * 2 + rng.float() * 0.5;
    out.push(part(BOX, [0.85, ay(1) + 1.35 * Math.cos(th), T.axisZ + 1.35 * Math.sin(th)], [0.9, 0.05, 0.7], COL.scorch, { q: qMul(qAxis(1, 0, 0, th), qAxis(0, 0, 1, -0.5 - rng.float() * 0.4)) }));
  }
  // The engine: nacelle, intake, the propeller's bent blades and the torn pylon.
  const [ex, ey, ez] = T.engine;
  out.push(rod([ex - 1.5, ey, ez], [ex + 1.5, ey, ez], 0.72, COL.hull2));
  out.push(rod([ex - 1.62, ey, ez], [ex - 1.45, ey, ez], 0.78, COL.rib));
  out.push(part(SPHERE, [ex - 1.75, ey, ez], [0.5, 0.5, 0.5], COL.steel));
  for (let k = 0; k < 4; k++) {
    const a = k * 1.571 + 0.4, bend = 0.4 + rng.float() * 0.6;
    out.push(part(BOX, [ex - 1.8, ey + Math.cos(a) * 0.8, ez + Math.sin(a) * 0.8], [0.1, 1.5, 0.28], COL.steel, { q: qMul(qAxis(1, 0, 0, a), qAxis(0, 0, 1, bend)) }));
  }
  out.push(part(BOX, [ex + 0.2, ey + 0.85, ez], [1.6, 0.5, 0.25], COL.scorch, { q: qAxis(0, 0, 1, 0.2) }));
  // Skin torn off and thrown on the ground the section gouged.
  for (let k = 0; k < 6; k++) out.push(part(BOX, [-1.5 + rng.float() * 4, 0.05, 1.2 + rng.float() * 2.2], [0.6 + rng.float() * 0.8, 0.04, 0.4 + rng.float() * 0.5], COL.scorch, { q: qYPR(rng.float() * 3, (rng.float() - 0.5) * 0.2, (rng.float() - 0.5) * 0.2) }));
  return out;
}
// The fin and its T-tail, in a frame at the fin's root hinge (x along the fuselage). fold: 0
// standing, 1 folded down to the north; char: 0 to 1 how burnt.
export function finParts(char = 0) {
  const c = mix(COL.hull, COL.scorch, char), out = [], h = TAIL_SECTION.finTop - TAIL_SECTION.hinge[1];
  const sweep = qAxis(0, 0, 1, -0.22);
  out.push(part(BOX, qRot(sweep, [0, h / 2, 0]), [2.5, h, 0.22], c, { q: sweep }));
  out.push(part(CYL, qRot(sweep, [-1.25, h / 2, 0]), [0.24, h, 0.24], c, { q: sweep }));
  out.push(part(BOX, qRot(sweep, [0.35, h - 0.05, 0]), [1.3, 0.14, 4.4], c, { q: sweep }));
  out.push(part(SPHERE, qRot(sweep, [0.2, h + 0.08, 0]), [0.16, 0.16, 0.16], [0.25, 0.05, 0.04], { m: GLOSS }));
  return out;
}
export const FIN_FOLD = { angle: 1.45, time: 0.9 };
export function finPose(D, fold) {
  const [hx, hy, hz] = TAIL_SECTION.hinge, a = FIN_FOLD.angle * fold;
  return { x: D.wreck.x + hx, y: D.wreck.y + hy, z: D.wreck.z + hz, q: qAxis(1, 0, 0, -a) };
}

// ---- The west and east cabin sections (7.6): two tubes in open ground, burning, seats thrown
// clear. Never reached. Their fires and lights are the renderer's. ----
export const CABIN = { len: 9, r: 1.7, yaw: { west: 0.32, east: -0.46 }, roll: { west: 0.2, east: -0.28 }, fires: [[-3.2, 0.2, 0], [2.6, 0.4, 0.2]] };
export function cabinParts(rng) {
  const C = CABIN, out = tube(rng, { len: C.len, r: C.r, n: 16, jag: 1.1 });
  out.push(part(BOX, [0, -1.25, 0], [C.len - 1.5, 0.06, 2.4], COL.deck));
  // Windows lit from inside by the fire.
  for (const side of [-1, 1]) for (let x = -3.4; x <= 3.4; x += 0.85) out.push(part(BOX, [x, 0.35, side * (C.r + 0.005)], [0.34, 0.42, 0.02], COL.ember, { m: E, e: 1.2 + hash(x, side) * 1.2 }));
  // Seats still bolted in a row inside, and a ring of rubble.
  for (let x = -2.6; x <= 2.6; x += 1.3) out.push(...seatParts([x, -1.2, 0.5], Q0));
  return out;
}
export function seatParts(p, q) {
  const at = (v) => { const r = qRot(q, v); return [p[0] + r[0], p[1] + r[1], p[2] + r[2]]; };
  return [
    part(BOX, at([0, 0.45, 0]), [0.5, 0.12, 0.5], COL.seat, { q, u: SUB.FABRIC }),
    part(BOX, at([0, 0.8, 0.22]), [0.5, 0.62, 0.1], COL.seat, { q, u: SUB.FABRIC }),
    part(BOX, at([0, 0.2, 0]), [0.06, 0.42, 0.4], COL.steel, { q }),
  ];
}
export function cabinPose(w, c, side) {
  return { x: c.x, y: terrainAt(w, c.x, c.z) + CABIN.r - 0.45, z: c.z, q: qMul(qAxis(0, 1, 0, CABIN.yaw[side]), qAxis(1, 0, 0, CABIN.roll[side])) };
}

// ---- The fallen tree (7.6): a trunk 0.8 m thick and 11 m long across the trail, its east end
// propped on the rock, the gap beneath at x 150 1.4 m wide and 1.1 m high. Stones close the space
// under the trunk on both sides of the gap; branch stubs close its top so it does not read as
// something to climb; a faint pale light lines the gap's edges (the affordance of 2.5). ----
export const TRUNK = { r: 0.4, len: 11, rise: 0.025 };
export function trunkBottom(T, x) { return T.y + T.gap.h + (x - T.x) * TRUNK.rise; }
export function trunkParts(T, rng) {
  const out = [], x0 = T.x - TRUNK.len / 2, x1 = T.x + TRUNK.len / 2, cy = (x) => trunkBottom(T, x) + TRUNK.r;
  out.push(part(CYL, [T.x, cy(T.x), T.z], [TRUNK.r * 2, TRUNK.len, TRUNK.r * 2], COL.bark, { q: qMul(qAxis(0, 0, 1, Math.atan(TRUNK.rise)), ALONG_X), u: SUB.BARK }));
  // The snapped west end: pale splinters.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    out.push(part(BOX, [x0 - 0.2, cy(x0) + Math.cos(a) * 0.25, T.z + Math.sin(a) * 0.25], [0.7 + rng.float() * 0.5, 0.06, 0.09], COL.splinter, { q: qYPR((rng.float() - 0.5) * 0.4, 0, (rng.float() - 0.5) * 0.5), u: SUB.TIMBER }));
  }
  // Branch stubs along the top, leaning up and out.
  for (let i = 0; i < 9; i++) {
    const x = x0 + 0.7 + i * 1.2 + rng.float() * 0.4, side = i % 2 ? 1 : -1, len = 0.6 + rng.float() * 0.8, r = 0.06 + rng.float() * 0.05;
    const top = [x + (rng.float() - 0.5) * 0.4, cy(x) + 0.3 + len * 0.85, T.z + side * len * 0.5];
    out.push(rod([x, cy(x) + 0.25, T.z + side * 0.1], top, r, COL.bark, { u: SUB.BARK }));
    if (i % 3 === 1) out.push(rod(top, [top[0] + 0.3, top[1] + 0.35, top[2] + side * 0.35], r * 0.6, COL.bark, { u: SUB.BARK }));
  }
  // Stones under the trunk either side of the gap, their faces square and flush with the gap's
  // edges (the gap's cells are walkable for a roll), with rubble turned every way outside them.
  const g = T.gap, sh0 = 147, sh1 = 153;
  for (const [a, b] of [[sh0, g.x0], [g.x1, sh1]]) {
    const top = Math.min(trunkBottom(T, a), trunkBottom(T, b)) - T.y - 0.03;
    out.push(part(BOX, [(a + b) / 2, T.y + (top - 0.3) / 2, T.z], [b - a, top + 0.3, 0.8], COL.stone[1], { u: SUB.STONE }));
    out.push(part(BOX, [(a + b) / 2 + (a < T.x ? -0.3 : 0.3), T.y + 0.25, T.z - 0.55], [b - a - 0.6, 0.6, 0.5], COL.stone[2], { q: qAxis(1, 0, 0, -0.2), u: SUB.STONE }));
    out.push(part(BOX, [(a + b) / 2 + (a < T.x ? -0.2 : 0.2), T.y + 0.2, T.z + 0.55], [b - a - 0.8, 0.5, 0.45], COL.stone[0], { q: qAxis(1, 0, 0, 0.25), u: SUB.STONE }));
    // The faint pale line down each edge of the gap, on the stone face that frames it.
    const ex = a < T.x ? g.x0 + 0.006 : g.x1 - 0.006;
    out.push(part(BOX, [ex, T.y + 0.55, T.z - 0.36], [0.012, 1.0, 0.06], COL.gapLight, { m: E, e: 0.7 }));
    out.push(part(BOX, [ex, T.y + 0.55, T.z + 0.36], [0.012, 1.0, 0.06], COL.gapLight, { m: E, e: 0.7 }));
  }
  // And along the trunk's lower edges over the gap.
  for (const dz of [-0.31, 0.31]) out.push(part(BOX, [T.x, trunkBottom(T, T.x) + 0.12, T.z + dz], [g.w, 0.03, 0.03], COL.gapLight, { m: E, e: 0.7 }));
  return out;
}

// ---- The wing panel (7.6): a 6 m slab of wing, burning low, lying against the fallen tree it
// brought down: in the strip of rock west of the trail, its north end up against the trunk's west
// end, its south end on the ground. It stands clear of the trail's cells (x 147 and east). ----
export const WING = { x: 145.5, z0: 197.6, z1: 203.6, chord: 2.2, thick: 0.28, roll: -0.5 };
export function wingPose(w, T) {
  const ys = terrainAt(w, WING.x, WING.z1 - 0.3) + 0.12, yn = trunkBottom(T, WING.x + 0.6) + 0.4;
  const pitch = Math.atan2(yn - ys, WING.z1 - WING.z0);
  return { x: WING.x, y: (ys + yn) / 2 + WING.thick / 2, z: (WING.z0 + WING.z1) / 2, q: qMul(qAxis(1, 0, 0, pitch), qAxis(0, 0, 1, WING.roll)) };
}
export function wingParts(rng) {
  const L = WING.z1 - WING.z0, out = [];
  out.push(part(BOX, [0, 0, 0], [WING.chord, WING.thick, L], COL.hull, { u: SUB.METAL }));
  out.push(part(CYL, [-WING.chord / 2, 0, 0], [WING.thick * 1.1, L, WING.thick * 1.1], COL.hull, { q: ALONG_Z }));
  out.push(part(BOX, [WING.chord / 2 + 0.25, -0.04, 0.4], [0.55, 0.08, L - 1.6], COL.hull2, { q: qAxis(0, 0, 1, 0.18) }));
  for (let k = 0; k < 5; k++) out.push(part(BOX, [-0.8 + k * 0.4, 0.02, L / 2 + 0.25 + rng.float() * 0.3], [0.06, WING.thick * 0.8, 0.6 + rng.float() * 0.4], COL.rib));
  for (let k = 0; k < 4; k++) out.push(part(BOX, [-0.6 + rng.float() * 1.2, WING.thick / 2 + 0.01, -L / 2 + 0.8 + k * 1.4], [0.5 + rng.float() * 0.6, 0.02, 0.6 + rng.float() * 0.8], COL.scorch));
  out.push(part(SPHERE, [0, 0, -L / 2 - 0.1], [0.2, 0.14, 0.24], [0.3, 0.05, 0.04], { m: GLOSS }));
  return out;
}
export const WING_FIRES = [[-0.2, 0.25, 1.8], [0.4, 0.2, -0.6], [-0.5, 0.2, -2.2]];

// ---- The trail posts (7.6, 7.11): waist high, timber, a reflective band near the top. The
// waypoint rings stand round them; the cells stay walkable (statics never block a step). ----
export const POST = { h: 1.15, r: 0.075, band: [0.88, 1.0] };
export function postParts() {
  return [
    part(CYL, [0, POST.h / 2, 0], [POST.r * 2, POST.h, POST.r * 2], COL.timber, { u: SUB.TIMBER }),
    part(CYL, [0, POST.h + 0.02, 0], [POST.r * 2 + 0.02, 0.04, POST.r * 2 + 0.02], COL.steel),
    part(CYL, [0, (POST.band[0] + POST.band[1]) / 2, 0], [POST.r * 2 + 0.012, POST.band[1] - POST.band[0], POST.r * 2 + 0.012], COL.band, { m: E, e: 0.32 }),
  ];
}

// ---- The remains (2.10 decision 5): an empty harness and a helmet. Nothing else. ----
export function remainsParts(rng) {
  const out = [], a = rng.float() * Math.PI;
  for (const s of [-1, 1]) out.push(part(BOX, [s * 0.12, 0.012, 0], [0.07, 0.015, 0.62], COL.webbing, { q: qAxis(0, 1, 0, a + s * 0.22), u: SUB.FABRIC }));
  out.push(part(BOX, [0, 0.014, 0.2], [0.52, 0.016, 0.075], COL.webbing, { q: qAxis(0, 1, 0, a + 0.1), u: SUB.FABRIC }));
  out.push(part(BOX, [0.02, 0.022, 0.2], [0.08, 0.02, 0.06], COL.buckle, { q: qAxis(0, 1, 0, a) }));
  out.push(part(BOX, [0.3, 0.01, -0.25], [0.06, 0.012, 0.5], COL.webbing, { q: qAxis(0, 1, 0, a + 1.1), u: SUB.FABRIC }));
  const hq = qYPR(rng.float() * 6, 1.25, 0.3);
  out.push(part(SPHERE, [0.55, 0.13, 0.45], [0.27, 0.22, 0.3], COL.armour, { q: hq, u: 6 }));
  const v = qRot(hq, [0, -0.01, 0.12]);
  out.push(part(SPHERE, [0.55 + v[0], 0.13 + v[1], 0.45 + v[2]], [0.21, 0.08, 0.1], COL.visor, { q: hq, m: GLOSS }));
  return out;
}

// ---- The fire-watch pad (7.6): the faded ring and H painted on the concrete, and beside it the
// steel frame of a fire lookout, 9 m tall, its lamp dead. The frame stands just off the bald
// shoulder to the north, outside the shoulder's walkable disc, in the line of the path up the spur,
// so it shows against the city's glow up that path and from the pad. ----
export const PAD_PAINT = { ring: 8.2, band: 0.34, segs: 40, faded: 0.22, h: [1.7, 5.6, 0.55] };
export const LOOKOUT = { x: 153.5, z: 61.5, base: 2.1, top: 1.25, deck: 7.4, h: 9, flood: [0, 4.1, 1] };
export function padPaintParts(rng) {
  const out = [], P2 = PAD_PAINT, seg = (2 * Math.PI * P2.ring) / P2.segs;
  for (let i = 0; i < P2.segs; i++) {
    if (rng.float() < P2.faded) continue;
    const a = ((i + 0.5) / P2.segs) * Math.PI * 2;
    out.push(part(BOX, [Math.cos(a) * P2.ring, 0.006, Math.sin(a) * P2.ring], [P2.band, 0.012, seg * (0.7 + rng.float() * 0.32)], COL.paint, { q: qAxis(0, 1, 0, -a), u: SUB.APRON }));
  }
  const [hx, hl, hw] = P2.h;
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    if (rng.float() < 0.12) continue;
    out.push(part(BOX, [s * hx, 0.006, -hl / 2 + (k + 0.5) * hl / 4], [hw, 0.012, hl / 4 - 0.05 - rng.float() * 0.25], COL.paint, { u: SUB.APRON }));
  }
  for (let k = 0; k < 3; k++) out.push(part(BOX, [-hx + (k + 0.5) * (2 * hx) / 3, 0.006, 0], [(2 * hx) / 3 - 0.06 - rng.float() * 0.2, 0.012, hw], COL.paint, { u: SUB.APRON }));
  return out;
}
export function lookoutParts() {
  const L = LOOKOUT, out = [], c = (h) => L.base + (L.top - L.base) * (h / L.deck), steel = COL.steel;
  const corner = (h, i) => { const s = c(h), a = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i]; return [a[0] * s, h, a[1] * s]; };
  for (let i = 0; i < 4; i++) out.push(rod(corner(-0.4, i), corner(L.deck, i), 0.09, steel));
  for (const [h0, h1] of [[0, 2.5], [2.5, 5], [5, L.deck]]) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    out.push(rod(corner(h0, i), corner(h1, j), 0.035, steel), rod(corner(h0, j), corner(h1, i), 0.035, steel), rod(corner(h1, i), corner(h1, j), 0.045, steel));
  }
  // The deck, its rail, the cab's corner posts and roof, the dead lamp on top.
  const s = L.top + 0.35;
  out.push(part(BOX, [0, L.deck, 0], [s * 2, 0.12, s * 2], steel));
  for (let i = 0; i < 4; i++) {
    const a = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i], b = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(i + 1) % 4];
    out.push(rod([a[0] * s, L.deck, a[1] * s], [a[0] * s, L.h - 0.12, a[1] * s], 0.05, steel));
    out.push(rod([a[0] * s, L.deck + 1.0, a[1] * s], [b[0] * s, L.deck + 1.0, b[1] * s], 0.035, steel));
    out.push(part(BOX, [(a[0] + b[0]) * s / 2, L.deck + 0.45, (a[1] + b[1]) * s / 2], [Math.abs(b[0] - a[0]) * s + 0.06, 0.7, Math.abs(b[1] - a[1]) * s + 0.06], [0.11, 0.12, 0.125]));
  }
  out.push(part(BOX, [0, L.h - 0.06, 0], [s * 2 + 0.4, 0.12, s * 2 + 0.4], steel));
  out.push(rod([0, L.h, 0], [0, L.h + 0.35, 0], 0.26, steel));
  out.push(part(SPHERE, [0, L.h + 0.42, 0], [0.42, 0.3, 0.42], [0.05, 0.055, 0.06], { m: GLOSS }));
  // A flight of stairs inside the frame.
  for (const [h0, h1, side] of [[0, 2.5, -1], [2.5, 5, 1], [5, L.deck, -1]]) out.push(rod([side * 0.8, h0 + 0.1, -0.9], [-side * 0.8, h1, 0.9], 0.06, [0.17, 0.17, 0.18], { s: BOX }));
  // The pad flood on the frame's south face, dark until the landing zone lights.
  const [fx, fy, fz] = L.flood;
  out.push(part(BOX, [fx, fy, c(fy) + fz * 0.15], [0.5, 0.36, 0.3], steel), part(BOX, [fx, fy, c(fy) + fz * 0.15 + 0.16], [0.42, 0.28, 0.03], [0.07, 0.08, 0.08], { m: GLOSS }));
  return out;
}
export function lookoutPose(w) { return { x: LOOKOUT.x, y: terrainAt(w, LOOKOUT.x, LOOKOUT.z), z: LOOKOUT.z, q: Q0 }; }
// Where the pad flood shines from (world): on the frame's south face, toward the pad.
export function floodAt(w) {
  const L = LOOKOUT, y = terrainAt(w, L.x, L.z), c = L.base + (L.top - L.base) * (L.flood[1] / L.deck);
  return [L.x + L.flood[0], y + L.flood[1], L.z + c + 0.6];
}

// ---- The boulder (7.6): a mass 4 m across wedged in the mouth of the cut, made of the seven
// pieces it breaks into. Each piece has its place in the whole (offset from the boulder's anchor
// on its floor) and its resting place against one of the cut's walls, on the outcrops' rock,
// clear of the 4 m passage (x 148 to 152), so the drawn pieces match the walkable passage. ----
export const BOULDER_PIECES = [
  { k: [2.1, 1.7, 2.2], at: [-0.95, 0.85, 0.15], ypr: [0.45, 0.25, 0.3], side: -1, z: 172.2, rypr: [1.1, 0.35, 0.45], c: 0 },
  { k: [1.9, 1.6, 2.0], at: [1.0, 0.8, -0.25], ypr: [-0.4, -0.2, 0.25], side: 1, z: 172.1, rypr: [-0.7, -0.3, 0.5], c: 1 },
  { k: [2.3, 1.3, 1.9], at: [0.1, 2.15, 0.05], ypr: [0.75, 0.3, 0.35], side: -1, z: 168.9, rypr: [0.4, 0.45, -0.35], c: 2 },
  { k: [1.5, 1.35, 1.4], at: [0.35, 0.7, 1.35], ypr: [0.95, 0.4, -0.2], side: 1, z: 169.1, rypr: [2.1, 0.6, 0.25], c: 0 },
  { k: [1.6, 1.45, 1.45], at: [-0.25, 0.95, -1.4], ypr: [-0.6, 0.2, 0.4], side: -1, z: 165.9, rypr: [0.9, -0.5, 0.7], c: 1 },
  { k: [1.25, 0.85, 1.15], at: [-0.5, 2.85, 0.45], ypr: [0.35, -0.45, 0.2], side: 1, z: 166.4, rypr: [2.4, 0.3, -0.6], c: 2 },
  { k: [1.05, 1.15, 1.25], at: [1.55, 1.55, 0.95], ypr: [1.2, 0.25, -0.45], side: -1, z: 163.2, rypr: [0.3, -0.4, 0.9], c: 0 },
];
export const BOULDER_BREAK = { time: 0.75, arc: 2.6, clear: 0.03, sink: 0.2 };
// The resting poses of the seven pieces on this sheet. A piece comes to rest at the foot of its
// wall: its turned footprint stops BOULDER_BREAK.clear short of the passage's edge (the boulder's
// own x0 / x1, the cut's walls), it stands on the cut's floor there, and it sinks a fifth of its
// height into the rock behind it.
export function boulderRest(w, B) {
  return BOULDER_PIECES.map((p) => {
    const q = qYPR(...p.rypr), f = footprint(p.k, { x: 0, y: 0, z: 0, q });
    let lo = Infinity, hi = -Infinity, low = 0;
    for (const [x] of f) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) low = Math.min(low, qRot(q, [sx * p.k[0] / 2, sy * p.k[1] / 2, sz * p.k[2] / 2])[1]);
    const wall = p.side < 0 ? B.rect.x0 : B.rect.x1, x = p.side < 0 ? wall - BOULDER_BREAK.clear - hi : wall + BOULDER_BREAK.clear - lo;
    return { x, y: terrainAt(w, wall, p.z) - low * (1 - BOULDER_BREAK.sink), z: p.z, q };
  });
}
export function boulderWhole(B) {
  return BOULDER_PIECES.map((p) => ({ x: B.x + p.at[0], y: B.y + p.at[1], z: B.z + p.at[2], q: qYPR(...p.ypr) }));
}
// The footprint on the ground (x, z corners) of a box of size k at pose.
export function footprint(k, pose) {
  const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const v = qRot(pose.q, [sx * k[0] / 2, sy * k[1] / 2, sz * k[2] / 2]);
    out.push([pose.x + v[0], pose.z + v[2]]);
  }
  return out;
}

// ---- Events (3.14): the explosions that go with two H5 beats. ----
// P-S1: the boulder breaks (breakBoulder in prologue-world.js emits this with its 'boulder'
// event). Above the floor, so it leaves no scorch.
export const BOULDER_BLAST = { r: 2.6, shake: 0.35, col: [0.62, 0.56, 0.5], lift: 1.4 };
// P-T6, third rescue: shake 0.9 (the largest existing trauma), a flash and an explosion at the
// wreck about 14 m across in radius.
export const WRECK_BLAST = { r: 14, shake: 0.9, col: [1.0, 0.55, 0.2] };

// blowWreck(raid): the tail section goes up. In one call, on one frame: the H5 event
// { t: 'prologue', what: 'wreck', x, z } and an 'explode' at the wreck with WRECK_BLAST, so the
// renderer's flash, the 0.9 shake, the fin's fold and the high fire all start on the frame that
// handles them. Once only. PR-O4 calls it the moment the third revive completes; this package
// does not call it.
export function blowWreck(raid) {
  const D = raid.world.prologueData;
  if (!D || raid.wreckBlown !== undefined) return false;
  raid.wreckBlown = raid.time;
  const { x, z } = D.wreck;
  raid.emit({ t: 'prologue', what: 'wreck', x, z });
  raid.emit({ t: 'explode', x, z, r: WRECK_BLAST.r, col: WRECK_BLAST.col, shake: WRECK_BLAST.shake });
  return true;
}

// ---- The sheet: write the static pieces (called by generatePrologue once the anchors exist). ----
export function dressSetPieces(w, rng) {
  const D = w.prologueData, sink = staticSink(w), at = (x, z, q = Q0) => ({ x, y: terrainAt(w, x, z), z, q });
  place(sink, armoryParts(rng.fork('armory')), armoryPose(D));
  place(sink, tailParts(rng.fork('tail')), { x: D.wreck.x, y: D.wreck.y, z: D.wreck.z, q: Q0 });
  for (const side of ['west', 'east']) {
    const c = D.wrecks[side], r = rng.fork('cabin-' + side);
    place(sink, cabinParts(r), cabinPose(w, c, side));
    // Seats thrown clear of the tube.
    for (let i = 0; i < 7; i++) {
      const a = r.float() * Math.PI * 2, d = 3.2 + r.float() * 5.5, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      place(sink, seatParts([0, 0, 0], qYPR(r.float() * 6, r.float() < 0.5 ? 1.4 : 0.1, r.float() < 0.3 ? 1.5 : 0)), at(x, z));
    }
  }
  place(sink, trunkParts(D.tree, rng.fork('trunk')), { x: 0, y: 0, z: 0, q: Q0 });
  place(sink, wingParts(rng.fork('wing')), wingPose(w, D.tree));
  for (const p of D.waypoints) place(sink, postParts(), { x: p.x, y: p.y, z: p.z, q: Q0 });
  // The flat rock the signal point is set on.
  place(sink, [part(BOX, [0, 0.06, 0], [1.6, 0.12, 1.2], COL.stone[2], { u: SUB.STONE })], { x: D.signal.x, y: D.signal.y, z: D.signal.z, q: Q0 });
  D.remains.forEach((r, i) => place(sink, remainsParts(rng.fork('remains-' + i)), at(r.x, r.z)));
  place(sink, padPaintParts(rng.fork('pad')), { x: D.lz.x, y: D.lz.y, z: D.lz.z, q: Q0 });
  place(sink, lookoutParts(), lookoutPose(w));
}
