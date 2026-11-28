import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { EVENT, updateEvents } from '../src/sim/events.js';
import { JOB, jobOf, updateJobs, handOffVan } from '../src/sim/jobs.js';
import { knownSites, visibleLinks } from '../src/ui/map-sites.js';
import { extractLabel } from '../src/sim/route.js';
import { t, setLanguage } from '../src/i18n/index.js';
import { siteTimers } from '../src/ui/site-timers.js';

const city = generateWorld(20261125);
const fresh = () => new Raid({ world: city, seed: 3 });
const keys = (raid) => knownSites(raid).map((s) => s.key);

test('a notice links its search block and door in either direction, only while focused', () => {
  const r = fresh(), d = city.doors.find((d) => d.kind === 'locked'), st = r.doors[d.id];
  const door = `door:${d.id}`, lead = `lead:${d.id}`;
  const links = (track, hover) => visibleLinks(knownSites(r), track, hover).map(([a, b]) => [a.key, b.key]);
  assert.ok(!keys(r).includes(door) && !keys(r).includes(lead));
  st.seen = true;
  assert.ok(keys(r).includes(door) && !keys(r).includes(lead));
  assert.deepEqual(links(door), []);
  st.lead = true;
  for (const focus of [door, lead]) {
    assert.deepEqual(links(focus), [[lead, door]]);
    assert.deepEqual(links(null, focus), [[lead, door]]);
  }
  assert.deepEqual(links(), []);
  assert.deepEqual(links('event:0', 'job:1'), []);
  r.openContainer(city.containers[d.key], r.cont[d.key]);
  assert.ok(!keys(r).includes(lead));
  assert.deepEqual(links(door), [[`foundkey:${d.id}`, door]]);
  r.keySource.delete(d.id);
  assert.deepEqual(links(door), [[`foundkey:${d.id}`, door]], 'a missing source keeps the recovered key link');
  st.state = 'open';
  assert.deepEqual(links(door), []);
});

test('opening the drawer for a bought key leaves its door on the map without a recovered key site or link', () => {
  const r = fresh(), d = city.doors.find((d) => d.kind === 'locked'), door = `door:${d.id}`;
  r.keys.add(d.id);
  r.keySource.set(d.id, 'bought');
  r.openContainer(city.containers[d.key], r.cont[d.key]);
  const sites = knownSites(r);
  assert.ok(r.cont[d.key].opened);
  assert.ok(sites.some((s) => s.key === door));
  assert.ok(!sites.some((s) => s.key === `foundkey:${d.id}`));
  assert.deepEqual(visibleLinks(sites, door), []);
  assert.deepEqual(visibleLinks(sites, null, door), []);
});

test('secondary sites follow their job phase and never disclose a hidden pickup or exit', () => {
  const r = fresh(), van = jobOf(r, 'van'), relay = jobOf(r, 'relay'), dock = city.extractions[1];
  const job = `job:${van.id}`, radio = `jobradio:${van.id}`, ramp = `jobramp:${van.id}`;
  for (const k of [job, radio, ramp, `extract:${dock.id}`]) assert.ok(!keys(r).includes(k));
  van.state = relay.state = 'known';
  assert.ok(keys(r).includes(job) && !keys(r).includes(radio) && !keys(r).includes(ramp));
  assert.deepEqual(visibleLinks(knownSites(r), `job:${relay.id}`), []);
  r.poi[dock.id].known = true;
  assert.equal(visibleLinks(knownSites(r), `extract:${dock.id}`).length, 1);
  van.state = 'active';
  const links = () => visibleLinks(knownSites(r), job).map(([a]) => a.key).sort();
  assert.deepEqual(links(), [radio, ramp]);
  r.openContainer(city.containers[van.radio], r.cont[van.radio]);
  assert.deepEqual(links(), [radio, ramp], 'the radio is still in the opened container');
  van.cleared = true;
  r.player.inv.push(r.cont[van.radio].items.find((i) => i.name === 'Dispatch Radio'));
  assert.deepEqual(links(), []);
  van.state = 'done'; van.ready = true; van.gone = true;
  assert.ok(!keys(r).includes(job));
});

test('Command survey marks fixed activities but does not reveal a hidden extract or event', () => {
  const r = fresh(), cache = city.pois.find((p) => p.type === 'cache'), ex = city.extractions[2], e = r.evts.list[0];
  r.surveyed.add(cache.id); r.surveyed.add(ex.id);
  assert.ok(keys(r).includes(`cache:${cache.id}`));
  assert.ok(!keys(r).includes(`extract:${ex.id}`) && !keys(r).includes(`event:${e.id}`));
  e.state = 'known'; assert.ok(keys(r).includes(`event:${e.id}`));
  e.state = 'failed'; r.poi[cache.id].used = true;
  assert.ok(!keys(r).includes(`cache:${cache.id}`) && !keys(r).includes(`event:${e.id}`));
});

test('fall, paused hold and crate recall read independent remaining fractions from the raid', () => {
  const r = fresh(), e = Object.assign(r.evts.list[0], { kind: 'drop', state: 'falling', t: EVENT.DROP_FALL / 2 });
  const clocks = () => siteTimers(r, 'event', e.id).map((c) => [c.label, c.fraction]);
  assert.deepEqual(clocks(), [['Landing', 0.5]]);
  e.kind = 'debris'; assert.deepEqual(clocks(), [['Impact', 0.5]]);
  e.kind = 'drop'; updateEvents(r, EVENT.DROP_FALL / 2);
  assert.deepEqual(clocks(), [['Hold', 1], ['Recall', 1]]);
  r.player.x = e.x; r.player.z = e.z;
  updateEvents(r, EVENT.DROP_HOLD / 2);
  r.player.x = e.x + 12;
  updateEvents(r, EVENT.DROP_LIFE / 2 - EVENT.DROP_HOLD / 2);
  assert.deepEqual(clocks(), [['Hold', 0.5], ['Recall', 0.5]]);
  updateEvents(r, EVENT.DROP_LIFE);
  assert.deepEqual(clocks(), []);
});

test('boarding uses the window actually awarded, even if the clinic job changes afterwards', () => {
  for (const intro of [true, false]) {
    const r = fresh(), v = jobOf(r, 'van'), escort = jobOf(r, 'escort');
    Object.assign(v, { state: 'active', cleared: true, delivered: true });
    if (intro) Object.assign(escort, { state: 'done', stars: 2 });
    // The boarding window is awarded when the operator bridges the starter, not by time alone.
    handOffVan(r, v);
    const total = JOB.VAN_WAIT + (intro ? JOB.VAN_INTRO : 0);
    Object.assign(escort, { state: 'done', stars: 3 });
    updateJobs(r, total / 2);
    assert.deepEqual(siteTimers(r, 'job', v.id).map((c) => [c.label, c.fraction]), [['Board', 0.5]]);
    updateJobs(r, total / 2);
    assert.deepEqual(siteTimers(r, 'job', v.id), []);
  }
});

test('a rail marker resets to the duration of its current phase', () => {
  const r = fresh(), rail = city.extractions[2], timer = () => siteTimers(r, 'extract', rail.id)[0];
  r.time = (JOB.RAIL_CYCLE - JOB.RAIL_OPEN) / 2;
  assert.equal(timer().fraction, 0.5); assert.equal(timer().label, 'Arrival');
  r.time = JOB.RAIL_CYCLE - JOB.RAIL_OPEN / 2;
  assert.equal(timer().fraction, 0.5); assert.equal(timer().label, 'Departure');
  const label = extractLabel(r, rail);
  assert.match(t(label), /Train at the platform for 0:23/);
  try { setLanguage('zh-CN'); assert.match(t(label), /0:23/); assert.doesNotMatch(t(label), /Train/); }
  finally { setLanguage('en'); }
});


test('siren grace, the last wave and sensor holds use the live phase, not elapsed raid time', () => {
  const r = fresh(), e = Object.assign(r.evts.list[0], { kind: 'siren', state: 'active', wave: 1, nextT: EVENT.SIREN_GAP / 2, away: 0 });
  const clocks = () => siteTimers(r, 'event', e.id).map((c) => [c.label, c.fraction]);
  assert.deepEqual(clocks(), [['Wave within', 0.5]]);
  e.wave = EVENT.SIREN_WAVES.length; e.away = EVENT.SIREN_AWAY * 0.75;
  assert.deepEqual(clocks(), [['Return', 0.25]]);
  e.away = 0; assert.deepEqual(clocks(), []);
  const m = { kind: 'sensor', id: 'probe' };
  r.ops.marks.push(m); r.interactRef = m; r.interactT = 15; r.prompt = { progress: 0.75, need: 20 };
  assert.deepEqual(siteTimers(r, 'order', m.id).map((c) => [c.seconds, c.fraction]), [[5, 0.25]]);
  r.interactRef = null; assert.deepEqual(siteTimers(r, 'order', m.id), []);
});
