import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { SENSORS, EFFECTORS, PIECES } from '../src/sim/accessory-data.js';
import { discardDraft, station, strike } from '../src/sim/accessory-draft.js';
import { startBoss, bossKilled } from '../src/sim/boss.js';
import { wagerResult } from '../src/sim/events.js';
import { bagHtml } from '../src/ui/bag.js';
import { chargeStrip } from '../src/ui/accessories.js';
import { Hud } from '../src/ui/hud.js';
import { message, t } from '../src/i18n/index.js';

const world = generateWorld(20261125);
const room = (seed = 12, mode = 'raid') => new Raid({ world, seed, mode });
const catalogs = { sensor: SENSORS, effector: EFFECTORS };
const ids = (side, n) => Object.keys(catalogs[side]).slice(0, n);
const give = (r, id, level = 1) => assert.ok(r.giveItem(id, true, level), `grant ${id}`);
const fill = (r, side, n = 6) => ids(side, n).forEach(id => give(r, id));
function pick(r, id) {
  const index = r.choice.ids.indexOf(id);
  assert.notEqual(index, -1, `missing card ${id}`);
  r.pickChoice(index);
}
function checkCap(r, side, title, width, floor) {
  const where = `${t(title)} / ${side} / seed ${r.seed}`;
  assert.equal(t(r.choice?.title), t(title), where);
  assert.deepEqual([r.choice.draft.width, r.choice.draft.floor], [width, floor], where);
  assert.equal(r.choice.ids.length, width, where);
  const inventory = r.player.items, levels = r.choice.ids.filter(id => catalogs[side][id]);
  assert.equal(Object.keys(inventory).filter(id => catalogs[side][id]).length, 6, where);
  assert.ok(levels.length > 0, `${where}: no level card from capped side`);
  for (const id of levels) {
    assert.ok(inventory[id], `${where} offered fresh ${id}`);
    const card = r.choice.cards[id];
    assert.equal(card.category, side, where);
    assert.ok(card.gain > 0, `${where}: ${id} is not a level card`);
    assert.ok(t(card.tag).includes(`Lv ${inventory[id]} → ${inventory[id] + card.gain}`), where);
  }
  return levels[0];
}

// Settle an owned card after each open: levels may rise, but the identities on the capped side
// and the empty opposite side stay fixed. Each source sees 200 independently seeded runs.
for (const side of Object.keys(catalogs)) {
  test(`all reward sources respect six ${side} types across 200 seeds`, () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = room(seed), q = r.quality(), level = message('LEVEL {level}: choose an upgrade', { level: 2 });
      fill(r, side);
      const sources = [
        [level, 3, 0, q, { level: 2 }],
        ['Accessory Case', 3, 1, q, { prize: 'elite:1' }], ['Accessory Case', 3, 3, q, { prize: 'titan:1' }],
        ['Supply Cache', 2, 0, q * .85, { price: r.cachePrice }], ['Signal Shrine', 3, 1, q], ['Boss Cache', 3, 3, q],
        ['Greed Shrine', 3, 3, q], ['SIREN CACHE: choose one', 3, 1, q], ['SUPPLY DROP: choose one', 2, 1, q],
        ['CURSED CACHE: choose one', 2, 3, q], ['STATIC SHRINE: choose one', 3, 1, q],
        ['Wager prize', 3, 3, q], ['Wager prize', 3, 1, q],
      ];
      for (const source of sources) {
        r.draft(...source);
        pick(r, checkCap(r, side, ...source.slice(0, 3)));
      }
      const script = room(seed, seed % 2 ? 'chapter' : 'prologue');
      fill(script, side);
      script.draft('Scripted choice', 2, 1, 1, { scripted: true });
      checkCap(script, side, 'Scripted choice', 2, 1);
    }
  });

  test(`six real reward entry points respect a capped ${side} side`, () => {
    const r = room(), p = r.player, poi = { x: p.x, z: p.z, zone: r.zone };
    fill(r, side);
    const settle = (...source) => pick(r, checkCap(r, side, ...source));
    r.addXp(r.xpNeed(1)); settle('LEVEL 2: choose an upgrade', 3, 0);
    r.dropCase(p, 3, r.quality(), 'titan:cap', true); r.updatePickups(.4); settle('Accessory Case', 3, 3);
    p.credits = r.cachePrice;
    r.completeInteract({ type: 'cache', poi, st: {} }); settle('Supply Cache', 2, 0);
    r.completeInteract({ type: 'shrine', poi, st: {} }); settle('Signal Shrine', 3, 1);
    startBoss(r); bossKilled(r, r.boss.e); settle('Boss Cache', 3, 3);
    wagerResult(r, { id: 'wager', zone: r.zone, uses: 1 }, 0); settle('Wager prize', 3, 3);
  });

  test(`Reprinter replaces one of six ${side} types without reviving a strike (200 seeds)`, () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = room(seed), p = r.player, site = { kind: 'reprinter', state: 'known', uses: 0 };
      fill(r, side);
      const donor = ids(side, 6)[seed % 6], alreadyStruck = ids(side, 7)[6], before = p.items;
      strike(p, alreadyStruck);
      station(r, site); pick(r, donor);
      assert.deepEqual(p.items, before, 'selection alone spends nothing');
      pick(r, 'confirm');
      const after = Object.keys(p.items), replacements = after.filter(id => !before[id]);
      assert.equal(after.length, 6); assert.equal(replacements.length, 1); assert.equal(site.uses, 1);
      assert.ok(catalogs[side][replacements[0]]); assert.notEqual(replacements[0], alreadyStruck);
      assert.ok(!after.includes(donor)); assert.deepEqual(p.struck, [alreadyStruck, donor]);
    }
  });
}

test('a capped Ward Meter can level only with a shield source', () => {
  for (const shield of [false, true]) {
    let seen = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const r = room(seed); fill(r, 'sensor', 5); give(r, 'ward_meter');
      if (shield) give(r, 'ward_cell');
      r.draft('Reward'); if (r.choice.ids.includes('ward_meter')) seen++;
    }
    assert.equal(seen > 0, shield, `shield=${shield}, seen=${seen}`);
  }
});

test('both caps admit only owned piece cards and preserve the ready Assemble card', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const r = room(seed); fill(r, 'sensor'); fill(r, 'effector');
    give(r, 'bore_tap', 3); give(r, 'burn_thread', 3);
    r.draft('Boss Cache', 3, 3);
    const pieces = r.choice.ids.filter(id => PIECES[id]);
    assert.equal(pieces.length, 3); assert.ok(pieces.every(id => r.player.items[id] && r.choice.cards[id].gain > 0));
    assert.equal(r.choice.cards.kiln_shell?.union, 'kiln_shell'); assert.ok(r.choice.ids.includes('kiln_shell'));
  }
});

test('a raid opens its first level draft at zero owned pieces', () => {
  const r = room(); r.addXp(r.xpNeed(1));
  assert.equal(r.choice.draft.first, true); assert.equal(r.player.itemCount, 0);
});

test('a second queued reward sees the sixth sensor taken from the first reward', () => {
  let checked = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const r = room(seed); fill(r, 'sensor', 5);
    r.draft('First'); r.draft('Second'); assert.equal(r.rewards.length, 1);
    const sixth = r.choice.ids.find(id => SENSORS[id] && !r.player.items[id]);
    if (!sixth) continue;
    pick(r, sixth); checkCap(r, 'sensor', 'Second', 3, 0); checked++;
  }
  assert.ok(checked > 0, 'at least one seed must let the first card fill the sixth socket');
});

test('redraw rechecks the retained side and fills an illegal retained offer with Field Stipend', () => {
  const r = room(); fill(r, 'sensor'); r.draft('Supply Cache', 2);
  const stale = r.choice.ids.find(id => EFFECTORS[id]); assert.ok(stale);
  strike(r.player, stale); // Force a change that is normally impossible while the choice is open.
  assert.ok(discardDraft(r, 'trigger_cam'));
  assert.ok(!r.choice.ids.includes(stale)); assert.ok(r.choice.ids.includes('stipend'));
  assert.equal(r.choice.cards.stipend.name, 'Field Stipend'); assert.equal(r.choice.ids.length, 2);
  assert.match(choiceMarkup(r).cards,/data-inspect="stipend"/,'a hold must also protect the non-piece pick');
});

const capLine = side => `All 6 ${side} types owned: only owned ${side}s are offered. Remove one to make room.`;
const occurrences = (s, text) => s.split(text).length - 1;
const text = html => html.replace(/<[^>]*>/g, '');
function choiceMarkup(r) {
  const previous = globalThis.document, els = {};
  globalThis.document = { getElementById: id => els[id] ??= {
    classList: { contains: () => false, add(){}, remove(){} }, querySelectorAll: () => [],
  }};
  try {
    Hud.prototype.openChoice.call({ raid: r, focusChoice(){} });
    return { above: els.choiceAccessories.innerHTML, cards: els.choiceCards.innerHTML, discard: els.choiceDiscard.innerHTML };
  } finally { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; }
}

test('the bag header uses owned counts, and only capped sides get their explanation', () => {
  for (const [s, e] of [[0, 0], [5, 4], [6, 4], [2, 6], [6, 6]]) {
    const r = room(); fill(r, 'sensor', s); fill(r, 'effector', e);
    const html = bagHtml(r), header = html.slice(html.indexOf('class="rigHeading"'), html.indexOf('class="rigLinks"'));
    assert.ok(text(header).includes(`Sensors ${s}/6 · Effectors ${e}/6`), `${s},${e}: missing rig header count`);
    assert.equal(occurrences(text(html), capLine('sensor')), Number(s === 6));
    assert.equal(occurrences(text(html), capLine('effector')), Number(e === 6));
  }
});

test('strike history is ordered under the bag rig and identifies the affected recipe in text', () => {
  const r = room(); fill(r, 'sensor');
  strike(r.player, 'quiet_ear'); strike(r.player, 'frost_vent');
  const html = bagHtml(r), history = 'Struck this raid: Quiet Ear, Frost Vent';
  assert.ok(text(html).includes(history), 'strike list follows removal order');
  assert.ok(html.indexOf(history) > html.indexOf('class="rigLinks"'));
  const recipes = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(m => text(m[1]));
  assert.ok(recipes.find(s => s.includes('Shatter Veil') && s.includes('Unavailable this raid: Quiet Ear was struck')));
  assert.ok(recipes.find(s => s.includes('Cold Bus') && s.includes('Unavailable this raid: Frost Vent was struck')));
  assert.ok(recipes.find(s => s.includes('Kiln Shell') && !s.includes('Unavailable this raid')));
  const strip = chargeStrip(r.player, r.time); assert.ok(!strip.includes('Struck this raid:') && !strip.includes(capLine('sensor')));
});

test('a draft presents each capped-side notice once outside the folded rig, and no strike history', () => {
  for (const [s, e] of [[5, 4], [6, 4], [2, 6], [6, 6]]) {
    const r = room(); fill(r, 'sensor', s); fill(r, 'effector', e); strike(r.player, 'quiet_ear');
    r.draft('Reward'); const { above, cards, discard } = choiceMarkup(r);
    const open = text(above.replace(/<details\b[^>]*>[\s\S]*?<\/details>/g, ''));
    const all = text(above + cards + discard);
    for (const [side, count] of [['sensor', s], ['effector', e]]) {
      assert.equal(occurrences(open, capLine(side)), Number(count === 6), `${side} notice before cards`);
      assert.equal(occurrences(all, capLine(side)), Number(count === 6), `${side} notice not repeated`);
    }
    assert.ok(!all.includes('Struck this raid:'));
  }
});
