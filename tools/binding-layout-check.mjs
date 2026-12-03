// Run against a disposable local game at ?raid&god&seed=12; see layout-check-client.mjs.
import assert from 'node:assert/strict';
import { cmd, run, close } from './layout-check-client.mjs';
try {
  const {product:browser}=await cmd('Browser.getVersion');
  await run(`window.g=window.__game;g.frame=()=>{};if(g.state!=='raid'||g.topSurface())throw Error('Open a disposable raid');
    g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'}; g.startRaid();g.raid.approach=null;g.raid.mainline=null;g.raid.chapter=null;g.raid.noLethal=true;
    const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js');
    for(const cat of [SENSORS,EFFECTORS])for(const id of Object.keys(cat).slice(0,6))g.raid.giveItem(id,true,1);
    window.measure=(await import('/tools/layout-probe.js')).measureField;`);
  const samples=[];
  for (const [width,height,touch] of [[1920,1080,false],[1280,720,false],[844,390,true],[390,844,true]]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    const rec=await run(`g.input.setTouchMode(${touch});g.settings.uiScale=1;g.settings.damageMeter=false;g.applySettings();g.hud.bindingSample=-1;g.hud.update(g.raid,g.scene,0,g.input);
      const m=measure(),row=document.getElementById('itemRow'),cells=[...row.children],box=row.getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,touch:${touch},mode:m.mode,coverage:m.coverage,center:m.centerPx2,offscreen:m.offscreen,collisions:m.collisions,strip:[box.width,box.height],cells:cells.length,lines:new Set(cells.map(c=>c.getBoundingClientRect().top)).size};`);
    assert.equal(rec.mode,'explore'); assert.equal(rec.cells,6); assert.equal(rec.lines,touch?2:1); samples.push(rec);
  }
  console.log(JSON.stringify({browser,scope:'E2: settled seeded explore HUD, all six pairs populated, UI scale 1, operator meter off. Input and viewport emulated; not device or perception evidence.',samples},null,2));
} finally { close(); }
