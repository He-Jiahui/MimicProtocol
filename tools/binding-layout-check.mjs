// Use a disposable localhost raid at ?raid&god&seed=12. Optionally pass a fresh screenshot directory.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cmd, run, close } from './layout-check-client.mjs';

function measureBag() {
  const modal = document.querySelector('#invModal .modalBox'), rig = modal.querySelector('.accGrid.bag');
  const box = el => el.getBoundingClientRect(), slots = [...rig.querySelectorAll('[data-bind][data-row]')];
  const frame = box(modal), r = box(rig), overlap = (a,b) => Math.min(a.right,b.right)-Math.max(a.left,b.left) > .5 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top) > .5;
  const clip = {left:Math.max(0,frame.left),top:Math.max(0,frame.top),right:Math.min(innerWidth,frame.right),bottom:Math.min(innerHeight,frame.bottom)};
  const inside = (b,c=clip) => b.left>=c.left-.5 && b.top>=c.top-.5 && b.right<=c.right+.5 && b.bottom<=c.bottom+.5;
  const hit = el => {const b=box(el);return inside(b) && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));};
  const links=box(rig.querySelector('.rigLinks')), heading=rig.querySelector('.rigHeading'), counter=heading.querySelector('.rigTypeCount');
  const caps=[...rig.querySelectorAll('.rigCap')], struck=rig.querySelector('.rigStruck'), remove=rig.parentElement.querySelector('.discard > summary');
  if (!counter || caps.length!==2 || !struck || !remove) throw Error('Missing live counter, both cap notices, strike list or Remove');
  const bounds=el=>{const range=document.createRange();range.selectNodeContents(el);return [...range.getClientRects()];};
  const lines=[counter,...caps,struck], rects=lines.map(bounds);
  return {column:rig.closest('.bagMain')?'left':rig.closest('.bagSide')?'right':'unknown', title:heading.querySelector('strong').innerText,
    scrollTop:modal.scrollTop, scrollHeight:modal.scrollHeight-modal.clientHeight, visible:inside(r), sockets:slots.length, hit:slots.filter(hit).length,
    minTarget:[Math.min(...slots.map(el=>box(el).width)),Math.min(...slots.map(el=>box(el).height))],
    overlaps:[...modal.querySelectorAll('.packGrid,.pockets,.bagTools')].filter(el=>overlap(r,box(el))).map(el=>el.className),
    rigBounds:[r.x,r.y,r.width,r.height].map(Math.round), copy:lines.map(el=>el.textContent), textLines:rects.map(rs=>rs.length),
    // Measure actual text fragments: a full-width container can still clip a long line.
    textFits:rects.every((rs,i)=>rs.length && rs.every(b=>b.width>0 && b.height>0 && inside(b,box(lines[i])) && inside(b,r) && b.left>=clip.left-.5 && b.right<=clip.right+.5)),
    textVisible:rects.every(rs=>rs.every(b=>inside(b))),
    ordered:box(heading).bottom<=box(caps[0]).top+.5 && box(caps[0]).bottom<=box(caps[1]).top+.5 && box(caps[1]).bottom<=links.top+.5 &&
      links.bottom<=box(struck).top+.5 && box(struck).bottom<=box(remove).top+.5,
    headingClear:!overlap(box(heading.querySelector('strong')),box(counter)),
    removeTarget:[box(remove).width,box(remove).height]};
}

try {
  const {product:browser}=await cmd('Browser.getVersion');
  await cmd('Page.bringToFront');
  await run(`window.g=window.__game;g.frame=()=>{};if(g.state!=='raid')throw Error('Open a disposable raid');
    g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'}; g.startRaid();g.raid.approach=null;g.raid.mainline=null;g.raid.chapter=null;g.raid.noLethal=true;
    const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js'),{bagDiscard}=await import('/src/sim/accessory-draft.js');
    for(const cat of [SENSORS,EFFECTORS])for(const id of Object.keys(cat).slice(0,6))g.raid.giveItem(id,true,1);
    if(!bagDiscard(g.raid,'apex_tap'))throw Error('Expected a real removal at six');
    g.raid.draft('Accessory Case',3);const level=g.raid.choice.ids.findIndex(id=>g.raid.player.items[id]);
    if(level<0)throw Error('Expected an owned level card');g.raid.pickChoice(level);g.raid.giveItem('slip_coil',true,1);
    window.measure=(await import('/tools/layout-probe.js')).measureField; window.measureBag=${measureBag.toString()};`);
  const samples=[];
  for (const [width,height,touch] of [[1920,1080,false],[1280,720,false],[844,390,true],[390,844,true]]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:touch});
    const rec=await run(`g.input.setTouchMode(${touch});g.settings.uiScale=1;g.settings.damageMeter=false;g.applySettings();g.hud.bindingSample=-1;g.hud.update(g.raid,g.scene,0,g.input);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      g.orientation.sync();const gated=g.orientation.visible;
      // Portrait gameplay is intentionally gated. Only isolate the underlying B2 sheet for geometry and hit-testing.
      if(gated){document.getElementById('orientationGate').close();g.setPaused(false);}
      const m=measure(),row=document.getElementById('itemRow'),cells=[...row.children],box=row.getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,touch:${touch},portraitGate:gated,mode:m.mode,coverage:m.coverage,center:m.centerPx2,offscreen:m.offscreen,collisions:m.collisions,strip:[box.width,box.height],cells:cells.length,lines:new Set(cells.map(c=>c.getBoundingClientRect().top)).size};`);
    assert.equal(rec.width,width);assert.equal(rec.height,height);assert.equal(rec.portraitGate,touch&&height>width);
    assert.equal(rec.mode,'explore'); assert.equal(rec.cells,6); assert.equal(rec.lines,touch?2:1);
    rec.bag=await run(`g.toggleBag();await document.fonts.ready;
      await Promise.all(document.querySelector('#invModal').getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
      const modal=document.querySelector('#invModal .modalBox'),opening=measureBag();modal.scrollTop=0;
      return {...measureBag(),openedAt:opening.scrollTop,visibleAtOpen:opening.visible,hitAtOpen:opening.hit};`);
    if (process.argv[2] && [1280,844].includes(width)) {
      assert.ok(rec.bag.textVisible,'Capture must show both cap notices and struck list');
      const image=await cmd('Page.captureScreenshot',{format:'png'});
      await writeFile(join(process.argv[2],`bag-caps-${width}x${height}.png`),Buffer.from(image.data,'base64'),{flag:'wx'});
    }
    rec.preview=await run(`const slot = row => document.querySelector('#invBody [data-bind="s"][data-row="'+row+'"]');
      slot(0).focus();slot(0).click();slot(1).focus();
      const text=document.querySelector('#invBody .rigStatus').innerText;
      if(!text.includes('Bindings 1 and 2')||!text.includes('8 s'))throw Error('No destination preview: '+JSON.stringify({width:innerWidth,owner:g.topSurface()?.id,text}));
      return measureBag();`);
    // Scroll each target into view and check its center against the actual topmost element.
    rec.reachable=await run(`const rig=document.querySelector('#invBody .backpackRig'),slots=[...rig.querySelectorAll('[data-bind]')],remove=rig.querySelector('.discard > summary');
      const hit=el=>{el.scrollIntoView({block:'center',inline:'nearest'});const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));};
      const hits={sockets:slots.filter(hit).length,remove:hit(remove)};
      g.hud.bag.cancelBinding();document.querySelector('#invModal .modalBox').scrollTop=0;return hits;`);
    await run('g.toggleBag();g.orientation.sync();');
    samples.push(rec);
  }
  console.log(JSON.stringify({browser,scope:'E2: seeded explore HUD, six pairs, actual surrendered sensor; UI scale 1, meter off. Portrait touch gate verified, then lifted only for underlying layout measurement. No physical-device or perception evidence.',samples},null,2));
  for (const rec of samples) {
    for (const state of [rec.bag,rec.preview]) {
      const min=rec.touch?44:24;
      assert.ok(state.column==='right'&&/Backpack/i.test(state.title),'Keep the B2 right-column backpack rig');
      assert.equal(state.sockets,12);assert.ok(state.minTarget.every(n=>n>=min),`Targets below ${min}px at ${rec.width}`);
      assert.deepEqual(state.overlaps,[]);assert.deepEqual(rec.reachable,{sockets:12,remove:true});
      assert.deepEqual(state.copy,['Sensors 6/6 · Effectors 6/6','All 6 sensor types owned: only owned sensors are offered. Remove one to make room.',
        'All 6 effector types owned: only owned effectors are offered. Remove one to make room.','Struck this raid: Apex Tap']);
      assert.ok(state.textFits && state.ordered && state.headingClear,`Clipped or overlapping rig text at ${rec.width}`);
      assert.equal(state.textLines[0],1,`Counter wrapped at ${rec.width}`);
      if (rec.touch) assert.ok(state.removeTarget.every(n=>n>=44),`Small Remove target at ${rec.width}`);
      if (!rec.touch) {assert.ok(state.visible && state.hit===12,`Rig clipped at ${rec.width}`);assert.equal(state.scrollTop,0);assert.equal(state.scrollHeight,0);}
    }
  }
} finally { close(); }
