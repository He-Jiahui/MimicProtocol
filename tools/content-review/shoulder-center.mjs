// Use a disposable localhost ?raid&god tab (CDP_PORT and LAYOUT_TAB).
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { cmd, ev, close } from './cdp.mjs';
const move = (x, y) => cmd('Input.dispatchMouseEvent', {type:'mouseMoved', x, y});
try {
  await cmd('Emulation.setDeviceMetricsOverride', {width:1280, height:720, deviceScaleFactor:1, mobile:false});
  await ev(`(async()=>{const g=__game; g.frame=()=>{}; const {PracticeSession}=await import('/src/sim/practice.js');
    g.range=new PracticeSession(); g.state='range'; g.begin(g.range.build(g.annex),g.annex);
    const c=g.scene.cam; Object.assign(c,{mode:'shoulder',blend:1,yaw:0,pitch:0});
    window.stepAim=()=>g.tick(g.last+1000/60);
    window.readAim=()=>{const s=g.input.sim,p=[];g.scene.toScreen(s.aimX,s.aimY,s.aimZ,innerWidth,innerHeight,p);
      return {mouse:[g.input.mouse.x,g.input.mouse.y],ray:p.slice(0,2),yaw:c.yaw,pitch:c.pitch,paused:g.paused,locked:g.input.locked}};
    stepAim()})()`);
  await move(900,355); await ev('stepAim()');
  await move(1170,315); const swept=await ev('stepAim();readAim()');
  const idle=await ev('for(let i=0;i<12;i++)stepAim();readAim()');
  await ev('__game.setPaused(true);stepAim()'); await move(320,100);
  const covered=await ev('stepAim();readAim()');
  const resumed=await ev('__game.setPaused(false);stepAim();readAim()');
  for (const type of ['keyDown','keyUp']) await cmd('Input.dispatchKeyEvent',{type,code:'Home',key:'Home',windowsVirtualKeyCode:36});
  const home=await ev('stepAim();readAim()');
  const result={viewport:[1280,720],swept,idle,covered,resumed,home};
  console.log(result);
  assert.ok(!idle.locked && covered.paused && !resumed.paused);
  assert.notEqual(swept.yaw,0,'trusted movement turns shoulder');
  for(const r of [swept,idle,covered,resumed,home]) assert.ok(Math.hypot(r.ray[0]-640,r.ray[1]-360)<1,'world aim reprojects to center');
  for(const r of [idle,covered,resumed]) assert.deepEqual([r.yaw,r.pitch],[swept.yaw,swept.pitch],'idle pointer or sheet input cannot turn view');
  assert.equal(home.pitch,.18,'Home reaches normal shoulder framing');
  await writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
} finally { close(); }
