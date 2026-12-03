// The Command Hub as a place (sim/hubworld.js): a hall the operator walks, six staffed
// stations and the deployment lift, and one plain panel a station. Rendered into a stub DOM
// and driven through the same handlers a click reaches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { STATION_IDS, HUB } from '../src/sim/hubworld.js';
import * as P from '../src/sim/profile.js';
import { liftLabel } from '../src/ui/loadout.js';
import { t } from '../src/i18n/index.js';
import { icon } from '../src/ui/icons.js';
import { medItem, stashAdd } from '../src/sim/items.js';
import { sealedView, slotBaseValue } from '../src/sim/loot.js';
import { RARITY } from '../src/sim/data.js';

const el = { innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document ??= { getElementById: () => el, querySelectorAll: () => [] };
const { showStation, showDebrief, closeStation, nextStation, hubBar } = await import('../src/ui/hub.js');
const text = () => el.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const acts = () => [...el.innerHTML.matchAll(/data-act="([a-z]+)"/gi)].map((m) => m[1]);
const click = (act, extra = {}) => { const target = { dataset: { act, ...extra }, disabled: false, closest: () => target }; el.onclick({ target }); };

const hub = generateWorld(20261125, { hub: true }), DT = 1 / 60;
const idle = { mx: 0, mz: 0, aimX: 50, aimZ: 40, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };

test('hub: a walled hall with six staffed stations and a lift, nothing hostile in it', () => {
  const st = hub.pois.filter((p) => p.type === 'station');
  assert.deepEqual(st.map((p) => p.station).sort(), [...STATION_IDS].sort());
  assert.equal(hub.pois.filter((p) => p.type === 'deploy').length, 1);
  assert.equal(hub.containers.length, 0, 'nothing to search');
  for (const p of st) {
    assert.ok(hub.isFree(p.x, p.z), `${p.station}: the operator's mark is open floor`);
    assert.ok(Math.hypot(p.x - p.nx, p.z - p.nz) > 2 && Math.hypot(p.x - p.nx, p.z - p.nz) < 3.2, `${p.station}: staff stand across a counter`);
    assert.ok(p.x > HUB.X0 && p.x < HUB.X1 && p.z > HUB.Z0 && p.z < HUB.Z1);
  }
  const raid = new Raid({ world: hub, seed: 1, mode: 'hub' });
  for (let i = 0; i < 600; i++) stepRaid(raid, DT, idle);
  assert.equal(raid.enemies.length, 0);
  assert.equal(raid.contracts.length, 0);
  assert.equal(raid.jobs.list.length, 0);
});

test('hub: every station and the lift is walked to from the middle of the hall and answers the interact key', () => {
  const raid = new Raid({ world: hub, seed: 1, mode: 'hub' }), p = raid.player;
  for (const q of hub.pois) {
    p.x = 50; p.z = 52;          // the ring in the middle bay: a clear line to every mark
    let t = 0;
    for (; t < 20; t += DT) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 0.6) break; stepRaid(raid, DT, { ...idle, mx: (q.x - p.x) / d, mz: (q.z - p.z) / d }); }
    assert.ok(t < 12, `${q.station || q.type} reached in ${t.toFixed(1)} s`);
    raid.events.length = 0;
    let got = null;
    for (let i = 0; i < 150 && !got; i++) { stepRaid(raid, DT, { ...idle, interact: true }); got = raid.events.find((e) => e.t === 'station' || e.t === 'deploy'); raid.events.length = 0; }
    assert.ok(got, `${q.station || q.type} answers`);
    if (q.type === 'station') assert.equal(got.id, q.station); else assert.equal(got.t, 'deploy');
    for (let i = 0; i < 5; i++) stepRaid(raid, DT, idle);
  }
});

test('hub: the lift responds to a fresh operator on the first press', () => {
  const fresh = P.newProfile(), raid = new Raid({ world: hub, seed: 1, mode: 'hub' });
  const gate = hub.pois.find(q => q.type === 'deploy');
  Object.assign(raid.player, { x: gate.x, z: gate.z });
  raid.deployLabel = liftLabel(fresh);
  stepRaid(raid, DT, idle);
  assert.match(t(raid.prompt.label), /Deploy: Meridian South Sector/);
  stepRaid(raid, DT, { ...idle, interact: true });
  assert.equal(raid.events.filter(e => e.t === 'deploy').length, 1);
  assert.equal(nextStation(fresh), null);
});

function setup({ training = true } = {}) {
  const p = P.newProfile();
  if (training) P.startHubTraining(p);
  P.syncHubTutorial(p);
  const game = { profile: p, hud: { tips: {} }, audio: { play() {} }, saved: 0, save() { this.saved++; return true; }, changed: 0, onHubChange() { this.changed++; } };
  return { p, game };
}

test('station panels: each offers its own verbs and names the station that owns the others', () => {
  const { p, game } = setup();
  const sealed = p.stash.find((i) => i.kind === 'gear' && i.unid), loot = p.stash.find((i) => i.kind === 'loot');
  assert.ok(sealed && loot, 'the first visit brings two cases and a sealed piece');
  // The Lab lists what is sealed and only processes.
  showStation(game, 'lab');
  assert.ok(el.innerHTML.includes(`data-uid="${sealed.uid}"`) && !el.innerHTML.includes(`data-uid="${loot.uid}"`));
  click('select', { uid: sealed.uid });
  assert.ok(acts().includes('process') && !acts().includes('sell') && !acts().includes('equip'));
  // The Quartermaster lists everything and buys; a sealed piece is sold sealed, not opened.
  showStation(game, 'quartermaster');
  assert.ok(el.innerHTML.includes(`data-uid="${loot.uid}"`) && el.innerHTML.includes(`data-uid="${sealed.uid}"`));
  click('select', { uid: sealed.uid });
  assert.ok(acts().includes('sell') && !acts().includes('process'));
  assert.ok(text().includes('The Containment Lab processes sealed pieces.'));
  // The Armory lists identified gear only, and wears, enhances, rerolls and repairs.
  showStation(game, 'armory');
  assert.ok(!el.innerHTML.includes(`data-uid="${sealed.uid}"`) && text().includes('Nothing identified on the shelf'));
  click('select', { uid: p.equipped.weapon.uid });
  assert.ok(acts().includes('enhance') && !acts().includes('sell') && !acts().includes('process'));
});

test('a plain workshop finish restores [300, 2, 0] after every lesson while the Lift stays open', () => {
  const { p, game } = setup();
  assert.equal(nextStation(p), 'quartermaster');
  assert.ok(hubBar(game).includes('Quartermaster: sell the 2 Sealed Data Cases'));
  showStation(game, 'quartermaster');
  assert.ok(el.innerHTML.includes('stationBox guide'), 'the station the checklist points to is marked');
  for (const it of p.stash.filter((i) => i.kind === 'loot')) click('sell', { uid: it.uid });
  assert.equal(nextStation(p), 'lab');
  showStation(game, 'lab');
  const sealed = p.stash.find((i) => i.unid);
  click('process', { uid: sealed.uid });
  assert.ok(text().includes('Identified. The Armory will fit it'), 'the Lab shows what the piece turned out to be');
  assert.equal(nextStation(p), 'armory');
  showStation(game, 'armory');
  click('equip', { uid: sealed.uid });
  click('enhance', { uid: sealed.uid });
  click('reroll', { uid: sealed.uid, i: '0' });
  assert.equal(nextStation(p), 'barracks');
  showStation(game, 'barracks');
  click('class', { id: 'summoner' });
  assert.equal(p.classId, 'summoner');
  // The tier is the lift's own first step: the lift opens before it, the console never asks for it.
  assert.equal(nextStation(p), 'elevator');
  assert.ok(P.hubTutorialActive(p));
  assert.ok(hubBar(game).includes('Deployment Lift: select a Threat Tier'));
  showStation(game, 'dispatch');
  assert.ok(!acts().includes('tier') && !acts().includes('deploy'), 'the Threat Console picks no tier and sends no lift');
  game.liftTab = 'route'; showStation(game, 'elevator');
  assert.ok(el.innerHTML.includes('stationBox guide'), 'the lift is where the checklist points');
  click('liftTab', { id: 'summary' });
  assert.match(el.innerHTML, /data-act="deploy">DEPLOY</, 'tier confirmation is an optional rehearsal');
  assert.ok(!el.innerHTML.includes('data-miss="tier"'));
  click('liftTab', { id: 'route' });
  click('mode', { id: 'mainline' });
  assert.deepEqual([...el.innerHTML.matchAll(/data-act="tier" data-id="(\d)"/g)].map(m => m[1]), ['1']);
  click('tier', { id: '1' });
  assert.ok(!P.hubTutorialActive(p) && nextStation(p) === null);
  assert.deepEqual([p.cash, p.samples, p.cores], [300, 2, 0]);
  assert.match(el.innerHTML, /<div class="note">Training finished\. Cash 300 · Samples 2<\/div>/);
  click('liftTab', { id: 'summary' });
  assert.ok(!/data-act="deploy" disabled/.test(el.innerHTML) && !el.innerHTML.includes('data-miss="tier"'));
  assert.ok(hubBar(game).includes('Deployment Lift'));
  // Leaving a panel tells the hall, so the figure and the strip follow the profile.
  click('leave');
  assert.equal(game.hubPanel, null);
  assert.ok(game.changed > 0);
  closeStation(game);
});

test('station panels: Relay keeps the record and the profile controls', () => {
  const { p, game } = setup();
  showStation(game, 'liaison');
  assert.ok(text().includes('FIRST VISIT') && text().includes('Armory: reroll one affix'));
  assert.ok(acts().includes('accept'), 'the contract board stays open beside the checklist');
  p.tutorial.done = true;
  showStation(game, 'liaison');
  assert.ok(text().includes('OPERATIONS') && text().includes('SECTOR INTEL') && text().includes('Extractions'));
  assert.ok(acts().includes('settings') && acts().includes('reset'));
});

test('Relay gives the snapshot terms in every checklist state and keeps the legacy terms without a snapshot', () => {
  const { game, p } = setup();
  const terms = 'Leave or deploy to restore your original kit and funds. Finishing keeps fitted training gear and returns the funds you brought in. Training sales expire. If you finish, sales of your own items are kept.';
  const legacy = 'Training credit ends when you leave training or deploy.';
  const flags = ['processed', 'equipped', 'enhanced', 'rerolled', 'classPicked', 'tierPicked'];
  for (let mask = 0; mask < 2 ** flags.length; mask++) {
    flags.forEach((key, i) => { p.tutorial[key] = !!(mask & (1 << i)); });
    for (const sold of [0, 1, 2]) {
      p.tutorial.sold = sold;
      showStation(game, 'liaison');
      assert.ok(text().includes(terms));
      assert.ok(!text().includes(legacy) && !text().includes('reset to zero'));
    }
  }
  delete p.tutorial.workshopEntry;
  showStation(game, 'liaison');
  assert.ok(text().includes(legacy) && !text().includes(terms) && !acts().includes('accept'));
  showStation(game, 'barracks'); click('class', { id: 'blade' });
  assert.deepEqual([p.cash, p.samples, p.cores], [0, 0, 0]);
  assert.doesNotMatch(text(), /Training finished/);
});

test('the last workshop action shows one receipt matching the reloaded profile', () => {
  const { game, p } = setup({ training: false });
  p.cash = 245; p.samples = 7; p.cores = 3;
  const rows = new Map(), disk = { getItem: k => rows.get(k), setItem: (k, v) => rows.set(k, v), removeItem: k => rows.delete(k) };
  game.save = () => { P.saveProfile(disk, p); return true; };
  showStation(game, 'liaison'); click('startTraining');
  Object.assign(p.tutorial, { processed: true, equipped: true, enhanced: true, rerolled: true, classPicked: true, tierPicked: true });
  showStation(game, 'quartermaster');
  const cases = p.stash.filter(it => it.tutorial && it.kind === 'loot');
  click('sell', { uid: cases[0].uid });
  assert.doesNotMatch(text(), /Training finished/);
  click('sell', { uid: cases[1].uid });
  const saved = P.loadProfile(disk);
  assert.deepEqual([saved.cash, saved.samples, saved.cores], [245, 7, 3]);
  assert.deepEqual([...el.innerHTML.matchAll(/<div class="note">([^<]*)<\/div>/g)].map(m => m[1]),
    [`Training finished. Cash ${saved.cash} · Samples ${saved.samples}`]);
  click('qmtab', { id: 'counter' }); assert.doesNotMatch(text(), /Training finished/);
  game.profile = saved; showStation(game, 'liaison'); assert.doesNotMatch(text(), /Training finished/);
});

test('a failed graduation write does not show a saved balance receipt', () => {
  const { game, p } = setup();
  Object.assign(p.tutorial, { sold: 2, processed: true, equipped: true, enhanced: true, rerolled: true, tierPicked: true });
  game.save = () => false;
  showStation(game, 'barracks'); click('class', { id: 'blade' });
  assert.match(text(), /profile could not be saved/);
  assert.doesNotMatch(text(), /Training finished\. Cash/);
});

for (const [board, shop] of [['liaison', 'quartermaster'], ['elevator', 'elevator']]) {
  test(`${board} contracts and ${shop} purchases require zero checklist steps`, () => {
    const { game, p } = setup({ training: false });
    showStation(game, 'liaison'); click('startTraining');
    game.liftTab = 'missions'; showStation(game, board);
    const offer = p.ops.board[0].id;
    assert.match(el.innerHTML, new RegExp(`data-act="accept" data-id="${offer}" (?!disabled)`));
    click('accept', { id: offer });
    assert.ok(P.hubTutorialActive(p) && p.ops.active.some(c => c.id === offer));
    game.liftTab = 'loadout'; showStation(game, shop);
    assert.ok(acts().includes('endTraining'));
    click('endTraining');
    assert.equal(game.hubPanel, shop);
    assert.match(el.innerHTML, /data-act="buymed" data-id="standard"\s*>/);
    click('buymed', { id: 'standard' });
    assert.equal(p.cash, 288); assert.equal(P.medStock(p).standard, 1);
    assert.ok(p.ops.active.some(c => c.id === offer));
    assert.ok(P.hubChecklist(p).every(step => !step.done));
    assert.doesNotMatch(text(), /Training finished/);
  });
}

test('the chapter debrief offers a direct exploration detour with no required return through the hall', () => {
  const { p, game } = setup({ training: false });
  p.chapter = { mode: 'mainline', step: 1, facts: { intel: ['well'] } };
  const before = structuredClone(p.chapter), launches = [];
  game.startRaid = options => launches.push(options);
  showDebrief(game, { mode: 'chapter', outcome: 'extracted', tier: 1, classId: p.classId, kept: 0 });
  assert.ok(acts().includes('hub') && acts().includes('explore'));
  click('explore'); assert.deepEqual(launches, [{ explore: true }]);
  assert.deepEqual(p.chapter, before, 'the debrief leaves changing mode to a successful launch');
});

test('debrief shows a completed Operation and its reward alongside partial work lost at curfew', () => {
  const { p, game } = setup();
  const raid = new Raid({ world: generateWorld(21), seed: 1 });
  raid.finish('curfew');
  const d = P.applyRaidResult(p, { ...raid.result, orders: p.ops.active.map(c => ({
    id: c.id, tried: c.type === 'survey' ? c.need : 1, gained: c.type === 'survey' ? c.need : 0,
  })) });
  showDebrief(game, d);
  assert.match(text(), /Operation: Survey Old Town\s+done .*250/);
  assert.match(text(), /Operation: Power for the Reliquary gate\s+Partial progress lost: 0\/3 banked/);
});

test('station panels: Relay\'s board shows what is held and offered; accept and abandon work from it', () => {
  const { p, game } = setup();
  p.tutorial.done = true;
  showStation(game, 'liaison');
  let s = text();
  assert.ok(s.includes('Survey Old Town') && s.includes('Power for the Reliquary gate') && s.includes('pinned by Command'));
  assert.ok(!s.includes('[object') && s.includes('powers the Reliquary gate'), 'rewards are spelled out');
  assert.ok(s.includes('Finished contracts pay even if you die. Extract to keep partial progress.'));
  assert.ok(s.includes('Reliquary gate dark') && s.includes('Sectors secured 0/5'));
  assert.equal((el.innerHTML.match(/data-act="accept"/g) || []).length, 5);
  assert.equal((el.innerHTML.match(/data-act="abandon"/g) || []).length, 1, 'the pinned contract cannot be abandoned');
  const offer = p.ops.board[0];
  click('accept', { id: offer.id });
  assert.ok(p.ops.active.some((c) => c.id === offer.id));
  assert.equal(game.saved, 1);
  click('abandon', { id: offer.id });
  assert.ok(!p.ops.active.some((c) => c.id === offer.id));
  showStation(game, 'elevator'); click('mode', { id: 'mainline' });
  assert.doesNotMatch(hubBar(game), /Power for the Reliquary gate/, 'the hall does not direct the ward operator to a paid contract');
  // The exploration deployment offers the same active contract board as Relay.
  p.tutorial.districtBriefed = true;
  game.liftTab = 'summary'; showStation(game, 'elevator'); click('mode', { id: 'explore' });
  game.liftTab = 'missions'; showStation(game, 'elevator');
  s = text();
  assert.ok(s.includes('OPERATIONS') && s.includes('Old Town Unknown') && s.includes('inner seal still needs fittings'));
  assert.ok(acts().includes('accept') && acts().includes('abandon'));
  const take = p.ops.board[0].id; click('accept', { id: take }); assert.ok(p.ops.active.some((c) => c.id === take));
  assert.ok(hubBar(game).includes('Power for the Reliquary gate · 0/3'), 'the hall\'s strip names the pinned contract');
  assert.ok(!text().includes('[object'));
});

test('Quartermaster: right-click and the counter show a cancellable offer and pay only its current price', () => {
  const { p, game } = setup(), gear = p.stash.find((it) => it.kind === 'gear');
  p.tutorial.done = true;
  const cash = p.cash, dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const item = {}, price = {}, title = {};
  const nodes = { '.saleOffer': dialog, '#offerTitle': title, '#offerItem': item, '#offerPower': {}, '#offerPrice': price };
  el.querySelector = (selector) => nodes[selector];
  try {
    showStation(game, 'quartermaster');
    el.oncontextmenu({ target: { closest: () => ({ dataset: { uid: gear.uid } }) }, preventDefault() {} });
    assert.ok(dialog.open && /unidentified/.test(title.textContent));
    assert.equal(price.textContent, `Unappraised price: ${P.salePrice(gear)} Cash`);
    assert.ok(!item.textContent.includes(gear.name), 'the offer cannot disclose the hidden name');
    click('cancelOffer');
    assert.ok(!dialog.open && p.stash.includes(gear) && p.cash === cash);
    click('sell', { uid: gear.uid });
    assert.ok(P.processItem(p, gear.uid).ok);
    click('acceptOffer');
    assert.ok(!dialog.open && p.stash.includes(gear) && p.cash === cash);
    assert.ok(text().includes('The offer changed.'));
    const appraised = P.salePrice(gear);
    click('sell', { uid: gear.uid });
    assert.ok(dialog.open && title.textContent === 'Sell identified gear?');
    assert.equal(price.textContent, `Appraised price: ${appraised} Cash`);
    click('acceptOffer');
    assert.ok(!p.stash.includes(gear) && p.cash === cash + appraised);
  } finally { delete el.querySelector; }
});

test('Armory: identified gear without a current slot stays inspectable and sellable', () => {
  const { p, game } = setup();
  const rig = { ...p.equipped.head, uid: 'old-rig', slot: 'rig', name: 'Old Rig', starter: false };
  const view = sealedView({ ...rig, uid: 'public-view' });
  p.stash.push(view, rig);
  assert.ok(P.processItem(p, view.uid).ok);
  showStation(game, 'armory');
  for (const it of [view, rig]) {
    assert.ok(el.innerHTML.includes(`data-tip="it-${it.uid}"`));
    assert.equal(slotBaseValue(it), null);
    const tip = game.hud.tips[`it-${it.uid}`];
    assert.match(tip, /Unknown equipment slot/);
    assert.doesNotMatch(tip, /tipBase|If worn instead of|undefined|NaN/);
    click('select', { uid: it.uid });
    assert.ok(!acts().includes('equip') && !acts().includes('enhance'));
    assert.equal(P.equipItem(p, it.uid).ok, false, 'quick equip cannot move it off the shelf');
  }
  showStation(game, 'quartermaster');
  click('select', { uid: view.uid });
  assert.ok(acts().includes('sell'));
  const before = p.cash, price = P.salePrice(view);
  assert.ok(price > 0 && P.sellItem(p, view.uid).ok);
  assert.equal(p.cash, before + price);
});

test('Armory: remove and refit a belt, updating live pockets and keeping an empty waist on reload', () => {
  const { p, game } = setup(), waist = p.equipped.waist;
  game.raid = new Raid({ world: hub, mode: 'hub', gear: P.profileStats(p) });
  assert.equal(game.raid.player.pockets.length, 8);
  showStation(game, 'armory');
  click('select', { uid: waist.uid });
  assert.ok(acts().includes('unbelt'));
  click('unbelt', { uid: waist.uid });
  assert.equal(game.raid.player.pockets.length, 4);
  assert.equal(p.equipped.waist, null);
  assert.ok(p.stash.includes(waist));
  assert.equal(P.loadProfile({ getItem: () => JSON.stringify(p) }).equipped.waist, null);
  click('equip', { uid: waist.uid });
  assert.equal(game.raid.player.pockets.length, 8);
  assert.equal(game.raid.player.medkits, 2);
  assert.ok(!p.stash.includes(waist));
});

test('Quartermaster: the stash stands on one side; the other side is tabs, COUNTER first, and Raid loadout is gone', () => {
  const { game, p } = setup(); p.tutorial.done = true;
  showStation(game, 'quartermaster');
  const html = el.innerHTML, s = text();
  assert.ok(/<h3>STASH<\/h3>/.test(html) && html.includes('shelfGrid'), 'the stash is the standing side');
  assert.ok(/class="tabs" role="tablist"/.test(html) && /data-act="qmtab" data-id="counter"[^>]*>COUNTER</.test(html), 'the other side is a tab strip with COUNTER');
  assert.ok(html.includes('class="small tab on"'), 'COUNTER is the open tab');
  assert.ok(!s.includes('Raid loadout') && !/<h3>COUNTER<\/h3>/.test(html), 'no third column');
  for (const act of ['pack', 'order', 'drone', 'deploy']) assert.ok(!acts().includes(act), `${act} is the Threat Console's`);
  click('qmtab', { id: 'counter' }); assert.equal(game.qmTab, 'counter');
  click('qmtab', { id: 'nowhere' }); assert.equal(game.qmTab, 'counter', 'an unknown tab falls back to the COUNTER');
  // A selected stash piece is inspected and sold under the shelf, never on the shop tab.
  const loot = p.stash.find((it) => it.kind === 'loot');
  click('select', { uid: loot.uid });
  assert.ok(/class="stashDetail"><div class="detail">/.test(el.innerHTML) && acts().includes('sell') && acts().includes('buymed'));
});

test('COUNTER: the Cash wares are for sale; Issue and Long-Range are listed but never sold', () => {
  const { game, p } = setup();
  showStation(game, 'quartermaster');
  const buttons = (act) => [...el.innerHTML.matchAll(new RegExp(`data-act="${act}" data-id="([a-z]+)"( disabled)?`, 'g'))].map((m) => [m[1], !m[2]]);
  // The checklist keeps the counter shut, even with training's unlimited Cash.
  assert.ok(acts().includes('endTraining') && text().includes('shop with your own Cash'));
  for (const act of ['buypack', 'buymed', 'buydrone']) assert.ok(buttons(act).length && buttons(act).every(([, on]) => !on), `${act} shut in training`);
  p.tutorial.done = true; p.cash = 1000;
  showStation(game, 'quartermaster');
  const s = text();
  for (const ware of ['Patrol Pack', 'Standard Medkit', 'Field Medkit', 'Trauma Medkit', 'Stabilizer Medkit', 'Courier Drone', 'Hauler Drone']) assert.ok(s.includes(ware), ware);
  for (const price of ['160¤', '12¤', '24¤', '45¤', '75¤', '120¤', '300¤']) assert.ok(s.includes(price), price);
  assert.ok(s.includes('Issue Field Pack') && s.includes('Free issue') && s.includes('Long-Range Pack') && s.includes('Find in Tier III and extract'));
  assert.deepEqual(buttons('buypack'), [['patrol', false]], 'only the Patrol has a price, and it waits for Tier II');
  assert.ok(s.includes('Unlock Tier II to buy'));
  assert.deepEqual(buttons('buymed').map(([id]) => id), ['standard', 'field', 'trauma', 'stabilizer']);
  assert.deepEqual(buttons('buydrone').map(([id]) => id), ['courier', 'hauler']);
  click('buypack', { id: 'patrol' }); assert.equal(p.cash, 1000, 'a locked pack is not sold');
  p.tierUnlocked = 2; showStation(game, 'quartermaster');
  assert.deepEqual(buttons('buypack'), [['patrol', true]]);
  click('buypack', { id: 'patrol' }); click('buymed', { id: 'trauma' }); click('buydrone', { id: 'courier' });
  assert.equal(p.cash, 1000 - 160 - 45 - 120);
  assert.equal(p.stash.filter((it) => it.kind === 'pack' && it.pack === 'patrol').length, 1);
  assert.deepEqual(p.bags, [null], 'buying a pack does not fit it'); assert.equal(p.bay, null, 'buying a drone does not fit it');
  assert.deepEqual(p.medOrder, [], 'a bought dose is not ordered');
  // Every purchase is one warehouse item: a pack, a medkit stack of its quality, a ready drone.
  assert.deepEqual(P.medStock(p), { trauma: 1 }); assert.deepEqual(p.stash.find((it) => it.kind === 'med'), { uid: 'med-trauma', kind: 'med', quality: 'trauma', name: 'Trauma Medkit', qty: 1 });
  assert.deepEqual(p.stash.filter((it) => it.kind === 'drone').map((it) => [it.drone, it.unid]), [['courier', false]]);
  click('buypack', { id: 'ranger' }); click('buypack', { id: 'issue' });
  assert.equal(p.cash, 675); assert.ok(!p.stash.some((it) => it.pack === 'ranger'));
});

test('the counter, the Armory, the lift and its walk-on prompt show the same loadout; leaving a panel keeps stock untouched', () => {
  const { game, p } = setup(); p.tutorial.done = true; p.tierUnlocked = 3; p.cash = 600;
  // Bought at the COUNTER, into the stash...
  showStation(game, 'quartermaster'); assert.ok(text().includes('even on extraction'));
  click('buypack', { id: 'patrol' }); const pk = p.stash.find((it) => it.kind === 'pack');
  assert.ok(pk && !p.bags[0]); click('buymed', { id: 'field' }); click('buymed', { id: 'field' });
  assert.equal(p.cash, 392); assert.deepEqual(p.medOrder, []); assert.equal(p.stash.filter((it) => it.kind === 'med').length, 1, 'doses of one quality stack');
  click('leave');
  // ...the lift's BACKPACK step orders doses for no Cash, fits the bag and shows what leaves.
  game.liftTab = 'loadout'; game.liftSub = 'pack'; showStation(game, 'elevator');
  assert.ok(acts().includes('order') && text().includes('BAG BAR'));
  assert.match(text(), /Issue Field Pack · 64 cells/); assert.match(text(), /RAID BACKPACK 0\/64 cells/); assert.match(text(), /MEDKIT POCKETS 2\/8/);
  click('order', { id: 'field', i: '1' }); click('order', { id: 'field', i: '1' });
  assert.match(text(), /MEDKIT POCKETS 4\/8/);
  click('select', { uid: pk.uid });
  assert.ok(el.innerHTML.includes(`data-act="equip" data-uid="${pk.uid}" disabled`), 'Tier I cannot take the Patrol');
  p.tutorial.districtBriefed = true;
  click('liftTab', { id: 'route' }); click('mode', { id: 'explore' }); click('tier', { id: '2' });
  click('liftTab', { id: 'loadout', i: 'pack' }); click('select', { uid: pk.uid }); click('equip', { uid: pk.uid });
  assert.equal(p.bags[0], pk); assert.ok(!p.stash.includes(pk));
  assert.equal(p.cash, 392); assert.match(text(), /Patrol Pack · 144 cells/); assert.ok(text().includes('2 issued + 2 Field paid = 4/8; 4 empty.'));
  assert.match(text(), /RAID BACKPACK 0\/144 cells/); assert.match(text(), /MEDKIT POCKETS 4\/8/);
  click('leave');
  // The Armory shows the same bag bar.
  showStation(game, 'armory'); assert.match(text(), /BAG/); assert.match(text(), /DRONE BAY/); assert.ok(el.innerHTML.includes(`data-uid="${pk.uid}"`)); click('leave');
  game.liftTab = 'route'; showStation(game, 'elevator');
  click('tier', { id: '1' }); assert.match(text(), /Tier I: Issue Field Pack\. Patrol stays in stash\./); assert.ok(p.stash.includes(pk) && !p.bags[0]);
  click('liftTab', { id: 'loadout', i: 'pack' }); assert.match(text(), /RAID BACKPACK 0\/64 cells/); click('leave');
  const r = new Raid({ world: hub, mode: 'hub' }), gate = hub.pois.find((q) => q.type === 'deploy');
  Object.assign(r.player, { x: gate.x, z: gate.z }); r.deployLabel = liftLabel(p);
  assert.match(t(r.findInteract().label), /Issue Field Pack · 64 cells · Medkits 4\/8 · Drone: none assigned/);
  assert.equal(P.medStock(p).field, 2); assert.equal(p.medOrder.length, 2);
});

test('Deployment Lift: a drone item is fitted in the bay from the DRONE step, bought there too; DEPLOY on the summary starts the raid', () => {
  const { game, p } = setup(); p.tutorial.done = true; p.tier = 1; p.tutorial.tierPicked = true; p.cash = 400;
  game.liftTab = 'loadout'; game.liftSub = 'drone'; showStation(game, 'elevator');
  assert.ok(text().includes('No insurance drone in stock. Buy one below.') && acts().includes('buydrone'));
  click('buydrone', { id: 'hauler' }); assert.equal(p.cash, 100); const d = p.stash.find((it) => it.kind === 'drone');
  assert.ok(d && el.innerHTML.includes(`data-uid="${d.uid}"`), 'the bought drone is a warehouse item, listed on the step');
  click('select', { uid: d.uid }); assert.ok(acts().includes('equip'));
  click('equip', { uid: d.uid }); assert.equal(P.deployedDrone(p), 'hauler'); assert.equal(p.bay, d);
  assert.match(text(), /Bay 2x3 · returns up to 400 Credits/);
  assert.match(liftLabel(p), /Drone: Hauler Drone/);
  click('select', { uid: d.uid }); click('unequip', { uid: d.uid });
  assert.equal(P.deployedDrone(p), null); assert.ok(p.stash.includes(d), 'removing keeps the drone in the warehouse');
  click('liftTab', { id: 'summary' }); assert.ok(text().includes('Uninsured') && !el.innerHTML.includes('data-miss="drone"'), 'insurance is optional');
  click('liftTab', { id: 'loadout', i: 'drone' }); click('equip', { uid: d.uid });
  click('liftTab', { id: 'summary' }); assert.ok(!el.innerHTML.includes('data-miss="drone"'));
  assert.ok(!/data-act="deploy" disabled/.test(el.innerHTML));
  let started = 0; game.startRaid = () => { started++; };
  click('deploy'); assert.equal(started, 1); assert.equal(game.hubPanel, null);
});

test('warehouse: medkits show their quality colour on the shelf; the Lab opens a drone case in place; medkits are not bought back', () => {
  const { game, p } = setup(); p.tutorial.done = true; p.cash = 400;
  for (const q of ['standard', 'field', 'trauma', 'stabilizer']) assert.ok(P.buyItem(p, 'med', q).ok);
  showStation(game, 'quartermaster');
  for (const [q, css] of [['standard', '#b9c4cf'], ['field', '#4de1ff'], ['trauma', '#6c8cff'], ['stabilizer', '#ffc23d']]) {
    assert.ok(new RegExp(`data-uid="med-${q}"[^>]*style="--rar:${css}"`).test(el.innerHTML), q);
  }
  click('select', { uid: 'med-trauma' }); assert.ok(!acts().includes('sell'), 'no resale of doses');
  assert.equal(P.sellItem(p, 'med-trauma').ok, false); assert.equal(P.medStock(p).trauma, 1);
  const kase = { uid: 'case1', kind: 'drone', drone: 'courier', unid: true, name: 'Sealed Drone Case', value: 48 }; p.stash.push(kase); p.samples = 1;
  showStation(game, 'lab'); click('process', { uid: 'case1' });
  assert.deepEqual([kase.unid, kase.name, p.stash.includes(kase)], [false, 'Courier Drone', true]);
  showStation(game, 'lab'); assert.ok(!el.innerHTML.includes('data-uid="case1"'), 'an opened drone leaves the Lab shelf');
  showStation(game, 'armory'); assert.ok(el.innerHTML.includes('data-uid="case1"'), 'and is fitted from the Armory shelf');
});

test('Deployment Lift: naming a district is optional, is chosen from map sheets with marks, shows on the prompt, and never repeats a bank', () => {
  const { game, p } = setup(); p.tutorial.done = true;
  showStation(game, 'elevator'); click('mode', { id: 'mainline' });
  assert.match(liftLabel(p), /^Spindle Ward · Tier I/);
  p.tutorial.districtBriefed = true;
  game.liftTab = 'summary'; showStation(game, 'elevator'); click('mode', {id:'explore'});
  game.liftTab = 'route'; showStation(game, 'elevator');
  assert.ok(acts().includes('leg') && acts().includes('tier') && acts().includes('class')); assert.match(text(), /DEPARTURE/);
  for (const name of ['Spindle Ward', 'Lintel Courts', 'Alder Spillbank', 'Sounding Basin', 'Clinker Yards']) assert.ok(text().includes(name.toUpperCase()), name);
  // Each pick is a drawn sheet, not a bare name: every district card carries its map.
  for (const id of ['city', 'homes', 'fringe', 'harbor', 'yards']) assert.ok(new RegExp(`data-act="leg" data-id="first" data-i="${id}"[^>]*><svg class="mapArt"[^>]*data-district="${id}"`).test(el.innerHTML), id);
  // Nothing named: the seeded draw, and the lift says only the sector.
  assert.deepEqual(p.itinerary, { first: null, far: null });
  assert.match(liftLabel(p), /^Meridian South Sector · Tier I · /);
  click('leg', { id: 'first', i: 'harbor' });
  assert.deepEqual(p.itinerary, { first: 'harbor', far: null }); assert.ok(game.saved > 0);
  assert.match(liftLabel(p), /^Sounding Basin · Tier I · /);
  // The departure sheet now draws Sounding Basin with its marks and named places.
  assert.ok(/<svg class="mapArt"[^>]*data-district="harbor" data-leg="first"/.test(el.innerHTML));
  for (const mark of ['mk-insert', 'mk-terminal', 'mk-extract', 'mk-crossing']) assert.ok(el.innerHTML.includes(mark), mark);
  for (const place of ['Gauge House', 'Lantern Apron', 'Seal Yard', 'Brine Locker', 'Keel Slip']) assert.ok(text().includes(place), place);
  click('leg', { id: 'far', i: 'harbor' });
  assert.equal(p.itinerary.far, null, 'the far bank cannot be the first district'); assert.match(text(), /must be a different district/);
  click('leg', { id: 'far', i: 'yards' });
  assert.match(liftLabel(p), /^Sounding Basin, then Clinker Yards · Tier I · /);
  click('liftTab', { id: 'summary' }); assert.match(text(), /DEPLOYMENT · Sounding Basin, then Clinker Yards/);
  click('liftTab', { id: 'route' });
  click('leg', { id: 'first', i: 'nowhere' }); assert.equal(p.itinerary.first, 'harbor', 'an unknown district is refused');
  // The walk-on lift reads the same preview.
  const r = new Raid({ world: hub, mode: 'hub' }), gate = hub.pois.find((q) => q.type === 'deploy');
  Object.assign(r.player, { x: gate.x, z: gate.z }); r.deployLabel = liftLabel(p);
  assert.match(t(r.findInteract().label), /^Deploy: Sounding Basin, then Clinker Yards · /);
  // The pick is kept with the profile; a record with a bad or repeated name loads as the draw.
  const saved = new Map(), storage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) };
  P.saveProfile(storage, p); assert.deepEqual(P.loadProfile(storage).itinerary, { first: 'harbor', far: 'yards' });
  P.saveProfile(storage, { ...p, itinerary: { first: 'city', far: 'city' } }); assert.deepEqual(P.loadProfile(storage).itinerary, { first: 'city', far: null });
  const old = { ...p }; delete old.itinerary; P.saveProfile(storage, old); assert.deepEqual(P.loadProfile(storage).itinerary, { first: null, far: null });
  // Back to the draw, one leg at a time.
  click('leg', { id: 'first', i: '' }); assert.match(liftLabel(p), /^Meridian South Sector, then Clinker Yards · /);
  click('leg', { id: 'far', i: '' }); assert.deepEqual(p.itinerary, { first: null, far: null });
  assert.match(liftLabel(p), /^Meridian South Sector · /);
  // The class is picked by its icon on the same step.
  click('class', { id: 'summoner' }); assert.equal(p.classId, 'summoner');
  assert.ok(/class="clsPick sel"[^>]*data-id="summoner"/.test(el.innerHTML));
});

// Item 8 (warehouse items, quality colours, cell labels, bag bar) and item 9 (picture icons,
// sealed pieces drawn as themselves) meet in the same shelf cell.
test('shelf cells: each item is its own picture on its quality plate, and keeps its label', () => {
  const { p, game } = setup();
  const cell = (uid) => el.innerHTML.match(new RegExp(`<button type="button" class="cell[^"]*" data-act="select" data-uid="${uid}"[\\s\\S]*?</button>`))?.[0];
  const sealed = p.stash.find((i) => i.kind === 'gear' && i.unid);
  stashAdd(p.stash, medItem('trauma', 3));
  const kase = { uid: 'case9', kind: 'drone', drone: 'hauler', unid: true, name: 'Sealed Drone Case', value: 120 }; p.stash.push(kase);
  showStation(game, 'quartermaster');
  const g = cell(sealed.uid), m = cell('med-trauma'), d = cell('case9');
  assert.ok(g && m && d, 'all three are on the shelf');
  // A sealed helmet is a helmet: its slot picture, a hazard corner and the Sealed label.
  assert.ok(g.includes(icon('slot_' + sealed.slot)) && / sealed"/.test(g) && g.includes('<span class="cellLabel">Sealed</span>'));
  assert.ok(!g.includes(icon('sealed_gear')) && !g.includes(icon('unknown')));
  assert.ok(g.includes(`--rar:${RARITY[sealed.rarity].css}`));
  // A medkit stack: the medkit picture in its tier colour, with its tier and count.
  assert.ok(m.includes(icon('med_trauma')) && m.includes(`--rar:${RARITY[2].css}`) && m.includes('<span class="cellLabel">Trauma ×3</span>'));
  // Identification changes the label, while the actual drone picture remains.
  assert.ok(d.includes(icon('drone_hauler')) && d.includes('<span class="cellLabel">Drone case</span>'));
  kase.unid = false;
  showStation(game, 'armory');
  assert.ok(cell('case9').includes(icon('drone_hauler')), 'a ready Hauler is drawn as the Hauler');
  // The Armory bag bar keeps its slot names and shows the fitted pack and drone bay as pictures.
  assert.match(el.innerHTML, /<div class="bagBar">[\s\S]*class="slotName">BAG<[\s\S]*class="slotName">DRONE BAY</);
  assert.ok(el.innerHTML.includes(icon('drone_case')) || el.innerHTML.includes(icon('drone_courier')) || el.innerHTML.includes(icon('drone_hauler')));
  // The doll keeps each worn slot's name under its picture.
  for (const s of ['WEAPON', 'HEAD']) assert.ok(text().includes(s), s);
});

test('the Armory discloses the live replacement pool and paid price before replacing just one line', async () => {
  const { detail } = await import('../src/ui/hub.js');
  const { game,p }=setup(), gear=p.stash.find(it=>it.unid && it.kind==='gear');
  P.processItem(p,gear.uid); game.hubSel=gear.uid;
  assert.match(detail(game,'armory'), /<summary>REROLL · FREE/);
  p.tutorial.done=true; p.cash=100; p.samples=5;
  const before=structuredClone(p), old=gear.affixes.map(a=>({...a}));
  const preview=detail(game,'armory').match(/<details class="rerollPreview">(.*?)<\/details>/s)[1];
  assert.match(preview,/<summary>REROLL · 40 Cash \+ 1 Lab Sample<\/summary>/);
  assert.match(preview,/Replace this line only\. Possible replacements:/);
  assert.match(preview,/Attack speed [\d.]+–[\d.]+%/);
  assert.doesNotMatch(preview,/Damage reduction [\d.]+–/,'an existing line cannot be rolled');
  assert.deepEqual(p,before,'reading does not consume currency or RNG');
  assert.ok(P.rerollAffix(p,gear.uid,0).ok); assert.deepEqual([p.cash,p.samples],[60,4]);
  assert.deepEqual(gear.affixes.slice(1),old.slice(1));
});
