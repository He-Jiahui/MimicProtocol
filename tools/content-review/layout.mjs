// Run in a disposable local Chrome page opened at /?raid&god&seed=12.
import { cmd, ev, close } from './cdp.mjs';
import { writeFile } from 'node:fs/promises';
const rows = [];
const extra = process.argv.includes('--extra');
const viewports = extra
  ? [[1366,850,false],[844,390,true],[390,844,true]].flatMap(([w,h,touch])=>[false,true].map(meter=>[w,h,touch,1.5,meter]))
  : [[1440,900,false,1,false],[1280,720,false,1.5,true],[844,390,true,1,false],[844,390,true,1.5,true],[390,844,true,1,false],[390,844,true,1.5,true]];
try {
  await ev(`(async()=>{const g=window.__game;g.frame=()=>{};window.measure=(await import('/tools/layout-probe.js')).measureField})()`);
  for (const mode of (extra ? ['mainline','explore','range'] : ['mainline','explore','range','annex','prologue','hub'])) {
    await ev(`(async()=>{const g=__game,mode=${JSON.stringify(mode)};
      if(mode==='hub'){g.profile.chapter={mode:'mainline',step:1,facts:{}};g.openHub()}
      else if(mode==='annex')g.startTutorial();
      else if(mode==='prologue')g.startPrologue({stage:2,replay:true});
      else if(mode==='range'){const {PracticeSession}=await import('/src/sim/practice.js');g.range=new PracticeSession();g.state='range';g.begin(g.range.build(g.annex),g.annex)}
      else {g.profile.tutorial.done=g.profile.tutorial.annex=true;g.profile.tutorial.districtBriefed=mode==='explore';g.profile.chapter={step:mode==='explore'?2:${extra ? 9 : 1},facts:${extra ? '{carrier:"arcade",supply:"arcade",breach:true}' : '{}'},mode};g.startRaid();if(!!g.raid.chapter !== (mode==='mainline'))throw Error('Wrong deployment');}
      if(${extra}){const r=g.raid;r.meter.record(1,'dealt','Suppressive Fire',128);r.time=3;}
      g.tick(performance.now())})()`);
    for (const [w,h,touch,scale,meter] of viewports) {
      await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
      const r=await ev(`(()=>{const g=__game;g.input.setTouchMode(${touch});g.settings.uiScale=${scale};g.settings.damageMeter=${meter};g.applySettings();g.tick(performance.now());g.meterView.draw(true);return {...measure(),lesson:document.querySelector('#lessonCard').innerText}})()`);
      if (r.mode!==mode) throw Error(`Wanted ${mode}, observed ${r.mode}`); rows.push({...r,meter});
    }
  }
  await writeFile(process.argv[2],JSON.stringify(rows));
  console.log(rows.length,Math.min(...rows.map(r=>r.coverage)),Math.max(...rows.map(r=>r.coverage)),rows.filter(r=>r.centerPx2 || r.offscreen.length || r.collisions.length).map(r=>[r.mode,r.w,r.collisions,r.centerPx2,r.offscreen]));
} finally {close()}
