// Persistent profile and hub economy (docs 16, 19). Storage is injected so the
// same code runs in Node tests with an in-memory store.

import { knownMonsters } from './bestiary.js';
import { ensureOps, commitOrders } from './contracts.js';
import { Rng } from '../core/rng.js';
import { SLOTS, GEAR_AFFIX_IDS, enhanceCost, REROLL_CASH, REROLL_SAMPLES, PROCESS_SAMPLES, gearRating, CLASS_IDS, PACKS, packAllowed, tierNumeral, DRONES, CREDIT_CASH, WEAR } from './data.js';
import { starterItem, packItem, droneItem, rollAffix, gearValue, gearStats, worth, cargoWorth, publicView, sealedBid, condition, repairCost } from './loot.js';
import { ITEM_KINDS, medItem, itemQty, stashAdd, medCounts, emptyBags } from './items.js';
import { MEDS, ISSUED_MEDS, pocketCapacity } from './meds.js';
import { packAll } from './pack.js';
import { trainingContainerItem } from './tutorial.js';
import {
  cleanClasses, cleanClassRecord, migrateLoopTree, operatorLevel, gainClassXp, treeIssue, treeReason, treeTake, treeRefund, treeBudget, classLevel, treePoints,
  APTITUDES, trainingFree, trainingAssigned, trainingStats,
} from './progress.js';
import { message } from '../i18n/index.js';
import { DISTRICTS, cleanItinerary } from './districts.js';
import { cleanMainline, migrateMainline, advanceMainline, noteRecognized } from './mainline-track.js';

// Own storage root; never reads or writes the StormBound key (doc 13, section 6). The key
// stays put across record versions so an old save is found and migrated, not orphaned.
export const PROFILE_KEY = 'mimicprotocol.profile.v1';
export const PROFILE_VERSION = 2;

export function newProfile() {
  const equipped = {};
  for (const s of SLOTS) equipped[s] = starterItem(s);
  // Sector Intel, the contract board and the gate on the lair (doc 21) are part of the record.
  return withOps({
    v: PROFILE_VERSION, seq: 1,
    cash: 300, samples: 2, cores: 0,
    classId: 'rifleman', tier: 1, tierUnlocked: 1,
    // Districts named at the Threat Console for the next raids; null leaves a leg to the seeded draw.
    itinerary: { first: null, far: null },
    classes: cleanClasses({}),   // per-class experience, kept on death (doc 64, Package 7)
    equipped, stash: [], loadouts: [],
    // Warehouse items (John t298u item 8): packs, drones and medkit stacks live in the stash like
    // gear. A pack is fitted into the bag bar and a drone into the drone bay, out of the stash, as
    // worn gear is; an empty bag slot deploys the Issue pack, an empty bay no insurance.
    bags: emptyBags(), bay: null,
    medOrder: [],          // qualities of stash medkits ordered into the pockets for the next raid
    pendingLift: null,     // a death's frozen cargo waiting for the player to pack the drone bay
    // Margin Clerk loans (clerk.js): each draw recorded before its Credits are spent, settled
    // once per deployment. cashOwed is an unpaid remainder that later Cash clears first; settled
    // lists recent deployments whose result has been applied, so none is applied twice.
    loans: [], cashOwed: 0, settled: [],
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, elites: 0, bossKills: 0, bestValue: 0 },
    tutorial: { hubTraining: 'available', annex: false, districtBriefed: false, sold: 0, processed: false, equipped: false, enhanced: false, rerolled: false, classPicked: false, tierPicked: false, done: false, prologueDone: false },
    // Mainline or free exploration for the next deployment, and the next mainline beat (mainline-track.js).
    mainline: cleanMainline(null),
    lastDebrief: null,
    // Every finished deployment, oldest first, as the Threat Console shows it (John t299u item 14).
    history: [], bestiary: [],
  });
}

export function loadProfile(storage) {
  try {
    const raw = storage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || (p.v !== 1 && p.v !== PROFILE_VERSION) || !p.equipped || !Array.isArray(p.stash)) return null;
    return withDefaults(p.v === 1 ? migrateV1(p) : repairGearSlots(p));
  } catch {
    return null;
  }
}

// Fields added after a record was written default here, so older v2 saves still load.
function withDefaults(p) {
  // Older saves entered Relay's training automatically. Keep a started lesson and its
  // issued kit; an unvisited hub should use the ordinary economy just like a new save.
  if (p.tutorial && !p.tutorial.done && !p.tutorial.hubTraining) {
    const started = p.tutorial.sold > 0 || p.tutorial.processed || p.stash.some(it => it.tutorial)
      || Object.values(p.equipped).some(it => it?.tutorial);
    p.tutorial.hubTraining = !p.tutorial.done && !p.stats.raids && started ? 'active' : 'available';
  }
  p.bestiary = knownMonsters(p.bestiary);
  p.itinerary = cleanItinerary(p.itinerary);
  // An older save that has deployed before is told about the mainline once, on the lift.
  migrateMainline(p);
  itemizeCarry(p);
  for (const it of [...p.stash, ...p.bags]) if (it?.kind === 'pack' && PACKS[it.pack]) { it.w = PACKS[it.pack].w; it.h = PACKS[it.pack].h; }
  validatePackSelection(p);
  p.medOrder = readyMeds(p);
  if (!('pendingLift' in p)) p.pendingLift = null;
  if (!Array.isArray(p.loans)) p.loans = [];
  if (!Number.isInteger(p.cashOwed) || p.cashOwed < 0) p.cashOwed = 0;
  if (!Array.isArray(p.settled)) p.settled = [];
  if (!Array.isArray(p.history)) p.history = seedHistory(p);
  // A save from before class levels opens with every class at level 1; records are checked on load.
  p.classes = cleanClasses(p.classes);
  if (!Array.isArray(p.loadouts)) p.loadouts = [];
  for (const saved of p.loadouts) if (saved?.tree) {
    const tree = migrateLoopTree(saved.classId,saved.tree);
    if (tree !== saved.tree) saved.tree = cleanClassRecord(saved.classId, { ...p.classes[saved.classId], tree }).tree;
  }
  return withOps(p);
}
function withOps(p) { ensureOps(p); return p; }

// A save from before itemization kept counters beside the stash: medStock {quality: n}, drones
// {type: n} with one assigned type, and p.pack naming the stash pack to deploy. Each becomes
// warehouse items; nothing is granted or lost. A selected pack moves into the bag slot when
// the selected tier allows it, otherwise it stays where it was in the stash, with the reason.
function itemizeCarry(p) {
  const bags = Array.isArray(p.bags) ? p.bags : [];
  p.bags = emptyBags();
  bags.forEach((saved, i) => {
    const it = repairGearSlot(saved);
    if (it?.kind === 'pack' && i < p.bags.length) p.bags[i] = it;
    else if (it?.kind === 'gear' || it?.kind === 'pack') p.stash.push(it);
  });
  if (p.bay?.kind === 'gear') p.stash.push(repairGearSlot(p.bay));
  if (!(p.bay?.kind === 'drone' && DRONES[p.bay.drone] && !p.bay.unid)) p.bay = null;
  if (p.medStock && typeof p.medStock === 'object') {
    for (const [q, n] of Object.entries(p.medStock)) if (Object.hasOwn(MEDS, q) && Number.isInteger(n) && n > 0) stashAdd(p.stash, medItem(q, n));
  }
  delete p.medStock;
  if (p.drones && typeof p.drones === 'object') {
    let fit = !p.bay && DRONES[p.drone] ? p.drone : null;
    for (const [type, n] of Object.entries(p.drones)) for (let i = 0; DRONES[type] && Number.isInteger(n) && i < n; i++) {
      const it = droneItem(rngFor(p, 'drone'), type);
      if (type === fit) { p.bay = it; fit = null; } else p.stash.push(it);
    }
  }
  delete p.drones; delete p.drone;
  if ('pack' in p) {
    const sel = p.pack;
    delete p.pack;
    if (sel && !p.bags[0]) {
      const i = findStash(p, sel), it = i >= 0 && p.stash[i].kind === 'pack' ? p.stash[i] : null;
      if (!it) p.packNotice = message('Issue Field Pack selected: the assigned copy is missing.');
      else if (!packAllowed(it.pack, p.tier)) p.packNotice = packStaysNotice(p, it);
      else { p.stash.splice(i, 1); p.bags[0] = it; }
    }
  }
  for (const s of p.stash.filter((it) => it.kind === 'med' && !(itemQty(it) > 0))) p.stash.splice(p.stash.indexOf(s), 1);
}

// A v1 backpack becomes a field pack item. Packs have no rating or affixes, so the old
// rolled lines are kept aside under `legacy`; uid, enhancement, hidden state and value stay.
function packFromBackpack(it) {
  const { uid, name, enh, unid, value, tutorial, ...rest } = it;
  const d = PACKS[(it.rarity || 0) >= 2 ? 'ranger' : 'patrol'];
  return { uid, kind: 'pack', pack: (it.rarity || 0) >= 2 ? 'ranger' : 'patrol', name, w: d.w, h: d.h, kg: d.kg, value, enh, unid, ...(tutorial ? { tutorial } : {}), legacy: rest };
}
function repairGearSlot(it) {
  if (it?.kind !== 'gear' || SLOTS.includes(it.slot) || !Object.hasOwn(it, 'slot')) return it;
  if (it.slot === 'rig') return { ...it, slot: 'head' };
  if (it.slot === 'backpack') return packFromBackpack(it);
  // Keep the original tag for recovery, but never use it as an equipment key.
  const { slot: legacySlot, ...piece } = it;
  return { ...piece, legacySlot };
}

function repairGearSlots(old) {
  const stash = old.stash.map(repairGearSlot), equipped = {};
  for (const s of SLOTS) {
    const it = repairGearSlot(old.equipped[s]);
    if (it?.kind === 'gear' && it.slot === s && !it.unid) equipped[s] = it;
    else if (it) stash.push(it);
  }
  for (const [key, saved] of Object.entries(old.equipped)) {
    if (!saved || SLOTS.includes(key)) continue;
    const it = repairGearSlot(saved);
    if (key === 'rig' && it.kind === 'gear' && it.slot === 'head' && !it.unid && !equipped.head) equipped.head = it;
    else stash.push(it);
  }
  for (const s of SLOTS) equipped[s] ??= s === 'waist' && old.equipped.waist === null ? null : starterItem(s);
  return { ...old, equipped, stash };
}

// The v1 issue rig and backpack were replaced by today's issue head and field pack.
export function migrateV1(old) {
  const equipped = { ...old.equipped };
  if (equipped.rig?.starter) delete equipped.rig;
  if (equipped.backpack?.starter) delete equipped.backpack;
  return repairGearSlots({ ...old, v: PROFILE_VERSION, equipped });
}

export function saveProfile(storage, p) {
  // Write to a staging key, verify it parses, then switch (doc 13: atomic commit).
  const json = JSON.stringify(p);
  storage.setItem(PROFILE_KEY + '.staging', json);
  JSON.parse(storage.getItem(PROFILE_KEY + '.staging'));
  const prev = storage.getItem(PROFILE_KEY);
  if (prev) storage.setItem(PROFILE_KEY + '.backup', prev);
  storage.setItem(PROFILE_KEY, json);
  storage.removeItem(PROFILE_KEY + '.staging');
}

const rngFor = (p, name) => new Rng((p.seq++ * 2654435761) >>> 0).fork(name);
const findStash = (p, uid) => p.stash.findIndex((i) => i.uid === uid);

export function totalRating(p) {
  let r = 0;
  for (const s of SLOTS) if (p.equipped[s]) r += gearRating(p.equipped[s]);
  return Math.round(r);
}
export const profileStats = (p) => gearStats(p.equipped);

// What the Quartermaster pays: a sealed piece sells as-is for its public bid, an identified one
// for its stored value, which the Armory's guards keep at or below gearValue (docs 38, 63).
export function salePrice(it) {
  if (it.kind !== 'gear') return it.value || 0;
  return it.unid ? sealedBid(it) : Math.min(it.value ?? it.bid ?? 0, gearValue(it));
}

// A confirmed gear offer also binds the seal state: even equal rounded prices are not interchangeable.
export function sellItem(p, uid, quote) {
  const i = findStash(p, uid);
  if (i < 0) return { ok: false, why: 'Item not found' };
  const it = p.stash[i], cash = salePrice(it);
  if (!ITEM_KINDS[it.kind]?.sells) return { ok: false, why: 'The Quartermaster does not buy back medkits' };
  if (quote && (quote.uid !== uid || quote.sealed !== !!it.unid || quote.cash !== cash)) {
    return { ok: false, why: 'The offer changed. Review the current price.' };
  }
  p.stash.splice(i, 1);
  if (it.kind === 'pack') delete p.packNotice;
  p.cash += cash;
  // Only sales of personal stock survive graduation. Cancelling restores the sold item instead.
  if (hubTutorialActive(p) && p.tutorial.workshopEntry && !it.tutorial) {
    p.tutorial.personalSales = (p.tutorial.personalSales || 0) + cash;
  }
  const cleared = payOwed(p);
  if (it.tutorial && it.kind === 'loot') p.tutorial.sold++;
  return cleared ? { ok: true, cash, cleared } : { ok: true, cash };
}

// Process = appraise plus decontaminate in one action (doc 15, overrides).
export function processItem(p, uid) {
  const i = findStash(p, uid);
  if (i < 0) return { ok: false, why: 'Item not found' };
  const it = p.stash[i];
  if (it.kind !== 'gear' && it.kind !== 'drone') return { ok: false, why: 'Not gear' };
  if (!it.unid) return { ok: false, why: 'Already identified' };
  if (!hubTutorialActive(p)) {
    if (p.samples < PROCESS_SAMPLES) return { ok: false, why: 'Not enough Lab Samples' };
    p.samples -= PROCESS_SAMPLES;
  }
  // A drone case opens into a drone item for a later deployment (doc 62); the uid stays.
  if (it.kind === 'drone') {
    Object.assign(it, { unid: false, name: DRONES[it.drone].name, value: DRONES[it.drone].value });
    return { ok: true, drone: it.drone, item: it };
  }
  // Appraisal reveals the roll made at drop; nothing is rolled again (doc 63).
  it.unid = false;
  it.value = gearValue(it);
  p.tutorial.processed = true;
  return { ok: true, item: it };
}

export function equipItem(p, uid) {
  const i = findStash(p, uid);
  if (i < 0) return { ok: false, why: 'Item not found' };
  const it = p.stash[i];
  if (it.kind === 'pack') return fitBag(p, i);
  if (it.kind === 'drone') return fitBay(p, i);
  if (it.kind !== 'gear') return { ok: false, why: 'Not gear' };
  if (it.unid) return { ok: false, why: 'Process it at the Lab first' };
  if (!SLOTS.includes(it.slot)) return { ok: false, why: 'Unknown equipment slot' };
  const old = p.equipped[it.slot];
  p.stash.splice(i, 1);
  p.equipped[it.slot] = it;
  if (old && !old.starter) p.stash.push(old);
  if (!it.starter) p.tutorial.equipped = true;
  return it.slot === 'waist' ? trimMedOrder(p) : { ok: true };
}

// The bag bar takes a pack the selected tier allows; the one it replaces returns to the stash.
function fitBag(p, i, slot = 0) {
  const it = p.stash[i];
  if (!packAllowed(it.pack, p.tier)) return { ok: false, why: 'Not allowed at the selected tier' };
  p.stash.splice(i, 1);
  if (p.bags[slot]) p.stash.push(p.bags[slot]);
  p.bags[slot] = it;
  delete p.packNotice;
  return { ok: true };
}
// The drone bay takes one ready drone; a sealed case is opened at the Lab first.
function fitBay(p, i) {
  const it = p.stash[i];
  if (it.unid) return { ok: false, why: 'Process it at the Lab first' };
  p.stash.splice(i, 1);
  if (p.bay) p.stash.push(p.bay);
  p.bay = it;
  return { ok: true };
}
// Take a fitted bag, drone or belt back to the stash. A bag slot left empty deploys the Issue
// pack, an empty bay no insurance, an empty waist only the beltless pockets.
export function unequipItem(p, uid) {
  if (p.equipped.waist?.uid === uid) return removeWaist(p, uid);
  const b = p.bags.findIndex((it) => it?.uid === uid);
  if (b >= 0) { p.stash.push(p.bags[b]); p.bags[b] = null; delete p.packNotice; return { ok: true }; }
  if (p.bay?.uid === uid) { p.stash.push(p.bay); p.bay = null; return { ok: true }; }
  return { ok: false, why: 'Item not found' };
}

// Only a waist item can be taken off without a replacement.
export function removeWaist(p, uid) {
  const it = p.equipped.waist;
  if (!it || it.uid !== uid) return { ok: false, why: 'Item not found' };
  p.stash.push(it);
  p.equipped.waist = null;
  return trimMedOrder(p);
}

const ownedItem = (p, uid) => {
  for (const s of SLOTS) if (p.equipped[s] && p.equipped[s].uid === uid) return p.equipped[s];
  for (const it of [...p.bags, p.bay]) if (it && it.uid === uid) return it;
  const i = findStash(p, uid);
  return i >= 0 ? p.stash[i] : null;
};

export function enhanceItem(p, uid) {
  const it = ownedItem(p, uid);
  if (!it || it.kind !== 'gear') return { ok: false, why: 'Item not found' };
  if (it.unid) return { ok: false, why: 'Process it first' };
  const lvl = it.enh || 0;
  if (lvl >= 8) return { ok: false, why: 'Maximum level' };
  const cost = hubTutorialActive(p) ? 0 : enhanceCost(lvl);
  if (cost) {
    if (p.cash < cost) return { ok: false, why: `Needs ${cost} Cash`, reason: message('Needs {cost} Cash', { cost }) };
    if (lvl >= 5) {
      if (p.cores < 1) return { ok: false, why: 'Needs a Boss Core' };
      p.cores -= 1;
    }
    p.cash -= cost;
  }
  const previousPrice = salePrice(it);
  it.enh = lvl + 1;
  // Enhancing adds at most half the Cash spent to the sale price, or the Armory prints Cash (doc 26).
  it.value = Math.min(gearValue(it), previousPrice + Math.floor(cost / 2));
  p.tutorial.enhanced = true;
  return { ok: true, level: it.enh };
}

export function eligibleAffixes(it) {
  return GEAR_AFFIX_IDS.filter(k => !it.affixes.some(a => a.k === k));
}

export function rerollAffix(p, uid, index) {
  const it = ownedItem(p, uid);
  if (!it || it.kind !== 'gear' || it.unid) return { ok: false, why: 'Item not found' };
  if (!it.affixes[index]) return { ok: false, why: 'No such affix' };
  if (!hubTutorialActive(p)) {
    if (p.cash < REROLL_CASH) return { ok: false, why: `Needs ${REROLL_CASH} Cash`, reason: message('Needs {cost} Cash', { cost: REROLL_CASH }) };
    if (p.samples < REROLL_SAMPLES) return { ok: false, why: 'Needs a Lab Sample' };
    p.cash -= REROLL_CASH;
    p.samples -= REROLL_SAMPLES;
  }
  const rng = rngFor(p, 'reroll');
  const pool = eligibleAffixes(it);
  // A Prime piece keeps its floor: the new line is also drawn in the top tenth (doc 23).
  const previousPrice = salePrice(it);
  it.affixes[index] = rollAffix(rng, rng.pick(pool), it.ilvl, !!it.prime);
  // A reroll never raises the sale price.
  it.value = Math.min(previousPrice, gearValue(it));
  p.tutorial.rerolled = true;
  return { ok: true, affix: it.affixes[index] };
}

// Ownership is per UID. Unlocks permit a purchase; the selected raid tier permits use.
// The pack in the first bag slot deploys when the selected tier allows it.
export function activePack(p, tier = p.tier) {
  const it = p.bags?.[0];
  return it && packAllowed(it.pack, tier) ? it : null;
}
const packStaysNotice = (p, it) => message('Tier {tier}: Issue Field Pack. {pack} stays in stash.', {
  tier: tierNumeral(p.tier), pack: message(it.pack === 'ranger' ? 'Long-Range' : 'Patrol'),
});
// A tier change can make a fitted pack illegal: it returns to the stash, with the reason.
function validatePackSelection(p) {
  p.bags.forEach((it, i) => {
    if (!it || packAllowed(it.pack, p.tier)) return;
    p.stash.push(it);
    p.bags[i] = null;
    p.packNotice = packStaysNotice(p, it);
  });
}
function payCounter(p, cash) {
  // Training balances are unlimited, so nothing bought there may outlive the checklist.
  if (hubTutorialActive(p)) return { ok: false, why: 'Leave training at Relay to use the counter.' };
  if (p.cash < cash) return { ok: false, why: message('Needs {cost} Cash', { cost: cash }) };
  p.cash -= cash;
  return { ok: true };
}
// The one purchase flow: the counter takes Cash and puts one warehouse item in the stash. A
// bought pack or drone is not fitted and a bought dose is not ordered; that stays the player's
// choice, at the Armory and before deployment.
export function buyItem(p, kind, type) {
  let cash, make;
  if (kind === 'pack') {
    const spec = PACKS[type];
    if (!spec?.cash) return { ok: false, why: 'Not sold' };
    if (!packAllowed(type, p.tierUnlocked)) return { ok: false, why: 'Unlock Tier II to buy' };
    cash = spec.cash; make = () => p.stash.push(packItem(rngFor(p, 'pack'), type));
  } else if (kind === 'med') {
    if (!Object.hasOwn(MEDS, type)) return { ok: false, why: 'Unknown medkit' };
    cash = MEDS[type].cash; make = () => stashAdd(p.stash, medItem(type, 1));
  } else if (kind === 'drone') {
    if (!Object.hasOwn(DRONES, type)) return { ok: false, why: 'Unknown drone' };
    cash = DRONES[type].cash; make = () => p.stash.push(droneItem(rngFor(p, 'drone'), type));
  } else return { ok: false, why: 'Not sold' };
  const res = payCounter(p, cash);
  if (res.ok) make();
  return res;
}
export const medCapacity = (p) => pocketCapacity(p.equipped.waist?.rarity);
// Medkits in the stash by quality: the stock an order draws on.
export const medStock = (p) => medCounts(p.stash);
// Keep the displayed order, taking only stocked doses that fit after the issued pair.
function readyMeds(p) {
  const remaining = medStock(p), order = [], limit = medCapacity(p) - ISSUED_MEDS;
  for (const id of Array.isArray(p.medOrder) ? p.medOrder : []) {
    if (order.length >= limit) break;
    if (Object.hasOwn(MEDS, id) && remaining[id] > 0) { order.push(id); remaining[id]--; }
  }
  return order;
}
function trimMedOrder(p) {
  const before = p.medOrder.length;
  p.medOrder = readyMeds(p);
  return { ok: true, trimmed: before - p.medOrder.length };
}
export function orderMed(p, quality, delta) {
  if (!Object.hasOwn(MEDS, quality)) return { ok: false, why: 'Unknown medkit' };
  if (delta === -1 && p.medOrder.includes(quality)) p.medOrder.splice(p.medOrder.lastIndexOf(quality), 1);
  else if (delta === 1 && p.medOrder.length < medCapacity(p) - ISSUED_MEDS &&
      p.medOrder.filter((id) => id === quality).length < (medStock(p)[quality] || 0)) p.medOrder.push(quality);
  else return { ok: false, why: 'No available dose or pocket' };
  return { ok: true };
}
export function raidLoadout(p, tier = p.tier) {
  return { pack: activePack(p, tier), paidMeds: readyMeds(p), drone: deployedDrone(p) };
}
// A voluntary workshop is a temporary loadout. Preview its exit without touching the
// player, including when storage later refuses the departure.
export function departureProfile(p) {
  const next = structuredClone(p);
  endHubTraining(next);
  return next;
}
// Commit only after the raid was prepared. A cancelled launch or failed write keeps the
// entire order in the stash; a reopened save cannot deploy the same doses or UID twice.
// The fitted pack leaves with the operator; the drone stays in its bay until the ending.
export function commitDeparture(profile, storage, departure) {
  const p = hubTutorialActive(profile) ? departureProfile(profile) : profile;
  const { pack, paidMeds } = raidLoadout(p, departure?.tier), take = {};
  for (const id of paidMeds) take[id] = (take[id] || 0) + 1;
  const stash = [];
  for (const it of p.stash) {
    if (it.kind !== 'med' || !take[it.quality]) { stash.push(it); continue; }
    const left = itemQty(it) - take[it.quality];
    if (left > 0) stash.push({ ...it, qty: left });
  }
  const bags = p.bags.map((it) => (it && it === pack ? null : it));
  const changes = { stash, bags, medOrder: [], packNotice: null, loanNotice: null, wardNotice: null };
  if (departure) {
    const n = Math.max(p.stats.raids, p.history.at(-1)?.n || 0) + 1;
    changes.history = [...p.history, historyEntry(n, { ...departure, tier: departure.tier ?? p.tier, packName: pack?.name || 'Issue Field Pack', drone: deployedDrone(p), outcome: 'unreported' })];
  }
  const next = { ...p, ...changes };
  saveProfile(storage, next);
  Object.assign(profile, next);
}
// Only the pack in hand can return. The starting UID distinguishes an owned Patrol
// picked back up in the street from every temporary Patrol, even at the same size.
// A kept pack goes back into the bag slot it left; if that slot was filled meanwhile, the stash.
function settlePack(p, res) {
  const it = res.pack;
  const keep = res.outcome === 'extracted' && it && (it.pack === 'ranger' || (it.pack === 'patrol' && it.uid === res.packOut));
  if (keep && findStash(p, it.uid) < 0 && !p.bags.some((b) => b?.uid === it.uid)) {
    if (!p.bags[0]) p.bags[0] = it; else p.stash.push(it);
  }
  validatePackSelection(p);
  return res.outcome !== 'extracted' ? 'Pack lost' : keep ? 'Pack kept' : 'Pack returned';
}

// ---- insurance drones (doc 62) ----
// The drone fitted in the bay is the one that flies; the raid needs only its type.
export const deployedDrone = (p) => (p.bay?.kind === 'drone' && !p.bay.unid && DRONES[p.bay.drone] ? p.bay.drone : null);
// After a death the fitted drone is spent. The next ready drone of the same type in the stash
// takes its place, so a player who keeps several need not refit after each loss.
function spendDrone(p) {
  const type = p.bay.drone;
  p.bay = null;
  const i = p.stash.findIndex((it) => it.kind === 'drone' && !it.unid && it.drone === type);
  if (i >= 0) [p.bay] = p.stash.splice(i, 1);
}
// The headless default: most valuable first by public worth (the sealed bid), while the bay packs.
export function greedyLift(cargo, type) {
  const D = DRONES[type], pick = [];
  for (const it of cargo.slice().sort((a, b) => worth(b) - worth(a))) if (packAll(D.w, D.h, [...pick, it])) pick.push(it);
  return pick;
}
// Settle a death's drone lift: whole pieces that pack into the bay come home, still sealed;
// the rest of the frozen cargo is lost. With no choice given, lift greedily.
export function resolveLift(p, uids = null) {
  const L = p.pendingLift;
  if (!L) return { ok: false, why: 'Nothing to lift' };
  const D = DRONES[L.drone], pick = uids ? L.cargo.filter((i) => uids.includes(i.uid)) : greedyLift(L.cargo, L.drone);
  if (!packAll(D.w, D.h, pick)) return { ok: false, why: 'Those pieces do not fit the bay' };
  p.stash.push(...pick);
  p.pendingLift = null;
  if (p.lastDebrief) {
    // The frozen cargo is authoritative even for an older pending lift without receipt fields.
    const keptValue = cargoWorth(pick);
    Object.assign(p.lastDebrief, { lifted: pick.map(publicView), kept: pick.length, lost: L.cargo.length - pick.length,
      keptCargoValue: keptValue, lostCargoValue: cargoWorth(L.cargo) - keptValue, spentDrone: L.drone });
  }
  const last = p.history?.at(-1);
  if (last && (!p.lastDebrief?.deployId || last.deployId === p.lastDebrief.deployId)) Object.assign(last, { lifted: pick.length, lost: L.cargo.length - pick.length });
  return { ok: true, lifted: pick };
}

// ---- wear (doc 63) ----
// The kit that deployed pays for the trip: 3 a deployment, 6 more for dying (curfew counts),
// and the body piece 1 per 100 damage taken, up to 8. Issue gear never wears.
function applyWear(p, res) {
  const died = res.outcome !== 'extracted', out = [];
  for (const s of SLOTS) {
    const it = p.equipped[s];
    if (!it || it.starter) continue;
    const from = condition(it);
    let cost = WEAR.deploy + (died ? WEAR.death : 0);
    if (s === 'body') cost += Math.min(WEAR.bodyMax, Math.floor((res.taken || 0) / WEAR.bodyPer));
    it.cond = Math.max(0, from - cost);
    out.push({ slot: s, uid: it.uid, name: it.name, rarity: it.rarity, starter: false, from, to: it.cond });
  }
  return out;
}
// Repair restores serviceability without touching the roll.
export function repairItem(p, uid) {
  const it = ownedItem(p, uid);
  if (!it || it.kind !== 'gear' || it.starter) return { ok: false, why: 'Item not found' };
  const cost = repairCost(it);
  if (!cost) return { ok: false, why: 'Already in full repair' };
  if (p.cash < cost) return { ok: false, why: `Needs ${cost} Cash`, reason: message('Needs {cost} Cash', { cost }) };
  p.cash -= cost;
  it.cond = 100;
  return { ok: true, cost };
}

export function setClass(p, classId) {
  if (!CLASS_IDS.includes(classId)) return { ok: false, why: 'Unknown class' };
  p.classId = classId;
  p.tutorial.classPicked = true;
  return { ok: true };
}

// ---- class trees (doc 64, Package 7) ----
// Every change is validated against the class's earned points; refunds are free in the hub. The
// stored record is node ids and ranks only, never compiled numbers.
const classRec = (p, classId) => (CLASS_IDS.includes(classId) ? p.classes[classId] : null);
export function treeState(p, classId = p.classId) {
  const rec = classRec(p, classId);
  return rec ? { classId, alloc: { ...rec.tree }, ...treeBudget(rec, classId) } : null;
}
// Apply a whole allocation (a previewed draft), all or nothing.
export function setTree(p, classId, alloc) {
  const rec = classRec(p, classId);
  if (!rec) return { ok: false, why: 'Unknown class' };
  const issue = treeIssue(classId, alloc, treePoints(classLevel(rec.xp).level, classId));
  if (issue) return { ok: false, issue, why: treeReason(classId, issue) };
  rec.tree = { ...alloc };
  return { ok: true };
}
export function takeNode(p, classId, id) {
  const rec = classRec(p, classId);
  if (!rec) return { ok: false, why: 'Unknown class' };
  const res = treeTake(classId, rec.tree, id, treeBudget(rec, classId).earned);
  if (res.ok) rec.tree = res.alloc;
  return res;
}
export function refundNode(p, classId, id) {
  const rec = classRec(p, classId);
  if (!rec) return { ok: false, why: 'Unknown class' };
  const res = treeRefund(classId, rec.tree, id, treeBudget(rec, classId).earned);
  if (res.ok) rec.tree = res.alloc;
  return res;
}
// A full reset returns exactly the earned points; the base kit needs none.
export function resetTree(p, classId) {
  const rec = classRec(p, classId);
  if (!rec) return { ok: false, why: 'Unknown class' };
  rec.tree = {};
  return { ok: true, points: treeBudget(rec, classId).earned };
}
// A saved loadout holds a class and its applied tree, never equipment, cargo or raid state.
const openSlot = (p, i) => Number.isInteger(i) && i >= 0 && i < operatorLevel(p).slots;
export function saveLoadout(p, i) {
  if (!openSlot(p, i)) return { ok: false, why: 'Loadout slot locked' };
  p.loadouts[i] = { classId: p.classId, tree: { ...p.classes[p.classId].tree } };
  return { ok: true };
}
export function useLoadout(p, i) {
  const saved = openSlot(p, i) && p.loadouts[i];
  if (!saved || !CLASS_IDS.includes(saved.classId)) return { ok: false, why: 'No saved loadout' };
  const applied = setTree(p, saved.classId, saved.tree);
  return applied.ok ? setClass(p, saved.classId) : applied;
}
// ---- training (doc 52, doc 64 Package 7): free points re-assign at no cost in the hub ----
export function trainingState(p, classId = p.classId) {
  const rec = classRec(p, classId);
  if (!rec) return null;
  const free = trainingFree(classLevel(rec.xp).level), assigned = trainingAssigned(rec.train);
  return { classId, free, assigned, left: free - assigned, train: { ...rec.train }, ...trainingStats(classId, rec.train) };
}
export function trainPoint(p, classId, apt, delta) {
  const rec = classRec(p, classId);
  if (!rec || !APTITUDES.includes(apt) || (delta !== 1 && delta !== -1)) return { ok: false, why: 'Not an aptitude' };
  const free = trainingFree(classLevel(rec.xp).level);
  if (delta > 0 && trainingAssigned(rec.train) >= free) return { ok: false, why: message('No training points left ({free} earned)', { free }) };
  if (delta < 0 && !(rec.train[apt] > 0)) return { ok: false, why: 'Only assigned points can be taken back' };
  rec.train = { ...rec.train, [apt]: rec.train[apt] + delta };
  return { ok: true };
}
export function resetTraining(p, classId) {
  const rec = classRec(p, classId);
  if (!rec) return { ok: false, why: 'Unknown class' };
  rec.train = Object.fromEntries(APTITUDES.map((a) => [a, 0]));
  return { ok: true };
}

// What leaves the hub with the operator: a frozen copy of the validated allocation and training's
// direct stats, converted once. The same profile always gives the same deployment; the raid never
// sees the profile itself, so nothing found in it can write back to the tree or to training.
export function deployment(p, classId = p.classId) {
  const rec = classRec(p, classId);
  return Object.freeze({
    classId, level: classLevel(rec.xp).level, tree: Object.freeze({ ...rec.tree }),
    training: Object.freeze(trainingStats(classId, rec.train).direct),
    // The Matron's signature is certain until a kill has been banked by extraction (doc 23).
    signature: Object.freeze({ sure: p.stats.bossKills === 0, pity: (p.pity && p.pity.matron) || 0 }),
  });
}

export function setTier(p, tier) {
  if (tier < 1 || tier > 3) return { ok: false, why: 'Not in the demo' };
  if (tier > p.tierUnlocked) return { ok: false, why: 'Locked' };
  if (p.tier !== tier) delete p.packNotice;
  p.tier = tier;
  validatePackSelection(p);
  p.tutorial.tierPicked = true;
  return { ok: true };
}

// Name the district a raid starts in ('first') or crosses to ('far'); null hands the leg back
// to the seeded draw. The two legs are never the same district.
export function setItinerary(p, leg, preset) {
  if (leg !== 'first' && leg !== 'far') return { ok: false, why: 'Not in the demo' };
  if (preset !== null && !Object.hasOwn(DISTRICTS, preset)) return { ok: false, why: 'Not in the demo' };
  const next = { ...cleanItinerary(p.itinerary), [leg]: preset };
  if (next.first && next.first === next.far) return { ok: false, why: 'The far bank must be a different district' };
  p.itinerary = next;
  return { ok: true };
}

export function hubChecklist(p) {
  const t = p.tutorial;
  return [
    { id: 'sell', label: 'Quartermaster: sell the 2 Sealed Data Cases', done: t.sold >= 2 },
    { id: 'process', label: 'Containment Lab: process the sealed Rare piece', done: t.processed },
    { id: 'equip', label: 'Armory: equip the processed piece', done: t.equipped },
    { id: 'enhance', label: 'Armory: enhance any item to +1', done: t.enhanced },
    { id: 'reroll', label: 'Armory: reroll one affix', done: t.rerolled },
    { id: 'class', label: 'Barracks: confirm a class', done: t.classPicked },
    { id: 'tier', label: 'Deployment Lift: select a Threat Tier', done: t.tierPicked },
  ];
}
export const hubChecklistComplete = p => hubChecklist(p).every(s => s.done);
export const hubTutorialActive = p => !p.tutorial.done && p.tutorial.hubTraining === 'active';
export const canStartHubTraining = p => !p.tutorial.done && p.tutorial.hubTraining === 'available'
  && p.stats.raids === 0 && !p.history.length;
export function startHubTraining(p) {
  if (!canStartHubTraining(p)) return false;
  p.tutorial.hubTraining = 'active';
  const { stash, equipped, bags, bay, medOrder, cash, samples, cores, cashOwed, packNotice } = p;
  p.tutorial.workshopEntry = structuredClone({ stash, equipped, bags, bay, medOrder, cash, samples, cores, cashOwed, packNotice: packNotice ?? null });
  syncHubTutorial(p);
  return true;
}
export function endHubTraining(p, completed = false) {
  if (!hubTutorialActive(p)) return false;
  const entry = p.tutorial.workshopEntry;
  if (entry && !completed) {
    // Only kit and balances roll back. Route, class, tier and story choices stay live.
    Object.assign(p, structuredClone(entry));
    validatePackSelection(p);
  } else {
    // Without a snapshot an older lesson keeps its original inventory and zero-balance exit.
    p.cash = (entry?.cash ?? 0) + (p.tutorial.personalSales || 0);
    p.samples = entry?.samples ?? 0; p.cores = entry?.cores ?? 0;
    p.stash = p.stash.filter(it => !it.tutorial || (it.kind === 'gear' && !it.unid && p.tutorial.equipped));
  }
  delete p.tutorial.workshopEntry;
  delete p.tutorial.personalSales;
  p.tutorial.hubTraining = 'closed';
  return true;
}

// ---- the prologue's record (t390u PR-O5; contract H8; DESIGN 2.2 Skipping, 2.6, 2.10 decisions 4, 9, 11) ----
// p.tutorial.prologue is the checkpoint (a beat id, or P-T8's { beat, x, z, hp, kit } record),
// written by the run's checkpoint callback unless it is a replay. A save that finished the Annex
// before the prologue existed (annex already true) counts as finished.
export const prologueFinished = (p) => !!(p.tutorial.prologueDone || p.tutorial.annex);
// Completion and the title's skip write this one end state. annex as well, so every reader of it as
// "onboarding finished" keeps working; never done, so the hub checklist runs as today (risk R10).
// The checkpoint goes with it: a finished prologue has nothing to resume, and the two paths leave
// the same record. Nothing from the prologue is kept as an item or as power (decision 9).
export function finishPrologue(p) {
  const t = p.tutorial;
  t.prologueDone = true;
  t.annex = true;
  delete t.prologue;
  return p;
}

export function syncHubTutorial(p) {
  if (!hubTutorialActive(p)) return false;
  if (hubChecklistComplete(p)) {
    endHubTraining(p, true);
    p.tutorial.done = true;
    return true;
  }

  let changed = false;
  const cases = p.stash.filter((item) => item.tutorial && item.kind === 'loot');
  let missingCases = 2 - p.tutorial.sold - cases.length;
  for (const index of [0, 2]) {
    if (missingCases <= 0) break;
    const item = trainingContainerItem(index);
    if (findStash(p, item.uid) >= 0) continue;
    p.stash.push(item);
    missingCases--;
    changed = true;
  }

  if (!p.tutorial.processed || !p.tutorial.equipped || !p.tutorial.rerolled) {
    const carapace = trainingContainerItem(1);
    if (!ownedItem(p, carapace.uid)) {
      if (p.tutorial.processed) {
        carapace.unid = false;
        carapace.value = gearValue(carapace);
      }
      p.stash.push(carapace);
      changed = true;
    }
  }
  return changed;
}

// ---- deployment record (John t299u item 14) ----
// One line per departure, kept for the Threat Console: what went out, where, and how
// it ended. Only public facts; the cargo itself is not kept here.
export function historyEntry(n, d) {
  const net = (d.cashGain || 0) - (d.loan ? d.loan.paid || 0 : 0) - (d.owedCleared || 0);
  const route = Array.isArray(d.route) ? d.route.filter((id) => Object.hasOwn(DISTRICTS, id)) : [];
  return {
    n, deployId: d.deployId || null, at: Number.isFinite(d.at) ? d.at : null,
    outcome: d.outcome, tier: d.tier, classId: d.classId, route,
    seconds: Math.round(d.seconds || 0), clock: d.clock ?? null, zmax: d.zmax || 0, level: d.level || 1,
    kills: d.kills || 0, elites: d.elites || 0, value: d.value || 0, cash: net,
    pack: d.packName || null, packStatus: d.packStatus || null, drone: d.drone || null,
    kept: d.kept || 0, lifted: (d.lifted || []).length, lost: d.lost || 0, boss: !!d.bossKilled, exit: d.exit || null,
    contracts: (d.contracts || []).filter((c) => c.done).length, ops: (d.ops || []).filter((o) => o.done).length,
  };
}
// A save from before the record starts it with its last debrief, if that was a deployment.
function seedHistory(p) {
  const d = p.lastDebrief;
  return d && d.mode !== 'tutorial' && d.outcome ? [historyEntry(p.stats?.raids || 1, d)] : [];
}

// Apply a finished raid (or the tutorial annex) to the profile. After a death with a drone and
// cargo, `choose` leaves the lift to the player (p.pendingLift, settled by resolveLift);
// otherwise the headless default lifts at once.
// Wrong-contact receipts are chapter-wide. Closing the tab and returning alive
// use the same capped settlement, without creating a payable balance on a later trip.
function settleWardFine(p) {
  const f = p.chapter?.facts;
  const count = new Set(f?.wrong || []).size;
  const assessed = Math.max(0, count - (f?.settledWrong || 0)) * 30;
  const collected = Math.min(p.cash, assessed);
  if (assessed) { p.cash -= collected; f.settledWrong = count; }
  return { assessed, collected };
}

export function applyRaidResult(p, res, { choose = false } = {}) {
  // A deployment's ending is applied once: a replayed end callback changes nothing.
  // A prologue result is never a deployment: no stash, stats or history (DESIGN 2.8; PR-O5).
  if (res.mode === 'range' || res.mode === 'prologue' || (res.mode === 'tutorial' && (p.tutorial.annex || p.tutorial.done))) return p.lastDebrief;
  if (res.deployId && p.settled?.includes(res.deployId)) return p.lastDebrief;
  const chapter = res.mode === 'chapter';
  const before = totalRating(p);
  if (res.mode === 'tutorial') {
    p.tutorial.annex = true;
    const kept = res.inv.filter((item) => !item.tutorial || !ownedItem(p, item.uid));
    p.stash.push(...kept);
    p.lastDebrief = { ...res, inv: undefined, kept: kept.length, ratingBefore: before, ratingAfter: before };
    return p.lastDebrief;
  }
  p.tutorial.districtBriefed ??= p.stats.raids > 0;
  // A lesson that paid is learned on any ending; main.js records it as it happens, so this only
  // catches a result applied without that event (advanceMainline moves the current beat only).
  if (res.mainline?.taught) advanceMainline(p, res.mainline.beat);
  if (res.mainline?.taught && res.mainline.recognized) noteRecognized(p, res.mainline.beat);
  const serviceBefore = operatorLevel(p);
  p.stats.raids++;
  p.stats.kills += res.kills;
  p.stats.elites += res.elites;
  // Class experience is banked on every ending: dying keeps it.
  const classXp = chapter ? null : gainClassXp(p.classes, res);
  // Unspent raid Credits convert to Cash once, on extraction (the raid computed the share).
  let cashGain = (res.creditCash || 0) + (res.bossCash || 0), droneCredits = 0, spentDrone = null;
  if (res.outcome === 'extracted') {
    if (!chapter) p.stats.extractions++;
    cashGain += res.bonus + res.contractPay;
    p.samples += res.samples;
    p.cores += res.cores;
    if (res.bossKilled) {
      p.stats.bossKills++;
      // Pity counts banked kills that did not drop the signature, and resets when one does.
      p.pity = p.pity || { matron: 0 };
      p.pity.matron = res.signature ? 0 : p.pity.matron + 1;
    }
    p.stats.bestValue = Math.max(p.stats.bestValue, res.value);
    // T2 opens after one T1 extraction; T3 after a T2 extraction (doc 15).
    if (!chapter && res.tier >= p.tierUnlocked && p.tierUnlocked < 3) p.tierUnlocked = res.tier + 1;
  } else {
    p.stats.deaths++;
    // Death or curfew: the worn kit stays, the pack and cargo are lost. An assigned drone flies
    // and is spent even if it lifts nothing; it returns Credits up to its allowance (doc 62).
    if (res.drone && DRONES[res.drone] && deployedDrone(p) === res.drone) {
      spendDrone(p);
      spentDrone = res.drone;
      droneCredits = Math.min(res.credits || 0, DRONES[res.drone].credits);
      cashGain += Math.floor(droneCredits * CREDIT_CASH);
      if (res.cargo.length) p.pendingLift = { drone: res.drone, cargo: res.cargo };
    }
  }
  const { assessed, collected } = chapter ? settleWardFine(p) : { assessed: 0, collected: 0 };
  cashGain -= res.penalty;
  p.cash = Math.max(0, p.cash + cashGain);
  cashGain -= collected; // The fine already left the wallet; include it in the debrief.
  // Include cash from completed Relay contracts in the debrief on any ending.
  const cashBefore = p.cash, ops = chapter ? [] : commitOrders(p, res);
  cashGain += p.cash - cashBefore;
  for (const it of res.inv) p.stash.push(it);
  const packStatus = settlePack(p, res);
  const wear = applyWear(p, res);
  const service = operatorLevel(p);
  const operatorXp = { ...service, gain: service.total - serviceBefore.total, from: serviceBefore.level, newSlot: service.slots > serviceBefore.slots };
  const owedCleared = payOwed(p);
  const loan = res.deployId ? settleLoans(p, res.deployId, res.outcome === 'extracted' ? 'extracted' : 'death') : null;
  markSettled(p, res.deployId);
  p.lastDebrief = { ...res, ...(chapter ? { assessed, collected } : {}), operatorXp, packStatus, inv: undefined, cargo: undefined, kept: res.inv.length, lifted: [], droneCredits, spentDrone, cashGain, owedCleared, loan, wear, classXp, ops, ratingBefore: before, ratingAfter: totalRating(p) };
  const last = p.history.at(-1);
  if (res.deployId && last?.deployId === res.deployId && last.outcome === 'unreported') {
    Object.assign(last, historyEntry(last.n, { ...p.lastDebrief, at: last.at, route: last.route }));
  } else p.history.push(historyEntry(Math.max(p.stats.raids, (last?.n || 0) + 1), p.lastDebrief));
  if (p.pendingLift && !choose) resolveLift(p);
  return p.lastDebrief;
}

// ---- Margin Clerk loans (clerk.js; DESIGN-MYSTERY-MERCHANT) ----
// Owner's ratios: a draw of L Credits needs 100 x L banked Cash and costs 10 x L Cash. The record
// is written before the raid may spend the Credits; settlement debits once per deployment.
export const LOAN_GATE = 100, LOAN_REPAY = 10;
const SETTLED_KEEP = 40;
// Unpaid Clerk Cash is cleared by the next Cash that arrives, before anything else spends it.
export function payOwed(p) {
  if (!(p.cashOwed > 0) || !(p.cash > 0)) return 0;
  const paid = Math.min(p.cash, p.cashOwed);
  p.cash -= paid; p.cashOwed -= paid;
  return paid;
}
function markSettled(p, deployId) {
  if (!deployId) return;
  p.settled ??= [];
  if (!p.settled.includes(deployId)) p.settled.push(deployId);
  if (p.settled.length > SETTLED_KEEP) p.settled.splice(0, p.settled.length - SETTLED_KEEP);
}
export const deploymentLoan = (p, deployId) => (p.loans || []).find((l) => l.deployment === deployId) || null;
// Check a draw against the bank as it stands. Nothing is written.
export function loanIssue(p, rec) {
  if (!rec || !rec.deployment || !rec.draw || !Number.isInteger(rec.principal) || rec.principal < 1) return 'Not a loan';
  if (rec.due !== LOAN_REPAY * rec.principal || rec.credits !== rec.principal) return 'Terms do not match';
  if (deploymentLoan(p, rec.deployment) || (p.settled || []).includes(rec.deployment)) return 'One draw per raid';
  if (p.cashOwed > 0) return 'Cash is still owed';
  if (p.cash < LOAN_GATE * rec.principal) return 'Not enough Cash in the bank';
  return null;
}
// Add the draw to the profile and save it. On a failed write the profile is left as it was and
// the raid must not release the Credits.
export function recordLoan(p, rec, storage) {
  if (loanIssue(p, rec)) return false;
  const loans = [...(p.loans || []), { ...rec, settled: null }];
  try { saveProfile(storage, { ...p, loans }); } catch { return false; }
  p.loans = loans;
  return true;
}
// The hub account a raid borrows against: read-only views of the bank and one write.
export function lenderFor(p, storage, deployId) {
  return {
    deployId,
    cash: () => p.cash, owed: () => p.cashOwed || 0,
    drawn: (id) => !!deploymentLoan(p, id),
    commit: (rec) => rec.deployment === deployId && recordLoan(p, rec, storage),
  };
}
// Debit what this deployment owes from the Cash there is; any remainder is stored as Cash owed.
export function settleLoans(p, deployId, how) {
  const L = (p.loans || []).find((l) => l.deployment === deployId && !l.settled);
  if (!L) return null;
  const paid = Math.min(Math.max(0, p.cash), L.due), outstanding = L.due - paid;
  p.cash -= paid;
  p.cashOwed = (p.cashOwed || 0) + outstanding;
  L.settled = { how, paid, outstanding };
  return { principal: L.principal, due: L.due, paid, outstanding, how };
}
// At profile load: a recorded draw whose raid never reported (a closed tab) is an abandoned raid.
// The same debt is settled, with no raid rewards and no second grant of Credits.
export function settleAbandoned(p) {
  const out = [];
  for (const L of p.loans || []) {
    if (L.settled) continue;
    payOwed(p);
    const r = settleLoans(p, L.deployment, 'abandoned');
    markSettled(p, L.deployment);
    if (r) out.push(r);
  }
  if (out.length) {
    const r = out[out.length - 1];
    p.loanNotice = r.outstanding
      ? message('Margin Clerk: an abandoned raid was settled. {paid} Cash paid, {outstanding} outstanding.', r)
      : message('Margin Clerk: an abandoned raid was settled. {paid} Cash paid.', r);
  }
  const fine = settleWardFine(p);
  if (fine.assessed) {
    p.wardNotice = message('{assessed} Cash assessed · {collected} collected', fine);
    out.push(fine);
  }
  // Old settled records are trimmed so the profile does not grow without end.
  if (p.loans.length > SETTLED_KEEP) p.loans = p.loans.filter((l) => !l.settled).concat(p.loans.filter((l) => l.settled).slice(-SETTLED_KEEP));
  return out;
}
