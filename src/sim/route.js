// Walking guidance to an activity from the same reveal list as the map and tracker.
import { DISTRICTS } from './districts.js';
import { nestTargets, gatePoint } from './nest.js';
import { jobTargets, jobTargetOn, exitInfo } from './jobs.js';
import { eventTargets, eventTargetOn } from './events.js';
import { orderHave, orderTargets, orderTargetOn } from './contracts.js';
import { BLOCK } from './data.js';
import { doorPlace } from './doors.js';
import { message } from '../i18n/index.js';
import { objectiveTargets } from './map-objectives.js';
import { arenaOutside } from './boss.js';
import { navMesh, traversable, corridor, shortcut, walkingPath } from './navmesh.js';
import { recastPath, recastVersion } from './recast-path.js';
import { landmarkTargets, pinTargets, addPin, removePin } from './landmarks.js';

export const ROUTE_EVERY = 0.5; // tuning guess: maximum delay to re-anchor a moving route
const SURVEY = 110;
// Tuning guess: a coarse mesh that sends the operator this far around a narrow
// opening merits a second search on the exact doorway geometry.
const DETOUR_RATIO = 1.35;
const pathLength = path => path.reduce((n, p, i) => n + (i ? distance(path[i - 1], p) : 0), 0);
const NO_WAY = 'No surveyed way through';
const PARKED = 'Route paused until back on foot';
const SEALED = 'No walking route while the arena is sealed';
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A solid fixture can be used from beside it. Its approach must share its floor
// and see the fixture; a generous interaction radius never projects through a wall.
function nearSite(w, x, z, t) {
  const d = Math.hypot(x - t.x, z - t.z);
  // Nests trigger anywhere inside their zone in this block, even when a building
  // occupies the centre. The walk ends on public ground inside the actual trigger.
  if (t.kind === 'nest') return d < t.reach && w.blockIndex(x, z) === w.blockIndex(t.x, t.z);
  return d <= (t.reach ?? 1.5) && w.floorAt(x, z) === w.floorAt(t.x, t.z)
    && w.walkLine(x, z, t.x, t.z) && w.raycast(x, z, t.x, t.z) >= 1;
}
function approaches(raid, mesh, t, radius) {
  const w = raid.world, goals = new Map(), face = mesh.at(t.x, t.z);
  if (t.kind !== 'nest' && face && (traversable(raid, face) && w.circleFree(t.x, t.z, radius) || t.kind === 'door' && face.gate === t.id + 1)) {
    goals.set(face, { x: t.x, z: t.z });
  } else if (t.kind === 'nest' || w.cell(t.x, t.z) === 2 || face && traversable(raid, face)) {
    const r = t.reach ?? 1.5;
    for (let z = Math.max(0, Math.floor(t.z - r)); z <= Math.min(w.size - 1, Math.floor(t.z + r)); z++) {
      for (let x = Math.max(0, Math.floor(t.x - r)); x <= Math.min(w.size - 1, Math.floor(t.x + r)); x++) {
        const q = { x: x + 0.5, z: z + 0.5 }, p = mesh.at(q.x, q.z);
        if (!traversable(raid, p) || !nearSite(w, q.x, q.z, t)) continue;
        if (!goals.has(p) || distance(q, t) < distance(goals.get(p), t)) goals.set(p, q);
      }
    }
  }
  return goals;
}

function failure(target, origin, reason) {
  return { target, ok: false, arrived: false, path: [], blocked: null, reason, length: 0, straight: distance(origin, target) };
}
export function findRoute(raid, sx, sz, target) {
  const w = raid.world, mesh = navMesh(w, w.meshVer), start = mesh.at(sx, sz), origin = { x: sx, z: sz }, r = raid.player.r;
  const arena = raid.bossArena?.sealed && raid.bossArena;
  if (arena && arenaOutside(arena, target.x, target.z, -0.6)) return failure(target, origin, SEALED);
  const seat = raid.driving && raid.driving.x === sx && raid.driving.z === sz;
  if (!traversable(raid, start) || (!seat && !w.circleFree(sx, sz, r - 1e-7))) return failure(target, origin, seat ? NO_WAY : PARKED);
  const goals = approaches(raid, mesh, target, r);
  // A solid fixture or area trigger can have several legal approaches. Search them
  // together on the exact mesh. Walks between levels also use the authored stair portals.
  const goalFace = mesh.at(target.x, target.z);
  const approach = goals.get(goalFace);
  const exactTarget = approach && approach.x === target.x && approach.z === target.z;
  let path = exactTarget && goalFace.floor === start.floor && traversable(raid, goalFace)
    ? recastPath(mesh, origin, approach, (a, b) => shortcut(raid, mesh, a, b, r)) : null;
  let walker = path ? 'recast' : 'grid';
  let blocked = null;
  if (!path || pathLength(path) > DETOUR_RATIO * distance(origin, approach) || (arena && path.some(q => arenaOutside(arena, q.x, q.z, -0.6)))) {
    walker = 'grid';
    const route = corridor(raid, mesh, start, goals);
    if (!route) return failure(target, origin, NO_WAY);
    ({ path, blocked } = walkingPath(raid, mesh, route, origin, r));
  }
  if (arena && path.some(q => arenaOutside(arena, q.x, q.z, -0.6))) return failure(target, origin, SEALED);
  const length = pathLength(path);
  return { target, walker, ok: !blocked, arrived: !blocked && nearSite(w, sx, sz, target), path, blocked,
    reason: blocked ? blockReason(raid, blocked) : null, length, straight: distance(origin, target) };
}

function blockReason(raid, b) {
  const d = raid.world.doors[b.door], st = raid.doors[b.door];
  if (b.state === 'jammed') return 'Jammed shutter: press E to force it (loud)';
  if (b.state === 'dead') return 'Dead lift: out of service, no way through';
  if (raid.keys.has(d.id)) return 'Locked door: use your key to open it';
  if (st.lead && d.key >= 0) { const c = raid.world.containers[d.key]; return message('Locked door: the key is kept in {ref}', { ref: raid.world.refAt(c.x, c.z) }); }
  return 'Locked door: it needs its key';
}

// ---- known activities ----
export function extractLabel(raid, poi, { cond } = exitInfo(raid, poi)) {
  return cond ? message('{name}: {cond}', { name: message(poi.name), cond: typeof cond === 'string' ? message(cond) : cond }) : message(poi.name);
}
function lairTarget(raid, poi) {
  if (!poi || !raid.poi[poi.id].known || raid.poi[poi.id].used || raid.bossKilled) return null;
  const g = gatePoint(raid, poi);
  return { kind: 'boss', id: poi.id, x: g.x, z: g.z, reach: 2.5, label: message('{name} (lair gate)', { name: message(poi.name) }) };
}
function exitTarget(raid, q) {
  return { kind: 'extract', id: q.id, key: `extract:${q.id}`, x: q.x, z: q.z, reach: Math.max(2, (q.r || 6) - 1.5), label: extractLabel(raid, q) };
}
// Everything the operator knows of and could be led to, nearest first.
export function routeTargets(raid) {
  const w = raid.world, p = raid.player, out = [], seen = raid.surveyed || new Set();
  if (raid.chapter) return [raid.chapter.target, ...pinTargets(raid)].filter(Boolean);
  if (raid.approach) {
    const a = raid.approach;
    if (a.step === 'contact') return [{kind:'training', id:'contact', key:'training:contact', ...a.at, reach:5, label:'Street contact'}];
    out.push({kind:'terminal', id:a.terminal.id, key:`terminal:${a.terminal.id}`, x:a.terminal.x, z:a.terminal.z, reach:2, label:'Intel Terminal'});
    return out.concat(w.extractions.filter(q => q && raid.poi[q.id].known).map(q => exitTarget(raid, q)));
  }
  for (const poi of w.pois) {
    const st = raid.poi[poi.id], ref = w.refAt(poi.x, poi.z);
    if (poi.type === 'extract' && st.known) out.push(exitTarget(raid, poi));
    else if (poi.type === 'passage') out.push({ kind: 'passage', id: poi.id, x: poi.x, z: poi.z, reach: 1.8, label: message('{gate} to {district}', { gate: message(poi.name), district: message(DISTRICTS[w.nextDistrict].name) }) });
    else if (poi.type === 'boss') { const gate = lairTarget(raid, poi); if (gate) out.push(gate); }
    else if (poi.type === 'broker' && st.known) out.push({ kind: 'broker', id: poi.id, x: poi.x, z: poi.z, reach: 2.6, label: message('{name}, {ref}', { name: message(poi.name), ref }) });
    else if (!st.used && seen.has(poi.id)) {
      const name = { terminal: 'Intel Terminal', shrine: 'Signal Shrine', cache: 'Supply Cache', nest: 'Nest' }[poi.type];
      if (name) out.push({ kind: poi.type, id: poi.id, x: poi.x, z: poi.z, reach: poi.type === 'nest' ? poi.r : 2, label: message('{name}, {ref}', { name: message(name), ref }) });
    }
  }
  for (const c of w.containers) if (raid.cont[c.id].hostKnown && !raid.cont[c.id].opened) out.push({ kind: 'container', id: c.id, x: c.x, z: c.z, reach: 2, label: message('Marked Host, {ref}', { ref: w.refAt(c.x, c.z) }) });
  for (const d of w.doors) {
    const st = raid.doors[d.id];
    if (st.state !== 'locked') continue;
    if (st.seen || st.lead || raid.keys.has(d.id)) out.push(doorTarget(raid, d));
    if (!raid.keys.has(d.id) && st.lead && d.key >= 0) out.push(leadTarget(raid, d));
  }
  // A mainline lesson holds field jobs and the lair's fittings off the list until its handoff.
  out.push(...objectiveTargets(raid), ...(raid.quiet ? [] : [...jobTargets(raid), ...nestTargets(raid)]));
  out.push(...eventTargets(raid));
  out.push(...orderTargets(raid));
  // The operator's own pins are ordinary targets: listed, cycled and followed like the rest.
  out.push(...pinTargets(raid));
  for (const o of out) o.key = `${o.kind}:${o.id}`;
  return out.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
}
// Everything on the map that can be followed: the known activities and pins above, and the
// surveyed landmarks (named places, ways underground, lifts, mall towers). The landmarks are
// chosen on the map; they stay out of the activity list and the G cycle.
export const mapTargets = (raid) => [...routeTargets(raid), ...landmarkTargets(raid), ...[commTarget(raid)].filter(Boolean)];
// Drop a pin at a point of the map and follow it; take one away, and the route with it.
export function placePin(raid, x, z) {
  const pin = addPin(raid, x, z);
  if (!pin.refused) setRoute(raid, { key: `pin:${pin.id}` });
  return pin;
}
export function dropPin(raid, id) {
  if (!removePin(raid, id)) return false;
  raid.route?.pinGuides?.delete(Number(id));
  if (raid.route?.target?.key === `pin:${id}`) setRoute(raid, null);
  return true;
}
// With a key, track its unopened door. A notice tracks the block until Scan Pulse locates the container.
const doorTarget = (raid, d) => ({ kind: 'door', id: d.id, key: `door:${d.id}`, x: d.x, z: d.z, reach: 1.6, los: false, label: raid.keys.has(d.id) ? message('Locked door for your key, {ref}', { ref: d.ref }) : doorPlace(d) });
function leadTarget(raid, d) {
  const c = raid.world.containers[d.key];
  const w = raid.world, ref = w.refAt(c.x, c.z);
  const lead = { kind: 'lead', id: d.id, key: `lead:${d.id}`, linkTo: `door:${d.id}`, label: message('Key lead, {ref}', { ref }) };
  if (raid.doors[d.id].keyLocated) return { ...lead, x: c.x, z: c.z, reach: 2 };
  const b = w.blockIndex(c.x, c.z);
  const center = { x: ((b % w.n) + 0.5) * BLOCK, z: (Math.floor(b / w.n) + 0.5) * BLOCK };
  // Pick public pavement using only the *block*. A different drawer in the same block must give the same pin.
  const distance = (q) => Math.hypot(q.x - center.x, q.z - center.z);
  const approach = w.blocks[b].ped.reduce((best, q) => !best || distance(q) < distance(best) ? q : best, null) || center;
  return { ...lead, x: approach.x, z: approach.z, reach: 9, los: false };
}
// Is a followed target still something to go to?
function stillOn(raid, T) {
  switch (T.kind) {
    case 'extract': return raid.poi[T.id].known;
    case 'passage': return true;
    case 'boss': return raid.poi[T.id].known && !raid.poi[T.id].used && !raid.bossKilled;
    case 'terminal': case 'cache': case 'shrine': case 'nest': return !raid.poi[T.id].used;
    case 'container': return raid.cont[T.id].hostKnown && !raid.cont[T.id].opened;
    case 'door': return raid.doors[T.id].state === 'locked';
    case 'lead': return raid.doors[T.id].state === 'locked';
    case 'spindle': return nestTargets(raid).some((s) => s.id === T.id);
    case 'jobbox': case 'patients': case 'job': case 'jobradio': case 'jobramp': case 'jobshelter': return jobTargetOn(raid, T);
    case 'event': return eventTargetOn(raid, T) && raid.evts.list[T.id].state !== 'hidden';
    case 'order': case 'cell': return orderTargetOn(raid, T);
    case 'pin': return (raid.pins || []).some((p) => p.id === T.id);
    default: return true;
  }
}

function routeState(raid) { return raid.route || (raid.route = { target: null, result: null, t: 0, ver: -1, surveyT: 0 }); }

// Follow a target from routeTargets, or none to dismiss the route. The HUD announces
// a choice the player made; the raid's own changes come with their own toast (quiet).
export function setRoute(raid, target, quiet = false) {
  const R = routeState(raid);
  // Resolve stale map buttons and external site providers by known key, never by
  // caller-supplied coordinates. Hidden, finished or expired pins cannot be tracked.
  R.target = target ? mapTargets(raid).find(t => t.key === target.key) || null : null;
  R.result = null; R.t = 0; R.ver = -1;
  if (R.target) {
    refresh(raid, R);
    if (R.target.kind === 'pin') {
      R.pinGuides ??= new Map();
      R.pinGuides.set(R.target.id, { target: R.target, result: R.result, t: ROUTE_EVERY,
        originX: R.originX, originZ: R.originZ });
    }
  }
  raid.emit({ t: 'route', target: R.target, quiet });
  return R.target;
}
function canGuide(raid) {
  const p = raid.player;
  return !p.hidden && !p.falling && !p.fell && (!!raid.driving || (!p.inVehicle && raid.world.cell(p.x, p.z) === 0));
}
function refresh(raid, R) {
  const p = raid.player, parked = !canGuide(raid), sealed = !!raid.bossArena?.sealed;
  if (!parked) { const origin = raid.driving || p; R.originX = origin.x; R.originZ = origin.z; }
  const x = R.originX, z = R.originZ, target = R.target;
  R.t = ROUTE_EVERY;
  if (R.result && R.recastVersion === recastVersion && R.x === x && R.z === z && R.tx === target.x && R.tz === target.z &&
      R.ver === raid.doorVer && R.trafficVer === raid.world.trafficVer && R.sealed === sealed && R.parked === parked) return;
  Object.assign(R, { x, z, tx: target.x, tz: target.z, ver: raid.doorVer, trafficVer: raid.world.trafficVer, sealed, parked });
  R.result = x === undefined ? failure(target, p, PARKED) : findRoute(raid, x, z, target);
  R.recastVersion = recastVersion;
  if (parked) R.result.parked = true;
  if (raid.driving) R.result.driving = true;
}
// Next known activity after the current one, nearest first; past the last, none.
export function cycleRoute(raid, list = routeTargets(raid)) {
  const cur = routeState(raid).target;
  if (!list.length) { raid.toast('Nothing known to follow yet', '#98adb3'); return null; }
  const i = cur ? list.findIndex((o) => o.key === cur.key) : -1;
  return setRoute(raid, i + 1 < list.length ? list[i + 1] : null);
}

// Each held Relay contract can guide one walk. Site discovery and progress stay with the order.
export function nextOrderSite(raid, order) {
  if (orderHave(raid, order) >= order.left) return null;
  if (order.type === 'boss') return lairTarget(raid, raid.world.pois.find(poi => poi.type === 'boss'));
  let nearest = null;
  for (const site of orderTargets(raid, order)) {
    if (!nearest || distance(site, raid.player) < distance(nearest, raid.player)) nearest = site;
  }
  return nearest;
}

function refreshOrderRoute(raid, order) {
  const routes = routeState(raid).orders ??= new Map();
  const target = nextOrderSite(raid, order);
  if (!target) { routes.delete(order.id); return null; }
  let guide = routes.get(order.id);
  if (!guide || guide.target.id !== target.id) {
    guide = {};
    routes.set(order.id, guide);
  }
  guide.target = target;
  refresh(raid, guide);
  return guide;
}

export function selectOrderRoute(raid, id) {
  const order = raid.ops?.list.find(c => c.id === id);
  return order ? refreshOrderRoute(raid, order) : null;
}

export function updateOrderRoutes(raid, dt) {
  if (!raid.ops?.list.length) return;
  const R = routeState(raid);
  R.orderT = dt === undefined ? 0 : (R.orderT || 0) - dt;
  const due = R.orderT <= 0, parked = !canGuide(raid);
  if (due) R.orderT = ROUTE_EVERY;
  for (const order of raid.ops.list) {
    const g = R.orders?.get(order.id);
    // Discovery and movement use the normal walking cadence. A consumed site drops this tick.
    if (due || (g && (!stillOn(raid, g.target) || orderHave(raid, order) >= order.left ||
        g.ver !== raid.doorVer || g.parked !== parked || g.sealed !== !!raid.bossArena?.sealed))) {
      refreshOrderRoute(raid, order);
    }
  }
}

// The burst channel has its own target and walk; G and X only change the followed route.
// A one-way crossing leaves the old sites behind, but the call still owns its time slot.
export function commTarget(raid) {
  const m = raid.comms?.active;
  return m && m.district === raid.districtStep ? m.steps[m.step] : null;
}

function updateCommRoute(raid, dt, parked) {
  const c = raid.comms, target = commTarget(raid);
  if (!target) { if (c) c.guide = null; return; }
  if (c.guide?.target !== target) c.guide = { target, t: 0 };
  const g = c.guide;
  if ((g.t -= dt) <= 0 || g.ver !== raid.doorVer || g.parked !== parked || g.sealed !== !!raid.bossArena?.sealed) refresh(raid, g);
}

// Pin walks belong to this district. Spread replans across simulation steps when several
// expire together. Following a pin already supplies its foreground walk.
function updatePinGuides(raid, route, dt) {
  if (!route.pinGuides?.size) return;
  let refreshed = false;
  for (const guide of route.pinGuides.values()) {
    if (guide.target.key === route.target?.key) {
      guide.result = route.result; guide.originX = route.originX; guide.originZ = route.originZ;
    } else if ((guide.t -= dt) <= 0 && !refreshed) {
      refresh(raid, guide); refreshed = true;
    }
  }
}

export function updateRoute(raid, dt) {
  const R = routeState(raid), p = raid.player, w = raid.world;
  if ((R.surveyT -= dt) <= 0) {
    R.surveyT = 0.5;
    const seen = raid.surveyed || (raid.surveyed = new Set());
    for (const poi of w.pois) if (Math.abs(poi.x - p.x) < SURVEY && Math.abs(poi.z - p.z) < SURVEY) seen.add(poi.id);
  }
  const parked = !canGuide(raid);
  if (!parked) { const origin = raid.driving || p; R.originX = origin.x; R.originZ = origin.z; }
  updateCommRoute(raid, dt, parked);
  updateOrderRoutes(raid, dt);
  updatePinGuides(raid, R, dt);
  if (!R.target) return;
  // A target that is used up, opened or unlocked ends the route. Finding the key turns
  // a lead into a route to its door.
  if (!stillOn(raid, R.target)) {
    const t = R.target, job = raid.jobs?.list[t.id];
    const expired = t.kind === 'event' && raid.evts.list[t.id]?.state !== 'done' ||
      t.kind.startsWith('job') && (job?.state === 'failed' || job?.gone);
    setRoute(raid, null, true); raid.toast(expired ? 'Tracked site is no longer available' : 'Route complete', '#8ff0dc'); return;
  }
  if (R.target.kind === 'lead' && raid.keys.has(R.target.id)) { setRoute(raid, doorTarget(raid, w.doors[R.target.id]), true); raid.toast('Key in hand: route to its door', '#8ff0dc'); }
  R.t -= dt;
  if (R.t > 0 && R.ver === raid.doorVer && R.sealed === !!raid.bossArena?.sealed && R.parked === parked) return;
  // Also handles new known-site kinds and moving anchors without a second registry.
  const live = mapTargets(raid).find(t => t.key === R.target.key);
  if (!live) { setRoute(raid, null, true); return; }
  R.target = live;
  refresh(raid, R);
}

// The stretch of the route ahead of (x, z): from the nearest point on the line to the
// next turn, at most max metres. next: the point after that turn, if any.
export function routeAhead(result, x, z, max = 24) {
  const P = result && result.path;
  if (!P || P.length < 2) return null;
  let bi = 0, bd = Infinity, bt = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), px = a.x + dx * t - x, pz = a.z + dz * t - z;
    if (px * px + pz * pz < bd) { bd = px * px + pz * pz; bi = i; bt = t; }
  }
  const a = P[bi], b = P[bi + 1], x0 = a.x + (b.x - a.x) * bt, z0 = a.z + (b.z - a.z) * bt, len = Math.hypot(b.x - x0, b.z - z0);
  return { index: bi, x0, z0, x1: b.x, z1: b.z, len, max: Math.min(max, len), next: P[bi + 2] || null, last: bi + 1 === P.length - 1 };
}
