import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { FIRST_SENSORS, SENSORS, EFFECTORS, PIECES } from '../src/sim/accessory-data.js';
import * as draft from '../src/sim/accessory-draft.js';
import { Hud } from '../src/ui/hud.js';
import { choiceKey } from '../src/ui/choice-input.js';
import { PENDING_KEYS } from '../src/ui/pending-keys.js';

const world = generateWorld(12);
const raid = (options = {}) => new Raid({ world, seed: 12, ...options });
const items = r => r.events.filter(e => e.t === 'item');
const pick = (r, id) => { const i = r.choice.ids.indexOf(id); assert.ok(i >= 0, id); r.pickChoice(i); };
const give = (r, id, n = 1, row) => assert.ok(r.giveItem(id, true, n, row), id);
function opening(r, width) {
  const { ids, cards } = r.choice;
  assert.equal(r.choice.draft.first, true);
  assert.equal(new Set(ids).size, width);
  assert.equal(ids.length, width);
  for (const offer of r.choice.draft.offers) {
    assert.ok(!('effector' in offer));
    const { id } = offer;
    assert.ok(!('paired' in cards[id]) && !('effector' in cards[id]));
    assert.ok(FIRST_SENSORS[r.player.classId].includes(id) || EFFECTORS[id]?.kind === 'damage');
  }
  if (width >= 2) assert.ok(ids.some(id => SENSORS[id]) && ids.some(id => EFFECTORS[id]));
}
// Exercise the production choice renderer and its button activation without a browser in npm test.
// The seeded browser probe separately drives the native keyboard and focus handlers.
function sheet(r) {
  const previous = globalThis.document, els = {}, buttons = r.choice.ids.map((_, i) => ({dataset:{i}, isConnected:true}));
  globalThis.document = {getElementById: id => els[id] ??= {
    classList:{contains:()=>false, add(){}, remove(){}},
    querySelectorAll: selector => id === 'choiceCards' && selector === '.card' ? buttons : [],
  }};
  try {
    Hud.prototype.openChoice.call({raid:r, focusChoice(){}, pickCard:i=>r.pickChoice(i)});
    return { html:els.choiceCards.innerHTML, buttons };
  } finally { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; }
}

test('B1.1: every class opens an empty raid rig with distinct eligible single pieces', () => {
  for (const classId of Object.keys(FIRST_SENSORS)) for (const width of [1,2,3]) {
    const r = raid({classId}); assert.equal(r.player.itemCount, 0);
    r.draft('Opening', width); opening(r, width);
  }
});

test('B1.2: each opening side takes normal gain and emits a separate L1 opposite-side starter', () => {
  for (const mode of ['raid','sandbox']) for (const sensor of [true,false]) {
    const r = raid({mode}); r.time = 1500; r.draft('Opening', 3, 3);
    const id = r.choice.ids.find(id => !!SENSORS[id] === sensor);
    pick(r, id);
    const [chosen, starter] = items(r), gain = mode === 'raid' ? 3 : 2;
    assert.equal(items(r).length, 2); assert.equal(chosen.id, id); assert.equal(chosen.count, gain);
    assert.ok(!chosen.starter); assert.equal(starter.starter, sensor ? 'effector' : 'sensor');
    assert.ok(sensor ? EFFECTORS[starter.id]?.kind === 'damage' : FIRST_SENSORS.rifleman.includes(starter.id));
    const row = r.player.pairs[0]; assert.equal(r.player.itemCount, 2);
    assert.deepEqual(row[sensor?'s':'e'], {id,n:gain});
    assert.deepEqual(row[sensor?'e':'s'], {id:starter.id,n:1}); assert.equal(starter.count, 1);
    let receipt; Hud.prototype.handleEvents.call({toast(_,paint){receipt=paint();}}, [starter]);
    assert.ok(receipt.includes(`Starter ${starter.starter}: ${PIECES[starter.id].name}`));
  }
});

test('B1.3: the starter consumes the loot stream at pick time and never repeats on a later draft', () => {
  function replay(draw) {
    const r = raid(); r.draft('Opening'); const before = r.rLoot.s;
    if (draw !== undefined) r.rLoot.float = () => draw;
    pick(r, r.choice.ids.find(id=>SENSORS[id]));
    if (draw === undefined) assert.notEqual(r.rLoot.s, before);
    const starter = items(r).find(e=>e.starter)?.id; assert.ok(starter);
    r.draft('Next'); r.pickChoice(0); assert.equal(items(r).length, 3);
    assert.equal(items(r).filter(e=>e.starter).length, 1); return starter;
  }
  assert.equal(replay(), replay()); assert.notEqual(replay(0), replay(.999));
});

test('B1.4: chapter, prologue and range direct grants are single pickups', () => {
  for (const mode of ['chapter','prologue','range']) {
    const r = raid({mode}); assert.ok(r.giveItem('bore_tap'));
    assert.equal(r.player.itemCount, 1); assert.deepEqual(items(r).map(e=>e.starter), [undefined]);
  }
});

test('B1.5: landing prioritizes owned, recipe, open then empty; a full side rejects fresh pieces', () => {
  const r = raid(), p = r.player;
  function check(id, row, levels='new') {
    assert.deepEqual(draft.landing(p,id), row === null ? null : {row,levels});
    assert.equal(draft.legal(p,id), row !== null);
    if (row === null) assert.equal(r.giveItem(id), false);
    else { give(r,id); assert.equal(p.pairs[row][SENSORS[id]?'s':'e'].id,id); }
  }
  give(r,'quiet_ear',4,1); give(r,'ward_cell',4,1); r.draft('Assemble'); pick(r,'shatter_veil');
  check('quiet_ear',1,'up'); assert.equal(p.pairs[1].s.n,6);
  give(r,'scan_comb',1,2); give(r,'trigger_cam',1,3); give(r,'bore_tap',1,5);
  check('burn_thread',5); check('needle_driver',2); check('pellet_fan',3);
  check('arc_splitter',0); check('shock_lance',4); check('mend_draw',null); check('unknown',null);
  assert.equal(p.pairs[1].adv,'shatter_veil'); assert.equal(p.pairs[1].e.id,'ward_cell');
});

test('B1.6: free landing preserves stored charge and an existing pause but updates cost and percent', () => {
  const r=raid(); give(r,'bore_tap',1,3); const row=r.player.pairs[3];
  Object.assign(row,{meter:8,tokens:17,percent:80,lockUntil:7}); give(r,'burn_thread');
  assert.deepEqual([row.meter,row.tokens,row.lockUntil,row.cost,row.percent],[8,17,7,40,20]);
});

test('B1.7: every displayed landing and gain matches settlement with another reward waiting', () => {
  const seen = new Set();
  for (const seed of [3,6,12,27]) for (const setup of ['opening','sensor','effector']) for(let i=0;i<3;i++) {
    const r=raid({seed}); if (setup!=='opening') give(r,setup==='sensor'?'bore_tap':'arc_splitter',1,3);
    r.draft('Visible',3,3); r.draft('Queued'); const id=r.choice.ids[i], before=structuredClone(r.player.pairs);
    const html=sheet(r).html.split('</button>')[i]; r.pickChoice(i);
    const col=SENSORS[id]?'s':'e', row=r.player.pairs.findIndex(pair=>pair[col]?.id===id), n=row+1;
    assert.ok(row>=0); const old=before[row][col], mate=before[row][col==='s'?'e':'s'];
    const gain=r.player.pairs[row][col].n-(old?.n??0);
    if (setup==='opening') {
      seen.add('opening'); assert.match(html,new RegExp(`Binding ${n}\\b`));
      assert.match(html,new RegExp(`random starter ${col==='s'?'effector':'sensor'}`));
    } else if (old) { seen.add('owned'); assert.ok(html.includes(`Adds ${gain} levels where it is: Binding ${n}.`),html); }
    else if (mate) { seen.add('mate'); assert.ok(html.includes(`Lands in Binding ${n}, with ${PIECES[mate.id].name}.`),html); }
    else { seen.add('stock'); assert.ok(html.includes(`Lands in Binding ${n}, alone: ${col==='s'?'it fires the stock needle':'it runs on the trickle'}.`),html); }
    assert.equal(r.choice.title,'Queued');
  }
  assert.deepEqual(seen,new Set(['opening','owned','mate','stock']));
});

test('B1.8: the rendered draft has only card buttons; digits and arrows focus before keyboard activation', () => {
  const r=raid(); r.draft('Opening'); const {html,buttons}=sheet(r);
  assert.doesNotMatch(html,/<select\b|data-draft-row/); assert.equal(buttons.length,3);
  let i=choiceKey('Digit3',0,3); assert.equal(i,2); i=choiceKey('ArrowLeft',i,3); assert.equal(i,1);
  const id=r.choice.ids[i]; assert.equal(choiceKey('Enter',i,3),null); assert.equal(r.player.itemCount,0);
  buttons[i].onclick({detail:0}); assert.ok(r.player.items[id]); assert.equal(r.choice,null);
});

test('B1.9: buying a Supply Cache and collecting an Accessory Case use their real opening widths', () => {
  const a=raid(), b=raid(); a.player.credits=a.cachePrice;
  a.completeInteract({type:'cache',st:{},poi:{...a.player,zone:1}}); assert.equal(a.choice.title,'Supply Cache'); opening(a,2);
  b.dropCase(b.player,3,1,'first-case'); b.updatePickups(.4); assert.equal(b.choice.title,'Accessory Case'); opening(b,3);
});

test('B1.10: a scripted chapter or prologue draft grants only the selected card', () => {
  for(const mode of ['chapter','prologue']) {
    const r=raid({mode}); r.draft('Script',3,3,1,{scripted:true}); r.pickChoice(0);
    assert.equal(r.player.itemCount,1); assert.deepEqual(items(r).map(e=>e.starter),[undefined]);
  }
});

test('B1.11: the queued offer opens only after both opening acquisitions settle', () => {
  const r=raid(); r.draft('First'); r.draft('Next'); const offer=r.offerChoice;
  r.offerChoice=function(...args){assert.equal(this.player.itemCount,2); assert.equal(items(this).filter(e=>e.starter).length,1); return offer.apply(this,args);};
  r.pickChoice(0); assert.equal(r.choice.title,'Next'); assert.equal(r.choice.draft.first,false);
});

test('B1.12: Assemble pauses only links whose pieces moved', () => {
  for(const separate of [false,true]) {
    const r=raid(); r.time=12; give(r,'bore_tap',4,3); give(r,'burn_thread',4,separate?2:undefined);
    const p=r.player; assert.equal(p.pairs[separate?2:3].e.id,'burn_thread');
    p.pairs[3].meter=6; r.draft('Assemble'); pick(r,'kiln_shell');
    assert.equal(p.pairs[3].adv,'kiln_shell'); assert.equal(p.pairs[3].e.id,'burn_thread'); assert.equal(p.pairs[2].e,null);
    assert.deepEqual(p.pairs.map(row=>row.lockUntil),separate?[0,0,20,20,0,0]:[0,0,0,0,0,0]);
    assert.equal(p.pairs[3].meter,separate?0:6);
  }
});

// Literal calls present at f8554379 in the JavaScript files B1 is allowed to edit.
// A source archive can run this gate without Git history. The package acceptance run also
// supplies the baseline src directory to compare every JS file, including newly added files.
const baselineCalls={
  'sim/accessory-draft.js': [
    'Linked: {name}', 'Supply Cache: no legal choice; no charge', 'Supply Cache: {cost} Credits (not enough)',
    'Supply Cache: {cost} Credits · one accessory or {refund} Credits', 'Supply Cache: {cost} Credits · choose one of two accessories',
    '{sensor} + {effector}', '{grade} · Lv {from} → {to}', '{n} Credits', 'Discard locked pair: {name}. Both pieces will be lost.',
    'Discard {name} (Lv {level}). Lost link or readiness: {link}.', 'Reserve {name} for the next draw. Picking Assemble spends that card.',
    '{loss} Receive a different unowned accessory at Lv {level}.', 'Lv {from} → {to}', '{loss} Add {n} levels to {name}.',
  ],
  'ui/hud.js':['Field guide · {monsters}', 'EMERGENCY TRAFFIC · {s}s'],
  'ui/pending-keys.js':[],
};
function literalCalls(source,file) {
  const calls=[];
  for(const m of source.matchAll(/\b(message|toast)\(\s*('(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*")/g)) {
    if(m[1]==='message' || file.startsWith('sim/')) calls.push([m[1],m[2].slice(1,-1)]);
  }
  return calls;
}
test('B1.13: no new literal messages or simulation toasts; pending copy is formatted in the HUD', () => {
  const root=new URL('../src/',import.meta.url), base=process.env.B1_BASELINE_SRC;
  if(base) assert.ok(existsSync(join(base,'sim/accessory-draft.js')),'expected the baseline src directory');
  for(const path of readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.js'))) {
    const file=path.replaceAll('\\','/'), calls=literalCalls(readFileSync(new URL(file,root),'utf8'),file);
    const oldPath=base && join(base,file);
    const allowed=base ? (existsSync(oldPath)?literalCalls(readFileSync(oldPath,'utf8'),file):[]) :
      baselineCalls[file]?.map(text=>['message',text]);
    for(const [fn,text] of calls) {
      assert.ok(!PENDING_KEYS.includes(text),`${file}: pending literal ${text}`);
      if(!allowed) continue;
      const i=allowed.findIndex(([f,t])=>f===fn && t===text);
      assert.notEqual(i,-1,`${file}: new ${fn} literal: ${text}`); allowed.splice(i,1);
    }
  }
});
