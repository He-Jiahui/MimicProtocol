// The Deployment Lift holds every deployment step on four tabs; the Threat Console keeps the record
// of every deployment and deploys nothing (John t299u item 14 with t298u item 7). Rendered into a
// stub DOM and driven through the same handlers a click reaches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { interactMode } from '../src/sim/interact.js';
import * as P from '../src/sim/profile.js';
import { chapterMode } from '../src/sim/chapter-track.js';
import { droneItem } from '../src/sim/loot.js';
import { Rng } from '../src/core/rng.js';

const el = { innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document ??= { getElementById: () => el, querySelectorAll: () => [] };
const { showStation, showDebrief } = await import('../src/ui/hub.js');
const { liftGaps, LIFT_TABS } = await import('../src/ui/elevator.js');
const { districtLayout, districtSvg } = await import('../src/ui/district-map.js');
const text = () => el.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const acts = () => [...el.innerHTML.matchAll(/data-act="([a-z]+)"/gi)].map((m) => m[1]);
const click = (act, extra = {}) => { const target = { dataset: { act, ...extra }, disabled: false, closest: () => target }; el.onclick({ target }); };
// The uids listed on the warehouse grid (left side), not the bag bar or the bay.
const shelfUids = () => { const h = el.innerHTML, a = h.indexOf('class="grid shelfGrid"'), b = h.indexOf('class="stashDetail"', a); return [...h.slice(a, b).matchAll(/data-uid="([^"]+)"/g)].map((m) => m[1]); };

function setup() {
  const p = P.newProfile();
  P.startHubTraining(p);
  P.syncHubTutorial(p);
  p.tutorial.done = true;
  const game = { profile: p, hud: { tips: {} }, audio: { play() {} }, saved: 0, save() { this.saved++; }, onHubChange() {} };
  return { p, game };
}
const city = generateWorld(21);
function finished(outcome, extra = {}) {
  const raid = new Raid({ world: city, seed: 1 });
  raid.finish(outcome === 'dead' ? 'dead' : outcome);
  return { ...raid.result, outcome, ...extra };
}

test('Threat Console: the record of every deployment, newest first, with no deployment control left on it', () => {
  const { p, game } = setup();
  showStation(game, 'dispatch');
  assert.ok(text().includes('No deployment on record yet.'));
  for (const a of ['deploy', 'tier', 'leg', 'order', 'equip', 'buypack', 'buymed', 'buydrone', 'class', 'accept']) assert.ok(!acts().includes(a), `${a} is not the console's`);
  P.applyRaidResult(p, finished('curfew', { route: ['harbor', 'yards'], at: Date.UTC(2026, 10, 29, 12, 0), deployId: 'd1' }));
  P.applyRaidResult(p, finished('extracted', { route: ['city', 'homes'], at: Date.UTC(2026, 10, 29, 13, 0), deployId: 'd2', exit: 'North Gate' }));
  assert.deepEqual(p.history.map((h) => [h.n, h.outcome, h.route.join('>'), h.deployId]), [[1, 'curfew', 'harbor>yards', 'd1'], [2, 'extracted', 'city>homes', 'd2']]);
  showStation(game, 'dispatch');
  const s = text();
  assert.ok(s.indexOf('#2') < s.indexOf('#1'), 'newest first');
  assert.ok(s.includes('CURFEW') && s.includes('EXTRACTED') && s.includes('Sounding Basin → Clinker Yards') && s.includes('Spindle Ward → Lintel Courts'));
  assert.ok(s.includes('DEPLOYMENT #2') && s.includes('North Gate'), 'the newest is open by default');
  assert.deepEqual([...new Set(acts())].sort(), ['hist', 'leave'], 'the record is read, never acted on');
  click('hist', { id: '1' });
  assert.ok(text().includes('DEPLOYMENT #1') && /data-district="harbor"/.test(el.innerHTML) && /data-district="yards"/.test(el.innerHTML), 'a past route is drawn on its sheets');
  // The record is kept with the profile.
  const saved = new Map(), storage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) };
  P.saveProfile(storage, p); assert.deepEqual(P.loadProfile(storage).history, p.history);
  // A save from before the record starts it with its last deployment; a training debrief starts none.
  const old = { ...p }; delete old.history; P.saveProfile(storage, old);
  assert.deepEqual(P.loadProfile(storage).history.map((h) => [h.n, h.outcome]), [[2, 'extracted']]);
  P.saveProfile(storage, { ...old, lastDebrief: { mode: 'tutorial', outcome: 'extracted' } }); assert.deepEqual(P.loadProfile(storage).history, []);
});

test('Threat Console: a death with a drone records what the bay lifted once the lift is packed', () => {
  const { p } = setup();
  p.bay = droneItem(new Rng(3), 'hauler');
  const loot = { uid: 'x1', kind: 'loot', name: 'Power Cell', value: 30, w: 1, h: 1 };
  P.applyRaidResult(p, finished('dead', { drone: 'hauler', cargo: [loot], deployId: 'd9' }), { choose: true });
  assert.ok(p.pendingLift && p.history.at(-1).lifted === 0);
  assert.ok(P.resolveLift(p, ['x1']).ok);
  assert.deepEqual([p.history.at(-1).outcome, p.history.at(-1).lifted, p.history.at(-1).lost, p.history.at(-1).drone], ['dead', 1, 0, 'hauler']);
});

test('Deployment Lift: four numbered steps, Back and Next between them', () => {
  const { game } = setup();
  game.liftTab = 'route'; showStation(game, 'elevator');
  assert.deepEqual([...el.innerHTML.matchAll(/class="liftStep[^"]*"[^>]*data-act="liftTab" data-id="([a-z]+)"/g)].map((m) => m[1]), Object.keys(LIFT_TABS));
  assert.deepEqual(Object.keys(LIFT_TABS), ['route', 'loadout', 'missions', 'summary']);
  assert.ok(/data-act="liftTab" data-id="loadout">NEXT/.test(el.innerHTML));
  click('liftTab', { id: 'loadout' }); assert.equal(game.liftTab, 'loadout');
  assert.ok(/data-act="liftTab" data-id="route">‹ BACK/.test(el.innerHTML) && /data-act="liftTab" data-id="missions">NEXT/.test(el.innerHTML));
  click('liftTab', { id: 'nowhere' }); assert.equal(game.liftTab, 'loadout', 'an unknown step is ignored');
  click('liftTab', { id: 'summary' }); assert.ok(acts().includes('deploy') && !/data-act="liftTab" data-id="[a-z]+">NEXT/.test(el.innerHTML));
});

test('Deployment Lift: each loadout step lists only its own warehouse items and offers its own quick buy', () => {
  const { p, game } = setup(); p.cash = 1000; p.tierUnlocked = 2;
  const sealed = p.stash.find((i) => i.kind === 'gear' && i.unid), loot = p.stash.find((i) => i.kind === 'loot');
  const gear = { ...sealed, uid: 'g-open', unid: false };
  p.stash.push(gear);
  for (const [kind, type] of [['pack', 'patrol'], ['med', 'standard'], ['med', 'trauma'], ['drone', 'courier']]) assert.ok(P.buyItem(p, kind, type).ok);
  const pk = p.stash.find((i) => i.kind === 'pack'), dr = p.stash.find((i) => i.kind === 'drone');
  game.liftTab = 'loadout';
  game.liftSub = 'pack'; showStation(game, 'elevator');
  assert.deepEqual(shelfUids().sort(), [pk.uid, 'med-standard', 'med-trauma'].sort(), 'backpack: packs and medkits only');
  assert.ok(/data-uid="med-trauma"[^>]*style="--rar:#6c8cff"/.test(el.innerHTML), 'medkits are shown by quality colour');
  assert.ok(acts().includes('buypack') && acts().includes('buymed') && !acts().includes('buydrone') && acts().includes('order'));
  click('liftSub', { id: 'gear' });
  assert.deepEqual(shelfUids(), ['g-open'], 'equipment: identified gear only');
  assert.ok(!shelfUids().includes(sealed.uid) && !shelfUids().includes(loot.uid));
  assert.ok(!acts().some((a) => a.startsWith('buy')), 'no shop on the equipment step');
  click('liftSub', { id: 'drone' });
  assert.deepEqual(shelfUids(), [dr.uid], 'drone: insurance drones only');
  assert.ok(acts().includes('buydrone') && !acts().includes('buypack') && !acts().includes('buymed'));
  click('buydrone', { id: 'hauler' }); assert.equal(shelfUids().length, 2, 'a quick buy lands in the same warehouse');
  click('liftSub', { id: 'nowhere' }); assert.equal(game.liftSub, 'drone');
  // A fitted pack sits on the bag bar, off the shelf; the step shows its size and the pockets by quality.
  p.tutorial.districtBriefed = true;
  click('liftSub', { id: 'pack' }); click('liftTab', { id: 'route' }); click('mode', { id: 'explore' }); click('tier', { id: '2' }); click('liftTab', { id: 'loadout', i: 'pack' });
  click('equip', { uid: pk.uid }); assert.equal(p.bags[0], pk); assert.ok(!shelfUids().includes(pk.uid));
  click('order', { id: 'trauma', i: '1' });
  assert.match(text(), /Patrol Pack · 144 cells/); assert.match(text(), /MEDKIT POCKETS 3\/8/);
  assert.ok(/class="medPips"[^]*?<i class="on">/.test(el.innerHTML), 'ordered doses are lit pips in their colour');
});

test('Deployment Lift: the equipment step repairs worn kit in place', () => {
  const { p, game } = setup(); p.cash = 500;
  const sealed = p.stash.find((i) => i.kind === 'gear' && i.unid);
  assert.ok(P.processItem(p, sealed.uid).ok && P.equipItem(p, sealed.uid).ok);
  sealed.cond = 10;
  game.liftTab = 'summary'; showStation(game, 'elevator');
  assert.ok(el.innerHTML.includes(`data-miss="wear-${sealed.slot}"`), 'worn kit is drawn as a gap');
  game.liftTab = 'loadout'; game.liftSub = 'gear'; showStation(game, 'elevator');
  const cost = Number(el.innerHTML.match(new RegExp(`data-act="repair" data-uid="${sealed.uid}"[^>]*>REPAIR · (\\d+)¤`))[1]);
  assert.ok(cost > 0 && /kitRow low/.test(el.innerHTML));
  click('repair', { uid: sealed.uid });
  assert.equal(sealed.cond, 100); assert.equal(p.cash, 500 - cost);
  assert.ok(!/kitRow low/.test(el.innerHTML) && !el.innerHTML.includes(`data-act="repair" data-uid="${sealed.uid}"`));
});

test('Deployment Lift: the summary draws the loadout and marks every gap as a picture, each one linking to its step', () => {
  const { p, game } = setup();
  assert.deepEqual(liftGaps(p), [], 'issued equipment is a valid loadout');
  game.liftTab = 'summary'; showStation(game, 'elevator');
  assert.match(text(), /Issue Field Pack · 64 cells/); assert.match(text(), /2 issued/); assert.match(text(), /Uninsured/);
  for (const tile of ['tier','route','class','pack','meds','kit','drone','ops']) assert.ok(el.innerHTML.includes(`data-tile="${tile}"`));
  assert.doesNotMatch(el.innerHTML, /data-miss=/);
  assert.ok((el.innerHTML.match(/class="none"/g) || []).length >= 6, 'empty pockets are drawn empty');
  assert.ok(!/data-act="deploy" disabled/.test(el.innerHTML), 'gaps do not stop a deployment');
  click('liftTab', { id: 'loadout', i: 'drone' }); assert.deepEqual([game.liftTab, game.liftSub], ['loadout', 'drone'], 'a gap opens the step that fixes it');
  // Removing the belt is a gap of its own.
  assert.ok(P.removeWaist(p, p.equipped.waist.uid).ok);
  assert.ok(liftGaps(p).some((g) => g.id === 'waist' && g.sub === 'gear'));
  // Filled: a pack, a full order and a drone leave nothing missing.
  p.cash = 2000; p.tierUnlocked = 2; P.setTier(p, 2);
  assert.ok(P.equipItem(p, p.stash.find((i) => i.kind === 'gear' && i.slot === 'waist')?.uid || p.stash.find((i) => i.slot === 'waist').uid).ok);
  for (let i = 0; i < 6; i++) P.buyItem(p, 'med', 'field');
  for (let i = 0; i < 6; i++) P.orderMed(p, 'field', 1);
  P.buyItem(p, 'pack', 'patrol'); P.equipItem(p, p.stash.find((i) => i.kind === 'pack').uid);
  P.buyItem(p, 'drone', 'courier'); P.equipItem(p, p.stash.find((i) => i.kind === 'drone').uid);
  assert.deepEqual(liftGaps(p), []);
  game.liftTab = 'summary'; showStation(game, 'elevator');
  assert.ok(!el.innerHTML.includes('data-miss=') && el.innerHTML.includes('class="gapMark ok"'));
});

test('Deployment Lift: a new operator can deploy on every tab without reading a post or ticking a checklist item', () => {
  for (const tab of Object.keys(LIFT_TABS)) {
    const { game } = setup(), p = game.profile = P.newProfile();
    let departed;
    game.startRaid = () => { departed = chapterMode(p); };
    game.liftTab = tab;
    showStation(game, 'elevator');
    assert.match(el.innerHTML, /data-act="deploy">DEPLOY</, tab);
    assert.equal(acts().filter(a => a === 'deploy').length, 1, tab);
    assert.ok(!liftGaps(p).some(g => g.level === 'block'));
    click('deploy');
    assert.equal(departed, 'explore', tab);
    assert.equal(game.hubPanel, null);
    assert.equal(p.chapter?.facts?.posts?.length || 0, 0);
    assert.equal(P.hubChecklist(p).filter(s => s.done).length, 0);
  }
});

test('Deployment Lift: the first route offers the nine-beat investigation and lets the operator change their mind before T1', () => {
  const { game } = setup(), p = game.profile = P.newProfile();
  showStation(game, 'elevator');
  assert.equal(game.liftTab, 'route');
  assert.match(text(), /Beat 1\/9 · Read the ward/);
  assert.match(el.innerHTML, /data-id="explore" aria-pressed="true"[^>]*>/);
  click('mode', { id: 'mainline' });
  assert.match(text(), /Choose which discrepancy to follow first/);
  assert.match(el.innerHTML, /data-id="explore" aria-pressed="false"\s*>/);
  click('mode', { id: 'explore' });
  assert.equal(chapterMode(p), 'explore');
  assert.equal(p.chapter.step, 1);
  assert.match(text(), /investigation waits here/);
});

test('district sheets: every district has a fixed sheet with its named places and marks; the far bank has no crossing out', () => {
  for (const id of ['city', 'homes', 'fringe', 'harbor', 'yards']) {
    const a = districtLayout(id, 'first'), b = districtLayout(id, 'far');
    assert.deepEqual(districtLayout(id, 'first'), a, `${id}: the same sheet each time`);
    assert.ok(a.places.length >= 2 && a.places.every((pl) => pl.x > 0 && pl.x < 100 && pl.y > 0 && pl.y < 100));
    assert.deepEqual(a.marks.map((m) => m.kind), ['insert', 'terminal', 'extract', 'crossing']);
    assert.deepEqual(b.marks.map((m) => m.kind), ['insert', 'terminal', 'extract']);
    assert.ok(b.places.every((pl) => pl.x > 20), `${id}: far-bank places stay on land, east of the water`);
  }
  assert.ok(districtSvg(null).includes('data-district="draw"'), "Command's draw is an unsurveyed sheet");
});

// t304u port onto main: item 10 (E is pressed, never held) and item 12 (no cargo quick bar).
const hall = generateWorld(20261125, { hub: true }), DT = 1 / 60;
const still = { mx: 0, mz: 0, aimX: 50, aimZ: 40, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };
test('Deployment Lift: one short press of E opens it on that frame; E held down never opens it again', () => {
  const raid = new Raid({ world: hall, seed: 1, mode: 'hub' }), p = raid.player, gate = hall.pois.find((q) => q.type === 'deploy');
  p.x = gate.x; p.z = gate.z;
  for (let i = 0; i < 5; i++) stepRaid(raid, DT, still);
  assert.equal(raid.prompt.type, 'deploy');
  assert.equal(interactMode(raid.prompt), 'instant', 'no long press and no wait on the lift');
  raid.events.length = 0;
  stepRaid(raid, DT, { ...still, interact: true });
  assert.equal(raid.events.filter((e) => e.t === 'deploy').length, 1, 'the press itself opens the lift');
  raid.events.length = 0;
  for (let i = 0; i < 120; i++) stepRaid(raid, DT, { ...still, interact: true });
  assert.ok(!raid.events.some((e) => e.t === 'deploy'), 'holding E does not repeat it');
  stepRaid(raid, DT, still); stepRaid(raid, DT, { ...still, interact: true });
  assert.ok(raid.events.some((e) => e.t === 'deploy'), 'a new press opens it again');
});

test('Deployment Lift: the departure bag shows the pack and medkit pockets, and no cargo quick bar', async () => {
  const { departureBag } = await import('../src/ui/loadout.js');
  const { p, game } = setup();
  const bag = departureBag(p);
  assert.equal(bag.quick, undefined, 'item 12 removed the cargo quick slots');
  assert.equal(bag.pockets.length, P.medCapacity(p), 'medical pockets are kept');
  game.liftTab = 'loadout'; game.liftSub = 'pack'; showStation(game, 'elevator');
  assert.ok(text().includes('MEDKIT POCKETS'));
  assert.ok(!text().includes('CARGO QUICK BAR') && !el.innerHTML.includes('class="pockets clips"'), 'no empty cargo quick bar is drawn');
});

test('Threat Console keeps interrupted departures and replaces only a matching debrief', () => {
  const { p, game } = setup(), bytes = new Map();
  const store = { getItem: k => bytes.get(k), setItem: (k, v) => bytes.set(k, v), removeItem: k => bytes.delete(k) };
  const departure = { deployId: 'lost', at: 1000, route: ['yards', 'city'], classId: 'seamwright' };
  assert.throws(() => P.commitDeparture(p, { setItem() { throw Error('full'); } }, departure));
  assert.deepEqual(p.history, []);
  P.commitDeparture(p, store, departure);
  const back = game.profile = P.loadProfile(store);
  showStation(game, 'dispatch');
  assert.match(text(), /No debrief received/); assert.doesNotMatch(text(), /KILLED IN ACTION|Survived/);
  P.commitDeparture(back, store, { ...departure, deployId: 'home', at: 2000 });
  const result = finished('extracted', { deployId: 'home', at: 3000 });
  P.applyRaidResult(back, result); P.applyRaidResult(back, result);
  assert.deepEqual(back.history.map(h => [h.n, h.deployId, h.at, h.outcome]), [[1, 'lost', 1000, 'unreported'], [2, 'home', 2000, 'extracted']]);
  assert.deepEqual(back.history[1].route, departure.route);
  assert.equal(back.stats.raids, 1, 'an interrupted raid grants no settlement');
});

test('the lift reads the committed ward carrier on return and stops advertising a completed investigation', () => {
  const { p, game } = setup();
  p.tierUnlocked = p.tier = 3;
  for (const [lane, name, approach] of [['well', 'Pilot Well', /direct ride/], ['arcade', 'Vane Arcade', /stair doors/]]) {
    p.chapter = { mode: 'mainline', step: 2, facts: { carrier: lane, beacons: ['carrier'] } };
    for (const tab of ['route', 'missions', 'summary']) {
      game.liftTab = tab; showStation(game, 'elevator');
      assert.match(text(), new RegExp(`${name} carrier is fixed`), tab);
      if (tab === 'route') {
        assert.match(text(), /TIER I\b/); assert.doesNotMatch(text(), /rare x|TIER III/);
        click('tier', { id: '1' }); assert.equal(p.tier, 3, 'the ward does not overwrite the exploration tier');
      }
      assert.doesNotMatch(text(), /Choose the supply carrier|Old Town|Threefold Return|Ledger Crossing/);
      assert.ok(!acts().some(a => ['accept', 'abandon', 'leg', 'tier'].includes(a)));
    }
    p.chapter.step = 5; game.liftTab = 'missions'; showStation(game, 'elevator');
    assert.match(text(), new RegExp(name)); assert.match(text(), /intercept/);
    p.chapter.step = 6; p.chapter.facts.supply = lane; showStation(game, 'elevator');
    assert.match(text(), approach);
  }
  p.chapter.step = 10; p.chapter.facts.matron = true;
  game.liftTab = 'summary'; showStation(game, 'elevator');
  assert.match(text(), /Chapter 1 complete/); assert.match(text(), /Spindle Ward is secure/);
  assert.doesNotMatch(text(), /investigation waits/);
  assert.match(el.innerHTML, /data-act="mode" data-id="mainline"[^>]*disabled/);
});

test('the lift and debrief distinguish a missed crate from a replacement ready to claim', async () => {
  const { makeChapter } = await import('../src/sim/chapter.js');
  const { recordChapter, CHAPTER_WARD, CHAPTER_SEED } = await import('../src/sim/chapter-track.js');
  const { generateDistrict } = await import('../src/sim/world.js');
  const { p, game } = setup();
  recordChapter(p, 5, { carrier: 'arcade' });
  const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
  const deploy = () => new Raid({ world, mode: 'chapter', script: makeChapter(p, (s, facts) => recordChapter(p, s, facts)) });
  const surfaces = () => {
    const out = ['route', 'missions', 'summary'].map(tab => { game.liftTab = tab; showStation(game, 'elevator'); return text(); });
    showDebrief(game, { mode: 'chapter', outcome: 'extracted', classId: p.classId, kept: 0, tier: 1 });
    return [...out, text()];
  };
  const r = deploy();
  r.script.update(r, r.chapter.ctx.facts.dropWindow.remaining + 0.1); r.script.update(r, 5);
  assert.equal(p.chapter.facts.dropWindow.retry, 15); assert.equal(r.chapter.frame.offers.length, 0);
  for (const s of surfaces()) {
    assert.match(s, /Vane Arcade/); assert.match(s, /intercepted.*replacement/i); assert.match(s, /return.*ward/i);
    assert.doesNotMatch(s, /Claim the handset|in 15 s/);
  }
  assert.equal(p.chapter.facts.dropWindow.retry, 15);
  const resumed = deploy(); resumed.script.update(resumed, 15); resumed.script.update(resumed, 0);
  assert.equal(resumed.chapter.frame.offers.length, 1); assert.equal(p.chapter.facts.dropWindow.retry, 0);
  for (const s of surfaces()) { assert.match(s, /Vane Arcade/); assert.match(s, /Claim the handset/); assert.doesNotMatch(s, /crate was intercepted/i); }
});
