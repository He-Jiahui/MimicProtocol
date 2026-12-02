import test from 'node:test';
import assert from 'node:assert/strict';
import * as panel from '../src/ui/mode-panels.js';
import * as layout from '../src/ui/field-layout.js';
import { HUD_MODES } from '../src/ui/hud-modes.js';
import { MAINLINE_BEATS, STAGES } from '../src/sim/mainline-track.js';
import { JOB } from '../src/sim/jobs.js';
import { siteTimers } from '../src/ui/site-timers.js';

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const lesson = (index = 1) => ({ mainline: { beat: MAINLINE_BEATS[index], index, gating: true,
  step: 'lesson', S: STAGES[0], lesson: {state: 'known'}, rec: {}, t: 0 },
  player: { level: 1, xp: 0 }, xpNeed: () => 10 });

test('the field identifies the current decision; the full action, payoff and progress live in Pause', () => {
  const r = lesson();
  const field = text(panel.fieldLessonHTML(r));
  assert.match(field, /Use · Swarm Siren/);
  assert.doesNotMatch(field, /You earn|Other events|Spot another|Traffic returns/);
  assert.match(text(panel.pauseBriefHTML(HUD_MODES.mainline, r)), /Sound it, then stay within 30 m through three waves\. You earn:/);
  r.mainline.lesson.state = 'active';
  assert.match(text(panel.fieldLessonHTML(r)), /Hold · 30 m/);
  r.mainline.gating = false;
  assert.equal(panel.fieldLessonHTML(r), '');
});

test('a compact lesson does not leak unannounced recognition or ask for a nonexistent crate', () => {
  const r = lesson(0); r.mainline.lesson = null; r.zone = 0;
  assert.match(text(panel.fieldLessonHTML(r)), /LEAVE · Shelter/);
  r.zone = 1; assert.match(text(panel.fieldLessonHTML(r)), /Wait · Supply Drop/);
  r.mainline.step = 'recognize';
  assert.match(text(panel.fieldLessonHTML(r)), /Spot another/);
  r.mainline.S = STAGES[2];
  assert.doesNotMatch(text(panel.fieldLessonHTML(r)), /Spot another/);
  assert.doesNotMatch(text(panel.pauseBriefHTML(HUD_MODES.mainline, r)), /Spot another/);
  r.mainline.S = STAGES[0]; r.mainline.rec = null;
  assert.doesNotMatch(text(panel.fieldLessonHTML(r)), /Spot another/);
});

test('local interaction work and a routed escort never steal the off-route deadline slot', () => {
  const escort = { id: 0, name: 'Patients', kind: 'escort', state: 'active', t: JOB.ESCORT_TIME - 4 };
  const drop = { id: 0, name: 'Drop', kind: 'drop', state: 'landed', progress: 0, life: 200 };
  const raid = { jobs: { list: [escort] }, evts: { list: [drop] }, interactRef: drop, interactT: 1, interactNeed: 2 };
  assert.equal(siteTimers(raid, 'event', 0)[0].label, 'Wait', 'still available for that local interaction');
  assert.equal(layout.nextFieldClock(raid).clock.label, 'Escort');
  raid.route = {target: {kind: 'jobshelter', id: 0}};
  assert.equal(siteTimers(raid, 'jobshelter', 0)[0].label, 'Escort');
  assert.equal(layout.nextFieldClock(raid).clock.label, 'Recall');
});

test('the burst deadline has one field owner and disappears beyond the one-way crossing', () => {
  const target = { kind: 'comm', id: 1, key: 'comm:1:0' };
  const raid = { districtStep: 0, comms: {active: { id: 1, steps: [target], step: 0, district: 0, left: 5, duration: 75 }} };
  assert.equal(layout.fieldBurstClocks(raid)[0].seconds, 5);
  raid.route = {target};
  assert.deepEqual(layout.fieldBurstClocks(raid), [], 'the route itself shows the clock');
  raid.route = null; raid.districtStep = 1;
  assert.deepEqual(layout.fieldBurstClocks(raid), []);
  assert.equal(siteTimers(raid, 'comm', 1)[0].seconds, 5, 'the channel still reserves its original airtime');
});
