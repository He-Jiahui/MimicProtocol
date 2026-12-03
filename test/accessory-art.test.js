import test from 'node:test';
import assert from 'node:assert/strict';
import { SENSORS, PIECES, ADVANCED, STOCK, EFFECTORS } from '../src/sim/accessory-data.js';
import { station, initPairs } from '../src/sim/accessory-draft.js';
import { accessoryGrid, chargeStrip, discardControls, highlightPair } from '../src/ui/accessories.js';
import { Hud } from '../src/ui/hud.js';
import { BagScreen } from '../src/ui/bag.js';
import { artCell, icon } from '../src/ui/icons.js';
import { meterArt } from '../src/ui/meter-art.js';
import { raidBonusArt, RUNE_IDS } from '../src/ui/raid-bonus-art.js';
import { queueProc, drawProcs, procTiming } from '../src/render/binding-effects.js';
import { AudioSys } from '../src/ui/audio.js';

const rows = { ...PIECES, ...ADVANCED, ...STOCK };
function player() {const p={classId:'rifleman'};initPairs(p);return p;}
function withSheet(fn) {
  const previous=globalThis.document, els={};
  const stub=()=>({children:[],innerHTML:'',textContent:'',classList:{add(){},remove(){},contains(){return false;}},querySelector:()=>null,querySelectorAll:()=>[],focus(){}});
  globalThis.document={getElementById:id=>els[id]??=stub(),activeElement:null};
  try {fn(els);} finally {if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
}
const show=(raid)=>Hud.prototype.openChoice.call({raid,focusChoice(){}});
test('all 56 pictures occupy unique cells on the new sheet, including the card and ledger consumers',()=>withSheet(els=>{
  assert.equal(RUNE_IDS.length,56);assert.deepEqual(new Set(RUNE_IDS),new Set(Object.keys(rows)));
  const pictures=new Set();
  for(const [id,def] of Object.entries(rows)){
    assert.equal(raidBonusArt(id),id); assert.equal(artCell(id).sheet,'rune');pictures.add(icon(id));
    show({choice:{title:'Offer',ids:[id],cards:{[id]:{name:def.name,desc:def.desc}}}});
    assert.ok(els.choiceCards.innerHTML.includes(`<span class="g">${icon(id)}</span><span class="t">${def.name}</span>`));
    if(ADVANCED[id])assert.ok(els.choiceCards.innerHTML.includes(`${PIECES[def.sensor].name} + ${PIECES[def.effector].name}`));
    assert.equal(meterArt(def.name,'dealt'),id);
  }
  assert.equal(pictures.size,56);
}));
test('pieces keep their picture on field, binding sheet, draft inspection, discard and acquisition',()=>{
  for(const [id,def] of Object.entries(PIECES)){
    const p=player();p.pairs[0][SENSORS[id]?'s':'e']={id,n:2};
    for(const sheet of [chargeStrip(p,1),accessoryGrid(p,'bag'),accessoryGrid(p,'draft'),discardControls(p,[id])])assert.ok(sheet.includes(icon(id)),id);
    let html;Hud.prototype.handleEvents.call({toast(_,render){html=render();}},[{t:'item',id,...def,count:2}]);assert.ok(html.includes(icon(id)) && html.includes(def.name));
  }
});
test('locked pairs keep their own recipe picture and ingredient levels; every bag activation refuses them',()=>{
  for (const [id,recipe] of Object.entries(ADVANCED)) {
    const p=player();Object.assign(p.pairs[0],{s:{id:recipe.sensor,n:4},e:{id:recipe.effector,n:5},adv:id});
    const bag=accessoryGrid(p,'bag');assert.ok(bag.includes(icon(id)));assert.ok(bag.includes('4/4'));assert.ok(bag.includes('5/4'));assert.ok(bag.includes('cannot be swapped'));
    for (const side of ['s','e']) {
      const row=p.pairs[0], screen={raid:{player:p}}; BagScreen.prototype.bindPiece.call(screen,side,0);assert.equal(screen.binding,undefined);assert.equal(p.pairs[0],row);
    }
  }
});
test('station confirmations picture the reserved card, Press recipient or surrendered reprint donor; Keep has none',()=>withSheet(els=>{
  for(const [kind,picks,art] of [['compactor',['cage_current'],'cage_current'],['compactor',['strike_plate','trigger_cam'],'trigger_cam'],['reprinter',['strike_plate'],'strike_plate']]){
    const p=player();p.pairs[0].s={id:'strike_plate',n:4};p.pairs[0].e={id:'arc_splitter',n:4};p.pairs[1].s={id:'trigger_cam',n:1};
    const r={player:p,offerChoice(title,ids,pick,cards){this.choice={title,ids,pick,cards};}};
    station(r,{kind,state:'known'});for(const id of picks){assert.ok(r.choice.ids.includes(id));r.choice.pick(id);}show(r);
    assert.ok(els.choiceCards.innerHTML.includes(`<span class="g">${icon(art)}</span><span class="t">Confirm</span>`));assert.equal((els.choiceCards.innerHTML.match(/class="art art-rune"/g)||[]).length,1);
  }
}));
test('strip samples preserve the real count, percent, saturation and bright-to-rest transition with one heavy winner',()=>{
  const p=player();Object.assign(p.pairs[0],{s:{id:'bore_tap',n:1},lastFires:289,lastFireAt:5,meter:4,percent:40,saturated:true});
  assert.match(chargeStrip(p,5,0),/saturated highlight recent/);assert.match(chargeStrip(p,5),/×289/);assert.match(chargeStrip(p,5),/40%/);assert.doesNotMatch(chargeStrip(p,6.21),/ recent/);
  const fires=[{t:'itemFire',pair:0,cost:10},{t:'itemFire',pair:1,cost:120}];assert.equal(highlightPair(fires,1,0),1);assert.equal(highlightPair(fires,1.49,1),null);assert.equal(highlightPair(fires,1.5,1),1);
});
test('every effector draws, expires, obeys the VFX slider; thirty simultaneous requests keep at most 24 visuals',()=>{
  for(const d of Object.values(EFFECTORS)){
    let marks=0;const s={time:0,by:0,opts:{procEffects:1},gy:()=>0,streak(){marks++;},ring(){marks++;}};
    const event={...d,x:2,z:1,fromX:0,fromZ:0,dx:1,dz:0}; queueProc(s,event);s.time=procTiming(d.cost)[0]+.04;drawProcs(s);assert.ok(marks,d.id);
    s.time=2;drawProcs(s);assert.equal(s.bindingCues.length,0);s.opts.procEffects=0;queueProc(s,event);assert.equal(s.bindingCues.length,0);
    s.opts.procEffects=1;for(let i=0;i<30;i++)queueProc(s,event);assert.equal(s.bindingCues.length,24);
  }
});
test('audio receipts never exceed eight simultaneous voices, three per ID or the 80–120 ms repeat gate',()=>{
  const audio=new AudioSys();audio.ctx={state:'running',currentTime:1};let count=0;audio.tone=()=>count++;
  for(const id of Object.keys(EFFECTORS))audio.playProc({id,cost:100,pair:1});assert.equal(count,8);
  audio.ctx.currentTime=10;for(let i=0;i<10;i++)audio.playProc({id:'heavy',cost:100,pair:1});assert.equal(count,9);
  audio.ctx.currentTime+=.119;audio.playProc({id:'heavy',cost:100,pair:1});assert.equal(count,9);
  audio.ctx.currentTime+=.001;audio.playProc({id:'heavy',cost:100,pair:1});assert.equal(count,10);
});
test('item damage number merging keys on victim and pair for 150 ms, even when other hits interleave',()=>{
  const hud={nums:[]}, dmg=(itemPair,targetId)=>({t:'dmg',x:0,z:0,h:1,itemPair,targetId,amount:10});
  Hud.prototype.handleEvents.call(hud,[dmg(0,12),dmg(0,13),dmg(1,12),dmg(0,12),dmg(null,12)]);
  assert.deepEqual(hud.nums.map(n=>n.amount),[20,10,10,10]);
  hud.nums[0].t=.15;Hud.prototype.handleEvents.call(hud,[dmg(0,12)]);assert.equal(hud.nums.length,5);
});
