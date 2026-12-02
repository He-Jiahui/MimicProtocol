// Kinds of searchable container (docs 31, 64 package 6): what the prompt says, how long a
// search takes and, for the small containers and vehicle compartments, what they hold.
// Crates, lockers and dumpsters keep the general table in raid.openContainer. Every kind
// can be a Host, and none shows it until a scan does.

import { FALL_KIT } from './height.js';
import { ZONES } from './data.js';
import { rollSellable, rollGear } from './loot.js';
import { message } from '../i18n/index.js';

// loot: sell (names from SELLABLES this kind holds), items [min, max] sellables,
// gear chance, credits [chance, min, max], medkit chance.
export const CONTAINER_KINDS = {
  crate: {}, locker: {}, dumpster: {},
  // District fixtures. Times, hearing radii, lock odds and yields are initial playtest guesses.
  pantry: {
    name: 'Rainstep Larder', need: 0.85, lockNeed: 1.7, noise: 4, lock: 0,
    loot: { sell: ['Ration Pack', 'Power Cell'], items: [1, 2], credits: [0.12, 3, 9], medkit: 0.12 },
  },
  till: {
    name: 'Fareglass Till', need: 0.65, lockNeed: 2.1, noise: 6, lock: 0.35,
    loot: { sell: ['Black-Market Chips', 'Corporate Ledger'], items: [0, 1], credits: [1, 14, 32], medkit: 0 },
  },
  folio: {
    name: 'Nightshift Folio Safe', need: 1.3, lockNeed: 3.1, noise: 10, lock: 1,
    loot: { sell: ['Corporate Ledger', 'Sealed Data Case'], items: [1, 1], gear: 0.18, credits: [0.45, 8, 18], medkit: 0 },
  },
  clinic: {
    name: 'Wardline Kitbox', need: 0.95, lockNeed: 1.85, noise: 5, lock: 0.08,
    loot: { sell: ['Medical Crate', 'Ration Pack'], items: [0, 1], credits: [0, 0, 0], medkit: 1 },
  },
  hoist: {
    name: 'Spanworks Bin', need: 1.55, lockNeed: 2.75, noise: 13, lock: 0.20,
    loot: { sell: ['Sensor Array', 'Power Cell', 'Optics Bundle'], items: [1, 2], gear: 0.15, credits: [0.1, 4, 9], medkit: 0 },
  },
  bond: {
    name: 'Giltwire Transit Case', need: 1.8, lockNeed: 3.8, noise: 18, lock: 1,
    loot: { sell: ['Optics Bundle', 'Sealed Data Case'], items: [0, 1], premium: 1, credits: [0, 0, 0], medkit: 0 },
  },
  recess: {
    name: 'Blind Seam Cache', need: 1.65, lockNeed: 2.9, noise: 3, lock: 0.25,
    loot: { sell: ['Power Cell', 'Black-Market Chips'], items: [1, 1], premium: 0.35, credits: [0.25, 5, 12], medkit: 0 },
  },
  tin: {
    label: 'Open the biscuit tin', lockLabel: 'Prise the stuck lid off the biscuit tin', need: 0.7, lockNeed: 1.4,
    loot: { sell: ['Ration Pack', 'Power Cell', 'Black-Market Chips'], items: [0, 1], gear: 0, credits: [0.9, 8, 22], medkit: 0.14 },
  },
  basket: {
    label: 'Search the lost-property basket', lockLabel: 'Cut the tie and search the lost-property basket', need: 1.0, lockNeed: 1.6,
    loot: { sell: ['Optics Bundle', 'Sealed Data Case', 'Corporate Ledger', 'Power Cell'], items: [1, 2], gear: 0.1, credits: [0.45, 6, 16], medkit: 0.05 },
  },
  cargo: {
    label: 'Open the rear doors', lockLabel: 'Break the lock on the rear doors', need: 1.4, lockNeed: 2.6,
    loot: { sell: ['Medical Crate', 'Power Cell', 'Optics Bundle', 'Sensor Array', 'Ration Pack'], items: [1, 2], gear: 0.2, credits: [0.25, 6, 14], medkit: 0.12 },
  },
  boot: {
    label: 'Search the boot', lockLabel: 'Jimmy the boot open', need: 1.0, lockNeed: 2.2,
    loot: { sell: ['Ration Pack', 'Optics Bundle', 'Power Cell', 'Sealed Data Case'], items: [1, 1], gear: 0.12, credits: [0.5, 6, 14], medkit: 0.18 },
  },
  wreck: {
    label: 'Prise open the burnt-out boot', lockLabel: 'Prise open the buckled boot', need: 1.8, lockNeed: 2.8,
    loot: { sell: ['Power Cell', 'Sensor Array', 'Black-Market Chips', 'Ration Pack'], items: [0, 1], gear: 0.15, credits: [0.2, 4, 10], medkit: 0.04 },
  },
  // The records mezzanine (doc 32): secure work went on up there, so its cabinets hold better
  // finds (the container's own `rich` weighting raises value and the gear chance).
  records: {
    label: 'Search the filing cabinet', lockLabel: 'Force the filing cabinet lock', need: 1.4, lockNeed: 2.6,
    loot: { sell: ['Sealed Data Case', 'Corporate Ledger', 'Optics Bundle', 'Sensor Array'], items: [1, 2], gear: 0.3, credits: [0.5, 10, 24], medkit: 0.03 },
  },
  reelBox: { label: 'Unclip the Spindle Reel', lockLabel: 'Unseal the Spindle Reel box', need: 0.65, lockNeed: 1.2 },
  braceKit: { label: 'Apply a Wickerbrace Ampoule (30 s)', lockLabel: 'Unseal and apply a Wickerbrace Ampoule (30 s)', need: 0.7, lockNeed: 1.2 },
  // An evacuation cabinet beside an upper window: a clip-on descent line, and the odd first-aid kit.
  evac: {
    label: 'Open the evacuation cabinet', lockLabel: 'Break the evacuation cabinet glass', need: 0.9, lockNeed: 1.6,
    loot: { sell: ['Medical Crate', 'Power Cell'], items: [0, 1], gear: 0, credits: [0.3, 4, 10], medkit: 0.5, line: true },
  },
};

// Prompt and search time for raid.findInteract. Time divides by the operator's search rate.
export function containerPrompt(c, st, rate = 1) {
  const K = CONTAINER_KINDS[c.kind] || {};
  if (c.staffLock && st.locked && !st.hostKnown) return { need: 2.6 / rate, label: message('Pick the staff rigging locker') };
  if (K.name) {
    const need = (st.locked ? K.lockNeed : K.need) / rate;
    const label = message(st.locked ? 'Force {name} · {sec} s · loud' : 'Search {name} · {sec} s', { name: message(K.name), sec: need.toFixed(1) });
    return { need, label: st.hostKnown ? message('HOST detected · {action}', { action: label }) : label };
  }
  return {
    need: (st.locked ? K.lockNeed ?? 2.6 : K.need ?? 1.2) / rate,
    label: st.hostKnown ? 'Search (HOST detected)' : st.locked ? K.lockLabel || 'Pick lock and search' : K.label || 'Search',
  };
}

// Forcing a latch carries farther than an ordinary search.
export function searchNoise(c, st) {
  return (CONTAINER_KINDS[c.kind]?.noise ?? 7) + (st.locked ? 9 : 0);
}

// Roll the contents of a kind with its own table into st.items, where cargo waits to be
// taken (doc 61). Returns false for the kinds that use the general table, so
// raid.openContainer carries on with it.
export function kindContents(raid, c, st) {
  if (c.kind === 'reelBox') {
    raid.player.reels++; raid.toast('Spindle Reel clipped on: press Interact while falling', '#9fe8ff', 'spindle_reel');
    return true;
  }
  if (c.kind === 'braceKit') {
    raid.player.braceUntil = raid.time + FALL_KIT.braceSeconds;
    raid.toast('Wickerbrace active: 35% less landing damage for 30 s', '#9fe8ff', 'wickerbrace_ampoule');
    return true;
  }
  const L = CONTAINER_KINDS[c.kind]?.loot;
  if (!L) return false;
  const rl = raid.rLoot, Z = ZONES[Math.max(c.zone, 0)], rich = c.rich || 1;
  const n = rl.irange(L.items[0], L.items[1]) + (st.host ? 1 : 0) + (st.locked ? 1 : 0);
  let found = n;
  for (let i = 0; i < n; i++) st.items.push(rollSellable(rl, c.zone, (0.4 + 0.12 * Z.loot) * rich * (raid.lootBoost || 1), L.sell, raid.stockGrade(c, st.locked)));
  if (L.gear && rl.chance(L.gear * rich * (st.locked ? 1.6 : 1) * (0.8 + 0.2 * Z.loot))) { found++; st.items.push(raid.fieldGear(c, st)); }
  if (L.premium && rl.chance(L.premium)) {
    const piece = rollGear(rl, { tier: raid.tier, zone: c.zone, nl: raid.nl, powerBonus: 8, rarity: rl.chance(0.25) ? 3 : 2 });
    st.items.unshift(piece); st.prize = piece.uid; found++;
  }
  // A clip-on descent line: one drop of up to 12 m that costs nothing (doc 32).
  if (L.line) { found++; raid.player.descentLines = (raid.player.descentLines || 0) + 1; raid.toast(message('Clip-on descent line: your next drop of up to 12 m costs nothing'), '#9fe8ff', 'descent_line'); raid.emit({ t: 'line' }); }
  if (rl.chance(L.credits[0])) { found++; const cr = raid.addCredits(rl.irange(L.credits[1], L.credits[2]) * (1 + 0.3 * c.zone)); raid.toast(message('+{count} Credits', { count: cr }), '#7fe9ff', 'credits'); }
  if (rl.chance(L.medkit)) { found++; const med = raid.medkit(); if (!raid.stowMedkit(med)) st.items.push(med); }
  if (st.host && rl.chance(0.6)) { st.items.push(raid.resource('sample')); }
  if (!found && !(c.key >= 0)) raid.toast(c.kind === 'tin' ? 'Nothing but stale biscuits' : 'Nothing worth taking', '#98adb3');
  return true;
}
