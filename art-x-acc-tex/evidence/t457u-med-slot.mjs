// From this worktree: node art-x-acc-tex/evidence/t457u-med-slot.mjs [unused localhost port]
// Read the next dose in the live raid action rail. Measure text, icon and binding independently.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const evidence = fileURLToPath(new URL('.', import.meta.url)), root = resolve(evidence, '../..');
const port = Number(process.argv[2] || 54721), base = `http://127.0.0.1:${port}`;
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
  const report={browser:await run('navigator.userAgent'),seed:457,cases:[]};
  for (const [w,h,touch] of [[1440,900,false],[844,390,true],[390,844,true]]) {
    await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    await call('Emulation.setTouchEmulationEnabled',{enabled:touch});
    for(const scale of [1,1.5]) {
      await run(`__game.input.setTouchMode(${touch}); (async()=>{const {applyUiScale}=await import('/src/ui/ui-scale.js');applyUiScale(document.documentElement,${scale});await document.fonts.ready;})()`);
      const scenarios=await run(`(()=>{
        const raid=__game.raid,hud=__game.hud,p=raid.player;
        const slot=document.querySelector('.skill.potion');
        const textRect=el=>{const r=new Range();r.selectNodeContents(el);return r.getBoundingClientRect()};
        const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
        const result=[];
        for(const [grade,n] of [['standard',2],['field',10],['trauma',14],['stabilizer',16],['prologue',1],[null,0]]) {
          const make=()=>grade==='prologue'?{kind:'med',quality:'prologue',name:'Medkit'}:raid.medkit(grade);
          p.pockets=Array.from({length:Math.max(n,4)},(_,i)=>i<n?make():null);p.medkits=n;
          hud.updateMedSlot(); const slotRect=slot.getBoundingClientRect();
          const binding=slot.querySelector(document.documentElement.classList.contains('touchUI')?'.slotTrigger span':'.k');
          const dose=slot.querySelector('#medQuality'),stock=slot.querySelector('#medCount'),art=slot.querySelector('#medArt .art');
          const boxes=[textRect(stock),art.getBoundingClientRect(),textRect(binding),...(grade?[textRect(dose)]:[])];
          const inSlot=boxes.every(r=>r.width>0&&r.height>0&&r.left>=slotRect.left&&r.right<=slotRect.right&&r.top>=slotRect.top&&r.bottom<=slotRect.bottom);
          const collision=boxes.reduce((sum,r,i)=>sum+boxes.slice(i+1).reduce((s,b)=>s+overlap(r,b),0),0);
          result.push({grade,count:stock.textContent,dose:dose.textContent,slotWidth:slotRect.width,slotHeight:slotRect.height,
            artWidth:art.getBoundingClientRect().width, artLoaded:grade?getComputedStyle(art).backgroundImage.includes('raid-bonuses.webp'):null,
            binding:binding.textContent,onScreen:slotRect.left>=0&&slotRect.right<=innerWidth&&slotRect.top>=0&&slotRect.bottom<=innerHeight,
            inSlot,overlapPx2:collision,positions:boxes.map(b=>[b.left-slotRect.left,b.top-slotRect.top,b.width,b.height]),accessible:(document.documentElement.classList.contains('touchUI')?slot.querySelector('button'):slot).getAttribute('aria-label')});
        }
        return result;
      })()`);
      report.cases.push({width:w,height:h,touch,scale,scenarios});
    }
  }
  writeFileSync(resolve(evidence,'t457u-med-slot.json'),JSON.stringify(report,null,2)+'\n');
  for (const c of report.cases) for(const row of c.scenarios) {
    assert.ok(row.inSlot && row.onScreen && !row.overlapPx2,JSON.stringify({...c,scenarios:row}));
    if(row.grade) {assert.ok(row.artLoaded && row.artWidth>=18);assert.match(row.accessible,/Medkit.*Restores/);}
    assert.equal(row.dose,({standard:'35%',field:'45%',trauma:'60%',stabilizer:'80%',prologue:'85%'})[row.grade]??'');
  }
  console.log('PASS: '+report.cases.length+' viewport/input/scale combinations, 6 dose states each');
} finally {
  socket?.close();chrome.kill();server.kill();await sleep(550);rmSync(profile,{force:true,recursive:true});
}
