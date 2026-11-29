import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { AudioSys } from '../src/ui/audio.js';
import { SAMPLED_CUES } from '../src/ui/sound-assets.js';
import { Hud } from '../src/ui/hud.js';
import { Minimap } from '../src/ui/minimap.js';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { Rng } from '../src/core/rng.js';

// Only pretend to decode: the browser smoke check decodes the actual Vorbis streams.
test('cue loads are independent; pending, missing and undecodable samples retain their synth voices', async t => {
  const files = new Map(await Promise.all(Object.values(SAMPLED_CUES).map(async ({file}) => [file, await readFile(new URL(`../${file}`, import.meta.url))])));
  let resolveLoads;
  const ready = new Promise(ok => { resolveLoads = ok; });
  const requests = [], started = [], tones = [], noises = [];
  t.mock.method(globalThis, 'fetch', async path => {
    requests.push(path); await ready;
    return path === SAMPLED_CUES.open.file ? new Response(null, {status:404}) : new Response(files.get(path));
  });
  const node = () => ({ connect(to) { this.output = to; }, start() { started.push(this); }, gain:{}, frequency:{}, Q:{} });
  class Context {
    state = 'running'; currentTime = 1; sampleRate = 64;
    createGain = node; createDynamicsCompressor = node; createBufferSource = node; createBiquadFilter = node; createOscillator = node;
    createBuffer() { return { getChannelData: () => new Float32Array(128) }; }
    async decodeAudioData(data) {
      const bytes = Buffer.from(data); assert.equal(bytes.toString('ascii',0,4),'OggS');
      if (bytes.equals(files.get(SAMPLED_CUES.item.file))) throw Error('Unsupported codec');
      return bytes;
    }
  }
  globalThis.window = { AudioContext: Context }; t.after(() => { delete globalThis.window; });
  const a = new AudioSys(); a.start(); a.tone = (...args) => tones.push(args); a.noise = (...args) => noises.push(args);
  assert.deepEqual(requests.sort(), [...files.keys()].sort());
  a.play('scan'); assert.equal(tones.length,2); assert.equal(a.samples.size,0);
  resolveLoads(); await setImmediate();
  assert.deepEqual([...a.samples.keys()].sort(),Object.keys(SAMPLED_CUES).filter(k => k !== 'open' && k !== 'item').sort());
  started.length = tones.length = noises.length = 0; a.ctx.currentTime++;
  a.play('scan',10); a.play('pickup');
  assert.deepEqual(started.map(n => n.buffer), [files.get(SAMPLED_CUES.scan.file),files.get(SAMPLED_CUES.pickup.file)]);
  assert.equal(started[0].output.output, a.master); assert.ok(started[0].output.gain.value < SAMPLED_CUES.scan.gain);
  assert.deepEqual(tones.map(v => [v[0],v[4]]),[[240,1500]],'one rising scan signature');
  a.play('open'); a.play('item'); a.play('shot');
  assert.equal(started.length,3); assert.deepEqual(started[2].buffer,files.get(SAMPLED_CUES.shot.file));
  assert.equal(noises.length,1); assert.equal(tones.length,5);
});

const ctx = () => {
  const ops = [], record = { ops };
  for (const key of ['setTransform','clearRect','save','restore','beginPath','rect','clip','moveTo','lineTo','closePath','fill','stroke','drawImage','arc','fillRect']) record[key] = (...args) => ops.push([key,...args]);
  return record;
};

test('only a real pulse draws an echo and visor static, under the marks, with all HUD comfort gates respected', t => {
  globalThis.window = { devicePixelRatio:1 }; t.after(() => { delete globalThis.window; });
  const canvas = {clientWidth:800,clientHeight:600,width:800,height:600}, hud = Object.create(Hud.prototype);
  let blocked = false;
  Object.assign(hud,{overlay:canvas,signalEffects:true,reducedMotion:{matches:false},root:{classList:{contains:k=>blocked && k==='controlsBlocked'}},nums:[],arcs:[]});
  const map = { img:{}, marks(g){ g.ops.push(['marks']); }, drawCue(){} };
  const raid = {mode:'tutorial',time:3,links:1,player:{x:6,z:10,dead:true},summons:[],enemies:[]};
  function draw() {
    const mini=ctx(), visor=ctx(); hud.ctx=visor;
    const enabled=hud.scanEffectsOn(raid);
    Minimap.prototype.draw.call(map,mini,200,raid,100,enabled);
    hud.drawOverlay(raid,{cam:{},toScreen:()=>false},0,{ndcX:.98,ndcY:0},enabled);
    return { arcs:mini.ops.filter(op=>op[0]==='arc'), tears:visor.ops.filter(op=>op[0]==='fillRect'), mini,visor };
  }
  assert.equal(draw().arcs.length,1,'antenna only'); assert.equal(draw().tears.length,0);
  raid.scanFx={x:10,z:13,t:.6};
  const fx=draw(); assert.equal(fx.arcs.length,2); assert.deepEqual(fx.arcs[1].slice(1,4),[104,103,35*(1-.5**3)]);
  assert.equal(fx.mini.ops.at(-1)[0],'marks'); assert.ok(fx.tears.length>0);
  assert.ok(fx.tears.every(([,x,,width]) => x+width <= 96 || x >= 704));
  assert.ok(fx.visor.ops.some(([key,x,y,w,h])=>key==='rect' && x<792 && x+w>792 && y<300 && y+h>300 && w<800));
  assert.ok(fx.visor.ops.some(([key,rule])=>key==='clip' && rule==='evenodd'));
  assert.deepEqual(draw().tears,fx.tears,'same raid time gives the same static');
  const quiet=()=>{const f=draw();assert.equal(f.arcs.length,0);assert.equal(f.tears.length,0);};
  hud.reducedMotion.matches=true; quiet();hud.reducedMotion.matches=false;
  hud.signalEffects=false; quiet();hud.signalEffects=true;
  blocked=true; quiet();blocked=false;
  raid.mode='hub';raid.world={pois:[]};quiet();raid.mode='tutorial';
  raid.scanFx.t=1.2;assert.equal(draw().arcs.length,1);assert.equal(draw().tears.length,0);
});

test('drawing scan returns does not affect the 35 m contact boundary, links, cooldown or sim RNG', () => {
  const r = new Raid({world:generateWorld(3,{annex:true}),seed:7,mode:'sandbox'});
  Object.assign(r.player,{x:90,z:100});
  const inside = r.spawnEnemy('walker',125,100,{state:'disguised'}), outside = r.spawnEnemy('walker',125.01,100,{state:'disguised'});
  const sim = () => [inside.linkT,outside.linkT,r.player.cd.scan,...Object.values(r).filter(v=>v instanceof Rng).map(v=>v.s)];
  assert.equal(r.doScan(),true);assert.ok(inside.linkT>0 && !outside.linkT);assert.equal(r.player.cd.scan,15);
  const before = sim(), m = {img:{},marks(){},drawCue(){}};
  for (const on of [false,true,true,false]) Minimap.prototype.draw.call(m,ctx(),208,r,110,on);
  assert.deepEqual(sim(),before); assert.equal(r.doScan(),false);
});
