import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { applyImpulse } from '../src/sim/planar-motion.js';
import { castSkill } from '../src/sim/skills.js';
import { FIELD_PATTERNS } from '../src/sim/skill-data.js';
import { treeIssue } from '../src/sim/progress.js';
import { compileSkills } from '../src/sim/skill-build.js';

const world = generateWorld(20261125);
function setup(classId, tree = {}) {
  const r = new Raid({ world, mode: 'sandbox', classId, tree }), p = r.player;
  p.face = 0; p.crit = 0;
  const aim = { aimX: p.x + 5, aimZ: p.z, mx: 1, mz: 0 };
  r.lastInput = aim;
  const target = (dx, dz = 0, state = 'static') => {
    const e = r.spawnEnemy(state === 'static' ? 'dummy' : 'walker', p.x + dx, p.z + dz, { state, isMimic: state !== 'civ' });
    if (state === 'static') e.hp = e.maxHp = 1000;
    return e;
  };
  return { r, p, aim, target, cast: (slot) => castSkill(r, slot, aim) };
}
const fly = (r, n = 20) => { for (let i = 0; i < n; i++) r.updateProjectiles(1 / 60); };

const hostile = (target, dx, dz = 0) => { const e = target(dx, dz, 'hunt'); e.hp = e.maxHp = 1000; return e; };
const traps = (r) => r.areas.filter(a => a.kind === 'trap');

test('Seamwright: the basic is a melee thrust that shoves hostiles back and builds combo; three points load a trap charge', () => {
  const { r, p, aim, target, cast } = setup('seamwright');
  const m1 = r.skillBuild.slots.m1;
  assert.equal(m1.behavior, 'seamThrust'); assert.equal(m1.params.range, 3.4); assert.equal(m1.params.interval, 0.36);
  const far = target(8); cast('m1');
  assert.equal(r.projectiles.length, 0, 'no pin leaves the hand'); assert.equal(far.hp, 1000); assert.equal(p.comboPoints, 0);
  const e = hostile(target, 2); cast('m1');
  assert.equal(e.hp, 980); assert.equal(e.kx, 2 + 20 / 1000 * 16 + 5); assert.equal(e.kz, 0); assert.equal(p.comboPoints, 1);
  const d = target(1.6, 1.2, 'disguised'); cast('m1');
  assert.equal(d.cover, 40, 'a figure off the aim line is not struck'); assert.equal(p.comboPoints, 2);
  cast('m1'); assert.deepEqual([p.charges, p.comboPoints], [2, 0]);
  r.fillResource(); for (let i = 0; i < 4; i++) cast('m1');
  assert.deepEqual([p.charges, p.comboPoints], [6, 3], 'at full charges the third point waits for room');
  assert.ok(r.castM2(aim)); assert.deepEqual([p.charges, p.comboPoints], [6, 0], 'spending a charge pays the waiting combo');
  p.charges = 0; assert.equal(r.castM2(aim), false, 'no charge, no trap'); assert.equal(traps(r).length, 1);
});

test('Seam Thrust closes on the sighted hostile before striking; the double approaches from its own position', () => {
  const { r, p, aim, target, cast } = fieldRoom();
  const e = hostile(target, 8), start = p.x;
  aim.aimPick = 0; aim.aimX = e.x; cast('m1');
  assert.ok(!p.dash); assert.equal(p.x, start); assert.equal(e.hp, 1000, 'empty sight stays a standing thrust');
  cast('r'); const [s] = r.summons; s.cd = 99;
  const human = target(7, 1, 'disguised'); aim.aimPick = human.id; cast('m1'); assert.ok(!p.dash && !s.dash);
  aim.aimPick = e.id; p.iframes = 0; cast('m1');
  assert.ok(p.dash && s.dash); assert.equal(p.iframes, 0); assert.equal(p.cd.s, 0);
  r.movePlayer(0.1, aim, 0); r.updateSummons(0.1);
  assert.ok(p.x > start && s.x > start && s.dash && p.dash); assert.equal(e.hp, 1000);
  r.movePlayer(0.2, aim, 0); assert.equal(e.hp, 980); assert.ok(Math.abs(e.x - p.x - 3.4) < 1e-8);
  r.updateSummons(0.2); assert.equal(e.hp, 960); assert.equal(p.comboPoints, 1);
  assert.ok(!p.dash && !s.dash);
  e.x += 30; cast('m1'); assert.ok(p.dash.t <= 0.36); r.movePlayer(0.36, aim, 0);
  assert.equal(e.hp, 960, 'a distant sight pick cannot turn a thrust into a map-wide leap');
});

for (const [tree, delay, linger] of [[{}, 0.8, 12], [{ shortFuse: 1 }, 0.3, 6]]) {
  test(`Fuse Tack arms at ${delay} s and repeats every 2 s only during its ${linger} s triggered lifetime`, () => {
    const { r, p, aim, target } = setup('seamwright', tree);
    const human = target(5, 1, 'disguised'), civ = target(5, -1, 'civ'), hp = civ.hp;
    r.castM2(aim); const [trap] = traps(r);
    assert.deepEqual([trap.r, trap.delay, trap.life, r.skillBuild.slots.m2.params.blastInterval], [5.2, delay, 30, 2]);
    const e = hostile(target, 10.1);
    r.updateAreas(delay - 0.01); assert.equal(e.hp, 1000); e.x += 10;
    const novas = () => r.events.filter(ev => ev.cast === 'sparkNova');
    r.updateAreas(3); assert.ok(!trap.fired); assert.equal(novas().length, 0);
    e.x -= 10;
    const titan = r.spawnEnemy('titan', trap.x + 1, trap.z, { state: 'hunt' });
    const boss = r.spawnEnemy('matron', trap.x - 1, trap.z, { state: 'boss' });
    r.updateAreas(0.01);
    assert.deepEqual([e.hp, e.stunT, e.st.slowT], [960, 1.2, 2]);
    const ordinary = hostile(target, 14);
    r.playerHit(ordinary, 40, 'skill', { m2: true, fx: trap.x, fz: trap.z });
    assert.equal(ordinary.kx, 2 + 40 / 1000 * 16); assert.equal(e.kx, 2 * ordinary.kx); assert.equal(e.kz, 0);
    ordinary.dead = true;
    assert.deepEqual([titan.stunT || 0, boss.stunT || 0, titan.st.slowT, boss.st.slowT], [0, 0, 2, 2]);
    assert.equal(novas().length, 1); assert.equal(novas()[0].r, 5.2);
    e.x += 10; titan.dead = boss.dead = true;
    r.updateAreas(1.99); assert.equal(novas().length, 1);
    r.updateAreas(0.01); assert.equal(novas().length, 2, 'even an empty footprint repeats');
    e.x -= 10; r.updateAreas(2); assert.deepEqual([e.hp, novas().length], [920, 3]);
    r.updateAreas(linger - 4 + 0.01);
    assert.equal(novas().length, linger / 2, 'no blast at expiry or later');
    assert.equal(e.hp, 1000 - 40 * (linger / 2 - 1));
    assert.deepEqual([human.cover, human.stunT || 0, civ.hp, civ.st.slowT], [40, 0, hp, 0]);
    assert.ok(!r.areas.includes(trap)); const wreck = r.areas.find(a => a.kind === 'wreck');
    p.x = wreck.x; p.z = wreck.z; r.updateAreas(0.01); assert.equal(p.wreckage, 1);
    e.dead = true; p.x -= 5; r.fillResource(); r.castM2(aim); r.updateAreas(29.99);
    assert.ok(traps(r).length === 1 && !traps(r)[0].fired); r.updateAreas(0.02);
    assert.equal(traps(r).length, 0); assert.ok(r.areas.some(a => a.kind === 'wreck'));
  });
}

const fieldStep = (r, dt) => { r.time += dt; r.updateAreas(dt); };
function fieldRoom(tree) {
  const kit = setup('seamwright', tree), { r, p } = kit;
  r.world.fillRect(65, 90, 134, 112, 0); r.world.setFloor(65, 90, 134, 112, 0);
  p.x = 80; p.z = 100; r.world.place(p); kit.aim.aimX = p.x + 5; kit.aim.aimZ = p.z;
  return kit;
}

const sparks = (r, emitter) => r.areas.filter(a => a.kind === 'seamSpark' && a.emitterId === emitter.id);

test('mixed-owner sparks hit bodies on their spray, with the original share and per-body cooldown', () => {
  const { r, p, target, cast } = fieldRoom();
  cast('r'); const [s] = r.summons; s.x = p.x + 20; s.z = p.z; r.fillResource();
  r.powerMul = 0.5; castSkill(r, 'm2', { aimX: p.x, aimZ: p.z });
  const [a, b] = traps(r);
  // Both traps spray across their old connecting line. Co-located sparks deliberately overlap.
  r.rSpark.float = () => 0.25;
  a.fieldCharges = 2;
  const e = hostile(target, 0, 1.3), other = hostile(target, 20, 1.3), off = hostile(target, 10);
  const human = target(0, 1.3, 'disguised'), civ = target(20, 1.3, 'civ'), hp = civ.hp;
  const above = hostile(target, 0, 1.3); above.ay = 8;
  fieldStep(r, 0.6);
  assert.deepEqual([a.by, b.by, a.links, b.links], ['operator', 'double', [], []]);
  assert.deepEqual([sparks(r, a).length, sparks(r, b).length], [2, 1]);
  fieldStep(r, 0.01); assert.deepEqual([e.hp, other.hp], [1000, 1000], 'no instant hit at launch');
  fieldStep(r, 0.18);
  assert.deepEqual([e.hp, other.hp], [993, 986], 'overlapping contacts pay the emitter share only once');
  assert.ok(!a.fired && !b.fired);
  fieldStep(r, 0.02); // The independent blast arms and fires; measure the next field wave separately.
  assert.ok(a.fired && b.fired);
  const before = [e.hp, other.hp];
  fieldStep(r, 0.39); fieldStep(r, 0.01);
  assert.deepEqual([e.hp, other.hp], before);
  fieldStep(r, 0.18);
  assert.deepEqual([e.hp, other.hp], [before[0] - 7, before[1] - 14], 'the next wave can damage after the cooldown');
  assert.deepEqual([human.cover, civ.hp, off.hp, above.hp], [40, hp, 1000, 1000]);
});

test('Seamwright double draws lethal attacks, auto-casts when idle, and expires on its extended timer', () => {
  const { r, p, target, cast } = setup('seamwright');
  p.wreckage = 4; cast('r');
  const [dbl] = r.summons;
  assert.equal(dbl.t, 26); assert.equal(p.wreckage, 0); assert.equal(p.cd.r, 24);
  assert.equal(traps(r).length, 4, 'one trap per banked remnant, even without a target');
  const e = hostile(target, 3), d = target(3, 0.9, 'disguised');
  dbl.x = e.x - 2; dbl.z = e.z; dbl.face = 0;
  const before = [p.charges, p.comboPoints];
  r.updateSummons(0.25); assert.equal(e.hp, 980); assert.equal(d.cover, 40);
  r.updateSummons(0.3); assert.equal(traps(r).length, 5, 'one independent trap in addition to wreckage traps');
  assert.deepEqual([p.charges, p.comboPoints], before);
  assert.equal(r.choosePost(e, 3), dbl);
  r.strikeContact(e, dbl, 10000); r.hitPosts(dbl.x, dbl.z, 3, 10000);
  assert.ok(r.summons.includes(dbl)); assert.equal(dbl.t, 25.45);
  cast('r'); assert.equal(r.summons.length, 1); assert.ok(dbl.dead, 'recast replaces the original');
  assert.equal(r.summons[0].t, 20);
  r.updateSummons(19.99); assert.equal(r.summons.length, 1);
  r.updateSummons(0.01); assert.equal(r.summons.length, 0);
  assert.ok(compileSkills('seamwright', { gear: { cdr: 100 }, items: { coolant_spine: 100 } }).slots.r.params.cd >= 10);
});

test('Seamwright double mirrors successful thrust, tack and directional dodge on cast, independently of its AI', () => {
  const { r, p, aim, target, cast } = setup('seamwright');
  cast('r'); const [s] = r.summons;
  s.x = p.x; s.z = p.z + 4; s.cd = 99;
  const e = hostile(target, 2, 4);
  r.useSkills(0.01, { ...aim, m1: true, m2: true });
  assert.equal(e.hp, 980, 'a target only in reach of the copy takes the thrust on the input frame');
  assert.deepEqual([p.comboPoints, p.charges], [0, 0]);
  const [op, copy] = traps(r);
  assert.deepEqual([op.by, copy.by, copy.x, copy.z], ['operator', 'double', op.x, op.z + 4]);
  assert.deepEqual([op.links, copy.links], [[], []]);
  assert.equal(r.castM2(aim), false); assert.equal(traps(r).length, 2, 'a failed player cast has no copy');
  r.updateSummons(0.01); assert.equal(e.hp, 980);
  const x = s.x, z = s.z;
  r.useSkills(0.01, { ...aim, mx: -1, mz: 0, dodge: true });
  assert.ok(s.dash && p.dash); assert.equal(s.dash.vx, p.dash.vx);
  r.updateSummons(0.1); assert.equal(s.x, x - 2);
  r.updateSummons(0.1); assert.deepEqual([s.x, s.z, s.dash], [x - 4, z, null]);
});

test('Pattern Double pays its own thrust or Slip Step impulse and carries a lateral load independently', () => {
  for (const slot of ['s', 'm1']) {
    const { r, p, aim, target, cast } = fieldRoom();
    cast('r'); const [s] = r.summons; s.x = p.x; s.z = p.z;
    const e = target(8); aim.aimX = e.x; aim.aimPick = e.id;
    cast(slot);
    const operator = p.dash, copy = s.dash, t = copy.t, x = s.x, z = s.z;
    assert.notEqual(copy, operator);
    assert.equal(operator.px, 20); assert.equal(copy.px, 20);
    applyImpulse(copy, 0, 2);
    r.movePlayer(t, aim, 0); r.updateSummons(t);
    assert.ok(Math.abs(p.x - x - 20*t) < 1e-8 && Math.abs(s.x - p.x) < 1e-8);
    assert.ok(Math.abs(s.z - z - 2*t) < 1e-8); assert.equal(p.z, z);
    assert.deepEqual([copy.px, copy.pz, s.dash, p.dash], [0, 0, null, null]);
  }
});

test('a flying spark gains, moves and loses a distant field source without changing its identity', () => {
  const { r, p } = fieldRoom(); r.fillResource();
  const place = x => { p.x = x; r.world.place(p); assert.ok(r.castM2({ aimX: x, aimZ: p.z })); return traps(r).at(-1); };
  r.rSpark.float = () => 0.25;
  const emitter = place(90); fieldStep(r, 0.6);
  const [spark] = sparks(r, emitter); assert.ok(spark);
  const launch = spark.vx, far = place(115);
  fieldStep(r, 0.01); assert.ok(spark.vx > launch, 'new pole pulls from beyond the old 20 m cutoff');
  const vx = spark.vx; far.x = 65;
  fieldStep(r, 0.01); assert.ok(spark.vx < vx, 'the same source now pulls in the opposite direction');
  far.life = far.t;
  const coast = [spark.vx, spark.vz]; fieldStep(r, 0.01);
  assert.deepEqual([spark.vx, spark.vz], coast, 'only the emitter remains');
  assert.equal(sparks(r, emitter)[0], spark, 'no cancellation on loss of a pole');
  emitter.life = emitter.t; fieldStep(r, 0.01);
  assert.equal(sparks(r, emitter)[0], spark, 'the last spark outlives its emitter');
  assert.deepEqual([spark.vx, spark.vz], coast);
  fieldStep(r, spark.life - spark.t);
  assert.equal(sparks(r, emitter).length, 0, 'no residual damage source when its lifetime ends');
});

test('Seamwright cap covers both owners; a late operator remnant extends the active double and clone traps leave none', () => {
  const { r, p, aim, cast } = setup('seamwright');
  cast('r'); const [s] = r.summons; r.fillResource();
  for (let i = 0; i < 6; i++) assert.ok(r.castM2(aim));
  const [oldOp, oldClone] = traps(r);
  assert.equal(traps(r).length, 12);
  r.fillResource(); assert.ok(r.castM2(aim));
  assert.equal(traps(r).length, 12); assert.ok(!traps(r).includes(oldOp) && !traps(r).includes(oldClone));
  r.updateAreas(0.01);
  assert.ok(traps(r).every(a => a.links.length === 0), 'neither owner creates standing wires');
  assert.equal(r.areas.filter(a => a.kind === 'wreck').length, 1, 'only the retired operator trap drops wreckage');
  p.x = oldOp.x; p.z = oldOp.z;
  const newest = traps(r).at(-1); r.updateAreas(0.01);
  assert.equal(s.t, 21.5); assert.equal(p.wreckage, 0); assert.equal(traps(r).length, 12);
  assert.ok(traps(r).at(-1).id > newest.id && traps(r).at(-1).by === 'double');
  // Move away before the rest expire. No natural clone expiry can generate another remnant.
  p.x -= 5; const operators = traps(r).filter(a => a.by === 'operator').length;
  r.updateAreas(30.1); assert.equal(traps(r).length, 0);
  assert.equal(r.areas.filter(a => a.kind === 'wreck').length, operators);
});

test('Seamwright modifications: crowded thrusts pay per body, short fuses fire early, Scrap Step banks a charge and Wire Walker attracts sparks from the newest trap', () => {
  const { r, p, aim, target, cast } = fieldRoom({ crowdSeam: 1, shortFuse: 1, scrapStep: 1, wireWalker: 1 });
  target(2); target(2, 0.6); target(2, -0.6); cast('m1');
  assert.deepEqual([p.charges, p.comboPoints], [2, 0]);
  for (const e of r.enemies) e.dead = true;
  const e = hostile(target, 5); r.castM2(aim); const trap = r.areas.at(-1);
  r.updateAreas(0.31); assert.ok(trap.fired); r.updateAreas(5.7); assert.ok(r.areas.includes(trap)); r.updateAreas(0.31); assert.ok(!r.areas.includes(trap));
  cast('s'); assert.deepEqual([p.charges, p.wreckage], [0, 1]); cast('s'); assert.equal(p.wreckage, 1, 'no charge, nothing banked');
  e.dead = true; r.fillResource(); const far = { aimX: p.x + 5, aimZ: p.z + 4, mx: 1, mz: 0 };
  r.castM2(far); const newest = r.areas.at(-1);
  cast('r'); const dbl = r.summons.find(s => s.kind === 'double');
  assert.equal(dbl.t, 21.5, 'the banked wreckage paid for time');
  const copy = traps(r).at(-1); assert.equal(copy.by, 'double'); assert.ok(copy.id > newest.id);
  // At release both traps have exactly one ordinary source. Place the double sideways to that
  // axis so only the newest spark acquires a perpendicular velocity change on its first step.
  const dx = newest.x - copy.x, dz = newest.z - copy.z, distance = Math.hypot(dx, dz);
  assert.ok(distance > 0);
  const nx = -dz / distance, nz = dx / distance;
  dbl.x = copy.x + nx * 8; dbl.z = copy.z + nz * 8; dbl.cd = 99;
  const walker = hostile(target, dbl.x - p.x, dbl.z - p.z);
  fieldStep(r, 0.6);
  const [oldSpark] = sparks(r, newest), [newSpark] = sparks(r, copy);
  assert.deepEqual([sparks(r, newest).length, sparks(r, copy).length], [1, 1], 'the double adds force, not another shot');
  const sideways = spark => spark.vx * nx + spark.vz * nz;
  const oldSide = sideways(oldSpark), newSide = sideways(newSpark);
  fieldStep(r, 1 / 600);
  assert.ok(Math.abs(sideways(oldSpark) - oldSide) < 1e-8, 'older trap feels only the other trap');
  assert.ok(sideways(newSpark) - newSide > 0.01, 'newest trap also feels the double');
  assert.ok(!dbl.link); assert.equal(walker.hp, 1000);
  p.x = dbl.x; p.z = dbl.z;
  r.updateSummons(0.6); assert.equal(traps(r).filter(a => a.by === 'double').length, 1, 'no idle trap even in range');
  r.castM2(aim); assert.equal(traps(r).at(-1).by, 'double', 'Wire Walker still mirrors Fuse Tack');
});

const aimAt = (aim, e) => { aim.aimX = e.x; aim.aimZ = e.z; };
// The operator faces the cursor in play; the homing check below keeps the facing on purpose.
const markShot = (r, aim, e, cast) => { const p = r.player; aimAt(aim, e); p.face = Math.atan2(e.z - p.z, e.x - p.x); cast('m1'); fly(r); p.face = 0; };

test('Offset Reader: a dart steers onto the hostile at the cursor and marks it; one mark at a time; human-looking bodies are never locked or marked', () => {
  const { r, p, aim, target, cast } = setup('surveyor');
  const a = target(6, 1.5), b = target(6, -1.5);
  aimAt(aim, a); cast('m1'); const dart = r.projectiles.at(-1);
  assert.equal(dart.kind, 'readerDart'); assert.equal(dart.home, a); assert.equal(dart.vz, 0, 'launched along the facing');
  fly(r); assert.equal(a.hp, 979); assert.equal(a.st.offsetMark, true); assert.equal(b.hp, 1000);
  markShot(r, aim, b, cast); assert.equal(b.st.offsetMark, true); assert.equal(a.st.offsetMark, false); assert.deepEqual(p.readerMarks, [b]);
  const h = setup('surveyor'), d = h.target(4, 0, 'disguised'); aimAt(h.aim, d); h.cast('m1');
  assert.equal(h.r.projectiles.at(-1).home, undefined, 'no lock on a human-looking body');
  fly(h.r); assert.equal(d.cover, 19, 'an aimed dart still wears the disguise'); assert.ok(!d.st.offsetMark); assert.equal(h.p.readerMarks, undefined);
});

for (const [tree, radius] of [[{}, 5], [{ wideBreak: 1 }, 5.5]]) {
  test(`Offset Break locks each ${radius} m footprint for half a second and pays for empty and nonlethal blasts`, () => {
    const { r, p, aim, target, cast } = setup('surveyor', { secondIndex: 1, ...tree });
    const a = target(6, 4), b = target(6, -4);
    markShot(r, aim, a, cast); markShot(r, aim, b, cast);
    const edge = 4 + radius + a.r; // A dummy is hit when its body overlaps the blast.
    const near = target(6, edge - 0.01), far = target(6, edge + 0.01), human = target(7, 4.5, 'disguised');
    assert.ok(r.castM2(aim)); assert.equal(p.cd.m2, 1); assert.deepEqual(p.readerMarks, []);
    const blasts = () => r.events.filter((ev) => ev.t === 'explode');
    a.x += 40; b.x += 40; // both escape; the southern footprint is now empty
    r.updateAreas(0.49); assert.deepEqual([near.hp, p.deathMarks, blasts().length], [1000, 0, 0]);
    r.updateAreas(0.01); assert.deepEqual([near.hp, near.stunT, near.st.slowT], [976, 1.2, 2]);
    assert.deepEqual(blasts().map(e => [e.x, e.z, e.r]).sort(), [[a.x - 40, a.z, radius], [b.x - 40, b.z, radius]].sort());
    assert.equal(p.deathMarks, 2); assert.ok(!far.stunT && !human.stunT); assert.equal(human.cover, 40);
    assert.equal(a.hp, 979); assert.equal(b.hp, 979); assert.equal(r.castM2(aim), false);
  });
}

test('a marked death grants one mark immediately and its M2 grants the second only on detonation', () => {
  const { r, p, aim, target, cast } = setup('surveyor');
  const a = target(6), victim = target(7), survivor = target(7, 2), late = target(8, -1);
  markShot(r, aim, a, cast); r.killEnemy(a); victim.hp = 1; r.setCd('r', 22);
  assert.equal(a.st.offsetMark, false); assert.equal(p.deathMarks, 1);
  r.updateAreas(0.49); assert.equal(p.deathMarks, 1); assert.ok(!victim.dead);
  r.updateAreas(0.01); assert.ok(victim.dead); assert.equal(p.deathMarks, 2); assert.equal(p.cd.r, 19);
  p.cd.r = 11; r.killEnemy(survivor); assert.equal(p.deathMarks, 2); assert.equal(p.cd.r, 10);
  p.cd.r = 19; r.time += 1.3; r.killEnemy(late); assert.equal(p.deathMarks, 2); assert.equal(p.cd.r, 19);
});

test('an M2 kill pays only for the blast; marked deaths and their breaks respect the six-mark cap', () => {
  const { r, p, aim, target, cast } = setup('surveyor');
  const a = target(5); markShot(r, aim, a, cast); cast('m2'); a.hp = 1;
  r.updateAreas(0.5); assert.ok(a.dead); assert.equal(p.deathMarks, 1);
  const b = target(5); markShot(r, aim, b, cast); p.deathMarks = 6; r.killEnemy(b);
  assert.equal(p.deathMarks, 6); r.updateAreas(0.5); assert.equal(p.deathMarks, 6);
});

test('Datum Stake arms four pulses at its planted position; unmarked deaths neither pay nor arm a fuse', () => {
  const { r, p, target, cast } = setup('surveyor', { wideBreak: 1 });
  const tethered = target(18); p.deathMarks = 1; cast('r');
  const stake = tethered.readerTether, victim = target(4), edge = target(11);
  const fuses = () => r.areas.filter(a => a.kind === 'readerFuse');
  const blasts = () => r.events.filter(e => e.t === 'explode');
  r.killEnemy(tethered); assert.equal(tethered.readerTether, null); assert.ok(!stake.tethers.has(tethered));
  assert.equal(p.deathMarks, 0); assert.equal(fuses().length, 0);
  victim.hp = 1; p.x += 40;
  for (let i = 0; i < 4; i++) {
    r.updateAreas(i ? 2.25 : 2.75); assert.equal(fuses().length, 0); assert.equal(blasts().length, i);
    r.updateAreas(0.25); // 3, 6, 9 and 12 seconds after planting
    assert.deepEqual(fuses().map(a => [a.x, a.z, a.fy]), [[stake.x, stake.z, stake.fy]]);
    r.updateAreas(0.25); assert.equal(blasts().length, i);
    r.updateAreas(0.25); assert.equal(blasts().length, i + 1); assert.equal(fuses().length, 0);
    const { x, z, r: radius } = blasts().at(-1);
    assert.deepEqual([x, z, radius], [stake.x, stake.z, 11]);
    assert.deepEqual([edge.hp, edge.stunT, edge.st.slowT], [1000 - 24 * (i + 1), 1.2, 2]);
    assert.ok(victim.dead); assert.equal(p.deathMarks, 0); assert.ok(!edge.readerTether); assert.equal(p.cd.r, 22);
  }
  r.updateAreas(2.5); assert.ok(!r.areas.includes(stake)); assert.equal(fuses().length, 0);
  r.updateAreas(0.5); assert.equal(blasts().length, 4);
});

test('a pulse killing a marked tether pays for the marked death and arms M2 at the body', () => {
  const { r, p, aim, target, cast } = setup('surveyor');
  const a = target(5); markShot(r, aim, a, cast); p.deathMarks = 1; cast('r');
  const stake = a.readerTether; r.updateAreas(3.25); a.hp = 24;
  r.updateAreas(0.25); assert.ok(a.dead); assert.ok(!stake.tethers.has(a));
  assert.equal(a.readerTether, null); assert.equal(a.st.offsetMark, false); assert.equal(p.deathMarks, 1);
  assert.notEqual(a.x, stake.x);
  const blasts = () => r.events.filter(e => e.t === 'explode').map(e => [e.x, e.z, e.r]);
  assert.deepEqual(blasts(), [[stake.x, stake.z, 10]]);
  r.updateAreas(0.5); assert.equal(p.deathMarks, 2); assert.deepEqual(blasts(), [[stake.x, stake.z, 10], [a.x, a.z, 5]]);
});

test('Datum Stake spends old and new marks one per target, reserves excess, and releases at 15 s', () => {
  const { r, p, aim, target, cast } = setup('surveyor');
  const out = target(48), human = target(3, 1, 'disguised');
  assert.notEqual(cast('r'), false, 'can plant without a mark');
  const stake = r.areas.find(a => a.kind === 'stake'); assert.equal(stake.life, 15);
  p.deathMarks = 2; r.updateAreas(0.1); assert.equal(p.deathMarks, 2, 'no target to spend on');
  const far = target(29); r.updateAreas(0.1); assert.equal(far.readerTether, stake); assert.equal(p.deathMarks, 1);
  const a = target(5), next = target(7), waiting = target(9);
  r.updateAreas(0.1); assert.equal(a.readerTether, stake); assert.ok(!next.readerTether); assert.equal(p.deathMarks, 0);
  markShot(r, aim, a, cast); cast('m2'); r.updateAreas(0.5);
  assert.equal(next.readerTether, stake, 'the active stake spent the break payout'); assert.ok(!waiting.readerTether);
  r.killEnemy(a); assert.equal(p.deathMarks, 0, 'no refund even though both tethered and broken');
  r.updateAreas(0.1); assert.ok(!waiting.readerTether); assert.equal(p.deathMarks, 0);
  assert.ok(!out.readerTether && !human.readerTether); assert.equal(human.cover, 40);
  assert.equal(cast('r'), false, 'cooldown cuts cannot overlap active stakes');
  far.x = stake.x; far.z = stake.z; // Keep the held dummy inside all four pulses.
  for (let i = 0; i < 140; i++) r.updateAreas(0.1);
  assert.ok(r.areas.includes(stake)); r.updateAreas(0.2); assert.ok(!r.areas.includes(stake));
  assert.equal(far.readerTether, null); const hp = far.hp; r.updateAreas(1); assert.equal(far.hp, hp);
  assert.ok(Math.abs(hp - (1000 - 4 * 24 - 8 * 14.9)) < 1e-6, 'four pulses plus burn for only the held portion of the 15 s window');
  p.deathMarks = 1; target(4); r.updateAreas(0.5); assert.equal(p.deathMarks, 1);
  assert.equal(compileSkills('surveyor').slots.r.params.cd, 22);
});

test('Datum Stake accelerates over successive steps and pulls strong targets more weakly while burning both', () => {
  const { r, p, cast } = setup('surveyor');
  // Open footing so displacement measures only the pull, independent of enemy AI.
  p.x = 250; p.z = 395; r.world.place(p);
  const light = r.spawnEnemy('walker', 250, 387), heavy = r.spawnEnemy('titan', 250, 387);
  const start = light.z, hp = heavy.hp; p.deathMarks = 2; cast('r');
  assert.equal(light.z, start); assert.equal(heavy.z, start);
  r.updateAreas(0.1); const first = light.z - start;
  assert.ok(first > 0 && first < 0.1); assert.ok(heavy.z > start && heavy.z < light.z);
  r.updateAreas(0.1); assert.ok(light.z - start - first > first * 2);
  r.updateAreas(0.05); assert.equal(heavy.hp, hp - 2); r.updateAreas(0.25); assert.equal(heavy.hp, hp - 4);
});

test('Datum Stake cannot drag a hunter across the Shelter line or move one waiting there', () => {
  const r = new Raid({ world, classId: 'surveyor' }), p = r.player;
  p.x = 250; p.z = 404; r.world.place(p);
  const hunter = r.spawnEnemy('walker', 250, 399.9); p.deathMarks = 1; castSkill(r, 'r', {});
  for (let i = 0; i < 30; i++) { r.updateAreas(1 / 60); assert.notEqual(r.world.zoneAt(hunter.x, hunter.z), 0); }
  r.updateEnemies(1 / 60); assert.equal(hunter.mode, 'shelterWait'); const edge = hunter.z;
  for (let i = 0; i < 60; i++) { r.updateEnemies(1 / 60); r.updateAreas(1 / 60); assert.equal(hunter.z, edge); }
  assert.ok(hunter.hp < hunter.maxHp && !hunter.dead);
});

test('reader modifications hold a second mark, widen the break, back the dash out along aim and reach farther with the stake', () => {
  const { r, p, aim, target, cast } = setup('surveyor', { secondIndex: 1, wideBreak: 1, backsight: 1, longLine: 1 });
  const k = r.skillBuild.slots; assert.deepEqual([k.m1.params.marks, k.m2.params.radius, k.r.params.seek], [2, 5.5, 44]);
  const a = target(6, 2), b = target(6, -2), c = target(6, 0);
  markShot(r, aim, a, cast); markShot(r, aim, b, cast); markShot(r, aim, c, cast);
  assert.deepEqual(p.readerMarks, [b, c]); assert.equal(a.st.offsetMark, false);
  cast('s'); assert.ok(p.dash.vx < 0);
  const plain = setup('surveyor'); plain.cast('s'); assert.ok(plain.p.dash.vx > 0);
  const far = target(43, 0); p.deathMarks = 6; cast('r'); assert.ok(far.readerTether);
});

test('every hub pattern deploys with its advertised point budget and refuses one point short', () => {
  for (const [id, { tree }] of Object.entries(FIELD_PATTERNS)) {
    const points = Object.values(tree).reduce((n, rank) => n + rank, 0);
    assert.equal(treeIssue(id, tree, points), null);
    assert.equal(treeIssue(id, tree, points - 1).code, 'points');
    assert.deepEqual({ ...setup(id, tree).r.tree }, tree);
  }
});

test('Relay Pair slows on the last round and only readies the roll after consuming two bodies', () => {
  const { r, p, target, cast } = setup('rifleman', FIELD_PATTERNS.rifleman.tree);
  const a = target(3); cast('m1');
  for (const timer of r.timers.splice(0)) { timer.fn(); fly(r); }
  assert.equal(a.st.supp, 2); assert.equal(a.st.slowT, 1.5);
  p.cd.s = 3; cast('m2'); assert.equal(p.cd.s, 3);
  const b = target(5); a.st.supp = b.st.supp = 1; cast('m2'); assert.equal(p.cd.s, 0);
});

test('Running Catch primes a finisher and a sideways lunge passes a disguise', () => {
  const { r, p, aim, target, cast } = setup('blade', FIELD_PATTERNS.blade.tree);
  r.fragments.push({ x: p.x, z: p.z, t: 2 }); r.updateFragments(0.01); assert.equal(p.combo, 2);
  const d = target(0, 1, 'disguised'), e = target(0, 1.1);
  aim.mx = 0; aim.mz = 1; cast('s'); assert.ok(p.dash.vz > 0); assert.equal(p.dash.vx, 0); p.dash.onStep();
  assert.equal(d.cover, 40); assert.ok(e.hp < e.maxHp);
});

test('Posted Watch pins the nearest survivor, enables near swaps and leaves a signal at takeoff', () => {
  const { r, p, aim, target, cast } = setup('summoner', FIELD_PATTERNS.summoner.tree);
  const a=target(5), b=target(5,1); cast('m1'); fly(r,32);
  assert.equal(a.st.markT,Infinity); assert.equal(b.st.markT,0);
  aim.aimX=p.x+1; cast('m2'); cast('s');
  assert.equal(r.summons[0].buffT,3); assert.equal(p.radio,0); assert.equal(r.skillBuild.rules.swap,'near');
});

test('Cold Trail trades a dose for slow and leaves a hostile-only slowing patch after rupture', () => {
  const { r, target, cast } = setup('toxic', FIELD_PATTERNS.toxic.tree); const a = target(4);
  cast('m1'); fly(r); cast('m1'); fly(r); assert.equal(a.st.venom, 1); assert.equal(a.st.slowT, 2);
  cast('m2'); fly(r, 32); r.updateAreas(0.26); assert.equal(a.st.venom, 0);
  assert.ok(r.areas.some(a => a.kind === 'residue'));
  const d = target(4, 1, 'disguised'), e = target(4, -1); r.updateAreas(0.26);
  assert.ok(e.st.slowT > 0); assert.equal(d.st.slowT, 0); assert.equal(d.cover, 40);
});
