import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKS } from '../src/sim/data.js';
import { MEDS } from '../src/sim/meds.js';
import { kindContents } from '../src/sim/containers.js';
import { MAX_SPRITES } from '../src/render/gpu.js';
import { Scene } from '../src/render/scene.js';
import { FX } from '../src/render/field-events.js';
import { Hud } from '../src/ui/hud.js';
import { itemArt, icon, artCell } from '../src/ui/icons.js';
import { meterArt } from '../src/ui/meter-art.js';
import { groundLootLabels } from '../src/ui/ground-loot.js';
import { departureBagHtml } from '../src/ui/bag.js';

const ground = (p, pickups) => groundLootLabels({ player: p, pickups, bodyY: () => 0, cargoReachable: () => true }, {
  toScreen(x, y, z, W, H, point) { point[0] = W / 2; point[1] = H / 2; return true; },
}, 600, 400, false, name => name.length * 7);

test('every ready dose keeps its grade in the pocket, world, refillable HUD slot and healing meter', () => {
  const values = new Map(), documentBefore = globalThis.document;
  globalThis.document = { getElementById: () => ({ parentElement: { setAttribute() {}, querySelector: () => ({ setAttribute() {} }) } }) };
  const p = { pockets: [], medkits: 1 }, raid = { player: p, asp: new Set(), healingFactor: () => 1 };
  const hud = { raid, cache: {}, tips: {}, set(id, prop, value) { values.set(id, value); }, tip: { classList: { contains: () => true } } };
  try {
    for (const [quality, spec] of Object.entries({ ...MEDS, prologue: { name: 'Medkit' } })) {
      const kit = { uid: 'kit', kind: 'med', quality, name: spec.name }, key = `med_${quality}`;
      p.pockets = [kit];
      assert.equal(itemArt(kit), key);
      assert.equal(artCell(key)?.sheet, 'bonus', key);
      Hud.prototype.updateMedSlot.call(hud);
      assert.equal(values.get('medArt'), icon(key));
      assert.equal(meterArt(spec.name, 'healing'), key);
      assert.equal(ground({ x: 0, z: 0 }, [{ x: 0, z: 0, kind: 'med', item: kit }])[0].art, key);
      assert.match(departureBagHtml({ pack: { kind: 'pack', pack: 'issue', ...PACKS.issue }, pockets: [kit], kg: 1, loadMul: 1, speed: 6 }), new RegExp(`aria-label="${spec.name}"[^>]*>${icon(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    }
    // A full belt and a healing modifier affect different facts. Preserve the underlying
    // dose/time and full pocket count in detail; use only the next actual percentage on the rail.
    const stabilizer = {kind:'med',quality:'stabilizer',name:MEDS.stabilizer.name};
    p.pockets = Array(16).fill(stabilizer); p.medkits = 16;
    raid.healingFactor = () => .6; raid.asp.add('quickdraw');
    Hud.prototype.updateMedSlot.call(hud);
    assert.equal(values.get('medCount'),'×16'); assert.equal(values.get('medQuality'),'48%');
    assert.match(hud.tips['skill-med'],/Stabilizer Medkit/);
    assert.match(hud.tips['skill-med'],/16\/16/); assert.match(hud.tips['skill-med'],/48% of maximum health over 0.54 s/);
    p.pockets = [null]; p.medkits = 0;
    Hud.prototype.updateMedSlot.call(hud);
    assert.equal(values.get('medArt'), icon('medkit'), 'empty slot is not a grade on hand');
    assert.equal(values.get('medQuality'), ''); assert.equal(values.get('medCount'), '×0');
  } finally { if (documentBefore) globalThis.document = documentBefore; else delete globalThis.document; }
});

test('floor packs show their actual capacity grade; sealed accessory cases never preview the draft', () => {
  for (const [id, spec] of Object.entries(PACKS)) {
    const pack = { kind: 'pack', pack: id, ...spec }, key = `pack_${id}`;
    const [row] = ground({ x: 0, z: 0 }, [{ x: 0, z: 0, kind: 'pack', item: pack }]);
    assert.equal(row.art, key);
    assert.match(row.label, new RegExp(`${spec.w * spec.h} cells`));
    assert.equal(artCell(key).sheet, 'bonus');
  }
  const [row] = ground({ x: 0, z: 0 }, [{ x: 0, z: 0, kind: 'case', rarity: 2 }]);
  assert.equal(row.art, 'accessory_case'); assert.equal(row.label, 'Rare Accessory Case');
});

test('field pickups send their actual atlas coordinates to the depth-tested sprite pass', () => {
  const calls = [], scene = { r: { bonusLoaded: true }, ns: 0, sprite: (...args) => calls.push(args) };
  const draw = Scene.prototype.bonusPicture.bind(scene);
  for (const key of ['xp', 'accessory_case', 'blade_fragment', 'seam_wreckage', 'med_prologue', 'pack_patrol']) {
    assert.equal(draw(key, { x: 3, z: 5 }, 0.5, 0.3), true);
    const cell = artCell(key);
    assert.deepEqual(calls.at(-1), [3, 0.5, 5, 0.3, 1, 1, 1, FX.bonusPickup, cell.x, cell.y]);
  }
  scene.ns = MAX_SPRITES;
  assert.equal(draw('xp', { x: 3, z: 5 }, 0.5, 0.3), false, 'budget exhausted: keep physical marker');
  scene.ns = 0; scene.r.bonusLoaded = false;
  assert.equal(draw('med_prologue', { x: 3, z: 5 }, 0.5, 0.3), false, 'atlas pending: keep physical marker');
  scene.r.bonusLoaded = true;
  assert.equal(draw('boss_core', { x: 3, z: 5 }, 0.5, 0.3), false, 'ordinary cargo keeps its physical marker');
});

test('fall supplies display the same item from search receipt through the status strip', () => {
  const events = [], p = { descentLines: 1, reels: 0, wreckage: 2 }, raid = { player: p, time: 2, enemies: [], toast: (...args) => events.push(args) };
  kindContents(raid, { kind: 'braceKit' }, {}); kindContents(raid, { kind: 'reelBox' }, {});
  assert.deepEqual(events.map(e => e[2]), ['wickerbrace_ampoule', 'spindle_reel']);
  const chips = Hud.prototype.statusChips.call({}, raid).map(c => c[2]);
  assert.deepEqual(chips, ['spindle_reel', 'wickerbrace_ampoule', 'seam_wreckage', 'descent_line']);
  chips.forEach(key => assert.equal(artCell(key)?.sheet, 'bonus', key));
});

test('idle ground bonus art and its fallback settle without erasing the case grade', () => {
  const pickups = [
    {kind:'xp', amount:6}, {kind:'case', rarity:1}, {kind:'case', rarity:3},
    {kind:'med', item:{kind:'med',quality:'field'}}, {kind:'pack',item:{kind:'pack',pack:'patrol'}},
  ].map(k => ({id:7, x:3, z:5, ...k}));
  for (const loaded of [true, false]) {
    const calls = [], scene = { r:{bonusLoaded:loaded}, ns:0, bonusPicture:Scene.prototype.bonusPicture };
    for (const name of ['sprite','box','emit','glow','streak']) scene[name] = (...args) => calls.push([name,...args]);
    function draw(k, t) { calls.length=0; Scene.prototype.drawPickup.call(scene,k,t); return [...calls]; }
    for (const k of pickups) {
      const first = draw(k, 0);
      assert.ok(first.some(([name]) => name === (loaded ? 'sprite' : 'box')), k.kind);
      assert.deepEqual(draw(k, .37), first, `${k.kind}: same position, flare and fallback pose when idle`);
    }
    const beam = k => draw(k, 0).find(([name]) => name === 'streak');
    assert.equal(beam(pickups[0]), undefined);
    assert.ok(beam(pickups[2])[5] > beam(pickups[1])[5], 'higher case grade retains its taller beam');
  }
});
