// Disposable localhost ?raid&god profile, after the chapter boots. Exercise the real HUD
// with live script frames, including the longest opening route names at touch scale.
import assert from 'node:assert/strict';
import {cmd, run, close} from '../layout-check-client.mjs';
const rows=[];
try {
  const {product:browser}=await cmd('Browser.getVersion');
  await run(`window.g=__game; if(g.raid.mode!=='chapter') throw Error('Expected an active chapter');g.frame=()=>{};
    window.measure=(await import('/tools/layout-probe.js')).measureField;window.ctor=(await import('/src/sim/chapter.js')).makeChapter;
    window.sites=(await import('/src/sim/chapter-streets.js')).chapterStreetSites(g.raid.world);`);
  for (const [w,h,touch,scale] of [[1280,720,false,1.5],[844,390,true,1.5],[320,568,true,1.5]]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    for(const [step,facts] of [[1,{}],[1,{intel:['well','arcade']}],[2,{intel:['arcade','well','exchange'],carrier:'well',beacons:['carrier']}],[3,{}],[4,{wrong:['resident-1']}],[8,{}]]) {
      const row = await run(`const r=g.raid,step=${step}, facts=${JSON.stringify(facts)};
        g.input.setTouchMode(${touch});g.settings.uiScale=${scale};g.applySettings();Object.assign(r.player,r.world.insertion);r.world.place(r.player);
        r.script=ctor({chapter:{step,facts}});r.script.start(r);g.hud.update(r,g.scene,0,g.input);
        const m=measure(),card=document.querySelector('#lessonCard'),cue=card.querySelector('[data-field-task]');
        const bounds=card.getBoundingClientRect(),ink=document.createRange();ink.selectNodeContents(cue);
        const rects=[...ink.getClientRects()],fits=rects.every(x=>x.left>=bounds.left-1&&x.right<=bounds.right+1&&x.top>=bounds.top-1&&x.bottom<=bounds.bottom+1);
        return {step,field:cue.innerText,visible:cue.checkVisibility(),fits,lines:rects.length,centerPx2:m.centerPx2,overlap:m.collisions.filter(c=>c.includes('lessonCard')),coverage:m.coverage};`);
      rows.push({w,h,touch,scale,...row});
    }
  }
  console.log(JSON.stringify({browser,rows},null,2));
  assert.ok(rows.every(r=>r.visible && r.fits && r.centerPx2===0 && !r.overlap.length && r.coverage<=25));
} finally {close();}
