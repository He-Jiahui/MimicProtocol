import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { eventInteract, completeEventInteract, LESSON, EVENT } from '../src/sim/events.js';
import { MAINLINE } from '../src/sim/mainline.js';
import { MAINLINE_BEATS, deployMode, mainlineFor, setDeployMode, advanceMainline, currentBeat, cleanMainline } from '../src/sim/mainline-track.js';
import { newProfile, applyRaidResult, loadProfile, saveProfile } from '../src/sim/profile.js';
import { routeTargets } from '../src/sim/route.js';
import { questSummary } from '../src/ui/map-quests.js';
import { t } from '../src/i18n/index.js';

const district = generateDistrict(1, 0);
const ORDERS = [{ id: 'job1', type: 'survey', sector: 0, left: 2 }];
const at = (r, q) => Object.assign(r.player, { x: q.x, z: q.z });
const relays = (r) => r.events.filter((e) => e.t === 'relay');
const held = (r) => r.evts.list.filter((e) => e.state === 'held');
const hostiles = (r) => r.enemies.filter((e) => !e.dead && (e.state === 'hunt' || e.state === 'revealing')).length;

test('the lift sends the first deployment, then one mainline beat at a time, recorded once', () => {
  const p = newProfile();
  assert.equal(deployMode(p), 'first'); assert.equal(mainlineFor(p), null);
  assert.equal(currentBeat(p).beat.name, 'First deployment');
  assert.equal(setDeployMode(p, 'explore').ok, false, 'free exploration waits for the first deployment');
  p.tutorial.districtBriefed = true;
  assert.equal(deployMode(p), 'mainline'); assert.equal(mainlineFor(p), 'drop'); assert.equal(currentBeat(p).n, 2);
  assert.ok(setDeployMode(p, 'explore').ok); assert.equal(mainlineFor(p), null);
  assert.ok(setDeployMode(p, 'mainline').ok);
  assert.equal(advanceMainline(p, 'siren'), false, 'only the current beat advances');
  assert.ok(advanceMainline(p, 'drop')); assert.equal(advanceMainline(p, 'drop'), false);
  assert.equal(mainlineFor(p), 'siren');
  for (const b of MAINLINE_BEATS.slice(1)) assert.ok(advanceMainline(p, b.id));
  assert.equal(currentBeat(p), null); assert.equal(deployMode(p), 'explore');
  assert.equal(setDeployMode(p, 'mainline').ok, false);
  // An older save without the record opens at the first beat, mainline selected.
  const saved = new Map(), storage = { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved), removeItem: saved.delete.bind(saved) };
  const old = newProfile(); delete old.mainline; saveProfile(storage, old);
  assert.deepEqual(loadProfile(storage).mainline, cleanMainline(null));
});

test('a mainline lesson holds the district, teaches one marked siren lightly, then hands back the full mix', () => {
  const r = new Raid({ world: district, mainline: 'siren', orders: ORDERS }), m = r.mainline, E = r.evts;
  const e = m.lesson, rec = m.rec;
  // One current event, marked and routed; every other device held; nothing else invites.
  assert.equal(e.kind, 'siren'); assert.equal(e.state, 'known'); assert.ok(e.lesson);
  assert.equal(rec.kind, 'siren'); assert.equal(rec.state, 'hidden');
  assert.equal(held(r).length, E.list.length - 2);
  assert.equal(r.route.target.key, `event:${e.id}`); assert.deepEqual(r.markers, [{ x: e.x, z: e.z, r: 2 }]);
  assert.match(t(questSummary(r).title), /MAINLINE 3\/5/); assert.match(t(questSummary(r).objective), /Swarm Siren/);
  assert.deepEqual(r.ops.list, []);
  assert.ok(!relays(r).some((l) => l.key === 'clearance'), 'clearance waits for the handoff');
  assert.match(t(relays(r).find((l) => l.key === 'mainline').text), /New lesson: Swarm Siren.*three short waves/);
  assert.ok(routeTargets(r).every((s) => s.kind !== 'event' || s.id === e.id));
  // A held device answers only to say it is on standby, once it is in sight.
  const other = held(r)[0]; at(r, other); stepRaid(r, 1 / 60); r.events.length = 0;
  assert.equal(eventInteract(r).ok, false); assert.match(eventInteract(r).label, /On standby/);
  // Nothing timed lands and no burst call starts, however long the operator stays out.
  r.pressT = E.dropAt + 1; r.time = 1e3; stepRaid(r, 1 / 60);
  assert.equal(E.dropped, false); assert.equal(r.comms.wait, null); assert.equal(r.threat.lesson, true);
  assert.ok(!r.events.some((l) => l.t === 'relay'), 'muted chatter is dropped, not queued');
  // The first attempt is lighter than an ordinary siren.
  at(r, e); r.events.length = 0;
  completeEventInteract(r, { ev: e }); stepRaid(r, 1 / 60);
  assert.equal(e.state, 'active'); assert.equal(e.wave, 1);
  assert.ok(r.groups[e.g].alive <= LESSON.SIREN_WAVES[0] && LESSON.SIREN_WAVES[0] < EVENT.SIREN_WAVES[0]);
  for (const x of r.enemies) if (x.group === e.g) x.dead = true;
  Object.assign(e, { wave: 3 }); r.groups[e.g].alive = 0; stepRaid(r, 1 / 60);
  assert.equal(e.state, 'done'); assert.ok(r.choice); r.pickChoice(0); stepRaid(r, 1 / 60);
  // Paid: the beat is recorded, the marker goes, the second siren waits unmarked; traffic still held.
  assert.equal(m.step, 'recognize'); assert.ok(r.events.some((v) => v.t === 'mainlineTaught' && v.beat === 'siren'));
  assert.equal(r.markers, null); assert.equal(rec.state, 'hidden'); assert.ok(held(r).length > 0);
  assert.match(t(questSummary(r).objective), /Normal traffic returns/);
  // Using the second one without a marker is what the beat records as recognised.
  at(r, rec); stepRaid(r, 1 / 60); assert.equal(rec.state, 'known');
  completeEventInteract(r, { ev: rec }); stepRaid(r, 1 / 60);
  assert.equal(m.recognized, true); assert.equal(m.step, 'recognize', 'no handoff in the middle of the second siren');
  for (const x of r.enemies) if (x.group === rec.g) x.dead = true;
  Object.assign(rec, { wave: 3 }); r.groups[rec.g].alive = 0; r.events.length = 0; stepRaid(r, 1 / 60); r.pickChoice(0); stepRaid(r, 1 / 60);
  // The explicit handoff: everything held comes back once, with fresh timers and no burst.
  assert.equal(m.step, 'free'); assert.equal(held(r).length, 0); assert.equal(r.quiet, false);
  assert.ok(E.dropAt >= r.pressT + MAINLINE.REST - 1e-6);
  assert.equal(r.ops.list[0].id, 'job1');
  const keys = relays(r).map((l) => l.key);
  assert.ok(keys.includes('handoff') && keys.includes('clearance'));
  assert.ok(r.events.some((v) => v.t === 'banner' && v.title === 'NORMAL TRAFFIC'));
  stepRaid(r, 1 / 60); assert.ok(r.comms.wait > 0, 'burst calls start their own first wait');
  r.finish('dead');
  assert.deepEqual(r.result.mainline, { beat: 'siren', taught: true, recognized: true, stage: 0 });
});

test('the crate lesson is called in the street, holds a light escort, and a second crate comes unannounced', () => {
  const r = new Raid({ world: district, mainline: 'drop' }), m = r.mainline;
  assert.equal(m.lesson, null); assert.equal(held(r).length, r.evts.list.length);
  stepRaid(r, 1 / 60); assert.equal(m.lesson, null, 'no crate inside the Shelter');
  at(r, r.evts.list[0]); m.out = MAINLINE.CALL; stepRaid(r, 1 / 60);
  const e = m.lesson;
  assert.equal(e.kind, 'drop'); assert.ok(e.lesson); assert.equal(e.state, 'falling');
  assert.equal(r.route.target.key, `event:${e.id}`);
  Object.assign(e, { state: 'landed', t: 0, progress: 0, waveT: 0, life: 0 }); at(r, e);
  for (const x of r.enemies) x.dead = true;
  stepRaid(r, 1 / 60); assert.ok(hostiles(r) <= LESSON.DROP_WAVE);
  e.progress = 1; stepRaid(r, 1 / 60); assert.equal(e.state, 'done');
  r.pickChoice(0); stepRaid(r, 1 / 60); assert.equal(m.step, 'recognize');
  r.events.length = 0; m.t = MAINLINE.SECOND_CRATE; stepRaid(r, 1 / 60);
  assert.ok(m.rec && m.rec.recognize && !m.rec.lesson);
  assert.ok(r.events.some((v) => v.t === 'banner' && v.title === 'SUPPLY DROP'), 'the crate keeps its own banner');
  assert.ok(!relays(r).length, 'but Relay does not coach the second one');
  assert.notEqual(r.route?.target?.key, `event:${m.rec.id}`);
  // Ignored past the quiet window, it still hands back the district.
  m.t = MAINLINE.RECOGNIZE; stepRaid(r, 1 / 60);
  assert.equal(m.step, 'free'); assert.equal(m.recognized, false); assert.equal(held(r).length, 0);
});

test('a lesson that closes unpaid is set up again rather than lost', () => {
  const r = new Raid({ world: district, mainline: 'siren' }), m = r.mainline, e = m.lesson;
  at(r, e); completeEventInteract(r, { ev: e }); stepRaid(r, 1 / 60);
  r.player.x += EVENT.SIREN_LEASH + 5; e.away = EVENT.SIREN_AWAY + 1; stepRaid(r, 1 / 60); stepRaid(r, 1 / 60);
  assert.equal(m.step, 'lesson'); assert.equal(e.state, 'known'); assert.equal(e.wave, 0);
  assert.equal(r.route.target.key, `event:${e.id}`);
});

test('free exploration keeps the full event set, contracts and calls from the start', () => {
  const free = new Raid({ world: district, orders: ORDERS }), lesson = new Raid({ world: district, mainline: 'static', orders: ORDERS });
  assert.equal(free.mainline, null); assert.equal(free.quiet, false);
  assert.equal(held(free).length, 0);
  const kinds = new Set(free.evts.list.map((e) => e.kind));
  assert.ok(kinds.size >= 4, 'several kinds stand in the district');
  assert.ok(free.evts.list.length > 2 && held(lesson).length === lesson.evts.list.length - 2);
  assert.equal(free.ops.list[0].id, 'job1');
  assert.ok(relays(free).some((l) => l.key === 'clearance'));
  // Any device may be found and used; nothing marks one for the operator.
  const e = free.evts.list.find((x) => !x.tower);
  at(free, e); stepRaid(free, 1 / 60);
  assert.equal(e.state, 'known'); assert.ok(eventInteract(free)); assert.equal(free.markers, null);
  stepRaid(free, 1 / 60); assert.ok(free.comms.wait > 0);
  // A free raid's ordinary drop still comes on its own clock.
  free.pressT = free.evts.dropAt + 1; stepRaid(free, 1 / 60); assert.ok(free.evts.dropped);
});

test('the first deployment still comes first and hands over to the mainline', () => {
  const p = newProfile(); p.tutorial.done = true;
  const r = new Raid({ world: district, firstDeployment: true, mainline: mainlineFor(p) || 'drop', orders: ORDERS });
  assert.ok(r.approach); assert.equal(r.mainline, null, 'the first deployment is the mainline opening beat');
  assert.equal(t(questSummary(r).title), 'First deployment');
  p.tutorial.districtBriefed = true;
  assert.equal(mainlineFor(p), 'drop');
  // A raid result that carries a paid lesson is recorded once.
  const lesson = new Raid({ world: district, mainline: 'drop', deployId: 'd-test' });
  lesson.mainline.taught = true; lesson.finish('dead');
  applyRaidResult(p, lesson.result); assert.equal(mainlineFor(p), 'siren');
  applyRaidResult(p, lesson.result); assert.equal(mainlineFor(p), 'siren');
});

test('the shrine and the cache lessons cost less on the first attempt, and say so', () => {
  const s = new Raid({ world: district, mainline: 'static' }), e = s.mainline.lesson, before = s.pressT;
  at(s, e); completeEventInteract(s, { ev: e });
  assert.equal(s.pressT - before, LESSON.STATIC_PRESS); assert.ok(hostiles(s) <= LESSON.STATIC_BURST);
  const c = new Raid({ world: district, mainline: 'cursed' }), k = c.mainline.lesson;
  for (let i = 0; i < 20; i++) {
    Object.assign(k, { state: 'known' }); c.choice = null;
    completeEventInteract(c, { ev: k }); assert.ok(!c.choice.ids.includes('hunted'));
  }
  assert.match(t(questSummary(c).objective), /Cursed Cache/);
});
