import { activeEvents, EVENT, eventRunning, needsEventSlot } from '../sim/events.js';

// Every destination comes from the caller's disclosed, filtered markers. The only
// other endpoint is the operator, for a bearing or an action at the destination itself.
export const linkColors = { clearance: '#83f1ad', lair: '#c7aeff', key: '#fff1b6', job: '#ffc68b', intel: '#9cdfff', bearing: '#c3cdd3' };

export function fieldContractAt(raid, site) {
  switch (site.kind) {
    case 'terminal': return 'intel';
    case 'container': return 'search';
    case 'lead': return raid.doors[site.id].keyLocated ? 'search' : null;
    case 'cell': return !raid.cont[site.id].opened ? 'search' : null;
    case 'jobradio': return !raid.cont[raid.jobs.list[site.id].radio]?.opened ? 'search' : null;
    case 'order': return raid.ops.marks.find(m => m.id === site.id)?.kind === 'purge' ? 'elites' : null;
    case 'passage': return !raid.gateCleared ? 'elites' : null;
    case 'elite': case 'guard': case 'nest': return 'elites';
    case 'event': {
      const e = raid.evts.list[site.id];
      return e.kind === 'greed' || (e.kind === 'siren' && raid.nl >= 0.5) ? 'elites' : null;
    }
    default: return null;
  }
}
const fieldLabel = { intel: 'Hack for clearance', search: 'Search for clearance', elites: 'Hunt for clearance' };
const partLabel = { jobradio: 'Return radio', jobramp: 'Clear ramp', jobbox: 'Return float box', guard: 'Defeat guard to pass',
  load: 'Cut sac to stagger Matron', cyst: 'Break cyst to surface Matron', roost: 'Sound beacon to wake Regent', fitting: 'Seat recovered fitting', packet: 'Deliver packet' };

export function visibleLinks(raid, sites, operator) {
  const byKey = new Map(sites.map(s => [s.key, s]));
  const exits = sites.filter(s => s.kind === 'extract'), gate = sites.find(s => s.kind === 'boss');
  const jobs = sites.filter(s => s.kind === 'job' && raid.jobs.list[s.id].state !== 'done');
  const van = jobs.find(s => raid.jobs.list[s.id].kind === 'van');
  const orders = raid.ops?.list || [], pending = id => id && raid.contracts?.some(c => c.id === id && c.have < c.need);
  const clearance = raid.mode === 'raid' && !raid.extractUnlocked;
  const events = sites.filter(s => s.kind === 'event');
  const waiting = activeEvents(raid) >= EVENT.MAX_ACTIVE ? events.filter(s => {
    const e = raid.evts.list[s.id]; return e.state === 'known' && needsEventSlot(e);
  }) : [];
  const links = [], paired = new Set();
  const add = (from, to, label, kind) => {
    if (!from || !to || from === to) return;
    links.push([from, to, label, kind]); paired.add(from); paired.add(to);
  };
  for (const s of sites) {
    const other = byKey.get(s.linkTo), j = s.kind === 'job' && raid.jobs.list[s.id];
    const m = s.kind === 'order' && raid.ops.marks.find(m => m.id === s.id);
    const boat = j?.kind === 'relay' && other;
    if (boat) add(s, boat, 'Call dock boat', 'job');
    if (clearance) {
      const field = fieldContractAt(raid, s);
      const hunt = field === 'elites' && orders.some(o => o.type === 'hunt' && o.gained < o.left && o.sector === raid.sectorAt(s.x, s.z));
      let label;
      if (s.kind === 'jobshelter') label = 'Escort for clearance';
      else if (j && j.state !== 'done') label = 'Finish job for clearance';
      else if (m || (s === gate && orders.some(o => o.type === 'boss' && o.gained < o.left))) label = 'Finish contract for clearance';
      else if (pending(field) || hunt) label = fieldLabel[field];
      if (label) for (const ex of exits) if (ex !== boat) add(s, ex, label, 'clearance');
    }
    if (s.kind === 'terminal') for (const job of jobs) add(s, job, 'Lists field jobs', 'intel');
    if (j?.kind === 'escort') add(s, van, '2 stars: longer boarding', 'job');
    if (s.kind === 'jobshelter') add(other, s, 'Escort patients', 'job');
    if (partLabel[s.kind]) add(s, other, partLabel[s.kind], ['load', 'cyst', 'roost', 'fitting'].includes(s.kind) ? 'lair' : 'job');
    if (s.kind === 'spindle') {
      const station = raid.nest.sites[s.id];
      add(s, gate, station.taken ? 'Fitting held · scan for bearing' : station.bearing !== null ? 'Collect fitting' : 'Fitting or bearing', 'lair');
    }
    if (!raid.lair && (s.kind === 'cell' || (m?.kind === 'survey' && m.order.sector === 0))) add(s, gate, 'Powers future rite', 'lair');
    if (s.kind === 'lead' || s.kind === 'foundkey') add(s, other, s.kind === 'foundkey' ? 'Key fits door' : 'Find door key', 'key');
    if (s.kind === 'event') {
      const e = raid.evts.list[s.id], stock = e.stock?.key;
      if (e.kind === 'clerk' && e.stockSeen && stock && (stock.left && !raid.keys.has(stock.door) || !stock.left && raid.keySource.get(stock.door) === 'bought'))
        add(s, byKey.get(`door:${stock.door}`), stock.left ? 'Sells door key' : 'Key fits door', 'key');
      if (eventRunning(e)) for (const next of waiting) add(s, next, 'Frees event slot', 'job');
    }
    if (s.kind === 'fight') {
      for (const dest of sites) if (dest.kind === 'extract' || dest.kind === 'passage' || (dest.kind === 'job' && raid.jobs.list[dest.id].ready)) add(s, dest, 'End fight to leave', 'clearance');
    }
    if (s.kind === 'training' && raid.script?.blockExtract) for (const ex of exits) add(s, ex, 'Finish training', 'clearance');
    // At the rail and flare pad the prerequisite is local, with no second site to reveal.
    if (operator && raid.mode === 'raid' && s.kind === 'extract') {
      const idx = raid.world.pois[s.id].idx;
      if (idx === 3 && raid.jobs.flare !== 2) add(operator, s, raid.jobs.flare ? 'Await dropship' : 'Fire flare at pad', 'job');
      if (idx === 2) add(operator, s, 'Board during train stop', 'job');
    }
  }
  // The walking planner can identify an actual intervening lock. Connect that lock
  // only if its pin and the chosen objective are both independently on this map.
  const seenWalks = new Set();
  for (const guide of [raid.route, raid.comms?.guide, ...(raid.route?.orders?.values() || []), ...(raid.route?.pinGuides?.values() || [])]) {
    const block = guide?.result?.blocked, target = guide?.target;
    if (block?.state !== 'locked' || !target) continue;
    const door = byKey.get(`door:${block.door}`), dest = byKey.get(target.key || `${target.kind}:${target.id}`);
    if (!door || !dest || seenWalks.has(dest)) continue;
    add(door, dest, 'Unlock door on route', 'key'); seenWalks.add(dest);
  }
  if (operator) for (const s of sites) {
    if (!paired.has(s) && (['boss', 'spindle', 'event', 'lead', 'foundkey', 'comm', 'order', 'cell'].includes(s.kind) || s.kind.startsWith('job'))) add(operator, s, 'Site bearing', 'bearing');
  }
  return links;
}
