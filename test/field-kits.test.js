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
  assert.deepEqual([p.charges, p.comboPoints], [3, 3], 'at full charges the third point waits for room');
  assert.ok(r.castM2(aim)); assert.deepEqual([p.charges, p.comboPoints], [3, 0], 'spending a charge pays the waiting combo');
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
  r.updateAreas(2.9); assert.ok(r.areas.includes(trap), 'it holds after firing');
  r.updateAreas(0.2); assert.ok(!r.areas.includes(trap));
  const wreck = r.areas.find(a => a.kind === 'wreck');
  assert.ok(wreck); assert.equal(p.wreckage, 0);
  p.x = wreck.x; p.z = wreck.z; r.updateAreas(0.01);
  assert.equal(p.wreckage, 1); assert.ok(!r.areas.includes(wreck));
  // A trap nobody steps into still breaks into wreckage when its life runs out.
  e.dead = true; p.x -= 5; r.fillResource(); r.castM2(aim); r.updateAreas(9.9);
  assert.ok(traps(r).length === 1 && !traps(r)[0].fired); r.updateAreas(0.2);
  assert.equal(traps(r).length, 0); assert.ok(r.areas.some(a => a.kind === 'wreck'));
});

test('Seamwright links: two traps draw a live line that cuts a hostile on it once per crossing cooldown, never a human-looking figure', () => {
  const { r, p, target } = setup('seamwright'); r.fillResource();
  const at = (dz) => ({ aimX: p.x + 2, aimZ: p.z + dz, mx: 1, mz: 0 });
  assert.ok(r.castM2(at(-4))); assert.ok(r.castM2(at(4)));
  const [a, b] = traps(r), e = hostile(target, 2), d = target(2, 1, 'disguised'), c = target(2, -1, 'civ'), hp = c.hp;
  r.updateAreas(0.01);
  assert.equal(b.link, a); assert.equal(a.link, null); assert.equal(e.hp, 986);
  r.updateAreas(0.01); assert.equal(e.hp, 986, 'one cut per crossing cooldown');
  r.time += 0.61; r.updateAreas(0.01); assert.equal(e.hp, 972);
  assert.deepEqual([d.cover, c.hp], [40, hp]);
  assert.ok(!a.fired && !b.fired, 'the line alone does not fire the traps');
});

test('Seamwright double: banked wreckage extends it, it thrusts and sets a private trap, draws fire, and one stands at a time', () => {
  const { r, p, target, cast } = setup('seamwright');
  p.wreckage = 4; assert.ok(cast('r'));
  let dbl = r.summons.find(s => s.kind === 'double');
  assert.ok(dbl && dbl.post); assert.equal(dbl.t, 12); assert.equal(dbl.hp, 72); assert.equal(p.wreckage, 0); assert.equal(p.cd.r, 24);
  const e = hostile(target, 3), d = target(3, 0.9, 'disguised');
  dbl.x = e.x - 2; dbl.z = e.z; dbl.face = 0;
  const before = [p.charges, p.comboPoints];
  r.updateSummons(0.25); assert.ok(e.hp < 1000, 'it thrusts'); assert.equal(d.cover, 40);
  r.updateSummons(0.3);
  assert.equal(traps(r).filter(a => a.by === 'double').length, 1); assert.equal(dbl.traps, 0);
  assert.deepEqual([p.charges, p.comboPoints], before, 'it never spends or earns the operator resource');
  assert.equal(r.choosePost(e, 3), dbl, 'hostiles may choose it as a target');
  r.strikeContact(e, dbl, 30); assert.equal(dbl.hp, 42);
  p.wreckage = 9; cast('r');
  assert.equal(r.summons.filter(s => s.kind === 'double').length, 1); dbl = r.summons.find(s => s.kind === 'double');
  assert.equal(dbl.t, 6 + 1.5 * 6, 'wreckage spent is capped at six');
  r.strikeContact(e, dbl, 100); assert.ok(!r.summons.includes(dbl));
  assert.equal(compileSkills('seamwright').slots.r.params.cd, 24);
  assert.ok(compileSkills('seamwright', { gear: { cdr: 100 }, items: { coolant: 100 } }).slots.r.params.cd >= 10);
});

test('Seamwright modifications: crowded thrusts pay per body, short fuses fire early, Scrap Step banks a charge and Wire Walker drags a line', () => {
  const { r, p, aim, target, cast } = setup('seamwright', { crowdSeam: 1, shortFuse: 1, scrapStep: 1, wireWalker: 1 });
  target(2); target(2, 0.6); target(2, -0.6); cast('m1');
  assert.deepEqual([p.charges, p.comboPoints], [2, 0]);
  for (const e of r.enemies) e.dead = true;
  const e = hostile(target, 5); r.castM2(aim); const trap = r.areas.at(-1);
  r.updateAreas(0.31); assert.ok(trap.fired); r.updateAreas(0.7); assert.ok(r.areas.includes(trap)); r.updateAreas(0.31); assert.ok(!r.areas.includes(trap));
  cast('s'); assert.deepEqual([p.charges, p.wreckage], [0, 1]); cast('s'); assert.equal(p.wreckage, 1, 'no charge, nothing banked');
  e.dead = true; r.fillResource(); const far = { aimX: p.x + 5, aimZ: p.z + 4, mx: 1, mz: 0 };
  r.castM2(far); const newest = r.areas.at(-1);
  cast('r'); const dbl = r.summons.find(s => s.kind === 'double');
  assert.equal(dbl.t, 6 + 1.5, 'the banked wreckage paid for time');
  const walker = hostile(target, 5, 2); dbl.x = p.x + 5; dbl.z = p.z; dbl.cd = 99; r.updateSummons(0.6);
  assert.equal(dbl.link, newest); assert.equal(walker.hp, 986, 'the dragged line cuts'); assert.equal(traps(r).filter(a => a.by === 'double').length, 0);
});

test('Offset Reader: bearings require displacement at launch; delayed volley follows the strafe but ignores human-looking bodies; echo stays at the post', () => {
  const { r, p, target, cast } = setup('surveyor');
  target(4); cast('m1'); fly(r); cast('m1'); fly(r); assert.equal(p.bearings, 1);
  p.x -= 3.1; cast('m1'); fly(r); assert.equal(p.bearings, 2);
  cast('m2'); assert.equal(p.bearings, 0); fly(r); p.z += 3;
  const human = target(2, 0, 'disguised'), enemy = target(5);
  for (const t of r.timers.splice(0)) t.fn(); fly(r);
  assert.equal(human.cover, 40); assert.equal(enemy.hp, 932);
  cast('s'); assert.ok(p.dash.vx > 0); cast('r'); assert.equal(p.cd.r, 22);
  const post = p.sightPost; p.z += 3; cast('m1');
  const [direct, echo] = r.projectiles.slice(-2); assert.ok(direct.aimed && !echo.aimed);
  assert.equal(echo.z, post.z); assert.equal(echo.vz, direct.vz);
});

test('reader tree swaps the builder condition, locks the volley origin, backs out along aim, and converges echoes on the selected point', () => {
  const { r, p, target, cast } = setup('surveyor', { subjectLedger: 1, fixedIndex: 1, reverseScale: 1, converge: 1 });
  const e = target(4); cast('m1'); fly(r); e.dead = true; target(4); cast('m1'); fly(r);
  assert.equal(p.bearings, 2); const z = p.z; cast('m2'); p.z += 2;
  for (const t of r.timers.splice(0)) t.fn(); assert.ok(r.projectiles.every(q => q.z === z));
  cast('s'); assert.ok(p.dash.vx < 0); cast('r'); p.z -= 2; cast('m1'); assert.ok(r.projectiles.at(-1).vz < 0);
  for (const id of ['seamwright', 'surveyor']) assert.ok(compileSkills(id, { gear: { cdr: 100 }, items: { coolant: 100 } }).slots.r.params.cd >= 10);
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
