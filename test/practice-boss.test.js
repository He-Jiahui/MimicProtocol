import test from 'node:test';
import assert from 'node:assert/strict';
import { PracticeSession, RANGE_DEFAULTS } from '../src/sim/practice.js';
import { BOSS_INTRO, startBoss } from '../src/sim/boss.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';

const yard = generateWorld(7, { annex: true }), dt = 1 / 60;
function range(kinds, settings = {}, warning = 1) {
  return new PracticeSession(kinds).build(yard, { ...RANGE_DEFAULTS, kinds, count: kinds.length, ...settings }, warning);
}
function until(r, condition, seconds) {
  for (let i = 0; i < Math.ceil(seconds / dt) && !condition() && !r.over; i++) stepRaid(r, dt);
  assert.ok(condition(), `condition did not occur by ${r.time.toFixed(3)} s`);
}
function observe(r) {
  const cues = [], releases = [];
  r.onVfxWarning = (id, actor, point) => cues.push({ id, actor, point, at: r.time });
  r.onPresentation = (id, actor, point) => releases.push({ id, actor, point, at: r.time });
  return { cues, releases };
}

// Compare the public range selection with the field initializer. Start in reach in
// both trials; do not skip the intro, alter the clocks, or call an attack directly.
function opener(r, body) {
  const { cues, releases } = observe(r), { kind } = body;
  Object.assign(r.player, { x: body.x + 4, z: body.z });
  const hp = r.player.hp;
  const swipe = () => cues.find(e => e.id === `${kind}.swipe` && e.actor === body);
  until(r, () => !!swipe(), 6);
  const onset = swipe();
  assert.ok(onset.at >= BOSS_INTRO && r.areas.includes(onset.point));
  assert.ok(body.windupT > 0 && onset.point.half > 0);
  assert.equal(r.player.hp, hp);
  const landed = () => releases.find(e => e.id === onset.id && e.point === onset.point && e.actor === body);
  until(r, () => !!landed(), 2);
  assert.ok(Math.abs(landed().at - onset.at - onset.point.life) <= dt + 1e-8);
  assert.ok(!r.areas.includes(onset.point) && r.player.hp < hp);
  const damage = hp - r.player.hp;
  until(r, () => body.windupT <= 0 && (body.encounter || r.boss).busy <= 0, 1);
  const recovery = r.time;
  const nextId = kind === 'matron' ? 'matron.fan' : 'regent.draft';
  until(r, () => cues.some(e => e.id === nextId && e.actor === body), 4);
  return { onset: onset.at, lead: onset.point.life, release: landed().at, damage, recovery, next: r.time };
}
for (const [kind, encounter] of [['matron', 'works'], ['regent', 'finial']]) {
  test(`${kind} runs its field opener, damage, recovery and next skill with dummy counterfire off`, () => {
    let standard;
    for (const warning of [1, 1.5]) {
      const practice = range([kind], {}, warning), body = practice.practice.targets[0];
      const field = new Raid({ world: yard, mode: 'sandbox', seed: 1, warning });
      startBoss(field, encounter, { x: body.x, z: body.z + 6, r: 12 });
      const result = opener(practice, body);
      assert.deepEqual(result, opener(field, field.boss.e));
      if (standard) {
        assert.equal(result.lead, standard.lead * warning);
        assert.equal(result.damage, standard.damage);
      } else standard = result;
    }
  });
}

test('one selected Matron has triple health; Regent, brood parts and Husk keep their health', () => {
  const r = range(['matron']), [matron] = r.practice.targets;
  assert.equal(r.enemies.filter(e => e.kind === 'matron').length, 1);
  assert.deepEqual([matron.hp, matron.maxHp], [3900 * 3, 3900 * 3]);
  const controls = range(['regent', 'walker']).practice.targets;
  assert.deepEqual(controls.map(e => [e.kind, e.maxHp]), [['walker', 48], ['regent', 3900]]);
  assert.ok(matron.encounter.sacs.every(s => s.maxHp === 70));
  const site = { x: 100, z: 100, r: 12 };
  for (const [mode, factor] of [['raid', 1], ['chapter', 0.6]]) {
    const field = new Raid({ world: yard, mode });
    startBoss(field, 'works', site);
    assert.equal(field.boss.e.maxHp, 3900 * factor * 3);
    assert.equal(field.boss.e.hp, field.boss.e.maxHp);
  }
});

for (const kind of ['matron', 'regent']) {
  test(`${kind} opening cycle lands the tuned number of distinct hits in nine seconds`, () => {
    const r = range([kind]), [body] = r.practice.targets;
    Object.assign(r.player, { x: body.x + 4, z: body.z });
    for (let i = 0; i < 9 * 60; i++) stepRaid(r, dt);
    const hits = r.recentLosses.filter(hit => hit.monster === kind);
    const expected = kind === 'matron' ? ['Swipe', 'Spore rain', 'Spore rain'] : ['Swipe'];
    assert.equal(r.hits, expected.length);
    assert.deepEqual(hits.map(h => h.attack), expected);
    assert.deepEqual(hits.map(h => h.amount), expected.map(atk => 22 * (atk === 'Swipe' ? 0.45 : 0.6)));
    assert.equal(new Set(hits.map(h => h.t)).size, expected.length);
  });
}

test('a poise break discards the remaining spore beats instead of saving them for recovery', () => {
  const r = range(['matron']), [body] = r.practice.targets, { cues } = observe(r);
  Object.assign(r.player, { x: body.x + 4, z: body.z });
  until(r, () => cues.some(c => c.id === 'matron.swipe'), 6);
  r.damageEnemy(body, body.maxHp * 0.1);
  assert.ok(body.staggerT > 0);
  until(r, () => cues.some(c => c.id === 'matron.fan'), 6);
  assert.ok(!cues.some(c => c.id === 'matron.rain'));
});

test('a burrowed Matron releases three rain volleys per former 5.5-second interval', () => {
  const r = range(['matron']), [body] = r.practice.targets, { releases } = observe(r);
  r.player.invuln = true;
  until(r, () => !body.invuln, 3);
  r.damageEnemy(body, body.maxHp * 0.27);
  until(r, () => body.burrowed, 4);
  assert.deepEqual(body.encounter.cysts.map(c => c.maxHp), [220, 220, 220, 220]);
  const rain = () => releases.filter(e => e.actor === body && e.id === 'matron.rain');
  until(r, () => rain().length > 0, 6);
  for (let i = 1; i < 5.5 * 60; i++) stepRaid(r, dt);
  assert.equal(rain().length, 3 * 3); // Three independently marked impacts in each volley.
});

test('killing one boss mid-warning leaves both the other species and its own species fighting', () => {
  const r = range(['matron', 'regent'], { count: 3, refresh: 'auto' });
  const [first, second, third] = r.practice.targets;
  assert.deepEqual([first, second, third].map(e => e.kind), ['matron', 'regent', 'matron']);
  const { cues, releases } = observe(r);
  r.player.invuln = true;
  until(r, () => [first, second, third].every(e => cues.some(c => c.actor === e)), 6);
  const pending = cues.filter(c => r.areas.includes(c.point));
  assert.ok([first, second, third].every(e => pending.some(c => c.actor === e)));
  r.damageEnemy(first, first.maxHp * 2);
  assert.ok(first.dead && !second.dead && !third.dead);
  assert.ok(first.encounter.sacs.every(e => e.dead) && third.encounter.sacs.some(e => !e.dead));
  const fired = c => releases.some(v => v.actor === c.actor && v.point === c.point);
  until(r, () => [second, third].every(e => pending.some(c => c.actor === e && fired(c))), 4);
  assert.ok(!pending.some(c => c.actor === first && fired(c)));
  assert.ok(!r.areas.some(a => a.encounter === first.encounter));
  for (const e of [second, third]) r.damageEnemy(e, e.maxHp * 2);
  assert.ok(second.dead && third.dead);
  stepRaid(r, dt);
  assert.deepEqual(r.practice.targets.map(e => e.kind), ['matron', 'regent', 'matron']);
  assert.ok(r.practice.targets.every(e => !e.dead && e.encounter.intro > 0));
  assert.ok(r.enemies.every(e => e.dead || ![first.encounter, second.encounter, third.encounter].includes(e.encounter)));
  assert.deepEqual(r.pickups, []); assert.ok(!r.choice && !r.bossCash && !r.roofKills && !r.bossKilled);
});

test('a Matron notch and cyst belong to one boss; the dummy and other Matron keep their roles', () => {
  const r = range(['dummy', 'matron'], { count: 4, mortal: false });
  const [dummy, matron, otherDummy, other] = r.practice.targets;
  r.player.invuln = true;
  until(r, () => !matron.invuln, 3);
  r.damageEnemy(matron, matron.maxHp * 0.27); // Poise opens the shell: this hit crosses the first notch.
  until(r, () => !!matron.burrowed, 4);
  const B = matron.encounter;
  assert.equal(B.cysts.length, 4); assert.equal(other.encounter.phase, 1);
  assert.ok(!r.bossArena?.sealed && !other.burrowed);
  assert.equal(r.damageEnemy(matron, 100), 0);
  const cyst = B.cysts[0]; r.damageEnemy(cyst, cyst.maxHp * 2);
  stepRaid(r, dt);
  assert.ok(cyst.dead && !matron.burrowed && matron.staggerT > 0);
  assert.equal(B.cystsAlive, 3); assert.equal(other.encounter.cysts.length, 0);
  assert.ok([dummy, otherDummy].every(e => e.kind === 'dummy' && !e.encounter && !e.dead));
  r.damageEnemy(matron, matron.maxHp * 2); assert.ok(!matron.dead, 'the target mortality switch still applies');
});

test('a killing projectile or expiring area resolves only once when the boss clears its hazards', () => {
  for (const kind of ['lob', 'area']) {
    const r = range(['matron']), [boss] = r.practice.targets;
    // Wait for the spit fan: the owner has both lobs and warning areas to clear.
    r.player.invuln = true;
    until(r, () => r.projectiles.some(p => p.cast === 'ichor'), 15);
    let releases = 0;
    const kill = () => r.damageEnemy(boss, boss.maxHp * 10);
    if (kind === 'lob') r.lob(boss.x, boss.z, boss.x, boss.z, dt, [1, 1, 1], () => { releases++; kill(); });
    else r.addArea({ kind: 'field', x: boss.x, z: boss.z, r: 1, life: dt, onTick: e => { if (e === boss) kill(); }, end() { releases++; } });
    stepRaid(r, dt); stepRaid(r, dt);
    assert.ok(boss.dead); assert.equal(releases, 1, kind);
  }
});

test('eight burrowed Matrons occupy distinct nests with reachable cysts', () => {
  const r = range(['matron'], { count: 8 }), bodies = r.practice.targets;
  r.player.invuln = true;
  until(r, () => bodies.every(e => !e.invuln), 3);
  for (const e of bodies) r.damageEnemy(e, e.maxHp * 0.27);
  until(r, () => bodies.every(e => e.burrowed), 4);
  const positions = xs => new Set(xs.map(e => `${e.x},${e.z}`)).size;
  const cysts = bodies.flatMap(e => e.encounter.cysts);
  assert.equal(positions(bodies), 8); assert.equal(positions(cysts), 32);
  assert.ok(cysts.every(c => r.world.circleFree(c.x, c.z, c.r)));
});
