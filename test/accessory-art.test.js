import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, UNIONS } from '../src/sim/accessory-data.js';
import { fuse, station } from '../src/sim/accessory-draft.js';
import { accessoryGrid, discardControls } from '../src/ui/accessories.js';
import { Hud } from '../src/ui/hud.js';
import { artCell, icon } from '../src/ui/icons.js';
import { meterArt } from '../src/ui/meter-art.js';
import { raidBonusArt } from '../src/ui/raid-bonus-art.js';

const empty = () => ({ classId: 'rifleman', accessoryRows: { weapon: [], armor: [] }, items: {}, links: [], ready: [] });
const rows = { ...ITEMS, ...UNIONS };

test('every drawable accessory and union has a unique new picture in the actual choice card', () => {
  const elements = {}, previous = globalThis.document;
  const stub = () => ({
    children: [], innerHTML: '', textContent: '', onclick: null,
    classList: { add() {}, remove() {}, contains() { return false; } },
    querySelector: () => null,
    querySelectorAll: () => [],
    focus() {},
  });
  globalThis.document = { getElementById: id => elements[id] ??= stub(), activeElement: null };

  try {
    const pictures = new Set();
    for (const [id, item] of Object.entries(rows)) {
      assert.equal(raidBonusArt(id), id, id);
      const cell = artCell(id), picture = icon(id);
      assert.ok(cell && picture, id);
      assert.ok(!['item', 'gear', 'signal', 'stores'].includes(cell.sheet), `${id} still uses a legacy cell`);
      assert.ok(!pictures.has(picture), `${id} duplicates a different bonus`);
      pictures.add(picture);
      // Station donors and practice pairs supply only an id, name and description, unlike ordinary drafts.
      const choice = { title: 'Offer', ids: [id], cards: { [id]: { name: item.name, desc: item.desc } } };
      Hud.prototype.openChoice.call({ raid: { choice }, focusChoice() {} });
      const html = elements.choiceCards.innerHTML;
      assert.ok(html.includes(`<span class="g">${picture}</span><span class="t">${item.name}</span>`), id);
      if (UNIONS[id]) assert.ok(html.includes(`${ITEMS[item.weapon].name} + ${ITEMS[item.armor].name}`), id);
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test('accessories keep their pictures when drafted, carried, discarded and announced', () => {
  for (const [id, item] of Object.entries(ITEMS)) {
    const p = empty(), picture = icon(id);
    p.items[id] = 1; p.accessoryRows[item.category].push(id);
    for (const surface of ['hud', 'bag', 'draft']) {
      assert.ok(accessoryGrid(p, surface).includes(`${picture}<b>1</b>`), `${id}: ${surface}`);
    }
    assert.ok(discardControls(p, [id]).includes(`${picture} ${item.name}`), id);
    let toast;
    Hud.prototype.handleEvents.call({ cache: {}, toast(_, render) { toast = render(); } }, [{ t: 'item', id, ...item, count: 1 }]);
    assert.ok(picture && toast.includes(picture) && toast.includes(item.name), id);
  }
});

test('linked recipes, fusion toasts and attributed combat events use their own source pictures', () => {
  for (const [id, u] of Object.entries(UNIONS)) {
    const p = empty(), picture = icon(id);
    for (const member of [u.weapon, u.armor]) { p.items[member] = 4; p.accessoryRows[ITEMS[member].category].push(member); }
    let evt, html;
    assert.ok(fuse({ player: p, acc: { charges: {} }, toast(text, col, icon) { evt = { t: 'toast', text, col, icon }; } }, id), id);
    Hud.prototype.handleEvents.call({ toast(_, render) { html = render(); } }, [evt]);
    assert.ok(picture && html.includes(picture) && html.includes(`Linked: ${u.name}`), id);
    assert.ok(accessoryGrid(p, 'bag').includes(`${picture} <b>${u.name}</b>`), id);
  }
  for (const [id, category] of Object.entries({
    split_filament: 'dealt', follow_charge: 'dealt', aftershock_lattice: 'dealt', meridian_pulse: 'dealt',
    thermite_thread: 'dealt', thorn_mesh: 'dealt', echo_step: 'dealt', open_interval: 'dealt',
    return_draw: 'healing', quiet_suture: 'healing', banked_pulse: 'healing',
  })) assert.equal(meterArt(rows[id].name, category), id, `${category}: ${rows[id].name}`);
});

// Exercise the transaction through the station. The action button is named Confirm;
// its picture must follow the public subject even when the eventual award is blind.
test('station confirmations picture the known link, press recipient or surrendered reprint donor', () => {
  const elements = {}, previous = globalThis.document;
  const stub = () => ({
    children: [], innerHTML: '', textContent: '', onclick: null,
    classList: { add() {}, remove() {}, contains() { return false; } },
    querySelector: () => null,
    querySelectorAll: () => [],
    focus() {},
  });
  globalThis.document = { getElementById: id => elements[id] ??= stub(), activeElement: null };

  try {
    for (const [kind, selections, pictured] of [
      ['compactor', ['cage_current'], 'cage_current'],
      ['compactor', ['split_filament','follow_charge'], 'follow_charge'],
      ['reprinter', ['split_filament'], 'split_filament'],
    ]) {
      const player = empty(); Object.assign(player.items,{split_filament:4,thorn_mesh:4,follow_charge:1});
      player.ready.push('cage_current');
      const raid = { player, offerChoice(title,ids,pick,cards){ this.choice={title,ids,pick,cards}; } };
      station(raid, {kind,state:'known'});
      for (const id of selections) { assert.ok(raid.choice.ids.includes(id)); raid.choice.pick(id); }
      Hud.prototype.openChoice.call({raid,focusChoice(){}});
      const html=elements.choiceCards.innerHTML;
      assert.ok(html.includes(`<span class="g">${icon(pictured)}</span><span class="t">Confirm</span>`),kind);
      assert.equal((html.match(/class="art art-bonus"/g)||[]).length,1,'no fictional result or item on Keep');
    }
  } finally { if(previous===undefined) delete globalThis.document; else globalThis.document=previous; }
});
