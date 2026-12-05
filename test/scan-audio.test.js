import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { AudioSys } from '../src/ui/audio.js';
import { AMBIENT_LOOPS, CUE_FILES, SAMPLED_CUES } from '../src/ui/sound-assets.js';
import { Hud } from '../src/ui/hud.js';
import { SCAN_PAINT_MS } from '../src/ui/scan-display.js';
import { Minimap } from '../src/ui/minimap.js';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { Rng } from '../src/core/rng.js';

// Web Audio records the decoded bytes each source starts with; Chrome checks the codec in smoke testing.
const earshotNames = 'banner boss break charge clean contract dive extract flap fuse heal hiss level lose reveal stall ult warn wave whirl win wingbeat xp zone'.split(' ');
async function audioFixture(t, { missing, badCodec } = {}) {
  const files = new Map(await Promise.all(CUE_FILES.map(async path => [path, await readFile(new URL(`../${path}`, import.meta.url))])));
  let resolveLoads;
  const ready = new Promise(ok => { resolveLoads = ok; });
  const requests = [], started = [];
  t.mock.method(globalThis, 'fetch', async path => {
    requests.push(path); await ready;
    return path === missing ? new Response(null, {status:404}) : new Response(files.get(path));
  });
  const param = () => ({ setTargetAtTime(value) { this.value = value; }, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect(to) { this.output = to; }, start() { started.push(this); }, stop() {}, gain:param(), frequency:param(), Q:{} });
  class Context {
    state = 'running'; currentTime = 1; sampleRate = 48000;
    createGain = node; createDynamicsCompressor = node; createBufferSource = node; createBiquadFilter = node; createOscillator = node;
    createBuffer() { return { getChannelData: () => new Float32Array(128) }; }
    async decodeAudioData(data) {
      const bytes = Buffer.from(data); assert.equal(bytes.toString('ascii',0,4),'OggS');
      if (badCodec && bytes.equals(files.get(badCodec))) throw Error('Unsupported codec');
      return bytes;
    }
  }
  globalThis.window = { AudioContext: Context }; t.after(() => { delete globalThis.window; });
  const audio = new AudioSys(); audio.start();
  return { audio, requests, started, files, async finish() { resolveLoads(); await setImmediate(); } };
}

test('all cue names play their decoded samples without synth; only rain and street loop', async t => {
  const { audio, requests, started, files, finish } = await audioFixture(t);
  for (const name of earshotNames) assert.equal(SAMPLED_CUES[name].file, `assets/audio/earshot/${name}.ogg`);
  audio.start(); // A second user gesture must not duplicate requests or ambience.
  assert.deepEqual(requests.sort(), [...files.keys()].sort());
  audio.setAmbient(0); audio.play('scan'); assert.equal(started.length, 0, 'no synth while samples are loading');
  await finish();
  assert.equal(started.length, 2);
  for (const [name, {file}] of Object.entries(AMBIENT_LOOPS)) {
    const source = started.find(s => s.buffer.equals(files.get(file)));
    assert.ok(source.loop, name);
    if (name === 'rain') {
      const low = source.output.output, band = low.output;
      assert.equal(low.type, 'lowpass'); assert.equal(band.type, 'peaking');
      assert.equal(band.output, audio.master);
      assert.equal(low.frequency.value, 24000); assert.equal(band.gain.value, 0);
      audio.setAmbient(0, 0, 2);
      assert.ok(low.frequency.value < 1000 && band.gain.value > 0);
      audio.setAmbient(0, 1, 1);
      assert.equal(source.output.gain.value, 0.032);
      assert.equal(low.frequency.value, 24000); assert.equal(band.gain.value, 0);
    } else assert.equal(source.output.output, audio.master);
  }
  const rain = started.find(s => s.buffer.equals(files.get(AMBIENT_LOOPS.rain.file)));
  const dry = rain.output.gain.value; audio.setAmbient(1); assert.ok(rain.output.gain.value > dry);
  for (const [name, cue] of Object.entries(SAMPLED_CUES)) {
    started.length = 0;
    audio.play(name, 10);
    assert.equal(started.length, 1, name);
    assert.deepEqual(started[0].buffer, files.get(cue.file), name);
    assert.ok(!started[0].loop); assert.equal(started[0].output.output, audio.master);
    assert.equal(started[0].output.gain.value, cue.gain * (1 / 1.2));
  }
  assert.equal(audio.noiseBuf, undefined);
});

test('404 and codec failures keep their own fallback voices; other files still play', async t => {
  const { audio, started, files, finish } = await audioFixture(t, { missing:SAMPLED_CUES.open.file, badCodec:SAMPLED_CUES.item.file });
  await finish(); started.length = 0;
  audio.play('open'); audio.play('item'); audio.play('shot');
  assert.equal(started.length, 6);
  assert.equal(started[0].buffer, audio.noiseBuf); assert.ok(audio.noiseBuf);
  assert.deepEqual(started.slice(1,5).map(n => n.type), ['square','triangle','triangle','triangle']);
  assert.deepEqual(started[5].buffer, files.get(SAMPLED_CUES.shot.file));
});

const ctx = () => {
  const ops = [], record = { ops };
  for (const key of ['setTransform','clearRect','save','restore','beginPath','rect','clip','moveTo','lineTo','closePath','fill','stroke','drawImage','arc','fillRect']) record[key] = (...args) => ops.push([key,...args]);
  return record;
};

test('a real scan draws only the minimap echo under the marks; the visor stays clear with every setting', t => {
  globalThis.window = { devicePixelRatio:1 }; t.after(() => { delete globalThis.window; });
  const canvas = {clientWidth:800,clientHeight:600,width:800,height:600}, hud = Object.create(Hud.prototype);
  let blocked = false;
  Object.assign(hud,{overlay:canvas,signalEffects:true,reducedMotion:{matches:false},root:{classList:{contains:k=>blocked && k==='controlsBlocked'}},nums:[],arcs:[]});
  const map = { res:1, img:{}, marks(g){ g.ops.push(['marks']); }, drawCue(){} };
  const raid = {mode:'tutorial',time:3,links:1,player:{x:6,z:10,dead:true},summons:[],enemies:[]};
  function draw() {
    const mini=ctx(), visor=ctx(); hud.ctx=visor;
    const enabled=hud.scanEffectsOn(raid);
    Minimap.prototype.draw.call(map,mini,200,raid,100,enabled);
    hud.drawOverlay(raid,{cam:{},toScreen:()=>false},0,{ndcX:.98,ndcY:0},enabled);
    return { arcs:mini.ops.filter(op=>op[0]==='arc'), tears:visor.ops.filter(op=>op[0]==='fillRect'), mini,visor };
  }
  assert.equal(draw().arcs.length,0,'idle map has no rotating antenna'); assert.equal(draw().tears.length,0);
  let now = 0; t.mock.method(performance, 'now', () => now);
  raid.scanFx={x:10,z:13,t:SCAN_PAINT_MS / 2000};
  const fx=draw(); assert.equal(fx.arcs.length,1); assert.deepEqual(fx.arcs[0].slice(1,4),[104,103,35*(1-.5**3)]);
  assert.equal(fx.mini.ops.at(-1)[0],'marks'); assert.equal(fx.tears.length,0);
  const quiet=()=>{const f=draw();assert.equal(f.arcs.length,0);assert.equal(f.tears.length,0);};
  hud.reducedMotion.matches=true; quiet();hud.reducedMotion.matches=false;
  hud.signalEffects=false; quiet();hud.signalEffects=true;
  blocked=true; quiet();blocked=false;
  raid.mode='hub';raid.world={pois:[]};quiet();raid.mode='tutorial';
  assert.ok(SCAN_PAINT_MS >= 200 && SCAN_PAINT_MS <= 300);
  now = SCAN_PAINT_MS / 4; assert.ok(draw().arcs[0][3] > fx.arcs[0][3], 'paint progresses even during hit-stop');
  now = SCAN_PAINT_MS; quiet(); // Hit-stop cannot keep an old cosmetic frame on screen.
  raid.scanFx = { x: 10, z: 13, t: (SCAN_PAINT_MS - 1) / 1000 }; assert.equal(draw().arcs.length, 1);
  raid.scanFx.t = SCAN_PAINT_MS / 1000; quiet();
  raid.scanFx.t = 1.2; quiet();
});

test('drawing scan returns does not affect the 35 m contact boundary, links, cooldown or sim RNG', () => {
  const r = new Raid({world:generateWorld(3,{annex:true}),seed:7,mode:'sandbox'});
  Object.assign(r.player,{x:90,z:100});
  const inside = r.spawnEnemy('walker',125,100,{state:'disguised'}), outside = r.spawnEnemy('walker',125.01,100,{state:'disguised'});
  const sim = () => [inside.linkT,outside.linkT,r.player.cd.scan,...Object.values(r).filter(v=>v instanceof Rng).map(v=>v.s)];
  assert.equal(r.doScan(),true);assert.ok(inside.linkT>0 && !outside.linkT);assert.equal(r.player.cd.scan,15);
  const before = sim(), m = {res:1,img:{},marks(){},drawCue(){}};
  for (const on of [false,true,true,false]) Minimap.prototype.draw.call(m,ctx(),208,r,110,on);
  assert.deepEqual(sim(),before); assert.equal(r.doScan(),false);
});

test('a muted dive warning identifies the same camera side that the stereo voice receives', async context => {
  const { threatSound } = await import('../src/ui/threat-sound.js');
  const { audio, started, finish } = await audioFixture(context); await finish();
  audio.ctx.createStereoPanner = () => ({ pan:{value:0}, connect(to){this.output=to;} });
  audio.setVolume(0);
  const p={x:10,z:10};
  for (const [cam,right] of [[{ex:0,ez:20,tx:0,tz:0},[1,0]],[{ex:0,ez:0,tx:20,tz:0},[0,1]]]) {
    for (const sign of [-1,1]) {
      const e={name:'wingbeat',x:p.x+20*right[0]*sign,z:p.z+20*right[1]*sign};
      const cue=threatSound(e,p,cam); assert.equal(cue.label,'Shrike wingbeat');
      assert.equal(cue.pan,sign); assert.match(cue.side,sign<0?/Left/:/Right/);
      audio.ctx.currentTime++; audio.play(e.name,20,cue.pan);
      const node=started.at(-1).output.output; assert.equal(node.pan.value,sign); assert.equal(node.output.gain.value,0);
    }
  }
});

test('VL-9/10: concurrent refused presses each start a low tick; the R ready tick is softer and higher', async t => {
  const { audio, started, finish } = await audioFixture(t); await finish(); started.length = 0;
  const tones = []; const tone = audio.tone.bind(audio);
  t.mock.method(audio, 'tone', (...args) => { tones.push(args); tone(...args); });
  audio.play('skillDenied'); audio.play('skillDenied'); audio.play('skillReady');
  assert.equal(tones.length, 3); assert.equal(started.length, 3);
  const [low, repeat, ready] = tones; assert.deepEqual(low, repeat);
  assert.ok(low[0] <= 250 && ready[0] > low[0]);
  assert.ok(low[1] <= .12 && ready[1] <= .16 && ready[3] < low[3] && low[3] < .05);
  audio.setVolume(0);
  assert.ok(started.every(node => node.output.output === audio.master && node.output.output.gain.value === 0));
});
