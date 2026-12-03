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

test('every shipped score samples only local geometry, recoil and audio from warning through contact and rest', () => {
  const allowed=new Set(['animation','movement','body','orbit','trail','dust','glint','rumble','hit','tailTone','voice','shake','decal']);
  for (const s of Object.values(scores)) {
    for(const t of s.tracks) assert.ok(allowed.has(t.channel),`${s.id}: ${t.channel}`);
    for(let f=0;f<=s.end;f+=.5){
      const state=sample(s,f);assert.equal(state.visual,f,s.id);
      assert.ok(Object.keys(state.channels).every(c=>allowed.has(c)),s.id);
    }
    const impact=sample(s,s.wind);assert.ok(impact.channels.body>0,s.id);assert.equal(impact.clips.hit.cue,s.sound);
    assert.deepEqual(sample(s,s.end).channels,{},s.id);
  }
});
