import test from 'node:test';
import assert from 'node:assert/strict';
import { seekCandidates, seekTarget, clusterPoint, sentryPoint } from '../src/ui/skill-seek.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';

function setup() {
  const world=generateWorld(7,{annex:true}); world.fillRect(41,61,159,139,0);
  const raid=new Raid({world,seed:3,mode:'sandbox',classId:'toxic'}), p=raid.player;
  p.x=65; p.z=90; world.place(p); raid.enemies.length=0;
  const sight={aimX:75,aimZ:90,aimPick:0,aimLine:false};
  const scene={toScreen(x,y,z,w,h,out) { out[0]=500+(x-65)*5; out[1]=250+(z-90)*5; return true; }};
  const spawn=(x,z)=>raid.spawnEnemy('dummy',65+x,90+z);
  const list=(range=16)=>seekCandidates(raid,scene,sight,1000,500,range);
  return {raid,p,sight,scene,spawn,list};
}
for (const sign of [-1,1]) test(`sight cone includes ${sign*35} degrees, then falls back to nearest`,()=>{
  const {spawn,list}=setup(), near=spawn(0,2), a=sign*35*Math.PI/180;
  const edge=spawn(10*Math.cos(a),10*Math.sin(a));
  assert.equal(seekTarget(list(),near),near); assert.equal(seekTarget(list()),edge);
  edge.z+=sign*.001; assert.equal(seekTarget(list()),near);
});
test('within a tier use distance, then angle and id, independent of spawn order',()=>{
  const {raid,spawn,list}=setup(), aligned=spawn(10,0), b=spawn(8,3), c=spawn(8,-3);
  assert.equal(seekTarget(list()),b); raid.enemies.reverse(); assert.equal(seekTarget(list()),b);
  b.x=c.x=75; b.z=c.z=90; assert.equal(seekTarget(list()),aligned);
  b.x=c.x=65+Math.sqrt(75); b.z=c.z=95; assert.equal(seekTarget(list()),aligned);
});
test('only visible in-range threats on this level or aloft can win',()=>{
  const {raid,p,spawn,list,scene}=setup();
  for(const state of ['civ','disguised','flee','patient','suspicious']) spawn(2,0).state=state;
  spawn(17,0); const upstairs=spawn(4,0), off=spawn(6,2), wall=spawn(-5,0);
  raid.world.hasHeight=true; upstairs.fy=9; raid.world.fillRect(62,88,63,92,1);
  assert.equal(raid.seesBody(p.x,p.z,raid.bodyY(p)+1.3,wall),false);
  const project=scene.toScreen; scene.toScreen=(x,y,z,w,h,out)=>{project(x,y,z,w,h,out); if(x===off.x) out[0]=w; return true;};
  assert.equal(seekTarget(list(),wall),null); const flier=spawn(4,4); flier.ay=5;
  assert.equal(seekTarget(list()),flier);
});
test('cluster counts only eligible neighbors, at the authored radius, before tie-breaking',()=>{
  const {spawn,list}=setup(), near=spawn(2,0), mid=spawn(0,10); spawn(-4,10); spawn(4,10);
  assert.equal(clusterPoint(list(),4,near),mid);
  assert.equal(clusterPoint(list(),3.99,near),near);
});
test('shoulder centre wins; even remembered bodies must fit the circular 12% band otherwise',()=>{
  const {spawn,list,sight,scene}=setup(), a=spawn(3,0), b=spawn(4,0); sight.aimLine=true; sight.aimPick=b.id;
  let dy=120; scene.toScreen=(x,y,z,w,h,out)=>{out[0]=500; out[1]=250+(x===a.x?dy:0); return true;};
  assert.equal(seekTarget(list(),a),b); assert.equal(clusterPoint(list(),3,a),b);
  sight.aimPick=0; assert.equal(seekTarget(list(),a),a); dy=120.01; assert.equal(seekTarget(list(),a),b);
  b.dead=true; assert.equal(seekTarget(list(),a),null);
});
test('sentry placement halves distance with a 3 m minimum',()=>{
  const p={x:5,z:4,face:0}; assert.deepEqual(sentryPoint(p,{x:5,z:14}),[5,9]); assert.deepEqual(sentryPoint(p,{x:5,z:6}),[5,7]);
});
