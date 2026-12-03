import assert from 'node:assert/strict';
import test from 'node:test';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { newProfile, applyRaidResult, resolveLift, loadProfile, saveProfile } from '../src/sim/profile.js';
import { setLanguage, t } from '../src/i18n/index.js';
import { repairCost, worth } from '../src/sim/loot.js';
import { showLift, showDebrief } from '../src/ui/hub.js';

// Give focus to controls that actually exist in the rendered sheet, just as a keyboard would.
const el = { innerHTML: '', classList: { add() {}, remove() {} }, querySelector(selector) {
  const act = /^\[data-act="([a-zA-Z]+)"\]$/.exec(selector)?.[1];
  if (!act || !this.innerHTML.includes(`data-act="${act}"`)) return null;
  return { dataset: { act }, focus() { document.activeElement = this; } };
} };
globalThis.document = { getElementById: () => el, querySelectorAll: () => [], activeElement: null };
const click = act => { const target = { dataset: { act }, closest: s => (s === '[data-act]' || s === `[data-act="${act}"]`) ? target : null }; el.onclick({ target }); };
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const front = () => text(el.innerHTML.split('<details')[0]);
const world = generateWorld(21), fatalLabel = 'Husk · Slash';
function outing(outcome, drone = null, prepare = () => {}, mode = 'raid') {
  el.innerHTML = ''; document.activeElement = null;
  const p = newProfile(); p.tutorial.done = true; p.cash = 0;
  const r = new Raid({ world, seed: 1, drone, mode });
  if (drone) p.bay = { kind: 'drone', drone, uid: 'fitted', unid: false };
  r.player.credits = 550;
  r.player.inv = ['a','b'].map(uid => ({ uid, kind: 'loot', name: 'Power Cell', value: 250, w: 1, h: 1 }));
  prepare(r, p);
  if (outcome === 'dead') {
    const husk = r.spawnEnemy('walker', r.player.x + 1, r.player.z);
    r.damagePlayer(9999, husk.x, husk.z, { src: husk, source: 'Slash' });
  } else r.finish(outcome);
  const d = applyRaidResult(p, r.result, { choose: true });
  const game = { profile: p, hud: { tips: {} }, audio: { play() {} }, openHub() { this.state = 'hub'; }, configureRange() { this.rangeFrom = this.state; } };
  return { p, r, d, game };
}

for (const outcome of ['dead', 'curfew', 'extracted']) for (const drone of [null, 'courier', 'hauler']) {
  test(`closed ${outcome} debrief agrees with settled cargo and Credits (${drone || 'no drone'})`, () => {
    const { p, d, r, game } = outing(outcome, drone);
    if (p.pendingLift) resolveLift(p, ['a']);
    showDebrief(game, d);
    assert.match(front(), new RegExp(`Cargo lost\\s+${d.lost}\\b`));
    assert.match(front(), new RegExp(`Cargo kept\\s+${d.kept}\\b`));
    assert.ok(front().includes(d.cause.source));
    if (outcome !== 'extracted') {
      assert.doesNotMatch(front(), /Carried value|Cash change/);
      assert.match(front(), /Worn kit.*kept/i); assert.ok(front().includes(d.packStatus));
      assert.ok(front().includes(`${r.result.credits - d.droneCredits} raid Credits lost`));
      if (d.droneCredits) assert.ok(front().includes(`${d.droneCredits} →`));
    }
    assert.equal(document.activeElement.dataset.act, 'hub');
  });
}

test('only chapter losses left after the drone choice explain ward cargo inside closed Field notes', () => {
  const sentence = 'Cargo taken in the ward is not replaced if you lose it. What you leave in a container stays there.';
  for (const [mode, outcome, lift, lost, expected] of [
    ['chapter', 'dead', ['a'], 1, true], ['chapter', 'dead', ['a','b'], 0, false],
    ['chapter', 'extracted', null, 0, false], ['raid', 'dead', null, 2, false],
  ]) {
    const { p, d, game } = outing(outcome, lift ? 'courier' : null, undefined, mode);
    if (lift) { assert.ok(p.pendingLift); assert.ok(resolveLift(p, lift).ok); }
    assert.equal(d.lost, lost); showDebrief(game, d);
    const notes = el.innerHTML.match(/<details class="(?:resultBrief|wardNotes)" data-ui-mode="Read"><summary>Field notes<\/summary>(.*?)<\/details>/s);
    assert.ok(notes); assert.equal(notes[1].includes(sentence), expected);
    assert.ok(!front().includes(sentence));
  }
});

test('reloaded lift and closed debrief show the same fatal attack; the lift only previews its selection', () => {
  const { p, game } = outing('dead', 'courier');
  const bytes = new Map(), storage = { setItem: (k,v) => bytes.set(k,v), getItem: k => bytes.get(k), removeItem: k => bytes.delete(k) };
  saveProfile(storage, p); game.profile = loadProfile(storage);
  showLift(game);
  assert.ok(text(el.innerHTML.split('class="lift"')[0]).includes(fatalLabel));
  assert.equal(document.activeElement.dataset.act, 'lift');
  assert.doesNotMatch(text(el.innerHTML), /Cargo lost \d/);
  resolveLift(game.profile, ['a']); showDebrief(game, game.profile.lastDebrief);
  assert.ok(front().includes(fatalLabel)); assert.ok(front().includes('Circle past the edge of the marked arc'), 'one matching Slash counter is visible');
  assert.equal((el.innerHTML.split('<details')[0].match(/class="resultCounter"/g) || []).length, 1);
  assert.equal(document.activeElement.dataset.act, 'hub');
});

test('the closed card offers an affordable repair at the exact price or free practice one Cash below it', () => {
  const { p, d, game } = outing('dead');
  const gear = p.equipped.weapon = { ...p.equipped.weapon, uid: 'worn', starter: false, cond: 25 };
  const cost = repairCost(gear); p.cash = cost - 1;
  showDebrief(game, d); assert.match(front(), /Practice range/i); assert.doesNotMatch(text(el.innerHTML), /Enhance your weapon/);
  click('next'); assert.equal(game.rangeFrom, 'hub'); assert.equal(p.cash, cost - 1);
  p.cash = cost; showDebrief(game, d); assert.match(front(), new RegExp(`Repair.*${cost}`, 'i'));
  click('next'); assert.equal(game.hubPanel, 'armory'); assert.equal(game.hubSel, gear.uid);
  assert.match(el.innerHTML, /data-act="repair" data-uid="worn"/);
  assert.equal(gear.cond, 25); assert.equal(p.cash, cost, 'opening the quote never spends');
});

test('abandon is not a kill; an old result never borrows a cause from another raid', () => {
  const { d, game } = outing('dead');
  d.cause = { kind: 'abandon', source: 'Raid abandoned', monster: null };
  showDebrief(game, d); assert.match(front(), /Raid abandoned/i); assert.doesNotMatch(front(), /KILLED IN ACTION/i);
  const old = { ...d }; delete old.cause;
  showDebrief(game, old); assert.doesNotMatch(front(), /abandoned|Husk · Slash/i); assert.ok(!el.innerHTML.includes('class="resultCounter"'));
  old.cause = { kind: 'unknown', source: 'Unidentified event', monster: null };
  showDebrief(game, old); assert.ok(front().includes('Unidentified event')); assert.ok(!el.innerHTML.includes('class="resultCounter"'));
});

for (const outcome of ['dead', 'extracted']) test(`${outcome} receipt accounts for resource-only cargo, pocket and packed medicine, and an empty drone flight`, () => {
  const { p, d, game } = outing(outcome, 'hauler', r => {
    r.player.inv = []; r.player.credits = 0;
    for (const [i, resource] of ['sample', 'sample', 'core'].entries()) {
      assert.ok(r.addInv({ uid: `resource${i}`, kind: 'resource', resource, value: 0, w: 1, h: 1 }));
    }
    while (r.player.pockets.includes(null)) assert.ok(r.addInv(r.medkit('field')));
    assert.ok(r.addInv(r.medkit('trauma'))); assert.equal(r.player.inv.filter(i => i.kind === 'med').length, 1);
  });
  const win = outcome === 'extracted';
  showDebrief(game, d); assert.match(front(), /Cargo (?:lost|kept) 0/);
  assert.ok(front().includes(`Lab Samples 2 ${win ? 'kept' : 'lost'}`));
  assert.ok(front().includes(`Boss Cores 1 ${win ? 'kept' : 'lost'}`));
  assert.match(front(), /Unused medkits expired 5\b/);
  assert.equal(front().includes('Drone spent Hauler Drone'), !win);
  assert.equal(p.bay?.drone ?? null, win ? 'hauler' : null);
  assert.equal(p.pendingLift, null); assert.deepEqual([p.samples, p.cores], win ? [4, 1] : [2, 0]);
});

test('a raid that names a mismatched drone does not report spending the fitted one', () => {
  const { p, d, game } = outing('dead', 'courier', (_r, p) => { p.bay.drone = 'hauler'; });
  showDebrief(game, d); assert.equal(p.bay.drone, 'hauler');
  assert.doesNotMatch(text(el.innerHTML), /Drone spent|Courier Drone lifted/);
});

test('cargo values use the public sealed bid after order pieces are removed, including a partial legacy lift', () => {
  const seal = { uid: 'sealed', kind: 'gear', name: 'Hidden affix prize', unid: true, rarity: 2, ilvl: 12, value: 98765, w: 2, h: 2 };
  const prepare = r => {
    r.ops = { list: [{ id: 'delivery', type: 'deliver', left: 1 }] };
    r.player.inv = [{ ...seal }, { uid: 'private', kind: 'loot', value: 45, name: 'Power Cell' },
      { uid: 'command', key: 'cell', kind: 'loot', name: 'Power Cell', value: 7000 }];
  };
  for (const outcome of ['extracted', 'dead', 'curfew']) {
    const { p, d, game, r } = outing(outcome, outcome === 'curfew' ? 'courier' : null, prepare);
    const publicTotal = worth(seal) + 45;
    assert.equal(r.result.value, publicTotal + 7000, 'carried value includes the command-owned piece');
    if (p.pendingLift) {
      // A save from before value receipts still has the original frozen cargo. Its other
      // missing counters are unknowable; the player must not see them invented as zero.
      delete d.lostCargoValue; delete d.keptCargoValue; delete d.expiredMeds; delete d.spentDrone;
      assert.ok(resolveLift(p, ['sealed']).ok);
    }
    showDebrief(game, d);
    const kept = outcome === 'extracted' ? publicTotal : outcome === 'curfew' ? worth(seal) : 0;
    assert.ok(front().includes(`Cargo kept ${d.kept} · value ${kept}`));
    assert.ok(front().includes(`Cargo lost ${d.lost} · value ${publicTotal - kept}`));
    assert.doesNotMatch(text(el.innerHTML), /98765|Hidden affix prize/);
    if (outcome === 'curfew') { assert.doesNotMatch(front(), /Unused medkits/); assert.match(front(), /Drone spent Courier Drone/); }
  }
});

test('a vehicle trigger translates its nested monster name without changing the saved cause', () => {
  const { d, game } = outing('dead');
  const source = 'Vehicle explosion (Bloat · Spit)';
  d.cause = { kind: 'vehicle', source };
  try {
    setLanguage('zh-CN');
    showDebrief(game, d);
    assert.ok(front().includes(`(${t('Bloat')} · ${t('Spit')})`));
    assert.equal(d.cause.source, source);
  } finally { setLanguage('en'); }
});
