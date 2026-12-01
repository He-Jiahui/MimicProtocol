// Raid supplies. Pocket counts, application times and find weights are initial tuning.
import { POCKETS } from './data.js';
import { occupancy, findSpot, mark } from './pack.js';

const BELT_BONUS = [4, 8, 8, 12, 12]; // Common through Legendary; no waist item has no bonus.
export const pocketCapacity = (waistRarity) => POCKETS + (BELT_BONUS[waistRarity] ?? 0);
export const ISSUED_MEDS = 2;
// rarity is the quality tier shown by colour: it indexes the shared RARITY palette.
export const MEDS = {
  standard:   { label: 'Standard',   name: 'Standard Medkit',   heal: 0.35, time: 2.0, weight: 55, cash: 12, rarity: 0 },
  field:      { label: 'Field',      name: 'Field Medkit',      heal: 0.45, time: 1.5, weight: 30, cash: 24, rarity: 1 },
  trauma:     { label: 'Trauma',     name: 'Trauma Medkit',     heal: 0.60, time: 1.2, weight: 12, cash: 45, rarity: 2 },
  stabilizer: { label: 'Stabilizer', name: 'Stabilizer Medkit', heal: 0.80, time: 0.9, weight: 3, cash: 75, rarity: 3 },
};
const tiers = Object.keys(MEDS), weights = tiers.map((id) => MEDS[id].weight);
export const rollMedQuality = (rng) => tiers[rng.weighted(weights)];
// A case supply, outside the grades the hub sells or the district rolls.
const caseTreatment = { label: 'Medkit', heal: 0.85, time: 2.0 };
export const medSpec = (kit) => kit.quality === 'prologue' ? caseTreatment : MEDS[kit.quality] ?? MEDS.standard;
export const medSeconds = (kit, quick) => medSpec(kit).time * (quick && kit.quality !== 'prologue' ? 0.6 : 1);
export function medHealing(kit, p) {
  const dose = p.maxHp * medSpec(kit).heal;
  // PR-O1 rounds the starting 15% down to whole HP. Cover that fraction
  // when treating the starting wound; other grades keep their exact dose.
  const missing = p.maxHp - p.hp;
  return kit.quality === 'prologue' && p.hp >= Math.floor(p.maxHp - dose) && missing > dose ? missing : dose;
}
export const nextMedkit = (pockets) => pockets.find((it) => it?.kind === 'med');

// Keep surviving pockets in place. The first packed spare feeds the first empty pocket.
export function syncPockets(p, capacity, refill) {
  // Found supplies stay in the bag until readied, used to reload, or a belt is fitted.
  refill ||= capacity !== p.pockets.length;
  if (capacity < p.pockets.length) p.inv.push(...p.pockets.splice(capacity).filter(Boolean));
  while (p.pockets.length < capacity) p.pockets.push(null);
  for (let i = 0; refill && i < capacity; i++) {
    if (p.pockets[i]) continue;
    const j = p.inv.findIndex((it) => it.kind === 'med');
    if (j < 0) break;
    const [spare] = p.inv.splice(j, 1);
    delete spare.at;
    p.pockets[i] = spare;
  }
  // Removing a belt with a full grid must not delete kits. Excess stays packed and
  // weighed; it occupies the next freed cell or pocket before another pickup can use it.
  let grid;
  for (const it of p.inv) if (it.kind === 'med' && !it.at) {
    grid ??= occupancy(p.pack, p.inv);
    const at = findSpot(p.pack, grid, it);
    if (!at) break;
    it.at = at;
    mark(p.pack, grid, it, at);
  }
}
