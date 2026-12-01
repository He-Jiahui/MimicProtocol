// The Margin Clerk (DESIGN-MYSTERY-MERCHANT, first trial): seeded presence and placement, the
// map, radar and banner and a clean expiry, stock and the seal's privacy, key provenance, sales
// that fail without charging, the loan gate and its 10x settlement on every ending (an abandoned
// tab included), interrupted and last-tick confirms, and an extract followed while it comes and goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillCargo } from './pack-fixture.js';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { RAID_SECONDS, CREDIT_CASH } from '../src/sim/data.js';
import { expectedValue } from '../src/sim/loot.js';
import { EVENT, activeEvents, eventTargets, eventLines } from '../src/sim/events.js';
import { routeTargets, setRoute } from '../src/sim/route.js';
import { takeKey } from '../src/sim/doors.js';
import {
  CLERK, clerkPool, placeVisit, stallView, stallPick, stallAmount, stallBorrow, stallConfirm, stallBack, closeStall, openStall, loanTerms, loanText, updateClerk,
} from '../src/sim/clerk.js';
import { newProfile, loadProfile, applyRaidResult, lenderFor, settleAbandoned, sellItem, loanIssue, saveProfile } from '../src/sim/profile.js';
import zhCN from '../src/i18n/zh-CN.js';
import { t, setLanguage } from '../src/i18n/index.js';

const city = generateWorld(20261125), DT = 1 / 60;
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };
const hold = { ...idle, interact: true };
const run = (raid, s, input = idle) => { for (let i = 0; i < Math.round(s / DT); i++) stepRaid(raid, DT, input); };
const mem = (fail = false) => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (fail) throw new Error('quota'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };
const streams = (raid) => [raid.rLoot.s, raid.rCombat.s, raid.rEvent.s, raid.rSpawn.s, raid.rAi.s, raid.rMeds.s];

// A quiet raid with the Clerk present: no waves, no timed falls, the operator cannot be hurt.
function setup({ seed = 3, cash = 6000, clerk = true, storage = mem(), o = {} } = {}) {
  const profile = newProfile();
  profile.cash = cash; profile.tutorial.done = true;
  const deployId = `test-${seed}`;
  const raid = new Raid({ world: city, seed, classId: 'rifleman', clerk, deployId, lender: lenderFor(profile, storage, deployId), ...o });
  raid.noLethal = true; raid.waveT = raid.surgeT = raid.eliteT = raid.titanT = 1e9;
  raid.evts.dropAt = raid.evts.debrisAt = 1e9;
  raid.player.invuln = true;
  return { raid, profile, storage, deployId };
}
// Out of the Shelter, on open pavement, so nothing defers the visit.
function outside(raid) {
  const q = clerkPool(raid)[0], p = raid.player;
  p.x = q.x; p.z = q.z;
  run(raid, 3.2);
  return q;
}
function reveal(raid) {
  if (raid.zone === 0) outside(raid);
  raid.clerk.dueAt = raid.time;
  raid.clerk.nextTry = 0;
  // Place the visit without ticking combat AI, so a paired raid can compare streams.
  for (let i = 0; i < 600 && !raid.clerk.cur; i++) updateClerk(raid, DT, idle);
  assert.ok(raid.clerk.cur, `revealed (${raid.clerk.why})`);
  return raid.clerk.cur;
}
function stand(raid, e) { const p = raid.player; p.x = e.x + 1.2; p.z = e.z; run(raid, 0.05); }
function openCounter(raid) {
  const e = reveal(raid);
  stand(raid, e);
  run(raid, 0.9, hold);
  assert.ok(raid.stall, 'held 0.8 s within reach: the counter opens');
  run(raid, DT, idle);
  assert.ok(raid.stall.armed, 'released: the counter can now confirm');
  return e;
}
function buy(raid, row) { assert.ok(stallPick(raid, row), `picked ${row}`); assert.ok(stallConfirm(raid)); stepRaid(raid, DT, idle); }
const toasts = (raid) => raid.events.filter((e) => e.t === 'toast').map((e) => t(e.text));

test('clerk: rolled once at deployment for about 40% of raids, never in the hub or training', () => {
  let on = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const r = new Raid({ world: city, seed });
    if (!r.clerk.on) { assert.equal(r.clerk.dueAt, Infinity); continue; }
    on++;
    assert.ok(r.clerk.dueAt >= 240 && r.clerk.dueAt <= 420, 'first due 4:00-7:00 of simulated time');
    const again = new Raid({ world: city, seed });
    assert.equal(again.clerk.dueAt, r.clerk.dueAt, 'the same seed, the same night');
  }
  assert.ok(on > 400 * 0.33 && on < 400 * 0.47, `share ${on / 400}`);
  for (const mode of ['tutorial', 'hub', 'idle']) assert.equal(new Raid({ world: city, seed: 1, mode, clerk: true }).clerk.on, false, mode);
});

test('clerk: placement is open-air pavement, spaced from every site and the operator, walkable both ways', () => {
  for (const seed of [1, 3, 17]) {
    const { raid } = setup({ seed }), w = raid.world;
    const pool = clerkPool(raid);
    assert.ok(pool.length > 40, `seed ${seed}: ${pool.length} candidate points`);
    const e = reveal(raid), p = raid.player;
    assert.ok(e.zone >= 1 && e.zone <= 3, 'Calm, Contested or Hot');
    assert.equal(w.floorAt(e.x, e.z), 0, 'street level');
    assert.ok(Math.hypot(e.x - p.x, e.z - p.z) >= CLERK.NEAR_OP);
    for (const o of raid.evts.list) if (o !== e) assert.ok(Math.hypot(o.x - e.x, o.z - e.z) >= CLERK.APART, 'unrevealed anchors included');
    for (const k of [w.insertion, ...w.extractions.filter(Boolean), ...w.pois.filter((q) => ['broker', 'nest', 'boss'].includes(q.type)), ...raid.jobs.list]) assert.ok(Math.hypot(k.x - e.x, k.z - e.z) >= CLERK.CLEAR);
    assert.equal(w.cell(e.x, e.z), 0, 'the stall has no solid cell');
    assert.ok(w.reach[Math.floor(e.z) * w.size + Math.floor(e.x)], 'reachable from the Shelter');
    // The same seed and decisions give the same site and the same stock.
    const twin = setup({ seed }).raid, f = reveal(twin);
    assert.deepEqual([f.x, f.z, f.cap, f.stock.parcel.price, f.stock.parcel.item.slot, f.stock.parcel.item.ilvl, f.stock.parcel.item.affixes], [e.x, e.z, e.cap, e.stock.parcel.price, e.stock.parcel.item.slot, e.stock.parcel.item.ilvl, e.stock.parcel.item.affixes]);
  }
});

test('clerk: on air with one target, one radar cue and one banner; it holds a running slot and nothing more', () => {
  const { raid } = setup();
  outside(raid);
  raid.events.length = 0;
  const before = raid.evts.list.length, e = reveal(raid);
  assert.equal(raid.evts.list.length, before + 1);
  assert.equal(raid.evts.list.filter((x) => x.kind === 'clerk').length, 1, 'at most one present');
  const banners = raid.events.filter((x) => x.t === 'banner'), radar = raid.events.filter((x) => x.t === 'radar');
  assert.equal(banners.length, 1); assert.equal(radar.length, 1);
  assert.equal(t(banners[0].title), 'MARGIN CLERK ON AIR');
  assert.match(t(banners[0].sub), new RegExp(`^${e.ref} · Leaves in [12]:\\d\\d · Trades in raid Credits\\.$`));
  assert.equal(raid.events.filter((x) => x.t === 'sfx' && x.name === 'banner').length, 1);
  assert.ok(e.stay >= 90 && e.stay <= 120 && e.leaveAt - e.openAt === e.stay);
  assert.equal(activeEvents(raid), 1, 'one of the two running slots');
  assert.equal(eventTargets(raid).filter((x) => x.id === e.id).length, 1, 'one known target with its own event id');
  assert.ok(routeTargets(raid).some((x) => x.key === `event:${e.id}`));
  const line = eventLines(raid).find((x) => x.id === e.id);
  assert.ok(line.deadline && line.meter > 0.9 && line.meter <= 1, 'a "Leaves in" deadline');
  assert.equal(raid.evts.done, 0);
  assert.equal(raid.events.filter((x) => x.t === 'sfx' && x.name === 'wave').length, 0, 'no hostile wave');
});

test('clerk: a due visit waits for a slot, gives up after 45 s and never catches up', () => {
  const { raid } = setup();
  outside(raid);
  raid.groups.tst = { alive: 9 };
  const fakes = [0, 1].map((k) => ({ id: raid.evts.list.length + k, kind: 'greed', state: 'active', g: 'tst', x: -900, z: -900, t: 0, progress: 0 }));
  raid.evts.list.push(...fakes);
  assert.equal(activeEvents(raid), EVENT.MAX_ACTIVE);
  const t0 = raid.time;
  raid.clerk.dueAt = t0;
  run(raid, 30);
  assert.equal(raid.clerk.cur, null); assert.equal(raid.clerk.why, 'slots');
  run(raid, 16);
  assert.equal(raid.clerk.cur, null);
  assert.equal(raid.clerk.attempt, 1, 'skipped after 45 s');
  assert.equal(raid.clerk.shown, 0, 'a skipped attempt is not an appearance');
  assert.ok(raid.clerk.dueAt >= t0 + 45 + 240 - 1 && raid.clerk.dueAt <= t0 + 46 + 360, 'the normal gap starts');
  for (const f of fakes) f.state = 'done';
  run(raid, 5);
  assert.equal(raid.clerk.cur, null, 'no second announcement to catch up');
  // In the Shelter, during a boss fight or with curfew too close, it does not start either.
  const s = setup().raid;
  s.clerk.dueAt = 0; run(s, 5);
  assert.equal(s.clerk.why, 'shelter');
  const c = setup().raid;
  outside(c); c.raidTime = RAID_SECONDS - 80; c.clerk.dueAt = c.time; run(c, 1);
  assert.equal(c.clerk.cur, null); assert.equal(c.clerk.dueAt, Infinity); assert.equal(c.clerk.log.at(-1).why, 'curfew');
});

test('clerk: a due Supply Drop goes first, and a later fall keeps 60 m from the open stall', () => {
  const { raid } = setup();
  outside(raid);
  raid.evts.dropAt = 0; raid.clerk.dueAt = raid.time;
  for (let i = 0; i < 1200 && !raid.clerk.cur; i++) stepRaid(raid, DT, idle);
  const drop = raid.evts.list.find((e) => e.kind === 'drop'), e = raid.clerk.cur;
  assert.ok(drop && e && drop.id < e.id, 'the drop was announced first');
  assert.ok(Math.hypot(drop.x - e.x, drop.z - e.z) >= CLERK.APART);
});

test('clerk: expiry removes mark, target, route and counter together; a tracked extract is never replaced', () => {
  const { raid } = setup();
  outside(raid);
  const exit = routeTargets(raid).find((x) => x.kind === 'extract');
  setRoute(raid, exit);
  const e = reveal(raid);
  assert.equal(raid.route.target.key, exit.key, 'announcing a visit leaves the tracked extract alone');
  raid.events.length = 0;
  run(raid, e.stay + 0.5);
  assert.equal(e.state, 'gone');
  assert.equal(raid.route.target.key, exit.key, 'the extract is still followed after the Clerk leaves');
  assert.ok(raid.route.result.path.length > 1);
  assert.deepEqual(toasts(raid).filter((x) => /Margin Clerk|Route complete/.test(x)), [], 'nothing said to someone who was not tracking it');
  assert.ok(!eventTargets(raid).some((x) => x.id === e.id) && !routeTargets(raid).some((x) => x.key === `event:${e.id}`));
  assert.equal(activeEvents(raid), 0);
  assert.equal(eventLines(raid).length, 0);

  // Tracked: the path is cleared quietly with one off-air toast, not "Route complete".
  const b = setup({ seed: 5 }).raid;
  const f = reveal(b);
  setRoute(b, routeTargets(b).find((x) => x.key === `event:${f.id}`));
  b.events.length = 0;
  run(b, f.stay + 0.5);
  assert.equal(b.route.target, null);
  assert.deepEqual(toasts(b), ['Margin Clerk off air']);
  // The second visit is another block, at least 100 m away; there is never a third.
  run(b, 361);
  const g = b.clerk.cur;
  assert.ok(g && g.id !== f.id, 'second appearance');
  assert.notEqual(b.world.blockIndex(g.x, g.z), b.world.blockIndex(f.x, f.z));
  assert.ok(Math.hypot(g.x - f.x, g.z - f.z) >= CLERK.RETURN_APART);
  assert.notEqual(g.stock.parcel.item, f.stock.parcel.item, 'fresh stock');
  run(b, g.stay + 400);
  assert.equal(b.clerk.shown, 2); assert.equal(b.clerk.cur, null);
});

test('clerk: stock is rolled once per visit and the counter shows only the seal', () => {
  for (const seed of [2, 4, 6, 8]) {
    const { raid } = setup({ seed });
    const e = openCounter(raid), it = e.stock.parcel.item, zone = e.zone;
    assert.ok([1, 2, 3].includes(it.rarity) && it.unid);
    assert.equal(it.ilvl, 10 * raid.tier + 2 * zone + Math.floor(5 * raid.nl), 'normal non-boss roll for tier, zone and night');
    assert.equal(e.stock.parcel.price, Math.ceil(expectedValue(it.rarity, it.ilvl) * CLERK.MARKUP[zone] / CREDIT_CASH));
    assert.ok(e.cap >= 15 && e.cap <= 50 && Number.isInteger(e.cap));
    assert.deepEqual([e.stock.med.price, e.stock.med.left, e.stock.line.price, e.stock.line.left], [24, 2, 32, 1]);
    const view = stallView(raid), json = JSON.stringify(view);
    assert.deepEqual(Object.keys(view.rows[0].view).sort(), ['bid', 'h', 'ilvl', 'kg', 'kind', 'rarity', 'uid', 'unid', 'w']);
    for (const secret of [it.slot, it.name, `"${it.affixes[0]?.k}"`, 'prime', 'aspect', 'affixes']) if (secret) assert.ok(!json.includes(secret), `the seal hides ${secret}`);
    // The same parcel, price and quantities after closing and reopening.
    closeStall(raid);
    openStall(raid, e);
    assert.deepEqual(stallView(raid).rows.map((r) => [r.id, r.price, r.left]), view.rows.map((r) => [r.id, r.price, r.left]));
  }
});

test('clerk: browsing, backing out and failed placement draw nothing from combat, events or loot', () => {
  const { raid } = setup();
  const e = openCounter(raid), before = streams(raid);
  stallPick(raid, 'med'); stallBack(raid); stallPick(raid, 'parcel'); stallAmount(raid, 3); stallBorrow(raid); stallBack(raid);
  closeStall(raid); openStall(raid, e); closeStall(raid);
  for (let k = 0; k < 6; k++) placeVisit(raid, k);
  assert.deepEqual(streams(raid), before);
  // Side by side with a raid that has no Clerk, holding Interact at the counter changes nothing.
  const a = setup({ seed: 9 }).raid, b = setup({ seed: 9, clerk: false }).raid;
  outside(a); outside(b);
  const f = reveal(a);
  b.clerk.dueAt = Infinity;
  for (const r of [a, b]) { stand(r, f); run(r, 3, hold); }
  assert.ok(a.stall);
  assert.equal(a.holding, false, 'holding Interact at the stall does not pause reinforcements');
  assert.deepEqual(streams(a), streams(b));
});

test('clerk: medkits, the line and the parcel need room or fail without charging', () => {
  const { raid } = setup();
  openCounter(raid);
  const p = raid.player;
  p.credits = 1000;
  // A full grid still leaves space for the purchase in the pouch.
  fillCargo(raid, i => ({ uid: `junk${i}`, kind: 'loot', name: 'Ration Pack', value: 1 }));
  const kits = p.medkits;
  buy(raid, 'med');
  assert.equal(p.credits, 976); assert.equal(p.medkits, kits + 1); assert.equal(p.pockets[2].quality, 'standard');
  buy(raid, 'line');
  assert.equal(p.credits, 944); assert.equal(p.descentLines, 1);
  assert.equal(stallView(raid).rows.find((r) => r.id === 'line').left, 0, 'sold out until it leaves');
  assert.equal(stallPick(raid, 'line'), false);
  while (p.medkits < p.pockets.length) assert.ok(raid.addInv(raid.medkit('standard')));
  const credits = p.credits, inv = p.inv.length, pockets = JSON.stringify(p.pockets);
  const ground = raid.pickups.filter((k) => k.kind === 'gear').map((k) => k.id);
  buy(raid, 'med');
  buy(raid, 'parcel');
  assert.equal(p.credits, credits, 'nothing charged');
  assert.equal(p.inv.length, inv); assert.equal(JSON.stringify(p.pockets), pockets);
  const parcel = raid.evts.list.find((e) => e.kind === 'clerk' && e.stock)?.stock?.parcel?.item;
  assert.ok(!raid.pickups.some((k) => k.kind === 'gear' && k.item && parcel && k.item.uid === parcel.uid), 'the parcel is never left on the ground');
  assert.deepEqual(raid.pickups.filter((k) => k.kind === 'gear').map((k) => k.id), ground, 'the parcel is never left on the ground');
  assert.equal(stallView(raid).rows.find((r) => r.id === 'med').left, 1);
  assert.match(t(raid.stall.note), /No room/);
});

test('clerk: a cut key stays with the raid, routes to its door and never links to the drawer', () => {
  for (let seed = 1; seed < 30; seed++) {
    const { raid } = setup({ seed });
    const d = raid.world.doors.find((x) => x.kind === 'locked' && x.key >= 0);
    if (!d) continue;
    raid.doors[d.id].lead = true;   // its keyholder notice was read: the preferred door
    openCounter(raid);
    const view = stallView(raid), row = view.rows.find((r) => r.id === 'key');
    assert.ok(row, 'a useful door, so the row is offered');
    assert.match(t(row.detail), new RegExp(d.ref));
    raid.player.credits = 200;
    const inv = raid.player.inv.length;
    buy(raid, 'key');
    assert.ok(raid.keys.has(d.id)); assert.equal(raid.keySource.get(d.id), 'bought');
    assert.equal(raid.player.credits, 200 - row.price);
    assert.equal(raid.player.inv.length, inv, 'no pack cell');
    const keys = routeTargets(raid).filter((x) => (x.kind === 'door' || x.kind === 'lead') && x.id === d.id);
    assert.deepEqual(keys.map((x) => x.kind), ['door'], 'a route to the door, never a lead to the drawer');
    // The original drawer is an alternative, never a second key or a second charge.
    raid.events.length = 0;
    takeKey(raid, raid.world.containers[d.key]);
    assert.equal(raid.keySource.get(d.id), 'bought');
    assert.equal(raid.events.filter((x) => x.t === 'key').length, 0);
    assert.equal(stallPick(raid, 'key'), false, 'one per door');
    // The key leaves nothing to extract, sell or lift.
    raid.finish('extracted');
    assert.ok(!JSON.stringify(raid.result.inv).includes('key'));
    return;
  }
  assert.fail('no locked door with a key in 30 seeds');
});

test('clerk: the key row is omitted when no door qualifies', () => {
  const { raid } = setup();
  for (const d of raid.world.doors) if (d.kind === 'locked') raid.keys.add(d.id);
  openCounter(raid);
  assert.ok(!stallView(raid).rows.some((r) => r.id === 'key'));
});

test('clerk: the loan gate is 100x banked Cash, the cap is per visit, and purchases never borrow', () => {
  const { raid, profile } = setup({ cash: 4999 });
  const e = openCounter(raid);
  e.cap = 50;
  assert.equal(loanTerms(raid, e).max, 49, 'at 4,999 Cash, 50 is out and 49 qualifies');
  profile.cash = 5000;
  assert.equal(loanTerms(raid, e).max, 50);
  assert.equal(t(loanText(50)), 'Receive 50 Credits now. Requires 5,000 Cash. Pay 500 Cash on extraction or death, including an abandoned raid.');
  e.cap = 20;
  assert.equal(loanTerms(raid, e).max, 20, 'the visit cap binds, whatever the bank');
  profile.cash = 300;
  assert.equal(loanTerms(raid, e).max, 3, 'a fresh profile supports 3 Credits at most');
  profile.cash = 99;
  assert.equal(loanTerms(raid, e).ok, false);
  profile.cash = 5000;
  // A short purchase suggests the exact shortfall and borrows nothing.
  raid.player.credits = 10;
  assert.equal(stallPick(raid, 'med'), false);
  assert.equal(raid.stall.amount, 14);
  assert.equal(raid.player.credits, 10); assert.equal(profile.loans.length, 0);
  stepRaid(raid, DT, idle);
  assert.equal(raid.player.credits, 10, 'no automatic draw');
  // A fresh profile's 300 Cash allows 3 Credits.
  profile.cash = 300; e.cap = 50;
  assert.equal(loanTerms(raid, e).max, 3);
});

test('clerk: the draw is recorded before it can be spent; a failed write grants nothing', () => {
  const { raid, profile, storage, deployId } = setup({ cash: 5000 });
  openCounter(raid);
  raid.player.credits = 0;
  stallAmount(raid, 12);
  assert.ok(stallBorrow(raid));
  assert.match(t(loanText(12)), /Requires 1,200 Cash\. Pay 120 Cash/);
  assert.ok(stallConfirm(raid));
  assert.equal(raid.player.credits, 0, 'nothing until the step carries out the confirm');
  stepRaid(raid, DT, idle);
  assert.equal(raid.player.credits, 12, 'exactly L Credits, no earning bonus');
  assert.equal(profile.cash, 5000, 'no Cash leaves at the counter');
  const saved = loadProfile(storage);
  assert.equal(saved.loans.length, 1, 'durably saved');
  assert.deepEqual([saved.loans[0].deployment, saved.loans[0].principal, saved.loans[0].due], [deployId, 12, 120]);
  assert.equal(loanTerms(raid, raid.clerk.cur).ok, false, 'one draw per raid');

  // A failed write: neither a grant nor a loan.
  const bad = setup({ seed: 4, cash: 5000, storage: mem(true) });
  openCounter(bad.raid);
  bad.raid.player.credits = 0;
  stallAmount(bad.raid, 20); stallBorrow(bad.raid); stallConfirm(bad.raid); stepRaid(bad.raid, DT, idle);
  assert.equal(bad.raid.player.credits, 0); assert.equal(bad.profile.loans.length, 0); assert.equal(bad.raid.clerk.loan, null);
  bad.raid.finish('dead');
  assert.equal(applyRaidResult(bad.profile, bad.raid.result).loan, null);
});

test('clerk: 10x is settled once on extraction and on death, apart from the raid payout', () => {
  for (const outcome of ['extracted', 'dead', 'curfew']) {
    const { raid, profile } = setup({ cash: 5000 });
    openCounter(raid);
    stallAmount(raid, 30); stallBorrow(raid); stallConfirm(raid); stepRaid(raid, DT, idle);
    raid.finish(outcome);
    const before = profile.cash, d = applyRaidResult(profile, raid.result);
    assert.deepEqual([d.loan.principal, d.loan.due, d.loan.paid, d.loan.outstanding], [30, 300, 300, 0]);
    assert.equal(profile.cash, before + d.cashGain - 300, `${outcome}: ordinary result first, then 10 x L`);
    const after = JSON.stringify(profile);
    assert.equal(applyRaidResult(profile, raid.result), profile.lastDebrief, 'a replayed end callback');
    assert.equal(JSON.stringify(profile), after, 'cannot debit or award twice');
    assert.equal(settleAbandoned(profile).length, 0, 'nor a reload');
  }
});

test('clerk: a tab closed after a draw is settled at the next load, once, with no raid rewards', () => {
  const { raid, profile, storage } = setup({ cash: 5000 });
  openCounter(raid).cap = 50;
  stallAmount(raid, 50); stallBorrow(raid); stallConfirm(raid); stepRaid(raid, DT, idle);
  assert.equal(raid.player.credits >= 50, true);
  // The tab closes: the raid never reports. Next load:
  const p = loadProfile(storage), raids = p.stats.raids, stash = p.stash.length;
  const out = settleAbandoned(p);
  assert.deepEqual(out.map((r) => [r.paid, r.outstanding, r.how]), [[500, 0, 'abandoned']]);
  assert.equal(p.cash, 4500);
  assert.equal(p.stats.raids, raids); assert.equal(p.stash.length, stash, 'no raid rewards, no Credits regranted');
  assert.ok(p.loanNotice);
  saveProfile(storage, p);
  const again = loadProfile(storage);
  assert.equal(settleAbandoned(again).length, 0, 'never twice');
  assert.equal(again.cash, 4500);
  // A late result for that deployment changes nothing.
  raid.finish('extracted');
  const cash = again.cash;
  applyRaidResult(again, raid.result);
  assert.equal(again.cash, cash);
  assert.equal(profile.loans.length, 1, 'the live tab kept its own record');
});

test('clerk: a short bank pays what exists and the rest is owed; new Cash clears it before new loans', () => {
  const { raid, profile } = setup({ cash: 500 });
  openCounter(raid);
  assert.equal(loanTerms(raid, raid.clerk.cur).max, 5);
  stallAmount(raid, 5); stallBorrow(raid); stallConfirm(raid); stepRaid(raid, DT, idle);
  profile.cash = 42;                 // spent elsewhere before settlement (a test-only shortcut)
  raid.player.credits = 0;
  raid.finish('dead');
  const d = applyRaidResult(profile, raid.result);
  assert.deepEqual([d.loan.paid, d.loan.outstanding], [42 + d.cashGain, 8 - d.cashGain]);
  assert.equal(profile.cash, 0, 'never negative');
  assert.equal(profile.cashOwed, 8);
  assert.equal(loanIssue(profile, { deployment: 'x', draw: 'x/1', principal: 1, due: 10, credits: 1 }), 'Cash is still owed');
  const s2 = setup({ seed: 6, cash: 0 });
  s2.profile.cashOwed = 8;
  const e = openCounter(s2.raid);
  assert.equal(loanTerms(s2.raid, e).ok, false, 'loans disabled until the remainder is zero');
  // A sale at the hub clears the remainder first.
  profile.stash.push({ uid: 'case1', kind: 'loot', name: 'Sealed Data Case', value: 100 });
  const r = sellItem(profile, 'case1');
  assert.deepEqual([r.cash, r.cleared, profile.cash, profile.cashOwed], [100, 8, 92, 0]);
});

test('clerk: damage, a dodge, leaving reach or a paused screen cancel an unconfirmed trade', () => {
  const cases = {
    hit: (raid) => { raid.player.invuln = false; raid.damagePlayer(1, raid.player.x + 1, raid.player.z); },
    dodge: (raid) => { raid.player.dodgeT = 0.3; },
    range: (raid) => { raid.player.x += 3; },
    paused: (raid) => { closeStall(raid, 'paused'); },
    choice: (raid) => { raid.offerChoice('TEST', ['card'], () => {}, { card: { name: 'x', desc: 'x' } }); },
  };
  for (const [why, act] of Object.entries(cases)) {
    for (const row of ['med', 'loan']) {
      const { raid, profile } = setup({ cash: 5000 });
      openCounter(raid);
      raid.player.credits = 100;
      const kits = raid.player.medkits;
      if (row === 'loan') { stallAmount(raid, 10); stallBorrow(raid); } else stallPick(raid, row);
      stallConfirm(raid);
      act(raid);
      if (raid.choice) raid.pickChoice(0);
      stepRaid(raid, DT, idle);
      assert.equal(raid.stall, null, `${why}: the counter closes`);
      assert.equal(raid.player.credits, 100, `${why}/${row}: nothing charged`);
      assert.equal(raid.player.medkits, kits);
      assert.equal(profile.loans.length, 0, `${why}/${row}: no debt`);
    }
  }
  // Holding the Interact that opened the counter cannot confirm anything.
  const { raid } = setup();
  const e = reveal(raid);
  stand(raid, e);
  run(raid, 0.85, hold);
  assert.ok(raid.stall && !raid.stall.armed);
  raid.player.credits = 100;
  stallPick(raid, 'med'); stallConfirm(raid);
  run(raid, 0.5, hold);
  assert.equal(raid.player.credits, 100);
});

test('clerk: expiry wins over a confirm on the same tick; one tick earlier the sale stands', () => {
  for (const [ticks, sold] of [[0.5, false], [2, true]]) {
    const { raid } = setup();
    const e = openCounter(raid);
    raid.player.credits = 100;
    e.leaveAt = raid.time + ticks * DT;
    stallPick(raid, 'med'); stallConfirm(raid);
    stepRaid(raid, DT, idle);
    assert.equal(raid.player.credits, sold ? 76 : 100);
    run(raid, 0.1);
    assert.equal(e.state, 'gone');
    assert.equal(raid.player.credits, sold ? 76 : 100, 'a completed trade stands');
    assert.equal(raid.stall, null);
  }
  // Standing on the stall's tile when it goes: position and control are kept.
  const { raid } = setup();
  const e = reveal(raid), p = raid.player;
  p.x = e.x; p.z = e.z;
  run(raid, e.stay + 0.2);
  assert.ok(Math.hypot(p.x - e.x, p.z - e.z) < 0.05);
});

test('clerk: strings have Chinese entries', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const keys = new Set();
  // Every player-facing string in the Clerk's module.
  const clerk = read('src/sim/clerk.js');
  for (const re of [/message\('([^']+)'/g, /toast\('([^']+)'/g, /banner\('([^']+)'/g, /why: '([^']+)'/g, /note = '([^']+)'/g, /name: '([^']+)'/g, /detail: '([^']+)'/g, /label: '([^']+)'/g]) {
    for (const m of clerk.matchAll(re)) keys.add(m[1]);
  }
  // The counter, the tracker, the debrief and the settlement notices.
  const hud = read('src/ui/hud.js'), counter = hud.slice(hud.indexOf('---- the Margin Clerk'), hud.indexOf('// Right instrument'));
  for (const m of counter.matchAll(/\bt\('([^']+)'/g)) keys.add(m[1]);
  const hub = read('src/ui/hub.js'), lines = hub.slice(hub.indexOf('const netCash'), hub.indexOf('// Class experience is kept'));
  for (const m of lines.matchAll(/\b(?:t|line)\('([^']+)'/g)) keys.add(m[1]);
  const prof = read('src/sim/profile.js'), loans = prof.slice(prof.indexOf('---- Margin Clerk loans'));
  for (const m of loans.matchAll(/message\('([^']+)'/g)) keys.add(m[1]);
  for (const k of ['Margin Clerk', 'Sells for raid Credits only, then leaves. Ignoring it costs nothing.', '{ref} · Leaves in {time} · raid Credits only', '{name}, {ref} · leaves in {time}', 'Cash owed', 'Cut key bought: it fits {door}', 'Confirm', 'Confirm loan']) keys.add(k);
  for (const k of ['stall', 'curfew']) keys.delete(k);
  assert.ok(keys.size > 40, `${keys.size} keys`);
  for (const k of keys) assert.ok(Object.hasOwn(zhCN, k) && zhCN[k], `Missing translation: ${k}`);
  try {
    setLanguage('zh-CN');
    assert.notEqual(t(loanText(50)), 'Receive 50 Credits now. Requires 5,000 Cash. Pay 500 Cash on extraction or death, including an abandoned raid.');
    assert.match(t(loanText(50)), /5,000/);
  } finally { setLanguage('en'); }
});
