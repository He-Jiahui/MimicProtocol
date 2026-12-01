// PR-F4 (t390u, Wave 1b): the prologue's set pieces, props and lights (DESIGN.md 7.6, 7.5, 2.3,
// 2.5 P-S1 and the third rescue of P-T6, 2.10 decision 5, 7.9's helicopter stand-in, 3.14; ALLOC
// PR-F4 and contract H5). Every piece stands at its anchor; the boulder's seven pieces come to rest
// against the cut's walls clear of the 4 m passage the simulation opens; the wreck's explosion,
// 0.9 shake, flash and fin fold all start on the frame its event is handled; no frame along the
// route asks for more than MAX_LIGHTS point lights; the lights on the route stay inside the tree
// belt. The rolling hill and the forest are PR-F3's and are not touched (their tests stay green).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, SHAPE, INST_FLOATS } from '../src/sim/world.js';
import { SUB, MAT } from '../src/sim/emit.js';
import { PROLOGUE_SEED, breakBoulder, openMistGate } from '../src/sim/prologue-world.js';
import {
  blowWreck, boulderRest, boulderWhole, footprint, BOULDER_PIECES, BOULDER_BLAST, WRECK_BLAST, FIN_FOLD, finPose, LOOKOUT, WING, wingPose, trunkBottom,
  qRot, PAD_PAINT, POST,
} from '../src/sim/prologue-props.js';
import { setPieceState, setPieceLightList, setPieceLights, beaconPulse, strobeOn, heloPose } from '../src/render/prologue-props.js';
import { aircraftPoses, AIRCRAFT } from '../src/render/prologue-aircraft.js';
import { terrainAt, distanceTo } from '../src/sim/terrain.js';
import { Raid } from '../src/sim/raid.js';
import { prologueRaidOptions, makePrologueStub } from '../src/sim/prologue-mode.js';
import { Scene } from '../src/render/scene.js';
import { GO, MAX_LIGHTS } from '../src/render/shaders.js';

const w = generateWorld(PROLOGUE_SEED, { prologue: true });
const S = w.size, D = w.prologueData;
const walk = Uint8Array.from(w.reach, (v) => (v ? 1 : 0));   // every cell the route ever opens
const cellOf = (x, z) => Math.floor(z) * S + Math.floor(x);
const stub = () => ({ globals: new Float32Array(8192), post: new Float32Array(64), opts: { shadows: true, textures: true }, height: 720, texReady: true });
const prologue = () => new Raid(prologueRaidOptions({ world: w, script: makePrologueStub() }));
const frame = (s, raid, dt = 1 / 60) => s.build(raid, { aimX: raid.player.x, aimZ: raid.player.z - 4, aimHeld: false }, dt, 16 / 9);
const fire = (raid, what, more = {}) => raid.emit({ t: 'prologue', what, ...more });
// Hand the raid's new events to the scene, as the game's frame does, and clear them.
const handle = (s, raid) => { const ev = raid.events.slice(); s.handleEvents(raid.events); raid.events.length = 0; return ev; };

// Static instances of a shape whose centre lies within r (in x and z) of a point.
function statics(shape, x, z, r, pick = () => true) {
  const d = w.shapes[shape].data, out = [];
  for (let o = 0; o < d.length; o += INST_FLOATS) if (Math.hypot(d[o] - x, d[o + 2] - z) <= r && pick(d, o)) out.push(o);
  return out;
}
// Instances the scene drew this frame within r of a point (any shape).
function drawn(s, x, z, r) {
  let n = 0;
  for (let k = 0; k < s.counts.length; k++) { const d = s.dyn[k]; for (let i = 0; i < s.counts[k]; i++) { const o = i * INST_FLOATS; if (Math.hypot(d[o] - x, d[o + 2] - z) <= r) n++; } }
  return n;
}

test('every set piece of 7.6 stands at its anchor, on the ground there, and no anchor moved', () => {
  // The armory section round its anchor in the hollow, the tail section round the wreck, a cabin
  // tube at each far wreck: dozens of plates each, within their sections' reach.
  assert.ok(statics(SHAPE.BOX, D.armory.x, D.armory.z, 7).length > 40, 'the armory section');
  assert.ok(statics(SHAPE.CYL, D.wreck.x + 3, D.wreck.z - 1.5, 4).length >= 4, 'the tail cone');
  assert.ok(statics(SHAPE.CYL, D.wreck.x - 2.5, D.wreck.z + 2, 2).length >= 2, 'the tail engine');
  for (const side of ['west', 'east']) assert.ok(statics(SHAPE.BOX, D.wrecks[side].x, D.wrecks[side].z, 6).length > 30, side + ' cabin');
  // Seats thrown clear round each cabin.
  for (const side of ['west', 'east']) assert.ok(statics(SHAPE.BOX, D.wrecks[side].x, D.wrecks[side].z, 10, (d, o) => d[o + 16] === SUB.FABRIC && Math.hypot(d[o] - D.wrecks[side].x, d[o + 2] - D.wrecks[side].z) > 3).length >= 7, side + ' seats');
  // A post at each waypoint, waist high, with its reflective band; the cells stay walkable.
  for (const p of D.waypoints) {
    const posts = statics(SHAPE.CYL, p.x, p.z, 0.01, (d, o) => d[o + 5] > 1 && d[o + 16] === SUB.TIMBER);
    assert.equal(posts.length, 1, 'a post at ' + p.x + ', ' + p.z);
    assert.ok(Math.abs(w.shapes[SHAPE.CYL].data[posts[0] + 1] - (p.y + POST.h / 2)) < 1e-6, 'standing on the waypoint floor');
    assert.equal(statics(SHAPE.CYL, p.x, p.z, 0.01, (d, o) => d[o + 3] - 16 === MAT.EMISSIVE).length, 1, 'its band');
    assert.equal(w.grid[cellOf(p.x, p.z)], 0);
  }
  // The remains (2.10 decision 5): a harness and a helmet at each of the three, on the ground there,
  // and nothing else (no decal, no blood colour).
  for (const r of D.remains) {
    const straps = statics(SHAPE.BOX, r.x, r.z, 1.2, (d, o) => d[o + 16] === SUB.FABRIC), helmet = statics(SHAPE.SPHERE, r.x, r.z, 1.2);
    assert.ok(straps.length >= 4 && helmet.length >= 1, 'remains at ' + r.x + ', ' + r.z);
    const y = terrainAt(w, r.x, r.z);
    for (const o of straps) assert.ok(Math.abs(w.shapes[SHAPE.BOX].data[o + 1] - y) < 0.3);
  }
  // The pad's faded ring and H lie on its concrete and nowhere else.
  const paint = statics(SHAPE.BOX, D.lz.x, D.lz.z, 30, (d, o) => d[o + 16] === SUB.APRON);
  assert.ok(paint.length > PAD_PAINT.segs * 0.6, 'the ring and the H');
  for (const o of paint) {
    const d = w.shapes[SHAPE.BOX].data;
    assert.ok(Math.hypot(d[o] - D.lz.x, d[o + 2] - D.lz.z) < D.lz.r - 1.5 && Math.abs(d[o + 1] - D.lz.y) < 0.02);
  }
  // The lookout frame: 9 m of steel beside the pad, just off the shoulder (never on the route),
  // in the line of the path up the spur, standing on the hill there.
  const g = terrainAt(w, LOOKOUT.x, LOOKOUT.z);
  const frameTop = statics(SHAPE.BOX, LOOKOUT.x, LOOKOUT.z, 2.5).map((o) => w.shapes[SHAPE.BOX].data[o + 1]);
  assert.ok(Math.max(...frameTop) > g + LOOKOUT.h - 0.2 && Math.max(...frameTop) < g + LOOKOUT.h + 0.2, 'its roof at 9 m');
  assert.ok(Math.hypot(LOOKOUT.x - D.lz.x, LOOKOUT.z - D.lz.z) > 12 + LOOKOUT.base * 1.5 && Math.hypot(LOOKOUT.x - D.lz.x, LOOKOUT.z - D.lz.z) < 22);
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) assert.equal(walk[cellOf(LOOKOUT.x + dx, LOOKOUT.z + dz)], 0, 'the frame stands off the route');
  // The wing panel rests against the trunk's west end, clear of the trail's cells.
  const P = wingPose(w, D.tree);
  for (const [x, z] of footprint([2.2, 0.28, WING.z1 - WING.z0], P)) assert.equal(walk[cellOf(x, z)], 0, 'wing corner at ' + x.toFixed(2) + ', ' + z.toFixed(2));
  assert.ok(Math.abs(WING.z0 - (D.tree.z + 0.6)) < 0.1, 'its north end against the trunk');
  // The trunk: 11 m, 0.8 m thick, its underside 1.1 m over the gap's floor, rising to the rock in the east.
  assert.ok(Math.abs(trunkBottom(D.tree, D.tree.x) - (D.tree.y + D.tree.gap.h)) < 1e-9);
  assert.ok(trunkBottom(D.tree, D.tree.x1) > trunkBottom(D.tree, D.tree.x0));
  // No anchor moved (7.3, H1).
  assert.deepEqual([D.armory.x, D.armory.z, D.hatch.x, D.hatch.z, D.box.x, D.box.z, D.signal.x, D.signal.z, D.boulder.x, D.boulder.z, D.wreck.x, D.wreck.z, D.lz.x, D.lz.z], [150, 268, 150, 263, 150, 189, 153, 188, 150, 173, 186, 116, 150, 78]);
});

test('the pieces an event changes are drawn at their anchors: the case, the boulder, the fin, the teammates', () => {
  const raid = prologue(), s = new Scene(stub());
  frame(s, raid);
  assert.ok(drawn(s, D.box.x, D.box.z, 0.6) >= 6, 'the case and its strobe');
  assert.equal(drawn(s, D.signal.x, D.signal.z, 0.6), 0, 'no signal point before it is placed');
  assert.ok(drawn(s, D.boulder.x, D.boulder.z, 2.5) >= 7, 'the boulder, whole');
  for (const m of D.mates) assert.ok(drawn(s, m.x, m.z, 1.6) >= 20, 'a teammate at ' + m.x + ', ' + m.z);
  // The case goes when a script says it has been taken.
  raid.setPieces = { case: false };
  frame(s, raid);
  assert.equal(drawn(s, D.box.x, D.box.z, 0.6), 0);
  // The signal point once placed.
  fire(raid, 'signalPlaced'); handle(s, raid); frame(s, raid);
  assert.ok(drawn(s, D.signal.x, D.signal.z, 0.6) >= 14, 'the mast, its tripod and its ring');
});

test('P-S1: the boulder breaks into seven pieces that rest against the cut\'s walls, clear of the 4 m passage the simulation opens', () => {
  const raid = prologue(), s = new Scene(stub()), B = D.boulder;
  frame(s, raid);
  for (const i of B.cells) assert.equal(raid.world.grid[i], 1, 'shut before');
  assert.equal(BOULDER_PIECES.length, 7);
  // The whole stands in the cut's mouth, 4 m across.
  const whole = boulderWhole(B);
  for (const p of whole) assert.ok(p.x > B.rect.x0 - 0.5 && p.x < B.rect.x1 + 0.5 && p.z > B.rect.z0 - 0.5 && p.z < B.rect.z1 + 0.5);
  breakBoulder(raid);
  const ev = handle(s, raid);
  // The break is an explosion with a 0.35 shake (3.14), on the frame of the 'boulder' event.
  assert.ok(ev.some((e) => e.t === 'prologue' && e.what === 'boulder'));
  const ex = ev.find((e) => e.t === 'explode');
  assert.ok(ex && ex.shake === 0.35 && ex.shake === BOULDER_BLAST.shake && ex.x === B.x && ex.z === B.z && ex.y > B.y + 1, 'explode, 0.35, above the floor (no scorch)');
  assert.ok(Math.abs(s.cam.shake - 0.35) < 1e-9);
  // The passage: every cell of the 4 m cut is walkable once G1 (behind the boulder) and G2 (its
  // north mouth) are open too, and the pack's spawns are reachable from the case.
  openMistGate(raid, 'G1', { instant: true }); openMistGate(raid, 'G2', { instant: true });
  for (let z = 158; z < 175; z++) for (let x = B.rect.x0; x < B.rect.x1; x++) assert.equal(raid.world.grid[z * S + x], 0, 'passage cell ' + x + ', ' + z);
  // Where the pieces come to rest: each turned footprint outside the passage, on the outcrops'
  // rock (cells that are never walkable), and every piece on the side it fell to.
  const rest = boulderRest(w, B);
  rest.forEach((p, i) => {
    const f = footprint(BOULDER_PIECES[i].k, p), side = BOULDER_PIECES[i].side;
    for (const [x, z] of f) {
      assert.ok(side < 0 ? x <= B.rect.x0 : x >= B.rect.x1, 'piece ' + i + ' reaches into the passage at ' + x.toFixed(3));
      assert.ok(z >= 158 && z < 174, 'piece ' + i + ' stays by the cut\'s walls');
      assert.equal(walk[cellOf(x, z)], 0, 'piece ' + i + ' over walkable ground');
    }
    assert.ok(Math.min(...f.map(([x]) => Math.abs(x - (side < 0 ? B.rect.x0 : B.rect.x1)))) < 0.1, 'piece ' + i + ' rests against its wall');
  });
  // The drawn pieces at rest are exactly those: after the flight, nothing the scene draws in the cut
  // stands over the passage above knee height, and seven stone pieces lie at the rest poses.
  for (let k = 0; k < 90; k++) frame(s, raid);
  let inPassage = 0, atRest = 0;
  const d = s.dyn[SHAPE.BOX];
  for (let i = 0; i < s.counts[SHAPE.BOX]; i++) {
    const o = i * INST_FLOATS;
    if (d[o + 16] !== SUB.STONE || d[o + 2] < 157 || d[o + 2] > 176) continue;
    if (rest.some((p) => Math.hypot(d[o] - p.x, d[o + 1] - p.y, d[o + 2] - p.z) < 1e-3)) atRest++;
    else if (d[o] > B.rect.x0 && d[o] < B.rect.x1) inPassage++;
  }
  assert.equal(atRest, 7);
  assert.equal(inPassage, 0);
});

test('third rescue: the wreck explosion, the 0.9 shake, the flash and the fin fold start on the frame the wreck event is handled', () => {
  const raid = prologue(), s = new Scene(stub());
  s.opts.shake = 1;
  frame(s, raid);
  const before = setPieceLightList(raid, s.time).filter((L) => Math.hypot(L[0] - D.wreck.x, L[2] - D.wreck.z) < 6);
  assert.deepEqual(before.map((L) => L[3]), [7, 6, 5], 'small flames until the third rescue');
  const finAt = (fold) => qRot(finPose(D, fold).q, [0, 1, 0]);
  assert.deepEqual(finAt(0).map((v) => +v.toFixed(9)), [0, 1, 0], 'the fin stands');
  // One call, one frame: the H5 event and its explosion together.
  const t0 = raid.time;
  assert.equal(blowWreck(raid), true);
  const ev = handle(s, raid);
  const wreck = ev.find((e) => e.t === 'prologue' && e.what === 'wreck'), boom = ev.find((e) => e.t === 'explode');
  assert.ok(wreck && boom, 'both on the same frame');
  assert.equal(raid.wreckBlown, t0);
  assert.equal(boom.r, WRECK_BLAST.r); assert.equal(boom.r, 14);
  assert.equal(boom.shake, 0.9);
  assert.deepEqual([boom.x, boom.z], [D.wreck.x, D.wreck.z]);
  // The frame that handled them: the 0.9 kick, the flash at the wreck, the fold's clock started.
  assert.ok(Math.abs(s.cam.shake - 0.9) < 1e-9, 'shake 0.9');
  assert.ok(s.flashes.some((f) => Math.hypot(f.x - D.wreck.x, f.z - D.wreck.z) < 1 && f.radius >= 40), 'the flash');
  assert.equal(setPieceState(raid).wreck, s.time, 'the fold and the fire start now');
  // The next build (that same frame's drawing): the fire is high and the fin has begun to fold.
  frame(s, raid);
  const high = setPieceLightList(raid, s.time).filter((L) => Math.hypot(L[0] - D.wreck.x, L[2] - D.wreck.z) < 6);
  assert.deepEqual(high.map((L) => L[3]), [24, 17, 17], 'the tail burns high');
  // The fin's own top, as drawn: find the T-tail plate (4.4 m across) and see it lean north.
  const tailplane = () => { const d = s.dyn[SHAPE.BOX]; for (let i = 0; i < s.counts[SHAPE.BOX]; i++) { const o = i * INST_FLOATS; if (Math.abs(d[o + 6] - 4.4) < 1e-6 && Math.abs(d[o + 4] - 1.3) < 1e-6) return [d[o], d[o + 1], d[o + 2]]; } return null; };
  const t1 = tailplane(), standing = qRot(finPose(D, 0).q, [0, 1, 0]);
  assert.ok(t1 && standing[1] === 1);
  for (let k = 0; k < Math.ceil(FIN_FOLD.time * 60) + 5; k++) frame(s, raid);
  const t2 = tailplane();
  assert.ok(t2[1] < t1[1] - 2 && t2[2] < t1[2] - 2, 'the fin folded down to the north: ' + t1.map((v) => v.toFixed(2)) + ' -> ' + t2.map((v) => v.toFixed(2)));
  // And it stays high for the rest of the prologue; a second call does nothing.
  for (let k = 0; k < 600; k++) frame(s, raid, 0.1);
  assert.deepEqual(setPieceLightList(raid, s.time).filter((L) => Math.hypot(L[0] - D.wreck.x, L[2] - D.wreck.z) < 6).map((L) => L[3]), [24, 17, 17]);
  assert.equal(blowWreck(raid), false);
  assert.equal(raid.events.length, 0);
});

test('no frame along the route needs more than MAX_LIGHTS point lights, with every set piece lit at once', () => {
  assert.equal(MAX_LIGHTS, 40);
  const raid = prologue(), s = new Scene(stub());
  frame(s, raid);
  // Everything on at once, which no beat of the story does: the worst case.
  for (const what of ['signalPlaced', 'signalLit', 'lzLit', 'heloArrive']) fire(raid, what);
  breakBoulder(raid); blowWreck(raid);
  handle(s, raid);
  const all = setPieceLightList(raid, s.time + 12);
  assert.ok(all.length >= 20 && all.length <= 24, 'about 24 set-piece lights (7.5): ' + all.length);
  // The shortest walk from the hatch to the pad over everything the route ever opens.
  const prev = new Int32Array(S * S).fill(-1), start = cellOf(D.hatch.x, D.hatch.z), goal = cellOf(D.lz.x, D.lz.z), q = [start];
  prev[start] = start;
  for (let h = 0; h < q.length && prev[goal] < 0; h++) {
    const i = q[h];
    for (const j of [i - 1, i + 1, i - S, i + S]) if (j >= 0 && j < S * S && walk[j] && prev[j] < 0) { prev[j] = i; q.push(j); }
  }
  const route = [];
  for (let i = goal; i !== start; i = prev[i]) route.push(i);
  assert.ok(route.length > 150);
  let worst = 0, samples = 0;
  for (let k = 0; k < route.length; k += 3) {
    const i = route[k], x = (i % S) + 0.5, z = Math.floor(i / S) + 0.5;
    for (const mode of ['shoulder', 'top']) {
      raid.player.x = x; raid.player.z = z; raid.world.place?.(raid.player);
      s.cam.mode = mode; s.cam.blend = mode === 'shoulder' ? 1 : 0; s.cam.free = null;
      s.flashes.length = 0;
      for (let f = 0; f < 12; f++) s.flash(x + f, 2, z, [1, 1, 1], 10, 2, 5);   // more flashes than the frame takes
      frame(s, raid);
      const g = s.r.globals, pieces = setPieceLights(s, raid, s.time).length, flashes = Math.min(8, s.flashes.length);
      const need = 1 + flashes + s.extra.length + pieces;   // the prologue sheet has no static light
      assert.equal(w.blocks.reduce((n, b) => n + b.lights.length, 0), 0);
      assert.ok(need <= MAX_LIGHTS, 'needs ' + need + ' at ' + x + ', ' + z);
      assert.equal(g[GO.misc], need, 'every light the frame wants is in it at ' + x + ', ' + z);
      worst = Math.max(worst, need); samples++;
    }
  }
  assert.ok(samples > 100 && worst <= MAX_LIGHTS);
});

test('the lights on the route reach no further than the tree belt; only the far cabins burn beyond it', () => {
  const raid = prologue();
  raid.setPieces = { signal: { x: D.signal.x, z: D.signal.z }, signalLit: true, lz: true, helo: 'arrive' };
  breakBoulder(raid); blowWreck(raid);
  const { d } = distanceTo(S, walk), BELT = 12;
  const far = (x, z) => (x < 0 || z < 0 || x >= S || z >= S ? Infinity : d[cellOf(x, z)]);
  const cabins = ['west', 'east'].map((k) => D.wrecks[k]);
  for (const t of [0, 3, 7, 11, 20]) {
    for (const L of setPieceLightList(raid, t)) {
      const cabin = cabins.some((c) => Math.hypot(L[0] - c.x, L[2] - c.z) < 8);
      let worst = far(L[0], L[2]);
      for (let a = 0; a < 32; a++) worst = Math.max(worst, far(L[0] + Math.cos(a / 5.09) * L[3], L[2] + Math.sin(a / 5.09) * L[3]));
      if (cabin) assert.ok(far(L[0], L[2]) > BELT, 'a cabin fire lies beyond the belt, the "glow through the mist"');
      else assert.ok(worst <= BELT, 'light at ' + L[0].toFixed(1) + ', ' + L[2].toFixed(1) + ' (r ' + L[3] + ') reaches ' + worst.toFixed(1) + ' m past the route');
    }
  }
});

test('the states the H5 events drive: strobe, beacons, signal, teammates, landing zone, helicopter', () => {
  // The case strobe ticks once a second; a beacon pulses once every two seconds.
  let ticks = 0, pulses = 0, was = false, up = false;
  for (let t = 0; t < 10; t += 0.01) {
    const on = strobeOn(t); if (on && !was) ticks++; was = on;
    const k = beaconPulse(t) > 0.8; if (k && !up) pulses++; up = k;
  }
  assert.equal(ticks, 10); assert.equal(pulses, 5);
  const raid = prologue(), s = new Scene(stub());
  frame(s, raid);
  const lights = () => setPieceLightList(raid, s.time, 0.02);
  const near = (x, z, r = 1.5) => lights().filter((L) => Math.hypot(L[0] - x, L[2] - z) < r);
  // Cold at the armory and cyan, never warm: the work light and its spill.
  assert.equal(near(D.armory.x + 2.5, D.armory.z, 3).length, 1);
  for (const L of near(D.hatch.x, D.hatch.z + 1.6, 1)) assert.ok(L[6] >= L[4], 'no warm light at the armory');
  // The strobe, cyan; three amber beacons; no signal light, no green yet.
  assert.equal(near(D.box.x, D.box.z).length, 1);
  assert.deepEqual(near(D.box.x, D.box.z)[0].slice(4, 7), [0.45, 0.9, 1.0]);
  for (const m of D.mates) assert.deepEqual(near(m.x, m.z, 0.5)[0].slice(4, 7), [1.0, 0.62, 0.16]);
  assert.equal(near(D.signal.x, D.signal.z).length, 0);
  assert.equal(lights().filter((L) => L[5] === 1.0 && L[4] === 0.2).length, 0);
  // Placed: the mast stands unlit. Lit: the ring's cyan-white light.
  fire(raid, 'signalPlaced'); handle(s, raid);
  assert.equal(near(D.signal.x, D.signal.z).length, 0);
  fire(raid, 'signalLit'); handle(s, raid);
  assert.deepEqual(near(D.signal.x, D.signal.z)[0].slice(4, 7), [0.72, 0.95, 1.0]);
  // A teammate stood up loses the beacon; the others keep theirs.
  fire(raid, 'mateUp', { i: 1 }); handle(s, raid);
  assert.deepEqual(setPieceState(raid).up.map((v) => v !== null), [false, true, false]);
  assert.equal(near(D.mates[1].x, D.mates[1].z, 0.5).length, 0);
  assert.equal(near(D.mates[0].x, D.mates[0].z, 0.5).length, 1);
  // The landing zone: four green studs and the pad flood.
  fire(raid, 'lzLit'); handle(s, raid);
  assert.equal(lights().filter((L) => L[4] === 0.2 && L[5] === 1.0 && L[6] === 0.45).length, 4);
  assert.equal(lights().filter((L) => L[3] === 13 && L[4] === 0.86).length, 1, 'the pad flood');
  // The helicopter: in from the north, hovering over the pad, its searchlight a moving light that
  // finds the operator; lower to board; away north on lift-off, its light gone.
  assert.equal(heloPose(setPieceState(raid), s.time, D, raid.player), null);
  fire(raid, 'heloArrive'); handle(s, raid);
  const t0 = s.time, st = () => setPieceState(raid);
  const early = heloPose(st(), t0 + 1, D, raid.player), hover = heloPose(st(), t0 + 12, D, raid.player);
  assert.ok(early.z < D.lz.z - 50 && early.y > D.lz.y + 30, 'from the north, high');
  assert.ok(Math.hypot(hover.x - D.lz.x, hover.z - D.lz.z) < 0.01 && Math.abs(hover.y - (D.lz.y + 13)) < 0.5, 'over the pad');
  assert.ok(Math.hypot(hover.beam.x - raid.player.x, hover.beam.z - raid.player.z) < 0.01, 'the light on the operator');
  const a = heloPose(st(), t0 + 2, D, raid.player).beam, b = heloPose(st(), t0 + 4, D, raid.player).beam;
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2, 'the searchlight travels');
  fire(raid, 'board'); handle(s, raid);
  assert.ok(heloPose(st(), s.time + 6, D, raid.player).y < D.lz.y + 4);
  fire(raid, 'liftOff'); handle(s, raid);
  const gone = heloPose(st(), s.time + 14, D, raid.player);
  assert.ok(gone.z < D.lz.z - 200 && gone.y > D.lz.y + 60 && gone.beam.k === 0, 'up and away north');
  // A checkpoint restored without the events: the script's word stands.
  const again = prologue();
  again.setPieces = { case: false, signal: {}, signalLit: true, mates: [true, true, true], lz: true, helo: 'board' };
  again.boulderBroken = true; again.wreckBlown = 0;
  const r = setPieceState(again);
  assert.equal(r.case, false); assert.ok(r.signal && r.lit !== null && r.boulder !== null && r.wreck !== null && r.lz !== null && r.board !== null && r.lift === null);
  assert.deepEqual(r.up.map((v) => v !== null), [true, true, true]);
});

test('the aircraft: whole, and in the five sections the hill holds, each movable on its own', () => {
  assert.deepEqual(Object.keys(AIRCRAFT).sort(), ['armory', 'east', 'tail', 'west', 'wing']);
  const pose = { x: 150, y: 80, z: -50, yaw: 0.4 }, whole = aircraftPoses(pose), split = aircraftPoses(pose, { tail: { dz: 5 } });
  for (const k of Object.keys(AIRCRAFT)) if (k !== 'tail') assert.deepEqual(split[k], whole[k]);
  assert.ok(Math.hypot(split.tail.x - whole.tail.x, split.tail.z - whole.tail.z) > 4.9);
  // Four engines, navigation lights, lit windows.
  const parts = Object.values(AIRCRAFT).flatMap((s) => s.parts);
  assert.equal(parts.filter((p) => p.s === SHAPE.CYL && Math.abs(p.k[0] - 1.44) < 1e-9).length, 4);
  assert.ok(parts.filter((p) => p.m === MAT.EMISSIVE && p.e >= 4).length >= 4);
  assert.ok(parts.filter((p) => p.m === MAT.EMISSIVE && p.e < 4).length > 20);
  // Drawn only when a cutscene puts it up.
  const raid = prologue(), s = new Scene(stub());
  frame(s, raid);
  assert.equal(drawn(s, 150, -50, 40), 0);
  raid.prologueAircraft = { pose };
  frame(s, raid);
  assert.ok(drawn(s, 150, -50, 40) > 50);
});

test('districts, the hub and the Annex draw no set piece and no set-piece light', () => {
  for (const world of [generateWorld(20261125), generateWorld(20261125, { annex: true }), generateWorld(20261125, { hub: true })]) {
    const raid = new Raid({ world, seed: 1, mode: 'sandbox' }), s = new Scene(stub());
    frame(s, raid);
    assert.equal(setPieceLights(s, raid, s.time).length, 0);
    assert.equal(world.prologueData, undefined);
  }
});
