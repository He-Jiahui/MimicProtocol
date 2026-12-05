import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILL_KITS } from '../src/sim/skill-data.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { Input } from '../src/ui/input.js';
import { Scene } from '../src/render/scene.js';
import { compileSkills } from '../src/sim/skill-build.js';
import { PAD, PAD_PLAY } from '../src/ui/pad.js';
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
  const expected = { seamwright:['manual','ground','movement','self'], surveyor:['manual','self','movement','self'],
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

for (const age of [600,601]) test(`aim lift to skill press at ${age} ms selects the expected host`, t => {
  const h=setup(t,'toxic','ult'), held=h.raid.spawnEnemy('dummy',h.p.x+7,h.p.z);
  h.event('pointerdown',550,170); assert.equal(h.frame().m1,true);
  h.event('pointerup',550,170,1,'touch',h.layer,10); const near=h.raid.spawnEnemy('dummy',h.p.x+3,h.p.z);
  h.frame(20); h.send('pointerdown',698,250,10+age); h.send('pointerup',698,250,110+age);
  const s=h.frame(300+age); assert.equal(s.m1,false); assert.equal(s.aimPick,(age===600?held:near).id);
  h.raid.useSkills(1/60,s); assert.ok((age===600?held:near).st.plagueT>0);
});
for (const shoulder of [false,true]) test(`seek leaves the camera and player sight unchanged (shoulder=${shoulder})`, t=>{
  const h=setup(t,'toxic','ult'), body=h.raid.spawnEnemy('dummy',h.p.x,h.p.z+5);
  Object.assign(h.scene.cam,{mode:shoulder?'shoulder':'top',yaw:.8,pitch:.18});
  const renderer=new Scene({}), camera=s=>{ renderer.updateCamera(h.raid,s,0,2); return [renderer.cam.tx,renderer.cam.tz,h.scene.cam.yaw,h.scene.cam.pitch]; };
  const aim=s=>[s.aimX,s.aimZ,s.aimY,s.aimPick], s=h.frame(), ordinary=aim(s), view=camera(s), bearing={...h.touch.direction};
  h.down(); h.up(); h.frame(); assert.equal(s.aimPick,body.id); assert.deepEqual(camera(s),view);
  assert.deepEqual(h.touch.direction,bearing); h.input.consumedStep(); assert.deepEqual(aim(s),ordinary);
});
test('a render-only seek is revalidated before the consuming step',t=>{
  const h=setup(t,'toxic','ult'), first=h.raid.spawnEnemy('dummy',h.p.x+3,h.p.z), replacement=h.raid.spawnEnemy('dummy',h.p.x,h.p.z-4);
  h.down(); h.up(); assert.equal(h.frame().aimPick,first.id); first.state='disguised'; assert.equal(h.frame().aimPick,replacement.id);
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

// Ordinary sight is east. Read the launched burst after the real player step so
// a good-looking input that the kit ignores cannot satisfy the direction check.
function expectDash(h, x, z, time) {
  const s=h.frame(time); assert.equal(s.dodge,true);
  h.raid.step(1/60,s);
  const d=h.p.dash; assert.ok(d, 'the kit launched');
  const speed=Math.hypot(d.vx,d.vz);
  assert.ok(Math.abs(d.vx/speed-x)<1e-6 && Math.abs(d.vz/speed-z)<1e-6, `burst (${d.vx}, ${d.vz})`);
  h.input.consumedStep(); assert.equal(s.dodge,false);
}
function moveThumb(h) {
  h.event('pointerdown',150,200,1);
  h.event('pointermove',150,260,1);
}
for (const kit of ['seamwright','rifleman','summoner','toxic','surveyor']) test(`${kit}: press launches once, crossing Cancel and lifting cannot recast`, t => {
  const h=setup(t,kit,'dodge'); moveThumb(h); h.down();
  assert.ok(!h.touch.skillDrag); assert.equal(h.frame().skillDodgeDir,undefined);
  expectDash(h,0,1); h.send('pointermove',730,150,250);
  assert.equal(h.frame().skillPreview,null); assert.equal(h.frame().dodge,false);
  h.send('pointerup',730,150); assert.equal(h.frame().dodge,false);
});
for (const strength of [.11,.12]) test(`movement dodge samples stick ${strength} on press, even across render-only frames`, t => {
  const h=setup(t,'rifleman','dodge'); h.touch.move.y=strength; h.down();
  h.touch.move.y=-.8; h.frame(); h.frame(225);
  expectDash(h,strength===.11?1:0,strength===.11?0:1); assert.equal(h.input.sim.mz,-.8);
});
for (const kit of ['rifleman','blade']) for (const age of [200,201]) test(`${kit}: stick memory at ${age} ms uses the cast event clock`, t => {
  const h=setup(t,kit,'dodge'); moveThumb(h); h.event('pointerup',150,260,1,'touch',h.layer,10);
  h.send('pointerdown',698,250,kit==='blade'?210:10+age); if (kit==='blade') h.send('pointerup',698,250,10+age);
  expectDash(h,age===200?0:1,age===200?1:0,380); assert.ok(h.input.sim.mz===0);
});
test('Backsight reverses the sight even with a perpendicular movement stick', t => {
  const h=setup(t,'surveyor','dodge'); h.raid.skillBuild=compileSkills('surveyor',{tree:{secondIndex:1,wideBreak:1,backsight:1}});
  moveThumb(h); h.down(); expectDash(h,-1,0);
});
test('Lunge: 179 ms and 12 px still taps; the live stick beats the target for one step with a steady camera', t => {
  const h=setup(t,'blade','dodge'); h.raid.spawnEnemy('dummy',h.p.x-3,h.p.z); moveThumb(h);
  const renderer=new Scene({}), view=s=>{ renderer.updateCamera(h.raid,s,0,2); const c=renderer.cam; return [c.tx,c.tz,c.yaw,c.pitch]; };
  const s=h.frame(), ordinary=view(s), sight=[s.aimX,s.aimZ,s.aimY,s.aimPick], bearing={...h.touch.direction};
  h.down(); assert.equal(h.frame().dodge,false); h.send('pointerup',710,250,179);
  h.event('pointermove',90,200,1); h.frame();
  assert.deepEqual([s.aimX,s.aimZ],[h.p.x,h.p.z+6]); assert.deepEqual(view(s),ordinary); assert.deepEqual(h.touch.direction,bearing);
  expectDash(h,0,1); assert.deepEqual([s.aimX,s.aimZ,s.aimY,s.aimPick],sight);
});
for (const [range, eligible] of [[7.4,true],[7.401,true],[3,false]]) test(`Lunge target at ${range} m, eligible=${eligible}`, t => {
  const h=setup(t,'blade','dodge'), e=h.raid.spawnEnemy('dummy',h.p.x,h.p.z-range);
  if (!eligible) e.state='disguised'; h.down(); h.up();
  const seek=eligible && range<=7.4; expectDash(h,seek?0:1,seek?-1:0);
});
test('Lunge drag stays manual, Cancel still discards it, and Cross Step keeps its own move fallback', t => {
  const h=setup(t,'blade','dodge'); moveThumb(h); h.raid.spawnEnemy('dummy',h.p.x-3,h.p.z);
  h.down(); h.send('pointerup',730,150,20); assert.equal(h.frame().dodge,false);
  h.down(); h.send('pointerup',698,190,30); expectDash(h,0,-1);
  h.p.dash=null; h.p.cd.s=0; h.step(); h.event('pointerup',150,260,1,'touch',h.layer,35);
  h.raid.skillBuild=compileSkills('blade',{tree:{longCombo:1,catchEdge:1,reach:1,crossStep:1}}); h.frame(40); h.down(); h.up(); expectDash(h,1,0,40);
});
for (const device of ['keyboard/mouse','standard pad']) test(`${device}: complete desktop dodge input matches the launch revision`, t => {
  const h=setup(t,'blade','dodge'), i=h.input; i.touchMode=false;
  const pad=device==='standard pad';
  if (pad) {
    i.standardPad=()=>({axes:[-.75,0,0,0],buttons:Array.from({length:8},(_,j)=>({pressed:j===PAD.RB || j===PAD.RT}))});
    i.setPadKeys(i.pollPad(1/60),PAD_PLAY);
  } else { i.keys=new Set(['ShiftLeft','KeyA']); i.mouse.l=true; }
  const move=pad?-.75:-1;
  const ordinary={aimHeld:false,throttle:0,steer:move,mx:move,mz:-0,vp:undefined,aimX:h.p.x+11,aimZ:h.p.z,
    aimY:1.3,aimLine:false,aimPick:0,m1:true,m2:false,dodge:true,ult:false,scan:false,interact:false,quick1:false,
    interactPressed:false,skillPreview:null};
  assert.deepEqual(h.frame(),ordinary); i.consumedStep(); assert.deepEqual(i.sim,ordinary);
});

test('a second movement press reaches its own step; a cooldown refusal does not retry on lift', t => {
  const h=setup(t,'rifleman','dodge'); h.down(); expectDash(h,1,0); h.up();
  h.down(); const s=h.frame(); assert.equal(s.dodge,true); h.raid.step(1/60,s); h.input.consumedStep();
  h.p.dash=null; h.p.cd.s=0; h.up(); assert.equal(h.frame().dodge,false);
  h.raid.step(1/60,s); assert.equal(h.p.dash,null);
});
test('losing capture cannot create stick memory; a modal discards a pending press', t => {
  const h=setup(t,'rifleman','dodge'); moveThumb(h); h.event('pointercancel',150,260,1);
  h.down(); h.touch.blocked=true; h.touch.blocked=false; assert.equal(h.frame().dodge,false);
  h.down(); expectDash(h,1,0);
});

for (const kit of ['rifleman','blade']) for (const refusal of ['cooldown','lock']) test(`${kit}: ${refusal} leaves ordinary walk and sight intact`, t => {
  const h=setup(t,kit,'dodge'); moveThumb(h); h.event('pointerup',150,260,1,'touch',h.layer,10);
  if (refusal==='lock') h.raid.locks={dodge:true}; else h.p.cd.s=2;
  const pos=[h.p.x,h.p.z], ordinary=h.frame(20), sight=[ordinary.aimX,ordinary.aimZ,ordinary.aimY,ordinary.aimPick];
  h.down(); if (kit==='blade') h.up(); const s=h.frame(); stepRaid(h.raid,1/60,s);
  assert.deepEqual([h.p.x,h.p.z],pos); assert.ok(!h.p.dash); assert.equal(h.p.face,0);
  assert.deepEqual([s.aimX,s.aimZ,s.aimY,s.aimPick],sight); h.input.consumedStep();
});
test('a cooldown that expires on the cast step still uses the chosen dodge direction', t => {
  const h=setup(t,'rifleman','dodge'); moveThumb(h); h.event('pointerup',150,260,1,'touch',h.layer,10);
  h.p.cd.s=1/60; h.frame(20); h.down(); expectDash(h,0,1);
});

test('empty quick pick labels the pressed button for 400 ms only after the step', t=>{
  const h=setup(t,'toxic','ult'), refused=()=>h.action.classList.contains('refused');
  h.down(); h.up(); assert.equal(h.frame(100).ult,false); assert.equal(refused(),false);
  h.input.consumedStep(); assert.equal(refused(),true); h.frame(499); assert.equal(refused(),true);
  h.frame(500); assert.equal(refused(),false); h.p.cd.r=2; h.down(); h.up(); h.step(); h.step(); assert.equal(refused(),false);
});
for (const [kit,slot] of [['toxic','m2'],['seamwright','m2'],['summoner','ult'],['summoner','m2']]) test(`${kit} ${slot} shows the selected cluster and paid footprint for 300 ms`,t=>{
  const h=setup(t,kit,slot); h.p.radio=80; const near=h.raid.spawnEnemy('dummy',h.p.x+2,h.p.z);
  const mid=h.raid.spawnEnemy('dummy',h.p.x,h.p.z-(slot==='ult'?10:6)); h.raid.spawnEnemy('dummy',mid.x,mid.z+.5); h.raid.spawnEnemy('dummy',mid.x,mid.z-.5);
  h.down(); h.up(); const s=h.frame(50); assert.ok(s[slot]); assert.notEqual(s.aimX,near.x);
  const x=s.aimX,z=s.aimZ; assert.ok(Math.abs(z-h.p.z)>=(kit==='summoner' && slot==='m2'?3:5));
  assert.ok(!s.seekCue); stepRaid(h.raid,1/60,s); h.input.consumedStep();
  assert.ok(s.seekCue.target!==near); assert.equal(s.seekCue.shape.x,x); assert.equal(s.seekCue.shape.z,z);
  if (kit==='summoner' && slot==='m2') assert.ok(h.raid.summons.some(e=>e.x===x && e.z===z));
  h.frame(349); assert.ok(s.seekCue); h.frame(350); assert.ok(!s.seekCue);
});
test('a refused site cannot show a paid placement or an empty-pick label', t=>{
  const h=setup(t,'summoner'); h.p.reserve=0; h.raid.spawnEnemy('dummy',h.p.x,h.p.z-9);
  h.down(); h.up(); h.step(); assert.ok(!h.input.sim.seekCue); assert.ok(!h.action.classList.contains('refused'));
});
test('a Piercing Line quick tap hits a flier off the ordinary bearing',t=>{
  const h=setup(t), e=h.raid.spawnEnemy('dummy',h.p.x,h.p.z-7); e.ay=4; const hp=e.hp;
  h.down(); h.up(); const s=h.frame(); assert.equal(s.aimY,h.raid.aimHeightOf(e));
  stepRaid(h.raid,1/60,s); assert.ok(e.hp<hp); h.input.consumedStep(); assert.equal(s.aimY,1.3);
});
test('quick Barrage opens towards a group even when a lone body is nearer',t=>{
  const h=setup(t,'rifleman','ult'); h.raid.spawnEnemy('dummy',h.p.x+2,h.p.z);
  const group=[-1,0,1].map(x=>h.raid.spawnEnemy('dummy',h.p.x+x,h.p.z+8));
  h.down(); h.up(); const s=h.frame(); stepRaid(h.raid,1/60,s); h.input.consumedStep();
  assert.ok(group.includes(s.seekCue.target)); assert.ok(Math.abs(h.p.channel.launchBearing-Math.PI/2)<.15);
});

for (const [height,inRange] of [[13,true],[14,false]]) test(`Piercing Line tests the 42 m beam along its slope (flier base ${height} m)`,t=>{
  const h=setup(t), flier=h.raid.spawnEnemy('dummy',h.p.x+40,h.p.z); flier.ay=height;
  const alt=h.raid.spawnEnemy('dummy',h.p.x,h.p.z+6), first=inRange?flier:alt, other=inRange?alt:flier;
  const hp=first.hp, untouched=other.hp; h.down(); h.up(); const s=h.frame();
  assert.deepEqual([s.aimX,s.aimZ],[first.x,first.z]); stepRaid(h.raid,1/60,s);
  assert.ok(first.hp<hp); assert.equal(other.hp,untouched); h.input.consumedStep();
});
test('Plague Burst skips a point where the raid would infect a stacked wrong-floor host',t=>{
  const h=setup(t,'toxic','ult'), spawn=(x,z)=>h.raid.spawnEnemy('dummy',h.p.x+x,h.p.z+z);
  h.raid.world.hasHeight=true; const wrong=spawn(7,0), same=spawn(7,0), alt=spawn(0,8); wrong.fy=9;
  h.down(); h.up(); const s=h.frame(); assert.equal(s.aimPick,alt.id); stepRaid(h.raid,1/60,s);
  assert.ok(alt.st.plagueT>0); assert.ok(!same.st.plagueT && !wrong.st.plagueT); h.input.consumedStep();
});

for (const refusal of ['cooldown','lock','paid cell','expires now']) test(`a Rifleman tap shares its bearing only on a usable step: ${refusal}`, t=>{
  const h=setup(t); h.raid.spawnEnemy('dummy',h.p.x,h.p.z+8); h.touch.held.add('m1');
  h.p.cd.m2=refusal==='expires now'?1/60:refusal==='lock'?0:2; h.p.cells=refusal==='paid cell'?1:0;
  if (refusal==='lock') h.raid.locks={m2:true};
  const accepted=refusal==='paid cell'||refusal==='expires now', rounds=[];
  t.mock.method(h.raid,'fireBullet',(x,z,dx,dz)=>rounds.push([dx,dz]));
  h.down(); h.up(); const s=h.frame(); assert.equal(s.m2,true); stepRaid(h.raid,1/60,s);
  assert.equal(h.raid.events.some(e=>e.t==='skill' && e.slot==='m2'),accepted);
  assert.equal(rounds.length,1); assert.ok(rounds[0][accepted?1:0]>.99); h.input.consumedStep();
});
