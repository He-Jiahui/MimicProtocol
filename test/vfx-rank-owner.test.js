import test from 'node:test';
import assert from 'node:assert/strict';
import {readEdit, scores} from '../src/vfx/library.js';
import {Transport} from '../src/vfx/transport.js';
import {LiveScores} from '../src/ui/live-scores.js';

const light='walker.slash mite.pounce spitter.spit spitter.pool skitter.leap bellows.drop bellows.skim lurker.rifle'.split(' ');
const phases=['matron.transition','matron.frenzy','regent.transition','regent.gale'];
test('the confirmed family is immutable for every shipped score, including light contacts and phase three',()=>{
  for(const s of Object.values(scores)) {
    const ending={'boss.defeat':4,'elite.defeat':3,'operator.fall':4}[s.id];
    const expected=ending ?? (s.template==='A' ? {M1:1,M2:2,S:2,R:3}[s.slot] : phases.includes(s.id) ? 4 :
      ['matron','regent'].includes(s.actor) ? 3 : light.includes(s.id) ? 1 : 2);
    assert.equal(s.rank,expected,s.id);
    assert.throws(()=>readEdit(s,{...s,rank:0}),/identity mismatch: rank/);
  }
});

test('a protected middle rank excludes a new light impact in every order, but yields to the old weight above the floor',()=>{
  // Rank 3 is on its contact with zero shake; rank 2 is loaded. Rank 1 must never
  // win this three-way choice. Within the eligible two the existing +6 impact wins.
  const rows=[[scores.barrage,scores.barrage.wind],[scores['brute.wall'],scores['brute.wall'].phases.Impact[1]],
    [scores['walker.slash'],scores['walker.slash'].wind]];
  for(const first of rows) for(const second of rows.filter(r=>r!==first)) {
    const t=new Transport();
    for(const [s,f] of [first,second,rows.find(r=>r!==first && r!==second)]) t.start(s,{},s.wind,f);
    t.advance(.01/60);assert.equal(t.focus.score.id,'barrage');
  }
});

test('overflow keeps 32, evicts the oldest minimum including the arrival, and rescues only unheard claimed cues',()=>{
  const missed=[],played=[],t=new Transport((cue,a)=>missed.push([cue,a.n]));
  const high=scores.shearwake,low=scores['walker.slash'];
  const start=(s,n,claimed=true)=>t.start(s,{n,soundEvent:claimed?{t:'sfx',name:s.sound}:undefined});
  start(high,'R');start(low,'old');start(low,'second',false);
  for(let i=0;i<30;i++) start(high,i);
  assert.equal(t.casts.length,32);assert.equal(t.casts[0].anchor.n,'R');
  assert.deepEqual(missed,[[low.sound,'old']]);start(high,30);start(low,'incoming');
  assert.deepEqual(missed,[[low.sound,'old'],[low.sound,'incoming']]);
  t.advance(high.wind/60,(cue,a)=>played.push([cue,a.n]));
  start(high,31);assert.ok(!t.casts.some(c=>c.anchor.n==='R'));
  assert.equal(played.filter(([,n])=>n==='R').length,1);assert.equal(missed.length,2);
});

test('eviction before the first draw returns a pending native cue; after its drain it plays once at its original source',()=>{
  const r={player:{x:0,z:0},enemies:[],areas:[],events:[],world:{floorAt:()=>0}},l=new LiveScores();l.bind(r);
  const heard=[],audio={play:(...a)=>heard.push(a)},scene={build(){}},renderer={render(){}};
  const low=()=>{const at={x:3,z:4},e={t:'sfx',name:'slash',...at};r.events.push(e);r.onPresentation('walker.slash',at,at,null,[e]);return e;};
  const fill=()=>{for(let i=0;i<32;i++)r.onPresentation('matron.transition',r.player);};
  const e=low();assert.ok(l.claimed.has(e));fill();assert.ok(!l.claimed.has(e));
  for(const s of r.events.splice(0)) if(!l.claimed.has(s)) audio.play(s.name,Math.hypot(s.x,s.z));
  l.transport.clear();const drained=low();assert.ok(l.claimed.has(drained));r.events.length=0;
  l.draw(scene,renderer,r,{},.1/60,1,audio);fill();l.draw(scene,renderer,r,{},1,1,audio);
  assert.deepEqual(heard.filter(([name])=>name==='slash').map(r=>r.slice(0,2)),[['slash',5],['slash',5]]);
});

test('rank protection ends at exactly .05; same-rank contacts compare their original weight',()=>{
  const original=scores['brute.wall'],low=scores['walker.slash'];
  for(const [load,rank,winner] of [[.05,2,low.id],[.050001,2,original.id],[.08,1,low.id]]) {
    const s=structuredClone(original);s.rank=rank;
    s.tracks.find(ch=>ch.channel==='shake').keys[0][1]=load*7;
    const t=new Transport();t.start(s,{},s.wind,s.phases.Impact[1]-1);t.start(low,{},low.wind,low.wind-1);
    t.advance(1/60);assert.equal(t.focus.score.id,winner,`${load} at rank ${rank}`);
  }
});

test('the outcome of the matching hit can raise queue rank without granting the local M1 a lens',()=>{
  const r={player:{x:0,z:0},areas:[],enemies:[],world:{floorAt:()=>0}},live=new LiveScores(); live.bind(r);
  for(const [crit,kill,kind,id,want] of [[false,false,'walker',4,1],[true,false,'walker',4,2],
    [false,true,'walker',4,3],[false,true,'regent',4,4],[false,true,'regent',9,1]]) {
    const ev=[{t:'kill',elite:true,body:{id,kind}},{t:'hitmark',source:'Three-Strike Combo',id:4,crit,kill}];
    r.onPresentation('threeStrike',r.player,r.player,null,ev);live.transport.advance(1/60);
    assert.equal(live.transport.casts.at(-1).rank,want);assert.equal(live.transport.focus,null);
  }
});

test('a pre-rank editor draft inherits its shipped class and retains its authored keys',()=>{
  const s=scores.barrage, old=structuredClone(s);delete old.rank;
  old.tracks.find(t=>t.channel==='dust').keys[0][1]=.27;
  const migrated=readEdit(s,old);
  assert.equal(migrated.rank,s.rank);assert.deepEqual(migrated.tracks,old.tracks);
  assert.ok(!Object.hasOwn(old,'rank'));
  assert.throws(()=>readEdit(s,{...old,rank:null}),/identity mismatch: rank/);
});
