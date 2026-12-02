// npm ci, then node tools/content-feedback/capture.mjs. CHROME can select a different binary.
// Device-independent render-step samples, never a claim about a monitor's refresh rate.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
const root=fileURLToPath(new URL('../../',import.meta.url)), out=root+'handoff/content-fix/feedback/';
const profile=await mkdtemp(root+'.feedback-chrome-');
const server=spawn(process.execPath,['tools/serve.mjs','5255'],{cwd:root,stdio:'ignore'});
const chrome=spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new','--enable-unsafe-webgpu','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--hide-scrollbars','--no-first-run','--remote-debugging-port=6255','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const u24=n=>{const b=Buffer.alloc(3);b.writeUIntLE(n,0,3);return b;};
const chunk=(name,data)=>{const size=Buffer.alloc(4);size.writeUInt32LE(data.length);return Buffer.concat([Buffer.from(name),size,data,Buffer.alloc(data.length%2)]);};
function animation(frames,hz,w,h){
  const parts=[chunk('VP8X',Buffer.concat([Buffer.from([2,0,0,0]),u24(w-1),u24(h-1)])),chunk('ANIM',Buffer.alloc(6))];
  for(const [i,image] of frames.entries()){
    let block;for(let j=12;j+8<image.length;){const len=image.readUInt32LE(j+4),id=image.toString('ascii',j,j+4);if(id==='VP8 '||id==='VP8L')block=image.subarray(j,j+8+len+(len%2));j+=8+len+(len%2);}
    if(!block)throw Error('Missing WebP image chunk');
    const duration=Math.round((i+1)*1000/hz)-Math.round(i*1000/hz);
    parts.push(chunk('ANMF',Buffer.concat([Buffer.alloc(6),u24(w-1),u24(h-1),u24(duration),Buffer.from([2]),block])));
  }
  return chunk('RIFF',Buffer.concat([Buffer.from('WEBP'),...parts]));
}
try {
  let target;for(let i=0;i<80&&!target;i++){await wait(100);try{target=(await (await fetch('http://localhost:6255/json')).json()).find(t=>t.type==='page');}catch{}}
  const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
  const send=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}));}).then(m=>{if(m.error)throw Error(m.error.message);return m.result;});
  const run=async expression=>{const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  await send('Emulation.setDeviceMetricsOverride',{width:480,height:270,deviceScaleFactor:1,mobile:false});await send('Page.enable');
  await send('Page.navigate',{url:'http://localhost:5255/README.md'});
  for(let i=0;i<60;i++){await wait(100);if(await run("location.pathname==='/README.md' && document.readyState==='complete'"))break;}
  await run("import('/tools/content-feedback/browser.js').then(m=>{window.probe=m})");
  const info=await run('probe.init()'); info.browser=(await send('Browser.getVersion')).product;
  const receipt={info,samples:[]}; await mkdir(out,{recursive:true});
  for(const hz of [60,120])for(const count of [0,1,2]){
    const result=await run(`probe.begin(${count})`),rows=[],frames=[];
    for(let i=0;i<=hz*.3;i++){
      rows.push(await run(`probe.frame(${hz},${i})`));
      if(count===1)frames.push(Buffer.from((await send('Page.captureScreenshot',{format:'webp',quality:62})).data,'base64'));
    }
    receipt.samples.push({hz,...result,rows});if(frames.length)await writeFile(out+`rail-${hz}.webp`,animation(frames,hz,480,270));
  }
  await run('probe.begin(1,true)');receipt.reduced=await run('probe.frame(120,0,true)');
  await writeFile(out+'frames.json',JSON.stringify(receipt,null,2)+'\n');
  const {wave,...audio}=await run('probe.compareAudio()');await writeFile(out+'audio.json',JSON.stringify(audio,null,2)+'\n');await writeFile(out+'wet-pair.wav',Buffer.from(wave,'base64'));
  console.log(info,receipt.samples.map(s=>[s.hz,s.count,s.rows.filter(f=>f.submitted===1).length]),audio.takes.map(t=>t.onsetSample)); ws.close();
} finally {chrome.kill();server.kill();await wait(500);await rm(profile,{recursive:true,force:true,maxRetries:4});}
