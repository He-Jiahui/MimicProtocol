// Headless checks of the frame builder: no GPU, a stub renderer. They prove that the
// drawing code runs and emits finite instances with the right state colours; how it
// looks still needs a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, DOOR_COL, ROUTE_COL, ROUTE_STOP } from '../src/render/scene.js';
import { generateWorld, generateDistrict, reachable, INST_FLOATS, SHAPE, MAT } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { openDoor } from '../src/sim/doors.js';
import { routeTargets, setRoute, routeAhead } from '../src/sim/route.js';

const city = generateWorld(20261125);
const stub = () => ({ globals: new Float32Array(8192), post: new Float32Array(64), opts: { shadows: true, textures: true }, height: 720, texReady: true });
const input = (raid) => ({ aimX: raid.player.x, aimZ: raid.player.z - 4, aimHeld: false });
const outside = (d, k = 1.6) => ({ x: d.x + d.nx * k, z: d.z + d.nz * k });

function frame(scene, raid, dt = 1 / 60) {
  const f = scene.build(raid, input(raid), dt, 16 / 9);
  for (let s = 0; s < f.counts.length; s++) {
    const d = f.dyn[s];
    for (let i = 0; i < f.counts[s] * INST_FLOATS; i++) assert.ok(Number.isFinite(d[i]), `shape ${s} float ${i} is ${d[i]}`);
  }
  for (let i = 0; i < f.spriteCount * 12; i++) assert.ok(Number.isFinite(f.sprites[i]), `sprite float ${i}`);
  return f;
}
// Emissive boxes of a colour within r metres of a point.
function lit(f, col, x, z, r = 1.2) {
  const d = f.dyn[SHAPE.BOX];
  let n = 0;
  for (let i = 0; i < f.counts[SHAPE.BOX]; i++) {
    const o = i * INST_FLOATS;
    if (d[o + 3] !== MAT.EMISSIVE || Math.hypot(d[o] - x, d[o + 2] - z) > r) continue;
    if (Math.abs(d[o + 12] - col[0]) < 1e-6 && Math.abs(d[o + 13] - col[1]) < 1e-6 && Math.abs(d[o + 14] - col[2]) < 1e-6) n++;
  }
  return n;
}

// Draw one container on its own and return a copy of what it emitted.
function drawOne(scene, c, st, k) {
  scene.counts.fill(0); scene.ns = 0;
  scene.drawContainer(c, st, 1.5, k);
  return scene.dyn.map((d, s) => Array.from(d.subarray(0, scene.counts[s] * INST_FLOATS)));
}
const SEARCH = [0.2, 0.85, 1.0];
const hasLight = (dyn) => { const d = dyn[SHAPE.BOX]; for (let o = 0; o < d.length; o += INST_FLOATS) if (d[o + 3] === MAT.EMISSIVE && Math.abs(d[o + 12] - SEARCH[0]) < 1e-6 && Math.abs(d[o + 13] - SEARCH[1]) < 1e-6) return true; return false; };

test('scene: tins, baskets and vehicle compartments open, and a Host looks like any other', () => {
  const scene = new Scene(stub());
  for (const pick of [(c) => c.kind === 'tin' && c.indoor, (c) => c.kind === 'tin' && c.y, (c) => c.kind === 'basket', (c) => c.veh?.kind === 'van', (c) => c.veh?.kind === 'truck', (c) => c.kind === 'boot', (c) => c.kind === 'wreck' && Math.abs(c.veh.tip) > 0.5]) {
    const c = city.containers.find(pick);
    if (!c) continue;
    const shut = drawOne(scene, c, { opened: false, hostKnown: false, host: false }, 0);
    assert.ok(hasLight(shut), `${c.kind} shows its search light`);
    assert.deepEqual(drawOne(scene, c, { opened: false, hostKnown: false, host: true }, 0), shut, 'no tell until a scan');
    let last = null;
    for (const k of [0.25, 0.5, 1]) {
      const open = drawOne(scene, c, { opened: true, hostKnown: false, host: false }, k);
      for (const s of open) for (const v of s) assert.ok(Number.isFinite(v));
      assert.ok(!hasLight(open), 'an opened container is dark');
      assert.notDeepEqual(open, last, `${c.kind} moves while it opens`);
      last = open;
    }
  }
});

test('scene: every kind of door draws with its state light, in both cameras', () => {
  for (const kind of ['closed', 'locked', 'jammed', 'dead']) {
    const d = city.doors.find((k) => k.kind === kind);
    const raid = new Raid({ world: city, seed: 5, mode: 'sandbox' }), scene = new Scene(stub());
    Object.assign(raid.player, outside(d, 3));
    for (const mode of ['top', 'shoulder']) {
      scene.cam.mode = mode;
      for (let i = 0; i < 25; i++) frame(scene, raid);
      assert.ok(lit(frame(scene, raid), DOOR_COL[kind], d.x, d.z) >= 4, `${kind} door lit in ${mode} view`);
    }
    raid.keys.add(d.id);
    if (kind === 'locked') assert.ok(lit(frame(scene, raid), DOOR_COL.keyed, d.x, d.z) >= 4, 'a locked door turns amber once its key is carried');
    if (openDoor(raid, d)) {
      for (let i = 0; i < 40; i++) { raid.time += 1 / 60; frame(scene, raid); }
      assert.ok(lit(frame(scene, raid), DOOR_COL.open, d.x, d.z) >= 4, `${kind} door shows open`);
    } else assert.equal(kind, 'dead');
  }
});

// Emissive boxes of a colour, as [x, z] centres.
function litAt(f, col) {
  const d = f.dyn[SHAPE.BOX], out = [];
  for (let i = 0; i < f.counts[SHAPE.BOX]; i++) {
    const o = i * INST_FLOATS;
    if (d[o + 3] === MAT.EMISSIVE && Math.abs(d[o + 12] - col[0]) < 1e-6 && Math.abs(d[o + 13] - col[1]) < 1e-6 && Math.abs(d[o + 14] - col[2]) < 1e-6) out.push([d[o], d[o + 2]]);
  }
  return out;
}

test('scene: route chevrons run along the stretch ahead, and a bar marks where it stops', () => {
  const raid = new Raid({ world: city, seed: 5, mode: 'sandbox' }), scene = new Scene(stub()), p = raid.player;
  setRoute(raid, routeTargets(raid).find((o) => o.kind === 'extract'));
  for (const mode of ['top', 'shoulder']) {
    scene.cam.mode = mode;
    for (let i = 0; i < 25; i++) frame(scene, raid);
    const marks = litAt(frame(scene, raid), ROUTE_COL);
    assert.ok(marks.length >= 6, `${marks.length} chevron strips in ${mode} view`);
    // Strips continue through short turns; all remain on the walking line, nearby.
    for (const [x, z] of marks) {
      const near = routeAhead(raid.route.result, x, z);
      assert.ok(Math.hypot(x - near.x0, z - near.z0) < 0.6 && Math.hypot(x - p.x, z - p.z) <= 26.5);
    }
  }
  // A seen locked door in the way: the line turns amber and a bar stands in front of it.
  const d = city.doors.find((k) => {
    const a = outside(k, 4), b = outside(k, -2.5);
    if (k.kind !== 'locked' || !city.circleFree(a.x, a.z, 0.5) || !city.circleFree(b.x, b.z, 0.5)) return false;
    // A room with a second way in should produce a detour, not a stop bar.
    return !reachable(city, other => other.id !== k.id, a)[Math.floor(b.z) * city.size + Math.floor(b.x)];
  });
  assert.ok(d, 'a locked room with no second entrance');
  Object.assign(p, outside(d, 4));
  raid.doors[d.id].seen = true; raid.doorVer++;
  setRoute(raid, routeTargets(raid).find(t => t.key === `door:${d.id}`));
  assert.ok(raid.route.result.blocked, 'the route stops at the door');
  for (let i = 0; i < 5; i++) frame(scene, raid);
  assert.ok(litAt(frame(scene, raid), ROUTE_STOP).some(([x, z]) => Math.hypot(x - d.x, z - d.z) < 1.5), 'a bar in front of the door');
  setRoute(raid, null);
  const f = frame(scene, raid);
  assert.equal(litAt(f, ROUTE_STOP).length + litAt(f, ROUTE_COL).length, 0, 'nothing once dismissed');
});

test('an airborne burst stays at contact height and a brief muzzle survives a slow display frame', async () => {
  const { FX } = await import('../src/render/vfx.js');
  const raid = new Raid({ world: city, seed: 13, mode: 'sandbox' });
  const s = new Scene(stub()), {x, z} = raid.player;
  s.bindRaid(raid);
  s.handleEvents([{t:'muzzle', x:x+1, z}, {t:'explode', x:x+4, y:8, z, r:3, col:[1,.6,.2]}]);
  const sprites = (f, kind) => Array.from({length:f.spriteCount}, (_,i) => f.sprites.subarray(i*12,i*12+12)).filter(q => q[7]===kind);
  let f=frame(s,raid,.1);
  assert.ok(sprites(f,FX.jet).some(q=>Math.abs(q[0]-x-1)<1e-4));
  assert.ok(sprites(f,FX.flash).length>0 && sprites(f,FX.flash).every(q=>q[1]>=8));
  f=frame(s,raid,.1);
  assert.equal(sprites(f,FX.jet).length,0,'no stuck muzzle on the next slow frame');
  f=frame(s,new Raid({world:city,seed:19,mode:'sandbox'}));
  assert.equal(sprites(f,FX.flash).length,0,'a new raid does not inherit smoke from the last one');
});

function cards(f, kind) {
  const result = [];
  for (let o=0; o<f.spriteCount*12; o+=12) if (f.sprites[o+7]===kind) result.push(Array.from(f.sprites.subarray(o,o+12)));
  return result;
}
const near = (a,b) => assert.ok(Math.abs(a-b)<.0001, `${a} should equal ${b}`);

test('the jet uses a seeded pair of frames, while the tracer retains its actual endpoint', async () => {
  const { FX }=await import('../src/render/field-events.js');
  const raid=new Raid({world:city,seed:3,mode:'sandbox'}),s=new Scene(stub()),p=raid.player;
  s.bindRaid(raid);
  const variants=new Set();
  for(let j=0;j<8;j++) {
    s.handleEvents([{t:'muzzle',x:p.x+.9,z:p.z,y:1.3}]);
    const f=frame(s,raid,.05), jet=cards(f,FX.jet).find(q=>q[8]===0);
    assert.ok(jet && Number.isInteger(jet[9]) && jet[9]>=0 && jet[9]<8);
    variants.add(jet[9]);
    if(j) assert.ok(cards(f,FX.jet).some(q=>q[8]>.44 && q[8]<1),'preceding shot is on its cool frame');
  }
  assert.ok(variants.size>=6); assert.ok(s.fieldFx.live.length>1,'wisps persist between shots');
  s.handleEvents([{t:'tracer',x:p.x,y:2,z:p.z,x2:p.x+6,y2:3,z2:p.z-2}]);
  const trace=cards(frame(s,raid,.1),FX.tracer)[0];
  for(const [i,v] of [p.x+6,3,p.z-2].entries()) near(trace[i]+trace[8+i]*trace[11],v);
});

test('blast marks stay on the event floor; airborne smoke rises and district changes clear both mark kinds', async () => {
  const { FX }=await import('../src/render/field-events.js');
  const {setStorey}=await import('../src/sim/towers.js');
  const {districtPlan}=await import('../src/sim/districts.js');
  const core=generateDistrict(3,districtPlan(3).findIndex(d=>d.preset==='city'));
  const raid=new Raid({world:core,seed:13,mode:'sandbox'}),s=new Scene(stub());
  const tower=raid.world.towers[0], upper=setStorey(raid.world,tower,2), {x,z}=upper.anchor;
  Object.assign(raid.player,{x,z,fy:upper.y});s.bindRaid(raid);
  const blast={t:'explode',x,z,r:3,col:[1,.45,.22]};
  s.handleEvents([blast,{...blast,y:upper.y+4}]);
  let f=frame(s,raid,.1),marks=cards(f,FX.scorch);
  assert.equal(marks.length,1);near(marks[0][1],upper.y+.045);near(marks[0][3],blast.r);
  for(let i=0;i<13;i++) f=frame(s,raid,.1);
  assert.equal(cards(f,FX.fire).length,0);assert.ok(cards(f,FX.smoke).some(q=>q[1]>upper.y+4));
  s.fx.frost(x,z,1.15,[.35,.85,1]);assert.ok(cards(frame(s,raid),FX.frost).length);
  s.clearDistrictEffects();assert.equal(s.fieldFx.marks.length,0);assert.equal(s.fieldFx.live.length,0);
  for(let i=0;i<50;i++) s.handleEvents([blast]);
  assert.equal(s.fieldFx.marks.length,40);
  s.fx.frost(x,z,1.15,[.35,.85,1]);
  f=frame(s,new Raid({world:city,seed:8,mode:'sandbox'}));
  assert.equal(cards(f,FX.smoke).length+cards(f,FX.scorch).length+cards(f,FX.frost).length,0);
});

test('measured cast boundaries, slash and scan preserve authored geometry; heal and large pickups keep their cues', async () => {
  const { FX }=await import('../src/render/field-events.js'), { GO }=await import('../src/render/shaders.js');
  const { SCAN_RANGE }=await import('../src/sim/data.js');
  const raid=new Raid({world:city,seed:6,mode:'sandbox'}),s=new Scene(stub()),{x,z}=raid.player, col=[1,.35,.5];
  s.bindRaid(raid);s.handleEvents([{t:'slash',x,z,r:3.7,angle:.2,half:.8,col},{t:'heal'},
    {t:'pickup',x,z,small:true,col},{t:'pickup',x,z,col}]);
  const lane={x,z,len:11.7,hw:1.38,ux:0,uz:1};
  raid.addArea({kind:'tele',r:12.5,x,z,life:1,col});raid.addArea({kind:'tele',r:lane.len,x,z,life:1,col,lane});
  raid.doScan();raid.scanFx.t=.12;let f=frame(s,raid,.1);
  assert.equal(cards(f,FX.shimmer).length,1);
  let q=cards(f,FX.sweep)[0];near(q[3],3.7);near(q[10],.2);near(q[11],.8);
  assert.ok(cards(f,FX.stitch).length>=9 && cards(f,FX.bloom).length===1);
  assert.equal(cards(f,FX.collect).length,1);
  near(cards(f,FX.tell)[0][3],12.5);q=cards(f,4)[0];near(q[3],lane.hw);near(q[11],lane.len);
  near(cards(f,FX.scan)[0][3],SCAN_RANGE*.12/.7);
  raid.scanFx.t=.72;f=frame(s,raid);near(cards(f,FX.scan)[0][3],SCAN_RANGE);
  near(s.r.globals[GO.scan+2],SCAN_RANGE);assert.ok(s.r.globals[GO.scan+3]>0);assert.equal(cards(f,FX.shimmer).length,0);
});

test('cast ribbons classify rails, arcs, tethers and existing travel lines from their event fields',async()=>{
  const {FX,beamKind}=await import('../src/render/field-events.js');
  for(const [width,life,col,kind] of [[.22,.22,null,FX.rail],[.2,.4,null,FX.rail],[.14,.3,null,FX.arc],
    [.12,.45,null,FX.tether],[.16,.22,[.72,.53,1],FX.arc],[.10,.25,[.3,1,.4],FX.tether],[.30,.25,[1,.35,.5],FX.wake]])
    assert.equal(beamKind(width,life,col),kind);
});

test('rain has a draw count independent of sprites and respects dry rooms, quality and steady light',async()=>{
  const {GO}=await import('../src/render/shaders.js');
  const raid=new Raid({world:city,seed:8,mode:'sandbox'}),s=new Scene(stub());
  const {storm}=await import('../src/render/weather.js');
  for (;raid.time<180 && !storm(raid.time,raid.seed,{rain:1},1,false,false).env;raid.time+=.02) {}
  raid.nl=1;s.opts.rain=1.4;const f=frame(s,raid,0);
  assert.ok(Math.abs(f.rainCount-1960)<=1);assert.ok(f.spriteCount<f.rainCount);assert.ok(s.r.globals[GO.flash+3]>0);
  for(const [rain,steady,light] of [[.6,false,true],[0,false,true],[1.4,true,false]]) {
    Object.assign(s.opts,{rain,steady,tier:1});frame(s,raid,0);assert.equal(s.r.globals[GO.flash+3]>0,light);
    assert.deepEqual([...s.r.globals.slice(GO.weather,GO.weather+3)], [1,1,Math.fround(rain)]);
  }
  for(const indoors of ['annex','hub']) {
    raid.world[indoors]=true;assert.equal(frame(s,raid,0).rainCount,0);assert.equal(s.r.globals[GO.world+3],0);assert.equal(s.r.globals[GO.weather+1],0);raid.world[indoors]=false;
  }
});

test('existing fire, cloud and pool footprints persist, cool and clear independently of their smoke',async()=>{
  const {FX}=await import('../src/render/field-events.js');
  const raid=new Raid({world:city,seed:17,mode:'sandbox'}),s=new Scene(stub()),{x,z}=raid.player;
  for(const [i,kind] of ['fire','cloud','pool'].entries()) raid.addArea({kind,x:x+i*2,z,r:2+i,life:4,col:[.5,.9,.2]});
  raid.areas.forEach(a=>a.t=.6);frame(s,raid,.1);
  let f=frame(s,raid,.1);assert.equal(cards(f,FX.fire).length,1);assert.equal(cards(f,FX.smoke).length,3);
  assert.deepEqual(cards(f,FX.slick).map(q=>q[3]).sort(),[3,4]);assert.equal(cards(f,FX.scorch).length,1);
  raid.areas.length=0;frame(s,raid,.3);f=frame(s,raid,.3);
  assert.equal(cards(f,FX.smoke).length+cards(f,FX.slick).length,0);
  const [mark]=cards(f,FX.scorch);near(mark[3],2);assert.ok(mark[8]>0 && mark[8]<1);
});

test('camera: driving follows the car from either foot view, keeps look offset and restores foot look', () => {
  for (const mode of ['top', 'shoulder']) {
    const raid = new Raid({ world: city, seed: 5 }), scene = new Scene(stub()), c = scene.cam;
    const car = raid.cars[0]; Object.assign(c, { mode, blend: Number(mode === 'shoulder'), yaw: .7, pitch: .25 });
    raid.driving = car; scene.updateCamera(raid, input(raid), 1/60, 16/9);
    assert.ok(c.shoulder && c.blend === 1); assert.equal(c.yaw, Math.PI - car.yaw); assert.equal(c.mode, mode);
    c.yaw += .45; c.pitch += .1; car.yaw += .35; scene.updateCamera(raid, input(raid), 1/60, 16/9);
    assert.ok(Math.abs(c.yaw - (Math.PI - car.yaw + .45)) < 1e-8);
    raid.driving = null; scene.updateCamera(raid, input(raid), 1/60, 16/9);
    assert.deepEqual([c.mode, c.shoulder, c.yaw, c.pitch], [mode, mode === 'shoulder', .7, .25]);
  }
});
