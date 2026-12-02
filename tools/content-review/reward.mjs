// Run against a disposable local ?raid&god tab with CDP_PORT and LAYOUT_TAB set.
import assert from 'node:assert/strict';
import { cmd, ev, close } from './cdp.mjs';
import { writeFile } from 'node:fs/promises';
await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
await cmd('Animation.enable'); await cmd('Animation.setPlaybackRate',{playbackRate:0});
const result = {};
try {
  await ev(`(async()=>{const g=__game; g.frame=()=>{};g.state='range'; g.input.setTouchMode(false); g.settings.uiScale=1;g.applySettings();
    const {PracticeSession}=await import('/src/sim/practice.js');g.range=new PracticeSession(); g.begin(g.range.build(g.annex),g.annex);
    window.chest=()=>{g.range.openChest(g.raid);g.hud.handleEvents(g.raid.events.splice(0))};
    window.count=()=>Object.values(g.raid.player.items).reduce((a,b)=>a+b,0);
    window.buttons=()=>[...document.querySelectorAll('#choiceCards button')];
    window.effects=()=>document.querySelector('#choice').getAnimations({subtree:true}).map(a=>{const {delay,duration}=a.effect.getTiming();return [delay,duration]});
    window.selectId=id=>buttons()[g.raid.choice.ids.indexOf(id)].click();
    window.drain=()=>g.hud.handleEvents(g.raid.events.splice(0));return true})()`);
  result.immediate=await ev(`(()=>{chest();const ink=effects(); const b=buttons()[0]; const focused=b===document.activeElement;b.click();return {focused,ink,count:count(),closed:!__game.raid.choice}})()`);
  if (result.immediate.closed){
    const point=await ev(`(()=>{chest();const b=buttons()[0],r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y))}})()`);
    for(const type of ['mousePressed','mouseReleased']) await cmd('Input.dispatchMouseEvent',{type,x:point.x,y:point.y,button:'left',clickCount:1});
    result.pointer={hit:point.hit,count:await ev('count()')};
    result.reset=await ev(`(()=>{chest();const plate=document.querySelector('#choice').firstElementChild, enter=plate.getAnimations()[0];selectId('reset');drain();const focus=document.activeElement.textContent, samePlate=enter===plate.getAnimations()[0];const g=__game;g.input.pressed.add('Escape');g.tick(performance.now());return {focus,samePlate,backClosed:!g.raid.choice,paused:g.paused,count:count()}})()`);
    await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    result.reduced=await ev(`(()=>{chest();const ink=effects();selectId('reset');drain();selectId('confirm');return {ink,count:count(),closed:!__game.raid.choice}})()`);
    await ev(`chest()`);
    for(const type of ['keyDown','keyUp'])await cmd('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...type==='keyDown'?{text:'\r'}:{}});
    result.keyboard={count:await ev('count()'),closed:await ev('!__game.raid.choice')};
    result.pad=await ev(`(async()=>{const g=__game,{padFrame}=await import('/src/ui/pad.js'),state={};
      const button=on=>padFrame(state,{buttons:[{pressed:on}]},1/60);button(true);chest();g.padInput(button(true));
      const held=count(),stillOpen=!!g.raid.choice;g.padInput(button(false));g.padInput(button(true));
      return {held,stillOpen,afterFresh:count(),closed:!g.raid.choice}})()`);
    assert.deepEqual(result.pointer,{hit:true,count:2});
    assert.deepEqual(result.reset,{focus:'1Keep everything',samePlate:true,backClosed:true,paused:false,count:2});
    assert.deepEqual(result.reduced,{ink:[],count:0,closed:true});
    assert.deepEqual(result.keyboard,{count:1,closed:true});
    assert.deepEqual(result.pad,{held:1,stillOpen:true,afterFresh:2,closed:true});
  }
  console.log(result);await writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
} finally {await cmd('Animation.setPlaybackRate',{playbackRate:1});await cmd('Emulation.setEmulatedMedia',{features:[]});close()}
