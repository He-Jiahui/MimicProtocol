// The cutscene runner, hold-to-skip and input locks (t390u PR-O3, contract H4; DESIGN 2.2
// Skipping and the input lock summary, 2.4 handoff, 2.6, 7.7 runtime; risk R18 and R19).
// A two-key test cutscene on the PR-F1 greybox: every locked input reads false while it runs, a
// 1 s hold jumps to the end and hands off, Esc pauses and the timeline stands still, and after the
// handoff cam.free is null, the camera is in the shoulder pose and the operator has not moved. A
// wide shot's focus moves the shadow square onto what it frames. The district, hub and Annex
// cameras are the same as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateDistrict, generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions, makePrologueStub } from '../src/sim/prologue-mode.js';
import { Scene, keyLightFrame, shoulderPose, shadowFrame, SHADOW_EXT, SHOULDER_FOV } from '../src/render/scene.js';
import { Cutscene, sampleKeys, checkKeys, SKIP_HOLD, SKIP_PLATE_AT, HANDOFF_TIME } from '../src/render/cutscene.js';
import { LOCK_KEYS, LOCK_FIELDS, LOCK_SLOTS, isLocked, lockInput, openLocks } from '../src/sim/locks.js';
import { CutsceneView, SKIP_KEYS, skipHeld } from '../src/ui/cutscene-view.js';
import { escapeAction } from '../src/ui/escape.js';
import { PAD } from '../src/ui/pad.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('../src/main.js'), css = read('../src/ui/style.css'), raidSrc = read('../src/sim/raid.js');
const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), pd = sheet.prologueData;
const prologue = () => new Raid(prologueRaidOptions({ world: sheet, script: makePrologueStub({ stage: 0, checkpoint() {} }) }));
const DT = 1 / 60, ASPECT = 16 / 9;

// A scene without a GPU: the real camera code on the cam object the Scene constructor builds.
function stage(raid) {
  const s = Object.create(Scene.prototype);
  Object.assign(s, {
    cam: { mode: 'top', blend: 0, yaw: 0, pitch: 0.18, dist: 36, free: null, ex: 0, ey: 30, ez: 0, tx: 0, ty: 0, tz: 0, fov: 0.63,
      view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16), right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], tanX: 1, tanY: 1, shake: 0 },
    px: raid.player.x, pz: raid.player.z, py: 0, eyeCut: false, opts: { shake: 1 }, world: raid.world,
  });
  return s;
}
// Every verb held down at once, as a player mashing keys through a camera would.
const mash = (r) => ({ mx: 0.7, mz: -0.7, throttle: 1, steer: 1, aimX: r.player.x + 9, aimZ: r.player.z + 4, aimY: NaN,
  m1: true, m2: true, dodge: true, ult: true, scan: true, interact: true, interactPressed: true, quick1: true, aimHeld: false });
const idle = (r) => ({ mx: 0, mz: 0, aimX: r.player.x, aimZ: r.player.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false });

// The two-key test cutscene on the greybox: from over the armory hull, a slow push north up the
// trail toward the first waypoint. Test data only; the real shots are PR-F5's.
const testShot = (extra = {}) => ({
  id: 'test',
  keys: [
    { at: 0, ex: 150, ey: 14, ez: 280, tx: 150, ty: 2, tz: 255, fov: 0.7, ext: 30, focus: { x: pd.hatch.x, z: pd.hatch.z } },
    { at: 3, ex: 146, ey: 9, ez: 258, tx: pd.waypoints[0].x, ty: 2, tz: pd.waypoints[0].z, fov: 0.6, ext: 40, focus: { x: pd.waypoints[0].x, z: pd.waypoints[0].z } },
  ],
  ...extra,
});

// One frame as main.js's tick runs it: the raid steps on the frame's input, then the runner, then
// the camera (scene.build's first call).
function frame(r, s, cs, input, { skip = false, frozen = false } = {}) {
  if (!frozen) stepRaid(r, DT, input);
  const out = cs.update(DT, { skip, frozen });
  s.updateCamera(r, input, frozen ? 0 : DT, ASPECT);
  return out;
}

test('a cutscene locks every verb in stepRaid and holds the operator still and facing as they were', () => {
  const r = prologue(), s = stage(r), cs = new Cutscene(s), p = r.player;
  for (let i = 0; i < 10; i++) s.updateCamera(r, idle(r), DT, ASPECT);
  const x = p.x, z = p.z, face = p.face, hp = p.hp;
  cs.play(r, testShot());
  assert.ok(cs.active && r.cutscene, 'raid.cutscene marks the hold');
  for (const k of LOCK_KEYS) assert.ok(isLocked(r, k), `${k} is locked`);
  const gated = lockInput(r, mash(r));
  for (const k of LOCK_KEYS) for (const f of LOCK_FIELDS[k]) assert.ok(!gated[f], `${k}: ${f} reads false (${gated[f]})`);
  r.events.length = 0;
  for (let i = 0; i < 90; i++) frame(r, s, cs, mash(r));
  assert.equal(cs.state, 'playing');
  assert.deepEqual([p.x, p.z], [x, z], 'the operator has not moved');
  assert.ok(Math.abs(p.face - face) < 1e-9, 'nor turned after the cursor');
  assert.ok(!(p.dodgeT > 0) && !p.dash, 'no roll');
  assert.equal(r.scanFx, null, 'no scan');
  assert.ok(!r.events.some((e) => e.t === 'skill'), 'no skill or shot fired');
  assert.ok(p.hp >= hp, 'nothing happened to the operator');
  // The control: the same mashed input without a camera moves, fires and scans.
  const free = prologue();
  free.events.length = 0;
  for (let i = 0; i < 90; i++) stepRaid(free, DT, mash(free));
  assert.ok(Math.hypot(free.player.x - x, free.player.z - z) > 1, 'unlocked, the operator moves');
  assert.ok(free.events.some((e) => e.t === 'skill') && free.scanFx, 'unlocked, they fire and scan');
  // The caller's own input object is never changed.
  const own = mash(r);
  lockInput(r, own);
  assert.equal(own.m1, true);
});

test('raid.locks gates each verb on its own fields, and the medkit key waits for its lock', () => {
  assert.deepEqual(LOCK_KEYS, ['move', 'fire', 'm2', 'dodge', 'ult', 'scan', 'use', 'med']);
  const r = prologue();
  r.locks = openLocks();
  const all = mash(r);
  assert.equal(lockInput(r, all), all, 'with every lock open the input passes unchanged');
  for (const key of LOCK_KEYS) {
    r.locks = { ...openLocks(), [key]: true };
    const out = lockInput(r, mash(r));
    for (const k of LOCK_KEYS) for (const f of LOCK_FIELDS[k]) {
      if (k === key) assert.ok(!out[f], `${key} clears ${f}`);
      else assert.ok(out[f], `${key} leaves ${f}`);
    }
    assert.equal(out.aimX, all.aimX, 'a verb lock does not touch the aim');
  }
  // On a district raid, with two issued medkits: locked, 1 does nothing; unlocked, it heals.
  const d = new Raid({ world: generateDistrict(3, 0), seed: 3, classId: 'rifleman', tier: 1, mode: 'raid' });
  d.player.hp = Math.floor(d.player.maxHp / 2);
  const kits = d.player.pockets.filter(Boolean).length;
  d.locks = { ...openLocks(), med: true };
  stepRaid(d, DT, { ...idle(d), quick1: true });
  assert.equal(d.player.pockets.filter(Boolean).length, kits, 'a locked medkit key uses nothing');
  d.locks.med = false;
  stepRaid(d, DT, { ...idle(d), quick1: true });
  assert.equal(d.player.pockets.filter(Boolean).length, kits - 1, 'unlocked, the same key uses one');
  // The gate is stepRaid's, the one place every caller reaches the raid through.
  assert.match(raidSrc, /export function stepRaid\(raid, dt, input\) \{[^}]*raid\.step\(dt, lockInput\(raid, input\)\)/);
});

test('a 1 s hold of Space, Enter or pad A skips to the end and hands off; a hold from before the start does not count', () => {
  assert.deepEqual(SKIP_KEYS, ['Space', 'Enter', 'NumpadEnter']);
  assert.ok(!SKIP_KEYS.includes('Escape'), 'Esc never skips');
  const r = prologue(), s = stage(r), cs = new Cutscene(s), p = r.player, x = p.x, z = p.z;
  const fired = [];
  cs.play(r, testShot({ cues: [{ at: 1, id: 'a' }, { at: 2.5, id: 'b' }], onCue: (c, info) => fired.push([c.id, info.skipped]) }));
  // Held from before the start: 1.5 s of it does nothing.
  for (let i = 0; i < 90; i++) assert.equal(frame(r, s, cs, idle(r), { skip: true }), null);
  assert.equal(cs.state, 'playing');
  assert.ok(Math.abs(cs.t - 1.5) < 1e-6, 'the camera ran on under the stale hold');
  assert.deepEqual(fired, [['a', false]]);
  // Let go, then hold again: just short of a second is not enough.
  frame(r, s, cs, idle(r));
  const t0 = cs.t;
  for (let i = 0; i < Math.round(SKIP_HOLD / DT) - 2; i++) frame(r, s, cs, idle(r), { skip: true });
  assert.equal(cs.state, 'playing');
  assert.ok(cs.view().hold > 0.9 && cs.view().hold < 1, 'the plate shows the hold filling');
  frame(r, s, cs, idle(r), { skip: true }); frame(r, s, cs, idle(r), { skip: true });
  assert.equal(cs.state, 'handoff', 'a full second skips');
  assert.ok(cs.t === 3 && t0 < 2.5, 'to the last key');
  assert.deepEqual(fired, [['a', false], ['b', true]], 'the cue not yet reached still fires, marked skipped');
  assert.equal(s.cam.mode, 'shoulder');
  // The handoff runs its 1.2 s; still locked, then control.
  let out = null, frames = 0, last = null;
  while (out !== 'control' && frames < 200) {
    assert.ok(r.cutscene, 'locked through the handoff');
    last = { ...s.cam.free };
    out = frame(r, s, cs, mash(r)); frames++;
  }
  assert.equal(out, 'control');
  assert.ok(Math.abs(frames * DT - HANDOFF_TIME) < 2 * DT, `handoff took ${frames} frames`);
  assert.equal(s.cam.free, null, 'cam.free cleared');
  assert.equal(r.cutscene, null, 'input free again');
  assert.deepEqual([p.x, p.z], [x, z], 'the operator has not moved');
  // pad A is a skip input too, read straight from the pad.
  assert.equal(skipHeld({ keys: new Set(), standardPad: () => ({ buttons: { [PAD.A]: { pressed: true } } }) }), true);
  assert.equal(skipHeld({ keys: new Set(['Escape']), standardPad: () => null }), false);
});

test('after the handoff the camera is in the shoulder pose behind the operator, with no teleport cut', () => {
  const r = prologue(), s = stage(r), cs = new Cutscene(s), p = r.player;
  for (let i = 0; i < 30; i++) s.updateCamera(r, idle(r), DT, ASPECT);
  s.eyeCut = false;
  let cuts = 0;
  cs.play(r, testShot());
  let prev = null, jump = 0, out = null;
  for (let i = 0; i < 600 && out !== 'control'; i++) {
    out = frame(r, s, cs, idle(r));
    if (s.eyeCut) cuts++;
    s.eyeCut = false;
    const c = s.cam;
    if (prev && cs.state !== 'playing') jump = Math.max(jump, Math.hypot(c.ex - prev[0], c.ey - prev[1], c.ez - prev[2]));
    prev = [c.ex, c.ey, c.ez];
  }
  assert.equal(out, 'control');
  // The frame after control: updateCamera alone, cam.mode 'shoulder', blend 1.
  s.updateCamera(r, idle(r), DT, ASPECT);
  const c = s.cam;
  assert.equal(c.mode, 'shoulder'); assert.equal(c.blend, 1); assert.equal(c.free, null);
  const want = shoulderPose(r.world, s.px, s.py, s.pz, c.yaw, c.pitch);
  for (const k of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz']) assert.ok(Math.abs(c[k] - want[k]) < 1e-9, `${k}: ${c[k]} vs ${want[k]}`);
  assert.equal(c.fov, SHOULDER_FOV);
  // Facing north from the hatch: the view looks north (-z), the eye south of the operator.
  assert.ok(Math.abs(c.yaw) < 1e-9 && c.ez > p.z && c.tz < p.z, 'behind the operator, looking north');
  assert.equal(cuts, 0, 'the 30 m teleport cut never fired');
  assert.ok(jump < 0.6, `the handoff is a move, not a cut (largest step ${jump.toFixed(3)} m)`);
  assert.ok(Math.hypot(c.ex - prev[0], c.ey - prev[1], c.ez - prev[2]) < 0.05, 'the first frame of play is the last frame of the handoff');
  // V still toggles to the tactical view afterwards (main.js toggleCamera is unchanged).
  assert.match(main, /toggleCamera\(\) \{[\s\S]*?c\.mode = 'top'/);
});

test('Esc pauses a cutscene and the paused timeline does not advance or resume on its own', () => {
  // Esc in play, with nothing open, is a pause (mode-shell), whatever the camera is doing.
  assert.equal(escapeAction({ state: 'prologue', paused: false, stall: false, map: false, bag: false }), 'pause');
  const r = prologue(), s = stage(r), cs = new Cutscene(s), fired = [];
  cs.play(r, testShot({ cues: [{ at: 1, id: 'a' }] , onCue: (c) => fired.push(c.id) }));
  for (let i = 0; i < 30; i++) frame(r, s, cs, idle(r));
  const t = cs.t, free = { ...s.cam.free }, simT = r.time;
  for (let i = 0; i < 600; i++) frame(r, s, cs, idle(r), { frozen: true, skip: i > 100 });
  assert.equal(cs.t, t, 'ten paused seconds: the timeline stood still');
  assert.equal(r.time, simT, 'and the raid with it');
  assert.deepEqual(fired, [], 'no cue fired while paused');
  for (const k of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz']) assert.equal(s.cam.free[k], free[k]);
  assert.equal(cs.state, 'playing', 'a hold through the pause skipped nothing');
  // Resumed with the skip key still down: it counts only once let go (as at the start).
  frame(r, s, cs, idle(r), { skip: true });
  assert.ok(cs.t > t && cs.view().hold === 0, 'the camera runs again, the stale hold does not count');
  // The frame loop passes the pause in: main.js's frozen covers the pause sheet, the map and the bag.
  assert.match(main, /const frozen = this\.paused \|\| this\.hud\.mapOpen \|\| this\.hud\.invOpen;/);
  assert.match(main, /this\.cutscene\.update\(dt, \{ frozen, skip: skipHeld\(input\)/);
  // Nothing resumes the game on its own: the only setPaused(false) calls are the player's.
  assert.ok(!/cutscene[^\n]*setPaused\(false\)/.test(main));
  // While a camera holds, V, Alt, M, Tab, G and X wait.
  assert.match(main, /if \(!this\.paused && !raid\.over && !this\.cutscene\.active\) \{\s*if \(input\.take\('KeyV'\)\)/);
});

test('the timeline eases between keys, cuts on a repeated time, and fires each cue once', () => {
  assert.throws(() => checkKeys([]), /at least one key/);
  assert.throws(() => checkKeys([{ at: 2, ex: 0, ey: 0, ez: 0, tx: 0, ty: 0, tz: 1 }, { at: 1, ex: 0, ey: 0, ez: 0, tx: 0, ty: 0, tz: 1 }]), /ascend/);
  const K = (at, x, extra) => ({ at, ex: x, ey: 10, ez: 0, tx: x, ty: 0, tz: -10, ...extra });
  const keys = [K(0, 0), K(2, 10, { ease: 'linear' }), K(2, 50), K(4, 60)];
  assert.equal(sampleKeys(keys, 1).ex, 5, 'linear half way');
  assert.equal(sampleKeys(keys, 1.999).ex < 10, true);
  assert.equal(sampleKeys(keys, 2).ex, 50, 'two keys at one time: a hard cut');
  assert.equal(sampleKeys(keys, 3).ex, 55, 'smoothstep is half way at the middle');
  assert.ok(Math.abs(sampleKeys(keys, 2.5).ex - 51.5625) < 1e-9, 'and eases in');
  assert.equal(sampleKeys(keys, 9).ex, 60, 'holds the last key');
  const f = sampleKeys([K(0, 0, { focus: { x: 0, z: 0 }, ext: 20 }), K(2, 0, { focus: { x: 100, z: 40 }, ext: 60 })], 1);
  assert.deepEqual([f.focus.x, f.focus.z, f.ext], [50, 20, 40], 'focus and shadow size travel with the camera');
  const r = prologue(), s = stage(r), cs = new Cutscene(s), seen = [];
  cs.play(r, { keys: [K(0, 150), K(1, 150)], handoff: false, cues: [{ at: 0, id: 'zero', run: () => seen.push('zero') }, { at: 0.5, id: 'half', run: () => seen.push('half') }], onEnd: (i) => seen.push(`end:${i.skipped}`) });
  assert.deepEqual(seen, ['zero'], 'a cue at 0 fires on the first frame');
  for (let i = 0; i < 120; i++) frame(r, s, cs, idle(r));
  assert.deepEqual(seen, ['zero', 'half', 'end:false']);
  assert.equal(cs.state, 'held', 'without a handoff the camera holds its last key');
  assert.ok(r.cutscene && s.cam.free, 'still locked, still framed: the next shot or release() follows');
  cs.release();
  assert.ok(!r.cutscene && !s.cam.free && !cs.active);
});

test('the HUD leaves during a camera and comes back at the handoff; the skip plate shows after 2 s', () => {
  const r = prologue(), s = stage(r), cs = new Cutscene(s);
  assert.deepEqual(cs.view(), { active: false, hud: 'shown', plate: false, hold: 0 });
  cs.play(r, testShot());
  assert.equal(cs.view().hud, 'out');
  for (let i = 0; i < Math.round(SKIP_PLATE_AT / DT) - 3; i++) frame(r, s, cs, idle(r));
  assert.equal(cs.view().plate, false, 'no plate in the first two seconds');
  for (let i = 0; i < 4; i++) frame(r, s, cs, idle(r));
  assert.equal(cs.view().plate, true);
  for (let i = 0; i < 60; i++) frame(r, s, cs, idle(r));
  assert.equal(cs.state, 'handoff');
  assert.deepEqual([cs.view().hud, cs.view().plate], ['in', false], 'the HUD fades in through the handoff');
  // On the page: classes on the HUD root, a plate outside it, locked slots dimmed.
  const cls = () => { const set = new Set(); return { set, toggle: (c, on) => (on ? set.add(c) : set.delete(c)), contains: (c) => set.has(c) }; };
  const slot = (name) => ({ dataset: { slot: name }, classList: cls() });
  const slots = { m1: slot('m1'), m2: slot('m2'), s: slot('s'), r: slot('r'), scan: slot('scan'), med: slot('med') };
  const bar = { firstElementChild: slots.m1, querySelector: (q) => (q === '.skill.potion' ? slots.med : slots[q.match(/data-slot="(\w+)"/)[1]]) };
  const root = { classList: cls(), querySelector: (q) => (q === '#skillBar' ? bar : null) };
  const made = [];
  const doc = { body: { append: (el) => made.push(el) }, createElement: () => ({ classList: cls(), setAttribute() {}, addEventListener() {}, set innerHTML(h) { this.html = h; }, querySelector: () => ({ style: {} }) }) };
  const v = new CutsceneView(doc);
  const r2 = prologue();
  r2.locks = { ...openLocks(), scan: true, m2: true, ult: true };
  v.update({ active: false, hud: 'shown', plate: false, hold: 0 }, root, r2);
  assert.deepEqual(Object.entries(slots).filter(([, e]) => e.classList.contains('locked')).map(([k]) => k), ['m2', 'r', 'scan'], 'only the locked verbs dim');
  r2.cutscene = { id: 'x' };
  v.update({ active: true, hud: 'out', plate: true, hold: 0.4 }, root, r2);
  assert.ok(root.classList.contains('cinematic'));
  assert.equal(made.length, 1, 'the plate is built once, outside the HUD');
  assert.match(made[0].html, /Hold to skip/);
  assert.ok(Object.values(slots).every((e) => e.classList.contains('locked')), 'a camera locks every slot');
  v.update({ active: true, hud: 'in', plate: false, hold: 0 }, root, r2);
  assert.ok(!root.classList.contains('cinematic') && root.classList.contains('cinematicIn'));
  v.update({ active: false, hud: 'shown', plate: false, hold: 0 }, root, null);
  assert.ok(!root.classList.contains('cinematic') && !root.classList.contains('cinematicIn'), 'dropped mid-camera: the HUD comes back');
  assert.ok(Object.values(slots).every((e) => !e.classList.contains('locked')), 'and no slot keeps a lock glyph');
  assert.deepEqual(LOCK_SLOTS, { fire: 'm1', m2: 'm2', dodge: 's', ult: 'r', scan: 'scan', med: 'med' });
  // Flat technical style: plain plates, a mono label, a drawn padlock; the touch pause button stays.
  assert.match(css, /#skipPlate \{[^}]*background: var\(--panel\); border: 1px solid var\(--edge\);[^}]*font: 11px var\(--mono\)/);
  assert.match(css, /\.skill\.locked::after/);
  assert.match(css, /#hud\.cinematic > \.raidHeader > :not\(#touchMenu\)/);
  assert.match(css, /html\.cinematic canvas#overlay \{ opacity: 0;/, 'the reticle and world bars leave with the HUD');
});

test('a wide shot\'s focus and extent put the shadow square over what it frames (R18)', () => {
  const r = prologue(), s = stage(r), p = r.player;
  for (let i = 0; i < 10; i++) s.updateCamera(r, idle(r), DT, ASPECT);
  // A wide test shot over the pad, about 180 m north of the operator at the hatch.
  const c = s.cam, lz = pd.lz;
  c.free = { ex: lz.x - 4, ey: 24, ez: lz.z + 38, tx: lz.x, ty: 9, tz: lz.z - 20, fov: 0.7, ext: 70, focus: { x: lz.x, z: lz.z - 4 } };
  s.updateCamera(r, idle(r), DT, ASPECT);
  assert.ok(Math.hypot(lz.x - p.x, lz.z - p.z) > 170);
  // The ground the camera frames: rays through a screen grid onto the pad's level (9 m), out to 110 m.
  const framed = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 2; j++) {
    const nx = i / 4, ny = j / 4;
    const d = [0, 1, 2].map((k) => c.fwd[k] + c.right[k] * nx * c.tanX + c.up[k] * ny * c.tanY);
    if (d[1] >= -0.02) continue;
    const t = (9 - c.ey) / d[1];
    if (t * Math.hypot(...d) > 110) continue;
    framed.push([c.ex + d[0] * t, 9, c.ez + d[2] * t]);
  }
  assert.ok(framed.length > 20, `${framed.length} framed ground points`);
  const inside = (sf) => {
    const m = () => new Float32Array(16), lvp = keyLightFrame(m(), m(), m(), sf.x, sf.z, sf.ext);
    return framed.filter(([x, y, z]) => [0, 1].every((row) => Math.abs(lvp[row] * x + lvp[4 + row] * y + lvp[8 + row] * z + lvp[12 + row]) <= 1)).length;
  };
  const withFocus = shadowFrame(c, s.px, s.pz);
  assert.deepEqual([withFocus.x, withFocus.z, withFocus.ext], [lz.x, lz.z - 4, 70]);
  assert.equal(inside(withFocus), framed.length, 'every framed point lies in the shadow square');
  const old = shadowFrame({ ...c, free: { ...c.free, focus: null } }, s.px, s.pz);
  assert.deepEqual([old.x, old.z], [s.px, s.pz], 'without a focus it stays on the operator, as before');
  assert.equal(inside(old), 0, 'which would leave the whole wide shot unshadowed');
  // The game cameras keep their squares: 70 m top-down, 95 m over the shoulder, 14 m a bare free camera.
  assert.deepEqual(SHADOW_EXT, { top: 70, shoulder: 95, free: 14 });
  assert.equal(shadowFrame({ free: null, shoulder: false }, 1, 2).ext, 70);
  assert.equal(shadowFrame({ free: null, shoulder: true }, 1, 2).ext, 95);
  assert.deepEqual(shadowFrame({ free: { ex: 0 }, shoulder: true }, 1, 2), { x: 1, z: 2, ext: 14 });
});

test('shake moves the camera, never the aim', () => {
  const r = prologue(), s = stage(r);
  Object.assign(s.cam, { mode: 'shoulder', blend: 1, yaw: 0.3, pitch: 0.1 });
  for (let i = 0; i < 10; i++) s.updateCamera(r, idle(r), DT, ASPECT);
  const still = s.aimPoint(0, 0, r), stillTop = (() => { s.cam.mode = 'top'; s.cam.blend = 0; s.updateCamera(r, idle(r), 0, ASPECT); return s.aimPoint(0.3, -0.2, r); })();
  Object.assign(s.cam, { mode: 'shoulder', blend: 1 });
  s.updateCamera(r, idle(r), 0, ASPECT);
  let moved = 0;
  for (let i = 0; i < 20; i++) {
    s.cam.shake = 0.9;
    const before = [s.cam.ex, s.cam.ey, s.cam.ez];
    s.updateCamera(r, idle(r), 0, ASPECT);
    moved = Math.max(moved, Math.hypot(s.cam.ex - s.cam.steady.ex, s.cam.ey - s.cam.steady.ey, s.cam.ez - s.cam.steady.ez));
    const a = s.aimPoint(0, 0, r);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(a[k] - still[k]) < 1e-6, `shoulder aim ${k}: ${a[k]} vs ${still[k]}`);
    void before;
  }
  assert.ok(moved > 0.01, 'the drawn camera does shake');
  Object.assign(s.cam, { mode: 'top', blend: 0 });
  s.cam.shake = 0.9;
  s.updateCamera(r, idle(r), 0, ASPECT);
  const a = s.aimPoint(0.3, -0.2, r);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(a[k] - stillTop[k]) < 1e-6, 'tactical aim under the cursor holds too');
});

test('district, hub and Annex cameras: the shoulder pose helper is exactly the game camera', () => {
  const worlds = { district: generateDistrict(5, 0), annex: generateWorld(5, { annex: true }), hub: generateWorld(5, { hub: true }) };
  for (const [name, w] of Object.entries(worlds)) {
    const r = new Raid({ world: w, seed: 5, classId: 'rifleman', tier: 1, mode: name === 'annex' ? 'tutorial' : name === 'hub' ? 'hub' : 'raid' });
    const s = stage(r);
    s.px = r.player.x; s.pz = r.player.z;
    for (const yaw of [0, 1.1, 2.7, -2]) for (const pitch of [-0.3, 0.16, 0.6]) {
      Object.assign(s.cam, { mode: 'shoulder', blend: 1, yaw, pitch });
      s.updateCamera(r, idle(r), DT, ASPECT);
      const want = shoulderPose(w, s.px, s.py, s.pz, yaw, pitch);
      // (lerp at blend 1 can differ from its end by one rounding step.)
      for (const k of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz']) assert.ok(Math.abs(s.cam[k] - want[k]) < 1e-9, `${name} ${k}`);
      // Top-down is the tactical formula of 3.14: 60 degree pitch, looking north.
      Object.assign(s.cam, { mode: 'top', blend: 0 });
      s.updateCamera(r, idle(r), DT, ASPECT);
      const d = s.cam.dist;
      assert.ok(Math.abs(s.cam.ey - (d * 0.866 + s.py)) < 1e-9 && Math.abs(s.cam.ez - s.cam.tz - d * 0.5) < 1e-9, `${name} tactical`);
      assert.equal(s.cam.free, null);
    }
  }
});

test('main.js: one tick hook, a camera dropped when its raid or play ends, the runner built with the scene', () => {
  assert.match(main, /game\.cutscene = new Cutscene\(game\.scene\)/);
  assert.match(main, /if \(this\.cutscene\?\.active && \(!isPlayState\(this\.state\) \|\| this\.cutscene\.raid !== this\.raid\)\) \{\s*this\.cutscene\.stop\(\);\s*this\.cutsceneView\.update\(this\.cutscene\.view\(\), this\.hud\.root, null\);/, 'and the page gets its HUD back');
  const hook = main.indexOf('this.cutscene.update('), build = main.indexOf('scene.drawRaid(raid, sim, frozen ? 0 : dt, aspect,', hook);
  assert.match(main.slice(build, main.indexOf('this.hud.update', build)), /!this\.cutscene\.active/, 'cutscene motion must supersede an existing rail hold');
  assert.ok(hook > 0 && build > hook && build - hook < 400, 'the runner sets cam.free just before the camera is built');
  assert.match(main, /this\.cutsceneView\.update\(this\.cutscene\.view\(\), this\.hud\.root, raid\)/);
  // stop() leaves nothing behind.
  const r = prologue(), s = stage(r), cs = new Cutscene(s);
  cs.play(r, testShot());
  cs.stop();
  assert.ok(!cs.active && s.cam.free === null && r.cutscene === null);
});
