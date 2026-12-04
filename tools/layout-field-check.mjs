// Disposable local raid only: CDP_PORT and LAYOUT_TAB select a game opened at
// /?raid&god&seed=12. This changes the test profile. Capture stdout as JSON.
import assert from 'node:assert/strict';
import { cmd, run, close } from './layout-check-client.mjs';
const settled = [[1440,900,0,1],[1280,720,0,1.5],[844,390,1,1],[844,390,1,1.5],[390,844,1,1],[390,844,1,1.5]];
const populated = [[1280,633,1],[1280,720,0],[1024,576,0],[844,390,1],[390,844,1],[568,320,1],[320,568,1]].flatMap(v=>[.75,1,1.5].map(z=>[...v,z]));
const rows=[], readers={};
async function checkCluster() {
  // Use the actual raid HUD and the same seven viewports as the package inventory.
  // Portrait has a modal owner since MC1; controls underneath it are not targets.
  const clusterRows = [];
  for (const [w,h] of [[844,390],[667,375],[740,360],[568,320],[1180,820],[1024,768],[390,844]]) {
    for (const scale of [1,1.5]) {
      await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:true});
      const sample = await run(`g.input.setTouchMode(true);g.settings.uiScale=${scale};g.applySettings();g.orientation.sync();
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const gate=el('orientationGate');
        if(innerHeight>innerWidth) return {gate:gate.open && g.paused && gate.contains(document.elementFromPoint(innerWidth/2,innerHeight/2))};
        if(gate.open || g.paused) throw Error('Expected a playable field');
        g.hud.update(g.raid,g.scene,0,g.input);
        const rect=e=>e.getBoundingClientRect().toJSON(), field=measure();
        const controls=Object.fromEntries([...document.querySelectorAll('#touchFire,#skillBar [data-action]')].map(b=>[b.dataset.action,
          {...rect(b),label:b.innerText.trim(),hit:b.contains(document.elementFromPoint(rect(b).x+rect(b).width/2,rect(b).y+rect(b).height/2))}]));
        return {field,controls,hud:rect(el('hud')),vitals:['hpOrb','ultOrb'].map(id=>rect(el(id)))};`);
      const issues=[];
      const need=(v,n)=>{if(!v) issues.push(n)};
      if(h>w) need(sample.gate,'portrait gate');
      else {
        const {controls:c,field:f,hud,vitals}=sample, trial={m1:64,dodge:56,m2:56,ult:60,scan:48,quick1:48};
        const intersects=(a,b)=>a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom;
        const aim={left:w/3,right:2*w/3,top:h/3,bottom:2*h/3};
        for(const [id,size] of Object.entries(trial)) {
          const a=c[id];need(a,`${id} present`);if(!a)continue;
          need(Math.min(a.width,a.height)>=size,`${id} ${size}px`);need(a.label && a.hit,`${id} label and hit`);
          need(a.left>=w/2 && a.right<=hud.right+.02 && a.bottom<=hud.bottom+.02 && a.top>=hud.top && !intersects(a,aim),`${id} safe bounds`);
          if(w===844)need(a.left>=674 && a.top>=220,`${id} 844 envelope`);
          if(w===568)need(a.left>=418,`${id} 568 envelope`);
          if(id==='scan'||id==='quick1')need(a.left>=.67*w,`${id} inward limit`);
          for(const [other,b] of Object.entries(c))if(id<other)need(!intersects(a,b),`${id}/${other} overlap`);
        }
        if(c.m1 && c.dodge && c.m2 && c.ult) {
          need(Math.abs(c.m1.right-hud.right)<1 && Math.abs(c.m1.bottom-hud.bottom)<1,'Fire safe corner');
          const x=a=>a.left+a.width/2,y=a=>a.top+a.height/2,reach=a=>Math.hypot(x(a)-x(c.m1),y(a)-y(c.m1));
          need(x(c.dodge)<x(c.m2) && x(c.m2)<x(c.ult) && y(c.ult)<y(c.m2) && y(c.m2)<y(c.dodge),'Dodge/Skill/Ultimate fan');
          need(reach(c.dodge)<reach(c.m2) && reach(c.m2)<reach(c.ult),'nearest Dodge, farthest Ultimate');
        }
        need(Math.abs((Math.min(...vitals.map(v=>v.left))+Math.max(...vitals.map(v=>v.right)))/2-(hud.left+hud.right)/2)<1 && vitals.every(v=>v.top>2*h/3),'bottom center vitals');
        need(f.coverage<=20,'settled coverage');need(!f.settledCenterPx2 && !f.collisions.length && !f.offscreen.length,'settled clearance');
        need(f.targets.every(t=>t.hit),'field hit tests');
      }
      clusterRows.push({w,h,scale,issues,...sample});
    }
  }
  // Leave the disposable raid playable for the other field fixtures.
  await cmd('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
  await run(`g.orientation.sync();g.setPaused(false);`);
  return clusterRows;
}
async function checkScenarios(browser,clusterRows) {
  async function capture(scenario,mode,config,stress=false,locale='en',insets=null) {
    const [w,h,touch,z]=config;
    await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    if(touch && h>w) {
      await run(`g.input.setTouchMode(true);g.settings.uiScale=${z};g.applySettings();g.orientation.sync();`);
      const gated=await run(`const gate=el('orientationGate');return gate.open && gate.contains(document.elementFromPoint(innerWidth/2,innerHeight/2));`);
      assert.ok(gated,`Expected portrait gate at ${w}x${h}`);
      rows.push({scenario,mode,w,h,scale:z,gate:true});
      await cmd('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});
      await run(`g.orientation.sync();if(g.paused)g.setPaused(false)`);
      return;
    }
    const r=await run(`const r=g.raid;setLocale(${JSON.stringify(locale)});const style=document.documentElement.style, inset=${JSON.stringify(insets)};
      ['t','r','b','l'].forEach((s,i)=>inset?style.setProperty('--safe-'+s,inset[i]+'px'):style.removeProperty('--safe-'+s));
      g.input.setTouchMode(${!!touch});g.settings.uiScale=${z};g.settings.damageMeter=${stress || z===1.5};g.settings.fps=${scenario==='boss-fps'};g.applySettings();
      if(${stress}){r.threat={zone:1,nextWave:20,surgeIn:2,alive:1,target:10};g.hud.update(r,g.scene,0,g.input);}else g.tick(performance.now());g.meterView.draw(true);
      if(g.settings.fps){el('fps').dataset.fieldRate='60 FPS';el('fps').textContent='60 FPS · 16.7 ms · 9834 instances · 1280x720'}
      const m=measure();if(m.mode!==${JSON.stringify(mode)}) throw Error('Unexpected mode: '+m.mode);
      return {...m,fieldText:el('prompt').classList.contains('hidden')?null:el('prompt').innerText,fullTerms:el('prompt').classList.contains('hidden')?null:el('promptText').title,
        boss:el('bossBar').classList.contains('hidden')?null:el('bossBar').innerText,urgency:el('threat').innerText,openMeter:g.settings.damageMeter,
        vitalWidths:m.rects.filter(a=>a.id==='hpOrb'||a.id==='ultOrb').map(a=>+(a.right-a.left).toFixed(2))};`);
    rows.push({scenario,locale,insets,...r});
  }
  for (const mode of ['mainline','explore','range','annex','prologue','hub']) {
    await run(`const mode=${JSON.stringify(mode)};if(mode==='hub')g.openHub();else if(mode==='annex')g.startTutorial();else if(mode==='prologue')g.startPrologue({stage:2,replay:true});
      else if(mode==='range'){const {PracticeSession}=await import('/src/sim/practice.js');g.state='range';g.range=new PracticeSession(g.profile.bestiary);g.begin(g.range.build(g.annex,g.range.setup,g.settings.warning),g.annex);}
      else{g.profile.tutorial.done=true;g.profile.tutorial.annex=true;g.profile.tutorial.districtBriefed=mode==='explore';const {chooseChapterMode}=await import('/src/sim/chapter-track.js');chooseChapterMode(g.profile,mode);g.startRaid();g.raid.noLethal=true;if(mode==='explore'){g.raid.approach=null;g.raid.mainline=null;}}g.tick(performance.now());`);
    for(const v of settled) await capture('settled',mode,v);
  }
  for(const scenario of ['stress','followed-exit','terminal','boss-fps','wager','guarantee']) {
    await run(`const scene=${JSON.stringify(scenario)};setLocale('en');g.settings.fps=false;g.settings.damageMeter=true;g.profile.tutorial.done=true;g.profile.tutorial.districtBriefed=true;g.startRaid({explore:true});g.applySettings();
      const r=g.raid;r.noLethal=true;['Basic attack','Suppressive Fire','Drone attack','Shock'].forEach((s,i)=>r.meter.record(1,'dealt',s,256/(i+1)));r.time=3;
      Object.assign(r.jobs.list[1],{ready:true,state:'done',waitT:6,boardWindow:80});r.links=2;
      if(scene!=='stress'){const {setRoute}=await import('/src/sim/route.js');if(!setRoute(r,{key:'extract:'+r.world.extractions[0].id},true))throw Error('Missing exit');r.player.descentLines=1;r.player.reels=2;}
      if(scene==='terminal')r.prompt={ok:true,type:'terminal',mode:'wait',label:'Hack Intel Terminal (loud)',progress:0};
      if(scene==='boss-fps')r.boss={active:true,e:{kind:'matron',hp:1900,maxHp:3900},phase:2,swing:true};
      if(scene==='wager'||scene==='guarantee'){const {eventInteract}=await import('/src/sim/events.js');r.player.credits=999;r.evts.list.push({id:r.evts.list.length,kind:'wager',x:r.player.x,z:r.player.z,state:'known',uses:2,miss:scene==='guarantee'?2:0});const o=eventInteract(r);if(o?.ev?.kind!=='wager')throw Error('Missing offer');r.prompt={...o,ref:o.st,armed:true,label:{source:'Press again to confirm: {action}',values:{action:o.label}},progress:.8};}`);
    for(const v of populated)await capture(scenario,'explore',v,true);
    if(scenario==='boss-fps') {
      readers.boss=await run(`g.setPaused(true);const line=el('modeBrief').innerText;g.setPaused(false);return line`);
      assert.match(readers.boss,/Matron of Hollows · PHASE 2/);assert.match(readers.boss,/Cut the Yoke Sac to drop her/);
    }
    if(scenario==='wager'||scenario==='guarantee') {
      readers[scenario]=await run(`const r=g.raid;const credits=r.player.credits;
        r.prompt.label=r.prompt.label.values.action;r.prompt.armed=false;g.hud.update(r,g.scene,0,g.input);
        const field=el('prompt').innerText,spoken=el('promptText').getAttribute('aria-label');
        g.setPaused(true);const owner=g.topSurface().id,full=el('modeBrief').innerText;g.setPaused(false);
        return {field,spoken,full,owner,creditsBefore:credits,creditsAfter:r.player.credits}`);
      const v=readers[scenario];assert.equal(v.owner,'pause');assert.match(v.field,/63/);
      assert.match(v.field,scenario==='wager'?/Blind draw · ambush\?/:/Guaranteed Enhanced/);
      assert.match(v.spoken,scenario==='wager'?/63 Credits .*blind draw, possible ambush/:/63 Credits .*guaranteed accessory pick/);
      assert.ok(v.full.includes(v.spoken));assert.equal(v.creditsBefore,v.creditsAfter);
    }
    // Separately exercise asymmetric safe insets and actual localized label metrics.
    if(scenario==='followed-exit')for(const v of [[844,390,1,1.5],[390,844,1,1.5]]) await capture(scenario,'explore',v,true,'zh-CN',[14,26,20,18]);
  }
  const failed=rows.filter(r=>!r.gate).filter(r=>r.coverage>25||r.settledCenterPx2||r.centralOperations.length>1||r.collisions.length||r.offscreen.length||r.targets.some(t=>!t.hit)||r.vitalWidths.some(v=>v<40));
  console.log(JSON.stringify({browser,clusterRows,grade:'E2: seeded game, emulated geometry and hit tests',failed:failed.map(r=>[r.scenario,r.mode,r.w,r.h,r.scale,r.locale]),readers,rows}));
  if(failed.length) process.exitCode=1;
}
try {
  const {product:browser}=await cmd('Browser.getVersion');
  await run(`window.g=window.__game;if(!g.raid||g.topSurface())throw Error('Begin with all sheets closed');g.frame=()=>{};
    window.measure=(await import('/tools/layout-probe.js')).measureField;window.el=id=>document.getElementById(id);
    window.setLocale=(await import('/src/i18n/index.js')).setLanguage;setLocale('en');g.settings.fps=false;g.applySettings();`);
  const clusterRows=await checkCluster();
  if(clusterRows.some(r=>r.issues.length)) process.exitCode=1;
  if(process.argv.includes('--cluster')) console.log(JSON.stringify({browser,clusterRows}));
  else await checkScenarios(browser,clusterRows);
} finally {close();}
