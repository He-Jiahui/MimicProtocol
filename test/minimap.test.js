// The minimap and full map draw on a 2D canvas; here a recording stub stands in for
// it, so the door ticks and the route line are checked without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, generateDistrict } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { routeTargets, selectOrderRoute, setRoute, dropPin, placePin, cycleRoute, updateRoute } from '../src/sim/route.js';
import { updateComms, COMM_COLOR } from '../src/sim/comms.js';
import { inFoot } from '../src/sim/towers.js';
import { jumpStorey, storeyInfo } from '../src/sim/stacks.js';
import { carInteract, exitCell, PARKED, useCar } from '../src/sim/cars.js';
import { hitSite, pickSite } from '../src/ui/map-sites.js';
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

test('both maps write a mall tower\'s storey count on its footprint, and the count follows the climb', () => {
  const raid = new Raid({ world: ward, seed: 2, mode: 'sandbox' }), map = new Minimap(raid.world), w = raid.world, p = raid.player;
  const scale = 640 / w.size, tw = w.towers.find((q) => q.name === 'Halyard Exchange');
  assert.deepEqual(w.towers.map((q) => q.name).sort(), ['Bobbin Court', 'Gimbal House', 'Halyard Exchange', 'Thimble Galleria']);
  // The full map: every tower's count, inside its own footprint.
  const full = texts(map, raid, true);
  for (const q of w.towers) {
    const hit = full.filter((s) => s.text === `${q.storeys}F` && inFoot(q, s.x / scale, s.y / scale));
    assert.equal(hit.length, 1, `${q.name}: ${q.storeys}F on its footprint`);
    const mark = map.fullSites.find((m) => m.key === `tower:${q.id}`);
    assert.match(t(mark.label), new RegExp(`^${q.name}: ${q.storeys} floors, roof at \\+${q.storeys * 5} m$`));
    assert.equal(hitSite(map.fullSites, mark.px, mark.py, 0).key, mark.key, 'and hovering it says so');
  }
  // The minimap: the count is there once the tower is in range, not from across the district.
  assert.ok(!texts(map, raid, false).some((s) => /^\d+F$/.test(s.text)), 'no tower near the landing');
  Object.assign(p, { x: tw.entry.x, z: tw.entry.z + 3 }); w.place(p);
  assert.ok(texts(map, raid, false).some((s) => s.text === '20F'));
  assert.ok(map.miniSites.some((m) => m.key === `tower:${tw.id}`) && map.miniSites.some((m) => m.kind === 'lift'));
  // Inside, as with ?storey=: the HUD readout is unchanged and both maps show the floor stood on.
  Object.assign(p, { x: tw.layers[0].anchor.x, z: tw.layers[0].anchor.z }); w.place(p);
  assert.ok(jumpStorey(raid, 6)); map.syncStoreys();
  assert.deepEqual(storeyInfo(raid), { name: 'Halyard Exchange', storey: 6, storeys: 20, y: 30, roof: false });
  for (const big of [true, false]) assert.ok(texts(map, raid, big).some((s) => s.text === '7/20F'), big ? 'full map' : 'minimap');
  assert.match(t(map.fullSites.find((m) => m.key === `tower:${tw.id}`).label), /^Halyard Exchange: floor 7 of 20, roof at \+100 m$/);
  assert.ok(texts(map, raid, true).some((s) => s.text === '20F'), 'its twin still shows the whole count');
  // The express plate marked is the one on this storey, if the car stops here at all.
  const liftLabels = () => map.fullSites.filter(m => m.kind === 'lift' && w.pois[m.id].tower === tw.id).map(m => t(m.label)).sort();
  assert.deepEqual(liftLabels(), ['Halyard Exchange: return lift to the street']);
  assert.ok(jumpStorey(raid, tw.mid)); map.syncStoreys(); texts(map, raid, true);
  assert.deepEqual(liftLabels(), ['Halyard Exchange: express lift, street to +50 m', 'Halyard Exchange: return lift to the street']);
  assert.ok(jumpStorey(raid, tw.storeys)); map.syncStoreys();
  assert.ok(storeyInfo(raid).roof && texts(map, raid, true).some((s) => s.text === 'ROOF'));
  assert.match(t(map.fullSites.find((m) => m.key === `tower:${tw.id}`).label), /^Halyard Exchange: on the roof, \+100 m$/);
});

test('a click on any marker follows it; a click on open ground drops a pin; both maps name what the pointer is over', () => {
  const raid = new Raid({ world: ward, seed: 2, mode: 'sandbox' }), map = new Minimap(raid.world), w = raid.world;
  const world = (x, y) => ({ x: x / 640 * w.size, z: y / 640 * w.size }), draw = () => map.drawFull(recorder(), 640, raid);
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

test('clearance captions are on the dash and disappear with either endpoint or the links filter', () => {
  const r = new Raid({ world: ward, seed: 2 }), map = new Minimap(r.world);
  const terminal = r.world.dispatch, ex = r.world.extractions[0];
  for (const p of r.world.pois) if (p.type === 'terminal' && p !== terminal) r.poi[p.id].used = true;
  for (const e of r.world.extractions) if (e) r.poi[e.id].known = e === ex;
  const label = () => texts(map, r, true).find(s => s.text === 'Hack for clearance');
  const l = label(), get = key => map.fullSites.find(s => s.key === key);
  const a = get(`terminal:${terminal.id}`), b = get(`extract:${ex.id}`), dx = b.px-a.px, dy = b.py-a.py;
  assert.ok(l && Math.abs((l.x-a.px)*dy - (l.y-a.py)*dx)/Math.hypot(dx,dy) <= 6, 'caption stays on its offset dash');
  for (const filter of ['terminal','extract','links']) { map.hiddenMarkers.add(filter); assert.equal(label(), undefined); map.hiddenMarkers.delete(filter); }
  map.focusLinks = true; setRoute(r, a); assert.ok(label());
  setRoute(r, get('spindle:0')); assert.equal(label(), undefined);
});
