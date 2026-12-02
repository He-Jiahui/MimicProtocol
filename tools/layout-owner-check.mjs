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
const checks = {};
function check(name, actual, expected) {
  checks[name] = actual;
  for (const [key,value] of Object.entries(expected)) assert.deepEqual(actual[key],value,`${name}: ${key}`);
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
  check('accessoryFacts',await run(`g.toggleBag(); const {ITEM_IDS,ITEMS,readout}=await import('/src/sim/accessory-data.js'); const {t}=await import('/src/i18n/index.js');
    const p=g.raid.player, ids=ITEM_IDS.filter(id=>ITEMS[id].category==='weapon').slice(0,6); for(const id of ids)g.raid.giveItem(id,true,3);
    g.toggleBag();const d=document.querySelector('.accInspect'),s=d.querySelector('summary'),r=d.querySelector('.readScroll');
    const closed=!d.open;for(let n=0;n<50 && document.activeElement!==s;n++)pad(5);if(document.activeElement!==s)throw Error('Cannot reach accessory reader');
    pad(0);pad(5);const focused=document.activeElement===r;const num=ids.filter(id=>r.innerText.includes(t(readout(id,p.items[id])))).length;
    const initialScroll=r.scrollTop;g.padInput({edges:new Set(),held:new Set(),nav:'down'});const scrolled=r.scrollTop>initialScroll;
    pad(1);return {mode:d.dataset.uiMode,closed,focused,numericReadouts:num,scrolled,backAtSummary:!d.open&&document.activeElement===s};`),{mode:'Read',closed:true,focused:true,numericReadouts:6,scrolled:true,backAtSummary:true});
  check('titleBack',await run(`g.toggleBag();g.toTitle();const s=document.querySelector('.titleBrief summary');s.focus();pad(0);pad(1);return {...snap(),readOpen:s.parentElement.open}`),{owner:'title',focus:'SUMMARY',readOpen:false});
  check('stationRedraw',await run(`g.openHub();window.showSt=(await import('/src/ui/hub.js')).showStation;showSt(g,'liaison');const b=document.querySelector('[data-act=accept]:enabled');b.focus();pad(0);const el=document.activeElement;return {removed:!b.isConnected,focusInStation:g.topSurface().contains(el),focusedAction:el.dataset.act,disabled:el.disabled===true}`),{removed:true,focusInStation:true,disabled:false});
  await run(`const {Rng}=await import('/src/core/rng.js'),{rollGear}=await import('/src/sim/loot.js');const it=rollGear(new Rng(127));g.profile.stash.push(it);showSt(g,'quartermaster');const q=s=>document.querySelector(s);q('[data-uid="'+it.uid+'"]').click();const sell=q('[data-act=sell]');sell.focus();pad(0);`);
  await key('ArrowRight'); const right=await run(`return document.activeElement.dataset.act;`);
  await key('Tab'); const wrapped=await run(`return document.activeElement.dataset.act;`);
  await key('Escape');
  check('saleDialog',await run(`g.tick(performance.now());return {right:${JSON.stringify(right)},wrapped:${JSON.stringify(wrapped)},closed:!document.querySelector('dialog[open]'),station:g.hubPanel,backAt:document.activeElement.dataset.act}`),{right:'acceptOffer',wrapped:'cancelOffer',closed:true,station:'quartermaster',backAt:'sell'});
  console.log(JSON.stringify({browser:product,evidence:'E2: disposable game, simulated pad edges and CDP keyboard',checks},null,2));
} finally {close();}
