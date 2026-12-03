import test from 'node:test';
import assert from 'node:assert/strict';
import { fillCargo } from './pack-fixture.js';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { gearStats, packItem } from '../src/sim/loot.js';
import { Rng } from '../src/core/rng.js';
import * as P from '../src/sim/profile.js';
import { bagHtml, departureBagHtml } from '../src/ui/bag.js';
import { liftLabel, loadoutSummary, departureBag } from '../src/ui/loadout.js';
import { t, setLanguage } from '../src/i18n/index.js';

const world = generateWorld(20261125);
const rng = new Rng(177);
function storage() {
  const map = new Map();
  return { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
}
function veteran(tier = 3) {
  const p = P.newProfile(); p.tutorial.done = true; p.tierUnlocked = 3; p.tier = tier; p.cash = 1000; return p;
}
function launch(p, store = storage()) {
  const r = new Raid({ world, tier: p.tier, gear: gearStats(p.equipped), ...P.raidLoadout(p) });
  P.commitDeparture(p, store); return r;
}
const drop = (r, type) => r.dropPickup('pack', r.player.x, r.player.z, { item: packItem(rng, type) });
const take = (r, k) => r.bagTake('f' + k.id, k.item.uid);
const cargo = (uid) => ({ uid, kind: 'loot', name: 'Power Cell', value: 45 });

test('leaving or deploying from voluntary training restores the incoming kit; a failed departure spends nothing', () => {
  const p = P.newProfile(), store = storage();
  p.tierUnlocked = 2; P.setTier(p, 2); p.cash = 800;
  for (const [kind, type] of [['pack', 'patrol'], ['drone', 'courier'], ['med', 'trauma']]) {
    assert.ok(P.buyItem(p, kind, type).ok);
    if (kind === 'med') assert.ok(P.orderMed(p, type, 1).ok);
    else assert.ok(P.equipItem(p, p.stash.find(it => it.kind === kind).uid).ok);
  }
  const entering = structuredClone(p);
  assert.ok(P.startHubTraining(p));
  for (let n = 0; n < 8; n++) assert.ok(P.enhanceItem(p, p.equipped.weapon.uid).ok);
  assert.ok(P.unequipItem(p, p.bags[0].uid).ok && P.unequipItem(p, p.bay.uid).ok);
  assert.equal(P.sellItem(p, entering.bay.uid).cash, 48);
  assert.ok(P.orderMed(p, 'trauma', -1).ok);
  P.setClass(p, 'blade'); p.chapter = { step: 5, mode: 'explore', facts: { carrier: 'well' } };
  p.tutorial.prologue = 'P-T3';
  P.saveProfile(store, p);
  const back = P.loadProfile(store), during = structuredClone(back);
  const assertRestored = q => {
    for (const key of ['cash', 'samples', 'cores', 'equipped', 'bags', 'bay', 'stash', 'medOrder']) assert.deepEqual(q[key], entering[key], key);
    assert.equal(q.classId, 'blade'); assert.equal(q.tier, 2);
    assert.deepEqual(q.chapter, during.chapter); assert.equal(q.tutorial.prologue, 'P-T3');
    assert.equal(q.tutorial.done, false); assert.equal(P.hubTutorialActive(q), false);
  };
  const quit = structuredClone(back); assert.ok(P.endHubTraining(quit)); assertRestored(quit);
  const preview = P.departureProfile(back); assertRestored(preview); assert.deepEqual(back, during);
  const raid = new Raid({ world, tier: preview.tier, classId: preview.classId, gear: P.profileStats(preview), ...P.raidLoadout(preview) });
  assert.deepEqual(raid.gear, P.profileStats(entering)); assert.equal(raid.packOut, entering.bags[0].uid);
  assert.equal(raid.drone, 'courier'); assert.equal(raid.player.pockets.filter(Boolean).length, 3);
  assert.equal(raid.player.pockets[2].quality, 'trauma');
  const departure = { deployId: 'restored-kit', classId: 'blade', tier: 2 };
  assert.throws(() => P.commitDeparture(back, { setItem() { throw Error('disk full'); } }, departure));
  assert.deepEqual(back, during, 'failed writes preserve the entire workshop for retry');
  P.commitDeparture(back, store, departure);
  const saved = P.loadProfile(store);
  assert.deepEqual(saved.equipped, entering.equipped); assert.deepEqual(saved.bay, entering.bay);
  assert.equal(saved.cash, entering.cash); assert.equal(saved.tutorial.hubTraining, 'closed');
  assert.equal(saved.bags[0], null); assert.deepEqual(saved.medOrder, []); assert.deepEqual(saved.stash, []);
  assert.equal(saved.history.at(-1).drone, raid.drone); assert.equal(saved.history.at(-1).pack, entering.bags[0].name);
  assert.equal(P.startHubTraining(saved), false);
});

test('the fixed Tier I ward leaves a fitted higher-tier exploration pack at the hub', () => {
  const p = veteran(2), disk = storage();
  P.buyItem(p, 'pack', 'patrol'); const patrol = p.stash[0]; P.equipItem(p, patrol.uid);
  p.chapter = { step: 1, mode: 'mainline' };
  assert.match(liftLabel(p), /Tier I · Issue Field Pack/);
  assert.equal(departureBag(p).pack.pack, 'issue');
  const r = new Raid({ world, tier: 1, ...P.raidLoadout(p, 1) });
  assert.equal(r.packOut, null);
  P.commitDeparture(p, disk, { deployId: 'ward-issue', tier: r.tier });
  assert.equal(p.history.at(-1).pack, r.player.pack.name);
  assert.equal(P.loadProfile(disk).bags[0].uid, patrol.uid);
  p.chapter.mode = 'explore';
  assert.equal(departureBag(p).pack.uid, patrol.uid); assert.equal(p.tier, 2);
});

test('training and extraction unlock permissions, never free copies or class/job shortcuts', () => {
  const p = P.newProfile(); P.startHubTraining(p); p.tierUnlocked = 2;
  assert.ok(!P.buyItem(p, 'pack', 'patrol').ok && !P.buyItem(p, 'med', 'standard').ok); assert.equal(p.cash, 300);
  p.tierUnlocked = 1;
  const annex = new Raid({ world, mode: 'tutorial' }); annex.finish('extracted'); P.applyRaidResult(p, annex.result);
  assert.equal(p.tierUnlocked, 1); p.tutorial.done = true;
  const dead = launch(p); dead.finish('dead'); dead.result.classXp.gain = 10000; dead.result.jobs = [{ name: 'Survey', stars: 3 }];
  P.applyRaidResult(p, dead.result); assert.ok(!P.buyItem(p, 'pack', 'patrol').ok);
  for (const tier of [1, 2]) {
    assert.ok(P.setTier(p, tier).ok); const r = launch(p); r.finish('extracted'); P.applyRaidResult(p, r.result);
    assert.equal(p.tierUnlocked, tier + 1); assert.equal(p.stash.filter((it) => it.kind === 'pack').length, 0);
  }
});

test('the counter sells individual Patrols by unlock; assignment and deployment obey the selected tier', () => {
  const p = veteran(1); assert.ok(P.buyItem(p, 'pack', 'patrol').ok && P.buyItem(p, 'pack', 'patrol').ok);
  const [a, b] = p.stash; assert.notEqual(a.uid, b.uid); assert.deepEqual(p.bags, [null], 'a bought pack is not fitted'); assert.equal(p.cash, 680);
  assert.ok(!P.buyItem(p, 'pack', 'ranger').ok && !P.buyItem(p, 'pack', 'issue').ok && !P.equipItem(p, a.uid).ok);
  P.setTier(p, 2); assert.ok(P.equipItem(p, b.uid).ok); assert.equal(P.activePack(p), b); assert.deepEqual([p.stash, p.bags], [[a], [b]], 'fitting moves it to the bag bar');
  const big = packItem(rng, 'ranger'); p.stash.push(big); assert.ok(!P.equipItem(p, big.uid).ok);
  P.setTier(p, 3); P.equipItem(p, big.uid); assert.deepEqual([p.stash, p.bags], [[a, b], [big]], 'the replaced pack returns to the stash'); P.setTier(p, 1);
  assert.equal(t(p.packNotice), 'Tier I: Issue Field Pack. Long-Range stays in stash.');
  assert.match(liftLabel(p), /Issue Field Pack · 64 cells · Medkits 2\/8 · Drone: none assigned/);
  assert.deepEqual(p.bags, [null]); const r = launch(p); r.finish('dead'); P.applyRaidResult(p, r.result);
  assert.deepEqual(p.stash, [a, b, big]); P.setTier(p, 3); assert.deepEqual(p.bags, [null]);
  P.setTier(p, 1); assert.equal(P.sellItem(p, a.uid).cash, 80); assert.equal(P.sellItem(p, big.uid).cash, 160);
  assert.ok(!P.buyItem(p, 'pack', 'ranger').ok); assert.deepEqual(p.stash, [b]);
});

test('general containers suppress the pack roll in I, use Patrol in II and the original zone split in III', () => {
  const crate = world.containers.find((c) => c.kind === 'crate'); assert.ok(crate);
  for (const tier of [1, 2, 3]) for (const zone of [1, 3]) for (const hit of [false, true]) for (const ranger of [false, true]) {
    const r = new Raid({ world, tier }); let rolls = 0, splits = 0;
    r.rLoot.chance = (rate) => {
      if (rate === 0.035) { rolls++; return hit; }
      if (rolls && rate === 0.25 + 0.1 * zone) { splits++; return ranger; }
      return false;
    };
    r.openContainer({ ...crate, zone }, {});
    assert.equal(rolls, tier === 1 ? 0 : 1); assert.equal(splits, tier === 3 && hit ? 1 : 0);
    const found = r.pickups.filter((k) => k.kind === 'pack').map((k) => k.item.pack);
    assert.deepEqual(found, tier === 1 || !hit ? [] : [tier === 3 && ranger ? 'ranger' : 'patrol']); assert.equal(r.player.pack.pack, 'issue');
    const kitbox = world.containers.find((c) => c.kind === 'clinic'); const before = rolls;
    r.rLoot.chance = (rate) => { if (rate === 0.035) rolls++; return rate === 1; };
    r.openContainer(kitbox, {}); assert.equal(rolls, before); assert.equal(r.player.pockets[2]?.kind, 'med');
  }
});

test('illegal street packs cannot be worn or stowed using the bag, world interaction or a stale entry selection', () => {
  for (const [tier, type] of [[1, 'patrol'], [1, 'ranger'], [2, 'ranger']]) {
    const r = new Raid({ world, tier, pack: packItem(rng, type) }), k = drop(r, type);
    const offer = r.swapOffer(k); assert.equal(offer.ok, false); r.completeInteract(offer);
    assert.ok(!take(r, k) && !r.addInv(k.item)); assert.equal(r.player.pack.pack, 'issue');
    assert.equal(r.packOut, null); assert.ok(r.pickups.includes(k)); assert.match(bagHtml(r), /not allowed at this tier/);
  }
});

test('temporary Patrol returns with no payout, even when replacing an owned Patrol of equal size', () => {
  const p = veteran(2); P.buyItem(p, 'pack', 'patrol'); const owned = p.stash[0]; P.equipItem(p, owned.uid);
  const r = launch(p), k = drop(r, 'patrol'); r.addInv(cargo('keepsake'));
  assert.match(t(r.swapOffer(k).label), /Swap back \/ Change pack.*144 → 144 cells.*Field use only · returned at exit/);
  assert.match(bagHtml(r), /Field use only · returned at exit/); r.updatePickups(1); assert.ok(!take(r, k));
  assert.equal(r.player.pack.uid, owned.uid); assert.ok(r.swapPack(k, 'change'));
  r.finish('extracted'); const d = P.applyRaidResult(p, r.result);
  assert.equal(d.packStatus, 'Pack returned'); assert.equal(d.abandonedPack, owned.name);
  assert.deepEqual(p.bags, [null]); assert.deepEqual(p.stash.map((it) => it.uid), ['keepsake']); assert.equal(d.cashGain, 0);
});

test('strictly larger fits on pickup; undo requires the physical owned Patrol and preserves its UID', () => {
  const p = veteran(); P.buyItem(p, 'pack', 'patrol'); P.buyItem(p, 'pack', 'patrol'); const [start, spare] = p.stash;
  P.equipItem(p, start.uid); const r = launch(p), k = drop(r, 'ranger');
  const it = cargo('in-grid'); r.addInv(it, { x: 11, y: 11, r: 0 }); r.addInv(cargo('second'));
  const before = structuredClone([r.player.inv, r.player.pockets]);
  assert.match(t(r.swapOffer(k).label), /144 → 256 cells.*m\/s · drop Patrol Pack · Yours if extracted\./);
  assert.ok(take(r, k)); assert.deepEqual([r.player.inv, r.player.pockets], before);
  const old = r.pickups.find((q) => q.item.uid === start.uid), x = r.player.x;
  assert.equal(old.x, x); assert.equal(r.packTerms(old.item), 'Owned copy');
  r.player.x += 5; assert.ok(!r.swapPack(old, 'change')); r.player.x = x;
  assert.ok(!take(r, old)); assert.ok(r.swapPack(old, 'change')); assert.ok(!r.swapPack(old, 'change'));
  r.finish('extracted'); const d = P.applyRaidResult(p, r.result);
  assert.equal(d.packStatus, 'Pack kept'); assert.equal(d.abandonedPack, null); assert.equal(p.bags[0].uid, start.uid, 'the kept pack is back in its bag slot');
  assert.deepEqual(p.stash.filter((i) => i.kind === 'pack').map((i) => i.uid), [spare.uid]);
});

test('only a Long-Range carried through extraction becomes owned; loss never consumes the spare or replaces the start', () => {
  for (const ending of ['extracted', 'dead', 'curfew']) {
    const p = veteran(); P.buyItem(p, 'drone', 'courier'); assert.ok(P.equipItem(p, p.stash[0].uid).ok); P.buyItem(p, 'pack', 'patrol'); P.buyItem(p, 'pack', 'patrol');
    const [start, spare] = p.stash; P.equipItem(p, start.uid); const cash = p.cash, r = launch(p), k = drop(r, 'ranger');
    assert.ok(take(r, k)); r.finish(ending); const d = P.applyRaidResult(p, r.result);
    assert.equal(d.abandonedPack, start.name); assert.equal(p.cash, cash);
    assert.equal(d.packStatus, ending === 'extracted' ? 'Pack kept' : 'Pack lost');
    assert.deepEqual(p.stash.map((it) => it.uid), [spare.uid]);
    assert.equal(p.bags[0]?.uid ?? null, ending === 'extracted' ? k.item.uid : null); assert.equal(P.deployedDrone(p), ending === 'extracted' ? 'courier' : null);
    assert.equal(p.pendingLift, null);
  }
});

test('medical stock charges singles once; leaving the console, a failed save and reopening cannot consume or replay an order', () => {
  const p = veteran(1), store = storage();
  for (const [id, cost] of [['standard', 12], ['field', 24], ['trauma', 45], ['stabilizer', 75]]) {
    const cash = p.cash; assert.ok(P.buyItem(p, 'med', id).ok); assert.equal(cash - p.cash, cost);
  }
  assert.deepEqual(p.medOrder, []); P.buyItem(p, 'med', 'field'); const cash = p.cash;
  P.orderMed(p, 'field', 1); P.orderMed(p, 'field', 1); assert.ok(!P.orderMed(p, 'field', 1).ok);
  assert.equal(loadoutSummary(p).meds, '2 issued + 2 Field paid = 4/8; 4 empty.');
  P.orderMed(p, 'trauma', 1); P.orderMed(p, 'field', -1); P.orderMed(p, 'standard', 1);
  assert.deepEqual(p.medOrder, ['field', 'trauma', 'standard']); P.saveProfile(store, p);
  const back = P.loadProfile(store), snapshot = structuredClone(back);
  assert.deepEqual(P.raidLoadout(back).paidMeds, p.medOrder); assert.deepEqual(back, snapshot);
  assert.throws(() => P.commitDeparture(back, { setItem() { throw Error('full'); } })); assert.deepEqual(back, snapshot);
  const r = launch(back, store); assert.deepEqual(r.player.pockets.filter(Boolean).map((it) => it.quality), ['standard', 'standard', 'field', 'trauma', 'standard']);
  assert.equal(back.cash, cash); assert.deepEqual(P.medStock(back), { field: 1, stabilizer: 1 });
  assert.deepEqual(P.loadProfile(store).medOrder, []); assert.equal(launch(P.loadProfile(store)).player.medkits, 2);
  const found = r.dropPickup('med', r.player.x, r.player.z, { item: r.medkit('stabilizer') }); r.updatePickups(0.4);
  assert.ok(r.player.pockets[5] === found.item && !found.item.at); r.finish('extracted'); P.applyRaidResult(back, r.result);
  assert.equal(back.cash, cash); assert.equal(r.result.value, 0); assert.deepEqual(P.medStock(back), { field: 1, stabilizer: 1 }); assert.deepEqual(back.stash.filter((it) => it.kind !== 'med'), []);
});

test('waist changes trim from the tail immediately; a larger belt does not restore or auto-fill the order', () => {
  const p = veteran(); const common = p.equipped.waist;
  const belt = { ...common, uid: 'proto', rarity: 3, starter: false }; p.stash.push(belt); P.equipItem(p, belt.uid);
  for (let i = 0; i < 14; i++) { const id = i % 2 ? 'field' : 'standard'; P.buyItem(p, 'med', id); assert.ok(P.orderMed(p, id, 1).ok); }
  assert.ok(!P.orderMed(p, 'field', 1).ok); const stock = P.medStock(p);
  p.stash.push(common); assert.equal(P.equipItem(p, common.uid).trimmed, 8); assert.equal(p.medOrder.length, 6);
  assert.equal(P.removeWaist(p, common.uid).trimmed, 4); assert.deepEqual(p.medOrder, ['standard', 'field']);
  P.equipItem(p, belt.uid); assert.equal(p.medOrder.length, 2); assert.deepEqual(P.medStock(p), stock);
  const r = launch(p); assert.equal(r.player.inv.length, 0); assert.equal(r.player.medkits, 4); assert.equal(r.player.pockets.length, 16);
});

test('old v2 selections fall back to Issue with a reason; repeated loads preserve every owned UID and the pending lift', () => {
  const store = storage(), p = veteran(1); p.tierUnlocked = 1; const cash = p.cash;
  p.stash = [packItem(rng, 'patrol'), { ...packItem(rng, 'ranger'), value: 410, legacy: { enh: 3 } }];
  p.pendingLift = { drone: 'courier', cargo: [cargo('pending')] }; delete p.medStock; delete p.medOrder;
  for (const selected of ['missing', p.stash[1].uid]) {
    p.pack = selected; P.saveProfile(store, p);
    let loaded = P.loadProfile(store); assert.deepEqual(loaded.bags, [null]); assert.ok(!('pack' in loaded)); assert.match(t(loaded.packNotice), selected === 'missing' ? /missing/ : /Long-Range stays in stash/);
    P.saveProfile(store, loaded); loaded = P.loadProfile(store);
    assert.deepEqual(loaded.pendingLift, p.pendingLift); assert.deepEqual(loaded.stash, p.stash); assert.equal(loaded.tierUnlocked, 1);
    assert.equal(loaded.cash, cash); assert.deepEqual(P.medStock(loaded), {}); assert.deepEqual(loaded.medOrder, []);
  }
});

test('Patrol fits the belt overflow; swapping back to Issue needs a fresh press to confirm the named spill', () => {
  const p = veteran(2); p.equipped.waist.rarity = 4;
  const r = launch(p), op = r.player;
  for (let i = 2; i < 16; i++) assert.ok(r.stowMedkit(r.medkit('trauma')));
  fillCargo(r, i => cargo('cell-' + i));
  const uids = [...op.pockets, ...op.inv].map((it) => it.uid).sort(); r.setGear(gearStats({}));
  const k = drop(r, 'patrol'), meds = op.pockets.slice();
  assert.match(t(r.swapOffer(k).label), /64 → 144 cells/); assert.ok(take(r, k));
  assert.ok(op.inv.every(it => it.at));
  const issue = r.findInteract().pickup; assert.ok(issue.item.starter);
  assert.match(t(r.swapOffer(issue).label), /144 → 64 cells.*Leave here: Trauma Medkit/);
  for (let i = 0; i < 180; i++) r.updateInteract(1 / 60, { interact: true });
  assert.equal(op.pack.uid, k.item.uid); assert.match(t(r.findInteract().label), /Confirm spill/);
  r.updateInteract(1 / 60, {}); for (let i = 0; i < 75; i++) r.updateInteract(1 / 60, { interact: true });
  assert.equal(op.pack.pack, 'issue'); assert.deepEqual(op.pockets, meds);
  const floor = r.nearby().filter((n) => n.item.kind === 'med'); assert.equal(floor.length, 12);
  assert.ok(floor.every(({ pickup }) => pickup.x === op.x && pickup.z === op.z && r.sameLevel(pickup, op)));
  assert.deepEqual([...floor.map((n) => n.item), ...op.pockets, ...op.inv].map((it) => it.uid).sort(), uids);
});

test('a paid pocket kit and a packed found spare have zero broker, drone and extraction value', () => {
  const p = veteran(); P.buyItem(p, 'drone', 'courier'); P.equipItem(p, p.stash[0].uid); P.removeWaist(p, p.equipped.waist.uid);
  for (let i = 0; i < 2; i++) { P.buyItem(p, 'med', 'stabilizer'); P.orderMed(p, 'stabilizer', 1); }
  const r = launch(p), med = r.medkit('trauma'); assert.ok(r.stowMedkit(med)); assert.ok(med.at);
  const paid = r.player.pockets[2]; assert.ok(r.bagPocket(med.uid, 2)); assert.equal(r.findCargo(paid.uid).where, 'inv');
  assert.equal(r.brokerSell(paid.uid, true), 0); assert.equal(r.carryValue(), 0);
  r.finish('curfew'); assert.deepEqual(r.result.cargo, []); P.applyRaidResult(p, r.result, { choose: true });
  assert.deepEqual(P.medStock(p), {}); assert.equal(p.pendingLift, null); assert.ok(!p.stash.some((it) => it.kind === 'med'));
});

test('both languages label field ownership, the actual loadout and its settlement', () => {
  try {
    const p = veteran(2); P.buyItem(p, 'med', 'field'); P.orderMed(p, 'field', 1);
    const r = launch(p); const k = drop(r, 'patrol'); const english = t(r.swapOffer(k).label), lift = liftLabel(p);
    setLanguage('zh-CN'); const local = t(r.swapOffer(k).label);
    assert.notEqual(local, english); assert.ok(!/Take and fit|returned at exit|Patrol Pack/.test(local));
    assert.ok(liftLabel(p) !== lift && !liftLabel(p).includes('none assigned'));
    for (const key of ['Pack returned', 'Pack kept', 'Pack lost', 'Starting pack left behind', 'Buy one', 'Take on next deployment', 'Confirm spill', 'Yours if extracted.']) assert.notEqual(t(key), key);
  } finally { setLanguage('en'); }
});

test('the DEPLOYMENT preview is the bag the raid builds at insertion, and previewing spends nothing', () => {
  const p = veteran(2), store = storage();
  const pockets = (bag) => bag.pockets.map((m) => m && m.quality);
  // Issue pack and the two issued Standards.
  let bag = departureBag(p);
  assert.equal(bag.pack.pack, 'issue'); assert.equal(bag.pack.w * bag.pack.h, 64);
  assert.deepEqual(pockets(bag), ['standard', 'standard', null, null, null, null, null, null]);
  // A Patrol and two ordered Field kits at Tier II: 144 cells and four of eight pockets.
  assert.ok(P.buyItem(p, 'pack', 'patrol').ok); const pk = p.stash.find((it) => it.kind === 'pack'); assert.ok(P.equipItem(p, pk.uid).ok);
  for (let i = 0; i < 2; i++) { assert.ok(P.buyItem(p, 'med', 'field').ok); assert.ok(P.orderMed(p, 'field', 1).ok); }
  const before = JSON.stringify(p);
  bag = departureBag(p);
  const html = departureBagHtml(bag).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.equal(JSON.stringify(p), before, 'a preview moves no stock');
  assert.match(html, /RAID BACKPACK 0\/144 cells/); assert.match(html, /MEDKIT POCKETS 4\/8/); assert.match(html, /Patrol Pack · [\d.]+ kg · [\d.]+ m\/s \(\d+% of base\)/);
  assert.doesNotMatch(html, /CARGO QUICK BAR/); assert.match(html, /Earn accessories during the raid\./);
  assert.equal((departureBagHtml(bag).match(/class="slot"/g) || []).length, 144);
  // The raid that leaves agrees: same pack, same pockets, same weight and pace, empty cargo.
  const r = new Raid({ world, tier: p.tier, classId: p.classId, gear: gearStats(p.equipped), training: P.deployment(p).training, ...P.raidLoadout(p) });
  assert.equal(r.player.pack.uid, pk.uid); assert.deepEqual(r.player.inv, []);
  assert.deepEqual(r.player.pockets.map((m) => m && m.quality), pockets(bag));
  assert.equal(r.player.kg, bag.kg); assert.equal(r.player.loadMul, bag.loadMul); assert.ok(Math.abs(r.loadedSpeed(0) - bag.speed) < 1e-9);
  // A tier change that makes the pack illegal falls back to Issue in the preview as in the raid.
  P.setTier(p, 1); bag = departureBag(p); assert.equal(bag.pack.pack, 'issue');
  P.commitDeparture(p, store); assert.equal(P.medStock(p).field, undefined, 'only a departure spends the order');
});

test('a save from before itemization turns medStock, drone counters and the selected pack into warehouse items, granting nothing', () => {
  const store = storage(), p = veteran(2), pk = packItem(rng, 'patrol');
  // The old record shape: counters beside the stash and a pack chosen by uid.
  Object.assign(p, { medStock: { field: 3, trauma: 1, bogus: 4 }, drones: { courier: 2, hauler: 1 }, drone: 'hauler', pack: pk.uid });
  delete p.bags; delete p.bay; p.stash = [pk]; p.medOrder = ['field', 'field'];
  P.saveProfile(store, p);
  const back = P.loadProfile(store);
  assert.ok(!('medStock' in back) && !('drones' in back) && !('drone' in back) && !('pack' in back), 'the counters are gone');
  assert.deepEqual(P.medStock(back), { field: 3, trauma: 1 }); assert.deepEqual(back.medOrder, ['field', 'field']);
  assert.deepEqual(back.stash.filter((it) => it.kind === 'med').map((it) => [it.quality, it.qty]), [['field', 3], ['trauma', 1]]);
  assert.equal(P.deployedDrone(back), 'hauler', 'the assigned drone is fitted in the bay');
  assert.deepEqual(back.stash.filter((it) => it.kind === 'drone').map((it) => [it.drone, it.unid]), [['courier', false], ['courier', false]]);
  assert.equal(back.bags[0].uid, pk.uid, 'the selected pack is fitted'); assert.ok(!back.stash.some((it) => it.kind === 'pack'));
  // Loading the migrated save again changes nothing.
  P.saveProfile(store, back); assert.deepEqual(P.loadProfile(store), back);
  assert.deepEqual(P.raidLoadout(back), { pack: back.bags[0], paidMeds: ['field', 'field'], drone: 'hauler' });
});
