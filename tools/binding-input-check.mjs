// Disposable seed-12 localhost game only. Measures input ownership, never human usability.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { run,cmd,close } from './layout-check-client.mjs';
const press=async (key,code,virtualKey)=>{
  for(const type of ['keyDown','keyUp']) await cmd('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:virtualKey,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
};
// An explicit output path captures the B6 confirmation instead of updating the B1 baseline.
const removeShot=process.argv[2];
async function checkRemove(mouse) {
  const before=await run(`const r=g.raid,p=r.player;
    const {SENSORS}=await import('/src/sim/accessory-data.js');
    for(const id of ['strike_plate','arc_splitter'])r.giveItem(id,true,4);
    for(const id of Object.keys(SENSORS)){
      if(p.pairs.every(row=>row.s))break;
      if(!p.items[id])r.giveItem(id,true);
    }
    r.draft('Accessory Case',3);const i=r.choice.ids.indexOf('cage_current');
    if(i<0)throw Error('Reward did not offer Cage Current');r.pickChoice(i);g.toggleBag();
    window.removeLedger=()=>({items:p.items,links:p.links,struck:[...p.struck],credits:p.credits});
    return {ledger:removeLedger(),sensors:p.pairs.filter(row=>row.s).length,effectors:p.pairs.filter(row=>row.e).length};`);
  assert.equal(before.sensors,6);assert.ok(before.effectors<6);assert.deepEqual(before.ledger.links,['cage_current']);
  const root='#invBody .backpackRig details.discard';
  const halves='[data-part="strike_plate"], [data-part="arc_splitter"]';
  assert.equal(await run(`return document.querySelector('${root}').querySelectorAll('${halves}').length;`),1,'One entry for the whole pair');
  const entry=`${root} details:has(${halves})`;
  const activate=async selector=>{
    const point=await run(`const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});
      const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
      if(!el.contains(document.elementFromPoint(x,y)))throw Error('Remove control is covered: '+el.innerText);
      return {x,y};`);
    await mouse('mouseMoved',point);await mouse('mousePressed',point,1);await mouse('mouseReleased',point);
  };
  await activate(root+' > summary');await activate(entry+' > summary');
  await activate(entry+' [data-cancel]');assert.deepEqual(await run('return removeLedger();'),before.ledger);
  assert.ok(await run(`return !document.querySelector('${entry}').open;`));
  await activate(entry+' > summary');
  const confirmation=await run(`const el=document.querySelector('${entry}');el.scrollIntoView({block:'center'});
    return el.innerText;`);
  assert.match(confirmation,/Remove Cage Current whole: Strike Plate and Arc Splitter are both lost and struck for this raid/);
  assert.match(confirmation,/A synthesized pair cannot be split/);assert.match(confirmation,/Confirm removal/);
  if(removeShot){const shot=await cmd('Page.captureScreenshot',{format:'png'});await writeFile(removeShot,Buffer.from(shot.data,'base64'));}
  await activate(entry+' [data-part]');
  const after=await run(`const p=g.raid.player;return {ledger:removeLedger(),halvesInSockets:p.pairs.flatMap(row=>[row.s?.id,row.e?.id])
    .filter(id=>id==='strike_plate'||id==='arc_splitter'),controls:document.querySelectorAll('#invBody [data-part]').length};`);
  const {strike_plate,arc_splitter,...survivors}=before.ledger.items;
  assert.ok(strike_plate>=4&&arc_splitter>=4);assert.deepEqual(after.ledger.items,survivors);
  assert.deepEqual(after.ledger.struck.toSorted(),['arc_splitter','strike_plate']);assert.deepEqual(after.ledger.links,[]);
  assert.deepEqual(after.halvesInSockets,[]);assert.equal(after.ledger.credits,before.ledger.credits);assert.equal(after.controls,0);
  await run('g.toggleBag();');return {before,cancelPreservedLedger:true,confirmation,after};
}
try {
  const {product:browser}=await cmd('Browser.getVersion');
  await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  const draft=await run(`window.g=window.__game;g.frame=()=>{};g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'};g.startRaid();
    const r=g.raid;r.noLethal=true;r.approach=null;r.mainline=null;r.draft('Accessory choice',3);g.hud.openChoice();
    await document.fonts.ready;await Promise.all(document.querySelector('#choice').getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
    const panel=document.querySelector('#choice'), cards=[...panel.querySelectorAll('.card')];
    return {seed:r.seed,ids:r.choice.ids,categories:r.choice.ids.map(id=>r.choice.cards[id].category),
      cards:cards.map(card=>card.innerText),pickers:panel.querySelectorAll('select,[data-draft-row]').length};`);
  assert.equal(draft.seed,12);assert.equal(draft.pickers,0);assert.equal(draft.cards.length,3);
  assert.deepEqual(new Set(draft.categories),new Set(['sensor','effector']));
  draft.cards.forEach((text,i)=>{assert.match(text,/Binding 1\b/);assert.ok(text.includes('random starter '+(draft.categories[i]==='sensor'?'effector':'sensor')));});
  const png=!removeShot && await cmd('Page.captureScreenshot',{format:'webp',quality:80});
  await press('3','Digit3',51);assert.equal(await run('return document.activeElement.dataset.i;'),'2');
  await press('ArrowLeft','ArrowLeft',37);assert.equal(await run('return document.activeElement.dataset.i;'),'1');
  assert.equal(await run('return g.raid.player.itemCount;'),0);await press('Enter','Enter',13);
  assert.equal(await run('return g.raid.player.itemCount;'),2,'Enter takes the focused card and its starter');
  const bag=await run(`const r=g.raid,p=r.player,pair=p.pairs[0];
    const initial=[pair.s.id,pair.e.id],count=p.itemCount,closed=!r.choice;
    r.giveItem('quiet_ear',true);g.toggleBag();
    window.socket=(side,row)=>document.querySelector('#invBody [data-bind="'+side+'"][data-row="'+row+'"]');
    window.pad=(n,nav=null)=>g.padInput({edges:new Set(n===null?[]:[n]),held:new Set(n===null?[]:[n]),nav});
    window.statusText=()=>document.querySelector('#invBody .rigStatus').innerText;
    window.rigResult=()=>({ids:p.pairs.slice(0,2).map(r=>r.s?.id),pauses:p.pairs.slice(0,2).map(r=>r.lockUntil-g.raid.time),focused:document.activeElement===socket('s',1)});
    window.fixture=structuredClone(p.pairs);
    window.resetFixture=()=>{if(g.hud.invOpen)g.toggleBag();p.pairs=structuredClone(fixture);g.toggleBag();};
    return {initial,count,closed};`);
  assert.equal(bag.count,2);assert.ok(bag.closed);assert.equal(bag.initial[draft.categories[1]==='sensor'?0:1],draft.ids[1]);
  const center=async (side,row)=>run(`const el=socket('${side}',${row});el.scrollIntoView({block:'center'});const b=el.getBoundingClientRect();
    const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);if(!el.contains(hit))throw Error('Socket is covered: '+JSON.stringify({box:b.toJSON(),hit:hit?.outerHTML.slice(0,200),paused:g.paused,viewport:[innerWidth,innerHeight]}));return {x:b.x+b.width/2,y:b.y+b.height/2};`);
  const mouse=(type,point,buttons=0)=>cmd('Input.dispatchMouseEvent',{type,...point,button:type==='mouseMoved'?'none':'left',buttons,clickCount:type==='mouseMoved'?0:1});
  const click=async (side,row)=>{const p=await center(side,row);await mouse('mouseMoved',p);await mouse('mousePressed',p,1);await mouse('mouseReleased',p);};
  const touch=(type,point)=>cmd('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  const enter=()=>press('Enter','Enter',13);
  const expected={ids:['quiet_ear',bag.initial[0]],pauses:[8,8],focused:true};
  const checkPreview=async()=>{
    const text=await run('return statusText();');assert.match(text,/Bindings 1 and 2 lose their charge and pause for 8 s/);
    assert.equal((text.match(/points\/s/g)||[]).length,2,'Both links have a readout before commit');
    assert.deepEqual(await run('return g.raid.player.pairs.slice(0,2).map(r=>r.s?.id);'),[bag.initial[0],'quiet_ear']);
    return text;
  };
  bag.routes={};
  for(const mode of ['mouse','drag','keyboard','gamepad','hover-enter','hover-pad','touch']){
    await run('resetFixture();');
    if(mode==='mouse'){
      await click('s',0);await mouse('mouseMoved',await center('s',1));await checkPreview();await click('s',1);
    } else if(mode==='drag'){
      const from=await center('s',0);await mouse('mouseMoved',from);await mouse('mousePressed',from,1);
      await mouse('mouseMoved',{x:from.x+8,y:from.y},1);const to=await center('s',1);
      await mouse('mouseMoved',to,1);await checkPreview();await mouse('mouseReleased',to);
    } else if(mode==='keyboard'){
      await run("socket('s',0).focus();");await enter();await press('ArrowRight','ArrowRight',39);await checkPreview();await enter();
    } else if(mode==='gamepad'){
      await run("socket('s',0).focus();pad(0);pad(null,'right');");await checkPreview();await run('pad(0);');
    } else if(mode.startsWith('hover-')){
      await click('s',0);await mouse('mouseMoved',await center('s',1));await checkPreview();
      assert.ok(await run("return document.activeElement===socket('s',1);"));
      if(mode==='hover-enter')await enter();else await run('pad(0);');
    } else {
      await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      await cmd('Emulation.setTouchEmulationEnabled',{enabled:true});await run('g.input.setTouchMode(true);g.orientation.sync();');
      assert.ok(await run("return document.querySelector('#orientationGate').open;"),'Portrait touch is gated');
      await cmd('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
      await run("g.orientation.sync();if(document.querySelector('#orientationGate').open)throw Error('Landscape gate is still open');document.querySelector('#resumeBtn').click();");
      await touch('touchStart',await center('s',0));await touch('touchEnd');
      await touch('touchStart',await center('s',1));await checkPreview();await touch('touchEnd');
    }
    bag.routes[mode]=await run('return rigResult();');assert.deepEqual(bag.routes[mode],expected,mode);
  }
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:false});
  await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await run('g.input.setTouchMode(false);resetFixture();');
  await click('s',0);await click('e',0);
  assert.match(await run('return statusText();'),/Sensors go in sensor sockets/);
  for(const back of ['Escape','B']){
    if(back==='B')await run("resetFixture();socket('s',0).focus();pad(0);");
    for(const first of [true,false]){
      if(back==='Escape')await press('Escape','Escape',27);else await run('pad(1);');
      await run('g.tick(performance.now());');assert.equal(await run('return g.hud.invOpen;'),first);
      if(first)assert.ok(await run("return !g.hud.bag.binding&&document.activeElement===socket('s',0);"));
    }
  }
  bag.remove=await checkRemove(mouse);
  bag.range=await run(`const {PracticeSession}=await import('/src/sim/practice.js');
    const {assemblePractice}=await import('/src/sim/accessory-draft.js');
    g.range=new PracticeSession();g.state='range';g.refreshRange();const r=g.raid;
    r.giveItem('bore_tap',true,1,0);r.giveItem('strike_plate',true,4,3);r.giveItem('arc_splitter',true,5,3);
    if(!assemblePractice(r,'cage_current'))throw Error('Practice recipe did not assemble');g.toggleBag();
    return {range:!!document.querySelector('.rangeBindings .accGrid'),cargo:!!document.querySelector('#invBody .packGrid')};`);
  assert.deepEqual(bag.range,{range:true,cargo:false});
  await click('s',3);assert.match(await run('return statusText();'),/Locked: this pair cannot be swapped/);
  await run("socket('e',3).focus();pad(0);");assert.match(await run('return statusText();'),/Locked: this pair cannot be swapped/);
  await click('s',0);
  assert.deepEqual(await run(`return [...document.querySelectorAll('.bindPiece.destination')].map(b=>[b.dataset.bind,+b.dataset.row]);`),[['s',1],['s',2],['s',4],['s',5]]);
  await click('s',3);assert.match(await run('return statusText();'),/Locked: this pair cannot be swapped/);
  // A lift is already active. A drag that starts on a locked socket must not transport it.
  const blocked=await center('s',3),empty=await center('s',1);
  await mouse('mouseMoved',blocked);await mouse('mousePressed',blocked,1);await mouse('mouseMoved',empty,1);await mouse('mouseReleased',empty);
  assert.match(await run('return statusText();'),/Locked: this pair cannot be swapped/);
  assert.ok(await run(`return g.raid.player.pairs[0].s?.id==='bore_tap'&&!g.raid.player.pairs[1].s&&g.hud.bag.binding?.row===0;`));
  await mouse('mouseMoved',await center('s',0));await mouse('mouseMoved',await center('s',1));assert.match(await run('return statusText();'),/No pause in practice/);
  await click('s',1);assert.ok(await run(`const r=g.raid;return !r.player.pairs[0].s&&r.player.pairs[1].s.id==='bore_tap'&&
    [0,1].every(i=>r.player.pairs[i].lockUntil===r.time)&&r.player.pairs[3].adv==='cage_current'&&document.activeElement===socket('s',1);`));
  if(png)await writeFile(new URL('../art-x-item-runes/first-draft.webp',import.meta.url),Buffer.from(png.data,'base64'));
  console.log(JSON.stringify({browser,evidence:'E2: seeded game, browser mouse, drag, keyboard and emulated touch; synthetic pad edges. No physical-device session.',draft,bag},null,2));
} finally {close();}
