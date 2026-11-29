import test from 'node:test';
import assert from 'node:assert/strict';
import { fillCargo } from './pack-fixture.js';
import { generateWorld, reachNear } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { Rng } from '../src/core/rng.js';
import { CONTAINER_KINDS, containerPrompt, searchNoise } from '../src/sim/containers.js';
import { rollGear, packItem, publicView } from '../src/sim/loot.js';
import { applyRaidResult, newProfile, loadProfile, saveProfile } from '../src/sim/profile.js';
import { bagHtml } from '../src/ui/bag.js';
import { searchListHtml } from '../src/ui/hud.js';
import { setLanguage, t } from '../src/i18n/index.js';

const world = generateWorld(20261125);
const raid = (seed = 10, opts = {}) => new Raid({ seed, world, ...opts });
const small = (uid) => ({ uid, kind: 'loot', name: 'Power Cell', value: 45 });
const parcel = () => rollGear(new Rng(3), { slot: 'weapon' });
function stand(r, c) {
  for (const [dx, dz] of [[0, 1.1], [1.1, 0], [0, -1.1], [-1.1, 0]]) {
    Object.assign(r.player, { x: c.x + dx, z: c.z + dz }); r.world.place(r.player);
    if (r.world.circleFree(r.player.x, r.player.z, 0.45) && r.findInteract()?.c === c) return;
  }
  assert.fail('No search position for ' + c.kind);
}

test('district: seven reachable fixture kinds; one upper-floor transit case and two indoor seams', () => {
  const r = raid();
  for (const kind of ['pantry', 'till', 'folio', 'clinic', 'hoist', 'bond', 'recess']) {
    const cs = world.containers.filter((c) => c.kind === kind);
    assert.ok(cs.some((c) => reachNear(world, world.reach, c.x, c.z, 1.5)), kind);
    if (kind === 'bond' || kind === 'recess') {
      assert.equal(cs.length, kind === 'bond' ? 1 : 2); assert.ok(cs.every((c) => c.indoor));
    }
    if (kind === 'bond') assert.equal(world.floorAt(cs[0].x, cs[0].z), 4);
    if (kind === 'folio' || kind === 'bond') assert.ok(cs.every((c) => r.cont[c.id].locked));
    if (kind === 'pantry') assert.ok(cs.every((c) => !r.cont[c.id].locked));
    const open = containerPrompt(cs[0], {}), lock = containerPrompt(cs[0], { locked: true });
    assert.ok(lock.need > open.need && searchNoise(cs[0], { locked: true }) > searchNoise(cs[0], {}));
    assert.match(t(lock.label), /loud/);
  }
});

test('forcing the transit case is audible before it opens; the search cannot reroll the prize', () => {
  const r = raid(), c = world.containers.find((c) => c.kind === 'bond'), st = r.cont[c.id]; stand(r, c);
  const ear = r.spawnEnemy('walker', c.x + 23, c.z, { state: 'disguised' });
  r.updateInteract(0.1, { interact: true });
  assert.ok(ear.aware > 0 && st.progress > 0 && !st.opened); assert.equal(ear.state, 'disguised');
  const started = st.progress;
  r.updateInteract(0.2, {}); assert.ok(st.progress > started && !st.opened, 'letting go of E does not stop a search in reach');
  for (let i = 0; i < 250; i++) r.updateInteract(1 / 60, {});
  assert.ok(st.opened && !r.player.inv.length);
  const item = st.items.find((i) => i.uid === st.prize); assert.ok(item.unid && item.rarity >= 2);
  assert.equal(item.ilvl, 10 * r.tier + 2 * c.zone + 8);
  const receipt = searchListHtml(r.prompt.results, false);
  assert.match(receipt, /High-value find/); assert.ok(receipt.includes(`Item Power ${item.ilvl}`));
  assert.ok(!receipt.includes(item.name)); assert.deepEqual(r.prompt.results.rows.find((row) => row.prize).item, publicView(item));
  r.openContainer(c, st); assert.equal(r.searched, 1); assert.equal(st.items.find((i) => i.uid === st.prize), item);
  r.player.fy -= 4; assert.ok(!r.nearby().some((n) => n.item === item));
});

test('hidden seams sometimes roll the same premium and sometimes only ordinary cargo', () => {
  const r = raid(), c = world.containers.find((c) => c.kind === 'recess'); let wins = 0;
  for (let i = 0; i < 80; i++) {
    const st = {}; r.openContainer(c, st);
    if (st.prize) { wins++; assert.ok(st.items.find((it) => it.uid === st.prize && it.unid && it.rarity >= 2 && it.ilvl >= 18)); }
  }
  assert.ok(wins > 0 && wins < 80);
});

test('packed cargo swaps with clips atomically and both follow the same extraction and loss rules', () => {
  for (const ending of ['extracted', 'dead']) {
    const r = raid(12, { drone: 'courier' }), p = r.player;
    const weapon = parcel(), sample = r.resource('sample');
    for (const it of [weapon, small('a'), small('b'), small('c'), sample]) assert.ok(r.addInv(it));
    assert.equal(weapon.quick, 0); assert.deepEqual(sample.at, { x: 0, y: 0, r: 0 });
    const kg = p.kg; assert.ok(r.bagQuick(sample.uid, 0)); assert.equal(p.kg, kg); assert.equal(sample.quick, 0); assert.ok(weapon.at && weapon.unid);
    const filler = fillCargo(r, i => small('filler' + i));
    assert.ok(!r.bagQuick(r.player.pockets[0].uid, 3)); assert.ok(!r.addInv(small('blocked')));
    assert.ok(r.bagQuick(weapon.uid, 1)); // releases three cells: the displaced power cell is smaller
    for (const id of ['h', 'i', 'j']) assert.ok(r.addInv(small(id)));
    const before = structuredClone(p.inv); assert.ok(!r.bagQuick(filler[0].uid, 1)); assert.deepEqual(p.inv, before);
    assert.ok(r.bagDrop(weapon.uid)); const floor = r.nearby().find((n) => n.item === weapon);
    assert.ok(floor && !('quick' in floor.item) && !('at' in floor.item)); assert.ok(r.bagTake(floor.ref, weapon.uid));
    assert.equal(r.samples, 1); assert.equal(r.brokerSell(sample.uid, true), 0);
    r.finish(ending); const cargo = ending === 'dead' ? r.result.cargo : r.result.inv;
    assert.ok(cargo.every((i) => !('quick' in i) && !('at' in i) && !['resource', 'med'].includes(i.kind)));
    assert.equal(cargo.filter((i) => i.uid === weapon.uid && i.unid).length, 1);
    assert.equal(r.result.samples, ending === 'extracted' ? 1 : 0);
    const prof = newProfile(); prof.tutorial.done = true; const samples = prof.samples;
    applyRaidResult(prof, r.result); assert.equal(prof.samples - samples, r.result.samples); assert.ok(!prof.stash.some((i) => i.uid === sample.uid));
  }
});

test('pack downsizing leaves only unplaced backpack cargo on the ground; quick bar and med pockets survive', () => {
  const r = raid(10, { tier: 3 }), p = r.player, pockets = p.pockets.slice(), big = packItem(new Rng(3), 'ranger');
  r.swapPack(r.dropPickup('pack', p.x, p.z, { item: big }));
  const issue = r.pickups.find((k) => k.item?.starter);
  const kept = r.quickSlots().length + issue.item.w * issue.item.h, total = kept + 12;
  for (let i = 0; i < total; i++) assert.ok(r.addInv(small('cell' + i)));
  const clips = r.quickSlots();
  assert.equal(r.swapPlan(issue.item).left.length, 12);
  assert.ok(!r.bagTake('f' + issue.id, issue.item.uid));
  assert.ok(!r.swapPack(issue, 'change'));
  assert.match(t(r.swapOffer(issue).label), /Confirm spill.*Leave here: Power Cell/);
  assert.ok(r.swapPack(issue, 'confirm'));
  assert.deepEqual(r.quickSlots(), clips); assert.deepEqual(p.pockets, pockets); assert.equal(p.inv.length, kept);
  const left = r.pickups.filter((k) => k.kind === 'loot'); assert.equal(left.length, 12);
  assert.equal(new Set([...left.map((k) => k.item), ...p.inv]).size, total); assert.ok(!r.bagTake('f' + left[0].id, left[0].item.uid));
});

test('a full kitbox leaves its medkit inside; freeing a pocket accepts the same kit before any cargo slot', () => {
  const r = raid(), p = r.player, c = world.containers.find((c) => c.kind === 'clinic'); stand(r, c);
  while (p.pockets.includes(null)) assert.ok(r.stowMedkit());
  fillCargo(r, i => small('cell' + i));
  const st = r.cont[c.id]; r.openContainer(c, st); const med = st.items.find((i) => i.kind === 'med');
  assert.ok(med); const ref = 'c' + c.id; assert.ok(!r.bagTake(ref, med.uid));
  assert.match(bagHtml(r), /No fit · stays in container/); assert.ok(st.items.includes(med));
  r.bagDrop(p.pockets[0].uid); assert.ok(r.bagTake(ref, med.uid)); assert.equal(p.pockets[0], med); assert.ok(!r.bagTake(ref, med.uid));
});

test('old saved packs adopt current dimensions without changing identity or the selected pack', () => {
  const data = new Map(), store = { setItem: (k, v) => data.set(k, v), getItem: (k) => data.get(k), removeItem: (k) => data.delete(k) };
  const p = newProfile(), bag = { ...packItem(new Rng(5), 'ranger'), w: 4, h: 5 }; p.tier = p.tierUnlocked = 3; p.stash.push(bag); p.pack = bag.uid;
  // A save from before itemization named the pack by uid; it loads fitted in the bag slot.
  saveProfile(store, p); const loaded = loadProfile(store); assert.deepEqual(loaded.bags, [{ ...bag, w: 16, h: 16 }]); assert.deepEqual(loaded.stash, []);
  // A fitted pack also adopts current dimensions.
  const again = { ...loaded, bags: [{ ...loaded.bags[0], w: 3, h: 3 }] }; saveProfile(store, again); assert.deepEqual(loadProfile(store).bags[0], { ...bag, w: 16, h: 16 });
});

test('new fixture labels, result details and carry destinations localize without disclosing a seal', () => {
  try {
    setLanguage('zh-CN');
    for (const [kind, k] of Object.entries(CONTAINER_KINDS)) if (k.name) {
      assert.notEqual(t(k.name), k.name); assert.ok(!t(containerPrompt({ kind }, { locked: true }).label).includes(k.name));
    }
    for (const key of ['High-value find', 'No fit · stays in container', 'Quick bar', 'MEDKIT POCKETS', 'RAID BACKPACK', 'CARGO QUICK BAR', 'Banked on extraction']) assert.notEqual(t(key), key);
  } finally { setLanguage('en'); }
});

test('a floor core waits for space, can be dropped and retaken, and extracts as a core only', () => {
  const r = raid(), p = r.player;
  fillCargo(r, i => small('p' + i));
  const k = r.dropPickup('core', p.x, p.z), ref = 'f' + k.id;
  assert.ok(!r.bagTake(ref, k.item.uid)); r.updatePickups(1); assert.ok(r.pickups.includes(k));
  assert.ok(r.bagDrop('p6') && r.bagTake(ref, k.item.uid)); assert.ok(k.item.at); assert.equal(r.cores, 1);
  assert.ok(r.bagDrop(k.item.uid)); assert.equal(r.cores, 0);
  const again = r.nearby().find((n) => n.item.uid === k.item.uid); assert.ok(r.bagTake(again.ref, k.item.uid));
  r.finish('extracted'); assert.equal(r.result.cores, 1); assert.ok(!r.result.inv.some((i) => i.kind === 'resource'));
});
