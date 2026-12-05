// Run with a disposable localhost game/profile booted at /?raid&god&seed=12. This
// freezes its render loop, exercises real sheets and mutates that profile's raid/stock.
// CDP_PORT=<port> LAYOUT_TAB=<target id> node tools/layout-owner-check.mjs >receipt.json
import assert from 'node:assert/strict';
import { cmd, run, close } from './layout-check-client.mjs';
async function key(code, key=code) {
  const windowsVirtualKeyCode = {KeyP:80,ArrowRight:39,Tab:9,Escape:27}[code];
  await cmd('Input.dispatchKeyEvent',{type:'rawKeyDown',code,key,windowsVirtualKeyCode});
  await cmd('Input.dispatchKeyEvent',{type:'keyUp',code,key,windowsVirtualKeyCode});
}
const checks = {}, failures=[];
function check(name, actual, expected) {
  checks[name] = actual;
  for (const [key,value] of Object.entries(expected)) {
    try { assert.deepEqual(actual[key],value,`${name}: ${key}`); }
    catch(error){failures.push(error.message);}
  }
}
try {
  const {product} = await cmd('Browser.getVersion');
  await run(`window.g=window.__game; if (g.state!=='raid'||g.topSurface()) throw Error('Start in the raid with all sheets closed');
    g.frame=()=>{};g.tick(performance.now()); window.fid=id=>document.getElementById(id);
    window.pad=(...buttons)=>g.padInput({edges:new Set(buttons),held:new Set(buttons),nav:null});
    window.snap=()=>({owner:g.topSurface()?.id || g.topSurface()?.className || 'field', focus:document.activeElement.id || document.activeElement.dataset?.act || document.activeElement.tagName, paused:g.paused});`);
  check('startAndA',await run(`pad(9,0);return snap()`),{owner:'pause',focus:'resumeBtn',paused:true});
  await run(`g.setPaused(false);g.toTitle();const range=document.querySelector('[data-act=range]');range.focus();pad(0);
    const dialog=fid('rangeSetup'),retiring=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
    const start=dialog.querySelector('[type=submit]');start.focus();pad(0);if(g.state!=='range')throw Error('Practice range did not start');
    pad(9);fid('rangeConfig').focus();pad(0);await retiring;`);
  check('startOverDialog',await run(`pad(9);const el=document.activeElement;return {...snap(),focusInDialog:fid('rangeSetup').contains(el),entry:el.value,visible:el.checkVisibility(),ring:parseFloat(getComputedStyle(el).outlineWidth)>=2}`),{owner:'rangeSetup',paused:true,focusInDialog:true,entry:'settings',visible:true,ring:true});
  check('rangeBack',await run(`const d=fid('rangeSetup'),closed=new Promise(r=>d.addEventListener('close',r,{once:true}));pad(1);await closed;return snap()`),{owner:'pause',paused:true,focus:'rangeConfig'});
  await run(`g.setPaused(false);g.leaveRange();g.startRaid();g.toggleMap();const s=fid('legendTitle');s.focus();pad(0);pad(1);g.tick(performance.now());`);
  check('mapLegendBack',await run(`return {...snap(),legendOpen:fid('legendTitle').parentElement.open,map:g.hud.mapOpen}`),{owner:'mapModal',focus:'legendTitle',legendOpen:false,map:true});
  await run(`fid('mapZoom').focus();g.setPaused(true);`);await key('KeyP','p');
  check('pauseOverMapP',await run(`g.tick(performance.now());return snap()`),{owner:'mapModal',focus:'mapZoom',paused:false});
  check('bagFromMapPause',await run(`g.setPaused(true);g.input.setTouchMode(true);if(!fid('touchInv').checkVisibility())throw Error('Bag command hidden in Pause');fid('touchInv').click();return {...snap(),bag:g.hud.invOpen,map:g.hud.mapOpen,focusInBag:fid('invModal').contains(document.activeElement)}`),{owner:'invModal',bag:true,map:false,focusInBag:true});
  check('accessoryFacts',await run(`g.toggleBag(); const {SENSORS}=await import('/src/sim/accessory-data.js');
    const p=g.raid.player, ids=Object.keys(SENSORS).slice(0,6);for(const id of ids)g.raid.giveItem(id,true,3);
    g.toggleBag();const el=()=>document.querySelector('[data-bind="s"][data-row="0"]');
    for(let n=0;n<80&&document.activeElement!==el();n++)pad(5);if(document.activeElement!==el())throw Error('Cannot reach binding');
    pad(0);const lifted=el().getAttribute('aria-pressed')==='true',destinations=document.querySelectorAll('.bindPiece.destination').length;
    pad(1);g.tick(performance.now());const cancelled=!g.hud.bag.binding&&document.activeElement===el();
    pad(0);const dest=document.querySelector('[data-bind="s"][data-row="2"]');dest.focus();pad(0);
    const moved=p.pairs[2].s.id===ids[0]&&document.activeElement.dataset.row==='2';
    const receipts=document.querySelectorAll('.binding small'),numericReadouts=[...receipts].filter(e=>/points\\/s.*cost .*fires\\/min/.test(e.innerText)).length;
    return {lifted,destinations,cancelled,moved,numericReadouts};`),{lifted:true,destinations:5,cancelled:true,moved:true,numericReadouts:6});
  check('titleBack',await run(`g.toggleBag();g.toTitle();const s=document.querySelector('.titleBrief summary');s.focus();pad(0);pad(1);return {...snap(),readOpen:s.parentElement.open}`),{owner:'title',focus:'SUMMARY',readOpen:false});
  for(const [mode,w,h,touch] of [['desktop',1280,720,false],['phone',568,320,true]]) {
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:touch});
    await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:touch});
    check('stationRedraw:'+mode,await run(`const {newProfile}=await import('/src/sim/profile.js');g.profile=newProfile();g.openHub();g.input.setTouchMode(${touch});
      window.showSt=(await import('/src/ui/hub.js')).showStation;showSt(g,'liaison');const q=s=>document.querySelector(s);
      const id=g.profile.ops.board[0].id;
      if(${touch}){const row=q('[data-act=contractTerms][data-id="'+id+'"]');row.focus();pad(0);if(!g.topSurface().matches('.sheetCard:modal'))throw Error('Terms did not own focus');}
      const b=q('[data-act=accept][data-id="'+id+'"]:enabled');b.focus();pad(0);const el=document.activeElement;
      return {removed:!b.isConnected,focusInStation:g.topSurface().contains(el),focusedAction:el.dataset.act,disabled:el.disabled===true,accepted:g.profile.ops.active.some(c=>c.id===id)};`),{removed:true,focusInStation:true,disabled:false,accepted:true});
    await run(`const {Rng}=await import('/src/core/rng.js'),{rollGear}=await import('/src/sim/loot.js');const it=rollGear(new Rng(127));g.profile.stash.push(it);showSt(g,'quartermaster');
      const q=s=>document.querySelector(s);const row=q('[data-act=select][data-uid="'+it.uid+'"]');row.focus();pad(0);
      const sell=q('[data-act=sell]');sell.focus();pad(0);if(!g.topSurface().matches('.saleOffer:modal'))throw Error('Quote did not own input');`);
    await key('ArrowRight'); const right=await run(`return document.activeElement.dataset.act;`);
    await key('Tab'); const wrapped=await run(`return document.activeElement.dataset.act;`);
    await key('Escape');
    checks['saleDialog:'+mode]=await run(`g.tick(performance.now());const afterQuote=document.activeElement.dataset.act;
      const card=document.querySelector('.sheetCard:modal');const cardReturned=card===g.topSurface();
      if(card){const done=new Promise(r=>card.addEventListener('close',r,{once:true}));pad(1);await done;}
      return {right:${JSON.stringify(right)},wrapped:${JSON.stringify(wrapped)},closed:!document.querySelector('dialog[open]'),station:g.hubPanel,afterQuote,cardReturned,backAt:document.activeElement.dataset.act};`);
  }
  for(const mode of ['desktop','phone']) check('saleDialog:'+mode,checks['saleDialog:'+mode],{
    right:'acceptOffer',wrapped:'cancelOffer',closed:true,station:'quartermaster',afterQuote:'sell',cardReturned:mode==='phone',backAt:mode==='phone'?'select':'sell'});
  console.log(JSON.stringify({browser:product,evidence:'E2: disposable game, simulated pad edges and CDP keyboard',checks,failures},null,2));
  assert.equal(failures.length,0,failures.join('\n'));
} finally {close();}
