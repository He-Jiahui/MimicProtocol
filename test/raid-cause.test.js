import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { monsterKinds } from '../src/sim/bestiary.js';
import { ENEMIES, RAID_SECONDS } from '../src/sim/data.js';
import { damageCar, exitCell } from '../src/sim/cars.js';

const yard = generateWorld(7, { annex: true });
const raid = options => new Raid({ world: yard, seed: 19, mode: 'sandbox', ...options });
const attacks = { walker:'Slash', mite:'Pounce', spitter:'Spit pool', skitter:'Pounce', brute:'Charge', mote:'Beam', lobber:'Cinder shell', titan:'Shockwave', hollow:'Suicide burst', shrike:'Dive', coilwick:'Chain arc', slabback:'Slash', buffer:'Slash', rimepump:'Rime shot', bellows:'Dropped sac', spindle:'Drag field', matron:'Slam', regent:'Downdraft' };

// Stage the contact, not the AI's choice: the record must describe this outgoing attack on every body.
for (const kind of monsterKinds) test(`lethal contact: ${kind} retains its attacker and attack`, () => {
  const r = raid(), p = r.player, enemy = r.spawnEnemy(kind, p.x + 2, p.z, { state: 'hunt' });
  const attack = attacks[kind]; assert.ok(attack, `Add a confirmed attack for ${kind}`);
  const hp = p.hp; r.time = 2.5;
  r.damagePlayer(1e6, enemy.x, enemy.z, { src:enemy, source:attack });
  const d = JSON.parse(JSON.stringify(r.result));
  assert.equal(d.outcome, 'dead');
  assert.equal(d.cause?.source, `${ENEMIES[kind].name} · ${attack}`);
  assert.deepEqual([d.cause.kind, d.cause.monster, d.cause.attack], ['hit', kind, attack]);
  assert.deepEqual(d.recentLosses.map(h => [h.amount,h.hpBefore,h.t]), [[hp,hp,2.5]]);
  assert.equal(d.recentLosses[0].telegraphed, null, 'contact alone does not prove a preceding tell');
});

test('a warned blast records the actual warning; ignored or completely absorbed hits leave no trace', () => {
  const r = raid(), p = r.player;
  for (let i = 1; i <= 4; i++) { r.time = i; r.damagePlayer(i, p.x, p.z, {source:'Unmarked impact'}); }
  p.shield = 10; r.damagePlayer(10, p.x, p.z, {source:'Absorbed'});
  p.iframes = 1; r.damagePlayer(20, p.x, p.z, {source:'Dodged'}); p.iframes = 0;
  p.invuln = true; r.drain(2, 'Ignored drain'); p.invuln = false;
  p.barrier = 3; const hp = p.hp;
  r.enemyBlast(p.x, p.z, 3, 1, 5, undefined, {source:'Falling debris'});
  r.updateAreas(1.1); r.finish('extracted');
  assert.deepEqual(r.result.recentLosses.map(h => [h.source,h.amount,h.t,h.telegraphed]), [
    ['Unmarked impact',3,3,null], ['Unmarked impact',4,4,null], ['Falling debris',2,4,true],
  ]);
  assert.equal(r.result.recentLosses.at(-1).hpBefore, hp);
  assert.equal(r.result.cause.kind, 'extracted', 'a successful return is not blamed on the last injury');
});

test('lethal merged venom drain retains both stack parents through the health tick', () => {
  const r = raid(), p = r.player;
  r.envenom(true, {src:{kind:'matron'}, source:'Spit fan'});
  r.envenom(true, {src:{kind:'cyst'}, source:'Cyst burst'});
  p.hp = 0.01; r.updatePlayer(1/60, {});
  const d = r.result; assert.equal(d.outcome, 'dead');
  assert.equal(d.cause?.kind, 'venom'); assert.equal(d.cause.monster, null);
  assert.equal(d.cause.source, `${[`${ENEMIES.matron.name} · Spit fan`,`${ENEMIES.cyst.name} · Cyst burst`].sort().join(' + ')} · Venom drain`);
  assert.equal(d.recentLosses.at(-1).amount, 0.01);
});

for (const meters of [3, 14]) test(`a lethal ${meters} m fall records the landing and remaining HP`, () => {
  const r = raid(), p = r.player; p.hp = 1;
  r.fall(meters); assert.equal(r.result.outcome, 'dead');
  assert.equal(r.result.cause?.kind, 'fall'); assert.match(r.result.cause.source, /fall/i);
  assert.equal(r.result.recentLosses.at(-1).amount, 1);
});

test('a clean descent spends its line without a hit, but the Blood Shrine records its nonlethal payment', () => {
  const r = raid(), p = r.player; p.descentLines = 1; const before = p.hp;
  r.fall(6); assert.equal(p.descentLines, 0); assert.equal(p.hp, before);
  r.completeInteract({type:'shrine', st:{}, poi:{x:p.x, z:p.z, zone:1}});
  const paid = before - p.hp; assert.ok(paid > 0); r.finish('extracted');
  assert.deepEqual(r.result.recentLosses?.map(h => [h.source, h.amount, h.hpBefore]), [['Blood Shrine', paid, before]]);
});

test('a real car detonation records the vehicle and its trigger, not the attacking monster', () => {
  const r = raid({world:generateWorld(20261125), mode:'raid'}), car = r.cars[0], p = r.player;
  Object.assign(p, exitCell(r, car)); r.world.place(p); p.hp = 1;
  damageCar(r, car, car.hp, {trigger:'Husk · Slash'});
  assert.equal(r.result.outcome, 'dead'); assert.equal(r.result.cause?.kind, 'vehicle');
  assert.equal(r.result.cause.source, 'Vehicle explosion (Husk · Slash)'); assert.equal(r.result.cause.monster, null);
});

test('curfew and voluntary abandonment replace earlier nonlethal contact; repeated finish cannot replace either', () => {
  for (const ending of ['curfew', 'abandon']) {
    const r = raid(); r.damagePlayer(1, 0, 0, {source:'Prior scrape'});
    if (ending === 'abandon') r.finish('dead', 'abandon');
    else { r.mode = 'raid'; r.raidTime = RAID_SECONDS - .5; r.updateClock(1); }
    assert.equal(r.result.outcome, ending === 'abandon' ? 'dead' : 'curfew');
    assert.equal(r.result.cause?.kind, ending); assert.match(r.result.cause.source, ending === 'abandon' ? /abandon/i : /curfew/i);
    assert.equal(r.result.recentLosses.at(-1).source, 'Prior scrape');
    const snapshot = JSON.stringify(r.result); r.finish('extracted'); assert.equal(JSON.stringify(r.result), snapshot);
  }
});

test('an unlabelled hit and a forced ending are honest about missing attribution', () => {
  const hit = raid(); hit.damagePlayer(1e6, 0, 0);
  assert.ok(hit.result.cause?.source); assert.equal(hit.result.cause.monster, null);
  const forced = raid(); forced.damagePlayer(1, 0, 0, {source:'Survived impact'}); forced.finish('dead');
  assert.equal(forced.result.cause?.kind, 'unknown');
  assert.notEqual(forced.result.cause.source, 'Survived impact');
});
