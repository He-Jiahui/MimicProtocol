// Re-run against this checkout's dev server: node tools/capture-vfx-sheets.mjs http://localhost:5197 output-dir
// The sweep drives the real editor callback with controlled timestamps. A separate
// WebM uses native rAF and the editor canvas. Neither measures a physical display.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const [url,folder]=process.argv.slice(2);
if(!url || !folder) throw Error('Usage: node tools/capture-vfx-sheets.mjs server-url output-dir');
const out=resolve(folder), profile=await mkdtemp(join(tmpdir(),'score-capture-'));
await mkdir(out,{recursive:true});
const chrome=spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--enable-unsafe-webgpu','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--no-first-run',
  '--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--window-size=1120,700',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,n=150) { for(let i=0;i<n;i++) { const v=await fn();if(v)return v;await delay(200); } throw Error('Timed out: '+label); }
let ws;
try {
  const port=await until(()=>readFile(join(profile,'DevToolsActivePort'),'utf8').then(s=>s.split('\n')[0]).catch(()=>false),'Chrome');
  const target=(await (await fetch(`http://localhost:${port}/json/list`)).json()).find(t=>t.type==='page');
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  const pending=new Map(), errors=[];let next=0;
  ws.onmessage=({data})=>{const m=JSON.parse(data); if(m.id){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(Error(m.error.message)):r(m.result);}
    if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled' && m.params.type==='error') errors.push(m.params.args.map(a=>a.value??a.description).join(' '));};
  const send=(method,params={})=>new Promise((r,j)=>{pending.set(++next,[r,j]);ws.send(JSON.stringify({id:next,method,params}));});
  const run=async expression=>{const o=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
    if(o.exceptionDetails)throw Error(o.exceptionDetails.exception?.description || o.exceptionDetails.text);return o.result.value;};
  await send('Runtime.enable'); await send('Page.enable'); await send('Browser.setDownloadBehavior',{behavior:'deny'});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const nativeFrame=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>location.search.includes('timeline') && cb.name==='tick' && !window.playNative ? (window.editorTick=cb,0) : nativeFrame(cb);
    window.paint=()=>new Promise(r=>nativeFrame(()=>nativeFrame(r)));`});
  await send('Page.navigate',{url:url+'/?timeline'});
  await until(()=>run('!!(window.editorTick && document.querySelector("[data-score]"))'),'timeline boot');
  await run(`(async()=>{
    const {Scene}=await import('/src/render/scene.js'); const build=Scene.prototype.build;
    Scene.prototype.build=function(...args){const result=build.apply(this,args); const c=this.scoreView?.focus;
      if(c) {const {frame,phase,held,channels,clips}=c.state; window.lastPicture={frame,phase,held,shake:channels.shake||0,negative:this.r.post[38],radial:this.r.post[34],body:clips.body?.shape|| (channels.body?c.score.body:null),trail:+!!channels.trail,dust:+!!channels.dust,channels:Object.keys(channels).length}; window.deviceQueue=this.r.device.queue;}return result;};
    window.q=name=>document.querySelector('[data-'+name+']'); window.scores=(await import('/src/vfx/library.js')).scores;
    window.choose=id=>{q('score').value=id;q('score').dispatchEvent(new Event('change'));};
    window.seekTo=f=>{q('seek').value=f;q('seek').dispatchEvent(new Event('input'));};
    window.drawAt=async now=>{editorTick(now); await deviceQueue.onSubmittedWorkDone();return lastPicture;};
    window.playFrom=(f)=>{seekTo(f);Object.defineProperty(performance,'now',{value:()=>0,configurable:true});try{q('play').click();}finally{delete performance.now;}};
    await drawAt(0);
  })()`);
  const ids=await run(`Array.from(q('score').options,o=>o.value)`), sweep=[];
  for(const id of ids) {
    const row=await run(`(async()=>{const id=${JSON.stringify(id)},s=scores[id];choose(id);const pictures=[];for(const f of [s.wind-1,s.wind,s.phases.Dissipation[0],s.phases.Dissipation[0]+1,s.phases.Dissipation[0]+9,s.end]){seekTo(f);pictures.push(await drawAt(0));}return {id,pictures};})()`);
    assert.equal(row.pictures[0].phase,'Anticipation',id);assert.equal(row.pictures[1].held,true,id);assert.ok(row.pictures[2].shake>0,id);assert.equal(row.pictures.at(-1).channels,0,id);
    const [,contact,release,next,late]=row.pictures;
    if(contact.radial>0){assert.equal(release.radial,contact.radial,id);assert.ok(next.radial>0 && next.radial<release.radial,id);assert.equal(late.radial,0,id);}
    sweep.push(row);
  }
  async function shot(name){await run('paint()');const s=await send('Page.captureScreenshot',{format:'webp',quality:90});await writeFile(join(out,name+'.webp'),Buffer.from(s.data,'base64'));}
  const takes=[];
  for(const id of ['burstRifle','threeStrike.finisher','matron.egg','regent.draft','matron.frenzy','regent.gale'])for(const hz of [30,120]){
    const take=await run(`(async()=>{const id=${JSON.stringify(id)},hz=${hz},s=scores[id];choose(id);playFrom(0);
      const contact=[];let release,rest;for(let n=1;n<=Math.ceil((s.end+4)*hz/60);n++){const p=await drawAt(n*1000/hz);
        if(p.held)contact.push({tick:n,...p});if(!release && p.phase==='Dissipation')release={tick:n,...p};if(p.frame===s.end){rest={tick:n,...p};break;}}return {id,hz,contact,release,rest};})()`);
    assert.ok(take.contact.length && take.release && take.rest?.channels===0,id);takes.push(take);
  }
  for(const [id,positions] of Object.entries({'threeStrike.finisher':[12,13,21],burstRifle:[3,7], 'regent.draft':[3,4,6],'matron.frenzy':[3,9,16],'regent.gale':[4,7,12]})){
    for(const f of positions){await run(`(async()=>{choose(${JSON.stringify(id)});seekTo(${f});await drawAt(0);})()`);await shot(id+'-f'+f);}
  }
  const pixels=[];
  // Exclude the moving playhead: hash only the world viewport. The lossless
  // captures must match across the hold and change when the world is released.
  for(const f of [10,11,12,13]){await run(`(async()=>{choose('threeStrike.finisher');seekTo(${f});await drawAt(0);await paint();})()`);
    const shot=await send('Page.captureScreenshot',{format:'png',clip:{x:16,y:16,width:600,height:450,scale:1}});
    pixels.push({f,sha256:createHash('sha256').update(Buffer.from(shot.data,'base64')).digest('hex')});}
  assert.equal(new Set(pixels.slice(0,3).map(p=>p.sha256)).size,1);assert.notEqual(pixels[2].sha256,pixels[3].sha256);
  // Exercise the same local draft and full export used to ship an editor change.
  const roundTrip=await run(`(async()=>{choose('burstRifle');const buttons=[...q('tracks').querySelectorAll('button')];buttons.find(b=>b.textContent==='dust').click();
    const base=q('keys').value,k=JSON.parse(base);k[0][1]*=.5;q('keys').value=JSON.stringify(k);q('apply').click();const accepted=q('status').textContent;
    let exported; const create=URL.createObjectURL; URL.createObjectURL=function(b){exported=b;return create.call(URL,b);};try{q('export').click();}finally{URL.createObjectURL=create;}
    const json=JSON.parse(await exported.text()),{readEdit}=await import('/src/vfx/library.js');readEdit(scores.burstRifle,json);
    const changed=json.tracks.find(t=>t.channel==='dust').keys[0][1]; q('length').value=999;q('apply').click();const rejected=q('status').textContent;
    q('reset').click();const select=(name,i=0)=>[...q('tracks').querySelectorAll('button')].filter(b=>b.textContent===name)[i].click();
    select('dust');const restored=q('keys').value===base;select('radial',1);q('offset').value=3;q('apply').click();const delayed=q('status').textContent;
    select('radial');const keys=JSON.parse(q('keys').value);for(const k of keys)k[1]=.12;q('keys').value=JSON.stringify(keys);q('apply').click();
    select('radial',1);const coupled=JSON.parse(q('keys').value)[0][1];seekTo(5);const release=(await drawAt(0)).radial;q('reset').click();
    return {accepted,changed,rejected,restored,delayed,coupled,release};})()`);
  assert.ok(roundTrip.restored && roundTrip.rejected.includes('phase') && roundTrip.accepted==='Curve saved');
  assert.ok(roundTrip.delayed.includes('decay continuously'));assert.equal(roundTrip.coupled,.12);assert.ok(Math.abs(roundTrip.release-.12)<1e-6);
  // Capture in native callback time, separately from the clock-controlled samples.
  const clip=await run(`(async()=>{choose('threeStrike.finisher');seekTo(0);await drawAt(0);await paint();
    const stream=document.querySelector('#gpu').captureStream(60),rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9'}),chunks=[];
    rec.ondataavailable=e=>chunks.push(e.data);const stopped=new Promise(r=>rec.onstop=r);rec.start();window.playNative=true;q('play').click();requestAnimationFrame(editorTick);
    await new Promise(r=>setTimeout(r,1150));rec.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
    const b=new Blob(chunks,{type:rec.mimeType});return await new Promise(r=>{const f=new FileReader;f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b);});})()`);
  await writeFile(join(out,'finisher-native.webm'),Buffer.from(clip,'base64'));
  const video=await run(`(async()=>{const v=document.createElement('video');v.muted=true;v.src='data:video/webm;base64,${clip}';let frames=0;const count=()=>{frames++;v.requestVideoFrameCallback(count);};v.requestVideoFrameCallback(count);await v.play();await new Promise(r=>v.onended=r);return {frames,width:v.videoWidth,height:v.videoHeight,seconds:v.currentTime};})()`);assert.ok(video.frames>2 && video.width && video.height);
  await send('Page.navigate',{url:url+'/?vfx'});await until(()=>run('!!document.querySelector(".vfxReview select")'),'catalogue');
  const storm=await run(`(async()=>{const {RECIPES}=await import('/src/render/vfx-inventory.js');const index=RECIPES.findIndex(r=>r.sample==='storm');
    const q=k=>document.querySelector('[data-'+k+']');q('library').value=RECIPES[index].source;q('library').onchange();q('effect').value=index;q('effect').onchange();q('replay').click();await paint();return {count:RECIPES.length,index,name:q('effect').selectedOptions[0].text,hook:q('hook').textContent};})()`);
  await shot('catalogue-storm');assert.ok(storm.hook.includes('Shearwake'));
  await send('Page.navigate',{url:url+'/?debug'});await until(()=>run('!!window.__game'),'Practice range boot');
  const range=await run(`(async()=>{
    const g=window.__game;g.frame=()=>{};g.configureRange();const form=document.querySelector('#rangeSetup form');
    const timeline=form.querySelector('a[href="?timeline"]').getAttribute('href');
    form.querySelector('[data-field="classId"][value="blade"]').click();form.requestSubmit();
    const {castSkill}=await import('/src/sim/skills.js'),r=g.raid,p=r.player;
    p.combo=2;p.comboT=1;g.settings.hitStop=true;g.scene.opts.steady=false;
    castSkill(r,'m1',{aimX:p.x+3,aimZ:p.z});
    const snap=()=>({mode:g.state,casts:g.liveScores.transport.casts.length,score:g.scene.scoreView?.focus?.score.id??null,
      held:g.liveScores.transport.held,negative:g.renderer.post[38],shake:g.scene.cam.shake,raidTime:r.time});
    const tick=()=>g.tick(g.last+1000/60);for(let i=0;i<6&&!g.liveScores.transport.held;i++)tick();const contact=snap();
    g.scene.kick(.22);g.setPaused(true);tick();const covered=snap();for(let i=0;i<5;i++)tick();
    const later=snap();g.setPaused(false);tick();const resumed=snap();await g.renderer.device.queue.onSubmittedWorkDone();
    return {timeline,contact,covered,later,resumed};})()`);
  assert.equal(range.timeline,'?timeline');assert.equal(range.contact.score,'threeStrike.finisher');assert.equal(range.contact.negative,1);
  for(const frame of [range.covered,range.later,range.resumed]){assert.equal(frame.casts,0);assert.equal(frame.negative,0);assert.equal(frame.shake,0);}
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'editor.json'),JSON.stringify({browser:(await send('Browser.getVersion')).product,method:'Headless Chrome WebGPU; submitted Scene.build after real editor input; 30/120 Hz are imposed callback clocks, not display measurements.',sweep,takes,pixels,video,roundTrip,storm,range,errors},null,2)+'\n');
  console.log(`${sweep.length} sheets, ${takes.length} playback traces, native canvas recording, draft/export/reset and ${storm.name}`);
} finally {ws?.close();chrome.kill();await delay(500);await rm(profile,{recursive:true,force:true,maxRetries:4});}
