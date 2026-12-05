import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { swapPieces } from '../src/sim/accessory-draft.js';
import { BagScreen, bagHtml } from '../src/ui/bag.js';
import { accessoryGrid } from '../src/ui/accessories.js';
import { padActivate } from '../src/ui/pad.js';
import { escapeAction } from '../src/ui/escape.js';
import { icon } from '../src/ui/icons.js';

const world = generateWorld(12);
function fixture(mode = 'raid') {
  const r = new Raid({world, seed:12, mode});
  for (const [id, i] of [['bore_tap',0], ['trigger_cam',1], ['burn_thread',1], ['strike_plate',3], ['arc_splitter',3]])
    assert.ok(r.giveItem(id, true, i === 3 ? 4 : 2, i));
  r.player.pairs[3].adv = 'cage_current';
  r.time = 23;
  Object.assign(r.player.pairs[0], {meter:7,tokens:30,pointsPerSecond:13,firesPerMinute:4});
  Object.assign(r.player.pairs[1], {meter:9,tokens:10,pointsPerSecond:24,firesPerMinute:7});
  return r;
}
function screen(r) {
  return Object.assign(Object.create(BagScreen.prototype), {hud:{raid:r}, render(){}, focusBinding(side,row){ this.focused = [side,row]; }});
}
const buttons = html => [...html.matchAll(/<button\b[^>]*\bdata-bind="([se])"[^>]*\bdata-row="(\d)"[^>]*>/g)];
const status = html => html.match(/<[^>]*class="rigStatus"[^>]*>([\s\S]*?)<\/div>/)?.[1] || '';
const grid = s => accessoryGrid(s.raid.player,'bag',s.binding,s.raid.mode === 'range');

const socket = (side,row) => {
  const el = {dataset:{bind:side,row:String(row)},closest:q=>q.includes('[data-bind]')?el:null};
  return el;
};
function gesture(s,source,dest) {
  const ev={target:source,button:0,pointerId:4,pointerType:'mouse',clientX:2,clientY:1};
  const previous=globalThis.document; globalThis.document={elementFromPoint:()=>dest};
  try { s.down(ev); s.move({...ev,clientX:60}); s.up({...ev,clientX:60}); }
  finally { if(previous===undefined)delete globalThis.document;else globalThis.document=previous; }
}

test('D10: six numbered backpack links occupy their own section above nearby loot; range reuses the sockets and the reward shows a read-only strip', () => {
  const r = fixture();
  for (const [row,id] of [[2,'scan_comb'],[4,'breech_relay'],[5,'apex_switch']]) assert.ok(r.giveItem(id,true,1,row));
  const [pack, near] = bagHtml(r).split('<div class="bagSide">');
  assert.match(pack,/class="pockets"/); assert.equal(buttons(pack).length,0);
  const rig = near.match(/<section class="backpackRig">([\s\S]+?)<\/section><h3>WITHIN REACH/)[1];
  assert.match(rig,/Backpack · Signal rig/); assert.match(rig,/id="rigRecipePanel"/); assert.match(rig,/<details class="discard"/);
  assert.deepEqual(buttons(rig).map(([,side,i])=>`${side}${i}`), Array.from({length:6},(_,i)=>[`s${i}`,`e${i}`]).flat());
  const range = bagHtml(fixture('range'));
  assert.match(range,/rangeBindings/); assert.doesNotMatch(range,/packGrid/); assert.equal(buttons(range).length,12);
  const draft = accessoryGrid(r.player,'draft'); assert.match(draft,/draftRig/); assert.doesNotMatch(draft,/<button/);
});

test('a lift marks precisely the other unlocked sockets on its own side', () => {
  for (const [side,from] of [['s',0],['e',1]]) {
    const s = screen(fixture()); s.bindPiece(side,from);
    const marked = buttons(grid(s)).filter(([tag])=>tag.includes('destination')).map(([,side,i])=>side+i);
    assert.deepEqual(marked,[0,1,2,4,5].filter(i=>i!==from).map(i=>side+i));
    assert.equal((grid(s).match(/points\/s/g)||[]).length,1,'only the selected link has a readout before aiming');
  }
});

test('aiming previews the partner, both link numbers, their costs and the mode-specific pause before commit', () => {
  for (const mode of ['raid','range']) {
    const s = screen(fixture(mode)), before = structuredClone(s.raid.player.pairs);
    s.bindPiece('s',0); s.showBindingTarget('s',1);
    const text = status(grid(s)); assert.match(text,/Burn Thread/); assert.match(text,/Bindings 1 and 2/);
    assert.match(text,mode==='raid'?/pause for 8 s/:/No pause in practice/);
    assert.match(text,/13\.0 points\/s · cost 10 · 4 fires\/min/); assert.match(text,/24\.0 points\/s · cost \d+ · 7 fires\/min/);
    assert.deepEqual(s.raid.player.pairs,before);
  }
});

test('both an occupied swap and an empty destination settle like the real eight-second simulation swap', () => {
  for (const to of [1,5]) {
    const s=screen(fixture()), control=fixture(); s.bindPiece('s',0); s.showBindingTarget('s',to);
    assert.ok(swapPieces(control,'s',0,to)); s.bindPiece('s',to);
    assert.deepEqual(s.raid.player.pairs,control.player.pairs);
    assert.deepEqual([0,to].map(i=>{const r=s.raid.player.pairs[i];return [r.meter,r.tokens,r.lockUntil-s.raid.time];}),[[0,0,8],[0,0,8]]);
    assert.deepEqual(s.focused,['s',to]);
  }
});

// Model the button's default Enter action; the browser probe exercises actual native events.
function activateButtons(s,mode) {
  const doc=globalThis.document, keyEvent=globalThis.KeyboardEvent;
  globalThis.document={};
  globalThis.KeyboardEvent=class extends Event { constructor(type,init) { super(type,init); this.code=init.code; } };
  try {
    for (const row of [0,1]) {
      const el=socket('s',row); el.click=()=>s.click({target:el,detail:0}); el.matches=()=>false;
      el.dispatchEvent=e=>s.key({target:el,code:e.code,preventDefault:()=>e.preventDefault()});
      globalThis.document.activeElement=el;
      if (mode==='gamepad') padActivate({contains:node=>node===el});
      else {
        const key=new KeyboardEvent('keydown',{code:'Enter',cancelable:true});
        el.dispatchEvent(key); if (!key.defaultPrevented) el.click();
      }
    }
  } finally {
    if(doc===undefined)delete globalThis.document;else globalThis.document=doc;
    if(keyEvent===undefined)delete globalThis.KeyboardEvent;else globalThis.KeyboardEvent=keyEvent;
  }
}
test('mouse, drag, keyboard and gamepad settle identically; Back cancels before close and restores focus', () => {
  const source=socket('s',0),dest=socket('s',1), tap=screen(fixture());
  const back=()=>tap.cancelBinding() || escapeAction({state:'raid',bag:true,selected:!!tap.sel});
  tap.click({target:source}); assert.equal(back(),true); assert.deepEqual(tap.focused,['s',0]); assert.equal(back(),'closeBag');
  tap.click({target:source}); tap.click({target:dest}); assert.deepEqual(tap.focused,['s',1]);
  for (const mode of ['drag','keyboard','gamepad']) {
    const s=screen(fixture());
    if (mode==='drag') gesture(s,source,dest); else activateButtons(s,mode);
    assert.deepEqual(s.raid.player.pairs,tap.raid.player.pairs,mode); assert.deepEqual(s.focused,['s',1],mode);
  }
});

test('each open link has a dashed wire and a visible named stock partner; empty links supply neither', () => {
  const r=fixture(); r.giveItem('shock_lance',true,1,4);
  const links=accessoryGrid(r.player).split(/<div class="binding\b/).slice(1);
  assert.match(links[0],/ open[^>]*>[\s\S]*>Stock Needle</); assert.match(links[4],/ open[^>]*>[\s\S]*>Stock Trickle</);
  assert.doesNotMatch(links[2],/Stock (Needle|Trickle)/);
  const css=readFileSync(new URL('../src/ui/style.css',import.meta.url),'utf8'); assert.match(css,/\.binding\.open \.wire\s*\{[^}]*dashed/);
});

test('locked sockets refuse a lift or a destination with reasons and keep the recipe and levels; wrong side refuses too', () => {
  const s=screen(fixture()), before=structuredClone(s.raid.player.pairs);
  for(const side of ['s','e']) {
    s.bindPiece(side,3); assert.ok(!s.binding); assert.equal(s.rigNotice,'Locked: this pair cannot be swapped.');
  }
  s.bindPiece('s',0); s.bindPiece('s',3); assert.equal(s.rigNotice,'Locked: this pair cannot be swapped.');
  s.bindPiece('e',1); assert.equal(s.rigNotice,'Sensors go in sensor sockets.'); assert.equal(s.binding.row,0);
  const destination=socket('s',5);
  for (const [origin,reason] of [[socket('s',3),'Locked: this pair cannot be swapped.'],[socket('e',1),'Sensors go in sensor sockets.'],[socket('s',2),'No piece to move from this socket.']]) {
    gesture(s,origin,destination); assert.equal(s.binding.row,0); assert.equal(s.rigNotice,reason);
    assert.deepEqual(s.raid.player.pairs,before,'a refused drag cannot commit an earlier lift');
  }
  const sheet=grid(s); assert.ok(sheet.includes(icon('cage_current'))); assert.match(sheet,/4\/4/); assert.deepEqual(s.raid.player.pairs,before);
});

test('a touch socket tap opens inspection on the replacement button and retains all same-side destinations',()=>{
  const s=screen(fixture()), source=socket('s',0), replacement=socket('s',0);
  let opened=null;
  s.body={querySelector:()=>replacement}; s.hud.inspect={open:el=>{opened=el;}};
  s.click({target:source,pointerType:'touch'});
  assert.deepEqual(s.binding,{side:'s',row:0}); assert.equal(opened,replacement);
  assert.deepEqual(buttons(grid(s)).filter(([tag])=>tag.includes('destination')).map(([,side,i])=>side+i),['s1','s2','s4','s5']);
});

test('phone rig keeps the swap consequence in one live line and leaves the full readout to inspection', () => {
  const r = fixture(), compact = bagHtml(r,null,'',{}, {side:'s',row:0,target:1},'', {phone:true});
  const text = status(compact);
  assert.match(text,/Bindings 1 and 2.*8 s/);
  assert.doesNotMatch(text,/<br|points\/s|fires\/min|Burn Thread/);
  assert.match(compact,/data-inspect="burn_thread"/);
});
