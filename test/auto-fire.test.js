import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { Input } from '../src/ui/input.js';
import { field } from './field-touch-fixture.js';

// Use the real field listeners, input frame, skill build, height and sight rules.
// The fixed sight isolates the trigger from camera motion: east at a player-chosen depth.
function setup(t, classId = 'rifleman', mode = 'top') {
  const ui = field(t), world = generateWorld(7, { annex: true });
  world.fillRect(41,61,159,139,0);
  const raid = new Raid({ world, seed: 3, mode: 'sandbox', classId });
  const p = raid.player; p.x = 60; p.z = 100; world.place(p);
  const sight = [p.x+12,p.z,1.3,null];
  const scene = { cam: { mode, yaw: 0, pitch: .18 }, aimPoint: () => [...sight],
    toScreen(x,y,z,w,h,out) { out[0]=w/2+(x-p.x)*5; out[1]=h/2+(z-p.z)*5; return true; } };
  const input = Object.assign(Object.create(Input.prototype), { touch: ui.touch, touchMode: true, keys: new Set(),
    pressed: new Set(), sim: {}, mouse: { x: 0, y: 0 }, playerScreen: [], planCursor: {}, dyaw: 0, dpitch: 0, standardPad: () => null });
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const frame = (elapsed = 1/60) => { now += elapsed*1000; return input.build(scene, raid, Math.min(.1,elapsed)); };
  const body = (x,z = 0) => raid.spawnEnemy('dummy',p.x+x,p.z+z);
  const down = () => ui.event('pointerdown',550,170), lift = () => ui.event('pointerup',550,170);
  frame(); down();
  return { ...ui, raid, p, scene, sight, frame, body, down, lift, input, held: () => input.autoFire?.target ?? null };
}

for (const [id,range,width] of [['rifleman',46,0.9],['toxic',14,0.9],['surveyor',29,4]]) {
  test(`${id}: acquire inside the forward lane, never behind, wide or beyond range`, t => {
    const h = setup(t,id), e = h.body(7); const edge = width + (id === 'surveyor' ? 0 : e.r);
    for (const [x,z,ok] of [[7,edge+.02,false],[-5,0,false],[range+.02,0,false],[range-.02,0,true],[7,edge-.02,true]]) {
      h.lift(); h.down(); e.x=h.p.x+x; e.z=h.p.z+z; assert.equal(h.frame().m1,ok,`${x},${z}`);
    }
  });
}
for (const [id,angle] of [['blade',1.05],['seamwright',1]]) {
  test(`${id}: only the forward sector is in reach`, t => {
    const h=setup(t,id), e=h.body(3);
    for (const [a,r,ok] of [[angle+.01,3,false],[.8,3.45,false],[angle-.01,3.39,true]]) {
      e.x=h.p.x+r*Math.cos(a); e.z=h.p.z+r*Math.sin(a); assert.equal(h.frame().m1,ok);
    }
    const a=angle+.19; e.x=h.p.x+3*Math.cos(a); e.z=h.p.z+3*Math.sin(a);
    assert.equal(h.frame(.151).m1,false); assert.equal(h.held(),e);
  });
}
test('Seam Thrust extends only for its own picked, reachable approach', t => {
  const h=setup(t,'seamwright'), e=h.body(9,2); // outside the existing height-snap lane
  assert.equal(h.frame().m1,false); h.sight[3]=e;
  h.p.webT=1; assert.equal(h.frame().m1,false); h.p.webT=0;
  const free=h.raid.world.circleFree; h.raid.world.circleFree=()=>false;
  assert.equal(h.frame().m1,false); h.raid.world.circleFree=free;
  assert.equal(h.frame().m1,true); h.lift(); h.down(); e.x+=7; assert.equal(h.frame().m1,false);
});
test('Marker Grenade uses its landing footprint, radius and range, not the entire lane', t => {
  const h=setup(t,'summoner'), e=h.body(7); assert.equal(h.frame().m1,false);
  e.x=h.sight[0]; e.z+=3.01; assert.equal(h.frame().m1,false); e.z-=.02; assert.equal(h.frame().m1,true);
  h.lift(); h.down(); h.sight[0]=h.p.x+40; e.x=h.p.x+21; e.z=h.p.z; assert.equal(h.frame().m1,true);
  h.lift(); h.down(); e.x=h.p.x+22.1; assert.equal(h.frame().m1,false);
});
test('Human-looking, dead, untargetable, wrong-level, and offscreen bodies do not acquire', t => {
  const h=setup(t), e=h.body(7);
  for (const state of ['civ','flee','disguised','suspicious','patient']) { e.state=state; assert.equal(h.frame().m1,false,state); }
  e.state='boss'; e.untargetable=true; assert.equal(h.frame().m1,false); e.untargetable=false;
  e.dead=true; assert.equal(h.frame().m1,false); e.dead=false;
  h.raid.world.hasHeight=true; e.fy=4; assert.equal(h.frame().m1,false); e.fy=0;
  const project=h.scene.toScreen; h.scene.toScreen=(x,y,z,w,h,out)=>{out[0]=w+1; out[1]=h/2; return true;};
  assert.equal(h.frame().m1,false); h.scene.toScreen=()=>false; assert.equal(h.frame().m1,false);
  h.scene.toScreen=project; assert.equal(h.frame().m1,true);
});
test('A solid wall blocks acquisition; losing sight clears the bracket and allows only 150 ms of grace', t => {
  const h=setup(t), e=h.body(10); const wall=v=>h.raid.world.fillRect(64,98,66,102,v);
  wall(1); assert.equal(h.frame().m1,false); wall(0); assert.equal(h.frame().m1,true); assert.equal(h.held(),e);
  wall(1); assert.equal(h.frame(.149).m1,true); assert.equal(h.held(),null); assert.equal(h.frame(.001).m1,false);
});
test('A 250 ms frame stall cannot extend the 150 ms trigger deadline', t => {
  const h=setup(t), e=h.body(9); assert.equal(h.frame().m1,true);
  e.z+=6; assert.equal(h.frame(.25).m1,false);
});
test('A sticky bracket does not renew the trigger; a second true body can press without stealing it', t => {
  const h=setup(t), e=h.body(8); assert.equal(h.frame().m1,true); const edge=e.r+.9;
  e.z+=1.49*edge; assert.equal(h.frame(.15).m1,false); assert.equal(h.held(),e);
  const other=h.body(4); assert.equal(h.frame().m1,true); assert.equal(h.held(),e);
  e.z+=.02*edge; assert.equal(h.frame().m1,true); assert.equal(h.held(),other);
  other.x=h.p.x+46*1.09; assert.equal(h.frame(.151).m1,false); assert.equal(h.held(),other);
  other.x=h.p.x+46*1.11; h.frame(); assert.equal(h.held(),null);
});
test('Death re-acquires on the same frame, and a dead last body grants no grace', t => {
  const h=setup(t), a=h.body(4), b=h.body(8); h.frame(); assert.equal(h.held(),a);
  a.dead=true; assert.equal(h.frame().m1,true); assert.equal(h.held(),b); b.dead=true; assert.equal(h.frame().m1,false);
});
test('A new aim press cannot inherit the old finger’s grace between frames', t => {
  const h=setup(t), e=h.body(8); assert.equal(h.frame().m1,true); h.lift(); h.down(); e.z+=6; assert.equal(h.frame().m1,false);
});
for (const gate of ['lift','cancel','sheet','Use','drag','driving','channel','chain','fireLock','hub','mouse']) {
  test(`${gate} clears the automatic trigger and bracket immediately`, t => {
    const h=setup(t); h.body(7); assert.equal(h.frame().m1,true);
    ({ lift:h.lift, cancel:()=>h.event('pointercancel',550,170), sheet:()=>{h.touch.blocked=true;},
      Use:()=>h.touch.held.add('interact'),drag:()=>{h.touch.skillDrag={};},driving:()=>{h.raid.driving={yaw:0};},
      fireLock:()=>{h.raid.locks={fire:true};},hub:()=>{h.raid.mode='hub';},
      channel:()=>{h.p.channel={};},chain:()=>{h.p.chain={target:{}};},mouse:()=>{h.input.touchMode=false;} })[gate]();
    assert.equal(h.frame().m1,false); assert.equal(h.held(),null);
  });
}
test('The shoulder requires the center pick within range; auto-fire never steers the camera', t => {
  const h=setup(t,'rifleman','shoulder'), e=h.body(7); assert.equal(h.frame().m1,false);
  h.sight[3]=e; const pose=[h.scene.cam.yaw,h.scene.cam.pitch]; assert.equal(h.frame().m1,true);
  assert.deepEqual([h.scene.cam.yaw,h.scene.cam.pitch],pose); h.lift(); h.down(); e.x+=50; assert.equal(h.frame().m1,false);
});
test('A ranged shot takes flier height at its depth without changing the chosen ground point or bearing', t => {
  const h=setup(t,'rifleman'), e=h.body(6,.2); e.ay=3.5;
  const s=h.frame(); assert.equal(s.m1,true); assert.deepEqual([s.aimX,s.aimZ],h.sight.slice(0,2));
  const y=h.raid.bodyY(h.p)+1.3; assert.ok(Math.abs(y+6*h.raid.lineOfFire(h.p.x,h.p.z,y,null,s).k-h.raid.aimHeightOf(e))<1e-8);
  h.lift(); assert.equal(h.frame().aimY,h.sight[2]);
});
for (const mode of ['top','shoulder']) {
  test(`Projectile reach in ${mode} includes the climb to a flier`, t => {
    const h=setup(t,'toxic',mode), e=h.body(12); e.ay=12; h.sight[3]=e;
    assert.equal(h.frame().m1,false); assert.equal(h.held(),null);
    e.ay=4; assert.equal(h.frame().m1,true); assert.equal(h.held(),e);
  });
}
test('Melee waits until an airborne hostile descends into vertical reach', t => {
  const h=setup(t,'blade'), e=h.body(2); e.ay=4; assert.equal(h.frame().m1,false); e.ay=2; assert.equal(h.frame().m1,true);
});
test('Manual Fire still shoots into empty space with no aim finger', t => {
  const h=setup(t); h.lift(); h.event('pointerdown',780,340,2,'touch',h.action); assert.equal(h.frame().m1,true); assert.equal(h.held(),null);
});
