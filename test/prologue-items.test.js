import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generatePrologue } from '../src/sim/prologue-world.js';
import { prologueRaidOptions } from '../src/sim/prologue-mode.js';
import { grantPrologueCase, placePrologueSignal, prologueCaseInteractables, prologueHordeDrop, scanPrologueSignal } from '../src/sim/prologue-items.js';
import { medSpec, MEDS } from '../src/sim/meds.js';
import { issuePack } from '../src/sim/loot.js';
import { bagHtml } from '../src/ui/bag.js';
import { t } from '../src/i18n/index.js';

const world = generatePrologue(), { box, signal } = world.prologueData;
const uids = ['prologue-communicator', 'prologue-signal', 'prologue-medkit', 'prologue-blackbox'];
const labels = ['Communicator', 'Temporary Signal Point', 'Medkit', 'Black Box (quest item)'];
const idle = { mx: 0, mz: 0, aimX: box.x, aimZ: box.z };
const raid = (hooks = {}) => new Raid(prologueRaidOptions({ world, script: {
  start() {}, update() {}, interactables: prologueCaseInteractables, onScan: scanPrologueSignal, ...hooks,
} }));
function at(r, { x, z }) { Object.assign(r.player, { x, z }); r.world.place(r.player); }
function notices(r) { return r.events.filter(e => e.t === 'toast' || e.t === 'loot').map(e => t(e.text ?? e.item.name)); }
function assertCase(r) {
  assert.deepEqual(r.prologueGrants, Object.fromEntries(uids.map(uid => [uid, true])));
  assert.deepEqual(r.player.inv.map(it => it.uid), [uids[1], uids[3]]);
  assert.equal(r.player.pockets[0].uid, uids[2]); assert.equal(r.player.medkits, 1);
  assert.equal(r.findCargo(uids[0]), null);
}

test('one E at the case takes precedence over floor loot and grants four receipts and four toasts', () => {
  const r = raid(); r.events.length = 0;
  r.updateInteract(0.01, { interact: true }); assert.equal(r.prologueGrants, undefined);
  at(r, box); r.updateInteract(0.01, {});
  const other = r.dropPickup('loot', box.x, box.z, { item: prologueHordeDrop(1) });
  const offer = r.findInteract(); assert.equal(offer.type, 'take'); assert.equal(offer.mode, 'instant');
  r.updateInteract(0.01, { interact: true });
  assert.ok(r.pickups.includes(other)); assertCase(r); assert.deepEqual(notices(r), labels);
  assert.equal(offer.onDone(r), false, 'a stale take cannot reissue anything');
  r.updateInteract(0.01, { interact: true }); assert.ok(r.pickups.includes(other), 'held E is spent');
  assert.equal(r.findInteract().pickup, other, 'normal floor interaction is visible again');
  assertCase(r); assert.deepEqual(notices(r), labels);
});

test('P-T2 rebuilds a fresh raid silently; repeated reconstruction and spent items never repay the case', () => {
  const r = raid({ start(r) { grantPrologueCase(r, { silent: true }); } });
  assertCase(r); assert.deepEqual(notices(r), []);
  assert.equal(grantPrologueCase(r, { silent: true }), false);
  at(r, box); r.updateInteract(0.1, { interact: true }); assert.equal(r.prompt, null);
  assert.ok(r.useMedkit()); placePrologueSignal(r); assert.ok(r.doScan());
  assert.equal(grantPrologueCase(r), false); assert.deepEqual(r.player.inv.map(i => i.uid), [uids[3]]);
  assert.equal(r.player.medkits, 0); assert.deepEqual(notices(r), []);
});

test('automatic device placement allows movement; C beyond four metres claims the press even when Scan is ready', () => {
  let firstContact = false;
  const r = raid({ update(r) { if (firstContact) placePrologueSignal(r); } });
  at(r, box); r.step(0.01, { ...idle, interact: true });
  assert.ok(!r.signalPlaced); firstContact = true; r.step(0.01, idle);
  const startX = r.player.x; r.step(0.1, { ...idle, mx: 1 }); assert.ok(r.player.x > startX);
  const events = what => r.events.filter(e => e.t === 'prologue' && e.what === what);
  assert.deepEqual(events('signalPlaced'), [{ t: 'prologue', what: 'signalPlaced', ...signal, duration: 1.2 }]);
  for (let i = 0; i < 12; i++) r.step(0.1, idle);
  at(r, { x: signal.x + 4.001, z: signal.z });
  r.step(0.01, { ...idle, scan: true });
  assert.equal(notices(r).at(-1), 'Move closer to the signal point'); assert.equal(r.scanFx, null);
  assert.ok(r.findCargo(uids[1])); assert.equal(r.player.cd.scan, 0); assert.deepEqual(events('signalLit'), []);
  at(r, { x: signal.x + 4, z: signal.z });
  r.step(0.01, { ...idle, scan: true }); assert.ok(!r.signalActive, 'holding C while entering range is not a new press');
  r.step(0.01, idle); r.player.cd.scan = 10;
  r.step(0.01, { ...idle, scan: true });
  assert.equal(r.signalActive, true); assert.equal(r.findCargo(uids[1]), null);
  assert.deepEqual(r.scanFx, { x: signal.x, z: signal.z, t: 0.01 }); assert.equal(r.player.cd.scan, 9.99);
  assert.deepEqual(events('signalLit'), [{ t: 'prologue', what: 'signalLit', ...signal }]);
  assert.ok(!r.events.some(e => e.t === 'scan'), 'only the device visual, no normal scan results');
  assert.ok(r.events.some(e => e.t === 'sfx' && e.name === 'scan' && e.x === signal.x && e.z === signal.z));
  r.step(0.01, idle); r.player.cd.scan = 0; r.step(0.01, { ...idle, scan: true });
  assert.equal(events('signalLit').length, 1); assert.equal(r.player.cd.scan, 0);
});

test('case treatment heals 15% to full over two seconds; the horde still gives Standard treatment', () => {
  const r = raid(), p = r.player;
  grantPrologueCase(r); p.regen = 0; p.hp = p.maxHp * 0.15;
  r.step(0.125, { ...idle, quick1: true }); assert.equal(p.medT, 2); assert.equal(p.medkits, 0);
  for (let i = 0; i < 8; i++) r.step(0.125, idle);
  assert.equal(p.medT, 1); assert.ok(Math.abs(p.hp / p.maxHp - 0.575) < 1e-9);
  for (let i = 0; i < 8; i++) r.step(0.125, idle);
  assert.equal(p.medT, 0); assert.ok(Math.abs(p.hp - p.maxHp) < 1e-9);
  // PR-O1 rounds starting HP down and issues starter gear with natural regen.
  const live = raid(); grantPrologueCase(live); assert.ok(live.useMedkit());
  for (let i = 0; i < 16; i++) live.step(0.125, idle);
  assert.equal(live.player.hp, live.player.maxHp);
  const kit = prologueHordeDrop(0); assert.equal(medSpec(kit), MEDS.standard); assert.equal(medSpec(kit).heal, 0.35);
  const other = raid(); other.stowMedkit(kit, true); grantPrologueCase(other);
  assert.deepEqual(other.player.pockets.slice(0, 2).map(it => it.uid), [kit.uid, uids[2]]);
  assert.ok(!Object.hasOwn(MEDS, 'prologue'), 'not a shop or random drop grade');
});

test('quest cargo occupies real bag cells and cannot be dropped, spilled or sold', () => {
  const r = raid(); grantPrologueCase(r);
  for (const i of [1, 2]) assert.ok(r.addInv(prologueHordeDrop(i)));
  for (const it of r.player.inv) {
    assert.equal(it.kind, 'loot'); assert.ok(it.key); assert.equal(it.value, 0); assert.ok(it.at);
    const html = bagHtml(r, { uid: it.uid, src: 'inv' });
    assert.ok(html.includes(`aria-label="${it.name}"`)); assert.match(html, /data-bag="drop" disabled/);
    assert.equal(r.bagDrop(it.uid), false); assert.equal(r.brokerSell(it.uid, true), 0);
    assert.ok(r.findCargo(it.uid));
  }
  assert.equal(r.sellableValue(), 0); assert.equal(r.carryValue(), 0);
  assert.equal(r.bagDrop(uids[2]), false); assert.equal(r.bagPocket(uids[3], 1), false);
  const small = { ...issuePack(), w: 1, h: 1 };
  const k = r.dropPickup('pack', r.player.x, r.player.z, { item: small });
  assert.equal(r.swapOffer(k).ok, false); assert.equal(r.swapPack(k, 'confirm'), false);
  assert.deepEqual(r.pickups, [k]);
});

test('H7 runs wait and confirm through the existing E controls; an unclaimed Scan still pulses', () => {
  const done = [];
  const wait = { ...box, r: 1, key: 'wait', mode: 'wait', need: 1, label: 'wait', onDone: () => done.push('wait') };
  const confirm = { ...signal, r: 1, key: 'confirm', mode: 'confirm', need: 0, label: 'confirm', onDone: () => done.push('confirm') };
  const r = raid({ interactables: () => [wait, confirm] });
  at(r, box); r.updateInteract(0.5, { interact: true }); assert.deepEqual(done, []);
  at(r, signal); r.updateInteract(0.25, {}); assert.equal(r.interactT, 0.25);
  at(r, box); r.updateInteract(0.75, {}); assert.deepEqual(done, ['wait']);
  at(r, signal); r.updateInteract(0.01, { interact: true }); r.updateInteract(0.01, { interact: true });
  assert.deepEqual(done, ['wait']); r.updateInteract(0.01, {}); r.updateInteract(0.01, { interact: true });
  assert.deepEqual(done, ['wait', 'confirm']);
  assert.ok(r.doScan()); assert.ok(r.player.cd.scan > 0); assert.ok(r.events.some(e => e.t === 'scan'));
});
