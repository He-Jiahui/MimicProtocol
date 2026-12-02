// Independent producer-to-browser review. Use a fresh disposable localhost ?raid&god tab.
// The stored checkpoint is seeded; the settlement, debt, modal and Return use game code.
import assert from 'node:assert/strict';
import {cmd,run,close} from '../layout-check-client.mjs';
try {
  const {product: browser}=await cmd('Browser.getVersion');
  await cmd('Emulation.setDeviceMetricsOverride',{width:568,height:320,deviceScaleFactor:1,mobile:false});
  const rows=await run(`const g=__game;g.frame=()=>{};g.input.setTouchMode(true);g.settings.uiScale=1.5;g.applySettings();
    const {newProfile}=await import('/src/sim/profile.js');const {recordChapter}=await import('/src/sim/chapter-track.js');const rows=[];
    for(const [step,facts,outcome] of [[1,{},'extracted'],[4,{wrong:['resident-1']},'dead'],[5,{carrier:'well',dropWindow:{remaining:0,retry:15}},'extracted'],[9,{breach:true},'extracted']]){
      const p=g.profile=newProfile();p.tutorial.done=true;p.tutorial.annex=true;p.cash=8;recordChapter(p,step,facts);g.startRaid();
      if(g.raid.mode!=='chapter')throw Error('Expected chapter raid');g.raid.finish(outcome);g.endRaid();
      const sheet=g.topSurface(),box=sheet.querySelector('.modalBox'),order=sheet.querySelector('.wardOrder'),fine=sheet.querySelector('.wardFine'),back=sheet.querySelector('button[data-act=hub]');
      if(!order)throw Error('Missing chapter debrief');const rect=box.getBoundingClientRect(),r=order.getBoundingClientRect(),d=p.lastDebrief;
      rows.push({step,outcome,order:order.innerText,fine:fine?.innerText||null,assessed:d.assessed,collected:d.collected,cash:p.cash,visible:r.top>=rect.top-1&&r.bottom<=rect.bottom+1,overhangPx:Math.max(0,Math.round(r.bottom-rect.bottom)),focused:document.activeElement===back});
      back.click();rows.at(-1).returned=g.state==='hub';
    }return rows;`);
  console.log(JSON.stringify({browser,rows},null,2));
  assert.ok(rows.every(r=>r.visible&&r.focused&&r.returned));
  assert.match(rows[0].order,/shorter wiring.*longer run/);
  assert.match(rows[1].fine,/30 Cash assessed · 8 collected/);assert.equal(rows[1].cash,0);
  assert.ok(rows[2].order.includes('intercepted')&&!rows[2].order.includes('15 s'));
  assert.ok(rows[3].fine===null);
} finally {close();}
