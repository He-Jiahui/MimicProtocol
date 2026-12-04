// Device sights, muzzle paths and cover, from the plan and over the shoulder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { castSkill } from '../src/sim/skills.js';
import { LOW_TOP } from '../src/sim/data.js';
import { Input } from '../src/ui/input.js';
import { field } from './field-touch-fixture.js';
import { MIN_ELEVATION, MAX_ELEVATION } from '../src/sim/gun.js';
import { SHAPE, MAT, INST_FLOATS } from '../src/sim/emit.js';
import { Scene, shoulderPose } from '../src/render/scene.js';
import { PAD, PAD_PLAY } from '../src/ui/pad.js';

const DT = 1 / 60;
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };
const stub = () => ({ globals: new Float32Array(8192), post: new Float32Array(64), opts: { shadows: true, textures: true }, height: 720, texReady: true });
// The training annex with its inner walls cleared: a flat yard 118 x 78 m.
function yard() { const w = generateWorld(7, { annex: true }); w.fillRect(41, 61, 159, 139, 0); return w; }
function sandbox(w, o = {}) {
  const raid = new Raid({ world: w, seed: 3, mode: 'sandbox', ...o }), p = raid.player;
  p.x = 60; p.z = 100; raid.world.place(p); p.crit = 0;
  return raid;
}
const bag = (raid, x, z, ay) => { const e = raid.spawnEnemy('dummy', x, z); e.hp = e.maxHp = 1e6; if (ay !== undefined) e.ay = ay; return e; };
const hurt = (e) => e.hp < e.maxHp;
// Fire one round from the operator along the bearing to (ax, az) with the given aim; step until it is gone.
function shot(raid, aim) {
  const p = raid.player, dx = aim.aimX - p.x, dz = aim.aimZ - p.z, l = Math.hypot(dx, dz), input = { ...idle, ...aim };
  raid.lastInput = input;
  raid.fireBullet(p.x + dx / l * 0.9, p.z + dz / l * 0.9, dx / l, dz / l, { dmg: 10, range: 46 });
  const pr = raid.projectiles[raid.projectiles.length - 1];
  let top = pr.y, steps = 0, wall = null;
  while (raid.projectiles.includes(pr) && steps < 200) {
    stepRaid(raid, DT, input); steps++; top = Math.max(top, pr.y);
    for (const ev of raid.events) if (ev.t === 'wallhit') wall = ev;
    raid.events.length = 0;
  }
  return { top, steps, wall };
}
// A frame-built scene looking at the raid, in either camera.
function view(raid, mode, o = {}) {
  const scene = new Scene(stub()), c = scene.cam;
  c.mode = mode; Object.assign(c, o);
  for (let i = 0; i < 30; i++) scene.build(raid, { aimX: raid.player.x + 1, aimZ: raid.player.z - 4, aimHeld: false }, DT, 16 / 9);
  return scene;
}
// The screen point (as ndc) of a world point.
function ndc(scene, x, y, z) { const o = [0, 0, 0]; assert.ok(scene.toScreen(x, y, z, 1600, 900, o)); return [o[0] / 1600 * 2 - 1, 1 - o[1] / 900 * 2]; }

test('aim: in the shoulder view the camera pitch drives the muzzle: aiming up fires up, on until range', () => {
  const w = yard(), raid = sandbox(w), p = raid.player;
  const scene = view(raid, 'shoulder', { yaw: Math.PI / 2, pitch: -0.6 });
  assert.equal(scene.cam.shoulder, true);
  const a = scene.aimPoint(0, 0, raid);
  assert.ok(a[0] > p.x + 20, 'the crosshair looks east');
  assert.ok(a[2] > 20, `and up: the aim is high in the air (${a[2].toFixed(1)} m), not flattened to the street`);
  const up = shot(raid, { aimX: a[0], aimZ: a[1], aimY: a[2], aimLine: true });
  assert.ok(up.top > 12, `the round climbs (${up.top.toFixed(1)} m)`);
  assert.equal(up.wall, null, 'nothing stops it in the open air');
  assert.ok(up.steps >= Math.floor(46 / 85 * 60) - 1, 'it keeps flying to its range');
  // A body up there on the crosshair is picked, and the round meets it.
  const flier = bag(raid, p.x + 12, p.z, 6);
  const s2 = view(raid, 'shoulder', { yaw: Math.PI / 2, pitch: 0 });
  const b = s2.aimPoint(...ndc(s2, flier.x, raid.aimHeightOf(flier), flier.z), raid);
  assert.equal(b[3], flier, 'the crosshair is on it');
  shot(raid, { aimX: b[0], aimZ: b[1], aimY: b[2], aimLine: true });
  assert.ok(hurt(flier), 'hit at its height');
  // Level fire passes under it.
  const under = bag(raid, p.x + 12, p.z + 3, 6);
  shot(raid, { aimX: under.x, aimZ: under.z, aimY: 1.3, aimLine: true });
  assert.ok(!hurt(under), 'a level round goes under a body aloft');
});

test('aim: the plan sight distinguishes a projected body, its shadow and empty street', () => {
  const raid = sandbox(yard()), p = raid.player, flier = bag(raid, p.x + 4, p.z - 9, 10.6);
  const scene = view(raid, 'top');
  const at = (y) => scene.aimPoint(...ndc(scene, flier.x, y, flier.z), raid);
  const body = at(raid.aimHeightOf(flier)), shadow = at(0);
  const fire = (a) => shot(raid, { aimX: a[0], aimZ: a[1], aimY: a[2] });
  assert.equal(shadow[3], null); assert.equal(shadow[2], 1.3);
  fire(shadow); assert.ok(!hurt(flier), 'clicking its shadow leaves the round at street height');
  shot(raid, { aimX: flier.x, aimZ: flier.z }); assert.ok(!hurt(flier), 'ground-only coordinates cannot borrow its altitude');
  const civ = raid.spawnEnemy('walker', p.x + 2, p.z - 4.5, { state: 'civ', isMimic: false });
  const hp = civ.hp;
  assert.equal(body[3], flier); assert.ok(body[2] >= flier.ay);
  fire(body); assert.ok(hurt(flier)); assert.equal(civ.hp, hp, 'raised fire passes over a pedestrian');
  shot(raid, { aimX: civ.x, aimZ: civ.z, aimY: 1.3 }); assert.ok(civ.hp < hp, 'a deliberate level round stops in them');
});

function controls(shoulder, options) {
  const raid = sandbox(yard(), options), scene = view(raid, shoulder ? 'shoulder' : 'top');
  const input = Object.assign(Object.create(Input.prototype), {
    keys: new Set(), sim: {}, mouse: { x: 800, y: 450, l: false, r: false }, dyaw: 0, dpitch: 0, locked: true,
    touch: { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, active: () => false }, planCursor: { x: 0, y: 0.2 },
  });
  globalThis.innerWidth = 1600; globalThis.innerHeight = 900;
  return { raid, scene, input, look: (dt = DT) => input.build(scene, raid, dt) };
}

// Use the actual device listeners. The window listener receives the original event target
// (canvas during free look, a separate surface when the player is operating a panel).
function mouseControls(t) {
  const listeners = {}, canvas = new EventTarget(), root = new EventTarget();
  const doc = Object.assign(new EventTarget(), { getElementById: () => root, documentElement: { classList: { toggle() {} } } });
  for (const [key, value] of Object.entries({ innerWidth: 1600, innerHeight: 900, document: doc,
    matchMedia: () => ({ matches: false }), addEventListener: (k, fn) => (listeners[k] ||= []).push(fn) })) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key); globalThis[key] = value;
    t.after(() => { if (prev) Object.defineProperty(globalThis, key, prev); else delete globalThis[key]; });
  }
  const raid = sandbox(yard()), scene = view(raid, 'shoulder'), input = new Input(canvas);
  const move = (dx, dy, target = canvas) => { for (const fn of listeners.pointermove) fn({ target,
    pointerType: 'mouse', clientX: 1440, clientY: 180, movementX: dx, movementY: dy }); };
  const frame = () => { const sim = input.build(scene, raid, DT); scene.updateCamera(raid, sim, input.touch.blocked ? 0 : DT, 16 / 9); input.endFrame(); return sim; };
  return { raid, scene, input, canvas, root, doc, move, frame };
}

test('aim: the unlocked shoulder mouse turns once and fires through the same frame’s centered world sight', t => {
  const { raid, scene, input, canvas, move, frame } = mouseControls(t), c = scene.cam, p = raid.player;
  input.requestLock(); // No Pointer Lock API on this canvas: the real rejection fallback.
  assert.ok(input.lockUnavailable && !input.locked);
  const yaw = c.yaw + 48 * 0.0024, pitch = c.pitch - 32 * 0.002;
  const expected = shoulderPose(raid.world, p.x, 0, p.z, yaw, pitch);
  const along = (expected.ey - 1.3) / Math.sin(pitch);
  const target = bag(raid, expected.ex + along * Math.sin(yaw) * Math.cos(pitch), expected.ez - along * Math.cos(yaw) * Math.cos(pitch));
  const press = new Event('mousedown'); Object.defineProperty(press, 'button', { value: 0 });
  canvas.dispatchEvent(press); move(48, -32);
  const sim = frame(); assert.ok(sim.m1); assert.equal(sim.aimPick, target.id, 'the newly sighted body supplies depth');
  assert.deepEqual([c.yaw, c.pitch], [yaw, pitch]);
  const px = []; assert.ok(scene.toScreen(sim.aimX, sim.aimY, sim.aimZ, 1600, 900, px));
  assert.ok(Math.hypot(px[0] - 800, px[1] - 450) < 0.01, `world hit projects to ${px.slice(0, 2)}`);
  assert.deepEqual([input.ndcX, input.ndcY], [0, 0]);
  stepRaid(raid, DT, sim); input.mouse.l = false;
  for (let j = 0; j < 60; j++) stepRaid(raid, DT, frame());
  assert.ok(hurt(target), 'the trigger hit the body under the center, not the parked cursor');
  assert.deepEqual([c.yaw,c.pitch], [yaw,pitch], '60 idle frames with the pointer still at (1440,180) do not steer');
  Object.assign(c, { mode: 'top', blend: 0 }); scene.updateCamera(raid, input.sim, DT, 16/9); frame();
  assert.deepEqual([input.ndcX,input.ndcY], [0.8,0.6], 'the same absolute position still aims in plan view');
  input.keys.add('AltLeft'); frame();
  assert.deepEqual([input.ndcX,input.ndcY], [0,0], 'temporary shoulder transitions center from the request');
});

test('aim: opening a sheet discards mouse and held-stick look; resume preserves the view until fresh input', t => {
  const { raid, scene, input, doc, canvas, root, move, frame } = mouseControls(t), c = scene.cam;
  doc.pointerLockElement = canvas; doc.dispatchEvent(new Event('pointerlockchange'));
  move(50, 15); frame(); const pose = [c.yaw,c.pitch];
  input.touch.blocked = true; input.keys.add('ArrowRight'); move(32, 20); frame();
  doc.pointerLockElement = null; doc.dispatchEvent(new Event('pointerlockchange'));
  for (let j = 0; j < 60; j++) { move(64,-32,root); frame(); }
  move(40, 20, root); input.touch.blocked = false; frame();
  assert.deepEqual([c.yaw,c.pitch],pose,'including the first unlocked resume frame with an arrow still held');
  assert.deepEqual([input.ndcX,input.ndcY],[0,0]);
  input.keys.clear(); frame(); move(-20, 0); frame(); assert.ok(Math.abs(c.yaw - (pose[0] - .048)) < 1e-12);
  Object.assign(c, {yaw: -2, pitch: 1});
  input.pressed.add('Home'); frame(); const restored = [c.yaw,c.pitch];
  assert.deepEqual(restored, [0,.18], 'no travel yet: return to the shoulder entry bearing');
  Object.assign(c, {yaw: 1, pitch: -1});
  input.setPadKeys({held:new Set([PAD.R3]),edges:new Set([PAD.R3])}, PAD_PLAY); frame();
  assert.deepEqual([c.yaw,c.pitch], restored, 'pressing R3 restores the same view in one frame');
});

test('aim: repeated recenter with live simulation restores a deliberate world bearing, never muzzle parallax', t => {
  const { raid, scene, input, move } = mouseControls(t), c = scene.cam, entry = c.yaw;
  const advance = (home = false) => {
    if (home) input.pressed.add('Home');
    const sim = input.build(scene, raid, DT); stepRaid(raid, DT, sim);
    scene.updateCamera(raid, sim, DT, 16 / 9); input.endFrame();
    assert.deepEqual([input.ndcX,input.ndcY],[0,0]);
  };
  const at = yaw => { assert.ok(Math.abs(c.yaw - yaw) < 1e-10, `expected ${yaw}, got ${c.yaw}`); assert.equal(c.pitch,.18); };
  advance(); move(180,95); advance(); assert.ok(Math.abs(c.yaw - entry) > .4);
  for (let n=0;n<6;n++) { advance(true); at(entry); advance(); }
  // The new travel direction comes from the player's command, not the muzzle's converged angle.
  move(-120,0); input.keys.add('KeyD'); advance(); const travel = c.yaw + Math.PI/2;
  assert.ok(Math.abs(travel - entry) > 1);
  for (let n=0;n<6;n++) { advance(true); at(travel); advance(); }
  input.keys.clear(); advance(); move(54,-70); advance(); assert.notEqual(c.yaw,travel);
  advance(true); at(travel);
  for (let n=0;n<60;n++) advance();
  const sim = input.sim, px = []; assert.ok(scene.toScreen(sim.aimX,sim.aimY,sim.aimZ,1600,900,px));
  assert.ok(Math.hypot(px[0]-800, px[1]-450) < .01, 'post-strafe camera follow settles on the center ray');
});

function touchField(t, shoulder = true) {
  const ctl = controls(shoulder), fieldUI = field(t);
  Object.assign(ctl.input, { touch: fieldUI.touch, touchMode: true, playerScreen: [] });
  ctl.look();
  return { ...ctl, ...fieldUI };
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
test('aim: shoulder drag integrates CSS pixels once, even across frames and release; the ray stays centered', t => {
  const { event, scene: { cam: c }, input, look, hud } = touchField(t);
  const { yaw, pitch } = c;
  assert.ok(event('pointerdown', 600, 170).defaultPrevented);
  assert.ok(!hud.classList.contains('aimOwned'), 'no tactical ring in shoulder view');
  event('pointermove', 624, 164); look(.1);
  event('pointermove', 630, 160); event('pointerup', 635, 158); assert.equal(look(.01).m1, false);
  for (let i=0;i<10;i++) look(.03);
  near(c.yaw, yaw + 35*.0045); near(c.pitch, pitch - 12*.0045);
  assert.deepEqual([input.ndcX,input.ndcY],[0,0]);
});

test('aim: the tactical ring retains fixed-stick bearing and reach for identical CSS-pixel drags', t => {
  const { touch, hud, event } = touchField(t, false);
  const start = { ...touch.direction };
  event('pointerdown', 826, 180); event('pointermove', 826, 180); event('pointerup', 826, 180);
  assert.deepEqual(touch.direction, start, 'clamping the base cannot aim on a stationary press');
  event('pointerdown', 540, 170); assert.ok(hud.classList.contains('aimOwned'));
  for (const [dx, dy] of [[1,0], [6,8], [-3,4], [0,-80]]) {
    event('pointermove', 540+dx, 170+dy);
    const distance = Math.hypot(dx,dy), length = distance/(64*.34); // MC2: 64 px fixed stick.
    if (length < .12) { assert.deepEqual(touch.direction,start); continue; }
    near(touch.direction.x,dx/distance); near(touch.direction.y,dy/distance);
    near(touch.direction.reach, Math.min(1,length)); near(touch.aim.y,touch.direction.y*touch.direction.reach);
  }
  const last = { ...touch.direction }; event('pointerup',540,90);
  assert.deepEqual(touch.direction,last); assert.deepEqual(touch.aim,{x:0,y:0}); assert.ok(!hud.classList.contains('aimOwned'));
  assert.ok(!touch.active('m1'));
});

test('aim: a mouse press cues a distant Latchcut target in both plan and shoulder views', () => {
  for (const shoulder of [false, true]) {
    const { raid, scene, input, look } = controls(shoulder, { classId: 'blade' });
    const p = raid.player, e = bag(raid, p.x + 1, p.z - 12);
    const [x,y] = ndc(scene, e.x, raid.aimHeightOf(e), e.z);
    assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1);
    input.locked = false;
    input.mouse = { x: (1+x)*800, y: (1-y)*450, r: true };
    p.momentum = 20; stepRaid(raid, DT, look());
    assert.equal(p.chain?.target, e);
  }
});

test('aim: mouse, keyboard, touch and right stick can look to both pitch stops without pulling the trigger', t => {
  for (const source of ['mouse', 'keyboard', 'touch', 'gamepad']) {
    const { scene, input, look, event } = source === 'touch' ? touchField(t) : controls(true);
    input.touchMode = source === 'touch'; input.locked = source === 'mouse';
    for (const sign of [-1, 1]) {
      if (source === 'gamepad') input.standardPad = () => ({ axes: [0, 0, 0, sign], buttons: [] });
      if (source === 'mouse') input.dpitch = 1e4 * sign;
      if (source === 'keyboard') input.keys = new Set([sign < 0 ? 'ArrowUp' : 'ArrowDown']);
      if (source === 'touch') {
        for (let pass=0; pass<4; pass++) {
          event('pointerdown',550,180); event('pointermove',550,180+sign*172); event('pointerup',550,180+sign*172); look();
        }
      }
      for (let i = 0; i < 100; i++) assert.equal(look().m1, false);
      assert.equal(-scene.cam.pitch, sign < 0 ? MAX_ELEVATION : MIN_ELEVATION);
    }
  }
});

test('aim: an unlocked shoulder fires down the center ray and an idle edge pointer never turns the view', t => {
  // Install actual pointer listeners. The canvas is also the bubbling window in this fixture.
  const canvas = new EventTarget(), root = new EventTarget();
  const doc = Object.assign(new EventTarget(), { getElementById: () => root, documentElement: { classList: { toggle() {} } } });
  const { raid, scene } = controls(true);
  for (const [key, value] of Object.entries({ document: doc, addEventListener: canvas.addEventListener.bind(canvas), matchMedia: () => ({ matches: false }) })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
    globalThis[key] = value;
  }
  const input = new Input(canvas), c = scene.cam;
  const move = (dx, dy, buttons = 0) => canvas.dispatchEvent(Object.assign(new Event('pointermove'), {
    pointerType: 'mouse', clientX: 1520, clientY: 135, movementX: dx, movementY: dy, buttons,
  }));
  const frame = () => { const s = input.build(scene, raid, DT); input.endFrame(); return s; };
  Object.assign(c, { yaw: 0, pitch: 0 }); scene.updateCamera(raid, {}, 0, 16/9);
  move(0, 0);
  for (let i = 0; i < 60; i++) frame();
  const projected = [];
  assert.ok(scene.toScreen(input.sim.aimX, input.sim.aimY, input.sim.aimZ, 1600, 900, projected));
  assert.ok(Math.hypot(projected[0]-800, projected[1]-450) < 0.01, `world aim at ${projected.slice(0,2)}`);
  assert.deepEqual([c.yaw, c.pitch, input.ndcX, input.ndcY], [0, 0, 0, 0]);
  move(100, -50); frame();
  assert.deepEqual([c.yaw, c.pitch], [.24, -.1]);
  // Middle mouse clutches the unlocked pointer. A panel owns all look, including
  // the right stick and mouse movement just before/after the lock is released.
  move(-100, 50, 4); frame();
  move(-100, 50); input.releaseLock(); input.touch.blocked = true;
  input.standardPad = () => ({ axes: [0,0,1,1], buttons: [] });
  for (let i = 0; i < 60; i++) { move(-16,12); frame(); }
  input.touch.blocked = false; input.standardPad = () => null; frame();
  assert.deepEqual([c.yaw, c.pitch], [.24, -.1]);
  const tRay = 19, target = bag(raid, c.ex + tRay*c.fwd[0], c.ez + tRay*c.fwd[2], c.ey + tRay*c.fwd[1] - 0.7);
  assert.equal(frame().aimPick, target.id);
  input.mouse.l = true;
  for (let i = 0; i < 24 && !hurt(target); i++) stepRaid(raid, DT, frame());
  assert.ok(hurt(target), 'a primary round actually hits the body in the centered sight');
});

test('aim: two short nearby shoulder taps recenter; a drag back to its start breaks the pair', t => {
  const { event, scene: { cam: c }, input, look } = touchField(t);
  const tap = (x,t0,duration=70,dx=0) => {
    event('pointerdown',x,160,1,'touch',undefined,t0);
    event('pointerup',x+dx,160,1,'touch',undefined,t0+duration); look();
  };
  const originalYaw = c.yaw; Object.assign(c,{ yaw:-1, pitch:.7 });
  tap(490,0); event('pointerdown',490,160,1,'touch',undefined,150);
  event('pointermove',530,160); event('pointermove',490,160); event('pointerup',490,160,1,'touch',undefined,200); look();
  assert.equal(c.pitch,.7); tap(490,250); assert.equal(c.pitch,.7);
  tap(490,621); assert.equal(c.pitch,.7,'301 ms since lift');
  tap(690,700); assert.equal(c.pitch,.7,'two distant taps do not form a pair');
  tap(690,780,251); assert.equal(c.pitch,.7,'a long press breaks the pair');
  tap(690,1100,250); tap(698,1650,250); assert.deepEqual([c.yaw,c.pitch],[originalYaw,.18]);
  c.pitch=.8; look(); assert.equal(c.pitch,.8,'recenter is consumed exactly once');
  input.pressed = new Set(['Home']); look(); assert.equal(c.pitch,.18);
});

test('aim: a coalesced out-and-back excursion cannot become the second recenter tap', t => {
  const { event, scene: { cam: c }, look } = touchField(t);
  c.pitch = .7;
  event('pointerdown', 550, 150); event('pointerup', 550, 150);
  event('pointerdown', 550, 150);
  event('pointermove', 550, 150, 1, 'touch', undefined, 30, [{ clientX: 570, clientY: 150 }]);
  event('pointerup', 550, 150); look(); assert.equal(c.pitch,.7);
});

test('aim: entering a vehicle drops outstanding shoulder drag; dismount requires a fresh aim press', t => {
  const { event, scene: { cam: c }, raid, touch, layer, look } = touchField(t);
  const yaw = c.yaw;
  event('pointerdown',550,160); event('pointermove',590,160);
  raid.driving = { yaw:0 }; look(); near(c.yaw,yaw); assert.ok(!layer.hasPointerCapture(1));
  assert.ok(!event('pointerdown',590,180,2).defaultPrevented);
  event('pointerdown',180,160,3); event('pointermove',210,170,3); assert.ok(look().steer > 0);
  raid.driving = null; event('pointermove',640,170); assert.equal(look().m1,false); near(c.yaw,yaw);
  assert.ok(touch.move.x > 0, 'aim mode changes preserve movement');
});

test('aim: a fresh touch input projects the operator on its first plan frame', (t) => {
  const canvas = new EventTarget();
  const stubs = { innerWidth: 800, innerHeight: 600, matchMedia: () => ({ matches: true }), addEventListener() {},
    document: Object.assign(new EventTarget(), { getElementById: () => canvas, documentElement: { classList: { toggle() {} } } }) };
  for (const [key, value] of Object.entries(stubs)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
    globalThis[key] = value;
  }
  const input = new Input(canvas);
  const scene = { cam: { blend: 0 }, toScreen(x, y, z, w, h, out) { out[0] = w / 2; out[1] = h / 2; out[2] = 1; return true; },
    aimPoint: (x, y) => [x, y, 0, null] };
  const frame = input.build(scene, { player: { x: 1, z: 2 } }, DT);
  assert.deepEqual(input.playerScreen, [400, 300, 1]);
  assert.ok(frame.aimZ > 0, 'the default touch bearing projects above the operator');
});

test('aim: plan stick places and leaves a cursor on screen; the bearing alone never acquires a flier', () => {
  const { scene, raid, input, look } = controls(false), p = raid.player;
  input.touchMode = true;
  const e = bag(raid, p.x + 4, p.z + 1, 10.6);
  const [x,y] = ndc(scene, e.x, 0, e.z); input.planCursor = { x, y };
  assert.equal(look().aimPick, 0); assert.equal(look().aimY, 1.3);
  input.touch.aim.x = 1; assert.equal(look().m1, false); assert.ok(input.ndcX > x);
  const at = input.ndcX; input.touch.aim.x = 0; look(); assert.equal(input.ndcX, at);
  const [bx,by] = ndc(scene, e.x, raid.aimHeightOf(e), e.z); input.planCursor = { x: bx, y: by };
  assert.equal(look().aimPick, e.id); assert.equal(look().m1, false);
  input.touch.active = (action) => action === 'm1'; assert.equal(look().m1, true);
});

test('aim: changing shoulder pitch allows the primary trigger to hit a Bellows during high cruise', () => {
  const { raid, scene, input, look } = controls(true), p = raid.player;
  scene.cam.pitch = 0; input.dpitch = -470; look(); input.dpitch = 0;
  const c = scene.cam, base = 10.6, along = (base + 0.55 - c.ey) / c.fwd[1];
  const ray = raid.spawnEnemy('bellows', c.ex + along * c.fwd[0], c.ez + along * c.fwd[2]);
  ray.ay = base; ray.atkCd = 10;
  const hp = ray.hp;
  assert.equal(look().aimPick, ray.id); assert.equal(look().m1, false);
  input.mouse.l = true;
  for (let i = 0; i < 20 && ray.hp === hp; i++) stepRaid(raid, DT, look());
  assert.ok(ray.hp < hp); assert.equal(ray.mode, 'circle'); assert.ok(ray.ay > 9.9);
  assert.equal(p.moving, false);
});

test('aim: the Piercing Line, grenades and blades meet bodies in three dimensions', () => {
  const w = yard();
  // Piercing Line: level, it passes under a body aloft and through one on the ground; raised, the reverse.
  const beam = (aim) => {
    const raid = sandbox(w), p = raid.player;
    const air = bag(raid, p.x, p.z - 10, 6), ground = bag(raid, p.x + 0.3, p.z - 5);
    p.face = -Math.PI / 2;
    raid.lastInput = { ...idle, aimX: p.x, aimZ: p.z - 10, ...aim };
    castSkill(raid, 'm2', raid.lastInput);
    return [hurt(air), hurt(ground), raid.events.filter((e) => e.t === 'beam')];
  };
  const level = beam({ aimY: 1.3 });
  assert.deepEqual(level.slice(0, 2), [false, true]);
  const raised = beam({ aimY: 6.55, aimLine: true });
  assert.deepEqual(raised.slice(0, 2), [true, false], 'raised to it, the beam is overhead at the body on the ground');
  assert.ok(raised[2].some((b) => b.y2 > b.y + 1), 'and is drawn climbing');
  // A grenade bursts on a body aloft in its arc; one landing on the ground does not reach one high up.
  const lob = (ay) => {
    const raid = sandbox(w, { classId: 'summoner' }), p = raid.player;
    const e = bag(raid, p.x, p.z - 6, ay);
    castSkill(raid, 'm1', { ...idle, aimX: p.x, aimZ: p.z - 12 });
    for (let i = 0; i < 40; i++) stepRaid(raid, DT, idle);
    return hurt(e);
  };
  assert.equal(lob(3.0), true, 'met on its arc');
  assert.equal(lob(7), false, 'over its arc and out of its burst');
  // A blade reaches 2.2 m over the operator's floor.
  const cut = (ay) => {
    const raid = sandbox(w, { classId: 'blade' }), p = raid.player, e = bag(raid, p.x, p.z - 1.6, ay);
    p.face = -Math.PI / 2;
    castSkill(raid, 'm1', { ...idle, aimX: p.x, aimZ: p.z - 5 });
    return hurt(e);
  };
  assert.equal(cut(1.5), true, 'low enough to cut');
  assert.equal(cut(3), false, 'out of reach');
});

test('aim: low obstacles have a height: a parapet catches a low shot while a level one passes', () => {
  const w = yard();
  w.fillRect(68, 99, 69, 102, 2); // a parapet across the line, three cells long
  assert.ok(w.raycast(62, 100.5, 76, 100.5, 0.6, 0.6, true, LOW_TOP) < 1, 'a round at 0.6 m is caught');
  assert.equal(w.raycast(62, 100.5, 76, 100.5, 1.3, 1.3, true, LOW_TOP), 1, 'one at chest height passes');
  assert.equal(w.raycast(62, 100.5, 76, 100.5, 0.6, 0.6), 1, 'sight lines and enemy shots still see past low cover');
  const raid = sandbox(w), p = raid.player;
  p.z = 100.5;
  const behind = bag(raid, 76, 100.5);
  const low = shot(raid, { aimX: 76, aimZ: 100.5, aimY: 0.4, aimLine: true });
  assert.ok(low.wall && low.wall.y < LOW_TOP && Math.abs(low.wall.x - 68) < 0.6, 'the low shot chips the parapet');
  assert.ok(!hurt(behind));
  shot(raid, { aimX: 76, aimZ: 100.5, aimY: 1.3, aimLine: true });
  assert.ok(hurt(behind), 'the level one passes over it');
});

test('aim: sentries, drones and the Barrage aim in three dimensions', () => {
  const w = yard();
  const raid = sandbox(w, { classId: 'summoner' }), p = raid.player;
  p.face = -Math.PI / 2;
  raid.castM2({ ...idle, aimX: p.x, aimZ: p.z - 3 }); // a post facing north
  const s = raid.summons[0];
  const near = bag(raid, s.x, s.z - 8, 6), high = bag(raid, s.x + 1, s.z - 15, 12); // 2D 15 m, true distance over 18 m
  let tracer = null;
  for (let i = 0; i < 90; i++) { stepRaid(raid, DT, idle); for (const ev of raid.events) if (ev.t === 'tracer' && !tracer) tracer = ev; raid.events.length = 0; }
  assert.ok(hurt(near), 'the sentry shoots the body aloft in its lane');
  assert.ok(!hurt(high), 'one out of its true range is left alone');
  assert.ok(tracer && tracer.y2 >= raid.bodySpan(near)[0] && tracer.target === near.id && tracer.y < 2, 'its tracer climbs from the gun to the body');
  // The Barrage's rounds climb to the deliberately held aim height.
  const rf = sandbox(w), q = rf.player, up = bag(rf, q.x, q.z - 10, 6);
  q.face = -Math.PI / 2;
  for (let i = 0; i < 30; i++) { stepRaid(rf, DT, { ...idle, aimX: q.x, aimZ: q.z - 10, aimY: 6.55, aimLine: true, ult: i === 0 }); rf.events.length = 0; }
  assert.ok(hurt(up));
});

test('aim: a canopy blocks raised player and sentry fire, but allows level fire below it', () => {
  const w = yard(), data = new Float32Array(INST_FLOATS);
  data.set([65, 5.6, 100, MAT.GLOSS + 16, 4, 0.12, 4, 0, 0, 0, 0, 1]);
  w.shapes[SHAPE.BOX].data = data;
  const raid = sandbox(w), e = bag(raid, 71, 100, 10.6), aim = { aimX: e.x, aimZ: e.z, aimY: raid.aimHeightOf(e) };
  const post = raid.addSummon('sentry', 60, 100, 20, undefined, { lane: 0 });
  const shotUp = shot(raid, aim); assert.ok(shotUp.wall); assert.ok(Math.abs(shotUp.wall.y - 5.54) < 0.01); assert.ok(!hurt(e));
  assert.equal(raid.summonCovers(post, e), false);
  e.ay = 0; shot(raid, { ...aim, aimY: 1.3 }); assert.ok(hurt(e));
  e.hp = e.maxHp; e.ay = 10.6; e.z += 7; post.z += 7; post.cd = 0;
  assert.equal(raid.summonCovers(post, e), true); raid.updateSummons(DT); assert.ok(hurt(e));
  e.ay += 6; assert.equal(raid.summonCovers(post, e), false, 'outside true distance');
});

test('aim: a grazing, steep round enters the body before the closest point on its footprint', () => {
  const raid = sandbox(yard()), p = raid.player;
  const flier = bag(raid, p.x + 2.65, p.z, 8.4);
  const k = Math.tan(MAX_ELEVATION);
  raid.lastInput = { ...idle, aimX: p.x + 6, aimZ: p.z, aimY: 1.3 + 6 * k };
  raid.fireBullet(p.x, p.z, 1, 0, { range: 12, dmg: 10 });
  const pr = raid.projectiles[0];
  raid.updateProjectiles(0.3);
  assert.ok(hurt(flier), 'the near side was struck as the round climbed past');
  assert.ok(pr.y < 1.3 + 12 && Math.abs(Math.hypot(pr.y - 1.3, pr.x - p.x) - 12) < 1e-7, 'flight stops at its true range even inside a long step');
});

test('blur and hidden-page interruption clear held and pending actions in every input mode; focus never resumes', context => {
  const win = new EventTarget(), canvas = new EventTarget(), doc = Object.assign(new EventTarget(), {
    getElementById: () => canvas, documentElement: {classList:{toggle(){}}},
  });
  for (const [k, v] of Object.entries({document:doc, addEventListener:win.addEventListener.bind(win), innerHeight:600, innerWidth:800, matchMedia:()=>({matches:false})})) {
    const old=Object.getOwnPropertyDescriptor(globalThis,k); globalThis[k]=v;
    context.after(()=>{if (old) Object.defineProperty(globalThis,k,old); else delete globalThis[k];});
  }
  const input=new Input(canvas); let pauses=0; input.onInterrupt=()=>{pauses++;};
  for (const [locked,touch] of [[false,false],[true,false],[false,true]]) {
    input.locked=locked; input.touchMode=touch;
    for (const hidden of [false,true]) {
      const before=pauses; input.pressed.add('Escape'); input.keys.add('KeyW'); input.mouse.l=true; input.touch.taps.add('m1');
      if (hidden) { doc.hidden=true; doc.dispatchEvent(new Event('visibilitychange')); }
      else win.dispatchEvent(new Event('blur'));
      assert.equal(pauses,before+1); assert.deepEqual([input.keys.size,input.pressed.size,input.mouse.l,input.touch.taps.size],[0,0,false,0]);
      doc.hidden=false; doc.dispatchEvent(new Event('visibilitychange')); win.dispatchEvent(new Event('focus')); assert.equal(pauses,before+1);
    }
  }
});
