import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILL_KITS } from '../src/sim/skill-data.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { Input } from '../src/ui/input.js';
import { field } from './field-touch-fixture.js';

// The floor projects five CSS pixels per metre. The ordinary sight points east;
// the skill finger can choose south without altering the other two thumbs.
function setup(t, classId = 'rifleman', action = 'm2') {
  const ui = field(t), world = generateWorld(7, { annex: true });
  world.fillRect(41,61,159,139,0);
  const raid = new Raid({ world, seed: 3, mode: 'sandbox', classId }), p = raid.player;
  p.x = 65; p.z = 90; world.place(p);
  const scene = { cam: { mode: 'top' }, aimPoint: () => [p.x+11,p.z,1.3,null],
    toScreen(x,y,z,w,h,out) { out[0]=w/2+(x-p.x)*5; out[1]=h/2+(z-p.z)*5; return true; } };
  const input = Object.assign(Object.create(Input.prototype), { touch: ui.touch, touchMode: true, keys: new Set(),
    pressed: new Set(), sim: {}, mouse: {}, playerScreen: [], planCursor: {}, dyaw: 0, dpitch: 0, standardPad: () => null });
  let now = 0;
  t.mock.method(performance,'now',() => now);
  const rect = {left:670,top:222,width:56,height:56,right:726,bottom:278};
  ui.action.dataset.action = action; ui.action.dataset.label = 'Skill';
  ui.action.getBoundingClientRect = () => rect;
  const cancel = { getBoundingClientRect: () => ({left:700,top:115,right:764,bottom:179,width:64,height:64}) };
  const get = ui.doc.getElementById; ui.doc.getElementById = id => id === 'skillCancel' ? cancel : get(id);
  const send = (type,x=698,y=250,time=now) => { now=time; ui.event(type,x,y,2,'touch',ui.action,now); };
  const frame = (time=now) => { now=time; return input.build(scene,raid,1/60); };
  const step = () => { const sim=frame(); raid.useSkills(1/60,sim); input.consumedStep(); };
  frame();
  return { ...ui, input, scene, raid, p, send, frame, step, down:()=>send('pointerdown'), up:()=>send('pointerup') };
}

test('all 24 compiled kit behaviors have the family of their authored slot', async () => {
  const { skillFamily } = await import('../src/ui/skill-families.js');
  const expected = { seamwright:['manual','ground','movement','self'], surveyor:['manual','self','direction','self'],
    rifleman:['manual','direction','movement','direction'], blade:['manual','pick','direction','self'],
    summoner:['manual','ground','movement','ground'], toxic:['manual','ground','movement','pick'] };
  for (const [id,slots] of Object.entries(SKILL_KITS)) assert.deepEqual(slots.map(s=>skillFamily(s.behavior)),expected[id]);
});

test('12 px still taps at 179 ms; beyond 12 px or 180 ms aims, even without a move', t => {
  const h=setup(t); h.down(); assert.equal(h.frame().m2,false);
  h.send('pointermove',710,250,179); assert.equal(h.frame().skillPreview,null);
  h.send('pointerup',710,250); assert.equal(h.frame().m2,true); h.input.consumedStep();
  h.down(); h.send('pointermove',710.1,250); assert.ok(h.frame().skillPreview); h.send('pointercancel');
  h.down(); assert.equal(h.frame(358).skillPreview,null); assert.ok(h.frame(359).skillPreview);
});

test('half throw places a cloud at half of 16 m for exactly one fixed step', t => {
  const h=setup(t,'toxic'); h.down(); h.send('pointerup',698,250+44.8,50);
  const s=h.frame(); assert.equal(s.m2,true); assert.ok(Math.abs(s.aimZ-h.p.z-8)<1e-8); assert.equal(s.aimX,h.p.x);
  h.frame(); assert.equal(s.m2,true,'render without a step retains release');
  h.input.consumedStep(); assert.equal(s.m2,false); assert.equal(s.aimZ,h.p.z); assert.equal(s.aimX,h.p.x+11);
});
for (const reason of ['Cancel','pointercancel','lostpointercapture','sheet']) test(`${reason} discards an armed skill without spending a charge`, t => {
  const h=setup(t,'seamwright'); h.down(); h.step(); assert.equal(h.p.charges,1);
  h.send('pointermove',730,150,80);
  if (reason==='sheet') h.touch.blocked=true;
  else h.send(reason==='Cancel'?'pointerup':reason,730,150,110);
  h.up(); h.step(); assert.equal(h.p.charges,1); assert.equal(h.raid.m2Down,false);
});
for (const [kit,action] of [['blade','m2'],['summoner','m2'],['summoner','ult']]) test(`${kit} ${action} sees one release edge across catch-up steps`, t => {
  const h=setup(t,kit,action); h.raid.spawnEnemy('dummy',h.p.x+3,h.p.z);
  h.down(); const s=h.frame(); assert.equal(s[action],false); h.up(); h.frame();
  assert.equal(s[action],true); h.raid.useSkills(1/60,s); h.input.consumedStep();
  assert.equal(s[action],false); h.raid.useSkills(1/60,s); assert.equal(action==='ult'?h.raid.ultDown:h.raid.m2Down,false);
});
test('a Rifleman recovery tap spends one cell and preserves the running cooldown', t => {
  const h=setup(t); h.p.cd.m2=3; h.p.cells=2; h.down(); h.step(); assert.equal(h.p.cells,2);
  h.up(); h.step(); assert.equal(h.p.cells,1); assert.equal(h.p.cd.m2,3);
});
test('an empty pick cancels without a pulse', t => {
  const h=setup(t,'toxic','ult'); h.down(); h.send('pointermove',698,308,50); assert.ok(h.frame().skillPreview);
  h.send('pointerup',698,308); assert.equal(h.frame().ult,false);
});
test('a ground tap uses the live held body; a cancelled drag cannot retain M1 grace', t => {
  const h=setup(t,'toxic'); const e=h.raid.spawnEnemy('dummy',h.p.x+5,h.p.z+0.4);
  h.event('pointerdown',550,170); assert.equal(h.frame().m1,true); h.down(); assert.equal(h.frame().m1,false);
  h.up(); const s=h.frame(); assert.deepEqual([s.m1,s.aimX,s.aimZ],[false,e.x,e.z]); h.input.consumedStep();
  h.frame(); h.down(); e.z+=10; h.send('pointercancel'); assert.equal(h.frame().m1,false);
});
test('movement dodge ignores skill bearing and preserves the moving thumb', t => {
  const h=setup(t,'rifleman','dodge'); h.touch.move.x=-1; h.down(); h.send('pointerup',698,312,45);
  const s=h.frame(); assert.equal(s.dodge,true); assert.equal(h.raid.dodgeDir(s)[0],-1); assert.ok(h.raid.dodgeDir(s)[1]===0); assert.equal(s.aimX,h.p.x+11);
});

test('quick-cast remembers whether the aim finger was down at skill release', t => {
  const h=setup(t,'toxic'), e=h.raid.spawnEnemy('dummy',h.p.x+5,h.p.z+.3);
  h.event('pointerdown',550,170); h.frame(); h.down(); h.up(); h.event('pointerup',550,170);
  const s=h.frame(); assert.deepEqual([s.aimX,s.aimZ],[e.x,e.z]); h.input.consumedStep(); h.step();
  h.event('pointerdown',550,170); h.frame(); h.down(); h.event('pointerup',550,170); h.up();
  assert.equal(h.frame().aimX,h.p.x+16,'aim finger lifted first: full reach');
});
test('Barrage opens on the released bearing, then steers with the ordinary sight', t => {
  const h=setup(t,'rifleman','ult'), east=h.raid.spawnEnemy('dummy',h.p.x+8,h.p.z), south=h.raid.spawnEnemy('dummy',h.p.x,h.p.z+8);
  const picks=[]; t.mock.method(h.raid,'fireBullet',(x,z,dx,dz,opts)=>{if(opts.source==='Suppressive Barrage') picks.push(opts.at?.id);});
  h.down(); h.send('pointerup',698,312,45); const s=h.frame(); h.raid.step(1/60,s); h.input.consumedStep();
  assert.deepEqual(picks,[],'channel still opens before its first round');
  for(let i=0;i<15;i++) h.raid.step(1/60,h.frame());
  assert.equal(picks[0],south.id); assert.ok(picks.length>=2 && picks.slice(1).every(id=>id===east.id));
});
test('the line only lights for a hostile its piercing shot can reach', t => {
  const h=setup(t), e=h.raid.spawnEnemy('dummy',h.p.x+7,h.p.z); h.down(); h.send('pointermove',752,250,15);
  assert.equal(h.frame().skillPreview.lit,true); e.ay=10; assert.equal(h.frame().skillPreview.lit,false);
  delete e.ay; const civ=h.raid.spawnEnemy('dummy',h.p.x+3,h.p.z); civ.state='disguised'; assert.equal(h.frame().skillPreview.lit,false);
});
test('consecutive same-slot taps retain distinct edges even between render frames', t => {
  const h=setup(t); h.p.cells=2; h.down(); h.up(); h.down(); h.up();
  h.step(); h.step(); h.step(); assert.equal(h.p.cells,1); assert.equal(h.p.cellShots,1);
});

test('a directional quick tap preserves the sight elevation at full reach', t => {
  const h=setup(t); h.scene.aimPoint=()=>[h.p.x+10,h.p.z,h.raid.bodyY(h.p)+6.3,null];
  h.down(); h.up(); const s=h.frame(), chest=h.raid.bodyY(h.p)+1.3;
  assert.ok(Math.abs((s.aimY-chest)/(s.aimX-h.p.x)-.5)<1e-9);
});
