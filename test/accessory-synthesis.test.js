import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { ADVANCED, EFFECTORS } from '../src/sim/accessory-data.js';
import { bagDiscard, givePiece, station, swapPieces } from '../src/sim/accessory-draft.js';
import { PracticeSession } from '../src/sim/practice.js';
import { Hud } from '../src/ui/hud.js';
import { accessoryGrid } from '../src/ui/accessories.js';

const world = generateWorld(192, {annex:true});
const field = () => new Raid({world, mode:'sandbox', seed:7});
const recipe = 'cold_bus', sensor = 'scan_comb', effector = 'frost_vent';
function pair(r, s = 4, e = 4, otherRow = 0) {
  assert.ok(givePiece(r,sensor,true,s,0));
  assert.ok(givePiece(r,effector,true,e,otherRow));
}
function pick(r, id) {
  const index = r.choice.ids.indexOf(id);
  assert.notEqual(index, -1, `missing card: ${id}`);
  r.pickChoice(index);
}
function fuse(r) { r.draft('Reward'); pick(r,recipe); }
function cards(raid) {
  const original = globalThis.document, elements = {};
  const node = () => ({children:[], classList:{add(){},remove(){},contains(){return false;}}, querySelectorAll:()=>[], querySelector:()=>null});
  globalThis.document = {getElementById:id => elements[id] ??= node()};
  try {
    Hud.prototype.openChoice.call({raid, focusChoice(){}});
    return elements.choiceCards.innerHTML.split('</button>');
  } finally {
    if (original === undefined) delete globalThis.document; else globalThis.document = original;
  }
}

test('only the twelve named recipes synthesize and each piece has exactly one recipe partner', () => {
  const expected = {
    cage_current:['strike_plate','arc_splitter'], cold_bus:['scan_comb','frost_vent'],
    shatter_veil:['quiet_ear','ward_cell'], tow_line:['stride_counter','drag_hook'],
    residual_grid:['charge_tap','frag_lobber'], banked_pulse:['mend_gauge','pulse_ring'],
    open_interval:['slip_coil','plate_cutter'], second_cycle:['apex_switch','coolant_spine'],
    kiln_shell:['bore_tap','burn_thread'], clear_band:['still_anchor','shock_lance'],
    orrery:['surge_rail','orbit_saws'], last_call:['bleed_gauge','mend_draw'],
  };
  const actual = Object.fromEntries(Object.entries(ADVANCED).map(([id,u]) => [id,[u.sensor,u.effector]]));
  assert.deepEqual(actual,expected);
  assert.equal(new Set(Object.values(actual).flat()).size,24);
});

test('an ordinary L4/L4 link remains freely movable and gets no Assemble offer', () => {
  const r = field();
  for (const id of ['trigger_cam','seeker_rack']) assert.ok(givePiece(r,id,true,4,0));
  assert.deepEqual(r.player.ready,[]);
  r.draft('Reward'); assert.deepEqual(r.choice.draft.links,[]);
  assert.ok(r.choice.ids.every(id => !Object.hasOwn(ADVANCED,id)));
  pick(r,r.choice.ids[0]); assert.ok(swapPieces(r,'e',0,1));
});

test('Assemble raises and locks both halves, discounts the link and excludes it from moves and station trades', () => {
  const r = field(), p = r.player; pair(r); fuse(r);
  const row = p.pairs[0];
  assert.deepEqual([row.s.n,row.e.n,row.adv,row.cost],[5,5,recipe,EFFECTORS[effector].cost * .8]);
  for (const col of ['s','e']) assert.equal(swapPieces(r,col,0,1),false);
  for (const [id,n] of [['trigger_cam',3],['bore_tap',2]]) assert.ok(givePiece(r,id,true,n));
  for (const kind of ['reprinter','compactor']) {
    station(r,{kind,state:'known'});
    assert.ok([sensor,effector,recipe].every(id => !r.choice.ids.includes(id)));
    if (kind === 'compactor') {
      pick(r,'trigger_cam'); assert.ok(r.choice.ids.includes('bore_tap'));
      assert.ok(!r.choice.ids.includes(sensor));
    }
    pick(r,'keep');
  }
});

test('the step follows the recipe halves; only moving between links resets charge and adds eight seconds', () => {
  for (const other of [0,2]) {
    const r = field(), p = r.player; r.time = 19; pair(r,6,4,other);
    if (other) assert.ok(givePiece(r,'needle_driver',true,2,0));
    p.pairs[0].meter = 7; fuse(r);
    assert.deepEqual([p.pairs[0].s,p.pairs[0].e],[{id:sensor,n:7},{id:effector,n:5}]);
    assert.equal(p.pairs[0].meter,other ? 0 : 7);
    assert.deepEqual(p.pairs.map(row=>row.lockUntil),other ? [27,0,27,0,0,0] : [0,0,0,0,0,0]);
    if (other) assert.deepEqual(p.pairs[other].e,{id:'needle_driver',n:2});
  }
});

function verifyPreview(r) {
  const card = r.choice.cards[recipe];
  assert.deepEqual(card.from,{s:4,e:7}); assert.equal(card.step,1);
  const html = cards(r)[r.choice.ids.indexOf(recipe)];
  pick(r,recipe);
  const levels = r.player.items;
  assert.deepEqual(levels,{[sensor]:5,[effector]:8});
  assert.ok(html.includes(`Both pieces +1 level: Scan Comb Lv 4 → ${levels[sensor]}, Frost Vent Lv 7 → ${levels[effector]}. Cost ×0.8. It cannot be unbound, only removed whole.`));
  assert.ok(html.includes(ADVANCED[recipe].desc));
}
test('normal and reserved Assemble cards print the actual settlement; reserving alone grants nothing', () => {
  for (const reserved of [false,true]) {
    const r = field(); pair(r,4,7);
    if (reserved) {
      station(r,{kind:'compactor',state:'known'}); pick(r,recipe); pick(r,'confirm');
      assert.equal(r.player.reservedAssembly,recipe); assert.deepEqual(r.player.items,{[sensor]:4,[effector]:7});
    }
    r.draft('Reward',3); assert.equal(r.choice.draft.offers.length,reserved ? 2 : 3);
    verifyPreview(r);
  }
});

test('the Range chest previews and grants the step; version 1 rebuilds the same ordered pair without growth', () => {
  const session = new PracticeSession(), r = session.build(world); pair(r,4,7,2);
  session.openChest(r); verifyPreview(r);
  const saved = structuredClone(session.savedPairs);
  assert.equal(saved.version,1); assert.deepEqual(saved.items,r.player.items);
  assert.deepEqual(saved.links,[recipe]); assert.deepEqual(saved.order[0],[sensor,effector]);
  const rebuilt = session.build(world); session.save(rebuilt);
  assert.deepEqual(session.savedPairs,saved); assert.equal(rebuilt.player.pairs[0].cost,56);
});

test('a normal duplicate still levels only the selected fused half', () => {
  const r = field(); pair(r); fuse(r);
  r.rLoot.chance = () => true;
  r.draft('Prototype reward',2,3,1);
  assert.equal(r.choice.cards[effector].gain,2); pick(r,effector);
  assert.deepEqual(r.player.items,{[sensor]:5,[effector]:7}); assert.deepEqual(r.player.links,[recipe]);
});

test('whole-pair Remove loses both step levels and strikes both types without moving levels or refunding credits', () => {
  const r = field(), p = r.player; pair(r); fuse(r);
  const rest = {trigger_cam:2,bore_tap:1,charge_tap:3,quiet_ear:2,slip_coil:1};
  for (const [id,n] of Object.entries(rest)) assert.ok(givePiece(r,id,true,n));
  assert.deepEqual(p.items,{...rest,[sensor]:5,[effector]:5});
  const credits = p.credits; assert.ok(bagDiscard(r,effector));
  assert.deepEqual(p.items,rest); assert.equal(p.credits,credits);
  assert.deepEqual(p.links,[]); assert.deepEqual(p.struck,[sensor,effector]);
});

test('the recipe ledger and the locked plate explain the synthesis benefit and commitment', () => {
  const r = field(); pair(r); fuse(r);
  const html = accessoryGrid(r.player,'bag');
  const summary = 'Assemble: both pieces gain 1 level, the binding costs 20% less and gains its own verb. Permanent for the raid.';
  assert.ok(html.slice(html.indexOf('data-ui-mode="Read"')).includes(summary));
  const plate = html.match(/<div class="binding locked".*?<\/div>/s)[0];
  assert.ok(plate.includes(summary));
});

test('a valid version 1 save never offers a step it cannot store, but existing locks need no headroom', () => {
  const max = Number.MAX_SAFE_INTEGER;
  for (const extreme of [sensor,effector]) {
    const items = {[sensor]:4,[effector]:4,[extreme]:max};
    for (const links of [[],[recipe]]) {
      const session = new PracticeSession();
      session.savedPairs = {version:1,items,links,order:Array.from({length:6},(_,i)=>i ? [null,null] : [sensor,effector])};
      const r = session.build(world); assert.deepEqual(r.player.items,items); assert.deepEqual(r.player.links,links);
      session.openChest(r); assert.ok(!r.choice.ids.includes(recipe));
      pick(r,'pair'); assert.ok(!r.choice.ids.includes(recipe)); pick(r,'keep');
      const restored = session.build(world); assert.deepEqual(restored.player.items,items); assert.deepEqual(restored.player.links,links);
    }
  }
  const r = field(); pair(r,max-1,4); fuse(r); assert.equal(r.player.items[sensor],max);
});
