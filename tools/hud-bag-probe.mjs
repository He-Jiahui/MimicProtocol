// Called by mobile-probe.mjs --hud-bag in a private Chrome profile. One field,
// six bindings and the owner's clipped union are shared by before/after runs.
export async function probeHudBag({cmd,run,setView,press,sleep,out,views}) {
  out.viewports=views;out.scales=[1,1.25];
  await run(`g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'}; g.startRaid({explore:true});
    const r=g.raid; r.approach=null; r.mainline=null; r.chapter=null; r.noLethal=true;
    const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js');
    for(let i=0;i<6;i++)for(const id of [Object.keys(SENSORS)[i],Object.keys(EFFECTORS)[i]])
      if(!r.giveItem(id,true,1,i))throw Error('Cannot populate row '+i);
    window.drawField=()=>g.hud.update(g.raid,g.scene,0,g.input);
    const {measureField,unionArea}=await import('/tools/layout-probe.js');
    window.geometry=()=>{
      const vis=e=>e?.checkVisibility({opacityProperty:true,visibilityProperty:true}) && e.getClientRects().length;
      const rect=id=>{const e=document.getElementById(id);return vis(e)?e.getBoundingClientRect().toJSON():null};
      const bag=rect('hudBag'),menu=rect('touchMenu'),map=rect('mapWrap');
      const obstacles=Object.fromEntries(['touchMenu','mapWrap','bossBar','lessonCard','banner','relay','navDrive','rangeTargets','toasts'].map(id=>[id,rect(id)]));
      const collisions=Object.entries(obstacles).filter(([,b])=>bag&&b&&bag.left<b.right&&b.left<bag.right&&bag.top<b.bottom&&b.top<bag.bottom).map(([id])=>id);
      const m=measureField(),button=document.getElementById('hudBag');
      const overlap=(a,b)=>a&&b?Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)):0;
      const debug=rect('frameDiagnostics'),dot=button&&getComputedStyle(button,'::after');
      const debugOverlap=overlap(bag,debug), icon=button?.querySelector('.art')?.getBoundingClientRect();
      const buttonHits=bag&&[1,bag.width/2,bag.width-1].every(dx=>[1,bag.height/2,bag.height-1].every(dy=>button.contains(document.elementFromPoint(bag.x+dx,bag.y+dy))));
      return {bag,menu,map,obstacles,collisions,debugOverlap,debugIconOverlap:overlap(icon,debug),buttonHits,
        dot:dot?.content==='\"\"'?[parseFloat(dot.width)*button.currentCSSZoom,parseFloat(dot.height)*button.currentCSSZoom]:null,mode:m.mode,coverage:m.coverage,area:unionArea(m.rects),withoutBagArea:unionArea(m.rects.filter(r=>r.id!=='hudBag')),
        strip:document.querySelectorAll('#itemRow [data-inspect]').length,aimTop:Math.max(menu?.bottom||0,map?.bottom||0),
        hit:bag&&button.contains(document.elementFromPoint(bag.x+bag.width/2,bag.y+bag.height/2)),badge:button?.hasAttribute('data-rig-badge'),
        hint:button?.innerText,rects:m.rects};
    }; drawField();`);
  const matrix=out.hudBag=[], errs=out.errors;
  async function sample(name,w,h,scale,touch=true) {
    const shot=await run('drawField();return geometry()'); matrix.push({name,w,h,scale,touch,...shot});
    const {bag,menu,map,obstacles,hit,collisions}=shot, eps=.15;
    const reasons=[];
    if(!bag || !hit || !shot.buttonHits) reasons.push('missing Bag hit');
    if(bag) {
      const size=touch?44:32;
      if(Math.abs(bag.width-size)>eps||Math.abs(bag.height-size)>eps) reasons.push('target size');
      if(touch && (!menu || Math.abs(menu.x-bag.right-4)>eps || Math.abs(menu.y-bag.y)>eps || bag.bottom>shot.aimTop+eps)) reasons.push('Menu gap/top or aim zone');
      if(!touch && ((name==='desktop' && !map) || (map && bag.right>map.left+eps) || !shot.hint?.includes('[Tab]'))) reasons.push('desktop placement or hint');
      if(!shot.rects.some(r=>r.id==='hudBag' && Math.abs((r.right-r.left)*(r.bottom-r.top)-size*size)<1) || shot.area<=shot.withoutBagArea) reasons.push('Bag missing from coverage');
    }
    if(shot.debugOverlap) reasons.push('debug overlay covers Bag');
    if(collisions.length) reasons.push('overlap: '+collisions.join(','));
    if(name==='settled' && bag && (!shot.badge || !shot.dot?.every(v=>Math.abs(v-10)<.05))) reasons.push('filled rig has no 10px dot');
    if(name==='settled' && shot.strip!==6) reasons.push('missing occupied strip');
    const owner={boss:'bossBar',banner:'banner',chapter:'lessonCard',driving:'navDrive',prologue:'toasts'}[name];
    if(owner&&!obstacles[owner]) reasons.push('missing '+owner+' fixture');
    errs.push(...reasons.map(e=>`${name} ${w}x${h} @${scale}: ${e}`));
  }
  async function touchMatrix(name) {
    for(const [,w,h] of views) for(const scale of out.scales) {await setView(w,h,scale);await sample(name,w,h,scale);}
  }
  await touchMatrix('settled');
  if(!await run('return !!document.getElementById("hudBag")'))return; // The pre-MF5 receipt is expected to be red here.
  await run(`g.raid.boss={active:true,e:{kind:'matron',hp:1900,maxHp:3900},phase:2,poise:0,swing:true};`);
  await touchMatrix('boss');
  await run(`g.raid.boss=null; g.hud.handleEvents([{t:'banner',title:'DROPSHIP ON STATION',sub:'The rooftop pad is open.',col:'#55e88a'}]);
    await Promise.allSettled(document.querySelector('#banner').getAnimations().map(a=>a.finished));`);
  await touchMatrix('banner');
  await run(`const {PARKED,useCar}=await import('/src/sim/cars.js');const r=g.raid,car=r.cars.find(c=>c.stamp===PARKED && c.hp && !c.speed);
    useCar(r,{st:car}); if(r.driving!==car)throw Error('Vehicle did not board');`);
  await touchMatrix('driving');
  await run(`const {chooseChapterMode}=await import('/src/sim/chapter-track.js');chooseChapterMode(g.profile,'mainline');g.startRaid();`);
  await touchMatrix('chapter');

  const entry=out.bagEntry={};
  const fresh=`g.startRaid({explore:true});g.raid.approach=null;g.raid.mainline=null;g.raid.chapter=null;drawField();`;
  const settle=`await Promise.allSettled(document.getElementById('invModal').getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`;
  const state=()=>run(settle+`if(g.hud.invOpen)g.tick(performance.now());return {open:g.hud.invOpen,tab:g.hud.bag.tab,field:geometry().bag,badge:geometry().badge,focus:document.activeElement.id||document.activeElement.className};`);
  await setView(568,320,1);await run(fresh);
  await press('#hudBag');entry.clean=await state();
  await press('[data-bag-tab="nearby"]');await press('#closeInv');await run('g.tick(performance.now());');
  await press('#hudBag');entry.remembered=await state();
  await press('#closeInv');await run(`g.tick(performance.now());g.raid.giveItem('scan_comb',true,1,2); drawField();`);
  entry.badged=await state();await press('#hudBag');entry.rig=await state();
  await press('#closeInv');await run(`g.tick(performance.now());`);entry.read=await state();
  if([entry.clean,entry.remembered,entry.rig].some(s=>!s.open||s.field) || entry.clean.tab!=='pack'||entry.remembered.tab!=='nearby'||!entry.badged.badge||entry.rig.tab!=='rig'||entry.read.badge)errs.push('clean, remembered, badged or read Bag entry');
  await run(`g.setPaused(true);g.tick(performance.now());`);entry.pause=await state();
  await run(`g.setPaused(false);g.raid.draft('Reward',3);g.hud.openChoice();drawField();`);entry.choice=await state();
  await run(`g.openHub();g.tick(performance.now());`);entry.hub=await state();
  if([entry.pause,entry.choice,entry.hub].some(s=>s.field))errs.push('field Bag visible over another owner');

  await cmd('Emulation.setTouchEmulationEnabled',{enabled:false});
  await cmd('Emulation.setDeviceMetricsOverride',{width:1180,height:820,deviceScaleFactor:1,mobile:false});
  await run(`g.input.setTouchMode(false);g.settings.uiScale=1;g.applySettings();${fresh}
    g.raid.giveItem('scan_comb',true,1,2);g.raid.giveItem('arc_splitter',true,1,2);g.hud.bindingSample=-1;drawField();`);
  await sample('desktop',1180,820,1,false);
  const at=await run(`const r=document.querySelector('#itemRow [data-row="2"]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};`);
  await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',...at});await sleep(500);
  entry.hover=await run(`return {visible:g.hud.inspect.visible,last:document.getElementById('tooltip').innerText.trim().split('\\n').at(-1)};`);
  const key=async(code)=>{for(const type of ['keyDown','keyUp'])await cmd('Input.dispatchKeyEvent',{type,code,key:code,windowsVirtualKeyCode:code==='Enter'?13:9,...(code==='Enter'&&type==='keyDown'?{text:'\r'}:{})});};
  await key('Tab');await run('g.tick(performance.now());'+settle);
  entry.socket=await run(`const {row,bind}=document.activeElement.dataset;return {open:g.hud.invOpen,row,side:bind,held:!!g.hud.bag.binding};`);
  await key('Enter');entry.lift=await run(`return g.hud.bag.binding && {side:g.hud.bag.binding.side,row:g.hud.bag.binding.row};`);
  if(!entry.hover.visible||entry.hover.last!=='[Tab] adjust'||!entry.socket.open||entry.socket.row!=='2'||entry.socket.side!=='s'||entry.socket.held||entry.lift?.side!=='s'||entry.lift.row!==2)errs.push('desktop strip hover, Tab focus or Enter lift');
  // No radar or target roster reserves the prologue toast lane. A scan receipt
  // must still leave the desktop shortcut visible in that first painted frame.
  await run(`g.startPrologue({stage:2,replay:true}); g.tick(performance.now());
    const {placePrologueSignal,scanPrologueSignal}=await import('/src/sim/prologue-items.js'), r=g.raid;
    placePrologueSignal(r); r.player.x=r.world.prologueData.signal.x+8; r.player.z=r.world.prologueData.signal.z;
    const start=r.events.length; if(!scanPrologueSignal(r)) throw Error('Missing signal to scan');
    g.hud.handleEvents(r.events.slice(start));`);
  await sample('prologue',1180,820,1,false);
}
