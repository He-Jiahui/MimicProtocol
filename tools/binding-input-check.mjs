// Disposable seed-12 localhost game only. Measures input ownership, never human usability.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { run,cmd,close } from './layout-check-client.mjs';
const press=async (key,code,virtualKey)=>{
  for(const type of ['keyDown','keyUp']) await cmd('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:virtualKey,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
};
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
  const png=await cmd('Page.captureScreenshot',{format:'webp',quality:80});
  await press('3','Digit3',51);assert.equal(await run('return document.activeElement.dataset.i;'),'2');
  await press('ArrowLeft','ArrowLeft',37);assert.equal(await run('return document.activeElement.dataset.i;'),'1');
  assert.equal(await run('return g.raid.player.itemCount;'),0);await press('Enter','Enter',13);
  assert.equal(await run('return g.raid.player.itemCount;'),2,'Enter takes the focused card and its starter');
  const bag=await run(`const r=g.raid,p=r.player,pair=p.pairs[0];
    const initial=[pair.s.id,pair.e.id],count=p.itemCount,closed=!r.choice;
    r.giveItem('quiet_ear',true);g.toggleBag();
    const key=(side,row)=>document.querySelector('[data-bind="'+side+'"][data-row="'+row+'"]'),pad=(n)=>g.padInput({edges:new Set([n]),held:new Set([n]),nav:null});
    key('s',0).focus();pad(0);const lifted=key('s',0).getAttribute('aria-pressed')==='true',destinations=document.querySelectorAll('.bindPiece.destination').length;
    pad(1);g.tick(performance.now());const cancelled=g.hud.invOpen&&!g.hud.bag.binding&&document.activeElement===key('s',0);
    key('s',0).focus();pad(0);key('s',1).focus();pad(0);const moved=p.pairs[1].s.id===initial[0]&&p.pairs[0].s.id==='quiet_ear'&&document.activeElement===key('s',1);
    return {initial,count,closed,lifted,destinations,cancelled,moved,pauses:[0,1].map(i=>p.pairs[i].lockUntil-r.time),numbers:document.querySelectorAll('.binding small').length};`);
  assert.equal(bag.count,2);assert.ok(bag.closed);assert.equal(bag.initial[draft.categories[1]==='sensor'?0:1],draft.ids[1]);
  assert.ok(bag.lifted&&bag.cancelled&&bag.moved);assert.equal(bag.destinations,5);assert.deepEqual(bag.pauses,[8,8]);assert.equal(bag.numbers,2);
  await writeFile(new URL('../art-x-item-runes/first-draft.webp',import.meta.url),Buffer.from(png.data,'base64'));
  console.log(JSON.stringify({browser,evidence:'E2: seeded game, browser keyboard input and synthetic pad edges.',draft,bag},null,2));
} finally {close();}
