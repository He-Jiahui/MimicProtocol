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

test('Seamwright: a hostile trips the stitch; bystanders cannot trip it or take splash; recovery and shelter compete for the same stitch', () => {
  const { r, p, aim, target, cast } = setup('seamwright');
  const d = target(5, 0, 'disguised'), c = target(5, 1, 'civ'), hp = c.hp;
  assert.ok(r.castM2(aim)); assert.equal(p.ferrules, 0); assert.equal(r.castM2(aim), false);
  r.updateAreas(0.26); assert.equal(r.payoffs.stitch, undefined);
  const e = target(5, -1); r.updateAreas(0.26);
  assert.deepEqual([e.hp, e.st.slowT, d.cover, c.hp, c.st.slowT], [960, 2, 40, hp, 0]);
  d.dead = c.dead = true; e.z = p.z; cast('m1'); fly(r); assert.equal(p.ferrules, 1);
  r.castM2(aim); cast('s'); p.x = aim.aimX; p.dash.onEnd(); assert.equal(p.ferrules, 1);
  r.castM2(aim); cast('r'); r.updateAreas(0.26);
  assert.equal(p.cd.r, 24); assert.equal(p.shield, 12);
  assert.equal(r.areas.filter(a => a.kind === 'shelter').length, 2); assert.ok(!r.areas.some(a => a.kind === 'stitch'));
});

test('Seamwright modifications: a full driver embeds a stitch, Heel Plate waits for departure, Backstitch spends on departure and Walking Hem preserves traps', () => {
  const { r, p, aim, target, cast } = setup('seamwright', { spillSpool: 1, heelPlate: 1, trailSeam: 1, walkingHem: 1 });
  r.fillResource(); target(4); cast('m1'); fly(r); assert.equal(p.ferrules, 2);
  const enemy = target(0); r.castM2(aim); const plate = r.areas.at(-1); assert.equal(plate.x, p.x);
  r.updateAreas(0.25); assert.equal(enemy.hp, 1000); p.z += 4; r.updateAreas(0.25); assert.ok(enemy.hp < 1000);
  cast('s'); assert.equal(p.ferrules, 0); const trap = r.areas.at(-1);
  cast('r'); assert.equal(r.areas.at(-1).follow, p); assert.ok(!trap.spent);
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
  fly(h.r); assert.equal(d.cover, 40); assert.ok(!d.st.offsetMark); assert.equal(h.p.readerMarks, undefined);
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
