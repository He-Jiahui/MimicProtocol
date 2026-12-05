import test from 'node:test';
import assert from 'node:assert/strict';
import { fillCargo } from './pack-fixture.js';
import { generateWorld, reachNear } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { Rng } from '../src/core/rng.js';
import { CONTAINER_KINDS, containerPrompt, searchNoise } from '../src/sim/containers.js';
import { rollGear, packItem, publicView } from '../src/sim/loot.js';
import { applyRaidResult, newProfile, loadProfile, saveProfile } from '../src/sim/profile.js';
import { BagScreen, bagHtml } from '../src/ui/bag.js';
import { icon, itemArt } from '../src/ui/icons.js';
import { itemColour } from '../src/sim/items.js';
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
  assert.ok(receipt.includes(icon(itemArt(item))) && receipt.includes(itemColour(item)));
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

test('grid cargo swaps atomically, keeps its identity and follows extraction and loss rules', () => {
  for (const ending of ['extracted', 'dead']) {
    const r = raid(12, { drone: 'courier' }), p = r.player;
    const weapon = parcel(), sample = r.resource('sample');
    for (const it of [weapon, small('a'), small('b'), small('c'), sample]) assert.ok(r.addInv(it));
    assert.deepEqual(weapon.at, { x: 0, y: 0, r: 0 }); assert.ok(sample.at);
    const kg = p.kg;
    assert.ok(r.bagSwap(sample.uid, 'a')); assert.equal(p.kg, kg);
    fillCargo(r, i => small('filler' + i));
    const before = structuredClone(p.inv); assert.ok(!r.bagSwap(weapon.uid, sample.uid));
    assert.ok(!r.addInv(small('blocked'))); assert.deepEqual(p.inv, before);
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

test('pack downsizing leaves only unplaced backpack cargo on the ground; med pockets survive', () => {
  const r = raid(10, { tier: 3 }), p = r.player, pockets = p.pockets.slice(), big = packItem(new Rng(3), 'ranger');
  r.swapPack(r.dropPickup('pack', p.x, p.z, { item: big }));
  const issue = r.pickups.find((k) => k.item?.starter);
  const kept = issue.item.w * issue.item.h, total = kept + 12;
  for (let i = 0; i < total; i++) assert.ok(r.addInv(small('cell' + i)));
  assert.equal(r.swapPlan(issue.item).left.length, 12);
  assert.ok(!r.bagTake('f' + issue.id, issue.item.uid));
  assert.ok(!r.swapPack(issue, 'change'));
  assert.match(t(r.swapOffer(issue).label), /Confirm spill.*Leave here: Power Cell/);
  assert.ok(r.swapPack(issue, 'confirm'));
  assert.deepEqual(p.pockets, pockets); assert.equal(p.inv.length, kept);
  const left = r.pickups.filter((k) => k.kind === 'loot'); assert.equal(left.length, 12);
  assert.equal(new Set([...left.map((k) => k.item), ...p.inv]).size, total); assert.ok(!r.bagTake('f' + left[0].id, left[0].item.uid));
});

test('a full kitbox leaves its medkit inside; freeing a bag cell accepts the same kit', () => {
  const r = raid(), p = r.player, c = world.containers.find((c) => c.kind === 'clinic'); stand(r, c);
  while (p.medkits < p.pockets.length) assert.ok(r.stowMedkit());
  fillCargo(r, i => small('cell' + i));
  const st = r.cont[c.id]; r.openContainer(c, st); const med = st.items.find((i) => i.kind === 'med');
  assert.ok(med); const ref = 'c' + c.id; assert.ok(!r.bagTake(ref, med.uid));
  assert.match(bagHtml(r), /No fit · stays in container/); assert.ok(st.items.includes(med));
  r.bagDrop('cell0'); assert.ok(r.bagTake(ref, med.uid)); assert.ok(p.inv.includes(med) && med.at); assert.ok(!r.bagTake(ref, med.uid));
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
    for (const key of ['High-value find', 'No fit · stays in container', 'MEDKIT POCKETS', 'RAID BACKPACK', 'Banked on extraction']) assert.notEqual(t(key), key);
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

test('container preview and take agree when an earlier incoming piece and scattered cargo must move', () => {
  const r = raid(), p = r.player, c = world.containers.find(c => c.kind === 'clinic'); stand(r, c);
  // Six isolated holes; a single can enter directly but the following parcel cannot.
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    if (x % 2 === 0 && y % 2 === 0 && y * 8 + x <= 18) continue;
    assert.ok(r.addInv(small(`cell-${x}-${y}`), { x, y, r: 0 }));
  }
  const chip = { ...small('chip'), value: 10000 }, box = parcel(), spare = r.medkit(), extra = { ...box, uid: 'second-parcel' };
  const st = r.cont[c.id]; st.opened = true; st.items = [chip, box, extra, spare];
  const before = structuredClone(p.inv), P = r.takePlan(st.items);
  assert.deepEqual(P.fit.map(e => e.item), [chip, box, spare]); assert.deepEqual(p.inv, before);
  assert.ok(P.moves.length); assert.ok(st.items.every(it => !it.at));
  const kg = p.kg; r.take(st.items);
  assert.deepEqual(st.items, [extra]); assert.equal(p.kg, Math.round((kg + P.kg) * 100) / 100);
  for (const { item, at } of [...P.moves, ...P.fit]) assert.deepEqual(item.at, at);
  assert.equal(p.pockets[2], spare);
  assert.equal(new Set(p.inv).size, before.length + 2);
  const full = structuredClone(p.inv); assert.equal(r.bagTake('c' + c.id, extra.uid), false);
  assert.deepEqual(p.inv, full); assert.deepEqual(st.items, [extra]); assert.match(bagHtml(r), /No fit · stays in container/);
});

test('Auto-sort compacts scattered pieces without changing cargo, pockets, weight or value', () => {
  const r = raid(), p = r.player, bar = { ...small('long'), name: 'Sensor Array' }, cell = small('cell');
  assert.ok(r.addInv(bar, { x: 7, y: 5, r: 0 })); assert.ok(r.addInv(cell));
  assert.deepEqual(bar.at, { x: 7, y: 5, r: 0 }, 'an ordinary pickup preserves a manual layout');
  const kg = p.kg, value = r.carryValue(), pockets = p.pockets.slice();
  assert.match(bagHtml(r), /data-bag="sort"[^>]*>Auto-sort/); assert.doesNotMatch(bagHtml(r), /CARGO QUICK BAR|data-quick/);
  BagScreen.prototype.action.call({ raid: r, render() {} }, 'sort');
  assert.equal(bar.at.y, 0); assert.equal(bar.at.r, 1); assert.equal(cell.at.y, 0);
  assert.deepEqual([p.kg, r.carryValue(), p.pockets], [kg, value, pockets]);
  assert.equal(p.inv[0], bar); assert.equal(p.inv[1], cell);
  const sorted = structuredClone(p.inv); r.bagSort(); assert.deepEqual(p.inv, sorted);
});

test('only a carried medkit exposes empty pocket destinations to the keyboard and pad', () => {
  const r = raid(), kit = r.player.pockets.find(Boolean), slot = r.player.pockets.indexOf(null);
  assert.ok(slot >= 0 && kit);
  const carried = { uid: kit.uid, src: 'pocket' };
  assert.doesNotMatch(bagHtml(r), /<button[^>]*data-target/);
  assert.match(bagHtml(r, carried), new RegExp(`<button[^>]+data-pocket="${slot}"[^>]+aria-label="Med pocket ${slot + 1}"`));
  assert.ok(r.bagPocket(kit.uid,slot));
  assert.equal(r.player.pockets[slot].uid,kit.uid);
});

test('phone bag remembers an explicit tab in one raid; a badge opens Rig and a new raid starts fresh', () => {
  const s = Object.create(BagScreen.prototype), first = raid();
  s.hud = { raid: first };
  s.beginPhoneVisit(false, false); assert.equal(s.tab, 'pack'); assert.equal(s.firstHint, true);
  s.tab = 'nearby'; s.beginPhoneVisit(false, false); assert.equal(s.tab, 'nearby'); assert.equal(s.firstHint, false);
  s.beginPhoneVisit(false, true); assert.equal(s.tab, 'rig');
  s.hud.raid = raid(); s.beginPhoneVisit(true, false); assert.equal(s.tab, 'rig'); assert.equal(s.firstHint, true);
});

test('a stationary drag at a frame corner advances both axes by six viewport pixels per frame', async () => {
  const { edgePan } = await import('../src/ui/bag.js');
  const rect = {left:20,top:40,right:220,bottom:140};
  assert.deepEqual(edgePan(rect, 43, 139), [-6,6]);
  assert.deepEqual(edgePan(rect, 44, 116), [0,0]);
  assert.deepEqual(edgePan(rect, 219, 41), [6,-6]);
  assert.deepEqual(edgePan(rect, 221, 41), [0,0]);
});

test('Back gives a held Nearby piece priority over the tab, then releases the sheet on its home tab', () => {
  for (const twoPane of [false,true]) {
    const s = Object.assign(Object.create(BagScreen.prototype), {phone:true,twoPane,tab:'nearby',sel:{uid:'floor'},switchTab(tab){ this.tab = tab; }});
    assert.equal(s.backTab(),false); assert.equal(s.tab,'nearby');
    s.sel = null; assert.equal(s.backTab(),true); assert.equal(s.tab,twoPane ? 'rig' : 'pack');
    assert.equal(s.backTab(),false);
  }
});

test('both banks of a sixteen-pocket belt retain their actual placement indices', () => {
  const r = raid(), kit = r.player.pockets.find(Boolean);
  r.player.pockets.push(...Array(16-r.player.pockets.length).fill(null));
  for (const page of [0,1]) {
    const html = bagHtml(r,{uid:kit.uid,src:'pocket'},'',{},null,'',{phone:true,pocketPage:page});
    assert.deepEqual([...html.matchAll(/data-pocket="(\d+)"/g)].map(m=>+m[1]),Array.from({length:8},(_,i)=>8*page+i));
    assert.match(html,/data-bag="pockets"/);
  }
});
