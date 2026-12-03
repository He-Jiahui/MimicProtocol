// Disposable seed-12 localhost game only. Measures input ownership, never human usability.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { run,cmd,close } from './layout-check-client.mjs';
const shot=async file=>writeFile(new URL('../art-x-item-runes/'+file,import.meta.url),Buffer.from((await cmd('Page.captureScreenshot',{format:'webp',quality:72})).data,'base64'));
try {
  const {product:browser}=await cmd('Browser.getVersion');
  await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await run(`window.g=window.__game;g.frame=()=>{};g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'};g.startRaid();
    g.raid.noLethal=true;g.raid.approach=null;g.raid.mainline=null;g.raid.draft('Accessory choice',3);g.hud.openChoice();`);
  const draft=await run(`const r=g.raid,c=r.choice,id=c.ids[0],k=c.cards[id];const picker=document.querySelector('[data-draft-row="'+id+'"]');
    picker.value='4';picker.dispatchEvent(new Event('change',{bubbles:true}));const focuses=document.activeElement?.dataset.draftRow===id;
    return {id,effector:k.effector,focuses,chosen:c.draft.rowById[id],card:document.querySelector('#choiceCards .card').innerText};`);
  assert.equal(draft.chosen,4);assert.ok(draft.focuses);await shot('first-draft.webp');
  const bag=await run(`document.querySelector('#choiceCards .card').click();const r=g.raid,p=r.player;
    const pair=p.pairs[4],initial=[pair.s.id,pair.e.id];r.giveItem('quiet_ear',true,1,0);g.toggleBag();
    const key=(side,row)=>document.querySelector('[data-bind="'+side+'"][data-row="'+row+'"]'),pad=(n)=>g.padInput({edges:new Set([n]),held:new Set([n]),nav:null});
    key('s',4).focus();pad(0);const lifted=key('s',4).getAttribute('aria-pressed')==='true',destinations=document.querySelectorAll('.bindPiece.destination').length;
    pad(1);g.tick(performance.now());const cancelled=g.hud.invOpen&&!g.hud.bag.binding&&document.activeElement===key('s',4);
    key('s',4).focus();pad(0);key('s',0).focus();pad(0);const moved=p.pairs[0].s.id===initial[0]&&document.activeElement===key('s',0);
    return {initial,lifted,destinations,cancelled,moved,lock:p.pairs[0].lockUntil-r.time,lockedRows:[0,4].map(i=>p.pairs[i].lockUntil),numbers:document.querySelectorAll('.binding small').length};`);
  assert.deepEqual(bag.initial,[draft.id,draft.effector]);assert.ok(bag.lifted&&bag.cancelled&&bag.moved);assert.equal(bag.destinations,5);assert.equal(bag.lock,8);assert.equal(bag.numbers,2);await shot('bag-swap.webp');
  console.log(JSON.stringify({browser,evidence:'E2: actual game and browser DOM, seeded draw, synthetic pad edges. Not human or device evidence.',draft,bag},null,2));
} finally {close();}
