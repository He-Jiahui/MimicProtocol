// From this worktree: node art-x-acc-tex/evidence/world-smoke.mjs [unused localhost port] [evidence subdirectory]
// Chrome + real game; native and compatibility adapter paths. No stored profile, image mocks, or replacement markup.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const here = fileURLToPath(new URL('.', import.meta.url)), root = resolve(here, '../..');
const evidence = resolve(here, process.argv[3] || '.'); mkdirSync(evidence, {recursive:true});
const port = Number(process.argv[2] || 54974), base = `http://127.0.0.1:${port}`;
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
  const log=[];
  socket.addEventListener('message', e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown'||(m.method==='Runtime.consoleAPICalled'&&['error','warn'].includes(m.params.type)))log.push(m.params.exceptionDetails?.text || m.params.args?.map(a=>a.value || a.description).join(' '));});
  const results={};
  for (const mode of ['native','compatibility']) {
    if(mode==='compatibility') await call('Page.addScriptToEvaluateOnNewDocument',{source:`const ask=GPU.prototype.requestAdapter;GPU.prototype.requestAdapter=function(o={}) {return o.featureLevel==='compatibility' ? ask.call(this,o) : Promise.resolve(null)}`});
    await call('Page.navigate',{url:base+'/?raid&god&seed=456&test='+mode});
    const boot=await until(()=>run(`window.__game?.renderer?.bonusLoaded && window.__game.renderer.texReady ? 'ready' : (document.body.innerText.includes('renderer could not start') ? document.body.innerText : '')`), mode+' WebGPU initialization',45);
    if (boot!=='ready') {
      assert.equal(mode,'compatibility');
      results[mode]={status:'FAIL',diagnostic:boot};
      // Isolate this package's full production sprite shader, animated-mask binding and actual
      // shipped pickup atlas on the compatibility device. One colour target bypasses the prior
      // unrelated MRT write-mask validation failure; this is not a full frame on this adapter.
      const probe=await run(`(async()=>{
        const a=await navigator.gpu.requestAdapter({featureLevel:'compatibility'}),d=await a.requestDevice();
        const {spriteShader}=await import('./src/render/shaders.js'),{loadBonusPictures}=await import('./src/render/assets.js');
        d.pushErrorScope('validation');
        const module=d.createShaderModule({label:'production-sprite',code:spriteShader.replaceAll('@interpolate(flat)', '@interpolate(flat, either)')}),atlas=await loadBonusPictures(d);
        const pipe=await d.createRenderPipelineAsync({label:'isolated compatibility pickup',layout:'auto',
          vertex:{module,entryPoint:'vs',buffers:[{arrayStride:48,stepMode:'instance',attributes:[0,1,2].map(i=>({shaderLocation:i,offset:i*16,format:'float32x4'}))}]},
          fragment:{module,entryPoint:'fs',targets:[{format:'rgba16float'}]},primitive:{topology:'triangle-list'},depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'less-equal'}});
        const mask=d.createTexture({size:[1,1,1],textureBindingViewDimension:'2d-array',format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING});
        d.createBindGroup({layout:pipe.getBindGroupLayout(1),entries:[{binding:0,resource:mask.createView({dimension:'2d-array'})},
          {binding:1,resource:d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})},{binding:2,resource:atlas.createView()}]});
        await d.queue.onSubmittedWorkDone();const error=await d.popErrorScope();
        const result={shaderMessages:(await module.getCompilationInfo()).messages.map(m=>[m.type,m.message]),validation:error?.message??null,atlasPixels:[atlas.width,atlas.height],viewBinding:'2d'};
        atlas.destroy();mask.destroy();d.destroy();return result;
      })()`);
      results.compatibility.isolated=probe;assert.equal(probe.validation,null);assert.ok(!probe.shaderMessages.some(m=>m[0]==='error'));
      break;
    }
    const result=await run(`(async()=>{
      const g=__game,r=g.raid,p=r.player;
      r.quiet=true;r.clockScale=0;r.noLethal=true;
      const {packItem}=await import('./src/sim/loot.js');
      r.dropPickup('pack',p.x-3,p.z+1,{item:packItem(r.rLoot,'patrol')});
      r.dropPickup('med',p.x+1,p.z-4,{item:r.medkit('trauma')});
      r.dropCase({x:p.x+3,z:p.z+2},2,1,'test:case');
      r.dropXp(p.x-3,p.z-3,4);
      const {spriteShader}=await import('./src/render/shaders.js'),{artCell}=await import('./src/ui/icons.js');
      const issues=(await g.renderer.device.createShaderModule({code:spriteShader}).getCompilationInfo()).messages.map(m=>[m.type,m.message]);
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
      const raw=g.scene.sprites,ids=[];
      for(let i=0;i<g.scene.ns;i++) if(raw[i*12+7]===44) ids.push([raw[i*12+8],raw[i*12+9]].join(','));
      const expected=['med_trauma','pack_patrol','accessory_case'].map(key=>{const c=artCell(key);return{key,drawn:ids.includes([c.x,c.y].join(','))}});
      return{samples:g.renderer.samples,bonusLoaded:g.renderer.bonusLoaded,atlasReady:await g.renderer.bonusReady,shaderMessages:issues,cells:expected};
    })()`);
    assert.equal(result.shaderMessages.filter(a=>a[0]==='error').length,0);assert.ok(result.atlasReady);assert.ok(result.cells.every(a=>a.drawn), JSON.stringify(result));
    if(mode==='native') await capture('06-world-pickups');
    if(mode==='compatibility') assert.equal(result.samples,1);
    results[mode]=result;
  }
  results.diagnostics=log;writeFileSync(resolve(evidence,'world-webgpu.json'),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results));
} finally {
  socket?.close();chrome.kill();server.kill();await sleep(550);rmSync(profile,{force:true,recursive:true});
}
