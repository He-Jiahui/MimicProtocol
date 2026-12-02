// The Margin Clerk: an occasional seller in Meridian (DESIGN-MYSTERY-MERCHANT, first trial).
//
// A brief transmission gives a street reference and a closing time. The Clerk sells for raid
// Credits only, from a stall that is not solid, cannot be hurt and changes nothing about the
// fight around it. Ignoring the signal never costs a door, an objective or an exit.
//
// Presence. Rolled once at deployment: 40% of ordinary raids, none in the hub or training. At
// most two appearances a raid, one at a time. The first is due 4:00-7:00 of simulated time after
// insertion; a visit stays 90-120 s from its reveal; the next attempt is due 4-6 min after the
// last one ended. A due visit waits for a Supply Drop or Debris Fall that is due, for a free
// running-event slot, for the operator to leave the Shelter or finish extracting, for a boss
// fight and for a banner on screen; it tries the same draws for up to 45 s and is then skipped.
// A visit that curfew would cut short never starts.
//
// Every draw comes from the raid seed's own 'clerk' stream, forked per attempt and per purpose
// ('time', 'stay', 'place', 'parcel', 'key', 'loan'). Each fork is made afresh from fixed state,
// so browsing, backing out and failed placement draw nothing from combat, events or loot.
//
// Loans follow the owner's fixed ratios: borrowing L Credits needs 100 x L banked Cash now and
// costs 10 x L Cash at the end of the deployment, whatever the ending (profile.js settles it).

import { dist } from '../core/math.js';
import { RAID_SECONDS, CREDIT_CASH } from './data.js';
import { rollGear, expectedValue, sealedView } from './loot.js';
import { MEDS } from './meds.js';
import { EVENT, addEvent, activeEvents, timedDue } from './events.js';
import { doorPlace } from './doors.js';
import { SURF } from './emit.js';
import { setRoute } from './route.js';
import { message } from '../i18n/index.js';

export const CLERK = {
  CHANCE: 0.4, APPEARANCES: 2,
  FIRST: [240, 420], STAY: [90, 120], GAP: [240, 360], RETRY: 45,
  APART: 60, CLEAR: 40, RETURN_APART: 100, NEAR_OP: 20,
  REACH: 2.5, HOLD: 0.8,
  // Sealed parcel grades (rarity index: 1 Enhanced, 2 Rare, 3 Prototype) and markup by zone.
  PARCEL: [1, 2, 3], PARCEL_ODDS: [0.2, 0.7, 0.1], MARKUP: [1.4, 1.4, 1.5, 1.6],
  KEY: [45, 65], MED: 24, MEDS: 2, LINE: 32, LINES: 1,
  // Owner's ratios, not tuning: the bank must hold 100 x L, and 10 x L is repaid.
  CAP: [15, 50], GATE: 100, REPAY: 10,
};
// Not tuning: how often a waiting visit looks for a site, how long a banner holds the screen
// (the HUD shows one for 3 s), and the shape tests that make a pavement point "open air".
const TRY_EVERY = 0.5, BANNER_HOLD = 3;
const OPEN_DISC = 2, RING = 6, RAYS = 16, KEEP_DOOR = 4, KEEP_DROP = 4, KEEP_WATER = 8, ARENA_MARGIN = 30, FIGHT = 25;
export const CLERK_CSS = '#e9c46a';
const MED_GRADE = 'standard';

export const clerkClock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// A fresh, named fork for one attempt: the same state always gives the same draws.
const visitRng = (raid, k, part) => raid.rClerk.fork(`visit${k}`).fork(part);

export function initClerk(raid, force = null) {
  const C = raid.clerk = { on: false, attempt: 0, shown: 0, dueAt: Infinity, tryFrom: null, nextTry: 0, why: null, cur: null, sites: [], loan: null, pool: null, log: [] };
  raid.stall = null;
  if (raid.mode !== 'raid') return C;
  C.on = force ?? raid.rClerk.fork('presence').chance(CLERK.CHANCE);
  if (C.on) C.dueAt = visitRng(raid, 0, 'time').range(...CLERK.FIRST);
  return C;
}

// ---------------------------------------------------------------- the clock
export function updateClerk(raid, dt, input) {
  const C = raid.clerk;
  if (!C || !C.on || raid.over) return;
  const e = C.cur;
  if (e) {
    // Expiry is handled before anything the counter asked for in this step.
    if (raid.time >= e.leaveAt) { depart(raid, e); return; }
    if (raid.stall) tickStall(raid, e, input);
    return;
  }
  if (C.shown >= CLERK.APPEARANCES || raid.time < C.dueAt) return;
  C.tryFrom ??= raid.time;
  const stay = visitRng(raid, C.attempt, 'stay').range(...CLERK.STAY);
  // Curfew would cut the promised stay short; every later attempt would be shorter still.
  if ((RAID_SECONDS - raid.raidTime) / raid.clockScale < stay) { C.log.push({ attempt: C.attempt, t: raid.time, why: 'curfew' }); C.dueAt = Infinity; C.tryFrom = null; return; }
  if (raid.time - C.tryFrom > CLERK.RETRY) { skip(raid); return; }
  if (raid.time < C.nextTry) return;
  C.nextTry = raid.time + TRY_EVERY;
  C.why = deferReason(raid);
  if (C.why) return;
  const site = placeVisit(raid, C.attempt);
  if (!site) { C.why = 'site'; return; }
  reveal(raid, site, stay);
}

// Why a due visit cannot start now (null when it can).
export function deferReason(raid) {
  const p = raid.player;
  if (p.dead) return 'dead';
  if (timedDue(raid)) return 'timed';
  if (activeEvents(raid) >= EVENT.MAX_ACTIVE) return 'slots';
  if (raid.zone === 0) return 'shelter';
  if (raid.interactKey && raid.interactKey.startsWith('extract') && raid.interactT > 0) return 'extracting';
  if (raid.boss && raid.boss.active) return 'boss';
  if (raid.time - (raid.bannerAt ?? -Infinity) < BANNER_HOLD) return 'banner';
  return null;
}

// The next attempt starts its gap from now; a skipped attempt is not an appearance.
function nextGap(raid) {
  const C = raid.clerk;
  C.attempt++; C.tryFrom = null; C.why = null; C.nextTry = 0;
  C.dueAt = raid.time + visitRng(raid, C.attempt, 'time').range(...CLERK.GAP);
}
function skip(raid) {
  const C = raid.clerk;
  C.log.push({ attempt: C.attempt, t: raid.time, why: C.why || 'deferred' });
  nextGap(raid);
}

function reveal(raid, site, stay) {
  const C = raid.clerk, k = C.attempt, ref = raid.world.refAt(site.x, site.z);
  const e = addEvent(raid, 'clerk', site.x, site.z, {
    state: 'open', visit: k, uid: `${raid.deployId || 'raid'}:clerk${k}`, zone: site.zone, ref, openAt: raid.time, leaveAt: raid.time + stay, stay,
  });
  e.stock = rollStock(raid, e);
  e.cap = visitRng(raid, k, 'loan').irange(...CLERK.CAP);
  C.cur = e; C.shown++;
  C.sites.push({ x: site.x, z: site.z, block: raid.world.blockIndex(site.x, site.z) });
  C.tryFrom = null; C.why = null;
  C.log.push({ attempt: k, t: raid.time, shown: true, ref });
  // One known target, one radar cue, one banner and its sound. No noise, no scan needed.
  raid.banner(message('MARGIN CLERK ON AIR'), message('{ref} · Leaves in {time} · Trades in raid Credits.', { ref, time: clerkClock(stay) }), CLERK_CSS);
  raid.sfx('banner');
  raid.emit({ t: 'event', id: e.id, state: 'open' });
  raid.emit({ t: 'radar', id: e.id, x: e.x, z: e.z, ref });
}

// Everything goes at once: mark, timer, route row, radar cue, counter. A completed trade stands.
function depart(raid, e) {
  const C = raid.clerk, shopping = !!raid.stall && raid.stall.id === e.id;
  const tracked = !!(raid.route && raid.route.target && raid.route.target.key === `event:${e.id}`);
  if (shopping) closeStall(raid, 'expired');
  e.state = 'gone'; e.goneAt = raid.time;
  C.cur = null;
  if (tracked) setRoute(raid, null, true);
  if (shopping || tracked) raid.toast(message('Margin Clerk off air'), '#98adb3');
  raid.emit({ t: 'event', id: e.id, state: 'gone' });
  nextGap(raid);
}

// ---------------------------------------------------------------- where the stall opens
// Street-level, open-air pavement or a broad courtyard in a Calm, Contested or Hot block, with
// open ground on two sides, walkable both ways from the Shelter without a key, a forced shutter
// or a drop. Computed once a raid: none of it changes while the raid runs.
function sitePool(raid) {
  const C = raid.clerk;
  if (C.pool) return C.pool;
  const w = raid.world, S = w.size, reach = staticReach(raid), H = w.hasHeight;
  const keep = [w.insertion, ...w.extractions.filter(Boolean), ...w.pois.filter((p) => p.type === 'boss' || p.type === 'nest' || p.type === 'broker'),
    ...(raid.jobs ? raid.jobs.list : []), ...(raid.ops ? raid.ops.marks : [])];
  const near = (x, z, r, test) => {
    for (let zi = Math.max(0, Math.floor(z - r)); zi <= Math.min(S - 1, Math.floor(z + r)); zi++) {
      for (let xi = Math.max(0, Math.floor(x - r)); xi <= Math.min(S - 1, Math.floor(x + r)); xi++) if (test(zi * S + xi)) return true;
    }
    return false;
  };
  const out = [];
  for (const b of w.blocks) for (const q of b.ped) {
    const zone = w.zoneAt(q.x, q.z), i = Math.floor(q.z) * S + Math.floor(q.x), s = w.surface[i];
    if (zone < 1 || zone > 3 || (s !== SURF.WALK && s !== SURF.PLAZA) || !reach[i]) continue;
    if (H && w.floorAt(q.x, q.z) !== 0) continue;
    if (!w.circleFree(q.x, q.z, OPEN_DISC)) continue;
    if (w.boss && Math.abs(q.x - w.boss.x) < (w.boss.hx || w.boss.r) + ARENA_MARGIN && Math.abs(q.z - w.boss.z) < (w.boss.hz || w.boss.r) + ARENA_MARGIN) continue;
    if (keep.some((k) => dist(k.x, k.z, q.x, q.z) < CLERK.CLEAR)) continue;
    if (w.doors.some((d) => Math.abs(d.x - q.x) < KEEP_DOOR && Math.abs(d.z - q.z) < KEEP_DOOR)) continue;
    if (near(q.x, q.z, KEEP_WATER, (j) => w.surface[j] === SURF.WATER)) continue;
    if (H && near(q.x, q.z, KEEP_DROP, (j) => w.drop[j] || w.floor[j] !== 0 || (w.hmark && w.hmark[j]))) continue;
    if (!twoWays(w, q.x, q.z)) continue;
    out.push({ x: q.x, z: q.z, zone });
  }
  return (C.pool = out);
}
// Free ground out to RING metres in at least two separate directions, or round more than half
// the compass: a pavement or a court, never the end of a passage.
function twoWays(w, x, z) {
  const open = [];
  for (let k = 0; k < RAYS; k++) {
    const a = k * 2 * Math.PI / RAYS, dx = Math.cos(a), dz = Math.sin(a);
    let ok = true;
    for (let r = 0.5; r <= RING && ok; r += 0.5) if (!w.isFree(x + dx * r, z + dz * r)) ok = false;
    open.push(ok);
  }
  const n = open.filter(Boolean).length;
  if (n * 2 > RAYS) return true;
  let runs = 0;
  for (let k = 0; k < RAYS; k++) if (open[k] && !open[(k + RAYS - 1) % RAYS]) runs++;
  return runs >= 2;
}
// Walkable from the Shelter (and so back to it) through ordinary doors only: a locked door, a
// jammed shutter or a dead lift is a wall whatever state it is in tonight, and no drop is taken.
function staticReach(raid) {
  const w = raid.world, S = w.size, G = w.grid, D = w.doorCell, seen = new Uint8Array(S * S), q = new Int32Array(S * S);
  const ok = (i, j) => (D[j] ? w.doors[D[j] - 1].kind === 'closed' : G[j] === 0) && (!w.hasHeight || w.stepOK(i, j));
  let head = 0, tail = 0;
  const start = Math.floor(w.insertion.z) * S + Math.floor(w.insertion.x);
  seen[start] = 1; q[tail++] = start;
  while (head < tail) {
    const i = q[head++], x = i % S;
    for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) {
      if (j < 0 || j >= S * S || seen[j] || !ok(i, j)) continue;
      seen[j] = 1; q[tail++] = j;
    }
  }
  return seen;
}
// The live checks, made at reveal: spacing from every other event site (an unrevealed anchor
// included), another block and 100 m from an earlier stall, 20 m from the operator, clear of a
// fight or an impact warning, and the ground still unoccupied.
function liveOK(raid, c) {
  const C = raid.clerk, p = raid.player, w = raid.world;
  if (dist(c.x, c.z, p.x, p.z) < CLERK.NEAR_OP) return false;
  for (const e of raid.evts.list) if (e.kind !== 'clerk' && dist(e.x, e.z, c.x, c.z) < CLERK.APART) return false;
  const block = w.blockIndex(c.x, c.z);
  for (const s of C.sites) if (s.block === block || dist(s.x, s.z, c.x, c.z) < CLERK.RETURN_APART) return false;
  for (const m of raid.enemies) if (raid.isHostile(m) && dist(m.x, m.z, c.x, c.z) < FIGHT) return false;
  for (const a of raid.areas) if (a.kind === 'tele' && dist(a.x, a.z, c.x, c.z) < a.r + 4) return false;
  return w.circleFree(c.x, c.z, OPEN_DISC);
}
export function placeVisit(raid, k) {
  const order = visitRng(raid, k, 'place').shuffle(sitePool(raid).slice());
  return order.find((c) => liveOK(raid, c)) || null;
}
export const clerkPool = (raid) => sitePool(raid);

// ---------------------------------------------------------------- stock
function rollStock(raid, e) {
  const k = e.visit, zone = Math.min(3, Math.max(1, e.zone));
  const pr = visitRng(raid, k, 'parcel');
  const rarity = CLERK.PARCEL[pr.weighted(CLERK.PARCEL_ODDS)];
  const item = rollGear(pr, { tier: raid.tier, zone, nl: raid.nl, source: 'container', rarity });
  // Price the seal, not the roll: the grade's public expected appraisal, in Credits.
  const price = Math.ceil(expectedValue(item.rarity, item.ilvl) * CLERK.MARKUP[zone] / CREDIT_CASH);
  const kr = visitRng(raid, k, 'key'), keyPrice = kr.irange(...CLERK.KEY), door = keyDoor(raid, e, kr);
  return {
    parcel: { item, price, left: 1 },
    key: door ? { door: door.id, price: keyPrice, left: 1 } : null,
    med: { price: CLERK.MED, left: CLERK.MEDS },
    line: { price: CLERK.LINE, left: CLERK.LINES },
  };
}
// One still-locked ordinary building door with its own key source that the operator does not
// hold: one whose notice was read, else one seen, else one in the stall's or a neighbouring block.
function keyDoor(raid, e, rng) {
  const w = raid.world, n = w.n, b = w.blockIndex(e.x, e.z), bx = b % n, bz = (b / n) | 0;
  const ok = w.doors.filter((d) => d.kind === 'locked' && d.key >= 0 && raid.doors[d.id].state === 'locked' && !raid.keys.has(d.id));
  const tiers = [ok.filter((d) => raid.doors[d.id].lead), ok.filter((d) => raid.doors[d.id].seen),
    ok.filter((d) => Math.abs((d.block % n) - bx) <= 1 && Math.abs(((d.block / n) | 0) - bz) <= 1)];
  for (const list of tiers) if (list.length) return rng.pick(list);
  return null;
}
const keyLive = (raid, K) => K && K.left > 0 && raid.doors[K.door].state === 'locked' && !raid.keys.has(K.door);

// ---------------------------------------------------------------- the counter
// Press Interact within 2.5 m, on the same floor, in sight. The counter opens on the press
// (interact.js), so there is no wait and no pause on reinforcements.
const stallReach = (raid, e) => {
  const p = raid.player;
  return dist(e.x, e.z, p.x, p.z) <= CLERK.REACH && raid.sameLevel(e, p) && raid.world.hasLos(p.x, p.z, e.x, e.z);
};
export function clerkInteract(raid) {
  const e = raid.clerk && raid.clerk.cur, p = raid.player;
  if (!e || e.state !== 'open' || p.dead || !stallReach(raid, e)) return null;
  const d = dist(e.x, e.z, p.x, p.z), left = clerkClock(e.leaveAt - raid.time);
  if (raid.stall) return { key: 'clerk' + e.id, type: 'clerk', ev: e, st: e, dist: d, need: CLERK.HOLD, ok: false, label: message('Margin Clerk: counter open') };
  return { key: 'clerk' + e.id, type: 'clerk', ev: e, st: e, dist: d, need: CLERK.HOLD, ok: true, label: message('Margin Clerk: browse the counter (leaves in {time})', { time: left }) };
}
export function openStall(raid, e) {
  if (!e || e.state !== 'open' || raid.stall) return false;
  e.stockSeen = true; // The map may now relate this offer to an independently known door.
  raid.stall = { id: e.id, armed: false, pending: null, request: null, amount: null, note: null, hits: raid.hits, busy: false };
  raid.sfx('stall');
  raid.emit({ t: 'stall', open: true });
  return true;
}
export function closeStall(raid, why = 'closed') {
  const S = raid.stall;
  if (!S) return false;
  raid.stall = null;
  if (S.pending && why !== 'closed' && why !== 'expired') raid.toast(message('Margin Clerk: counter closed, nothing was traded'), '#98adb3');
  raid.emit({ t: 'stall', open: false, why });
  return true;
}
function tickStall(raid, e, input) {
  const S = raid.stall, p = raid.player;
  if (S.id !== e.id) { closeStall(raid, 'gone'); return; }
  const why = p.dead ? 'dead' : raid.hits !== S.hits ? 'hit' : p.dash || p.dodgeT > 0 ? 'dodge' : !stallReach(raid, e) ? 'range' : null;
  if (why) { closeStall(raid, why); return; }
  // The hold that opened the counter must be let go before anything can be confirmed.
  if (!input || !input.interact) S.armed = true;
  if (S.request) { S.request = null; if (S.armed) confirm(raid, e); }
}

// What the HUD draws. Only the seal's public facts reach it.
export function stallView(raid) {
  const S = raid.stall, e = S && raid.evts.list[S.id];
  if (!e || e.state !== 'open') return null;
  const st = e.stock, p = raid.player, K = st.key, place = K ? doorPlace(raid.world.doors[K.door]) : null;
  const rows = [
    { id: 'parcel', name: message('Sealed parcel'), view: sealedView(st.parcel.item), price: st.parcel.price, left: st.parcel.left },
    ...(K ? [{ id: 'key', name: message('Cut door key'), detail: message('Fits {door}. Kept for this raid only.', { door: place }), price: K.price, left: keyLive(raid, K) ? K.left : 0 }] : []),
    { id: 'med', art: `med_${MED_GRADE}`, name: message(MEDS[MED_GRADE].name), detail: message('Quick pocket first, then the pack.'), price: st.med.price, left: st.med.left },
    { id: 'line', art: 'descent_line', name: message('Clip-on descent line'), detail: message('Your next drop of up to 12 m costs nothing.'), price: st.line.price, left: st.line.left },
  ];
  const threats = raid.enemies.filter((m) => raid.isHostile(m) && dist(m.x, m.z, p.x, p.z) < 20).length;
  return { id: e.id, ref: e.ref, leaves: e.leaveAt - raid.time, credits: p.credits, hp: p.hp, maxHp: p.maxHp, threats, rows, pending: S.pending, note: S.note, armed: S.armed, loan: loanTerms(raid, e), amount: S.amount, busy: S.busy };
}

// Choose a row: a deliberate second press confirms it. A short purchase only suggests a loan.
export function stallPick(raid, id) {
  const S = raid.stall, e = S && raid.evts.list[S.id];
  if (!e || e.state !== 'open') return false;
  const row = stallView(raid).rows.find((r) => r.id === id);
  S.note = null;
  if (!row || row.left <= 0) { S.pending = null; S.note = message('Sold out'); return false; }
  const short = row.price - raid.player.credits;
  if (short > 0) {
    S.pending = null;
    const T = loanTerms(raid, e);
    S.note = message('Short by {credits} Credits', { credits: short });
    if (T.ok && short <= T.max) S.amount = short;
    return false;
  }
  S.pending = { row: id, price: row.price };
  return true;
}
export function stallAmount(raid, L) {
  const S = raid.stall, e = S && raid.evts.list[S.id];
  if (!e) return false;
  const T = loanTerms(raid, e);
  if (!T.ok) { S.amount = null; return false; }
  S.amount = Math.max(1, Math.min(T.max, Math.round(L) || 1));
  return true;
}
export function stallBorrow(raid) {
  const S = raid.stall, e = S && raid.evts.list[S.id];
  if (!e) return false;
  const T = loanTerms(raid, e), L = S.amount;
  if (!T.ok || !Number.isInteger(L) || L < 1 || L > T.max) { S.pending = null; S.note = T.ok ? message('Choose an amount first') : T.why; return false; }
  S.pending = { row: 'loan', amount: L, due: CLERK.REPAY * L, need: CLERK.GATE * L };
  S.note = null;
  return true;
}
// A confirm is a request, carried out in the next step after expiry and every condition is checked.
export function stallConfirm(raid) {
  const S = raid.stall;
  if (!S || !S.pending || S.busy) return false;
  S.request = 'confirm';
  return true;
}
export function stallBack(raid) { const S = raid.stall; if (!S) return false; S.pending = null; S.note = null; S.request = null; return true; }

function confirm(raid, e) {
  const S = raid.stall, P = S.pending;
  S.pending = null;
  if (!P) return;
  const r = P.row === 'loan' ? borrow(raid, e, P.amount) : buy(raid, e, P.row, P.price);
  S.note = r.ok ? null : r.why;
  if (r.ok && P.row === 'loan') S.amount = null;
}

// Goods and debit move together; a sale that cannot complete charges nothing.
function buy(raid, e, id, quoted) {
  const p = raid.player, st = e.stock;
  const rec = id === 'parcel' ? st.parcel : id === 'key' ? st.key : id === 'med' ? st.med : id === 'line' ? st.line : null;
  if (!rec || rec.left <= 0 || (id === 'key' && !keyLive(raid, rec))) return { ok: false, why: message('Sold out') };
  if (rec.price !== quoted) return { ok: false, why: message('The price changed: choose again') };
  if (p.credits < rec.price) return { ok: false, why: message('Short by {credits} Credits', { credits: rec.price - p.credits }) };
  switch (id) {
    case 'parcel': {
      if (!raid.addInv(rec.item)) return { ok: false, why: message('No room in the pack for a 2x2 parcel') };
      raid.toast(message('Margin Clerk: {item} bought for {credits} Credits', { item: raid.cargoName(rec.item), credits: rec.price }), '#e9c46a', 'loot');
      break;
    }
    case 'key': {
      const d = raid.world.doors[rec.door];
      raid.keys.add(d.id);
      raid.keySource.set(d.id, 'bought');
      raid.doorVer++;
      raid.toast(message('Cut key bought: it fits {door}', { door: doorPlace(d) }), '#ffd76a', 'loot');
      raid.emit({ t: 'key', id: d.id, bought: true });
      break;
    }
    case 'med': {
      if (!raid.medRoom()) return { ok: false, why: message('No free pocket or pack cell for a medkit') };
      if (!raid.stowMedkit(raid.medkit(MED_GRADE))) return { ok: false, why: message('No free pocket or pack cell for a medkit') };
      break;
    }
    case 'line': {
      p.descentLines = (p.descentLines || 0) + 1;
      raid.toast(message('Clip-on descent line: your next drop of up to 12 m costs nothing'), '#9fe8ff', 'descent_line');
      raid.emit({ t: 'line' });
      break;
    }
    default: return { ok: false, why: message('Sold out') };
  }
  p.credits -= rec.price;
  rec.left--;
  raid.sfx('coin');
  return { ok: true };
}

// ---------------------------------------------------------------- the loan
// What the lender allows this instance. Pack value, predicted conversion, contracts and the
// bounty are not banked Cash and never count.
export function loanTerms(raid, e) {
  const L = raid.lender, C = raid.clerk, cap = e.cap;
  if (!L || !raid.deployId) return { ok: false, cap, max: 0, why: message('No hub account on this deployment') };
  if (C.loan || (L.drawn && L.drawn(raid.deployId))) return { ok: false, cap, max: 0, why: message('One draw per raid: already borrowed') };
  const owed = L.owed();
  if (owed > 0) return { ok: false, cap, max: 0, owed, why: message('Clear {owed} Cash owed before borrowing again', { owed }) };
  const cash = L.cash(), max = Math.min(cap, Math.floor(cash / CLERK.GATE));
  if (max < 1) return { ok: false, cap, max: 0, cash, why: message('Requires {need} Cash in the bank for 1 Credit; you hold {cash}', { need: CLERK.GATE, cash }) };
  return { ok: true, cap, max, cash };
}
// Record the draw in the profile first; only a durable record releases the Credits.
function borrow(raid, e, L) {
  const T = loanTerms(raid, e), S = raid.stall;
  if (!T.ok) return { ok: false, why: T.why };
  if (!Number.isInteger(L) || L < 1 || L > T.max) return { ok: false, why: message('That amount is not available') };
  const rec = { deployment: raid.deployId, draw: `${raid.deployId}/clerk${e.visit}`, instance: e.uid, principal: L, due: CLERK.REPAY * L, credits: L, at: Math.round(raid.time) };
  S.busy = true;
  let saved = false;
  try { saved = raid.lender.commit({ ...rec }) === true; } catch { saved = false; }
  S.busy = false;
  if (!saved) { raid.toast(message('Margin Clerk: the loan could not be recorded. No Credits issued.'), '#ff9a8f', 'warning'); return { ok: false, why: message('Loan not recorded: no Credits issued') }; }
  raid.clerk.loan = rec;
  raid.player.credits += L;
  raid.toast(message('Margin Clerk advanced {credits} Credits · {due} Cash due on extraction or death', { credits: L, due: rec.due }), '#e9c46a', 'credits');
  raid.sfx('coin');
  return { ok: true };
}
export const loanText = (L) => message('Receive {credits} Credits now. Requires {need} Cash. Pay {due} Cash on extraction or death, including an abandoned raid.', { credits: L, need: (CLERK.GATE * L).toLocaleString('en-US'), due: (CLERK.REPAY * L).toLocaleString('en-US') });
