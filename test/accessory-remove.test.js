import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { EFFECTORS, SENSORS, PIECES } from '../src/sim/accessory-data.js';
import * as draft from '../src/sim/accessory-draft.js';
import { bagHtml } from '../src/ui/bag.js';
import { Hud } from '../src/ui/hud.js';
import { K } from '../src/ui/pending-keys.js';
import zhCN from '../src/i18n/zh-CN.js';

const world = generateWorld(192, { annex: true });
const room = (seed = 12, mode = 'sandbox') => new Raid({ world, seed, mode });
const sensor = 'bore_tap', effector = 'burn_thread', recipe = 'kiln_shell';
const give = (r, id, n = 1) => assert.ok(r.giveItem(id, true, n), `grant ${id}`);
function cap(r, catalog = SENSORS) {
  for (const id of Object.keys(catalog)) {
    if (Object.keys(r.player.items).filter(k => catalog[k]).length === 6) break;
    if (!r.player.items[id]) give(r, id);
  }
}
function pick(r, id) {
  const i = r.choice.ids.indexOf(id);
  assert.notEqual(i, -1, `missing ${id} on ${JSON.stringify(r.choice.title)}`);
  r.pickChoice(i);
}
function assemble(r) {
  give(r, sensor, 4); give(r, effector, 4);
  r.draft('Assembly', 3); pick(r, recipe);
}
function station(r, kind, ...picks) {
  const site = { kind, state: 'known', uses: 0 };
  draft.station(r, site);
  for (const id of picks) pick(r, id);
  return site;
}
function renderChoice(raid) {
  const old = globalThis.document, els = {};
  const el = () => ({ children: [], classList: { add(){}, remove(){}, contains(){return false;} }, querySelectorAll: () => [], querySelector: () => null });
  globalThis.document = { getElementById: id => els[id] ??= el(), activeElement: null };
  try {
    Hud.prototype.openChoice.call({ raid, focusChoice(){} });
    return { remove: els.choiceDiscard.innerHTML, cards: els.choiceCards.innerHTML };
  } finally { if (old === undefined) delete globalThis.document; else globalThis.document = old; }
}
const entries = html => [...html.matchAll(/data-part="([^"]+)"/g)].map(m => m[1]);
const pairEntries = html => entries(html).filter(id => [sensor,effector].includes(id));
function entry(html, id) {
  const at = html.indexOf(`data-part="${id}"`);
  assert.notEqual(at, -1, `missing removal control for ${id}`);
  return html.slice(html.lastIndexOf('<details', at), html.indexOf('</details>', at));
}

test('bag removal spends the whole piece and charge, keeping its partner and running lock', () => {
  const r = room(), p = r.player; give(r, sensor, 3); give(r, effector, 2); cap(r);
  const row = p.pairs[0], before = p.items, credits = p.credits;
  Object.assign(row, { meter: 8, tokens: 14, lockUntil: r.time + 3 });
  assert.ok(draft.bagDiscard(r, sensor)); delete before[sensor];
  assert.deepEqual(p.items, before); assert.equal(p.credits, credits);
  assert.deepEqual([row.s, row.e, row.meter, row.tokens, row.lockUntil], [null,{id:effector,n:2},0,0,r.time+3]);
  assert.deepEqual(p.struck, [sensor]);
});

test('75 seeds × four real reward sources exclude a removed type; direct grants and raw removal stay unfiltered', () => {
  for (let seed = 1; seed <= 75; seed++) {
    const r = room(seed, 'raid'), p = r.player; cap(r); assert.ok(draft.bagDiscard(r, sensor));
    assert.equal(draft.offerable(r, sensor), false);
    const legalCount = Object.keys(PIECES).filter(id => draft.legal(p,id)).length + p.ready.length;
    assert.equal(draft.optionsLeft(p), legalCount - 1);
    const check = title => {
      assert.ok(r.choice?.draft, `seed ${seed}: ${title}`);
      if (title === 'level') assert.equal(r.choice.draft.level, 2); else assert.equal(r.choice.title,title);
      assert.ok(!r.choice.ids.includes(sensor), `seed ${seed}: ${title} offered ${sensor}`);
      r.pickChoice(0);
    };
    r.addXp(r.xpNeed(1)); check('level');
    r.dropCase(p, 1, 1, 'removed-type'); r.updatePickups(.4); check('Accessory Case');
    const poi = {x:p.x, z:p.z, zone:r.zone}; p.credits = r.cachePrice;
    r.completeInteract({ type:'cache', poi, st:{} }); check('Supply Cache');
    r.completeInteract({ type:'shrine', poi, st:{} }); check('Signal Shrine');
    // A later pick can fill the vacancy; free a socket with raw removal before the scripted grant.
    assert.ok(r.removeItem('trigger_cam')); assert.deepEqual(p.struck,[sensor]);
    give(r, sensor); assert.equal(draft.offerable(r,sensor),false);
    draft.strike(p,sensor); assert.deepEqual(p.struck,[sensor]);
  }
});

test('a synthesized pair leaves only whole, with no refund or surviving socket', () => {
  const r = room(), p = r.player; assemble(r); cap(r);
  const remaining = p.items, credits = p.credits;
  delete remaining[sensor]; delete remaining[effector];
  assert.ok(draft.bagDiscard(r, sensor));
  assert.deepEqual(new Set(p.struck),new Set([sensor,effector])); assert.equal(p.struck.length,2);
  assert.deepEqual(p.items, remaining); assert.equal(p.credits,credits); assert.deepEqual(p.links,[]);
  assert.deepEqual([p.pairs[0].s,p.pairs[0].e,p.pairs[0].adv],[null,null,null]);
  assert.ok(p.pairs.every(row => ![sensor,effector].some(id => row.s?.id===id || row.e?.id===id)));
});

test('draft removal redraws only the touched sides, and lists and consumes each pair once', () => {
  for (const pair of [false,true]) {
    const r = room(); if (pair) assemble(r); cap(r); cap(r,EFFECTORS);
    r.draft('Reward', 3); const before = [...r.choice.draft.offers];
    assert.ok(before.some(o=>SENSORS[o.id]) && before.some(o=>EFFECTORS[o.id]));
    const html = renderChoice(r).remove;
    assert.match(html,/Remove an accessory and redraw its side/);
    if (pair) assert.equal(pairEntries(html).length,1);
    assert.ok(draft.discardDraft(r, sensor));
    const after = r.choice.draft.offers, lost = pair ? [sensor,effector] : [sensor];
    assert.deepEqual(new Set(r.player.struck), new Set(lost)); assert.ok(lost.every(id=>!r.choice.ids.includes(id)));
    assert.equal(after.length,before.length);
    for (const o of before) assert.equal(after.includes(o), !pair && !!EFFECTORS[o.id]);
    assert.ok(!draft.discardDraft(r, 'needle_driver')); assert.deepEqual(entries(renderChoice(r).remove),[]);
  }
  // A reserved card leaves room for one ordinary offer: the less-owned effector side.
  // Removing a sensor must actually roll sensors even when no sensor card was visible.
  for (const pair of [false,true]) {
    const r = room(); if (pair) assemble(r); else give(r,sensor,4);
    give(r,'scan_comb',4); give(r,'frost_vent',4); cap(r);
    station(r,'compactor','cold_bus','confirm'); r.draft('Narrow reward',2);
    const [original] = r.choice.draft.offers;
    assert.equal(r.choice.draft.offers.length,1); assert.ok(EFFECTORS[original.id]);
    assert.deepEqual(r.choice.draft.links,['cold_bus']);
    assert.ok(draft.discardDraft(r,sensor));
    const after = r.choice.draft.offers;
    assert.ok(after.some(o=>SENSORS[o.id]),'the touched sensor side is offered');
    assert.ok(after.some(o=>EFFECTORS[o.id]),'the untouched effector is kept or the touched effector redrawn');
    assert.equal(after.includes(original),!pair);
    assert.ok(!r.choice.ids.includes(sensor)); if (pair) assert.ok(!r.choice.ids.includes(effector));
    assert.ok(r.choice.ids.includes('cold_bus'),'unrelated reservation survives');
  }
});

test('both entry points enforce side caps; either capped side unlocks a pair, and bag use resets only on opening a draft', () => {
  for (const inDraft of [false,true]) for (const catalog of [SENSORS,EFFECTORS]) {
    const r = room(); assemble(r); give(r,'quiet_ear');
    if (inDraft) r.draft('Reward');
    const remove = inDraft ? draft.discardDraft : draft.bagDiscard;
    assert.equal(remove(r,'quiet_ear'),false); assert.equal(remove(r,effector),false);
    cap(r,catalog);
    const inventory=r.player.items;
    for (const invalid of [undefined,'not-a-piece']) {
      assert.equal(remove(r,invalid),false); assert.deepEqual(r.player.items,inventory);
      assert.deepEqual(r.player.links,[recipe]); assert.deepEqual(r.player.struck,[]);
    }
    assert.ok(remove(r,catalog===SENSORS ? effector : sensor), 'selecting the uncapped half removes the pair');
  }
  const r = room(); cap(r); assert.ok(draft.bagDiscard(r,sensor)); give(r,'quiet_ear');
  assert.equal(draft.bagDiscard(r,'trigger_cam'),false); r.draft('Reward');
  assert.equal(draft.bagDiscard(r,'trigger_cam'),false); pick(r,r.choice.ids[0]);
  assert.ok(draft.bagDiscard(r,'trigger_cam'));
});

test('a full sensor side offers upgrades only; removing one opens fresh sensors without reviving the struck type', () => {
  const r = room(); cap(r); const seen = [new Set(),new Set()];
  for (let phase=0; phase<2; phase++) {
    if (phase) assert.ok(draft.bagDiscard(r,sensor));
    for (let i=0; i<40; i++) {
      r.draft('Reward',3); const offers = r.choice.ids;
      offers.filter(id=>SENSORS[id]).forEach(id=>seen[phase].add(id));
      pick(r,offers.find(id=>EFFECTORS[id]));
    }
  }
  assert.ok(seen[0].size>0); assert.ok([...seen[0]].every(id=>id===sensor || r.player.items[id]));
  assert.ok([...seen[1]].some(id=>!r.player.items[id])); assert.ok(!seen[1].has(sensor));
});

test('Reprinter excludes owned and struck replacements and refuses if its last candidate disappears before commit', () => {
  for (const exhausted of [false,true]) {
    const r = room(), p = r.player; give(r,sensor,3); give(r,'trigger_cam');
    const allowed = 'scan_comb';
    p.struck = Object.keys(SENSORS).filter(id=>!p.items[id] && id!==allowed);
    const site = station(r,'reprinter',sensor); if (exhausted) p.struck.push(allowed);
    const old = [...p.struck], items = p.items; pick(r,'confirm');
    if (exhausted) { assert.deepEqual(p.items,items); assert.deepEqual(p.struck,old); assert.equal(site.uses,0); }
    else {
      assert.deepEqual(p.items,{trigger_cam:1,[allowed]:2}); assert.deepEqual(p.struck,[...old,sensor]);
      assert.equal(p.pairs[0].s.id,allowed); assert.equal(site.uses,1);
    }
  }
});

test('Press strikes only the surrendered donor after the player confirms', () => {
  const r = room(); give(r,sensor,3); give(r,'trigger_cam');
  station(r,'compactor',sensor,'trigger_cam','keep'); assert.deepEqual(r.player.items,{[sensor]:3,trigger_cam:1});
  assert.deepEqual(r.player.struck,[]);
  station(r,'compactor',sensor,'trigger_cam','confirm'); assert.deepEqual(r.player.struck,[sensor]);
  assert.deepEqual(r.player.items,{trigger_cam:3});
});

test('strikes are per raid; chapter, prologue and range refuse both controls and render neither', () => {
  const first = room(12,'raid'); cap(first); draft.bagDiscard(first,sensor);
  assert.deepEqual(room(12,'raid').player.struck,[]);
  for (const mode of ['chapter','prologue','range']) {
    const r = room(); r.mode = mode; cap(r);
    assert.deepEqual(entries(bagHtml(r)),[]); assert.equal(draft.bagDiscard(r,sensor),false);
    if (mode==='range') draft.openDraft(r,{title:'Injected reward',width:2,q:1,floor:0});
    else r.draft('Scripted reward',2,0,1,{scripted:true});
    assert.ok(r.choice?.draft); assert.deepEqual(entries(renderChoice(r).remove),[]);
    assert.equal(draft.discardDraft(r,sensor),false); assert.deepEqual(r.player.struck,[]); assert.equal(r.player.items[sensor],1);
  }
});

test('repeating a seed and removal sequence reproduces every offered id and grade', () => {
  function run(seed) {
    const r=room(seed); cap(r); cap(r,EFFECTORS); assert.ok(draft.bagDiscard(r,sensor));
    r.draft('Reward'); const before=r.choice.draft.offers; assert.ok(draft.discardDraft(r,'arc_splitter'));
    const after=r.choice.draft.offers; r.pickChoice(0); r.draft('Next reward');
    assert.deepEqual(r.player.struck,[sensor,'arc_splitter']); return [before,after,r.choice.draft.offers];
  }
  assert.deepEqual(run(128),run(128)); assert.notDeepEqual(run(126),run(128));
});

test('the bag confirmation identifies levels and future offers; a pair has one entry naming both losses', () => {
  const r=room(); give(r,sensor,4); give(r,effector,4); cap(r);
  const before = bagHtml(r), lone = entry(before,sensor);
  assert.match(before,/Remove an accessory/); assert.match(lone,/Confirm removal/);
  assert.match(lone,/Remove Bore Tap \(Lv 4\)\./); assert.match(lone,/It ends readiness for Kiln Shell\./);
  assert.match(lone,/Struck for this raid: Bore Tap will not be offered again\./);
  r.draft('Assembly'); pick(r,recipe); cap(r,EFFECTORS);
  const html=bagHtml(r), ids=pairEntries(html); assert.equal(ids.length,1);
  assert.match(entry(html,ids[0]),/Remove Kiln Shell whole: Bore Tap and Burn Thread are both lost and struck for this raid\. A synthesized pair cannot be split\./);
});

// Match the message positions audited by i18n.test.js, including both banner/control labels.
function checkedCalls(source, file) {
  const calls = [];
  const args = /\b(t|upper|message|stage|stream|readFiles|relay|countdown|controlHint|banner|toast)\(\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")(?:\s*,\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"))?/gs;
  for (const [,fn,first,second] of source.matchAll(args)) {
    if (fn==='toast' && !file.startsWith('sim/')) continue;
    calls.push([fn,first.slice(1,-1)]);
    if (second && ['controlHint','banner'].includes(fn)) calls.push([fn,second.slice(1,-1)]);
  }
  return calls;
}
test('B6 removal copy has Chinese entries and consumers keep using the shared English keys', () => {
  const keys = ['removeAccessory','confirmRemove','removeRedraw','struckNotice','removePair','removeEntry','removeEndsReady','reservedEnds','removeLimit','donorStruck'];
  const pending = new Set(keys.map(key=>K[key]));
  for (const key of keys) {
    assert.ok(typeof K[key]==='string' && K[key].length>0,key); assert.ok(zhCN[K[key]],key);
    assert.notEqual(zhCN[K[key]],K[key],key);
  }
  const root=new URL('../src/',import.meta.url), base=process.env.B6_BASELINE_SRC;
  if (base) assert.ok(existsSync(join(base,'sim/accessory-draft.js')),'expected the baseline src directory');
  for (const path of readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.js'))) {
    const file=path.replaceAll('\\','/'); if (file.startsWith('i18n/')) continue;
    const old=base && join(base,file), remaining=new Map();
    if (old && existsSync(old)) for (const call of checkedCalls(readFileSync(old,'utf8'),file)) {
      const id=JSON.stringify(call); remaining.set(id,(remaining.get(id)||0)+1);
    }
    for (const call of checkedCalls(readFileSync(new URL(file,root),'utf8'),file)) {
      assert.ok(!pending.has(call[1]),`${file}: pending copy passed as a literal to ${call[0]}`);
      if (base) {
        const id=JSON.stringify(call), n=remaining.get(id)||0;
        assert.ok(n>0,`${file}: new ${call[0]} literal: ${call[1]}`); remaining.set(id,n-1);
      }
    }
  }
});

test('bag, draft, Reprinter and Press warn before clearing a reservation and allow a different recipe to be reserved', () => {
  for (const route of ['bag','draft','reprinter','press']) {
    const r=room(), p=r.player;
    give(r,sensor,4); give(r,effector,4); give(r,'scan_comb',4); give(r,'frost_vent',4); cap(r);
    station(r,'compactor',recipe,'confirm'); assert.equal(p.reservedAssembly,recipe);
    let text;
    if (route==='bag') text=entry(bagHtml(r),sensor);
    else if (route==='draft') { r.draft('Reward'); text=entry(renderChoice(r).remove,sensor); }
    else { if (route==='press') station(r,'compactor',sensor,'trigger_cam'); else station(r,'reprinter',sensor); text=renderChoice(r).cards; }
    assert.match(text,/It ends the reserved Assemble for Kiln Shell\./,route); assert.equal(p.reservedAssembly,recipe);
    if (route==='bag') assert.ok(draft.bagDiscard(r,sensor));
    else if (route==='draft') assert.ok(draft.discardDraft(r,sensor)); else pick(r,'confirm');
    assert.ok(!p.reservedAssembly,route); assert.ok(p.struck.includes(sensor));
    if (r.choice) pick(r,r.choice.draft.offers[0].id);
    station(r,'compactor','cold_bus','confirm'); assert.equal(p.reservedAssembly,'cold_bus');
  }
});

test('manual player state with no strike array still supports legal offers and the bag projection', () => {
  const r=room(); cap(r); const {struck, ...manual}=r.player;
  // Spread deliberately omits initPairs' non-enumerable views; this fixture supplies its own inventory.
  Object.assign(manual,{items:r.player.items,links:[],ready:[]}); r.player=manual;
  assert.ok(!Object.hasOwn(manual,'struck')); assert.ok(draft.offerable(r,sensor)); assert.ok(entries(bagHtml(r)).includes(sensor));
});

test('Reprinter and Press show the strike as text and retain exactly one accessory picture', () => {
  for (const kind of ['reprinter','compactor']) {
    const r=room(); give(r,sensor,4); give(r,'trigger_cam');
    station(r,kind,sensor,...(kind==='compactor'?['trigger_cam']:[]));
    assert.deepEqual(r.choice.cards.confirm.strike,[sensor]);
    const html=renderChoice(r).cards; assert.match(html,/>[^<>]*The donor is struck for this raid\.[^<>]*</);
    assert.equal((html.match(/class="art art-rune"/g)||[]).length,1);
  }
});
