// Warehouse items (John t298u item 8). Everything the operator owns between raids is one stash
// entry of one of these kinds; nothing is a separate counter or a concept page. A kind says where
// it can be fitted, whether copies stack, and whether the Quartermaster buys it back. Later work
// (deployment steps on the lift, ground-loot names, bag packing) reads the same catalogue.

import { RARITY, PACKS, DRONES, BAG_SLOTS, SLOTS } from './data.js';
import { MEDS } from './meds.js';

// equip: 'worn' (the six gear slots), 'bag' (the bag bar), 'bay' (the drone bay) or null.
export const ITEM_KINDS = {
  gear: { label: 'Gear', equip: 'worn', stack: false, sells: true },
  pack: { label: 'Field pack', equip: 'bag', stack: false, sells: true },
  drone: { label: 'Insurance drone', equip: 'bay', stack: false, sells: true },
  med: { label: 'Medkit', equip: null, stack: true, sells: false },
  loot: { label: 'Salvage', equip: null, stack: false, sells: true },
};

// One stack per medkit quality, so its uid is stable.
export const medItem = (quality, qty = 1) => ({ uid: `med-${quality}`, kind: 'med', quality, name: MEDS[quality].name, qty });
export const itemQty = (it) => (it.kind === 'med' ? Math.max(0, it.qty ?? 1) : 1);

// Quality tier shown by colour: gear by rarity, medkits by their grade. Packs and drones have
// tiers of their own and no quality colour.
export function itemQuality(it) {
  if (it.kind === 'gear') return it.rarity ?? 0;
  if (it.kind === 'med') return MEDS[it.quality]?.rarity ?? 0;
  return null;
}
const NEUTRAL = { pack: '#a9d3dc', drone: '#98adb3', loot: '#98adb3' };
export function itemColour(it) {
  const q = itemQuality(it);
  return q === null ? NEUTRAL[it.kind] || '#98adb3' : RARITY[q].css;
}

// Add to the stash, merging medkits into their quality's stack.
export function stashAdd(stash, it) {
  if (it.kind !== 'med') { stash.push(it); return it; }
  const s = stash.find((x) => x.kind === 'med' && x.quality === it.quality);
  if (s) { s.qty = itemQty(s) + itemQty(it); return s; }
  const fresh = medItem(it.quality, itemQty(it));
  stash.push(fresh);
  return fresh;
}
// Medkits in the stash by quality, e.g. { field: 2 }.
export function medCounts(stash) {
  const out = {};
  for (const it of stash) if (it.kind === 'med' && MEDS[it.quality] && itemQty(it) > 0) out[it.quality] = (out[it.quality] || 0) + itemQty(it);
  return out;
}

// What is fitted on the operator besides the stash: worn gear, the bag bar and the drone bay.
export function fittedItems(p) {
  return [...SLOTS.map((s) => p.equipped[s]), ...(p.bags || []), p.bay].filter(Boolean);
}
// Copies the operator owns of a ware, fitted or in the stash.
export function ownedCount(p, kind, type) {
  const key = kind === 'pack' ? 'pack' : kind === 'drone' ? 'drone' : 'quality';
  return [...p.stash, ...fittedItems(p)].filter((it) => it.kind === kind && it[key] === type && !it.unid && !it.starter)
    .reduce((n, it) => n + itemQty(it), 0);
}
export const emptyBags = () => Array.from({ length: BAG_SLOTS }, () => null);
export { PACKS, DRONES };
