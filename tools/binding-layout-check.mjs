// Run against a disposable local game at ?raid&god&seed=12; see layout-check-client.mjs.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { cmd, run, close } from './layout-check-client.mjs';
try {
  const {product:browser}=await cmd('Browser.getVersion');
  await run(`window.g=window.__game;g.frame=()=>{};if(g.state!=='raid'||g.topSurface())throw Error('Open a disposable raid');
    g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'}; g.startRaid();g.raid.approach=null;g.raid.mainline=null;g.raid.chapter=null;g.raid.noLethal=true;
    const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js');
    for(const cat of [SENSORS,EFFECTORS])for(const id of Object.keys(cat).slice(0,6))g.raid.giveItem(id,true,1);
    window.measure=(await import('/tools/layout-probe.js')).measureField;`);
  const capture=async (width,height)=>{
    const image=await cmd('Page.captureScreenshot',{format:'webp',quality:88});
    await writeFile(new URL(`../art-x-item-runes/bag-rig-${width}x${height}.webp`,import.meta.url),Buffer.from(image.data,'base64'));
  };
  const samples=[];
  await run(`window.measureBag = () => {
    const modal = document.querySelector('#invModal .modalBox'), rig = modal.querySelector('.accGrid.bag');
    const box = el => el.getBoundingClientRect(), slots = [...rig.querySelectorAll('[data-bind][data-row]')];
    const frame = box(modal), r = box(rig), overlap = (a,b) => Math.min(a.right,b.right)-Math.max(a.left,b.left) > .5 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top) > .5;
    const clip = {left:Math.max(0,frame.left),top:Math.max(0,frame.top),right:Math.min(innerWidth,frame.right),bottom:Math.min(innerHeight,frame.bottom)};
    const inside = b => b.left>=clip.left-.5 && b.top>=clip.top-.5 && b.right<=clip.right+.5 && b.bottom<=clip.bottom+.5;
    const hit = el => {const b=box(el);return inside(b) && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));};
    return {column:rig.closest('.bagMain')?'left':rig.closest('.bagSide')?'right':'unknown', title:rig.querySelector('.rigHeading strong').innerText, scrollTop:modal.scrollTop, scrollHeight:modal.scrollHeight-modal.clientHeight,
      visible:inside(r), sockets:slots.length, hit:slots.filter(hit).length,
      minTarget:[Math.min(...slots.map(el=>box(el).width)),Math.min(...slots.map(el=>box(el).height))],
      overlaps:[...modal.querySelectorAll('.packGrid,.pockets,.bagTools')].filter(el=>overlap(r,box(el))).map(el=>el.className),
      rigBounds:[r.x,r.y,r.width,r.height].map(Math.round)};
  };`);
  for (const [width,height,touch] of [[1920,1080,false],[1280,720,false],[844,390,true],[390,844,true]]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:touch});
    const rec=await run(`g.input.setTouchMode(${touch});g.settings.uiScale=1;g.settings.damageMeter=false;g.applySettings();g.hud.bindingSample=-1;g.hud.update(g.raid,g.scene,0,g.input);
      const m=measure(),row=document.getElementById('itemRow'),cells=[...row.children],box=row.getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,touch:${touch},mode:m.mode,coverage:m.coverage,center:m.centerPx2,offscreen:m.offscreen,collisions:m.collisions,strip:[box.width,box.height],cells:cells.length,lines:new Set(cells.map(c=>c.getBoundingClientRect().top)).size};`);
    assert.equal(rec.mode,'explore'); assert.equal(rec.cells,6); assert.equal(rec.lines,touch?2:1);
    rec.bag=await run(`g.toggleBag();await document.fonts.ready;
      await Promise.all(document.querySelector('#invModal').getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
      const modal=document.querySelector('#invModal .modalBox'),opening=measureBag();modal.scrollTop=0;
      return {...measureBag(),openedAt:opening.scrollTop,visibleAtOpen:opening.visible,hitAtOpen:opening.hit};`);
    if (width===844) await capture(width,height);
    rec.preview=await run(`const slot = row => document.querySelector('[data-bind="s"][data-row="'+row+'"]');
      slot(0).focus();slot(0).click();slot(1).focus();
      const text=document.querySelector('#invBody .rigStatus').innerText;
      if(!text.includes('Bindings 1 and 2')||!text.includes('8 s'))throw Error('No destination preview: '+text);
      return measureBag();`);
    if (width===1280) await capture(width,height);
    // Some touch viewports need vertical scrolling. Every target must still be reachable.
    rec.reachable=await run(`const slots=[...document.querySelectorAll('#invBody [data-bind]')];let count=0;
      for(const el of slots){el.scrollIntoView({block:'center',inline:'nearest'});const b=el.getBoundingClientRect();
        if(el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))count++;}
      g.hud.bag.cancelBinding();document.querySelector('#invModal .modalBox').scrollTop=0;g.toggleBag();return count;`);
    samples.push(rec);
  }
  console.log(JSON.stringify({browser,scope:'E2: settled seeded explore HUD, all six pairs populated, UI scale 1, operator meter off. Input and viewport emulated; not device or perception evidence.',samples},null,2));
  for (const rec of samples) {
    for (const state of [rec.bag,rec.preview]) {
      const min=rec.touch?44:24;
      assert.ok(state.column==='left'||(state.column==='right'&&/Backpack/i.test(state.title)),'Right-column fallback must identify the backpack');
      assert.equal(state.sockets,12);assert.ok(state.minTarget.every(n=>n>=min),`Targets below ${min}px at ${rec.width}`);
      assert.deepEqual(state.overlaps,[]);assert.equal(rec.reachable,12);
      if (!rec.touch) {assert.ok(state.visible && state.hit===12,`Rig clipped at ${rec.width}`);assert.equal(state.scrollTop,0);assert.equal(state.scrollHeight,0);}
    }
  }
} finally { close(); }
