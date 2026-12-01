// The prologue's camera shots (t390u PR-F5; DESIGN 2.4 P-C1 and P-C2, 2.5 P-C3 and P-END, 2.10
// decisions 5 and 11, 7.7, 7.9 (the shot, not the end card), 7.12 "Rain seen from the cameras" and
// "Skip every camera"; ALLOC "PR-F5", contract H4). This is shot data for the landed runner
// (render/cutscene.js); the script (sim/prologue.js) plays each shot and adds its own cues and
// endings: P-C1 held on its last key, P-C2 handed off facing north, G2 on a cue in P-C3, the banner
// on a cue in the ending.
//
// PROLOGUE_SHOTS[id](raid) -> { keys, end?, handoff?, yaw?, handoffTime?, onFrame }. Keys are
// [{ at, ex, ey, ez, tx, ty, tz, fov, ext, focus, cut, dof, ease, black, white, mist }], in metres
// and radians, times from the start of each camera (7.7). onFrame stages what a shot frames, on the
// raid, for the renderer: raid.prologueAircraft (drawn by render/prologue-props.js) and
// raid.prologuePuppets (render/prologue-puppets.js). The puppets of Camera 2 are owned by the
// cutscene: plain records, never in raid.enemies, so no kill, drop, count or target path runs.
//
//   P-C1   the crash dive, from the south edge of the fire-watch pad, looking north (7.7)
//   P-C2   four shots: the hill from the air; two long-lens cuts, one to each cabin section;
//          south over the canopy to the armory; the crane down into the shoulder pose (7.7)
//   P-C3   rise, pan north to mates[0], hold, and the return (2.5's 1.5 / 2.0 / 1.0 / 1.5 s)
//   P-END  low on the pad's south edge, the helicopter lifts, tilt up to the skyline (7.9)
import { shoulderPose, SHADOW_EXT, SHOULDER_FOV, SHOULDER_CUT, LANTERN } from './scene.js';
import { aircraftPoses } from './prologue-aircraft.js';
import { cabinPose, qMul, qRot, qYPR } from '../sim/prologue-props.js';
import { terrainAt } from '../sim/terrain.js';
import { HELO_LOWER_TIME } from '../sim/prologue-squad.js';

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
const span = (t, a, b) => clamp01((t - a) / (b - a));
const SHOULDER_DOF = 0.55, HANDOFF_PITCH = 0.16;   // the shoulder's depth of field and pitch (render/cutscene.js)

// A key from an eye and a target ({ x, y, z } each) and the rest of its fields.
const key = (at, e, t, o = {}) => ({ at, ex: e.x, ey: e.y, ez: e.z, tx: t.x, ty: t.y, tz: t.z, ...o });
const P = (x, y, z) => ({ x, y, z });
// Dense keys along a path, eased linearly between them: for a move that follows something.
function track(t0, t1, step, fn) {
  const out = [];
  const n = Math.max(1, Math.round((t1 - t0) / step));
  for (let i = 0; i <= n; i++) { const at = t0 + ((t1 - t0) * i) / n, k = fn(at); out.push({ ...k, at, ease: i ? 'linear' : k.ease }); }
  return out;
}

// ---------------------------------------------------------------- P-C1 · the crash dive (7.7)
// The camera stands among the last trees at the south edge of the pad and looks north across it.
export const C1 = {
  eye0: P(146, 11.2, 94), eye1: P(147, 11.6, 90), fov: 0.55,
  look0: P(146, 40, 94 - 400),   // far north, 40 m up
  pulse: 3.5,                   // the line of light down the Lantern's bearing; one white frame
  ease: [4, 9],                 // the eye eases to eye1
  tail: 5.5, west: 7.0, east: 7.6,   // the sections shear away (tail first, then the two cabins)
  strike: 12.5, black: 0.8,     // into the lens; 0.8 s of black
};
// The aircraft as a whole (aircraftPoses: yaw 0 nose north, + turns the nose west), on its spline:
// [t, x, y, z, yaw, pitch, roll]. It crosses from the right, high; the pulse touches it at 3.5 s; it
// lurches and turns toward the hill; what is left of it comes in low over the pad into the lens.
const W = Math.PI / 2, S = Math.PI;
const STRIKE_ANG = [S - 0.03, -0.12, -0.22];
const PATH = [
  [-1, 360, 120, -248, W, 0, 0],
  [0, 330, 118, -250, W, 0, 0],
  [3.5, 225, 112, -262, W, 0.02, 0],
  [4.2, 206, 107, -252, W + 0.3, -0.28, 0.55],     // the lurch: nose down, a wing down
  [5.5, 184, 90, -190, S - 0.55, -0.22, 0.32],
  [7.0, 168, 64, -100, S - 0.18, -0.2, 0.12],
  [8.2, 158, 44, -32, S - 0.08, -0.17, 0.02],
  [9.0, 154, 35, 4, S - 0.06, -0.15, -0.08],
  [10.6, 150.5, 22, 50, S - 0.04, -0.13, -0.16],
  // The strike: the armory's torn front end (local z 2) just in front of the lens.
  (() => { const q = qYPR(...STRIKE_ANG), n = qRot(q, [0, 0, -2.4]); return [12.5, 147 + n[0], 11.6 + n[1], 90 + n[2], ...STRIKE_ANG]; })(),
];
const ANG = [4, 5, 6];
// Catmull-Rom through the path (positions and angles), with the ends held.
function onPath(t) {
  let i = 0;
  while (i < PATH.length - 2 && PATH[i + 1][0] <= t) i++;
  const p0 = PATH[Math.max(0, i - 1)], p1 = PATH[i], p2 = PATH[i + 1], p3 = PATH[Math.min(PATH.length - 1, i + 2)];
  const u = clamp01((t - p1[0]) / (p2[0] - p1[0])), u2 = u * u, u3 = u2 * u;
  const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3);
  const v = [1, 2, 3, 4, 5, 6].map((j) => (ANG.includes(j) && j !== 4 ? lerp(p1[j], p2[j], smooth(u)) : cr(p0[j], p1[j], p2[j], p3[j])));
  return { x: v[0], y: v[1], z: v[2], yaw: v[3], pitch: v[4], roll: v[5] };
}
// The sections that shear away fly on from where they were, with the speed they had, and fall.
const SPLIT = {
  tail: { at: C1.tail, v: [16, -3, 0], spin: [0.5, 1.1, 0.6], g: 8 },     // falls away to screen right (east)
  west: { at: C1.west, v: [-10, -2, 4], spin: [-0.4, 0.3, -0.9], g: 7 },  // peels off to the left
  east: { at: C1.east, v: [10, -2, 4], spin: [0.4, -0.2, 0.8], g: 7 },    // and to the right
  wing: { at: C1.east, v: [14, 1, 2], spin: [0.9, 0.6, 2.2], g: 9 },      // the outer wing panel with it
};
const velocity = (t) => { const a = onPath(t - 0.05), b = onPath(t + 0.05); return [(b.x - a.x) / 0.1, (b.y - a.y) / 0.1, (b.z - a.z) / 0.1]; };
// Every section's pose at time t of P-C1, or null once the frame has gone to black.
export function aircraftAt(t) {
  if (t >= C1.strike) return null;
  const joined = aircraftPoses(onPath(t)), out = {};
  for (const [name, pose] of Object.entries(joined)) {
    const s = SPLIT[name];
    if (!s || t < s.at) { out[name] = pose; continue; }
    const from = aircraftPoses(onPath(s.at))[name], v = velocity(s.at), d = t - s.at;
    out[name] = {
      x: from.x + (v[0] + s.v[0]) * d, y: from.y + (v[1] + s.v[1]) * d - 0.5 * s.g * d * d, z: from.z + (v[2] + s.v[2]) * d,
      q: qMul(from.q, qYPR(s.spin[0] * d, s.spin[1] * d, s.spin[2] * d)),
    };
  }
  return out;
}
// The pulse (2.4 [D]): a thin line of light comes down the Lantern's bearing over 0.25 s and
// touches the aircraft at 3.5 s, then fades.
export function pulseAt(t) {
  const a = t - (C1.pulse - 0.25);
  if (a < 0 || a > 0.95) return null;
  const P0 = onPath(Math.min(t, C1.pulse + 0.1)), reach = clamp01(a / 0.25), k = a < 0.25 ? 1 : 1 - (a - 0.25) / 0.7;
  return { x: P0.x, y: P0.y, z: P0.z, dir: LANTERN, len: 900, reach, k: Math.max(0, k) };
}
// The armory's centre: what the camera follows from the lurch to the strike.
const armoryAt = (t) => aircraftPoses(onPath(t)).armory;

function shotC1(raid) {
  const D = raid.world.prologueData, L = D.lz, focus = { x: L.x - 2, z: L.z + 4, y: L.y + 6 };
  // No mist banks: the pad is the north edge of play, and the banks would hide the sky and the aircraft.
  // No rain either: from the pad, looking up past it into the far sky, it does not show (7.12).
  const base = { fov: C1.fov, ext: 60, focus, dof: 0.2, mist: 0, rain: 0 };
  const eyeAt = (t) => { const k = smooth(span(t, C1.ease[0], C1.ease[1])); return P(lerp(C1.eye0.x, C1.eye1.x, k), lerp(C1.eye0.y, C1.eye1.y, k), lerp(C1.eye0.z, C1.eye1.z, k)); };
  // Until the pulse the camera holds its look far north; from there it follows the aircraft.
  const follow = (t) => { const k = smooth(span(t, C1.pulse, C1.pulse + 0.9)), a = armoryAt(t); return P(lerp(C1.look0.x, a.x, k), lerp(C1.look0.y, a.y, k), lerp(C1.look0.z, a.z, k)); };
  const keys = [
    key(0, C1.eye0, C1.look0, base),
    key(C1.pulse - 0.02, C1.eye0, C1.look0, { ...base, ease: 'linear' }),
    // One white frame as the line touches the aircraft: a hard cut to white and back, 1/30 s long
    // (one frame of film, so a slow frame cannot step over it).
    key(C1.pulse, C1.eye0, follow(C1.pulse), { ...base, ease: 'linear' }),
    key(C1.pulse, C1.eye0, follow(C1.pulse), { ...base, white: 1 }),
    key(C1.pulse + 1 / 30, C1.eye0, follow(C1.pulse + 1 / 30), { ...base, white: 1, ease: 'linear' }),
    key(C1.pulse + 1 / 30, C1.eye0, follow(C1.pulse + 1 / 30), base),
    ...track(C1.pulse + 0.1, C1.strike - 0.02, 0.1, (t) => key(t, eyeAt(t), follow(t), base)),
    // It strikes the lens: a hard cut to black, held 0.8 s.
    key(C1.strike, C1.eye1, follow(C1.strike - 0.02), { ...base, black: 1 }),
    key(C1.strike + C1.black, C1.eye1, follow(C1.strike - 0.02), { ...base, black: 1 }),
  ];
  return {
    handoff: false, end: C1.strike + C1.black, keys,
    onFrame: (t, r) => { stage(r, { aircraft: aircraftAt(t), pulse: pulseAt(t), puppets: null }); },
  };
}

// ---------------------------------------------------------------- P-C2 · Camera 2 (7.7, 2.4)
export const C2 = {
  shot1: [0, 7], shot2: [7, 17], cuts: [7, 12, 17], shot3: [17, 25], shot4: [25, 30],
  high: P(150, 95, 40),         // Shot 1: high over the north of the hill, looking south and down
  lens: 0.3, lensFrom: 60,      // Shot 2: two long-lens cuts from about 60 m
};
// Camera 2's long-lens cuts (Shot 2), one to each cabin section: where the camera stands, which end
// a survivor climbs out of, and where the pouncer comes from and drags them to. The camera stands so
// the fire at that end is behind the survivor: a silhouette against the fire (decision 5).
// eye: [x, height over the ground, z]; run and drag: the pouncer's start, and where it takes the body,
// from the spot of the pounce.
export const CUTS = {
  west: { start: 7, eye: [24, 6, 214], exitEnd: -1, run: [10, 4.5], drag: [-8, 7] },
  east: { start: 12, eye: [221, 5.2, 266], exitEnd: -1, run: [-12, -1.5], drag: [-9, -1], remains: 2 },
};
// The survivor and the pouncer at one cabin, at time u from the start of the cut. Positions are
// world x, z; the renderer puts them on the ground. Timings: out of the torn end 0.4 to 1.4 s, a few
// steps toward the camera, the pouncer out of the dark from 1.6 s, the pounce at 3.2 s, the body
// pulled out of the light from 3.6 s; the cut ends at 5 s.
export const BEAT = { climb: [0.4, 1.4], walk: [1.4, 3.2], run: [1.6, 3.2], pounce: [3.2, 3.55], drag: [3.6, 4.7] };
function cutPuppets(w, D, side, u) {
  const C = CUTS[side], pose = cabinPose(w, D.wrecks[side], side);
  // The torn end the survivor climbs out of, and the way out from it.
  const end = endOf(pose, C.exitEnd), out = endOf(pose, C.exitEnd * 1.35);
  const cam = cutEye(w, side);
  const toCam = norm(cam.x - out.x, cam.z - out.z);
  const stop = { x: out.x + toCam.x * 2.6, z: out.z + toCam.z * 2.6 };
  const list = [];
  if (u < BEAT.climb[0] || u > 5.2) return list;
  // The survivor: climbing out, then a few unsteady steps toward the camera.
  let sx, sz, state = 'climb', k = 0, face = Math.atan2(toCam.z, toCam.x);
  if (u < BEAT.climb[1]) { k = smooth(span(u, BEAT.climb[0], BEAT.climb[1])); sx = lerp(end.x, out.x, k); sz = lerp(end.z, out.z, k); }
  else if (u < BEAT.pounce[0]) { state = 'walk'; k = span(u, BEAT.walk[0], BEAT.walk[1]); sx = lerp(out.x, stop.x, k); sz = lerp(out.z, stop.z, k); }
  else { state = 'down'; sx = stop.x; sz = stop.z; k = smooth(span(u, BEAT.pounce[0], BEAT.pounce[1])); }
  // The pouncer: out of the dark at a run, the leap, then backing away with the body.
  const from = { x: stop.x + C.run[0], z: stop.z + C.run[1] }, gone = { x: stop.x + C.drag[0], z: stop.z + C.drag[1] };
  const toward = Math.atan2(stop.z - from.z, stop.x - from.x);
  if (u >= BEAT.run[0]) {
    if (u < BEAT.pounce[0]) {
      const r = span(u, BEAT.run[0], BEAT.run[1]);
      list.push({ kind: 'skitter', id: side === 'west' ? 11 : 23, x: lerp(from.x, stop.x - Math.cos(toward) * 2.4, r), z: lerp(from.z, stop.z - Math.sin(toward) * 2.4, r), face: toward, moving: true, animT: u * 9 });
    } else if (u < BEAT.drag[0]) {
      const r = smooth(span(u, BEAT.pounce[0], BEAT.pounce[1]));
      list.push({ kind: 'skitter', id: side === 'west' ? 11 : 23, x: lerp(stop.x - Math.cos(toward) * 2.4, stop.x - Math.cos(toward) * 0.5, r), z: lerp(stop.z - Math.sin(toward) * 2.4, stop.z - Math.sin(toward) * 0.5, r), face: toward, leap: r < 1, moving: false, animT: u * 9 });
    } else {
      // Dragging: it backs away into the dark, the body with it.
      const r = smooth(span(u, BEAT.drag[0], BEAT.drag[1])), back = Math.atan2(gone.z - stop.z, gone.x - stop.x);
      const bx = lerp(stop.x, gone.x, r), bz = lerp(stop.z, gone.z, r);
      sx = bx; sz = bz; state = 'dragged';
      list.push({ kind: 'skitter', id: side === 'west' ? 11 : 23, x: bx + Math.cos(back) * 1.1, z: bz + Math.sin(back) * 1.1, face: back + Math.PI, moving: r > 0 && r < 1, animT: u * 7 });
      face = back + Math.PI;
    }
  }
  list.push({ kind: 'survivor', x: sx, z: sz, face, state, k, u });
  return list;
}
const norm = (x, z) => { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
// A point along a cabin's tube axis (local x), on the ground: s = -1 the west end, +1 the east end.
function endOf(pose, s) {
  const a = qRot(pose.q, [1, 0, 0]), l = Math.hypot(a[0], a[2]) || 1;
  return { x: pose.x + (a[0] / l) * 4.5 * s, z: pose.z + (a[2] / l) * 4.5 * s };
}
// A cut's camera: its x, z and height over the ground.
export function cutEye(w, side) { const e = CUTS[side].eye; return { x: e[0], y: terrainAt(w, e[0], e[2]) + e[1], z: e[2] }; }
// All of Camera 2's puppets at time t, or null outside Shot 2.
export function puppetsAt(w, D, t) {
  if (t < C2.shot2[0] || t >= C2.shot2[1]) return null;
  const side = t < CUTS.east.start ? 'west' : 'east';
  return cutPuppets(w, D, side, t - CUTS[side].start);
}
// The survivor at a cut's pounce: where the camera ends that cut looking.
export function pounceAt(w, D, side) {
  const list = cutPuppets(w, D, side, BEAT.pounce[0] + 0.01);
  return list.find((p) => p.kind === 'survivor');
}

// The shoulder pose play begins in: behind the operator at the hatch, facing north (2.4, 7.7 Shot 4).
export function hatchPose(w, D) {
  const H = D.hatch, py = w.floorAt(H.x, H.z), T = shoulderPose(w, H.x, py, H.z, 0, HANDOFF_PITCH, {});
  return { ...T, fov: SHOULDER_FOV, cut: SHOULDER_CUT, dof: SHOULDER_DOF, ext: SHADOW_EXT.shoulder, focus: { x: H.x, z: H.z, y: py + 1.2 } };
}

function shotC2(raid) {
  const w = raid.world, D = w.prologueData, H = D.hatch, hy = w.floorAt(H.x, H.z), keys = [];
  const ground = (x, z, dy = 0) => P(x, terrainAt(w, x, z) + dy, z);
  // Shot 1 (0 to 7 s): the hill from the air. Three fires in open ground: the tail near the camera,
  // a cabin to the west and one to the east; everything south of them black forest. Drifting south.
  // Shots 1 and 2: no mist banks (open ground) and no rain, which does not read from 95 m up or
  // through the 0.3 lens (7.12); both come back with Shot 3, where they do.
  const wide = { fov: 0.75, ext: 120, focus: { x: 156, z: 172, y: 4 }, dof: 0.15, mist: 0, rain: 0 };
  keys.push(key(0, C2.high, P(155, 4, 172), wide));
  keys.push(key(C2.shot1[1], P(150, 92, 54), P(155, 3, 186), { ...wide, ease: 'linear' }));
  // Shot 2 (7 to 17 s): the long-lens cuts. Each cut starts on the torn end and follows the
  // survivor; the second ends on the empty harness and the helmet by the fire.
  for (const side of ['west', 'east']) {
    const C = CUTS[side], t0 = C.start, t1 = t0 + 5, pose = cabinPose(w, D.wrecks[side], side);
    const eye = cutEye(w, side);
    const exit = endOf(pose, C.exitEnd), hit = pounceAt(w, D, side);
    const lens = { fov: C2.lens, ext: 22, dof: 1.0, mist: 0, rain: 0 };
    const look = (p, dy) => ground(p.x, p.z, dy);
    keys.push(key(t0, eye, look(exit, 1.2), { ...lens, focus: { x: exit.x, z: exit.z } }));
    keys.push(key(t0 + 2.4, eye, look(hit, 1.0), { ...lens, focus: { x: hit.x, z: hit.z }, ease: 'inOut' }));
    if (side === 'west') keys.push(key(t1, P(eye.x + 1.5, eye.y, eye.z - 0.5), look(hit, 0.7), { ...lens, focus: { x: hit.x, z: hit.z }, ease: 'linear' }));
    else {
      // It ends on what is left: the harness and the helmet by the fire (decision 5).
      const R = D.remains[C.remains], rem = look(R, 0.35), near = P(lerp(eye.x, R.x, 0.45), eye.y - 0.6, lerp(eye.z, R.z, 0.45));
      keys.push(key(t0 + 3.9, eye, look(hit, 0.6), { ...lens, focus: { x: hit.x, z: hit.z }, ease: 'linear' }));
      keys.push(key(t1, near, rem, { ...lens, focus: { x: R.x, z: R.z, y: rem.y }, ease: 'inOut' }));
    }
  }
  // Shot 3 (17 to 25 s): back in the air, south and sinking over the dark canopy to the hole over the
  // hollow; a cyan flicker inside the armory; the operator at its hatch, rifle in hand.
  const hatch = P(H.x, hy + 0.9, H.z), canopy = { fov: 0.8, ext: 70, dof: 0.3 };
  keys.push(key(C2.shot3[0], P(150, 70, 176), P(150, 0, 250), { ...canopy, focus: { x: 150, z: 240 } }));
  keys.push(key(21.5, P(149, 38, 222), hatch, { ...canopy, ext: 45, focus: { x: H.x, z: H.z }, ease: 'linear' }));
  keys.push(key(C2.shot3[1], P(146.6, 6.2, 250.5), hatch, { ...canopy, fov: 0.85, ext: 30, dof: 0.6, focus: { x: H.x, z: H.z, y: hy + 0.9 }, ease: 'out' }));
  // Shot 4 (25 to 30 s): the crane down and round behind the operator, past their right shoulder,
  // into the shoulder pose facing north. The last key is that pose exactly.
  const end = hatchPose(w, D), from = P(146.6, 6.2, 250.5);
  // Round the hatch from in front (north) to behind (south) by the east, in polar terms about it:
  // a bearing from north (+ toward east) and a distance, closing in at the side inside the hollow.
  const polar = (x, z) => ({ a: Math.atan2(x - H.x, -(z - H.z)), r: Math.hypot(x - H.x, z - H.z) });
  const A = polar(from.x, from.z), B = polar(end.ex, end.ez);
  if (B.a < A.a) B.a += Math.PI * 2;
  keys.push(...track(C2.shot4[0] + 0.5, C2.shot4[1] - 0.5, 0.5, (t) => {
    const k = smooth(span(t, C2.shot4[0], C2.shot4[1])), a = lerp(A.a, B.a, k), r = lerp(A.r, B.r, k) - 3.2 * Math.sin(Math.PI * k);
    const e = P(H.x + Math.sin(a) * r, lerp(from.y, end.ey, smooth(k)), H.z - Math.cos(a) * r);
    const tg = P(lerp(hatch.x, end.tx, k), lerp(hatch.y, end.ty, k), lerp(hatch.z, end.tz, k));
    return key(t, e, tg, { fov: lerp(0.85, end.fov, k), cut: lerp(0, end.cut, k), dof: lerp(0.6, end.dof, k), ext: lerp(30, end.ext, k), focus: end.focus });
  }));
  keys.push({ ...end, at: C2.shot4[1], ease: 'linear' });
  return {
    yaw: 0, keys,
    onFrame: (t, r) => { stage(r, { aircraft: null, pulse: null, puppets: puppetsAt(r.world, r.world.prologueData, t) }); },
  };
}

// ---------------------------------------------------------------- P-C3 · God view (2.5, 7.7)
// 1.5 s rise to 38 m over the operator, nearly vertical with north at the top; 2.0 s pan north over
// the cut to mates[0] (the script thins G2 on its cue); 1.0 s hold; 1.5 s back by the handoff method
// of P-C2 to the shoulder pose.
export const C3 = { rise: 1.5, pan: 2.0, hold: 1.0, back: 1.5, up: 38, tilt: 6, fov: 0.7 };
function shotC3(raid) {
  const w = raid.world, p = raid.player, py = w.floorAt(p.x, p.z), m = raid.world.prologueData.mates[0];
  const yaw = Math.atan2(Math.cos(p.face), -Math.sin(p.face));   // the runner's handoff look
  const start = shoulderPose(w, p.x, py, p.z, yaw, HANDOFF_PITCH, {});
  const t1 = C3.rise, t2 = t1 + C3.pan, t3 = t2 + C3.hold, god = { fov: C3.fov, ext: 40, dof: 0.2 };
  const over = (x, y, z) => key(0, P(x, y + C3.up, z + C3.tilt), P(x, y, z - 0.5), god);
  return {
    end: t3, handoffTime: C3.back,
    keys: [
      { ...start, at: 0, fov: SHOULDER_FOV, cut: SHOULDER_CUT, dof: SHOULDER_DOF, ext: SHADOW_EXT.shoulder, focus: { x: p.x, z: p.z, y: py + 1.2 } },
      { ...over(p.x, py, p.z), at: t1, focus: { x: p.x, z: p.z, y: py } },
      { ...over(m.x, m.y, m.z), at: t2, focus: { x: m.x, z: m.z, y: m.y } },
      { ...over(m.x, m.y, m.z), at: t3, focus: { x: m.x, z: m.z, y: m.y }, ease: 'linear' },
    ],
    onFrame: (t, r) => { stage(r, { aircraft: null, pulse: null, puppets: null }); },
  };
}

// ---------------------------------------------------------------- P-END · the ending shot (7.9)
// Low at the south edge of the pad, 0.9 m off the concrete, looking north: nearly P-C1's eye. The
// helicopter lifts with the four aboard, turns north and climbs out over the city; the camera tilts
// up after it until the frame is the skyline and the Lantern; then 1.5 s to black.
export const END = { shot: 5.5, fade: 1.5, eye: [147, 0.9, 89], fov: 1.0, frame: { bearing: 0.2, pitch: 0.38 } };
// Where the stand-in hull is, s seconds after liftOff (the path of render/prologue-props.js heloPose).
export function heloAt(D, s) {
  const L = D.lz, ul = clamp01(s / 14);
  return P(L.x, L.y + 3.4 + 70 * ul ** 1.6, L.z - 230 * ul * ul);
}
function shotEnd(raid) {
  const w = raid.world, D = w.prologueData, L = D.lz;
  const eye = P(END.eye[0], L.y + END.eye[1], END.eye[2]), far = 300;
  const sky = P(eye.x + Math.sin(END.frame.bearing) * far, eye.y + Math.tan(END.frame.pitch) * far, eye.z - Math.cos(END.frame.bearing) * far);
  const base = { fov: END.fov, ext: 40, focus: { x: L.x, z: L.z, y: L.y + 3 }, dof: 0.15 };
  // Follows the hull up for 3 s, then settles on the skyline and the Lantern (the banner's frame).
  const toward = (s) => { const h = heloAt(D, s), d = Math.hypot(h.x - eye.x, h.y - eye.y, h.z - eye.z); return P(eye.x + ((h.x - eye.x) / d) * far, eye.y + ((h.y - 1.2 - eye.y) / d) * far, eye.z + ((h.z - eye.z) / d) * far); };
  const look = (s) => { const k = smooth(span(s, 1.6, 3.6)), a = toward(s); return P(lerp(a.x, sky.x, k), lerp(a.y, sky.y, k), lerp(a.z, sky.z, k)); };
  return {
    handoff: false, end: END.shot + END.fade,
    keys: [
      ...track(0, 3.6, 0.2, (s) => key(s, eye, look(s), base)),
      key(END.shot, eye, sky, { ...base, ease: 'linear' }),
      key(END.shot + END.fade, eye, sky, { ...base, black: 1, ease: 'linear' }),
    ],
    // The four are aboard: the operator's body is no longer on the pad.
    onFrame: (t, r) => { stage(r, { aircraft: null, pulse: null, puppets: null }); if (r.player) r.player.hidden = true; },
  };
}

// What a shot puts on the raid for the renderer. Only this module writes these fields.
function stage(raid, { aircraft, pulse, puppets }) {
  raid.prologueAircraft = aircraft ? { poses: aircraft, pulse } : pulse ? { poses: {}, pulse } : null;
  raid.prologuePuppets = puppets && puppets.length ? puppets : null;
}

export const PROLOGUE_SHOTS = { 'P-C1': shotC1, 'P-C2': shotC2, 'P-C3': shotC3, 'P-END': shotEnd };
