// The prologue's set pieces that change, and the scene's lights (DESIGN.md 7.5, 7.6, 2.5 P-S1 and
// the third rescue of P-T6, 7.9's helicopter stand-in, 3.14; ALLOC PR-F4, contract H5).
//
// The sheet carries what never moves (src/sim/prologue-props.js dressSetPieces). This module draws,
// each frame, what a prologue event changes, from the same part lists and poses:
// - the case and its cyan strobe, once a second, until a script hides it (setPieces.case = false);
// - the signal point: nothing until signalPlaced, then a dark tripod mast with a ring at its head;
//   on signalLit the ring lights cyan-white and a thin beam rises;
// - the boulder, whole, until 'boulder': then its seven pieces fly to rest against the cut's walls;
// - the tail section's fin and fire: small flames until 'wreck'; on that frame a flash, a 0.9 shake
//   and burning debris, the fin folds and the fire burns high for the rest of the prologue;
// - the three teammates, on their side with an amber chest beacon pulsing once every two seconds,
//   until mateUp (+ i) stands one up;
// - the wing panel's low fire and the two cabins' fires;
// - the pad flood on the lookout frame once lzLit (the studs are prologue-marks.js's);
// - the helicopter (the Rooftop Dropship's dark hull as a stand-in) from heloArrive, with its
//   searchlight travelling as a moving light; lower over the pad on board; away north on liftOff;
// - the aircraft, whole or in sections, when a cutscene sets raid.prologueAircraft (PR-F5).
//
// Lights (7.5): about 21 point lights in all, given to the frame beside its moving lights
// (scene.extra) when they are within the reach the frame takes static lights from. With the operator's light and
// the frame's flashes that stays well inside MAX_LIGHTS (40). Cold is the forest, warm is the
// wreckage, cyan is Command, green is the way out.
//
// State comes from the H5 events (noteSetPiece in handleEvents). A script restoring a checkpoint
// without replaying them can say it outright: raid.boulderBroken (breakBoulder) and
// raid.wreckBlown (blowWreck) are read as already done, and raid.setPieces = { case, signal: {x, z}
// | null, signalLit, mates: [bool, bool, bool], lz, helo: null | 'arrive' | 'board' | 'lift' }
// overrides any key it names.

import { MAT, SHAPE, SUB } from '../sim/emit.js';
import { CLASSES } from '../sim/data.js';
import { terrainAt } from '../sim/terrain.js';
import { HELO_LOWER_TIME } from '../sim/prologue-squad.js';
import { padStuds } from '../sim/prologue-world.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { WEAR, tailoredBody } from './wardrobe.js';
import { FX } from './field-events.js';
import { drawAircraft, aircraftPoses } from './prologue-aircraft.js';
import { drawStaged } from './prologue-puppets.js';
import {
  COL, Q0, part, rod, place, qAxis, qRot, qYPR, finParts, finPose, FIN_FOLD, TAIL_SECTION, CABIN, cabinPose, WING_FIRES, wingPose,
  boulderRest, boulderWhole, BOULDER_PIECES, BOULDER_BREAK, armoryPose, ARMORY_TUBE, floodAt,
} from '../sim/prologue-props.js';

const { BOX, SPHERE, CYL } = SHAPE;
const P = MAT.PLAIN, E = MAT.EMISSIVE, GLOSS = MAT.GLOSS;
const ARM = 6, RUB = 9;   // plain-material sub types, as scene.js names them
const LONG_AGO = -1e9;
const ease = (u) => 1 - (1 - u) ** 3;
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ---- State ----
const seen = new WeakMap();   // raid -> what the set-piece events have done, and when (scene time)
function memo(raid) { let m = seen.get(raid); if (!m) seen.set(raid, (m = { up: [] })); return m; }

// handleEvents hook. The third rescue's flash, debris and the 0.9 kick happen here, on the frame
// the 'wreck' event is handled; the explosion that comes with it (blowWreck) is the scene's own
// 'explode' handling.
export function noteSetPiece(sc, raid, e) {
  if (!raid?.world?.prologueData || e.t !== 'prologue') return;
  const m = memo(raid), now = sc.time, D = raid.world.prologueData;
  switch (e.what) {
    case 'signalPlaced': m.signal ??= { x: e.x ?? D.signal.x, z: e.z ?? D.signal.z, at: now }; break;
    case 'signalLit': m.lit ??= now; break;
    case 'boulder':
      if (m.boulder === undefined) {
        m.boulder = now;
        const B = D.boulder;
        sc.ey = B.y;
        sc.burst(B.x, 1.4, B.z + 0.8, 46, 7, 0.9, 0.16, [0.5, 0.46, 0.42], 9);
        sc.ey = 0;
      }
      break;
    case 'wreck':
      if (m.wreck === undefined) {
        m.wreck = now;
        const x = e.x ?? D.wreck.x, z = e.z ?? D.wreck.z;
        sc.ey = D.wreck.y;
        sc.kick(0.9);
        sc.flash(x, 4, z, [1.0, 0.86, 0.62], 46, 9, 0.7);
        sc.burst(x, 2.5, z, 70, 15, 1.6, 0.32, [1.0, 0.5, 0.15], 9);
        sc.shock(x, z, 14, [1.0, 0.55, 0.2], 0.8, 3);
        sc.ey = 0;
      }
      break;
    case 'mateUp': if (e.i >= 0 && e.i < 3) m.up[e.i] ??= now; break;
    case 'lzLit': m.lz ??= now; break;
    case 'heloArrive': m.helo ??= now; break;
    case 'board': m.board ??= now; break;
    case 'liftOff': m.lift ??= now; break;
    default: break;   // 'gate': the banks are prologue-world.js's and mist-banks.js's; no prop changes
  }
}

// What stands now. Times are in scene time; LONG_AGO means "done before this raid was drawn".
export function setPieceState(raid) {
  const m = seen.get(raid) || { up: [] }, o = raid.setPieces || {}, D = raid.world.prologueData;
  const flag = (v, t) => (v === undefined ? t ?? null : v ? t ?? LONG_AGO : null);
  const helo = o.helo !== undefined ? o.helo : null;
  return {
    case: o.case ?? true,
    signal: o.signal !== undefined ? (o.signal ? { x: o.signal.x ?? D.signal.x, z: o.signal.z ?? D.signal.z, at: LONG_AGO } : null) : m.signal || null,
    lit: flag(o.signalLit, m.lit),
    boulder: m.boulder ?? (raid.boulderBroken ? LONG_AGO : null),
    wreck: m.wreck ?? (raid.wreckBlown !== undefined ? LONG_AGO : null),
    up: [0, 1, 2].map((i) => flag(o.mates?.[i], m.up[i])),
    lz: flag(o.lz, m.lz),
    helo: o.helo !== undefined ? (helo ? LONG_AGO : null) : m.helo ?? null,
    board: m.board ?? (helo === 'board' || helo === 'lift' ? LONG_AGO : null),
    lift: m.lift ?? (helo === 'lift' ? LONG_AGO : null),
  };
}

// ---- Small pieces, as part lists (local frames on the floor) ----
const CASE = { yaw: 0.5, roll: 0.06 };
function caseParts(strobe) {
  const out = [
    part(BOX, [0, 0.15, 0], [0.7, 0.28, 0.45], COL.case),
    part(BOX, [0, 0.15, 0], [0.72, 0.05, 0.47], COL.rib),
    part(BOX, [0, 0.31, 0], [0.24, 0.04, 0.05], COL.steel),
    part(BOX, [0.02, 0.292, 0.1], [0.3, 0.004, 0.05], COL.stencil),
    part(BOX, [-0.05, 0.292, 0.02], [0.16, 0.004, 0.05], COL.stencil),
  ];
  for (const s of [-1, 1]) out.push(part(BOX, [s * 0.2, 0.2, 0.235], [0.06, 0.06, 0.02], COL.steel));
  out.push(part(SPHERE, [0.3, 0.32, -0.17], [0.09, 0.07, 0.09], COL.cyan, { m: E, e: strobe ? 9 : 0.35 }));
  return out;
}
function mastParts(lit) {
  const out = [], col = lit ? COL.signal : [0.2, 0.22, 0.24];
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; out.push(rod([Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42], [0, 0.72, 0], 0.025, COL.steel)); }
  out.push(rod([0, 0.02, 0], [0, 1.3, 0], 0.028, COL.steel));
  out.push(part(BOX, [0, 0.62, 0.05], [0.16, 0.22, 0.1], COL.case), part(SPHERE, [0, 0.66, 0.105], [0.04, 0.04, 0.02], lit ? COL.cyan : [0.1, 0.12, 0.12], { m: E, e: lit ? 5 : 0.2 }));
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    out.push(part(BOX, [Math.cos(a) * 0.17, 1.34, Math.sin(a) * 0.17], [0.03, 0.035, 0.115], col, { q: qAxis(0, 1, 0, -a), m: lit ? E : P, e: lit ? 4.5 : 0 }));
  }
  return out;
}
// The stand-in hull: the dark hull the renderer draws for the Rooftop Dropship (scene.js
// drawJobs), nose along +x, with a searchlight under the nose.
function heloParts(t) {
  const out = [
    part(BOX, [0, 0, 0], [9, 1.6, 4.2], [0.08, 0.09, 0.11], { u: ARM }),
    part(BOX, [3.6, 0.4, 0], [2.6, 1.0, 2.2], [0.03, 0.05, 0.07], { m: GLOSS }),
    part(CYL, [3.0, -0.95, 0], [0.5, 0.3, 0.5], COL.steel),
    part(SPHERE, [3.0, -1.12, 0], [0.4, 0.14, 0.4], [1, 1, 1], { m: E, e: 6 }),
  ];
  for (const [ox, oz] of [[-3.5, -2.6], [3.5, -2.6], [-3.5, 2.6], [3.5, 2.6]]) out.push(part(CYL, [ox, 0.9, oz], [3.0, 0.06, 3.0], [0.2, 0.21, 0.23], { q: qAxis(0, 1, 0, t * 30) }));
  return out;
}

// ---- Fire and smoke (sprites) ----
function fire(sc, x, y, z, size, t, seed, k = 1) {
  for (let j = 0; j < 3; j++) {
    const u = (t * 0.95 + j / 3 + seed * 0.37) % 1, a = seed * 2.3 + j * 2.1, rr = size * 0.28;
    const f = (1 - u) * k * (0.85 + 0.15 * Math.sin(t * 17 + seed * 3 + j));
    sc.sprite(x + Math.cos(a) * rr, y + u * size * 0.85, z + Math.sin(a) * rr, size * (0.5 + 0.35 * u), 1.0 * f, 0.46 * f, 0.13 * f, FX.fire, u, seed * 7 + j);
  }
  sc.glow(x, y + size * 0.35, z, size * 1.7, COL.fire, 0.16 * k * (0.85 + 0.15 * Math.sin(t * 9 + seed)));
}
function smoke(sc, x, y, z, size, t, seed, k = 1) {
  for (let j = 0; j < 2; j++) {
    const u = (t * 0.09 + j / 2 + seed * 0.21) % 1, f = Math.sin(u * Math.PI) * 0.5 * k;
    sc.sprite(x + Math.sin(seed + u * 3) * size * u, y + u * size * 7, z + Math.cos(seed * 1.7 + u * 2) * size * u * 0.6, size * (0.9 + 2.2 * u), 0.13 * f, 0.12 * f, 0.115 * f, FX.smoke, u, seed + j);
  }
}
const flicker = (t, seed) => 0.82 + 0.12 * Math.sin(t * 13 + seed) + 0.06 * Math.sin(t * 31 + seed * 2.7);
// Teammate beacons pulse once every two seconds; the case strobe ticks once a second.
export const beaconPulse = (t, i = 0) => { const u = (t + i * 0.37) % 2; return 0.12 + 0.88 * Math.max(0, 1 - u / 0.45) ** 2; };
export const strobeOn = (t) => t % 1 < 0.09;

// ---- Where things are this frame ----
const world = (pose, v) => { const r = qRot(pose.q, v); return [pose.x + r[0], pose.y + r[1], pose.z + r[2]]; };
export function tailFireAt(D) { return TAIL_SECTION.fires.map(([x, y, z]) => [D.wreck.x + x, D.wreck.y + y, D.wreck.z + z]); }
export function cabinFireAt(w, D) { return ['west', 'east'].flatMap((side) => CABIN.fires.map((f) => world(cabinPose(w, D.wrecks[side], side), f))); }
export function wingFireAt(w, D) { return WING_FIRES.map((f) => world(wingPose(w, D.tree), f)); }
export function mateAt(raid, i) {
  const D = raid.world.prologueData, o = raid.squad?.[i] ?? raid.setPieces?.mates?.[i], m = D.mates[i];
  return o && typeof o === 'object' ? { x: o.x, z: o.z, y: terrainAt(raid.world, o.x, o.z), face: o.face } : m;
}
// The helicopter: in from the north to a hover over the pad, lower over it to board, then up and
// away north. Its searchlight wanders ahead of it, then finds the operator, then the pad.
export function heloPose(s, now, D, p) {
  if (s.helo == null) return null;
  const L = D.lz, ua = clamp((now - s.helo) / 10, 0, 1), ea = ease(ua);
  let x = lerp(L.x + 35, L.x, ea), y = lerp(L.y + 75, L.y + 13, ea) + Math.sin(now * 0.9) * 0.35, z = lerp(L.z - 190, L.z, ea), yaw = -Math.PI / 2;
  let tx = lerp(x + 6 * Math.sin(now * 0.6), p.x, smoothstep(0.55, 1, ua)), tz = lerp(z + 16 + 6 * Math.cos(now * 0.45), p.z, smoothstep(0.55, 1, ua)), k = 1;
  if (s.board != null) {
    const ub = smoothstep(0, 1, (now - s.board) / HELO_LOWER_TIME);
    y = lerp(y, L.y + 3.4, ub); tx = lerp(tx, L.x, ub); tz = lerp(tz, L.z, ub);
  }
  if (s.lift != null) {
    const ul = clamp((now - s.lift) / 14, 0, 1);
    y += 70 * ul ** 1.6; z -= 230 * ul * ul; yaw += Math.PI * smoothstep(0, 0.4, ul);
    k = 1 - smoothstep(0, 0.15, ul);
  }
  return { x, y, z, yaw, beam: { x: tx, z: tz, k } };
}

// ---- The lights (7.5) ----
// Every set-piece light of this frame, [x, y, z, radius, r, g, b, intensity], before the reach
// test. Pure: what the light-count test reads.
export function setPieceLightList(raid, now, t = now) {
  const w = raid.world, D = w.prologueData, s = setPieceState(raid), out = [];
  const add = (p, r, c, i) => out.push([p[0], p[1], p[2], r, c[0], c[1], c[2], i]);
  // The armory: the cyan work light inside, and its spill through the hatch. Nothing warm here.
  const dip = hash(Math.floor(t * 9), 3) < 0.035 ? 0.25 : 1, A = armoryPose(D), wl = world(A, ARMORY_TUBE.light);
  add([wl[0], wl[1] - 0.3, wl[2]], 9, COL.cyan, 1.6 * dip);
  add([D.hatch.x, D.hatch.y + 1.3, D.hatch.z + 1.6], 6, [0.6, 0.85, 1.0], 0.7 * dip);
  const wf = wingFireAt(w, D)[0];
  add([wf[0], wf[1] + 0.6, wf[2]], 8, COL.fire, 1.5 * flicker(t, 1));
  if (s.case) add([D.box.x, D.box.y + 0.5, D.box.z], 6, COL.cyan, strobeOn(t) ? 3 : 0);
  if (s.signal && s.lit != null) add([s.signal.x, terrainAt(w, s.signal.x, s.signal.z) + 1.45, s.signal.z], 8, COL.signal, 1.8 + 0.15 * Math.sin(t * 3));
  for (let i = 0; i < 3; i++) if (s.up[i] == null) { const m = mateAt(raid, i); add([m.x, m.y + 0.4, m.z], 4.5, COL.amber, 1.7 * beaconPulse(t, i)); }
  const high = s.wreck != null, flare = high ? Math.max(0, 1 - (now - s.wreck) / 2.5) : 0;
  tailFireAt(D).forEach((p, i) => add([p[0], p[1] + (high ? 1.5 : 0.4), p[2]], high ? [24, 17, 17][i] : [7, 6, 5][i], COL.fire, (high ? 2.6 + 2 * flare : 1.0) * flicker(t, 4 + i)));
  for (const [k, p] of cabinFireAt(w, D).entries()) add([p[0], p[1] + 1.2, p[2]], 12, COL.fire, 2.0 * flicker(t, 9 + k));
  if (s.lz != null) {
    const k = 1.1 + 0.3 * Math.sin(t * 2.5);
    for (const [x, z] of padStuds()) add([x, terrainAt(w, x, z) + 0.3, z], 3, COL.green, k);
    const f = floodAt(w);
    add([f[0] - 1, f[1], f[2] + 5], 13, COL.flood, 1.4);
  }
  const H = heloPose(s, now, D, raid.player);
  if (H && H.beam.k > 0) add([H.beam.x, terrainAt(w, H.beam.x, H.beam.z) + 3, H.beam.z], 11, [0.9, 0.95, 1.0], 1.9 * H.beam.k);
  return out;
}

// The frame's hook: the lights the frame can use, with the reach the scene uses to choose static
// lights (round the light focus: 130 m over the shoulder, 75 m from above). The scene puts them
// after its moving lights (scene.extra), before the static ones.
export function setPieceLights(sc, raid, t) {
  const out = [];
  if (!raid.world.prologueData) return out;
  const c = sc.cam, p = raid.player, F = c.free?.focus;
  const lx = F ? F.x : c.free ? p.x : c.shoulder ? p.x + c.fwd[0] * 14 : c.tx, lz = F ? F.z : c.free ? p.z : c.shoulder ? p.z + c.fwd[2] * 14 : c.tz, lim = c.shoulder ? 130 : 75;
  for (const L of setPieceLightList(raid, sc.time, t)) if (Math.hypot(L[0] - lx, L[2] - lz) - L[3] * 0.5 < lim) out.push(L);
  return out;
}

// ---- Drawing ----
export function drawSetPieces(sc, raid, t) {
  const w = raid.world, D = w.prologueData;
  if (!D) return;
  const s = setPieceState(raid), now = sc.time, keep = sc.by;
  const cut = (shape, x, y, z, sx, sy, sz, q, m, c, e, u) => sc.emit(shape, x, y, z, sx, sy, sz, q[0], q[1], q[2], q[3], m + 16, c, e, u);
  sc.by = 0;

  // The case on the trail, its strobe once a second.
  if (s.case) {
    const on = strobeOn(t), B = D.box;
    place(cut, caseParts(on), { x: B.x, y: B.y, z: B.z, q: qYPR(CASE.yaw, 0, CASE.roll) });
    if (on) { const v = qRot(qYPR(CASE.yaw, 0, CASE.roll), [0.3, 0.33, -0.17]); sc.glow(B.x + v[0], B.y + v[1], B.z + v[2], 1.1, COL.cyan, 2.2); }
  }
  // The signal point: placed (unlit), then lit, with its beam.
  if (s.signal) {
    const { x, z } = s.signal, y = terrainAt(w, x, z) + (Math.hypot(x - D.signal.x, z - D.signal.z) < 0.9 ? 0.12 : 0), lit = s.lit != null;
    place(cut, mastParts(lit), { x, y, z, q: Q0 });
    if (lit) {
      const k = Math.min(1, (now - s.lit) / 0.6), hum = 0.9 + 0.1 * Math.sin(t * 3);
      sc.glow(x, y + 1.34, z, 0.9, COL.signal, 1.6 * k * hum);
      sc.streak(x, y + 1.36, z, x, y + 1.36 + 70 * k, z, 0.1, COL.signal, 0.55 * k * hum);
      sc.streak(x, y + 1.36, z, x, y + 1.36 + 70 * k, z, 0.35, COL.signal, 0.12 * k * hum);
    }
  }
  // The boulder, whole; or its seven pieces flying to the walls and lying there.
  const B = D.boulder, whole = boulderWhole(B);
  if (s.boulder == null) BOULDER_PIECES.forEach((p, i) => place(cut, [part(BOX, [0, 0, 0], p.k, COL.boulder[p.c], { u: SUB.STONE })], whole[i]));
  else {
    const u = clamp((now - s.boulder) / BOULDER_BREAK.time, 0, 1), e = ease(u), rest = boulderRest(w, B);
    BOULDER_PIECES.forEach((p, i) => {
      const a = whole[i], b = rest[i], spin = Math.sin(Math.PI * u) * (i % 2 ? 1 : -1);
      const ypr = p.ypr.map((v, j) => v + (p.rypr[j] - v) * e + spin * [1.6, 1.1, 0.8][j]);
      const pose = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) + BOULDER_BREAK.arc * Math.sin(Math.PI * u), z: lerp(a.z, b.z, e), q: u < 1 ? qYPR(...ypr) : b.q };
      place(cut, [part(BOX, [0, 0, 0], p.k, COL.boulder[p.c], { u: SUB.STONE })], pose);
    });
    if (now - s.boulder < 4) { const k = 1 - (now - s.boulder) / 4; for (let j = 0; j < 4; j++) smoke(sc, B.x + (j - 1.5) * 1.1, B.y + 0.4, B.z + 0.5, 1.2, t, 30 + j, k * 1.4); }
  }
  // The tail section: the fin (folding at the third rescue) and its fire, small then high.
  const high = s.wreck != null, fu = high ? clamp((now - s.wreck) / FIN_FOLD.time, 0, 1) : 0;
  place(cut, finParts(high ? clamp((now - s.wreck) / 2, 0, 1) : 0), finPose(D, high ? ease(fu) : 0));
  tailFireAt(D).forEach((p, i) => {
    if (!high) { fire(sc, p[0], p[1] - 0.3, p[2], [1.1, 0.95, 0.7][i], t, 40 + i); return; }
    const big = [3.6, 2.8, 2.4][i];
    fire(sc, p[0], p[1] - 0.6, p[2], big, t, 40 + i); fire(sc, p[0] + 0.8, p[1] + big * 0.4, p[2] - 0.5, big * 0.7, t * 1.1, 50 + i);
    smoke(sc, p[0], p[1] + big, p[2], 2.4, t, 60 + i, 1.2);
  });
  if (high) {
    // Burning debris thrown round the tail section.
    for (let k = 0; k < 6; k++) {
      const a = hash(k, 7) * Math.PI * 2, d = 6 + hash(k, 8) * 7, x = D.wreck.x + Math.cos(a) * d, z = D.wreck.z + Math.sin(a) * d;
      fire(sc, x, terrainAt(w, x, z), z, 0.55 + hash(k, 9) * 0.4, t, 70 + k);
    }
    sc.glow(D.wreck.x, D.wreck.y + 8, D.wreck.z, 16, COL.fire, 0.18);
  }
  // The wing panel's low fire, and the far cabins burning in open ground (their glow and smoke
  // rise over the banks: the "glow through the mist" of the trail).
  wingFireAt(w, D).forEach((p, i) => { fire(sc, p[0], p[1], p[2], 0.85, t, 80 + i); smoke(sc, p[0], p[1] + 0.8, p[2], 0.8, t, 85 + i, 0.8); });
  cabinFireAt(w, D).forEach((p, i) => { fire(sc, p[0], p[1], p[2], 2.4, t, 90 + i); fire(sc, p[0] + 0.7, p[1] + 1.4, p[2], 1.8, t * 1.1, 95 + i); fire(sc, p[0] - 0.8, p[1] + 2.2, p[2] + 0.3, 1.3, t * 0.9, 97 + i); smoke(sc, p[0], p[1] + 2, p[2], 2.2, t, 100 + i); sc.glow(p[0], p[1] + 11, p[2], 10, COL.fire, 0.1); });
  // The work light's glow inside the armory.
  { const wl = world(armoryPose(D), ARMORY_TUBE.light); sc.glow(wl[0], wl[1] - 0.1, wl[2], 1.1, COL.cyan, 0.5); }
  // The teammates.
  for (let i = 0; i < 3; i++) if (raid.squad?.[i]?.state !== 'boarded') drawMate(sc, raid, i, s.up[i] != null, t);
  // The pad flood, lit with the landing zone.
  if (s.lz != null) { const f = floodAt(w); sc.glow(f[0], f[1], f[2], 1.4, COL.flood, 1.6); sc.streak(f[0], f[1], f[2], D.lz.x, D.lz.y + 0.1, D.lz.z, 3.5, COL.flood, 0.035); }
  // The helicopter and its searchlight.
  const H = heloPose(s, now, D, raid.player);
  if (H) {
    const q = qAxis(0, 1, 0, H.yaw);
    place(cut, heloParts(t), { x: H.x, y: H.y, z: H.z, q });
    [[-3.5, -2.6], [3.5, -2.6], [-3.5, 2.6], [3.5, 2.6]].forEach(([ox, oz], j) => { const v = qRot(q, [ox, -0.6, oz]); sc.glow(H.x + v[0], H.y + v[1], H.z + v[2], 0.9, (t * 1.4 + j * 0.25) % 1 < 0.5 ? [1, 0.1, 0.1] : [0.1, 1, 0.3], 2.5); });
    if (H.beam.k > 0) {
      const v = qRot(q, [3.0, -1.15, 0]), gy = terrainAt(w, H.beam.x, H.beam.z);
      sc.streak(H.x + v[0], H.y + v[1], H.z + v[2], H.beam.x, gy + 0.2, H.beam.z, 2.6, [0.75, 0.85, 1.0], 0.06 * H.beam.k);
      sc.streak(H.x + v[0], H.y + v[1], H.z + v[2], H.beam.x, gy + 0.2, H.beam.z, 0.8, [0.85, 0.92, 1.0], 0.1 * H.beam.k);
      sc.ring(H.beam.x, H.beam.z, 3.6, [0.8, 0.88, 1.0], 0.05 * H.beam.k, 0, 0.2, 0, 0, gy + 0.07);
    }
  }
  // The aircraft, when a cutscene puts it in the sky (PR-F5 flies it).
  const air = raid.prologueAircraft;
  if (air) drawAircraft(sc, air.poses || aircraftPoses(air.pose || air, air.split), t);
  drawStaged(sc, raid, t);   // PR-F5: Camera 1's pulse and Camera 2's puppets (render/prologue-puppets.js)
  sc.by = keep;
}

// A teammate in the operator's own gear, without a weapon: on their side with the amber beacon on
// the chest, or (after mateUp) standing, wounded, turned to the operator.
const DOWN = [{ face: 0.6, roll: 1.42 }, { face: 2.3, roll: -1.42 }, { face: -1.0, roll: 1.42 }];
function drawMate(sc, raid, i, up, t) {
  const m = mateAt(raid, i), p = raid.player, id = CLASSES[p.classId] ? p.classId : 'rifleman', cc = CLASSES[id].color;
  const armor = id === 'blade' ? [0.2, 0.18, 0.2] : id === 'toxic' ? [0.2, 0.23, 0.19] : id === 'summoner' ? [0.25, 0.22, 0.17] : [0.19, 0.22, 0.26];
  const cloth = id === 'blade' ? [0.09, 0.07, 0.09] : id === 'toxic' ? [0.11, 0.13, 0.1] : [0.08, 0.09, 0.11], dark = [0.05, 0.055, 0.065];
  sc.by = m.y;
  let J;
  if (!up) {
    const d = DOWN[i];
    sc.begin(m.x, m.z, d.face, 0, 0, d.roll, 0.2);
    J = sc.rig({ s: 1, a: 0, m: 0, crouch: 0.2, lean: 0.4, stance: 0.2, hr: [0.22, -0.42, 0.28], hl: [-0.3, -0.26, 0.32], nod: 0.3 });
  } else {
    const face = m.face ?? Math.atan2(p.z - m.z, p.x - m.x);
    sc.begin(m.x, m.z, face);
    const mate = raid.squad?.[i], phase = mate?.phase ?? 0;
    // An uneven stride in the existing wounded pose: linger on one foot.
    J = sc.rig({ s: 1, a: phase + Math.sin(phase) / 2, m: mate?.moving ? 1 : 0, crouch: 0.07, lean: 0.2 + 0.02 * Math.sin(t * 1.3 + i), stance: 0.3, hr: [0.16, -0.12, 0.16], hl: null, nod: 0.08 });
  }
  tailoredBody(sc, J, cloth, cloth, dark, 0, 1.06, 0.7);
  for (let k = 0; k < 2; k++) {
    const s = k ? 1 : -1;
    sc.plate(J.hip[k], J.kn[k], 0.5, s * 0.055, 0.04, 0.15, 0.27, 0.12, armor, 0, ARM, WEAR.carrier);
    sc.plate(J.kn[k], J.ft[k], 0.42, 0, 0.045, 0.12, 0.3, 0.095, armor, 0, ARM, WEAR.carrier);
    sc.blob(J.ft[k][0], J.ft[k][1] - 0.035, J.ft[k][2] + 0.07, 0.155, 0.18, 0.31, P, dark, 0, RUB, WEAR.boot);
    sc.blob(J.sh[k][0] + s * 0.03, J.sh[k][1] + 0.03, J.sh[k][2], 0.18, 0.15, 0.2, P, armor, 0, ARM, WEAR.mantle);
    sc.plate(J.el[k], J.ha[k], 0.45, 0, 0, 0.11, 0.2, 0.11, armor, 0, ARM, CYL);
    sc.blob(J.ha[k][0], J.ha[k][1], J.ha[k][2], 0.1, 0.1, 0.12, P, dark, 0, RUB);
  }
  const c = J.chest, d = J.sd, h = J.head;
  sc.blob(0, J.pel[1] + 0.1, J.pel[2], 0.36, 0.07, 0.28, P, dark, 0, RUB, CYL);
  sc.part(WEAR.carrier, 0, c[1] - 0.14, c[2] + 0.115 - d[2] * 0.14, 0.37, 0.34, 0.12, d[0], d[1], d[2], P, armor, 0, ARM);
  sc.part(BOX, 0, c[1] - 0.1, c[2] + 0.166 - d[2] * 0.1, 0.2, 0.025, 0.012, d[0], d[1], d[2], E, cc, up ? 1.5 : 0.4);
  sc.blob(h[0], h[1] - 0.014, h[2], 0.213, 0.25, 0.226, P, [0.4, 0.27, 0.2], 0, SUB.FACE, WEAR.face);
  sc.blob(h[0], h[1] + 0.052, h[2] - 0.018, 0.26, 0.21, 0.29, P, armor, 0, ARM, WEAR.mantle);
  sc.blob(h[0], h[1] + 0.018, h[2] + 0.099, 0.212, 0.069, 0.096, GLOSS, COL.visor, 0);
  // The chest beacon: amber, once every two seconds, while they are down.
  if (!up) {
    const k = beaconPulse(t, i), b = sc.L(0, c[1] - 0.02, c[2] + 0.19), bx = b[0], by = b[1], bz = b[2];
    sc.blob(0, c[1] - 0.02, c[2] + 0.19, 0.09, 0.06, 0.05, E, COL.amber, 1 + 7 * k);
    sc.glow(bx, by + 0.12, bz, 0.45 + 0.6 * k, COL.amber, 0.2 + 1.3 * k);
  }
  sc.by = 0;
}
