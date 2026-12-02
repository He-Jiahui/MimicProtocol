import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLASSES, ITEM_IDS, SLOTS, SELLABLES } from '../src/sim/data.js';
import { icon, itemArt, artCell, HUD_ATLASES, MASK_SHEETS } from '../src/ui/icons.js';
import { symbolOf, symbolHTML, legendHTML, markerStyle } from '../src/ui/map-symbols.js';
import { Hud, statusChipHtml } from '../src/ui/hud.js';
import { bagHtml } from '../src/ui/bag.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';

const world = generateWorld(20261125);
const sandbox = () => new Raid({ world, seed: 3, mode: 'sandbox' });

test('every live skill and inventory item has a distinct atlas cell', () => {
  const skills = Object.values(CLASSES).flatMap(cls => cls.skills.map(s => s.behavior));
  for (const keys of [[...skills, 'scan'], [...ITEM_IDS, 'medkit']]) {
    const cells = keys.map((k) => icon(k));
    assert.ok(cells.every(Boolean), 'missing art for a live entry');
    assert.equal(new Set(cells).size, keys.length, 'two entries share a cell');
  }
});

test('no hand-drawn vector glyph is left: every icon is a cell of a WebP atlas', () => {
  const skills = Object.values(CLASSES).flatMap(cls => cls.skills.map(s => s.behavior));
  for (const key of [...skills, ...SLOTS.map((s) => 'slot_' + s), 'boss', 'web', 'suppressed']) assert.ok(!icon(key).includes('<svg'), key);
  for (const path of Object.values(HUD_ATLASES)) {
    assert.match(path, /\.webp$/, `${path} is a raster atlas`);
    const bytes = readFileSync(new URL('../' + path, import.meta.url));
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'RIFF'); assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP');
  }
  for (const sheet of MASK_SHEETS) assert.ok(HUD_ATLASES[sheet], `${sheet} has a file`);
});

test('a sealed piece shows its own picture, never a question mark or a crate', () => {
  for (const slot of SLOTS) {
    const sealed = { kind: 'gear', slot, rarity: 3, unid: true }, open = { ...sealed, unid: false };
    assert.equal(itemArt(sealed), 'slot_' + slot);
    assert.equal(itemArt(sealed), itemArt(open), 'processing does not change the picture');
  }
  const pictures = [...SELLABLES.map((s) => ({ kind: 'loot', name: s.name })), { kind: 'pack' }, { kind: 'drone', unid: true }, { kind: 'med' },
    { kind: 'resource', resource: 'sample' }, { kind: 'resource', resource: 'core' }].map(itemArt);
  for (const key of pictures) assert.ok(artCell(key), `${key} has a cell`);
  assert.ok(!pictures.includes('unknown') && !pictures.includes('sealed_gear') && !pictures.includes('loot'));
  // In the raid bag the sealed weapon is drawn as a weapon, on its quality plate; its label is
  // only the quality (item 8 keeps labels on pieces of two or more cells), never the name.
  const raid = sandbox(), it = { uid: 'sw', kind: 'gear', slot: 'weapon', rarity: 3, ilvl: 40, unid: true, affixes: [], name: 'Anomalous Launcher', value: 400 };
  assert.ok(raid.addInv(it, { x: 0, y: 0, r: 0 }));
  const piece = bagHtml(raid).match(/<div class="piece[^"]*" data-uid="sw"[^>]*>(.*?)<\/div>/);
  assert.ok(piece, 'the piece is drawn');
  assert.ok(piece[0].includes('sealed'), 'marked sealed');
  assert.equal(piece[1], `${icon('slot_weapon')}<span>Prototype</span>`, 'the picture, then only the quality');
  assert.ok(!piece[0].includes('Anomalous Launcher') && !piece[0].includes('Launcher'), 'the name stays sealed');
});

test('map pins are pictures: the boss gate is a demon, each kind its own cell', () => {
  assert.equal(symbolOf('boss').art, 'boss');
  assert.equal(artCell('boss').sheet, 'mark');
  assert.equal(markerStyle({}, { kind: 'boss' }).shape, 'boss');
  const shapes = ['comm', 'event', 'job', 'extract', 'key', 'door', 'task', 'boss', 'broker', 'nest', 'shrine', 'terminal', 'passage', 'cache', 'spindle', 'pin', 'scene', 'underground', 'lift', 'tower'];
  const arts = shapes.map((s) => symbolOf(s).art);
  assert.ok(arts.every(artCell), 'every pin has a cell');
  assert.equal(new Set(arts).size, shapes.length, 'no two kinds share a picture');
  assert.match(symbolHTML({ shape: 'boss', color: '#ff2e9a' }), /class="siteSymbol art art-mark".*color:#ff2e9a/);
  assert.ok(!legendHTML().includes('<svg'));
});

test('statuses are pictures: the chip names itself first, then keeps the picture and its readout', () => {
  const raid = sandbox(), p = raid.player;
  Object.assign(p, { webT: 2, vNumbT: 1, trafficT: 3, sapT: 1, vDrainT: 2, vDrain: 3, vSlowT: 1, vSusT: 1, reels: 1, braceUntil: raid.time + 5, wreckage: 2, descentLines: 1 });
  const chips = Hud.prototype.statusChips.call({}, raid);
  assert.ok(chips.length >= 11);
  for (const [, col, art] of chips) { assert.ok(artCell(art), `${art} has a cell`); assert.equal(artCell(art).sheet, ['spindle_reel', 'wickerbrace_ampoule', 'seam_wreckage', 'descent_line'].includes(art) ? 'bonus' : 'status'); assert.match(col, /^#/); }
  assert.equal(new Set(chips.map(([, , art]) => art)).size, chips.length, 'one picture per status');
  const named = statusChipHtml('SLOWED', '#7ad7ff', 'slowed', '', true), quiet = statusChipHtml('WRECKAGE x2', '#60e8c7', 'seam_wreckage', '×2', false);
  assert.match(named, /class="chip named"/); assert.match(quiet, /class="chip"/);
  assert.ok(quiet.includes('<b>×2</b>') && quiet.includes(icon('seam_wreckage')) && quiet.includes('aria-label="WRECKAGE x2"'));
  // The hostile statuses drawn over a target have pictures too.
  for (const key of ['suppressed', 'exposed', 'marked', 'offset_mark', 'venom', 'plague', 'fray', 'bleed']) assert.equal(artCell(key)?.sheet, 'effect', key);
});

test('sealed loot uses its own art on the pickup toast without publishing its roll', () => {
  const raid = sandbox(), gear = { uid: 'sealed', kind: 'gear', unid: true, name: 'Secret roll', rarity: 2, ilvl: 30, slot: 'head' };
  for (const it of [gear, { uid: 'case', name: 'Sealed Drone Case', kind: 'drone', drone: 'hauler', unid: true }]) {
    raid.addInv(it);
    const evt = raid.events.filter(e => e.t === 'loot').at(-1);
    let html; Hud.prototype.handleEvents.call({ raid, toast(col, render) { html = render(); } }, [evt]);
    assert.ok(html.includes(icon(it === gear ? 'slot_head' : 'drone_hauler')));
    assert.doesNotMatch(html, /Secret roll|Hauler/); assert.equal(evt.item.affixes, undefined);
  }
});
