import test from 'node:test';
import assert from 'node:assert/strict';
import { fillCargo } from './pack-fixture.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { gearStats, starterItem } from '../src/sim/loot.js';
import { takeCurse } from '../src/sim/events.js';
import { bagHtml } from '../src/ui/bag.js';
import { setLanguage, t } from '../src/i18n/index.js';
import zhCN from '../src/i18n/zh-CN.js';

const world = generateWorld(5, { hub: true });
const belt = (rarity, aspect = null) => gearStats({ waist: rarity == null ? null : { ...starterItem('waist'), rarity, aspect } });
const raidWith = (gear) => new Raid({ world, gear, mode: 'sandbox' });
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} should be ${b}`);
const cargo = (uid) => ({ kind: 'loot', uid, name: 'Ration Pack', value: 1 });

test('waist rarity sets pocket capacity; every deployment issues only two Standard kits', () => {
  for (const [rarity, capacity] of [[null, 4], [0, 8], [1, 12], [2, 12], [3, 16], [4, 16]]) {
    const p = raidWith(belt(rarity)).player;
    assert.equal(p.pockets.length, capacity);
    assert.equal(p.medkits, 2);
    assert.deepEqual(p.pockets.map((it) => it?.quality ?? null), ['standard', 'standard', ...Array(capacity - 2).fill(null)]);
  }
});

test('fitting and removing a belt transfers the same spares in order, without changing carried weight', () => {
  const raid = raidWith(), p = raid.player;
  for (let i = 0; i < 7; i++) assert.ok(raid.stowMedkit());
  const ready = [...p.pockets], packed = [...p.inv], kg = p.kg;
  assert.equal(packed.length, 5);
  raid.setGear(belt(2));
  assert.deepEqual(p.pockets, [...ready, ...packed, null, null, null]);
  assert.ok(p.pockets.filter(Boolean).every((it) => !it.at));
  assert.equal(p.inv.length, 0);
  assert.equal(p.kg, kg);
  raid.setGear(belt(null));
  assert.deepEqual(p.pockets, ready);
  assert.deepEqual(p.inv, packed);
  assert.equal(new Set(p.inv.map((it) => `${it.at.x},${it.at.y}`)).size, 5);
  assert.equal(p.kg, kg);
});

test('a full pack retains belt overflow as visible spares and claims a freed grid cell before new cargo', () => {
  const raid = raidWith(belt(0)), p = raid.player;
  for (let i = 2; i < 8; i++) assert.ok(raid.stowMedkit());
  fillCargo(raid, i => cargo('r' + i));
  const kg = p.kg, overflow = p.pockets.slice(4);
  raid.setGear(belt(null));
  assert.equal(p.kg, kg);
  assert.equal(p.medkits, 4);
  assert.deepEqual(p.inv.filter((it) => it.kind === 'med' && !it.at), overflow);
  assert.match(bagHtml(raid), /PACKED SPARES/);
  raid.bagDrop('r0');
  assert.deepEqual(overflow[0].at, { x: 0, y: 0, r: 0 });
  assert.ok(!raid.addInv(cargo('extra')));
  raid.setGear(belt(0));
  assert.deepEqual(p.pockets.slice(4), overflow);
  assert.ok(raid.addInv(cargo('extra')));
});

test('a floor medkit stays put inside magnet range until the operator walks over it', () => {
  const raid = raidWith(), p = raid.player;
  const grid = fillCargo(raid, i => cargo('cell' + i));
  const kit = raid.dropPickup('med', p.x, p.z);
  const { x, z } = kit;
  p.x = x + 2; // Inside the base magnet radius, outside contact range.
  for (let i = 0; i < 60; i++) raid.updatePickups(1 / 60);
  assert.deepEqual([kit.x, kit.z], [x, z]);
  assert.ok(raid.pickups.includes(kit) && !p.pockets.includes(kit.item));
  p.x = x; p.z = z;
  raid.updatePickups(1 / 60);
  assert.ok(!raid.pickups.includes(kit) && p.pockets[2] === kit.item && !kit.item.at);
  assert.deepEqual(p.inv, grid);
  assert.equal(p.medkits, 3);
});

test('ground kits fill pockets before the grid; use, drop and inventory moves reload the first spare', () => {
  const raid = raidWith(), p = raid.player;
  const grab = (quality) => {
    const k = raid.dropPickup('med', p.x, p.z, { item: raid.medkit(quality) });
    raid.updatePickups(0.31);
    return k;
  };
  const a = grab('field'), b = grab('trauma'), c = grab('stabilizer');
  assert.deepEqual(p.pockets.slice(2), [a.item, b.item]);
  assert.ok(!a.item.at && !b.item.at && c.item.at);
  assert.deepEqual(p.inv, [c.item]);
  assert.equal(p.medkits, 4);
  assert.deepEqual(raid.events.filter(e => e.t === 'toast' && e.icon?.startsWith('med_')).map(e => [e.icon, t(e.text)]),
    [['med_field', 'Field Medkit pocketed'], ['med_trauma', 'Trauma Medkit pocketed'], ['med_stabilizer', 'Stabilizer Medkit packed as a spare']]);
  assert.ok(raid.bagPocket(b.item.uid, 0), 'choose the next quality in a full row');
  assert.equal(p.pockets[0], b.item);
  const filler = fillCargo(raid, i => cargo('r' + i));
  const d = grab('field');
  assert.ok(raid.pickups.includes(d), 'no pocket or cell: this kit stays on the ground');
  p.hp = 1;
  raid.updatePlayer(1 / 60, { ...idle, quick1: true });
  near(p.medT, 1.2);
  assert.equal(p.pockets[0], c.item, 'the first packed kit is ready in the just-used pocket');
  assert.ok(!p.inv.includes(c.item) && !c.item.at);
  raid.updatePickups(0.02);
  assert.ok(!raid.pickups.includes(d) && p.inv.includes(d.item));
  raid.bagDrop(c.item.uid);
  assert.equal(p.pockets[0], d.item, 'dropping from a pocket also loads a spare');
  assert.equal(raid.pickups[0].item, c.item);
  raid.updatePickups(0.31);
  assert.ok(p.inv.includes(c.item) && c.item.quality === 'stabilizer');
  assert.ok(raid.bagPocket(c.item.uid, 1));
  assert.equal(p.pockets[1], c.item, 'a packed kit can swap with a full pocket');
  const spare = p.inv.find((it) => it.kind === 'med');
  const cell = filler[4].at; raid.bagDrop(filler[4].uid);
  assert.ok(raid.bagMove(c.item.uid, cell.x, cell.y));
  assert.equal(p.pockets[1], spare);
  assert.ok(!spare.at && !p.inv.includes(spare));
  assert.deepEqual(c.item.at, cell);
  assert.ok(p.inv.includes(c.item));
  assert.equal(p.medkits, 4);
  raid.finish('extracted');
  assert.equal(raid.result.inv.length, filler.length - 1);
  assert.ok(raid.result.inv.every((it) => it.kind !== 'med'));
});

for (const [quality, heal, seconds] of [['standard', 0.35, 2], ['field', 0.45, 1.5], ['trauma', 0.6, 1.2], ['stabilizer', 0.8, 0.9]]) {
  test(`${quality}: gradual healing with and without Quick Webbing`, () => {
    for (const quick of [false, true]) {
      const raid = raidWith(quick ? belt(2, 'quickdraw') : undefined), p = raid.player;
      const kit = raid.medkit(quality);
      raid.stowMedkit(kit); raid.bagPocket(kit.uid, 0);
      p.hp = 1; p.regen = 0;
      raid.updatePlayer(1 / 60, { ...idle, quick1: true });
      const duration = seconds * (quick ? 0.6 : 1);
      near(p.medT, duration);
      near(p.hp, 1);
      raid.updatePlayer(duration / 2, idle);
      near(p.hp, 1 + p.maxHp * heal / 2);
      near(p.medT, duration / 2);
      raid.updatePlayer(duration / 2 + 0.03, idle);
      near(p.hp, 1 + p.maxHp * heal);
      assert.equal(p.medT, 0);
    }
  });
}

test('Brittle reduces treatment; changing the waist mid-application does not change the dose', () => {
  const raid = raidWith(belt(2, 'quickdraw')), p = raid.player;
  takeCurse(raid, 'brittle');
  p.hp = 1; p.regen = 0;
  raid.updatePlayer(0.01, { ...idle, quick1: true });
  raid.updatePlayer(0.4, idle);
  raid.setGear(belt(null));
  raid.updatePlayer(0.81, idle);
  near(p.hp, 1 + p.maxHp * 0.35 * 0.6);
  assert.equal(p.medT, 0);
});

test('all found qualities are reachable and their supply labels and hints localize', () => {
  const raid = raidWith(), kits = Array.from({ length: 1000 }, () => raid.medkit());
  assert.equal(new Set(kits.map((it) => it.quality)).size, 4);
  const keys = [...new Set(kits.map((it) => it.name)), 'Standard', 'Field', 'Trauma', 'Stabilizer', 'Empty', 'PACKED SPARES', '{count} quick pockets',
    'REMOVE BELT', '{kit} pocketed', '{kit} packed as a spare', 'Restores {pct}% of maximum health over {seconds} s.', 'Packed medkits refill empty pockets automatically.'];
  try {
    setLanguage('zh-CN');
    for (const key of keys) assert.ok(zhCN[key] && t(key) !== key, key);
  } finally { setLanguage('en'); }
});
