// The minimap and full map draw on a 2D canvas; here a recording stub stands in for
// it, so the door ticks and the route line are checked without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, generateDistrict } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { routeTargets, selectOrderRoute, setRoute, dropPin, placePin, cycleRoute, updateRoute } from '../src/sim/route.js';
import { updateComms, COMM_COLOR } from '../src/sim/comms.js';
import { filterHTML } from '../src/ui/map-filters.js';
import { MapView } from '../src/ui/map-view.js';
import { Hud } from '../src/ui/hud.js';
import { jumpStorey, storeyInfo } from '../src/sim/stacks.js';
import { carInteract, exitCell, PARKED, useCar } from '../src/sim/cars.js';
import { hitSite, pickSite, markerText } from '../src/ui/map-sites.js';
import { t } from '../src/i18n/index.js';

// A context that records every stroke with the style it was drawn in.
function recorder() {
  const strokes = [];
  const ctx = new Proxy({ strokes, path: [] }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (key === 'measureText') return () => ({ width: 10 });
      if (key === 'moveTo' || key === 'lineTo') return (x, y) => { assert.ok(Number.isFinite(x) && Number.isFinite(y)); target.path.push([x, y]); };
      if (key === 'beginPath') return () => { target.path = []; };
      if (key === 'stroke') return () => strokes.push({ style: target.strokeStyle, points: target.path.slice() });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  return ctx;
}
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => recorder() }) };
const { Minimap } = await import('../src/ui/minimap.js');
const city = generateWorld(20261125);

test('a located key stays on both maps after boarding, until its drawer is opened', () => {
  const r = new Raid({ world: city, seed: 5 }), map = new Minimap(r.world);
  map.hiddenMarkers.delete('key');
  const drawers = city.containers.filter(c => c.key >= 0);
  const car = r.cars.find(v => v.stamp === PARKED && drawers.some(c => c.block === city.blockIndex(v.x, v.z)) && exitCell(r, v));
  const c = drawers.find(c => c.block === city.blockIndex(car.x, car.z)), key = `lead:${c.key}`;
  Object.assign(r.player, exitCell(r, car));
  r.doors[c.key].lead = true;
  useCar(r, carInteract(r));
  assert.equal(r.driving, car);
  assert.equal(r.doScan(), false);
  assert.equal(r.doors[c.key].keyLocated, false);
  useCar(r, carInteract(r));
  assert.equal(r.doScan(), true);
  const draw = () => {
    map.drawFull(recorder(), 640, r);
    map.draw(recorder(), 208, r);
    return [map.fullSites, map.miniSites];
  };
  for (const mounted of [false, true]) {
    if (mounted) useCar(r, carInteract(r));
    assert.equal(!!r.driving, mounted);
    for (const sites of draw()) {
      const marker = sites.find(s => s.key === key);
      assert.deepEqual([marker.x, marker.z, marker.color], [c.x, c.z, '#ffe894']);
    }
  }
  useCar(r, carInteract(r));
  r.openContainer(c, r.cont[c.id]);
  for (const sites of draw()) {
    assert.ok(!sites.some(s => s.key === key));
    assert.ok(sites.some(s => s.key === `foundkey:${c.key}`));
  }
});

test('minimap: seen doors are ticked in their state colour, and the route line is drawn whole', () => {
  const raid = new Raid({ world: city, seed: 5, mode: 'sandbox' }), map = new Minimap(city);
  map.hiddenMarkers.delete('door');
  for (const st of raid.doors.slice(0, 12)) st.seen = true;
  raid.doors[0].state = 'open';
  setRoute(raid, routeTargets(raid).find((o) => o.kind === 'extract'));
  for (const full of [false, true]) {
    const ctx = recorder();
    if (full) map.drawFull(ctx, 640, raid); else map.draw(ctx, 208, raid);
    const route = ctx.strokes.filter((s) => s.style === '#4ff2d8');
    assert.equal(route.length, 1, 'one teal route line');
    if (full) assert.equal(route[0].points.length, raid.route.result.path.length, 'every turn of it on the full map');
    if (full) assert.ok(ctx.strokes.some((s) => s.style === '#3f9f62') && ctx.strokes.filter((s) => s.style !== '#4ff2d8' && s.style !== '#000' && s.style !== 'rgba(0,0,0,0.7)').length >= 12, 'door ticks');
  }
  setRoute(raid, null);
  const ctx = recorder();
  map.drawFull(ctx, 640, raid);
  assert.equal(ctx.strokes.filter((s) => s.style === '#4ff2d8').length, 0, 'no line once dismissed');
});

test('minimap: a window broken in this raid shows as a drop, pointing out of the wall', () => {
  const tower = city.scenes.find((s) => s.kind === 'tower'), win = tower.window, scale = 640 / city.size;
  const raid = new Raid({ world: city, seed: 5, mode: 'sandbox' }), map = new Minimap(city);
  map.hiddenMarkers.delete('terrain');
  // The amber wedges drawn near the window, each as its tip and two base corners.
  const wedges = () => {
    const fills = [], ctx = recorder();
    ctx.fill = () => { if (ctx.fillStyle === '#ffa030') fills.push(ctx.path.slice()); };
    map.drawFull(ctx, 640, raid);
    return fills.filter((f) => Math.hypot(f[0][0] / scale - win.x, f[0][1] / scale - win.z) < 3);
  };
  assert.equal(wedges().length, 0, 'whole: no drop at the window');
  raid.windows[win.id].broken = true;
  const after = wedges();
  assert.equal(after.length, 1, 'broken: a drop wedge at the window');
  const [tip, b1, b2] = after[0];
  assert.ok((tip[0] - (b1[0] + b2[0]) / 2) * win.nx + (tip[1] - (b1[1] + b2[1]) / 2) * win.nz > 0, 'it points out, toward the fall');
});

test('a timed pin draws a half ring on both maps; key links stay visible without hover or tracking', () => {
  const r = new Raid({ world: city, seed: 3 }), map = new Minimap(city);
  for (const kind of ['event', 'key', 'links', 'door']) map.hiddenMarkers.delete(kind);
  const e = Object.assign(r.evts.list[0], { kind: 'debris', state: 'falling', t: 10 });
  Object.assign(r.player, { x: e.x, z: e.z });
  const door = city.doors.find((d) => d.kind === 'locked');
  Object.assign(r.doors[door.id], { seen: true, lead: true });
  const draw = (full) => {
    const ctx = recorder(), arcs = [], dashes = [];
    let arc, dash;
    ctx.arc = (...args) => { arc = args; };
    ctx.setLineDash = (pattern) => { dash = pattern; };
    ctx.stroke = () => {
      if (arc && ctx.strokeStyle === '#ffb363') arcs.push(arc);
      if (dash?.length && ctx.strokeStyle === '#fff1b6') dashes.push(ctx.path.slice());
      arc = null;
    };
    if (full) map.drawFull(ctx, 640, r); else map.draw(ctx, 208, r);
    return { arcs, dashes };
  };
  for (const full of [false, true]) {
    const { arcs, dashes } = draw(full);
    assert.equal(arcs.length, 1);
    assert.ok(Math.abs(arcs[0][4] - arcs[0][3] - Math.PI) < 1e-6);
    assert.ok(dashes.length > 0);
  }
  const lead = map.fullSites.find(s => s.kind === 'lead'), lock = map.fullSites.find(s => s.key === lead.linkTo);
  assert.ok(draw(true).dashes.some(points => points[0][0] === lead.px && points[0][1] === lead.py && points.at(-1)[0] === lock.px && points.at(-1)[1] === lock.py));
  map.hiddenMarkers.add('key'); map.hiddenMarkers.add('event');
  draw(true);
  assert.ok(!map.fullSites.some(s => ['lead','event'].includes(s.kind)));
  assert.ok(map.fullSites.some(s => s.key === lock.key));
  map.hiddenMarkers.delete('key'); draw(true);
  assert.ok(map.fullSites.some(s => s.key === lead.key) && !map.fullSites.some(s => s.kind === 'event'));

});

// ---- the surveyed base map: storey counts, hover names and click-to-follow ----
const ward = generateDistrict(2);   // Spindle Ward
// Every text a map writes, with where it was written.
function texts(map, raid, full) {
  const ctx = recorder(), out = [];
  ctx.fillText = (text, x, y) => out.push({ text, x, y });
  if (full) map.drawFull(ctx, 640, raid); else map.draw(ctx, 208, raid);
  return out;
}

test('tower details follow the climb and are available only under the pointer on each map', () => {
  const raid = new Raid({ world: ward, seed: 2, mode: 'sandbox' }), map = new Minimap(raid.world), w = raid.world, p = raid.player;
  const tw = w.towers.find(q => q.name === 'Halyard Exchange');
  map.hiddenMarkers.delete('tower'); map.hiddenMarkers.delete('lift');
  Object.assign(p, tw.layers[0].anchor); w.place(p);
  const inspectFloor = expected => {
    for (const full of [true, false]) {
      assert.deepEqual(texts(map, raid, full), [], 'no text painted on the map');
      const marks = full ? map.fullSites : map.miniSites, tower = marks.find(m => m.key === `tower:${tw.id}`);
      assert.match(markerText(hitSite(marks, tower.px, tower.py, 0)), expected);
      assert.equal(markerText(hitSite(marks, -1000, -1000, 0)), '');
    }
  };
  inspectFloor(/^Halyard Exchange: 20 floors, roof at \+100 m$/);
  assert.ok(jumpStorey(raid, 6)); map.syncStoreys();
  assert.equal(storeyInfo(raid).storey, 6);
  inspectFloor(/^Halyard Exchange: floor 7 of 20, roof at \+100 m$/);
  // The express plate marked is the one on this storey, if the car stops here at all.
  const liftLabels = () => map.fullSites.filter(m => m.kind === 'lift' && w.pois[m.id].tower === tw.id).map(m => t(m.label)).sort();
  assert.deepEqual(liftLabels(), ['Halyard Exchange: return lift to the street']);
  assert.ok(jumpStorey(raid, tw.mid)); map.syncStoreys(); texts(map, raid, true);
  assert.deepEqual(liftLabels(), ['Halyard Exchange: express lift, street to +50 m', 'Halyard Exchange: return lift to the street']);
  assert.ok(jumpStorey(raid, tw.storeys)); map.syncStoreys();
  assert.ok(storeyInfo(raid).roof); inspectFloor(/^Halyard Exchange: on the roof/);
  assert.match(t(map.fullSites.find((m) => m.key === `tower:${tw.id}`).label), /^Halyard Exchange: on the roof, \+100 m$/);
});

test('a click on any marker follows it; a click on open ground drops a pin; both maps name what the pointer is over', () => {
  const raid = new Raid({ world: ward, seed: 2, mode: 'sandbox' }), map = new Minimap(raid.world), w = raid.world;
  const world = (x, y) => ({ x: x / 640 * w.size, z: y / 640 * w.size }), draw = () => map.drawFull(recorder(), 640, raid);
  map.hiddenMarkers.clear();
  for (const poi of w.pois) raid.surveyed.add(poi.id);
  draw();
  const kinds = ['scene', 'underground', 'lift', 'tower', 'extract', 'passage', 'broker', 'cache'];
  for (const kind of kinds) {
    const m = map.fullSites.find((s) => s.kind === kind);
    assert.ok(m, `${kind} is drawn on the full map`);
    const over = hitSite(map.fullSites, m.px, m.py, 0);
    assert.ok(over && t(over.label).length > 3, `${kind}: hover names it`);
    const res = pickSite(raid, map.fullSites, m.px, m.py, 3, world);
    assert.equal(res.target.key, over.key); assert.equal(raid.route.target.key, over.key, `${kind}: a click follows it`);
    assert.ok(raid.route.result && raid.pins.length === 0, 'and drops no pin');
  }
  // A tower's storey mark leads to its street door; an actionable pin wins over the base map under it.
  const plain = new Raid({ world: ward, seed: 2, mode: 'sandbox' }), sheet = new Minimap(plain.world), tw = w.towers[0];
  sheet.hiddenMarkers.delete('tower');
  sheet.drawFull(recorder(), 640, plain);
  const mark = sheet.fullSites.find((s) => s.key === `tower:${tw.id}`);
  assert.equal(pickSite(plain, sheet.fullSites, mark.px, mark.py, 3, world).target.key, mark.key);
  assert.deepEqual([plain.route.target.x, plain.route.target.z], [tw.entry.x, tw.entry.z]); assert.ok(plain.route.result.ok);
  const lair = { key: 'boss:9', kind: 'boss', px: mark.px + 2, py: mark.py, radius: 8 };
  assert.equal(hitSite([mark, lair], mark.px, mark.py, 0), lair); assert.equal(hitSite([lair, mark], mark.px, mark.py, 0), lair);
  // Open ground: the landing square, clear of every marker.
  const at = { x: w.insertion.x * 640 / w.size, y: (w.insertion.z - 30) * 640 / w.size };
  assert.equal(hitSite(map.fullSites, at.x, at.y, 3), null);
  const drop = pickSite(raid, map.fullSites, at.x, at.y, 3, world);
  assert.ok(drop.pin && raid.pins.length === 1 && raid.route.target.key === `pin:${drop.pin.id}` && raid.route.result.ok);
  draw();
  const pin = map.fullSites.find((s) => s.kind === 'pin');
  assert.ok(Math.hypot(pin.x0 - at.x, pin.y0 - at.y) < 14, 'the pin stands where the click was');
  assert.match(t(hitSite(map.fullSites, pin.px, pin.py, 0).label), /^Pin 1, /);
  // A second click on the pin follows it again and places nothing.
  setRoute(raid, null, true);
  assert.equal(pickSite(raid, map.fullSites, pin.px, pin.py, 3, world).target.key, 'pin:1'); assert.equal(raid.pins.length, 1);
  // The minimap carries the same markers near the operator, each with its label.
  map.draw(recorder(), 208, raid);
  assert.ok(map.miniSites.some((s) => s.kind === 'pin'));
  for (const s of map.miniSites) assert.ok(t(s.label).length > 3 && hitSite(map.miniSites, s.px, s.py, 0), `${s.key} on the minimap`);
  // Removed: gone from the map and the route.
  dropPin(raid, 1); draw();
  assert.ok(!map.fullSites.some((s) => s.kind === 'pin')); assert.equal(raid.route.target, null);
  // A click the district has no ground for is refused with a reason, and places nothing.
  const none = pickSite({ ...raid, world: Object.create(w, { circleFree: { value: () => false } }), pins: [] }, [], 5, 5, 3, world);
  assert.match(t(none.refused), /No open ground/);
});

test('both maps draw two Relay walks beside the burst guide through G, X and contract selection', () => {
  const orders = [0, 1].map(sector => ({ id: `survey${sector}`, type: 'survey', sector, left: 2 }));
  const raid = new Raid({ world: ward, seed: 1, orders }), map = new Minimap(raid.world);
  map.hiddenMarkers.delete('order'); map.hiddenMarkers.delete('comm');
  const street = ward.blocks.flatMap(b => b.ped).find(q => ward.zoneAt(q.x, q.z) === 1);
  Object.assign(raid.player, { x: street.x, z: street.z });
  raid.world.place(raid.player);
  updateComms(raid, 0); updateComms(raid, raid.comms.wait);
  updateRoute(raid, 1);
  const burst = raid.comms.guide;
  assert.ok(burst.result.ok);
  const ordinary = cycleRoute(raid);
  for (const o of orders) selectOrderRoute(raid, o.id);
  assert.equal(raid.route.target, ordinary);
  setRoute(raid, null);
  assert.equal(raid.comms.guide, burst);
  for (const full of [false, true]) {
    const ctx = recorder();
    if (full) map.drawFull(ctx, 640, raid); else map.draw(ctx, 208, raid);
    const walks = ctx.strokes.filter(s => s.style === '#4ff2d8');
    assert.equal(walks.length, 2);
    assert.notDeepEqual(walks[0].points.at(-1), walks[1].points.at(-1));
    assert.ok(ctx.strokes.some(s => s.style === COMM_COLOR && s.points.length === burst.result.path.length));
  }
});

test('following, clearing and filtering keep independent pin walks and the magenta burst guide on both maps', () => {
  const r = new Raid({ world: ward, seed: 2 }), map = new Minimap(r.world);
  map.hiddenMarkers.clear();
  const a = placePin(r, 250, 250), b = placePin(r, 240, 250);
  const extract = routeTargets(r).find(s => s.kind === 'extract');
  setRoute(r, extract);
  const step = { ...extract, kind: 'comm', key: 'comm:1:0', id: 1 };
  r.comms.active = { id: 1, district: r.districtStep, step: 0, steps: [step], duration: 75, left: 50 };
  updateRoute(r, 1);
  const lines = (full) => {
    const ctx = recorder();
    if (full) map.drawFull(ctx, 640, r); else map.draw(ctx, 208, r);
    return ['#4ff2d8', '#ff5ad6', '#e2ebef', '#83f1ad'].map(color => ctx.strokes.filter(s => s.style === color && s.points.length >= 2).length);
  };
  for (const full of [true, false]) {
    const [follow, comm, pins, resident] = lines(full);
    assert.equal(follow, 1); assert.ok(comm > 0); assert.equal(pins, 2); assert.ok(resident > 0);
  }
  setRoute(r, null); assert.equal(lines(true)[0], 0); assert.equal(lines(true)[2], 2);
  map.hiddenMarkers.add('comm'); map.hiddenMarkers.add('pin'); assert.deepEqual(lines(true).slice(0,3), [0, 0, 0]);
  map.hiddenMarkers.clear(); dropPin(r, a.id); assert.equal(lines(true)[2], 1);
  setRoute(r, { key: `pin:${b.id}` }); assert.equal(lines(true)[2], 0);
  assert.equal(r.route.target.id, b.id); assert.equal(r.comms.guide.target, step);
});

test('link descriptions belong to the hovered endpoint and respect both endpoints, links and focus', () => {
  const r = new Raid({ world: ward, seed: 2 }), map = new Minimap(r.world);
  const terminal = r.world.dispatch, ex = r.world.extractions[0];
  map.hiddenMarkers.clear(); map.hiddenMarkers.add('objective');
  for (const p of r.world.pois) if (p.type === 'terminal' && p !== terminal) r.poi[p.id].used = true;
  for (const e of r.world.extractions) if (e) r.poi[e.id].known = e === ex;
  const get = key => map.fullSites.find(s => s.key === key);
  const label = () => {
    assert.deepEqual(texts(map, r, true), []);
    return markerText(get(`terminal:${terminal.id}`));
  };
  assert.match(label(), /Hack for clearance/);
  for (const filter of ['terminal','extract','links']) { map.hiddenMarkers.add(filter); assert.doesNotMatch(label(), /Hack for clearance/); map.hiddenMarkers.delete(filter); }
  map.focusLinks = true; setRoute(r, get(`terminal:${terminal.id}`)); assert.match(label(), /Hack for clearance/);
  setRoute(r, get('spindle:0')); assert.doesNotMatch(label(), /Hack for clearance/);
});

test('only objectives and known exits start checked; opting in reveals only known sites on either map', () => {
  const r = new Raid({ world: ward, seed: 2 }), map = new Minimap(ward);
  assert.deepEqual([...filterHTML(map.hiddenMarkers).matchAll(/value="([^"]+)" checked/g)].map(m => m[1]), ['objective', 'extract']);
  const [cache, other] = ward.pois.filter(s => s.type === 'cache');
  r.surveyed.add(cache.id); r.surveyed.delete(other.id);
  Object.assign(r.player, { x: cache.x, z: cache.z });
  const draw = () => { map.drawFull(recorder(), 640, r); map.draw(recorder(), 208, r); return [map.fullSites, map.miniSites]; };
  for (const sites of draw()) assert.ok(sites.every(s => s.kind === 'extract' || s.key === `terminal:${ward.dispatch.id}`));
  assert.ok(map.fullSites.some(s => s.kind === 'extract'));
  assert.ok(map.fullSites.some(s => s.key === `terminal:${ward.dispatch.id}`));
  map.hiddenMarkers.delete('cache');
  for (const sites of draw()) assert.ok(sites.some(s => s.key === `cache:${cache.id}`));
  assert.ok(!map.fullSites.some(s => s.key === `cache:${other.id}`));
  map.hiddenMarkers.add('cache');
  setRoute(r, { key: `cache:${cache.id}` });
  for (const sites of draw()) assert.deepEqual(sites.filter(s => s.kind === 'cache').map(s => s.id), [cache.id]);
  setRoute(r, null);
  for (const sites of draw()) assert.ok(!sites.some(s => s.kind === 'cache'));
  const lesson = new Raid({ world: ward, seed: 2, firstDeployment: true });
  map.drawFull(recorder(), 640, lesson);
  assert.deepEqual(map.fullSites.map(s => s.key), ['training:contact']);
});

test('wheel zoom crops terrain at the pointer, separates nearby pin hits and maps empty-ground clicks back into the crop', context => {
  const r = new Raid({ world: ward, seed: 2 }), map = new Minimap(ward);
  const seed = placePin(r, 250, 250), next = placePin(r, seed.x + 4, seed.z);
  assert.ok(seed.id && next.id); map.hiddenMarkers.delete('pin');
  const elems = {}, listeners = {}, samples = [], ctx = recorder();
  const canvas = ctx.canvas = { width: 640, height: 640, clientWidth: 320, clientHeight: 320, classList: { toggle() {} },
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 320, height: 320 }), addEventListener: (key, fn) => { listeners[key] = fn; } };
  const doc = globalThis.document;
  globalThis.document = { ...doc, getElementById: id => elems[id] ??= { setAttribute() {} } };
  context.after(() => { globalThis.document = doc; });
  ctx.drawImage = (...args) => samples.push(args);
  const hud = Object.assign(Object.create(Hud.prototype), { raid: r, minimap: map, cache: {}, mapOpen: true, big: ctx, renderRoutes() {} });
  hud.bindMapNavigation(); map.drawFull(ctx, 640, r);
  const find = id => map.fullSites.find(s => s.key === `pin:${id}`);
  const before = find(seed.id), other = find(next.id), sep = Math.hypot(before.x0 - other.x0, before.y0 - other.y0);
  const eventAt = (x, y) => ({ clientX: 10 + x / 2, clientY: 20 + y / 2 });
  const wheel = { ...eventAt(before.x0, before.y0), deltaMode: 0, deltaY: -450, preventDefault() {}, stopPropagation() {} };
  for (let i = 0; i < 3; i++) listeners.wheel(wheel);
  const sample = samples.at(-1), a = find(seed.id), b = find(next.id);
  assert.ok(sample[3] < samples[0][3] / 8); assert.deepEqual(sample.slice(5), [0, 0, 640, 640]);
  assert.ok(Math.hypot(a.x0 - before.x0, a.y0 - before.y0) < 1e-8);
  assert.ok(Math.hypot(a.x0 - b.x0, a.y0 - b.y0) > sep * 8);
  assert.equal(a.radius, before.radius);
  for (const pin of [a, b]) {
    const at = eventAt(pin.px, pin.py); hud.mapHover(at); assert.match(elems.mapTip.textContent, new RegExp(`Pin ${pin.id},`));
    hud.mapPick(at); assert.equal(r.route.target.key, pin.key); assert.equal(r.pins.length, 2);
  }
  const at = { x: 205, y: 330 }; assert.equal(hitSite(map.fullSites, at.x, at.y, 6), null);
  const expected = map.view.worldAt(at.x, at.y, canvas.width);
  hud.mapPick(eventAt(at.x, at.y)); assert.equal(r.pins.length, 3);
  const pin = r.pins.at(-1); assert.ok(Math.hypot(pin.x - expected.x, pin.z - expected.z) <= 11, 'pin snaps near the inspected ground');
  hud.mapHover(eventAt(80, 15)); assert.doesNotMatch(elems.mapTip.textContent, /Pin [123],/);
  Object.assign(r.player, { x: seed.x, z: seed.z }); map.draw(recorder(), 208, r);
  hud.mini = { canvas: { width: 208 } };
  const mark = map.miniSites.find(s => s.key === a.key);
  hud.showMiniHover({ x: mark.px, y: mark.py }); assert.match(elems.miniTip.textContent, /Pin 1,/);
  hud.showMiniHover(null); assert.equal(elems.miniTip.textContent, ''); assert.equal(elems.miniTip.className, 'hidden');
});

test('two named places at the same entrance have distinct selectable markers after zoom', () => {
  const world = Object.create(ward), poi = ward.pois.find(p => p.type === 'scene' && !p.storey && !ward.scenes.some(s => s.mouths?.some(m => m.x === p.x && m.z === p.z)));
  const neighbor = { ...poi, id: ward.pois.length, name: 'Neighboring entrance' };
  world.pois = [...ward.pois, neighbor];
  const r = new Raid({ world, seed: 2 }), map = new Minimap(world);
  map.hiddenMarkers.delete('scene'); map.view.zoomAt(8, poi.x * 640 / world.size, poi.z * 640 / world.size, 640);
  map.drawFull(recorder(), 640, r);
  for (const id of [poi.id, neighbor.id]) {
    const m = map.fullSites.find(s => s.key === `scene:${id}`);
    assert.equal(pickSite(r, map.fullSites, m.px, m.py, 3, () => assert.fail('missed a landmark')).target.key, m.key);
  }
});

test('clearing the walking guide keeps the marked lesson visible without revealing the second device', () => {
  const r = new Raid({ world: ward, mainline: 'siren' }), map = new Minimap(r.world), m = r.mainline;
  setRoute(r, null); map.drawFull(recorder(), 640, r);
  assert.deepEqual(map.fullSites.filter(s => s.kind === 'event').map(s => s.id), [m.lesson.id]);
  map.hiddenMarkers.add('objective'); map.drawFull(recorder(), 640, r);
  assert.ok(!map.fullSites.some(s => s.kind === 'event'));
});

test('touch pinch keeps the district under the moving midpoint; lifting to pan cannot plant a pin', context => {
  const raid = new Raid({ world: ward, seed: 2 }), map = new Minimap(ward), ctx = recorder();
  const elems = {}, listeners = {}, doc = globalThis.document;
  globalThis.document = { ...doc, getElementById: id => elems[id] ??= { setAttribute() {} } };
  context.after(() => { globalThis.document = doc; });
  const captures = new Set();
  ctx.canvas = { width: 640, height: 640, clientWidth: 200, clientHeight: 200, classList: { toggle() {} },
    getBoundingClientRect: () => ({ left: 25, top: 30, width: 200, height: 200 }),
    setPointerCapture: id => captures.add(id), hasPointerCapture: id => captures.has(id), releasePointerCapture: id => captures.delete(id),
    addEventListener(name, fn) { (listeners[name] ??= []).push(fn); } };
  const hud = Object.assign(Object.create(Hud.prototype), { raid, minimap: map, big: ctx, mapOpen: true,
    touchMode: true, cache: {}, renderRoutes() {} });
  hud.bindMapNavigation();
  const event = (id, x, y) => ({ pointerId: id, pointerType: 'touch', button: 0, buttons: 1,
    isPrimary: id === 1, clientX: 25 + x, clientY: 30 + y });
  const send = (name, ...args) => listeners[name].forEach(fn => fn({ type: name, ...event(...args) }));
  const at = (x, y) => map.view.worldAt(x, y, 200);
  const anchor = at(90, 100);
  send('pointerdown', 1, 70, 100); send('pointerdown', 2, 110, 100);
  send('pointermove', 1, 60, 110); send('pointermove', 2, 140, 110);
  assert.equal(map.view.zoom, 2); assert.deepEqual(at(100, 110), anchor);
  send('pointerup', 1, 60, 110); hud.mapPick(event(1, 60, 110));
  send('pointermove', 2, 150, 105); assert.deepEqual(at(110, 105), anchor);
  send('pointerup', 2, 150, 105); hud.mapPick(event(2, 150, 105));
  assert.equal(raid.pins.length, 0);
  send('pointerdown', 1, 120, 90); send('pointercancel', 1, 120, 90);
  hud.mapPick(event(1, 120, 90)); assert.equal(raid.pins.length, 0);
  // Pause can take ownership without closing Map. The old contacts may still send events.
  send('pointerdown', 1, 60, 100); send('pointerdown', 2, 140, 100);
  const paused = [map.view.zoom, map.view.x, map.view.z];
  hud.cancelMapNavigation(); assert.equal(captures.size, 0);
  send('pointermove', 2, 170, 100); send('pointerup', 1, 60, 100); send('pointerup', 2, 170, 100);
  assert.deepEqual([map.view.zoom, map.view.x, map.view.z], paused);
  hud.mapPick(event(1, 60, 100)); assert.equal(raid.pins.length, 0);
  send('pointerdown', 1, 120, 90); send('lostpointercapture', 1, 120, 90);
  hud.mapPick(event(1, 120, 90)); assert.equal(raid.pins.length, 0);
  send('pointerdown', 1, 120, 90); send('pointerup', 1, 121, 90); hud.mapPick(event(1, 121, 90));
  assert.equal(raid.pins.length, 1);
});

test('placing a pinch anchor at the district edge clamps zoom and never reveals outside ground', () => {
  const map = new MapView(500), corner = { x: 500, z: 0 };
  map.placeAt(50, corner, .25, .5);
  assert.equal(map.zoom, 16); assert.deepEqual(map.worldAt(1, 0, 1), corner);
  map.placeAt(0, corner, .25, .5);
  assert.equal(map.zoom, 1); assert.deepEqual(map.worldAt(0, 0, 1), { x: 0, z: 0 });
  assert.deepEqual(map.worldAt(1, 1, 1), { x: 500, z: 500 });
});
