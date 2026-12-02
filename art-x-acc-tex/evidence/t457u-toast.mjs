// From this worktree: node art-x-acc-tex/evidence/t457u-toast.mjs [unused localhost port]
// F2 receipt: actual raid HUD, CSS animation tracks, seven awards and two warnings.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const evidence = fileURLToPath(new URL('.', import.meta.url)), root = resolve(evidence, '../..');
const port = Number(process.argv[2] || 54719), base = `http://127.0.0.1:${port}`;
const temp = resolve(root, 'node_modules/.cache'); mkdirSync(temp, { recursive: true });
const profile = mkdtempSync(resolve(temp, 'bonus-chrome-'));
const server = spawn(process.execPath, ['tools/serve.mjs', String(port)], { cwd: root, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--no-first-run', '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal',
  `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank',
], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(check, note, seconds = 45) {
  let last; for (let i = 0; i < 4*seconds; i++) { try { const v = await check(); if (v) return v; } catch(e) {last=e;} await sleep(250); }
  throw Error(`Timed out: ${note}${last ? ': '+last.message : ''}`);
}
let socket;
try {
  const url = await until(async () => {
    const dp = readFileSync(resolve(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    const tabs = await (await fetch(`http://127.0.0.1:${dp}/json/list`)).json(); return tabs.find(t=>t.type==='page')?.webSocketDebuggerUrl;
  }, 'Chrome debugging target');
  socket = new WebSocket(url); await new Promise(r=>socket.addEventListener('open',r,{once:true}));
  let id = 0; const calls = new Map();
  socket.addEventListener('message', e=>{const m=JSON.parse(e.data); if(calls.has(m.id)){const [ok,fail]=calls.get(m.id); calls.delete(m.id); m.error?fail(Error(m.error.message)):ok(m.result);}});
  const call=(method,params={})=>new Promise((ok,fail)=>{calls.set(++id,[ok,fail]);socket.send(JSON.stringify({id,method,params}));});
  const run=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text); return r.result.value;};
  await call('Page.enable'); await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await until(async()=> (await fetch(base+'/assets/ui/raid-bonuses.webp')).ok,'worktree server');
  await call('Page.navigate',{url:base+'/?raid&seed=457&god'});
  await until(()=>run('!!window.__game?.raid && window.__game.renderer?.bonusLoaded'),'local WebGPU raid',75);
  const report = {seed:457,browser:await run('navigator.userAgent'),conditions:{}};
  for (const preference of ['no-preference','reduce']) {
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion', value:preference}]});
    const result=await run(`(async()=>{
      const hud=__game.hud, raid=__game.raid, box=document.getElementById('toasts');
      raid.clockScale=0; hud.toastLane.length=0; box.replaceChildren();
      const focus=document.activeElement, ids=['split_filament','return_draw','scoring_bit','thorn_mesh','coolant_spine','reach_collar','cadence_spring'];
      const awards=[];
      for (const id of ids) {
        raid.giveItem(id); const index=raid.events.findLastIndex(e=>e.t==='item'&&e.id===id);
        if(index<0)throw Error('Missing award '+id); awards.push(...raid.events.splice(index,1));
      }
      const waves=n=>hud.handleEvents([{t:'wave',n,size:8}]);
      const tracks=node=>node.getAnimations().map(a=>({name:a.animationName,duration:a.effect.getTiming().duration,delay:a.effect.getTiming().delay}));
      waves(41); const old=box.firstElementChild;
      hud.handleEvents(awards);
      const readingTTL=hud.toastLane.map(t=>t.ttl);
      const nonUrgent=[...box.querySelectorAll('.toast:not(.urgent)')];
      const measured={offered:awards.length,nonUrgentVisible:nonUrgent.length,
        routineArt:nonUrgent.filter(n=>n.querySelector('.art-bonus')).length,
        routineTracks:nonUrgent.flatMap(tracks).length,oldFirst:box.firstElementChild===old,
        oldTracks:tracks(old),oldTTL:readingTTL[0],routineTTL:readingTTL.slice(1)};
      waves(42); const newest=box.firstElementChild;
      measured.preempted=tracks(old).length===0; measured.newTracks=tracks(newest);
      measured.immediateText=newest.textContent.trim(); measured.oldRetained=box.contains(old);
      measured.initialTransform=getComputedStyle(newest).transform; measured.initialOpacity=getComputedStyle(newest).opacity;
      await new Promise(resolve=>setTimeout(resolve,240));
      measured.restTracks=box.getAnimations({subtree:true}).length; measured.focusRetained=focus===document.activeElement;
      return measured;
    })()`);
    report.conditions[preference]=result;
    assert.equal(result.offered,7);assert.equal(result.nonUrgentVisible,6);assert.equal(result.routineArt,6);
    assert.equal(result.routineTracks,0);assert.ok(result.oldFirst && result.preempted && result.oldRetained && result.focusRetained);
    assert.equal(result.oldTTL,8);assert.ok(result.routineTTL.every(ttl=>ttl===4.2));
    assert.deepEqual(result.oldTracks,result.newTracks);
    assert.deepEqual(result.newTracks,preference==='reduce'?[]:[{name:'urgentToastInk',duration:200,delay:0}]);
    assert.match(result.immediateText,/Wave 42/);assert.equal(result.initialTransform,'none');assert.equal(result.initialOpacity,'1');assert.equal(result.restTracks,0);
  }
  writeFileSync(resolve(evidence,'t457u-toast.json'),JSON.stringify(report,null,2)+'\n');
  console.log('PASS: routine/urgent/overlap/rest on default and reduced motion');
} finally {
  socket?.close();chrome.kill();server.kill();await sleep(550);rmSync(profile,{force:true,recursive:true});
}
