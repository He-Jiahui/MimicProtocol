// The ward is a single sheet for the whole investigation. Use its named public
// walks, not random spawn rolls: the carrier, people and read posts must survive a return.
import { message } from '../i18n/index.js';
import { BEATS } from './chapter-track.js';
import { SCAN_RANGE } from './data.js';
import { SURF } from './emit.js';
import { findRoute } from './route.js';

export const STREET_COPY = {
  well: 'Pilot Well', arcade: 'Vane Arcade', exchange: 'Bobbin Court forecourt',
  crosscheck: '{lead} is the lead. Check the record at {place} ({n}/3), then bring both accounts to Bobbin Court.',
  compare: 'Both records are in. Read the lift log at Bobbin Court ({n}/3) to set the beacon route from the {lead} lead.',
  selectLead: 'Choose: Well west / Arcade east', readAt: 'Read {place}', wireAt: 'Wire {place}',
  wellLead: 'Follow arrivals: shorter wiring run, scattered first scan', arcadeLead: 'Follow water use: longer wiring run, packed first scan',
  relay1: 'Well junction', relay2: 'Arcade meter',
  read: 'Read the ward post',
  wellRead: 'Pilot Well counted 4,100 arrivals. Only 2,900 people are on the register.',
  arcadeRead: 'Vane Arcade is drawing a third less water. Nobody has registered a move.',
  exchangeRead: 'Bobbin Court sent 61 full lifts up last night. Every car returned empty.',
  choose: 'Choose a carrier at the forecourt. Pilot Well: 15 extra seconds, two scouts, roof lift powered. Vane Arcade: shorter deadline, no scouts, stairs to the roof.',
  wellSocket: 'Tune Pilot Well: longer window, two scouts, roof lift', arcadeSocket: 'Tune Vane Arcade: shorter window, no scouts, roof stairs',
  plant: 'Plant the lasting beacon', online: 'The {lane} carrier is fixed. The {lead} record points to {site}. Plant its relay ({n}/3).',
  trace: 'The three beacons locate a crowd. Scan its knots to identify five disguised Mimics ({n}/5). A trace wakes its target.',
  outer: 'The Well register points to the outer stop. Start with a scattered group, or scan another stop. A trace wakes its target ({n}/5).',
  inner: 'The Arcade meter points to the inner stop. A pulse here can wake a packed group at once. You can scan another stop ({n}/5).',
  knot: 'Scan the beacon contact', safe: 'Speak to a resident', direct: 'Give directions to the Shelter',
  evac: 'Send residents to Shelter ({n}/10). Scan first: each misdirection costs 30 Cash. Assessed: {fine}. The tenth resident releases the crate and starts the intercept clock.',
  wrong: 'That was a Mimic. It heard the route. Command has assessed {fine} Cash.',
  left: 'The Shelter. I can get there. Thank you.',
  race: '{lane} carrier: claim the crate in {s} s. The handset inside can guide a helicopter to Bobbin Court.',
  crate: 'Tag the handset crate for Command', lost: 'Crate intercepted. A replacement arrives on the same carrier in {s} s.',
  secured: 'Handset secured. Command can talk the helicopter onto the roof.',
};
const text = (key, values) => message(STREET_COPY[key], values);
const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
const layoutByWorld = new WeakMap();
const pavement = new Set([SURF.WALK, SURF.ROAD, SURF.ALLEY, SURF.PLAZA, SURF.XWALK_X, SURF.XWALK_Z, SURF.LANE_X, SURF.LANE_Z]);

// Snap within the street flood-fill, on the ground floor, far enough from hard
// geometry for the operator. This also keeps sockets off upper tower layers.
function publicGround(w, at, excluded = [], spacing = 3) {
  const x0 = Math.floor(at.x), z0 = Math.floor(at.z);
  for (let ring = 0; ring <= 72; ring++) {
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const x = x0 + dx + 0.5, z = z0 + dz + 0.5;
      if (x < 1 || z < 1 || x >= w.size - 1 || z >= w.size - 1) continue;
      const q = { x, z };
      if (w.reach[Math.floor(z) * w.size + Math.floor(x)] && w.floorAt(x, z) === 0 &&
          pavement.has(w.surf(x, z)) && w.circleFree(x, z, 1) && excluded.every(p => d(q, p) >= spacing)) return q;
    }
  }
  throw new Error('Missing reachable Chapter 1 street site');
}

export function chapterStreetSites(w) {
  if (layoutByWorld.has(w)) return layoutByWorld.get(w);
  const named = id => w.places.find(p => p.named && p.kind === id);
  const well = publicGround(w, named('well')), arcade = publicGround(w, named('arcade'));
  const exchange = publicGround(w, w.towers.find(t => t.name === 'Bobbin Court').entry);
  const wellSocket = publicGround(w, { x: exchange.x - 4, z: exchange.z }, [exchange], 4);
  const arcadeSocket = publicGround(w, { x: exchange.x + 4, z: exchange.z }, [exchange, wellSocket], 4);
  const relay1 = publicGround(w, { x: well.x, z: (well.z + exchange.z) / 2 });
  const relay2 = publicGround(w, { x: arcade.x + 5, z: arcade.z }, [arcade], 4);
  const knots = [mix(relay2, relay1, 0.08), mix(relay2, relay1, 0.57), mix(relay1, exchange, 0.49)].map(p => publicGround(w, p));
  const queue = publicGround(w, mix(exchange, relay1, 0.4));
  const circle = (center, count) => {
    const sites = [];
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996, radius = 3 + i / 2;
      sites.push(publicGround(w, { x: center.x + radius * Math.cos(a), z: center.z + radius * Math.sin(a) }, sites, 2.3));
    }
    return sites;
  };
  const layout = {
    posts: { well, arcade, exchange }, sockets: { well: wellSocket, arcade: arcadeSocket }, relay1, relay2, knots, queue,
    tracing: knots.flatMap((p, k) => circle(p, k === 2 ? 5 : 4).map((at, i) => ({ id: `trace-${k}-${i}`, knot: k, at, mimic: i < (k === 2 ? 4 : 2) }))),
    evacuation: circle(queue, 13).map((at, i) => ({ id: `resident-${i}`, at, mimic: [1, 6, 9].includes(i) })),
    drops: { well, arcade },
  };
  layoutByWorld.set(w, layout);
  return layout;
}

const prop = (kind, at, active, rest = {}) => ({ kind, x: at.x, z: at.z, active, ...rest });
const target = (at, label) => ({ x: at.x, z: at.z, label });
const closest = (list, p) => list.reduce((a, b) => !a || d(b, p) < d(a, p) ? b : a, null);
const slots = (facts, key) => facts[key] ??= [];
const tell = (raid, key, values) => raid.relay(text(key, values), 'chapter');

function offer(raid, ctx, id, at, label, need, callback) {
  const step = ctx.step;
  return {
    ...target(at, label), key: `ch1:${id}`, r: 2.8, need,
    act() {
      if (ctx.step === step && !raid.over && d(at, raid.player) <= 2.8 && raid.sameLevel(at, raid.player)) callback();
    },
  };
}
function fixedProps(sites, facts, step) {
  const props = Object.entries(sites.posts).map(([id, p]) => prop('post', p, !!facts.intel?.includes(id)));
  if (step >= 2) {
    for (const [id, p] of Object.entries(sites.sockets)) {
      if (!facts.carrier || facts.carrier === id) props.push(prop('beacon', p, facts.carrier === id));
    }
    for (const id of ['relay1', 'relay2']) props.push(prop('beacon', sites[id], !!facts.beacons?.includes(id)));
  }
  return props;
}
export function chapterStreetProps(raid, ctx) {
  return fixedProps(chapterStreetSites(raid.world), ctx.facts, ctx.step);
}

const leads = ['well', 'arcade'];
const nextRelay = facts => (facts.intel?.[0] === 'arcade' ? ['relay2', 'relay1'] : ['relay1', 'relay2'])
  .find(id => !facts.beacons?.includes(id));

// Use the ordered, checkpointed records for both the street and the return brief.
// Pre-survey saves already followed the Well route; keep their relay order.
export function wardSurveyLine(step, facts) {
  const read = facts.intel || [], n = read.length;
  if (step === 1) {
    if (!n) return message(BEATS[0].order, { n });
    if (n < 2) return text('crosscheck', { lead: text(read[0]), place: text(leads.find(id => !read.includes(id))), n });
    return text('compare', { lead: text(read[0]), n });
  }
  if (!facts.carrier) return text('choose');
  return text('online', { lane: text(facts.carrier), lead: text(read[0] || 'well'), site: text(nextRelay(facts)), n: facts.beacons?.length ?? 1 });
}
function survey(raid, ctx, sites, props) {
  const read = slots(ctx.facts, 'intel'), n = read.length;
  const ids = n < 2 ? leads.filter(id => !read.includes(id)) : ['exchange'];
  const offers = ids.map(id => offer(raid, ctx, `intel-${id}`, sites.posts[id], text(n ? 'read' : id + 'Lead'), 2, () => {
    if (read.length !== n || read.includes(id)) return;
    read.push(id); raid.relay(text(id + 'Read'), 'chapterPost');
    if (read.length === 3) ctx.advance(); else ctx.save();
  }));
  // A single route follows whichever open record the operator approaches.
  const id = ids.reduce((near, id) => d(sites.posts[id], raid.player) < d(sites.posts[near], raid.player) ? id : near);
  return { line: wardSurveyLine(1, ctx.facts), fieldAction: n ? text('readAt', { place: text(id) }) : text('selectLead'),
    target: target(sites.posts[id], text(id)), offers, props };
}
function plant(raid, ctx, sites, props) {
  const facts = ctx.facts, online = slots(facts, 'beacons');
  if (!facts.carrier) {
    const offers = Object.entries(sites.sockets).map(([lane, p]) => offer(raid, ctx, `carrier-${lane}`, p, text(lane + 'Socket'), 3, () => {
      if (facts.carrier) return;
      facts.carrier = lane; online.push('carrier'); ctx.save();
    }));
    return { line: wardSurveyLine(2, facts), target: target(sites.posts.exchange, text('exchange')), offers, props };
  }
  const id = nextRelay(facts);
  const go = offer(raid, ctx, id, sites[id], text('plant'), 3, () => {
    if (online.includes(id)) return;
    online.push(id);
    if (online.length === 3) ctx.advance(); else ctx.save();
  });
  return { line: wardSurveyLine(2, facts), fieldAction: text('wireAt', { place: text(id) }), target: go, offers: [go], props };
}

// Stable cast slots are identities, not transient enemy IDs. Only stage a knot
// near the player; the ordinary crowd AI recycles faraway bodies at 140 m.
function contacts(raid, ctx, cast, retired) {
  const actors = ctx.local.actors ??= new Map();
  return cast.filter(q => !retired.includes(q.id)).map(q => {
    let body = actors.get(q.id);
    if (body && !body.dead && !raid.humanLooking(body) && !body.scanned && d(q.at, raid.player) > 35 && d(body, q.at) > 12) {
      actors.delete(q.id); body = null; // The exposed hostile remains in the world, unpaid.
    }
    if ((!body || body.dead) && d(q.at, raid.player) < 80) {
      body = raid.spawnEnemy('mite', q.at.x, q.at.z, { state: q.mimic ? 'disguised' : 'civ', isMimic: q.mimic, flat: true, street: true });
      // This waiting crowd must not stroll to an adjacent block or assimilate a
      // quest resident on the ambient street AI's clock before the player acts.
      Object.assign(body, { noDrop: true, chapterContact: q.id, waitT: Infinity, habit: null, nextTake: Infinity, alertAt: raid.time });
      actors.set(q.id, body);
    }
    return { ...q, body: body && !body.dead ? body : null };
  });
}
function scanBody(raid, e) {
  raid.scanMark(e, false);
  // Only the scan identifies a hidden body. A kill cannot stand in for it.
  if (e.isMimic) raid.reveal(e, true);
}
function trace(raid, ctx, sites, props) {
  const seen = slots(ctx.facts, 'traced'), cast = contacts(raid, ctx, sites.tracing, seen);
  // Mark the tram stop, never which face will test positive. If an early shot
  // breaks cover, guide to another knot before inviting the player to return.
  const hidden = cast.filter(c => c.mimic && (!c.body || raid.humanLooking(c.body)));
  const next = hidden.length ? hidden : cast.filter(c => c.mimic);
  const lead = ctx.facts.intel?.[0];
  const firstKnot = lead === 'well' ? 0 : lead === 'arcade' ? 2 : null;
  const followLead = !seen.length && hidden.some(c => c.knot === firstKnot);
  const at = followLead ? sites.knots[firstKnot] : closest(next.map(c => sites.knots[c.knot]), raid.player);
  return {
    fieldAction: 'Scan the contact',
    line: text(followLead ? (firstKnot === 0 ? 'outer' : 'inner') : 'trace', { n: seen.length }), target: target(at, text('knot')), offers: [], props,
    scan() {
      if (ctx.step !== 3) return;
      let changed = false;
      for (const { id, body } of cast) {
        if (!body || body.dead || !raid.humanLooking(body) || d(raid.player, body) > SCAN_RANGE) continue;
        scanBody(raid, body);
        if (body.isMimic && !seen.includes(id) && seen.length < 5) { seen.push(id); changed = true; }
      }
      if (seen.length === 5) ctx.advance(); else if (changed) ctx.save();
    },
  };
}
function walkOut(raid, e) {
  const home = raid.world.insertion, route = findRoute(raid, e.x, e.z, { ...home, reach: 3 });
  e.chapterWalk = route.ok ? route.path.slice(1) : [home];
  Object.assign(e, { state: 'civ', waitT: 0, helpUntil: 0, caller: null, soldier: false, habit: null, chapterExitAt: raid.time + 22 });
}
function departing(raid) {
  for (const e of raid.enemies) if (!e.dead && e.chapterWalk) {
    while (e.chapterWalk.length && d(e, e.chapterWalk[0]) < 1.8) e.chapterWalk.shift();
    if (!e.chapterWalk.length || raid.time >= e.chapterExitAt) { e.dead = true; continue; }
    const next = e.chapterWalk[0]; Object.assign(e, { tx: next.x, tz: next.z, waitT: 0, stuckT: 0 });
  }
}
function evacuate(raid, ctx, sites, props) {
  const facts = ctx.facts, sent = slots(facts, 'directed'), wrong = slots(facts, 'wrong'), ruledOut = slots(facts, 'ruledOut');
  const cast = contacts(raid, ctx, sites.evacuation, [...sent, ...wrong, ...ruledOut]);
  const offers = cast.filter(c => c.body && raid.humanLooking(c.body)).map(({ id, body }) => offer(raid, ctx, id, body, text('direct'), 0, () => {
    if (body.dead || wrong.includes(id) || sent.includes(id) || !raid.humanLooking(body)) return;
    if (body.isMimic) {
      wrong.push(id); scanBody(raid, body); tell(raid, 'wrong', { fine: wrong.length * 30 }); ctx.save();
      return;
    }
    sent.push(id); walkOut(raid, body);
    if (sent.length === 1) raid.say(text('left'), { key: 'chapter', speaker: 'resident', kind: 'moment', valid: () => ctx.step === 4 });
    if (sent.length === 10) ctx.advance(); else ctx.save();
  }));
  return {
    // Let the first transfer stand unaided. An actual misdirection brings back
    // the scanner reminder only while another unclassified impostor remains.
    fieldAction: wrong.length && cast.some(c => c.mimic) ? 'Scan the crowd first' : null,
    line: text('evac', { n: sent.length, fine: wrong.length * 30 }), target: target(sites.queue, text('safe')), offers, props,
    scan() {
      if (ctx.step !== 4) return;
      let changed = false;
      for (const { id, body } of cast) {
        if (!body || body.dead || !raid.humanLooking(body) || d(body, raid.player) > SCAN_RANGE) continue;
        scanBody(raid, body);
        if (body.isMimic && !ruledOut.includes(id)) { ruledOut.push(id); changed = true; }
      }
      if (changed) ctx.save();
    },
  };
}
function scouts(raid, at, n) {
  const guards = [];
  for (let i = 0; i < n; i++) {
    const p = publicGround(raid.world, { x: at.x + 4 * Math.cos(i), z: at.z + 4 * Math.sin(i) });
    const e = raid.spawnEnemy(i === 5 ? 'skitter' : 'walker', p.x, p.z, { flat: true });
    e.noDrop = true;
    guards.push(e);
  }
  // The interceptors guard a shipment, not the climb after it. Break off the
  // chase at the edge of the lane; resume only if the operator comes back.
  const watch = () => {
    if (raid.over) return;
    const away = d(raid.player, at);
    for (const e of guards) if (!e.dead) {
      if (away > 90) { e.dead = true; continue; }
      if (away > 32 && e.state === 'hunt') {
        e.windupT = 0; raid.cancelTele(e); e.leap = null; e.state = 'static';
      } else if (away < 27 && e.state === 'static') e.state = 'hunt';
    }
    if (guards.some(e => !e.dead)) raid.after(0.5, watch);
  };
  raid.after(0.5, watch);
}

function courier(raid, ctx, sites, props, dt) {
  const facts = ctx.facts, at = sites.drops[facts.carrier], lane = text(facts.carrier);
  if (!facts.dropWindow) {
    const path = findRoute(raid, raid.player.x, raid.player.z, { ...at, reach: 3 });
    const meters = path.ok ? path.length : d(raid.player, at);
    const ordinary = Math.min(120, Math.max(60, meters / 4.2 + 25));
    const margin = (facts.carrier === 'well' ? 15 : 0) + Math.min(45, (facts.intercepts || 0) * 15);
    facts.dropWindow = { remaining: ordinary + margin, retry: 0 };
    ctx.local.guarded = false;
    ctx.save();
  }
  const window = facts.dropWindow;
  const base = {
    target: target(at, text('crate')), offers: [],
    props: [...props, prop('crate', at, true, { opened: window.retry > 0 })],
  };
  // Mutate the in-memory clock continuously. Checkpoint every five active
  // seconds plus each transition; never bill wall time, a pause, or a map read.
  const saveClock = () => {
    ctx.local.sinceSave = (ctx.local.sinceSave || 0) + dt;
    if (ctx.local.sinceSave >= 5) { ctx.local.sinceSave = 0; ctx.save(); }
  };
  if (window.retry > 0) {
    window.retry = Math.max(0, window.retry - dt);
    if (!window.retry) { delete facts.dropWindow; ctx.save(); }
    else saveClock();
    return { ...base, line: text('lost', { s: Math.ceil(window.retry) }) };
  }
  if (facts.carrier === 'well' && !ctx.local.guarded && d(raid.player, at) < 45) {
    scouts(raid, at, 2); ctx.local.guarded = true;
  }
  const id = 'claim-handset';
  if (!(raid.interactKey === `ch1:${id}` && d(raid.player, at) <= 2.8 && raid.sameLevel(at, raid.player))) window.remaining -= dt;
  if (window.remaining <= 0) {
    window.retry = 20; facts.intercepts = (facts.intercepts || 0) + 1;
    scouts(raid, at, 6); ctx.save();
    return { ...base, line: text('lost', { s: 20 }) };
  }
  saveClock();
  const go = offer(raid, ctx, id, at, text('crate'), 3, () => {
    if (window !== facts.dropWindow || window.retry > 0 || window.remaining <= 0 || facts.supply) return;
    facts.supply = facts.carrier; delete facts.dropWindow;
    tell(raid, 'secured'); ctx.advance();
  });
  return { ...base, line: text('race', { s: Math.ceil(window.remaining), lane }), offers: [go] };
}

const streetSteps = [survey, plant, trace, evacuate, courier];
export function streetFrame(raid, ctx, dt = 0) {
  const sites = chapterStreetSites(raid.world), props = fixedProps(sites, ctx.facts, ctx.step);
  if (ctx.step >= 4) departing(raid);
  return streetSteps[ctx.step - 1](raid, ctx, sites, props, dt);
}
