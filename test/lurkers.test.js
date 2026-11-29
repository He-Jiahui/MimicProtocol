import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { castSkill } from '../src/sim/skills.js';
import { SCAN_COOLDOWN, HOSTILE_CAP } from '../src/sim/data.js';
import { Hud } from '../src/ui/hud.js';
import { readFileSync } from 'node:fs';
import { LURK, HABITS, overhead, scanHint, breakAway } from '../src/sim/lurkers.js';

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
const soldier = (r, x, z, impostor) => r.spawnEnemy('walker', x, z, { state: impostor ? 'disguised' : 'civ', isMimic: impostor, soldier: true });
const still = (...bodies) => { for (const b of bodies) { b.habit = 'stroll'; b.waitT = 1e9; } };
const toasts = (r, text) => r.events.filter(e => e.t === 'toast' && e.text === text).length;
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
    assert.equal(!!c.soughtHelp, c.habit === 'approach', 'only the walk-up habit runs to the operator');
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

test('a wounded contact that reaches crowd cover unseen escapes: no corpse or bounty, a wave at its refuge and an escape prompt', () => {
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
  const wave = r.enemies.filter(k => k.escapeWave && !k.dead);
  assert.equal(wave.length, LURK.wave);
  assert.ok(wave.every(k => k.state === 'hunt' && k.isMimic && Math.hypot(k.x - e.x, k.z - e.z) <= 5));
  assert.equal(toasts(r, 'A hidden monster was allowed to escape'), 1);
  assert.ok(r.events.some(k => k.t === 'banner' && k.title === 'HIDDEN MONSTER ESCAPED'));
  assert.equal(r.escapes, 1);
});

test('an untouched disguise slipping out of sight stays quiet; the escape wave respects the hostile cap', () => {
  const r = setup(2, { mode: 'raid' }), e = contact(r);
  r.world.fillRect(102, 102, 105, 105, 1);
  breakAway(r, e); // an ambush's own retreat: no wound
  for (let i = 0; i < 310; i++) { r.time += 1 / 60; r.updateEnemies(1 / 60); }
  assert.ok(e.escaped && !r.enemies.some(k => k.escapeWave) && !r.escapes);
  const capped = setup(2, { mode: 'raid' }), f = contact(capped);
  capped.world.fillRect(102, 102, 105, 105, 1);
  // The yard is all Shelter, which burns hostiles in a raid: keep the cap-fillers standing.
  for (let i = 0; i < HOSTILE_CAP - 3; i++) { const m = capped.spawnEnemy('walker', 135, 105); m.speed = 0; m.invuln = true; }
  capped.damageEnemy(f, 3, { aimed: true });
  for (let i = 0; i < 310; i++) { capped.time += 1 / 60; capped.updateEnemies(1 / 60); }
  assert.ok(f.escaped); assert.equal(capped.enemies.filter(k => k.escapeWave).length, 3);
  assert.equal(capped.hostileCount(), HOSTILE_CAP);
  assert.equal(toasts(capped, 'A hidden monster was allowed to escape'), 1);
});

test('the radio thief keeps its disguise on the run; an aimed finish reveals it and killing it recovers the dispatch', () => {
  const [r, e] = scanned(4, 'thief'); tick(r, 6); assert.ok(e.x > 108 && r.humanLooking(e));
  r.damageEnemy(e, 1e5, { aimed: true });
  assert.ok(!e.dead && e.state === 'revealing' && e.elite && !r.player.inv.some(i => i.name === 'Dispatch Radio'));
  r.damageEnemy(e, 1e7, { aimed: true }); assert.ok(e.dead && r.player.inv.some(i => i.name === 'Dispatch Radio'));
});

test('an aimed finish on a disguise reveals a living elite scaled by zone and pressure; only killing it pays an elite corpse and gear', () => {
  function engage(zone, heat) {
    const r = new Raid({ world: city, seed: 71 }); r.threat.heat = heat;
    const at = city.containers.find(c => c.zone === zone); const e = contact(r, at.x, at.z), loot = r.pickups.length;
    r.damageEnemy(e, 4, { aimed: true });
    assert.ok(e.cover === LURK.body - 4 && e.hp === e.maxHp && e.elite && e.state === 'flee');
    assert.equal(r.damageEnemy(e, 1e5), 0); assert.equal(e.cover, LURK.body - 4);
    r.damageEnemy(e, 1e5, { aimed: true });
    // The finishing blow on the coat is no kill: the creature stands up at full elite health.
    assert.ok(!e.dead && e.state === 'revealing' && e.wasDisguised && e.hp === e.maxHp && e.scale === 1.25);
    assert.deepEqual([r.kills, r.elites, r.civKills, r.pickups.length], [0, 0, 0, loot]);
    assert.ok(r.events.some(k => k.t === 'reveal') && !r.events.some(k => k.t === 'kill'));
    tick(r, 0.5); assert.equal(e.state, 'hunt');
    r.damageEnemy(e, 1e7, { aimed: true });
    assert.ok(e.dead); assert.deepEqual([r.kills, r.elites, r.civKills], [1, 1, 0]);
    const corpse = r.events.find(k => k.t === 'kill'); assert.ok(corpse.elite && corpse.body.unmasked && corpse.body.kind === 'walker');
    assert.deepEqual(corpse.body.affixes, e.elite);
    const drops = r.pickups.slice(loot);
    assert.ok(drops.some(k => k.kind === 'item' && k.rarity >= 1) && drops.some(k => k.kind === 'gear'));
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
  const r = setup(1, { classId: 'summoner' }), e = contact(r, 108); r.damageEnemy(e, 1, { aimed: true }); e.cover = 1;
  castSkill(r, 'm1', { ...idle, aimX: e.x, aimZ: e.z });
  // Resolve the grenade on the stationary victim, at its exact centre.
  for (let i = 0; i < 32; i++) r.updateProjectiles(1 / 60);
  const streetTarget = r.spawnEnemy('walker', e.x + 2, e.z); streetTarget.hp = 1;
  for (const kind of ['cloud', 'pool', 'storm']) r.addArea({ x: e.x, z: e.z, r: 5, life: 2, kind, owner: 'player', dps: 200, onTick: body => r.playerHit(body, 200, 'dot') });
  for (let i = 0; i < 60; i++) r.updateAreas(1 / 60);
  assert.ok(streetTarget.dead, 'the same area ticks reach a visible hostile');
  assert.ok(e.cover === 1 && r.humanLooking(e) && !e.dead);
  r.player.x = e.x - 1.5; r.player.face = 0;
  r.doScan();
  castSkill(r, 'm1', { ...idle, aimX: e.x, aimZ: e.z });
  for (let i = 0; i < 32; i++) r.updateProjectiles(1 / 60);
  assert.equal(e.cover, 1, 'a point-blank centered grenade still cannot finish');
  for (let i = 0; i < 27; i++) r.updateInteract(1 / 60, { interact: true });
  assert.ok(!e.dead && e.state === 'revealing' && e.wasDisguised, 'the stock strike breaks the coat; the creature stands up');
  assert.equal(r.kills, 1, 'only the visible street target'); assert.equal(r.projectiles.length, 0, 'stock contact launches no grenade');
});

test('a wound never prints identity over the head; only a completed Scan names a traced body', () => {
  const r = setup(5), e = contact(r), c = civ(r, 106, 103);
  assert.equal(overhead(r, e), null); assert.equal(overhead(r, c), null);
  r.damageEnemy(e, 10, { aimed: true }); r.damageEnemy(c, 10, { aimed: true });
  assert.ok(e.lurker && e.elite && e.alertAt !== undefined, 'the wound engaged a lurker play and an elite');
  assert.ok(!(e.outlineT > 0) && !(e.linkT > 0) && !e.scanned);
  // A hurt innocent and a hurt disguise carry the same plain bar and nothing else.
  assert.deepEqual(overhead(r, e), { tag: 'hurt', hurt: 0.75 }); assert.deepEqual(overhead(r, c), overhead(r, e));
  // Even with link timers forced on, an unscanned body shows no kind, play or awareness.
  e.linkT = e.outlineT = 3; assert.deepEqual(overhead(r, e), { tag: 'hurt', hurt: 0.75 }); e.linkT = e.outlineT = 0;
  tick(r, 0.5); r.doScan();
  const s = overhead(r, e), h = overhead(r, c);
  assert.equal(s.tag, 'traced'); assert.equal(s.kind, 'Husk'); assert.equal(typeof s.pct, 'number'); assert.ok(s.elite);
  assert.equal(h.tag, 'human');
  // The overlay itself only reads that descriptor for human-looking bodies.
  const src = readFileSync(new URL('../src/ui/hud.js', import.meta.url), 'utf8');
  assert.ok(!/PLAYS|e\.aware/.test(src), 'the HUD never reads awareness or plays straight off the body');
});

test('pedestrians walk up, keep a berth, gather or stroll; disguises draw the same habits and an approach never strikes', () => {
  const r = setup(12), count = (list) => Object.fromEntries(HABITS.map(([h]) => [h, list.filter(b => b.habit === h).length]));
  const people = [], disguises = [];
  for (let i = 0; i < 200; i++) { people.push(civ(r, 60 + (i % 20) * 4, 70 + Math.floor(i / 20) * 6)); disguises.push(contact(r, 62 + (i % 20) * 4, 72 + Math.floor(i / 20) * 6)); }
  for (const list of [people, disguises]) {
    const n = count(list);
    assert.ok(n.approach >= 25 && n.approach <= 65 && n.wary >= 20 && n.gather >= 30 && n.stroll >= 40, JSON.stringify(n));
  }
  for (const mimic of [false, true]) {
    const s = setup(13), up = mimic ? contact(s, 110, 100) : civ(s, 110, 100), shy = civ(s, 104, 100);
    up.habit = 'approach'; shy.habit = 'wary';
    tick(s, 4);
    assert.ok(Math.hypot(up.x - 100, up.z - 100) < 2.6, 'the walk-up closes to talking distance');
    assert.ok(Math.hypot(shy.x - 100, shy.z - 100) > LURK.berth - 0.3, 'the wary one keeps its distance');
    assert.equal(s.player.hp, s.player.maxHp); assert.ok(!s.events.some(k => k.t === 'hurt' || k.t === 'explode'));
    assert.ok(s.humanLooking(up) && !up.dead);
  }
  const g = setup(14), knot = [civ(g, 130, 120), civ(g, 134, 121), contact(g, 131, 125), civ(g, 128, 117), civ(g, 133, 116)];
  for (const b of knot) b.habit = 'gather';
  tick(g, 9);
  const sizes = new Map();
  for (const b of knot) { assert.ok(b.knot); sizes.set(b.knot, (sizes.get(b.knot) || 0) + 1); }
  assert.ok([...sizes.values()].every(n => n >= 1 && n <= LURK.knot) && Math.max(...sizes.values()) >= 2);
  for (const b of knot) assert.ok(Math.hypot(b.x - b.knot.x, b.z - b.knot.z) < 1.8, 'each member stands at its knot');
});

test('lingering near a knot that hides a lurker turns nearby pedestrians into small monsters; patients spared; the cap holds', () => {
  for (const end of ['linger', 'leave', 'cap']) {
    const r = setup(15), e = contact(r, 108, 100), a = civ(r, 110, 101), b = civ(r, 109, 98);
    const patient = r.spawnEnemy('walker', 108, 102, { state: 'patient', isMimic: false }); patient.patient = true;
    still(e, a, b);
    if (end === 'cap') for (let i = 0; i < HOSTILE_CAP; i++) { const m = r.spawnEnemy('walker', 135, 105); m.speed = 0; }
    tick(r, LURK.take - 0.3); assert.ok(!a.dead && !b.dead);
    if (end === 'leave') { r.player.z = 130; r.world.place?.(r.player); }
    tick(r, 0.6);
    const made = r.enemies.filter(m => m.assimilated && !m.dead);
    if (end !== 'linger') { assert.equal(made.length, 0); assert.ok(!a.dead && !b.dead); continue; }
    assert.equal(made.length, 1); assert.ok(['mite', 'walker'].includes(made[0].kind) && made[0].state === 'hunt');
    assert.equal([a, b].filter(c => c.dead && c.assimilated).length, 1);
    tick(r, LURK.takeEvery + 0.1);
    assert.ok(a.dead && b.dead && !patient.dead && !patient.isMimic);
    assert.ok(r.humanLooking(e) && !e.dead, 'the hidden one is still hidden');
    assert.equal(r.civKills, 0); assert.equal(toasts(r, 'Pedestrians are being assimilated. Find the hidden one.'), 1);
  }
});

test('killing a real soldier is an innocent kill: Scan held, the fine, no loot', () => {
  const r = setup(9), s = soldier(r, 106, 100, false); assert.equal(s.hp, LURK.soldierHp);
  r.damageEnemy(s, LURK.soldierHp - 1, { aimed: true }); assert.ok(!s.dead && s.state === 'flee');
  const cd = r.player.cd.scan; r.damageEnemy(s, 5, { aimed: true });
  assert.ok(s.dead); assert.equal(r.civKills, 1); assert.equal(r.player.cd.scan, cd + LURK.traffic);
  assert.equal(toasts(r, 'Soldier killed: emergency traffic holds Scan. Command fine: 50 Cash.'), 1);
  assert.deepEqual([r.kills, r.elites, r.pickups.length, r.player.credits], [0, 0, 0, 0]);
  const c = civ(r, 107, 100); r.damageEnemy(c, 50, { aimed: true });
  assert.equal(r.civKills, 2); assert.equal(toasts(r, 'Civilian killed: emergency traffic holds Scan. Command fine: 50 Cash.'), 1);
});

test('a real soldier follows and fires on hostiles for the escort, then leaves; an impostor fires blanks', () => {
  for (const impostor of [false, true]) {
    const r = setup(21), s = soldier(r, 108, 100, impostor);
    tick(r, 0.5); assert.ok(s.escortUntil > r.time); assert.equal(toasts(r, 'A soldier falls in with you'), 1);
    r.player.z = 112; tick(r, 4); assert.ok(Math.hypot(s.x - 100, s.z - 112) < 3.2, 'it keeps with the operator');
    const m = r.spawnEnemy('walker', 100, 120); m.speed = 0; m.atkCd = 1e9;
    tick(r, 4);
    const shots = r.events.filter(k => k.t === 'beam' && k.col && k.col[0] === 1 && k.col[1] === 0.86).length;
    assert.ok(shots >= 3, 'tracers either way');
    if (impostor) { assert.equal(m.hp, m.maxHp); assert.ok(s.blanks >= 3); }
    else assert.ok(m.dead || m.hp < m.maxHp - 2 * LURK.rifleDmg);
    tick(r, LURK.escort - 8.2);
    assert.ok(s.escortDone && !(s.escortUntil > r.time)); assert.equal(toasts(r, 'The soldier returns to patrol'), 1);
    const n = r.spawnEnemy('walker', s.x + 5, s.z); n.speed = 0; n.atkCd = 1e9; const hp = n.hp;
    tick(r, 3); assert.equal(n.hp, hp, 'after the escort it no longer fights');
  }
});

test('small monsters go for a real soldier and can kill it; they leave an impostor in uniform alone', () => {
  for (const kind of ['walker', 'mite']) for (const impostor of [false, true]) {
    const r = setup(22), s = soldier(r, 130, 100, impostor); still(s);
    const m = r.spawnEnemy(kind, 134, 100); m.dmg = 30;
    tick(r, 0.2); assert.equal(m.postTarget === s, !impostor, kind + (impostor ? ' impostor' : ' real'));
    tick(r, 12);
    if (impostor) { assert.ok(!s.dead && s.cover === s.coverMax && s.state === 'disguised'); continue; }
    assert.ok(s.dead && s.fallen); assert.equal(r.civKills, 0); assert.equal(toasts(r, 'A soldier fell'), 1);
  }
  const big = setup(22), s = soldier(big, 130, 100, false); still(s);
  const brute = big.spawnEnemy('brute', 134, 100); tick(big, 0.2); assert.notEqual(brute.postTarget, s, 'heavier hostiles keep to the operator');
});

test('a uniform takes the longer trace: one 4 s window names a street disguise but not an impostor soldier', () => {
  const r = setup(23), plain = contact(r, 112, 100), imp = soldier(r, 112, 106, true), real = soldier(r, 112, 94, false);
  for (const s of [imp, real]) s.escortDone = true;
  r.doScan();
  assert.equal(overhead(r, plain).tag, 'traced');
  assert.equal(overhead(r, imp).tag, 'trace'); assert.deepEqual(overhead(r, imp), overhead(r, real), 'the real one and the impostor read the same while tracing');
  tick(r, 4.1);
  assert.ok(!(plain.outlineT > 0) || plain.outlineT < 0.1);
  assert.ok(!imp.scanned && !(imp.outlineT > 0) && !(real.humanT > 0)); assert.equal(overhead(r, imp).tag, 'trace');
  tick(r, LURK.trace - 4.1 + 0.1);
  assert.ok(imp.scanned && imp.outlineT > 0); assert.equal(overhead(r, imp).tag, 'traced'); assert.equal(overhead(r, real).tag, 'human');
  assert.equal(toasts(r, 'Trace complete: an impostor in uniform'), 1); assert.equal(toasts(r, 'Trace complete: the soldier is human'), 1);
  // Wounded and broken like any other disguise: it flees, then stands up as a living elite.
  r.damageEnemy(imp, 10, { aimed: true }); assert.equal(imp.state, 'flee');
  r.damageEnemy(imp, 1e5, { aimed: true }); assert.ok(!imp.dead && imp.state === 'revealing' && imp.elite); assert.equal(r.kills, 0);
});

test('splash, pools, dots and unaimed hits never wound or reveal pedestrians, soldiers or impostors', () => {
  const r = setup(1), bodies = [civ(r, 104, 100), contact(r, 104, 102), soldier(r, 104, 98, false), soldier(r, 103, 101, true)];
  still(...bodies);
  for (const kind of ['cloud', 'pool', 'storm']) r.addArea({ x: 104, z: 100, r: 6, life: 1, kind, owner: 'player', dps: 300, onTick: body => r.playerHit(body, 300, 'dot') });
  for (let i = 0; i < 60; i++) r.updateAreas(1 / 60);
  for (const b of bodies) { r.damageEnemy(b, 500, { aimed: true, area: true }); r.damageEnemy(b, 500, { dot: true }); r.damageEnemy(b, 500); }
  for (const b of bodies) assert.ok(!b.dead && r.humanLooking(b) && !b.wasDisguised && (b.isMimic ? b.cover === b.coverMax : b.hp === b.maxHp));
  assert.equal(r.civKills, 0);
});

test('with Scan ready among pedestrians and no recent pulse, a rate-limited hint suggests Scan and never pulses', () => {
  const r = new Raid({ world: city, seed: 3, mode: 'raid' }), at = city.containers.find(c => c.zone === 1);
  Object.assign(r.player, { x: at.x, z: at.z }); city.place(r.player);
  civ(r, at.x + 3, at.z); civ(r, at.x, at.z + 3); contact(r, at.x - 3, at.z - 3);
  r.time = 40;
  assert.equal(scanHint(r), true); assert.equal(scanHint(r), false);
  const text = 'Hidden ones may walk among these pedestrians. Scan can reveal them.';
  assert.equal(toasts(r, text), 1); assert.equal(r.scanFx, null, 'the hint never scans');
  r.time += LURK.hint; r.doScan(); assert.equal(scanHint(r), false, 'not while Scan is cooling');
  r.player.cd.scan = 0; assert.equal(scanHint(r), false, 'not straight after a pulse');
  r.time += LURK.lastPulse; assert.equal(scanHint(r), true);
});
