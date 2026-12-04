import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { scores, readEdit } from '../src/vfx/library.js';
import { curve, sample, startOf, validate } from '../src/vfx/score.js';
import { drawScore } from '../src/render/score-effects.js';
import { trimClip, copyClip, copyClipFrom, repeatClip, setKey, setKeyEasing,
  stretchClip, setEdge, makeConstant, addKey, removeKey } from '../src/vfx/score-edit.js';

const base = scores.barrage;
const packet = base.tracks.findLastIndex(t => t.channel === 'body');
function accepted({score, error}) { assert.ok(score, error); return score; }

test('two-element keys retain every V8 sample and draw argument at quarter frames', () => {
  // Computed on 9cf80858 with only the nine authorized shake cutoffs, from frame zero through the silent end frame, inclusive.
  const samples = createHash('sha256'), draws = createHash('sha256');
  let frames = 0, commands = 0;
  for (const s of Object.values(scores)) {
    assert.ok(s.tracks.every(t => t.keys.every(k => k.length === 2)), s.id);
    for (let q = 0; q <= 4*s.end; q++) {
      const state = sample(s,q/4), calls = [], scene = {by:0};
      for (const method of ['sprite','ring','glow','streak','box']) scene[method] = (...args) => calls.push([method,...args]);
      drawScore(scene, {score:s, state, anchor:{x:2,z:3,fy:.8,face:.3}});
      samples.update(JSON.stringify([s.id,q,state])+'\n');
      draws.update(JSON.stringify([s.id,q,calls])+'\n');
      frames++; commands += calls.length;
    }
  }
  assert.deepEqual([Object.keys(scores).length,frames,commands], [97,14693,74890]);
  assert.equal(samples.digest('hex'), '5ea2b472cb02ae644550d00766b144e180eb92833c7002855a2c3ea9b8878ed6');
  assert.equal(draws.digest('hex'), '731236249c54e14846a1494a935d4a0b3765139789ef04bec00ae74e7a4a2e08');
});

test('only the outgoing segment changes; the next unmarked key inherits the clip easing', () => {
  const score = structuredClone(base), tr = score.tracks[0];
  tr.keys = [[0,0,'step'],[4,1,'easeOut'],[8,0],[13,1,'step']];
  validate(score);
  for (const [age,gain] of [[0,0],[3.75,0],[4,1],[6,.125],[8,0],[10.5,.25],[13,1]]) {
    assert.equal(curve(tr,age),gain);
    if (age < tr.length) assert.equal(sample(score,age).channels.movement,gain);
  }
});

test('an explicit match to clip easing has the same sampled channel values as inheritance', () => {
  const score = structuredClone(base);
  for (const tr of score.tracks.filter(tr => tr.channel !== 'shake')) {
    for (const key of tr.keys) key.push(tr.easing);
  }
  validate(score);
  for (let q = 0; q <= 4*base.end; q++) assert.deepEqual(sample(score,q/4).channels,sample(base,q/4).channels);
});

test('step is limited to four channels; dust allows only easeOut and shake refuses every override', () => {
  const stepChannels = ['movement','decal','rumble','tailTone'];
  const seen = new Set();
  for (const tr of base.tracks) {
    if (seen.has(tr.channel)) continue;
    seen.add(tr.channel);
    const i = base.tracks.indexOf(tr);
    // A terminal key has no outgoing segment but still obeys the import grammar.
    for (const ease of ['easeIn','easeOut','step','exp','nonsense',null,undefined]) {
      const score = structuredClone(base); score.tracks[i].keys.at(-1).push(ease);
      const legal = tr.channel !== 'shake' && (ease === 'easeOut' || (ease === 'easeIn' && tr.channel !== 'dust') ||
        (ease === 'step' && stepChannels.includes(tr.channel)));
      if (legal) assert.equal(readEdit(base,score),score);
      else assert.throws(() => readEdit(base,score), /invalid key easing/);
    }
  }
  for (const ch of [...stepChannels,'shake','dust','body']) assert.ok(seen.has(ch));
  for (const key of [null,[0],[0,.43,'easeOut',0]]) {
    const score = structuredClone(base); score.tracks[packet].keys[0] = key;
    assert.throws(() => validate(score), /curve keys/);
  }
});

test('final rest measures the last active frame with its outgoing easing', () => {
  const score = structuredClone(base), tr = score.tracks.find(t => t.channel === 'tailTone');
  tr.offset += score.end - (startOf(score,tr) + tr.length);
  assert.equal(validate(score),score);
  const inherited = curve(tr,tr.length-1); assert.ok(inherited < .01);
  tr.keys.at(-1).push('step'); assert.equal(validate(score),score);
  tr.keys.at(-2).push('step'); assert.equal(curve(tr,tr.length-1),.2);
  assert.throws(() => validate(score), /final release must return to rest before cutoff/);
});

test('trim, same-score copy, cross-score copy and repeat preserve optional key easing', () => {
  const score = structuredClone(base), tr = score.tracks[packet];
  tr.keys = [[0,.43,'easeIn'],[1,.3],[2,.1,'easeOut'],[3,0,'easeIn']];
  validate(score);
  for (const edge of ['start','end']) assert.deepEqual(accepted(trimClip(score,packet,edge,2)).tracks[packet].keys,
    [[0,.43,'easeIn'],[1,.3],[2,0,'easeIn']]);
  for (const result of [copyClip(score,packet),copyClipFrom(scores['walker.slash'],score,packet,4)]) {
    const copy = accepted(result).tracks.at(-1); assert.deepEqual(copy.keys,tr.keys); assert.notEqual(copy.keys[0],tr.keys[0]);
  }
  assert.deepEqual(accepted(repeatClip(score,packet,1,4,.5)).tracks.at(-1).keys,
    [[0,.215,'easeIn'],[1,.15],[2,.05,'easeOut'],[3,0,'easeIn']]);
  tr.births = [0]; assert.match(copyClipFrom(scores['walker.slash'],score,packet,4).error,/cannot copy/);
});

test('editing a handle, stretching, making constant and reshaping edges keep easing on retained keys', () => {
  let s = accepted(setKeyEasing(base,packet,0,'easeIn'));
  s = accepted(setKeyEasing(s,packet,1,'easeOut'));
  s = accepted(addKey(s,packet,1,.3));
  s = accepted(setKey(s,packet,0,0,.8));
  s = accepted(stretchClip(s,packet,6));
  assert.deepEqual(s.tracks[packet].keys, [[0,.8,'easeIn'],[2,.3],[6,0,'easeOut']]);
  assert.deepEqual(accepted(makeConstant(s,packet)).tracks[packet].keys, [[0,.8,'easeIn'],[2,.8],[6,.8,'easeOut']]);
  const risen = accepted(setEdge(s,packet,'appear','rise',2));
  assert.deepEqual(accepted(setEdge(risen,packet,'disappear','fade',4)).tracks[packet].keys,
    [[0,0,'easeIn'],[2,1],[6,0,'easeOut']]);
  s = accepted(removeKey(s,packet,1));
  assert.match(setKeyEasing(s,packet,0,'step').error,/invalid key easing/);
  s = accepted(setKeyEasing(s,packet,0,undefined));
  assert.deepEqual(s.tracks[packet].keys, [[0,.8],[6,0,'easeOut']]);
  assert.deepEqual(base.tracks[packet].keys, [[0,.43],[3,0]]);
});
