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

test('Posted Watch holds the radio on a fresh grenade, orders on the second, and readies it on packing', () => {
  const { r, p, aim, target, cast } = setup('summoner', FIELD_PATTERNS.summoner.tree);
  const e = target(5); cast('m1'); fly(r, 32); assert.equal(e.st.orderT, 0); assert.equal(p.radioT, 0);
  cast('m1'); fly(r, 32); assert.equal(e.st.orderT, Infinity); assert.ok(p.radioT > 0);
  aim.aimX = p.x + 1; cast('m2'); cast('m2'); assert.equal(r.lastM2.action, 'pack'); assert.equal(p.radioT, 0);
});

test('Cold Trail trades a dose for slow and leaves a hostile-only slowing patch after rupture', () => {
  const { r, target, cast } = setup('toxic', FIELD_PATTERNS.toxic.tree); const a = target(4);
  cast('m1'); fly(r); cast('m1'); fly(r); assert.equal(a.st.venom, 1); assert.equal(a.st.slowT, 2);
  cast('m2'); fly(r, 32); r.updateAreas(0.26); assert.equal(a.st.venom, 0);
  assert.ok(r.areas.some(a => a.kind === 'residue'));
  const d = target(4, 1, 'disguised'), e = target(4, -1); r.updateAreas(0.26);
  assert.ok(e.st.slowT > 0); assert.equal(d.st.slowT, 0); assert.equal(d.cover, 40);
});
