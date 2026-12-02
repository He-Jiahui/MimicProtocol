// CDP_PORT and LAYOUT_TAB select a disposable /?raid&god&seed=12 game. Outputs JSON.
import assert from 'node:assert/strict';
import { cmd, run, close } from './layout-check-client.mjs';
const trials = [];
try {
  await run(`const g=__game; if(g.state!=='raid')throw Error('Expected an active raid');
    g.frame=()=>{};g.setPaused(true);g.settings.damageMeter=true;g.applySettings();
    g.raid.meter.record(g.raid.time,'dealt','Suppressive Fire',256);`);
  for (const locale of ['en','zh-CN']) {
    await run(`const select=document.querySelector('#language');select.value=${JSON.stringify(locale)};select.dispatchEvent(new Event('change'));`);
    for (const [width,height,touch] of [[1280,720,false],[844,390,true],[390,844,true],[320,568,true],[320,568,false]]) {
      for (const scale of [1,1.5]) {
        await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        const samples = await run(`const g=__game;g.input.setTouchMode(${touch});g.settings.uiScale=${scale};g.applySettings();
          return (await import('/tools/layout-sheet-probe.js')).measurePausePanes();`);
        trials.push({locale,width,height,touch,scale,samples});
      }
    }
  }
  console.log(JSON.stringify(trials));
  for(const {samples} of trials) for(const pane of samples) {
    assert.ok(pane.controls > 0 && !pane.outside.length && !pane.meterNameCollides && pane.overflow <= 1, JSON.stringify(pane));
  }
} finally { close(); }
