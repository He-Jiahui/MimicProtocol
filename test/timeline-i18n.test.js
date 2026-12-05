import test from 'node:test';
import assert from 'node:assert/strict';
import { setLanguage, t } from '../src/i18n/index.js';
import { scores, readEdit } from '../src/vfx/library.js';
import { setKeyEasing, setBirths, inspectorFields } from '../src/vfx/score-edit.js';
import { timelineFeedback } from '../src/ui/timeline-feedback.js';

const score = scores.barrage;

test('Chinese timeline choices cover the shipped actors, scores and editable field options', () => {
  try {
    setLanguage('zh-CN');
    const labels = new Set(['easeIn', 'easeOut', 'exp', 'step']);
    for (const s of Object.values(scores)) {
      labels.add(s.name).add(s.actor);
      for (const [i, clip] of s.tracks.entries()) {
        labels.add(clip.phase).add(clip.channel).add(clip.trigger);
        for (const field of inspectorFields(s,i)) for (const value of field.options ?? []) labels.add(value);
      }
    }
    for (const label of labels) assert.notEqual(t(label), label, label);
  } finally { setLanguage('en'); }
});

test('timeline refusals translate the rule while preserving the score ID, field and frame limit', () => {
  const index = score.tracks.findIndex(c => c.channel === 'dust'), dust = score.tracks[index];
  const limit = dust.length - dust.life;
  const easing = setKeyEasing(score,index,0,'step').error;
  const births = setBirths(score,index,[limit+1]).error;
  let field;
  try { readEdit(score,{...score,engineOnlyField:42}); } catch (error) { field = error.message; }
  const prefix = `${score.id}: `;
  try {
    for (const [raw,source,args] of [
      [easing,'invalid key easing for {channel}',{channel:'dust'}],
      [births,'birth frames must be whole frames from 0 to {last}',{last:limit}],
      [field,'unknown score field: {field}',{field:'engineOnlyField'}],
    ]) {
      setLanguage('en');
      assert.equal(timelineFeedback(raw,score.id),raw);
      setLanguage('zh-CN');
      const localized = timelineFeedback(raw,score.id);
      assert.notEqual(localized,raw);
      assert.equal(localized,prefix+t(source,{...args,...(args.channel ? {channel:t(args.channel)} : {})}));
    }
    assert.equal(timelineFeedback('Browser storage error',score.id),'Browser storage error');
  } finally { setLanguage('en'); }
});
