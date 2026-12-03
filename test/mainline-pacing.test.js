// Mainline pacing (t367u): beats go from shallow to deep, teaching thickens only as the operator
// shows they recognise a lesson, and every flow prompt says what to do next in plain words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { completeEventInteract, eventInteract, LESSON, LESSON_STEPPED, EVENT } from '../src/sim/events.js';
import { MAINLINE, NOTE_KINDS } from '../src/sim/mainline.js';
import {
  MAINLINE_BEATS, STAGES, teachStage, advanceMainline, noteRecognized, noteMet, setDeployMode, acknowledgeMainline,
  mainlineDebrief, stageNote, cleanMainline, deployMode,
} from '../src/sim/mainline-track.js';
import { chooseChapterMode } from '../src/sim/chapter-track.js';
import { newProfile, applyRaidResult, loadProfile, saveProfile } from '../src/sim/profile.js';
import { lessonCardHTML } from '../src/ui/mode-panels.js';
import { questSummary } from '../src/ui/map-quests.js';
import { t } from '../src/i18n/index.js';

const el = { innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document ??= { getElementById: () => el, querySelectorAll: () => [] };
const { elevatorBody } = await import('../src/ui/elevator.js');

const district = generateDistrict(1, 0);
const at = (r, q) => Object.assign(r.player, { x: q.x, z: q.z });
const said = (r) => r.events.filter((e) => e.t === 'relay').map((e) => t(e.text));
const briefedProfile = () => { const p = newProfile(); p.tutorial.done = true; p.tutorial.districtBriefed = true; return p; };
const liftText = (p) => elevatorBody({ profile: p, liftTab: 'summary' }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// Pay a siren lesson out at once, choice taken.
function paySiren(r) {
  const e = r.mainline.lesson;
  at(r, e); completeEventInteract(r, { ev: e }); stepRaid(r, 1 / 60);
  for (const x of r.enemies) if (x.group === e.g) x.dead = true;
  Object.assign(e, { wave: 3 }); r.groups[e.g].alive = 0; stepRaid(r, 1 / 60); r.pickChoice(0); stepRaid(r, 1 / 60);
  assert.equal(r.mainline.step, 'recognize');
}

test('beats run shallow to deep: each asks as much or more, and lesson loads sit below the ordinary terms', () => {
  for (let i = 1; i < MAINLINE_BEATS.length; i++) {
    const a = MAINLINE_BEATS[i - 1], b = MAINLINE_BEATS[i];
    assert.ok(b.decisions >= a.decisions && b.cost > a.cost, `${b.id} is no simpler than ${a.id}`);
    assert.ok(b.builds, `${b.id} says how it builds on ${a.id}`);
  }
  assert.ok(LESSON.DROP_WAVE < LESSON_STEPPED.DROP_WAVE && LESSON_STEPPED.DROP_WAVE < 4);
  assert.ok(LESSON.STATIC_PRESS < LESSON_STEPPED.STATIC_PRESS && LESSON_STEPPED.STATIC_PRESS < EVENT.STATIC_PRESS);
  assert.ok(LESSON.STATIC_BURST < LESSON_STEPPED.STATIC_BURST && LESSON_STEPPED.STATIC_BURST < EVENT.STATIC_BURST);
  LESSON.SIREN_WAVES.forEach((n, i) => assert.ok(n < LESSON_STEPPED.SIREN_WAVES[i] && LESSON_STEPPED.SIREN_WAVES[i] < EVENT.SIREN_WAVES[i]));
  // Help fades stage by stage: the second-device mention, then the pointer, then the light tuning.
  assert.deepEqual(STAGES.map((s) => [s.mention, s.hint !== null, s.stepped, s.builds]),
    [[true, true, false, false], [true, true, false, true], [false, false, true, true]]);
  assert.ok(STAGES[0].hint < STAGES[1].hint && STAGES[1].hint < MAINLINE.RECOGNIZE);
});

test('teaching thickens only as the operator proves recognition', () => {
  const p = briefedProfile();
  assert.equal(teachStage(p), 0, 'the first mainline beat is always guided');
  assert.match(t(stageNote(p)), /^Guided/);
  // Taught but never recognised: the next lesson stays guided, all the way down the line.
  const missed = briefedProfile();
  for (const b of MAINLINE_BEATS.slice(0, 3)) { advanceMainline(missed, b.id); assert.equal(teachStage(missed), 0); }
  // Recognised: one step per lesson, capped at the last stage.
  advanceMainline(p, 'drop'); assert.equal(noteRecognized(p, 'drop'), true); assert.equal(noteRecognized(p, 'drop'), false);
  assert.equal(teachStage(p), 1); assert.match(t(stageNote(p)), /Builds on the Supply Drop/);
  assert.equal(noteRecognized(p, 'static'), false, 'a beat not yet taught cannot be recognised');
  advanceMainline(p, 'siren'); noteRecognized(p, 'siren');
  assert.equal(teachStage(p), 2); assert.match(t(stageNote(p)), /Builds on the Swarm Siren, closer to full terms/);
  advanceMainline(p, 'static'); noteRecognized(p, 'static'); assert.equal(teachStage(p), 2);
  // A raid result also records recognition, once, after the beat it belongs to.
  const q = briefedProfile(), r = new Raid({ world: district, mainline: 'drop', deployId: 'd-pace' });
  Object.assign(r.mainline, { taught: true, recognized: true }); r.finish('dead');
  applyRaidResult(q, r.result); assert.deepEqual(q.mainline.proven, ['drop']); assert.equal(teachStage(q), 1);
});

test('a guided lesson is short and light; a full one links back, runs closer to ordinary terms and gives no help', () => {
  const guided = new Raid({ world: district, mainline: 'static' });
  const card = said(guided).find((l) => l.includes('New lesson'));
  assert.match(card, /^Relay: New lesson: Static Shrine\. The horde moves up 10 s/);
  assert.ok(!card.includes('Like the siren'), 'a guided card does not lean on a lesson the operator has not shown');
  assert.equal(guided.mainline.lesson.stepped, false);
  const linked = new Raid({ world: district, mainline: 'static', mainlineStage: 1 });
  assert.match(said(linked).find((l) => l.includes('New lesson')), /Like the siren, you buy a reward with danger/);
  const full = new Raid({ world: district, mainline: 'static', mainlineStage: 2 }), e = full.mainline.lesson, before = full.pressT;
  assert.match(said(full).find((l) => l.includes('New lesson')), /moves up 15 s and three answer/);
  at(full, e); full.events.length = 0; completeEventInteract(full, { ev: e });
  assert.equal(full.pressT - before, LESSON_STEPPED.STATIC_PRESS);
  full.pickChoice(0); stepRaid(full, 1 / 60);
  assert.equal(full.mainline.step, 'recognize');
  const paid = said(full).find((l) => l.includes('Well done'));
  assert.match(paid, /The Static Shrine paid: A pick from three accessories with better Prototype odds\. Command keeps the district quiet/);
  assert.ok(!paid.includes('Another'), 'a full lesson leaves the second device unannounced');
  assert.match(t(questSummary(full).objective), /Lesson done\. Normal traffic returns in/);
  // No pointer, however long the quiet window runs.
  for (const s of [10, 40, 70]) { full.mainline.t = s; full.events.length = 0; stepRaid(full, 1 / 60); assert.ok(!said(full).some((l) => l.includes('Still looking'))); }
  // A stepped cache may offer any curse; a guided one never offers Hunted.
  const cache = new Raid({ world: district, mainline: 'cursed', mainlineStage: 2 }), k = cache.mainline.lesson;
  let hunted = false;
  for (let i = 0; i < 40 && !hunted; i++) { Object.assign(k, { state: 'known' }); cache.choice = null; completeEventInteract(cache, { ev: k }); hunted = cache.choice.ids.includes('hunted'); }
  assert.ok(hunted);
});

test('a used siren after the grid hint hands the district back without crediting independent recognition', () => {
  const r = new Raid({ world: district, mainline: 'siren' }), m = r.mainline, rec = m.rec;
  assert.match(said(r).join(' | '), /New lesson: Swarm Siren\..*\| Relay: Swarm Siren marked at [A-Z]\d+\. Follow the route when you are ready\./);
  r.events.length = 0; paySiren(r);
  assert.match(said(r).join(' '), /Well done\. The Swarm Siren paid: .* Another Swarm Siren is out there with no marker\. See if you can spot it\./);
  assert.match(t(questSummary(r).objective), /Optional: find another Swarm Siren on your own\. Normal traffic returns in \d+ s\./);
  // No pointer before its time, then one, naming the grid square and nothing more.
  m.t = STAGES[0].hint - 1; r.events.length = 0; stepRaid(r, 1 / 60); assert.ok(!said(r).some((l) => l.includes('Still looking')));
  m.t = STAGES[0].hint; stepRaid(r, 1 / 60);
  const hint = r.events.find((e) => e.t === 'relay' && t(e.text).includes('Still looking'));
  assert.equal(t(hint.text), `Relay: Still looking? The other Swarm Siren is around ${r.world.refAt(rec.x, rec.z)}.`);
  assert.equal(r.markers, null); assert.notEqual(r.route?.target?.key, `event:${rec.id}`);
  stepRaid(r, 1 / 60); assert.equal(r.events.filter((e) => e.t === 'relay' && t(e.text).includes('Still looking')).length, 1, 'said once');
  // The device works, but the named grid square disqualifies independent discovery.
  at(r, rec); stepRaid(r, 1 / 60); r.events.length = 0;
  completeEventInteract(r, { ev: rec }); stepRaid(r, 1 / 60);
  assert.equal(m.secondUse, 'located'); assert.equal(m.recognized, false);
  assert.ok(!said(r).includes('Relay: You spotted that one yourself. Lesson learned.'));
  assert.ok(!r.events.some((e) => e.t === 'mainlineRecognized'));
  assert.equal(hint.valid(), false);
  assert.match(t(questSummary(r).objective), /Second Swarm Siren found/);
  assert.match(lessonCardHTML(r), /class="now"><b aria-hidden="true">▶<\/b>Traffic returns/);
  assert.equal(t(mainlineDebrief(briefedProfile(), {mainline: {beat:'siren', taught:true, recognized:m.recognized}})[0]), 'Lesson learned: Swarm Siren.');
  for (const x of r.enemies) if (x.group === rec.g) x.dead = true;
  Object.assign(rec, { wave: 3 }); r.groups[rec.g].alive = 0; r.events.length = 0; stepRaid(r, 1 / 60); r.pickChoice(0); stepRaid(r, 1 / 60);
  assert.equal(m.step, 'free');
  assert.ok(said(r).includes('Relay: That is the lesson. Normal traffic is back: events, jobs and calls are live. Extract once you are cleared, or keep exploring.'));
  const banner = r.events.find((e) => e.t === 'banner' && e.title === 'NORMAL TRAFFIC');
  assert.equal(banner.sub, 'Lesson over. Events, field jobs and burst calls are back.');
});

test('an unannounced siren needs an actual second use, not just visibility, to credit recognition', () => {
  const r = new Raid({ world: district, mainline: 'siren', mainlineStage: 2 }); paySiren(r);
  const m = r.mainline; at(r, m.rec); stepRaid(r, 1/60);
  assert.equal(m.rec.state, 'known'); assert.equal(m.recognized, false);
  completeEventInteract(r, { ev: m.rec }); stepRaid(r, 1/60); stepRaid(r, 1/60);
  assert.equal(m.secondUse, 'unannounced'); assert.equal(m.recognized, true);
  assert.equal(r.events.filter(e => e.t === 'mainlineRecognized').length, 1);
});

test('a missed second device is met kindly, and a lesson with no second device hands back at once', () => {
  const r = new Raid({ world: district, mainline: 'siren' });
  paySiren(r); r.events.length = 0;
  r.mainline.t = MAINLINE.RECOGNIZE; stepRaid(r, 1 / 60);
  assert.equal(r.mainline.step, 'free'); assert.equal(r.mainline.recognized, false);
  assert.ok(said(r).some((l) => l.startsWith('Relay: No matter: you will meet the Swarm Siren again out there. Normal traffic is back')));
  // Without a second anchor the quiet window would hold the district for nothing.
  const lone = new Raid({ world: district, mainline: 'siren' });
  lone.mainline.rec.state = 'gone'; lone.mainline.rec = null;
  paySiren(lone);
  assert.ok(!said(lone).some((l) => l.includes('Another Swarm Siren')), 'no promise of a device that is not there');
  lone.mainline.t = MAINLINE.SETTLE; stepRaid(lone, 1 / 60);
  assert.equal(lone.mainline.step, 'free'); assert.equal(lone.mainline.secondUse, null);
  assert.ok(!lone.events.some(e => e.t === 'mainlineRecognized'));
});

test('the crate lesson opens with one plain instruction instead of three lines', () => {
  const r = new Raid({ world: district, mainline: 'drop' });
  const lines = said(r).filter((l) => !l.includes('Press C to scan') && !l.includes('Tap Scan'));
  assert.deepEqual(lines, ['Relay: New lesson: Supply Drop. Step out into the street and Command drops a crate near you. Stand by the crate for 30 s; a light escort converges. Two medkits and a pick from two accessories with better Prototype odds.']);
  assert.equal(t(questSummary(r).objective).replace(/<[^>]+>/g, ' ').trim().replace(/\s+/g, ' '), 'Supply Drop Step out of the Shelter into the street. Command drops the crate near you.');
});

test('held devices stand by: unseen ones stay unseen, seen ones say when they come back', () => {
  const r = new Raid({ world: district, mainline: 'siren' });
  const hiddenHeld = r.evts.list.find((e) => e.state === 'held' && e.heldState === 'hidden');
  assert.ok(hiddenHeld, 'the district has an unseen held device');
  // Standing on it before it has been seen: nothing answers.
  at(r, hiddenHeld); assert.equal(eventInteract(r), null);
  r.events.length = 0; stepRaid(r, 1 / 60);
  assert.equal(hiddenHeld.heldState, 'known'); assert.equal(hiddenHeld.state, 'held');
  assert.ok(!r.events.some((e) => e.t === 'event' || e.t === 'toast'), 'seen silently while the lesson runs');
  assert.match(eventInteract(r).label, /On standby: Command switches it on after the lesson/);
});

test('field notes cover kinds no lesson has taught, once each, spaced out, never during a lesson', () => {
  const r = new Raid({ world: district, met: ['siren'] });
  const kinds = r.evts.list.filter((e) => NOTE_KINDS.includes(e.kind));
  for (const e of r.evts.list) e.state = 'known';
  r.events.length = 0; stepRaid(r, 1 / 60);
  const notes = () => r.events.filter((e) => e.t === 'relay' && e.key === 'note');
  const first = notes();
  const fresh = [...new Set(kinds.map((e) => e.kind))].filter((k) => k !== 'siren');
  assert.ok(fresh.length >= 2, 'the district stands several kinds no lesson covered');
  assert.equal(first.length, 1, 'one note at a time');
  assert.match(t(first[0].text), /^Relay: Field note, [A-Za-z ]+: /);
  const metKind = r.events.find((e) => e.t === 'eventMet').kind;
  assert.ok(fresh.includes(metKind));
  r.events.length = 0; r.time += MAINLINE.NOTE_GAP / 2; stepRaid(r, 1 / 60); assert.equal(notes().length, 0, 'spaced out');
  for (let i = 1; i < fresh.length; i++) { r.time += MAINLINE.NOTE_GAP; stepRaid(r, 1 / 60); }
  r.time += MAINLINE.NOTE_GAP; stepRaid(r, 1 / 60);
  const said2 = r.events.filter((e) => e.t === 'eventMet').map((e) => e.kind);
  assert.deepEqual(new Set([metKind, ...said2]), new Set(fresh), 'each new kind once, and none already met');
  // A mainline lesson keeps them back, and a raid with no record (tests, the range) gives none.
  const lesson = new Raid({ world: district, mainline: 'siren', met: [] });
  for (const e of lesson.evts.list) if (e.state === 'held') e.heldState = 'known';
  lesson.events.length = 0; stepRaid(lesson, 1 / 60); assert.ok(!lesson.events.some((e) => e.t === 'relay' && e.key === 'note'));
  const plain = new Raid({ world: district }); for (const e of plain.evts.list) e.state = 'known';
  plain.events.length = 0; stepRaid(plain, 1 / 60); assert.ok(!plain.events.some((e) => e.key === 'note'));
  // The profile keeps the record.
  const p = briefedProfile(); assert.ok(noteMet(p, 'wager')); assert.equal(noteMet(p, 'wager'), false); assert.deepEqual(p.mainline.met, ['wager']);
});

test('an older save keeps exploration access and can start the ward without replaying the old course', () => {
  const saved = new Map(), storage = { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved), removeItem: saved.delete.bind(saved) };
  const old = briefedProfile(); old.stats.raids = 4; delete old.mainline; saveProfile(storage, old);
  const p = loadProfile(storage);
  assert.equal(p.mainline.intro, true);
  assert.match(liftText(p), /Beat 1\/9 · Read the ward/);
  assert.doesNotMatch(liftText(p), /Supply Drop|You earn:/);
  assert.ok(chooseChapterMode(p, 'explore').ok);
  assert.match(liftText(p), /Freely explore the district/);
  assert.ok(acknowledgeMainline(p)); assert.equal(acknowledgeMainline(p), false);
  saveProfile(storage, p); assert.equal(loadProfile(storage).mainline.intro, undefined);
  const novice = newProfile(); novice.tutorial.done = true;
  assert.match(liftText(novice), /Freely explore the district/);
  assert.ok(chooseChapterMode(novice, 'mainline').ok);
  assert.match(liftText(novice), /Choose which discrepancy to follow first/);
  assert.equal(cleanMainline({ beat: 4, intro: true }).intro, undefined);
});

test('the debrief names what was learned and what comes next', () => {
  const p = briefedProfile();
  const first = mainlineDebrief(p, { first: true }).map((l) => t(l));
  assert.deepEqual(first, ['First deployment complete. Free exploration is now open on the Deployment Lift.',
    'Next lesson (2/5): Supply Drop. Guided: a gentle first try, and Relay helps you find the second one.']);
  advanceMainline(p, 'drop'); noteRecognized(p, 'drop');
  assert.deepEqual(mainlineDebrief(p, { mainline: { beat: 'drop', taught: true, recognized: true } }).map((l) => t(l)),
    ['Lesson learned: Supply Drop. You found the second one on your own.',
      'Next lesson (3/5): Swarm Siren. Builds on the Supply Drop. Relay tells you a second one is out there; finding it is up to you.']);
  assert.match(t(mainlineDebrief(p, { mainline: { beat: 'siren', taught: false } })[0]), /^The Swarm Siren lesson did not pay this time\. It runs again/);
  assert.deepEqual(mainlineDebrief(p, {}), [], 'a free-exploration debrief adds nothing');
  for (const b of MAINLINE_BEATS.slice(1)) advanceMainline(p, b.id);
  assert.equal(t(mainlineDebrief(p, { mainline: { beat: 'cursed', taught: true } })[1]), 'Mainline complete. Every deployment is free exploration from here.');
  assert.match(liftText(p), /Beat 1\/9 · Read the ward/, 'finishing the retired course never completes the ward');
});
