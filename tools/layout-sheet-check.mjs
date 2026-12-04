// CDP_PORT and LAYOUT_TAB must name a disposable localhost /?raid&god&seed=12 game.
// Prints JSON even on a failed geometry gate. See tools/layout-check-client.mjs.
import assert from 'node:assert/strict';
import { cmd, run, close } from './layout-check-client.mjs';
const viewports = [[844,390],[667,375],[740,360],[568,320],[1180,820],[1024,768],[390,844]];
const scales = [1,1.25], locales = ['en','zh-CN'];
const trials = [], legacy = [], ceilings = [];
const insets = {left:22,right:28,top:12,bottom:18};
async function setView(width,height,touch,scale) {
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:touch});
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});
  await run(`g.input.setTouchMode(${touch}); g.settings.uiScale=${scale}; g.applySettings(); await settle();`);
}
try {
  const deadline = Date.now()+90000;
  while (!(await run('return !!window.__game?.raid'))) {
    if (Date.now()>deadline) throw Error('Expected an active raid');
    await new Promise(r=>setTimeout(r,300));
  }
  await run(`window.g=__game; g.frame=()=>{}; g.settings.damageMeter=true; g.applySettings();
    g.raid.meter.record(g.raid.time,'dealt','Suppressive Fire',256);
    window.settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    window.probe=await import('/tools/layout-sheet-probe.js');
    window.clerk=await import('/src/sim/clerk.js');
    window.hub=await import('/src/ui/hub.js');`);
  // Keep the original containment, localization and meter checks, including the
  // narrow mouse fallback. MC1 owns touch portrait: do not reach behind its gate.
  for (const locale of locales) {
    await run(`const s=document.querySelector('#language');s.value=${JSON.stringify(locale)};s.dispatchEvent(new Event('change'));`);
    for (const [w,h,touch] of [[1280,720,false],[844,390,true],[320,568,false]]) for (const z of [1,1.5]) {
      await setView(w,h,touch,z);
      const samples = await run(`g.setPaused(true); return probe.measurePausePanes();`);
      legacy.push({locale,w,h,touch,z,samples,gateOpen:await run(`return document.querySelector('#orientationGate').open;`)});
    }
  }
  await cmd('Emulation.setSafeAreaInsetsOverride',{insets});
  const safeRect = ([w,h]) => [insets.left,insets.top,w-insets.right,h-insets.bottom];
  for (const locale of locales) {
    await run(`const s=document.querySelector('#language');s.value=${JSON.stringify(locale)};s.dispatchEvent(new Event('change'));`);
    for (const [w,h] of viewports) for (const scale of scales) {
      await setView(w,h,true,scale);
      const row = {locale,w,h,scale,sheets:[]}; trials.push(row);
      if (h>w) {
        row.gate=await run(`const el=document.querySelector('#orientationGate');const b=el.getBoundingClientRect();
          return {open:el.open, paused:g.paused, box:[b.left,b.top,b.right,b.bottom], ownsCenter:el.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),
            sample:probe.measureSheet(el,[0,0,innerWidth,innerHeight])};`);
        continue;
      }
      const sample = async (name,open,selector) => {
        const stats=await run(`${open}
          const root=document.querySelector(${JSON.stringify(selector)}); if(!root) throw Error(${JSON.stringify('Missing '+name)});
          await Promise.allSettled(root.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));
          return probe.measureSheet(root,${JSON.stringify(safeRect([w,h]))});`);
        row.sheets.push({name,...stats});
      };
      await run(`if(g.state!=='raid')g.startRaid(); g.setPaused(true); document.querySelectorAll('#pause details').forEach(d=>d.open=false);`);
      await sample('pause','','#pause .modalBox');
      for (const pane of ['Guide','SETTINGS','GRAPHICS','COMBAT']) {
        await sample('pause:'+pane,`const d=document.querySelector('#pause [data-i18n="${pane}"]').closest('details');d.open=true;
          if(${pane==='Guide'})document.querySelector('#touchSkills').open=true;`, '#pause .modalBox');
      }
      await sample('map',`g.setPaused(false);g.toggleMap();g.tick(performance.now()); document.querySelectorAll('#mapModal details').forEach(d=>d.open=true);`, '#mapModal .modalBox');
      await sample('bag',`g.toggleMap();g.toggleBag();g.tick(performance.now());`, '#invModal .modalBox');
      await sample('bag:selected', `const r=g.raid,item=r.resource('sample');
        if (!r.addInv(item)) throw Error('Expected room for one sample');
        r.dropPickup('sample',r.player.x,r.player.z,{item:r.resource('sample')});
        g.hud.bag.render(); document.querySelector('.packGrid .piece[data-uid="'+item.uid+'"]').click();`, '#invModal .modalBox');
      assert.ok(row.sheets.at(-1).placementCount>0, 'Expected empty placement targets beside the selected sample');
      await sample('stall', `g.toggleBag();const r=g.raid,C=clerk.initClerk(r,true),site=clerk.clerkPool(r)[0];
        Object.assign(r.player,{x:site.x,z:site.z}); r.zone=1; r.bannerAt=-Infinity; C.dueAt=r.time;
        clerk.updateClerk(r,1/60,g.input.sim); if(!C.cur)throw Error('Missing clerk: '+C.why);
        Object.assign(r.player,{x:C.cur.x+1.2,z:C.cur.z}); clerk.openStall(r,C.cur);g.hud.update(r,g.scene,0,g.input);`, '#stall');
      // A few exposed pixels can pass a point-hit test while leaving no room
      // for a whole target. Measure the free row when the last offer is in view.
      row.sheets.at(-1).freeRow = await run(`const box=document.querySelector('#stall'), saved=box.scrollTop;
        box.scrollTop=box.scrollHeight; const header=box.querySelector('.sHead').getBoundingClientRect();
        const b=box.getBoundingClientRect(), z=box.currentCSSZoom, top=b.top+box.clientTop*z;
        const free=top+box.clientHeight*z-Math.max(top,header.bottom); box.scrollTop=saved; return free;`);
      await run(`clerk.closeStall(g.raid);g.openHub();`);
      await sample('range-setup','g.configureRange();','#rangeSetup[open]');
      await run(`document.querySelector('#rangeSetup').close();`);
      await sample('bestiary','g.openBestiary();','#rangeSetup[open]');
      await run(`document.querySelector('#rangeSetup').close();`);
      for (const id of ['barracks','armory','lab','quartermaster','elevator','liaison','dispatch']) {
        await sample('station:'+id,`hub.showStation(g,${JSON.stringify(id)});`, `.stationBox[data-station="${id}"]`);
        await run('hub.closeStation(g);');
      }
      await sample('debrief', `g.startRaid();g.raid.finish("extracted");g.endRaid();`, '.debrief .modalBox');
      await run(`g.startRaid();`);
    }
  }
  for (const [h,touch] of [[429,true],[430,true],[429,false]]) {
    await setView(844,h,touch,1.5);
    ceilings.push({h,touch,...await run(`g.setPaused(true);return {requested:g.settings.uiScale,effective:document.querySelector('#pause .modalBox').currentCSSZoom};`)});
  }
  await setView(568,320,true,.75);
  const lowScale=[];
  for (const pane of ['Guide','GRAPHICS']) {
    const s=await run(`g.setPaused(true); document.querySelector('#pause [data-i18n="${pane}"]').closest('details').open=true;
      if (${pane==='Guide'}) document.querySelector('#touchSkills').open=true;
      return probe.measureSheet(document.querySelector('#pause .modalBox'),${JSON.stringify(safeRect([568,320]))});`);
    lowScale.push({pane,...s});
  }
  console.log(JSON.stringify({insets,legacy,trials,ceilings,lowScale}));
  const failures = [];
  for(const {locale,w,h,touch,z,gateOpen,samples} of legacy) for(const p of samples)
    if (gateOpen || !p.controls || p.outside.length || p.meterNameCollides || p.overflow>1) failures.push({locale,w,h,touch,z,p});
  for(const {locale,w,h,scale,sheets,gate} of trials) {
    if (h>w) {
      if (!gate.open || !gate.paused || !gate.ownsCenter || gate.box.join()!==[0,0,w,h].join() || Object.keys(gate.sample.failures).length) failures.push({locale,w,h,scale,gate});
    } else {
      assert.equal(sheets.length,19);
      const stall=sheets.find(s=>s.name==='stall');
      if (stall.freeRow<44) failures.push({locale,w,h,scale,stallFreeRow:stall.freeRow});
      for (const s of sheets) if (!s.controlCount || Object.keys(s.failures).length) failures.push({locale,w,h,scale,name:s.name,issues:Object.keys(s.failures)});
    }
  }
  for(const c of ceilings) if(c.requested!==1.5 || c.effective!==(c.touch&&c.h<430 ? 1.25 : 1.5)) failures.push(c);
  for (const s of lowScale) if (!s.controlCount || Object.keys(s.failures).length) failures.push({lowScale:s});
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,4)));
} finally { close(); }
