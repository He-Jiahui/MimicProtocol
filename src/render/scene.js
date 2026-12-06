import { drawScore, writeScoreShake } from './score-effects.js';
import { artCell, itemArt } from '../ui/icons.js';
import { RailContact } from './rail-contact.js';
import { queueProc, drawProcs } from './binding-effects.js';
import { drawSkillRange } from './skill-range.js';
import { CAST } from './cast-shapes.js';
import { drawShearwake, shearwakePose } from './shearwake.js';
import { drawCastArea, drawEncounterCast, drawOperatorCast, drawPostCast, drawSkillShot, drawBeamCast, drawEnemyCast } from './skill-effects.js';
import { drawCabinDoor, parkedDoorFrame } from './cabin.js';
import { cabinPoint, SEAT_BLEND } from '../sim/parked-cabin.js';
import { WEAR, tailoredBody } from './wardrobe.js';
import { coldStore, drawRainImpact, dropField, storm as weatherStorm, stormAnchor, visibleStars, weatherShare } from './weather.js';
import { FieldEffects, FX, beamKind, drawSockets } from './field-events.js';
// Turns read-only simulation state into GPU instance data: camera, lights,
// rigged characters, props, additive sprites and render-side particles.
//
// Characters are posed on a small skeleton (pelvis, spine, two-bone limbs solved
// with IK) and skinned with tapered capsules, ellipsoids and plates. The frame
// they are built in can pitch and roll, which gives tumbles, flinches and falls.

import { mat4Perspective, mat4LookAt, mat4Mul, mat4Ortho, project, clamp, lerp, smoothstep, hash2 } from '../core/math.js';
import { LURK } from '../sim/lurkers.js';
import { SPRITE_FLOATS, MAX_SPRITES, SHADOW_SIZE } from './gpu.js';
import { MAX_LIGHTS, MAX_BLOBS, GO } from './shaders.js';
import { lampState, roomShare } from './lamps.js';
import { Eye } from './eye.js';
import { LANTERN } from './lantern.js';
import { nightfall } from './nightfall.js';
import { sceneLook } from './look.js';
import { INST_FLOATS, SHAPE, SHAPE_COUNT, MAT } from '../sim/world.js';
import { FALL_KIT } from '../sim/height.js';
import { fallDistance, fallFromRest } from '../sim/drop-motion.js';
import { bodyEntry } from '../sim/gun.js';
import { gunRaycast } from '../sim/gun-cover.js';
import { SUB, SURF } from '../sim/emit.js';
import { activeWing, aircraft, grenadePreview, sentrySite } from '../sim/switchyard.js';
import { routeAhead } from '../sim/route.js';
import { BROOD, webVisible } from '../sim/brood.js';
import { exitInfo } from '../sim/jobs.js';
import { EVENT, EVENT_COL } from '../sim/events.js';
import { OPS } from '../sim/contracts.js';
import { present } from '../sim/towers.js';
import { CLASSES, AFFIXES, RARITY, SCAN_RANGE, ENEMIES } from '../sim/data.js';
import { drawRoster, rosterInk, rosterTop } from './enemies.js';
import { Impacts } from './impacts.js';
import { rampSlabs, RAMP_SLAB } from './ramps.js';
import { mistFrame } from './mist-banks.js';
import { drawGroundMarks, noteGroundMark } from './prologue-marks.js';
import { drawSetPieces, noteSetPiece, setPieceLights } from './prologue-props.js';
import { drawFixture, hasFixture } from './fixtures.js';
import { coverOf, shelterAt, strikeHeight } from './cover.js';
import { PeopleBatch, PEOPLE_CAP } from './people.js';
import { drawCars, vehicleCaps } from './vehicles.js';

const CAP = [6000, 6000, 3000, 9000, 4000, 1200, ...Array(SHAPE_COUNT - 6).fill(0), ...Object.keys(WEAR).map(k => k === 'cloth' ? 2400 : 480), ...vehicleCaps]; // per-shape instance capacity (wedges also skin Shrike wings, 32 each)
const COATS = [[0.2, 0.21, 0.25], [0.26, 0.17, 0.14], [0.14, 0.22, 0.25], [0.3, 0.27, 0.2], [0.11, 0.12, 0.18], [0.32, 0.12, 0.17], [0.16, 0.25, 0.18], [0.3, 0.3, 0.32], [0.08, 0.08, 0.09], [0.36, 0.3, 0.12], [0.42, 0.4, 0.36], [0.1, 0.16, 0.3]];
const SKIN = [[0.58, 0.42, 0.33], [0.4, 0.27, 0.2], [0.68, 0.54, 0.44], [0.3, 0.2, 0.15], [0.62, 0.47, 0.36]];
const HAIR = [[0.04, 0.035, 0.03], [0.1, 0.07, 0.04], [0.22, 0.2, 0.2], [0.3, 0.1, 0.08], [0.06, 0.05, 0.08]];
const MIMIC_COL = {
  ...rosterInk,
  walker: [0.75, 0.08, 0.4], mite: [0.9, 0.25, 0.5], spitter: [0.35, 0.8, 0.15], skitter: [0.7, 0.2, 0.8], brute: [0.8, 0.12, 0.2], hollow: [1.0, 0.45, 0.1],
  mote: [0.3, 0.85, 1.0], lobber: [0.95, 0.75, 0.15], titan: [1.0, 0.25, 0.1], matron: [0.85, 0.1, 0.45], regent: [0.95, 0.5, 0.15], cyst: [0.7, 0.9, 0.2], sac: [0.55, 1.0, 0.25], dummy: [0.3, 0.6, 0.8],
  shrike: [0.62, 0.18, 0.85],
};
// States in which a body still reads as a person (restored: a traced disguise in plain view keeps its coat).
const HUMAN = new Set(['civ', 'flee', 'disguised', 'suspicious']);
const SHELLED = new Set(['mite', 'skitter', 'brute', 'titan', 'matron', 'regent']);
// Combat remnants and calls (doc 64, Package 2): never in a loot colour.
const FRAGMENT_COL = [1, 0.35, 0.5];
// Height just above each revealed body (metres before scale), for markers that hang over it. A
// Shrike's is over its base in the air (e.ay), so its bar and marks follow it up (bodyTop).
export const BODY_TOP = { ...rosterTop, walker: 2.25, mite: 1.0, spitter: 2.6, skitter: 1.95, brute: 3.25, titan: 5.6, hollow: 2.2, mote: 3.45, lobber: 2.65, matron: 6.6, regent: 6.6, cyst: 3.3, dummy: 2.4, shrike: 1.6 };
// A Shrike's ground shadow (doc 33): its radius and darkness as it circles, and how far they grow
// through the dive warning, so the shadow is the warning even where a roof hides the body.
export const SHRIKE_SHADOW = { r: 1.35, k: 0.42, grow: 1.1, dark: 0.45 };
const MAX_PARTICLES = 2200;
// Tint of fog and ambient per district preset (start values, within a tenth of neutral).
export const AIR = { city: [1, 1, 1], homes: [1.1, 1.0, 0.9], fringe: [0.9, 1.08, 0.96], harbor: [0.92, 1.0, 1.1], yards: [0.98, 0.98, 1.04] };
// Direction to the key light, the Lantern (render/lantern.js): high in the north, about 46 degrees up.
export { LANTERN };
// The sky panorama (assets/sky/night.jpg) is turned about the vertical so its brightest cloud,
// measured at u = 0.571 across the image, sits on the Lantern's bearing. That also lands the
// photograph's warm horizon band (u = 0.257) in the west, under the dusk afterglow.
export const PANORAMA_TURN = 0.571 - (Math.atan2(LANTERN[2], LANTERN[0]) / (2 * Math.PI) + 0.5);
// The key light's shadow square: an orthographic box ext metres either side of the focus (fx, fz),
// looking down the light. The box follows the focus in whole shadow-map texels measured across the
// light, so the texel grid stays fixed on the world and a caster's edges do not crawl as the
// operator walks.
export function keyLightFrame(lview, lproj, lvp, fx, fz, ext, size = SHADOW_SIZE) {
  const [Lx, Ly, Lz] = LANTERN, texel = (2 * ext) / size;
  mat4LookAt(lview, Lx * 220, Ly * 220, Lz * 220, 0, 0, 0);
  // Across the light: lview's first two rows; the focus there, and the step to the nearest texel.
  const a = lview[0] * fx + lview[8] * fz, b = lview[1] * fx + lview[9] * fz;
  const da = Math.round(a / texel) * texel - a, db = Math.round(b / texel) * texel - b;
  const tx = fx + lview[0] * da + lview[1] * db, ty = lview[4] * da + lview[5] * db, tz = fz + lview[8] * da + lview[9] * db;
  mat4LookAt(lview, tx + Lx * 220, ty + Ly * 220, tz + Lz * 220, tx, ty, tz);
  mat4Ortho(lproj, -ext, ext, -ext, ext, 20, 460);
  mat4Mul(lvp, lproj, lview);
  return lvp;
}
// The key light's shadow square, half size in metres, for each game camera.
export const SHADOW_EXT = { top: 70, shoulder: 95, free: 14 };
// Where the key light's shadow square sits (x, z) and its half size (ext): round the camera's
// follow point for the game cameras, and round a free camera's focus when it names one, since a
// cutscene's wide shot frames ground far from the operator (risk R18; render/cutscene.js).
export function shadowFrame(c, fx, fz, out = {}) {
  const F = c.free?.focus;
  out.x = F ? F.x : fx; out.z = F ? F.z : fz;
  out.ext = c.free ? c.free.ext ?? SHADOW_EXT.free : c.shoulder ? SHADOW_EXT.shoulder : SHADOW_EXT.top;
  return out;
}
// The over-the-shoulder pose updateCamera settles on: the eye behind the right shoulder of the
// follow point (px, py, pz), pulled in along the arm out of walls and kept above the floor,
// looking 20 m along yaw and pitch. The cutscene handoff (render/cutscene.js) lands on it, so the
// last frame of a camera and the first frame of play are the same picture (DESIGN 2.4).
export const SHOULDER_FOV = 0.98, SHOULDER_CUT = 2.4;
export function shoulderPose(w, px, py, pz, yaw, pitch, out = {}, back = 6.8) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const dirx = fx * cp, diry = -sp, dirz = fz * cp;
  const rx = -fz, rz = fx;
  let ex = px - dirx * back + rx * 1.05, ey = 2.0 + py - diry * back + 0.45, ez = pz - dirz * back + rz * 1.05;
  const hit = w.raycast(px, pz, ex, ez, py + 2.0, ey - 0.5);
  if (hit < 1) { const t = Math.max(0, hit - 0.08); ex = px + (ex - px) * t; ey = py + 2.0 + (ey - py - 2.0) * t; ez = pz + (ez - pz) * t; }
  ey = Math.max(0.5 + Math.max(py, w.hasHeight ? w.floorAt(ex, ez) : 0), ey);
  out.ex = ex; out.ey = ey; out.ez = ez; out.tx = ex + dirx * 20; out.ty = ey + diry * 20; out.tz = ez + dirz * 20;
  out.fov = SHOULDER_FOV; out.cut = SHOULDER_CUT;
  return out;
}
// The top of a body as drawn, over its base (its floor, or its height aloft).
export const bodyTop = (e) => (e.ay ?? e.fy ?? 0) + (BODY_TOP[e.kind] || 2.1) * (e.scale || 1);
// Sight picking estimates depth along the exact screen ray. Never change its bearing
// or borrow elevation from a shadow. The muzzle still has its own line through cover.
const SIGHT_FAR = 90;
function pickBody(scene, raid, x, y, z, dx, dy, dz, near, far) {
  let picked = null;
  for (const e of raid.enemies) {
    if (e.dead || e.untargetable) continue;
    const base = e.ay ?? scene.sfy(e.x, e.z, e.fy);
    const top = e.ay !== undefined ? raid.bodySpan(e)[1] : base + (raid.humanLooking(e) ? 1.9 : (BODY_TOP[e.kind] || 2.2) * (e.scale || 1));
    const t = bodyEntry(x, y, z, dx, dy, dz, e, e.r, base, top, near, far);
    if (t < far) { far = t; picked = { e, t }; }
  }
  return picked;
}
// Door state lights: cyan opens to a push, green is open, red locked (amber once the key
// is carried), orange a jammed shutter, a dim failing red a dead lift.
// The board atlas cell (assets.js BOARDS, the last) that reads OUT OF SERVICE.
const NOTICE_BOARD = 0.1185;
export const DOOR_COL = { closed: [0.35, 0.85, 1.0], open: [0.3, 1.0, 0.5], locked: [1.0, 0.16, 0.12], keyed: [1.0, 0.82, 0.25], jammed: [1.0, 0.55, 0.1], dead: [0.7, 0.1, 0.08] };
// Route chevrons: a quiet teal on the way, amber where the route stops at a blocker.
// Presentation tuning guess: clear the decorative 5 cm lobby finish.
const ROUTE_LIFT = 0.07;
export const ROUTE_COL = [0.3, 0.95, 0.85], ROUTE_STOP = [1.0, 0.55, 0.15];
// Plain-material sub types (see the shader): fabric, armour, skin, hair, rubber.
const FAB = 5, ARM = 6, SKN = 7, HAR = 8, RUB = 9;
const O = MAT.ORGANIC, P = MAT.PLAIN, E = MAT.EMISSIVE;
const { BOX, SPHERE, CYL, CAPSULE, CONE, WEDGE } = SHAPE;

// The Seamwright's double: the operator's outline in dark cloth with the kit colour through it,
// its driver out on each thrust. It flickers through its last second.
function drawSeamDouble(sc, d, cc, t) {
  const on = d.t < 1.2 ? (Math.sin(t * 30) > 0 ? 1 : 0.35) : 1, em = (0.6 + 0.25 * Math.sin(t * 6 + d.id)) * on;
  const k = d.swingT > 0 ? Math.sin((1 - d.swingT / 0.2) * Math.PI) * 0.34 : 0;
  sc.begin(d.x, d.z, d.face);
  const J = sc.rig({ s: 1, a: d.animT, m: d.moving ? 1 : 0, crouch: 0.03, lean: d.moving ? 0.24 : 0.08, stance: d.moving ? 0 : 0.8, hr: [0.12, -0.14, 0.24 + k], hl: [-0.02, -0.12, 0.5 + k], nod: -0.05 });
  const cloth = [0.05, 0.09, 0.09], h = J.head, R = J.ha[1];
  tailoredBody(sc, J, cloth, cloth, [0.04, 0.06, 0.06], em * 0.4, 1.06, 0.70);
  sc.blob(h[0], h[1] + 0.03, h[2], 0.24, 0.26, 0.25, P, cloth, em * 0.4, ARM);
  sc.blob(h[0], h[1] + 0.02, h[2] + 0.11, 0.19, 0.05, 0.05, E, cc, 3 * on, 0, BOX);
  sc.seg(R[0], R[1], R[2] + 0.05, R[0], R[1], R[2] + 0.55, 0.035, E, cc, 3.5 * on, 0, CYL);
  sc.glow(d.x, 1.2, d.z, 1.3, cc, 0.12 * on);
  sc.ring(d.x, d.z, 0.7, cc, 0.9 * on, 0.85);
}

const HIT_REFRESH = .12, HIT_LIFE = .18;

// Contact moves the drawn frustum in CSS pixels. Its clock belongs to the view, not the raid.
class ContactSpring {
  constructor() {
    this.time = 0;
    this.pending = new Map(); this.sources = new Map();
    this.clear();
  }
  clear() {
    this.start = -Infinity; this.px = 0;
    this.pending.clear();
  }
  offer(dx, dz, px, source) {
    const length = Math.hypot(dx, dz);
    if (!(length > 0) || !(px > (this.pending.get(source)?.px ?? 0))) return;
    this.pending.delete(source); // Preserve arrival order among equal maxima from different sources.
    this.pending.set(source, { dx: dx / length, dz: dz / length, px });
  }
  draw(dt, scale, renderer, c) {
    this.time += dt;
    if (!scale) { this.clear(); return; }
    const now = this.time;
    for (const [source, at] of this.sources) if (now - at >= .5 - 1e-9) this.sources.delete(source);
    for (const [source, hit] of this.pending) {
      const merging = now - this.start < .1 - 1e-9, at = this.sources.get(source);
      if (at !== undefined && !(merging && at >= this.start)) continue;
      if (at === undefined) this.sources.set(source, now);
      // Upgrade the original envelope in place. Ties keep their first bearing; no tail restarts.
      if (merging && hit.px <= this.px) continue;
      if (!merging) this.start = now;
      this.px = hit.px; this.dx = hit.dx; this.dz = hit.dz;
    }
    this.pending.clear();
    const age = now - this.start;
    if (age >= .09 - 1e-9) return;
    // Zero initial velocity: x(t) = x0 (1 + wt) exp(-wt). At 90 ms <0.31% remains; snap to rest.
    const wt = 8 * age / .09, px = this.px * Math.min(1, scale) * (1 + wt) * Math.exp(-wt);
    const w = renderer.canvas?.clientWidth || renderer.width, h = renderer.canvas?.clientHeight || renderer.height;
    if (!(w > 0 && h > 0)) return;
    // Project the unit ground bearing onto the drawn right/up axes. A fixed landmark scrolls
    // oppositely at every depth, while the unshifted eye and aim basis remain exactly as sampled.
    const v = c.view;
    c.proj[8] = 2 * px * (this.dx * v[0] + this.dz * v[8]) / w;
    c.proj[9] = 2 * px * (this.dx * v[1] + this.dz * v[9]) / h;
  }
}

// Preserve the authored differences between the dummy, the braced bodies and the horde.
function bodyPitch(kind, flash) {
  if (kind === 'dummy') return Math.min(.25, flash * .3);
  const pitch = Math.min(.3, flash * .25);
  return kind === 'brute' || kind === 'titan' || kind === 'lobber' ? pitch * .5 : pitch;
}

export class Scene {
  constructor(renderer) {
    this.r = renderer;
    this.dyn = CAP.map((n) => new Float32Array(n * INST_FLOATS));
    this.counts = new Array(CAP.length).fill(0);
    this.xray = new Float32Array(400 * INST_FLOATS);
    this.nx = 0;
    this.sprites = new Float32Array(MAX_SPRITES * SPRITE_FLOATS);
    this.ns = 0;
    this.people = renderer.people ? new PeopleBatch(renderer.people.meta) : null;
    this.frame = { people: this.people, dyn: this.dyn, counts: this.counts, xray: this.xray, xrayCount: 0, sprites: this.sprites, spriteCount: 0, focusX: 0, focusZ: 0, reach: 9 };
    this.cam = {
      mode: 'top', blend: 0, yaw: 0, pitch: 0.18, dist: 36, free: null,
      ex: 0, ey: 30, ez: 0, tx: 0, ty: 0, tz: 0, fov: 0.63,
      view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16),
      right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], tanX: 1, tanY: 1, shake: 0,
    };
    this.lview = new Float32Array(16); this.lproj = new Float32Array(16); this.lvp = new Float32Array(16);
    this.time = 0;
    this.px = 0; this.pz = 0;
    // Height (doc 64 Package 8): by is the floor under whatever is being drawn, added to every
    // instance and sprite written while it is set; py the operator's floor, smoothed.
    this.by = 0; this.ey = 0; this.py = 0; this.world = null;
    const F = () => new Float32Array(MAX_PARTICLES);
    this.pool = { n: 0, x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), life: F(), max: F(), size: F(), r: F(), g: F(), b: F(), grav: F(), fl: F() };
    this.flashes = []; this.rings = []; this.beams = []; this.ghosts = [];
    this.hits = new Map(); this.pendingHits = []; this.bodyMix = 0; this.bodyRoll = 0;
    this.railContact = new RailContact();
    this.fieldFx = new FieldEffects();
    this.coverage = []; this.coverageOrder = []; this.coverageCopy = new Float32Array(0);
    this.fx = new Impacts(this);   // impacts by material, muzzle flashes, tracer ends
    this.openAt = new Map(); this.animRaid = null;
    this.opts = { shake: 1, dof: true, rain: 1, tier: 2 };
    this.eye = new Eye(); this.eyeCut = true; this.eyeWorld = null;
    this.lightScratch = []; this.lampScratch = [0, 0, 0, 1]; this.shaftScratch = [0, 0, 0, 1]; this.lampClock = 1;
    this.extra = [];   // moving lights of the frame: train, drone searchlights
    this.tmp = [0, 0, 0];
    this.recoil = 0; this.dodgeMax = 0.3;
    // Character frame: origin, basis (side, up, forward) and its quaternion.
    this.ox = 0; this.oy = 0; this.oz = 0; this.pivot = 0;
    this.S = [1, 0, 0]; this.U = [0, 1, 0]; this.Fw = [0, 0, 1]; this.q = [0, 0, 0, 1];
    this.w = [0, 0, 0]; this.j = [0, 0, 0]; this.tq = [0, 0, 0, 1];
    // Skeleton joints, reused between characters.
    const v = () => [0, 0, 0];
    this.J = { pel: v(), chest: v(), neck: v(), head: v(), sd: v(), sh: [v(), v()], el: [v(), v()], ha: [v(), v()], hip: [v(), v()], kn: [v(), v()], ft: [v(), v()], s: 1 };
  }

  // ---- instance writers ----
  emit(shape, x, y, z, sx, sy, sz, qx, qy, qz, qw, mat, col, emis = 0, p0 = 0, p1 = 0, p2 = 0, p3 = 0) {
    const n = this.counts[shape];
    if (n >= CAP[shape]) return;
    this.counts[shape] = n + 1;
    const d = this.dyn[shape], o = n * INST_FLOATS;
    d[o] = x; d[o + 1] = y + this.by; d[o + 2] = z; d[o + 3] = mat;
    d[o + 4] = sx; d[o + 5] = sy; d[o + 6] = sz; d[o + 7] = emis;
    d[o + 8] = qx; d[o + 9] = qy; d[o + 10] = qz; d[o + 11] = qw;
    d[o + 12] = col[0]; d[o + 13] = col[1]; d[o + 14] = col[2]; d[o + 15] = 1;
    if (this.bodyMix) {
      d[o + 12] = lerp(col[0], .92, this.bodyMix);
      d[o + 13] = lerp(col[1], .90, this.bodyMix);
      d[o + 14] = lerp(col[2], .86, this.bodyMix);
    }
    d[o + 16] = p0; d[o + 17] = p1; d[o + 18] = p2; d[o + 19] = p3;
  }
  // Axis-aligned or yawed world-space primitive.
  box(x, y, z, sx, sy, sz, yaw, mat, col, emis = 0, p0 = 0, shape = BOX) {
    const h = yaw * 0.5;
    this.emit(shape, x, y, z, sx, sy, sz, 0, Math.sin(h), 0, Math.cos(h), mat, col, emis, p0);
  }
  // World-space segment between two points. r2 gives a taper toward the far end.
  wseg(ax, ay, az, bx, by, bz, r, mat, col, emis = 0, p0 = 0, shape = CAPSULE, r2 = r) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-4;
    let qx = dz / l, qz = -dx / l, qw = 1 + dy / l;
    const ql = Math.hypot(qx, qz, qw);
    if (ql < 1e-5) { qx = 1; qz = 0; qw = 0; } else { qx /= ql; qz /= ql; qw /= ql; }
    const rm = Math.max(r, r2), k = shape === CAPSULE ? 4 : 2, taper = r !== r2;
    this.emit(shape, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, rm * k, shape === CAPSULE ? l + rm : l, rm * k, qx, 0, qz, qw, taper ? mat + 32 : mat, col, emis, p0, 0, r / rm, r2 / rm);
  }

  // Quaternion of a rotation matrix whose columns are the given axes. Writes this.tq.
  basisQ(sx, sy, sz, ux, uy, uz, fx, fy, fz) {
    const q = this.tq, tr = sx + uy + fz;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q[3] = s / 4; q[0] = (uz - fy) / s; q[1] = (fx - sz) / s; q[2] = (sy - ux) / s; }
    else if (sx > uy && sx > fz) { const s = Math.sqrt(1 + sx - uy - fz) * 2; q[3] = (uz - fy) / s; q[0] = s / 4; q[1] = (ux + sy) / s; q[2] = (fx + sz) / s; }
    else if (uy > fz) { const s = Math.sqrt(1 + uy - sx - fz) * 2; q[3] = (fx - sz) / s; q[0] = (ux + sy) / s; q[1] = s / 4; q[2] = (fy + uz) / s; }
    else { const s = Math.sqrt(1 + fz - sx - uy) * 2; q[3] = (sy - ux) / s; q[0] = (fx + sz) / s; q[1] = (fy + uz) / s; q[2] = s / 4; }
    return q;
  }

  // Character-local frame: x = side, y = up, z = forward. Pitch leans forward,
  // roll tips sideways, both about a pivot at `pivot` metres above the feet.
  begin(x, z, face, y = 0, pitch = 0, roll = 0, pivot = 0) {
    const cf = Math.cos(face), sf = Math.sin(face), S = this.S, U = this.U, F = this.Fw;
    S[0] = sf; S[1] = 0; S[2] = -cf; U[0] = 0; U[1] = 1; U[2] = 0; F[0] = cf; F[1] = 0; F[2] = sf;
    if (pitch) {
      const c = Math.cos(pitch), s = Math.sin(pitch);
      for (let k = 0; k < 3; k++) { const f = F[k], u = U[k]; F[k] = f * c - u * s; U[k] = u * c + f * s; }
    }
    roll += this.bodyRoll;
    if (roll) {
      const c = Math.cos(roll), s = Math.sin(roll);
      for (let k = 0; k < 3; k++) { const a = S[k], u = U[k]; S[k] = a * c + u * s; U[k] = u * c - a * s; }
    }
    this.ox = x; this.oy = y + pivot; this.oz = z; this.pivot = pivot;
    const q = this.basisQ(S[0], S[1], S[2], U[0], U[1], U[2], F[0], F[1], F[2]);
    this.q[0] = q[0]; this.q[1] = q[1]; this.q[2] = q[2]; this.q[3] = q[3];
  }
  // Local point to world. Writes this.w.
  L(x, y, z) {
    const S = this.S, U = this.U, F = this.Fw, w = this.w, yy = y - this.pivot;
    w[0] = this.ox + S[0] * x + U[0] * yy + F[0] * z;
    w[1] = this.oy + S[1] * x + U[1] * yy + F[1] * z;
    w[2] = this.oz + S[2] * x + U[2] * yy + F[2] * z;
    return w;
  }
  // Local segment: limbs, spikes, barrels. r2 tapers toward b.
  seg(ax, ay, az, bx, by, bz, r, mat, col, emis = 0, p0 = 0, shape = CAPSULE, r2 = r) {
    const a = this.L(ax, ay, az), x = a[0], y = a[1], z = a[2], b = this.L(bx, by, bz);
    this.wseg(x, y, z, b[0], b[1], b[2], r, mat, col, emis, p0, shape, r2);
  }
  vseg(a, b, r, mat, col, emis, p0, r2 = r, shape = CAPSULE) { this.seg(a[0], a[1], a[2], b[0], b[1], b[2], r, mat, col, emis, p0, shape, r2); }
  // Local shape aligned with the frame (sizes in metres).
  blob(x, y, z, sx, sy, sz, mat, col, emis = 0, p0 = 0, shape = SPHERE) {
    const w = this.L(x, y, z), q = this.q, k = shape === CAPSULE ? 2 : 1;
    this.emit(shape, w[0], w[1], w[2], sx * k, sy, sz * k, q[0], q[1], q[2], q[3], mat, col, emis, p0);
  }
  // Local shape whose Y axis points along (ux, uy, uz), with an optional taper.
  // Used for torsos, plates on limbs and anything that follows a bone.
  part(shape, x, y, z, sx, sy, sz, ux, uy, uz, mat, col, emis = 0, p0 = 0, tb = 1, tt = 1) {
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    // Side axis: the frame's side with the up component removed; forward completes it.
    let sxv = 1 - ux * ux, syv = -ux * uy, szv = -ux * uz;
    const sl = Math.hypot(sxv, syv, szv) || 1;
    sxv /= sl; syv /= sl; szv /= sl;
    const fxv = syv * uz - szv * uy, fyv = szv * ux - sxv * uz, fzv = sxv * uy - syv * ux;
    const S = this.S, U = this.U, F = this.Fw;
    const W = (vx, vy, vz, k) => S[k] * vx + U[k] * vy + F[k] * vz;
    const q = this.basisQ(W(sxv, syv, szv, 0), W(sxv, syv, szv, 1), W(sxv, syv, szv, 2), W(ux, uy, uz, 0), W(ux, uy, uz, 1), W(ux, uy, uz, 2), W(fxv, fyv, fzv, 0), W(fxv, fyv, fzv, 1), W(fxv, fyv, fzv, 2));
    const w = this.L(x, y, z), k = shape === CAPSULE ? 2 : 1, taper = tb !== 1 || tt !== 1;
    this.emit(shape, w[0], w[1], w[2], sx * k, sy, sz * k, q[0], q[1], q[2], q[3], taper ? mat + 32 : mat, col, emis, p0, 0, tb, tt);
  }

  // Two-bone IK in local space. Writes the middle joint to `out` and clamps the target.
  ik(root, tgt, l1, l2, kx, ky, kz, out) {
    let dx = tgt[0] - root[0], dy = tgt[1] - root[1], dz = tgt[2] - root[2], d = Math.hypot(dx, dy, dz) || 1e-4;
    const max = (l1 + l2) * 0.999;
    if (d > max) { const k = max / d; dx *= k; dy *= k; dz *= k; d = max; tgt[0] = root[0] + dx; tgt[1] = root[1] + dy; tgt[2] = root[2] + dz; }
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const ux = dx / d, uy = dy / d, uz = dz / d, dot = kx * ux + ky * uy + kz * uz;
    let bx = kx - ux * dot, by = ky - uy * dot, bz = kz - uz * dot;
    const bl = Math.hypot(bx, by, bz) || 1;
    out[0] = root[0] + ux * a + bx / bl * h; out[1] = root[1] + uy * a + by / bl * h; out[2] = root[2] + uz * a + bz / bl * h;
  }
  // One-off two-bone limb for creatures (legs of crawlers, tripod feet).
  limb(rx, ry, rz, tx, ty, tz, l1, l2, r, mat, col, kx, ky, kz, emis = 0, p0 = 0, r2 = r * 0.6) {
    const root = [rx, ry, rz], tgt = [tx, ty, tz], j = this.j;
    this.ik(root, tgt, l1, l2, kx, ky, kz, j);
    const jx = j[0], jy = j[1], jz = j[2], rm = (r + r2) / 2;
    this.seg(rx, ry, rz, jx, jy, jz, r, mat, col, emis, p0, CAPSULE, rm);
    this.seg(jx, jy, jz, tgt[0], tgt[1], tgt[2], rm, mat, col, emis, p0, CAPSULE, r2);
  }

  // Pose the shared skeleton. o: s scale, wide, a walk phase, m stride, crouch, lean (rad),
  // stance (0..1 combat stance), long (arm length), hr / hl hand targets relative to the chest.
  rig(o) {
    const J = this.J, s = o.s || 1, wide = o.wide || 1, a = o.a || 0, m = o.m ?? 0, lean = o.lean || 0, long = o.long || 1, st = o.stance || 0;
    const sw = Math.sin(a), cw = Math.cos(a);
    const hipY = (0.93 - (o.crouch || 0)) * s - Math.abs(sw) * 0.045 * s * m;
    const pz = lean * 0.12 * s;
    J.s = s;
    J.pel[0] = 0; J.pel[1] = hipY; J.pel[2] = pz;
    const sdy = Math.cos(lean), sdz = Math.sin(lean);
    J.sd[0] = 0; J.sd[1] = sdy; J.sd[2] = sdz;
    J.chest[0] = 0; J.chest[1] = hipY + sdy * 0.5 * s; J.chest[2] = pz + sdz * 0.5 * s;
    J.neck[0] = 0; J.neck[1] = J.chest[1] + sdy * 0.1 * s; J.neck[2] = J.chest[2] + sdz * 0.1 * s;
    const hl = lean * 0.45 + (o.nod || 0);
    J.head[0] = o.tilt || 0; J.head[1] = J.neck[1] + Math.cos(hl) * 0.15 * s; J.head[2] = J.neck[2] + Math.sin(hl) * 0.15 * s;
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      // Legs: the foot swings forward and lifts on the return stroke.
      const hip = J.hip[i], ft = J.ft[i];
      hip[0] = k * 0.1 * s * wide; hip[1] = hipY - 0.03 * s; hip[2] = pz;
      ft[0] = k * (0.12 + st * 0.05) * s * wide; ft[1] = 0.09 * s + Math.max(0, k * cw) * 0.18 * s * m; ft[2] = k * sw * 0.38 * s * m + k * st * 0.17 * s;
      this.ik(hip, ft, 0.46 * s, 0.46 * s, 0, 0.25, 1, J.kn[i]);
      // Arms: explicit targets (weapon grips, reaches) or a walking swing.
      const sh = J.sh[i], ha = J.ha[i], tg = i ? o.hr : o.hl;
      sh[0] = k * 0.2 * s * wide; sh[1] = J.chest[1] - sdy * 0.04 * s; sh[2] = J.chest[2] - sdz * 0.04 * s;
      if (tg) { ha[0] = tg[0] * s; ha[1] = J.chest[1] + tg[1] * s; ha[2] = J.chest[2] + tg[2] * s; }
      else { ha[0] = k * 0.27 * s * wide; ha[1] = sh[1] - 0.55 * s * long; ha[2] = sh[2] - k * sw * 0.28 * s * m + 0.05 * s; }
      this.ik(sh, ha, 0.3 * s * long, 0.28 * s * long, k * 0.7, -0.5, -1, J.el[i]);
    }
    return J;
  }
  // Skin the four limbs with tapered capsules. Radii are for a 1.0 scale human.
  limbs(mat, thigh, shin, upper, fore, p0L, p0A, em = 0, k = 1) {
    const J = this.J, s = J.s * k;
    for (let i = 0; i < 2; i++) {
      this.vseg(J.hip[i], J.kn[i], 0.098 * s, mat, thigh, em, p0L, 0.07 * s);
      this.vseg(J.kn[i], J.ft[i], 0.068 * s, mat, shin, em, p0L, 0.048 * s);
      this.vseg(J.sh[i], J.el[i], 0.068 * s, mat, upper, em, p0A, 0.055 * s);
      this.vseg(J.el[i], J.ha[i], 0.054 * s, mat, fore, em, p0A, 0.04 * s);
    }
  }
  // Torso: hips, a tapered ribcage along the spine, and a neck.
  torso(mat, col, hipCol, p0, em = 0, sw = 0.4, hw = 0.3, depth = 0.24, neckCol = col, neckP = p0) {
    const J = this.J, s = J.s, p = J.pel, c = J.chest, d = J.sd;
    this.blob(p[0], p[1] + 0.02 * s, p[2], hw * s, 0.24 * s, depth * 0.95 * s, mat, hipCol, em, p0);
    this.part(CAPSULE, 0, (p[1] + c[1]) / 2 + 0.03 * s, (p[2] + c[2]) / 2, sw * s, 0.62 * s, depth * s, d[0], d[1], d[2], mat, col, em, p0, hw / sw * 0.92, 1);
    this.vseg(c, J.neck, 0.055 * s, mat, neckCol, em, neckP, 0.048 * s);
  }
  // A membrane from a spar root a to the edge from b to c (local points): a flattened ellipsoid
  // laid in the plane of the three, so a wing reads as a skin between its fingers.
  panel(a, b, c, mat, col, emis = 0, p0 = 0) {
    let w = this.L(a[0], a[1], a[2]);
    const ax = w[0], ay = w[1], az = w[2];
    w = this.L(b[0], b[1], b[2]);
    const bx = w[0], by = w[1], bz = w[2];
    w = this.L(c[0], c[1], c[2]);
    const cx = w[0], cy = w[1], cz = w[2];
    let ux = (bx + cx) / 2 - ax, uy = (by + cy) / 2 - ay, uz = (bz + cz) / 2 - az;
    const ul = Math.hypot(ux, uy, uz) || 1e-4;
    ux /= ul; uy /= ul; uz /= ul;
    let wx = cx - bx, wy = cy - by, wz = cz - bz;
    const wd = wx * ux + wy * uy + wz * uz;
    wx -= ux * wd; wy -= uy * wd; wz -= uz * wd;
    const wl = Math.hypot(wx, wy, wz) || 1e-4;
    wx /= wl; wy /= wl; wz /= wl;
    const q = this.basisQ(wx, wy, wz, ux, uy, uz, wy * uz - wz * uy, wz * ux - wx * uz, wx * uy - wy * ux);
    this.emit(SPHERE, ax + ux * ul * 0.55, ay + uy * ul * 0.55, az + uz * ul * 0.55, wl * 0.95, ul * 1.12, 0.035, q[0], q[1], q[2], q[3], mat, col, emis, p0);
  }
  // A flat, taut triangle between three local points (membranes, fins): the wedge's side
  // face is a right triangle, so a general triangle is two of them meeting on the altitude
  // from the corner opposite the longest edge.
  tri(a, b, c, mat, col, emis = 0, p0 = 0, thick = 0.012) {
    const A = this.L(a[0], a[1], a[2]).slice(), B = this.L(b[0], b[1], b[2]).slice(), C = this.L(c[0], c[1], c[2]).slice();
    const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    // Put the longest edge on P-Q and the apex on R.
    let P0 = B, Q0 = C, R0 = A;
    if (d2(A, B) > d2(P0, Q0)) { P0 = A; Q0 = B; R0 = C; }
    if (d2(C, A) > d2(P0, Q0)) { P0 = C; Q0 = A; R0 = B; }
    const ex = Q0[0] - P0[0], ey = Q0[1] - P0[1], ez = Q0[2] - P0[2], el2 = ex * ex + ey * ey + ez * ez || 1e-8;
    const t = clamp(((R0[0] - P0[0]) * ex + (R0[1] - P0[1]) * ey + (R0[2] - P0[2]) * ez) / el2, 0, 1);
    const H = [P0[0] + ex * t, P0[1] + ey * t, P0[2] + ez * t];
    let ux = R0[0] - H[0], uy = R0[1] - H[1], uz = R0[2] - H[2];
    const ul = Math.hypot(ux, uy, uz);
    if (ul < 1e-4) return;
    ux /= ul; uy /= ul; uz /= ul;
    for (const E2 of [P0, Q0]) {
      let vx = E2[0] - H[0], vy = E2[1] - H[1], vz = E2[2] - H[2];
      const vl = Math.hypot(vx, vy, vz);
      if (vl < 1e-4) continue;
      vx /= vl; vy /= vl; vz /= vl;
      // Columns: side = up x forward, up along the altitude, forward along the base.
      const q = this.basisQ(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, ux, uy, uz, vx, vy, vz);
      this.emit(WEDGE, H[0] + (ux * ul + vx * vl) / 2, H[1] + (uy * ul + vy * vl) / 2, H[2] + (uz * ul + vz * vl) / 2, thick, ul, vl, q[0], q[1], q[2], q[3], mat, col, emis, p0);
    }
  }
  // A plate strapped along a bone, offset toward the front or the outside.
  plate(a, b, t, ox, oz, sx, sy, sz, col, em = 0, p0 = ARM, shape = BOX) {
    this.part(shape, a[0] + (b[0] - a[0]) * t + ox, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + oz, sx, sy, sz, b[0] - a[0], b[1] - a[1], b[2] - a[2], P, col, em, p0);
  }

  sprite(x, y, z, size, r, g, b, kind = 0, ax = 0, ay = 0, az = 0, len = 0) {
    if (this.ns >= MAX_SPRITES) return;
    const d = this.sprites, o = this.ns++ * SPRITE_FLOATS;
    if (kind === FX.vapor || kind === FX.flash || kind === FX.smoke || kind === CAST.fumes || kind === CAST.horizon || kind === CAST.gate || kind === CAST.globule) this.coverage.push(o);
    d[o] = x; d[o + 1] = y + this.by; d[o + 2] = z; d[o + 3] = size;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = kind;
    d[o + 8] = ax; d[o + 9] = ay; d[o + 10] = az; d[o + 11] = len;
  }
  bonusPicture(key, body, y, size) {
    const cell = artCell(key);
    if (cell?.sheet !== 'bonus' || !this.r.bonusLoaded || this.ns >= MAX_SPRITES) return false;
    this.sprite(body.x, y, body.z, size, 1, 1, 1, FX.bonusPickup, cell.x, cell.y);
    return true;
  }
  // Persistent bonus art and its upload fallback stay anchored; grade is carried by the flare.
  drawPickup(k, t) {
    const col = k.col || RARITY[k.rarity || 0].color;
    if (k.kind === 'xp') {
      const y = 0.35, s = 0.16 + Math.min(0.2, k.amount * 0.006);
      if (!this.bonusPicture('xp', k, y, s * 1.65)) {
        this.box(k.x, y + s * 0.5, k.z, s, s, s, k.id, E, col, 3.5, 0, CONE);
        this.emit(CONE, k.x, y - s * 0.5, k.z, s, s, s, 1, 0, 0, 0, E, col, 3.5);
      }
      return;
    }
    const key = k.kind === 'case' ? 'accessory_case' : itemArt(k.item);
    const bonus = artCell(key)?.sheet === 'bonus';
    const y = bonus ? 0.55 : 0.55 + Math.sin(t * 3 + k.id) * 0.12;
    if (!this.bonusPicture(key, k, y, 0.48)) {
      this.box(k.x, y, k.z, 0.34, 0.34, 0.34, bonus ? k.id : t * 2 + k.id, E, col, 4, 0, k.kind === 'gear' ? BOX : SPHERE);
    }
    this.glow(k.x, y, k.z, 1.0, col, 0.4);
    if ((k.rarity || 0) >= 1 || k.kind === 'case') this.streak(k.x, 0.6, k.z, k.x, 5 + (k.rarity || 0) * 1.5, k.z, 0.22, col, 0.6);
  }
  sortCoverage() {
    const slots=this.coverage, order=this.coverageOrder, d=this.sprites, n=slots.length;
    if (n<2) return;
    const [x,y,z]=this.cam.fwd, depth=o=>d[o]*x+d[o+1]*y+d[o+2]*z;
    order.length=n;
    for(let i=0;i<n;i++) order[i]=slots[i];
    order.sort((a,b)=>depth(b)-depth(a));
    if(this.coverageCopy.length<n*SPRITE_FLOATS) this.coverageCopy=new Float32Array(n*SPRITE_FLOATS*2);
    const copy=this.coverageCopy;
    for(let i=0;i<n;i++) for(let k=0;k<SPRITE_FLOATS;k++) copy[i*SPRITE_FLOATS+k]=d[order[i]+k];
    for(let i=0;i<n;i++) for(let k=0;k<SPRITE_FLOATS;k++) d[slots[i]+k]=copy[i*SPRITE_FLOATS+k];
  }
  travelWake(body,fromX,fromZ,col) {
    const dx=body.x-fromX,dz=body.z-fromZ,d=Math.hypot(dx,dz);
    if(d<.12) return;
    const k=Math.min(1,2.8/d);
    this.streak(body.x-dx*k,.46,body.z-dz*k,body.x,.64,body.z,.26,col,1.4,FX.wake);
  }
  reachRing(x,z,r,col,k,dashed=false) {
    const n=32, step=Math.PI*2/n;
    for(let i=0;i<n;i+=dashed?2:1) this.sprite(x,.078,z,r,col[0]*k,col[1]*k,col[2]*k,FX.reach,0,0,i*step,(i+1)*step);
  }
  glow(x, y, z, size, col, k = 1) { this.sprite(x, y, z, size, col[0] * k, col[1] * k, col[2] * k, 0); }
  ring(x, z, radius, col, k = 1, inner = 0.9, fill = 0, halfArc = 0, angle = 0, y = 0.07) {
    this.sprite(x, y, z, radius, col[0] * k, col[1] * k, col[2] * k, 1, inner, fill, halfArc, angle);
  }
  // A flat rectangle on the floor (the Brute's charge lane): from (x, z) along (ux, uz) for len,
  // hw either side, with a fill swept to `sweep` of its length.
  lane(x, z, ux, uz, len, hw, col, k = 1, sweep = 1, y = 0.08) {
    this.sprite(x, y, z, hw, col[0] * k, col[1] * k, col[2] * k, 4, ux, sweep, uz, len);
  }
  streak(x0, y0, z0, x1, y1, z1, width, col, k = 1, kind = 2) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz) || 1e-4;
    this.sprite(x0, y0, z0, width, col[0] * k, col[1] * k, col[2] * k, kind, dx / l, dy / l, dz / l, l);
  }

  // ---- particles and transient effects (render side only; may use Math.random) ----
  spawn(x, y, z, vx, vy, vz, life, size, col, grav = 0) {
    const p = this.pool;
    let i = p.n;
    if (i >= MAX_PARTICLES) i = (Math.random() * MAX_PARTICLES) | 0; else p.n++;
    p.x[i] = x; p.y[i] = y; p.z[i] = z; p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz;
    p.life[i] = life; p.max[i] = life; p.size[i] = size; p.r[i] = col[0]; p.g[i] = col[1]; p.b[i] = col[2]; p.grav[i] = grav;
    p.fl[i] = this.gy(x, z); p.y[i] = y + this.ey;
  }
  burst(x, y, z, n, speed, life, size, col, grav = 9) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = speed * (0.35 + Math.random() * 0.65), h = Math.sqrt(1 - u * u);
      this.spawn(x, y, z, Math.cos(a) * h * s, Math.abs(u) * s * 0.9 + 1, Math.sin(a) * h * s, life * (0.5 + Math.random() * 0.5), size, col, grav);
    }
  }
  // Camera trauma, scaled by the player's shake setting.
  kick(amount) { this.cam.shake = Math.max(this.cam.shake, amount * this.opts.shake); }
  impulse(dx, dz, px, source) {
    if (this.opts.shake > 0) (this.contactSpring ??= new ContactSpring()).offer(dx, dz, px, source);
  }
  // A covered raid has no running effect clock; discard the impulse before drawing it.
  settleCamera() { this.cam.shake = 0; this.contactSpring?.clear(); }
  // A short-lived point light at the event, measured in world metres.
  flash(x, y, z, col, radius, intensity, life) { if (this.flashes.length < 24) this.flashes.push({ x, y: y + this.ey, z, col, radius, intensity, life, max: life }); }
  shock(x, z, radius, col, life = 0.4, k = 2) { if (this.rings.length < 80) this.rings.push({ x, z, y: this.gy(x, z), radius, col, life, max: life, k }); }
  // The floor height at a point of the world being drawn (0 on flat ground).
  clearDistrictEffects() {
    this.contactSpring = null;
    this.hits.clear(); this.pendingHits.length = 0;
    this.railContact.clear();
    this.bindingCues = [];
    this.pool.n = 0; this.openAt.clear(); this.fieldFx.clear();
    this.wakeDash = this.weatherWorld = this.coldDock = null;
    this.shotTrails = new WeakMap();
    for (const list of [this.flashes, this.rings, this.beams, this.ghosts]) list.length = 0;
    this.fx = new Impacts(this);
  }
  gy(x, z) { const w = this.world || (this.fx && this.fx.raid && this.fx.raid.world); return w && w.hasHeight ? w.floorAt(x, z) : 0; }
  // Where a body standing on floor fy at (x, z) is drawn: the floor eased across stair and ramp
  // cells (bilinear over the cells within a step of fy), so it walks a flight, not a ladder.
  sfy(x, z, fy) {
    const w = this.world;
    if (!w || !w.hasHeight) return 0;
    if (fy === undefined) fy = w.floorAt(x, z);
    const gx = x - 0.5, gz = z - 0.5, x0 = Math.floor(gx), z0 = Math.floor(gz), tx = gx - x0, tz = gz - z0;
    const f = (xi, zi) => { const v = w.fl(xi, zi) * 0.25; return Math.abs(v - fy) > 0.5 ? fy : v; };
    return (f(x0, z0) * (1 - tx) + f(x0 + 1, z0) * tx) * (1 - tz) + (f(x0, z0 + 1) * (1 - tx) + f(x0 + 1, z0 + 1) * tx) * tz;
  }
  beam(x0, y0, z0, x1, y1, z1, col, life = 0.12, width = 0.12, k = 4, kind = FX.tracer, cast) { if (this.beams.length < 160) this.beams.push({ x0, y0, z0, x1, y1, z1, col, life, max: life, width, k, kind, cast }); }

  advanceHits(dt) {
    for (const [id, hit] of this.hits) {
      hit.t += dt;
      if (hit.t >= HIT_LIFE - 1e-9) this.hits.delete(id);
    }
    // Events arrive after the simulation step, before this frame is drawn. The
    // elapsed interval belongs to previously visible hits, not the new contact.
    for (const e of this.pendingHits) {
      const peak = !e.proc && e.type !== 'summon' && (e.type === 'skill' || e.m2 || e.big) ? .70 : .55;
      const old = this.hits.get(e.id);
      const level = old && old.t <= HIT_REFRESH + 1e-9 ? Math.min(old.level, peak) : peak;
      this.hits.set(e.id, { t: 0, level, dx: e.dx, dz: e.dz, heavy: e.heavy });
    }
    this.pendingHits.length = 0;
  }

  handleEvents(events, scored = null) {
    let kills = 0;
    // C1 emits hit, optional kill, then hitmark. Nested proc damage can resolve before the
    // outer mark, so pair by body and unwind each contact in this drain only.
    const contacts = new Map(), deaths = new Map();
    for (const e of events) {
      // The floor at the event: effects spawned for it sit on it. Impacts place their own.
      if (e.t === 'prologue') { noteGroundMark(this.raidRef, e); noteSetPiece(this, this.raidRef, e); }   // PR-F3 marks, PR-F4 set pieces
      this.ey = e.x === undefined || e.t === 'muzzle' || e.t === 'tracer' || e.t === 'hit' || e.t === 'wallhit' ? 0 : e.t === 'explode' && e.y !== undefined ? e.y - 0.8 : e.t === 'kill' && e.y !== undefined ? e.y - 0.4 : this.gy(e.x, e.z);
      switch (e.t) {
        case 'itemFire': queueProc(this,e); break;
        case 'railContact': if (!scored) this.railContact.pending = true; break;
        case 'muzzle': this.fx.muzzle(e); this.recoil = 1; break;
        case 'tracer': this.fx.tracer(e); break;
        case 'hit': {
          // What was struck decides the impact (impacts.js); a crit still lands hard.
          if (e.id != null && e.type !== 'dot') {
            this.pendingHits.push(e);
            contacts.set(e.id, { hit: e, prior: contacts.get(e.id) });
          }
          this.fx.hit(e);
          if (e.big) this.shock(e.x, e.z, 1.4, [1, 0.9, 0.6], 0.18, 3);
          break;
        }
        case 'hitmark': {
          const contact = contacts.get(e.id);
          if (contact?.prior) contacts.set(e.id, contact.prior); else contacts.delete(e.id);
          const death = e.kill && deaths.get(e.id);
          const ranked = !e.proc && e.type !== 'summon' && (e.type === 'skill' || e.m2 || e.crit);
          const px = death?.px || (e.finisher ? 1.2 : ranked ? 2 : 0);
          if (px && e.id != null) {
            // Apparent bodies can confirm damage without a C1 hit. A killed body may already
            // be gone from the roster; its kill event still carries the last position.
            const bearing = contact?.hit || death, source = e.source ?? e.type;
            if (bearing) this.impulse(bearing.dx, bearing.dz, px, source);
            else {
              const body = this.animRaid?.enemies.find(b => b.id === e.id), p = this.animRaid?.player;
              if (body && p) this.impulse(body.x - p.x, body.z - p.z, px, source);
            }
          }
          if (death) deaths.delete(e.id);
          break;
        }
        case 'wallhit': this.fx.wallHit(e); break;
        case 'kill': {
          // Hordes die in bulk: cap the per-frame effect cost.
          const n = kills++ < 6 ? (e.big ? 34 : 10) : 3;
          this.burst(e.x, 1.1, e.z, n, e.big ? 11 : 6, 0.7, 0.24, e.col || [1, 0.15, 0.55]);
          if (kills < 4) this.flash(e.x, 1.5, e.z, e.col || [1, 0.15, 0.55], 10, 2.5, 0.22);
          const hit = contacts.get(e.body?.id)?.hit, p = this.animRaid?.player;
          deaths.set(e.body?.id, { dx: hit?.dx ?? e.x - p?.x, dz: hit?.dz ?? e.z - p?.z,
            px: !e.elite ? 0 : ENEMIES[e.body?.kind]?.boss ? 7 : 4 });
          // The body stays for a moment: it buckles and sinks into the street.
          if (e.body && this.ghosts.length < 48 && e.body.kind !== 'cyst' && e.body.kind !== 'dummy' && e.body.kind !== 'matron' && e.body.kind !== 'regent') {
            const b = e.body, civ = b.kind === 'civ';
            const fl = b.ay !== undefined ? this.gy(e.x, e.z) : b.fy ?? this.ey;
            const lifespan = b.unmasked ? 3.2 : civ ? 2.4 : b.kind === 'titan' ? 1.6 : b.ay !== undefined ? 1.2 : 0.85;
            // Keep a body killed over a deep drop visible through floor contact.
            const landing = Math.sqrt(2 * Math.max(0, (b.ay ?? fl) - fl) / FALL_KIT.gravity);
            this.ghosts.push({ t: 0, releaseY: b.ay, life: Math.max(lifespan, landing + 0.1), side: Math.random() < 0.5 ? -1 : 1, e: { id: b.id, kind: civ ? 'walker' : b.kind, x: e.x, z: e.z, fy: fl, ay: b.ay, flier: !!ENEMIES[b.kind]?.flier, mode: b.mode === 'grounded' ? 'grounded' : 'circle', face: b.face, scale: b.scale || 1, look: b.look || 0, animT: b.animT || 0, r: b.r || 0.5, state: civ ? 'civ' : 'hunt', corpseAffixes: b.unmasked ? b.affixes : null, isMimic: !civ, moving: false, hitFlash: 0, windupT: 0, windupMax: 1, shimmer: 0 } });
          }
          break;
        }
        case 'explode': {
          const floor=e.fy ?? this.gy(e.x,e.z), y=e.y ?? floor+.8;
          if (!scored?.has(e)) {
            this.fieldFx.add('blast',e.x,y,e.z,e.col,e.r);
            if (e.cast==='ruptureFront' || e.cast==='cinder' || e.cast==='airstrike' || e.cast==='rupture') this.fieldFx.add('release',e.x,e.y??floor+.08,e.z,e.col,e.r,e.angle,e.half||0,e.cast);
          }
          if((e.y===undefined || Math.abs(y-floor)<.08) && this.world?.surf(e.x,e.z)!==SURF.WATER) this.fieldFx.mark(FX.scorch,e.x,floor,e.z,e.r,e.col);
          if (scored?.has(e)) break; // The marker stamp owns the burst; retain the ground scar.
          this.flash(e.x,2,e.z,e.col,e.r*4,4,.3); this.kick(e.shake??.25); break;
        }
        case 'ring':
          if (scored?.has(e)) break;
          if (e.cast) this.fieldFx.add('release',e.x,(e.fy??this.ey)+.10,e.z,e.col,e.r,0,0,e.cast);
          this.shock(e.x,e.z,e.r,e.col,e.life||.4,e.k||2);
          if(e.col===AFFIXES.armored.color) this.fx.shards(e.x,this.ey+1.2,e.z,e.col);
          else if(e.col===AFFIXES.voltaic.color) {
            for(let j=0;j<3;j++) {
              const a=j*2.1; this.beam(e.x+Math.cos(a)*.7,this.ey+.4,e.z+Math.sin(a)*.7,
                e.x+Math.cos(a+1)*.6,this.ey+1.7,e.z+Math.sin(a+1)*.6,e.col,.18,.23,2,FX.arc);
            }
          } else if(e.col?.[0]===.35 && e.col[1]===.85 && e.col[2]===1 && e.life===.35) this.fx.frost(e.x,e.z,e.r,e.col);
          break;
        case 'beam': {
          const w=e.w??.12, life=e.life??.15, kind=beamKind(w,life,e.col), floor=this.gy(e.x2,e.z2), y=e.y2??floor+1.3;
          // A scored beam supplies its own geometry; retain the contact mark.
          if (!scored?.has(e)) this.beam(e.x,e.y??this.ey+1.3,e.z,e.x2,y,e.z2,e.col,life,w,e.k??4,kind,e.cast);
          if (['chain','infection','siphon'].includes(e.cast)) this.fieldFx.add('release',e.x2,y,e.z2,e.col,.78,0,0,e.cast);
          if(kind===FX.rail) {
            this.fieldFx.add('strike',e.x2,y,e.z2,e.col,w*3,Math.atan2(e.z2-e.z,e.x2-e.x));
            if(Math.abs(y-floor)<1.6) this.fieldFx.mark(FX.scorch,e.x2,floor,e.z2,w*3,e.col,1.4);
          }
          break;
        }
        case 'slash': this.fieldFx.add('slash', e.x, this.ey+1.05, e.z, e.col, e.r, e.angle, e.half); break;
        case 'flare': this.burst(e.x, 1.4, e.z, 26, 9, 0.9, 0.2, [1.0, 0.3, 0.2], -6); this.flash(e.x, 3, e.z, [1.0, 0.3, 0.2], 30, 5, 0.6); break;
        case 'pickup': if (!e.small) this.fieldFx.add('collect',e.x,this.ey+.7,e.z,e.col || [.3,.9,1],.75); this.burst(e.x, 0.6, e.z, e.small ? 3 : 10, 3, 0.6, 0.14, e.col || [0.3, 0.9, 1], -3); break;
        case 'hurt': this.kick(0.22); break;
        case 'dodged': this.shock(e.x, e.z, 2.2, [0.6, 0.95, 1], 0.3, 4); break;
        case 'wardBreak': this.fieldFx.add('release',e.x,e.fy+.10,e.z,e.col,.95,0,0,'wardBreak'); break;
        case 'heal': this.fieldFx.add('heal', 0, 0, 0, [.31,1,.65]); break;
        case 'shake': this.kick(e.amount); break;
        case 'reveal': this.shock(e.x, e.z, 3, [1, 0.15, 0.6], 0.5, 3); this.burst(e.x, 1.2, e.z, 14, 5, 0.5, 0.18, [1, 0.15, 0.6]); break;
        case 'blink': this.burst(e.x, 1.2, e.z, 12, 4, 0.4, 0.2, [0.85, 0.4, 1]); break;
        case 'window': this.burst(e.x + e.nx * 0.5, 1.5, e.z + e.nz * 0.5, 26, 5, 0.9, 0.08, [0.6, 0.75, 0.85], 9); this.flash(e.x, 1.6, e.z, [0.7, 0.85, 1.0], 6, 2.2, 0.12); this.kick(0.15); break;
        case 'spawnfx': this.shock(e.x, e.z, 1.6, [1, 0.15, 0.5], 0.5, 2); this.burst(e.x, 0.3, e.z, 5, 3, 0.5, 0.16, [1, 0.15, 0.5], -2); break;
        case 'levelup': this.shock(e.x, e.z, 7, [1, 0.85, 0.4], 0.7, 4); this.burst(e.x, 1, e.z, 40, 8, 0.9, 0.2, [1, 0.85, 0.4], -4); this.flash(e.x, 2, e.z, [1, 0.85, 0.4], 18, 4, 0.5); break;
        default: break;
      }
    }
    // A death from a tick or the environment may have no hitmark or named attack source.
    for (const { dx, dz, px } of deaths.values()) if (px) this.impulse(dx, dz, px, 'elite death');
    this.ey = 0;
  }

  // ---- camera ----
  updateCamera(raid, input, dt, aspect) {
    const c = this.cam, p = raid.player, w = this.world = raid.world;
    const car = raid.driving;
    if (car) {
      // Follow turns while keeping any look offset the operator adds with mouse or stick.
      if (!this.followCar) {
        this.footLook = { yaw: c.yaw, pitch: c.pitch, blend: c.blend };
        c.pitch = 0.18;
      }
      c.yaw = this.followCar === car ? c.yaw + this.carYaw - car.yaw : Math.PI - car.yaw;
      this.carYaw = car.yaw;
    } else if (this.followCar) Object.assign(c, this.footLook);
    this.followCar = car;
    const wantShoulder = c.mode === 'shoulder' || input.aimHeld;
    c.blend = car ? 1 : clamp(c.blend + (wantShoulder ? 1 : -1) * dt / 0.3, 0, 1);
    const b = smoothstep(0, 1, c.blend);
    // The operator's floor (doc 64 Package 8), eased so a stair is a slope to the camera.
    const fy = w.hasHeight ? p.fy ?? w.floorAt(p.x, p.z) : 0;
    // A teleport or a storey jump is a cut: the camera and the eye snap to it.
    if (Math.hypot(p.x - this.px, p.z - this.pz) > 30 || Math.abs(fy - this.py) > 6) { this.px = p.x; this.pz = p.z; this.py = fy; this.eyeCut = true; }
    const k = 1 - Math.exp(-dt * 14);
    this.px += (p.x - this.px) * k; this.pz += (p.z - this.pz) * k; this.py += (fy - this.py) * (1 - Math.exp(-dt * 9));
    const px = this.px, pz = this.pz, py = this.py;
    // Tactical top-down: fixed 60 degree pitch, looking north (doc 04).
    const bossZoom = raid.boss && raid.boss.active ? 1.15 : 1;
    const d = c.dist * bossZoom;
    const la = 0.12;
    const sightX = input.viewAimX ?? input.aimX, sightZ = input.viewAimZ ?? input.aimZ;
    const ax = Number.isFinite(sightX) ? sightX : px, az = Number.isFinite(sightZ) ? sightZ : pz - 1;
    const tTx = px + (ax - px) * la, tTz = pz + (az - pz) * la;
    const tEx = tTx, tEy = d * 0.866 + py, tEz = tTz + d * 0.5;
    // Shoulder: over the right shoulder, free pitch, pulled back far enough to see what is
    // closing in from the sides (shoulderPose).
    const S = shoulderPose(w, px, py, pz, c.yaw, c.pitch, this.pose ||= {}, car ? 9 : 6.8);
    const sEx = S.ex, sEy = S.ey, sEz = S.ez, sTx = S.tx, sTy = S.ty, sTz = S.tz;
    c.ex = lerp(tEx, sEx, b); c.ey = lerp(tEy, sEy, b); c.ez = lerp(tEz, sEz, b);
    c.tx = lerp(tTx, sTx, b); c.ty = lerp(1.0 + py, sTy, b); c.tz = lerp(tTz, sTz, b);
    c.fov = lerp(0.62, SHOULDER_FOV, b);
    c.cut = lerp(clamp(d * 0.72, 18, 34), SHOULDER_CUT, b);
    c.shoulder = c.blend > 0.5;
    // A fixed camera for portraits and inspection overrides the game cameras.
    // A cutscene key may carry its own cut-away (the handoff eases it to the shoulder's).
    if (c.free) { const f = c.free; c.ex = f.ex; c.ey = f.ey; c.ez = f.ez; c.tx = f.tx; c.ty = f.ty; c.tz = f.tz; c.fov = f.fov || 0.6; c.cut = f.cut ?? 0; c.shoulder = true; }
    // The steady frame aims (aimPoint): shake moves the drawn camera, never the aim (DESIGN 2.2).
    const A = c.steady ||= {};
    A.ex = c.ex; A.ey = c.ey; A.ez = c.ez; A.shoulder = c.shoulder;
    const shaken = c.shake > 0;
    if (shaken) {
      const s = c.shake * 0.5;
      c.ex += (Math.random() - 0.5) * s; c.ey += (Math.random() - 0.5) * s; c.ez += (Math.random() - 0.5) * s;
      c.shake = Math.max(0, c.shake - dt * 1.6);
    }
    mat4Perspective(c.proj, c.fov, aspect, 0.3, 2600);
    mat4LookAt(c.view, c.ex, c.ey, c.ez, c.tx, c.ty, c.tz);
    this.contactSpring?.draw(dt, this.opts.shake, this.r, c);
    mat4Mul(c.vp, c.proj, c.view);
    const v = c.view;
    c.right = [v[0], v[4], v[8]]; c.up = [v[1], v[5], v[9]]; c.fwd = [-v[2], -v[6], -v[10]];
    c.tanY = Math.tan(c.fov / 2); c.tanX = c.tanY * aspect;
    if (shaken) {
      const m = this.steadyView ||= new Float32Array(16);
      mat4LookAt(m, A.ex, A.ey, A.ez, c.tx, c.ty, c.tz);
      A.right = [m[0], m[4], m[8]]; A.up = [m[1], m[5], m[9]]; A.fwd = [-m[2], -m[6], -m[10]];
    } else { A.right = c.right; A.up = c.up; A.fwd = c.fwd; }
    A.tanX = c.tanX; A.tanY = c.tanY;
  }

  // Return [x, z, y, body]. A sighted body contributes depth only; open plan ground
  // uses the chest-height plane, and empty shoulder sky gives a distant convergence point.
  aimPoint(ndcX, ndcY, raid) {
    const c = this.cam.steady || this.cam, p = raid.player, w = raid.world;
    let dx = c.fwd[0] + c.right[0] * ndcX * c.tanX + c.up[0] * ndcY * c.tanY;
    let dy = c.fwd[1] + c.right[1] * ndcX * c.tanX + c.up[1] * ndcY * c.tanY;
    let dz = c.fwd[2] + c.right[2] * ndcX * c.tanX + c.up[2] * ndcY * c.tanY;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    const H = w.hasHeight, pf = H ? p.fy ?? 0 : 0;
    if (c.shoulder) {
      // Start where the ray passes the operator: nothing behind them is aimed at.
      const t0 = Math.max(0, (p.x - c.ex) * dx + (pf + 1.3 - c.ey) * dy + (p.z - c.ez) * dz), far = SIGHT_FAR;
      const x0 = c.ex + dx * t0, y0 = c.ey + dy * t0, z0 = c.ez + dz * t0;
      let t = t0 + (far - t0) * gunRaycast(w, x0, z0, c.ex + dx * far, c.ez + dz * far, y0, c.ey + dy * far);
      const hit = pickBody(this, raid, c.ex, c.ey, c.ez, dx, dy, dz, t0, t);
      if (hit) t = hit.t;
      return [c.ex + dx * t, c.ez + dz * t, c.ey + dy * t, hit ? hit.e : null];
    }
    if (dy < -0.02) {
      let plane = 1.3 + pf, t = (plane - c.ey) / dy;
      // On a storey or a span of a mall tower the aim keeps to that floor: a cursor past its
      // edge must not drop to the street far below and drag the camera after it.
      const S = w.size, pi = Math.floor(p.z) * S + Math.floor(p.x), held = !!(w.stackMask && pi >= 0 && pi < S * S && w.stackMask[pi]);
      for (let k = 0; k < 3 && H && !held; k++) {
        const f = w.floorAt(c.ex + dx * t, c.ez + dz * t) + 1.3;
        if (Math.abs(f - plane) < 0.01) break;
        plane = f; t = (plane - c.ey) / dy;
      }
      const hit = pickBody(this, raid, c.ex, c.ey, c.ez, dx, dy, dz, 0, t + 2 / -dy);
      if (hit) return [c.ex + dx * hit.t, c.ez + dz * hit.t, c.ey + dy * hit.t, hit.e];
      return [c.ex + dx * t, c.ez + dz * t, plane, null];
    }
    const l = Math.hypot(dx, dz) || 1;
    return [p.x + dx / l * 60, p.z + dz / l * 60, pf + 1.3, null];
  }

  // World point to CSS pixels. Returns false when behind the camera.
  toScreen(x, y, z, w, h, out) {
    project(this.cam.vp, x, y, z, this.tmp);
    if (this.tmp[2] <= 0.01) return false;
    out[0] = (this.tmp[0] * 0.5 + 0.5) * w;
    out[1] = (1 - (this.tmp[1] * 0.5 + 0.5)) * h;
    out[2] = this.tmp[2];
    return true;
  }

  // ---- the operator ----
  drawPlayer(raid, t, input, storm = shearwakePose(raid.player, raid.time)) {
    const p = raid.player, cls = CLASSES[p.classId], cc = cls.color, id = p.classId;
    if (p.dead || p.hidden) return;
    const melee = id === 'blade', moving = p.moving ? 1 : 0, rec = this.recoil;
    const flick = (p.iframes > 0 ? 0.4 : 0) + p.hurtT * 3;
    // Whole-body motion: tumble, lunge, hop or slide on the dodge; a shudder when hit.
    if (p.dodgeT > this.dodgeMax || p.dodgeT <= 0) this.dodgeMax = Math.max(0.12, p.dodgeT);
    const dg = p.dodgeT > 0 ? 1 - p.dodgeT / this.dodgeMax : 0, dodging = p.dodgeT > 0 && this.dodgeMax > 0.1;
    let pitch = 0, roll = Math.sin(t * 45) * 0.12 * p.hurtT * 4, y = 0, crouch = 0.03, lean = moving ? 0.24 : 0.07 + Math.sin(t * 1.7) * 0.012, pivot = 0;
    if (p.chain?.target) {
      const phase = clamp(1 - (p.chain.due - raid.time) / p.chain.k.spacing, 0, 1);
      y += Math.sin(phase * Math.PI) * 0.55; lean += 0.15;
    }
    if (dodging) {
      if (id === 'rifleman') { pitch = dg * 6.283; pivot = 0.75; crouch = 0.3; lean = 0.9; y = -0.15 * Math.sin(dg * 3.14); }
      else if (id === 'blade') { pitch = 0.55; lean = 0.5; crouch = 0.12; }
      else if (id === 'summoner') { y = Math.sin(dg * 3.14) * 0.7; crouch = 0.18 * Math.sin(dg * 3.14); lean = 0.3; }
      else { pitch = -0.5; crouch = 0.42; lean = -0.2; }
    }
    if (p.channel) { lean = 0.16; crouch = 0.08; }
    const pose = this.scoreView?.poses.get(p);
    if (pose) { crouch += (pose.animation||0)*.21; lean -= (pose.animation||0)*.14; }
    const seat = raid.cabinPose || raid.cabinExit;
    const travel = seat ? smoothstep(0, SEAT_BLEND, raid.time - seat.transition) : 0;
    const seated = raid.cabinExit ? 1 - travel : travel;
    if (seat) {
      const pos=cabinPoint(seat.v,-.42,.06);
      this.begin(lerp(p.x,pos.x,seated),lerp(p.z,pos.z,seated),Math.PI/2-seat.v.yaw);
      crouch=.41*seated; lean=-.07*seated;
    } else {
      if (storm) { crouch += 0.09 * storm.reach; roll += 0.10 * storm.reach; }
      this.begin(p.x + Math.cos(p.face)*(pose?.movement||0), p.z + Math.sin(p.face)*(pose?.movement||0), storm?.yaw ?? p.face, y, pitch, roll, pivot);
    }

    // Hand targets relative to the chest: both hands on the weapon, or a blade stance.
    const kick = rec * 0.07 + (p.channel ? Math.sin(t * 70) * 0.012 : 0);
    let hr, hl, sw = 0;
    if (melee) {
      sw = p.swingT > 0 ? 1 - p.swingT / 0.2 : 0;
      hr = p.swingT > 0 ? [0.42 - sw * 0.85, -0.12 + Math.sin(sw * 3.14) * 0.1, 0.3 + Math.sin(sw * 3.14) * 0.28] : [0.3, -0.36, 0.22];
      hl = p.swingT > 0 ? [-0.3, -0.2, -0.05] : [-0.24, -0.3, 0.16];
      if (storm && !seat) {
        const w = storm.reach;
        hr = [lerp(hr[0], 0.68, w), lerp(hr[1], -0.15, w), lerp(hr[2], 0.18, w)];
        hl = [lerp(hl[0], -0.43, w), lerp(hl[1], -0.19, w), lerp(hl[2], -0.17, w)];
      }
    } else if (dodging && id === 'rifleman') { hr = [0.16, -0.3, 0.2]; hl = [-0.1, -0.3, 0.26]; }
    else if (id === 'seamwright' && p.swingT > 0) {
      // The thrust: both hands drive the driver straight out along the aim, then draw back.
      const k = Math.sin((1 - p.swingT / 0.2) * Math.PI) * 0.34;
      hr = [0.12, -0.14, 0.24 + k]; hl = [-0.02, -0.12, 0.5 + k];
    } else { hr = [0.15, -0.17, 0.24 - kick]; hl = [-0.03, -0.14, 0.56 - kick]; }
    const lift = !melee && !dodging && Number.isFinite(input?.aimY) ? Math.atan(raid.lineOfFire(p.x, p.z, raid.bodyY(p) + 1.3, null, input).k) : 0;
    if (lift) {
      const up = hl[1] - hr[1], fwd = hl[2] - hr[2];
      hl[1] = hr[1] + up * Math.cos(lift) + fwd * Math.sin(lift);
      hl[2] = hr[2] - up * Math.sin(lift) + fwd * Math.cos(lift);
    }
    const J = this.rig({ s: 1, a: p.animT, m: moving, crouch, lean, stance: moving || melee ? 0 : 0.8, hr, hl, nod: -0.05 });
    if (seat) for(let i=0;i<2;i++) {
      J.ft[i][2]+=.58*seated;
      this.ik(J.hip[i],J.ft[i],.46,.46,0,.6,1,J.kn[i]);
    }
    const armor = id === 'blade' ? [0.2, 0.18, 0.2] : id === 'toxic' ? [0.2, 0.23, 0.19] : id === 'summoner' ? [0.25, 0.22, 0.17] : [0.19, 0.22, 0.26];
    const cloth = id === 'blade' ? [0.09, 0.07, 0.09] : id === 'toxic' ? [0.11, 0.13, 0.1] : [0.08, 0.09, 0.11], dark = [0.05, 0.055, 0.065], em = flick;

    // Undersuit limbs, then the armour strapped over them.
    tailoredBody(this,J,cloth,cloth,dark,em,1.06,.70);
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      this.plate(J.hip[i], J.kn[i], 0.5, k * 0.055, 0.04, 0.15, 0.27, 0.12, armor, em, ARM, WEAR.carrier);         // thigh
      this.plate(J.kn[i], J.ft[i], 0.42, 0, 0.045, 0.12, 0.3, 0.095, armor, em, ARM, WEAR.carrier);                  // greave
      this.blob(J.kn[i][0], J.kn[i][1], J.kn[i][2] + 0.05, 0.13, 0.13, 0.12, P, armor, em, ARM); // knee cap
      this.blob(J.ft[i][0], J.ft[i][1] - 0.035, J.ft[i][2] + 0.07, 0.155, 0.18, 0.31, P, dark, em, RUB, WEAR.boot); // boot
      this.blob(J.ft[i][0], J.ft[i][1] + 0.06, J.ft[i][2], 0.13, 0.12, 0.14, P, dark, em, RUB);  // ankle cuff
      if (!(melee && i === 0)) this.blob(J.sh[i][0] + k * 0.03, J.sh[i][1] + 0.03, J.sh[i][2], 0.18, 0.15, 0.20, P, armor, em, ARM, WEAR.mantle); // pauldron
      this.plate(J.el[i], J.ha[i], 0.45, 0, 0, 0.11, 0.2, 0.11, armor, em, ARM, CYL);           // bracer
      this.blob(J.ha[i][0], J.ha[i][1], J.ha[i][2], 0.1, 0.1, 0.12, P, dark, em, RUB);           // glove
    }
    // Belt, pouches and holster.
    const pv = J.pel;
    this.blob(0, pv[1] + 0.1, pv[2], 0.36, 0.07, 0.28, P, dark, em, RUB, CYL);
    this.blob(0, pv[1] + 0.1, pv[2] + 0.14, 0.061, 0.042, 0.03, P, [.34,.32,.26], em, ARM, WEAR.carrier);
    this.blob(-0.19, pv[1] + 0.02, pv[2] + 0.05, 0.08, 0.14, 0.12, P, armor, em, ARM, BOX);
    this.blob(0.2, pv[1] - 0.06, pv[2] + 0.02, 0.07, 0.2, 0.11, P, dark, em, RUB, BOX);
    // Chest rig: plates follow the spine.
    const c = J.chest, d = J.sd, mx = (pv[1] + c[1]) / 2, mz = (pv[2] + c[2]) / 2;
    this.part(WEAR.carrier, 0, c[1] - 0.14, c[2] + 0.115 - d[2] * 0.14, 0.37, 0.34, 0.12, d[0], d[1], d[2], P, armor, em, ARM);
    this.part(BOX, 0, mx - 0.02, mz + 0.12, 0.26, 0.16, 0.06, d[0], d[1], d[2], P, armor, em, ARM);
    this.part(BOX, 0, c[1] - 0.1, c[2] + 0.166 - d[2] * 0.1, 0.2, 0.025, 0.012, d[0], d[1], d[2], E, cc, 3.5);
    this.part(CYL, 0, c[1] + 0.04, c[2] + 0.01, 0.2, 0.09, 0.2, d[0], d[1], d[2], P, armor, em, ARM); // collar

    // The webbing turns over the shoulder; buckles and flat magazine pockets break up the plate.
    for (const k of [-1,1]) {
      this.seg(k*.13,c[1]+.058,c[2]-.105,k*.13,c[1]+.077,c[2]+.052,.021,P,dark,em,FAB);
      this.seg(k*.13,c[1]+.077,c[2]+.052,k*.105,c[1]-.112,c[2]+.164,.020,P,dark,em,FAB);
      this.blob(k*.11,c[1]-.06,c[2]+.146,.052,.036,.022,P,[.33,.31,.25],em,ARM,WEAR.carrier);
      this.part(WEAR.carrier,k*.082,mx,mz+.149,.136,.19,.074,...d,P,[.13,.14,.13],em,FAB);
    }
    // Helmet or mask, by class.
    const h = J.head, hx = h[0], hy = h[1], hz = h[2];
    if (id === 'toxic') {
      this.blob(hx, hy + 0.01, hz - 0.01, 0.27, 0.3, 0.29, P, [0.13, 0.15, 0.12], em, RUB);           // hood
      this.blob(hx, hy - 0.02, hz + 0.1, 0.19, 0.2, 0.12, P, dark, em, RUB);                           // mask
      for (const k of [-1, 1]) { this.blob(hx + k * 0.055, hy + 0.03, hz + 0.145, 0.07, 0.07, 0.04, E, cc, 4.5); this.seg(hx + k * 0.07, hy - 0.08, hz + 0.1, hx + k * 0.15, hy - 0.11, hz + 0.16, 0.045, P, [0.16, 0.17, 0.15], em, ARM, CYL); }
      this.seg(hx, hy - 0.07, hz + 0.14, hx, hy - 0.2, c[2] + 0.15, 0.022, P, dark, em, RUB);         // hose
    } else if (id === 'blade') {
      this.blob(hx, hy, hz, 0.22, 0.26, 0.24, P, SKIN[2], em, SUB.FACE, WEAR.face);
      this.blob(hx, hy + 0.07, hz - 0.03, 0.24, 0.17, 0.26, P, [0.06, 0.05, 0.07], em, HAR);          // hair
      this.seg(hx, hy + 0.08, hz - 0.12, hx, hy - 0.02 + Math.sin(t * 5) * 0.02, hz - 0.36 - moving * 0.1, 0.045, P, [0.06, 0.05, 0.07], em, HAR, CAPSULE, 0.02); // tail
      this.blob(hx, hy - 0.05, hz + 0.08, 0.2, 0.11, 0.12, P, dark, em, ARM);                          // half mask
      this.blob(hx, hy + 0.035, hz + 0.115, 0.17, 0.028, 0.03, E, cc, 5, 0, BOX);                      // eye strip
      // Scarf: a long tail that trails when moving.
      this.blob(0, J.neck[1] + 0.01, J.neck[2], 0.21, 0.09, 0.21, P, [cc[0] * 0.5, cc[1] * 0.3, cc[2] * 0.4], em, FAB, CYL);
      this.seg(-0.08, J.neck[1], J.neck[2] - 0.08, -0.16 + Math.sin(t * 4) * 0.05, J.neck[1] - 0.25 + moving * 0.2, J.neck[2] - 0.5 - moving * 0.25, 0.05, P, [cc[0] * 0.5, cc[1] * 0.3, cc[2] * 0.4], em, FAB, CAPSULE, 0.025);
    } else {
      this.blob(hx,hy-.014,hz,.213,.25,.226,P,SKIN[1],em,SUB.FACE,WEAR.face);
      this.blob(hx,hy+.052,hz-.018,.26,.21,.29,P,armor,em,ARM,WEAR.mantle);                               // helmet shell
      this.blob(hx,hy-.068,hz+.071,.18,.094,.115,P,dark,em,RUB,WEAR.carrier);                     // jaw guard
      if (id === 'summoner') { for (const k of [-1, 1]) { this.seg(hx + k * 0.055, hy + 0.02, hz + 0.1, hx + k * 0.055, hy + 0.02, hz + 0.16, 0.042, P, dark, em, ARM, CYL); this.blob(hx + k * 0.055, hy + 0.02, hz + 0.165, 0.06, 0.06, 0.02, E, cc, 5); } }
      else {
        this.blob(hx,hy+.018,hz+.099,.212,.069,.096,MAT.GLOSS,[.053,.095,.115],em);
        for (const k of [-1,1]) {
          this.blob(hx+k*.077,hy+.021,hz+.13,.047,.012,.014,E,cc,1.12);
          this.seg(hx+k*.104,hy+.017,hz+.082,hx+k*.121,hy+.003,hz-.056,.011,P,dark,em,RUB);
        }
      }
      for (const k of [-1, 1]) this.blob(hx + k * 0.13, hy - 0.01, hz, 0.04, 0.09, 0.09, P, dark, em, ARM, CYL); // ear modules
    }

    if (seat) return;
    // Back kit and the weapon.
    const bz = mz - 0.19, by = mx + 0.1, R = J.ha[1];
    // Rotate the gun about the grip after drawing the body and backpack.
    const poseGun = () => {
      if (!lift) return;
      const [x, y, z] = this.L(...R);
      this.begin(p.x, p.z, p.face, 0, -lift, roll);
      const w = this.L(...R);
      this.ox += x - w[0]; this.oy += y - w[1]; this.oz += z - w[2];
    };
    if (id === 'rifleman') {
      this.part(WEAR.carrier, 0, by, bz, 0.34, 0.46, 0.20, d[0], d[1], d[2], P, [0.1, 0.11, 0.13], em, ARM);
      this.part(BOX, 0, by + 0.12, bz - 0.08, 0.2, 0.12, 0.04, d[0], d[1], d[2], P, armor, em, ARM);
      this.seg(0.12, by + 0.2, bz, 0.14, by + 0.62, bz - 0.06, 0.008, P, dark, em, ARM, CYL);         // antenna
      this.blob(0.14, by + 0.63, bz - 0.06, 0.03, 0.03, 0.03, E, cc, 5);
      // Rifle: receiver, stock, barrel with shroud, magazine and optic, along the grip line.
      poseGun();
      const gx = R[0], gy = R[1] + 0.02, gz = R[2];
      this.blob(gx - 0.03, gy + 0.03, gz + 0.16, 0.06, 0.1, 0.5, P, [0.07, 0.075, 0.085], em, ARM, BOX);
      this.blob(gx - 0.03, gy + 0.01, gz - 0.2, 0.05, 0.11, 0.24, P, [0.05, 0.05, 0.06], em, RUB, BOX);
      this.seg(gx - 0.03, gy + 0.045, gz + 0.4, gx - 0.03, gy + 0.045, gz + 0.86, 0.02, P, [0.04, 0.04, 0.05], em, ARM, CYL);
      this.seg(gx - 0.03, gy + 0.045, gz + 0.4, gx - 0.03, gy + 0.045, gz + 0.62, 0.034, P, [0.09, 0.1, 0.11], em, ARM, CYL);
      this.blob(gx - 0.03, gy - 0.1, gz + 0.12, 0.04, 0.18, 0.08, P, [0.05, 0.05, 0.06], em, ARM, BOX);
      this.blob(gx - 0.03, gy + 0.11, gz + 0.14, 0.035, 0.045, 0.16, P, dark, em, ARM, BOX);
      this.blob(gx - 0.03, gy + 0.11, gz + 0.225, 0.03, 0.03, 0.01, E, cc, 4);

    } else if (id === 'blade') {
      // Sheath across the back and the blade in hand: guard, grip, edge.
      this.seg(-0.2, by + 0.3, bz + 0.04, 0.22, by - 0.35, bz - 0.04, 0.035, P, dark, em, RUB);
      const tip = p.swingT > 0 ? [R[0] - Math.cos(sw * 3.14) * 1.05, R[1] + 0.18, R[2] + 0.35 + Math.sin(sw * 3.14) * 0.9] : [R[0] + 0.1, R[1] + 0.35, R[2] + 1.1];
      if (storm) {
        tip[0] = lerp(tip[0], R[0] + 1.05, storm.reach);
        tip[1] = lerp(tip[1], R[1] + 0.17 * Math.sin(storm.yaw - p.face), storm.reach);
        tip[2] = lerp(tip[2], R[2] + 0.34, storm.reach);
      }
      const tx = tip[0] - R[0], ty = tip[1] - R[1], tz = tip[2] - R[2];
      this.seg(R[0] - tx * 0.14, R[1] - ty * 0.14, R[2] - tz * 0.14, R[0] + tx * 0.06, R[1] + ty * 0.06, R[2] + tz * 0.06, 0.022, P, dark, em, RUB, CYL);
      this.part(BOX, R[0] + tx * 0.08, R[1] + ty * 0.08, R[2] + tz * 0.08, 0.16, 0.025, 0.05, tx, ty, tz, P, armor, em, ARM);
      this.part(BOX, R[0] + tx * 0.56, R[1] + ty * 0.56, R[2] + tz * 0.56, 0.012, Math.hypot(tx, ty, tz) * 0.94, 0.055, tx, ty, tz, E, cc, 6);
      this.part(BOX, R[0] + tx * 0.56, R[1] + ty * 0.56, R[2] + tz * 0.56, 0.02, Math.hypot(tx, ty, tz) * 0.9, 0.02, tx, ty, tz, P, [0.5, 0.52, 0.56], em, ARM);
    } else if (id === 'summoner') {
      // Drone bay on the back, a shoulder lamp and a drum launcher.
      this.part(BOX, 0, by, bz - 0.03, 0.36, 0.46, 0.2, d[0], d[1], d[2], P, [0.14, 0.13, 0.11], em, ARM);
      for (const k of [-1, 1]) { this.seg(k * 0.1, by + 0.14, bz - 0.14, k * 0.1, by + 0.14, bz - 0.2, 0.07, P, dark, em, ARM, CYL); this.blob(k * 0.1, by + 0.14, bz - 0.21, 0.09, 0.09, 0.02, E, cc, 2.5 + Math.sin(t * 3 + k) * 1); }
      this.blob(0.27, c[1] + 0.07, c[2] - 0.02, 0.08, 0.08, 0.12, P, dark, em, ARM, BOX);
      this.blob(0.27, c[1] + 0.07, c[2] + 0.05, 0.06, 0.06, 0.02, E, [1, 0.95, 0.8], 5);
      poseGun();
      const gx = R[0] - 0.03, gy = R[1] + 0.03, gz = R[2];
      this.seg(gx, gy, gz - 0.12, gx, gy, gz + 0.62, 0.062, P, [0.12, 0.12, 0.13], em, ARM, CYL);
      this.seg(gx, gy - 0.03, gz + 0.08, gx, gy - 0.03, gz + 0.3, 0.095, P, [0.2, 0.18, 0.13], em, ARM, CYL);
      this.blob(gx, gy, gz + 0.63, 0.1, 0.1, 0.03, E, cc, 4);
      this.blob(gx, gy - 0.12, gz - 0.02, 0.04, 0.14, 0.06, P, dark, em, RUB, BOX);
    } else if (id === 'seamwright' || id === 'surveyor') {
      const field = id === 'seamwright', gx = R[0], gy = R[1], gz = R[2];
      // Flat spool case or folding survey staff; a short driver or a long optical rail.
      this.blob(0, by, bz - 0.07, field ? 0.38 : 0.19, field ? 0.30 : 0.48, 0.16, P, armor, em, ARM, BOX);
      for (const k of [-1, 1]) {
        if (field) this.seg(k * 0.10, by, bz - 0.15, k * 0.10, by, bz - 0.21, 0.075, P, dark, em, ARM, CYL);
        else this.seg(k * 0.08, by - 0.37, bz - 0.14, k * 0.04, by + 0.36, bz - 0.14, 0.02, P, dark, em, ARM, CYL);
      }
      this.blob(gx, gy, gz + 0.13, 0.095, 0.10, field ? 0.30 : 0.46, P, dark, em, ARM, BOX);
      this.seg(gx, gy, gz + 0.18, gx, gy, gz + (field ? 0.41 : 0.80), field ? 0.048 : 0.025, P, armor, em, ARM, CYL);
      this.blob(gx, gy + 0.065, gz + 0.15, 0.036, 0.035, 0.12, E, cc, 2, 0, BOX);
    } else {
      // Twin tanks on the back, hoses to a sprayer with a glowing reservoir.
      for (const k of [-1, 1]) {
        this.part(CAPSULE, k * 0.1, by, bz - 0.04, 0.15, 0.48, 0.15, d[0], d[1], d[2], P, [0.16, 0.19, 0.15], em, ARM);
        this.part(CAPSULE, k * 0.1, by, bz - 0.04, 0.11, 0.3, 0.16, d[0], d[1], d[2], E, cc, 1.4 + Math.sin(t * 2.2 + k) * 0.4);
      }
      poseGun();
      const gx = R[0] - 0.03, gy = R[1] + 0.03, gz = R[2];
      this.seg(gx, gy, gz - 0.1, gx, gy, gz + 0.5, 0.04, P, [0.13, 0.15, 0.12], em, ARM, CYL);
      this.seg(gx, gy, gz + 0.5, gx, gy + 0.01, gz + 0.72, 0.045, P, dark, em, ARM, CONE);
      this.blob(gx, gy + 0.09, gz + 0.16, 0.1, 0.12, 0.16, E, cc, 2.2);
      this.seg(0.1, by - 0.15, bz, gx, gy - 0.02, gz - 0.1, 0.02, P, dark, em, RUB);
      this.blob(gx, gy - 0.12, gz, 0.04, 0.14, 0.06, P, dark, em, RUB, BOX);
    }
    this.glow(p.x, 1.3, p.z, 1.6, cc, 0.07);
    const barrier = p.barrier + p.shield;
    if (barrier > 0) this.ring(p.x, p.z, 0.95, [0.3, 0.8, 1], 0.9 * Math.min(1, barrier / 20), 0.8, 0.05, 0, 0, 0.1);

  }

  // ---- civilians and disguised Mimics ----
  drawCivilian(e, t, hf, fall = 0) {
    // Clinic patients wear the same pale gown, so an escort reads as one group.
    const L = e.look | 0, coat = e.uniform || (e.patient ? [0.62, 0.74, 0.72] : COATS[L % COATS.length]), skin = SKIN[(L >> 3) % SKIN.length], hair = HAIR[(L >> 1) % HAIR.length];
    const pants = L % 3 === 0 ? [0.07, 0.08, 0.12] : [coat[0] * 0.45, coat[1] * 0.45, coat[2] * 0.5];
    // Passive sense: a faint shimmer on nearby Mimics, no identification (doc 03).
    const twitch = e.isMimic && e.shimmer > 0 ? (hash2(e.id, Math.floor(t * 9)) > 0.86 ? 0.9 : 0) * e.shimmer : 0;
    const sus = e.state === 'suspicious' ? 0.25 + 0.25 * Math.sin(t * 20) : 0;
    const em = hf + twitch + sus, s = 0.92 + ((L >> 2) % 5) * 0.035, wide = 0.9 + ((L >> 4) % 3) * 0.08;
    const fleeing = e.state === 'flee', outfit = L % 4, female = (L >> 1) % 2 === 0;
    // A lurker's gesture (doc 64, Package 3): it beckons with a raised arm, or a stolen radio
    // blinks amber in its hand, or a faint ring of disturbance spreads 9 m round it.
    const lure = !fleeing && !fall ? e.lurker : null, beckon = lure === 'assimilate' && !e.taken, brace = e.tellT > 0, thief = lure === 'thief';
    const umbrella = L % 3 === 0 && !fleeing && !fall && !beckon && !brace && !thief && !e.uniform;
    if (lure === 'aura' && e.outlineT > 0) {
      drawSkillRange(this, 'enemy', { x: e.x, z: e.z, r: LURK.aura });
      this.ring(e.x, e.z, LURK.aura, [0.55, 0.45, 1], 1, 0.977, 0.025);
    }
    if (this.people) {
      const batch = this.people, named = e.outfit ? batch.meta.models.findIndex(m => m.name === e.outfit) : -1;
      const index = named < 0 ? batch.choose(L, female) : named, model = batch.meta.models[index], n = batch.counts[index];
      // A crowded bucket can still use a procedural body; never leave a contact invisible.
      if (n < PEOPLE_CAP) {
        const height = (model.name.startsWith('woman_') ? 1.69 : 1.79) * s, scale = height / model.height;
        const clip = fall ? 'Death' : brace ? 'Interact' : beckon ? 'Wave' : fleeing || thief ? 'Run' : e.moving ? 'Walk' : 'Idle';
        let phase = t + L * .17;
        if (fall) {
          const death = batch.meta.sets[model.set].clips.Death;
          phase = Math.min(1, fall) * (death.frames - 1) / death.fps;
        } else if (e.moving && (clip === 'Walk' || clip === 'Run')) phase = e.animT / (clip === 'Run' ? 10 : 3.6);
        batch.emit(index, e.x, this.by, e.z, Math.PI / 2 - e.face, scale, coat, em, clip, phase);
        const blink = thief && Math.sin(t * 9 + e.id) > 0;
        if (umbrella || blink || brace) {
          // Interpolate the grip at exactly the two pose rows uploaded for this instance.
          const data = batch.data[index], off = n * INST_FLOATS + 16, grip = this.r.people.grip;
          const a = data[off] * 3, b = data[off+1] * 3, u = data[off+2];
          const hand = [0, 1, 2].map(k => lerp(grip[a+k], grip[b+k], u) * scale);
          this.begin(e.x, e.z, e.face);
          if (umbrella) this.drawUmbrella(hand, height + .28 * s, L, em);
          if (blink || brace) {
            const [x, y, z] = this.L(...hand);
            if (blink) this.glow(x, y, z, .35, [1, .7, .2], 1.6);
            if (brace) this.glow(x, y, z, .28, [1, .43, .26], 1.8);
          }
        }
        return;
      }
    }
    this.begin(e.x, e.z, e.face, -fall * fall * 0.25, -fall * 1.45, 0, 0);
    const J = this.rig({
      s, wide, a: e.animT, m: e.moving ? (fleeing ? 1.25 : thief ? 1.1 : 0.8) : 0, lean: fleeing ? 0.3 : e.state === 'suspicious' ? -0.05 : 0.04 + Math.sin(t * 1.3 + e.id) * 0.01,
      hr: brace ? [0.18, 0.4, 0.15] : beckon ? [0.22, 0.42 + Math.sin(t * 4 + e.id) * 0.12, 0.3] : thief ? [0.16, -0.05, 0.3] : umbrella ? [0.2, -0.18, 0.2] : fleeing ? [0.3, 0.3, 0.1] : null,
      hl: fleeing ? [-0.3, 0.32, 0.1] : null, tilt: e.state === 'suspicious' ? 0.03 : 0,
    });
    if (thief && Math.sin(t * 9 + e.id) > 0) { this.L(J.ha[1][0], J.ha[1][1], J.ha[1][2]); this.glow(this.w[0], this.w[1], this.w[2], 0.35, [1, 0.7, 0.2], 1.6); }
    if (brace) { this.L(...J.ha[1]); this.glow(this.w[0], this.w[1], this.w[2], 0.28, [1, 0.43, 0.26], 1.8); }
    tailoredBody(this,J,coat,pants,skin,em,wide*(female?.97:1.03),outfit===1?.92:.66);
    const pv = J.pel, c = J.chest, d = J.sd, h = J.head;
    for (let i = 0; i < 2; i++) {
      this.blob(J.ft[i][0], J.ft[i][1] - 0.04, J.ft[i][2] + 0.06, 0.133 * s, 0.14 * s, 0.26 * s, P, [0.055, 0.05, 0.045], em, RUB, WEAR.boot);
      this.blob(J.ha[i][0], J.ha[i][1]-.034*s, J.ha[i][2], 0.075 * s, 0.137 * s, 0.085 * s, P, skin, em, SKN);
    }
    // Outfit: long coat, hooded jacket, skirt or shirt.
    if (outfit === 1) {
      for(const k of [-1,1]) this.seg(k*.10*s,pv[1]+.104*s,pv[2]+.156*s,k*.175*s,pv[1]+.135*s,pv[2]+.125*s,.009*s,P,pants,em,FAB);
      for(let j=0;j<4;j++) this.blob(.021*s,c[1]-(.20+.11*j)*s,c[2]+.143*s,.021*s,.021*s,.013*s,P,[.15,.13,.11],em,ARM);
    }
    else if (outfit === 2) { this.blob(h[0], h[1] + 0.01, h[2] - 0.05, 0.27 * s, 0.3 * s, 0.27 * s, P, coat, em, FAB); this.blob(0, c[1] - 0.05, c[2] - 0.13, 0.26 * s, 0.2 * s, 0.14 * s, P, coat, em, FAB); }
    else if (female && outfit === 0) this.part(CONE, 0, pv[1] - 0.12 * s, pv[2], 0.5 * s * wide, 0.5 * s, 0.4 * s, 0, 1, 0, P, [coat[0] * 0.7, coat[1] * 0.7, coat[2] * 0.75], em, FAB);
    else { this.part(BOX, 0.0, c[1] - 0.16, c[2] + 0.115, 0.05 * s, 0.26 * s, 0.01, d[0], d[1], d[2], P, [0.4, 0.08, 0.1], em, FAB); }
    // Head: face, hair by style, sometimes a cap.
    this.blob(h[0], h[1], h[2], 0.2 * s, 0.25 * s, 0.22 * s, P, skin, em, SUB.FACE, WEAR.face);
    for (const k of [-1,1]) {
      this.blob(h[0]+k*.092*s,h[1]-.018*s,h[2],.034*s,.061*s,.035*s,P,skin,em,SKN);
      this.seg(k*.13*s,c[1]+.04*s,c[2]+.092*s,k*.021*s,c[1]-.16*s,c[2]+.132*s,.016*s,P,coat,em,FAB);
    }
    if (outfit !== 2) {
      const style = (L >> 2) % 4;
      this.blob(h[0],h[1],h[2]-.005*s,.213*s,.262*s,.232*s,P,hair,em,HAR,WEAR.hair);
      if (style === 1 || female) this.blob(h[0], h[1] - 0.04 * s, h[2] - 0.07 * s, 0.23 * s, 0.26 * s, 0.16 * s, P, hair, em, HAR);
      if (style === 2) this.seg(h[0], h[1] + 0.05 * s, h[2] - 0.11 * s, h[0], h[1] - 0.16 * s, h[2] - 0.2 * s, 0.04 * s, P, hair, em, HAR, CAPSULE, 0.02 * s);
      if (style === 3) { this.blob(h[0], h[1] + 0.1 * s, h[2], 0.23 * s, 0.09 * s, 0.24 * s, P, coat, em, FAB, CYL); this.blob(h[0], h[1] + 0.07 * s, h[2] + 0.14 * s, 0.18 * s, 0.02 * s, 0.14 * s, P, coat, em, FAB, BOX); }
    }
    // Carried things: a bag, a briefcase, an umbrella.
    if (e.uniform) { /* staff carry nothing */ } else if (L % 5 === 2) { this.blob(-0.2 * s * wide, pv[1] + 0.05, pv[2] - 0.05, 0.1, 0.3, 0.26, P, [0.12, 0.08, 0.05], em, RUB, BOX); this.seg(-0.2 * s * wide, pv[1] + 0.2, pv[2], 0.18 * s, c[1], c[2], 0.012, P, [0.08, 0.06, 0.04], em, RUB); }
    else if (L % 5 === 4 && !fleeing && !umbrella) this.blob(J.ha[0][0], J.ha[0][1] - 0.18, J.ha[0][2], 0.08, 0.26, 0.36, P, [0.07, 0.06, 0.05], em, RUB, BOX);
    if (umbrella) this.drawUmbrella(J.ha[1], h[1] + .5 * s, L, em);
  }

  drawUmbrella(R, ty, look, em) {
    const uc = COATS[(look >> 2) % COATS.length], col = uc.map(v => v * 1.5 + .06);
    this.seg(R[0], R[1] - 0.05, R[2], R[0] - 0.05, ty, R[2] - 0.08, 0.012, P, [0.05, 0.05, 0.05], 0, ARM, CYL);
    this.blob(R[0] - 0.05, ty, R[2] - 0.08, 1.2, 0.33, 1.2, P, col, em, FAB, WEAR.canopy);
    for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4; this.seg(R[0] - 0.05, ty + 0.14, R[2] - 0.08, R[0] - 0.05 + Math.cos(an) * 0.6, ty - 0.14, R[2] - 0.08 + Math.sin(an) * 0.6, 0.008, P, [0.03, 0.03, 0.03], 0, ARM, CYL); }
  }

  // ---- field jobs and conditional exits (doc 34) ----
  // A place and a beneficiary the operator can read from the street: the clinic's lit
  // cross, a van with its driver at a ramp, a relay mast inside the ring it must hold.
  drawChapter(raid, onFloor, t) {
    for (const prop of raid.chapter.frame.props || []) {
      const { x, z, kind, active, opened } = prop;
      if (Math.hypot(x - this.px, z - this.pz) > 85) continue;
      onFloor(x, z);
      const steel = [0.17, 0.22, 0.24], lamp = active ? [0.32, 0.92, 0.8] : [0.95, 0.64, 0.22];
      if (kind === 'crate') {
        this.box(x, 0.45, z, 1.8, 0.9, 1.1, 0, P, steel, 0, ARM);
        this.box(x, opened ? 0.15 : 0.95, z + (opened ? 1.2 : 0), 1.9, 0.15, 1.2, 0, P, lamp, 0.6);
      } else if (kind === 'beacon') {
        const h = active ? 2 : 0.75;
        this.box(x, 0.18, z, 0.8, 0.36, 0.8, 0, P, steel, 0, ARM);
        this.box(x, h / 2, z, 0.12, h, 0.12, 0, P, steel);
        this.box(x, h, z, 0.6, 0.15, 0.15, 0, E, lamp, active ? 2 : 0.5);
      } else {
        this.box(x, 0.68, z, 0.32, 1.36, 0.32, 0, P, steel);
        this.box(x, 1.38, z, 0.7, 0.42, 0.18, 0, E, lamp, 0.7);
      }
    }
    const facts = raid.chapter.ctx.facts;
    if (facts.pad) {
      const tower = raid.world.towers.find(q => q.name === 'Bobbin Court');
      const { x, z } = tower.layers[tower.storeys].anchor;
      if (Math.hypot(x - this.px, z - this.pz) < 140) {
        this.by = tower.h;
        this.box(x, 5, z, 4, 1.65, 6.5, 0, MAT.GLOSS, [0.12, 0.18, 0.2], 0, ARM, SPHERE);
        this.box(x, 5.3, z - 4.5, 0.5, 0.6, 4.1, 0, P, [0.16, 0.2, 0.21]);
        this.box(x, 6.2, z, 10, 0.08, 0.4, t * 16, P, [0.26, 0.3, 0.32]);
        this.streak(x, 4.3, z + 1.2, x, 0.2, z, 3, [0.6, 0.85, 1], 0.07);
      }
    }
    // The shell sits behind the gate, separate from the spent nest in the street.
    if (raid.nest && Math.hypot(raid.nest.gate.x - this.px, raid.nest.gate.z - this.pz) < 85) {
      const { x, z } = raid.nest.gate, broken = !!raid.nest.opened;
      onFloor(x,z);
      for (const k of [-1, 1]) this.box(x + k * (broken ? 1.5 : 0.45), broken ? 0.35 : 1.5, z,
        1.15, broken ? 0.65 : 3, 1.1, k * 0.25, P, [0.38, 0.15, 0.25], broken ? 0 : 0.8, ARM, SPHERE);
    }
  }

  drawJobs(raid, t, dt, onFloor) {
    const J = raid.jobs;
    if (!J) return;
    const amber = [1.0, 0.72, 0.25], green = [0.3, 1.0, 0.55];
    if (raid.nest) for (const s of raid.nest.sites) {
      if (Math.hypot(s.x - this.px, s.z - this.pz) > 90) continue;
      onFloor(s.x, s.z);
      const a = s.sweep?.angle ?? s.bearing ?? 0, col = [0.42, 0.85, 0.95];
      this.box(s.x, 0.6, s.z, 1.1, 1.2, 0.85, 0, P, [0.18, 0.21, 0.23], 0, ARM);
      this.box(s.x, 1.32, s.z, 1.5, 0.18, 0.28, -a, P, col, 0.55);
      if (!s.taken) this.box(s.x, 0.85, s.z + 0.48, 0.24, 0.32, 0.18, 0, P, amber, 0.6);
      if (s.sweep || s.bearing !== null) this.ring(s.x, s.z, 11, col, 1.5, 0.9, 0.2, Math.PI / 14, a);
    }
    for (const j of J.list) {
      if (j.state === 'hidden' || !present(raid.world, j)) continue;
      onFloor(j.x, j.z);
      if (j.state === 'known') { this.ring(j.x, j.z, 2.6, amber, 1.2 + 0.5 * Math.sin(t * 3), 0.9, 0.05); this.streak(j.x, 0, j.z, j.x, 26, j.z, 0.7, amber, 0.4); }
      if (j.kind === 'escort') {
        const on = j.state === 'known' || j.state === 'active', k = on ? 5 : 0.7;
        this.box(j.x, 1.55, j.z, 0.08, 3.1, 0.08, 0, P, [0.1, 0.1, 0.11], 0, ARM);
        this.box(j.x, 3.2, j.z, 0.95, 0.28, 0.14, 0, E, green, k);
        this.box(j.x, 3.2, j.z, 0.28, 0.95, 0.14, 0, E, green, k);
        if (on) this.extra.push([j.x, 2.8, j.z, 9, green[0], green[1], green[2], 1.2]);
      } else if (j.kind === 'van') this.drawVan(j, t, dt, raid.over);
      // The concierge desk is part of its storey: a standing lamp says whether it is waiting.
      else if (j.kind === 'stack') { if (j.state !== 'done') this.box(j.x, 1.5, j.z, 0.16, 0.16, 0.16, t, E, j.state === 'active' ? green : amber, 4, 0, SPHERE); }
      else this.drawRelay(raid, j, t);
    }
    // The dropship answers a flare: a red star climbs, then a dark hull holds over the pad.
    const pad = raid.world.extractions[3];
    if (pad && J.flare) {
      onFloor(pad.x, pad.z);
      if (J.flare === 1) { const y = 12 + (20 - J.flareT) * 3.5; this.glow(pad.x, y, pad.z, 3.2, [1.0, 0.15, 0.1], 5); this.streak(pad.x, 1, pad.z, pad.x, y, pad.z, 0.25, [1.0, 0.3, 0.2], 0.6); }
      else {
        const y = 15 + Math.sin(t * 0.9) * 0.4;
        this.box(pad.x, y, pad.z, 9, 1.6, 4.2, 0.3, P + 16, [0.08, 0.09, 0.11], 0, ARM);
        this.box(pad.x + 3.6, y + 0.4, pad.z + 1.1, 2.6, 1.0, 2.2, 0.3, MAT.GLOSS + 16, [0.03, 0.05, 0.07]);
        for (const [ox, oz] of [[-3.5, -2.6], [3.5, -2.6], [-3.5, 2.6], [3.5, 2.6]]) { this.box(pad.x + ox, y + 0.9, pad.z + oz, 3.0, 0.06, 3.0, t * 30, P + 16, [0.2, 0.21, 0.23], 0, 0, CYL); this.glow(pad.x + ox, y - 0.6, pad.z + oz, 0.9, (t * 1.4) % 1 < 0.5 ? [1, 0.1, 0.1] : [0.1, 1, 0.3], 2.5); }
        this.streak(pad.x, y - 0.8, pad.z, pad.x, 0.2, pad.z, 3.4, [0.6, 0.85, 1.0], 0.06);
        this.extra.push([pad.x, 5, pad.z, 16, 0.6, 0.85, 1.0, 1.6]);
      }
    }
    this.by = 0;
  }
  // ---- contract work (doc 21; sim/contracts.js) ----
  // A survey mark is a tripod with a turning prism; a sensor node a street cabinet with a
  // socket for the probe; a brood a ring on the ground until it wakes. A Power Cell that
  // Command knows of shows as a thin line over its container.
  drawOrders(raid, t, onFloor) {
    const ops = raid.ops;
    if (!ops || !ops.list.length) return;
    const cyan = [0.55, 0.9, 1.0], pink = [1.0, 0.4, 0.6], steel = [0.16, 0.18, 0.21];
    for (const m of ops.marks) {
      if (Math.hypot(m.x - this.px, m.z - this.pz) > 140 || !present(raid.world, m)) continue;
      onFloor(m.x, m.z);
      const x = m.x, z = m.z;
      if (m.kind === 'survey' || m.kind === 'stack') {
        for (let k = 0; k < 3; k++) { const a = k * 2.094; this.wseg(x + Math.cos(a) * 0.5, 0, z + Math.sin(a) * 0.5, x, 1.5, z, 0.03, P, steel, 0, ARM, CYL); }
        this.box(x, 1.72, z, 0.26, 0.4, 0.26, t * (m.done ? 0 : 1.5), E, m.done ? [0.4, 1, 0.6] : cyan, m.done ? 1.5 : 4.5, 0, CONE);
        if (!m.done) { this.ring(x, z, OPS.SURVEY_R, cyan, 0.45 + 0.15 * Math.sin(t * 2), 0.985, 0); this.streak(x, 1.8, z, x, 16, z, 0.4, cyan, 0.3); }
      } else if (m.kind === 'sensor') {
        this.box(x, 0.6, z, 0.8, 1.2, 0.6, 0, P, [0.13, 0.16, 0.2], 0, ARM);
        this.box(x, 1.9, z, 0.07, 1.4, 0.07, 0, P, steel, 0, ARM, CYL);
        this.box(x, 0.85, z + 0.31, 0.4, 0.3, 0.03, 0, E, m.done ? [0.4, 1, 0.6] : cyan, m.done ? 3 : 1.6 + Math.sin(t * 4) * 0.8);
        if (m.done) { this.box(x, 2.7, z, 0.2, 0.2, 0.2, t, E, [0.4, 1, 0.6], 5, 0, SPHERE); this.glow(x, 2.7, z, 1.6, [0.4, 1, 0.6], 0.4); }
        else { this.ring(x, z, 1.9, cyan, 1.0 + 0.4 * Math.sin(t * 3), 0.9, 0.04); this.streak(x, 2.6, z, x, 16, z, 0.4, cyan, 0.3); if (m.progress > 0) this.ring(x, z, 1.7, [1, 1, 1], 2, 1 - m.progress, 0); }
      } else if (!m.done) {
        this.ring(x, z, 7, pink, 0.8 + 0.3 * Math.sin(t * 2.4), 0.96, m.g ? 0.0 : 0.03);
        if (!m.g) { this.streak(x, 0, z, x, 18, z, 0.5, pink, 0.35); for (let k = 0; k < 4; k++) this.box(x + Math.cos(k * 1.57 + 0.6) * 1.2, 0.45, z + Math.sin(k * 1.57 + 0.6) * 1.2, 0.9, 0.9, 0.9, k, O, [0.45, 0.15, 0.22], 1.2, 0.3, SPHERE); }
      }
    }
    for (const c of raid.world.containers) {
      const st = raid.cont[c.id];
      if (st.cell && st.cellKnown && !st.opened && Math.hypot(c.x - this.px, c.z - this.pz) < 90) { onFloor(c.x, c.z); this.streak(c.x, 1.2, c.z, c.x, 9, c.z, 0.3, cyan, 0.45); }
    }
    this.by = 0;
  }
  // ---- in-raid events (doc 20; sim/events.js) ----
  // Each device reads from the street by its shape and its colour: a horned siren mast, a
  // chained chest, a card terminal, two item machines, two shrines, a crate under a marker
  // and a burning core in its crater.
  drawEvents(raid, t, onFloor) {
    const E = raid.evts;
    if (!E) return;
    const steel = [0.16, 0.18, 0.21], dark = [0.06, 0.07, 0.08];
    for (const e of E.list) {
      if (e.state === 'hidden' || e.state === 'gone' || !present(raid.world, e)) continue;
      // Held by a mainline lesson (sim/mainline.js): drawn only once in sight, closed and on
      // standby, with a dim grey ring so it reads as switched off for now rather than spent.
      const held = e.state === 'held';
      if (held && e.heldState === 'hidden') continue;
      const x = e.x, z = e.z, live = e.state === 'known', on = e.state === 'active';
      if (Math.hypot(x - this.px, z - this.pz) > 140) continue;
      onFloor(x, z);
      const col = EVENT_COL[e.kind];
      if (live) { this.ring(x, z, 1.9, col, 1.0 + 0.4 * Math.sin(t * 3 + e.id), 0.9, 0.04); this.streak(x, 0, z, x, 20, z, 0.5, col, 0.32); }
      else if (held) this.reachRing(x, z, 1.9, [0.42, 0.48, 0.52], 0.5, true);
      switch (e.kind) {
        // The Margin Clerk (sim/clerk.js): a folding table, a lamp on a pole and a board of
        // cancelled manifests. It has no cell in the grid: shots and bodies pass through it.
        case 'clerk': {
          if (e.state !== 'open') break;
          this.ring(x, z, 1.6, col, 0.8 + 0.25 * Math.sin(t * 2), 0.92, 0.03);
          this.box(x, 0.74, z, 1.5, 0.06, 0.7, 0, P, [0.2, 0.16, 0.1], 0, ARM);
          for (const dx of [-0.65, 0.65]) this.box(x + dx, 0.37, z, 0.05, 0.74, 0.62, 0, P, dark, 0, ARM);
          this.box(x - 0.3, 0.82, z, 0.42, 0.1, 0.36, 0.2, MAT.FREIGHT, [0.3, 0.26, 0.18]);
          this.box(x + 0.35, 1.25, z - 0.3, 0.7, 0.9, 0.04, 0, E, col, 1.4);
          this.box(x + 0.78, 1.2, z + 0.25, 0.05, 2.4, 0.05, 0, P, dark, 0, ARM, CYL);
          this.glow(x + 0.78, 2.45, z + 0.25, 2.2, col, 0.7);
          this.streak(x, 0, z, x, 14, z, 0.3, col, 0.25);
          break;
        }
        case 'siren': {
          this.box(x, 0.3, z, 0.9, 0.6, 0.9, 0, P, steel, 0, ARM);
          this.box(x, 2.2, z, 0.14, 3.2, 0.14, 0, P, dark, 0, ARM, CYL);
          for (let k = 0; k < 3; k++) { const a = k * 2.094 + (on ? t * 2.5 : 0); this.box(x + Math.cos(a) * 0.42, 3.75, z + Math.sin(a) * 0.42, 0.5, 0.5, 0.7, -a + 1.5708, P, [0.5, 0.42, 0.1], 0, ARM, CONE); }
          this.box(x, 0.75, z + 0.46, 0.34, 0.24, 0.04, 0, E, col, live || on ? 4 : 0.6);
          if (on) { this.glow(x, 3.8, z, 3 + Math.sin(t * 12) * 0.6, col, 0.9); this.ring(x, z, EVENT.SIREN_LEASH, col, 0.5, 0.992, 0); this.ring(x, z, ((t * 14) % EVENT.SIREN_LEASH), col, 0.25, 0.97, 0); }
          break;
        }
        case 'cursed': {
          const open = !live && !held;
          this.box(x, 0.4, z, 1.2, 0.8, 0.8, 0.3, P, [0.1, 0.07, 0.13], 0, ARM);
          this.box(x, open ? 1.1 : 0.86, z - (open ? 0.3 : 0), 1.24, 0.12, 0.84, 0.3, P, [0.16, 0.1, 0.2], 0, ARM);
          for (const dx of [-0.36, 0.36]) this.box(x + dx, 0.45, z, 0.07, 0.86, 0.86, 0.3, P, [0.3, 0.3, 0.33], 0, ARM);
          if (live) { this.box(x, 0.45, z + 0.42, 0.3, 0.36, 0.05, 0.3, E, col, 3 + Math.sin(t * 4) * 1.2); this.glow(x, 0.9, z, 1.8, col, 0.4); }
          break;
        }
        case 'wager': {
          this.box(x, 0.6, z, 0.8, 1.2, 0.5, 0, MAT.GLOSS, [0.07, 0.09, 0.12]);
          this.box(x, 1.7, z, 0.9, 0.9, 0.08, 0, MAT.HOLO, col, live ? 3.4 : 0.5, 0.3);
          if (live) this.box(x, 1.7, z + 0.08, 0.32, 0.44, 0.02, 0, MAT.EMISSIVE, col, 2.4);
          break;
        }
        case 'reprinter': case 'compactor': {
          const rp = e.kind === 'reprinter';
          this.box(x, 0.65, z, 1.1, 1.3, 0.9, 0, P, rp ? [0.12, 0.16, 0.2] : [0.2, 0.15, 0.08], 0, ARM);
          this.box(x, 1.36, z, 1.14, 0.1, 0.94, 0, P, dark, 0, ARM);
          if (rp) { this.box(x, 0.95, z + 0.46, 0.7, 0.16, 0.04, 0, P, dark, 0, ARM); this.box(x, 1.56 + (live ? Math.abs(Math.sin(t * 2.2)) * 0.12 : 0), z, 0.7, 0.05, 0.6, 0, E, col, live ? 3 : 0.4); }
          else { for (const dx of [-0.3, 0.3]) this.box(x + dx, 1.7 + (live ? Math.sin(t * 2 + dx * 9) * 0.1 : 0), z, 0.34, 0.6, 0.6, 0, P, [0.3, 0.3, 0.32], 0, ARM); this.box(x, 0.7, z + 0.46, 0.5, 0.3, 0.04, 0, E, col, live ? 3 : 0.4); }
          break;
        }
        case 'static': case 'greed': {
          const gr = e.kind === 'greed', spent = e.state === 'done';
          this.box(x, 0.2, z, 1.3, 0.4, 1.3, 0, P, [0.12, 0.12, 0.14], 0, 1, CYL);
          this.box(x, 1.5, z, 0.46, 2.4, 0.46, gr ? 0.785 : t * (spent ? 0 : 0.5), P, gr ? [0.22, 0.17, 0.05] : [0.08, 0.1, 0.14], 0, ARM, gr ? BOX : CONE);
          this.box(x, 3.1 + (spent ? 0 : Math.sin(t * 2 + e.id) * 0.12), z, gr ? 0.6 : 0.5, gr ? 0.6 : 0.7, gr ? 0.6 : 0.5, t * (gr ? 1 : -1.4), E, col, spent ? 0.4 : 6, 0, gr ? BOX : SPHERE);
          if (!spent) { this.glow(x, 3.1, z, 2, col, 0.4); if (!gr && Math.sin(t * 17 + e.id) > 0.8) this.streak(x, 3.1, z, x + Math.sin(t * 31) * 1.4, 0.2, z + Math.cos(t * 23) * 1.4, 0.12, col, 0.9); }
          break;
        }
        default: {
          const drop = e.kind === 'drop';
          if (e.state === 'falling') {
            // A marker on the ground and the thing itself coming down the last of its fall.
            // The canopy brakes its crate to rest. Unpowered wreckage accelerates into the same warning deadline.
            const k = e.progress, y = drop ? 0.45 + 90 * (1 - k) ** 2 : 0.6 + fallFromRest(90, e.t, EVENT.DEBRIS_FALL);
            this.ring(x, z, drop ? EVENT.DROP_R : EVENT.DEBRIS_BLAST, col, 1.2 + Math.sin(t * 6) * 0.3, 0.94, drop ? 0.03 : 0.08);
            this.streak(x, 0, z, x, 60, z, 0.35, col, 0.4);
            if (drop) { this.box(x, y, z, 1.1, 0.9, 1.1, t, MAT.FREIGHT, [0.14, 0.2, 0.26]); this.box(x, y + 1.6, z, 2.6, 0.9, 2.6, t, P, [0.75, 0.78, 0.8], 0, FAB, CONE); }
            else { this.glow(x + (1 - k) * 30, y, z - (1 - k) * 18, 3 + k * 4, col, 1.2); this.streak(x + (1 - k) * 30, y, z - (1 - k) * 18, x + (1 - k) * 44, y + 26, z - (1 - k) * 27, 1.2, col, 0.7); }
          } else if (e.state === 'landed') {
            this.ring(x, z, drop ? EVENT.DROP_R : EVENT.DEBRIS_R, col, 0.9, 0.95, 0.03);
            if (e.progress > 0) this.ring(x, z, (drop ? EVENT.DROP_R : EVENT.DEBRIS_R) * 0.94, [1, 1, 1], 2, 1 - e.progress * 0.95, 0);
            if (drop) { this.box(x, 0.45, z, 1.1, 0.9, 1.1, 0.4, MAT.FREIGHT, [0.14, 0.2, 0.26]); this.box(x, 0.93, z, 1.14, 0.08, 1.14, 0.4, E, col, 3); this.streak(x, 1, z, x, 30, z, 0.5, col, 0.4); }
            else {
              for (let k = 0; k < 7; k++) { const a = k * 0.9; this.box(x + Math.cos(a) * 2.6, 0.25, z + Math.sin(a) * 2.6, 1.0, 0.5, 0.7, a, P, [0.1, 0.09, 0.09], 0, 1); }
              this.box(x, 0.6, z, 1.0, 1.1, 1.0, t * 0.6, O, [0.5, 0.2, 0.1], 2.4, 0.3, SPHERE);
              this.box(x, 0.6, z, 0.5, 0.6, 0.5, -t, E, col, 5 + Math.sin(t * 7) * 2, 0, SPHERE);
              this.glow(x, 1, z, 3.5, col, 0.6);
              this.extra.push([x, 1.5, z, 12, col[0], col[1], col[2], 1.8]);
            }
          }
        }
      }
    }
    this.by = 0;
  }
  drawVan(j, t, dt, over) {
    if (j.gone && !j.boarded) return;
    // Boarded, it pulls away down the street it was pointed along.
    if (j.boarded && over) j.rollT = (j.rollT || 0) + dt;
    const off = j.rollT ? Math.min(j.run, 4.5 * j.rollT * j.rollT) : 0;
    const yaw = Math.atan2(-j.dz, j.dx), body = [0.8, 0.82, 0.84], dark = [0.03, 0.04, 0.06];
    const at = (a, b = 0) => [j.x + j.dx * (a + off) - j.dz * b, j.z + j.dz * (a + off) + j.dx * b];
    const part = (a, b, y, sx, sy, sz, mat, col, em = 0, p0 = 0, shape = BOX) => { const [x, z] = at(a, b); this.box(x, y, z, sx, sy, sz, yaw, mat, col, em, p0, shape); };
    part(-0.6, 0, 1.3, 3.5, 1.9, 2.0, MAT.ENAMEL, body);
    part(1.75, 0, 0.95, 1.3, 1.2, 2.0, MAT.ENAMEL, body);
    part(1.55, 0, 1.75, 0.9, 0.7, 1.86, MAT.GLOSS, dark);
    part(-0.6, 1.01, 1.45, 2.2, 0.36, 0.03, E, [0.25, 0.9, 0.5], 1.6);          // green livery band, kerb side
    part(-0.6, -1.01, 1.45, 2.2, 0.36, 0.03, E, [0.25, 0.9, 0.5], 1.6);
    for (const a of [-1.7, 1.5]) for (const b of [-0.95, 0.95]) part(a, b, 0.36, 0.72, 0.72, 0.26, P, [0.02, 0.02, 0.022], 0, RUB);
    const ready = j.ready && !j.gone, blink = ready && (t * 2) % 1 < 0.5;
    for (const b of [-0.7, 0.7]) {
      part(2.41, b, 0.78, 0.05, 0.16, 0.34, E, [1, 0.95, 0.85], ready || j.rollT ? 5 : 0.8);
      part(-2.36, b, 0.9, 0.05, 0.2, 0.22, E, blink ? [1, 0.6, 0.1] : [1, 0.1, 0.08], blink ? 5 : 1.4);
      if (ready || j.rollT) { const [hx, hz] = at(3.4, b); this.glow(hx, 0.8, hz, 1.4, [1, 0.95, 0.8], 1.6); }
    }
    if (ready || j.rollT) { const [lx, lz] = at(6, 0); this.extra.push([lx, 1.6, lz, 13, 1.0, 0.92, 0.75, 1.5]); }
    if (!j.rollT) {
      // Rear doors stand open on the ramp, and the driver waits by the cab in a hi-vis vest.
      for (const b of [-1.25, 1.25]) part(-2.75, b, 1.25, 0.9, 1.7, 0.05, MAT.ENAMEL, body);
      const [px, pz] = at(1.6, 1.75), sway = Math.sin(t * 1.3) * 0.02;
      if (this.people) {
        const player = this.raidRef?.player, face = player && Math.hypot(player.x - px, player.z - pz) < 9 ? Math.atan2(player.z - pz, player.x - px) : Math.atan2(j.dx, -j.dz);
        this.drawCivilian({ id: 700 + j.id, look: 4, outfit: 'man_worker', uniform: [.85, .5, .05], x: px, z: pz, face, animT: 0, moving: false, state: 'civ' }, t, 0);
        return;
      }
      this.box(px, 0.45, pz, 0.34, 0.9, 0.26, yaw, P, [0.08, 0.09, 0.12], 0, FAB, CAPSULE);
      this.box(px + sway, 1.2, pz, 0.46, 0.66, 0.3, yaw, P, [0.85, 0.5, 0.05], 0.25, FAB, CAPSULE);
      this.box(px + sway, 1.24, pz, 0.48, 0.07, 0.32, yaw, E, [0.9, 0.95, 0.8], 1.5);
      this.box(px + sway, 1.72, pz, 0.24, 0.26, 0.24, yaw, P, SKIN[1], 0, SKN, SPHERE);
      this.box(px + sway, 1.84, pz, 0.27, 0.1, 0.27, yaw, P, [0.12, 0.2, 0.3], 0, FAB, CYL);
    }
  }
  drawRelay(raid, j, t) {
    const amber = [1.0, 0.72, 0.25], green = [0.3, 1.0, 0.55], steel = [0.3, 0.31, 0.33];
    if (j.state === 'known') {
      // The kit still in its transit case.
      this.box(j.x, 0.3, j.z, 1.2, 0.6, 0.7, 0.4, P, [0.16, 0.2, 0.18], 0, ARM);
      this.box(j.x, 0.62, j.z, 1.24, 0.05, 0.74, 0.4, P, [0.05, 0.05, 0.06], 0, ARM);
      this.box(j.x + 0.2, 0.5, j.z + 0.3, 0.08, 0.08, 0.04, 0.4, E, amber, 4);
      return;
    }
    const dead = j.state === 'failed', done = j.state === 'done', h = dead ? 1.4 : 5.6;
    this.box(j.x, h / 2, j.z, 0.16, h, 0.16, 0, P, steel, 0, ARM, CYL);
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; this.wseg(j.x, 1.2, j.z, j.x + Math.cos(a) * 1.1, 0, j.z + Math.sin(a) * 1.1, 0.04, P, steel, 0, ARM, CAPSULE, 0.03); }
    if (dead) { this.box(j.x + 0.6, 0.2, j.z + 0.3, 2.6, 0.14, 0.14, 0.9, P, steel, 0, ARM); return; }
    this.box(j.x, h - 0.7, j.z + 0.28, 0.95, 0.95, 0.24, done ? 0 : t * 0.5, P, [0.55, 0.56, 0.58], 0, ARM, SPHERE);
    this.box(j.x, 1.0, j.z, 0.5, 0.6, 0.4, 0.4, P, [0.16, 0.2, 0.18], 0, ARM);
    // One lamp per wave: lit as it is answered, all green once the boat replies.
    for (let k = 0; k < 3; k++) { const lit = done || j.wave > k; this.box(j.x, 2.2 + k * 0.7, j.z - 0.14, 0.2, 0.2, 0.2, 0, E, lit ? (done ? green : amber) : [0.2, 0.2, 0.2], lit ? 6 : 0.3, 0, SPHERE); }
    const top = done ? green : amber, pulse = done ? 1 : (t * 1.5) % 1 < 0.5 ? 1 : 0.15;
    this.glow(j.x, h + 0.2, j.z, 1.3, top, 3 * pulse);
    this.extra.push([j.x, 3, j.z, 12, top[0], top[1], top[2], 1.2 * pulse + 0.3]);
    if (j.state === 'active') {
      this.ring(j.x, j.z, 9, amber, 1.3 + 0.4 * Math.sin(t * 4), 0.965, 0.02);
      if (j.meter > 0) this.ring(j.x, j.z, 9 * j.meter, green, 0.9, 0.0, 0.14);
    }
  }

  // ---- Mimics ----
  drawEnemy(e, t, fall = 0, side = 1, ghost = false) {
    const hf = e.hitFlash > 0 ? e.hitFlash * 5 : 0;
    const disguised = e.state === 'civ' || e.state === 'disguised' || e.state === 'suspicious' || e.state === 'flee' || e.state === 'patient';
    let showCiv = disguised;
    if (e.state === 'revealing' && e.wasDisguised) showCiv = hash2(e.id, Math.floor(t * 18)) > 0.5;
    if (showCiv) { this.drawCivilian(e, t, hf, fall); return; }
    const original = ghost || fall > 0 || e.state === 'revealing';
    const hit = !original && this.hits.get(e.id);
    // A tick also sets hitFlash. Only a real contact opens the hostile material
    // response, and a later tick cannot extend the old emission envelope.
    const decay = hit ? Math.max(0, HIT_REFRESH - hit.t) * 5 : 0;
    const materialFlash = original ? hf : Math.min(hf, decay);
    const lockedPose = original || ENEMIES[e.kind]?.boss || e.packSlot !== undefined;
    let pitch = bodyPitch(e.kind, lockedPose ? hf : decay);
    if (hit) {
      // Hold the starting color across the burst window, then fade to rest.
      this.bodyMix = hit.level * Math.min(1, (HIT_LIFE - hit.t) / (HIT_LIFE - HIT_REFRESH)) * (this.opts.steady ? .5 : 1);
      if (!lockedPose) {
        const flank = hit.dz * Math.cos(e.face) - hit.dx * Math.sin(e.face);
        const sign = Math.abs(flank) < 1e-9 ? 0 : Math.sign(flank);
        pitch = Math.min(pitch, (hit.heavy ? .07 : .2) / Math.hypot(1, sign));
        // The roster helper already pitches its model by .08 per flash unit.
        if (!this.opts.steady) this.bodyRoll = sign * (rosterTop[e.kind] ? materialFlash * .08 : pitch);
      }
    }
    try {
      this.drawHostileBody(e, t, fall, side, materialFlash, pitch, lockedPose ? 0 : pitch);
    } finally {
      this.bodyMix = 0; this.bodyRoll = 0;
    }
    const sc = e.scale || 1;
    if (e.corpseAffixes) {
      for (let i = 0; i < e.corpseAffixes.length; i++) this.ring(e.x, e.z, 1.3 + 0.28 * i, AFFIXES[e.corpseAffixes[i]].color, 0.75, 0.94);
    }
    if (e.elite && !fall) {
      for (let k = 0; k < e.elite.length; k++) {
        const ac = AFFIXES[e.elite[k]].color, a = t * 2 + k * Math.PI * 2 / e.elite.length;
        this.ring(e.x, e.z, e.r * 1.9 + 0.5 + k * 0.4, ac, 0.75, 0.93);
        this.box(e.x + Math.cos(a) * 0.5, e.flier ? Math.max(0, (e.ay ?? this.by) - this.by) + 1.95 * sc : 2.6 * sc + (e.kind === 'brute' ? 1.2 : 0), e.z + Math.sin(a) * 0.5, 0.2, 0.3, 0.2, a, E, ac, 6, 0, CONE);
      }
      if (e.plate > 0) this.ring(e.x, e.z, e.r * 1.5, [0.45, 0.65, 1], 0.5, 0.82, 0.04);
    }
  }

  drawHostileBody(e, t, fall, side, hf, flinch, addedPitch) {
    const O = SHELLED.has(e.kind) ? MAT.SHELL : MAT.ORGANIC;
    const col = MIMIC_COL[e.kind] || MIMIC_COL.walker, sc = e.scale || 1, sd = (e.id % 97) / 97;
    // Wind-up progress from the simulation's own timing: 0 as it commits, 1 at the strike.
    const wind = e.windupT > 0 ? 1 - e.windupT / (e.windupMax || 1) : 0;
    const em = (0.7 + hf * 2 + wind * 2.5) * (1 - fall * 0.8);
    // Glow belongs to the focal parts (maw, core, sac, eyes); limbs carry only dim veins,
    // so a revealed creature reads by its shape rather than as neon on every limb.
    const veins = (0.15 + hf * 2) * (1 - fall * 0.8);
    // Follow-through after a strike: 1 as the recovery starts, falling to 0 as it ends.
    const kindBase = ENEMIES[e.kind], rec = e.mode === 'recover' && e.state === 'hunt' && kindBase && kindBase.recover ? clamp(e.modeT / kindBase.recover, 0, 1) : 0;
    const dark = [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], bone = [0.32, 0.28, 0.25];
    // Things that crawl out of the ground rise; hits rock them back; the dead topple and sink.
    const rise = e.state === 'revealing' && !e.wasDisguised ? -clamp(e.revealT / 0.6, 0, 1) * 1.3 * sc : 0;
    switch (e.kind) {
      case 'walker': {
        // Husk: what is left of a person, bent over a bone blade grown out of the right
        // forearm. It limps on a dragging left foot and its head lolls. Through the
        // wind-up the blade arm draws back over the shoulder while the claw reaches; it
        // sweeps through at the strike and hangs low and forward in the recovery.
        const s = 1.06 * sc, coat = COATS[(e.look | 0) % COATS.length], mv = e.moving ? 1 : 0;
        const draw = smoothstep(0, 0.82, wind), snap = smoothstep(0.86, 1, wind);
        const roll = Math.sin(e.animT) * 0.07 * mv;
        this.begin(e.x, e.z, e.face, rise - fall * fall * 0.3, -flinch - fall * 1.45, fall * 0.3 * side + roll, 0);
        const lean = 0.5 + Math.sin(t * 1.1 + e.id) * 0.04 * (1 - mv) - draw * 0.3 + snap * 0.45 + rec * 0.25;
        const hr = rec > 0 ? [0.12, -0.62, 0.78] : [0.28 + draw * 0.1, -0.35 + draw * 0.85 - snap * 1.0, 0.45 - draw * 0.8 + snap * 1.2];
        const hl = draw > 0 ? [-0.28, -0.1 * draw, 0.32 + 0.18 * draw] : [-0.27, -0.5, 0.08 + Math.sin(e.animT) * 0.16 * mv];
        const J = this.rig({ s, a: e.animT, m: mv, lean, crouch: 0.06 + rec * 0.08, long: 1.25, hr, hl, nod: 0.25 + Math.sin(t * 0.7 + e.id) * 0.09 * (1 - mv), tilt: 0.04 + Math.sin(t * 0.9 + e.id * 1.7) * 0.05 });
        // The left foot drags: it barely lifts and lands short.
        if (mv) { const f = J.ft[0]; f[1] = 0.09 * s + Math.max(0, -Math.cos(e.animT)) * 0.05 * s; f[2] *= 0.55; this.ik(J.hip[0], f, 0.46 * s, 0.46 * s, 0, 0.25, 1, J.kn[0]); }
        this.limbs(O, dark, dark, col, dark, sd, sd, veins);
        this.torso(O, col, dark, sd, veins, 0.4, 0.28, 0.25);
        const c = J.chest, d = J.sd, h = J.head, R = J.ha[1], Lh = J.ha[0], El = J.el[1];
        // Coat remnants: one shoulder and a torn tail.
        this.blob(-0.17 * s, c[1] - 0.06, c[2] - 0.02, 0.24 * s, 0.3 * s, 0.28 * s, P, coat, hf, FAB);
        this.seg(-0.12 * s, J.pel[1] + 0.1, J.pel[2] - 0.1, -0.16 * s, J.pel[1] - 0.4 * s, J.pel[2] - 0.2 - mv * 0.12, 0.09 * s, P, coat, hf, FAB, CAPSULE, 0.03 * s);
        // The bone blade runs on past the hand; claws on the left.
        {
          const bx = R[0] + (R[0] - El[0]) * 2.0, by2 = R[1] + (R[1] - El[1]) * 2.0, bz = R[2] + (R[2] - El[2]) * 2.0 + 0.08;
          const dx = bx - El[0], dy = by2 - El[1], dz = bz - El[2], len = Math.hypot(dx, dy, dz);
          // Flat and tapering, broad near the wrist: it reads as an edge, not a spike.
          this.part(CONE, (El[0] + bx) / 2, (El[1] + by2) / 2, (El[2] + bz) / 2, 0.045 * s, len, 0.2 * s, dx, dy, dz, P, bone, hf, ARM);
          this.blob(El[0], El[1], El[2], 0.11 * s, 0.11 * s, 0.11 * s, P, bone, hf, ARM);
        }
        for (let k = -1; k <= 1; k++) this.seg(Lh[0], Lh[1], Lh[2], Lh[0] + k * 0.05, Lh[1] - 0.14 * s, Lh[2] + 0.1 * s, 0.018 * s, P, bone, hf, ARM, CONE);
        // Exposed ribs with light behind them that brightens as it draws back; spine growths.
        for (let k = 0; k < 3; k++) this.part(BOX, 0, c[1] - 0.12 - k * 0.08, c[2] + 0.115 - d[2] * (0.12 + k * 0.08), 0.22 * s, 0.022, 0.02, d[0], d[1], d[2], E, [1, 0.5, 0.75], 0.6 + draw * 4.5);
        for (let k = 0; k < 4; k++) { const f = k / 3; this.seg(0, J.pel[1] + 0.12 + f * 0.36 * s, J.pel[2] - 0.1 + f * d[2] * 0.4 * s, 0, J.pel[1] + 0.2 + f * 0.42 * s, J.pel[2] - 0.3 + f * d[2] * 0.3 * s, 0.035 * s, P, bone, hf, ARM, CONE); }
        const open = 0.03 + draw * 0.08;
        this.blob(h[0] - (0.07 + open) * s, h[1], h[2], 0.15 * s, 0.25 * s, 0.22 * s, O, col, veins * 2, sd);
        this.blob(h[0] + (0.07 + open) * s, h[1] + 0.02, h[2] - 0.01, 0.14 * s, 0.22 * s, 0.2 * s, O, col, veins * 2, sd + 0.3);
        this.blob(h[0], h[1] - 0.01, h[2] + 0.04, (0.05 + open) * s, 0.2 * s, 0.1 * s, E, [1, 0.6, 0.8], (3 + draw * 7) * (1 - fall));
        this.blob(h[0], h[1] - 0.11 * s, h[2] + 0.06 * s, 0.16 * s, 0.07 * s, 0.14 * s, P, bone, hf, ARM);
        break;
      }
      case 'mite': {
        // Mite: a tick the size of a dog, a fat abdomen behind a small head on six needle
        // legs. It scuttles in quick bobs; the wind-up presses it flat with its rear
        // raised and pincers snapping, and the pounce stretches it out with legs trailing.
        const s = 0.56 * sc, a = e.animT * 1.7, leap = !!e.leap, mv = e.moving ? 1 : 0;
        const press = leap ? 0 : smoothstep(0, 0.7, wind), bob = Math.abs(Math.sin(a * 2)) * 0.04 * s * mv;
        this.begin(e.x, e.z, e.face, rise - fall * 0.2 + bob - press * 0.12 * s + (leap ? 0.25 : 0), -flinch + press * 0.3 - (leap ? 0.25 : 0), fall * 2.6 * side, 0.3 * s);
        const swell = 1 + Math.sin(t * 3 + e.id) * 0.04;
        this.blob(0, 0.44 * s, -0.24 * s, 0.68 * s * swell, 0.54 * s * (1 - fall * 0.5) * swell, 0.74 * s * (leap ? 1.15 : 1), O, col, veins, sd);
        this.blob(0, 0.4 * s, 0.26 * s, 0.42 * s, 0.32 * s, 0.42 * s, O, dark, veins, sd + 0.4);
        this.blob(0, 0.56 * s, -0.28 * s, 0.36 * s, 0.3 * s, 0.4 * s, E, [1, 0.5, 0.7], 0.8 + press * 5);
        for (const sx of [-1, 1]) {
          this.blob(sx * 0.1 * s, 0.48 * s, 0.44 * s, 0.07 * s, 0.07 * s, 0.07 * s, E, [1, 0.6, 0.8], 4);
          const snap = press > 0 ? 0.1 + Math.abs(Math.sin(t * 30)) * 0.12 : 0.08;
          this.seg(sx * 0.12 * s, 0.34 * s, 0.42 * s, sx * snap * s, 0.24 * s, 0.78 * s, 0.05 * s, P, bone, hf, ARM, CONE);
          for (let k = 0; k < 3; k++) {
            const fz = (k - 1) * 0.3, ph = Math.sin(a + k * 2.1 + (sx > 0 ? 3.14 : 0)) * 0.16 * (mv ? 1 : 0.1);
            const tz = leap ? (fz * 0.8 - 0.45) : (fz * 1.3 + ph) * (1 + press * 0.25), ty = leap ? 0.18 * s : 0;
            this.limb(sx * 0.2 * s, 0.38 * s, fz * s, sx * (0.62 + press * 0.12) * s, ty, tz * s, 0.36 * s, 0.42 * s, 0.035 * s, O, dark, sx * 0.3, 1.6, 0, veins, sd, 0.012 * s);
          }
        }
        break;
      }
      case 'spitter': {
        // Bloat: a taut, translucent acid sac carried high on spindly legs, with a little
        // tube for a mouth. At rest the sac sloshes and the tube wanders; through the
        // wind-up the legs brace, the sac swells tight and glows from inside, and the tube
        // steadies on its target. After the shot the sac hangs slack for a moment.
        const s = sc, mv = e.moving ? 1 : 0, tight = smoothstep(0, 1, wind);
        const swell = 1 + tight * 0.38 - rec * 0.14 + Math.sin(t * 2.4 + e.id) * 0.03 * (1 - tight);
        const slosh = Math.sin(t * 3.1 + e.id) * 0.06 * (1 - tight), bob = Math.abs(Math.sin(e.animT)) * 0.07 * mv;
        this.begin(e.x, e.z, e.face, rise - fall * fall * 0.4, -flinch - fall * 1.3, Math.sin(e.animT) * 0.05 * mv, 0);
        const J = this.rig({ s: s * 1.12, a: e.animT, m: mv * 0.9, lean: 0.12 - tight * 0.08, long: 0.6, wide: 0.9 + tight * 0.28, crouch: 0.02 + tight * 0.13, stance: tight * 0.6 });
        this.limbs(O, dark, dark, dark, dark, sd, sd, veins * 0.5, 0.72);
        const c = J.chest, cy = c[1] - 0.05 - bob * 0.5, cz = c[2] - 0.1;
        this.blob(0, J.pel[1] + 0.02, J.pel[2], 0.24 * s, 0.2 * s, 0.22 * s, O, dark, veins, sd);
        const sxs = 0.8 * s * swell, sys = 0.78 * s * swell * (1 + slosh), szs = 0.74 * s * swell * (1 - slosh);
        this.blob(0, cy, cz, sxs, sys, szs, O, [0.3, 0.75, 0.15], 0.7 + tight * 2.2, sd + 0.5);
        // Light inside the sac: the warning grows in the body itself, not on the limbs.
        this.blob(0, cy - 0.03, cz + 0.05, sxs * 0.62, sys * 0.62, szs * 0.62, E, [0.5, 1, 0.2], 1.0 + tight * 5.5);
        for (let k = 0; k < 4; k++) { const an = k * 1.57 + 0.6, r = 0.36 * s * swell; this.blob(Math.cos(an) * r, cy + 0.22 * Math.sin(k * 1.9) * s, cz + Math.sin(an) * r, 0.22 * s * swell, 0.22 * s * swell, 0.22 * s * swell, O, [0.5, 1.0, 0.25], 0.8 + tight * 2, sd + k * 0.1); }
        // The tube mouth wanders at rest and locks onto the target as the sac tightens.
        const yaw = Math.sin(t * 1.7 + e.id) * 0.4 * (1 - tight), pitch = 0.2 + Math.sin(t * 1.3 + e.id) * 0.15 * (1 - tight) + tight * 0.1;
        const tx0 = 0, ty0 = cy + 0.1 * s, tz0 = cz + szs * 0.45, len = 0.45 * s;
        const tx1 = tx0 + Math.sin(yaw) * len, ty1 = ty0 + Math.sin(pitch) * len, tz1 = tz0 + Math.cos(yaw) * Math.cos(pitch) * len;
        this.seg(tx0, ty0, tz0, tx1, ty1, tz1, 0.09 * s, O, col, veins, sd, CAPSULE, 0.055 * s);
        this.blob(tx1, ty1, tz1, 0.1, 0.1, 0.06, E, [0.6, 1, 0.2], 2 + tight * 8);
        for (const sx of [-1, 1]) this.blob(sx * 0.07 * s, ty0 + 0.08 * s, tz0 - 0.04 * s, 0.05, 0.05, 0.05, E, [0.9, 1, 0.4], 3);
        break;
      }
      case 'skitter': {
        // Skitter: a narrow trunk slung low between six long splayed legs, so its outline
        // stays open, and a hooked tail held poised over its back. Circling, it keeps its
        // head on the operator and scuttles sideways; the wind-up drops it flat with the
        // hook cocked over its head; the leap stretches it with legs trailing.
        const s = sc, leap = !!e.leap, mv = e.moving ? 1 : 0, a = e.animT * 1.6;
        const cock = leap ? 1 : smoothstep(0, 0.75, wind), low = leap ? 0 : cock * 0.16 + rec * 0.1;
        let face = e.face, lat = 0;
        const pl = this.player;
        if (pl && e.state === 'hunt' && !leap && e.windupT <= 0 && mv) {
          const toP = Math.atan2(pl.z - e.z, pl.x - e.x);
          if (Math.hypot(pl.x - e.x, pl.z - e.z) < 11) { lat = Math.sin(toP - e.face); face = toP; }
        }
        const by = (0.5 - low) * s, stretch = leap ? 1.25 : 1;
        this.begin(e.x, e.z, face, rise - fall * 0.2, -flinch + (leap ? -0.22 : cock * 0.08), fall * 2.8 * side, 0.4 * s);
        this.blob(0, by, -0.02 * s, 0.4 * s, 0.3 * s * (1 - fall * 0.4), 0.8 * s * stretch, O, col, veins, sd);
        this.blob(0, by + 0.02 * s, -0.62 * s, 0.34 * s, 0.32 * s, 0.6 * s, O, dark, veins, sd + 0.2);
        this.blob(0, by + 0.04 * s, 0.5 * s, 0.3 * s, 0.22 * s, 0.32 * s, O, col, veins * 1.5, sd + 0.4);
        for (let k = 0; k < 3; k++) this.blob(0, by + 0.13 * s, (-0.32 + k * 0.28) * s, 0.28 * s, 0.08 * s, 0.2 * s, P, bone, hf, ARM);
        // Tail: up from the abdomen, over the back, and a hook at the end. Swaying at rest,
        // it cocks forward over the head through the wind-up.
        const sw = Math.sin(t * 1.3 + e.id) * 0.1 * (1 - cock);
        const t0 = [0, by + 0.08 * s, -0.86 * s], t1 = [sw * 0.3, by + 0.45 * s, -1.16 * s], t2 = [sw * 0.7, by + 0.95 * s, (-1.2 + cock * 0.3) * s];
        const t3 = [sw, by + (1.25 - cock * 0.05) * s, (-0.8 + cock * 0.55) * s], t4 = [sw * 1.2, by + (1.2 - cock * 0.15) * s, (-0.38 + cock * 0.85) * s];
        const tip = [sw * 1.2, by + (0.9 - cock * 0.25) * s, (-0.16 + cock * 1.0) * s];
        const tail = [t0, t1, t2, t3, t4];
        for (let k = 0; k < 4; k++) {
          const r0 = (0.09 - k * 0.012) * s;
          this.vseg(tail[k], tail[k + 1], r0, O, dark, veins, sd, r0 * 0.8);
          this.blob(tail[k + 1][0], tail[k + 1][1], tail[k + 1][2], r0 * 2.3, r0 * 2.1, r0 * 2.3, P, bone, hf, ARM);
        }
        // The sting: a swollen bulb, a curved hook and a barb, lit only at the bulb.
        this.blob(t4[0], t4[1], t4[2], 0.2 * s, 0.17 * s, 0.24 * s, O, col, veins * 2, sd + 0.6);
        this.vseg(t4, tip, 0.065 * s, P, bone, hf, ARM, 0.006 * s, CONE);
        this.seg(t4[0], t4[1] - 0.02 * s, t4[2] + 0.06 * s, t4[0], t4[1] + 0.1 * s, t4[2] - 0.08 * s, 0.03 * s, P, bone, hf, ARM, CONE);
        this.blob(t4[0], t4[1] + 0.02 * s, t4[2], 0.09 * s, 0.09 * s, 0.09 * s, E, col, 1.5 + cock * 6);
        for (const sx of [-1, 1]) {
          this.blob(sx * 0.08 * s, by + 0.12 * s, 0.64 * s, 0.06, 0.06, 0.06, E, [1, 0.6, 1], 3 + cock * 4);
          this.seg(sx * 0.1 * s, by, 0.62 * s, sx * (0.05 + cock * 0.14) * s, by - 0.08 * s, 0.98 * s, 0.045 * s, P, bone, hf, ARM, CONE);
          for (let k = 0; k < 3; k++) {
            // Tripod gait: forward strides when it runs, side steps when it circles.
            const fz = (k - 1) * 0.5, ph = a + k * 2.1 + (sx > 0 ? 3.14 : 0), sn = Math.sin(ph), lift = Math.max(0, Math.cos(ph)) * 0.14 * s * mv;
            const fwd = mv ? Math.sqrt(Math.max(0, 1 - lat * lat)) : 0;
            let fx = sx * (1.05 + cock * 0.18) + sn * 0.22 * lat * mv, fzz = fz * 1.35 + sn * 0.3 * fwd;
            if (leap) { fx = sx * 0.7; fzz = fz * 0.9 - 0.55; }
            this.limb(sx * 0.16 * s, by, fz * 0.7 * s, fx * s, leap ? 0.25 * s : lift, fzz * s, 0.62 * s, 0.72 * s, 0.045 * s, O, dark, sx * 0.35, 1.8, 0, veins * 0.6, sd, 0.012 * s);
          }
        }
        break;
      }
      case 'brute': case 'titan': {
        // Brute: a knuckle-walker built like a wall. The head sits sunk between battered
        // shoulder plates; the weight rolls from fist to fist as it walks. Before a charge
        // it drops and squares its broad back to the lane, pawing at the paving; before a
        // slam it rears up with both fists high. After a charge it stands blown and
        // slumped (the opening); after a slam its fists stay planted.
        // The Titan is its elder: taller and more upright, horned and crowned with crystal
        // growths, a furnace in its chest, and it raises one fist for its slam.
        const titan = e.kind === 'titan', s = (titan ? 2.7 : 1.7) * sc, mv = e.moving ? 1 : 0, a = e.animT * 0.7;
        const charging = e.mode === 'charge', squared = e.pending === 'charge' ? smoothstep(0, 0.6, wind) : 0;
        const rear = e.pending !== 'charge' ? smoothstep(0, 0.8, wind) : 0, slamDown = e.pending !== 'charge' ? smoothstep(0.86, 1, wind) : 0;
        const blown = e.mode === 'recover' && e.pending !== 'slam' ? 1 : 0, planted = e.mode === 'recover' && e.pending === 'slam' ? rec : 0;
        const plant = Math.sin(a), heave = Math.sin(t * 1.6 + e.id) * 0.015;
        const face = e.pending === 'charge' && e.windupT > 0 && e.atkAngle !== undefined ? e.atkAngle : e.face;
        this.begin(e.x, e.z, face, rise - fall * fall * 0.5 * s, -flinch - fall * 1.2, plant * 0.06 * mv * (1 - squared) + Math.sin(t * 5) * 0.02 * blown, 0);
        const up = titan ? 0.28 : 0;
        let lean = 0.8 - up * 1.2 + squared * 0.35 - rear * (0.7 - up) + slamDown * 0.6 + planted * 0.2 + blown * 0.1 + (charging ? 0.25 : 0);
        let crouch = 0.1 + heave + Math.abs(plant) * 0.035 * mv + squared * 0.1 - rear * 0.06 + planted * 0.06 + (charging ? 0.08 : 0);
        // Knuckles: planted in turn while walking, wide and forward when squared up,
        // overhead when rearing, slammed down and flat after.
        // Fist height on the paving, relative to the chest in units of the body scale.
        const gy = 0.17 - (0.93 - crouch) - Math.cos(lean) * 0.5;
        const kx = 0.34 + squared * 0.14, gait = mv && !charging ? 1 : 0;
        let hr = [kx, gy, 0.32 - plant * 0.22 * gait], hl = [-kx, gy, 0.32 + plant * 0.22 * gait];
        hr[1] += Math.max(0, -Math.cos(a)) * 0.12 * gait; hl[1] += Math.max(0, Math.cos(a)) * 0.12 * gait;
        if (squared) { hr = [kx, gy + Math.max(0, Math.sin(t * 13)) * 0.08 * squared, 0.42 + Math.sin(t * 13) * 0.12 * squared]; hl = [-kx, gy, 0.42]; }
        if (charging) { const p2 = Math.sin(e.animT * 0.5); hr = [0.4, gy + Math.max(0, p2) * 0.3, 0.45 + p2 * 0.4]; hl = [-0.4, gy + Math.max(0, -p2) * 0.3, 0.45 - p2 * 0.4]; }
        if (rear) {
          const lift = rear * (1 - slamDown), oneArm = titan;
          hr = [0.26, -0.72 + lift * 1.45 + slamDown * 0.1, 0.3 - lift * 0.25 + slamDown * 0.55];
          hl = oneArm ? [-0.36, -0.5, 0.3] : [-0.26, -0.72 + lift * 1.45 + slamDown * 0.1, 0.3 - lift * 0.25 + slamDown * 0.55];
        }
        if (planted) { hr = [0.42, gy, 0.66]; hl = titan ? [-0.36, gy * 0.7, 0.3] : [-0.42, gy, 0.66]; }
        if (blown) { const br = Math.sin(t * 5.5) * 0.03; lean = 0.95; crouch = 0.16 + br; const g2 = 0.17 - (0.93 - crouch) - Math.cos(lean) * 0.5; hr = [0.36, g2, 0.18]; hl = [-0.36, g2, 0.18]; }
        const J = this.rig({ s, a, m: mv * (charging ? 1.2 : 0.7), lean, wide: 1.5 + squared * 0.22, crouch, long: titan ? 1.75 : 1.85, hr, hl, nod: 0.2 });
        const plate = titan ? [0.25, 0.18, 0.15] : [0.22, 0.24, 0.28], c = J.chest, d = J.sd;
        for (let i = 0; i < 2; i++) {
          const k = i ? 1 : -1;
          this.vseg(J.hip[i], J.kn[i], 0.16 * s, O, dark, veins, sd, 0.12 * s);
          this.vseg(J.kn[i], J.ft[i], 0.12 * s, O, dark, veins, sd, 0.1 * s);
          this.blob(J.ft[i][0], J.ft[i][1] - 0.03 * s, J.ft[i][2] + 0.05 * s, 0.22 * s, 0.14 * s, 0.32 * s, O, dark, veins, sd);
          // Pillar forearms that thicken to the fist, under bolted plates.
          this.vseg(J.sh[i], J.el[i], 0.12 * s, O, col, veins, sd, 0.14 * s);
          this.vseg(J.el[i], J.ha[i], 0.14 * s, O, col, veins, sd, 0.18 * s);
          this.blob(J.ha[i][0], J.ha[i][1], J.ha[i][2], 0.32 * s, 0.26 * s, 0.32 * s, O, dark, veins, sd + 0.2);
          // A curved guard along the outside of each forearm, strapped on.
          this.plate(J.el[i], J.ha[i], 0.45, k * 0.05 * s, 0.05 * s, 0.32 * s, 0.5 * s, 0.2 * s, plate, hf, ARM, SPHERE);
          this.plate(J.el[i], J.ha[i], 0.7, 0, 0, 0.3 * s, 0.05 * s, 0.3 * s, [0.06, 0.06, 0.07], hf, RUB, CYL);
          // Battered shoulder plates ride up above the head on both sides: a curved shell, a
          // lame overlapping below it, a raised crest on the inner edge that the head sinks
          // behind, a worn rim and two rivets. Each side takes its own knocks.
          const sh = J.sh[i], lift = (0.17 + squared * 0.05) * s, wear = 0.82 + 0.18 * hash2(e.id, i);
          const pc = [plate[0] * wear, plate[1] * wear, plate[2] * wear], dark2 = [plate[0] * 0.55, plate[1] * 0.55, plate[2] * 0.6];
          const px = sh[0] + k * 0.05 * s, py = sh[1] + lift, pz = sh[2] - 0.02 * s;
          this.part(SPHERE, px, py, pz, 0.5 * s, 0.24 * s, 0.56 * s, k * 0.42, 1, 0.06, P, pc, hf, ARM);
          this.part(SPHERE, px + k * 0.13 * s, py - 0.11 * s, pz + 0.02 * s, 0.4 * s, 0.13 * s, 0.46 * s, k * 0.95, 1, 0, P, dark2, hf, ARM);
          this.part(BOX, px - k * 0.12 * s, py + 0.1 * s, pz - 0.02 * s, 0.05 * s, 0.17 * s, 0.44 * s, k * 0.25, 1, 0, P, pc, hf, ARM);
          this.part(BOX, px + k * 0.2 * s, py - 0.04 * s, pz, 0.03 * s, 0.05 * s, 0.5 * s, k * 0.6, 1, 0, P, [0.42, 0.42, 0.44], hf, ARM);
          for (const rz of [-0.13, 0.13]) this.blob(px + k * 0.04 * s, py + 0.1 * s, pz + rz * s, 0.045 * s, 0.035 * s, 0.045 * s, P, [0.08, 0.08, 0.09], hf, ARM);
        }
        this.blob(0, J.pel[1], J.pel[2], 0.5 * s, 0.36 * s, 0.4 * s, O, dark, veins, sd);
        this.part(CAPSULE, 0, (J.pel[1] + c[1]) / 2 + 0.04 * s, (J.pel[2] + c[2]) / 2, 0.8 * s, 0.7 * s, 0.52 * s, d[0], d[1], d[2], O, col, veins, sd + 0.1, 0.62, 1);
        // The broad back: one slab across the shoulders, flaring as it squares up.
        const by2 = c[1] + d[2] * 0.24 * s - d[1] * 0.08 * s, bz2 = c[2] - d[1] * 0.24 * s - d[2] * 0.08 * s;
        this.part(BOX, 0, by2, bz2, 0.95 * s, 0.1 * s, 0.62 * s, 0, d[2] + squared * 0.2, -d[1] - squared * 0.3, P, plate, hf, ARM);
        this.part(SPHERE, 0, c[1] - 0.16 * s, c[2] + 0.2 * s, 0.56 * s, 0.38 * s, 0.16 * s, d[0], d[1], d[2], P, plate, hf, ARM);
        for (let k = 0; k < 4; k++) { const f = k / 3; this.seg(0, J.pel[1] + (0.1 + f * 0.45) * s, J.pel[2] - 0.2 * s + f * d[2] * 0.42 * s, 0, J.pel[1] + (0.24 + f * 0.5 + squared * 0.12) * s, J.pel[2] - 0.48 * s + f * d[2] * 0.3 * s, 0.05 * s, P, bone, hf, ARM, CONE); }
        // Head sunk low and forward between the shoulder plates; it lifts only when rearing.
        const hy = c[1] + (0.02 - squared * 0.08 - blown * 0.12 + rear * 0.1) * s, hz = c[2] + (0.24 + squared * 0.04) * s;
        this.blob(0, hy, hz, 0.26 * s, 0.22 * s, 0.28 * s, O, dark, veins * 1.5, sd + 0.2);
        this.blob(0, hy - 0.1 * s, hz + 0.08 * s, 0.22 * s, 0.1 * s, 0.2 * s, P, bone, hf, ARM);
        this.blob(0, hy + 0.02 * s, hz + 0.13 * s, 0.15 * s, 0.035 * s, 0.03 * s, E, [1, 0.8, 0.3], (3 + wind * 8 + (charging ? 4 : 0)) * (1 - fall), 0, BOX);
        if (titan) {
          for (const sx of [-1, 1]) {
            this.seg(sx * 0.1 * s, hy + 0.06 * s, hz, sx * 0.34 * s, hy + 0.34 * s, hz + 0.14 * s, 0.05 * s, P, bone, hf, ARM, CONE);
            for (let k = 0; k < 3; k++) this.seg(sx * (0.3 + k * 0.05) * s, c[1] + 0.12 * s, c[2] - 0.1 * s, sx * (0.36 + k * 0.1) * s, c[1] + (0.46 + (k % 2) * 0.16) * s, c[2] - (0.2 + k * 0.06) * s, 0.045 * s, E, col, 1.5 + Math.sin(t * 3 + k) * 0.5 + wind * 4, 0, CONE);
          }
          this.part(SPHERE, 0, c[1] - 0.2 * s, c[2] + 0.24 * s, 0.22 * s, 0.22 * s, 0.1 * s, d[0], d[1], d[2], E, [1, 0.5, 0.15], 3 + Math.sin(t * 5) * 1.2 + wind * 8);
          this.glow(e.x, c[1], e.z, 5, col, 0.1 + wind * 0.25);
        }
        break;
      }
      case 'hollow': {
        // Hollow: a starved frame staggering with its arms held out and its head thrown
        // back, around a core in the open ribs. Through the fuse it spreads its arms
        // wide and trembles while the core swells and pulses faster; sprinting, the arms
        // trail behind it.
        const s = sc * 1.1, fuse = smoothstep(0, 1, wind), mv = e.moving ? 1 : 0, run = mv && !fuse ? 1 : 0;
        const shake = fuse * 0.03 * Math.sin(t * 60 + e.id);
        this.begin(e.x, e.z, e.face, rise - fall * fall * 0.3, -flinch - fall * 1.4, Math.sin(e.animT * 0.5) * 0.12 * mv + shake, 0);
        const hr = fuse ? [0.55 * fuse + 0.2, -0.05 + fuse * 0.25, 0.25 - fuse * 0.1] : run ? [0.24, -0.35, -0.35] : [0.24, -0.1, 0.42];
        const hl = fuse ? [-(0.55 * fuse + 0.2), -0.05 + fuse * 0.25, 0.25 - fuse * 0.1] : run ? [-0.24, -0.35, -0.35] : [-0.24, -0.16, 0.38];
        const J = this.rig({ s, a: e.animT * 1.3, m: mv * 1.1, lean: run ? 0.75 : 0.5 - fuse * 0.35, wide: 0.78, long: 1.15, hr, hl, nod: -0.9 - fuse * 0.3 });
        const ash = [0.16, 0.07, 0.05], c = J.chest, d = J.sd, h = J.head;
        this.limbs(O, ash, ash, ash, ash, sd, sd, 0.15 + hf, 0.72);
        this.blob(0, J.pel[1], J.pel[2], 0.24 * s, 0.2 * s, 0.2 * s, O, ash, 0.15 + hf, sd);
        this.vseg(J.pel, c, 0.04 * s, P, bone, hf, ARM);
        const pulse = 2.5 + fuse * 10 + Math.sin(t * (8 + fuse * 30)) * (1 + fuse * 3), r = 0.28 * s * (1 + fuse * 0.7);
        const ky = c[1] - 0.2 * s, kz = c[2] + 0.02 - d[2] * 0.2 * s;
        this.blob(0, ky, kz, r, r * 1.15, r, E, col, pulse * (1 - fall));
        // Rib hoops open at the front, wider as the core swells.
        for (let k = 0; k < 5; k++) { const y = ky + (k - 2) * 0.085 * s, o2 = 1 + fuse * 0.4; for (const sx of [-1, 1]) { this.seg(0, y + 0.03, kz - 0.17 * s, sx * 0.2 * s * o2, y, kz - 0.02, 0.018 * s, P, bone, hf, ARM); this.seg(sx * 0.2 * s * o2, y, kz - 0.02, sx * 0.12 * s * o2, y - 0.03, kz + 0.19 * s, 0.016 * s, P, bone, hf, ARM, CAPSULE, 0.006 * s); } }
        // Light bleeds through cracks in the shins only.
        for (let i = 0; i < 2; i++) this.vseg(J.kn[i], J.ft[i], 0.02 * s, E, col, 1 + fuse * 5);
        this.blob(h[0], h[1], h[2], 0.2 * s, 0.25 * s, 0.22 * s, O, ash, 0.2 + hf, sd);
        this.blob(h[0], h[1] + 0.03 * s, h[2] + 0.07 * s, 0.1 * s, 0.14 * s, 0.1 * s, E, col, 1.5 + fuse * 8);
        this.glow(e.x, 1.25, e.z, 1.2 + fuse * 1.5, col, (0.2 + fuse * 0.6) * (1 - fall));
        break;
      }
      case 'mote': {
        // Mote: an eye in a shell of plates trailing jointed tendrils, drifting and
        // bobbing. Charging its beam it draws back and up, the plates open into a flat
        // ring around the eye, and the tendrils stiffen and stream out behind.
        const s = sc, charge = smoothstep(0, 0.9, wind), y = (2.3 + Math.sin(t * 2 + e.id) * 0.2 * (1 - charge) + charge * 0.25) * (1 - fall * 0.85);
        this.begin(e.x, e.z, e.face, y, -flinch + fall * 1.2 - charge * 0.15, fall * 0.8 * side, 0);
        const back = -charge * 0.25 * s;
        this.blob(0, 0, back, 0.56 * s, 0.56 * s, 0.56 * s, O, [0.08, 0.26, 0.36], (0.5 + hf) * (1 - fall), sd);
        this.blob(0, 0, back + 0.12 * s, 0.4 * s, 0.4 * s, 0.36 * s, E, col, (1.8 + charge * 8 + hf * 3) * (1 - fall));
        this.blob(0, 0, back + 0.28 * s, 0.16 * s, 0.2 * s, 0.08 * s, P, [0.01, 0.02, 0.03], 0, ARM);
        const open = 0.34 + charge * 0.3;
        for (let k = 0; k < 6; k++) {
          const an = k * 1.047 + t * (0.5 + charge * 3), cx = Math.cos(an), sy = Math.sin(an);
          // Closed, the plates cup the eye from behind; open, they lie flat like a ring.
          this.part(BOX, cx * open * s, sy * open * s, back - 0.04 * s + charge * 0.1 * s, 0.22 * s, 0.34 * s, 0.05 * s, cx * (0.5 + charge * 0.5), sy * (0.5 + charge * 0.5), -0.8 + charge * 0.8, P, [0.2, 0.3, 0.36], hf, ARM);
        }
        for (let k = 0; k < 5; k++) {
          const an = k * 1.257 + 0.3, sway = Math.sin(t * 3 + k) * 0.18 * (1 - charge), r0 = 0.2 * s;
          const mx = Math.cos(an) * (r0 + 0.1) + sway * 0.5, mz = Math.sin(an) * (r0 + 0.1) - 0.2 - charge * 0.5, my = -0.8 * s + charge * 0.45 * s;
          this.seg(Math.cos(an) * r0, -0.24 * s, back + Math.sin(an) * r0, mx, my, back + mz, 0.04 * s, O, dark, veins, sd, CAPSULE, 0.025 * s);
          this.seg(mx, my, back + mz, mx + sway, my - (0.65 - charge * 0.45) * s, back + mz - 0.25 - charge * 0.6, 0.025 * s, O, dark, veins, sd, CAPSULE, 0.006 * s);
        }
        this.glow(e.x, y, e.z, 1.4 + charge * 1.5, col, (0.25 + charge * 0.6) * (1 - fall));
        break;
      }
      case 'lobber': {
        // Lobber: a shelled tripod with a mortar tube and a counterweight tail. It
        // lurches on three legs with the tube slowly scanning; through the wind-up it
        // braces its legs wide, tips its shell back, raises the tube and lifts the tail,
        // and the tube kicks at the shot.
        const s = sc * 1.2, a = e.animT, mv = e.moving ? 1 : 0, brace = smoothstep(0, 0.7, wind), kick = rec;
        const by = (0.78 - brace * 0.12) * s * (1 - fall * 0.6) + Math.abs(Math.sin(a * 1.5)) * 0.05 * s * mv;
        this.begin(e.x, e.z, e.face, rise - fall * 0.1, -flinch - brace * 0.18 - kick * 0.08, fall * 0.5 * side + Math.sin(a * 1.5) * 0.05 * mv, by);
        this.blob(0, by, 0, 0.95 * s, 0.6 * s, 1.0 * s, O, dark, veins, sd);
        for (let k = 0; k < 5; k++) {
          const z = (0.46 - k * 0.21) * s, w = (0.96 - Math.abs(k - 1.5) * 0.08) * s, tone = 0.85 + 0.15 * ((k + e.id) % 2);
          this.part(SPHERE, 0, by + (0.2 + 0.05 * Math.sin(k * 0.8)) * s, z, w, 0.18 * s, 0.34 * s, 0, 1, 0.45, P, [0.24 * tone, 0.22 * tone, 0.17 * tone], hf, ARM);
        }
        this.seg(0, by + 0.3 * s, 0.5 * s, 0, by + 0.28 * s, -0.5 * s, 0.035 * s, P, [0.14, 0.13, 0.1], hf, ARM, CAPSULE);
        for (let k = 0; k < 3; k++) {
          const an = k * 2.094 + 1.05, ph = Math.sin(a + k * 2) * 0.18 * mv, reach = 0.95 + brace * 0.22;
          this.limb(Math.cos(an) * 0.32 * s, by - 0.05, Math.sin(an) * 0.32 * s, Math.cos(an) * reach * s, 0, (Math.sin(an) * reach + ph) * s, 0.6 * s, 0.66 * s, 0.09 * s, O, dark, Math.cos(an), 1.5, Math.sin(an), veins, sd, 0.03 * s);
        }
        // Counterweight tail lifts as the tube rises.
        this.seg(0, by, -0.4 * s, 0, by + (0.25 + brace * 0.4) * s, -1.0 * s, 0.13 * s, O, dark, veins, sd, CAPSULE, 0.06 * s);
        this.blob(0, by + (0.26 + brace * 0.4) * s, -1.05 * s, 0.24 * s, 0.24 * s, 0.24 * s, P, [0.24, 0.22, 0.17], hf, ARM);
        const scan = Math.sin(t * 0.6 + e.id) * 0.25 * (1 - brace), elev = 0.35 + brace * 0.65 - kick * 0.25, L = 0.95 * s;
        const ty = by + 0.15 * s + Math.sin(elev) * L, tz = -0.1 * s + Math.cos(elev) * L * Math.cos(scan), tx = Math.cos(elev) * L * Math.sin(scan);
        this.seg(0, by + 0.15 * s, -0.1 * s, tx, ty, tz, (0.2 + brace * 0.05) * s, P, [0.2, 0.19, 0.16], hf, ARM, CYL, (0.17 + brace * 0.04) * s);
        this.seg(0, by + 0.5 * s, 0.1 * s, tx * 0.25, by + 0.6 * s, 0.14 * s, 0.24 * s, P, [0.3, 0.26, 0.16], hf, ARM, CYL);
        {
          const ax = 0, ay = by + 0.15 * s, az = -0.1 * s, dx = tx - ax, dy = ty - ay, dz = tz - az;
          for (const f2 of [0.45, 0.72]) this.seg(ax + dx * f2, ay + dy * f2, az + dz * f2, ax + dx * (f2 + 0.06), ay + dy * (f2 + 0.06), az + dz * (f2 + 0.06), (0.24 + brace * 0.05) * s, P, [0.08, 0.075, 0.07], hf, RUB, CYL);
          this.seg(tx, ty, tz, tx - dx * 0.14, ty - dy * 0.14, tz - dz * 0.14, (0.3 + brace * 0.06) * s, P, [0.2, 0.19, 0.16], hf, ARM, CONE);
        }
        this.blob(tx, ty + 0.02, tz, 0.22 * s, 0.08 * s, 0.22 * s, E, col, (0.8 + brace * 6 + kick * 3) * (1 - fall));
        for (const sx of [-1, 1]) this.blob(sx * 0.16 * s, by + 0.06 * s, 0.46 * s, 0.08 * s, 0.08 * s, 0.06 * s, E, col, 3);
        break;
      }
      case 'coilwick': case 'slabback': case 'buffer': case 'rimepump': case 'bellows': case 'spindle':
        drawRoster(this, e, t, rise, fall, side, wind, hf); break;
      case 'shrike': this.drawShrike(e, t, fall, side, col, dark, bone, O, hf, veins, sd, wind, addedPitch); break;
      // The Finial Regent wears the same frame in its own colours until it has a body of its own.
      case 'matron': case 'regent': {
        // On the strand (doc 45): the line to the crane rail draws taut while she gathers, then
        // carries her over the open floor with her legs drawn in; a mark travels under her.
        const hang = e.hangY || 0;
        if (e.strand) {
          this.wseg(e.x, hang + 3.2, e.z, e.strand.x, e.strand.y, e.strand.z, 0.05, P, [0.8, 0.78, 0.74], 0.6, FAB, CYL);
          this.glow(e.strand.x, e.strand.y, e.strand.z, 1.2, [0.9, 0.85, 0.8], 0.25 + 0.2 * Math.sin(t * 30));
          if (hang > 0.2) this.ring(e.x, e.z, 2.6, col, 0.9, 0.0, 0.18);
        }
        this.begin(e.x, e.z, e.face, hang, hang > 0.2 ? 0.35 : 0, 0, 0);
        if (e.burrowed) {
          this.ring(e.x, e.z, 3.2, col, 1.2, 0.2, 0.25);
          for (let k = 0; k < 6; k++) this.blob(Math.cos(k * 1.05) * 1.6, 0.3, Math.sin(k * 1.05) * 1.6, 1.5, 0.9, 1.5, O, col, 0.8, k * 0.2);
          break;
        }
        const a = e.animT * 0.8, stag = e.staggerT > 0 ? -0.6 : 0, up = 2.2 + stag + Math.sin(t * 2) * 0.08;
        this.blob(0, up - 0.1, -1.9, 3.4, 2.6, 4.0, O, col, em, 0.13);
        this.blob(0, up + 0.1, 0.4, 2.4, 1.9, 2.6, O, dark, em, 0.3);
        for (let k = 0; k < 4; k++) this.blob(0, up + 1.0 - k * 0.06, 0.9 - k * 0.6, 2.0 - k * 0.1, 0.4, 0.7, P, [0.24, 0.16, 0.2], hf, ARM);
        this.blob(0, up + 0.5, 2.0, 1.5, 1.3, 1.5, O, col, em * 1.4, 0.4);
        this.blob(0, up + 0.6, 2.7, 0.9, 0.22, 0.2, E, [1, 0.85, 0.3], 6 + wind * 10, 0, BOX);
        // Her shelled front (the 60 degrees where hits glance off): shingled carapace plates
        // over the head and fore-body. Staggered, they lift and part and the flesh shows.
        const open = e.staggerT > 0 ? 1 : 0;
        for (let k = 0; k < 3; k++) {
          for (const sx of [-1, 1]) {
            const z = 2.35 - k * 0.55, lift = open * (0.35 + k * 0.1), spread = open * 0.45;
            this.part(SPHERE, sx * (0.45 + spread), up + 1.05 - k * 0.08 + lift, z, 1.15 - k * 0.12, 0.26, 0.85, sx * (0.55 + open * 0.6), 1, 0.35 - k * 0.1, P, [0.3, 0.26, 0.24], hf, ARM);
          }
        }
        if (open) this.blob(0, up + 1.0, 1.7, 1.2, 0.5, 1.5, E, col, 1.6 + Math.sin(t * 8) * 0.4);
        for (const sx of [-1, 1]) this.seg(sx * 0.45, up + 0.25, 2.5, sx * (0.12 + wind * 0.3), up - 0.6, 3.6, 0.22, P, bone, hf, ARM, CONE);
        for (let k = 0; k < 5; k++) this.blob(((k % 3) - 1) * 0.95, up + 0.9 + (k % 2) * 0.3, -1.2 - k * 0.5, 1.1, 1.1, 1.1, O, [0.9, 0.5, 0.15], 2.2 + Math.sin(t * 3 + k) * 0.8, 0.7 + k * 0.1);
        for (let k = 0; k < 6; k++) {
          const sx = k < 3 ? -1 : 1, fz = ((k % 3) - 1) * 1.7, ph = Math.sin(a + k * 2.1) * 0.45 * (e.moving ? 1 : 0.15);
          if (hang > 0.2) this.limb(sx * 1.1, up, fz + 0.3, sx * 1.9, up - 1.7 + Math.sin(t * 9 + k) * 0.12, fz * 0.6 + 0.9, 2.3, 2.6, 0.24, O, dark, sx * 0.9, 0.6, 0, em * 0.5, 0.2, 0.05);
          else this.limb(sx * 1.1, up, fz + 0.3, sx * 3.4, 0, fz + ph + 0.4, 2.3, 2.6, 0.24, O, dark, sx * 0.3, 1.8, 0, em * 0.5, 0.2, 0.05);
        }
        this.glow(e.x, 2.5 + hang, e.z, 6, col, 0.12 + wind * 0.2);
        break;
      }
      case 'cyst': {
        const g = e.glow || 0, pulse = 1 + Math.sin(t * 4 + e.id) * 0.06 + g * 0.15;
        this.begin(e.x, e.z, 0, 0, -addedPitch);
        this.blob(0, 1.1 * pulse, 0, 2.2 * pulse, 2.4 * pulse, 2.2 * pulse, O, col, 1.5 + g * 3 + hf, sd);
        this.blob(0, 1.1 * pulse, 0, 1.4 * pulse, 1.6 * pulse, 1.4 * pulse, E, col, 0.8 + g * 4);
        for (let k = 0; k < 5; k++) this.seg(Math.cos(k * 1.26) * 0.7, 0.5, Math.sin(k * 1.26) * 0.7, Math.cos(k * 1.26) * 1.7, 0, Math.sin(k * 1.26) * 1.7, 0.2, O, dark, 1 + g * 2, sd + k * 0.1, CAPSULE, 0.05);
        this.glow(e.x, 1.4, e.z, 2.6, col, 0.2 + g * 0.5);
        break;
      }
      case 'sac': {
        // Brood sac: a low swollen bladder on the paving, veined and slowly pulsing, held by threads.
        const pulse = 1 + Math.sin(t * (e.silk === 'egg' ? 3 + 18 / (1 + e.hatch) : 2.6) + e.id) * 0.08;
        if (e.silk === 'hanger') this.wseg(e.x, 0.6, e.z, e.x, (e.encounter?.arena.railY ?? this.raidRef.bossArena?.railY ?? 8) - this.by, e.z, 0.06, P, [0.82, 0.76, 0.65], 0.7, FAB, CYL);
        this.begin(e.x, e.z, e.id, 0, -addedPitch);
        if (e.silk === 'egg') for (const side of [-1, 1]) this.blob(side * 0.48, 1.0, 0, 0.52, 1.25 * pulse, 0.52, O, [0.93, 0.72, 0.42], 1.1);
        this.blob(0, 0.45 * pulse, 0, 1.5 * pulse, 0.95 * pulse, 1.3 * pulse, O, col, 1.2 + hf, sd);
        this.blob(0, 0.5 * pulse, 0, 0.9 * pulse, 0.6 * pulse, 0.8 * pulse, E, col, 1.4 + Math.sin(t * 2.6 + e.id) * 0.6);
        for (let k = 0; k < 4; k++) this.seg(Math.cos(k * 1.57) * 0.5, 0.3, Math.sin(k * 1.57) * 0.5, Math.cos(k * 1.57) * 1.3, 0, Math.sin(k * 1.57) * 1.3, 0.08, O, dark, 0.6, sd + k * 0.1, CAPSULE, 0.03);
        this.glow(e.x, 0.6, e.z, 1.6, col, 0.25);
        break;
      }
      case 'dummy': {
        this.begin(e.x, e.z, e.face, 0, -flinch);
        this.blob(0, 0.04, 0, 0.6, 0.08, 0.6, P, [0.1, 0.1, 0.12], 0, ARM, CYL);
        this.seg(0, 0, 0, 0, 1.2, 0, 0.05, P, [0.12, 0.12, 0.14], 0, ARM, CYL);
        this.part(CAPSULE, 0, 1.3, 0, 0.44, 0.7, 0.24, 0, 1, 0, P, [0.22, 0.25, 0.29], hf * 1.5, ARM, 0.7, 1);
        this.blob(0, 1.82, 0, 0.24, 0.28, 0.24, P, [0.22, 0.25, 0.29], hf * 1.5, ARM);
        this.blob(0, 1.38, 0.125, 0.26, 0.26, 0.02, E, col, 3, 0, CYL);
        this.seg(-0.4, 1.5, 0, 0.4, 1.5, 0, 0.04, P, [0.12, 0.12, 0.14], 0, ARM, CYL);
        break;
      }
      default: break;
    }
  }

  // Shrike (doc 33): a gaunt winged Mimic with a long split jaw, a whip tail and membrane wings
  // that span over four metres, lit along their leading edges so the shape reads from 36 m up
  // and against the night from the shoulder. It hangs head down under the viaduct or crouches on
  // a lamp arm with its wings wrapped round it; beats up and circles; through the dive warning it
  // flares over its mark, chest up, wings high and wide, jaw open and lit; it stoops with the
  // wings swept back; and after the landing it lies sprawled with the wings flat on the paving
  // (its opening). Killed aloft, it drops. this.by is the ground under it; its body is drawn at
  // its own height over that.
  drawShrike(e, t, fall, side, col, dark, bone, O, hf, veins, sd, wind, flinch) {
    const s = 1.05 * (e.scale || 1), mode = e.mode;
    const alt = Math.max(0, (e.ay ?? this.by) - this.by);
    const hang = mode === 'perch' && e.perch && e.perch.hang, crouch = mode === 'perch' && !hang;
    const flare = e.windupT > 0 ? smoothstep(0, 0.55, wind) : 0, diving = mode === 'dive';
    const grounded = mode === 'grounded' || (fall > 0 && alt < 0.4), climbing = mode === 'takeoff';
    const ph = (e.flap ?? t) * (climbing ? 10 : 5.6) + e.id;
    // The wing: open (1) or wrapped (0), raised (lift), swept back (sweep), and its beat.
    let spread = 1, lift = 0.05, sweep = 0, flap = Math.sin(ph) * 0.55;
    let pitch = 0.08, y = alt, roll = 0;
    if (hang) { spread = 0; flap = Math.sin(t * 0.8 + e.id) * 0.03; pitch = Math.PI / 2; y = alt + 0.15; }
    else if (crouch) { spread = 0.05; flap = Math.sin(t * 0.8 + e.id) * 0.03; pitch = -1.05; y = alt + 0.3; }
    else if (grounded) { spread = 0.95; lift = -0.38; sweep = 0.15; flap = Math.sin(t * 2.3 + e.id) * 0.07 * (1 - fall); pitch = 0.12; y = Math.max(0, alt) - 0.22 * s; }
    else if (diving) { spread = 0.72; lift = 0.2; sweep = 1; flap = 0; pitch = 0.95; }
    else if (flare) { spread = 1 + 0.15 * flare; lift = 0.85 * flare + 0.05; flap = Math.sin(t * 15) * 0.1 * flare + Math.sin(ph) * 0.55 * (1 - flare); pitch = 0.08 - 0.6 * flare; }
    if (fall && !grounded) { spread = 0.7; flap = Math.sin(t * 13) * 0.5; roll = fall * 1.4 * side; }
    if (!hang && !crouch && !grounded && !diving && e.moving) roll += Math.sin(ph * 0.25) * 0.12;
    this.begin(e.x, e.z, e.face, y, pitch - flinch, roll, 0.6 * s);
    const glow = [1, 0.45, 0.88], skin = [0.035, 0.018, 0.04], spar = [0.12, 0.07, 0.11];
    const lit = (0.9 + wind * 3.5 + hf * 2) * (1 - fall * 0.8), open = flare * 0.75 + (grounded ? 0.25 : 0) + (diving ? 0.4 : 0);
    // Body: a lean keeled torso along its length, the neck forward, a long jaw that opens to flare.
    this.part(CAPSULE, 0, 0.6 * s, -0.05 * s, 0.5 * s, 1.15 * s, 0.4 * s, 0, 0.05, 1, O, col, veins, sd, 1, 0.7);
    this.blob(0, 0.48 * s, 0.32 * s, 0.4 * s, 0.34 * s, 0.5 * s, O, dark, veins, sd + 0.2);
    this.seg(0, 0.66 * s, 0.5 * s, 0, 0.74 * s, 0.84 * s, 0.09 * s, O, col, veins, sd, CAPSULE, 0.07 * s);
    this.blob(0, 0.76 * s, 0.98 * s, 0.24 * s, 0.22 * s, 0.34 * s, O, dark, veins * 1.5, sd + 0.4);
    this.seg(0, 0.8 * s, 1.08 * s, 0, 0.76 * s, 1.58 * s, 0.075 * s, P, bone, hf, ARM, CONE);
    this.seg(0, 0.7 * s, 1.06 * s, 0, (0.64 - open * 0.2) * s, (1.44 - open * 0.05) * s, 0.055 * s, P, bone, hf, ARM, CONE);
    this.blob(0, (0.72 - open * 0.06) * s, 1.14 * s, 0.1 * s, (0.05 + open * 0.08) * s, 0.16 * s, E, glow, (2 + wind * 7) * (1 - fall));
    for (const sx of [-1, 1]) {
      this.blob(sx * 0.085 * s, 0.84 * s, 1.02 * s, 0.05 * s, 0.04 * s, 0.05 * s, E, [1, 0.8, 0.95], (3 + wind * 6) * (1 - fall));
      this.seg(sx * 0.07 * s, 0.86 * s, 0.86 * s, sx * 0.14 * s, 1.02 * s, 0.52 * s, 0.035 * s, P, bone, hf, ARM, CONE); // swept horns
    }
    for (let k = 0; k < 4; k++) this.seg(0, (0.84 - k * 0.03) * s, (0.3 - k * 0.24) * s, 0, (1.02 - k * 0.04) * s, (0.18 - k * 0.24) * s, 0.04 * s, P, bone, hf, ARM, CONE);
    // Tail: a whip with a blade at the end, swaying; it trails straight in the stoop.
    const sway = (diving ? 0 : Math.sin(t * 2.1 + e.id) * 0.18) * (1 - fall), tail = [[0, 0.58, -0.55]];
    for (let k = 1; k <= 4; k++) tail.push([sway * k * 0.35, 0.58 - k * 0.03 - (grounded ? k * 0.05 : 0), -0.55 - k * 0.34]);
    for (let k = 0; k < 4; k++) this.seg(tail[k][0] * s, tail[k][1] * s, tail[k][2] * s, tail[k + 1][0] * s, tail[k + 1][1] * s, tail[k + 1][2] * s, (0.07 - k * 0.012) * s, O, dark, veins, sd, CAPSULE, (0.055 - k * 0.011) * s);
    const tt = tail[4];
    this.blob(tt[0] * s, tt[1] * s, (tt[2] - 0.14) * s, 0.26 * s, 0.03 * s, 0.32 * s, P, bone, hf, ARM, BOX);
    this.blob(tt[0] * s, (tt[1] + 0.02) * s, (tt[2] - 0.14) * s, 0.2 * s, 0.012 * s, 0.26 * s, E, glow, lit * 0.6, 0, BOX);
    // Legs: tucked back in flight, thrust forward with the talons open in the flare, gripping
    // when it roosts, braced wide when it is down.
    for (const sx of [-1, 1]) {
      const foot = crouch || hang ? [sx * 0.14, 0.05, -0.38] : grounded ? [sx * 0.34, -0.02 + 0.22, 0.05] : flare || diving ? [sx * 0.2, 0.1, 0.55] : [sx * 0.15, 0.28, -0.72];
      this.limb(sx * 0.13 * s, 0.44 * s, -0.25 * s, foot[0] * s, foot[1] * s, foot[2] * s, 0.3 * s, 0.32 * s, 0.05 * s, O, dark, sx * 0.4, -0.3, 1, veins, sd, 0.025 * s);
      for (let c = -1; c <= 1; c++) this.seg(foot[0] * s, foot[1] * s, foot[2] * s, (foot[0] + c * 0.06) * s, (foot[1] - 0.05) * s, (foot[2] + 0.14) * s, 0.02 * s, P, bone, hf, ARM, CONE);
    }
    // Wings: shoulder, elbow, wrist and three fingers, skinned between, lit along the leading edge.
    const OPEN = [[0.85, 0.82, 0.18], [1.45, 0.86, 0.3], [2.15, 0.82, 0.55], [2.25, 0.78, -0.15], [1.7, 0.72, -0.85]];
    const FOLD = [[0.36, 0.5, -0.05], [0.42, 1.0, 0.1], [0.4, 0.05, 0.2], [0.38, -0.05, -0.2], [0.33, 0.1, -0.55]];
    const a = lift + flap, ca = Math.cos(a), sa = Math.sin(a), sp = Math.min(1, spread), wide = Math.max(1, spread);
    for (const k of [-1, 1]) {
      const pts = OPEN.map((o, i) => {
        const f = FOLD[i];
        let x = f[0] + (o[0] - f[0]) * sp, yy = f[1] + (o[1] - f[1]) * sp, z = f[2] + (o[2] - f[2]) * sp;
        x = 0.2 + (x - 0.2) * wide;
        z -= sweep * (x - 0.2) * 0.75; x = 0.2 + (x - 0.2) * (1 - 0.32 * sweep);
        const dx = x - 0.2, dy = yy - 0.74;
        return [k * (0.2 + dx * ca - dy * sa) * s, (0.74 + dx * sa + dy * ca) * s, z * s];
      });
      const S = [k * 0.2 * s, 0.74 * s, 0.3 * s], R = [k * 0.26 * s, 0.6 * s, -0.7 * s], [El, W, F1, F2, F3] = pts;
      // A taut membrane in flat triangles between the fingers, its trailing edge scalloped
      // between the tips (a notch pulled toward the wrist), so the outline is a bat's and
      // the skin stays dark under the neon instead of rounding into lobes.
      const notch = (p, q, to, f) => [(p[0] + q[0]) / 2 + (to[0] - (p[0] + q[0]) / 2) * f, (p[1] + q[1]) / 2 + (to[1] - (p[1] + q[1]) / 2) * f, (p[2] + q[2]) / 2 + (to[2] - (p[2] + q[2]) / 2) * f];
      const m12 = notch(F1, F2, W, 0.18), m23 = notch(F2, F3, W, 0.3), m3R = notch(F3, R, El, 0.3);
      for (const [a2, b2, c2] of [[W, F1, m12], [W, m12, F2], [W, F2, m23], [W, m23, F3], [El, W, F3], [El, F3, m3R], [El, m3R, R], [S, El, R]]) this.tri(a2, b2, c2, P, skin, hf * 0.5, RUB, 0.015 * s);
      this.vseg(S, El, 0.065 * s, P, spar, hf, ARM, 0.05 * s);
      this.vseg(El, W, 0.05 * s, P, spar, hf, ARM, 0.035 * s);
      for (const F of [F1, F2, F3]) this.vseg(W, F, 0.028 * s, P, spar, hf, ARM, 0.01 * s);
      // The lit leading edge and finger tips: the shape that reads at night and from above.
      this.vseg([S[0], S[1] + 0.03, S[2] + 0.05], [El[0], El[1] + 0.03, El[2] + 0.05], 0.022 * s, E, glow, lit * 0.8);
      this.vseg([El[0], El[1] + 0.03, El[2] + 0.05], [W[0], W[1] + 0.03, W[2] + 0.05], 0.02 * s, E, glow, lit * 0.8);
      this.vseg([W[0], W[1] + 0.02, W[2] + 0.04], [F1[0], F1[1] + 0.02, F1[2] + 0.04], 0.016 * s, E, glow, lit * 0.7);
      for (const F of [F1, F2, F3]) this.blob(F[0], F[1], F[2], 0.07 * s, 0.07 * s, 0.07 * s, E, glow, lit * 1.2);
    }
  }

  drawEnemyXray(e) {
    if (this.nx >= 400) return;
    const s = (e.scale || 1) * (e.kind === 'brute' ? 1.75 : 1), h = e.kind === 'skitter' || e.kind === 'mite' ? 0.7 : e.flier ? 1.4 * s : 1.85 * s, wd = e.kind === 'skitter' ? 1.0 : e.flier ? 2.2 * s : 0.6 * s;
    const d = this.xray, o = this.nx++ * INST_FLOATS, yaw = (Math.PI / 2 - e.face) / 2;
    d[o] = e.x; d[o + 1] = h / 2 + (e.ay ?? e.fy ?? 0); d[o + 2] = e.z; d[o + 3] = P;
    d[o + 4] = wd; d[o + 5] = h; d[o + 6] = wd * 0.6; d[o + 7] = 1.4;
    d[o + 8] = 0; d[o + 9] = Math.sin(yaw); d[o + 10] = 0; d[o + 11] = Math.cos(yaw);
    d[o + 12] = 1; d[o + 13] = 0.12; d[o + 14] = 0.55; d[o + 15] = 1;
    d[o + 16] = 0; d[o + 17] = 0; d[o + 18] = 0; d[o + 19] = 0;
  }

  // A Shrike's ground shadow: larger and darker through its dive warning (warn 0 to 1), sharp
  // and dark in the stoop, wide where it lies sprawled, faint under a roost.
  shrikeShadow(e) {
    const S = SHRIKE_SHADOW, sc = e.scale || 1;
    if (e.mode === 'dive') return { r: (S.r + S.grow) * sc, k: S.k + S.dark, warn: 1 };
    if (e.mode === 'grounded') return { r: 1.9 * sc, k: 0.55, warn: 0 };
    if (e.mode === 'perch') return { r: 1.1 * sc, k: 0.22, warn: 0 };
    const warn = e.windupT > 0 ? smoothstep(0, 1, 1 - e.windupT / (e.windupMax || 1)) : 0;
    return { r: (S.r + S.grow * warn) * sc, k: S.k + S.dark * warn, warn };
  }

  // ---- props and points of interest ----
  // k: how far the opening animation has run, 0 shut to 1 open (the newer kinds use it).
  drawContainer(c, st, t, k = st.opened ? 1 : 0) {
    if (c.veh || c.kind === 'tin' || c.kind === 'basket' || hasFixture(c.kind)) { this.drawCompartment(c, st, t, k); return; }
    const opened = st.opened;
    const col = st.hostKnown ? [0.55, 1.0, 0.35] : [0.2, 0.85, 1.0];
    let top = 0.8;
    if (c.kind === 'dumpster') {
      top = 1.15;
      this.box(c.x, 0.6, c.z, 1.0, 1.0, 0.95, 0, MAT.FREIGHT, [0.05, 0.14, 0.1]);
      this.box(c.x, opened ? 1.5 : 1.16, c.z + (opened ? 0.45 : 0), 1.04, 0.08, 0.98, 0, P, [0.04, 0.09, 0.07], 0, ARM, opened ? WEDGE : BOX);
      for (const s of [-0.38, 0.38]) this.box(c.x + s, 0.08, c.z, 0.12, 0.16, 0.8, 0, P, [0.02, 0.02, 0.02], 0, 0, SPHERE);
    } else if (c.kind === 'locker') {
      top = 1.75;
      this.box(c.x, 0.875, c.z, 0.9, 1.75, 0.6, 0, MAT.ENAMEL, [0.12, 0.14, 0.19]);
      this.box(c.x + (opened ? 0.42 : 0), 0.9, c.z + (opened ? 0.52 : 0.31), opened ? 0.04 : 0.8, 1.6, opened ? 0.5 : 0.03, 0, P, [0.16, 0.18, 0.24], 0, ARM);
      if (!opened) this.box(c.x + 0.25, 0.95, c.z + 0.33, 0.06, 0.16, 0.03, 0, E, col, 4);
    } else if (c.kind === 'records') {
      // A four-drawer filing cabinet; searched, its top drawer stands open.
      top = 1.45;
      const yaw = c.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
      this.box(c.x, 0.72, c.z, 0.7, 1.44, 0.75, yaw, MAT.ENAMEL, [0.32, 0.33, 0.29]);
      for (let q = 0; q < 4; q++) { const out = opened && q === 3 ? 0.45 : 0; this.box(c.x + fx * (0.38 + out / 2), 0.2 + q * 0.34, c.z + fz * (0.38 + out / 2), 0.62, 0.3, 0.02 + out, yaw, P, [0.26, 0.27, 0.24], 0, ARM); this.box(c.x + fx * (0.4 + out), 0.28 + q * 0.34, c.z + fz * (0.4 + out), 0.16, 0.03, 0.03, yaw, P, [0.6, 0.6, 0.62], 0, ARM); }
    } else if (['evac', 'reelBox', 'braceKit'].includes(c.kind)) {
      // A red evacuation cabinet on the wall: a glass front over a coiled descent line.
      top = 1.9;
      const yaw = c.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
      this.box(c.x, 1.2, c.z, 0.8, 1.4, 0.35, yaw, MAT.ENAMEL, c.kind === 'reelBox' ? [0.57, 0.29, 0.06] : c.kind === 'braceKit' ? [0.1, 0.38, 0.32] : [0.55, 0.06, 0.05]);
      if (!opened) this.box(c.x, 1.0, c.z, 0.36, 0.36, 0.2, yaw, P, [0.75, 0.6, 0.12], 0, SUB.FABRIC, CYL);
      this.box(c.x + fx * (opened ? 0.45 : 0.18), 1.2, c.z + fz * (opened ? 0.45 : 0.18), opened ? 0.04 : 0.72, 1.3, opened ? 0.7 : 0.02, yaw, MAT.GLOSS, [0.1, 0.13, 0.15]);
      this.box(c.x + fx * 0.19, 1.82, c.z + fz * 0.19, 0.6, 0.12, 0.02, yaw, E, [1, 0.95, 0.85], 2.5);
    } else {
      this.box(c.x, 0.4, c.z, 0.95, 0.8, 0.8, 0, MAT.FREIGHT, [0.2, 0.16, 0.1]);
      for (const s of [-0.3, 0.3]) this.box(c.x + s, 0.4, c.z, 0.07, 0.84, 0.84, 0, P, [0.07, 0.07, 0.08], 0, ARM);
      this.box(c.x, opened ? 0.95 : 0.83, c.z + (opened ? -0.42 : 0), 0.99, 0.07, 0.84, 0, MAT.FREIGHT, [0.16, 0.13, 0.08]);
    }
    if (!opened) {
      if (c.kind !== 'locker') this.box(c.x, top + 0.04, c.z, 0.5, 0.04, 0.1, 0, E, col, 3.5);
      if (st.hostKnown) {
        this.glow(c.x, top * 0.6, c.z, 1.8, [0.6, 0.3, 0.9], 0.5 + 0.2 * Math.sin(t * 5 + c.id));
        for (let k = 0; k < 3; k++) this.box(c.x + Math.cos(k * 2.1) * 0.25, top + 0.15, c.z + Math.sin(k * 2.1) * 0.25, 0.36, 0.34, 0.36, 0, O, [0.5, 0.9, 0.3], 1.6, 0.3 + k * 0.2, SPHERE);
      } else this.glow(c.x, top + 0.2, c.z, 0.7, col, 0.2);
    }
  }

  // Biscuit tins, lost-property baskets and vehicle rear compartments, each with its own
  // opening. The search light looks the same whether or not a Host is inside; only a
  // scan changes it, as on every other container.
  drawCompartment(c, st, t, k) {
    const col = st.hostKnown ? [0.55, 1.0, 0.35] : [0.2, 0.85, 1.0], e = smoothstep(0, 1, k);
    const tag = c.veh ? this.drawRear(c, e) : hasFixture(c.kind) ? drawFixture(this, c, e) : this.drawSmall(c, e, k);
    if (st.opened) return;
    const [tx, ty, tz, yaw] = tag;
    const pulse = st.progress > 0 ? 1 + 0.45 * Math.sin(t * 14) : 1;
    this.box(tx, ty, tz, c.kind === 'recess' ? 0.12 : 0.26, 0.035, 0.06, yaw, E, col, (c.kind === 'recess' && !st.hostKnown ? 0.65 : 3.5) * pulse);
    if (st.hostKnown) {
      this.glow(tx, ty - 0.2, tz, 1.6, [0.6, 0.3, 0.9], 0.5 + 0.2 * Math.sin(t * 5 + c.id));
      for (let q = 0; q < 3; q++) this.box(tx + Math.cos(q * 2.1) * 0.22, ty + 0.1, tz + Math.sin(q * 2.1) * 0.22, 0.28, 0.26, 0.28, 0, O, [0.5, 0.9, 0.3], 1.6, 0.3 + q * 0.2, SPHERE);
    } else if (c.kind !== 'recess') this.glow(tx, ty + 0.12, tz, 0.6, col, 0.2);
  }
  // A tin or basket, on a little side cabinet indoors or on a stall counter (c.y).
  // Returns where its search light sits.
  drawSmall(c, e, k) {
    const x = c.ax ?? c.x, z = c.az ?? c.z, yaw = c.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const at = (a, b) => [x + cy * a + sy * b, z - sy * a + cy * b];   // a along the box's local x, b across
    let b = c.y || 0;
    if (!b) { this.box(x, 0.3, z, 0.92, 0.6, 0.52, yaw, P, [0.2, 0.14, 0.09], 0, SUB.TIMBER); b = 0.6; }
    if (c.kind === 'tin') {
      const gold = [0.75, 0.58, 0.18], [tx, tz] = at(-0.15, 0);
      this.box(tx, b + 0.07, tz, 0.42, 0.14, 0.42, yaw, MAT.GLOSS, [0.5, 0.1, 0.09], 0, 0, CYL);
      this.box(tx, b + 0.07, tz, 0.43, 0.035, 0.43, yaw, MAT.GLOSS, gold, 0, 0, CYL);
      // Open, the tin shows its dark inside below the rim, with the biscuits down in it.
      if (k > 0) this.box(tx, b + 0.142, tz, 0.37, 0.004, 0.37, yaw, P, [0.03, 0.025, 0.02], 0, 0, CYL);
      if (k > 0) for (let q = 0; q < 3; q++) { const [bx, bz] = at(-0.23 + q * 0.08, 0.05 * (q - 1)); this.box(bx, b + 0.145, bz, 0.09, 0.03, 0.09, yaw, P, [0.72, 0.58, 0.32], 0, FAB, CYL); }
      // The lid lifts, swings aside and comes to rest by the tin.
      const [lx, lz] = at(-0.15 + e * 0.4, 0);
      this.box(lx, b + 0.155 + Math.sin(e * Math.PI) * 0.14 - e * 0.14, lz, 0.44, 0.03, 0.44, yaw, MAT.GLOSS, gold, 0, 0, CYL);
      return [tx, b + 0.19, tz, yaw];
    }
    const wick = [0.42, 0.31, 0.15], dark = [0.3, 0.22, 0.1], [bx, bz] = at(-0.05, 0);
    // Woven sides (the cloth weave reads as wicker at this size) under a timber rim.
    this.box(bx, b + 0.17, bz, 0.62, 0.34, 0.44, yaw, P, wick, 0, FAB);
    this.box(bx, b + 0.345, bz, 0.66, 0.04, 0.48, yaw, P, dark, 0, SUB.TIMBER);
    for (const s of [-1, 1]) { const [hx, hz] = at(-0.05 + s * 0.27, 0); this.box(hx, b + 0.5, hz, 0.04, 0.3, 0.04, yaw, P, dark, 0, SUB.TIMBER); }
    this.box(bx, b + 0.65, bz, 0.58, 0.04, 0.04, yaw, P, dark, 0, SUB.TIMBER);
    // Somebody's scarf and an umbrella handle, and the paper tag that names the basket.
    this.box(bx, b + 0.37, bz, 0.4, 0.05, 0.28, yaw + 0.3, P, [0.5, 0.12, 0.14], 0, FAB);
    const [ux, uz] = at(0.12, 0.08);
    this.box(ux, b + 0.42, uz, 0.05, 0.22, 0.05, yaw, P, [0.08, 0.08, 0.09], 0, ARM, CYL);
    const [gx, gz] = at(0.12, 0.25);
    this.box(gx, b + 0.25, gz, 0.15, 0.1, 0.01, yaw, MAT.SIGN, [0.9, 0.88, 0.8], 0.5, c.id * 0.173);
    // A cloth over the top, pulled back over the rim once searched.
    const [cx, cz] = at(-0.05, -e * 0.3);
    this.box(cx, b + 0.385 - e * 0.12, cz, 0.6, 0.03 + e * 0.2, 0.42 - e * 0.3, yaw, P, [0.2, 0.26, 0.32], 0, FAB);
    return [bx, b + 0.42, bz, yaw];
  }
  // The rear of a vehicle with a compartment: van and box-truck doors swing out, a
  // flatbed's tarp folds forward, a boot lid lifts, a wreck's buckled boot is prised up.
  // Returns where the search light sits.
  drawRear(c, e) {
    const v = c.veh, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), face = Math.PI / 2 - v.yaw, paint = v.col || [0.3, 0.3, 0.3];
    // Vehicle frame: a across (local x), f toward the nose (local z).
    const at = (a, f) => [v.x + cy * a + sy * f, v.z - sy * a + cy * f];
    const yawOf = (la, lf) => Math.atan2(sy * la - cy * lf, cy * la + sy * lf);
    if (v.kind === 'van' || (v.kind === 'truck' && !v.flatbed)) {
      const truck = v.kind === 'truck', rear = truck ? -0.85 - (v.L - 2) / 2 : -0.3 - (v.L - 1.1) / 2;
      const y0 = truck ? 0.86 : 0.4, h = (truck ? 2.6 : 2.0) - y0, half = (truck ? v.W - 0.1 : v.W) / 2, wd = half - 0.02, ang = e * 1.9;
      if (e > 0) {
        // The load stacked just inside, seen through the open doors.
        const [ix, iz] = at(0, rear - 0.01);
        this.box(ix, y0 + h / 2, iz, half * 1.9, h * 0.96, 0.02, yawOf(1, 0), P, [0.025, 0.025, 0.03]);
        for (let q = 0; q < 3; q++) { const [qx, qz] = at(-0.45 + q * 0.45, rear - 0.04); this.box(qx, y0 + 0.3 + (q === 1 ? 0.55 : 0), qz, 0.42, 0.55, 0.04, yawOf(1, 0), MAT.FREIGHT, [0.24, 0.18, 0.1]); }
      }
      for (const s of [-1, 1]) {
        const la = -s * Math.cos(ang), lf = -Math.sin(ang), [lx, lz] = at(s * half + la * wd / 2, rear - 0.03 + lf * wd / 2);
        this.box(lx, y0 + h / 2, lz, wd, h, 0.05, yawOf(la, lf), MAT.ENAMEL, paint);
      }
      const [tx, tz] = at(0.12, rear - 0.08);
      return [tx, y0 + h * 0.45, tz, yawOf(1, 0)];
    }
    if (v.kind === 'truck') {
      // A tarp roped over the load on the flatbed.
      const [px, pz] = at(0, -1.6 + e * 0.75);
      this.box(px, 1.2 + e * 0.3, pz, v.W - 0.2, 0.75 - e * 0.25, 1.5 - e * 1.1, yawOf(1, 0), P, [0.12, 0.2, 0.16], 0, FAB);
      if (e > 0) { const [qx, qz] = at(0.1, -1.9); this.box(qx, 1.15, qz, 0.8, 0.6, 0.7, yawOf(1, 0), P, [0.22, 0.15, 0.09], 0, SUB.TIMBER); }
      const [tx, tz] = at(0, -2.3);
      return [tx, 1.0, tz, yawOf(1, 0)];
    }
    if (v.kind === 'wreck') this.begin(v.x, v.z, face, 0, 0, v.tip, v.yc); else this.begin(v.x, v.z, face);
    // The body is solid, so the open boot is a dark well drawn on its top surface.
    const body = v.kind === 'wreck' ? v.yc + 0.31 : 0.93, top = body + 0.02, len = v.kind === 'wreck' ? 0.85 : 0.8, hinge = -1.35, a = e * (v.kind === 'wreck' ? 0.85 : 1.15);
    if (e > 0) {
      this.blob(0, body + 0.006, hinge - len / 2, v.W * 0.8, 0.01, len * 0.85, P, [0.015, 0.015, 0.02], 0, 0, BOX);
      if (v.kind !== 'wreck') this.blob(0.25, body + 0.09, hinge - 0.5, 0.5, 0.18, 0.32, P, [0.25, 0.08, 0.06], 0, FAB);
    }
    // The lid turns about its front edge: its normal tips back from straight up.
    this.part(BOX, 0, top + Math.sin(a) * len / 2, hinge - Math.cos(a) * len / 2, v.W * 0.86, 0.05, len, 0, Math.cos(a), Math.sin(a), v.kind === 'wreck' ? P : MAT.ENAMEL, v.kind === 'wreck' ? [0.04, 0.035, 0.03] : paint, 0, v.kind === 'wreck' ? ARM : 0);
    const w = this.L(0.1, top + 0.04, hinge - len + 0.12);
    return [w[0], w[1], w[2], yawOf(1, 0)];
  }

  drawNestMass(poi, state, chapter) {
    // Dormant nests are still solid scenery. Only a nest the spotter has located
    // should light the street; the spent mass remains visible after the clear.
    const lit = !state.used && (!chapter || chapter.ctx.local.nest?.id === poi.id);
    const height = state.used ? 0.15 : 1;
    for (const { x, z, s } of poi.lobes) this.box(x, s * 0.6 * height, z, s * 2, s * 1.6 * height, s * 2, 0, MAT.ORGANIC, [0.55, 0.06, 0.32], lit ? 1.4 : 0, 0, SPHERE);
    if (lit) this.extra.push([poi.x, 3, poi.z, 26, 1, 0.1, 0.55, 2.2]);
  }
  drawPoi(p, st, t) {
    const x = p.x, z = p.z;
    switch (p.type) {
      case 'cache': {
        const used = st.used, col = [0.2, 0.9, 1.0];
        this.box(x, 0.45, z, 1.1, 0.9, 0.8, 0.4, MAT.FREIGHT, [0.09, 0.11, 0.14]);
        this.box(x, used ? 1.15 : 0.95, z, 1.14, 0.12, 0.84, 0.4 + (used ? 0.5 : 0), P, [0.14, 0.16, 0.2], 0, ARM);
        this.box(x, 0.5, z, 1.14, 0.08, 0.84, 0.4, E, col, used ? 0.3 : 4);
        if (!used) { this.streak(x, 1, z, x, 9, z, 0.35, col, 0.5); this.glow(x, 1.2, z, 1.6, col, 0.4); }
        break;
      }
      case 'shrine': {
        const used = st.used, col = [1.0, 0.15, 0.25];
        this.box(x, 0.2, z, 1.3, 0.4, 1.3, 0, P, [0.13, 0.11, 0.12], 0, 1, CYL);
        this.box(x, 1.6, z, 0.5, 2.6, 0.5, t * (used ? 0 : 0.6), P, [0.1, 0.07, 0.08], 0, ARM, CONE);
        this.box(x, 3.3 + (used ? 0 : Math.sin(t * 2) * 0.12), z, 0.5, 0.7, 0.5, -t, E, col, used ? 0.4 : 7, 0, SPHERE);
        if (!used) { this.ring(x, z, 2.2, col, 1.1 + 0.4 * Math.sin(t * 3), 0.9, 0.04); this.glow(x, 3.3, z, 2.2, col, 0.45); }
        break;
      }
      case 'terminal': {
        const used = st.used, col = [0.45, 0.6, 1.0];
        this.box(x, 0.55, z, 0.7, 1.1, 0.45, 0, MAT.GLOSS, [0.08, 0.09, 0.12]);
        this.box(x, 1.2, z + 0.1, 0.8, 0.1, 0.5, 0, P, [0.12, 0.13, 0.16], 0, ARM, WEDGE);
        this.box(x, 1.85, z, 1.0, 0.62, 0.05, 0, MAT.HOLO, col, used ? 0.5 : 4, 0.3);
        if (!used) this.glow(x, 1.85, z, 1.5, col, 0.35);
        if (st.progress > 0 && !used) this.ring(x, z, 1.6, col, 2, 1 - st.progress, 0.0);
        break;
      }
      case 'broker': {
        const col = [1.0, 0.7, 0.2];
        this.box(x, 1.2, z - 1.4, 3.0, 2.4, 1.0, 0, P, [0.16, 0.12, 0.09], 0, 1);
        this.box(x, 2.55, z - 0.6, 3.4, 0.5, 1.4, Math.PI, P, [0.3, 0.1, 0.08], 0, FAB, WEDGE);
        this.box(x, 1.0, z - 0.75, 2.6, 0.12, 0.5, 0, P, [0.1, 0.08, 0.06], 0, ARM);
        this.box(x, 3.2, z - 1.4, 3.2, 0.6, 0.15, 0, MAT.SIGN, col, 5, 0.7);
        this.drawCivilian({ id: p.id, look: 13, x, z: z - 1.05, face: Math.PI / 2, animT: 0, moving: false, state: 'civ', isMimic: false, shimmer: 0 }, t, 0);
        this.glow(x, 2.2, z, 2.6, col, 0.25);
        break;
      }
      case 'extract': {
        // An exit whose condition is not met is a destination, not a way out: amber and thin.
        const open = !this.raidRef || exitInfo(this.raidRef, p).open;
        const col = open ? [0.2, 1.0, 0.45] : [1.0, 0.62, 0.15], pulse = open ? 1.2 + 0.5 * Math.sin(t * 2.5) : 0.7;
        this.ring(x, z, p.r, col, pulse, 0.93, open ? 0.05 : 0.0);
        if (open) this.ring(x, z, p.r * 0.5, col, 0.6, 0.9);
        this.streak(x, 0, z, x, 120, z, open ? 1.6 : 0.5, col, open ? 0.55 : 0.3);
        if (st.progress > 0) this.ring(x, z, p.r * 0.96, [0.6, 1, 0.7], 2.5, 1 - st.progress * 0.95, 0.0);
        break;
      }
      // Command Hub staff (hubworld.js): the figure turns to the operator who walks up, a lit
      // mark on the floor shows where to stand, and a small beacon turns over the station.
      case 'station': {
        const pl = this.raidRef && this.raidRef.player, dn = pl ? Math.hypot(pl.x - p.nx, pl.z - p.nz) : 99, near = dn < 6.5;
        const F = (this.npcFace ||= {}), want = near ? Math.atan2(pl.z - p.nz, pl.x - p.nx) : p.face;
        let cur = F[p.id] ?? p.face, d = want - cur;
        while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832;
        cur = F[p.id] = cur + d * 0.1;
        this.drawCivilian({ id: 500 + p.id, look: p.look, outfit: p.outfit, uniform: p.uniform, x: p.nx, z: p.nz, face: cur, animT: 0, moving: false, state: 'civ', isMimic: false, shimmer: 0 }, t, 0);
        const here = dn < 3.6;
        if (this.raidRef && this.raidRef.hubNext === p.station) this.streak(x, 0, z, x, 6, z, 0.45, [1.0, 0.76, 0.24], 0.5);
        this.ring(x, z, 0.85, p.col, here ? 1.6 : 0.8, 0.84, here ? 0.08 : 0.0);
        this.box(p.nx, 2.62 + Math.sin(t * 1.7 + p.id) * 0.06, p.nz, 0.2, 0.3, 0.2, t * 1.2 + p.id, E, p.col, here ? 5 : 2.4, 0, CONE);
        this.box(p.nx, 2.36 + Math.sin(t * 1.7 + p.id) * 0.06, p.nz, 0.2, 0.2, 0.2, t * 1.2 + p.id, E, p.col, here ? 5 : 2.4, 0, SPHERE);
        break;
      }
      case 'deploy': {
        const open = !(this.raidRef && this.raidRef.deployBlock), col = open ? [0.2, 1.0, 0.45] : [1.0, 0.62, 0.15];
        // The checklist's tier step is taken on the lift: it carries the same beacon a station does.
        if (this.raidRef && this.raidRef.hubNext === 'elevator') this.streak(x, 0, z, x, 6, z, 0.45, [1.0, 0.76, 0.24], 0.5);
        this.ring(x, z, p.r, col, open ? 1.2 + 0.5 * Math.sin(t * 2.5) : 0.7, 0.93, open ? 0.05 : 0.0);
        if (open) this.ring(x, z, p.r * 0.5, col, 0.6, 0.9);
        if (st.progress > 0) this.ring(x, z, p.r * 0.96, [0.6, 1, 0.7], 2.5, 1 - st.progress * 0.95, 0.0);
        break;
      }
      case 'nest': if (!st.used) this.ring(x, z, p.r, [1.0, 0.1, 0.55], 0.7 + 0.3 * Math.sin(t * 2), 0.96, 0.02); break;
      case 'boss': {
        const col = [1.0, 0.55, 0.15];
        if (!st.used) { this.ring(x, z, p.r, col, 1.4 + 0.5 * Math.sin(t * 3), 0.9, 0.06); this.streak(x, 0, z, x, 30, z, 0.8, col, 0.5); }
        if (st.progress > 0 && !st.used) this.ring(x, z, p.r * 0.9, [1, 0.8, 0.4], 2.5, 1 - st.progress, 0);
        break;
      }
      default: break;
    }
  }

  // A door in a shell's doorway: jambs and lintel, the leaf for its kind, and a state
  // light on both faces over a lit threshold, so the state reads from above and from
  // the shoulder. Leaves stay under the cut-away height; the lintel is cut with the wall.
  drawDoor(d, st, raid, t) {
    const ux = d.horiz ? 1 : 0, uz = d.horiz ? 0 : 1, yawU = d.horiz ? 0 : -Math.PI / 2, nx = d.nx, nz = d.nz;
    // a: metres along the wall from the doorway centre; o: metres out of the building.
    const put = (a, o, y, len, h, thick, mat, col, emis = 0, p0 = 0) => this.box(d.x + ux * a + nx * o, y, d.z + uz * a + nz * o, len, h, thick, yawU, mat, col, emis, p0);
    const s = st.state, since = st.openT >= 0 ? raid.time - st.openT : 0;
    const col = DOOR_COL[s === 'locked' && raid.keys.has(d.id) ? 'keyed' : s];
    const lamp = s === 'dead' ? (hash2(Math.floor(t * 9), d.id) > 0.35 ? 1 : 0.3) : 1;
    for (const a of [-1.56, 1.56]) put(a, 0, 1.25, 0.14, 2.5, 1.06, P, [0.07, 0.075, 0.085], 0, ARM);
    put(0, 0, 3.25, 3.26, 1.5, 0.98, P + 16, d.col || [0.2, 0.2, 0.21], 0, SUB.WALL);
    for (const o of [-1, 1]) {
      put(0, o * 0.53, 2.38, 0.34, 0.09, 0.05, E, col, 3.2 * lamp);
      put(0, o * 0.62, 0.02, 2.7, 0.025, 0.16, E, col, (s === 'open' ? 0.3 : 0.9) * lamp);
    }
    this.glow(d.x + nx * 0.7, 2.4, d.z + nz * 0.7, s === 'open' ? 0.6 : 1.0, col, 0.55 * lamp);
    if (d.kind === 'jammed') {
      // A roller shutter with one corner out of its track. Forcing lifts and rattles it;
      // once forced it rolls up into its box.
      const up = s === 'open' ? smoothstep(0, 1, clamp(since / 0.7, 0, 1)) : 0;
      const lift = s === 'jammed' ? st.progress * 0.35 : 0, shake = s === 'jammed' && st.progress > 0 ? Math.sin(t * 47) * 0.015 : 0;
      for (const side of [-1, 1]) {
        const b = lift + (side > 0 && s === 'jammed' ? 0.16 : 0) + up * 2.3, h = Math.max(0.1, 2.48 - b);
        put(side * 0.75 + shake, 0, b + h / 2, 1.5, h, 0.06, P, [0.24, 0.22, 0.19], 0, SUB.CORRUGATED);
        put(side * 0.75 + shake, 0, b + 0.05, 1.5, 0.1, 0.1, P, [0.12, 0.12, 0.13], 0, ARM);
      }
      put(0, 0, 2.62, 3.2, 0.32, 0.4, P, [0.12, 0.13, 0.14], 0, ARM);
      for (const a of [-1.5, 1.5]) put(a, 0, 1.25, 0.08, 2.5, 0.14, P, [0.1, 0.1, 0.11], 0, ARM);
    } else if (d.kind === 'dead') {
      // Lift doors that never part, taped off, with a rain-stained closure notice and a dead call button.
      for (const side of [-1, 1]) put(side * 0.745, 0, 1.24, 1.47, 2.48, 0.06, MAT.GLOSS, [0.4, 0.42, 0.45]);
      put(0, 0.035, 1.24, 0.03, 2.48, 0.02, P, [0.03, 0.03, 0.035]);
      for (const y of [0.95, 1.4]) put(0, 0.06, y, 2.9, 0.1, 0.03, P, [0.75, 0.55, 0.05], 0, SUB.HAZARD);
      // The notice: a printed sheet, a red-lettered banner (a board-shaped sign strip, so the
      // lettering keeps its proportions) over lines of type.
      put(-0.45, 0.075, 1.75, 0.42, 0.56, 0.012, P, [0.58, 0.56, 0.5]);
      put(-0.45, 0.083, 1.96, 0.36, 0.045, 0.006, MAT.SIGN, [1.0, 0.24, 0.16], 1.1, NOTICE_BOARD);
      for (let k = 0; k < 7; k++) { const len = k === 6 ? 0.12 : 0.22 + 0.12 * hash2(d.id, k); put(-0.45 - (0.34 - len) / 2, 0.083, 1.885 - k * 0.042, len, 0.013, 0.004, P, [0.07, 0.065, 0.06]); }
      put(-0.45, 0.088, 1.22, 0.3, 0.42, 0.01, P, [0.05, 0.045, 0.04]);
      put(1.9, 0.55, 1.3, 0.18, 0.32, 0.06, P, [0.2, 0.2, 0.22], 0, ARM);
      put(1.9, 0.59, 1.34, 0.06, 0.06, 0.02, E, col, 1.5 * lamp);
    } else {
      // A double service door hinged at the jambs; it swings into the building, faster when shoved.
      const k = s === 'open' ? smoothstep(0, 1, clamp(since / (st.by === 'enemy' ? 0.22 : 0.45), 0, 1)) : st.closeT !== undefined ? 1 - smoothstep(0, .32, raid.time-st.closeT) : 0, ang = k * 1.45;
      for (const side of [-1, 1]) {
        const la = -side * Math.cos(ang), lo = -Math.sin(ang);
        const dx = ux * la + nx * lo, dz = uz * la + nz * lo, yaw = Math.atan2(-dz, dx);
        const cx = d.x + ux * (side * 1.48 + la * 0.73) + nx * lo * 0.73, cz = d.z + uz * (side * 1.48 + la * 0.73) + nz * lo * 0.73;
        this.box(cx, 1.25, cz, 1.46, 2.5, 0.07, yaw, P, [0.16, 0.18, 0.21], 0, ARM);
        this.box(cx + dx * 0.25, 1.02, cz + dz * 0.25, 0.9, 0.06, 0.13, yaw, P, [0.4, 0.42, 0.44], 0, ARM);
        this.box(cx - dx * 0.15, 1.75, cz - dz * 0.15, 0.32, 0.55, 0.08, yaw, MAT.GLOSS, [0.03, 0.05, 0.07]);
      }
      if (s === 'locked') {
        // A chain through both push bars and a padlock on the street side.
        for (const o of [-0.08, 0.08]) for (const y of [0.96, 1.08]) put(0, o, y, 0.7, 0.05, 0.04, P, [0.34, 0.35, 0.37], 0, ARM);
        put(0, 0.1, 0.84, 0.13, 0.16, 0.07, MAT.GLOSS, [0.62, 0.46, 0.14]);
      }
    }
  }

  // A breakable window in an upper wall (doc 32): a frame round the opening the static wall
  // leaves, whole glass until it is broken; then jagged teeth in the frame and an amber sill,
  // because the cell is now a one-way drop. Absolute heights: win.y is the sill's floor.
  drawWindow(win, st, t) {
    const ax = win.horiz ? 1 : 0, az = win.horiz ? 0 : 1, yaw = win.horiz ? 0 : -Math.PI / 2, y0 = win.y, H = 2.9, frame = [0.12, 0.125, 0.135];
    const put = (a, o, y, len, h, thick, mat, col, emis = 0, p0 = 0, rot = 0) => this.box(win.x + ax * a + win.nx * o, y, win.z + az * a + win.nz * o, len, h, thick, yaw + rot, mat, col, emis, p0);
    put(0, 0, y0 + 0.04, 1.02, 0.08, 1.02, P, frame, 0, ARM);
    put(0, 0, y0 + H - 0.04, 1.02, 0.08, 1.02, P, frame, 0, ARM);
    for (const s of [-0.48, 0.48]) put(s, 0, y0 + H / 2, 0.06, H, 1.02, P, frame, 0, ARM);
    if (!st.broken) {
      // Amber rescue tabs on both faces identify frangible glass before it breaks.
      for (const o of [-0.44, 0.46]) put(0, o, y0 + 1.02, 0.62, 0.12, 0.04, E, [1, 0.59, 0.16], 2);
      put(0, 0.42, y0 + H / 2, 0.9, H - 0.12, 0.03, MAT.GLOSS, [0.07, 0.11, 0.15], 0.1 + 0.05 * Math.sin(t * 0.7 + win.id));
      put(0, 0.44, y0 + H / 2, 0.04, H - 0.12, 0.05, P, frame, 0, ARM);
      put(0, 0.44, y0 + 1.2, 0.9, 0.04, 0.05, P, frame, 0, ARM);
      return;
    }
    // Teeth of glass left in the frame, and the amber edge of the drop.
    for (let k = 0; k < 7; k++) {
      const a = -0.4 + 0.8 * hash2(win.id, k), top = k % 2 === 0, len = 0.12 + 0.3 * hash2(k, win.id + 3);
      put(a, 0.42, top ? y0 + H - 0.1 - len / 2 : y0 + 0.1 + len / 2, 0.14, len, 0.03, MAT.GLOSS, [0.1, 0.14, 0.18], 0.15, 0, (hash2(win.id + 7, k) - 0.5) * 0.6);
    }
    put(0, 0.36, y0 + 0.1, 0.9, 0.03, 0.22, E, [1.0, 0.52, 0.12], 2.6 + 0.6 * Math.sin(t * 4));
  }

  // Carry the spacing across corners, including short stair treads; every chevron
  // takes its height from the local floor. A parked route stays on the map only.
  drawRoute(raid, t) {
    const r = raid.route?.result, p = raid.player;
    if (!r || r.arrived || r.parked || p.dead || p.hidden) return;
    const a = routeAhead(r, p.x, p.z);
    if (!a) return;
    const col = r.ok ? ROUTE_COL : ROUTE_STOP;
    let x = a.x0, z = a.z0, walked = 0, at = 1.4;
    for (let i = a.index + 1; i < r.path.length && walked < 26; i++) {
      const end = r.path[i], dx = end.x - x, dz = end.z - z, len = Math.hypot(dx, dz);
      if (!len) continue;
      const ux = dx / len, uz = dz / len;
      for (; at <= Math.min(walked + len, 26); at += 1.8) {
        const s = at - walked;
        this.chevron(x + ux * s, z + uz * s, ux, uz, col, 0.7 + 1.3 * Math.max(0, Math.sin(t * 4 - at * 0.6)));
      }
      x = end.x; z = end.z; walked += len;
      if (i !== r.path.length - 1 || walked > 26) continue;
      this.by = this.gy(x, z) + ROUTE_LIFT;
      if (r.blocked) {
        this.box(x, 0.035, z, 1.3, 0.025, 0.22, Math.atan2(-ux, -uz), E, ROUTE_STOP, 3.2);
        this.glow(x, 0.6, z, 1.4, ROUTE_STOP, 0.45 + 0.2 * Math.sin(t * 6));
      } else if (r.target.kind !== 'lead') this.ring(x, z, 1.1, col, 1.0 + 0.4 * Math.sin(t * 3), 0.85, 0.05);
    }
    this.by = 0;
  }
  // One ground chevron with its tip at (x, z), pointing along (ux, uz), on the floor there.
  chevron(x, z, ux, uz, col, k) {
    this.by = this.gy(x, z) + ROUTE_LIFT;
    for (const s of [-0.65, 0.65]) {
      const c = Math.cos(s), sn = Math.sin(s), ax = -ux * c + uz * sn, az = -uz * c - ux * sn;
      this.box(x + ax * 0.36, 0.035, z + az * 0.36, 0.74, 0.02, 0.15, Math.atan2(-az, ax), E, col, k);
    }
  }

  // ---- frame build ----
  // The city going about its night: a train on the viaduct, patrol drones with
  // searchlights, aircraft, steam from the vents, shafts under the lamps and rain
  // splashing on the ground. Stateless: everything is a function of time.
  drawAmbience(w, t, fx, fz, streaks) {
    const S = w.size, net = w.net, n = w.n, rainK = this.opts.rain * this.look.rain;
    if(this.weatherWorld!==w) { this.weatherWorld=w; this.coldDock=w.places?.find(p=>p.kind==='cold' && p.upper); }
    if(this.coldDock && Math.hypot(fx-this.coldDock.x,fz-this.coldDock.z)<80) coldStore(this,this.coldDock,FX);
    if (net) {
      const period = 52, run = 30, k = Math.floor(t / period), ph = (t - k * period) / run;
      if (ph < 1) {
        const dir = k % 2 ? -1 : 1, cars = 4, CL = 19, span = S + 240 + cars * CL, z = net.railZ;
        const head = dir > 0 ? -120 + ph * span : S + 120 - ph * span;
        const stripe = k % 3 === 0 ? [0.5, 0.1, 0.08] : k % 3 === 1 ? [0.06, 0.26, 0.4] : [0.42, 0.34, 0.06];
        for (let i = 0; i < cars; i++) {
          const x = head - dir * (i * CL + CL / 2);
          if (x < -160 || x > S + 160) continue;
          this.box(x, 11.95, z, CL - 0.6, 2.9, 2.9, 0, MAT.GLOSS + 16, [0.4, 0.42, 0.45]);
          this.box(x, 12.45, z, CL - 2.4, 0.85, 2.96, 0, E + 16, [1.0, 0.9, 0.7], 1.5);
          this.box(x, 11.15, z, CL - 0.58, 0.32, 2.94, 0, P + 16, stripe, 0, ARM);
          this.box(x, 10.42, z, CL - 5, 0.5, 2.2, 0, P + 16, [0.05, 0.05, 0.06], 0, ARM);
          this.box(x, 13.52, z, CL - 4, 0.24, 1.5, 0, P + 16, [0.2, 0.21, 0.22], 0, ARM);
          for (const d of [-CL * 0.3, 0, CL * 0.3]) this.box(x + d, 11.6, z, 1.3, 2.0, 2.98, 0, P + 16, [0.2, 0.21, 0.23], 0, ARM);
        }
        for (const o of [-0.9, 0.9]) { this.glow(head, 11.3, z + o, 1.5, [1.0, 0.95, 0.8], 2.2); this.glow(head - dir * cars * CL, 11.3, z + o, 1.0, [1.0, 0.1, 0.08], 2.0); }
        // The pantograph arcs on the wire now and then.
        if (hash2(Math.floor(t * 18), 7) > 0.78) { const sx = head - dir * CL * 1.5; this.glow(sx, 14.6, z + 1.7, 1.6, [0.6, 0.8, 1.0], 4); this.extra.push([sx, 13, z, 26, 0.5, 0.7, 1.0, 1.6]); }
        const mid = clamp(fx, Math.min(head, head - dir * cars * CL), Math.max(head, head - dir * cars * CL));
        if (Math.abs(mid - fx) < 90 && Math.abs(z - fz) < 90) this.extra.push([mid, 9.5, z, 30, 1.0, 0.85, 0.6, 1.3]);
      }
    }
    // Patrol drones: a slow orbit, navigation lights and a searchlight sweeping the streets.
    for (let i = 0; i < (this.look.traffic ? 4 : 0); i++) {
      const cx = S * (0.22 + 0.56 * hash2(i, 31)), cz = S * (0.22 + 0.56 * hash2(i, 32)), rad = 34 + 60 * hash2(i, 33), sp = (0.1 + 0.08 * hash2(i, 34)) * (i % 2 ? -1 : 1);
      const a = t * sp + i * 1.7, x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad, y = 21 + 12 * hash2(i, 35) + Math.sin(t * 0.7 + i) * 0.8;
      if (Math.abs(x - fx) > 170 || Math.abs(z - fz) > 170) continue;
      const yaw = -a - (sp > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI / 2;
      this.box(x, y, z, 1.0, 0.24, 0.7, yaw, P + 16, [0.07, 0.075, 0.085], 0, ARM);
      for (let q = 0; q < 4; q++) { const an = q * 1.571 + 0.785 - yaw; this.box(x + Math.cos(an) * 0.75, y + 0.12, z + Math.sin(an) * 0.75, 0.62, 0.02, 0.62, t * 40, P + 16, [0.2, 0.21, 0.23], 0, 0, CYL); }
      if ((t * 1.3 + i * 0.37) % 1 < 0.5) this.glow(x, y + 0.2, z, 0.5, [1.0, 0.1, 0.08], 3);
      if ((t * 0.9 + i * 0.6) % 1 < 0.08) this.glow(x, y - 0.1, z, 1.2, [1.0, 1.0, 1.0], 4);
      // The beam points ahead of the drone and wanders.
      const gx = x - Math.sin(a) * Math.sign(sp) * 10 + Math.sin(t * 0.5 + i * 2) * 6, gz = z + Math.cos(a) * Math.sign(sp) * 10 + Math.cos(t * 0.37 + i) * 6;
      const gY = this.gy(gx, gz);
      this.streak(x, y - 0.15, z, gx, 0.2 + gY, gz, 2.4, [0.5, 0.7, 1.0], 0.05);
      this.streak(x, y - 0.15, z, gx, 0.2 + gY, gz, 0.7, [0.6, 0.8, 1.0], 0.08);
      this.ring(gx, gz, 3.4, [0.5, 0.7, 1.0], 0.22, 0.0, 0.55, 0, 0, 0.07 + gY);
      if (Math.abs(gx - fx) < 70 && Math.abs(gz - fz) < 70 && this.extra.length < 4) this.extra.push([gx, 3.5, gz, 11, 0.55, 0.75, 1.0, 1.5]);
    }
    // Aircraft high over the city.
    for (let i = 0; i < (this.look.traffic ? 2 : 0); i++) {
      const x = ((t * (9 + i * 4) + i * 420) % (S + 800)) - 400, z = S * (0.2 + 0.6 * i) + x * (i ? -0.3 : 0.2);
      this.glow(x, 150 + i * 40, z, 2.5, [1, 1, 1], (t * 1.1 + i * 0.5) % 1 < 0.12 ? 5 : 0.6);
      this.glow(x - 3, 150 + i * 40, z, 1.8, [1.0, 0.1, 0.08], 1.5);
    }
    const bx0 = clamp(Math.floor(fx / 100), 0, n - 1), bz0 = clamp(Math.floor(fz / 100), 0, n - 1);
    let shafts = 0, socketBudget = 24;
    const strikeLamps = [];
    for (let bz = Math.max(0, bz0 - 1); bz <= Math.min(n - 1, bz0 + 1); bz++) {
      for (let bx = Math.max(0, bx0 - 1); bx <= Math.min(n - 1, bx0 + 1); bx++) {
        const B = w.blocks[bz * n + bx];
        if (socketBudget && (B.sparks || B.drips || B.embers)) socketBudget = drawSockets(this,B,fx,fz,t,socketBudget);
        // Steam rolling off vents, stalls and exhaust stacks.
        for (let vi = 0; vi < B.vents.length; vi++) {
          const v = B.vents[vi], dx = v.x - fx, dz = v.z - fz;
          if (dx * dx + dz * dz > 42 * 42) continue;
          const y0 = (v.y || 0.1) + this.gy(v.x, v.z), seed = v.x * 7.3 + v.z * 3.1;
          for (let q = 0; q < 5; q++) {
            const f = (t * 0.42 + q / 5 + seed) % 1, lift = f * (2.6 + (seed % 1.3));
            this.glow(v.x + Math.sin(seed + f * 4 + q) * 0.5 * f + f * 0.6, y0 + lift, v.z + Math.cos(seed * 1.3 + f * 3) * 0.4 * f, 0.5 + f * 1.5, [0.075, 0.08, 0.09], Math.sin(f * Math.PI) * 0.75);
          }
        }
        // A shaft of lit rain under each street lamp.
        for (const L of B.lights) {
          if (L[3] !== 25 || shafts >= 26) continue;
          const dx = L[0] - fx, dz = L[2] - fz;
          if (dx * dx + dz * dz > 60 * 60) continue;
          // An unlit lamp has no shaft and no glow; a striking one stutters with its pool (lamps.js).
          const ls = lampState(L, this.lampClock, this.opts.steady, false, this.shaftScratch);
          if (ls[3] <= 0.01) continue;
          shafts++;
          if (dx*dx+dz*dz < 45*45) strikeLamps.push([L,ls[0],ls[1],ls[2],ls[3]]);
          // Seen from above a shaft is just a haze over the road, so it is kept faint there.
          const sk = (this.cam.shoulder ? 1 : 0.3) * ls[3], col = [ls[0], ls[1], ls[2]];
          this.streak(L[0], L[1] + 0.3, L[2], L[0], 0.15 + this.gy(L[0], L[2]), L[2], 3.0, col, 0.028 * sk * streaks * (0.5 + 0.5 * rainK));
          this.glow(L[0], L[1] + 0.35, L[2], 1.5, col, 0.9 * sk);
        }
      }
    }
    // Rain striking the ground around the operator.
    const drops = Math.floor(90 * rainK), span = 30, cover = drops > 0 ? coverOf(w) : null;
    for (let i = 0; i < drops; i++) {
      const rate = 1.5 + hash2(i, 13), ph = t * rate + hash2(i, 14) * 9, cyc = Math.floor(ph), f = ph - cyc;
      const hx = (hash2(i, 11) * span + hash2(i, cyc % 89) * 9) % span, hz = (hash2(i, 12) * span + hash2(cyc % 83, i) * 9) % span;
      const x = hx + span * Math.round((fx - hx) / span), z = hz + span * Math.round((fz - hz) / span);
      if (f >= .60) continue;
      const ground = this.gy(x,z), seed = hash2(i,cyc,29);
      const y = strikeHeight(cover,x,z,ground,seed < .60);
      if (y === null || (y === ground && w.cell(x,z) === 1)) continue;
      const near = (x-this.cam.ex)**2+(y-this.cam.ey)**2+(z-this.cam.ez)**2 < 81;
      // Puddle rings live in the shader. Sparse, differently sized CPU rings
      // are enough to describe a strike on the remaining damp pavement.
      const ring = y !== ground || w.surf(x,z)===SURF.WATER || hash2(i,cyc,31)<.17;
      if (!near && !ring) continue;
      let tint = [.38,.48,.63], best = 0;
      for (const [lamp,r,g,b,level] of strikeLamps) {
        const d2 = (x-lamp[0])**2 + (y-lamp[1])**2 + (z-lamp[2])**2;
        const weight = level * Math.max(0,1-d2/(lamp[3]*lamp[3]));
        if (weight > best) { best=weight; tint=[.38+(r-.38)*weight,.48+(g-.48)*weight,.63+(b-.63)*weight]; }
      }
      drawRainImpact(this,x,y,z,f,hash2(i,cyc,37)*Math.PI*2,.6+.6*hash2(i,cyc,41),tint,near,ring);
    }
  }

  // How far a container's opening has run: timed here, from the first frame it is open.
  openK(id, opened) {
    if (!opened) { this.openAt.delete(id); return 0; }
    let t0 = this.openAt.get(id);
    if (t0 === undefined) this.openAt.set(id, t0 = this.time);
    return clamp((this.time - t0) / 0.55, 0, 1);
  }

  bindRaid(raid) {
    if (this.animRaid === raid) return;
    this.followCar = null;
    this.animRaid = raid;
    this.stormAt = null;
    this.clearDistrictEffects();
    this.fx.raid = raid;
    this.world = raid.world;
    this.eyeCut = true;
  }

  drawRaid(raid, input, dt, aspect, allowRecoil) {
    this.bindRaid(raid);
    this.railContact.advance(dt, allowRecoil);
    this.r.render(this.build(raid, input, dt, aspect));
  }

  build(raid, input, dt, aspect, stormTime = raid.time) {
    this.people?.counts.fill(0);
    this.coverage.length = 0; this.counts.fill(0); this.ns = 0; this.nx = 0;
    this.time += dt;
    this.bindRaid(raid);
    this.raidRef = raid;
    this.advanceHits(dt);
    this.recoil = Math.max(0, this.recoil - dt * 9);
    const t = this.time, w = raid.world, p = raid.player, c = this.cam;
    this.world = w; this.by = 0;
    this.updateCamera(raid, input, dt, aspect);
    // The night the frame is drawn at: raid.nl, or a scripted outdoor world's own (render/look.js).
    const look = this.look = sceneLook(w, raid.nl, this.look), fx = this.px, fz = this.pz, nl = look.nl, H = w.hasHeight;
    // Height (doc 64 Package 8): each thing below is drawn over the floor it stands on.
    const pY = H ? this.sfy(p.x, p.z, p.fy) : 0, onFloor = (x, z) => { this.by = H ? this.gy(x, z) : 0; };

    drawCars(this, raid);
    if (p.air?.reeled) {
      const a = p.air;
      this.streak(a.hookX, a.ground + a.m + 0.18, a.hookZ, p.x, pY + 1.25, p.z, 0.055, [0.85, 0.59, 0.31], 0.65);
    }
    this.by = pY;
    if(p.dash && (p.classId==='toxic' || (p.classId==='blade' && p.dash.onStep))) {
      if(this.wakeDash!==p.dash) { this.wakeDash=p.dash; this.wakeX=p.x; this.wakeZ=p.z; }
      this.travelWake(p,this.wakeX,this.wakeZ,CLASSES[p.classId].color);
    }
    drawOperatorCast(this,raid,p,CLASSES[p.classId].color,t);
    const storm = shearwakePose(p, raid.time);
    if (storm) drawShearwake(this, p, storm, CLASSES[p.classId].color);
    if (this.scoreView) for (const cast of this.scoreView.casts) drawScore(this,cast);
    if (!raid.driving) this.drawPlayer(raid, t, input, storm);
    // Enemies in view get full models; the horde beyond it is skipped.
    const view = c.shoulder ? 110 : 62, view2 = view * view;
    const bosses = raid.practice?.bosses || (raid.boss ? [raid.boss] : []);
    this.player = p;   // creatures that circle keep their heads on the operator
    for (const e of raid.enemies) {
      if (e.dead) continue;
      const d2 = (e.x - fx) * (e.x - fx) + (e.z - fz) * (e.z - fz);
      if (d2 > view2) continue;
      // A body aloft is drawn at its height; a flier draws its own height over its shadow.
      this.by = e.ay !== undefined && !e.flier ? e.ay : H ? this.sfy(e.x, e.z, e.fy) : 0;
      const squat = this.scoreView?.poses.get(e)?.animation || 0;
      // Scale the posed model only. Its attack tells read the real windup timer,
      // including zero after release; a recovery key must not re-arm that tell.
      this.drawEnemy(squat ? { ...e, scale:(e.scale||1)*(1-.10*squat) } : e, t);
      drawEnemyCast(this,e,t);
      const rush = e.encounter?.e === e ? e.encounter.rush : null;
      const lane = e.mode === 'charge' ? e.lane : rush?.t > rush?.lead ? rush.lane : null;
      if(lane) this.travelWake(e,lane.x,lane.z,[1,.40,.16]);
      if (e.broodLink && !e.broodLink.dead) this.wseg(e.x, 1.1, e.z, e.broodLink.x, 0.9, e.broodLink.z, 0.055, E, [0.95, 0.7, 0.32], 1.6, FAB, CYL);
    }
    this.by = 0;
    for (const B of bosses) drawEncounterCast(this, B, t);
    // The freshly dead: they buckle, topple and sink.
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.t += dt;
      if (g.t >= g.life) { this.ghosts.splice(i, 1); continue; }
      const floor = g.e.fy;
      // Toppling changes the pose; elapsed time under gravity changes the altitude.
      if (g.releaseY !== undefined) g.e.ay = Math.max(floor, g.releaseY - fallDistance(g.t, FALL_KIT.gravity));
      this.by = g.e.flier ? floor : g.e.ay ?? floor;
      this.drawEnemy(g.e, t, smoothstep(0, 1, Math.min(1, g.t / Math.min(0.55, g.life * 0.6))) * (1 + Math.max(0, g.t - g.life * 0.6) * 0.8), g.side, true);
    }
    const cc = CLASSES[p.classId].color;
    const preview = !input.hideAim && input.skillPreview;
    if (!input.hideAim && !preview && input.seekCue?.shape) {
      const shape=input.seekCue.shape;
      onFloor(shape.x,shape.z);
      drawSkillRange(this, 'player', shape);
    }
    if (preview?.shape) {
      this.by = pY;
      drawSkillRange(this, 'player', preview.ring, .65, true);
      const shape = preview.shape;
      if (preview.family === 'ground' || preview.family === 'pick' && !shape.half) onFloor(shape.x,shape.z);
      drawSkillRange(this, preview.empty ? 'enemy' : 'player', shape,
        preview.family === 'direction' && !preview.lit ? .55 : 1, preview.dashed);
    }
    if (!input.hideAim && p.classId === 'summoner' && raid.mode !== 'hub' && raid.skillBuild && Number.isFinite(input.aimX + input.aimZ)) {
      const site = sentrySite(raid,input), wing = activeWing(raid);
      if (!preview && site) {
        onFloor(site.x,site.z);
        drawSkillRange(this, 'player', { x: site.x, z: site.z, r: 0.65 });
        this.reachRing(site.x,site.z,.65,cc,1.6);
        if (site.outgoing) { const g=site.outgoing; onFloor(g.x,g.z); this.ring(g.x,g.z,1.4,[1,0.42,0.17],2.8,0.8); }
      }
      if (!preview) {
        const { x, z, paid, radius } = grenadePreview(raid,input);
        onFloor(x,z);
        drawSkillRange(this, 'player', { x, z, r: radius }, paid ? 1 : 0.65, !paid);
        this.reachRing(x,z,radius,cc,paid?1.8:1.2,!paid);
      }
      if (wing) {
        onFloor(wing.x,wing.z);
        for (let i=0;i<wing.k.count;i++) {
          const b=aircraft(wing,i,raid.time); this.begin(b.x,b.z,b.face);
          this.blob(0,6,0,0.4,0.24,1.3,P,[0.21,0.26,0.3],0,ARM,SPHERE);
          this.blob(0,6,0,1.5,0.09,0.35,P,[0.38,0.42,0.44],0,ARM,BOX);
          this.blob(0,6,-0.8,0.13,0.12,0.2,E,cc,4);
        }
      }
      for (const b of raid.bombs || []) {
        const f=clamp((raid.time-b.start)/(b.end-b.start),0,1); this.by=0;
        this.box(lerp(b.origin.x,b.x,f),lerp(b.fy+6,this.gy(b.x,b.z)+0.1,f*f),lerp(b.origin.z,b.z,f),0.25,0.5,0.25,0,E,cc,4,0,SPHERE);
        onFloor(b.x,b.z);
        drawSkillRange(this, 'player', { x: b.x, z: b.z, r: b.k.radius });
        this.ring(b.x,b.z,b.k.radius,cc,2,0.95);
      }
    }
    drawProcs(this);
    for (const s of raid.summons) {
      this.by = H ? s.fy ?? this.gy(s.x, s.z) : 0;
      if (s.kind === 'double') {
        drawSeamDouble(this, s, cc, t);
        if (s.link) this.streak(s.x, 0.22, s.z, s.link.x, 0.22, s.link.z, 0.06, cc, 2.6);
      } else if (s.kind === 'sentry') {
        drawPostCast(this,s,cc,t);
        for (let k = 0; k < 3; k++) { const an = k * 2.094; this.wseg(s.x, 0.6, s.z, s.x + Math.cos(an) * 0.55, 0, s.z + Math.sin(an) * 0.55, 0.04, P, [0.12, 0.13, 0.15], 0, ARM, CAPSULE, 0.02); }
        this.box(s.x, 0.75, s.z, 0.36, 0.34, 0.36, 0, P, [0.14, 0.15, 0.18], 0, ARM, CYL);
        this.begin(s.x, s.z, s.face, 0, -(s.elevation || 0), 0, 1.05);
        this.blob(0, 1.05, 0.05, 0.3, 0.26, 0.5, P, [0.12, 0.13, 0.16], 0, ARM, BOX);
        this.seg(0, 1.05, 0.25, 0, 1.05, 0.85, 0.04, P, [0.06, 0.06, 0.07], 0, ARM, CYL);
        this.blob(0, 1.2, 0, 0.1, 0.06, 0.1, E, cc, 6 + (s.buffT > 0 ? 6 : 0));
        this.ring(s.x, s.z, 0.9, cc, 0.9, 0.8, 0.04);

      }
    }
    const n = w.n, bx0 = clamp(Math.floor(fx / 100), 0, n - 1), bz0 = clamp(Math.floor(fz / 100), 0, n - 1);
    for (let bz = Math.max(0, bz0 - 1); bz <= Math.min(n - 1, bz0 + 1); bz++) {
      for (let bx = Math.max(0, bx0 - 1); bx <= Math.min(n - 1, bx0 + 1); bx++) {
        const blk = w.blocks[bz * n + bx];
        for (const k of blk.containers) if (Math.abs(k.x - fx) < 80 && Math.abs(k.z - fz) < 80) { onFloor(k.x, k.z); this.drawContainer(k, raid.cont[k.id], t, this.openK(k.id, raid.cont[k.id].opened)); }
        if (raid.doors) for (const d of blk.doors) if (Math.abs(d.x - fx) < 75 && Math.abs(d.z - fz) < 75) { onFloor(d.x - d.nx * 0.5, d.z - d.nz * 0.5); this.drawDoor(d, raid.doors[d.id], raid, t); }
        for (const poi of blk.pois) {
          if (poi.type === 'extract') continue;
          if (raid.chapter && poi.type !== 'lift' && poi.type !== 'nest') continue;
          onFloor(poi.x, poi.z);
          const st = raid.poi[poi.id];
          if (poi.lobes) this.drawNestMass(poi, st, raid.chapter);
          if (!raid.chapter || poi.type !== 'nest' || st.active) this.drawPoi(poi, st, t);
        }
      }
    }
    if (raid.chapter) this.drawChapter(raid, onFloor, t);
    if (w.prologueData) { drawGroundMarks(this, raid, t); drawSetPieces(this, raid, t); }   // PR-F3 (render/prologue-marks.js), PR-F4 (render/prologue-props.js)
    for (const e of w.extractions) { if (!e) continue; const st = raid.poi[e.id]; if (!raid.chapter && st.known && Math.hypot(e.x - fx, e.z - fz) < 900) { onFloor(e.x, e.z); this.drawPoi(e, st, t); } }
    if (!raid.cars) for (const st of raid.cabins || []) {
      const v=st.v, d2=(v.x-fx)**2+(v.z-fz)**2;
      if (d2>115**2) continue;
      onFloor(v.x,v.z); drawCabinDoor(this,v,parkedDoorFrame(raid,st),d2<42**2);
    }
    this.drawJobs(raid, t, dt, onFloor);
    this.drawEvents(raid, t, onFloor);
    this.drawOrders(raid, t, onFloor);
    if (w.hubData) for (const n of w.hubData.staff) this.drawCivilian({ ...n, animT: 0, moving: false, state: 'civ', isMimic: false, shimmer: 0 }, t, 0);
    this.by = 0;
    // Smooth ramps laid over the stepped treads (ramps.js).
    if (w.hasHeight) for (const sl of rampSlabs(w)) if (Math.abs(sl[0] - fx) < 95 && Math.abs(sl[2] - fz) < 95) { const q = sl[3]; this.emit(BOX, sl[0], sl[1], sl[2], sl[4], RAMP_SLAB.sy, sl[5], q[0], q[1], q[2], q[3], RAMP_SLAB.mat, RAMP_SLAB.col, 0, RAMP_SLAB.sub); }
    // A window set wholly above the cut-away goes with the wall round it, not left floating.
    const cutWin = (win) => this.cam.cut > 3 && win.y > this.py + 2.6 && Math.hypot(win.x - this.px, win.z - this.pz) < this.cam.cut * 0.8;
    if (raid.windows) (w.windows || []).forEach((win, i) => { if (Math.abs(win.x - fx) < 80 && Math.abs(win.z - fz) < 80 && !cutWin(win)) this.drawWindow(win, raid.windows[i], t); });
    for (const k of raid.pickups) {
      if (Math.abs(k.x - fx) > 70 || Math.abs(k.z - fz) > 70) continue;
      this.by = H ? k.fy ?? this.gy(k.x, k.z) : 0;
      this.drawPickup(k, t);
    }
    // Plate fragments: flat steel shards lying on the floor with a hot pink edge and a ring that
    // shrinks as they time out. Loot floats, spins and casts a beam; a fragment never does.
    for (const f of raid.fragments) {
      this.by = H ? f.fy ?? this.gy(f.x, f.z) : 0;
      const life = clamp(f.t / f.life, 0, 1), pulse = f.t < 1.5 ? 0.55 + 0.45 * Math.sin(t * 14) : 1;
      // A torn piece of plate lying flat: two jagged slabs and a chip, splayed the way it flew,
      // with its hot torn edge leading. (Boxes yaw by -angle to lie along a world direction.)
      const ux = Math.cos(f.face), uz = Math.sin(f.face), vx = -uz, vz = ux, yaw = -f.face;
      this.box(f.x, 0.03, f.z, 0.66, 0.05, 0.34, yaw + 0.18, P, [0.3, 0.32, 0.36], 0, ARM);
      this.box(f.x - ux * 0.1 + vx * 0.17, 0.045, f.z - uz * 0.1 + vz * 0.17, 0.4, 0.045, 0.2, yaw - 0.55, P, [0.2, 0.21, 0.24], 0, ARM);
      this.box(f.x + ux * 0.28 - vx * 0.2, 0.025, f.z + uz * 0.28 - vz * 0.2, 0.16, 0.04, 0.1, yaw + 1.1, P, [0.26, 0.27, 0.3], 0, ARM);
      this.box(f.x + ux * 0.32 + vx * 0.06, 0.06, f.z + uz * 0.32 + vz * 0.06, 0.07, 0.03, 0.34, yaw + 0.18, E, FRAGMENT_COL, 6 * pulse);
      this.bonusPicture('blade_fragment', f, 0.48, 0.44);
      // Countdown: an arc that shrinks toward the leading edge over a faint full track.
      this.ring(f.x, f.z, 0.85, FRAGMENT_COL, 0.12, 0.92, 0, 0, 0);
      this.ring(f.x, f.z, 0.85, FRAGMENT_COL, 0.95 * pulse, 0.8, 0, Math.max(0.05, Math.PI * life), f.face);
    }
    this.by = 0;
    if (raid.markers) for (const m of raid.markers) { onFloor(m.x, m.z); this.ring(m.x, m.z, m.r || 2, m.col || [0.3, 0.9, 1], 1.4 + 0.5 * Math.sin(t * 4), 0.88, 0.05); this.streak(m.x, 0, m.z, m.x, 8, m.z, 0.4, m.col || [0.3, 0.9, 1], 0.5); }
    this.by = 0;
    this.drawRoute(raid, t);

    for (const e of raid.enemies) {
      if (e.dead) continue;
      const eY = H ? this.sfy(e.x, e.z, e.fy) : 0;
      this.by = eY;
      if (e.stamp) {
        onFloor(e.stamp.x, e.stamp.z);
        drawSkillRange(this, 'enemy', { x: e.stamp.x, z: e.stamp.z, r: LURK.stamp });
        this.ring(e.stamp.x, e.stamp.z, LURK.stamp, [0.95, 0.65, 0.22], 1.4, 0.97);
        this.by = eY;
      }
      if (e.caller && !e.caller.dead && !e.caller.taken && e.caller.state !== 'flee' && e.state === 'civ') {
        this.by = 0; this.streak(e.x, 0.9 + eY, e.z, e.caller.x, 1.3 + (e.caller.fy || 0), e.caller.z, 0.055, [0.68, 0.45, 0.82], 0.75); this.by = eY;
      }
      if (e.outlineT > 0 && e.isMimic) {
        // In view, keep the hands and coat readable. The through-wall silhouette is
        // still drawn if either the operator or the camera has an obstructed view.
        if (HUMAN.has(e.state) && w.hasLos(p.x, p.z, e.x, e.z, pY + 1.4, eY + 1.3) && w.hasLos(c.ex, c.ez, e.x, e.z, c.ey, eY + 1.3)) {
          this.ring(e.x, e.z, 0.75, [0.94, 0.35, 0.64], 0.7, 0.94);
        } else this.drawEnemyXray(e);
      }
      // A radio Order: an inverted amber cone over the target and a lock ring at its feet.
      if (e.st.orderT > 0) {
        const top = (e.ay !== undefined ? e.ay - eY : 0) + (BODY_TOP[e.kind] || 2.4) * (e.scale || 1) + 0.35 + Math.sin(t * 6) * 0.08;
        this.emit(CONE, e.x, top, e.z, 0.34, 0.42, 0.34, 1, 0, 0, 0, E, ORDER_COL, 6);
        this.ring(e.x, e.z, e.r * 1.6 + 0.35, ORDER_COL, 1.3 + 0.4 * Math.sin(t * 8), 0.86, 0.06);
      }
      // A Shrike's shadow also carries a faint rim, so it reads on a dark street at night.
      if (e.flier && e.mode !== 'grounded') {
        const sh = this.shrikeShadow(e), gY = H ? this.gy(e.x, e.z) : 0;
        this.by = 0;
        this.ring(e.x, e.z, sh.r * 0.85, MIMIC_COL[e.kind], 0.25 + sh.warn * 1.6, 0.86, sh.warn * 0.08, 0, 0, gY + 0.06);
      }
      // Lines between two bodies run between their own heights.
      this.by = 0;
      if (e.linkT > 0 && e.isMimic && e.state !== 'hunt') this.streak(p.x, 1.3 + pY, p.z, e.x, 1.3 + eY, e.z, 0.05, [1, 0.15, 0.6], 0.5 + e.aware);
      // A charging Mote shows its beam line before it fires.
      if (e.kind === 'mote' && e.windupT > 0 && e.aimX !== undefined) this.streak(e.x, 2.3 + eY, e.z, e.aimX, 1.2 + this.gy(e.aimX, e.aimZ), e.aimZ, 0.05 + 0.1 * (1 - e.windupT / e.windupMax), [0.4, 0.9, 1], 1.5);
    }

    // Draw lasting floor marks before the clouds and glows above them.
    this.by = 0; this.fieldFx.drawMarks(this,dt);
    // -- sprites --
    for (const pr of raid.projectiles) {
      const col = pr.col;
      if (pr.kind === 'bullet') {
        const l = Math.hypot(pr.vx, pr.vz) || 1, y = pr.y ?? 1.3;
        // Never extend a newborn tracer behind the muzzle. Following frames use its observed travel.
        const origin=this.fx.trace.get(pr.id)?.origin || this.fx.lastMuzzle;
        const trail=origin ? clamp(((pr.x-origin.x)*pr.vx+(pr.z-origin.z)*pr.vz)/l,0,1.8) : 0;
        if (trail>.001) this.streak(pr.x-pr.vx/l*trail,y-(pr.vy || 0)/l*trail,pr.z-pr.vz/l*trail,pr.x,y,pr.z,.07,col,5,FX.tracer);
      } else {
        // Keep the projectile body at distance; only the nearby wake needs extra cards.
        drawSkillShot(this, pr, this.shotTrails, Math.abs(pr.x-fx)<view && Math.abs(pr.z-fz)<view);
        if (pr.owner === 'enemy') {
          // The warning ring under an enemy shot lies on the floor beneath it.
          onFloor(pr.x, pr.z);
          drawSkillRange(this, pr.owner, { x: pr.x, z: pr.z, r: 0.55 });
          this.ring(pr.x, pr.z, 0.55, col, 1.6, 0.6, 0.3); this.by = 0;
          if (pr.vx || pr.vz) this.streak(pr.x - pr.vx * 0.12, (pr.y ?? 1.2) - (pr.vy || 0) * 0.12, pr.z - pr.vz * 0.12, pr.x, pr.y ?? 1.2, pr.z, 0.16, col, 1.5);
        }
      }
    }
    for (const a of raid.areas) {
      if (Math.abs(a.x - fx) > 90 || Math.abs(a.z - fz) > 90) continue;
      this.by = H ? a.fy ?? this.gy(a.x, a.z) : 0;
      const life = a.life > 0 ? clamp(a.t / a.life, 0, 1) : 0;
      drawCastArea(this,a,t);
      if (a.kind === 'tele' || a.kind === 'readerFuse') {
        drawSkillRange(this, a.owner, a);
        // Danger zone: a hard outline, a faint floor, a fill that sweeps out to the edge,
        // and a white flash in the last moments so the timing reads at a glance.
        // The steady-edge setting replaces the final flash with a constant high-contrast outline.
        const col = a.col || [1, 0.15, 0.1], end = life > 0.78, steady = end && this.opts.steady;
        const last = end && !steady ? 0.5 + 0.5 * Math.sin(t * 50) : 0;
        // A Brute's charge: the locked lane itself, constant width, filling from the Brute out.
        if (a.lane) {
          const L = a.lane;
          this.lane(L.x, L.z, L.ux, L.uz, L.len, L.hw, [col[0] + last, col[1] + last, col[2] + last], 2.4 + last * 2, life);
          if (steady) this.lane(L.x, L.z, L.ux, L.uz, L.len, L.hw, [1, 1, 1], 1.8, 0, 0.09);
          continue;
        }
        const gain = 2.2 + last;
        this.sprite(a.x,.085,a.z,a.r,(col[0]+last)*gain,(col[1]+last)*gain,(col[2]+last)*gain,FX.tell,life,0,a.angle || 0,a.half || 0);
        if (steady) this.sprite(a.x,.09,a.z,a.r,2.4,2.4,2.4,FX.tell,life,1,a.angle || 0,a.half || 0);
      } else if (a.kind === 'seamSpark') {
        // A local velocity tangent, capped in metres; never draw to a remote pole.
        const speed = Math.hypot(a.vx, a.vy, a.vz), tail = Math.min(a.t, 0.045, 0.45 / (speed || 1));
        const fade = clamp((a.life - a.t) / 0.12, 0, 1);
        this.glow(a.x, 0.22, a.z, a.r, a.col, 4 * fade);
        if (tail > 0) this.streak(a.x - a.vx * tail, 0.22 - a.vy * tail, a.z - a.vz * tail,
          a.x, 0.22, a.z, 0.05, a.col, 2 * fade);
      } else if (a.kind === 'trap') {
        // The rim shows the blast footprint independently of the flying sparks.
        const col = a.col, fade = Math.max(0, Math.min(1, a.life - a.t)), armed = a.t >= a.delay;
        drawSkillRange(this, a.owner, a, (a.fired ? 0.4 : armed ? 1 : 0.55) * fade, !armed);
        this.reachRing(a.x,a.z,a.r,col,(a.fired ? .6 : armed ? 1.4 : .55)*fade,!armed);
        for (let i = 0; i < 3; i++) { const an = i * 2.094 + a.id, dx = Math.cos(an) * 0.34, dz = Math.sin(an) * 0.34;
          this.streak(a.x, 0.06, a.z, a.x + dx, 0.06, a.z + dz, 0.05, col, (a.fired ? 0.8 : 2) * fade); }
        if (!a.fired) this.glow(a.x, 0.14, a.z, 0.36, col, armed ? 1.2 + 0.5 * Math.sin(t * 9) : 0.5);
        for (const b of a.links) if (b.t < b.life) this.streak(a.x, 0.22, a.z, b.x, 0.22 + (b.fy ?? 0) - (a.fy ?? 0), b.z, 0.06, col, 2.6 * Math.min(fade, b.life - b.t));
      } else if (a.kind === 'wreck') {
        this.bonusPicture('seam_wreckage', a, 0.43, 0.41);
        // Broken trap plates on the floor, waiting to be walked over.
        const col = a.col, fade = Math.max(0, Math.min(1, (a.life - a.t) * 0.5));
        for (let i = 0; i < 3; i++) { const an = i * 2.3 + a.id, x0 = a.x + Math.cos(an) * 0.18, z0 = a.z + Math.sin(an) * 0.18;
          this.box(x0, 0.04, z0, 0.16, 0.04, 0.09, an, P, [0.16, 0.18, 0.19], 0, ARM, BOX); }
        this.ring(a.x, a.z, a.r, col, 0.7 * fade, 0.86);
      } else if (a.kind === 'stake') {
        const col = a.col, fade = Math.max(0, Math.min(1, a.life - a.t));
        drawSkillRange(this, a.owner, a, (a.armed === false ? 0.5 : 1) * fade);
        this.reachRing(a.x,a.z,a.r,col,(a.armed === false ? .5 : 1.4)*fade);
        // The stake itself and one taut line to each tethered body.
        this.streak(a.x, 0, a.z, a.x, 1.4, a.z, 0.055, col, 2 * fade);
        for (const e of a.tethers.keys()) if (!e.dead) this.streak(a.x, 1.1, a.z, e.x, (H ? raid.bodyY(e) - this.by : 0) + 1.0, e.z, 0.035, col, 1.6 * fade);
      } else if (a.kind === 'cloud') {
        const col = a.col, fade = Math.min(1, (a.life - a.t) * 2, a.t * 4);
        drawSkillRange(this, a.owner, a, fade);
        this.sprite(a.x,.07,a.z,a.r,col[0]*fade,col[1]*fade,col[2]*fade,FX.slick,life,a.id);
        for (let k = 0; k < 6; k++) {
          const an = k * 1.05 + t * 0.4 + a.id, rr = a.r * 0.55 * (0.4 + 0.6 * hash2(a.id, k));
          const ink=.5*fade;
          this.sprite(a.x+Math.cos(an)*rr,.7+.43*Math.sin(t+k),a.z+Math.sin(an)*rr,a.r*.57,col[0]*ink,col[1]*ink,col[2]*ink,k<3?FX.smoke:FX.vapor,(t*.23+k*.29)%1,a.id+k,this.by);
        }
      } else {
        const col = a.col, fade = Math.min(1, (a.life - a.t) * 2);
        drawSkillRange(this, a.owner, a, fade);
        if(a.kind==='pool' || a.kind==='residue') this.sprite(a.x,.07,a.z,a.r,col[0]*fade,col[1]*fade,col[2]*fade,FX.slick,life,a.id);
        else this.ring(a.x, a.z, a.r, col, 1.0 * fade, 0.9, 0.22);
        if(a.kind==='fire') this.fieldFx.mark(FX.scorch,a.x,this.by,a.z,a.r,col,8,a);
        if (a.kind === 'fire') for (let j=0;j<4;j++) {
          const u=(a.t*.95+j*.25)%1, ang=j*2.4+a.id, k=(1-u)*fade;
          this.sprite(a.x+Math.cos(ang)*a.r*.45,.27+u*.9,a.z+Math.sin(ang)*a.r*.45,a.r*(.35+.23*u),col[0]*k,col[1]*k,col[2]*k,j===0?FX.fire:FX.flash,u,j+a.id);
        }
      }
    }
    this.by = 0;
    for (const B of bosses) for (const w of B.webs || []) {
      if (!webVisible(w)) continue;
      onFloor(w.x, w.z);
      const col = w.seen > 0 ? [0.25, 0.92, 1] : [0.72, 0.8, 0.85], r = BROOD.webR;
      drawSkillRange(this, 'enemy', { x: w.x, z: w.z, r });
      this.ring(w.x, w.z, r, col, 1.4, 0.93, 0.12);
      for (let k = 0; k < 3; k++) { const dx = Math.cos(k * Math.PI / 3) * r, dz = Math.sin(k * Math.PI / 3) * r;
        this.streak(w.x - dx, 0.12, w.z - dz, w.x + dx, 0.12, w.z + dz, 0.065, col, 0.9); }
      this.by = 0;
    }
    if (raid.bossArena?.sealed || (raid.nest && !raid.nest.opened)) {
      const A = raid.bossArena || raid.world.boss; onFloor(A.x, A.z);
      // The works' gate webs over: a curtain of lit strands from lintel to floor. (A bare arena keeps its ring.)
      if (A.gate) for (let k = -3; k <= 3; k++) { const gx = A.gate.x + k * A.gate.w / 3.4; this.streak(gx, 0, A.gate.z + 0.4, gx + Math.sin(k * 2.3 + t) * 0.5, 5.2, A.gate.z + 0.4, 0.3, [1, 0.3, 0.2], 0.7 + 0.25 * Math.sin(t * 5 + k)); }
      else this.ring(A.x, A.z, A.r, [1, 0.3, 0.2], 1.6 + 0.4 * Math.sin(t * 5), 0.985, 0);
    }
    this.by = pY;
    if (!input.hideAim && !p.dead && !p.hidden && !raid.driving && !c.shoulder) {
      const dx = input.aimX - p.x, dz = input.aimZ - p.z, l = Math.hypot(dx, dz) || 1;
      const k = Number.isFinite(input.aimY) ? raid.lineOfFire(p.x, p.z, pY + 1.3, null, input).k : 0;
      const end = Math.min(l, 9), start = Math.min(1.2, end);
      this.streak(p.x + dx / l * start, 1.3 + start * k, p.z + dz / l * start, p.x + dx / l * end, 1.3 + end * k, p.z + dz / l * end, 0.025, cc, 0.5);
      // The sight mark (doc 33): where the chosen line of fire meets the height it holds, when
      // that is up in the air, with a faint plumb line to the ground under it.
      const ay = input.aimY, gy = this.gy(input.aimX, input.aimZ);
      if (Number.isFinite(ay) && ay - gy > 2.2) {
        this.by = 0;
        const pulse = 0.85 + 0.15 * Math.sin(t * 9);
        this.ring(input.aimX, input.aimZ, 0.55, cc, 2.2 * pulse, 0.8, 0, 0, 0, ay);
        this.ring(input.aimX, input.aimZ, 0.12, [1, 1, 1], 2.5, 0, 1, 0, 0, ay);
        this.streak(input.aimX, gy + 0.1, input.aimZ, input.aimX, ay - 0.5, input.aimZ, 0.02, cc, 0.35);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) { this.rings.splice(i, 1); continue; }
      this.by = r.y || 0;
      const f = 1 - r.life / r.max;
      if (r.arc) this.ring(r.x, r.z, r.radius, r.col, r.k * (1 - f), 0.55, 0.25, r.arc, r.angle, 1.1);
      else this.ring(r.x, r.z, r.radius * (0.25 + 0.75 * f), r.col, r.k * (1 - f), 0.82, 0.04);
    }
    this.by = 0;
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      if (b.life <= 0) { this.beams.splice(i, 1); continue; }
      this.streak(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.width*(b.kind===FX.arc?3.6:b.kind===FX.rail?2:1), b.col, b.k * (b.life / b.max),b.kind);
      if (b.cast) drawBeamCast(this,b);
      b.life -= dt;
    }
    const Pt = this.pool;
    for (let i = 0; i < Pt.n; i++) {
      Pt.life[i] -= dt;
      if (Pt.life[i] <= 0) {
        const l = --Pt.n;
        Pt.x[i] = Pt.x[l]; Pt.y[i] = Pt.y[l]; Pt.z[i] = Pt.z[l]; Pt.vx[i] = Pt.vx[l]; Pt.vy[i] = Pt.vy[l]; Pt.vz[i] = Pt.vz[l];
        Pt.life[i] = Pt.life[l]; Pt.max[i] = Pt.max[l]; Pt.size[i] = Pt.size[l]; Pt.r[i] = Pt.r[l]; Pt.g[i] = Pt.g[l]; Pt.b[i] = Pt.b[l]; Pt.grav[i] = Pt.grav[l]; Pt.fl[i] = Pt.fl[l];
        i--; continue;
      }
      Pt.vy[i] -= Pt.grav[i] * dt;
      Pt.x[i] += Pt.vx[i] * dt; Pt.y[i] += Pt.vy[i] * dt; Pt.z[i] += Pt.vz[i] * dt;
      if (Pt.y[i] < Pt.fl[i] + 0.05) { Pt.y[i] = Pt.fl[i] + 0.05; Pt.vy[i] *= -0.3; Pt.vx[i] *= 0.6; Pt.vz[i] *= 0.6; }
      const f = Pt.life[i] / Pt.max[i];
      this.sprite(Pt.x[i], Pt.y[i], Pt.z[i], Pt.size[i] * (0.5 + f), Pt.r[i] * f * 2.2, Pt.g[i] * f * 2.2, Pt.b[i] * f * 2.2, FX.fleck);
    }
    this.by = 0;
    this.fx.update(raid, dt);
    this.fieldFx.draw(this, dt, raid);
    const wave = raid.scanFx;
    if (wave && wave.t < .85) {
      const k = Math.min(1, (.85-wave.t)*5);
      this.sprite(wave.x,this.gy(wave.x,wave.z)+.24,wave.z,Math.max(.3,Math.min(1,wave.t/.7)*SCAN_RANGE),1.4*k,.32*k,1.3*k,FX.scan,wave.t/.85);
      if(wave.t<.4) this.sprite(wave.x,this.gy(wave.x,wave.z)+1.1,wave.z,1.15,.54*(1-wave.t/.4),.17*(1-wave.t/.4),.48*(1-wave.t/.4),FX.shimmer,wave.t/.4);
    }

    this.extra.length = 0;
    const dry = look.dry;
    // Everything the night level changes on screen comes from one track (render/nightfall.js).
    const N = this.night = nightfall(nl, this.night);
    this.lampClock = nl;
    if (!dry) this.drawAmbience(w,t,fx,fz,N.streaks);
    const wetness = dry ? 0 : N.wetness;
    this.frame.rainCount = dry ? 0 : Math.floor(N.rain*this.opts.rain*look.rain*(c.free?.rain ?? 1));   // PR-F5: a camera key can switch it off (7.12)
    this.frame.mist = w.prologueData ? mistFrame(raid, this.frame.mist || undefined) : null;   // PR-F3: the gates' banks (render/mist-banks.js)
    if (this.frame.mist && this.r?.fx) this.r.fx[12] = c.free && c.free.mist < 0.5 ? 0 : 1;   // PR-F5: a camera over open ground sees no banks
    const share = weatherShare(look,N);
    const strike = this.frame.storm = weatherStorm(stormTime,raid.seed,look,share,this.opts.steady,raid.cutscene);
    if (strike.thunderAt !== null && this.stormAt !== strike.thunderAt) {
      this.stormAt = strike.thunderAt;
      this.bolt = stormAnchor(c,w.size,strike);
    }

    // -- globals --
    const g = this.r.globals, annex = look.indoor;   // 1: the Annex; 2: the Command Hub, roofed
    g.set(c.vp, GO.viewProj);
    // Key light: the Lantern, high in the north. Shadows cover a square around the operator, or
    // round a free camera's focus when it names one: a cutscene's wide shot frames ground far
    // from the operator, so the shadow square, the lamp choice, the drawn blocks and the depth
    // of field follow what it frames (risk R18; render/cutscene.js).
    const F = c.free?.focus, sf0 = shadowFrame(c, fx, fz, this.shadowAt ||= {}), sx = sf0.x, sz = sf0.z;
    const [Lx, Ly, Lz] = LANTERN;
    keyLightFrame(this.lview, this.lproj, this.lvp, sx, sz, sf0.ext);
    g.set(this.lvp, GO.lightVP);
    const put4 = (o, a, b, cc2, d) => { g[o] = a; g[o + 1] = b; g[o + 2] = cc2; g[o + 3] = d; };
    put4(GO.camPos, c.ex, c.ey, c.ez, t);
    put4(GO.camRight, c.right[0], c.right[1], c.right[2], c.tanX);
    put4(GO.camUp, c.up[0], c.up[1], c.up[2], c.tanY);
    put4(GO.camFwd, c.fwd[0], c.fwd[1], c.fwd[2], 2 * c.tanY / Math.max(1, this.r.height));
    put4(GO.focus, fx, this.py, fz, c.cut);
    // Dusk fades to deep night: fog, ambient and the key light darken and cool (doc 17).
    // Each deployed district leans the haze and the fill its own way: housing warm, the
    // planted fringe green, the harbour cold, the rail yards steel. The core is the reference.
    const air = AIR[w.pocket && w.preset] || AIR.city;
    put4(GO.fog, N.fog[0] * air[0], N.fog[1] * air[1], N.fog[2] * air[2], annex ? 0.002 : N.fogDensity);
    put4(GO.ambient, N.ambient[0] * air[0], N.ambient[1] * air[1], N.ambient[2] * air[2], nl);
    if (strike.env>0) put4(GO.flash,this.bolt.x-c.ex,1650-c.ey,this.bolt.z-c.ez,strike.env);
    else put4(GO.flash,0,0,0,0);
    put4(GO.weather, this.opts.tier, share, this.opts.rain, strike.seed);
    g.set(dropField(c, fx, fz, w.size, this.frame.rainCount), GO.dropField);
    put4(GO.world, w.size, w.n, annex, wetness);
    put4(GO.lightDir, Lx, Ly, Lz, this.r.opts.shadows ? 0.92 : 0);
    put4(GO.lightCol, N.lantern[0], N.lantern[1], N.lantern[2], 0);
    put4(GO.skyGrade, N.grade[0], N.grade[1], N.grade[2], PANORAMA_TURN);
    put4(GO.zenith, N.zenith[0], N.zenith[1], N.zenith[2], N.glow);
    put4(GO.night, visibleStars(N.stars, share), N.windows, N.haze, annex ? 0 : N.mist * look.mist);
    // Lamps, signs and windows switch on along the track (lamps.js); indoors all are on.
    put4(GO.lamps, annex ? 1e3 : nl, this.opts.steady ? 1 : 0, annex ? 1 : roomShare(nl), look.skyline);
    const sf = raid.scanFx;
    if (sf && sf.t < 1.4) put4(GO.scan, sf.x, sf.z, Math.min(1, sf.t / 0.7) * SCAN_RANGE, clamp(1.4 - sf.t, 0, 1)); else g[GO.scan + 3] = 0;

    // Lights: operator, flashes, then the nearest static lights with a distance fade.
    let nlights = 0;
    const putLight = (x, y, z, radius, r, gg, b, inten) => {
      if (nlights >= MAX_LIGHTS) return;
      const o = GO.lights + nlights++ * 8;
      g[o] = x; g[o + 1] = y; g[o + 2] = z; g[o + 3] = radius; g[o + 4] = r; g[o + 5] = gg; g[o + 6] = b; g[o + 7] = inten;
    };
    if (c.free && c.free.key) {
      // Portrait lighting: a warm key from the front and a class-coloured rim from behind.
      const k = c.free.key;
      putLight(k[0], k[1], k[2], 12, 1.0, 0.88, 0.76, 1.7);
      putLight(2 * p.x - k[0] + 1.2, 2.6, 2 * p.z - k[2], 9, cc[0], cc[1], cc[2], 2.2);
    } else putLight(p.x, 3.2 + pY, p.z, 13, 0.6 + cc[0] * 0.4, 0.6 + cc[1] * 0.4, 0.6 + cc[2] * 0.4, 0.7);
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) { this.flashes.splice(i, 1); continue; }
      if (nlights < 9) putLight(f.x, f.y, f.z, f.radius, f.col[0], f.col[1], f.col[2], f.intensity * (f.life / f.max));
    }
    for (const L of this.extra) putLight(L[0], L[1], L[2], L[3], L[4], L[5], L[6], L[7]);
    if (w.prologueData) for (const L of setPieceLights(this, raid, t)) putLight(L[0], L[1], L[2], L[3], L[4], L[5], L[6], L[7]);   // PR-F4: the set pieces' lights (7.5), moving with them
    const cand = this.lightScratch;
    cand.length = 0;
    const lx = F ? F.x : c.free ? p.x : c.shoulder ? p.x + c.fwd[0] * 14 : c.tx, lz = F ? F.z : c.free ? p.z : c.shoulder ? p.z + c.fwd[2] * 14 : c.tz;
    const lbx = clamp(Math.floor(lx / 100), 0, n - 1), lbz = clamp(Math.floor(lz / 100), 0, n - 1), lim = c.shoulder ? 130 : 75;
    for (let bz = Math.max(0, lbz - 1); bz <= Math.min(n - 1, lbz + 1); bz++) {
      for (let bx = Math.max(0, lbx - 1); bx <= Math.min(n - 1, lbx + 1); bx++) {
        for (const L of w.blocks[bz * n + bx].lights) {
          const d = Math.hypot(L[0] - lx, L[2] - lz) - L[3] * 0.5;
          if (d < lim) cand.push(d, L);
        }
      }
    }
    const want = MAX_LIGHTS - nlights, picked = [];
    for (let i = 0; i < cand.length; i += 2) picked.push(i);
    picked.sort((a, b) => cand[a] - cand[b]);
    const cutoff = picked.length > want ? cand[picked[want]] : 1e9;
    // The selection and its fade do not change as lights switch on: an unlit lamp keeps its slot.
    // The eye reads how much lamp light falls round the operator (at chest height).
    const ls = this.lampScratch, ey = pY + 1.4;
    let lit = 0;
    for (let k = 0; k < Math.min(want, picked.length); k++) {
      const d = cand[picked[k]], L = cand[picked[k] + 1];
      const fade = picked.length > want ? smoothstep(cutoff, cutoff * 0.7, d) : 1;
      lampState(L, nl, this.opts.steady, annex > 0, ls);
      putLight(L[0], L[1], L[2], L[3], ls[0], ls[1], ls[2], L[7] * fade * ls[3]);
      const r = Math.hypot(L[0] - p.x, L[1] - ey, L[2] - p.z) / (L[3] * 1.6);
      if (r < 1) lit += L[7] * fade * ls[3] * (1 - r) * (1 - r) * (0.2126 * ls[0] + 0.7152 * ls[1] + 0.0722 * ls[2]);
    }
    let nblob = 0;
    // A contact shadow packs the floor it lies on (4 x 0.25 m units) into its strength.
    const putBlob = (x, z, r, s, fy = 0) => { if (nblob >= MAX_BLOBS) return; const o = GO.blobs + nblob++ * 4; g[o] = x; g[o + 1] = z; g[o + 2] = r; g[o + 3] = s + 4 * Math.round(fy * 4); };
    if (!p.dead && !p.hidden && !raid.driving) putBlob(p.x, p.z, 1.0, 0.6, H ? p.fy ?? 0 : 0);
    // A Shrike's shadow on the ground comes first and reaches further: from above it is where to
    // aim, and through a dive warning it is the warning, growing and darkening over its mark.
    for (const e of raid.enemies) {
      if (e.dead || !e.flier || nblob >= MAX_BLOBS || (e.x - fx) ** 2 + (e.z - fz) ** 2 > 40 * 40) continue;
      const sh = this.shrikeShadow(e);
      putBlob(e.x, e.z, sh.r, sh.k, H ? this.gy(e.x, e.z) : 0);
    }
    for (const e of raid.enemies) {
      if (e.dead || e.flier || nblob >= MAX_BLOBS) continue;
      const d2 = (e.x - fx) * (e.x - fx) + (e.z - fz) * (e.z - fz);
      if (d2 < 14 * 14) putBlob(e.x, e.z, e.r * 2.2, 0.5, H ? e.fy ?? 0 : 0);
    }
    put4(GO.misc, nlights, nblob, annex ? 0 : 1, this.r.texReady && this.r.opts.textures ? 1 : 0);

    const post = this.r.post;
    // The low-health pulse is the operator's; a cutscene's camera is not (PR-F5).
    const low = p.maxHp > 0 && p.hp / p.maxHp < 0.3 && !p.dead && !p.hidden && !c.free ? 0.12 + 0.08 * Math.sin(t * 6) : 0;
    // Bloom eases off (doc 43) but still rises as the shops light up through the night.
    // Context exposure (eye.js): where the operator stands, the lamps round them and
    // the lightning. A fixed inspection camera is always settled.
    if (this.eyeWorld !== w) { this.eyeWorld = w; this.eyeCut = true; }
    const tower = !annex && w.towers?.find((tw) => p.x >= tw.foot[0] && p.x < tw.foot[2] && p.z >= tw.foot[1] && p.z < tw.foot[3]);
    const shelter = dry ? 0 : shelterAt(coverOf(w), p.x, p.z, pY + 1.6);
    // A tower's concourse and upper floors hear the roof, but its deck is outside.
    this.frame.indoors = tower && pY < tower.h ? 2 : annex;
    this.frame.shelter = this.frame.indoors === 2 ? 1 : shelter;
    const context = annex === 2 ? 'hub' : annex === 1 || (tower && w.stacks?.[tower.id]?.layer > 0) ? 'storey'
      : shelter > 0.5 ? 'cover' : 'street';
    const eye = this.eye.update(dt, { context, lit, tactical: !c.shoulder, cut: this.eyeCut || !!c.free, steady: this.opts.steady, stormEnv:strike.env });
    this.eyeCut = false;
    this.frame.eye = { context, lit, k: eye.k, dazzle: eye.dazzle };
    post[0] = N.bloom * (this.opts.bloom ?? 1) * eye.bloom(); post[1] = 1.15; post[2] = low; post[3] = t;
    post[4] = eye.exposure(N.exposure); post[5] = 0.006;
    // Depth of field: focus on the operator from above, on the aim point over the shoulder.
    const fd = F ? Math.hypot(c.ex - F.x, c.ey - (F.y ?? this.gy(F.x, F.z) + 1.2), c.ez - F.z) : c.free ? Math.hypot(c.ex - p.x, c.ey - 1.2 - pY, c.ez - p.z) : c.shoulder ? Math.max(8, Math.hypot(c.ex - input.aimX, c.ey - (Number.isFinite(input.aimY) ? input.aimY : 1.2 + this.gy(input.aimX, input.aimZ)), c.ez - input.aimZ)) : Math.hypot(c.ex - fx, c.ey - 1 - this.py, c.ez - fz);
    post[8] = fd; post[9] = this.opts.dof ? (c.free ? c.free.dof ?? 1.6 : c.shoulder ? 0.55 + (input.aimHeld ? 0.5 : 0) : 0.5) : 0; post[10] = 0.35;
    post[14] = eye.threshold(); post[15] = this.railContact.offset * this.opts.shake / Math.max(1, this.r.canvas?.clientWidth || this.r.width || 1);

    writeScoreShake(this,this.scoreView?.focus);
    this.frame.xrayCount = this.nx;
    this.sortCoverage();
    this.frame.spriteCount = this.ns;
    this.frame.focusX = sx; this.frame.focusZ = sz;
    this.frame.reach = c.shoulder ? 9 : 5;
    // Blocks wholly behind a level camera are not drawn.
    const fl = Math.hypot(c.fwd[0], c.fwd[2]);
    this.frame.cull = fl > 0.6 ? [c.ex, c.ez, c.fwd[0] / fl, c.fwd[2] / fl] : null;
    return this.frame;
  }
}
