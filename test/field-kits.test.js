import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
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
  assert.equal(e.hp, 980); assert.ok(e.kx > 5 && Math.abs(e.kz) < 1e-9, 'shoved on along the thrust'); assert.equal(p.comboPoints, 1);
  const d = target(1.6, 1.2, 'disguised'); cast('m1');
  assert.equal(d.cover, 40, 'a figure off the aim line is not struck'); assert.equal(p.comboPoints, 2);
  cast('m1'); assert.deepEqual([p.charges, p.comboPoints], [2, 0]);
  r.fillResource(); for (let i = 0; i < 4; i++) cast('m1');
  assert.deepEqual([p.charges, p.comboPoints], [6, 3], 'at full charges the third point waits for room');
  assert.ok(r.castM2(aim)); assert.deepEqual([p.charges, p.comboPoints], [6, 0], 'spending a charge pays the waiting combo');
  p.charges = 0; assert.equal(r.castM2(aim), false, 'no charge, no trap'); assert.equal(traps(r).length, 1);
});

test('Seamwright trap: fires only after its delay with damage, paralysis and slow, lingers, then breaks into wreckage the operator collects', () => {
  const { r, p, aim, target } = setup('seamwright');
  const e = hostile(target, 5), d = target(5, 1, 'disguised'), c = target(5, -1, 'civ'), hp = c.hp;
  assert.ok(r.castM2(aim)); assert.equal(p.charges, 0);
  const trap = r.areas.at(-1);
  r.updateAreas(0.4); assert.equal(e.hp, 1000); assert.ok(!trap.fired);
  r.updateAreas(0.41); assert.ok(trap.fired);
  assert.deepEqual([e.hp, e.stunT, e.st.slowT], [960, 1.2, 2]);
  assert.deepEqual([d.cover, d.stunT || 0, c.hp, c.st.slowT], [40, 0, hp, 0], 'the blast skips human-looking figures');
  r.updateAreas(11.9); assert.ok(r.areas.includes(trap), 'it holds after firing');
  r.updateAreas(0.2); assert.ok(!r.areas.includes(trap));
  const wreck = r.areas.find(a => a.kind === 'wreck');
  assert.ok(wreck); assert.equal(p.wreckage, 0);
  p.x = wreck.x; p.z = wreck.z; r.updateAreas(0.01);
  assert.equal(p.wreckage, 1); assert.ok(!r.areas.includes(wreck));
  // A trap nobody steps into still breaks into wreckage when its life runs out.
  e.dead = true; p.x -= 5; r.fillResource(); r.castM2(aim); r.updateAreas(29.9);
  assert.ok(traps(r).length === 1 && !traps(r)[0].fired); r.updateAreas(0.2);
  assert.equal(traps(r).length, 0); assert.ok(r.areas.some(a => a.kind === 'wreck'));
});

test('Seamwright links: two traps draw a live line that cuts a hostile on it once per crossing cooldown, never a human-looking figure', () => {
  const { r, p, target } = setup('seamwright'); r.fillResource();
  const at = (dz) => ({ aimX: p.x + 2, aimZ: p.z + dz, mx: 1, mz: 0 });
  assert.ok(r.castM2(at(-4))); assert.ok(r.castM2(at(4)));
  const [a, b] = traps(r), e = hostile(target, 2), d = target(2, 1, 'disguised'), c = target(2, -1, 'civ'), hp = c.hp;
  r.updateAreas(0.01);
  assert.deepEqual(b.links, [a]); assert.deepEqual(a.links, []); assert.equal(e.hp, 986);
  r.updateAreas(0.01); assert.equal(e.hp, 986, 'one cut per crossing cooldown');
  r.time += 0.61; r.updateAreas(0.01); assert.equal(e.hp, 972);
  assert.deepEqual([d.cover, c.hp], [40, hp]);
  assert.ok(!a.fired && !b.fired, 'the line alone does not fire the traps');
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
  assert.ok(compileSkills('seamwright', { gear: { cdr: 100 }, items: { coolant: 100 } }).slots.r.params.cd >= 10);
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
  assert.deepEqual(copy.links, [op]);
  assert.equal(r.castM2(aim), false); assert.equal(traps(r).length, 2, 'a failed player cast has no copy');
  r.updateSummons(0.01); assert.equal(e.hp, 980);
  const x = s.x, z = s.z;
  r.useSkills(0.01, { ...aim, mx: -1, mz: 0, dodge: true });
  assert.ok(s.dash && p.dash); assert.equal(s.dash.vx, p.dash.vx);
  r.updateSummons(0.1); assert.equal(s.x, x - 2);
  r.updateSummons(0.1); assert.deepEqual([s.x, s.z, s.dash], [x - 4, z, null]);
});

test('Seamwright links include all nearby pairs and preserve chains without adding long shortcuts', () => {
  const { r, p } = setup('seamwright');
  r.world.fillRect(65, 90, 134, 112, 0); r.world.setFloor(65, 90, 134, 112, 0);
  r.fillResource();
  const place = (x,z) => { p.x = x; p.z = z; r.world.place(p); assert.ok(r.castM2({ aimX:x, aimZ:z })); return traps(r).at(-1); };
  const a = place(75,100), far = place(115,100), b = place(85,100), c = place(95,100);
  r.updateAreas(0.01);
  assert.deepEqual(b.links, [a]); assert.deepEqual(c.links, [a, far, b]); assert.deepEqual(far.links, []);
  const e = r.spawnEnemy('dummy', 90, 100, { state:'static' }); e.hp = 1000;
  r.updateAreas(0.01); assert.equal(e.hp, 986, 'overlapping wires cut only once');
  a.life = a.t; r.updateAreas(0.01); assert.deepEqual(c.links, [far, b]);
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
  assert.equal(traps(r).reduce((n,a) => n+a.links.length,0), 66, 'all twelve in range share one wire per pair');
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

test('Seamwright modifications: crowded thrusts pay per body, short fuses fire early, Scrap Step banks a charge and Wire Walker drags a line', () => {
  const { r, p, aim, target, cast } = setup('seamwright', { crowdSeam: 1, shortFuse: 1, scrapStep: 1, wireWalker: 1 });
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
  const copy = traps(r).at(-1); assert.equal(copy.by, 'double'); assert.deepEqual(copy.links, [newest]);
  const walker = hostile(target, (copy.x - p.x + 5) / 2, (copy.z - p.z) / 2); dbl.x = p.x + 5; dbl.z = p.z; dbl.cd = 99; r.updateSummons(0.6);
  assert.equal(dbl.link, copy); assert.equal(walker.hp, 986, 'the dragged line cuts'); assert.equal(traps(r).filter(a => a.by === 'double').length, 1);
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

test('Offset Reader: Offset Break stuns and slows around every mark, spends them, skips human-looking bodies and refuses without a mark', () => {
  const { r, p, aim, target, cast } = setup('surveyor', { secondIndex: 1 });
  const a = target(6, 4), b = target(6, -4);
  markShot(r, aim, a, cast); markShot(r, aim, b, cast); assert.deepEqual(p.readerMarks, [a, b]);
  const near = target(6, 6), far = target(14, 0), human = target(7, 4.5, 'disguised');
  assert.notEqual(r.castM2(aim), false);
  for (const e of [a, b, near]) assert.deepEqual([e.stunT, e.st.slowT, !!e.st.offsetMark], [1.2, 2, false]);
  assert.ok(!(far.stunT > 0)); assert.ok(!(human.stunT > 0)); assert.equal(human.st.slowT, 0);
  assert.equal(a.hp, 979, 'the break itself deals no damage'); assert.deepEqual(p.readerMarks, []); assert.equal(p.cd.m2, 4);
  p.cd.m2 = 0; assert.equal(r.castM2(aim), false); assert.equal(p.cd.m2, 0);
});

test('Offset Reader: a marked death breaks on its own; a death inside a break pays a death mark and cuts Datum Stake, never under the floor', () => {
  const { r, p, aim, target, cast } = setup('surveyor');
  const a = target(6, 0), n = target(7.6, 0), m = target(7, 1.6);
  markShot(r, aim, a, cast); a.hp = 5; markShot(r, aim, a, cast);
  assert.ok(a.dead); assert.equal(p.deathMarks, 0, 'the marked body itself died outside a break');
  for (const e of [n, m]) assert.equal(e.stunT, 1.2);
  r.setCd('r', 22); n.hp = 1; r.playerHit(n, 10, 'skill');
  assert.ok(n.dead); assert.equal(p.deathMarks, 1); assert.equal(p.cd.r, 19);
  p.cd.r = 11; m.hp = 1; r.playerHit(m, 10, 'skill'); assert.equal(p.deathMarks, 2); assert.equal(p.cd.r, 10);
  const late = target(20, 0); late.st.breakUntil = r.time - 0.5; late.hp = 1; r.playerHit(late, 10, 'skill');
  assert.equal(p.deathMarks, 2, 'a break window that has closed pays nothing');
  p.deathMarks = 6; const cap = target(7, -1.6); cap.st.breakUntil = r.time + 1; cap.hp = 1; r.playerHit(cap, 10, 'skill');
  assert.equal(p.deathMarks, 6);
});

test('Offset Reader: Datum Stake needs death marks, pulls only as many as it reaches, burns them, refunds and breaks on a tethered death, then throws the rest clear', () => {
  const { r, p, target, cast } = setup('surveyor');
  const out = target(30), human = target(4, -2, 'disguised');
  p.deathMarks = 3; assert.equal(cast('r'), false, 'no hostile in reach: nothing spent'); assert.equal(p.deathMarks, 3);
  const a = target(5), b = target(8, 3), nb = target(9, 4);
  p.deathMarks = 0; assert.equal(cast('r'), false, 'zero death marks: no stake'); assert.equal(p.cd.r, 0);
  p.deathMarks = 3; assert.notEqual(cast('r'), false);
  const stake = r.areas.find((k) => k.kind === 'stake');
  assert.equal(p.deathMarks, 0, 'three marks, three hostiles in reach'); assert.equal(p.cd.r, 22);
  assert.deepEqual(new Set(stake.tethers), new Set([a, b, nb])); assert.ok(!out.readerTether && !human.readerTether);
  assert.ok(a.kx < 0 && b.kz < 0, 'tethers are pulled toward the stake');
  r.updateAreas(0.01); assert.equal(a.hp, 998); assert.equal(human.hp, human.maxHp);
  b.hp = 1; r.updateAreas(0.25);
  assert.ok(b.dead); assert.equal(p.deathMarks, 1, 'a tethered death refunds its mark'); assert.equal(nb.stunT, 1.2, 'and breaks around the body');
  assert.ok(!stake.tethers.includes(b));
  r.updateAreas(5);
  assert.ok(!r.areas.includes(stake)); assert.ok(a.hp <= 998 - 2 - 34); assert.ok(a.kx > 0, 'thrown away from the stake');
  assert.equal(a.readerTether, null); assert.equal(p.deathMarks, 1, 'the lift burst is not a tethered death');
  for (const id of ['seamwright', 'surveyor']) assert.ok(compileSkills(id, { gear: { cdr: 100 }, items: { coolant: 100 } }).slots.r.params.cd >= 10);
  assert.equal(compileSkills('surveyor').slots.r.params.cd, 22);
});

test('reader modifications hold a second mark, widen the break, back the dash out along aim and reach farther with the stake', () => {
  const { r, p, aim, target, cast } = setup('surveyor', { secondIndex: 1, wideBreak: 1, backsight: 1, longLine: 1 });
  const k = r.skillBuild.slots; assert.deepEqual([k.m1.params.marks, k.m2.params.radius, k.r.params.seek], [2, 4.2, 16]);
  const a = target(6, 2), b = target(6, -2), c = target(6, 0);
  markShot(r, aim, a, cast); markShot(r, aim, b, cast); markShot(r, aim, c, cast);
  assert.deepEqual(p.readerMarks, [b, c]); assert.equal(a.st.offsetMark, false);
  cast('s'); assert.ok(p.dash.vx < 0);
  const plain = setup('surveyor'); plain.cast('s'); assert.ok(plain.p.dash.vx > 0);
  const far = target(15, 0); p.x = r.player.x; p.deathMarks = 6; cast('r'); assert.ok(far.readerTether);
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
