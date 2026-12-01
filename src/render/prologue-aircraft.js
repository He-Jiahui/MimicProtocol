// The aircraft, whole (DESIGN.md 7.6, P-C1): a four-engine military transport, seen only far off
// and at night. A dark body, navigation lights, lit cabin windows. It comes apart into the five
// sections the hill holds: the west cabin (the nose and forward cabin), the east cabin (the wing
// box, the starboard wing and the port inner wing), the armory, the tail (the fin and one engine)
// and the port outer wing panel.
//
// Each section is a list of parts in the aircraft's own frame (x to starboard, y up, nose toward
// -z) round its own pivot, so a later package can fly the whole on a spline and then move each
// section on its own (ALLOC PR-F5). This module draws; it does not fly anything.
//
//   aircraftPoses(pose, split) -> { west, east, armory, tail, wing }: each section's world pose
//     when the aircraft is whole at pose { x, y, z, yaw, pitch, roll } (yaw 0: nose to the north),
//     with split[name] = { dx, dy, dz, yaw, pitch, roll } moving a section off its place (in the
//     aircraft's frame).
//   drawAircraft(scene, poses, t): draw the sections at those poses.

import { MAT, SHAPE } from '../sim/emit.js';
import { Q0, part, rod, qAxis, qMul, qRot, qYPR, squadMark } from '../sim/prologue-props.js';

const { BOX, SPHERE } = SHAPE;
const E = MAT.EMISSIVE, GLOSS = MAT.GLOSS;
const BODY = [0.07, 0.075, 0.085], BELLY = [0.055, 0.06, 0.068], WARM = [1.0, 0.78, 0.45];
const R = 2.0;

function windows(out, z0, z1) { for (let z = z0; z < z1; z += 1.25) for (const s of [-1, 1]) out.push(part(BOX, [s * (R + 0.01), 0.45, z], [0.03, 0.3, 0.36], WARM, { m: E, e: 2.2 })); }
function nacelle(out, x) {
  out.push(rod([x, 0.95, -5.6], [x, 0.95, -1.4], 0.72, BODY));
  out.push(part(BOX, [x, 1.45, -2.6], [0.3, 0.5, 3.2], BODY));
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.3; out.push(part(BOX, [x + Math.cos(a) * 0.95, 0.95 + Math.sin(a) * 0.95, -5.75], [0.24, 1.9, 0.06], BELLY, { q: qAxis(0, 0, 1, a + Math.PI / 2) })); }
}

// [pivot, parts] per section, in the aircraft's frame.
export const AIRCRAFT = (() => {
  const S = {};
  let o = [];
  o.push(part(SPHERE, [0, -0.1, -16.2], [4.0, 3.8, 5.4], BODY));
  o.push(rod([0, 0, -16], [0, 0, -7], R, BODY));
  o.push(part(BOX, [0, 0.95, -16.6], [2.2, 0.45, 1.3], [0.2, 0.3, 0.38], { m: E, e: 0.6 }));
  windows(o, -13.5, -7.2);
  S.west = { pivot: [0, 0, -11.5], parts: o };
  o = [];
  o.push(rod([0, 0, -7], [0, 0, 2], R, BODY));
  windows(o, -6.6, 1.8);
  o.push(part(BOX, [-8.5, 1.65, -1.0], [13.0, 0.45, 4.2], BODY), part(BOX, [11.5, 1.65, -1.0], [19.0, 0.45, 4.2], BODY));
  for (const x of [-6.5, 6.5, 12.5]) nacelle(o, x);
  o.push(part(SPHERE, [21.0, 1.65, -1.6], [0.35, 0.35, 0.35], [0.15, 1.0, 0.35], { m: E, e: 6 }));
  o.push(part(SPHERE, [0, 2.15, -1.0], [0.3, 0.2, 0.3], [1.0, 0.12, 0.1], { m: E, e: 5 }));
  S.east = { pivot: [0, 0.6, -2.5], parts: o };
  o = [];
  o.push(rod([0, 0, 2], [0, 0, 13], R, BODY));
  windows(o, 2.4, 12.6);
  o.push(...squadMark([0, 0, 0], 0.7).map((p) => ({ ...p, p: qRot(qAxis(0, 1, 0, Math.PI / 2), p.p).map((v, i) => v + [-R - 0.02, -0.2, 6.5][i]), q: qMul(qAxis(0, 1, 0, Math.PI / 2), p.q) })));
  S.armory = { pivot: [0, 0, 7.5], parts: o };
  o = [];
  o.push(rod([0, 0, 13], [0, 0.2, 16], 1.85, BODY), rod([0, 0.2, 16], [0, 0.6, 18], 1.3, BODY), rod([0, 0.6, 18], [0, 0.9, 19.5], 0.7, BODY));
  o.push(part(BOX, [0, 4.4, 17.4], [0.3, 5.2, 3.4], BODY, { q: qAxis(1, 0, 0, 0.32) }));
  o.push(part(BOX, [0, 6.9, 18.6], [12.5, 0.25, 2.2], BODY));
  o.push(part(SPHERE, [0, 0.9, 19.9], [0.3, 0.3, 0.3], [1, 1, 1], { m: E, e: 4 }));
  nacelle(o, -12.5);
  S.tail = { pivot: [0, 1.5, 16], parts: o };
  o = [];
  o.push(part(BOX, [-18.0, 1.65, -1.0], [6.0, 0.4, 4.0], BODY));
  o.push(part(SPHERE, [-21.0, 1.65, -1.6], [0.35, 0.35, 0.35], [1.0, 0.12, 0.08], { m: E, e: 6 }));
  S.wing = { pivot: [-18, 1.65, -1], parts: o };
  return S;
})();

export function aircraftPoses(pose, split = {}) {
  const q = qYPR(pose.yaw || 0, pose.pitch || 0, pose.roll || 0), out = {};
  for (const [name, s] of Object.entries(AIRCRAFT)) {
    const d = split[name] || {}, v = qRot(q, [s.pivot[0] + (d.dx || 0), s.pivot[1] + (d.dy || 0), s.pivot[2] + (d.dz || 0)]);
    out[name] = { x: pose.x + v[0], y: pose.y + v[1], z: pose.z + v[2], q: qMul(q, qYPR(d.yaw || 0, d.pitch || 0, d.roll || 0)) };
  }
  return out;
}

// Draw the sections given (any subset). Each blinks its own lights.
export function drawAircraft(sc, poses, t) {
  const keep = sc.by;
  sc.by = 0;
  for (const [name, pose] of Object.entries(poses)) {
    const s = AIRCRAFT[name];
    if (!s || !pose) continue;
    const q = pose.q || Q0;
    for (const p of s.parts) {
      const v = qRot(q, [p.p[0] - s.pivot[0], p.p[1] - s.pivot[1], p.p[2] - s.pivot[2]]), qq = qMul(q, p.q);
      let e = p.e;
      if (p.m === E && p.e >= 4) e = (t * 1.2 + p.p[0] * 0.01) % 1 < 0.12 ? p.e * 1.6 : p.e * 0.25;   // strobes and beacons blink
      sc.emit(p.s, pose.x + v[0], pose.y + v[1], pose.z + v[2], p.k[0], p.k[1], p.k[2], qq[0], qq[1], qq[2], qq[3], p.m + 16, p.c, e, p.u);
      if (p.m === E && p.e >= 4) sc.glow(pose.x + v[0], pose.y + v[1], pose.z + v[2], 2.2, p.c, e > p.e ? 2.5 : 0.7);
    }
  }
  sc.by = keep;
}
