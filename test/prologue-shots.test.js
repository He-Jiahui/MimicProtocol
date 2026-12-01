// The prologue's camera shots (t390u PR-F5; ALLOC "PR-F5" success criteria, contract H4; DESIGN
// 2.1, 2.4 P-C1 and P-C2, 2.5 P-C3 and P-END, 2.10 decisions 5 and 11, 7.7, 7.9, 7.12 "Skip every
// camera"). The authored key lists hold 7.7's and 7.9's times, eyes and looks; each camera's length
// is inside 2.1's target; Camera 2 ends exactly on the shoulder pose at the hatch facing north, and a
// skip of any camera lands in the same pose; the script's cues still fire on the real runner; Camera
// 2's survivors and pouncers are the cutscene's puppets, never raid enemies.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED, mistGateFade } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions } from '../src/sim/prologue-mode.js';
import { makePrologue, PLACEHOLDER_SHOTS, G2_AT, BANNER_AT, LZ_WAIT } from '../src/sim/prologue.js';
import { Scene, shoulderPose, LANTERN, SHOULDER_FOV } from '../src/render/scene.js';
import { Cutscene, sampleKeys, checkKeys, HANDOFF_TIME } from '../src/render/cutscene.js';
import { CutsceneView } from '../src/ui/cutscene-view.js';
import { cabinPose, CABIN, qRot } from '../src/sim/prologue-props.js';
import { aircraftPoses } from '../src/render/prologue-aircraft.js';
import { mat4Perspective, mat4LookAt, mat4Mul, project } from '../src/core/math.js';
import {
  PROLOGUE_SHOTS, C1, C2, C3, END, CUTS, BEAT, aircraftAt, pulseAt, puppetsAt, pounceAt, hatchPose, cutEye, heloAt,
} from '../src/render/prologue-shots.js';

const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), D = sheet.prologueData;
const DT = 1 / 60;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, why + ': ' + a + ' vs ' + b);
const eye = (k) => [k.ex, k.ey, k.ez];
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Where a world point lands on a 16:9 frame of a sampled camera (x, y in -1..1 when on screen).
const M = { p: new Float32Array(16), v: new Float32Array(16), vp: new Float32Array(16) };
function onScreen(cam, x, y, z) {
  mat4Perspective(M.p, cam.fov, 16 / 9, 0.3, 2600); mat4LookAt(M.v, cam.ex, cam.ey, cam.ez, cam.tx, cam.ty, cam.tz); mat4Mul(M.vp, M.p, M.v);
  const o = [0, 0, 0]; project(M.vp, x, y, z, o);
  const fwd = (x - cam.ex) * (cam.tx - cam.ex) + (y - cam.ey) * (cam.ty - cam.ey) + (z - cam.ez) * (cam.tz - cam.ez);
  return { x: o[0], y: o[1], in: fwd > 0 && Math.abs(o[0]) <= 1 && Math.abs(o[1]) <= 1 };
}

// A scene without a GPU (as test/cutscene.test.js builds it).
function fakeScene(raid) {
  const s = Object.create(Scene.prototype);
  Object.assign(s, {
    cam: { mode: 'top', blend: 0, yaw: 0, pitch: 0.18, dist: 36, free: null, ex: 0, ey: 30, ez: 0, tx: 0, ty: 0, tz: 0, fov: 0.63,
      view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16), right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], tanX: 1, tanY: 1, shake: 0 },
    px: raid.player.x, pz: raid.player.z, py: 0, eyeCut: false, opts: { shake: 1 }, world: raid.world,
  });
  return s;
}
// The prologue with PR-F5's shots on the real runner; one frame as main.js runs it.
function drive({ stage = 0, onComplete = null } = {}) {
  const rec = [];
  let cs = null, frame = 0;
  const script = makePrologue({ stage, checkpoint() {}, play: (r, shot) => cs.play(r, shot), shots: PROLOGUE_SHOTS, onComplete });
  const r = new Raid(prologueRaidOptions({ world: sheet, script }));
  const sc = fakeScene(r);
  cs = new Cutscene(sc);
  const p = r.player;
  const keep = () => { for (const e of r.events) rec.push({ f: frame, beat: script.beat, cut: !!r.cutscene, ...e }); r.events.length = 0; };
  keep();
  const input = (o = {}) => ({ mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false, ...o });
  let out = null;
  const step = (o, skip = false) => {
    frame++;
    stepRaid(r, DT, input(o));
    sc.px = p.x; sc.pz = p.z; sc.py = r.world.floorAt(p.x, p.z);
    out = cs.update(DT, { skip });
    if (!sc.cam.free) sc.updateCamera(r, input(o), DT, 16 / 9);
    keep();
    return out;
  };
  const until = (pred, sec, why, o, skip) => {
    for (let i = 0, n = Math.round(sec / DT); i < n; i++) { if (pred()) return; step(o, skip); }
    assert.ok(pred(), why + ' (beat ' + script.beat + ', shot ' + cs.shot?.id + ', state ' + cs.state + ')');
  };
  return { r, s: script, p, cs, sc, rec, step, until, get frame() { return frame; } };
}
// Hold a skip until the runner leaves 'playing' (it must see the key up first, then 1 s held).
function skipNow(d) {
  d.step({}, false);
  d.until(() => d.cs.state !== 'playing', 2, 'the hold skips', {}, true);
}
// Through P-T4 and P-T5 to the start of P-C3 (the pack pinned, then killed; the line ends).
function toC3(d) {
  const { r, s, until } = d;
  d.step();
  until(() => s.beat === 'P-T4', 12, 'P-T4');
  for (const e of s.pack) e.hp = e.hpFloor;
  until(() => s.beat === 'P-T5', 30, 'P-T5');
  for (const e of s.pack) r.killEnemy(e);
  until(() => s.beat === 'P-C3', 30, 'P-C3');
  d.step();
}

// ---------- lengths (2.1) ----------
test('every camera is inside 2.1\'s target length; P-C3 keeps 2.5\'s 1.5 / 2.0 / 1.0 / 1.5 s', () => {
  const r = new Raid(prologueRaidOptions({ world: sheet, script: makePrologue({}) }));
  const shots = Object.fromEntries(Object.entries(PROLOGUE_SHOTS).map(([id, f]) => [id, f(r)]));
  for (const s of Object.values(shots)) checkKeys(s.keys);
  const last = (s) => s.keys[s.keys.length - 1].at;
  // P-C1: 12-15 s to the strike, then 0.8 s of black, held (it chains into P-C2).
  assert.equal(shots['P-C1'].handoff, false);
  assert.ok(C1.strike >= 12 && C1.strike <= 15);
  near(shots['P-C1'].end - C1.strike, 0.8, 1e-9, '0.8 s of black');
  // P-C2: 25-35 s from the first frame to control, the 1.2 s handoff included.
  near(last(shots['P-C2']), 30, 1e-9, 'Shot 4 ends at 30 s (7.7)');
  const c2 = last(shots['P-C2']) + HANDOFF_TIME;
  assert.ok(c2 >= 25 && c2 <= 35, 'P-C2 ' + c2);
  assert.equal(shots['P-C2'].yaw, 0, 'the handoff faces north');
  // P-C3: 5-7 s; rise 1.5, pan 2.0, hold 1.0, and the 1.5 s return by the handoff method.
  const c3 = shots['P-C3'];
  assert.deepEqual([c3.keys[1].at, c3.keys[2].at, c3.keys[3].at, c3.handoffTime], [1.5, 3.5, 4.5, 1.5]);
  const c3len = c3.end + c3.handoffTime;
  assert.ok(c3len >= 5 && c3len <= 7, 'P-C3 ' + c3len);
  // The ending: 5-6 s of shot, then the 1.5 s fade (7.9), held for the end card.
  assert.equal(shots['P-END'].handoff, false);
  assert.ok(END.shot >= 5 && END.shot <= 6);
  near(shots['P-END'].end, END.shot + 1.5, 1e-9, 'the fade is 1.5 s');
  // The authored lists replace PR-O4's two-key placeholders.
  for (const id of Object.keys(PLACEHOLDER_SHOTS)) assert.ok(shots[id].keys.length > PLACEHOLDER_SHOTS[id](r).keys.length || id === 'P-C3', id + ' is authored');
});

// ---------- P-C1 (7.7) ----------
test('P-C1: 7.7\'s eye, look and times; the pulse at 3.5 s with one white frame; the strike into the lens at 12.5 s', () => {
  const r = new Raid(prologueRaidOptions({ world: sheet, script: makePrologue({}) }));
  const s = PROLOGUE_SHOTS['P-C1'](r), at = (t) => sampleKeys(s.keys, t, {});
  // 0 s: 146, 11.2, 94; field of view 0.55; looking far north, 40 m up.
  const k0 = at(0);
  assert.deepEqual(eye(k0), [146, 11.2, 94]);
  near(k0.fov, 0.55, 1e-9, 'fov');
  assert.ok(k0.tz < k0.ez - 300 && Math.abs(k0.tx - k0.ex) < 1, 'far north');
  near(k0.ty, 40, 1e-9, '40 m up');
  assert.ok(sheet.floorAt(146, 94) < 11.2 && Math.abs(94 - (D.lz.z + D.lz.r)) < 6, 'at the south edge of the pad');
  // It holds to 3.5 s, eases to 147, 11.6, 90 from 4 to 9 s, and holds there to the strike.
  for (const t of [1, 3.5, 4]) assert.ok(dist3(eye(at(t)), [146, 11.2, 94]) < 0.01, 'holds at ' + t);
  for (const t of [9, 10, 12.4]) assert.ok(dist3(eye(at(t)), [147, 11.6, 90]) < 0.01, 'eased and holding at ' + t);
  const mid = eye(at(6.5));
  assert.ok(mid[2] < 94 && mid[2] > 90, 'easing between 4 and 9 s');
  // The aircraft's lights cross from the right, high, before the pulse.
  const a0 = onScreen(k0, ...Object.values(aircraftAt(0).armory).slice(0, 3)), a3 = onScreen(at(3.4), ...Object.values(aircraftAt(3.4).armory).slice(0, 3));
  assert.ok(a0.x > 0.8 && a0.y > 0.5, 'at the right edge, high');
  assert.ok(a3.in && a3.x < a0.x && a3.y > 0.4, 'crossing, still high');
  // 3.5 s: the line of light comes down the Lantern's bearing and touches it; one white frame.
  const pl = pulseAt(C1.pulse);
  assert.equal(pl.reach, 1, 'touching at 3.5 s');
  assert.deepEqual(pl.dir, LANTERN);
  assert.equal(pulseAt(C1.pulse - 0.3), null);
  const whites = [];
  for (let t = 0; t <= s.end; t += 1 / 120) if (at(t).white > 0.5) whites.push(t);
  assert.ok(whites.length > 0 && whites[0] >= C1.pulse - 1e-9 && whites.at(-1) - whites[0] < 1 / 24, 'one white frame at 3.5 s');
  // It lurches and turns toward the hill: from flying west to coming south at the lens.
  const nose = (t) => { const q = aircraftAt(t).armory.q; return qRot(q, [0, 0, -1]); };
  assert.ok(nose(3)[0] < -0.9, 'flying west before the pulse');
  assert.ok(nose(9)[2] > 0.9, 'coming south toward the hill after it');
  // The tail shears away first, then the two cabin sections, one to each side of the frame.
  const joined = (t, name) => aircraftPoses({ x: 0, y: 0, z: 0 })[name] && dist3(Object.values(aircraftAt(t)[name]).slice(0, 3), Object.values(aircraftAt(t).armory).slice(0, 3));
  assert.ok(C1.tail < C1.west && C1.west <= C1.east && C1.east < 9, 'tail first, then the cabins, inside 4-9 s');
  const k9 = at(9.5), sx = (n) => onScreen(k9, aircraftAt(9.5)[n].x, aircraftAt(9.5)[n].y, aircraftAt(9.5)[n].z);
  assert.ok(sx('west').x < -0.3 && sx('east').x > 0.3, 'the cabins peel off one to each side');
  assert.ok(onScreen(at(8.5), aircraftAt(8.5).tail.x, aircraftAt(8.5).tail.y, aircraftAt(8.5).tail.z).x > 0.15, 'the tail falls to screen right');
  assert.ok(joined(9.5, 'west') > joined(5, 'west'), 'apart');
  // 9-12.5 s: what is left comes in low over the pad and fills the frame.
  const arm = (t) => aircraftAt(t).armory;
  assert.ok(dist3(eye(at(9)), [arm(9).x, arm(9).y, arm(9).z]) > dist3(eye(at(11.5)), [arm(11.5).x, arm(11.5).y, arm(11.5).z]));
  assert.ok(arm(11.5).z > D.lz.z - D.lz.r - 10 && arm(11.5).y < D.lz.y + 12, 'low over the pad');
  // 12.5 s: the armory's torn front end strikes the lens; a hard cut to black, held 0.8 s.
  const strikeEye = [147, 11.6, 90], q = arm(12.499).q, front = qRot(q, [0, 0, -5.5]);
  assert.ok(dist3([arm(12.499).x + front[0], arm(12.499).y + front[1], arm(12.499).z + front[2]], strikeEye) < 1, 'into the lens');
  assert.ok(at(12.48).black < 0.05 && at(12.5).black === 1 && at(13.3).black === 1, 'cut to black and hold');
  assert.equal(aircraftAt(12.5), null, 'nothing drawn in the black');
  // Looking up through the rain from the pad, the drops read as flakes (7.12): off for the shot.
  for (const t of [0, 3.5, 9, 12.4]) assert.equal(at(t).rain, 0);
});

// ---------- P-C2 (7.7, 2.4, decision 5) ----------
test('P-C2: the hill from 150, 95, 40; two long-lens cuts from about 60 m; south to the armory; the crane into the shoulder pose', () => {
  const r = new Raid(prologueRaidOptions({ world: sheet, script: makePrologue({}) }));
  const s = PROLOGUE_SHOTS['P-C2'](r), at = (t) => sampleKeys(s.keys, t, {});
  // Shot 1 (0-7 s): high over the north of the hill, looking south and down, drifting south; three
  // fires in open ground: the tail near the camera, a cabin to the west and one to the east.
  assert.deepEqual(eye(at(0)), [150, 95, 40]);
  for (const t of [0, 3.5, 6.9]) {
    const k = at(t);
    assert.ok(k.tz > k.ez && k.ty < k.ey - 60, 'looking south and down at ' + t);
    for (const [x, z] of [[D.wreck.x, D.wreck.z], [D.wrecks.west.x, D.wrecks.west.z], [D.wrecks.east.x, D.wrecks.east.z]]) assert.ok(onScreen(k, x, sheet.floorAt(x, z), z).in, 'fire at ' + x + ',' + z + ' on screen at ' + t);
    assert.ok(onScreen(k, D.wreck.x, D.wreck.y, D.wreck.z).y < onScreen(k, D.wrecks.west.x, 4, D.wrecks.west.z).y, 'the tail nearest the camera');
  }
  assert.ok(at(6.9).ez > at(0).ez, 'drifting south');
  // Shot 2 (7-17 s): two cuts at field of view 0.3 from about 60 m, one to each cabin; hard cuts.
  assert.deepEqual(C2.cuts, [7, 12, 17]);
  for (const side of ['west', 'east']) {
    const t0 = CUTS[side].start, k = at(t0 + 0.01), c = D.wrecks[side];
    near(k.fov, 0.3, 1e-9, side + ' long lens');
    const d = Math.hypot(k.ex - c.x, k.ez - c.z);
    assert.ok(d > 50 && d < 70, side + ' from about 60 m: ' + d.toFixed(1));
    assert.ok(onScreen(k, c.x, sheet.floorAt(c.x, c.z) + 1, c.z).in, side + ' cabin in frame');
    assert.ok(dist3(eye(at(t0 - 0.001)), eye(at(t0 + 0.001))) > 30, 'a hard cut into the ' + side + ' cabin');
    // Silhouette against the fire (decision 5): the survivor stands between the camera and the fire.
    const pose = cabinPose(sheet, c, side), fires = CABIN.fires.map((f) => { const v = qRot(pose.q, f); return [pose.x + v[0], pose.z + v[2]]; });
    const sv = puppetsAt(sheet, D, t0 + 2.5).find((p) => p.kind === 'survivor'), cam = cutEye(sheet, side);
    const fire = fires.reduce((b, f) => (Math.hypot(f[0] - sv.x, f[1] - sv.z) < Math.hypot(b[0] - sv.x, b[1] - sv.z) ? f : b));
    const toS = [sv.x - cam.x, sv.z - cam.z], toF = [fire[0] - sv.x, fire[1] - sv.z];
    assert.ok(toS[0] * toF[0] + toS[1] * toF[1] > 0, side + ': the fire is behind the survivor');
    assert.ok(Math.hypot(...toF) < 6, side + ': in its light');
    // The pouncer: from the dark, the pounce, then the body pulled out of the light; the cut first.
    const pre = puppetsAt(sheet, D, t0 + 0.2) || [];
    assert.ok(!pre.some((p) => p.kind === 'skitter'), 'nothing has come yet');
    const run = puppetsAt(sheet, D, t0 + 2.4).find((p) => p.kind === 'skitter'), pounce = puppetsAt(sheet, D, t0 + 3.3).find((p) => p.kind === 'skitter');
    assert.ok(run && pounce.leap, side + ': it runs in, then leaps');
    const gone = puppetsAt(sheet, D, t0 + 4.9).find((p) => p.kind === 'survivor');
    assert.equal(gone.state, 'dragged');
    assert.ok(Math.min(...fires.map((f) => Math.hypot(f[0] - gone.x, f[1] - gone.z))) > 8, side + ': out of the light before the cut');
    assert.ok(onScreen(at(t0 + 3.3), pounce.x, sheet.floorAt(pounce.x, pounce.z) + 0.6, pounce.z).in, side + ': the pounce is framed');
  }
  // The last frame of Shot 2: the empty harness and the helmet by the fire.
  const R = D.remains[CUTS.east.remains], kEnd = at(16.999), o = onScreen(kEnd, R.x, sheet.floorAt(R.x, R.z) + 0.2, R.z);
  assert.ok(Math.abs(o.x) < 0.2 && Math.abs(o.y) < 0.35, 'the remains centred in the last frame of Shot 2');
  assert.ok(Math.hypot(R.x - D.wrecks.east.x, R.z - D.wrecks.east.z) < 8, 'by the fire');
  // Shot 3 (17-25 s): back in the air, south and sinking over the canopy, closing on the hatch.
  const a3 = at(17.01), b3 = at(24.99);
  assert.ok(a3.ey > 60 && b3.ey < 10 && b3.ez > a3.ez + 60, 'south and down');
  assert.ok(onScreen(b3, D.hatch.x, 1, D.hatch.z).in && Math.hypot(b3.ex - D.hatch.x, b3.ez - D.hatch.z) < 15, 'on the operator at the hatch');
  // Shot 4 (25-30 s): the crane ends exactly on the shoulder pose at the hatch, facing north.
  const end = at(30), H = hatchPose(sheet, D), T = shoulderPose(sheet, D.hatch.x, sheet.floorAt(D.hatch.x, D.hatch.z), D.hatch.z, 0, 0.16, {});
  for (const f of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz']) near(end[f], T[f], 1e-9, f);
  assert.deepEqual([end.fov, end.cut, end.ext], [SHOULDER_FOV, H.cut, H.ext]);
  assert.ok(end.tz < end.ez - 15 && Math.abs(end.tx - end.ex) < 1e-6, 'facing north');
  // Mist: off only for the open ground the route never reaches (Shots 1 and 2), on from Shot 3.
  for (const t of [1, 9, 15]) assert.equal(at(t).mist, 0);
  for (const t of [17.5, 26, 30]) assert.equal(at(t).mist, 1);
  // Rain (7.12): it does not read from 95 m up or through the 0.3 lens, so it is off for Shots 1
  // and 2; over the canopy and into the shoulder pose it reads, and it is back.
  for (const t of [1, 9, 15, 16.99]) assert.equal(at(t).rain, 0);
  for (const t of [17.01, 22, 30]) assert.equal(at(t).rain, 1);
});

// ---------- P-C3 (2.5, 7.7) ----------
test('P-C3: 38 m up over the operator, north at the top, 60 m north to mates[0], hold, and back', () => {
  const r = new Raid(prologueRaidOptions({ world: sheet, script: makePrologue({}) }));
  Object.assign(r.player, { x: D.box.x, z: D.box.z - 4, face: -Math.PI / 2 });
  const s = PROLOGUE_SHOTS['P-C3'](r), at = (t) => sampleKeys(s.keys, t, {}), p = r.player, py = sheet.floorAt(p.x, p.z), m = D.mates[0];
  // Starts on the shoulder view the player has, so the rise is one move.
  const T = shoulderPose(sheet, p.x, py, p.z, 0, 0.16, {});
  for (const f of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz']) near(at(0)[f], T[f], 1e-9, f);
  const up = at(C3.rise);
  near(up.ey - py, 38, 1e-9, '38 m above the operator');
  assert.ok(Math.abs(up.ex - p.x) < 1e-9 && up.ez > up.tz && (up.ez - up.tz) / (up.ey - up.ty) < 0.25, 'nearly vertical, north at the top');
  const over = at(C3.rise + C3.pan);
  near(over.tx, m.x, 1e-9, 'over mates[0]'); near(over.tz, m.z + 0.5 - 0.5, 1, 'over mates[0]');
  near(Math.hypot(over.ex - up.ex, over.ez - up.ez), 60, 6, 'about 60 m north');
  assert.ok(over.ez < up.ez, 'north');
  assert.deepEqual(eye(at(C3.rise + C3.pan + C3.hold)), eye(over), 'held');
  assert.ok(onScreen(over, m.x, m.y, m.z).in);
});

// ---------- P-END (7.9) ----------
test('the ending: 0.9 m off the pad\'s south edge looking north; the hull lifts; the frame ends on the skyline and the Lantern; 1.5 s to black', () => {
  const r = new Raid(prologueRaidOptions({ world: sheet, script: makePrologue({}) }));
  const s = PROLOGUE_SHOTS['P-END'](r), at = (t) => sampleKeys(s.keys, t, {}), L = D.lz;
  const k0 = at(0);
  near(k0.ey - sheet.floorAt(k0.ex, k0.ez), 0.9, 1e-9, '0.9 m off the concrete');
  near(k0.ez, L.z + L.r, 0.5, 'the south edge of the pad');
  assert.ok(dist3(eye(k0), [146, 11.2, 94]) < 7, 'nearly the eye of P-C1');
  assert.ok(k0.tz < k0.ez, 'looking north');
  // The hull is in frame as it lifts and turns north; the camera tilts up after it.
  for (const t of [0, 1, 2, 3]) { const h = heloAt(D, t); assert.ok(onScreen(at(t), h.x, h.y, h.z).in, 'the helicopter in frame at ' + t); }
  assert.ok(at(3).ty > at(0).ty, 'tilting up');
  // From the banner (3 s) to the fade: the skyline (north horizon) and the Lantern fill the frame.
  for (const t of [BANNER_AT, END.shot]) {
    const k = at(t), lan = onScreen(k, k.ex + LANTERN[0] * 1000, k.ey + LANTERN[1] * 1000, k.ez + LANTERN[2] * 1000), hz = onScreen(k, k.ex, k.ey, k.ez - 1500);
    assert.ok(lan.in && lan.y > 0.4, 'the Lantern high in the frame at ' + t);
    assert.ok(hz.in && hz.y < -0.3, 'the skyline low in the frame at ' + t);
  }
  assert.equal(at(END.shot).black, 0);
  near(at(END.shot + 0.75).black, 0.5, 0.01, 'fading');
  assert.equal(at(END.shot + 1.5).black, 1);
});

// ---------- on the runner, with the script's cues ----------
test('on the real runner: P-C1 chains into P-C2, which ends exactly on the shoulder pose at the hatch facing north; the cues fire', () => {
  const d = drive();
  const { r, s, cs, sc, p, until } = d;
  d.step();
  assert.equal(cs.shot.id, 'P-C1');
  assert.ok(r.prologueAircraft?.poses?.armory, 'the aircraft is staged');
  until(() => cs.state === 'held', 14, 'the held black frame');
  near(cs.t, C1.strike + C1.black, 1e-9, 'held at the end of the black');
  assert.equal(cs.view().black, 1);
  assert.equal(r.prologueAircraft, null);
  assert.ok(s.facts.cam1Done !== undefined, 'cam1Done');
  d.step();
  assert.equal(cs.shot.id, 'P-C2');
  until(() => cs.state === 'handoff', 31, 'P-C2 reaches its last key');
  const free = sc.cam.free, H = hatchPose(sheet, D);
  for (const f of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz']) near(free[f], H[f], 1e-6, 'Camera 2 ends on the shoulder pose: ' + f);
  until(() => !cs.active, HANDOFF_TIME + 0.1, 'control');
  assert.equal(sc.cam.mode, 'shoulder'); near(sc.cam.yaw, 0, 1e-9, 'facing north');
  sc.updateCamera(r, { mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5 }, DT, 16 / 9);
  for (const [a, b] of [['ex', 'ex'], ['ey', 'ey'], ['ez', 'ez']]) near(sc.cam[a], H[b], 1e-6, 'play begins in that pose: ' + a);
  assert.ok(Math.hypot(p.x - D.hatch.x, p.z - D.hatch.z) < 1e-9, 'the operator at the hatch throughout');
  assert.equal(s.beat, 'P-T1'); assert.ok(s.facts.controlGiven !== undefined);
  assert.equal(r.prologuePuppets, null, 'no puppet left behind');
});

test('Skip every camera (7.12): any skip of P-C1 and P-C2 lands at the hatch facing north; a skipped P-C3 opens G2 at once', () => {
  const H = hatchPose(sheet, D);
  for (const [c1, c2] of [[0.1, 0.1], [3.5, 8], [null, 14], [12.6, 26], [5, null], [null, 29.5]]) {
    const d = drive(), { cs, sc, p, until } = d;
    d.step();
    if (c1 !== null) { until(() => cs.t >= c1, 14, 'P-C1 at ' + c1); skipNow(d); }
    until(() => cs.shot?.id === 'P-C2', 15, 'P-C2');
    if (c2 !== null) { until(() => cs.t >= c2, 31, 'P-C2 at ' + c2); skipNow(d); }
    until(() => !cs.active, 32, 'control');
    sc.updateCamera(d.r, { mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5 }, DT, 16 / 9);
    assert.equal(sc.cam.mode, 'shoulder');
    near(sc.cam.yaw, 0, 1e-9, 'north after skips ' + c1 + '/' + c2);
    for (const f of ['ex', 'ey', 'ez']) near(sc.cam[f], H[f], 1e-6, f + ' after skips ' + c1 + '/' + c2);
    assert.ok(Math.hypot(p.x - D.hatch.x, p.z - D.hatch.z) < 1e-9);
    assert.equal(d.r.prologueAircraft, null); assert.equal(d.r.prologuePuppets, null);
    assert.equal(d.s.beat, 'P-T1');
  }
  // P-C3, played: G2 opens on the script's cue at 1.5 s while the camera holds; back in 6 s.
  const a = drive({ stage: 'P-T4' });
  toC3(a);
  assert.equal(a.cs.shot.id, 'P-C3');
  const start = a.frame;
  a.until(() => a.rec.some((e) => e.what === 'gate' && e.id === 'G2'), 3, 'G2 on its cue');
  near((a.frame - start) * DT, G2_AT, 2 * DT, 'at 1.5 s');
  assert.ok(a.rec.find((e) => e.what === 'gate' && e.id === 'G2').cut, 'while the camera holds');
  a.until(() => !a.cs.active, 7, 'back behind the operator');
  near((a.frame - start) * DT, C3.rise + C3.pan + C3.hold + C3.back, 3 * DT, 'P-C3 takes 6 s');
  assert.equal(a.s.beat, 'P-T6');
  // P-C3, skipped: G2 at once, then the shoulder pose of the operator's facing.
  const b = drive({ stage: 'P-T4' });
  toC3(b);
  skipNow(b);
  assert.ok(b.rec.some((e) => e.what === 'gate' && e.id === 'G2'), 'G2 opened by the skip');
  assert.equal(mistGateFade(b.r, 'G2'), 1, 'at once');
  b.until(() => !b.cs.active, 2, 'handoff');
  const p = b.p, T = shoulderPose(sheet, p.x, sheet.floorAt(p.x, p.z), p.z, Math.atan2(Math.cos(p.face), -Math.sin(p.face)), 0.16, {});
  b.sc.updateCamera(b.r, { mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5 }, DT, 16 / 9);
  for (const f of ['ex', 'ey', 'ez']) near(b.sc.cam[f], T[f], 1e-6, 'shoulder after a skipped P-C3: ' + f);
});

test('the ending on the runner: the banner cue at 3 s over the skyline frame, the fade, onComplete once; a skip lands on black', () => {
  for (const skip of [false, true]) {
    let done = 0;
    const d = drive({ stage: 'P-T8', onComplete: () => done++ }), { r, s, cs, p, until } = d;
    d.step();
    Object.assign(p, { x: D.lz.x + 2, z: D.lz.z + 2 });
    d.step({ interact: true });
    until(() => s.beat === 'P-END', LZ_WAIT + 1, 'P-END');
    d.step();
    assert.equal(cs.shot.id, 'P-END');
    assert.ok(p.hidden, 'the operator is aboard: not drawn on the pad');
    if (skip) { until(() => cs.t >= 1, 2, 'a second in'); skipNow(d); }
    until(() => cs.state === 'held', 9, 'the end of the fade');
    const banner = d.rec.filter((e) => e.t === 'banner');
    assert.equal(banner.length, 1); assert.ok(banner[0].cine);
    assert.equal(cs.view().black, 1, 'on black');
    assert.equal(done, 1); assert.ok(s.ended);
    near(cs.t, END.shot + 1.5, 1e-9, 'held');
  }
});

// ---------- the puppets (decision 5) ----------
test('Camera 2\'s survivors and pouncers are puppets owned by the cutscene, never raid enemies', () => {
  const d = drive(), { r, cs, until } = d;
  d.step();
  until(() => cs.shot?.id === 'P-C2', 15, 'P-C2');
  const enemies = r.enemies.length;
  let seen = 0, staged = 0, kinds = new Set();
  // Every frame of Shot 2 on the runner: what the shot staged on the raid, and what the raid saw.
  while (cs.t < 17.2) {
    d.step();
    for (const p of r.prologuePuppets || []) { staged++; assert.ok(!r.enemies.includes(p), 'a puppet is never a raid enemy'); }
    if (cs.t > 9.5 && cs.t < 10) assert.ok(r.prologuePuppets?.some((p) => p.kind === 'skitter'), 'staged during the cut');
  }
  assert.ok(staged > 300, 'staged on every frame of the cuts');
  const kills = d.rec.filter((e) => /kill|loot|drop|xp|credits/.test(e.t));
  assert.deepEqual(kills, [], 'no kill, drop or pay event');
  assert.equal(r.enemies.length, enemies, 'no enemy was made');
  // Stage the frames again directly: every puppet is a plain record outside raid.enemies.
  for (let t = C2.shot2[0]; t < C2.shot2[1]; t += 0.1) {
    for (const p of puppetsAt(sheet, D, t) || []) { seen++; kinds.add(p.kind); assert.ok(!r.enemies.includes(p)); assert.equal(p.hp, undefined); }
  }
  assert.deepEqual([...kinds].sort(), ['skitter', 'survivor']);
  assert.ok(seen > 100);
  assert.equal(puppetsAt(sheet, D, 3), null, 'none in Shot 1');
  assert.equal(puppetsAt(sheet, D, 20), null, 'none in Shot 3');
  assert.equal(r.prologuePuppets, null, 'cleared once Shot 2 is over');
  // The survivors are unarmed (no weapon is drawn); the drawing never reaches the enemy list.
  const draw = read('../src/render/prologue-puppets.js').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/raid\.enemies|killEnemy|spawn/.test(draw));
  assert.ok(!/blood|decal/i.test(draw), 'no blood, no decal');
});

// ---------- the page and the hooks ----------
test('the page draws a shot\'s black and white under the HUD; main.js passes the shots; mist and the low-health pulse follow the camera', () => {
  const made = [];
  const el = () => ({ style: {}, classList: { toggle() {} }, setAttribute() {}, addEventListener() {}, querySelector: () => ({ style: {} }) });
  const root = { classList: { toggle() {} }, querySelector: () => null, parentNode: { insertBefore: (e) => made.push(e) } };
  const v = new CutsceneView({ body: { append: (e) => made.push(e) }, createElement: () => el(), documentElement: { classList: { toggle() {} } } });
  v.update({ active: true, hud: 'out', plate: false, hold: 0, black: 0, white: 0 }, root, null);
  assert.equal(made.length, 0, 'nothing until a shot covers the frame');
  v.update({ active: true, hud: 'out', plate: false, hold: 0, black: 0, white: 1 }, root, null);
  assert.equal(made.length, 1); assert.equal(made[0].id, 'cineFade');
  assert.deepEqual([made[0].style.background, made[0].style.opacity], ['#fff', '1']);
  v.update({ active: true, hud: 'out', plate: false, hold: 0, black: 1, white: 0 }, root, null);
  assert.deepEqual([made[0].style.background, made[0].style.opacity], ['#000', '1']);
  v.update({ active: false, hud: 'shown', plate: false, hold: 0 }, root, null);
  assert.equal(made[0].style.opacity, '0', 'gone with the camera');
  assert.match(read('../src/ui/style.css'), /#cineFade \{ position: fixed; inset: 0; pointer-events: none;/);
  assert.match(read('../src/main.js'), /makePrologue\(\{[^\n]*play: \(r, shot\) => this\.cutscene\.play\(r, shot\), shots: PROLOGUE_SHOTS \}\)/);
  const scene = read('../src/render/scene.js');
  assert.match(scene, /this\.r\.fx\[12\] = c\.free && c\.free\.mist < 0\.5 \? 0 : 1/);
  assert.match(scene, /!p\.hidden && !c\.free \? 0\.12/);
  assert.match(scene, /look\.rain\*\(c\.free\?\.rain \?\? 1\)\)/);
  // The pouncers are drawn without their emissive accents or glows: shapes against the fire.
  assert.match(read('../src/render/prologue-puppets.js'), /drawUnlit\(sc, \(\) => sc\.drawEnemy/);
});
