import test from 'node:test';
import assert from 'node:assert/strict';
import { PracticeSession, RANGE_DEFAULTS } from '../src/sim/practice.js';
import { BOSS_INTRO, PHASE_QUAKE, chainRoar, startBoss } from '../src/sim/boss.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { bossTactic } from '../src/ui/boss-readout.js';
import { bossCue } from '../src/ui/mode-panels.js';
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

// ---- X-MATRON-EPIC-1: weight, bait and phase beats on one Matron ----
const BAIT_GOLD = [1, 0.85, 0.3];
function ready(r, body) {
  until(r, () => !body.invuln, 4);
  const B = body.encounter;
  for (const s of B.sacs) s.dead = true; // the test places its own bait
  return B;
}
// The rotation slot that used to throw the long six-mark rain (n % 4 === 0, n % 3 === 1).
function rainSlot(r, body, B, sacAt) {
  Object.assign(r.player, { x: body.x + 9, z: body.z, invuln: true });
  if (sacAt !== null) Object.assign(B.sacs[0], { dead: false, x: body.x + sacAt, z: body.z });
  Object.assign(B, { atkN: 4, atkT: 0, busy: 0, followupSpores: null });
  body.windupT = 0; r.events.length = 0;
}

test('a brood sac in the cone toward the operator draws the heavy slam, marked as bait from its wind-up', () => {
  const r = range(['matron']), [body] = r.practice.targets, B = ready(r, body), { cues, releases } = observe(r);
  rainSlot(r, body, B, 5);
  const sac = B.sacs[0];
  stepRaid(r, dt);
  const slam = cues.find(c => c.id === 'matron.slam' && c.actor === body);
  assert.ok(slam && !cues.some(c => c.id === 'matron.rain'), 'the bait replaces the long rain with the slam');
  const mark = r.events.find(e => e.t === 'ring' && e.x === sac.x && e.z === sac.z);
  assert.ok(mark, 'the sac under the cone is marked');
  assert.deepEqual(mark.col, BAIT_GOLD, 'in the stagger gold');
  assert.ok(Math.abs(mark.life - slam.point.life) < 1e-9, 'for the whole wind-up');
  assert.equal(B.followupSpores.left, 2, 'the cycle still schedules its two aimed spore falls');
  assert.equal(bossTactic(B).short, 'Brood Sac', 'the readout names the opening while the bait waits');
  assert.equal(bossCue(B).short, 'Brood Sac');
  until(r, () => releases.some(e => e.id === 'matron.slam' && e.point === slam.point), 3);
  assert.ok(sac.dead && body.staggerT > 0, 'the slam bursts the sac and she staggers');
  assert.equal(bossTactic(B).short, 'STAGGERED');
  body.staggerT = 0;
  assert.equal(bossTactic(B).short, '', 'a burst sac is no longer offered');
});

test('without bait the same rotation slot keeps the long spore rain', () => {
  const r = range(['matron']), [body] = r.practice.targets, B = ready(r, body), { cues } = observe(r);
  rainSlot(r, body, B, null);
  stepRaid(r, dt);
  assert.equal(cues.filter(c => c.id === 'matron.rain' && c.actor === body).length, 6);
  assert.ok(!cues.some(c => c.id === 'matron.slam'));
  assert.ok(!r.events.some(e => e.t === 'ring' && e.col?.join() === BAIT_GOLD.join()));
});

test('a chain-roar stamp that lands on a brood sac bursts it, staggers her and calls off the rest of the line', () => {
  for (const bait of [true, false]) {
    const r = range(['matron']), [body] = r.practice.targets, B = ready(r, body), { releases } = observe(r);
    B.phase = 3;
    Object.assign(r.player, { x: body.x + 24, z: body.z, invuln: true });
    const sac = B.sacs[0];
    if (bait) Object.assign(sac, { dead: false, x: body.x + 6, z: body.z });
    r.events.length = 0;
    chainRoar(r, B);
    assert.equal(r.events.some(e => e.t === 'ring' && e.x === sac.x && e.col?.join() === BAIT_GOLD.join()), bait);
    let staggered = false;
    for (let i = 0; i < 4 * 60; i++) { stepRaid(r, dt); staggered ||= body.staggerT > 0; }
    const stamps = releases.filter(e => e.id === 'matron.roar' && e.actor === body).length;
    if (bait) { assert.ok(sac.dead && staggered); assert.equal(stamps, 1, 'the first stamp breaks the rhythm'); }
    else { assert.ok(!staggered); assert.equal(stamps, 3); }
  }
});

for (const [phase, notch] of [[2, 0.69], [3, 0.34]]) {
  test(`phase ${phase} opens with a marked rupture around her that a step away avoids`, () => {
    for (const [away, warning] of [[4, 1], [PHASE_QUAKE.R + 3, 1], [4, 1.5]]) {
      const r = range(['matron'], {}, warning), [body] = r.practice.targets, B = body.encounter, { cues, releases } = observe(r);
      until(r, () => !body.invuln, 4);
      if (phase === 3) {
        body.hp = body.maxHp * 0.69;
        until(r, () => body.burrowed, 5);
        r.damageEnemy(B.cysts[0], 1e6); stepRaid(r, dt);
        assert.ok(!body.burrowed);
      }
      Object.assign(r.player, { x: body.x + away, z: body.z, hp: 1e6, maxHp: 1e6 });
      cues.length = 0;
      const losses = r.recentLosses.length;
      body.hp = body.maxHp * notch;
      until(r, () => B.phase === phase, 1);
      const quake = cues.find(c => c.id === 'matron.slam' && c.point.r === PHASE_QUAKE.R);
      assert.ok(quake && quake.point.half === 0, 'a full ring, not a cone');
      assert.ok(Math.hypot(quake.point.x - body.x, quake.point.z - body.z) < 1e-9, 'centred on her as the phase turns');
      assert.ok(Math.abs(quake.point.life - PHASE_QUAKE.LEAD * warning) < 1e-9, 'its lead follows the warning setting');
      until(r, () => releases.some(e => e.point === quake.point), PHASE_QUAKE.LEAD * warning + 0.1);
      const hit = r.recentLosses.slice(losses).filter(h => h.attack === 'Slam');
      assert.equal(hit.length, away < PHASE_QUAKE.R ? 1 : 0);
      if (warning === 1) assert.ok(B.transT > 0, 'it lands inside the transition, before she nests or frenzies');
    }
  });
}

test('the epic layers keep the t588u release rate and stay readable at peak', () => {
  // A stationary operator beside one range Matron for the first 80 s of the fight.
  const r = range(['matron']), [body] = r.practice.targets, B = body.encounter, { cues } = observe(r);
  Object.assign(r.player, { x: body.x + 4, z: body.z, hp: 1e6, maxHp: 1e6 });
  let peak = 0;
  for (let i = 0; i < 80 * 60; i++) {
    stepRaid(r, dt);
    peak = Math.max(peak, r.areas.filter(a => a.kind === 'tele' && a.encounter === B).length);
  }
  assert.equal(r.enemies.filter(e => e.kind === 'matron' && !e.dead).length, 1);
  assert.ok(peak <= 8, `${peak} Matron warnings at once`);
  // A follow-up is a one-mark spore cast; the long rain throws its marks together on one tick.
  const byTick = new Map();
  for (const c of cues) if (c.id === 'matron.rain' && c.actor === body) byTick.set(c.at, (byTick.get(c.at) || 0) + 1);
  const followups = [...byTick.values()].filter(n => n === 1).length, moves = B.atkN;
  assert.ok(moves >= 15, `${moves} moves`);
  assert.ok(followups >= 2 * (moves - 1) && followups <= 2 * moves, `${followups} follow-ups for ${moves} moves`);
});
