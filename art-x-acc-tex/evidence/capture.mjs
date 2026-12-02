// From this worktree: node art-x-acc-tex/evidence/capture.mjs [unused localhost port] [evidence subdirectory]
// Chrome + real game, deterministic inventory only. No stored profile, image mocks, or replacement markup.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const here = fileURLToPath(new URL('.', import.meta.url)), root = resolve(here, '../..');
const evidence = resolve(here, process.argv[3] || '.'); mkdirSync(evidence, {recursive:true});
const port = Number(process.argv[2] || 5946), base = `http://127.0.0.1:${port}`;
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
  const device=(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const capture=async name=>{const {data}=await call('Page.captureScreenshot',{format:'webp',quality:86});writeFileSync(resolve(evidence,name+'.webp'),Buffer.from(data,'base64'));};
  await call('Page.enable'); await call('Runtime.enable'); await device(1440,900);
  await until(async()=> (await fetch(base+'/assets/ui/raid-bonuses.webp')).ok,'shipping atlas on worktree server',420);
  await call('Page.navigate',{url:base+'/?raid&seed=456&god'});
  await until(()=>run('!!window.__game?.raid && window.__game.renderer?.texReady'),'local WebGPU raid initialization',75);
  await run(`(async()=>{
    const g=__game,r=g.raid,given={split_filament:4,thermite_thread:2,return_draw:2,cadence_spring:1,thorn_mesh:4,hardlight_weave:1,salvage_hem:2};
    for(const [id,level] of Object.entries(given)) if(!r.giveItem(id,true,level)) throw Error(id);
    r.clockScale=0; r.stowMedkit(r.medkit('field'));r.stowMedkit(r.medkit('trauma'));
    await document.fonts.ready; const img=new Image();img.src='/assets/ui/raid-bonuses.webp';await img.decode();
  })()`);
  await until(()=>run("document.querySelectorAll('#itemRow .art-bonus').length===7"),'seven HUD accessories');
  const measure=async(selector,container)=>run(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).map(el=>{
    const rect=el.getBoundingClientRect(), owner=el.closest(${JSON.stringify(container)}), b=owner.getBoundingClientRect(),s=getComputedStyle(el);
    return {label:owner.title||owner.getAttribute('aria-label')||owner.innerText.trim().split('\\n').slice(0,2).join(' '), width:+rect.width.toFixed(2),height:+rect.height.toFixed(2),sheet:s.backgroundImage.endsWith('raid-bonuses.webp")'),containsPicture:rect.left>=b.left-1&&rect.right<=b.right+1&&rect.top>=b.top-1&&rect.bottom<=b.bottom+1, textFitsHorizontally:owner.scrollWidth<=owner.clientWidth+1};})`);
  const metrics={seed:456,desktop:[1440,900],browser:await run('navigator.userAgent'),hud:await measure('#itemRow .accSlot .art','.accSlot')};
  metrics.radioGap=await run(`(()=>{const radio=document.querySelector('#relay:not(.hidden)'),grid=document.querySelector('#itemRow .accGrid');return radio?+(grid.getBoundingClientRect().top-radio.getBoundingClientRect().bottom).toFixed(2):null;})()`);
  assert.ok(metrics.radioGap!==null&&metrics.radioGap>=4, `Teaching line covers accessory strip: ${metrics.radioGap}`);
  await capture('01-raid-hud');
  await run(`__game.toggleBag()`); await until(()=>run("document.querySelector('#invModal:not(.hidden) .accGrid.bag') !== null"),'bag');
  metrics.pockets=await measure('#invBody .pocket .piece .art','.piece');
  await capture('02-raid-bag');
  await run(`document.querySelector('#invBody .accGrid details').open=true;document.querySelector('#invBody .accGrid details p').scrollIntoView({block:'center'});`);
  metrics.recipes=await measure('#invBody .accGrid details p>.art-bonus:first-child','p');
  await capture('03-union-recipes');
  await run(`__game.toggleBag();__game.raid.draft('Accessory Case',2,0,1);`);
  await until(()=>run("document.querySelector('#choice:not(.hidden) .art-bonus') !== null"),'draft');
  metrics.offer=await measure('#choiceCards .g .art-bonus','.card');
  await capture('04-accessory-case');
  await device(844,390); await sleep(350);
  metrics.narrowOffer=await measure('#choiceCards .g .art-bonus','.card');
  await run(`document.querySelector('#choiceCards .card:last-child').scrollIntoView({block:'center'})`);
  metrics.narrowUnionFullyVisible=await run(`(()=>{const c=document.querySelector('#choiceCards .card:last-child').getBoundingClientRect(),v=document.querySelector('#choice .modalBox').getBoundingClientRect();return c.top>=Math.max(0,v.top)&&c.bottom<=Math.min(innerHeight,v.bottom);})()`);
  assert.ok(metrics.narrowUnionFullyVisible,'narrow card cannot be scrolled fully into view');
  await capture('05-narrow-offer');
  for(const [section,items] of Object.entries(metrics)) if(Array.isArray(items)&&items[0]?.sheet!==undefined) {
    assert.ok(items.length>0, section); for(const i of items) assert.ok(i.sheet&&i.width>0&&i.height>0&&i.containsPicture&&i.textFitsHorizontally,section+': '+JSON.stringify(i));
  }
  writeFileSync(resolve(evidence,'browser.json'),JSON.stringify(metrics,null,2)+'\n'); console.log('Captured',Object.fromEntries(['hud','pockets','recipes','offer','narrowOffer'].map(k=>[k,metrics[k].length])));
} finally {
  socket?.close();chrome.kill();server.kill();await sleep(550);rmSync(profile,{force:true,recursive:true});
}
