import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../src/sim/data.js';
import { guideFor, monsterKinds, watchEncounters, fileEncounters } from '../src/sim/bestiary.js';
import { newProfile, saveProfile, loadProfile } from '../src/sim/profile.js';
import { PracticeSession, RANGE_DEFAULTS } from '../src/sim/practice.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { rangeSetupHTML } from '../src/ui/practice.js';
import { Hud } from '../src/ui/hud.js';
import { icon } from '../src/ui/icons.js';

const yard = generateWorld(7, { annex: true });
function account() {
  const data = new Map(), p = newProfile(); let writes = 0;
  const storage = { getItem: k => data.get(k), setItem: (k, v) => { writes++; data.set(k, v); }, removeItem: k => data.delete(k) };
  return { p, storage, get writes() { return writes; }, drain(r) { fileEncounters(r, r.events.splice(0), p, () => saveProfile(storage, p)); } };
}

test('range setup offers flat confirmable choices and a manual group size; a fresh journal offers just the dummy', () => {
  const h = rangeSetupHTML(new PracticeSession());
  assert.doesNotMatch(h, /<(select|option)\b/i);
  for (const field of ['classId', 'moving', 'counter', 'mortal', 'refresh', 'level', 'strength', 'kinds']) {
    assert.match(h, new RegExp(`<button type="button" data-field="${field}" [^>]*aria-pressed="true"`));
  }
  assert.match(h, /name="count" type="number"[^>]*step="1"/);
  assert.match(h, /type="submit"/);
  assert.deepEqual([...h.matchAll(/data-field="kinds" value="([^"]+)"/g)].map(m => m[1]), ['dummy']);
  assert.doesNotMatch(h, /data-guide=/);
});

test('the journal uses a distinct body portrait per kind and keeps unfiled plates anonymous and inert', () => {
  const html = rangeSetupHTML(new PracticeSession(['walker']));
  const ids = ['dummy', ...monsterKinds], portraits = ids.map(id => icon(`portrait-${id}`));
  assert.ok(portraits.every(Boolean)); assert.equal(new Set(portraits).size, ids.length);
  const locked = [...html.matchAll(/<div class="rangeEntry rangeLocked">(.*?)<\/div>/g)].map(m => m[1]);
  assert.equal(locked.length, monsterKinds.length - 1);
  for (const id of monsterKinds.filter(id => id !== 'walker')) {
    const plate = locked.find(row => row.includes(icon(`portrait-${id}`)));
    assert.ok(plate); assert.ok(!plate.includes(ENEMIES[id].name)); assert.doesNotMatch(plate, /<button|data-guide|data-field/);
  }
  assert.ok(html.match(/<article class="rangeGuide">(.*?)<\/article>/s)[1].includes(icon('portrait-walker')));
});

test('field contact files visible living monsters, never distant spawns, hidden shapes, people, or decoys', () => {
  const a = account(), r = new Raid({world: yard, mode: 'tutorial'}); watchEncounters(r, a.p, false);
  r.player.x = 89; r.player.z = 82;
  const spawn = (id, opts = {}) => r.spawnEnemy(id, 92, 82, opts);
  const close = spawn('brute'); r.spawnEnemy('titan', 12, 25); spawn('hollow', {state: 'disguised'});
  spawn('dummy'); spawn('walker', {state: 'civ', isMimic: false}); spawn('mite').decoyT = 3;
  assert.deepEqual(a.p.bestiary, []); assert.equal(guideFor(a.p.bestiary, 'brute'), null);
  const sees = r.seesBody; r.seesBody = () => false; r.updateEnemies(1/60); a.drain(r);
  assert.deepEqual(a.p.bestiary, [], 'a wall blocks an otherwise close sighting');
  r.seesBody = sees; r.updateEnemies(1/60); a.drain(r);
  assert.equal(close.hp, close.maxHp); assert.deepEqual(a.p.bestiary, ['brute']);
  assert.match(guideFor(loadProfile(a.storage).bestiary, 'brute').source, /charge lane/);
  const n = a.writes; r.updateEnemies(1/60); a.drain(r); assert.equal(a.writes, n);
  const shooter = r.spawnEnemy('lobber', 12, 25); r.damagePlayer(1, 89, 82, {src: shooter}); a.drain(r);
  assert.ok(a.p.bestiary.includes('lobber'), 'incoming combat contact also counts');
  const longShot = r.spawnEnemy('mote', 12, 25); r.playerHit(longShot, 9999, 'ballistic', {aimed: true}); a.drain(r);
  assert.ok(longShot.dead); assert.ok(a.p.bestiary.includes('mote'), 'a first hit can arrive before proximity detection');
});

for (const replay of [false, true]) test(`chapter sightings file once across reload and wait for reveal (replay=${replay})`, () => {
  const { p, storage } = account();
  function enter(profile) {
    const r = new Raid({ world: yard, mode: 'chapter' });
    watchEncounters(r, profile, replay);
    Object.assign(r.player, { x: 89, z: 82 });
    return r;
  }
  let writes = 0;
  const see = (r, profile) => {
    r.updateEnemies(1/60);
    fileEncounters(r, r.events, profile, () => { writes++; saveProfile(storage, profile); });
    const toasts = [];
    Hud.prototype.handleEvents.call({ toast(_color, render) { toasts.push(render()); } }, r.events);
    r.events.length = 0;
    return toasts.join(' ');
  };
  const r = enter(p), hidden = r.spawnEnemy('hollow', 92, 82, { state: 'disguised' });
  assert.doesNotMatch(see(r, p), /Field guide/); assert.equal(writes, 0);
  r.spawnEnemy('brute', 92, 82); r.spawnEnemy('mite', 93, 82);
  const receipt = see(r, p);
  assert.match(receipt, /Field guide · Brute \+ Mite/); assert.equal(writes, 1);
  assert.deepEqual(p.bestiary, ['brute', 'mite']);
  r.reveal(hidden, true); assert.match(see(r, p), /Field guide · Hollow/);
  const q = loadProfile(storage), again = enter(q);
  assert.deepEqual(new Set(q.bestiary), new Set(['brute', 'mite', 'hollow']));
  again.spawnEnemy('brute', 92, 82); assert.doesNotMatch(see(again, q), /Field guide/);
  assert.equal(writes, 2);
});

test('every monster body has a field guide, and saves keep only actual encountered IDs', () => {
  for (const [id, body] of Object.entries(ENEMIES)) {
    assert.equal(monsterKinds.includes(id), !body.structure);
    if (!body.structure) assert.ok(guideFor([id], id).source);
  }
  const a = account(); delete a.p.bestiary; saveProfile(a.storage, a.p); assert.deepEqual(loadProfile(a.storage).bestiary, []);
  a.p.bestiary = ['walker','walker','dummy','cyst','fake']; saveProfile(a.storage, a.p); assert.deepEqual(loadProfile(a.storage).bestiary, ['walker']);
  for (const mode of ['tutorial','prologue','idle','hub','range']) {
    const r = {mode}; watchEncounters(r, a.p, true); assert.equal(r.seenMonsters, undefined);
  }
});

test('mixed selections honor the typed total and use real bodies; locked and duplicate kinds cannot consume a slot', () => {
  const s = new PracticeSession(['mite','mote']);
  const h = rangeSetupHTML(s); assert.match(h, /data-guide="mote"/); assert.doesNotMatch(h, /data-guide="titan"/);
  const r = s.build(yard, {...RANGE_DEFAULTS, kinds: ['mite','titan','mote','mite'], count: '7'});
  assert.deepEqual(s.targets.map(e => e.kind), ['mite','mote','mite','mote','mite','mote','mite']);
  assert.ok(s.targets.every(e => e.hp === ENEMIES[e.kind].hp && e.state === 'hunt'));
  r.player.invuln = true;
  for (let i = 0; i < 360; i++) stepRaid(r, 1/60);
  assert.ok(r.events.some(e => e.cast === 'laser' || e.name === 'rail'), 'the Mote uses its live beam');
  s.build(yard, {...s.setup, kinds: ['titan']}); assert.ok(s.targets.every(e => e.kind === 'dummy'));
});

test('mixed range kills, native summons, chest picks, death and refresh cause zero profile writes', () => {
  const a = account(); a.p.bestiary = ['titan','matron']; saveProfile(a.storage, a.p);
  const before = structuredClone(a.p), writes = a.writes, s = new PracticeSession(a.p.bestiary);
  const r = s.build(yard, {...RANGE_DEFAULTS, kinds: ['titan','matron'], count: 2}); watchEncounters(r, a.p, false);
  r.player.invuln = true;
  const [titan,boss] = s.targets; r.player.x = titan.x + 4; r.player.z = titan.z; stepRaid(r, 1/60);
  assert.ok(r.enemies.some(e => e.kind === 'mite'), 'the live Titan can call its own reinforcements');
  // The live boss intro protects it before the opening attack.
  for (let i = 0; i < 180; i++) stepRaid(r, 1/60);
  for (const e of r.enemies) r.playerHit(e, 1e6, 'ballistic', {aimed:true});
  assert.ok(titan.dead && boss.dead); assert.deepEqual(r.pickups, []); assert.equal(r.player.credits, 0);
  for (let i = 0; i < 3; i++) { s.openChest(r); r.pickChoice(0); }
  r.player.invuln = false; r.damagePlayer(1e6, 0, 0); assert.ok(r.over && !r.result); a.drain(r);
  const fresh = s.build(yard); assert.equal(fresh.player.itemCount, 3); assert.equal(fresh.player.hp, fresh.player.maxHp);
  a.drain(fresh); assert.equal(a.writes, writes); assert.deepEqual(a.p, before); assert.deepEqual(loadProfile(a.storage), before);
  assert.deepEqual(new PracticeSession(a.p.bestiary).build(yard).player.items, {});
});
