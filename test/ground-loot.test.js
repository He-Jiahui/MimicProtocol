import test from 'node:test';
import { operationFixture } from './operation-fixture.js';
import assert from 'node:assert/strict';
import { RARITY } from '../src/sim/data.js';
import { itemColour, medItem } from '../src/sim/items.js';
import { droneCase, packItem, rollGear } from '../src/sim/loot.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { fillCargo } from './pack-fixture.js';
import { groundLootLabels } from '../src/ui/ground-loot.js';

function yard() {
  const world = generateWorld(7, { annex: true });
  world.fillRect(41, 61, 159, 139, 0);
  const r = new Raid({ world, mode: 'sandbox' });
  Object.assign(r.player, { x: 60, z: 100 }); r.world.place(r.player);
  return r;
}
// Put even distant objects in the viewport, to test labels independently of camera zoom.
const scene = { toScreen(x, y, z, W, H, out) { out[0] = 150 + (x - 60) * 18; out[1] = H / 2 + z - 100 - y; return true; } };
const labels = (r, touch = false) => groundLootLabels(r, scene, 500, 320, touch, s => s.length * 7);
const cell = (uid) => ({ uid, kind: 'loot', name: 'Power Cell', value: 45 });

test('two identical names: the physical drop indicated before E is taken on the press', () => {
  const r = yard(), a = r.dropPickup('loot', 61, 100, { item: cell('far') }), b = r.dropPickup('loot', 60, 100, { item: cell('near') });
  r.updateInteract(0, {});
  assert.equal(r.interactRef, null); assert.equal(r.prompt.ref, b); assert.equal(r.prompt.mode, 'instant');
  const rows = labels(r); assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(v => [v.focused, v.label]), [[true, 'Power Cell'], [false, 'Power Cell']]);
  assert.equal(rows[0].x, 150); assert.ok(Math.abs(rows[0].top - rows[1].top) >= 20);
  const promptBox = { left: 0, right: 500, top: rows[0].top, bottom: rows[0].top + 22 };
  const clear = groundLootLabels(r, scene, 500, 320, false, s => s.length * 7, () => [promptBox]);
  assert.equal(clear.length, 2); assert.ok(clear.every(v => v.top + 22 < promptBox.top || v.top > promptBox.bottom));
  assert.equal(labels(r, true)[0].label, 'Power Cell');
  r.updateInteract(0, { interact: true });
  assert.ok(r.player.inv.includes(b.item) && !r.player.inv.includes(a.item));
  assert.deepEqual(labels(r).map(v => v.label), ['Power Cell']);
  r.updateInteract(2, { interact: true });
  assert.equal(r.prompt.ref, a); assert.equal(labels(r)[0].focused, true); assert.equal(labels(r)[0].label, 'Power Cell');
  assert.ok(!r.player.inv.includes(a.item));
  r.updateInteract(0, {}); r.updateInteract(0, { interact: true });
  assert.equal(labels(r).length, 0);
});

test('a blocked swap identifies the pack but never offers E; a take that fits wins even from farther away', () => {
  const r = yard(), k = r.dropPickup('pack', 60, 100, { item: packItem(r.rLoot, 'patrol') });
  r.updateInteract(1, { interact: true });
  const row = labels(r)[0]; assert.ok(row.focused); assert.equal(row.label, 'Stays here  ·  Patrol Pack · 144 cells');
  r.dropPickup('core', 61, 100); r.updateInteract(0, {});
  assert.deepEqual(labels(r).map(v => [v.focused, v.label]), [[true, 'Boss Core'], [false, 'Patrol Pack · 144 cells']]);
  r.tier = 2; r.updateInteract(0, {});
  assert.equal(labels(r)[0].label, 'Patrol Pack · 144 cells');
  r.updateInteract(0, { interact: true }); assert.equal(r.player.pack.uid, k.item.uid);
  assert.ok(!labels(r).some(v => v.label.includes('Patrol Pack')));
});

test('a spilling pack stays focused through the preview and only swaps on a second press', () => {
  const r = yard(), p = r.player, issue = p.pack;
  fillCargo(r, i => cell('stored-' + i));
  p.pack = packItem(r.rLoot, 'patrol');
  const extra = cell('extra'); assert.ok(r.addInv(extra));
  const k = r.dropPickup('pack', p.x, p.z, { item: issue });
  r.updateInteract(0, {});
  assert.equal(labels(r)[0].label, 'Issue Field Pack · 64 cells');
  r.updateInteract(0, { interact: true }); // Preview; keeping E down cannot confirm it.
  r.updateInteract(2, { interact: true });
  assert.equal(r.prompt.ref, k); assert.equal(r.interactRef, null);
  assert.equal(p.pack.pack, 'patrol'); assert.ok(p.inv.includes(extra));
  assert.equal(labels(r, true)[0].label, 'Confirm spill  ·  Issue Field Pack · 64 cells');
  r.updateInteract(0, {}); r.updateInteract(0, { interact: true });
  assert.equal(p.pack.uid, issue.uid); assert.ok(r.pickups.some(drop => drop.item === extra));
  assert.ok(!labels(r).some(row => row.focused));
});

test('the pile shows only public names and catalogue colours, including passive pickups; XP gets no plate', () => {
  const r = yard(), gear = rollGear(r.rLoot, { rarity: 2 }), kit = medItem('trauma'), drone = droneCase(r.rLoot);
  r.dropPickup('med', 60, 100, { item: kit }); r.dropCase({x:60,z:100},1,1,'nest:2');
  r.dropXp(60, 100, 1); r.dropPickup('loot', 60, 100, { item: drone }); r.dropPickup('gear', 60, 100, { item: gear });
  const rows = labels(r); assert.equal(rows.length, 4); assert.ok(rows.every(v => !v.focused));
  assert.deepEqual(rows.map(v => [v.label, v.colour]), [
    ['Trauma Medkit', itemColour(kit)], ['Enhanced Accessory Case', RARITY[1].css], ['Sealed Drone Case', itemColour(drone)],
    [`Sealed Rare equipment · Item Power ${gear.ilvl}`, itemColour(gear)],
  ]);
  assert.equal(new Set(rows.map(v => v.top)).size, rows.length);
});

test('skip other levels, obstructed, distant and off-camera drops without hiding a visible target in a pile', () => {
  const r = yard(); r.world.hasHeight = true;
  const drop = (name, x, z = 100) => r.dropPickup('loot', x, z, { item: { ...cell(name), name } });
  drop('Upstairs', 61).fy = r.bodyY(r.player) + 4;
  drop('Distant', 73); drop('Obstructed', 65); r.world.fillRect(63, 99, 64, 102, 1);
  drop('Offscreen', 50); drop('Behind camera', 60, 98);
  const camera = { toScreen(x, y, z, ...args) { return z >= 99 && scene.toScreen(x, y, z, ...args); } };
  const visible = () => groundLootLabels(r, camera, 500, 320, false, s => s.length * 7);
  assert.deepEqual(visible(), []);
  for (let i = 0; i < 16; i++) drop('Neighbour', 61);
  drop('Target', 60); r.updateInteract(0, {});
  const rows = visible();
  assert.equal(rows[0].focused, true); assert.equal(rows[0].label, 'Target'); assert.ok(rows.length > 1 && rows.length < 17);
  assert.ok(rows.slice(1).every(v => v.label === 'Neighbour'));
});

test('a searched container wins E without highlighting a nearby floor copy', () => {
  const r = yard(), { x, z } = r.player;
  const c = { id: 'nearby', kind: 'crate', x, z };
  r.world.blocks[r.world.blockIndex(x, z)].containers.push(c);
  const stored = cell('stored'); r.cont[c.id] = { opened: true, items: [stored] };
  const floor = r.dropPickup('loot', x + 1, z, { item: cell('floor') });
  r.updateInteract(0, {});
  assert.equal(r.prompt.type, 'take'); assert.equal(r.prompt.ref, r.cont[c.id]);
  assert.deepEqual(labels(r).map(v => v.label), ['Power Cell']);
  r.updateInteract(0, { interact: true });
  assert.ok(r.player.inv.includes(stored)); assert.ok(r.pickups.includes(floor));
});

test('a fourteen-piece pack spill shows the count in play and preserves every name in the accessible confirmation', () => {
  const r=yard(), p=r.player, issue=p.pack, {paint,elements}=operationFixture();
  fillCargo(r,i=>cell('inside'+i)); p.pack=packItem(r.rLoot,'patrol');
  const names=Array.from({length:14},(_,i)=>`Courier sample ${String(i+1).padStart(2,'0')}`);
  for (const name of names) assert.ok(r.addInv({...cell(name),name}));
  r.dropPickup('pack',p.x,p.z,{item:issue}); r.updateInteract(0,{});
  assert.equal(r.prompt.spillCount,14); assert.match(paint(r).promptText.text,/Leave here: 14$/);
  r.updateInteract(0,{interact:true}); r.updateInteract(0,{});
  assert.equal(paint(r).promptText.text,'Confirm spill · Leave here: 14');
  const text=elements.promptText; assert.equal(text.title,text['aria-label']);
  for (const name of names) assert.ok(text.title.includes(name),name);
  assert.match(text.title,/144 → 64 cells/); assert.equal(p.pack.pack,'patrol');
});
