// What the operator carries and keeps (doc 64, package 4): sealed finds, worn slots,
// the field pack, endings, the hub economy and wear. Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import { fillCargo } from './pack-fixture.js';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { Rng } from '../src/core/rng.js';
import { RARITY, SLOTS, SLOT_LABEL, SLOT_BASE, GEAR_NAMES, GEAR_AFFIXES, ASPECTS, CLASSES, ENEMIES, SEALED, SEALED_BID, SELLABLES, PACKS, DRONES } from '../src/sim/data.js';
import { affixRange, rollGear, sealedBid, sealedView, expectedValue, worth, gearStats, gearValue, starterItem, packItem, droneItem, condition, repairCost } from '../src/sim/loot.js';
import { footprint, weight, speedMul, packAll } from '../src/sim/pack.js';
import { itemName, t } from '../src/i18n/index.js';
import { itemTip, compareHtml, stashView, keepInView, kitCondition, wearNote } from '../src/ui/hub.js';
import { compareGear } from '../src/sim/compare.js';
import { bagHtml } from '../src/ui/bag.js';
import { stepRaid } from '../src/sim/raid.js';
import * as P from '../src/sim/profile.js';
import { makeBot } from './bot.js';

const city = generateWorld(20261125);
const sandbox = (o = {}) => new Raid({ world: city, seed: 5, mode: 'sandbox', ...o });
// A sealed piece with every hidden property set, so a leak of any of them is visible.
const loud = (o = {}) => ({
  uid: 'loud', kind: 'gear', slot: 'weapon', rarity: 3, ilvl: 24, enh: 0, prime: true, aspect: 'twinned', unid: true,
  name: 'Anomalous Launcher', affixes: [{ k: 'crit', v: 6.6 }, { k: 'summon', v: 11.1 }, { k: 'dot', v: 10.2 }], value: 4321, ...o,
});

test('sealed: identical grades get identical bids, below the expected identified value (63, 38)', () => {
  const a = loud(), b = loud({ uid: 'quiet', slot: 'body', prime: false, aspect: 'bulwark', affixes: [{ k: 'hp', v: 3 }], value: 12, name: 'Anomalous Shell' });
  assert.equal(sealedBid(a), sealedBid(b));
  assert.equal(sealedBid(a), Math.round(SEALED_BID * expectedValue(3, 24)));
  assert.ok(sealedBid(loud({ ilvl: 25 })) > sealedBid(a) && sealedBid(loud({ rarity: 4 })) > sealedBid(a), 'grade alone moves the bid');
  // Rolled drops of one grade all bid the same, whatever their slot, Aspect or Prime.
  const rng = new Rng(8), bids = new Map();
  for (let i = 0; i < 300; i++) {
    const g = rollGear(rng, { tier: 2, zone: 2, source: 'elite' });
    const key = `${g.rarity}/${g.ilvl}`;
    if (!bids.has(key)) bids.set(key, new Set());
    bids.get(key).add(sealedBid(g));
    assert.ok(sealedBid(g) < expectedValue(g.rarity, g.ilvl));
  }
  for (const [key, set] of bids) assert.equal(set.size, 1, key);
});

test('sealed: only quality, Item Power, footprint and weight show in the raid and the stash (63)', () => {
  const it = loud();
  assert.deepEqual(Object.keys(sealedView(it)).sort(), ['bid', 'h', 'ilvl', 'kg', 'kind', 'rarity', 'uid', 'unid', 'w']);
  assert.deepEqual([sealedView(it).w, sealedView(it).h, sealedView(it).kg], [SEALED.w, SEALED.h, SEALED.kg]);
  assert.equal(itemName(it), 'Sealed Prototype equipment');
  // The loot toast receives the public view only, and carry value uses the bid.
  const raid = sandbox();
  raid.addInv(it);
  const ev = raid.events.find((e) => e.t === 'loot');
  for (const k of ['slot', 'name', 'prime', 'aspect', 'affixes', 'value', 'enh']) assert.ok(!(k in ev.item), `toast leaks ${k}`);
  assert.equal(raid.carryValue(), sealedBid(it));
  assert.equal(worth(it), sealedBid(it));
  // The stash tooltip names neither slot, name, Prime, Aspect, affixes, stored value nor a comparison.
  const html = itemTip(P.newProfile(), it);
  const leaks = [SLOT_LABEL[it.slot], it.name, 'Launcher', 'Prime', ASPECTS[it.aspect].name, ...it.affixes.map((a) => GEAR_AFFIXES[a.k].label), `${it.value}`, 'Compared', 'Gear Rating'];
  for (const word of leaks) assert.ok(!html.includes(word), `stash tooltip leaks ${word}`);
  assert.ok(html.includes(RARITY[3].name) && html.includes('Item Power 24') && html.includes(`${sealedBid(it)}`));
});

test('slots: six worn pieces, each with its Package 4 base stat per Item Power (63, 64)', () => {
  assert.deepEqual(SLOTS, ['weapon', 'head', 'body', 'hands', 'waist', 'shoes']);
  const piece = (slot) => ({ uid: slot, kind: 'gear', slot, rarity: 0, ilvl: 20, affixes: [], enh: 0 });
  const expect = { weapon: ['dmg', 20], head: ['skill', 18], body: ['hp', 24], hands: ['crit', 2.4], waist: ['regen', 0.4], shoes: ['move', 2.4] };
  for (const [slot, [k, v]] of Object.entries(expect)) {
    const g = gearStats({ [slot]: piece(slot) });
    assert.ok(Math.abs(g[k] - v) < 1e-9, `${slot} gives ${v} ${k}, got ${g[k]}`);
    assert.equal(SLOT_BASE[slot].k, k);
    assert.ok(GEAR_NAMES[slot].length >= 3 && starterItem(slot).starter, `${slot} has names and an issue piece`);
  }
  const raid = sandbox({ gear: gearStats(Object.fromEntries(Object.keys(expect).map((s) => [s, piece(s)]))) }), p = raid.player;
  assert.ok(Math.abs(p.crit - (0.05 + 0.024)) < 1e-9 && Math.abs(p.regen - 0.4) < 1e-9);
  assert.ok(Math.abs(p.speed - CLASSES.rifleman.speed * 1.024) < 1e-9);
  // The rig's lines moved to the head; no backpack slot, Credits base stat or Scavenger.
  assert.ok(!('rig' in SLOT_BASE) && !('backpack' in SLOT_BASE) && !('scavenger' in ASPECTS));
  for (const id of ['overclocked', 'primed']) assert.equal(ASPECTS[id].slot, 'head');
  const rng = new Rng(3), seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(rollGear(rng, { source: 'elite' }).slot);
  assert.deepEqual([...seen].sort(), [...SLOTS].sort());
  assert.equal(P.totalRating(P.newProfile()), 60);
});

test('slots: the contract-pay multiplier comes from the Credits affix alone (64)', () => {
  const pay = (gear) => { const r = sandbox({ gear }); r.zmax = 2; r.contracts = [{ id: 'x', label: 'x', need: 1, have: 1 }]; r.finish('extracted'); return r.result.contractPay; };
  const kit = Object.fromEntries(SLOTS.map((s) => [s, starterItem(s)]));
  assert.equal(gearStats(kit).credits, 0, 'the issue kit pays no Credits bonus');
  assert.equal(pay(gearStats(kit)), Math.round(100 * 1.2));
  kit.waist = { ...kit.waist, starter: false, affixes: [{ k: 'credits', v: 10 }] };
  assert.equal(pay(gearStats(kit)), Math.round(100 * 1.2 * 1.1));
});

// A literal version 1 save, as the build at 81870a5 wrote it.
const V1 = {
  v: 1, seq: 41, cash: 812, samples: 3, cores: 1, classId: 'blade', tier: 2, tierUnlocked: 2,
  equipped: {
    weapon: { uid: 'g1a2b', kind: 'gear', slot: 'weapon', rarity: 2, ilvl: 16, affixes: [{ k: 'dmg', v: 6.1 }, { k: 'crit', v: 4.4 }], enh: 3, prime: false, name: 'Resonant Edge', aspect: 'rending', unid: false, value: 335 },
    body: { uid: 'starter-body', kind: 'gear', slot: 'body', rarity: 0, ilvl: 10, affixes: [], enh: 0, prime: false, name: 'Issue Carapace', unid: false, value: 10, starter: true },
    rig: { uid: 'g9z3c', kind: 'gear', slot: 'rig', rarity: 3, ilvl: 21, affixes: [{ k: 'cdr', v: 6.8 }, { k: 'charge', v: 13.9 }, { k: 'move', v: 5.1 }], enh: 1, prime: true, name: 'Anomalous Coil Rig', aspect: 'primed', unid: false, value: 1957 },
    backpack: { uid: 'gq7k4d', kind: 'gear', slot: 'backpack', rarity: 1, ilvl: 12, affixes: [{ k: 'credits', v: 7.2 }], enh: 2, prime: false, name: 'Tuned Courier Pack', unid: false, value: 156 },
  },
  stash: [
    { uid: 'gx1e5', kind: 'gear', slot: 'rig', rarity: 2, ilvl: 14, affixes: [{ k: 'hp', v: 7.7 }, { k: 'aspd', v: 5.0 }], enh: 0, prime: false, name: 'Resonant Harness', aspect: 'overclocked', unid: true, value: 273 },
    { uid: 'gm2f6', kind: 'gear', slot: 'backpack', rarity: 2, ilvl: 15, affixes: [{ k: 'summon', v: 9.9 }, { k: 'dot', v: 8.3 }], enh: 0, prime: true, name: 'Resonant Hauler', aspect: 'scavenger', unid: true, value: 439 },
    { uid: 'gb3g7', kind: 'gear', slot: 'body', rarity: 1, ilvl: 13, affixes: [{ k: 'dr', v: 3.3 }], enh: 4, prime: false, name: 'Tuned Plate Vest', unid: false, value: 168 },
    { uid: 'gl4h8', kind: 'loot', name: 'Sensor Array', value: 150 },
  ],
  stats: { raids: 9, extractions: 6, deaths: 3, kills: 912, elites: 21, bossKills: 1, bestValue: 2210 },
  tutorial: { annex: true, sold: 2, processed: true, equipped: true, enhanced: true, rerolled: true, classPicked: true, tierPicked: true, done: true },
  lastDebrief: null,
};
const memory = (entries = []) => {
  const store = new Map(entries);
  return { store, getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
};

test('profile: version 2 reads and migrates a version 1 save without losing anything (26 section 4)', () => {
  const storage = memory([[P.PROFILE_KEY, JSON.stringify(V1)]]);
  const p = P.loadProfile(storage);
  assert.equal(p.v, 2);
  for (const k of ['seq', 'cash', 'samples', 'cores', 'classId', 'tier', 'tierUnlocked']) assert.equal(p[k], V1[k], k);
  assert.deepEqual(p.stats, V1.stats);
  assert.deepEqual(p.tutorial, V1.tutorial);
  // Worn: weapon and body untouched, the rig is now head gear, the new slots wear issue pieces.
  assert.deepEqual(Object.keys(p.equipped).sort(), [...SLOTS].sort());
  assert.deepEqual(p.equipped.weapon, V1.equipped.weapon);
  assert.deepEqual(p.equipped.body, V1.equipped.body);
  assert.deepEqual(p.equipped.head, { ...V1.equipped.rig, slot: 'head' });
  for (const s of ['hands', 'waist', 'shoes']) assert.deepEqual(p.equipped[s], starterItem(s));
  // The worn and the stashed backpack became packs; uid, enhancement, hidden state and value survive.
  const byUid = Object.fromEntries(p.stash.map((i) => [i.uid, i]));
  assert.equal(p.stash.length, V1.stash.length + 1);
  const worn = byUid.gq7k4d, stashed = byUid.gm2f6;
  assert.deepEqual([worn.kind, worn.w, worn.h, worn.enh, worn.value, worn.unid, worn.name], ['pack', 12, 12, 2, 156, false, 'Tuned Courier Pack']);
  assert.deepEqual([stashed.kind, stashed.w, stashed.h, stashed.unid, stashed.value, stashed.name], ['pack', 16, 16, true, 439, 'Resonant Hauler']);
  assert.deepEqual(stashed.legacy.affixes, V1.stash[1].affixes, 'the old rolled lines are kept aside, not dropped');
  assert.deepEqual([stashed.legacy.aspect, stashed.legacy.prime, stashed.legacy.ilvl], ['scavenger', true, 15]);
  assert.deepEqual(byUid.gx1e5, { ...V1.stash[0], slot: 'head' }, 'a stashed rig is head gear, still sealed');
  assert.deepEqual(byUid.gb3g7, V1.stash[2]);
  assert.deepEqual(byUid.gl4h8, V1.stash[3]);
  // The sheet reads the migrated head; it saves as v2 and loads back unchanged.
  const st = P.profileStats(p);
  assert.ok(Math.abs(st.skill - 21 * 0.9 * RARITY[3].q * 1.08) < 1e-9 && st.aspects.includes('primed'));
  P.saveProfile(storage, p);
  assert.equal(JSON.parse(storage.store.get(P.PROFILE_KEY)).v, 2);
  assert.deepEqual(P.loadProfile(storage), p);
  storage.store.set(P.PROFILE_KEY, JSON.stringify({ ...V1, v: 7 }));
  assert.equal(P.loadProfile(storage), null, 'an unknown version is rejected');
});

test('profile: v2 repairs gear slots across the stash, worn kit, bags and drone bay once', () => {
  const p = P.newProfile(), rig = V1.equipped.rig, pack = V1.equipped.backpack;
  p.tier = p.tierUnlocked = 2;
  p.stash = [rig, pack];
  p.equipped.rig = { ...rig, uid: 'spare-rig' }; // The current head slot already has an owner.
  p.equipped.body = { ...rig, uid: 'unknown-worn', slot: 'retired' };
  p.equipped.waist = null;
  p.bags = [{ ...pack, uid: 'fitted-pack' }, { ...rig, uid: 'extra-bag', slot: 'obsolete' }];
  p.bay = { ...sealedView(rig), uid: 'stripped', unid: false };
  const storage = memory([[P.PROFILE_KEY, JSON.stringify(p)]]), loaded = P.loadProfile(storage);
  assert.deepEqual(Object.keys(loaded.equipped).sort(), [...SLOTS].sort());
  assert.deepEqual(loaded.equipped.head, p.equipped.head);
  assert.deepEqual(loaded.equipped.body, starterItem('body'));
  assert.equal(loaded.equipped.waist, null);
  assert.equal(loaded.bay, null);
  assert.equal(loaded.bags[0].uid, 'fitted-pack');
  assert.equal(loaded.bags[0].pack, 'patrol');
  const byUid = Object.fromEntries(loaded.stash.map(it => [it.uid, it]));
  assert.deepEqual(byUid[rig.uid], { ...rig, slot: 'head' });
  assert.deepEqual(byUid['spare-rig'], { ...p.equipped.rig, slot: 'head' });
  assert.equal(byUid[pack.uid].kind, 'pack');
  assert.deepEqual(byUid[pack.uid].legacy.affixes, pack.affixes);
  for (const [uid, tag] of [['unknown-worn', 'retired'], ['extra-bag', 'obsolete']]) {
    assert.ok(!Object.hasOwn(byUid[uid], 'slot'));
    assert.equal(byUid[uid].legacySlot, tag);
    assert.deepEqual(byUid[uid].affixes, rig.affixes);
  }
  assert.deepEqual(byUid.stripped, p.bay);
  assert.equal(P.salePrice(byUid.stripped), p.bay.bid);
  assert.equal(loaded.stash.length, 6);
  P.saveProfile(storage, loaded);
  assert.deepEqual(P.loadProfile(storage), loaded, 'a second load neither duplicates nor moves any item');
  const cash = loaded.cash;
  assert.ok(P.sellItem(loaded, 'stripped').ok);
  assert.equal(loaded.cash, cash + p.bay.bid);
});

const sell = (name) => ({ uid: `${name}-${Math.random()}`, kind: 'loot', name, value: SELLABLES.find((s) => s.name === name).value });
// A carried piece pinned to a cell, for laying out a pack by hand.
const at = (it, x, y, r = 0) => Object.assign(it, { at: { x, y, r } });
const near = (raid, items) => {
  const c = city.containers.find((k) => k.zone === 1), st = raid.cont[c.id];
  st.opened = true; st.items = items;
  raid.player.x = c.x; raid.player.z = c.z;
  return st;
};

const gridFixture = () => sandbox({ tier: 2, pack: packItem(new Rng(1), 'patrol') });

test('pack: Package 4 footprints and weights; every sellable and consumable weighs something', () => {
  const size = (it) => { const f = footprint(it); return `${f.w}x${f.h}`; };
  assert.equal(size(loud()), '2x2');
  assert.equal(weight(loud()), 3);
  for (const n of ['Ration Pack', 'Power Cell', 'Black-Market Chips']) assert.equal(size(sell(n)), '1x1', n);
  for (const n of ['Sealed Data Case', 'Corporate Ledger', 'Optics Bundle']) assert.equal(size(sell(n)), '1x2', n);
  assert.equal(size(sell('Sensor Array')), '1x3');
  assert.equal(size(sell('Medical Crate')), '2x2');
  assert.equal(size({ kind: 'med' }), '1x1');
  for (const s of SELLABLES) assert.ok(s.kg > 0, s.name);
  assert.ok(weight({ kind: 'med' }) > 0 && weight({ kind: 'loot', name: 'Intel Shard' }) > 0);
  const raid = sandbox();
  assert.deepEqual([raid.player.pack.w, raid.player.pack.h], [8, 8], '64 issue cells without a found pack');
  assert.deepEqual(raid.player.pockets.map((m) => m?.quality ?? null), ['standard', 'standard', null, null], 'two Standard kits, four beltless pockets');
  assert.deepEqual([PACKS.patrol.w, PACKS.patrol.h, PACKS.ranger.w, PACKS.ranger.h], [12, 12, 16, 16]);
  const found = packItem(new Rng(1), 'ranger');
  assert.equal(found.kind, 'pack');
  assert.ok(!('affixes' in found) && !('rarity' in found) && !('ilvl' in found), 'a pack has no rating or affixes');
});

test('pack: a 2 by 2 parcel needs a 2 by 2 hole; turning a piece buys a different fit (61)', () => {
  const raid = gridFixture(), p = raid.player;
  // Leave the four-by-four example patch open in an otherwise packed grid.
  for (let y = 0; y < p.pack.h; y++) for (let x = 0; x < p.pack.w; x++) {
    if (x >= 4 || y >= 4) p.inv.push(at(sell('Ration Pack'), x, y));
  }
  const arrays = [0, 2].map(x => at(sell('Sensor Array'), x, 0));
  const cases = [1, 3].map(x => at(sell('Sealed Data Case'), x, 0));
  p.inv.push(...arrays, ...cases);
  raid.reweigh();
  assert.equal(raid.addInv(loud(), { x: 0, y: 0, r: 0 }), false, 'an explicit placement never rearranges the bag');
  // The bottom row is a 4 by 1 strip: a Sensor Array only fits turned.
  const bar = sell('Sensor Array');
  assert.ok(raid.addInv(bar));
  assert.deepEqual(bar.at, { x: 0, y: 3, r: 1 });
  assert.equal(raid.bagMove(bar.uid, 0, 3, 0), false, 'upright it would overlap the packed cells below');
  // Drop the case in column 1 and the array in column 0, then slide the column 2 array into
  // column 0: the middle opens into a 2 by 2.
  assert.ok(raid.bagDrop(cases[0].uid) && raid.bagDrop(arrays[0].uid));
  assert.ok(raid.bagMove(arrays[1].uid, 0, 0, 0), 'a piece moves to a free cell');
  assert.ok(raid.addInv(loud()), 'with a column cleared, the parcel fits');
});

test('pack: what does not fit stays in the container, with a fit preview and loaded speed first (61)', () => {
  const raid = gridFixture(), p = raid.player;
  const parcel = loud(), crate = sell('Medical Crate'), chips = sell('Black-Market Chips');
  const st = near(raid, [chips, crate, parcel]);
  let offer = raid.findInteract();
  assert.equal(offer.type, 'take');
  assert.ok(offer.ok);
  const before = t(offer.label);
  assert.match(before, /Take 3 pieces · \+7\.2 kg · \d+\.\d m\/s/);
  assert.ok(before.includes(raid.loadedSpeed(7.2).toFixed(1)), 'the prompt shows the loaded speed before taking');
  // Leave room for one 2 by 2 only: the most valuable by public worth goes first.
  for (let y = 0; y < p.pack.h; y++) for (let x = 0; x < p.pack.w; x++) {
    if (x > 1 || y > 2) p.inv.push(at(sell('Ration Pack'), x, y));
  }
  raid.reweigh();
  offer = raid.findInteract();
  assert.match(t(offer.label), /Take 2 of 3/);
  raid.completeInteract(offer);
  assert.ok(p.inv.includes(parcel) && p.inv.includes(chips) && !p.inv.includes(crate));
  assert.deepEqual(st.items, [crate], 'the crate stays in the container');
  offer = raid.findInteract();
  assert.equal(offer.ok, false);
  assert.equal(t(offer.label), 'No room in the pack for Medical Crate (2x2)');
});

test('pack: after a search, taking needs a fresh press of E, so the preview is read first (61)', () => {
  const raid = sandbox(), p = raid.player, c = city.containers.find((k) => k.zone === 1);
  p.x = c.x; p.z = c.z;
  const idle = { mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 1 }, hold = { ...idle, interact: true };
  for (let i = 0; i < 150; i++) raid.updateInteract(1 / 60, hold);
  assert.ok(raid.cont[c.id].opened, 'the search completed');
  assert.equal(p.inv.length, 0, 'holding E on does not run into a take');
  assert.equal(raid.prompt.type, 'take');
  raid.updateInteract(1 / 60, idle);
  for (let i = 0; i < 30; i++) raid.updateInteract(1 / 60, hold);
  assert.ok(p.inv.length > 0, 'a fresh press takes what fits');
});

test('pack: weight slows walking: 10 kg free, 2.5% a kilogram, never below 75% (64)', () => {
  assert.equal(speedMul(0), 1);
  assert.equal(speedMul(10), 1);
  assert.ok(Math.abs(speedMul(14) - 0.9) < 1e-12);
  assert.equal(speedMul(30), 0.75);
  const walk = (load) => {
    const raid = sandbox(), p = raid.player;
    for (const it of load) assert.ok(raid.addInv(it));
    const x0 = p.x;
    for (let i = 0; i < 30; i++) raid.updatePlayer(1 / 60, { mx: 1, mz: 0, aimX: p.x + 5, aimZ: p.z });
    return { d: p.x - x0, raid };
  };
  // Three 2 by 2s, a case and two single cells, plus the pack and two medkits.
  const light = walk([]), heavy = walk([loud(), loud(), sell('Medical Crate'), sell('Sealed Data Case'), sell('Power Cell'), sell('Power Cell')]);
  assert.ok(Math.abs(heavy.raid.player.kg - (1 + 0.8 + 6 + 4 + 1.5 + 2)) < 1e-9, `load ${heavy.raid.player.kg}`);
  assert.ok(Math.abs(heavy.raid.player.loadMul - speedMul(15.3)) < 1e-12);
  assert.ok(Math.abs(heavy.d / light.d - heavy.raid.player.loadMul) < 0.02, 'the loaded operator walks slower by the rule');
  assert.ok(heavy.raid.loadedSpeed() > ENEMIES.walker.speed, 'a full load still outpaces a Husk');
});

test('pack: searched medkits use free pockets even with a full grid', () => {
  const raid = sandbox(), p = raid.player;
  const filler = fillCargo(raid, () => sell('Ration Pack'));
  const a = raid.medkit('field'), b = raid.medkit('trauma'), c = raid.medkit('standard'), st = near(raid, [a, b, c]);
  const offer = raid.findInteract();
  assert.match(bagHtml(raid), /Med pocket ·/);
  assert.deepEqual(offer.results.rows.map(row => row.fits), [true, true, false]);
  assert.match(t(offer.label), /Take 2 of 3/);
  raid.completeInteract(offer);
  assert.deepEqual(p.pockets.slice(2), [a, b]); assert.ok(!a.at && !b.at);
  assert.deepEqual(p.inv, filler); assert.deepEqual(st.items, [c]);
  assert.ok(raid.bagDrop(filler[0].uid)); assert.equal(raid.take(st.items), 1);
  assert.ok(p.inv.includes(c) && c.at); assert.deepEqual(st.items, []);
  assert.equal(raid.bagPocket(p.inv[0].uid, 0), false, 'cargo cannot go in a medical pocket');
});

test('pack: a found pack is swapped in the street; the old one and leftovers stay on the floor (61)', () => {
  const raid = sandbox({ tier: 3 }), p = raid.player;
  for (const it of [loud(), loud(), loud(), loud()]) assert.ok(raid.addInv(it));
  const big = packItem(new Rng(2), 'ranger');
  const k = raid.dropPickup('pack', p.x, p.z, { item: big });
  const offer = raid.findInteract();
  assert.equal(offer.type, 'swap');
  assert.match(t(offer.label), /Take and fit: Long-Range Pack · 64 → 256 cells/);
  raid.completeInteract(offer);
  assert.equal(p.pack.uid, big.uid);
  assert.equal(p.inv.length, 4, 'everything moved across');
  assert.ok(!raid.pickups.includes(k) && raid.pickups.some((q) => q.kind === 'pack' && q.item.starter), 'the issue pack stays on the floor');
  raid.finish('extracted');
  assert.equal(raid.result.pack.uid, big.uid);
  // At home: the found pack is fitted into the empty bag slot for next time.
  const prof = P.newProfile();
  prof.tier = prof.tierUnlocked = 3; prof.tutorial.done = true;
  P.applyRaidResult(prof, raid.result);
  assert.ok(!prof.stash.some((i) => i.uid === big.uid) && prof.bags[0].uid === big.uid);
  assert.equal(P.activePack(prof).uid, big.uid);
  // Deployed again and lost: the fitted copy goes with it.
  const again = new Raid({ world: city, seed: 6, mode: 'sandbox', tier: prof.tier, ...P.raidLoadout(prof) });
  P.commitDeparture(prof, memory());
  assert.deepEqual([again.player.pack.w, again.player.pack.h], [16, 16]);
  again.finish('dead');
  P.applyRaidResult(prof, again.result);
  assert.ok(!prof.stash.some((i) => i.uid === big.uid) && prof.bags[0] === null);
});

test('bot: with a full pack it drops cheap cargo for a better piece and does not stall (61)', () => {
  const raid = gridFixture(), p = raid.player;
  fillCargo(raid, () => sell('Ration Pack'));
  const before = raid.carryValue();
  const prize = loud({ ilvl: 30, rarity: 4 });
  const st = near(raid, [prize]);
  const bot = makeBot({ goal: { x: p.x, z: p.z } });
  for (let i = 0; i < 120; i++) { stepRaid(raid, 1 / 60, bot(raid, 1 / 60)); raid.events.length = 0; }
  assert.ok(p.inv.includes(prize), 'the bot made room and took the better piece');
  assert.equal(st.items.length, 0);
  const dropped = raid.pickups.filter((k) => k.kind === 'loot').length;
  assert.ok(dropped === 4, `dropped ${dropped} rations`);
  assert.ok(raid.carryValue() > before, 'the trade raised the carried value');
});

// Fit n ready drones of a type: one in the bay, the rest in the stash.
const withDrones = (prof, type, n) => {
  for (let i = 0; i < n; i++) { const d = droneItem(new Rng(90 + i), type); if (!prof.bay) prof.bay = d; else prof.stash.push(d); }
  return prof;
};
// A raid result through the profile, with a fresh profile past training unless one is given.
const settle = (raid, prof = Object.assign(P.newProfile(), { cash: 0 }), opts) => { prof.tutorial.done = true; P.applyRaidResult(prof, raid.result, opts); return prof; };

test('endings: extraction brings kit, pack and cargo home and converts unspent Credits at 50% (62, 64)', () => {
  const raid = sandbox({ drone: 'courier' }), p = raid.player;
  const parcel = loud(), crate = sell('Medical Crate');
  raid.addInv(parcel); raid.addInv(crate);
  p.credits = 91;
  raid.contracts = [{ id: 'x', label: 'x', need: 1, have: 1 }];
  raid.finish('extracted');
  const r = raid.result;
  assert.equal(r.creditCash, 45);
  assert.deepEqual(r.inv.map((i) => i.uid), [parcel.uid, crate.uid]);
  assert.ok(r.inv.every((i) => !('at' in i)), 'cargo goes home without its grid place');
  const prof = withDrones(Object.assign(P.newProfile(), { cash: 0 }), 'courier', 1);
  settle(raid, prof);
  assert.equal(prof.cash, 45 + r.bonus + r.contractPay);
  assert.ok(prof.stash.some((i) => i.uid === parcel.uid && i.unid), 'the parcel arrives still sealed');
  assert.deepEqual([P.deployedDrone(prof), prof.stash.filter((i) => i.kind === 'drone').length], ['courier', 0], 'an unused drone comes back, still in its bay');
  assert.deepEqual(prof.equipped, P.newProfile().equipped);
});

test('endings: death or curfew without a drone keeps the kit, loses pack, cargo and Credits (62)', () => {
  for (const outcome of ['dead', 'curfew']) {
    const raid = sandbox(), p = raid.player;
    raid.addInv(loud());
    p.credits = 300;
    raid.finish(outcome);
    const prof = settle(raid);
    assert.equal(prof.stash.length, 0, outcome);
    assert.equal(prof.cash, 0, `${outcome}: no Credits come back`);
    assert.deepEqual(prof.equipped, P.newProfile().equipped, `${outcome}: the worn kit is kept`);
    assert.equal(prof.pendingLift, null);
  }
});

test('endings: an assigned drone lifts whole pieces that fit its bay plus Credits up to its allowance, then is spent (62)', () => {
  const dying = (drone, credits, load) => {
    const raid = sandbox({ drone }), p = raid.player;
    for (const it of load) assert.ok(raid.addInv(it));
    p.credits = credits;
    raid.finish('dead');
    return raid;
  };
  // Headless default: greedy by sealed bid. A Courier bay is 2 by 2: the best parcel, nothing else.
  const best = loud({ uid: 'best', rarity: 4, ilvl: 30 }), mid = loud({ uid: 'mid', rarity: 2, ilvl: 30 }), chip = sell('Black-Market Chips');
  let raid = dying('courier', 90, [mid, best, chip]);
  let prof = settle(raid, withDrones(Object.assign(P.newProfile(), { cash: 0 }), 'courier', 1));
  assert.deepEqual(prof.stash.map((i) => i.uid), ['best']);
  assert.ok(prof.stash[0].unid, 'a lift neither identifies nor cleans');
  assert.equal(prof.cash, 45, '90 Credits under a 150 allowance: all 90 return, converted once at 50%');
  assert.deepEqual([prof.bay, prof.stash.some((i) => i.kind === 'drone')], [null, false], 'the drone is spent');
  // The player's own choice: a 2 by 3 Hauler bay takes a parcel and a 1 by 2 case, not two parcels.
  const caseA = sell('Sealed Data Case');
  raid = dying('hauler', 1000, [best, mid, caseA]);
  prof = settle(raid, withDrones(Object.assign(P.newProfile(), { cash: 0 }), 'hauler', 2), { choose: true });
  assert.ok(prof.pendingLift && prof.pendingLift.cargo.length === 3, 'the cargo waits for the player');
  assert.equal(prof.cash, 200, 'Credits stop at the 400 allowance');
  assert.equal(P.resolveLift(prof, ['best', 'mid', caseA.uid]).ok, false, 'two parcels and a case do not pack into 2 by 3');
  assert.ok(P.resolveLift(prof, ['mid', caseA.uid]).ok);
  assert.deepEqual(prof.stash.filter((i) => i.kind !== 'drone').map((i) => i.uid).sort(), ['mid', caseA.uid].sort());
  assert.equal(prof.lastDebrief.lost, 1);
  assert.deepEqual([P.deployedDrone(prof), prof.stash.some((i) => i.kind === 'drone')], ['hauler', false], 'one spent, the next of its type is fitted from the stash');
  // Choosing nothing still spends the drone; curfew is the same ending.
  raid = sandbox({ drone: 'courier' }); raid.addInv(loud()); raid.finish('curfew');
  prof = settle(raid, withDrones(P.newProfile(), 'courier', 1), { choose: true });
  assert.ok(P.resolveLift(prof, []).ok);
  assert.deepEqual([prof.stash.length, prof.bay, prof.pendingLift], [0, null, null]);
  // The bay is a packing problem, rotation included.
  assert.ok(packAll(2, 2, [sell('Sealed Data Case'), sell('Power Cell'), sell('Ration Pack')]));
  assert.equal(packAll(2, 2, [sell('Sensor Array')]), null, 'a rigid 1 by 3 never fits a 2 by 2 bay');
  assert.ok(packAll(2, 3, [sell('Sensor Array'), sell('Corporate Ledger'), sell('Power Cell')]));
});

test('endings: the street broker pays 80% of a piece\'s bid in raid Credits, not banked Cash (60, 64)', () => {
  const raid = sandbox(), p = raid.player, broker = city.pois.find((k) => k.type === 'broker');
  p.x = broker.x; p.z = broker.z;
  const a = sell('Sensor Array'), b = sell('Corporate Ledger'), parcel = loud();
  raid.addInv(a); raid.addInv(b); raid.addInv(parcel);
  const offer = raid.findInteract();
  assert.equal(offer.type, 'broker');
  raid.completeInteract(offer);
  assert.equal(p.credits, Math.round(0.8 * a.value) + Math.round(0.8 * b.value));
  assert.deepEqual(p.inv, [parcel], 'salvage is sold; the sealed parcel stays unless sold on its own');
  assert.equal(raid.brokerSell(parcel.uid), Math.round(0.8 * sealedBid(parcel)));
  assert.equal(p.inv.length, 0);
  const credits = p.credits;
  raid.finish('dead');
  assert.ok(!('banked' in raid.result));
  assert.equal(settle(raid).cash, 0, `the ${credits} broker Credits died with the operator`);
});

test('drones: bought at the Quartermaster into the stash as items, one fitted in the bay per deployment (62, 64)', () => {
  const prof = P.newProfile();
  P.startHubTraining(prof);
  assert.equal(P.buyItem(prof, 'drone', 'courier').ok, false, 'not with training funds');
  P.endHubTraining(prof); prof.cash = 500;
  assert.ok(P.buyItem(prof, 'drone', 'courier').ok && P.buyItem(prof, 'drone', 'hauler').ok);
  assert.equal(prof.cash, 500 - 120 - 300);
  assert.equal(P.buyItem(prof, 'drone', 'hauler').ok, false, 'needs 300 Cash');
  const [courier, hauler] = prof.stash;
  assert.deepEqual([courier.kind, courier.drone, courier.unid, hauler.drone], ['drone', 'courier', false, 'hauler'], 'each purchase is one ready drone in the stash');
  assert.equal(P.deployedDrone(prof), null, 'buying fits nothing');
  assert.ok(P.equipItem(prof, courier.uid).ok); assert.equal(P.deployedDrone(prof), 'courier'); assert.deepEqual(prof.stash, [hauler]);
  assert.ok(P.equipItem(prof, hauler.uid).ok); assert.equal(P.deployedDrone(prof), 'hauler'); assert.deepEqual(prof.stash, [courier], 'the replaced drone returns to the stash');
  assert.ok(P.unequipItem(prof, hauler.uid).ok && P.deployedDrone(prof) === null); assert.equal(prof.stash.length, 2);
  // A ready drone sells back for its value; a sealed case cannot be fitted.
  assert.equal(P.salePrice(courier), DRONES.courier.value);
  const sealed = { ...droneItem(new Rng(4), 'courier'), unid: true }; prof.stash.push(sealed); assert.equal(P.equipItem(prof, sealed.uid).ok, false);
  assert.deepEqual([DRONES.courier.w, DRONES.courier.h, DRONES.courier.credits, DRONES.hauler.w, DRONES.hauler.h, DRONES.hauler.credits], [2, 2, 150, 2, 3, 400]);
});

test('bag screen: a sealed piece shows only its public facts in the raid grid (63)', () => {
  const raid = sandbox(), it = loud();
  assert.ok(raid.addInv(it, { x: 0, y: 0, r: 0 }));
  near(raid, [loud({ uid: 'other', name: 'Anomalous Sidearm' })]);
  const tips = {}, html = bagHtml(raid, { uid: it.uid, src: 'inv', r: 0 }, '', tips) + Object.values(tips).join('');
  for (const word of [SLOT_LABEL.weapon, 'Launcher', 'Sidearm', 'Prime', ASPECTS.twinned.name, GEAR_AFFIXES.crit.label, '4321']) assert.ok(!html.replaceAll('Weapon accessories','').includes(word), `bag leaks ${word}`);
  assert.ok(html.includes('Sealed Prototype equipment') && html.includes(`${sealedBid(it)}`));
  assert.ok(html.includes('data-cell="7,7"') && html.includes('data-pocket="3"'), 'an 8 by 8 grid and four pockets');
  assert.ok(html.includes('--pw:2;--ph:2'), 'the parcel covers 2 by 2 cells');
});

// A stash piece at the hub, past training so normal costs apply.
const hub = () => Object.assign(P.newProfile(), { cash: 5000, samples: 5, cores: 3, tutorial: { ...P.newProfile().tutorial, done: true } });

test('hub: sell sealed for the bid or identified for its value; Process reveals the roll at drop (38, 63)', () => {
  const p = hub(), rng = new Rng(17);
  const a = rollGear(rng, { tier: 2, zone: 3, source: 'elite', rarity: 3 }), b = rollGear(rng, { tier: 2, zone: 3, source: 'elite', rarity: 3 });
  p.stash.push(a, b);
  const cash = p.cash, bid = sealedBid(a);
  assert.equal(sealedBid(b), bid);
  assert.deepEqual(P.sellItem(p, a.uid), { ok: true, cash: bid });
  assert.equal(p.cash, cash + bid);
  // Process: nothing about the roll changes; only the seal comes off.
  const before = JSON.parse(JSON.stringify(b));
  assert.ok(P.processItem(p, b.uid).ok);
  assert.deepEqual({ ...b, unid: true }, before, 'slot, name, affixes, Aspect, Prime and value are the ones rolled at drop');
  assert.equal(P.salePrice(b), gearValue(b));
  assert.equal(P.sellItem(p, b.uid).cash, gearValue(b));
});

test('hub: the same find sold sealed, identified weak, or identified strong pays the displayed Cash quote', () => {
  // Ordinary Enhanced body gear has one health line. Only the observed roll varies.
  const find = (ilvl, r) => {
    const [lo, hi] = affixRange('hp', ilvl);
    return { uid: 'find', kind: 'gear', slot: 'body', name: 'Tuned Weave Coat', rarity: 1, ilvl, unid: true,
      affixes: [{ k: 'hp', r, v: Math.round((lo + r * (hi - lo)) * 10) / 10 }] };
  };
  const sell = (it, identify) => {
    const p = hub(), cash = p.cash;
    p.stash.push(it);
    const bid = { uid: it.uid, sealed: true, cash: P.salePrice(it) };
    if (identify) {
      assert.ok(P.processItem(p, it.uid).ok);
      assert.equal(P.sellItem(p, it.uid, bid).ok, false, 'a stale unappraised offer cannot buy processed gear');
      assert.equal(p.cash, cash);
      assert.equal(p.stash.length, 1);
    }
    const price = P.salePrice(it);
    assert.ok(itemTip(p, it).includes(`${price}¤`));
    assert.deepEqual(P.sellItem(p, it.uid, { ...bid, sealed: !identify, cash: price }), { ok: true, cash: price });
    assert.equal(p.cash, cash + price);
    assert.equal(p.stash.length, 0);
    return price;
  };
  const low = find(24, 0), high = find(24, 1);
  const bid = sell(structuredClone(high), false), weak = sell(low, true), strong = sell(high, true);
  assert.ok(weak > bid && weak <= 1.15 * bid, 'a bottom roll can be close to the unappraised bid');
  assert.ok(strong > 2 * bid && strong > weak, 'it pays to identify a top roll');
  assert.ok(sell(find(30, 1), true) > strong, 'more Item Power raises the same percentile');
});

test('hub: Process keeps the piece selected and in view; pages of 20 filter by slot, seal and quality (38)', () => {
  const p = hub(), rng = new Rng(23);
  for (let i = 0; i < 70; i++) p.stash.push(rollGear(rng, { tier: 1, zone: 2, source: 'elite' }));
  for (let i = 0; i < 15; i++) { const g = rollGear(rng, { tier: 1, zone: 2, source: 'elite' }); g.unid = false; p.stash.push(g); }
  for (let i = 0; i < 10; i++) p.stash.push(sell('Power Cell'));
  let V = stashView(p.stash);
  assert.deepEqual([V.items.length, V.pages, V.total], [20, 5, 95]);
  assert.equal(stashView(p.stash, {}, 4).items.length, 15);
  assert.ok(stashView(p.stash, {}, 0).items.slice(0, 15).every((i) => !i.unid), 'identified gear first, then sealed by visible grade');
  const newest = Array.from({ length: V.pages }, (_, page) => stashView(p.stash, { sort: 'newest' }, page).items).flat();
  assert.deepEqual(newest, [...p.stash].reverse(), 'all entries appear once in reverse shelf order');
  assert.equal(stashView(p.stash.slice(0, 20)).pages, 1);
  assert.deepEqual(stashView(p.stash.slice(0, 21), { sort: 'newest' }, 9).items, p.stash.slice(0, 1), 'past-end pages clamp');
  // A slot filter never lists a sealed piece: its slot is not known yet.
  V = stashView(p.stash, { slot: 'head' });
  assert.ok(V.all.every((i) => i.slot === 'head' && !i.unid));
  assert.equal(stashView(p.stash, { state: 'sealed' }).total, 70);
  assert.equal(stashView(p.stash, { state: 'identified', slot: 'salvage' }).total, 0);
  const q = stashView(p.stash, { quality: '1' });
  assert.ok(q.total > 0 && q.all.every((i) => i.kind === 'gear' && i.rarity === 1));
  // Sealed pieces sort by what shows: quality, then Item Power, never the hidden value.
  const sealed = stashView(p.stash, { state: 'sealed' }).all;
  for (let i = 1; i < sealed.length; i++) assert.ok(sealed[i - 1].rarity > sealed[i].rarity || (sealed[i - 1].rarity === sealed[i].rarity && sealed[i - 1].ilvl >= sealed[i].ilvl));
  // The hub keeps a processed piece selected and on the page that shows it.
  const game = { profile: p, hubFilter: { slot: 'all', state: 'sealed', quality: 'all' }, hubPage: 1, hubSel: null, hud: { tips: {} }, audio: { play() {} }, save() {} };
  const target = sealed[45];
  game.hubSel = target.uid;
  assert.ok(P.processItem(p, target.uid).ok);
  keepInView(game, target.uid);
  const page = stashView(p.stash, game.hubFilter, game.hubPage).items;
  assert.ok(page.some((i) => i.uid === target.uid) && game.hubSel === target.uid);
});

test('hub: comparison lists changed rows with units and rules gained and lost, never a score (26, 63)', () => {
  const p = hub();
  const worn = { uid: 'w', kind: 'gear', slot: 'head', rarity: 2, ilvl: 20, enh: 0, affixes: [{ k: 'cdr', v: 5 }], aspect: 'overclocked', unid: false, name: 'Resonant Coil Helm', value: 1 };
  const cand = { ...worn, uid: 'c', ilvl: 24, affixes: [{ k: 'crit', v: 4 }], aspect: 'primed', name: 'Resonant Signal Mask' };
  p.equipped.head = worn;
  const C = compareGear(p.classId, p.equipped, cand);
  const labels = C.rows.map((r) => r.label);
  assert.ok(labels.includes('Skill damage') && labels.includes('Critical chance') && labels.includes('Cooldown reduction'));
  assert.ok(labels.includes('M2 cooldown'), 'resolved cooldowns are rows too, in seconds');
  assert.ok(!labels.includes('Max health') && !labels.includes('Damage'), 'unchanged rows are left out');
  assert.deepEqual(C.rows.find((r) => r.label === 'Critical chance'), { label: 'Critical chance', unit: '%', low: false, from: 6.2, to: 10.2 }, 'base 5 + issue gloves 1.2, then +4');
  assert.equal(C.rows.find((r) => r.label === 'M2 cooldown').unit, 's');
  assert.deepEqual([C.gained, C.lost], [['primed'], ['overclocked']]);
  assert.ok(!Object.keys(C).some((k) => /score|rating|delta/i.test(k)), 'no single score');
  assert.deepEqual(compareGear(p.classId, p.equipped, { ...worn, uid: 'twin' }).rows, [], 'an identical piece changes nothing');
  // Hover (tooltip) and selection (detail panel) show the same panel.
  const panel = compareHtml(p, cand);
  assert.ok(panel.includes('Critical chance') && panel.includes('6.2% → ') && panel.includes('+ ✦ Primed') && panel.includes('− ✦ Overclocked'));
  assert.ok(itemTip(p, cand).includes(panel), 'the tooltip carries the panel');
  assert.ok(!itemTip(p, cand).includes('Compared with equipped') && !panel.includes('Gear Rating'));
  assert.equal(compareHtml(p, { ...cand, unid: true }), '', 'no comparison for a sealed piece');
});

test('hub: enhancing adds at most half the Cash spent to the sale price; a reroll never raises it (26, 38)', () => {
  const p = hub();
  const g = rollGear(new Rng(31), { tier: 3, zone: 4, nl: 1, source: 'elite', rarity: 4 });
  p.stash.push(g);
  P.processItem(p, g.uid);
  let price = P.salePrice(g), cash = p.cash;
  for (let lvl = 0; lvl < 5; lvl++) {
    assert.ok(P.enhanceItem(p, g.uid).ok);
    const spent = cash - p.cash;
    assert.ok(P.salePrice(g) - price <= Math.floor(spent / 2), `+${lvl + 1}: ${P.salePrice(g) - price} for ${spent} spent`);
    assert.ok(P.salePrice(g) <= gearValue(g));
    price = P.salePrice(g); cash = p.cash;
  }
  for (let i = 0; i < 4; i++) { assert.ok(P.rerollAffix(p, g.uid, 0).ok); assert.ok(P.salePrice(g) <= price, 'a reroll never raises it'); }
  // Enhance then sell never returns more than it cost, end to end.
  const q = hub(), h = rollGear(new Rng(32), { tier: 2, zone: 3, source: 'elite', rarity: 3 });
  q.stash.push(h); P.processItem(q, h.uid);
  const start = q.cash + P.salePrice(h);
  for (let i = 0; i < 4; i++) P.enhanceItem(q, h.uid);
  P.sellItem(q, h.uid);
  assert.ok(q.cash <= start, 'the Armory is not a mint');
});

// A worn kit with a found weapon and body piece; the rest is issue gear.
const wornKit = () => {
  const p = hub();
  p.equipped.weapon = { uid: 'gun', kind: 'gear', slot: 'weapon', rarity: 2, ilvl: 20, enh: 0, affixes: [{ k: 'dmg', v: 5 }], unid: false, name: 'Resonant Carbine', value: 300 };
  p.equipped.body = { uid: 'vest', kind: 'gear', slot: 'body', rarity: 1, ilvl: 16, enh: 0, affixes: [], unid: false, name: 'Tuned Plate Vest', value: 150 };
  p.stash.push({ uid: 'spare', kind: 'gear', slot: 'head', rarity: 1, ilvl: 16, enh: 0, affixes: [], unid: false, name: 'Tuned Relay Hood', value: 90, cond: 60 });
  return p;
};
const ending = (outcome, taken = 0) => { const r = sandbox(); r.taken = taken; r.finish(outcome); return r.result; };

test('wear: a deployment costs 3, dying 6 more, the body 1 per 100 damage up to 8; issue and stash never wear (63, 64)', () => {
  let p = wornKit();
  P.applyRaidResult(p, ending('extracted', 250));
  assert.deepEqual([condition(p.equipped.weapon), condition(p.equipped.body)], [97, 95], 'extraction: 3, and 2 for 250 damage on the body');
  assert.equal(p.stash.find((i) => i.uid === 'spare').cond, 60, 'a stashed piece does not wear');
  for (const s of ['head', 'hands', 'waist', 'shoes']) assert.equal(p.equipped[s].cond, undefined, `issue ${s} never wears`);
  P.applyRaidResult(p, ending('dead', 5000));
  assert.deepEqual([condition(p.equipped.weapon), condition(p.equipped.body)], [88, 78], 'death: 9, and the body at most 8 more');
  P.applyRaidResult(p, ending('curfew'));
  assert.deepEqual([condition(p.equipped.weapon), condition(p.equipped.body)], [79, 69], 'curfew ends like a death');
  assert.deepEqual(p.lastDebrief.wear.map((w) => [w.slot, w.from, w.to]), [['weapon', 88, 79], ['body', 78, 69]], 'the debrief lists the wear');
  for (let i = 0; i < 20; i++) P.applyRaidResult(p, ending('dead'));
  assert.equal(condition(p.equipped.weapon), 0, 'condition stops at 0');
  // The raid counts health lost to hits for the body piece.
  const r = sandbox(), hp = r.player.hp;
  r.damagePlayer(30, r.player.x + 1, r.player.z);
  assert.ok(Math.abs(r.taken - (hp - r.player.hp)) < 1e-9);
});

test('wear: at 25 or less the base stat is x0.75, at 0 x0.5; the Armory repairs it for the Package 4 price (63, 64)', () => {
  const p = wornKit(), gun = p.equipped.weapon, full = gearStats(p.equipped).dmg, base = 20 * 1.0 * RARITY[2].q;
  gun.cond = 26;
  assert.ok(Math.abs(gearStats(p.equipped).dmg - full) < 1e-9, 'above 25 nothing changes');
  gun.cond = 25;
  assert.ok(Math.abs(gearStats(p.equipped).dmg - (full - base * 0.25)) < 1e-9, 'x0.75 on the base stat, affixes untouched');
  gun.cond = 0;
  assert.ok(Math.abs(gearStats(p.equipped).dmg - (full - base * 0.5)) < 1e-9, 'x0.5 when broken');
  assert.equal(wearNote(gun), 'base stat x0.5');
  // (100 - condition) x (0.4 + 0.03 x Item Power x quality factor), rounded up.
  assert.equal(repairCost(gun), Math.ceil(100 * (0.4 + 0.03 * 20 * RARITY[2].q)));
  gun.cond = 40;
  const cost = Math.ceil(60 * (0.4 + 0.03 * 20 * RARITY[2].q)), cash = p.cash, roll = JSON.stringify({ ...gun, cond: 0 });
  assert.deepEqual(P.repairItem(p, gun.uid), { ok: true, cost });
  assert.deepEqual([p.cash, gun.cond], [cash - cost, 100]);
  assert.equal(JSON.stringify({ ...gun, cond: 0 }), roll, 'repair restores serviceability, not the roll');
  assert.equal(P.repairItem(p, gun.uid).ok, false, 'nothing to repair');
  assert.equal(P.repairItem(p, p.equipped.hands.uid).ok, false, 'issue gear needs no repair');
  p.cash = 0; gun.cond = 10;
  assert.equal(P.repairItem(p, gun.uid).ok, false, 'repair costs Cash');
  // Before deployment the hub lists what is below full repair and what it costs in play.
  const html = kitCondition(p);
  assert.ok(html.includes('10/100') && html.includes('base stat x0.75') && !html.includes('Issue'));
});
