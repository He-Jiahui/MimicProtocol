// Surface fixture: a disposable local game document, CDP_PORT, LAYOUT_TAB and a JSON output path.
// Mount the production HUD, Raid and Barracks without requiring a 3D scene or profile writes.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {cmd, ev, close} from './cdp.mjs';
const output = {viewport: [390, 844], evidence: 'E2: headless Chrome, emulated touch, production panels in isolation'};
try {
  await cmd('Emulation.setDeviceMetricsOverride', {width:390, height:844, deviceScaleFactor:1, mobile:true});
  await cmd('Emulation.setTouchEmulationEnabled', {enabled:true});
  await cmd('Animation.enable'); await cmd('Animation.setPlaybackRate', {playbackRate:0});
  output.wager = await ev(`(async()=>{
    if (window.__game) __game.frame=()=>{};
    document.documentElement.classList.add('touchUI');
    document.querySelector('#screen').replaceChildren(); document.querySelector('#fatal').classList.add('hidden');
    const {Hud} = await import('/src/ui/hud.js'), {Raid} = await import('/src/sim/raid.js'),
      {generateWorld} = await import('/src/sim/world.js'), {completeEventInteract} = await import('/src/sim/events.js');
    const hud = new Hud(), raid = new Raid({world:generateWorld(192,{annex:true}), mode:'sandbox', seed:7});
    hud.touchMode=true; hud.raid=raid; raid.player.credits=100;
    const ev={id:1,kind:'wager',state:'known',zone:2,uses:0}; raid.evts||={done:0};
    completeEventInteract(raid,{ev}); raid.rLoot.float=()=>0.7; hud.handleEvents(raid.events.splice(0));
    window.growthProbe={hud,raid,ev};
    const panel=document.querySelector('#choice'), b=panel.querySelector('button'), r=b.getBoundingClientRect();
    const x=r.left+r.width/2, y=r.top+r.height/2;
    return {credits:raid.player.credits, ids:raid.choice.ids, x,y, fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&b.scrollWidth<=b.clientWidth,
      hit:b.contains(document.elementFromPoint(x,y)), focus:b===document.activeElement, text:b.innerText,
      timings:panel.getAnimations({subtree:true}).map(a=>{const {delay,duration}=a.effect.getTiming();return {delay,duration}})};
  })()`);
  const {x,y}=output.wager;
  await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  output.afterTap=await ev(`(()=>{const {raid,ev}=growthProbe;return {credits:raid.player.credits, outcome:ev.last, misses:ev.miss, resolved:raid.events.filter(e=>e.t==='wager').length, hidden:document.querySelector('#choice').classList.contains('hidden')}})()`);
  output.barracks=await ev(`(async()=>{const {showBarracks}=await import('/src/ui/hub.js'),{newProfile}=await import('/src/sim/profile.js');
    const result=[];for(const id of ['blade','summoner']){const g={hud:growthProbe.hud,profile:newProfile(),barracksClass:id};showBarracks(g);
      const branches=[...document.querySelectorAll('.barracks .branch')],base=branches.at(-1), el=base.querySelector('.bh small');el.scrollIntoView({block:'center'});
      const r=el.getBoundingClientRect();result.push({id,label:el.innerText,retiredButtons:base.querySelectorAll('button').length,firstBranchButtons:branches[0].querySelectorAll('button').length,
        labelFits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
        enter:document.querySelector('.barracks').getAnimations().map(a=>a.effect.getTiming().duration)});
    }return result})()`);
  console.log(output);await writeFile(process.argv[2],JSON.stringify(output,null,2)+'\n');
  assert.deepEqual(output.wager.ids,['reveal']); assert.ok(output.wager.focus&&output.wager.hit&&output.wager.fits);
  assert.deepEqual(output.afterTap,{credits:60,outcome:'nothing',misses:1,resolved:1,hidden:true});
  assert.ok(output.wager.timings.length&&output.wager.timings.every(a=>a.duration+a.delay<=272));
  assert.ok(output.barracks.every(b=>b.label==='Base kit'&&b.retiredButtons===0&&b.firstBranchButtons>0&&b.labelFits&&b.enter.length&&b.enter.every(ms=>ms<=200)));
} finally {await cmd('Animation.setPlaybackRate',{playbackRate:1});close()}
