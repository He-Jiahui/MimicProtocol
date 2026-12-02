import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFieldSlots, fieldPressure, nextFieldClock } from '../src/ui/field-layout.js';
import { HUD_MODES } from '../src/ui/hud-modes.js';
import { pauseBriefHTML } from '../src/ui/mode-panels.js';

const clockWorld = () => ({
  jobs: { list: [{ id: 0, name: 'Dispatch', kind: 'van', ready: true, state: 'done', waitT: 8, boardWindow: 80 }] },
  evts: { list: [{ id: 0, name: 'Drop', kind: 'drop', state: 'landed', progress: 0, life: 4 }] },
});

test('live clock yields to a followed site, expires at zero, and never reserves an idle plate', () => {
  const raid = clockWorld();
  assert.equal(nextFieldClock(raid).clock.label, 'Board');
  raid.route = { target: { kind: 'job', id: 0 } };
  assert.equal(nextFieldClock(raid).clock.label, 'Recall');
  raid.jobs.list[0].waitT = 0;
  raid.route.target = { kind: 'event', id: 0 };
  assert.equal(nextFieldClock(raid), null);
  raid.route = null;
  raid.evts.list[0].state = 'hidden';
  assert.equal(nextFieldClock(raid), null);
});

test('the active world composition trumps a field slot, including a real mode handoff', () => {
  const ids = ['questPanel', 'lessonCard', 'rangeCard', 'mapWrap', 'meterLive'];
  const els = new Map(ids.map(id => [id, { dataset: {}, hasAttribute: () => false }]));
  const doc = { getElementById: id => els.get(id) };
  const select = mode => {
    for (const [id, el] of els) el.hasAttribute = attr => attr === 'data-mode-off' && id !== 'meterLive' && !HUD_MODES[mode].show.includes(id);
    applyFieldSlots(doc, HUD_MODES[mode]);
    return Object.fromEntries([...els].map(([id, el]) => [id, el.dataset.fieldIa]));
  };
  assert.deepEqual(select('mainline'), { questPanel: 'hidden', lessonCard: 'must', rangeCard: 'hidden', mapWrap: 'must', meterLive: 'on-demand' });
  assert.equal(select('explore').questPanel, 'contextual');
  assert.equal(select('range').rangeCard, 'on-demand');
  assert.equal(els.get('rangeCard').dataset.fieldSlot, 'sheet');
});

test('opening the exploration brief retrieves the live ledger removed from the field', () => {
  const raid = { player: { level: 3, xp: 18, credits: 560 }, xpNeed: () => 30, carryValue: () => 22 };
  const html = pauseBriefHTML(HUD_MODES.explore, raid);
  assert.match(html, /Carrying 22 value/);
  assert.match(html, /Level 3 · 18\/30 XP/);
  assert.match(html, /560 Credits/);
});


test('the imminent arrival wins over floor information and reports its own clock', () => {
  const th = { zone: 1, alive: 5, target: 32, surgeIn: 1.9, nextWave: 20 };
  assert.deepEqual(fieldPressure(th, false, ['Floor 2']), { urgent: true, label: '⚠ Surge 2 s' });
  assert.equal(fieldPressure({ ...th, nextWave: .2 }, false).label, '⚠ Wave within 1 s');
  assert.deepEqual(fieldPressure({ ...th, paused: true }, false, ['Floor 2']), { urgent: false, label: 'Floor 2' });
  assert.equal(fieldPressure(th, true).urgent, false);
  assert.equal(fieldPressure({ ...th, alive: 32 }, false).urgent, false);
});
