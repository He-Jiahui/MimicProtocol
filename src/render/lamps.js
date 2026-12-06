import { INST_FLOATS, MAT } from '../sim/emit.js';

// Lamps, signs and windows switch on along the nightfall track (doc 17, doc 43: "night can feel
// brighter as shops switch on"). Render only: the sim's lights keep their fixed intensity and
// nothing here feeds back into gameplay.
//
// Every light switches on once, at its own night level between 18:30 and 20:30 (SWITCH_FROM to
// SWITCH_TO), and each kind keeps its own cadence:
//   street lamps  one circuit (a 60 m square of the city) comes on at a time, its lamps a few
//                 seconds apart down the street; each strikes with a short stutter, then warms
//                 up from a dull red glow to full output over half a minute.
//   signs         by frontage (a 24 m square): neon and boxed signs stutter on in a second.
//   windows       by building and floor: a room's light simply comes on. Some are already lit at
//                 18:30, and all that will be lit are by about 20:15.
// Lights of the Command Hub and of the annexes never switch: they are indoors and always on.
// With the steady setting there is no stutter: a light fades up over a second and a half.
//
// The hash and the shapes below are mirrored in WGSL (lampWgsl, used by the facade windows and
// the static emissive meshes), so a lamp's head, its pool of light and its haze switch together.
export const SWITCH_FROM = 0, SWITCH_TO = 4 / 15, RAID_SECONDS = 1800;
export const KIND = { LAMP: 0, SIGN: 1, ROOM: 2 };

// Integer hash of two integers to [0, 1), the same as lampHash() in WGSL.
export function lampHash(x, y) {
  let h = (Math.imul(x | 0, 747796405) + Math.imul(y | 0, 2891336453 | 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519 | 0) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return (h >>> 8) / 16777216;
}

// Rank the actual outdoor board instances once, not a probability per fragment.
// A strict quota also holds for small districts and tied hashes. Only the upload
// copy carries the fault marker (1 + switch level in w) and its stable phase (z).
export function markFaultySigns(data) {
  const boards = [];
  for (let o = 0; o < data.length; o += INST_FLOATS) {
    // Bright blades only. Extraction and insertion boards also use MAT.SIGN.
    if (data[o+3] !== 16 + MAT.SIGN || data[o+17] !== 1 || data[o+7] < 3) continue;
    boards.push({ o, rank: lampHash(Math.floor(data[o]*8), Math.floor(data[o+2]*8)) });
  }
  const count = Math.floor(boards.length / 25);
  if (!count) return data;
  boards.sort((a,b) => a.rank - b.rank);
  const copy = data.slice();
  for (let i = 0; i < count; i++) {
    const {o, rank} = boards[i];
    copy[o+18] = lampHash(Math.floor(rank*16777216), 71);
    copy[o+19] = 1 + switchAt(data[o], data[o+2], KIND.SIGN);
  }
  return copy;
}

const fract = (v) => v - Math.floor(v);

// What a sim light is: a strongly saturated colour is a sign or neon; a high, wide light is a
// street lamp or a floodlight; anything else lights a room, a shop or a doorway.
export function lightKind(L) {
  const mx = Math.max(L[4], L[5], L[6]), mn = Math.min(L[4], L[5], L[6]);
  if (mx > 0 && (mx - mn) / mx > 0.69) return KIND.SIGN;
  if (L[1] >= 3 && L[3] >= 13) return KIND.LAMP;
  return KIND.ROOM;
}

// The night level at which a light at (x, z) switches on.
export function switchAt(x, z, kind) {
  const span = SWITCH_TO - SWITCH_FROM;
  if (kind === KIND.LAMP) {
    const cx = Math.floor(x / 60), cz = Math.floor(z / 60);
    // The circuit's time, then a few seconds' run down the street. The run is smooth in x and
    // z, so a lamp's head and the pool it lights, a metre apart, switch within a fraction of a second.
    return SWITCH_FROM + span * (0.04 + 0.6 * lampHash(cx, cz)) + fract((x + z) / 60) * 0.004;
  }
  if (kind === KIND.SIGN) {
    return SWITCH_FROM + span * (0.02 + 0.85 * lampHash(Math.floor(x / 24) + 7919, Math.floor(z / 24))) + fract((x - z) / 24) * 0.003;
  }
  return SWITCH_FROM + span * (-0.35 + 1.3 * (0.7 * lampHash(Math.floor(x / 12) + 104729, Math.floor(z / 12)) + 0.3 * lampHash(Math.floor(x * 2), Math.floor(z * 2))));
}

// How far on a light is, given seconds since it switched on (negative: still off), its kind, a
// seed in [0, 1) and the steady setting. Returns [level, warm], warm being 0 while a street
// lamp's discharge is still red and 1 when it has warmed up.
export function ignition(age, kind, seed, steady, out = [0, 1], faulty = false) {
  if (age < 0) { out[0] = 0; out[1] = 0; return out; }
  if (steady) { out[0] = Math.min(age / 1.5, 1); out[1] = Math.min(age / 30, 1); return out; }
  if (kind === KIND.LAMP) {
    const strike = age < 1.6 ? (lampHash(Math.floor(age * 9), Math.floor(seed * 4096)) > 0.45 ? 0.6 : 0.05) : 1;
    const warm = Math.min(Math.max((age - 1.6) / 28.4, 0), 1);
    out[0] = strike * (0.3 + 0.7 * warm * warm * (3 - 2 * warm)); out[1] = warm; return out;
  }
  if (kind === KIND.SIGN) {
    out[0] = age < 1.2 ? (lampHash(Math.floor(age * 14), Math.floor(seed * 4096) + 1) < 0.2 + 0.8 * age / 1.2 ? 1 : 0.08) : 1;
    // One half-second sag per eight seconds, with a quiet gap after ignition.
    if (faulty && age >= 3 && fract((age - 3) / 8 + seed) < 1/16) out[0] = 0.55;
    out[1] = 1; return out;
  }
  out[0] = 1; out[1] = 1; return out;
}

// The colour a warming street lamp adds to its own: a sodium or metal-halide lamp strikes dull
// red and climbs to its colour. Only warm lamps show it.
export function warmTint(r, g, b, warm, out = [0, 0, 0]) {
  const k = r > b ? 1 - warm : 0;
  out[0] = r; out[1] = g * (1 - 0.6 * k); out[2] = b * (1 - 0.8 * k);
  return out;
}

// Level of a sim light (x, y, z, radius, r, g, b, intensity) at night level nl, with its colour
// written to out (r, g, b, level). Indoors (always) every light is on.
export function lampState(L, nl, steady, indoors, out = [0, 0, 0, 1]) {
  if (indoors) { out[0] = L[4]; out[1] = L[5]; out[2] = L[6]; out[3] = 1; return out; }
  const kind = lightKind(L), at = switchAt(L[0], L[2], kind);
  const ig = ignition((nl - at) * RAID_SECONDS, kind, lampHash(Math.floor(L[0] * 8), Math.floor(L[2] * 8)), steady, scratch);
  warmTint(L[4], L[5], L[6], ig[1], out);
  out[3] = ig[0];
  return out;
}
const scratch = [0, 1];

// The share of the rooms lit tonight that are lit at night level nl (switchAt() for rooms, as an
// even spread): for windows too small or far to draw one by one.
export function roomShare(nl) {
  const span = SWITCH_TO - SWITCH_FROM;
  return Math.min(Math.max((nl - (SWITCH_FROM - 0.35 * span)) / (1.3 * span), 0), 1);
}

// The same in WGSL. G.lamps.x is the night level (a large value indoors: everything on) and
// G.lamps.y the steady setting.
export const lampWgsl = /* wgsl */`
fn lampHash(x: i32, y: i32) -> f32 {
  var h = u32(x) * 747796405u + u32(y) * 2891336453u;
  h = (h ^ (h >> 16u)) * 2246822519u;
  h = h ^ (h >> 13u);
  return f32(h >> 8u) / 16777216.0;
}
fn fi(v: f32) -> i32 { return i32(floor(v)); }
const LAMP_SPAN = ${SWITCH_TO - SWITCH_FROM};
fn switchAt(p: vec2f, kind: i32) -> f32 {
  if (kind == 0) {
    return ${SWITCH_FROM} + LAMP_SPAN * (0.04 + 0.6 * lampHash(fi(p.x / 60.0), fi(p.y / 60.0))) + fract((p.x + p.y) / 60.0) * 0.004;
  }
  if (kind == 1) {
    return ${SWITCH_FROM} + LAMP_SPAN * (0.02 + 0.85 * lampHash(fi(p.x / 24.0) + 7919, fi(p.y / 24.0))) + fract((p.x - p.y) / 24.0) * 0.003;
  }
  return ${SWITCH_FROM} + LAMP_SPAN * (-0.35 + 1.3 * (0.7 * lampHash(fi(p.x / 12.0) + 104729, fi(p.y / 12.0)) + 0.3 * lampHash(fi(p.x * 2.0), fi(p.y * 2.0))));
}
// level, warm (see ignition() in lamps.js)
fn ignition(age: f32, kind: i32, seed: f32, faulty: bool) -> vec2f {
  if (age < 0.0) { return vec2f(0.0); }
  if (G.lamps.y > 0.5) { return vec2f(min(age / 1.5, 1.0), min(age / 30.0, 1.0)); }
  if (kind == 0) {
    let strike = select(1.0, select(0.05, 0.6, lampHash(fi(age * 9.0), fi(seed * 4096.0)) > 0.45), age < 1.6);
    let warm = clamp((age - 1.6) / 28.4, 0.0, 1.0);
    return vec2f(strike * (0.3 + 0.7 * warm * warm * (3.0 - 2.0 * warm)), warm);
  }
  if (kind == 1) {
    if (faulty && age >= 3.0 && fract((age - 3.0) / 8.0 + seed) < 0.0625) { return vec2f(0.55, 1.0); }
    return vec2f(select(1.0, select(0.08, 1.0, lampHash(fi(age * 14.0), fi(seed * 4096.0) + 1) < 0.2 + 0.8 * age / 1.2), age < 1.2), 1.0);
  }
  return vec2f(1.0);
}
// A light of this kind at p (x, z): its level and warm-up now.
fn lampNow(p: vec2f, kind: i32) -> vec2f {
  if (G.lamps.x > 10.0) { return vec2f(1.0); }
  return ignition((G.lamps.x - switchAt(p, kind)) * ${RAID_SECONDS}.0, kind, lampHash(fi(p.x * 8.0), fi(p.y * 8.0)), false);
}
// The share of the rooms that will be lit tonight that are lit now (switchAt() for rooms, as an
// even spread), for windows too far away to draw one by one.
fn roomShare() -> f32 { return G.lamps.z; }
fn warmTint(c: vec3f, warm: f32) -> vec3f {
  let k = select(0.0, 1.0 - warm, c.r > c.b);
  return c * vec3f(1.0, 1.0 - 0.6 * k, 1.0 - 0.8 * k);
}
`;
