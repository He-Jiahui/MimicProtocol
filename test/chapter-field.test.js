import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCardHTML, pauseBriefHTML } from '../src/ui/mode-panels.js';
import { questSummary } from '../src/ui/map-quests.js';
import { HUD_MODES } from '../src/ui/hud-modes.js';
import { STREET_COPY } from '../src/sim/chapter-streets.js';
import { message } from '../src/i18n/index.js';

test('the field names the decision; pause and map keep both carrier prices without an XP promise', () => {
  const raid = {chapter:{ctx:{step:2,facts:{}},frame:{line:message(STREET_COPY.choose)}}};
  assert.match(lessonCardHTML(raid), /Choose a carrier/);
  assert.doesNotMatch(lessonCardHTML(raid), /shorter deadline/);
  for (const html of [pauseBriefHTML(HUD_MODES.mainline,raid), questSummary(raid).html]) {
    assert.match(html,/15 extra seconds, two scouts/); assert.match(html,/no scouts, stairs/); assert.doesNotMatch(html,/XP/);
  }
});

test('compact supply receipt distinguishes the time left to claim from time until replacement', () => {
  const chapter={ctx:{step:5,facts:{dropWindow:{retry:0}}},frame:{line:message(STREET_COPY.race,{s:9})}};
  assert.match(lessonCardHTML({chapter}), /Beat the intercept · 9 s/);
  chapter.ctx.facts.dropWindow.retry=4; chapter.frame.line=message(STREET_COPY.lost,{s:4});
  assert.match(lessonCardHTML({chapter}), /Replacement in 4 s/);
  chapter.ctx.step=10;chapter.frame.line=''; assert.match(lessonCardHTML({chapter}), /Return to stronghold/);
});
