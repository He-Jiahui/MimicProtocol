import test from 'node:test';
import assert from 'node:assert/strict';
import { scores } from '../src/vfx/library.js';
import { sample } from '../src/vfx/score.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { startBoss, updateBoss, BOSS_INTRO, BOSS_TRANSITION } from '../src/sim/boss.js';
import { LiveScores } from '../src/ui/live-scores.js';

test('each encounter notch selects its own sheet from the live boss, with different recovery beats', () => {
  const world=generateWorld(192,{annex:true});
  for (const [encounter,second,third] of [['works','matron.transition','matron.frenzy'],['finial','regent.transition','regent.gale']]) {
    const raid=new Raid({world,mode:'sandbox'}), live=new LiveScores(); live.bind(raid);
    const {x,z}=raid.player;
    startBoss(raid,encounter,{x,z,hx:13,hz:13,r:13});
    updateBoss(raid,BOSS_INTRO);
    const B=raid.boss;
    B.e.hp=B.e.maxHp*.69; updateBoss(raid,1/60);
    assert.equal(B.phase,2); assert.equal(live.transport.casts.at(-1).score.id,second);
    updateBoss(raid,BOSS_TRANSITION);
    B.e.hp=B.e.maxHp*.34; updateBoss(raid,1/60);
    assert.equal(B.phase,3); assert.equal(live.transport.casts.at(-1).score.id,third);
    assert.equal(live.transport.casts.at(-1).anchor.actor,B.e);
    // Hue, body name, amplitude and phase length alone must not distinguish them.
    const beats=id=>scores[id].tracks.filter(t=>t.channel==='body'&&t.phase==='Dissipation').map(t=>t.offset-2);
    assert.deepEqual(beats(second),encounter==='works'?[0,5]:[0,17]);
    assert.deepEqual(beats(third),encounter==='works'?[0,4,11]:[0,6]);
  }
});

test('every impact radial falls continuously through release, reaching zero inside nine recovery frames', () => {
  for (const s of Object.values(scores)) {
    const [contact,release]=s.phases.Impact, peak=sample(s,contact).channels.radial;
    if (!peak) continue;
    const read=f=>sample(s,release+f).channels.radial??0;
    assert.equal(read(0),peak,s.id+' should leave the frozen peak continuously');
    assert.ok(read(1)>0&&read(1)<peak,s.id+' needs an intermediate optical exposure');
    let last=peak;
    for(let t=.5;t<=9;t+=.5){ const current=read(t); assert.ok(current<=last,s.id); last=current; }
    assert.equal(last,0,s.id+' should leave no radial at recovery +9');
  }
});
