import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { castSkill } from '../src/sim/skills.js';
import { SCAN_COOLDOWN, HOSTILE_CAP } from '../src/sim/data.js';
import { Hud } from '../src/ui/hud.js';

const yard = generateWorld(7, { annex: true });
yard.fillRect(41, 61, 159, 139, 0);
const city = generateWorld(20261125), idle = { mx: 0, mz: 0, aimX: 110, aimZ: 100 };
function setup(seed, options = {}) {
  const r = new Raid({ world: yard, seed, mode: 'sandbox', ...options });
  Object.assign(r.player, { x: 100, z: 100, crit: 0 }); r.world.place(r.player); return r;
}
const tick = (r, seconds, input = idle) => { for (let i = 0; i < Math.ceil(seconds * 60); i++) stepRaid(r, 1 / 60, input); };
const contact = (r, x = 106, z = 100) => r.spawnEnemy('walker', x, z, { state: 'disguised' });
const civ = (r, x, z) => r.spawnEnemy('walker', x, z, { state: 'civ', isMimic: false });
function scanned(seed, play) {
  const r = setup(seed), e = contact(r); r.doScan();
  assert.equal(e.lurker, play); return [r, e];
}

test('a pulse cannot repeat during cooldown, through input or the scan API; an eligible failed roll can retry', () => {
  const [r, e] = scanned(1, 'aura'), first = r.scanFx;
  assert.equal(e.elite, null); assert.equal(r.player.cd.scan, 15);
  tick(r, SCAN_COOLDOWN - 0.25, { ...idle, scan: true });
  assert.equal(r.scanFx, first); assert.equal(r.doScan(), false);
  assert.equal(e.elite, null); assert.ok(e.outlineT <= 0 && r.humanLooking(e));
  tick(r, 0.3, { ...idle, scan: true }); assert.equal(r.scanFx, first, 'holding through ready never queues a pulse');
  tick(r, 0.02); tick(r, 0.02, { ...idle, scan: true }); assert.notEqual(r.scanFx, first);
  for (let i = 0; i < 6 && !e.elite; i++) { tick(r, SCAN_COOLDOWN + 0.02); tick(r, 0.02, { ...idle, scan: true }); }
  assert.ok(e.elite && e.hp === e.maxHp && !e.wasDisguised);
  assert.equal(e.alertAt, 0, 'a retry never resets the encounter');
});

test('direct and ambush contacts have interruptible windups; both can strike while still disguised', () => {
  for (const [seed, play] of [[3, 'direct'], [2, 'ambush']]) {
    const [r, e] = scanned(seed, play), hp = r.player.hp;
    while (!(e.tellT > 0) && r.time < 12) tick(r, 1 / 60);
    assert.ok(e.tellT > 0 && r.time >= e.reactAt && r.player.hp === hp);
    tick(r, e.tellT + 0.04);
    assert.ok(r.player.hp < hp && r.humanLooking(e) && !e.dead && !e.wasDisguised);
    if (play === 'direct') { assert.ok(e.elite); tick(r, 3); assert.ok(hp - r.player.hp >= 1.9 * e.dmg); }
    else assert.ok(hp - r.player.hp >= 2 * e.dmg && e.spent && e.state === 'flee');
    const [safe, attacker] = scanned(seed, play);
    while (!(attacker.tellT > 0) && safe.time < 12) tick(safe, 1 / 60);
    safe.damageEnemy(attacker, 1, { aimed: true }); tick(safe, 1);
    assert.equal(safe.player.hp, safe.player.maxHp, 'a wound during the tell interrupts the strike');
  }
});

test('ordinary frightened humans can run to touching distance but never strike, stun, or burst', () => {
  let approached = 0, fled = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = setup(seed), c = civ(r, 106, 100); r.noise(105, 100, 8);
    if (!c.soughtHelp) { fled++; continue; }
    approached++; tick(r, 3);
    assert.ok(Math.hypot(c.x - 100, c.z - 100) < 1.6);
    assert.ok(!c.isMimic && !c.tellT && !c.dead); assert.equal(r.player.hp, r.player.maxHp);
    assert.ok(!r.events.some(e => e.t === 'explode' || e.t === 'hurt'));
  }
  assert.ok(approached > 0 && fled > 0);
});

test('Choir Thread gathers before conversion, spares patients, stops on a finish, and respects the hostile cap', () => {
  for (const end of ['convert', 'interrupt', 'cap']) {
    const [r, e] = scanned(10, 'assimilate'), c = civ(r, 116, 100);
    const patient = r.spawnEnemy('walker', 107, 100, { state: 'patient', isMimic: false }); patient.patient = true;
    tick(r, 10); assert.equal(c.caller, e); assert.ok(c.x < 109 && !c.isMimic);
    if (end === 'interrupt') r.damageEnemy(e, 1e5, { aimed: true });
    if (end === 'cap') for (let i = 0; i < HOSTILE_CAP; i++) { const m = r.spawnEnemy('walker', 135, 105); m.speed = 0; }
    tick(r, 5.8); assert.ok(!c.isMimic && !patient.isMimic);
    tick(r, 0.5); assert.equal(c.isMimic, end === 'convert'); assert.equal(c.state === 'hunt', end === 'convert');
    if (end === 'convert') { r.damageEnemy(c, 1e5); assert.equal(r.civKills, 0); assert.ok(!c.elite); }
  }
});

test('Silt Field slows only inside its radius; Heelprint punishes leaving the stamp and a wound breaks it', () => {
  const [a, aura] = scanned(1, 'aura'); tick(a, 0.1); assert.ok(aura.outlineT > 0 && a.player.sapT > 0);
  a.player.x = 94; tick(a, 0.5); assert.equal(a.player.sapT, 0);
  a.player.x = 100; tick(a, 4); assert.ok(aura.outlineT <= 0 && a.player.sapT > 0 && a.humanLooking(aura));
  for (const answer of ['wait', 'leave', 'wound']) {
    const [r, e] = scanned(30, 'heelprint'); tick(r, 4.6); assert.ok(e.stamp);
    assert.ok(Hud.prototype.statusChips.call({}, r).some(([name]) => name === 'HEELPRINT · STAY IN RING'));
    if (answer === 'wound') r.damageEnemy(e, 5, { aimed: true });
    if (answer !== 'wait') r.player.z += 6;
    tick(r, 3.2); assert.equal(r.player.hp < r.player.maxHp, answer === 'leave');
    assert.ok(!e.stamp && e.spent && r.humanLooking(e));
  }
});

test('a wounded contact can reach nearby crowd cover and leave alive without a corpse or bounty', () => {
  const r = setup(2, { mode: 'raid' }), e = contact(r), crowd = civ(r, 110, 106);
  // A corner separates the operator from the crowd; the wounded figure has a walkable diagonal.
  r.world.fillRect(102, 102, 105, 105, 1);
  r.damageEnemy(e, 3, { aimed: true }); const [x0, z0] = [e.x, e.z];
  assert.ok(e.refuge && Math.hypot(e.refuge.x - crowd.x, e.refuge.z - crowd.z) < 4);
  for (let i = 0; i < 310; i++) { r.time += 1 / 60; r.updateEnemies(1 / 60); }
  const sprint = Math.hypot(e.x - x0, e.z - z0);
  assert.ok(sprint > 6 && sprint < 9 && e.escaped && e.hp > 0);
  assert.deepEqual([r.kills, r.elites, r.pickups.length], [0, 0, 0]);
  assert.ok(!r.events.some(k => k.t === 'reveal' || k.t === 'kill'));
});

test('the radio thief keeps its disguise on the run and an aimed finish recovers its dispatch', () => {
  const [r, e] = scanned(4, 'thief'); tick(r, 6); assert.ok(e.x > 108 && r.humanLooking(e));
  r.damageEnemy(e, 1e5, { aimed: true }); assert.ok(r.player.inv.some(i => i.name === 'Dispatch Radio'));
});

test('unscanned lurkers fight on one elite health bar scaled by local zone and elapsed pressure; all yield elite corpses and gear', () => {
  function engage(zone, heat) {
    const r = new Raid({ world: city, seed: 71 }); r.threat.heat = heat;
    const at = city.containers.find(c => c.zone === zone); const e = contact(r, at.x, at.z);
    r.damageEnemy(e, 4, { aimed: true });
    assert.ok(e.hp < e.maxHp && e.elite && e.state === 'flee'); const left = e.hp;
    assert.equal(r.damageEnemy(e, 1e5), 0); assert.equal(e.hp, left);
    r.damageEnemy(e, 1e5, { aimed: true }); r.damageEnemy(e, 1e5, { aimed: true });
    assert.equal(e.hp, 0); assert.deepEqual([r.kills, r.elites, r.civKills], [1, 1, 0]);
    const corpse = r.events.find(k => k.t === 'kill'); assert.ok(corpse.elite && corpse.body.unmasked && corpse.body.kind === 'walker');
    assert.deepEqual(corpse.body.affixes, e.elite);
    assert.ok(r.pickups.some(k => k.kind === 'item' && k.rarity >= 1) && r.pickups.some(k => k.kind === 'gear'));
    return e;
  }
  const early = engage(1, 0), hot = engage(3, 0), late = engage(1, 16);
  assert.ok(early.maxHp < hot.maxHp && early.maxHp < late.maxHp && early.dmg < hot.dmg && early.dmg < late.dmg);
  assert.deepEqual([early.elite.length, hot.elite.length, late.elite.length], [1, 2, 3]);
});

test('civilian death holds the channel and pays nothing; a completed elite does not extend it', () => {
  const r = setup(9), c = civ(r, 106, 100); r.doScan(); tick(r, 1);
  const cd = r.player.cd.scan; r.damageEnemy(c, 50, { aimed: true });
  assert.equal(r.player.cd.scan, cd + 6); assert.equal(r.civKills, 1);
  assert.equal(r.pickups.length, 0); assert.equal(r.kills, 0); assert.equal(r.player.credits, 0);
  assert.ok(r.events.some(e => e.t === 'toast' && e.icon === 'penalty'));
  r.damageEnemy(civ(r, 107, 100), 50, { aimed: true }); assert.equal(r.player.cd.scan, cd + 6, 'overlapping reports do not stack');
  tick(r, 6.1); assert.equal(r.player.trafficT, 0); const left = r.player.cd.scan;
  r.damageEnemy(contact(r), 1e5, { aimed: true }); assert.equal(r.player.cd.scan, left); assert.equal(r.civKills, 2);
});

test('grenades, storms and pools cannot finish a wounded contact; a point-blank stock strike is a separate aimed contact', () => {
  const r = setup(1, { classId: 'summoner' }), e = contact(r, 108); r.damageEnemy(e, 1, { aimed: true }); e.hp = 1;
  castSkill(r, 'm1', { ...idle, aimX: e.x, aimZ: e.z });
  // Resolve the grenade on the stationary victim, at its exact centre.
  for (let i = 0; i < 32; i++) r.updateProjectiles(1 / 60);
  const streetTarget = r.spawnEnemy('walker', e.x + 2, e.z); streetTarget.hp = 1;
  for (const kind of ['cloud', 'pool', 'storm']) r.addArea({ x: e.x, z: e.z, r: 5, life: 2, kind, owner: 'player', dps: 200, onTick: body => r.playerHit(body, 200, 'dot') });
  for (let i = 0; i < 60; i++) r.updateAreas(1 / 60);
  assert.ok(streetTarget.dead, 'the same area ticks reach a visible hostile');
  assert.ok(e.hp === 1 && r.humanLooking(e) && !e.dead);
  r.player.x = e.x - 1.5; r.player.face = 0;
  r.doScan();
  castSkill(r, 'm1', { ...idle, aimX: e.x, aimZ: e.z });
  for (let i = 0; i < 32; i++) r.updateProjectiles(1 / 60);
  assert.equal(e.hp, 1, 'a point-blank centered grenade still cannot finish');
  for (let i = 0; i < 27; i++) r.updateInteract(1 / 60, { interact: true });
  assert.ok(e.dead && e.wasDisguised); assert.equal(r.projectiles.length, 0, 'stock contact launches no grenade');
});
