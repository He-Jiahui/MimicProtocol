import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, generateDistrict } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { EVENT, updateEvents } from '../src/sim/events.js';
import { JOB, jobOf, updateJobs, handOffVan } from '../src/sim/jobs.js';
import { SCAN_COOLDOWN } from '../src/sim/data.js';
import { knownSites, visibleLinks } from '../src/ui/map-sites.js';
import { extractLabel, routeTargets, setRoute, findRoute, placePin, dropPin, cycleRoute, updateRoute } from '../src/sim/route.js';
import { landmarkTargets, PIN_MAX } from '../src/sim/landmarks.js';
import { markerStyle, symbolOf, legendHTML } from '../src/ui/map-symbols.js';
import { t, setLanguage } from '../src/i18n/index.js';
import { siteTimers } from '../src/ui/site-timers.js';

const city = generateWorld(20261125);
const fresh = () => new Raid({ world: city, seed: 3 });
const keys = (raid) => knownSites(raid).map((s) => s.key);

test('a notice links its search block and door while both endpoints are known, without focus', () => {
  const r = fresh(), d = city.doors.find((d) => d.kind === 'locked'), st = r.doors[d.id];
  const door = `door:${d.id}`, lead = `lead:${d.id}`;
  const links = () => visibleLinks(r, knownSites(r)).filter(([a]) => a.kind === 'lead' || a.kind === 'foundkey').map(([a, b]) => [a.key, b.key]);
  assert.ok(!keys(r).includes(door) && !keys(r).includes(lead));
  st.seen = true;
  assert.ok(keys(r).includes(door) && !keys(r).includes(lead));
  assert.deepEqual(links(), []);
  st.lead = true;
  assert.deepEqual(links(), [[lead, door]]);
  r.openContainer(city.containers[d.key], r.cont[d.key]);
  assert.ok(!keys(r).includes(lead));
  assert.deepEqual(links(), [[`foundkey:${d.id}`, door]]);
  r.keySource.delete(d.id);
  assert.deepEqual(links(), [[`foundkey:${d.id}`, door]], 'a missing source keeps the recovered key link');
  st.state = 'open';
  assert.deepEqual(links(), []);
});

test('one pulse separates two Key leads on the same block, even with all user pins placed', () => {
  const r = new Raid({ world: city, mode: 'sandbox' }), drawers = city.containers.filter(c => c.key >= 0);
  const a = drawers.find(c => drawers.some(other => other !== c && other.block === c.block));
  const b = drawers.find(c => c !== a && c.block === a.block);
  const xy = q => [q.x, q.z];
  const lead = c => knownSites(r).find(s => s.key === `lead:${c.key}`);
  for (const c of [a, b]) r.doors[c.key].lead = true;
  assert.deepEqual(xy(lead(a)), xy(lead(b)));
  for (let i = 0; i < PIN_MAX; i++) placePin(r, 200 + i * 12, 300);
  const pins = structuredClone(r.pins), followed = r.route.target.key;
  Object.assign(r.player, city.blocks[a.block].ped[0]);
  assert.equal(r.doScan(), true);
  const checkLeads = () => {
    for (const c of [a, b]) {
      assert.deepEqual(xy(lead(c)), xy(c));
      assert.deepEqual(markerStyle(r, lead(c)), { shape: 'key', color: '#ffe894' });
    }
    assert.equal(knownSites(r).filter(s => s.kind === 'lead').length, 2);
  };
  checkLeads();
  for (let i = 0; i <= SCAN_COOLDOWN * 10; i++) r.step(0.1);
  assert.equal(r.doScan(), true);
  checkLeads();
  assert.equal(r.route.target.key, followed);
  assert.deepEqual(r.pins, pins);
  r.openContainer(a, r.cont[a.id]);
  assert.equal(lead(a), undefined);
  const recovered = knownSites(r).find(s => s.key === `foundkey:${a.key}`);
  assert.deepEqual(xy(recovered), xy(a));
  assert.equal(recovered.linkTo, `door:${a.key}`);
  assert.deepEqual(xy(lead(b)), xy(b));
});

test('opening the drawer for a bought key leaves its door on the map without a recovered key site or link', () => {
  const r = fresh(), d = city.doors.find((d) => d.kind === 'locked'), door = `door:${d.id}`;
  r.keys.add(d.id);
  r.keySource.set(d.id, 'bought');
  r.doors[d.id].lead = true;
  Object.assign(r.player, city.blocks[city.containers[d.key].block].ped[0]);
  assert.equal(r.doScan(), true);
  assert.equal(r.doors[d.id].keyLocated, false);
  assert.ok(!keys(r).includes(`lead:${d.id}`));
  r.openContainer(city.containers[d.key], r.cont[d.key]);
  const sites = knownSites(r);
  assert.ok(r.cont[d.key].opened);
  assert.ok(sites.some((s) => s.key === door));
  assert.ok(!sites.some((s) => s.key === `foundkey:${d.id}`));
  assert.ok(!visibleLinks(r, sites).some(([a,b]) => a.key === door || b.key === door));
});

test('secondary sites follow their job phase and never disclose a hidden pickup or exit', () => {
  const r = fresh(), van = jobOf(r, 'van'), relay = jobOf(r, 'relay'), dock = city.extractions[1];
  const job = `job:${van.id}`, radio = `jobradio:${van.id}`, ramp = `jobramp:${van.id}`;
  for (const k of [job, radio, ramp, `extract:${dock.id}`]) assert.ok(!keys(r).includes(k));
  van.state = relay.state = 'known';
  assert.ok(keys(r).includes(job) && !keys(r).includes(radio) && !keys(r).includes(ramp));
  assert.deepEqual(visibleLinks(r, knownSites(r)).filter(([a,b]) => a.key === `job:${relay.id}` && b.key === `extract:${dock.id}`), []);
  r.poi[dock.id].known = true;
  assert.equal(visibleLinks(r, knownSites(r)).filter(([a,b]) => a.key === `job:${relay.id}` && b.key === `extract:${dock.id}`).length, 1);
  van.state = 'active';
  const links = () => visibleLinks(r, knownSites(r)).filter(([a,b]) => ['jobradio','jobramp'].includes(a.kind) && b.key === job).map(([a]) => a.key).sort();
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
  assert.match(t(label), /Locked: hack an Intel Terminal/);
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

// ---- the surveyed base map, the ways underground and the operator's own pins ----
const ward = generateDistrict(2);   // Spindle Ward: mall towers, a station, a conduit, lifts
const clean = (text) => typeof text === 'string' && text.trim().length > 3 && !/[{}]|undefined|NaN|\[object/.test(text);

test('every marker the maps draw has a label for hover, a symbol and a legend name', () => {
  const r = new Raid({ world: ward, seed: 2 });
  // Reveal a spread of activities, lock leads included, and drop a pin.
  for (const st of r.poi) st.known = true;
  for (const poi of ward.pois) r.surveyed.add(poi.id);
  const d = ward.doors.find((q) => q.kind === 'locked'); Object.assign(r.doors[d.id], { seen: true, lead: true });
  for (const j of r.jobs.list) if (j.state === 'hidden') j.state = 'known';
  assert.ok(!placePin(r, 250, 250).refused);
  const sites = knownSites(r), kinds = new Set(sites.map((s) => s.kind)), legend = legendHTML();
  for (const kind of ['scene', 'underground', 'lift', 'tower', 'pin', 'extract', 'passage', 'door', 'lead', 'broker']) assert.ok(kinds.has(kind), `${kind} is on the map`);
  assert.equal(new Set(sites.map((s) => s.key)).size, sites.length, 'one key each');
  for (const s of sites) {
    assert.ok(clean(t(s.label)), `${s.key} has a label: ${t(s.label)}`);
    const style = markerStyle(r, s), symbol = symbolOf(style.shape);
    assert.ok(symbol && clean(symbol.label) && /^(#|rgb)/.test(style.color), `${s.key} has a symbol`);
    assert.ok(legend.includes(`${t(symbol.label)}</span>`), `${style.shape} is in the legend`);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z));
  }
  // The base map stays out of the activity list and the G cycle; it is still followable.
  assert.ok(routeTargets(r).every((o) => !o.base) && routeTargets(r).some((o) => o.kind === 'pin'));
  for (const s of sites.filter((q) => q.base)) assert.equal(setRoute(r, s, true)?.key, s.key, `${s.key} can be followed`);
});

test('existing ways underground, lifts and street doors are marked where they stand; none is built for the map', () => {
  for (const [seed, names] of [[2, ['Siltline Station', 'Overflow Conduit']], [5, ['Siltline Station', 'Overflow Conduit']]]) {
    const w = seed === 2 ? ward : generateDistrict(seed), r = new Raid({ world: w, seed }), marks = landmarkTargets(r);
    const under = marks.filter((m) => m.kind === 'underground'), mouths = w.scenes.flatMap((s) => s.mouths || []);
    assert.ok(mouths.length >= 2 && under.length === mouths.length, `${w.preset}: one marker a street mouth`);
    for (const m of mouths) {
      const mark = under.find((u) => u.x === m.x && u.z === m.z);
      assert.ok(mark, 'a marker on the mouth itself');
      assert.match(t(mark.label), /^(Siltline Station|Overflow Conduit): underground entrance, -\d(\.\d)? m, [A-E][1-5]$/);
      assert.equal(w.floorAt(m.x, m.z), 0, 'at the street');
      const walk = findRoute(r, r.player.x, r.player.z, mark);
      assert.ok(walk.ok && walk.path.length > 1, 'and it can be walked to');
    }
    for (const name of names) assert.ok(under.some((u) => u.name === name), name);
    // The scene POI that named the place is the same marker now, not a second one beside it.
    assert.ok(!marks.some((m) => m.kind === 'scene' && names.includes(m.name)));
    // Every other named place of the district keeps its square.
    const named = w.pois.filter((p) => p.type === 'scene' && !(p.storey > 0) && !names.includes(p.name));
    assert.deepEqual(marks.filter((m) => m.kind === 'scene').map((m) => m.name).sort(), named.map((p) => p.name).sort());
    // Lift plates: only ones in the world, only where the operator could call one now.
    for (const m of marks.filter((q) => q.kind === 'lift')) {
      const poi = w.pois[m.id];
      assert.equal(poi.type, 'lift'); assert.deepEqual([m.x, m.z], [poi.x, poi.z]);
      assert.ok(poi.express ? poi.storey === 0 : poi.up && w.floorAt(poi.x, poi.z) === 0);
      assert.match(t(m.label), poi.express ? /: express lift, street to \+\d+ m$/ : /^Lift to \+\d+ m, [A-E][1-5]$/);
    }
  }
  const r = new Raid({ world: ward, seed: 2 }), marks = landmarkTargets(r);
  assert.equal(marks.filter((m) => m.kind === 'lift' && ward.pois[m.id].express).length, ward.towers.length, 'one express plate a tower');
  for (const tw of ward.towers) assert.ok(marks.some((m) => m.kind === 'scene' && m.name === tw.name && m.x === tw.entry.x && m.z === tw.entry.z), `${tw.name}: its street door`);
});

test('the operator pins the map: a pin snaps to open ground, is followed, listed, cycled and removed; the crossing clears them', () => {
  const r = new Raid({ world: ward, seed: 2 }), w = r.world, tw = ward.towers[0];
  assert.deepEqual(r.pins, []);
  const a = placePin(r, 250.2, 250.7);
  assert.deepEqual(r.pins, [a]); assert.equal(a.id, 1); assert.ok(w.circleFree(a.x, a.z, 0.6));
  assert.equal(r.route.target.key, 'pin:1'); assert.ok(r.route.result.ok && r.route.result.path.length > 1);
  assert.match(t(r.route.target.label), /^Pin 1, [A-E][1-5]$/);
  assert.ok(r.events.some((e) => e.t === 'route' && e.target?.key === 'pin:1' && !e.quiet), 'the HUD announces the route');
  // A pin dropped on a roof moves to the nearest open ground instead of leading nowhere.
  const solid = { x: tw.foot[0] + 0.5, z: tw.foot[1] + 0.5 };
  assert.notEqual(w.cell(solid.x, solid.z), 0);
  const b = placePin(r, solid.x, solid.z);
  assert.equal(b.id, 2); assert.ok(w.circleFree(b.x, b.z, 0.6) && Math.hypot(b.x - solid.x, b.z - solid.z) <= 10);
  assert.equal(r.route.target.key, 'pin:2');
  // Pins are ordinary targets: in the list, in the G cycle, kept through a route refresh.
  assert.deepEqual(routeTargets(r).filter((o) => o.kind === 'pin').map((o) => o.key).sort(), ['pin:1', 'pin:2']);
  const seen = new Set(); setRoute(r, null, true);
  for (let i = 0; i < 40; i++) { const o = cycleRoute(r); if (!o) break; seen.add(o.key); }
  assert.ok(seen.has('pin:1') && seen.has('pin:2'));
  setRoute(r, { key: 'pin:1' }); updateRoute(r, 1); assert.equal(r.route.target.key, 'pin:1');
  // Removing the followed pin clears the route; removing another leaves it.
  assert.equal(dropPin(r, 2), true); assert.equal(r.route.target.key, 'pin:1'); assert.equal(dropPin(r, 2), false);
  assert.equal(dropPin(r, 1), true); assert.equal(r.route.target, null); assert.deepEqual(r.pins, []);
  assert.equal(setRoute(r, { key: 'pin:1' }), null, 'a removed pin cannot be followed');
  // The lowest free number is reused, and the count is capped with a reason.
  for (let i = 0; i < PIN_MAX; i++) assert.equal(placePin(r, 200 + i * 12, 300).id, i + 1);
  const full = placePin(r, 260, 260);
  assert.match(t(full.refused), /pins are placed: remove one first/); assert.equal(r.pins.length, PIN_MAX);
  dropPin(r, 3); assert.equal(placePin(r, 260, 260).id, 3);
  // Pins are this district's: the crossing starts the far bank with a clean map.
  const prior = r.nest, held = prior.sites[0].item;
  prior.fittings.add(held); prior.sites[0].taken = true;
  Object.assign(r.player, { x: w.passage.x, z: w.passage.z }); w.place(r.player); r.gateCleared = true; r.crossPassage();
  assert.equal(r.districtStep, 1); assert.deepEqual(r.pins, []); assert.equal(r.route, null);
  assert.equal(r.nest?.gate, r.world.pois.find(poi => poi.type === 'boss'), 'only the far bank can supply a fitting destination');
  if (r.nest) {
    assert.ok(r.nest.fittings.has(held)); assert.notEqual(r.nest.gate, prior.gate);
    assert.ok(!knownSites(r).some(s => s.kind === 'fitting'), 'carried equipment has no pickup location in the new district');
  }
});

test('held contracts use only known sites for Power Cells and the Matron, and none for a hunt', () => {
  const orders = [ ['cargo', 'deliver', 1], ['matron', 'boss', 3], ['hunt', 'hunt', 2] ]
    .map(([id, type, sector]) => ({ id, type, sector, left: 1 }));
  const raid = new Raid({ world: city, seed: 7, orders }), guides = raid.route.orders;
  const gate = knownSites(raid).find(s => s.kind === 'boss');
  assert.deepEqual([...guides.keys()], ['matron']);
  const target = guides.get('matron').target;
  assert.deepEqual([target.kind, target.id, target.x, target.z], [gate.kind, gate.id, gate.x, gate.z]);
  assert.deepEqual([target.x, target.z], [raid.nest.threshold.x, raid.nest.threshold.z]);
  raid.poi[gate.id].known = false;
  updateRoute(raid, 0.01);
  assert.equal(guides.size, 0);
  assert.ok(!knownSites(raid).some(s => s.kind === 'cell'));
  const cell = city.containers.find(c => raid.cont[c.id].cell);
  raid.openContainer(cell, raid.cont[cell.id]);
  updateRoute(raid, 0.5);
  assert.equal(guides.get('cargo').target.id, cell.id);
  assert.deepEqual(knownSites(raid).filter(s => s.kind === 'cell').map(s => s.id), [cell.id]);
  assert.ok(raid.addInv(raid.cont[cell.id].items.find(i => i.key === 'cell')));
  updateRoute(raid, 0.01);
  assert.equal(guides.size, 0, 'enough cells carried');
});

test('opening the map lists exactly the held Relay contracts and each selection refreshes its own walk', async (context) => {
  const { Hud } = await import('../src/ui/hud.js');
  const orders = ['survey', 'sensor', 'hunt', 'deliver'].map((type, sector) => ({ id: type, type, sector, left: 2 }));
  const raid = new Raid({ world: city, seed: 7, orders });
  const elements = new Map(), get = id => {
    if (!elements.has(id)) {
      const classes = new Set(id === 'mapModal' ? ['hidden'] : []);
      elements.set(id, { classList: {
        contains: name => classes.has(name),
        toggle(name, on = !classes.has(name)) { if (on) classes.add(name); else classes.delete(name); return on; },
      }, children: orders.map(() => ({ focus() {} })) });
    }
    return elements.get(id);
  };
  const previous = globalThis.document;
  globalThis.document = { getElementById: get };
  context.after(() => { if (previous) globalThis.document = previous; else delete globalThis.document; });
  const hud = Object.assign(Object.create(Hud.prototype), { raid, cache: {}, syncMapZoom() {}, minimap: { hiddenMarkers: new Set(), drawFull() {} } });
  hud.toggleMap();
  assert.equal(get('mapModal').classList.contains('hidden'), false);
  const rows = get('mapOrders').innerHTML.match(/<button\b[^>]*>.*?<\/button>/g);
  assert.equal(rows.length, 4);
  for (const [i, title] of ['Survey Old Town', 'Instrument Neon Strip', 'Hunt in Arcology Heights', 'Power for the Reliquary gate'].entries()) {
    assert.ok(rows[i].includes(title) && rows[i].includes('0/2'));
    assert.equal(rows[i].includes('disabled'), i >= 2);
  }
  assert.ok(rows.every(r => r.includes('Extract to bank partial progress')));
  const survey = raid.ops.list[0]; survey.gained = survey.left;
  hud.renderMapOrders();
  assert.match(get('mapOrders').innerHTML, /Complete · reward secured at debrief/);
  survey.gained = 0;
  assert.match(get('mapRoutes').innerHTML, /FOLLOW A ROUTE/);
  // A selection can restore a missing walk and recompute it from the operator's position.
  raid.route.orders.clear();
  const choose = i => hud.pickOrder({ target: { closest: () => ({ dataset: { order: String(i) } }) } });
  choose(0);
  assert.match(get('mapOrders').innerHTML, /data-order="1"\s*>/, 'a known site remains selectable before its line exists');
  choose(1);
  assert.deepEqual([...raid.route.orders.keys()], ['survey', 'sensor']);
  const mark = raid.ops.list[0].marks.find(m => m.id !== raid.route.orders.get('survey').target.id);
  Object.assign(raid.player, { x: mark.x, z: mark.z });
  choose(0);
  assert.equal(raid.route.orders.get('survey').target.id, mark.id);
  assert.equal(raid.route.orders.size, 2);
  assert.equal(raid.route.target, null);
  hud.raid = fresh(); hud.renderMapOrders();
  assert.match(get('mapOrders').innerHTML, /No contract held\./);
});

test('boss unlock and lone temporary missions have resident indications through their reveal lifecycle', () => {
  const r = fresh(), gate = r.nest.gate, event = r.evts.list[0];
  const links = () => visibleLinks(r, knownSites(r), r.player);
  r.poi[gate.id].known = false;
  assert.ok(links().some(([a,b]) => a === r.player && b.kind === 'spindle'));
  assert.ok(!links().some(([a,b]) => a.kind === 'boss' || b.kind === 'boss'));
  r.poi[gate.id].known = true;
  assert.equal(links().filter(([a,b]) => a.kind === 'spindle' && b.kind === 'boss').length, r.nest.sites.length);
  event.kind = 'drop'; event.state = 'known';
  assert.ok(links().some(([a,b]) => a === r.player && b.kind === 'event' && b.id === event.id));
  event.state = 'failed';
  assert.ok(!links().some(([,b]) => b.kind === 'event' && b.id === event.id));
});

test('dispatch and field prerequisites connect to every disclosed exit until actual clearance', () => {
  const r = new Raid({ world: ward, seed: 7, orders: [{ id: 'survey', type: 'survey', sector: 0, left: 2 }] });
  const w = r.world, terminal = w.dispatch, exits = w.extractions.filter(Boolean);
  const job = jobOf(r, 'escort'); job.state = 'known';
  const host = w.containers[0]; r.cont[host.id].hostKnown = true;
  const e = Object.assign(r.evts.list[0], { state: 'known', kind: 'greed' });
  const dests = (from, sites = knownSites(r)) => visibleLinks(r, sites).filter(([a,b,,kind]) => a.key === from && b.kind === 'extract' && kind === 'clearance').map(([,b]) => b.id).sort();
  const sources = [`terminal:${terminal.id}`, `container:${host.id}`, `event:${e.id}`, `job:${job.id}`, `order:${r.ops.marks[0].id}`];
  for (const ex of exits) r.poi[ex.id].known = false;
  for (const ex of exits) {
    r.poi[ex.id].known = true;
    const expected = exits.filter(q => r.poi[q.id].known).map(q => q.id).sort();
    for (const src of sources) assert.deepEqual(dests(src), expected, src);
    const filtered = knownSites(r).filter(s => !(s.kind === 'extract' && s.id === ex.id));
    assert.ok(!dests(sources[0], filtered).includes(ex.id));
  }
  r.completeInteract({ type: 'terminal', poi: terminal, st: r.poi[terminal.id] });
  assert.ok(r.extractUnlocked);
  for (const src of sources) assert.deepEqual(dests(src), []);
  const dock = exits.find(e => e.idx === 1), relay = jobOf(r, 'relay');
  if (dock && relay) assert.ok(visibleLinks(r, knownSites(r)).some(([a,b,l]) => a.key === `job:${relay.id}` && b.id === dock.id && l === 'Call dock boat'));
});

test('a recovered fitting still points to the gate; a disclosed cell affects the future rite, not immediate clearance', () => {
  const r = new Raid({ world: city, seed: 7, lair: false, orders: [{ id: 'cells', type: 'deliver', sector: 1, left: 1 }] });
  const station = r.nest.sites[0], c = r.ops.list[0].cells[0];
  station.taken = true; station.bearing = 0; r.nest.fittings.add(station.item);
  r.openContainer(c, r.cont[c.id]);
  const links = () => visibleLinks(r, knownSites(r)).map(([a,b,l]) => [a.kind,b.kind,l]);
  assert.ok(links().some(([a,b,l]) => a === 'fitting' && b === 'boss' && l === 'Seat recovered fitting'));
  assert.ok(links().some(([a,b,l]) => a === 'cell' && b === 'boss' && l === 'Powers future rite'));
  assert.ok(!links().some(([a,b]) => a === 'cell' && b === 'extract'));
  r.poi[r.nest.gate.id].known = false;
  assert.ok(!links().some(([,b]) => b === 'boss'));
  r.nest.opened = 'fix'; assert.ok(!knownSites(r).some(s => ['fitting', 'spindle'].includes(s.kind)));
});

test('event slots, clerk offers and packet handoffs link only at the disclosed phase', () => {
  const r = fresh(), [a,b,c] = r.evts.list, d = r.world.doors.find(d => d.kind === 'locked');
  const edges = () => visibleLinks(r, knownSites(r)).map(([a,b,label]) => [a.key,b.key,label]);
  const matches = label => edges().filter(edge => edge[2] === label);
  Object.assign(a, { kind: 'clerk', state: 'open', stock: { key: { left: 1, door: d.id } } });
  Object.assign(b, { kind: 'drop', state: 'falling' }); Object.assign(c, { kind: 'siren', state: 'known' });
  assert.deepEqual(matches('Frees event slot').map(([from,to]) => `${from}->${to}`).sort(), [a,b].map(e => `event:${e.id}->event:${c.id}`).sort());
  b.state = 'gone'; assert.deepEqual(matches('Frees event slot'), []);
  r.doors[d.id].seen = true; assert.deepEqual(matches('Sells door key'), []);
  a.stockSeen = true; assert.deepEqual(matches('Sells door key'), [[`event:${a.id}`,`door:${d.id}`,'Sells door key']]);
  a.state = 'gone'; assert.deepEqual(matches('Sells door key'), []);
  const steps = [0,1].map(i => ({ x: 200 + 10*i, z: 220, kind: 'comm', id: 1, key: `comm:1:${i}`, label: i ? 'Deliver the packet' : 'Recover the packet' }));
  r.comms.active = { id: 1, district: r.districtStep, steps, step: 0 };
  assert.ok(!keys(r).includes('comm:1:1')); assert.deepEqual(matches('Deliver packet'), []);
  r.comms.active.step = 1; assert.deepEqual(matches('Deliver packet'), [['packet:1','comm:1:1','Deliver packet']]);
  r.comms.active = null; assert.deepEqual(matches('Deliver packet'), []);
});

test('a tower job links the disclosed floor to its desk without identifying the unopened cabinet', () => {
  const r = new Raid({ world: ward, seed: 2 }), desk = jobOf(r, 'stack');
  const box = r.world.containers[desk.box];
  const site = () => knownSites(r).find(s => s.kind === 'jobbox');
  desk.state = 'known'; assert.equal(site(), undefined);
  desk.state = 'active';
  const anchor = r.world.towers[desk.tower].layers[box.storey].anchor;
  assert.deepEqual([site().x,site().z], [anchor.x,anchor.z]);
  assert.ok(visibleLinks(r, knownSites(r)).some(([a,b,l]) => a.kind === 'jobbox' && b.id === desk.id && l === 'Return float box'));
  const st = r.cont[box.id]; st.opened = true; st.items = [{ name: 'Float Box' }];
  assert.deepEqual([site().x,site().z], [box.x,box.z]);
  r.player.inv.push(st.items.pop()); assert.equal(site(), undefined);
});

test('passage and boss locks end at the right exits and retire with the encounter', () => {
  const r = new Raid({ world: ward, seed: 2 }), g = r.world.passage;
  const edges = () => visibleLinks(r, knownSites(r));
  Object.assign(r.player, { x: g.x, z: g.z }); r.world.place(r.player); r.updatePassage();
  assert.ok(edges().some(([a,b,l]) => a.kind === 'guard' && b.key === `passage:${g.id}` && l === 'Defeat guard to pass'));
  r.killEnemy(r.gateGuard); assert.ok(!edges().some(([a]) => a.kind === 'guard'));
  const [x,z] = [g.x,g.z];
  r.boss = { active: true, enc: { body: 'matron', name: 'Matron of Hollows' }, cysts: [{ id: 99, x,z }] };
  r.bossArena = { x,z };
  assert.ok(edges().some(([a,b]) => a.key === 'cyst:99' && b.key === 'fight:matron'));
  const locked = edges().filter(([a]) => a.kind === 'fight').map(([,b]) => b.key);
  assert.ok(locked.includes(`passage:${g.id}`));
  for (const ex of r.world.extractions.filter(Boolean)) assert.equal(locked.includes(`extract:${ex.id}`), r.poi[ex.id].known);
  r.boss.active = false; assert.ok(!edges().some(([a,b]) => a.kind === 'fight' || b.kind === 'fight'));
});
