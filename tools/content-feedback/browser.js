import { lane, shot } from './fixture.js';
import { Renderer } from '../../src/render/gpu.js';
import { Scene } from '../../src/render/scene.js';
import { AudioSys } from '../../src/ui/audio.js';
import { SAMPLED_CUES, AMBIENT_LOOPS } from '../../src/ui/sound-assets.js';
const world = lane();
let gpu, scene, active, submitted;
export async function init() {
  const canvas = document.createElement('canvas');
  document.body.replaceChildren(canvas); document.body.style.margin = '0';
  canvas.style.cssText = 'display:block;width:100vw;height:100vh';
  gpu = await Renderer.create(canvas); gpu.setWorld(world);
  gpu.opts.shadows = false; gpu.opts.ao = gpu.opts.ssr = 0;
  const render = gpu.render.bind(gpu); gpu.render = f => { submitted++; render(f); };
  return { gpu: gpu.device.adapterInfo?.description || null, texturesReady: gpu.texReady };
}
export function begin(count, reduced = false) {
  active = shot(world, count); scene = new Scene(gpu); submitted = 0;
  scene.bindRaid(active.raid); scene.px = 106; scene.pz = 100;
  Object.assign(scene.opts, { shake: reduced ? 0 : 1, distort: !reduced, dof: false, steady: reduced });
  scene.cam.free = { ex: 109, ey: 9, ez: 111, tx: 108, ty: 0.8, tz: 100, fov: 0.88, ext: 35 };
  scene.handleEvents(active.raid.events);
  return { count, hp: active.targets.map(e => [e.id, e.hp]), beam: active.raid.events.filter(e=>e.t==='beam').map(e=>[e.x,e.y,e.z,e.x2,e.y2,e.z2]), cues: active.raid.events.filter(e => e.t === 'sfx').map(e => e.name), cd: active.raid.player.cd.m2 };
}
export async function frame(hz, i, reduced = false) {
  // Isolate the picture from unrelated AI; move a witness once per simulated fixed tick.
  if (i && i % (hz/60) === 0) active.targets[1].z += .12;
  scene.drawRaid(active.raid, active.input, 1 / hz, gpu.canvas.clientWidth / gpu.canvas.clientHeight, !reduced);
  await gpu.device.queue.onSubmittedWorkDone();
  return { i, submitted, time: +scene.time.toFixed(6), beamLife: +(scene.beams[0]?.life ?? 0).toFixed(5), postPx: +(gpu.post[15]*gpu.canvas.clientWidth).toFixed(4) };
}
function pcmWave(left, right, rate) {
  const len = left.length, bytes = new ArrayBuffer(44 + len * 4), v = new DataView(bytes);
  const text = (a, s) => { for (let i = 0; i < s.length; i++) v.setUint8(a+i,s.charCodeAt(i)); };
  text(0,'RIFF'); v.setUint32(4,bytes.byteLength-8,true); text(8,'WAVEfmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,2,true); v.setUint32(24,rate,true); v.setUint32(28,rate*4,true); v.setUint16(32,4,true); v.setUint16(34,16,true); text(36,'data'); v.setUint32(40,len*4,true);
  for (let i=0;i<len;i++) { v.setInt16(44+i*4,Math.max(-32768,Math.min(32767,left[i]*32767)),true); v.setInt16(46+i*4,Math.max(-32768,Math.min(32767,right[i]*32767)),true); }
  return new Uint8Array(bytes).toBase64();
}
export async function compareAudio() {
  const rate = 48000, decode = new OfflineAudioContext(1,rate,rate);
  const load = async path => decode.decodeAudioData(await (await fetch('/'+path)).arrayBuffer());
  const rail = await load(SAMPLED_CUES.rail.file), rain = await load(AMBIENT_LOOPS.rain.file);
  const takes = [];
  // Dispatch at offline t=0 using the actual receipt list. All graph operations use
  // the real OfflineAudioContext; only the live-only state guard is bypassed for scheduling.
  async function render(wet, pair, count) {
    const ctx = new OfflineAudioContext(1, rate * .18, rate), audio = new AudioSys();
    audio.ctx = new Proxy(ctx, { get(t,k) { if(k==='state')return 'running'; const v=t[k]; return typeof v==='function'?v.bind(t):v; } });
    audio.master=ctx.createGain(); audio.master.gain.value=audio.vol; const comp=ctx.createDynamicsCompressor(); audio.master.connect(comp); comp.connect(ctx.destination);
    audio.samples.set('rail',rail);
    if(wet) {const bg=ctx.createBufferSource();bg.buffer=rain;bg.loop=true;audio.rainGain=ctx.createGain();audio.setAmbient(1);bg.connect(audio.rainGain);audio.rainGain.connect(audio.master);bg.start(0,pair*.31);}
    const {raid}=shot(world,count);
    const cues=raid.events.filter(e=>e.t==='sfx').map(e=>e.name);for(const cue of cues)audio.play(cue);
    return {data:(await ctx.startRendering()).getChannelData(0),cues};
  }
  let wave;
  for(const wet of [false,true]) for(let i=0;i<10;i++) {
    const hit=await render(wet,i,1),miss=await render(wet,i,0); let first=-1,peak=0;
    for(let f=0;f<hit.data.length;f++) {const d=Math.abs(hit.data[f]-miss.data[f]); if(d>1/32768&&first<0)first=f;peak=Math.max(peak,d);}
    takes.push({wet,pair:i,hit:hit.cues,miss:miss.cues,onsetSample:first,peakDelta:+peak.toFixed(6)});
    if(wet && i===0)wave=pcmWave(hit.data,miss.data,rate);
  }
  return { rate, railFrames:rail.length, rainFrames:rain.length, takes, wave };
}
