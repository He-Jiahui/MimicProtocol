// Synthetic checkpoint, production debrief, existing input owners. Use a disposable localhost ?god tab.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { cmd, ev, close } from './cdp.mjs';
const baseline = process.argv[2] === 'baseline';
const rows = [];
try {
  await ev(`(async()=>{if(!new URLSearchParams(location.search).has('god'))throw Error('Use a disposable ?god tab');
    window.wardProbe={...(await import('/src/ui/hub.js')), ...(await import('/src/ui/layout-focus.js')), ...(await import('/src/ui/pad.js'))};
    __game.frame=()=>{}; __game.state='debrief'; __game.backdrop();
    Object.assign(__game.profile,{chapter:{step:5, mode:'mainline', facts:{carrier:'arcade',dropWindow:{retry:15}}}});
    window.returnSample={mode:'chapter', outcome:'extracted', tier:1, classId:__game.profile.classId, value:100, cashGain:9, kept:2, assessed:30, collected:9};
  })()`);
  for (const [width,height,touch] of [[1280,720,false],[568,320,true],[320,568,true]]) for(const scale of [1,1.5]) for(const reduced of [false,true]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]});
    const result=await ev(`(async()=>{
      const p=wardProbe,g=__game; g.input.setTouchMode(${touch}); document.documentElement.style.setProperty('--ui-scale','${scale}');
      p.clearScreen(); p.showDebrief(g,returnSample);
      const sheet=g.topSurface(), plate=sheet.querySelector('.modalBox'), hub=sheet.querySelector('[data-act=hub]'), notes=sheet.querySelector('summary');
      const firstFace=sheet.innerText, firstFocus=document.activeElement===hub;
      const picker=el=>{const b=el.getBoundingClientRect(); return {w:Math.round(b.width),h:Math.round(b.height),hit:el.contains(document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2))}};
      const actions=[picker(hub),picker(notes)], durations=plate.getAnimations({subtree:true}).map(a=>a.effect.getTiming().duration);
      const inPlate=el=>{if(!el||!el.checkVisibility())return false; const b=el.getBoundingClientRect(), v=plate.getBoundingClientRect();return b.top>=v.top&&b.bottom<=v.bottom&&b.left>=v.left&&b.right<=v.right;};
      const orderFits=inPlate(plate.querySelector('.wardOrder > p')),fineFits=inPlate(plate.querySelector('.wardFine'));
      const owners=plate.getAnimations({subtree:true}).map(a=>a.effect.target.className);
      const extraWidth=plate.scrollWidth-plate.clientWidth;
      let count=0;const fixtureGame={profile:g.profile,openHub:()=>{count++;p.clearScreen()}};
      p.padNavigate(sheet,'right'); if(document.activeElement!==notes)p.stepSurface(sheet,1);
      const notesReached=document.activeElement===notes; p.padActivate(sheet);
      const detail=notes.closest('details'), opened=detail.open, accounts=opened&&/Cargo kept/.test(sheet.innerText)&&/30 Cash assessed · 9 collected/.test(sheet.innerText);
      const restored=p.closeLayoutDetail(sheet)&&document.activeElement===notes;
      await Promise.race([Promise.all(plate.getAnimations({subtree:true}).map(a=>a.finished)),new Promise(r=>setTimeout(r,650))]); const rest=plate.getAnimations({subtree:true}).length;
      p.clearScreen();p.showDebrief(fixtureGame,returnSample);const interrupted=g.topSurface().querySelector('.modalBox');document.activeElement.click();
      p.showDebrief(fixtureGame,{...returnSample,assessed:0,collected:0}); const routine=g.topSurface().getAnimations({subtree:true}).map(a=>a.effect.getTiming().duration);p.clearScreen();
      return {orderFits,fineFits,routine,owners,orderVisible:firstFace.includes('crate was intercepted'),districtCorrect:firstFace.includes('Spindle Ward'),chargesVisible:firstFace.includes('30 Cash assessed · 9 collected'),
        firstFocus, actions, durations,extraWidth,notesReached,opened,accounts,restored,rest,firstFrameReturns:count,interruptedTracks:interrupted.getAnimations({subtree:true}).length};
    })()`);
    rows.push({width,height,touch,scale,reduced,...result});
  }
  if (!baseline) {
    const key=async(code,vk)=>{for(const type of ['keyDown','keyUp'])await cmd('Input.dispatchKeyEvent',{type,code,key:code,windowsVirtualKeyCode:vk,...(code==='Enter'&&type==='keyDown'?{text:'\r',unmodifiedText:'\r'}:{})});};
    await ev(`__game.profile.chapter.step=10;wardProbe.showDebrief(__game,returnSample)`);
    await key('Tab',9); const summaryFocused=await ev("document.activeElement.matches('summary')"); await key('Enter',13);
    await key('Tab',9); const ledgerFocused=await ev("document.activeElement.matches('.wardLedger')"); await key('ArrowDown',40);
    const scrollPx=await ev("document.querySelector('.wardLedger').scrollTop"); await key('Escape',27);
    const keyboard={summaryFocused,ledgerFocused,scrollPx,closedOnSummary:await ev("document.activeElement.matches('.wardNotes:not([open]) > summary')")};
    rows.at(-1).completedHistoryKeyboard=keyboard;
    assert.ok(summaryFocused&&ledgerFocused&&scrollPx>0&&keyboard.closedOnSummary,JSON.stringify(keyboard));
  }
  await writeFile(process.argv[3],JSON.stringify(rows,null,2)+'\n');
  if (!baseline) for (const r of rows) {
    for(const k of ['orderFits','fineFits','orderVisible','districtCorrect','chargesVisible','firstFocus','notesReached','opened','accounts','restored']) assert.ok(r[k],`${r.width} @ ${r.scale}: ${k}`);
    assert.deepEqual(r.durations,r.reduced?[]:[160,200]);assert.deepEqual(r.owners,r.reduced?[]:['modalBox','wardFine']); assert.deepEqual(r.routine,r.reduced?[]:[160]); assert.equal(r.rest,0); assert.equal(r.firstFrameReturns,1); assert.equal(r.interruptedTracks,0);
    assert.ok(r.extraWidth<=1 && r.actions.every(a=>a.w>=24 && a.h>=24 && a.hit),JSON.stringify(r));
  }
  console.log(`${rows.length} ${baseline?'baseline samples recorded':'return samples passed'}`);
} finally { close(); }
